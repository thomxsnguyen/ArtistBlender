# ArtistBlender

Build a mix from multiple Spotify artists, preview the queue, choose a playback
device, and play or save the result as a private Spotify playlist.

## Run the demo

1. Install and open Docker Desktop.
2. From this directory, run `cp .env.example .env` if you have not configured it yet.
3. Set your Spotify app's `CLIENT_ID` and `CLIENT_SECRET` in `.env`.
4. Register `http://127.0.0.1:8000/callback` in the Spotify app's redirect settings.
5. Run:

   ```bash
   docker compose up -d --build
   ```

6. Open **http://127.0.0.1:5173** and sign in. Open Spotify on your playback device.

No local Python environment or npm command is needed. Stop old local servers if
ports 5173 or 8000 are already occupied. To stop Docker services:

```bash
docker compose down
```

After source changes, repeat `docker compose up -d --build`. Backend restarts
clear demo login sessions, so sign in again. `./start-dev.sh` runs the same setup
in the foreground; Ctrl+C stops it.

## Demo walkthrough

1. Search for two or three artists and select them. Use arrow keys and Enter in
   search, or click a result.
2. Choose the track count, artist weights, and optional release filters.
3. Click **Generate mix**. Check the queue and remove any unwanted tracks.
4. Refresh devices, choose your Spotify device, and click **Play mix**.
5. Use the playback controls and check the now-playing panel.
6. Enter a name and save the blend in this browser, or save the queue as a private
   Spotify playlist. Reload a saved blend to generate another mix.

If no devices appear, open Spotify and start a track, then refresh devices.
Playback depends on your Spotify account and app permissions. Spotify Development
Mode also requires an active Premium subscription for the app owner and limits
new apps to five authorized users; see the
[Spotify migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).

## Verification

```bash
# Existing Docker backend: mocked API and algorithm tests
 docker compose exec -T backend python -m unittest discover -s tests -v

# Frontend checks without a local Node installation
 docker compose exec -T frontend npm run lint
 docker compose exec -T frontend npm run build
```

## Documentation

- [Features and limitations](FEATURES.md)
- [CI/CD setup and deployment](CI_CD.md)

## Demo storage

Saved blends and recent tracks use this browser's local storage. Login tokens
remain in the backend process, isolated by session. This demo uses one backend
worker; restarting it requires signing in again. Durable multi-worker token
storage and account-based blend synchronization are outside this implementation.

## Optional custom local URL (Mac)

Run `./setup-local-host.sh` in Terminal. It asks for your Mac administrator
password to add `127.0.0.1 artistblender.local` to `/etc/hosts`, then starts the
Docker configuration serving **http://artistblender.local** on port 80.

Keep Spotify's registered redirect as `http://127.0.0.1:8000/callback`. The backend
relays that callback to the custom hostname, where the login session is validated.
Sign in again at the custom address; existing loopback cookies do not carry over.

For future starts and stops use:

```bash
docker compose -f compose.yaml -f compose.local.yaml up -d --build
docker compose -f compose.yaml -f compose.local.yaml down
```

Port 80 must be free. This address works only on this Mac. To return to the
standard URL, stop the custom setup and run `docker compose up -d --build`.
