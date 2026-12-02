# CivicFix: researched conversion plan

Status: proposed for team review, 2026-12-02. Planning only; implementation is not approved or started.
Start with this file, then CONTRACT.md and TEAM_HANDOFF.md. The two SOURCE documents preserve supplied proposals; they are evidence, not automatically accepted instructions. No interviews or local field research have been conducted.

## Outcome and product direction

Help a resident report a neighbourhood maintenance problem and see who is acting on it, while an officer turns that report into a documented resolution. Four categories: pothole, garbage, streetlight and water leak. One civic service area in the first release. Support missing location and optional photos throughout.

Demo proposition: **A public record of the fix, with the resident's contact details kept private.**

RoadSense is an inspection/detection workspace; CivicFix is a resident-to-officer case workflow. Build new journeys, domain records and visual composition. Reuse infrastructure deliberately and disclose the RoadSense starting point if event rules ask. Confirm that reuse of prior hackathon code is permitted before submission; a visual rebrand alone is not a new product.

Success evidence: one resident creates a report, Officer A claims and resolves it, Officer B is denied an unauthorised update, and the resident plus a signed-out visitor see the correct timeline. Public JSON and media contain no private account data. A no-photo/no-location report still completes the flow.

## Evidence and research

| Primary source | Observed evidence | Design implication |
| --- | --- | --- |
| [Indore Smart City 311](https://www.smartcityindore.org/311-app/) | Documents photo/category reporting, routing to officers, resolution photos and complainant feedback. This is a historical product description, not proof of current performance. | Geotagging and before/after evidence are established patterns; do not claim novelty or repeat its reported SLA as our promise. |
| [FixMyStreet workflow](https://fixmystreet.org/how-it-works/) and [staff features](https://fixmystreet.org/running/staff/) | Public reports, category/location routing and potential duplicate suggestions. | Public discovery before submission; suggestions must not prevent an independent report. |
| [Open311 GeoReport v2](https://wiki.open311.org/GeoReport_v2/) | Service requests have identifiers, category, location, status and dates; supports textual location alternatives. | Keep stable codes, public IDs and timestamps. No government integration or Open311 compliance claim in this release. |
| [Cloudinary media access](https://cloudinary.com/documentation/control_access_to_media) and [uploads](https://cloudinary.com/documentation/upload_images) | Upload authentication and delivery permissions are distinct. Authenticated assets restrict originals and derivatives. | API authorises report-scoped reads; never expose raw provider URLs as the privacy boundary. Verify the selected account's capabilities in a bounded integration spike. |
| [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) | Visible attribution and service usage requirements. | Keep attribution visible, avoid offline tile prefetching, provide a list when tiles fail. |
| [TasteSkill docs](https://www.tasteskill.dev/docs) | Dedicated app-screen workflow, product/data inventory, responsive inspection, source and screenshot checks. | Use app-screen guidance for CivicFix, not a decorative marketing-page motion quota. Docs reviewed; tools have not been installed or run. |

Inference from evidence: the valuable hackathon proof is continuity and accountability across users, with graceful missing data and privacy. We have not validated municipal adoption, willingness to pay, actual resolution speed or resident demand. After the demo, test the report form with residents and the queue with an actual officer before claiming product fit.

## Refinement record

1. Initial brief: four categories, public list, resident submission, officer assignment and four-stage timeline.
2. Challenge against supplied conversion PRD and repository: two people replace the strategy attachment's four-person team; the PRD expands P0 greatly; `other/` and `docs/civicfix-prd.md` do not exist here; current auth is opaque sessions rather than JWT; storage is local/S3 rather than Cloudinary; public map/photos create additional privacy paths; two officers can race on assignment.
3. Refined proposal: keep the complete supplied target, introduce a first demo checkpoint without silently dropping promoted requirements, isolate CivicFix data, freeze a shared API before parallel work, test publication as its own boundary, and keep ML outside the critical path. Competition-kit requirements and publication policy need review before affected implementation.

## Scope and delivery checkpoints

**Checkpoint A: required challenge demo.** Resident self-registration/login; provisioned officer login; report create/detail/edit/withdraw; officer list/assignment/start/notes/resolve; public search/category/status list and safe detail; optional original/after photos; timeline; live open/resolved/category totals; responsive forms and role layouts; direct API permission/privacy/concurrency tests. Include a basic City Pulse map early to establish the new identity.

**Checkpoint B: complete supplied conversion target.** Full City Pulse weekly counters/gallery/refresh; accessible before/after slider; nearby suggestions and idempotent resident confirmations; priority and configurable demo SLA; eight-week trends/hotspots; resident notifications and read receipts; English/Hindi interface; guarded synthetic reset and privacy proof panel. These remain release requirements under the supplied PRD until the team explicitly changes scope. A passing Checkpoint A alone does not mean the full PRD is finished.

**Later (source P1/P2).** Other category, duplicate/invalid dispositions, internal notes, ward/date filters, admin console, broader notifications, real-time push and public hosting. Preview hosting can be prioritised for judging if requested and accounts exist.

**Stretch only after core passes.** Photo-based Pothole suggestion, explicitly confirmed by the resident. No multi-category AI accuracy claim. No video, model service, crew GPS, prediction, payment, routing or government integration in the normal CivicFix runtime.

## Constraints, kit budget and decisions

- Current direct request specifies two people. The earlier attachment's three hours/four people/57 TC are unconfirmed context, not the active team schedule or wallet.
- The challenge lists mandatory JWT+RBAC 5 TC, Cloudinary 8 TC, Leaflet 10 TC: 23 TC reserved at listed prices. The strategy attachment additionally proposes MERN 10 and Atlas 8; if event rules require those store packs, total baseline is 41 TC. At an actual 57 TC balance that leaves 16 TC, before auction increases. Charts 8 plus a presumed Deployment 5 would leave 3; the deployment price and balance need organiser confirmation.
- Do not assume a purchased kit mandates a specific implementation or that an unpurchased substitute is allowed. Obtain the supplied kit interfaces and event rules before locking auth/media dependencies.
- Recommended when JWT is required: retain scrypt, CSRF/origin checks, rate limits and DB-backed revocation, but issue a short-lived signed JWT in an HttpOnly cookie; verify signature/algorithm/issuer/audience/expiry and an active server session/account on every protected request. No tokens in localStorage, no public role selection. Otherwise the existing opaque session is simpler; do not build both simultaneously.
- Recommended when Cloudinary is required: provider adapter for validated, re-encoded still images, using restricted assets and API-controlled delivery. A local media adapter remains the development fallback only where rules permit; never silently switch cloud uploads to local on failure.
- Existing React 18/Vite 6, Express 4, Mongoose 8 and Leaflet dependencies are compatible foundations, not upgrade targets for this conversion. No framework migration. New dependencies should be minimal: approved JWT kit, Cloudinary kit and image decoder/re-encoder; verify versions/licences at implementation time. Reuse accessible controls, add components only for demonstrated needs.

## System proposal

Browser → same-origin Express API → dedicated CivicFix MongoDB database.
API → photo storage adapter (Cloudinary for approved kit path; local for local development).
Serve the production React build from Express; Vite proxies `/api` in development. One app service; no Redis, sockets, workers or Python prerequisite for this scope.

Create a CivicFix entry point and modules under `apps/api/src/civicfix/`; route them independently from RoadSense. The current root is the workspace: translate every attachment `other/...` path to its root equivalent. Use `civicfix_demo_*` only for disposable tests/seed and a separate media prefix. Keep RoadSense accounts, media and database untouched. CivicFix returns controlled 404s for retired survey endpoints; legacy implementations remain recoverable from Git.

Core records: User (resident/officer), Session, Report with embedded history/resolution, NotificationReadReceipt. Report owns its lifecycle, version, publication projection and confirmation membership. Read receipts are derived from committed status event IDs; notification failure cannot roll back a successful resolution. Use unique indexes for normalised email, public report ID and resident/event receipts; query indexes for owner/date, assignee/status and status/category/date; optional sparse 2dsphere point.

Each report mutation uses one conditional update matching version, current status, role/ownership/assignee. Append history and update projection in that write. Concurrent claim/edit/withdraw has one winner; return 409 with a refresh path to losers. Resolution cannot produce partial history or a second resolution. Retry submissions use a resident-scoped request key so double taps do not create duplicates; this is distinct from nearby reports.

Validate photo bytes and decoded dimensions; maximum proposed 5 MB, JPEG/PNG only. Re-encode to remove metadata; store canonical content type and generated key. Stage first, attach on successful report write, clean orphans safely after failure, remove superseded photos only after successful replacement. A photo failure never discards typed form fields; offer retry/remove.

## Roles, data and routes

| Actor | Allowed data/actions | Routes/layout |
| --- | --- | --- |
| Visitor | Published summaries/detail/timeline and eligible photos only | `/` City Pulse, `/reports`, `/reports/:publicId`; public header with report CTA |
| Resident | Register; own reports and notifications; edit/withdraw own Submitted; confirm another published open report once | `/register`, `/login`, `/my-reports`, `/my-reports/new`, `/my-reports/:id`; compact resident navigation |
| Officer | All reports within the single service area; assign unassigned; assigned officer alone progresses/resolves assigned work; authorised contact view | `/officer`, `/officer/reports`, `/officer/reports/:id`; work queue shell |

No admin console in the core. An idempotent local operator command provisions officers. Registration ignores/rejects privileged role input. Login routes by actual server role. Unknown roles have no access. Do not carry RoadSense's unauthenticated mode or local admin password reset into CivicFix protected routes.

Workflow: Submitted → Assigned → In Progress → Resolved. Owner may Submitted → Withdrawn. Resolved/Withdrawn terminal. Any officer may add a public note to unassigned Submitted; once assigned, only that assignee may add notes (including after resolution). This unusual exception is retained from the supplied PRD and needs deliberate team acceptance.

## Public privacy policy proposed for review

All public list/detail/search/map/gallery/nearby/media paths use the same server allow-list. Exclude email, phone, reporter name/IDs, account/session IDs, storage keys, exact submitted coordinates and private audit actors. Search the public projection only; contact-shaped searches return no results. Status visibility does not imply reporter identity visibility.

Public description/landmark/notes/resolution require screening for known account identifiers and detectable contacts; hold uncertain content instead of claiming universal automatic anonymisation. Redaction cannot reliably identify every personal detail in prose. Show publication warnings; public summaries never use raw canonical text as a fallback.

Public pins are separately approximated (proposed roughly 100 m grid) and labelled approximate; protected views retain submitted point and source/accuracy. No-location reports stay visible in lists but have no fabricated pin. Manual text entry does not require a geocoding service. Nearby radius 150 m and hotspot 250 m cells are proposed demo parameters, not verified municipal boundaries.

Uploader consent plus EXIF removal does not remove visible faces, plates or home addresses. Proposed demo policy: only synthetic or publication-cleared photos; unapproved photos remain protected, and photo publication requires explicit consent. Public real-user release needs a moderation decision. Controlled media routes recheck eligibility each read, disable shared caching, and deny withheld/withdrawn resources. Do not promise revocation of images a visitor has already downloaded.

## UX and visual direction proposal

Compare: a map-first control room is efficient for officers but burdens phone residents; a promotional civic landing page delays useful work. Recommend a **neighbourhood service ledger**: restrained editorial public map/list, short resident form, dense but readable officer queue. Distinct route compositions share accessible controls and tokens.

Proposed tokens: warm canvas `#F5F4EF`, ink `#182622`, action green `#176449`, white surfaces, neutral dividers; amber/red reserved for work status/urgency with text labels. Use Noto Sans plus Noto Sans Devanagari as one coordinated reading system, locally bundled if licence/setup permits. Body 16 px, form controls at least 16 px, line height 1.5, spacing 4/8/12/16/24/32, controls at least 44 px tall. Check actual contrast before approval.

City Pulse wireframe: header + language/login → title and Report an issue CTA → three truthful weekly metrics → map beside recent reports → Fixed this week gallery. On phone: title/CTA → metrics wrapping naturally → accessible list/map toggle → gallery. Map has visible attribution, fit/reset, text legend and linked list fallback; no scroll trap.

Resident form: category choices → optional photo with Camera and upload → approximate location controls (GPS, pin or text) → description/publication warning → review/submit. Permission prompts occur only after user action. Nearby suggestion stays inline and preserves the draft. No promise of a three-tap full submission.

Officer queue: heading and work summary → search/filters and sort → assignment list → selected report detail on wide screens. Phone uses separate detail navigation with retained filters. Detail: category/status/location → evidence → timeline → allowed actions; resolution uses one labelled note and optional after-photo form. No all-purpose dashboard containing every journey.

Use TasteSkill's app inventory and app-specific audit guidance. Do not import generic decorative image quotas, marketing animation or random styles into a civic form. Current docs were researched, not installed/executed. Before broad UI coding review one City Pulse, resident form and officer queue wireframe. Then inspect real 390/768/1440 widths, plus 320 px overflow, keyboard, reduced motion and Hindi wrapping. No claimed visual verification yet.

## Phased execution and two-person ownership

| Stage | Person A: API/data/security/integration | Person B: UI/maps/accessibility | Exit gate |
| --- | --- | --- | --- |
| 0: align, 10% of time | Freeze auth/media decision, DTOs/errors, new DB config | Wireframes/tokens, route/layout map, typed fixture shapes | Same contract; approved first slice |
| 1: identity + create, 25% | Resident auth, officer provision, report schema/create/own detail, media | Auth screens, resident create/detail, API client and recovery | Real resident creates and retrieves own report |
| 2: resolve + publish, 25% | Conditional assignment/start/resolve, projection/media/search, basic metrics | Officer queue/detail, public list/detail, timeline and map | Full challenge demo plus negative permission tests |
| 3: expanded target, 20% | Confirmations, notifications, aggregates/priority/hotspots | City Pulse/gallery/slider, notifications, bilingual UI, insights | Full conversion PRD feature checklist |
| 4: integration/release, 20% protected | Isolated tests, seed/reset, privacy proof API checks, deployment config | Mobile/keyboard/language/demo walkthrough, screenshot fixes | All P0 evidence recorded, clean build and handoff |

Percentages are planning allocations, not a confirmed deadline estimate. The inherited three-hour plan is high risk for two people and this expanded P0. If only three hours remain, agree to a narrower release or expect incomplete additions; never cut privacy/permissions/verification to label it complete.

Person A owns `apps/api/**`, scripts/runtime, deployment and lockfile dependency changes. Person B owns `apps/web/**` and design tokens. Freeze CONTRACT.md together before branching; Person A integrates cross-cutting changes. No concurrent wholesale edits to root package-lock, shared contract or App.jsx by both people. Use small PRs into a CivicFix integration branch, not direct changes to stable RoadSense main. Integrate a real vertical slice after each stage; fixtures are not completion evidence.

## Acceptance and release evidence

- Auth: missing/expired/revoked sessions 401; resident role injection fails; resident B cannot read/edit A's report; non-assignee officer mutation denied; public registration cannot create officer.
- Lifecycle: exactly four dated status events for normal completion; reject jumps, blank resolution, edit-after-assignment, duplicate resolve; two simultaneous claims yield one winner; stale edits cannot override assignment/withdrawal.
- Optional data: photo absent, denied camera/GPS, text-only/pin-only/no location, tile failure, upload rejection, retry and double-submit all give recovery without lost form content.
- Public boundary: inspect raw JSON for every public endpoint and media access, not just hidden labels; include contact in description/landmark/note/search; confirm withheld/withdrawn content denies access. Test metadata removed and protected photo unavailable by guessed URL.
- Full target: confirmations idempotent under concurrency; alerts only for owner and one per event; read receipts isolated; weekly counts and averages reconcile with >one page of data; no fake zero for missing averages; before/after slider keyboard operable; both languages cover validation and statuses.
- Demo fixtures: 80 synthetic reports across eight weeks, two residents/two officers, all states, missing locations, protected/publishable media and overdue work. Reset only a guarded local `civicfix_demo_*` DB/prefix; never RoadSense, hosted or normal user data. Credentials supplied locally and never committed.
- Build and adapted API tests run against disposable MongoDB/media. Browser-check actual phone/tablet/desktop views and the production build. Phone camera/GPS needs secure context; localhost on the laptop is not a phone preview. Use an approved HTTPS preview for phone testing. Never equate a successful build with full verification.
- Deployment after verification: one same-origin app container, Atlas, Cloudinary if required. Retire vision dependency from CivicFix health/Blueprint only; retain historical RoadSense setup in Git. Free tier suitability/credentials are not confirmed. Preview publishing and any paid resources require their applicable authorisation.

## Review requested and next action

Accept/revise: (1) two-person ownership and Checkpoints A/B, (2) JWT/Cloudinary rule interpretation, (3) immediate safe-text publication with consented demo photos and one citywide officer pool, (4) expanded PRD timing, (5) reuse eligibility. UTC Monday week boundaries and SLA formula from the supplied PRD remain explicit demo defaults pending review; do not imply municipal SLA compliance.

Next approved scope should be **Slice 1: CivicFix identity, isolated storage/database, resident submission and owner detail** after contract/wireframe review. This plan does not authorise converting the runtime, buying kits, creating cloud accounts or pushing default-branch changes.
