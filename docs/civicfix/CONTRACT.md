# CivicFix shared contract

## Integrated extension — 2026-12-03

The testing-recommendation review adds the following compatible behavior. The statuses and roles below remain unchanged.

- Resident `POST /me/reports/:id/reopen` accepts strict `{version, reason}` (trimmed reason 10–2000 chars). Owner only; currently Resolved, with a previous active officer, within seven days inclusive of current `resolution.resolvedAt`. Missing/foreign 404, wrong role 403, stale version 409 VERSION_CONFLICT, wrong status 409 INVALID_TRANSITION, expired window 409 REOPEN_WINDOW_CLOSED, unavailable prior officer 409 ASSIGNEE_UNAVAILABLE. One conditional update returns the OwnerDTO; retries with stale state cannot increment twice.
- Reopen returns Assigned to the same officer, clears current resolution/resolvedAt/after-photo, archives prior completion privately, appends `reopened` history with screened public reason, increments `reopenCount` and `version`. Priority adds `10*reopenCount` in both calculations and database sorting. OwnerDTO adds `reopenCount`, `reopenUntil` and eligible `reopen` allowedAction. Server checks eligibility again at mutation time.
- Resolution DTOs add `hasAfterPhoto:boolean` to distinguish missing evidence from unpublished evidence. Officer insights totals add `resolvedWithoutPhoto` for currently Resolved reports lacking after-photo; reopen removes the report from that count.
- Officer `GET /officer/notifications` and `POST /officer/notifications/read` use the resident alert envelope and receipt rules, but only include `reopened` events addressed to that officer's ID in the committed event. Other officers cannot read/acknowledge those events. Resident alerts remain assigned/in-progress/resolved.
- Owner report lists accept `q` and `category` as well as existing pagination/status, retaining ownership in every query. Ward and invalid-disposition changes remain deferred as described in TESTING_REVIEW.md.

Read START_HERE.md and THREE_PHASES.md first, then PLAN.md for rationale. Use this shared contract for role implementation; coordinate changes rather than editing it independently. All paths are under `/api`. Current implementation details and evidence are in INTERFACES.md and TESTING_REVIEW.md; deferred extensions remain labelled. The stack is MERN/JWT/Leaflet/Cloudinary with Vite web and Express API services in one Vercel Preview project. Frontend uses relative /api through local proxy/preview rewrite. Phase-3 extensions require an agreed contract addition before implementation; preserve existing enum/API compatibility.

## Shared wire format

Categories: `pothole | garbage | streetlight | water_leak`.
Statuses: `submitted | assigned | in_progress | resolved | withdrawn`.
Roles: `resident | officer`. UI display labels come from English/Hindi dictionaries.
ISO UTC timestamps; GeoJSON `[longitude, latitude]`; list shape `{items, page, pageSize, total}` with page size default 20, max 50 and stable sort tie-break by ID. City Pulse map/gallery are bounded separately from aggregate totals.
Error shape `{error:{code,message,fields?}}`; fields map input names to stable error codes translated by the client. Do not expose stack traces, secrets, internal paths or private records. Protected/revocable responses use `Cache-Control: no-store`.

Minimal public DTO:
```
{
  publicId, category, description, status,
  location: { label, indicator: "approximate" | "unknown", point?: {lat,lng} },
  createdAt, updatedAt, confirmationCount,
  timeline: [{eventId, kind, status?, at, note?}],
  photos: {original?: reportScopedUrl, after?: reportScopedUrl},
  resolution: null | {note, resolvedAt}
}
```
All displayed text is the screened public projection. No IDs of actors/reporters, raw location or provider keys. List responses may omit timeline/resolution details; all surfaces use the same visibility decisions.

Owner DTO additionally includes internal `id`, `version`, canonical editable fields, photo-publication choices and `allowedActions`. Officer detail additionally includes assignee and necessary private contact, full audit events and calculated due/priority fields. Never expose officer contact accidentally through a populated user object. Compute `allowedActions` server-side; still enforce each action at write time.

## Endpoint ownership

| Endpoint | Guard and response |
| --- | --- |
| GET `/health` | Minimal DB/storage readiness; no vision requirement |
| POST `/auth/register` | Name/email/password, optional phone; resident only; validate and rate limit |
| POST `/auth/login`, GET `/auth/session`, POST `/auth/logout` | Existing account checks; session response provides current user/role and CSRF token as appropriate |
| GET/POST `/me/reports` | Resident own list; multipart create with request key and optional photo |
| GET/PATCH `/me/reports/:id` | Owner only; edit Submitted with expected version; multipart supports replacement/removal |
| POST `/me/reports/:id/withdraw` | Owner, Submitted, expected version |
| GET `/officer/reports`, `/officer/reports/:id`, `/officer/officers` | Officer only; default open queue; all service-area reads, active assignees |
| POST `/officer/reports/:id/assign` | Officer, Submitted/unassigned; body `{assigneeId,version}`; atomic update |
| POST `/officer/reports/:id/start` | Assigned officer, Assigned, expected version |
| POST `/officer/reports/:id/notes` | Eligible officer per PLAN; `{note,version}` |
| POST `/officer/reports/:id/resolve` | Assigned officer, In Progress; multipart note/version/optional after-photo/publication choice |
| GET `/reports`, `/reports/:publicId` | Published projection only; q/category/status/pagination |
| GET `/reports/:publicId/photos/:kind` | Original/after; checks publication and photo eligibility on every read |
| GET `/me/reports/:id/photos/:kind`, `/officer/reports/:id/photos/:kind` | Owner/officer guard and report visibility |
| GET `/city-pulse` | Public weekly counters, bounded approximate pins/gallery; actual aggregate totals independent of limits |
| GET `/me/reports/nearby` | Resident; category/lat/lng; bounded safe suggestions; register before `:id` route |
| PUT `/me/confirmations/:publicId` | Resident, published open report owned by another resident; idempotent membership update |
| GET `/officer/insights`, `/officer/hotspots` | Officer full-collection aggregates and protected spatial buckets |
| GET `/me/notifications`, POST `/me/notifications/read` | Owner only, paginated alerts and owned event IDs |

Missing session 401; wrong role/unauthorised officer mutation 403; other resident's private object or unavailable public report/media 404; stale version/status transition 409; validation 400; upload too large 413; throttle 429. UI refreshes relevant report and controls after conflict without discarding an unsaved resolution note.

## Proposed calculation rules

Open = Submitted/Assigned/In Progress; exclude Withdrawn from working aggregates. Eight-week trends and City Pulse use Monday UTC as explicitly proposed by supplied PRD; label the reporting timezone. Missing averages return `null`, not zero. Weekly resolved uses resolution timestamp, not last edit. Public and officer totals can differ because publication eligibility differs; label scopes.

Demo SLA category targets: water leak 24h/severity 4, pothole 48h/3, garbage 48h/2, streetlight 72h/2. Due time creation + target. Overdue while open when server time exceeds due time. Priority = `10*severity + floor(10*ageHours/targetHours) + min(confirmations,10)`, older/ID tie-break. Apply before pagination; labels say demo triage policy. These are not measured safety severity or official response promises.

Proposed nearby: same category, published/open, 150m from approximate point; permit independent reports. Hotspots: eight-week protected points, approximately 250m cells, minimum two reports. Label cells as counts of reports, not verified incidents or precise density measurements. Define geographic cell math and boundary tests before implementation.

Text limits and decoded-image pixel limits must be frozen with fixtures before slice 1. Recommend description 10–2000 chars, public note 1–2000, landmark 200, display name 2–80, password 8–128, photos 4MB/20MP; API and UI share the accepted constants. Preserve user text with safe escaping; no arbitrary remote file URL input.


## Integrated release hardening — 2026-12-03

Coordinated frontend/backend update under the user's full-project hardening request:
- Photos: maximum **4 MiB / 20 MP** for original and after-photo, so multipart requests remain below the free Vercel function body ceiling. Both UI forms validate before submission. Existing stored photos remain readable.
- City Pulse pins add `description` (screened public excerpt, at most 240 characters) and `locationLabel` (screened label). Existing `publicId`, category, status and approximate point remain. Never add reporter name, email, phone or canonical text to pins.
- Authentication throttles use MongoDB `auth_rate_limits`, HMAC identifiers scoped per route/IP/email/window and a TTL index. They survive cold starts and multiple instances; expired windows stop counting immediately. Registration counts attempts; login counts failures. HTTP 429 includes `Retry-After`.
- API responses include a server-generated `X-Request-ID`. Unexpected-error logs exclude exception messages/stacks/input; field-error codes remain stable after Zod 4 migration.
- Supported deployment runtime: Node.js 24 LTS. Connection pools are bounded; startup adds declared indexes without dropping independently managed ones. No destructive migration or hosted data reset is required.


## Account security extension

`/account` is protected for resident and officer; `/forgot-password`, `/reset-password`, `/verify-email` are public recovery pages. Header account disclosure links to settings and sign-out; mobile notifications retain accessible names and counts.

| API | Contract |
| --- | --- |
| GET `/auth/capabilities` | Public `{passwordRecovery:boolean,emailVerification:boolean}`; true only with configured mail transport. No provider secrets. |
| POST `/auth/password` | Auth/CSRF; strict `{currentPassword,newPassword}` (new 8–128 chars). Wrong current password 403 CURRENT_PASSWORD_INCORRECT without signing out. Atomic credential replacement/increment; revoke older sessions/recovery links; issue fresh current session. |
| POST `/auth/logout-all` | Auth/CSRF; increment credential version, revoke sessions/recovery, clear current cookie; 204. |
| POST `/auth/password/forgot` | Normalised email, shared IP/email throttles; disabled mail 503 MAIL_UNAVAILABLE for all accounts. With mail: uniform 202 body/response floor for known/unknown/inactive/delivery failure; raw token only in delivery adapter. |
| POST `/auth/password/reset` | Strict `{token,newPassword}`; random 32-byte token, SHA-256 stored, expires after 20 min. Same-document atomic token consumption and password replacement; one winner under concurrency. Revokes all sessions; 204, requires new sign-in. Expired/replayed/inactive/invalid token 400 LINK_INVALID. |
| POST `/auth/email/request` | Auth/CSRF; bounded per-user requests; real mail adapter; 202 or explicit 503 on transport failure. |
| POST `/auth/email/verify` | Token only, IP throttled, single use/24-hour expiry/active account; atomic mark verified, 204. |

Session user adds `emailVerified:boolean`. JWT adds `sv` (credential version); absent `sv` remains compatible with existing version-0 accounts. Server compares it on every request, so an old-password login already in flight cannot create a surviving session after password replacement. Tokens are delivered in URL fragments, removed from browser address on entry and never persisted in Redux/query/localStorage or logged. Public users remain anonymous; email verification is optional in the multi-city pilot, not a claimed identity check. Resend is optional (`MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM`, trusted `APP_PUBLIC_URL`); no keys/sender have been invented and live delivery remains disabled until configured.


## Publication-review extension

`POST /officer/reports/:id/publication` accepts strict `{version,hidden:boolean,reason:string}` (trimmed 10–2000 chars), with auth/CSRF and the assignee/unassigned-Submitted note guard. It atomically commits moderation, screened projection, version and a private `publication` history event. Concurrent/stale 409 VERSION_CONFLICT; unauthorised officer/resident 403; missing/foreign ID 404. Owner edits preserve a hold. Withdrawn reports cannot be restored through moderation. Repair lifecycle/status remains unchanged.

Officer detail adds `moderation:{hidden,reason,at}` and a `publication` allowed action; canonical review reason/audit never enters public or owner timelines. Owner publication adds withheldReason `officer_review` and a clear UI notice. Visibility filters and public photo checks use the same eligibility gate across list/detail/search/pins/gallery/metrics/nearby. Restoring recomputes screening; it is not a repair confirmation.

The offline backup/restore CLI and health/load probes add no web endpoints or administrative role. See OPERATIONS.md for encrypted local archives, empty local recovery targets, limits, custody/quiescence and remaining operator responsibilities. User decision: remain a multi-city community pilot; do not invent municipality/ward routing.
