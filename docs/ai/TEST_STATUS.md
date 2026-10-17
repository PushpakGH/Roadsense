# Verification record — 2026-10-17

## Current phase

- Detection report: `npm run build`, `node --check apps/api/src/server.js`, and `git diff --check` passed.
- Browser report check on a saved synthetic video survey reconciled 8 observations, 1 grouped candidate, 4/4 processed/sampled frames, 8/8 GPS matched detections, 1 confirmed review and its note. Confidence appeared as model confidence. Precision/recall remained unavailable with the reason shown. The CSV and print actions rendered.
- The first browser pass found a missing `await` on the review history query; fixed, then reloaded the report successfully. No stored survey data was changed.
- Auth helper coverage: `npm --workspace apps/api test` passed six checks for scrypt verification, secret hashing, malformed cookies, origin/role denial, workspace/owner filter integrity, and reporter path denial. This is helper-level coverage; the full route matrix still needs isolated Mongo fixtures.
- UI: build passed after the map workspace and shared Button variant component changes. Browser QA verified candidate-list selection updates the selected candidate and evidence link. Controlled 320/390/768 viewport and physical phone checks are still outstanding.
- Auth outage behavior now fails closed in the browser: inability to fetch `/auth/session` remains on the sign-in view. API route-level auth behavior remains unverified without an isolated Mongo integration fixture.
- Auth integration: `npm --workspace apps/api run test:integration` passed with an isolated `roadsense_auth_integration_*` MongoDB database. It verified unauthenticated denial, reporter ownership and map denial, cross-workspace survey/media denial, inspector review, admin invite/accept/deactivate, revocation and expired-session denial. This needs an unrestricted local MongoDB socket; in the restricted shell it is intentionally skipped rather than pointed at shared records.

- `npm run build` — passed after the multi-view UI and camera/WebM form changes (Vite 6.4.4, 1622 modules).
- `node --check apps/api/src/server.js` — passed after API summary/issues/analytics and WebM handling changes.
- Browser workflow — overview, survey list, new survey form, map, review queue, analytics, repeat-drive comparison and service status loaded. Map showed GPS route segments with nearby candidate-priority coloring; routes are simplified to at most 600 points for display. Survey detail rendered actual saved video, saved evidence image, grouped candidate, confidence/location and review actions. Repeat-drive comparison returned an observed-in-both match for two saved smoke records.
- Browser camera was not started, so no camera/location browser permission was requested. Physical-device capture and WebM decode remain unverified.
- Direct PowerShell requests to localhost were blocked by sandbox socket policy in this phase; the browser did successfully consume the new API-backed routes.

## Prior plumbing checks (before current UI phase)

- Model CPU smoke: local pothole ONNX returned 2 detections on `fixtures/road-sample-2.jpg`; this is not accuracy evaluation.
- Image API-to-Mongo-to-vision smoke: saved one frame, two GPS-matched observations, one grouped issue.
- Synthetic MP4 smoke: four sampled/inferred frames, eight observations and one grouped issue; evidence retrieval, persisted review and CSV export succeeded. The two-second clip repeats a still image.
- Python compile and service startup/health were previously verified.

## Not established

No representative labeled precision/recall, model transfer, real road footage/GPS accuracy, physical phone capture, persistent repeat-pass identity, verified repairs, or production readiness.

## Storage and deployment preparation (2026-10-17)

- `npm run build` passed (Vite 6.4.4, 1623 modules); six API helper tests passed; Node syntax checks and `git diff --check` passed.
- Isolated auth route matrix passed again with temporary generated MongoDB database and media fixtures. The default restricted-shell attempt skipped because loopback MongoDB was denied; the explicitly escalated run passed and dropped its generated database.
- `services/vision/download-model.py` passed against the installed file and exact pinned SHA-256.
- Browser reload at `http://127.0.0.1:5173/map` loaded the workspace and reported API/database connected. An extra dev server briefly picked `5174`; it was stopped.
- Docker CLI exists, but Docker Desktop's Linux engine is unavailable. No image build was attempted successfully. No live R2, Atlas or Render credentials are configured; storage adapter behavior against the provider and hosted end-to-end flow remain unverified.
- Deployment files use private object storage and same-origin UI/API sessions. Render free-tier cold starts and vision memory fit remain uncertain; treat the blueprint as a deployable starting point, not evidence of a working public deployment.

## Auth lockout and field-test readiness (2026-10-17)

- Expanded the isolated integration matrix to check CSRF rejection, untrusted login origin returns 403, invite token cannot be reused, logout revokes immediately, eight failed sign-ins trigger 429 with `Retry-After`, plus the existing workspace/role/media/session cases. The first new run exposed CORS returning 500 for an untrusted origin; fixed it to deny CORS without an internal error, then the full matrix passed.
- Login failures are bounded by source IP and email, expired map entries are pruned, memory is capped, and unknown accounts take the scrypt path to reduce account-enumeration timing differences. Counters are process-local; a scaled deployment needs a shared store.
- Local DB account count is zero (no users/admin). Initial admin setup is a hidden-password CLI bootstrap; there is no safe pre-seeded password.
- Road capture instructions now specify HTTPS, a securely mounted phone/passenger operator, short test clips, GPS/track caveats and manual review. Public field test remains blocked on a pushed Git repo and Render/Atlas/R2 setup.
- Attempted to start Docker Desktop; the engine remains unavailable/permission-denied to this runtime, so the Docker images were not built.

## Local role onboarding (2026-10-17)

- Added a first-admin setup form gated by `AUTH_ENABLED=true`, `ALLOW_LOCAL_AUTH_SETUP=true`, non-production mode, loopback bind and loopback request address. It closes after an active admin exists; production still has no open setup route.
- Admin workspace now describes Reporter, Inspector and Admin page access and explains that local invitations are copied/accepted manually because email is not configured.
- `npm run build` passed (Vite 6.4.4, 1623 modules); API helper tests passed (6/6); `node --check` and `git diff --check` passed.
- Isolated auth integration passed (1/1) with checks for first-admin setup availability, untrusted-origin rejection, successful first-admin creation, setup closure and rejection of a second initial admin, plus the prior role/session/invitation/security matrix.
- Browser reload at `http://127.0.0.1:5173/` visibly reached “Create the first admin”. User credential entry remains a handoff; no Reporter/Inspector login session was created during this turn.
