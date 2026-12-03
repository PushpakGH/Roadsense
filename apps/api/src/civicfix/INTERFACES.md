# CivicFix backend internal interfaces (coordinator-owned)

Binding spec for backend modules under `apps/api/src/civicfix/`. Wire format follows `docs/civicfix/CONTRACT.md`.
If a module needs a change here, record it in the final report; do not silently diverge.

Conventions: ESM, Node 20+, no new dependencies beyond package.json (express, mongoose, zod, multer, jsonwebtoken, cloudinary, sharp).
Errors: throw helpers from `errors.js` (`badRequest`, `unauthenticated`, `forbidden`, `notFound`, `conflict`, `tooLarge`, `throttled`, `parseOr400`). Wrap async handlers in `asyncRoute`.
Field error codes: `REQUIRED, TOO_SHORT, TOO_LONG, INVALID, INVALID_CHOICE, INVALID_EMAIL, TAKEN, NOT_ALLOWED, INVALID_PHOTO, PHOTO_TOO_LARGE, PHOTO_TOO_MANY_PIXELS, OUT_OF_RANGE`.
Constants/limits: `constants.js`. Timestamps: use `ctx.now()` (injectable clock), never `new Date()` directly in business logic.

## ctx (passed to every `register(api, ctx)`)
`{ config, models: {connection, User, Session, Report, NotificationReceipt}, media, now }` — see `config.js`, `models.js`, `app.js`.
Every route module exports `register(api, ctx)` and adds routes to the `/api` router (paths below omit `/api`).

## auth/ (Agent: auth)
- `auth/tokens.js`
  - `issueSession(ctx, user, res) -> Promise<{csrfToken, expiresAt}>`: create `Session{jti,userId,expiresAt}`, sign JWT HS256 `{sub:userId, role, jti}` with `iss/aud/exp` from config, set HttpOnly cookie `config.cookie.name` (`path:'/'`, `sameSite`, `secure` from config, `maxAge` = TTL).
  - `csrfFor(ctx, jti) -> string`: HMAC-SHA256(jwt secret, `csrf:${jti}`) base64url. Stateless; returned in session/login/register bodies.
  - `verifyToken(ctx, token) -> claims|null`: algorithms `['HS256']` only; issuer/audience/expiry enforced.
  - `revokeSession(ctx, jti)`; `clearSessionCookie(ctx, res)`.
- `auth/middleware.js`
  - `authenticate(ctx)` (mounted globally in app.js before all routes): reads cookie, verifies JWT, loads non-revoked unexpired `Session` by jti AND active `User`. Sets `req.auth = { user: {id:string, email, displayName, role, phone}, jti } ` or `null`. Never throws for bad tokens (treat as signed out).
    Also enforces, for unsafe methods (POST/PUT/PATCH/DELETE): `Origin` header must be in `config.allowedOrigins` else 403 `ORIGIN_REJECTED`; and if `req.auth` exists, header `x-csrf-token` must equal `csrfFor(jti)` (timing-safe) else 403 `CSRF_FAILED`.
  - `requireAuth` -> 401 `UNAUTHENTICATED` if no `req.auth`.
  - `requireRole(...roles)` -> 401 if signed out, 403 `FORBIDDEN` if role not allowed.
- `auth/provision.js`: `provisionOfficer(models, {email, displayName, password, phone?}) -> {user, created:boolean}` idempotent. Existing officer: update displayName/active=true (password only if supplied). Existing resident with that email: throw (never silently promote).
- `auth/routes.js` endpoints:
  - `POST /auth/register` body `{displayName, email, password, phone?}` (strict: any other key e.g. `role` -> 400 fields `{role:'NOT_ALLOWED'}`). Always creates `resident`. Duplicate email -> 409 `EMAIL_TAKEN` fields `{email:'TAKEN'}`. Success 201 `SessionResponse` + cookie (auto sign-in). Rate limit per IP (10/hour) -> 429.
  - `POST /auth/login` `{email,password}` -> 200 `SessionResponse`; bad creds/inactive -> 401 `INVALID_CREDENTIALS` (same message, constant-time-ish using a dummy hash). Throttle 8 failures/15 min per IP and per email -> 429.
  - `GET /auth/session` -> 200 `SessionResponse` (`user:null, csrfToken:null` when signed out).
  - `POST /auth/logout` -> 204, revokes DB session (JWT becomes useless immediately), clears cookie. Signed-out logout -> 204.
  - `SessionResponse = { user: {id, email, displayName, role, phone} | null, csrfToken: string|null, expiresAt?: ISO }`.
- Script `apps/api/scripts/civicfix-provision-officer.mjs --email E --name N` password from env `CIVICFIX_OFFICER_PASSWORD` (never argv), loads `.env.civicfix`.

## media/ (Agent: media)
- `media/image.js` `processImage(buffer) -> Promise<{buffer, contentType:'image/jpeg'|'image/png', width, height, bytes}>`
  Decode by content (sharp metadata), never trust filename/mimetype. Only jpeg/png. `limitInputPixels: LIMITS.photoPixels` and explicit width*height check -> 400 `INVALID_PHOTO` fields `{photo:'PHOTO_TOO_MANY_PIXELS'}`. Over `LIMITS.photoBytes` -> 413 fields `{photo:'PHOTO_TOO_LARGE'}`. Garbage -> 400 fields `{photo:'INVALID_PHOTO'}`. Apply EXIF orientation (`rotate()`), then re-encode WITHOUT metadata (no EXIF/GPS/ICC comments).
- `media/index.js` `createMediaStore(config) -> MediaStore`; `newPhotoKey(config, kind) -> '<prefix>/reports/<kind>/<uuid>'`.
  `MediaStore = { provider:'local'|'cloudinary', put(key, buffer, contentType), get(key) -> Promise<Buffer|null>, delete(key) (idempotent, never throws for missing), health() -> Promise<boolean> }`.
  - `media/local.js` stores under `config.media.dir`; rejects unsafe keys (`..`, absolute, backslash).
  - `media/cloudinary.js` `createCloudinaryStore(config, sdk = cloudinary.v2)`: configure from config (not global env mutation where avoidable). Upload `type:'authenticated'`, `resource_type:'image'`, `public_id:key`, `overwrite:false`. `get` fetches a short-lived signed authenticated URL server-side and returns bytes (API remains the privacy boundary; provider URLs never reach clients). `delete` = `uploader.destroy(key,{type:'authenticated',invalidate:true})`. Upload errors propagate (no silent local fallback).
- `media/photos.js`
  - `photoUpload(field='photo')`: multer memoryStorage, `fileSize: LIMITS.photoBytes`, `files:1`, `fields:30`, `fieldSize: 16*1024`, also accepts JSON bodies untouched (only runs for multipart).
  - `stagePhoto(ctx, file, {kind, publishable}) -> photoRef` (processImage + put; ref shape = models.js photoRefSchema).
  - `discardPhoto(ctx, ref)` best-effort delete, swallow errors.
  - `sendPhoto(ctx, res, ref)`: 404 if ref missing/bytes missing; headers `Content-Type` from ref, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Disposition: inline`.

## reports/ resident (Agent: reports)
- `reports/screening.js` `screenText(text, {reporter}) -> {text, redacted:boolean}` replaces emails, phone-like numbers (>=8 digits allowing spaces/dashes/dots/parens/+), and the reporter's own email/phone with `[contact removed]`. `looksLikeContact(q) -> boolean` for search queries.
- `reports/projection.js`
  - `buildPublicProjection(reportLike, reporter) -> public subdoc` (`eligible`, screened `description`, `locationLabel`, approximate `point` rounded to `PUBLIC_POINT_DECIMALS`, `searchText` lowercase of description+label, `withheldReason`). Status `withdrawn` => `eligible:false`. Missing description after screening => withheld.
  - `locationLabel(location)`: landmark || area || (point ? 'Pinned location' : 'Unknown location'), screened.
  - `toPublicDTO(report, {detail=false})` exactly CONTRACT minimal public DTO; photo URLs `/api/reports/<publicId>/photos/<kind>` only if ref exists AND `publishable` AND report public-eligible. Timeline: only `PUBLIC_EVENT_KINDS`, note = `publicNote` (omit if null). No ids of actors.
  - `toOwnerDTO(report, {now})` = public fields + `id, version, location:{landmark, area, point:{lat,lng}|null, indicator, label}, photos:{original:{url:'/api/me/reports/<id>/photos/original', publishable}|null, after:{url}|null}, publication:{eligible, withheldReason?}, allowedActions` (`['edit','withdraw']` iff submitted), timeline includes `edited` and `withdrawn` events, notes are canonical.
- `reports/service.js` pure-ish functions using ctx: `createReport, listOwnReports, getOwnReport, editOwnReport, withdrawOwnReport`. Every mutation is ONE conditional `findOneAndUpdate` matching `{_id, reporterId, status:'submitted', version}`; `$inc:{version:1}`; push history event `{eventId: randomUUID(), kind, fromStatus, toStatus, actorId, actorRole, at: ctx.now()}`; recompute `public` projection in the same update. Zero matches -> re-read: missing/foreign -> 404, else 409 (`INVALID_TRANSITION` if status not submitted, `VERSION_CONFLICT` if version mismatch). Photo replace: stage new first; on failed write discard staged; on success discard old.
  `publicId`: `CF-` + 8 chars Crockford base32 (crypto random), retry on duplicate key.
  `requestKey`: repeat create with same reporter+requestKey returns existing report with 200 (not a second report).
- `reports/me-routes.js` (resident-only via `requireRole('resident')`):
  - `GET /me/reports?page&pageSize&status` -> `{items:OwnerDTO[], page, pageSize, total}` sort createdAt desc, _id desc.
  - `POST /me/reports` multipart (field `photo`) or JSON: `category, description, landmark?, area?, lat?, lng?` (both or neither; lat -90..90, lng -180..180 else fields `OUT_OF_RANGE`), `requestKey?`, `photoPublishable?` ('true'|'false'|bool, default false). 201 OwnerDTO (200 on requestKey replay).
  - `GET /me/reports/:id` -> OwnerDTO; foreign/missing/invalid id -> 404.
  - `PATCH /me/reports/:id` multipart/JSON: `version` required + any of the above fields, `clearLocation?`, `removePhoto?`, `photoPublishable?`.
  - `POST /me/reports/:id/withdraw` `{version}` -> OwnerDTO (status withdrawn, public.eligible false).
  - `GET /me/reports/:id/photos/:kind` owner only, `sendPhoto`.
  - Reserve: `GET /me/reports/nearby` must be registered BEFORE `/me/reports/:id` (phase 3; return 404 NOT_FOUND placeholder until implemented is NOT acceptable — just leave a comment marker where it will go).

## Tests
`node --test --test-concurrency=1 test/civicfix/` via `npm --workspace apps/api run civicfix:test`. Use `test/civicfix/helpers.js` (`startTestApi`, `Client`, `makeJpeg`, `makePng`, `photoForm`). One `startTestApi()` per test file (before/after hooks).

---------------------------------------------------------------------------------------------------
# Phase 2 + 3 specs (coordinator, binding)

## Reference pattern (COPY IT)
`reports/service.js` + `reports/me-routes.js` + `test/civicfix/reports-me.test.js` are the reviewed reference.
Reuse exported helpers: `toObjectId`, `historyEvent(ctx, actor, kind, extra)`, `explainMiss(ctx, filter, {status:[...], version})`,
`reporterOf`, `buildLocation`; `buildPublicProjection`, `toPublicDTO`, `toOwnerDTO` (reports/projection.js); `screenText`,
`looksLikeContact` (reports/screening.js); `stagePhoto/discardPhoto/sendPhoto/photoUpload` (media/photos.js);
`triageFor`, `priorityExpression` (triage.js); `weekStartUTC/currentWeek/trendWeeks/elapsedDays/REPORTING_TIMEZONE` (time.js);
`pageQuery`, `versionField`, `boolField` (reports/validation.js); `requireRole` (auth/middleware.js).
Rules: one conditional `findOneAndUpdate` per mutation; `$inc version` on every lifecycle/note mutation; history pushed in the
same update; use `ctx.now()`; never return storage keys, passwords, confirmer ids or reporter contact on non-officer surfaces;
all API responses are already `Cache-Control: no-store` (app.js) — keep it; JSON errors via errors.js helpers.
Tests: `startTestApi({ now })` accepts an injectable clock (`now: () => Date`); use it for week/SLA boundaries.

## Lifecycle (officer) — module `officer/` (Agent: officer)
`submitted → assigned → in_progress → resolved`; `submitted → withdrawn` (resident). Resolved/withdrawn terminal.
- `GET /officer/officers` → `{items:[{id, displayName}]}` active officers only, sorted by displayName.
- `GET /officer/reports` query: `view=open|unassigned|mine|resolved|withdrawn|all` (default `open`; `open`/`unassigned`/`mine` exclude terminal;
  `all` excludes nothing), `sort=priority|newest|oldest` (default `priority` for open/unassigned/mine, `newest` otherwise), `category`, `status`,
  `q` (escaped, case-insensitive match on canonical description/landmark/area/publicId), `page`, `pageSize`.
  Priority sort must be an aggregation (`$addFields: {priority: priorityExpression(now)}`, sort `priority desc, createdAt asc, _id asc`) BEFORE `$skip/$limit`.
  Response `{items: OfficerSummary[], page, pageSize, total}`; OfficerSummary = `{id, publicId, category, description, status, location:{label, indicator},
  createdAt, updatedAt, version, assignee:{id, displayName}|null, confirmationCount, hasPhoto:{original:boolean, after:boolean}, triage: triageFor(...)}`.
- `GET /officer/reports/:id` → OfficerDTO = owner-DTO-like fields + `reporter:{displayName, email, phone}` (necessary contact; only here),
  `assignee:{id, displayName}|null`, `timeline:[{eventId, kind, status?, fromStatus?, at, note?, publicNote?, actor:{id, displayName, role}}]` (full audit),
  `photos:{original:{url:'/api/officer/reports/<id>/photos/original', publishable}|null, after:{...}|null}`, `publication:{eligible, withheldReason?}`,
  `resolution:{note, publicNote, resolvedAt, resolver:{id, displayName}}|null`, `triage`, `allowedActions` for THIS officer:
  `assign` (submitted & unassigned), `start` (assigned & assignee==me), `note` (see rule), `resolve` (in_progress & assignee==me).
  `demoFixture: true` only when `ctx.config.demoMode && report.demoFixture` (privacy-proof panel eligibility); otherwise omit the key.
  Use `.populate`-free explicit lookups selecting only `displayName` for officers — never leak officer email/phone/passwordHash.
- `POST /officer/reports/:id/assign` `{assigneeId, version}`: assignee must be an active officer (else 400 fields `{assigneeId:'INVALID'}`).
  Filter `{_id, status:'submitted', assigneeId:null, version}` → `$set {status:'assigned', assigneeId}`, event `assigned` (fromStatus submitted, toStatus assigned, assigneeId).
- `POST /officer/reports/:id/start` `{version}`: filter `{_id, status:'assigned', assigneeId: me, version}` → `in_progress`.
- `POST /officer/reports/:id/notes` `{note, version}` (1–2000 trimmed): allowed if (status submitted AND assigneeId null) OR (assigneeId == me AND status != withdrawn).
  Event kind `note` (no status change) with `note` canonical and `publicNote = screenText(note,{reporter}).text` (null if empty after screening).
- `POST /officer/reports/:id/resolve` multipart or JSON `{note, version, photoPublishable?}` + optional `photo` (after-photo): filter `{_id, status:'in_progress', assigneeId: me, version}`
  → `$set {status:'resolved', resolvedAt: now, resolution:{note, publicNote, resolverId, resolvedAt}, 'photos.after': ref}` + event `resolved`. Blank note → 400 fields `{note:'REQUIRED'}`.
  Stage photo before write; discard on miss/failure.
- Miss explanation (after a conditional write matches nothing): report missing → 404; terminal or wrong status → 409 `INVALID_TRANSITION`;
  status OK but assigned to someone else (start/resolve/note) → 403 `NOT_ASSIGNEE`; claim of an already-assigned report → 409 `ALREADY_ASSIGNED`;
  version mismatch → 409 `VERSION_CONFLICT`.
- `GET /officer/reports/:id/photos/:kind` (officer) → sendPhoto.
- Do NOT change public projection eligibility on assign/start/resolve; but re-run buildPublicProjection when you write it is unnecessary — status is read from the root doc.

## Public — module `public/` (Agent: public)
Visibility rule (ONE function, used everywhere): `public.eligible === true && status !== 'withdrawn'`.
- `GET /reports` query `q` (≤100 chars; if `looksLikeContact(q)` → empty result `total:0`; otherwise escaped regex on `public.searchText`), `category`, `status` (any non-withdrawn),
  `page`, `pageSize`. Sort `createdAt desc, _id desc`. Items = `toPublicDTO(report)` WITHOUT `timeline`/`resolution` keys (list summary). `{items,page,pageSize,total}`.
- `GET /reports/:publicId` → full `toPublicDTO(report,{detail:true})`; not visible/unknown → 404.
- `GET /reports/:publicId/photos/:kind`: visible report AND ref exists AND `ref.publishable` AND (kind original, or kind after with status resolved) → sendPhoto; else 404.
  Rechecked on every read (no caching).
- `GET /city-pulse` → `{timezone:'UTC', week:{start,end}, metrics:{reportedThisWeek, fixedThisWeek, averageDaysToFix: number|null}, pins:[{publicId, category, status, description, locationLabel, point:{lat,lng}}],
  pinsTotal, gallery:[{publicId, category, resolvedAt, photos:{original?, after}}], generatedAt}`.
  Metrics over ALL visible reports via countDocuments/aggregation (independent of pin/gallery limits): reported = createdAt in week; fixed = resolvedAt in week;
  average = mean(resolvedAt − createdAt in days) over reports resolved this week, `null` if none (never 0 for missing), round to 1 decimal.
  Pins: visible reports with `public.point`, newest first, limit 500. Gallery: visible resolved with publishable after-photo, newest resolvedAt first, limit 12.
- Public DTO must never contain: `_id`/`id`, reporterId, assigneeId, actor ids, email, phone, displayName, storage keys, `version`, `requestKey`, canonical description/landmark/area/point.

## Testing review extension — 2026-12-03

- `POST /me/reports/:id/reopen` is resident/owner-only, strict `{version,reason}` (trimmed 10–2000 chars), within seven days inclusive of current resolution, prior active officer required. Atomic Resolved → Assigned, same assignee, version/reopenCount +1, current resolution/resolvedAt/after-photo cleared; prior completion retained in protected resolutionHistory. Public `reopened` event includes screened reason, no actor IDs. Conflicts: VERSION_CONFLICT, INVALID_TRANSITION, REOPEN_WINDOW_CLOSED, ASSIGNEE_UNAVAILABLE. Owner DTO adds reopenUntil/reopenCount and allowedAction reopen. Priority adds 10 per reopen in JS and Mongo expressions.
- `GET /officer/notifications`, `POST /officer/notifications/read`: same notification shape/read semantics below, officer-only; only reopened history events explicitly addressed to that officer. No contact information in notification payloads.
- Resolution DTO adds hasAfterPhoto. Insights totals add resolvedWithoutPhoto (current resolved records only). Missing proof is distinct from private unpublished proof.
- Owner list additionally accepts q/category, always scoped by reporterId.

## Insights — module `insights/` (Agent: insights)
- `GET /officer/insights` (officer) → `{timezone:'UTC', generatedAt, scope:'all CivicFix reports (withdrawn excluded)',
  totals:{open, submitted, assigned, inProgress, resolved, overdue}, byCategory:[{category, open, resolved, total}] (all 4 categories, zeros included),
  trend:[{weekStart, created, resolved}] (8 weeks oldest→newest via trendWeeks; created by createdAt, resolved by resolvedAt; withdrawn excluded),
  resolutionAverages:[{category, averageDays:number|null, resolvedCount}] (reports resolved within the 8-week window)}`.
  All via aggregation over the full collection (never from a page). Overdue = open && now > createdAt + targetHours (use the SLA table).
- `GET /officer/hotspots` (officer) → `{cellSizeM:250, windowStart, windowEnd, minReports:2, cells:[{cellId, center:{lat,lng}, total, byCategory:{pothole,...}}], unmappedCount}`.
  Window = trendWeeks(now)[0].start … now; uses PROTECTED `location.point` (officer-only endpoint); withdrawn excluded; reports without point counted in `unmappedCount`.
  Grid: `dLat = 250/111320` degrees; row = floor(lat/dLat); for that row use `dLng = 250/(111320*cos(rowCenterLatRadians))`; col = floor(lng/dLng);
  cellId=`${row}:${col}`; center = cell centre (row+0.5, col+0.5). Only cells with total ≥ 2. Sort total desc then cellId. Put grid math in `insights/grid.js` with boundary unit tests.

## Engagement — module `engagement/` (Agent: engagement) — registered BEFORE /me/reports/:id
- `GET /me/reports/nearby?category&lat&lng` (resident): candidates = visible (public rule) AND status in OPEN AND same category AND `public.point` within 150 m of (lat,lng)
  (`$geoNear`/`$nearSphere` on `public.point` 2dsphere, maxDistance NEARBY_RADIUS_M) AND reporterId != me. Limit 5.
  Items: `{publicId, category, description (public), status, location:{label, indicator}, createdAt, confirmationCount, confirmedByMe:boolean}` — no point, no ids.
  Validation: category required enum; lat/lng required numbers in range → else 400 fields.
- `PUT /me/confirmations/:publicId` (resident, no body; CSRF applies): ONE conditional update
  `{publicId, 'public.eligible':true, status:{$in:OPEN}, reporterId:{$ne:me}, 'confirmations.userIds':{$ne:me}}` → `$addToSet userIds`, `$inc count:1`. Do NOT bump `version`
  (a stranger confirming must not conflict with the owner's edit). On miss: not visible → 404; own report → 403 `SELF_CONFIRMATION`; already confirmed → 200 same shape;
  closed → 409 `INVALID_TRANSITION`. Response `{publicId, confirmed:true, confirmationCount}`. Concurrent duplicate PUTs count once.
## Notifications — module `notifications/` (Agent: engagement)
- Derived from committed history: events of kinds `NOTIFY_EVENT_KINDS` on reports where reporterId == me. No separate notification collection.
- `GET /me/notifications?page&pageSize` → `{items:[{eventId, kind, status, at, read:boolean, report:{id, publicId, category}}], page, pageSize, total, unreadCount}` newest first
  (aggregation: `$match reporterId` → `$unwind history` → `$match kind in …` → `$lookup notification_receipts` by {userId, eventId}). unreadCount over ALL, not page.
- `POST /me/notifications/read` `{eventIds?: string[] (≤100), all?: true}` → validate every eventId belongs to my notifications (foreign/unknown → 404, nothing written);
  upsert receipts (unique index; duplicates ignored) → `{unreadCount}`. Idempotent.

## Demo + deploy (Agent: demo)
- `scripts/civicfix-demo-reset.mjs` + `src/civicfix/demo/seed.js` (`seedDemo(models, media, {now, password})` returns counts).
  Guards (refuse with non-zero exit, before ANY write): `CIVICFIX_DEMO_MODE=true`; db name must start with `civicfix_demo_`; host must be loopback (127.0.0.1/localhost) —
  refuse `mongodb+srv` and any non-loopback host; media provider must be local and media prefix must start with `civicfix_demo`; password from env `CIVICFIX_DEMO_PASSWORD` (≥8).
  Reset = drop that demo DB + delete that demo media dir, then seed: 2 residents, 2 officers, 80 synthetic reports over the last 8 weeks (relative to now) across all 4
  categories, 3+ geographic clusters (Mumbai-ish coords), all statuses, overdue open work, prior confirmations, ≥5 with no location, ≥6 resolved with publishable
  before/after photos (sharp-generated synthetic images, no real photos), ≥1 non-publishable (protected) photo, ≥1 open report owned by resident B confirmable by
  resident A near a known point, ≥2 `demoFixture:true` reports with synthetic reporter contact in protected fields. History must be lifecycle-consistent
  (submitted→assigned→in_progress→resolved with increasing timestamps, assignee set, resolution matching), version = 1 + number of mutations, public projection via buildPublicProjection.
  Running twice yields identical counts. Print credentials' emails only (never passwords).
- `render.yaml`: ADD a `civicfix-api` Node web service (keep existing RoadSense services for rollback): build `npm ci --workspaces=false --prefix . && npm --workspace apps/api ci`? —
  simplest correct: `buildCommand: npm ci`, `startCommand: npm --workspace apps/api run civicfix:start`, `healthCheckPath: /api/health`, env NODE_ENV=production, HOST=0.0.0.0,
  TRUST_PROXY=1, COOKIE_SECURE=true, COOKIE_SAMESITE=lax, MEDIA_PROVIDER=cloudinary, and `sync:false` for CIVICFIX_MONGODB_URI, JWT_SECRET, ALLOWED_ORIGINS, CLOUDINARY_*.
  Note: production config listens on `config.port` — Render injects PORT; verify index.js honours it.
- `apps/api/CIVICFIX_DEPLOY.md`: hosted topology (Vercel frontend rewrite `/api/:path*` → API origin, before SPA fallback; Render/Node API; Atlas; Cloudinary), required env,
  cookie/CSRF notes (same-origin through rewrite ⇒ SameSite=Lax works), smoke checklist. No secrets.

Pin descriptions are screened public excerpts capped at 240 characters. No reporter identity/contact/canonical text is added. Photos are limited to 4 MiB (20 MP decoded); multipart overhead must fit the Vercel function body limit.
