# Handoff — next coding agent

Use `docs/CONTEXT_INDEX.md` and `docs/START_HERE.md`; context is intentionally split by concern. Do not repeat completed browser checks unless code changes affect them.

## Current CivicFix handoff — 2026-12-03

Active product is CivicFix. Read docs/civicfix/START_HERE.md, CONTRACT.md and TESTING_REVIEW.md before the historical RoadSense workflow below. Loading/Insights fixes and integrated API hardening are implemented and locally verified (239 API tests on Node 24, 10 frontend tests, build, responsive/failure/real photo workflow). Runtime is Node 24 LTS. Use CIVICFIX_DEMO_PASSWORD with npm run civicfix:preview for disposable real API data. Keep the exact submitted hostname civicfix-14ssiuwmu-binary-owl4.vercel.app through its existing stable-alias rewrite. No hosted database reset, credentials in docs or unreviewed default-branch push. Production operational gaps are explicit in TESTING_REVIEW.md; current ready Preview is dpl_J47NZaGuxt798E3bXPhX753KrCXQ; see apps/api/CIVICFIX_DEPLOY.md for current smoke evidence and rollback. Future Preview deploys must pass VERCEL_PREVIEW_FEEDBACK_ENABLED=0 for build and runtime. Commits are local, not pushed.

## Historical RoadSense workflow

For Windows local development, use `npm run dev:local`; it starts or reuses local MongoDB and then starts web/API. First-run setup creates the admin; normal sign-in uses the email and password stored in MongoDB. See `docs/LOCAL_FIELD_TEST.md` for setup and local data paths.

Auth landing pages are role-specific: Admin `/admin`, Inspector `/review`, Reporter `/surveys`. `/register` is first-admin registration when no active admin exists and accepts role invitations at `/register?token=…`; `/register-admin` and `/accept-invite` remain legacy aliases. When an admin exists, `/register` explains the invite/recovery flow. If the admin is active but forgot their password, `/recover-admin` provides local-only reset and revokes their existing sessions. Password minimum is 8 characters for setup, recovery, invitation activation and password changes.

React route view → Express API → MongoDB survey/job/observation/issue/review records; video inference delegated to local FastAPI ONNX service. Capture uses `POST /api/surveys`, optional GPS CSV, `POST /api/surveys/:id/process`, job polling, then detail/review/export. Summary, issue search and report endpoints are implemented.

## Next work, in order

1. Extend the passing isolated auth integration test when new protected routes are added. It now checks CSRF rejection, untrusted Origin, one-time invites, immediate logout/deactivation, session expiry, private media and login throttling. It uses only a generated `roadsense_auth_integration_*` database and temporary ignored media; never point destructive fixtures at the shared local database.
2. Verify responsive UI at 320/390/768/desktop widths and keyboard operation of map selection and review controls. The in-app browser only exposed a desktop-size viewport in the last check.
3. Verify WebM upload and browser camera/GPS recording on a supported phone with a matching track; assess real-drive timestamp alignment.
4. Add persistent cross-survey issue identity with route-overlap rules and explicit human handling for ambiguous matches.
5. Add a repair-status workflow and before/after evidence. Never equate detector absence with repair; require human confirmation and route coverage.
6. Build/label a local test set and report precision/recall by conditions before operational claims.
7. Build both deployment images. Docker Desktop is installed but its engine is unavailable to the current command runtime. Validate private S3 media upload/range streaming and end-to-end vision with disposable storage.
8. The user currently prefers no-cloud local storage. Verify local service readiness using `docs/LOCAL_FIELD_TEST.md` before a road test. Preserve the optional hosted path and `docs/DEPLOYMENT.md`; GitHub is connected in the app but no Git remote exists, while Atlas and Render are unconnected and R2 has no credentials configured. Only resume hosted setup when the user requests it. Free-tier vision memory is unknown; select a paid inference host if the service does not fit.
9. Add durable queue/retry, retention/delete controls and idempotent report/job recovery.
10. Add verified road-segment map aggregation from authoritative road geometry rather than coloring segments from sparse candidate pins.

The current browser is waiting at the local first-admin setup form. The user must enter their own email/name/password there (never type or request the password in chat); then invite Reporter and Inspector accounts in Workspace access and sign out between their role sessions. Local auth uses loopback-only setup and media remains on disk. Hosted auth still requires trusted origins, HTTPS cookies, a first-admin bootstrap and private media storage. Do not check in `.env`, uploads, evidence, MongoDB files, local model weights or runtime artifacts. See `docs/LOCAL_FIELD_TEST.md`, `docs/DEPLOYMENT.md` and `docs/PRODUCTION_PLAN.md`.
