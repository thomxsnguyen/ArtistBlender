import os
import secrets
from requests.exceptions import RequestException
import time
from functools import wraps
from urllib.parse import urlparse, urlencode

import spotipy
from spotipy.cache_handler import CacheHandler
from spotipy.exceptions import SpotifyException
from spotipy.oauth2 import SpotifyOAuth
from flask import Flask, jsonify, redirect, request, session
from flask_cors import CORS
import config
from blending import make_mix

app = Flask(__name__)
app.secret_key = os.environ.get('SESSION_SECRET') or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
                  SESSION_COOKIE_SECURE=os.environ.get('COOKIE_SECURE') == 'true')
CORS(app, origins=os.environ.get('CORS_ORIGINS', 'http://127.0.0.1:5173').split(','), supports_credentials=True)

# Tokens remain server-side, keyed by an opaque signed session identifier.
# One Gunicorn worker is required for this demo's in-memory store.
tokens = {}
catalog_cache = {}


class SessionCache(CacheHandler):
    def get_cached_token(self):
        return tokens.get(session.get('sid'))

    def save_token_to_cache(self, token_info):
        tokens[session['sid']] = token_info


def oauth():
    return SpotifyOAuth(client_id=config.CLIENT_ID, client_secret=config.CLIENT_SECRET,
                        redirect_uri=config.REDIRECT_URI, cache_handler=SessionCache(),
                        scope='user-read-playback-state user-modify-playback-state user-top-read user-read-currently-playing playlist-modify-private')


def spotify():
    token = oauth().validate_token(SessionCache().get_cached_token())
    if not token:
        return None
    return spotipy.Spotify(auth=token['access_token'], requests_timeout=20)


def authenticated(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        sp = spotify()
        if sp is None:
            return jsonify(error='Your session expired. Please sign in to Spotify again.'), 401
        return fn(sp, *args, **kwargs)
    return wrapped


@app.errorhandler(SpotifyException)
def spotify_error(error):
    messages = {401: 'Please reconnect your Spotify account.',
                403: 'Spotify declined this action. Check your account playback permissions and app access.',
                404: 'Open Spotify and select an available playback device.',
                429: 'Spotify is busy. Please wait before trying again.'}
    response = jsonify(error=messages.get(error.http_status, 'Spotify could not complete the request. Please retry.'))
    if error.http_status == 429:
        response.headers['Retry-After'] = (error.headers or {}).get('Retry-After', '30')
    return response, error.http_status if error.http_status in messages else 502


@app.errorhandler(RequestException)
def upstream_unavailable(error):
    return jsonify(error='Spotify did not respond. Please retry shortly.'), 502


@app.errorhandler(ValueError)
def bad_input(error):
    return jsonify(error=str(error)), 400


@app.get('/health')
def health():
    return jsonify(status='ok')


@app.get('/')
def login():
    tokens.pop(session.get('sid'), None)
    session.clear()
    session['sid'] = secrets.token_urlsafe(32)
    session['oauth_state'] = secrets.token_urlsafe(32)
    return redirect(oauth().get_authorize_url(state=session['oauth_state']))


@app.get('/callback')
def callback():
    # The optional local hostname receives its own session cookie. Spotify still
    # returns to the registered loopback URL, so relay back before reading state.
    local_origin = os.environ.get('LOCAL_CALLBACK_ORIGIN', '').rstrip('/')
    if local_origin and urlparse(request.host_url).hostname in ('127.0.0.1', '::1'):
        response = redirect(local_origin + '/api/callback?' + urlencode({
            key: request.args[key] for key in ('code', 'state', 'error') if key in request.args
        }))
        response.headers['Referrer-Policy'] = 'no-referrer'
        response.headers['Cache-Control'] = 'no-store'
        return response
    expected = session.pop('oauth_state', None)
    if not expected or not secrets.compare_digest(expected, request.args.get('state', '')):
        return jsonify(error='Invalid login state. Please start sign-in again.'), 400
    if request.args.get('error') or not request.args.get('code'):
        return jsonify(error='Spotify authorization was cancelled. Please sign in again.'), 400
    oauth().get_access_token(request.args['code'], check_cache=False)
    return redirect(os.environ.get('FRONTEND_URL', 'http://127.0.0.1:5173'))


@app.post('/logout')
def logout():
    tokens.pop(session.get('sid'), None)
    session.clear()
    return jsonify(success=True)


@app.get('/profile')
@authenticated
def profile(sp):
    user = sp.current_user()
    return jsonify(display_name=user.get('display_name') or user['id'],
                   profile_image=next(iter(user.get('images', [])), {}).get('url'))


@app.get('/top_artists')
@authenticated
def top_artists(sp):
    return jsonify([{'id': a['id'], 'name': a['name'], 'image': next(iter(a.get('images', [])), {}).get('url')}
                    for a in sp.current_user_top_artists(limit=4)['items']])


@app.get('/search_artists')
@authenticated
def search_artists(sp):
    query = request.args.get('query', '').strip()
    items = sp.search(q=query, type='artist', limit=10)['artists']['items'] if query else []
    return jsonify(artists=[{'id': a['id'], 'name': a['name'], 'image': next(iter(a.get('images', [])), {}).get('url')} for a in items])


def pages(sp, page):
    while page:
        yield from page['items']
        page = sp.next(page) if page.get('next') else None


def catalog(sp, artist, compilations):
    key = (artist, compilations)
    cached = catalog_cache.get(key)
    if cached and time.monotonic() - cached[0] < 900:
        return cached[1]
    groups = 'album,single,compilation' if compilations else 'album,single'
    tracks = []
    albums = pages(sp, sp.artist_albums(artist, album_type=groups, limit=50))
    for album in albums:
        for track in pages(sp, sp.album_tracks(album['id'], limit=50)):
            if any(a['id'] == artist for a in track['artists']) and track.get('uri') and not track.get('is_local'):
                tracks.append(track)
    if len(catalog_cache) >= 100:
        catalog_cache.pop(next(iter(catalog_cache)))
    catalog_cache[key] = (time.monotonic(), tracks)
    return tracks


@app.get('/devices')
@authenticated
def devices(sp):
    return jsonify(devices=sp.devices()['devices'])


@app.post('/mix')
@authenticated
def mix(sp):
    data = request.get_json() or {}
    artists = data.get('artists', [])
    if not isinstance(artists, list) or not 1 <= len(artists) <= 10 or any(not isinstance(a, str) or not a.isalnum() for a in artists):
        raise ValueError('Select between 1 and 10 artists.')
    count = int(data.get('count', 25))
    if not 1 <= count <= 100:
        raise ValueError('Choose between 1 and 100 tracks.')
    weights = {a: float(data.get('weights', {}).get(a, 1)) for a in artists}
    if any(not 1 <= w <= 5 for w in weights.values()):
        raise ValueError('Artist weights must be between 1 and 5.')
    catalogs = {}
    for artist in artists:
        tracks = catalog(sp, artist, bool(data.get('compilations', True)))
        catalogs[artist] = [t for t in tracks if not (
            (data.get('excludeLive') and 'live' in t['name'].lower()) or
            (data.get('excludeRemix') and 'remix' in t['name'].lower()))]
    selected = make_mix(catalogs, count, weights, data.get('recent', [])[:500])
    if not selected:
        raise ValueError('No tracks matched. Try fewer filters or different artists.')
    return jsonify(tracks=[{'uri': t['uri'], 'name': t['name'], 'artist': ', '.join(a['name'] for a in t['artists'])} for t in selected],
                   notice='Fewer tracks are available than requested.' if len(selected) < count else '')


def track_uris(data):
    uris = data.get('uris', [])
    if not isinstance(uris, list) or not 1 <= len(uris) <= 100 or any(not isinstance(u, str) or not u.startswith('spotify:track:') for u in uris):
        raise ValueError('Choose between 1 and 100 Spotify tracks.')
    return uris


@app.post('/start')
@authenticated
def start(sp):
    data = request.get_json() or {}
    if not data.get('device'):
        raise ValueError('Select a playback device. Open Spotify if none are listed.')
    sp.start_playback(device_id=data['device'], uris=track_uris(data))
    return jsonify(success=True)


@app.post('/playlist')
@authenticated
def playlist(sp):
    data = request.get_json() or {}
    uris = track_uris(data)
    name = str(data.get('name', '')).strip()[:100]
    if not name:
        raise ValueError('Enter a playlist name.')
    # Spotipy 2.24 predates Spotify's 2026 playlist endpoint migration.
    created = sp._post('me/playlists', payload={'name': name, 'public': False})
    sp._post(f"playlists/{created['id']}/items", payload={'uris': uris})
    return jsonify(url=created['external_urls']['spotify'])


@app.get('/current_track')
@authenticated
def current_track(sp):
    playback = sp.current_playback()
    item = playback.get('item') if playback else None
    if not item or item.get('type') != 'track':
        return jsonify(show_controls=False)
    return jsonify(track_name=item['name'], artist_name=', '.join(a['name'] for a in item['artists']),
                   track_url=item['external_urls']['spotify'], track_id=item['id'],
                   album_image_url=next(iter(item['album'].get('images', [])), {}).get('url', ''),
                   is_playing=playback['is_playing'], show_controls=True)


@app.post('/playback/<action>')
@authenticated
def playback(sp, action):
    actions = {'play': sp.start_playback, 'pause': sp.pause_playback, 'next': sp.next_track, 'previous': sp.previous_track}
    if action not in actions:
        raise ValueError('Unknown playback action.')
    actions[action](device_id=(request.get_json() or {}).get('device'))
    return '', 204


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 8000)))
