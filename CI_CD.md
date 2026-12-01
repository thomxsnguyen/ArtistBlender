# ArtistBlender CI/CD

## Implemented workflows

`.github/workflows/ci.yml` runs on pull requests, pushes to `main`, and manual
requests. It cancels superseded checks on the same branch.

| Job | Verification |
| --- | --- |
| Frontend | Node 22, locked dependency installation, ESLint, TypeScript and Vite build |
| Backend | Python 3.11 dependency installation, dependency consistency, unittest suite |
| Containers | Compose validation, both development image builds, frontend/API smoke checks, production frontend image build |
| Publish | After all checks pass on main, build and publish SHA-tagged backend and frontend images to GHCR |

Publish uses the scoped GitHub token with package write permission. Pull requests
cannot run publishing. Tests use dummy credentials and mocked Spotify calls.
The `deployment-images` artifact records immutable image digests for both images.

`.github/workflows/deploy.yml` is a manual staging/production deployment workflow.
It checks that the supplied CI run succeeded on main in this repository, downloads
its image artifact, copies the deployment Compose file to the host, and deploys
those exact image digests. Production can promote the same run tested in staging.
Deployments serialize per environment and restore the previous image references
if deployment or smoke checks fail. No remote deployment has been performed.

## One-time GitHub and host setup

1. Push the commits to GitHub and enable Actions and GHCR publishing.
2. Make the frontend, backend, and containers checks required branch checks.
3. Create GitHub environments named `staging` and `production`. Set required
   reviewers on production if approval is desired.
4. For each environment, add these secrets:

   | Secret | Purpose |
   | --- | --- |
   | `DEPLOY_HOST` | SSH host |
   | `DEPLOY_USER` | Deployment user |
   | `DEPLOY_SSH_KEY` | SSH private key authorized on that host |
   | `DEPLOY_KNOWN_HOSTS` | Trusted SSH host-key entries verified separately |

5. On each host, install Docker with Compose v2, create `/opt/artistblender`, and
   give the deployment user access to that directory and Docker.
6. If registry images are private, authenticate Docker on the host with a registry
   token that can read those packages. The workflow does not transmit registry
   credentials to the host.
7. Create `/opt/artistblender/runtime.env`, mode 600, with:

   ```dotenv
   CLIENT_ID=your-real-spotify-client-id
   CLIENT_SECRET=your-real-spotify-client-secret
   SESSION_SECRET=an-independent-random-secret
   REDIRECT_URI=https://your-demo-host.example/api/callback
   FRONTEND_URL=https://your-demo-host.example
   COOKIE_SECURE=true
   HTTP_PORT=5173
   ```

8. Register that exact redirect URI with Spotify. Configure a TLS reverse proxy
   on the host to forward the public HTTPS address to `127.0.0.1:5173`.

Runtime credentials are injected into containers, never passed as build arguments.
`runtime.env` and image-reference files are excluded from Git and backend image
build context. Do not commit live credentials.

## Run a deployment

1. Wait for a successful **checks and images** run on main.
2. Note its Actions run ID and confirm the image artifact exists.
3. Run **deploy verified images**, select staging, and supply that run ID.
4. Sign in with a designated test account and rehearse search, generation, device
   selection, playback, and playlist saving.
5. Run the same workflow for production with the same successful run ID.

The workflow verifies local HTTP availability, proxied backend health, and a 401
for unauthenticated profile requests. A real Spotify flow remains a manual check.
HTTPS and DNS also need checking through the public hostname after deployment.

## Rollback and limits

The host retains `current-images.env` and `previous-images.env`. Failed rollouts
restore the previous pair when one exists. A failed first deployment has no prior
version to restore and requires correction. Manual rollback can use:

```bash
cd /opt/artistblender
cp previous-images.env images.env
docker compose --env-file runtime.env --env-file images.env -f compose.deploy.yaml up -d --wait
cp images.env current-images.env
```

Tokens are in memory and require login after a restart or deployment. Keep one
backend worker for this demo. There is no database migration or persistent
server-side data in this implementation.

## Local validation

Frontend lint/build, backend unittest, Docker builds, and HTTP smoke checks can
run locally. GitHub image publication, environment approvals, SSH deployment, and
rollback on a real host require the account and host setup above. These remote
steps cannot be verified solely by running Compose on a laptop.
