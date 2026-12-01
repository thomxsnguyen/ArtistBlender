# ArtistBlender CI/CD pipeline plan

## Status and scope

This is a proposed pipeline, not an installed or running workflow. No CI workflow,
deployment target, registry connection, or production credentials were added as
part of this documentation request. The repository currently provides Docker
Compose for local development and npm scripts for frontend linting and building.

## Proposed flow

1. A pull request runs frontend checks, backend checks, and container builds.
2. A merge to the default branch repeats the checks and publishes versioned images.
3. The published images deploy to staging and undergo smoke checks.
4. A release promotes those same image digests to production.
5. Failed verification triggers rollback to the previous known-good digests.

GitHub Actions is the suggested workflow runner if the repository is hosted on
GitHub. Deployment implementation depends on the hosting platform selected.

## Continuous integration

Run on pull requests and pushes to the default branch. Cancel superseded checks
for the same branch and use read-only repository permissions by default.

| Job | Commands or behavior | Pass condition |
| --- | --- | --- |
| Frontend | Node 22; `npm ci`, `npm run lint`, `npm run build` inside `client` | All commands exit successfully |
| Backend syntax | Python 3.11; `python -m py_compile app.py commands.py config.py` | Files compile successfully |
| Backend dependency check | Install `requirements.txt` in an isolated runner; run `python -m pip check` | Installed dependencies are consistent |
| Backend tests, once added | Run tests with mocked Spotify responses | Balance, deduplication, session, and device cases pass |
| Compose validation | Supply dummy credentials and run `docker compose config --quiet` | Configuration is valid |
| Container builds | Build backend and frontend images | Both images build successfully |
| Integration smoke check | Start Compose with dummy credentials; request `/` and `/api/profile` on port 5173 | Frontend returns 200; unauthenticated API returns 401 |

Lint and build commands already exist, but their passing status must be established
when implementing CI. There is no automated test suite configured for this plan
to invoke yet. Syntax checks do not replace behavioral tests.

Use dummy Spotify credentials for CI. Tests must mock upstream calls rather than
log in to real user accounts. Always tear down Compose, including after failures,
and retain sanitized logs for diagnosis.

## Container publishing

- Publish only after required checks pass on a trusted default-branch commit or
  release tag. Pull requests must not receive publishing credentials.
- Tag each backend and frontend image with the commit SHA.
- Record immutable image digests in the deployment record; deploy matching images
  from the same commit.
- Scope registry write permissions to the publishing job.
- Keep credentials out of build arguments, image layers, and logs.

## Production prerequisites

The current `client/Dockerfile.dev` runs a development server. Before public
deployment, add a production frontend image that builds `client/dist` and serves
it through a production HTTP server with `/api` forwarding to the backend and
appropriate client-side route fallback.

Also complete these changes before enabling production deployment:

- Make the post-login frontend URL configurable; it currently points to loopback.
- Configure HTTPS, the production OAuth callback, allowed origins, and cookies.
- Separate the Flask session secret from Spotify's client secret.
- Implement isolated per-user token storage and validate OAuth state.
- Add a lightweight health endpoint suitable for readiness checks.
- Define persistence, backup, and migration handling if saved blends are added.

## Continuous deployment

### Staging

Deploy the exact images published by the successful build. Inject environment
variables at runtime, wait for readiness, and verify the frontend and API routing.
Test the Spotify authorization flow with a designated test account through a
manual smoke check unless a secure automated approach is established.

### Production

Promote the staging-tested image digests on an approved release. Serialize
production deployments to avoid overlapping updates. Verify HTTPS, frontend
availability, backend readiness, and unauthenticated API behavior after rollout.
Keep the previous deployment available until verification completes.

### Rollback

If readiness or smoke checks fail, redeploy the previous backend and frontend
digests together. Retain the failing revision's sanitized logs. Future database
changes must preserve rollback compatibility or provide a separate recovery plan.

## Runtime configuration

| Variable | Purpose | Handling |
| --- | --- | --- |
| `CLIENT_ID` | Spotify application identifier | Runtime configuration |
| `CLIENT_SECRET` | Spotify application credential | Secret store; never commit |
| `REDIRECT_URI` | Registered OAuth callback | Environment-specific runtime configuration |
| `PORT` | Backend listening port | Runtime configuration |
| `CORS_ORIGINS` | Additional permitted browser origins | Explicit environment-specific allowlist |
| `API_PROXY_TARGET` | Backend destination for the current Vite development proxy | Local Docker configuration; replace with production proxy configuration |

Frontend redirect configuration and an independent session secret are proposed
changes, not existing environment variables. Define their names when implemented.

## Completion checklist

- Add workflow files and make required checks pass.
- Add meaningful backend and frontend tests.
- Create and validate production container serving and health checks.
- Choose the container registry and staging/production hosts.
- Configure runtime secrets and environment-specific Spotify settings.
- Exercise staging deployment and rollback before enabling production promotion.
