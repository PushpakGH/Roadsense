# CivicFix conversion PRD

**Status** · Implementation draft for team review  
**Target** · Convert the RoadSense app in [`other/`](other/) into CivicFix  
**Baseline** · RoadSense `main` at `c8c7f7f`  
**Product requirements** · [CivicFix source PRD](docs/civicfix-prd.md)

## 1. Outcome and release scope

CivicFix gives residents a way to report potholes, garbage, streetlight faults and water leaks. Officers triage and resolve reports in one queue. Residents can track their own reports, and visitors can see publication-safe progress without signing in.

Convert the existing npm workspace in `other/`. The converted app makes civic reporting its default experience and carries forward the existing web, API, database and storage foundations. Deliver one local MVP that a resident, two officers and a signed-out visitor can use end to end.

| Release | Scope |
| --- | --- |
| **P0 · MVP** | FR-01–32, plus the City Pulse landing map (FR-39), nearby suggestions and resident confirmations (FR-37–38), before/after comparison and gallery, mobile reporting, resident resolution feedback, officer priority/SLA/hotspots, in-app resident status notifications (part of FR-41), English/Hindi UI (FR-42), and a seeded demo with a privacy proof panel. |
| **P1** | Other category, officer duplicate/invalid disposition, internal note visibility, ward and date filters. Covers FR-33–36. |
| **P2** | App-wide real-time updates (FR-40), officer alerts for new reports and other notification channels (remaining FR-41), administrator console and public hosting (FR-43–44). |
| **Stretch** | Human-confirmed Pothole suggestion from an uploaded photo, after the core demo passes. |

Survey video ingestion, unattended issue detection, predictive analytics, crew tracking, dispatch routing, billing and government-system integrations are outside CivicFix MVP scope.

## 2. Changes to the existing project

| Area | RoadSense today | CivicFix conversion |
| --- | --- | --- |
| Web | React/Vite with route selection, shared CSS, Lucide, Leaflet and data-loading helpers in [`App.jsx`](other/apps/web/src/App.jsx) and [`styles.css`](other/apps/web/src/styles.css). | Keep the app shell, form controls, map primitives and loading/error patterns. Replace survey, inspection and workspace administration screens with public, resident and officer screens. Update navigation, page titles and branding. |
| API and data | Express/Mongoose in [`server.js`](other/apps/api/src/server.js). Surveys, jobs, observations, candidate issues and reviews describe an inspection workflow. | Keep Express, Mongoose, request validation and same-origin serving. Add dedicated CivicFix report routes and data. A CivicFix report represents a resident submission with an assignee and an auditable lifecycle. |
| Authentication | [`auth.js`](other/apps/api/src/auth.js) and `server.js` provide scrypt, revocable cookie sessions, CSRF/origin checks and login throttling. RoadSense uses invite-based Reporter/Inspector/Admin roles and workspace scoping. | Reuse the credential and session mechanisms. Replace invite/admin setup with resident self-registration and operator-provisioned officers. Make authentication mandatory for protected CivicFix endpoints. Enforce CivicFix roles and ownership per endpoint. |
| Photos and location | [`media-storage.js`](other/apps/api/src/media-storage.js) provides private S3-compatible storage access. The server handles local uploads and protected survey/evidence reads. Leaflet displays GPS routes and candidate pins. | Reuse storage and map primitives. Add optional, validated still-photo handling and three ways to enter location. Public images use CivicFix report-scoped reads with publication checks. |
| Officer metrics | Current summary and analytics are built around surveys, detections and review states. | Replace the metrics with full-dataset open and resolved counts, by-category totals and weekly trends from report timestamps. |
| Runtime | [`package.json`](other/package.json) runs the web/API workspaces, [`render.yaml`](other/render.yaml) defines app and vision services, and API health probes vision. | Make the CivicFix MVP run on the existing web/API workspaces, MongoDB and local media. Exclude Python/FastAPI, the ONNX model, video jobs and Socket.IO from its MVP startup and health checks. Adapt the app container to the CivicFix entry point. |
| Verification | API auth helper and MongoDB integration tests, plus RoadSense-specific smoke scripts. | Adapt the existing test harness and add CivicFix lifecycle, permissions, privacy, media, concurrency and aggregate checks. Replace the default smoke flow with the CivicFix demo. |

Use a dedicated CivicFix MongoDB database and media directory or prefix. The local seed starts with CivicFix data. Existing RoadSense accounts, surveys, detections and raw media stay in their original database and storage. The CivicFix app should serve its own routes and return controlled 404s for retired API routes. Keep any legacy data archive or import as separately scoped work.

## 3. Frontend modules

| User | Web routes | MVP experience |
| --- | --- | --- |
| Visitor | `/`, `/reports`, `/reports/:publicId` | Land on City Pulse. Browse the map and gallery, then search the public list or open a report's timeline, publishable photos and resolution note. |
| Resident | `/register`, `/login`, `/my-reports`, `/my-reports/new`, `/my-reports/:id` | Register with name, email and password, with phone optional. Report or confirm an issue, track its status, read notifications, and edit or withdraw own Submitted reports. |
| Officer | `/login`, `/officer`, `/officer/reports`, `/officer/reports/:id` | Sign in with a provisioned account. Triage by priority or date, assign work, add notes and resolve. Track SLA, trends, category mix and hotspots. |

### City Pulse and public report detail

- Make City Pulse the signed-out landing page and first demo screen. Put **Reported this week**, **Fixed this week** and **Average days to fix** above the Leaflet map. Fetch from the API on entry, on focus and every 30 seconds while the page is visible. Keep `/reports` available as a searchable, filterable list and a fallback when tiles fail.
- Render red **Open** pins for Submitted and Assigned, amber **In Progress** pins, and green **Fixed** pins for Resolved. Include a text legend and accessible report links. Pin popups show publication-safe category, location and status. Reports without coordinates remain discoverable in the public list.
- Add a **Fixed this week** gallery with recent resolved reports that have a publishable after-photo. On resolved report detail, show a draggable, keyboard-operable before/after slider when both photos are available for the current viewer. Fall back to a labelled single photo or the resolution text when media is absent. Reuse the comparison component in the resident view.

### Resident report form

- Require one of the four P0 categories and a non-blank description. Use stable category codes and shared display labels across the app.
- Start with a mobile-first quick path for **Camera**, **Use my location** and category chips, followed by the short description and submit button on the same screen. Treat three taps as a target for the three quick controls, with description entry, submit and browser permissions as separate actions. Offer ordinary photo upload alongside camera capture. Request GPS only after a tap, preview the returned pin for correction, and keep the text and map alternatives available if permission is denied or GPS fails.
- Let the resident drop a pin, enter a street or landmark, or enter an area name. Each option works on its own. Validate coordinate bounds and display **Approximate location** for supplied location and **Unknown location** when absent. Use the same indicators in lists and details for all roles. Provide text entry as a keyboard-accessible fallback if map tiles fail.
- Once the resident selects a category and a pin is available, show nearby open reports in the same category. Let the resident open one and tap **I see this too**. Keep any draft intact if they choose to continue filing their own report.
- Accept an optional original photo. Show field errors in plain language. Keep form values during validation errors, photo retries or sign-in recovery where practical. Allow removal of a failed photo and immediate submission of the rest of the report. The resolution form follows the same optional-photo behavior.
- Link the successful submission to the new private report detail. While Submitted, allow edits to category, description, location and the original photo. Ask for confirmation before withdrawal and show the resulting state in My reports.
- **Stretch** · After photo upload, show **Suggested category: Pothole** with an explicit confirmation action. Keep all category chips available and let the resident submit through the normal form while the suggestion loads or if it fails.

### Officer and resident timelines

- Officers see report details and the full audit history. Reporter contact is returned only in protected officer detail when needed to act. The assignee picker lists active officers by display name.
- Residents see every status change in chronological order, including the original submission, plus public notes and the resolution. Public timelines show status, time and public notes. Actor identifiers and private account information stay in the protected audit record.
- When a resident opens a newly resolved report, briefly animate the timeline into a clear completion state and show the after-photo if available. Use the same completion content immediately when reduced motion is enabled.
- Add a resident notification bell with an unread count. Each entry links to the private report. Open an entry to mark it read, or mark all visible unread items as read. Refresh on entry, focus and following a read action.
- Use plain status labels, keyboard-accessible forms and controls, visible focus, inline errors and accessible image alternatives. Check list, form and detail usability on phone and desktop widths.

### Officer dashboard, language and demo panel

- Show a weekly line chart for reports created and resolved, a category donut for open reports, and overdue badges with due times in the queue and report detail. Include text totals for chart data. Default to priority sorting for open work and keep date sorting and existing filters available. The Charts Dashboard Kit is optional if credits are available. Keep the charts deliverable with the project's existing frontend stack.
- Add a Leaflet hotspot view to the officer dashboard. Show clusters of repeat issues with counts, and list average resolution time per category beside the map. Provide empty states for categories without resolved reports and areas without mapped reports.
- Add a persistent **English / हिन्दी** switch in public, resident and officer navigation. Translate interface labels, statuses, categories, validation and notification copy, plus the demo panel. Format dates and numbers for the selected locale and set the document language. Report descriptions and notes appear in the language in which they were entered.
- Add a **Privacy proof** panel to eligible synthetic officer report details in demo mode. Show the actual signed-out public JSON and the officer view of the same report side by side, highlighting the synthetic reporter contact fields on the officer side. Require an officer session and a demo fixture for the panel.

## 4. Workflow and permissions

`Submitted → Assigned → In Progress → Resolved`  
`Submitted → Withdrawn`

| Action | Actor | Preconditions and outcome |
| --- | --- | --- |
| Submit | Resident | Create one unassigned report with an initial Submitted history event. |
| Edit | Owning resident | Submitted only. Refresh the public projection alongside the updated data. |
| Confirm a nearby issue | Signed-in resident | Target is a published, open report from another resident. Count one confirmation per resident per report. Repeat requests return the existing result. |
| Withdraw | Owning resident | Submitted only. Append a Withdrawn event, hide the report and photos from public access and remove the report from active work and analytics. The owner and authorised officers can still read the retained record. |
| Assign | Any officer | Submitted and unassigned. Assign atomically to self or another active officer and append the Assigned event. |
| Add standalone note | Officer | Any officer can add a public note to an unassigned Submitted report. For an assigned report, only the assigned officer can add notes, including after resolution. Append a note event without changing status. |
| Start work | Assigned officer | Assigned only. Append an In Progress event. |
| Resolve | Assigned officer | In Progress only. Write a non-blank resolution note, optional after-photo, resolver and timestamp, and append the Resolved event. |

Resolved and Withdrawn are terminal statuses. Open means Submitted, Assigned or In Progress. Officers can read other officers' reports. State actions use server-side role, ownership, current status and assignee checks on each request. Return `401` for a missing session, `403` for the wrong role or an officer mutation outside their authority, `404` for another resident's private report or an unavailable public resource, and `409` for a stale claim or disallowed transition. Include permitted next actions only for callers allowed to read the report.

## 5. Backend modules

### Persistence and writes

Retain MongoDB and Mongoose. Use one civic service area for P0, with citywide officer visibility and assignment. Model and index the following in the CivicFix database.

| Record | Required fields and constraints |
| --- | --- |
| User and session | User ID, normalised unique email, display name, optional private phone, password hash, active flag and exactly one role (`resident` or `officer`). Reuse session expiry, token hashing, revocation and CSRF checks. Public registration always creates a resident. Provision officers using an idempotent operator CLI with credentials supplied outside the repository. |
| Report | Internal ID, separate public ID, reporter ID, category, description, location fields and indicator, optional original-photo reference, report status, nullable assignee, publication state and timestamps. Index public ID, owner/date, status/category/date, and assignee as required by the list queries. |
| History and resolution | Append-only history with event kind, previous/new status when applicable, actor ID and time, plus optional public-facing note text. Embed the timeline and single resolution in the report. Resolution contains the note, resolver, timestamp and optional after-photo reference. |
| Confirmations and SLA | Store private confirmation membership on the report and maintain its count in the same conditional update. Index publication-safe map points for nearby lookup. Derive the SLA due time and priority from canonical category, creation time and confirmation count. |
| Resident notifications | Use stable status event IDs to derive notifications for the report owner. Persist read receipts keyed by resident and event, with a unique index. |
| Public projection | Explicit allow-list of public ID, category, publication-safe description and location, indicator, status, dates, confirmation total, safe timeline and resolution fields, and report-scoped photo URLs when eligible. Store searchable public text separately from the canonical input. |

Use one conditional MongoDB update per report mutation to apply status, assignee, history, resolution and projection changes together as applicable. Match on the expected status and authorisation fields. Use a version condition whenever a write derives fields from an earlier read. A claim racing with another claim, resident edit or withdrawal must respect the latest committed state. An unsuccessful mutation leaves no partial history or resolution. Bound text and uploads and validate requests on the API, even if the web form already validates them.

Stage validated photo bytes under generated storage keys before a report write. Attach the reference only on a successful write. Clean up unreferenced uploads after a failed or interrupted operation and superseded photos after a successful edit. Check references before cleanup if a write outcome is uncertain. Refresh the relevant report, list and metrics after a successful action or a conflict.

### API contract

| Endpoints under `/api` | Access and purpose |
| --- | --- |
| `GET /health` | Runtime readiness from MongoDB and the configured storage dependency as applicable. Keep the response minimal. |
| `POST /auth/register`, `POST /auth/login`, `GET /auth/session`, `POST /auth/logout` | Resident registration, resident/officer sign-in, session state and sign-out. Reuse trusted-origin checks and protect authenticated mutations with CSRF. |
| `GET /me/reports`, `POST /me/reports`, `GET /me/reports/:id`, `PATCH /me/reports/:id`, `POST /me/reports/:id/withdraw` | Resident-only. Use owner-scoped reads and writes. Support multipart create/edit for the optional original photo. |
| `GET /officer/reports`, `GET /officer/reports/:id`, `GET /officer/officers`, `GET /officer/insights`, `GET /officer/hotspots` | Officer-only queue, detail, active assignees, metrics and location clusters. Default open work to priority sorting, with date sorting and an unassigned view. Provide a Withdrawn history filter outside the working queue. |
| `POST /officer/reports/:id/assign`, `/start`, `/notes`, `/resolve` | Officer-only actions under the same report path. Resolve can accept a multipart optional after-photo. |
| `GET /reports`, `GET /reports/:publicId`, `GET /reports/:publicId/photos/:kind` | Public list, detail/timeline and report-scoped original or after-photo. The list accepts `q`, `category`, `status` and pagination. Apply the same publication policy to all three routes. |
| `GET /city-pulse` | Public map pins, weekly counters and a bounded fixed-this-week gallery, all derived from publication-eligible reports. |
| `GET /me/reports/nearby`, `PUT /me/confirmations/:publicId` | Resident-only nearby suggestions and idempotent confirmation. Register the nearby route before report ID matching. Return publication-safe report summaries and the caller's own confirmation state. |
| `GET /me/notifications`, `POST /me/notifications/read` | Resident-only status alerts and unread total. Mark one or a batch of owned event IDs read idempotently. |
| `GET /me/reports/:id/photos/:kind`, `GET /officer/reports/:id/photos/:kind` | Protected media with the same owner and officer visibility rules as report detail. |
| `POST /me/category-suggestion` | Stretch, behind the feature flag. Accept a temporary resident photo and return an optional category code. |

Use bounded pagination and stable date ordering in lists. Keep protected responses and publication-revocable public content out of shared caches. Return field-level validation errors without exposing internal paths, storage keys or account details. Use the existing same-origin production build and a same-origin Vite development proxy for `/api`.

### Public content and media

- Publish safe reports immediately so they appear before assignment. Build public reads from the allow-list. Apply the same rules to list, detail, notes, search, City Pulse, nearby suggestions and media requests, including requests by authenticated users using public URLs.
- Warn before submission that text is public and show an inline warning when the form detects contact details. Derive the public projection server-side, omitting known reporter identifiers and redacting detected contact information from description, location and public officer notes, including the resolution note. When text cannot be published safely, withhold that report or field from public access and keep it available in the protected workflow. Rescreen on edits and note additions. Use text output and escaped, bounded search input. Search only the published description and location text, and return no matches for phone- or email-shaped queries.
- Use approximate public pin coordinates. Keep the submitted point in protected detail. Strip camera and location metadata by decoding and re-encoding allowed images. Set an MVP limit of 5 MB per file and a decoded pixel limit. Accept JPEG and PNG based on decoded content, with a clear invalid-photo response. Generate storage keys and serve images through controlled routes with `nosniff` and canonical content types.
- Before attaching a photo, ask the uploader to confirm it is suitable for publication and warn about faces, plates and personal details. When the uploader opts out, keep the photo in the protected report. This MVP relies on uploader confirmation for identifying details visible in image pixels. Use synthetic or publication-cleared photos for the local demo.

### Insights

Derive totals and category breakdowns from the complete CivicFix report collection. Use status to count open and resolved, with withdrawn reports excluded from both the current counts and trend. Show created and resolved counts for the current week and previous seven weeks, using Monday UTC boundaries, `createdAt` and the stored resolution timestamp. Show zero totals and an empty trend for an empty dataset. Resolve a report and verify the open count falls by one, the resolved count rises by one and the corresponding category and weekly resolution series agree.

- **City Pulse** uses the same Monday UTC boundary and only counts publication-eligible reports. Count **Reported this week** by creation date and **Fixed this week** by resolution date. Compute **Average days to fix** as the mean of `resolvedAt − createdAt` for the reports resolved that week, using elapsed days. Return an empty value when there are no qualifying resolutions. Return approximate map points from the public projection and recent gallery entries with eligible after-photo URLs. Keep aggregate counts independent of pin and gallery limits.
- **Officer hotspots** use protected report coordinates. Group reports created in the eight-week trend window into approximately 250 m cells and return cells with two or more reports, including a representative centre and counts by category. Average resolution time per category uses reports resolved during that same window. Return an empty value for a category with no resolutions and omit reports without points from map cells. Apply officer access checks to the endpoint.

### Nearby suggestions, priority and SLA

- Match the selected category against published, open reports within a proposed 150 m radius of the draft pin. Use publication-safe points for candidate matching and return a bounded set of summaries without exact report coordinates or confirmer identities. Allow independent submissions even when candidates exist. Leave manual duplicate linking in P1.
- Confirm with one conditional report update that checks publication eligibility, open status, different ownership and absent membership for the signed-in resident. Increment the count and store membership together. A concurrent repeat counts once. Return the same confirmation state when retried, and stop admitting new confirmations once the report is resolved, withdrawn or withheld. Keep confirmation identities out of public responses.
- Keep category severity and SLA targets in server configuration. Proposed demo defaults are Water leak severity 4 and 24 hours, Pothole severity 3 and 48 hours, Garbage severity 2 and 48 hours, and Streetlight severity 2 and 72 hours. These values require review before operational use.
- Derive `dueAt = createdAt + category target`, and show overdue when an open report passes `dueAt`. Use server time and return the due time and overdue flag. For open reports, sort descending by `10 × severity + floor(10 × ageHours / targetHours) + min(confirmations, 10)`, with older creation time and report ID breaking ties. Compute ordering before applying pagination. Keep the status and date filters available and remove the active overdue badge once a report closes.

### In-app notifications and bilingual API messages

- Derive owner notifications for Assigned, In Progress and Resolved from committed history events. A retried transition yields one alert for that event. Return an unread total over all of the owner's notifications and a paginated list. Validate ownership before inserting read receipts. Reject foreign IDs and keep repeated read actions idempotent.
- Keep category/status identifiers and error codes stable across languages. The UI translates those values and notification types through English and Hindi dictionaries. Return ISO timestamps and numeric metrics for locale-aware formatting by the client.

### Demo data, privacy proof and stretch inference

- Seed 80 synthetic reports across the eight-week window relative to reset time. Include all four categories, several geographic clusters, all statuses, overdue work, prior confirmations, missing locations, published before/after pairs and at least one protected photo. Seed two residents and two officers with demo credentials provided through local configuration. Include an open report that the primary demo resident can confirm. Label synthetic reports used by the privacy panel.
- Provide `npm run demo:reset` from `other/`. Recreate the fixture data and fixture media in a dedicated local demo database and media directory. Require explicit demo configuration and guard the reset against normal CivicFix, legacy RoadSense and hosted data targets. Running it twice should recreate a complete fixture set at the same scale.
- Enable the privacy proof only in an explicitly configured local demo. Reuse the public detail API with credentials omitted and the authenticated officer detail API for the same synthetic public ID. Expose any demo eligibility flag only through authorised officer responses. Keep actual contact fields in the protected view and verify the public payload excludes them.
- **Stretch** · Reuse RoadSense's [pothole-only model](other/docs/MODEL_CARD.md) behind a feature flag and optional vision service. If enabled, run inference on a validated photo through the resident-only endpoint and return a Pothole suggestion when available. Remove the temporary input after inference. Require the resident to select or confirm a category explicitly. Unsupported photos, low confidence, timeouts and an unavailable service return the normal manual flow. Keep inference off the report submission path and use the core demo passing as the implementation gate.
## 6. Implementation sequence

| Phase | Work | Exit check |
| --- | --- | --- |
| 1 · Convert the foundation | Update branding and default routes. Extract reusable auth and API foundations from `server.js`. Add CivicFix database and storage configuration, resident registration, officer provisioning and app health. Document a local startup path for macOS/Linux and adapt the existing Windows launcher. | A fresh local setup starts without a vision process. The public route loads signed out. A resident and a seeded officer can sign in and reach their own areas. |
| 2 · Build the resident flow | Add report schemas, owner-scoped APIs, mobile capture and GPS, My reports, editing, withdrawal, animated resolution and notifications. | A resident can create and track reports with and without photos or location. API tests verify ownership, eligible edits and notification recipients. |
| 3 · Build officer work and insights | Add assignment, transitions, notes, resolution, priority and SLA, weekly line and category donut charts, and protected hotspot insights. | Two officers can triage and resolve a report. A concurrent claim has one winner. Ownership restrictions, SLA ordering and metrics reconcile with stored data. |
| 4 · Publish City Pulse and nearby suggestions | Add public projection, City Pulse, gallery, before/after comparison, search, controlled media reads and nearby confirmations. Retire the inspection routes from CivicFix entry points. | The landing page shows publication-safe metrics and pins. A visitor can find a Submitted report and see its resolution later. A nearby resident can confirm the issue once. Withdrawn reports and media disappear from public URLs. |
| 5 · Verify and cut over | Complete Hindi/English coverage, add fixture reset and privacy proof, and run the acceptance suite. Update the RoadSense repository README, environment example, API contracts, handoff and app container configuration for CivicFix. | All P0 gates pass on freshly reset demo data, the landing page opens signed out, and the repository's default instructions start CivicFix. |
| Stretch · Photo suggestion | Enable the optional pothole suggestion once the core demo passes. | Confirm manual category selection with and without an available suggestion or vision service. |

## 7. Acceptance and demo

| Gate | Required evidence | Source coverage |
| --- | --- | --- |
| Account and authorisation | Signed-out protected requests fail. Registration cannot supply a privileged role. Resident actions are owner-scoped. Officer actions reconcile role, assignment and allowed transition. Verify direct API requests as well as UI controls. | FR-01–04, FR-15, FR-24, TC-01/09/10 |
| Reporting and tracking | Required field failures preserve the form. Pin-only, text-only and no-location submissions work. Invalid or failed photos leave a retry/remove path. Submit and edit a report while Submitted, reject edits after assignment, and verify owner withdrawal removes public visibility. Four dated events appear for a fully resolved report. | FR-05–15, TC-02–06/15/16 |
| Triage and resolution | Unassigned reports show on next load. Both self-assignment and assignment to another officer work. A concurrent claim has one winner. Illegal status jumps and blank resolution notes fail. Resolution with and without an after-photo succeeds. Validate standalone note permissions across stages. | FR-16–24, TC-06–09, E-11 |
| Public privacy | Inspect raw list/detail responses and unauthenticated media. Verify redaction in user-entered text and notes, no matches for contact searches, no source photo metadata, correct filter and empty states, and no public access to held/withdrawn content. | FR-25–29, TC-11–13/17, E-14/15 |
| Insights and usability | Reconcile dashboard counts, category totals and trend against stored reports, including a dataset bigger than one page and an empty dataset. Check list, search and dashboard response times at demo volume. Check keyboard navigation and phone/desktop layouts. Confirm a prepared resident can file a report in under a minute and see current status in one or two interactions. | FR-30–32, TC-14, NFR-01–12 |
| City Pulse and photos | Open `/` signed out. Verify the three counters at a week boundary, the colour and text pin legend, gallery eligibility, and counter refresh after a resolution. Check the slider with pointer and keyboard, plus single-photo and missing-photo fallbacks. Inspect raw map and gallery responses for private fields. | FR-39 and MVP additions |
| Mobile and resident feedback | On a phone using a secure browser context, capture a photo, use and correct a GPS pin, and select a category. Exercise denied GPS and optional photos. Resolve the report and verify the completion state and after-photo with animation enabled and reduced motion. Verify one alert per status event, unread count changes on read, and isolation between residents. | FR-41 in-app and MVP additions |
| Nearby reporting | Verify suggestions match category and radius, and exclude ineligible reports. Confirm twice concurrently and observe a single count increase. Verify distinct residents can confirm, replay is idempotent, and a report can still be submitted independently. Inspect responses for confirmer identifiers. | FR-37–38 |
| Officer triage and hotspots | Verify score and order for differing categories, ages and confirmation counts across pages. Check SLA just before, at and after the deadline and badge removal on closure. Reconcile hotspot counts, average resolution by category, the line chart and donut. Verify resident and visitor access is refused. | MVP additions |
| Language and demo controls | Switch languages from each main area, reload and verify translated labels and feedback. Run the demo reset twice and verify the report count, date coverage, assets, statuses and protected data. Confirm the privacy panel is restricted to an officer viewing an eligible demo fixture, and shows the same report on both sides. | FR-42 and MVP additions |

Run the web build, API unit checks and the adapted integration suite with a disposable MongoDB database and media directory. Treat skipped database integration as incomplete verification. Finish with a browser run of the demo on the converted app.

1. Reset the demo and open City Pulse signed out. Show this week's counts, map and Fixed this week gallery. Open a resolved report, use the before/after slider and switch between English and Hindi.
2. Sign in as a resident on a phone. Use Camera, Use my location and a category chip. Move the pin near the seeded demo issue if needed. Confirm the suggested issue, then submit a separate Pothole report with a publishable photo and pin. Find it in My reports as Submitted and verify the resident session is refused when it attempts an officer action.
3. In a signed-out window, find the new report by location or description, then filter by category and status. Confirm a search for the resident's phone or email returns no matches.
4. Sign in as Officer A. Show the priority queue, overdue badges, hotspot view and charts. Use the privacy proof panel on a seeded report. Assign the new report to Officer A and start work. Confirm Officer B can read it and is refused when attempting resolution.
5. Resolve as Officer A with a note and after-photo. Open the resident notification bell and follow the alert to the animated timeline and after-photo. Reopen the public report and City Pulse. Verify the gallery and weekly numbers update and the officer dashboard moves one report from open to resolved.
6. Submit another report without a location or photo. Verify **Unknown location** in the queue and public list. Withdraw it while Submitted, then verify it stays in the resident timeline and its public link returns `404`.

## 8. Decisions for team review

The source PRD calls for team review when a P0 item or business rule changes. These draft implementation decisions resolve ambiguities before the affected work is built.

| Source question or conflict | Proposed MVP decision |
| --- | --- |
| Q-01 and Q-04 · Publication and photo review | Immediate publication after automated text and media eligibility checks. Publish validated photos when the uploader confirms they are safe to share. This supports the signed-out pre-triage demo. |
| Q-02 · Assignee eligibility | Any active officer can be selected within the one civic service area. Ward membership and filters come with the later ward feature. |
| Q-03 · Reopening | Resolved is terminal. |
| Q-05 · Anonymous reporting | A resident account is required. Visitors can browse signed out. |
| FR-11, BR-05, §9 · Withdrawal | Add terminal Withdrawn as the owning resident's single status-change action. Preserve the audit record and exclude withdrawn reports from public reads, active work and insights. |
| FR-23, BR-06, FR-24 · Officer notes | Allow notes throughout the workflow, with a narrow exception for public notes on unassigned Submitted reports. An assigned report accepts notes only from its assigned officer. Internal note visibility stays P1. |
| FR-29, BR-11–13, §11 · Personal data in public content | Publish a checked public projection of resident and officer text. Use the proposed upload confirmation and metadata removal policy for photos. Human review of visible identifiers would require an additional moderation workflow. |
| FR-37–42 · Scope changes for the MVP | Promote nearby suggestions, confirmations, City Pulse map and Hindi/English navigation. Deliver the resident portion of FR-41 through in-app status notifications. City Pulse counters refresh while visible. |
| Priority and geography defaults | Review the proposed category severity and SLA targets, 150 m nearby radius and 250 m hotspot cells using demo fixtures before treating them as operational settings. |
| Source §3.2 · Photo classification | Pending stretch review, the existing model can suggest Pothole. The resident confirms or chooses a category before submitting. |

