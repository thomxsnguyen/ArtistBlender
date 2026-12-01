import os
import unittest
from collections import Counter
from unittest.mock import Mock, patch

os.environ.update(CLIENT_ID='test', CLIENT_SECRET='test', REDIRECT_URI='http://localhost/callback', SESSION_SECRET='test-session')
from blending import make_mix
from app import app, tokens, SessionCache


def track(artist, number):
    return {'name': f'Song {number}', 'uri': f'spotify:track:{artist}{number}', 'artists': [{'id': artist, 'name': artist}]}


class MixTests(unittest.TestCase):
    def test_balanced_despite_catalog_size(self):
        result = make_mix({'a': [track('a', i) for i in range(100)], 'b': [track('b', i) for i in range(10)]}, 20)
        self.assertEqual(Counter(t['artists'][0]['id'] for t in result), {'a': 10, 'b': 10})

    def test_weighted_and_small_catalog_redistribution(self):
        catalogs = {a: [track(a, i) for i in range(30)] for a in ['a', 'b']}
        result = make_mix(catalogs, 20, {'a': 3, 'b': 1})
        self.assertEqual(Counter(t['artists'][0]['id'] for t in result), {'a': 15, 'b': 5})
        result = make_mix({'a': [track('a', 0)], 'b': catalogs['b']}, 10)
        self.assertEqual(len(result), 10)

    def test_duplicates_and_recent_fallback(self):
        original = track('a', 0)
        duplicate = {**original, 'uri': 'spotify:track:other'}
        self.assertEqual(len(make_mix({'a': [original, duplicate]}, 10)), 1)
        result = make_mix({'a': [original, track('a', 1)]}, 1, recent=[original['uri']])
        self.assertNotEqual(result[0]['uri'], original['uri'])
        self.assertEqual(len(make_mix({'a': [original]}, 2, recent=[original['uri']])), 1)


class ApiTests(unittest.TestCase):
    def setUp(self):
        app.config['TESTING'] = True
        self.client = app.test_client()
        tokens.clear()

    def test_expired_session_and_health(self):
        self.assertEqual(self.client.get('/profile').status_code, 401)
        self.assertEqual(self.client.get('/health').json, {'status': 'ok'})

    def test_oauth_state_rejected(self):
        self.assertEqual(self.client.get('/callback?code=x&state=wrong').status_code, 400)

    def test_local_callback_relay_preserves_state(self):
        with patch.dict(os.environ, {'LOCAL_CALLBACK_ORIGIN': 'http://artistblender.local'}):
            response = self.client.get('/callback?code=test&state=nonce', base_url='http://127.0.0.1:8000')
            self.assertEqual(response.status_code, 302)
            self.assertEqual(response.location, 'http://artistblender.local/api/callback?code=test&state=nonce')
            self.assertEqual(response.headers['Cache-Control'], 'no-store')
            response = self.client.get('/callback?code=test&state=wrong', base_url='http://artistblender.local')
            self.assertEqual(response.status_code, 400)

    def test_token_isolation(self):
        with app.test_request_context():
            from flask import session
            session['sid'] = 'first'
            SessionCache().save_token_to_cache({'access_token': 'first-token'})
            session['sid'] = 'second'
            self.assertIsNone(SessionCache().get_cached_token())

    @patch('app.spotify')
    def test_missing_device_and_invalid_mix(self, spotify):
        spotify.return_value = Mock()
        response = self.client.post('/start', json={'uris': ['spotify:track:a']})
        self.assertEqual(response.status_code, 400)
        spotify.return_value.start_playback.assert_not_called()
        self.assertEqual(self.client.post('/mix', json={'artists': []}).status_code, 400)

    @patch('app.spotify')
    def test_mix_preview_does_not_start_playback(self, spotify):
        sp = spotify.return_value
        with patch('app.catalog', return_value=[track('a', 1), track('a', 2)]):
            response = self.client.post('/mix', json={'artists': ['a'], 'count': 10})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json['tracks']), 2)
        self.assertTrue(response.json['notice'])
        sp.start_playback.assert_not_called()

    @patch('app.spotify')
    def test_playlist_uses_current_endpoints(self, spotify):
        spotify.return_value._post.side_effect = [
            {'id': 'new', 'external_urls': {'spotify': 'https://open.spotify.com/playlist/new'}}, {}]
        response = self.client.post('/playlist', json={'name': 'Demo', 'uris': ['spotify:track:a']})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(spotify.return_value._post.call_args_list[0].args, ('me/playlists',))
        self.assertEqual(spotify.return_value._post.call_args_list[1].args, ('playlists/new/items',))

    @patch('app.spotify')
    def test_search_limit(self, spotify):
        spotify.return_value.search.return_value = {'artists': {'items': []}}
        self.client.get('/search_artists?query=test')
        spotify.return_value.search.assert_called_once_with(q='test', type='artist', limit=10)

    @patch('app.spotify')
    def test_selected_playback_device(self, spotify):
        self.client.post('/start', json={'device': 'speaker', 'uris': ['spotify:track:a']})
        spotify.return_value.start_playback.assert_called_once_with(device_id='speaker', uris=['spotify:track:a'])


if __name__ == '__main__':
    unittest.main()
