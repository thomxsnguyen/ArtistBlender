# ArtistBlender

Create a mix from multiple Spotify artists, play it on your Spotify device, or
save it as a private playlist.

## Quick start

1. Install and open Docker Desktop.
2. Copy the environment file:

   ```bash
   cp .env.example .env
   ```

3. Add your Spotify app's `CLIENT_ID` and `CLIENT_SECRET` to `.env`, and register
   `http://127.0.0.1:8000/callback` as its redirect URL.
4. Start the app:

   ```bash
   docker compose up -d --build
   ```

5. Open **http://127.0.0.1:5173**, sign in, and open Spotify on your playback device.

Run the same command after code changes. To stop the app:

```bash
docker compose down
```

## Create a mix

1. Search for and select artists.
2. Set the track count, artist weights, and optional release filters.
3. Click **Generate mix** and remove any unwanted tracks.
4. Refresh devices, select your Spotify device, and click **Play mix**.
5. Save the blend in your browser or save the queue as a private Spotify playlist.

If no devices appear, play a track in Spotify and refresh devices. Playback
requires the appropriate Spotify account and app permissions; see the
[Spotify Development Mode requirements](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).

Saved blends and recent tracks stay in your browser. Restarting the backend
requires signing in again. If startup fails, check that ports 5173 and 8000 are free.

## Checks

With the Docker services running:

```bash
docker compose exec -T backend python -m unittest discover -s tests -v
docker compose exec -T frontend npm run lint
docker compose exec -T frontend npm run build
```

## Optional local address (Mac)

Run `./setup-local-host.sh` to use **http://artistblender.local** on this Mac.
It asks for your administrator password to update `/etc/hosts` and requires port
80 to be free. Keep Spotify's redirect URL as `http://127.0.0.1:8000/callback`,
and sign in again at the new address.

For later starts and stops:

```bash
docker compose -f compose.yaml -f compose.local.yaml up -d --build
docker compose -f compose.yaml -f compose.local.yaml down
```

To return to the standard address, stop the custom setup and run
`docker compose up -d --build`.

## More information

- [Features and limitations](FEATURES.md)
- [CI/CD setup and deployment](CI_CD.md)
