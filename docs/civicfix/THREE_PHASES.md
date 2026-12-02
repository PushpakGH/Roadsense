# CivicFix delivery: three backend phases, three frontend phases

This is the current execution breakdown. All supplied requirements are mapped below; delivery priority is explicit. Phases 1–2 prove the challenge MVP, phase 3 completes the expanded conversion target and maps the original later extensions. An unfinished phase-3 extension must be reported as unfinished rather than silently dropped. Original source FR numbers refer to an unavailable source PRD: use concrete requirements, not invented FR definitions.

## Fixed stack and topology

- MongoDB/Mongoose, Express/Node, React/Vite (MERN). Preserve compatible existing versions initially; audit runtime/dependencies before release.
- JWT/RBAC with scrypt passwords, HttpOnly cookie, CSRF/origin checks, throttling and DB-backed revocation. Resident self-registration; operator provisions officers. Admin console/provisioning expansion in phase 3 must not expose public privileged registration.
- Leaflet/react-leaflet map plugin with visible OpenStreetMap attribution, manually selected approximate point, GPS on user action, text/no-location fallback. No AI/location inference requirement.
- Cloudinary for the cloud photo adapter: validated/re-encoded JPEG/PNG, 5 MB and bounded decoded pixels, restricted original/derivatives, report-scoped authorised reads and explicit publication consent. Local development fallback only when configured, never on silent cloud errors.
- **Vercel hosts the React frontend.** Express backend is separately deployed to a compatible Node host (Render is the proposed free preview option; no account/availability assumed). MongoDB Atlas and Cloudinary supply hosted state. No local disk dependence in hosted mode.
- Browser uses relative `/api` through Vite proxy locally and a Vercel external rewrite in preview; proxy the original `/api` prefix consistently. Vercel supports external API rewrites: https://vercel.com/docs/routing/rewrites . FRONTEND owns vercel.json, BACKEND supplies the real API origin and trusted frontend-origin configuration.
- Put API rewrites before SPA fallback; fallback must never turn an unknown `/api` path into index.html. Test cookies, Set-Cookie forwarding, secure/SameSite options, CSRF and logout through the actual preview, including expiry. Do not enable CDN caching for protected/revocable public resources. Only explicitly approved preview origins are trusted.
- Validate image upload delivery against Vercel proxy/provider limits. If necessary use short-lived, bounded, authorised direct-to-Cloudinary upload intents with server verification; any endpoint change must be agreed in the contract before implementation. Never expose API secrets in VITE variables.
- No Python/model process, video queue or Socket.IO dependency in core startup/health. Optional real-time support in phase 3 does not block ordinary request-based refresh.

## Phase 1: identity and resident reporting

| Backend 1: owner A | Frontend 1: owner B |
| --- | --- |
| Create isolated CivicFix API entry/modules, database/media prefix, validated config and DB/storage health. Preserve RoadSense data. | Establish product tokens/wireframes; separate public/resident/officer layouts and routes. Replace inspection branding/navigation in CivicFix UI. |
| Implement register/login/session/logout, JWT verification/revocation, resident role enforcement and idempotent officer provisioning. Publish response fixtures. | Build register/login/logout/role landing, session loading/expiry/recovery, field errors and blocked-route states against shared fixtures then live API. |
| Report model/indexes, public ID, version, history; owner list/create/detail/edit/withdraw. Submitted only edits; request-key duplicate-submit protection. | My reports, new report, own detail/edit/withdraw, timeline start. Categories, description, optional camera/upload, optional GPS/pin/landmark/area/no location. |
| Validated Cloudinary/local adapters, metadata stripping, staging/cleanup, protected media. Create safe public projection from day one; no raw input public fallback. | Photo preview/remove/retry/publication consent and warning. Denied GPS/camera, tile/network failures preserve draft; display approximate/unknown location truthfully. |
| Tests: unauthenticated requests, role injection, resident A/B isolation, malformed data/photos, stale edit/withdraw and revocation. | Responsive 320/390/768/1440 checks, keyboard/focus, accessible validation; prepare translation keys from start rather than hardcoding strings. |

Exit: fresh setup starts without vision; resident registers and submits/retrieves/edits/withdraws a real report with or without photo/location. Officer sign-in reaches an actual authorised area. Cloudinary credentials missing means provider integration is explicitly blocked, not passed.

## Phase 2: officer resolution and public accountability

| Backend 2: owner A | Frontend 2: owner B |
| --- | --- |
| Officer list/detail/assignee lookup; conditional assign-to-self/another active officer, start, notes and resolve with required note/optional after-photo. | Officer overview/queue/detail, search/filters, assignee picker, allowed actions, note/resolution forms; conflict refresh preserving unsaved text. |
| Enforce Submitted → Assigned → In Progress → Resolved; terminal Withdrawn. Non-assignee cannot progress assigned work. Append history atomically. | Status timeline across resident/officer/public; separate evidence and action areas, clear confirmation/success/failure states. |
| Public list/detail/photo, screened text/search, approximate points, consistent publication/withdrawal rules, list pagination. | Public list search/category/status filters and safe detail. Initial City Pulse map/list, legend, marker/list selection and tile failure fallback. |
| Full-collection open/resolved/category counts and correct resolution timestamps. | Actual dashboard totals and resolution evidence; no counts derived only from current page. |
| Tests: concurrent claims/edit/withdraw, illegal jumps, blank/duplicate resolution, raw public payload/media privacy and >one-page aggregate correctness. | End-to-end resident → Officer A → resolved → resident/visitor flow. Verify Officer B denial and no-location report discovery; render phone and desktop again. |

Exit: challenge's five MVP checklist items work against real APIs; direct permission/privacy tests pass. A UI-only demo does not pass. Retired survey APIs return controlled 404 in CivicFix entry point.

## Phase 3: expanded experience, extensions and release

| Backend 3: owner A | Frontend 3: owner B |
| --- | --- |
| City Pulse weekly counters/gallery, eight-week created/resolved series, category mix, category resolution averages, protected hotspot cells. Aggregate independently of pin/gallery limits. | Complete City Pulse landing, Fixed this week gallery, accessible pointer/keyboard before/after slider and single/missing-photo fallbacks; real charts plus text totals and hotspot/list fallback. |
| Same-category nearby lookup; resident confirmations atomic/idempotent/unique and no self-confirmation. Configurable demo SLA/due/priority sorted before pagination. | Inline nearby suggestions, “I see this too”, retained independent report draft; officer priority/date sorting, overdue/due indicators and empty/error insights. |
| Owner status-event notifications and unique read receipts. Stable error/status/category codes for bilingual copy. | Notification bell/list/read interactions; resident completion state with reduced-motion equivalent; persistent English/Hindi across all roles and validation/date/number formats. |
| Guarded reset: 80 synthetic reports, 2 residents/2 officers, eight weeks and edge cases; restricted demo fixture marker for privacy proof. | Privacy proof panel from actual public/authorised payloads for the same synthetic report. Fresh demo walkthrough and screenshot evidence. |
| Original P1 extensions: Other category, officer duplicate/invalid disposition, internal-note visibility, ward/date queries. Before coding, add agreed extension enums/operations to contract; dispositions remain separate from four-state lifecycle. | Other category and ward/date filters, duplicate/invalid handling, public/internal note distinction. Match accepted extension contract; preserve baseline states and privacy. |
| Original P2 extensions: admin authorisation/provisioning and member controls, new-report officer alerts, real-time event channel and other notification adapters only with supplied provider settings/requirements. Persist canonical state; reconnect/refetch required. | Distinct protected admin layout/pages, officer alerts and reconnect UI; optional channel preferences once backend delivery exists. Never claim email/SMS delivered without configured provider and evidence. |
| Prepare hosted Node runtime/Atlas/Cloudinary config, retain rollback baseline, run disposable integration suite and deployment readiness checks. No paid/account changes without approval. | Vercel build/SPA/API rewrite configuration, secret-free client env, live API integration and cookie/upload checks; responsive bilingual/keyboard/reduced-motion audit and final demo. |

Exit: expanded P0 target is verified, and each original P1/P2 item has a concrete completed or explicitly blocked/deferred record. Actual deployment and external notification channels depend on accounts/credentials, supplied requirements and authorisation; configuration alone is not delivery. Public hosting is not claimed until the live journey passes.

Stretch after these gates: human-confirmed Pothole photo suggestion behind a flag. Model unavailable or unsupported category must never block reporting. Keep it out of core startup. Video, dispatch, billing, prediction, government integration and independently verified repair certification remain non-goals.

## Integration checkpoints and acceptance ownership

Backend owns permission/privacy/concurrency and calculation evidence; frontend owns actual responsive/accessibility/interaction evidence; both own the real end-to-end journey. During each phase use fixtures only temporarily. Exchange branch/PR links and merge narrow changes regularly. Both start phase N+1 only after identifying the previous integration failures; independent work can proceed while a provider credential is missing.

Protect time for phase-specific verification rather than postponing all checks to phase 3. No fixed deadline estimate is supported by current evidence. Keep per-role status in BACKEND_PROGRESS.md and FRONTEND_PROGRESS.md; do not modify shared plans or the other role's progress merely to mark a task complete.
