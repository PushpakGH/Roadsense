# Architecture

## Services

- **Web:** React 18 and Vite. Views are separated by pathname: overview, surveys, new survey, survey detail, road map, review queue, reports, repeat-drive comparison and local service status. Leaflet provides the interactive map.
- **API:** Node.js/Express with Multer and Mongoose. Validates uploads, manages surveys/jobs, persists observations/issues/reviews and exposes summary/map/analytics data.
- **Vision:** FastAPI service using the local pothole ONNX model through Ultralytics/ONNX Runtime CPU. It samples video at 2 FPS (maximum 30 seconds) and writes evidence frames.
- **Database/storage:** MongoDB and local project storage. Both web/API and vision access local media directories; keep services loopback-only.

## Data flow

Browser → `POST /api/surveys` → survey/media and optional parsed GPS track → `POST /api/surveys/:id/process` → in-process API job → private vision service → observations with timestamps/evidence and optional interpolated GPS → grouped survey issues → human review and CSV export.

`GET /api/issues` enriches issues with their representative observation and survey context (including route points) for map and queue pages. `/dashboard/summary` and `/analytics` aggregate actual MongoDB records. Repeat-drive comparison currently happens in the browser from two survey issue lists, matching GPS points within 25 meters; it is not persisted as a cross-survey identity.

## Important boundaries

GPS interpolation requires a bracketing gap of five seconds or less and never extrapolates. Within-survey grouping uses a 12-meter and 15-second window. User-facing maps and tables distinguish candidate observations from confirmed decisions. Jobs are in-process and can be interrupted by API restarts; use a durable queue before production.