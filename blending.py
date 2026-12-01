"""Pure mix selection helpers, independent of Spotify and Flask."""
import random
import re


def recording_key(track):
    isrc = track.get('external_ids', {}).get('isrc')
    if isrc:
        return isrc
    name = re.sub(r'\s*[\(\[].*?(remaster|version).*?[\)\]]', '', track['name'], flags=re.I)
    return (name.casefold().strip(), tuple(a['id'] for a in track.get('artists', [])))


def make_mix(catalogs, count, weights=None, recent=None):
    weights = weights or {}
    recent = set(recent or [])
    pools = {}
    seen = set()
    seen_uris = set()
    for artist, tracks in catalogs.items():
        pool = []
        for track in tracks:
            key = recording_key(track)
            if key in seen or track['uri'] in seen_uris:
                continue
            seen.add(key)
            seen_uris.add(track['uri'])
            pool.append(track)
        random.shuffle(pool)
        pool.sort(key=lambda t: t['uri'] in recent)
        pools[artist] = pool
    picked = {a: 0 for a in pools}
    result = []
    while len(result) < count:
        available = [a for a in pools if pools[a]]
        if not available:
            break
        artist = min(available, key=lambda a: (picked[a] / weights.get(a, 1), random.random()))
        result.append(pools[artist].pop(0))
        picked[artist] += 1
    return result
