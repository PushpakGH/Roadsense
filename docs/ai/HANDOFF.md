# Handoff — next coding agent

Use `docs/CONTEXT_INDEX.md` and `docs/START_HERE.md`; context is intentionally split by concern. Do not repeat completed browser checks unless code changes affect them.

## Current workflow

React route view → Express API → MongoDB survey/job/observation/issue/review records; video inference delegated to local FastAPI ONNX service. Capture uses `POST /api/surveys`, optional GPS CSV, `POST /api/surveys/:id/process`, job polling, then detail/review/export. Summary, issue search and report endpoints are implemented.

## Next work, in order

1. Run auth integration coverage against isolated workspace fixtures for unauthenticated denial, reporter ownership, inspector review, admin invitations/deactivation, cross-workspace IDOR, and private media/evidence access. Never point destructive fixtures at the shared local database.
2. Verify responsive UI at 320/390/768/desktop widths and keyboard operation of map selection and review controls. The in-app browser only exposed a desktop-size viewport in the last check.
3. Verify WebM upload and browser camera/GPS recording on a supported phone with a matching track; assess real-drive timestamp alignment.
4. Add persistent cross-survey issue identity with route-overlap rules and explicit human handling for ambiguous matches.
5. Add a repair-status workflow and before/after evidence. Never equate detector absence with repair; require human confirmation and route coverage.
6. Build/label a local test set and report precision/recall by conditions before operational claims.
7. Add production object storage, durable worker/retry and retention/delete controls; then validate the free-tier demo topology. No public deployment has been made; no hosting credentials or object-storage adapter are configured.
8. Add verified road-segment map aggregation from authoritative road geometry rather than coloring segments from sparse candidate pins.

Auth-enabled deployment requires `AUTH_ENABLED=true`, a repeatable first-admin bootstrap, trusted origins, HTTPS cookies and private storage. Local auth-disabled mode remains loopback-only. Do not check in `.env`, uploads, evidence, MongoDB files, local model weights or runtime artifacts. See `docs/PRODUCTION_PLAN.md`.
