# CivicFix · Civic issue reporting

## Second hackathon: CivicFix

Residents can report potholes, garbage, streetlights and water leaks, follow a status timeline and dispute a resolution within seven days. Officers assign work, record progress and resolution notes, review priority/due dates and inspect trends/hotspots. Public responses screen contact details, round map points and respect photo publication choices. This is a hackathon prototype, not an official municipal service.

Frontend and Express API run together in one Vercel project with MongoDB Atlas and Cloudinary. [Open the submitted preview](https://civicfix-14ssiuwmu-binary-owl4.vercel.app) · [Current deployment evidence](apps/api/CIVICFIX_DEPLOY.md) · [Testing recommendations and deliberate deferrals](docs/civicfix/TESTING_REVIEW.md).

For team development, **start at [the teammate/agent entry point](docs/civicfix/START_HERE.md)** and [three phases for backend and frontend](docs/civicfix/THREE_PHASES.md). Each role has file ownership and its own progress file. The runtime below retains RoadSense as a historical baseline; its Python/model setup is unnecessary for CivicFix.

## Run CivicFix locally

Requires Node.js 24 LTS and `npm install`. For a disposable seeded demo using the real Express/MongoDB API, with no cloud credentials or existing MongoDB instance needed, run in PowerShell:

```powershell
$env:CIVICFIX_DEMO_PASSWORD = Read-Host 'Choose a local demo password (8+ characters)'
npm run civicfix:preview
```

Open http://127.0.0.1:5191. Sign in as `resident1@demo.local` / `resident2@demo.local` or `officer1@demo.local` / `officer2@demo.local`, using the local password you chose. This starts a fresh disposable MongoDB, 80 synthetic reports, temporary local photo storage and Vite with `VITE_CIVICFIX_DEMO=false`. Ctrl+C removes that process's temporary data; it never resets shared Atlas. The first run may download a MongoDB test binary. Use local test data only.

For persistent development, copy `apps/api/.env.civicfix.example` to `apps/api/.env.civicfix`, set your dedicated database and a persistent JWT secret, then run `npm run civicfix:api`. In another terminal set `VITE_CIVICFIX_DEMO=false` and `CIVICFIX_API_ORIGIN=http://127.0.0.1:3100`, then run `npm run dev:web`. Provision officers with `civicfix:provision-officer` as described in [the API guide](apps/api/CIVICFIX_DEPLOY.md); public registration creates residents only.

Check with `npm run civicfix:test`, `node --test apps/web/test/preview-metrics.test.mjs` and `npm run build`. Use [the testing review](docs/civicfix/TESTING_REVIEW.md) for scope, evidence and remaining work.

## Earlier RoadSense baseline

These instructions are published on the `docs/civicfix-plan` branch; a fork copying only `main` will miss them. See the entry point for exact fork/fetch commands. The existing RoadSense runtime instructions follow.

RoadSense is a local road-inspection workspace for municipal operations teams. It turns road imagery or a short drive recording into reviewable pothole candidates with frame evidence and optional GPS context.

## Start on Windows

For a complete no-cloud setup and phone-video workflow, see [Local field test](docs/LOCAL_FIELD_TEST.md). Local media storage is the default; no cloud account is required.

Requirements: Node.js 24 LTS, Python 3.10+, MongoDB Community Server. Model setup details and checksum are in [the model card](docs/MODEL_CARD.md). The local ONNX file is intentionally ignored by Git.

After installing dependencies and creating `apps/api/.env`, the easiest local start is `npm run dev:local`. It starts MongoDB on loopback using `storage/mongodb` (unless MongoDB is already listening), then starts the API and web app. The first browser visit opens one-time admin setup; create your own admin password there. Sign in with that email and password on later visits. Admins create Reporter and Inspector accounts through one-time invitation links in Workspace access. MongoDB logs are written under `storage/runtime`.

1. Install workspace dependencies with `npm install`.
2. Create `apps/api/.env` from `apps/api/.env.example` if needed.
3. Start MongoDB in its own terminal:

```powershell
New-Item -ItemType Directory -Force storage/mongodb | Out-Null
mongod --dbpath (Join-Path (Get-Location) 'storage/mongodb') --bind_ip 127.0.0.1 --port 27017
```

4. Create the local API configuration from `apps/api/.env.example` if you have not already. Keep `AUTH_ENABLED=true`, `ALLOW_LOCAL_AUTH_SETUP=true`, and `STORAGE_PROVIDER=local` for the laptop workflow. On first open, the local-only setup page creates the first admin; the CLI below is an alternative:

```powershell
npm --workspace apps/api run auth:bootstrap
```

The bootstrap asks for an email and name, then securely prompts for a password without echoing it. It also moves existing local surveys and related records into the default workspace. It can be run again safely. The first admin can invite Reporter and Inspector accounts at **Workspace access**; email is not configured, so accept each copied invite link locally after signing out.

5. Start the web app and API with `npm run dev`.
6. Start the vision service in another terminal:

```powershell
services/vision/.venv/Scripts/uvicorn.exe services.vision.app.main:app --host 127.0.0.1 --port 8000
```

If the vision environment does not exist, create it with `py -3.12 -m venv services/vision/.venv`, then install `services/vision/requirements.txt`. Open <http://127.0.0.1:5173> and sign in. Services bind to loopback in local development.

## Workflows

- **Overview:** saved survey and issue counts, recent field activity.
- **Survey drives:** create and inspect captures, playback video, jump to candidate timestamps, review evidence, export CSV.
- **Create survey:** upload JPG/PNG/MP4/WebM (50 MB limit), or record a muted video from the browser camera. Recording is limited to 30 seconds. GPS capture is optional and requested only after the operator starts recording with the GPS checkbox enabled.
- **GPS track:** optional CSV with `timeSec,latitude,longitude`, relative to the video start. Interpolation only uses bracketing samples no more than five seconds apart. The point represents camera position, not an exact defect location.
- **Road map:** surveyed GPS route segments, colored only where a visual-priority candidate is nearby; GPS-matched candidate markers and review-state filtering. Neutral route segments do not mean verified clear road.
- **Review queue:** inspect saved frame, record a note, confirm or reject.
- **Field reports:** live counts from this database. No accuracy metrics are claimed.
- **Repeat drives:** compare GPS candidate locations within 25 m. A missing candidate is not proof of a repair.

The detector samples video at 2 frames per second and supports potholes only. The app groups detections within a survey by distance/time when GPS is available. Review and map results are stored in MongoDB.

## Scope and limitations

This is a local operations prototype with a production-oriented demo deployment path, not a production municipal service. Authentication with Reporter, Inspector and Admin roles is implemented and has an isolated route-level integration test. Crack detection, persistent cross-survey defect identity, verified road-segment condition, repair confirmation, durable queued jobs/retries, retention controls and measured precision/recall are not implemented. Visual priority is based on bounding-box area; confidence is not physical severity. See [product scope](docs/PRODUCT.md), [model card](docs/MODEL_CARD.md), [known issues](docs/ai/KNOWN_ISSUES.md), and [context index](docs/CONTEXT_INDEX.md).

Authentication uses workspace roles: **Reporter** (submit and inspect own captures), **Inspector** (workspace review, mapping and reports), and **Admin** (all inspection work plus member administration). Passwords use scrypt; browser sessions are revocable and HttpOnly; state changes require CSRF and an allowed Origin. Admin invitations are one-time links valid for 48 hours and are displayed only to the admin; no email service is configured. A user can change their own password from Account. Keep `AUTH_ENABLED=true` before any non-local deployment.

The UI uses React/CSS with accessible custom controls, Vite, Leaflet and Lucide. The provided component registry JSON files were reviewed as metadata references only; see [component library review](docs/COMPONENT_LIBRARY_REVIEW.md). The reviewed plan and deployment trade-offs are in [PRODUCTION_PLAN.md](docs/PRODUCTION_PLAN.md).

## Optional demo deployment

See [deployment instructions](docs/DEPLOYMENT.md) and the Render Blueprint in `render.yaml`. The app/API share one origin; private media is stored through an S3-compatible adapter. A free-tier vision container may exceed available memory and has not been load-tested. Configure accounts and secrets before creating hosted resources; do not use real footage until the full privacy and authorization flow is verified.
