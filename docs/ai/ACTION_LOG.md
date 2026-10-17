# Action log

## 2026-10-17 — product workflow phase

- Initialized Git at the user's request; commit initially blocked because sandbox denies writing `.git/index`.
- Replaced single-screen sample dashboard with separate data-backed product views for overview, surveys, create, detail, city map, queue, activity reports, repeat-drive comparison and service status.
- Added API routes for dashboard summary, enriched issue listing and analytics aggregates.
- Survey detail includes saved clip playback, candidate evidence frames, jump-to-time, GPS context, persisted review/note and CSV export.
- Added browser-camera recording to muted WebM, 30-second maximum, and explicit opt-in GPS capture converted to the existing CSV format.
- Enabled WebM file signature/MIME validation in API; OpenCV video path is shared with MP4.
- Reviewed supplied registry JSON as metadata; documented why custom components remain the safer fit.
- Added a context index and updated product/architecture/contracts/design/model continuation docs.
- `npm run build` and Node syntax check passed. Browser verified live view navigation and a repeat-drive match. Camera hardware not tested.
- Added GPS survey-route polylines to the map; segments near candidate GPS points inherit candidate visual-priority color and other segments remain neutral. Verified live route counts and map rendering. This is not an authoritative road-condition layer.

## 2026-10-17 — access and map usability phase

- Added opt-in Reporter, Inspector and Admin accounts with scrypt credentials, session cookies, CSRF/origin validation, workspace and reporter ownership scopes, expiring invite links, member controls, password change and initial-admin/data bootstrap.
- Added role-aware navigation and sign-in/invite/admin/account pages; made the browser fail closed when auth session lookup is unavailable and clarified the service-status page.
- Refined typography and map selection/search/filter/route controls; added a small local Button variant component. The user-supplied registry JSON files were metadata, not installable components; no Aceternity dependency was introduced.
- Updated production plan, README, focused architecture/contracts/design notes and portable agent handoff. Deployment remains open because the app has no private object-storage adapter or hosting credentials.
- `npm run build`, `node --check` for API and bootstrap, six auth helper tests and `git diff --check` passed. Browser report and desktop map flows were checked earlier; isolated auth route matrix, target viewport checks and physical phone behavior remain open.

## 2026-10-17 — authorization integration gate

- Added an isolated MongoDB integration test that launches a disposable API, generated workspace/users/surveys/media and a uniquely named database. It passed for unauthenticated denial, Reporter ownership, Inspector review, Admin invitation/deactivation, cross-workspace isolation, private media, session revocation and expiry.
- Corrected the production plan to describe the implemented scrypt password hashing rather than Argon2id. Durable job processing, object storage and a public demo deployment remain open.

## 2026-10-17 — deployment preparation and local recovery

- Added an AWS SDK S3-compatible private media adapter. API uploads persist under `uploads/`, evidence/video use authenticated proxy routes, and range requests support browser seeking; vision downloads source files and stores sampled evidence frames in the same bucket.
- Added a production container that builds React and serves it with Express on one origin, and a separate authenticated Python vision container. The detector image downloads the pinned model and checks SHA-256 at build time. Added Render Blueprint and Atlas/R2/Render setup guide.
- Tightened production config for persistent media, shared vision token, secure same-origin cookies and database readiness. Updated `.env.example` and portable context/handoff docs.
- Verification: web build, six API helper tests, Node syntax, diff check, isolated auth route matrix and local model checksum passed. Browser reload recovered RoadSense at `127.0.0.1:5173`.
- Remaining gates: Docker Desktop engine was unavailable, hosted provider credentials/Git remote are not connected, real R2 integration and hosted workflow remain untested, and free-tier model memory is uncertain.

## 2026-10-17 — auth edge cases and road-test handoff

- Strengthened login throttling with separate source/email limits, bounded/expired in-process state and equal-cost dummy scrypt verification for unknown users. Production reads Render's forwarded client IP behind one trusted ingress hop.
- Expanded Mongo integration to assert CSRF rejection, untrusted Origin denial, one-time invite use, logout revocation and throttling. The new origin test surfaced a CORS error-path 500; CORS now omits approval for untrusted origins and the login route returns the intended 403. Full auth matrix passed.
- Added a safe first-road-test sequence: HTTPS phone access, stable mount, passenger operator, short GPS-enabled drive, evidence/report review and clear detection/coordinate limitations.
- Confirmed the local RoadSense database has no user accounts/admin. Bootstrap remains interactive and prompts for a chosen password rather than seeding a default.
- Public deployment still awaits a Git remote, Render/Atlas/R2 accounts/config and a Docker engine capable of building the images.
