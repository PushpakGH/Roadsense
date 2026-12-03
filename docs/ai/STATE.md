# Current state — 2026-12-03

## CivicFix current hardening — 2026-12-03

Implemented stable first-load globe layout, accurate loading/empty/error states, Insights scrollbar fix and screened report captions. Added shared Mongo auth rate limits, safe index/connection lifecycle, patched dependencies, Node 24 LTS, safe error logs/request IDs and security headers. Local evidence: 239 API tests, 10 frontend tests, build, phone/tablet/desktop inspection, delayed-load/failure recovery and photo-to-resolution/reopen browser journey. See docs/civicfix/TESTING_REVIEW.md for the audit and real-production operational gates. Ready Preview dpl_J47NZaGuxt798E3bXPhX753KrCXQ now serves the exact submitted URL through the stable alias; hosted health/auth/CSP/captions/assets passed and provider credentials/data were preserved. Details and rollback: apps/api/CIVICFIX_DEPLOY.md. Older checkpoints below remain historical.

## CivicFix deployment

Testing recommendations integrated and deployed on 2026-12-03: officer Trends/hotspots, queue priority/due/overdue, owner seven-day Not fixed/reopen flow, officer reopen alerts, photo-evidence labels/counts and corrected seeded clusters. Local verification: 230 API tests, 3 preview-metric tests, build, real photo→resolution→reopen journey and responsive/Hindi/dark/failure states passed. The hosted photo→assignment→resolution→reopen→officer-alert journey also passed on the submitted URL; temporary test accounts were then deactivated. Use `npm run civicfix:preview` for an isolated real-API demo; see [TESTING_REVIEW.md](../civicfix/TESTING_REVIEW.md).

CivicFix is deployed as one Vercel project with Express API and Vite frontend services. The main submitted URL is https://civicfix-14ssiuwmu-binary-owl4.vercel.app. Its host-specific project CDN rewrite forwards to a stable alias targeting verified Preview deployment `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh` (feature commit `c30c655`). Atlas and Cloudinary health both pass. A real Chrome test on that exact hostname saved a labelled report with a photo, displayed it after reload and verified anonymous access was denied for the private image. Matching existing Cloudinary settings were applied privately to the ignored local environment and Vercel Preview. See the [CivicFix deployment guide](../../apps/api/CIVICFIX_DEPLOY.md) for current verification and release routing. CivicFix role/phase context lives in [START_HERE.md](../civicfix/START_HERE.md); RoadSense notes below describe the earlier baseline.

## Runtime

The root `npm run dev:local` launcher now starts MongoDB on loopback with ignored database/log files under `storage/`, then starts the web app and API. It requires an installed MongoDB Community Server and local `apps/api/.env`. First run presents one-time local admin setup; subsequent runs show MongoDB-backed email/password login. Admin invitations create role-specific accounts.

Auth usability update: `/register` handles first-admin setup or role-invite acceptance; `/register-admin` and `/accept-invite` remain legacy aliases. When an admin already exists, `/register` explains how to reset/sign in and invite other roles instead of showing a dead-end error. If an active admin forgot their password, `/recover-admin` resets it from the local laptop and revokes existing sessions. Local setup/recovery/invited accounts/password changes accept 8–128 character passwords. Post-auth landing pages are Admin `/admin`, Inspector `/review`, Reporter `/surveys`.

RoadSense has a complete local/no-cloud configuration path documented in [LOCAL_FIELD_TEST.md](../LOCAL_FIELD_TEST.md). Local `apps/api/.env` enables authentication, loopback-only first-admin setup, and local disk media. The ONNX model and Python environment are already present. The prior browser showed the first-admin setup page; direct live reachability could not be checked from this turn because shell loopback requests are blocked by the sandbox. The user must choose and submit their own admin password in that browser; do not enter credentials for them. Reporter and Inspector test accounts still need to be invited after admin setup.

This session's shell cannot make direct requests to loopback because of sandbox socket restrictions. A duplicate Vite dev server briefly selected port `5174` and was stopped. The existing browser app remains on port `5173`. Vision readiness was shown before auth changes, but repeat the local service-status check after admin setup and before field use.

MongoDB account counts on 2026-10-17 were zero users and zero active admins in the default workspace. Initial-admin setup can now be completed in the local browser, or through the hidden-password bootstrap CLI. Never insert a default password.

## Implemented product views

- Per-survey report shows job history/errors and frame counts, observation vs candidate totals, review and visual-priority distributions, GPS match coverage, confidence summary, evidence-linked candidate register, print layout and per-observation CSV.
- Auth adds Reporter, Inspector and Admin roles; scrypt passwords, CSRF-protected revocable sessions, invite acceptance, member controls, workspace filters and reporter ownership filters, plus a repeatable first-admin/data migration CLI and local-only first-admin browser setup.
- Updated field typography and a map workspace with searchable/filterable candidates, synchronized marker/list selection, route visibility, fit/reset controls and responsive stacking on narrow screens.
- UI base uses system typography, touch-sized actions, report print styles, and a CSS-backed Button variant component following shadcn's API convention. Supplied catalogs remain metadata, not copied source.
- Authenticated startup requires MongoDB and a completed bootstrap; if the browser cannot load auth state, it stays on the sign-in view instead of falling back to local public mode. The setup page now accurately reflects remaining durability and evaluation gaps.

- Operations overview and saved survey table use live Mongo-backed summary data.
- Survey list and detail with uploaded clip playback, timestamp navigation, grouped evidence frames, GPS/camera location context, review notes/decisions and CSV export link.
- Upload survey page accepts JPG/PNG/MP4/WebM (50 MB); video sampled at 2 FPS, up to 30 sec.
- Phone browser capture records muted WebM, up to 30 sec. GPS is optional and opt-in when capture begins; points are written as video-relative CSV.
- Road map shows survey GPS paths; route segments near a candidate are colored by image-size priority, neutral segments have no nearby candidate (not proof the road is clear), and candidate pins filter by review status.
- Review queue shows evidence and saves a human confirm/reject with note.
- Field reports aggregate saved survey, issue, review and visual-priority counts.
- Repeat-drive compare links candidate points within 25 m and labels results as observed in both/only earlier/only later; no absent candidate is called repaired.
- Local service-status view shows API, DB, model, limits and prototype constraints.
- API exposes `/dashboard/summary`, `/analytics`, and enriched `/issues` list routes.

## Checks performed for this phase

- `npm run build`, API/bootstrap `node --check`, six API auth-helper tests and `git diff --check` passed after auth and map implementation. The isolated MongoDB integration route matrix also passed outside the restricted shell sandbox. Rerun affected checks after subsequent edits.
- Browser map loaded live candidates/routes and synchronized list selection to the selected candidate/evidence link. Browser report reconciliation is documented in `docs/ai/TEST_STATUS.md`.
- Responsive CSS switches map/results to a single column at narrow widths; controlled 320/390/768 viewport verification is still outstanding.
- In-browser navigation verified overview, survey list, survey detail/evidence, create form, map, review queue, analytics, repeat-drive compare output, and service-status page against actual local data. Comparison successfully matched two smoke survey detections at zero meters.
- Camera capture was not exercised on a physical device; actual browser permissions and WebM codec support depend on device/browser.

## Scope

Working local product prototype, not a production municipal service. Pothole class only. No labeled local evaluation or accuracy metrics. Cross-survey matching is transient and GPS-only; no persistent issue identity or repair workflow. Route segment condition is not established by candidate markers. Durable jobs/retries, retention/delete controls and external deployment are incomplete. Auth is opt-in via `AUTH_ENABLED=true`; bootstrap is in README. Its isolated route matrix passed, but every later protected route must be added to that test. The production readiness plan is `docs/PRODUCTION_PLAN.md`. See `docs/ai/KNOWN_ISSUES.md`.

Deployment prep now includes S3-compatible private media support, Dockerfiles for API/web and vision, pinned model download/checksum verification, Render blueprint and account setup guide. The React app and API share one production origin. Docker builds and hosted storage/inference are not verified because Docker's engine is unavailable to this runtime and cloud credentials/remotes are not connected. Free-tier vision may exceed memory limits. See `docs/DEPLOYMENT.md`.

Auth route verification now also covers CSRF rejection, untrusted origin denial, one-time invite use, logout, session revocation, login lockout and unknown-account timing path. The API build, unit tests, integration test, Python syntax and model checksum have passed. GitHub is connected in the app, but there is no Git remote; Atlas and Render remain unconnected. Cloudflare R2 credentials are intentionally not configured. The user wants local storage for now while preserving the hosted option; never send secrets in chat.
