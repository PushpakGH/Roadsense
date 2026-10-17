# Handoff — next coding agent

Use `docs/CONTEXT_INDEX.md` and `docs/START_HERE.md`; context is intentionally split by concern. Do not repeat completed browser checks unless code changes affect them.

## Current workflow

React route view → Express API → MongoDB survey/job/observation/issue/review records; video inference delegated to local FastAPI ONNX service. Capture uses `POST /api/surveys`, optional GPS CSV, `POST /api/surveys/:id/process`, job polling, then detail/review/export. Summary, issue search and report endpoints are implemented.

## Next work, in order

1. Verify WebM upload and browser camera/GPS recording using a supported camera device and matching timestamped track; assess real-drive timestamp alignment.
2. Add persistent cross-survey issue identity with route-overlap rules and explicit human handling for ambiguous matches.
3. Add a repair-status workflow and before/after evidence. Never equate detector absence with repair; require human confirmation and route coverage.
4. Build/label a local test set and report precision/recall by conditions before operational claims.
5. Plan production auth/roles, multi-tenant isolation, retention/delete controls, object storage and a durable worker queue.
6. Add verified road-segment map aggregation from authoritative road geometry rather than coloring segments from sparse candidate pins.

The project remains unauthenticated and loopback-only. Do not expose ports. Do not check in `.env`, uploads, evidence, MongoDB files, local model weights or runtime artifacts. Git was initialized at the user's request; commits require Git metadata write access to `.git`.