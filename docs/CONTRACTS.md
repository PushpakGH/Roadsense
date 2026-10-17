# Domain and API contracts

## Domain

- **Survey:** name, media metadata, status, optional route and model version.
- **Job:** survey, queued/running/completed/failed/interrupted state and frame counts.
- **Observation:** one detection in one frame, timestamp, pothole class, confidence, normalized `[x1,y1,x2,y2]`, source dimensions, evidence key, optional GeoJSON point, location provenance and model version.
- **Issue:** one or more observations grouped within the same survey; representative observation, visual priority/reason, review state and optional approximate GPS point.
- **Review:** issue, decision (`confirmed|rejected|needs_inspection`), note, reviewer and timestamp.
- **Detection report:** read-only per-survey summary from persisted jobs, observations, grouped issues and review history; distinguishes frame observations from candidate issues.

Confidence is detector confidence, not severity. Priority uses normalized bbox area and is not a depth, safety, repair-cost or engineering measurement. GeoJSON uses `[longitude, latitude]`. GPS CSV columns are `timeSec,latitude,longitude`, video-relative. Interpolate only between samples with a maximum 5-second interval; never extrapolate. Camera position is approximate defect position.

The report's precision/recall/accuracy values remain unavailable without a representative labeled test set. Confidence summaries describe model outputs and must not be presented as model quality. Report CSV contains one row per observation and escapes spreadsheet formulas.

## API routes

- `GET /api/auth/session`, `POST /api/auth/login`, `POST /api/auth/accept-invite`
- Web auth links: `/login`, `/register` (first-admin setup or invite token), `/recover-admin`; legacy `/register-admin` and `/accept-invite` links remain supported.
- Local loopback setup/recovery only: `POST /api/auth/initial-admin`, `POST /api/auth/local-admin-reset` (8–128 character passwords, no email delivery)
- Authenticated: `POST /api/auth/logout`, `POST /api/auth/password`, `GET /api/auth/members`, `POST /api/auth/invitations`, `PATCH /api/auth/members/:id`
- `GET /api/health`
- `GET /api/dashboard/summary`
- `GET /api/analytics`
- `GET /api/issues?surveyId=&reviewStatus=&visualPriority=&limit=`
- `POST/GET /api/surveys`; `GET /api/surveys/:id`
- `GET /api/surveys/:id/report`, `GET /api/surveys/:id/report.csv`
- `POST /api/surveys/:id/process`; `GET /api/jobs/:id`
- `GET /api/surveys/:id/observations`, `GET /api/surveys/:id/issues`
- `GET /api/issues/:id`, `PATCH /api/issues/:id/review`
- `GET /api/surveys/:id/export.csv`
- `GET /api/media/:id`, `GET /api/evidence/:key/:file?`

Supported media: JPEG/PNG stills and MP4/WebM video, 50 MB maximum; sampled video duration capped at 30 seconds. Python inference endpoints are private to the local API. API requests do not accept client filesystem paths or arbitrary remote URLs.

Protected deployments require `AUTH_ENABLED=true`, an explicit trusted-origin list, HTTPS cookies, and a completed workspace/admin bootstrap. Reporter access is limited to its own submissions and evidence; inspectors can operate workspace data and review; admins manage members. Every collection query and media/evidence access must retain the workspace boundary.
