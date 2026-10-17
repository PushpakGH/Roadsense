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
