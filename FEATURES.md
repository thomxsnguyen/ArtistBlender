# ArtistBlender features

This document separates functionality present in the repository from proposed
improvements. The improvements discussed below have not been implemented.

## Existing application functionality

| Feature | Current behavior | Main files |
| --- | --- | --- |
| Spotify login | Redirects to Spotify authorization and processes the callback | `app.py`, `config.py` |
| Profile and logout | Shows the signed-in user's name and picture; clears the app session on logout | `app.py`, `client/src/App.tsx` |
| Artist search | Searches Spotify with a 300 ms debounce and displays artist names and images | `client/src/components/SearchContainer.tsx`, `app.py` |
| Artist selection | Adds multiple artists, prevents duplicate selections, and supports removal | `client/src/components/SearchContainer.tsx` |
| Blend generation | Retrieves artist releases, collects tracks, shuffles them, and starts up to 25 tracks | `app.py` |
| Playback destination | Uses the first device returned by Spotify; reports when no device is found | `app.py` |
| Playback controls | Supports play, pause, previous, and next | `client/src/components/PlaybackControls.tsx`, `app.py` |
| Now playing | Displays track and artist information and album artwork; polls every five seconds | `client/src/App.tsx`, `app.py` |
| Loading and error feedback | Shows loading states and blend errors | `client/src/App.tsx` |

## Changes implemented during this setup

- Added `compose.yaml` to start the Python backend and React frontend together.
- Added `client/Dockerfile.dev` using Node 22 and the npm lockfile.
- Configured the frontend proxy through `API_PROXY_TARGET` so it can reach the
  backend container while preserving local development defaults.
- Exposed the frontend at `http://127.0.0.1:5173` and backend at
  `http://127.0.0.1:8000`.
- Added `.env.example` for Spotify credentials and the callback URI.
- Updated Docker exclusions for environment files and client build artifacts.
- Updated Git exclusions to allow committing `.env.example`.
- Documented Docker setup in `README.md`.

The existing backend Dockerfile installs Python dependencies inside the image.
Users do not need to activate a local virtual environment or install them manually.

## Proposed functionality, in implementation order

| Priority | Feature | Acceptance criteria |
| --- | --- | --- |
| 1 | Balanced artist sampling | Allocate tracks evenly across selected artists where catalogs allow; define redistribution when an artist has too few tracks |
| 1 | Deduplication | Prevent repeated track IDs and identify equivalent recordings across releases where metadata permits |
| 1 | Persistent selections | Keep selected artists after playback starts and allow editing and reshuffling |
| 1 | Device picker | Show available devices, allow an explicit choice, and use that destination for playback actions |
| 1 | Actionable errors | Display reconnect, unavailable-device, and retry guidance instead of console-only failures |
| 2 | Queue preview | Show the generated track list and allow removal before playback |
| 2 | Saved blends | Save named artist combinations and restore or delete them |
| 2 | Artist weights | Allow adjustable representation with clear defaults |
| 2 | Mix length | Allow a validated track count and explain when fewer tracks are available |
| 2 | Recent-song avoidance | Track recent selections and reduce repetition with an explicit fallback for small catalogs |
| 3 | Release filters | Offer live, remix, and compilation preferences and explain metadata limitations |
| 3 | Save as playlist | Create a Spotify playlist from the final mix after requesting the necessary authorization |

## Reliability and accessibility work still needed

- Cancel stale search requests and add no-results and retry states.
- Wire request cancellation into the authentication timeout.
- Handle expired sessions consistently across API calls.
- Review per-user token storage and OAuth state validation before multi-user use.
- Use a separate application session secret.
- Cache catalog responses with expiry and respect upstream retry instructions.
- Support keyboard navigation, accessible icon labels, and visible touch controls.
- Add focused automated tests for blend balance, duplicates, sessions, and devices.

## Current limitations

Selections clear after a successful blend. Large catalogs can dominate a mix.
Duplicate recordings can appear, album-track pagination is incomplete, and some
playback failures only reach the console. The Docker frontend runs Vite's
development server; it is a local development setup.
