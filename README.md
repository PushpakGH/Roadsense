# RoadSense

RoadSense is a local road-inspection workspace for municipal operations teams. It turns road imagery or a short drive recording into reviewable pothole candidates with frame evidence and optional GPS context.

## Start on Windows

Requirements: Node.js 20+, Python 3.10+, MongoDB Community Server. Model setup details and checksum are in [the model card](docs/MODEL_CARD.md). The local ONNX file is intentionally ignored by Git.

1. Install workspace dependencies with `npm install`.
2. Create `apps/api/.env` from `apps/api/.env.example` if needed.
3. Start MongoDB in its own terminal:

```powershell
New-Item -ItemType Directory -Force storage/mongodb | Out-Null
mongod --dbpath (Join-Path (Get-Location) 'storage/mongodb') --bind_ip 127.0.0.1 --port 27017
```

4. Start the web app and API with `npm run dev`.
5. Start the vision service in another terminal:

```powershell
services/vision/.venv/Scripts/uvicorn.exe services.vision.app.main:app --host 127.0.0.1 --port 8000
```

If the vision environment does not exist, create it with `py -3.12 -m venv services/vision/.venv`, then install `services/vision/requirements.txt`. Open <http://127.0.0.1:5173>. Services bind to loopback; this unauthenticated prototype must not be exposed to a public network.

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

This is a locally runnable product prototype, not a production municipal service. Crack detection, persistent cross-survey defect identity, verified road-segment condition, repair confirmation, authentication/roles, durable jobs/retries, retention controls and measured precision/recall are not implemented. Visual priority is based on bounding-box area; confidence is not physical severity. See [product scope](docs/PRODUCT.md), [model card](docs/MODEL_CARD.md), [known issues](docs/ai/KNOWN_ISSUES.md), and [context index](docs/CONTEXT_INDEX.md).

The UI is custom React/CSS using the existing Vite, Leaflet and Lucide stack. The provided component registry JSON files were reviewed as metadata references only; see [component library review](docs/COMPONENT_LIBRARY_REVIEW.md).