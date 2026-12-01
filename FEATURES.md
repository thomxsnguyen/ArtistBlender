# ArtistBlender implemented features

## Mix creation

- Search Spotify artists with a 300 ms debounce, stale-request cancellation,
  keyboard navigation, no-results feedback, and visible touch removal controls.
- Select up to ten artists and keep selections after generating or playing a mix.
- Generate between 1 and 100 tracks with equal artist representation by default.
- Set artist weights from 1 to 5; redistribute unused shares from small catalogs.
- Deduplicate track URIs and recording metadata; normalize remastered title variants.
- Prefer tracks not included in the last 500 played selections in this browser,
  falling back to recent tracks when catalogs are too small.
- Include/exclude compilations and filter live/remix titles.
- Paginate releases and album tracks; cache catalogs for 15 minutes with a
  100-entry cap to reduce repeat API fetching.
- Preview the generated queue and remove tracks before starting playback.
- Explain when fewer tracks are available than requested.

## Interface

- Original black two-panel layout with the artist builder on the left and playback on the right.
- Original artist cards and rounded search, with green primary pill buttons, outlined secondary actions, compact filter states, and consistent input styling.
- Mix settings, saved blends, queue preview, and device selection remain available.
- Responsive stacked layout for smaller screens, visible keyboard focus, and
  reduced-motion support.

## Playback and reuse

- Select an available Spotify device and refresh the device list.
- Start playback on that device and use play, pause, next, and previous controls.
- Show current track metadata and artwork, polling without overlapping requests.
- Save, restore, replace, and delete named blends in browser storage, including
  track count, weights, and filters.
- Save the preview queue as a private Spotify playlist and open it in Spotify.
- Display actionable API errors, including reconnect and unavailable-device states.

## Authentication and operation

- Spotify authorization code login with single-use OAuth state validation.
- Server-side token storage isolated by session; refresh expired tokens through
  SpotifyOAuth and clear tokens on logout.
- Independent session signing secret via `SESSION_SECRET`, with a random
  process-lifetime default for local development.
- Configurable `FRONTEND_URL`, `REDIRECT_URI`, origins, and secure cookie settings.
- `/health` endpoint, Docker Compose local startup, and production frontend image.
- Current Spotify Development Mode search limits and playlist endpoints.
- Automated algorithm and mocked API tests in `tests/test_app.py`.

## Changes and commits

Docker startup, feature implementation, and CI/CD are committed separately using
short descriptive messages consistent with the repository history. See `git log`.

## Demo limitations

- Spotify login, account access, an available device, and upstream availability
  are necessary for real music playback. Automated tests mock Spotify.
- Deduplication uses ISRC when supplied, otherwise normalized title plus artist
  IDs. Metadata differences can still leave equivalent recordings in a mix.
- Live/remix filtering uses titles and cannot identify unlabelled versions.
- Queue preview is the generated mix, not a live synchronized Spotify queue.
- Saved blends and history are browser-local, not synchronized between accounts
  or devices. Generated queues are not persisted across reloads.
- Tokens are held in memory for the demo's single backend worker. A restart
  requires login; horizontal scaling requires a shared token store.
- First-time large-catalog mixes can take time and encounter Spotify rate limits.
- Backend tests, frontend lint/build, and Docker smoke checks do not replace a
  real-account sign-in and playback rehearsal before presenting.
