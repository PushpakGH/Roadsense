# Current state — 2026-10-17

## Runtime

The shared local workspace was running when browser verification was performed:

- Web: `http://127.0.0.1:5173/`
- Express API/MongoDB: `http://127.0.0.1:3000/api`; browser showed database connected.
- Vision: `http://127.0.0.1:8000/health`; browser showed model ready.
- MongoDB: `127.0.0.1:27017`, data under ignored `storage/mongodb/`.
- The local `.env` does not set `AUTH_ENABLED`; local auth remains disabled unless explicitly enabled. Read-only account counts on 2026-10-17 found zero users and zero active admins. If enabling local auth, run the hidden-password bootstrap before signing in; never insert a default password.
- On 2026-10-17, the in-app browser reloaded `http://127.0.0.1:5173/map` successfully and showed the workspace, saved candidate list and connected API/database status. A second dev server briefly selected `5174` because `5173` was already occupied, and was stopped.

If the page stops responding, inspect local ports/processes and restart services using README. API shell requests are blocked by the current sandbox network policy, but the browser loaded the app’s live API-backed views during this work.

## Implemented product views

- Per-survey report shows job history/errors and frame counts, observation vs candidate totals, review and visual-priority distributions, GPS match coverage, confidence summary, evidence-linked candidate register, print layout and per-observation CSV.
- Optional auth mode adds Reporter, Inspector and Admin roles; scrypt passwords, CSRF-protected revocable sessions, invite acceptance, member controls, workspace filters and reporter ownership filters, plus a repeatable first-admin/data migration CLI.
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

Auth route verification now also covers CSRF rejection, untrusted origin denial, one-time invite use, logout, session revocation, login lockout and unknown-account timing path. The API build, unit tests, integration test, Python syntax and model checksum have passed. Public deployment is blocked on Git remote and provider setup; user has been told not to send secrets in chat.
