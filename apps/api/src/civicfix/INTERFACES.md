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
