# Backend checkpoint

## Integrated testing recommendation checkpoint — 2026-12-03

Feature commit `c30c655` is deployed as Preview `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh` through the submitted hostname. Live Cloudinary/Atlas journey passed photo creation, officer lifecycle, resident reopen and officer alert/read with priority +10. Two isolated test accounts were deactivated and sessions revoked. No shared database reset or credential changes were needed for this release.

On the integrated frontend branch, added owner/version/clock-conditional seven-day reopen, private completion/evidence history, screened public reopen events, same active officer assignment, reopen-weighted triage in JS/Mongo, officer-scoped reopen notifications/read receipts, resolution evidence flags and insights no-after-photo count. Owner-list q/category filters now work without losing owner scope. Revised synthetic seeding produces three guaranteed 250 m cells and category-consistent labelled descriptions. No shared Atlas reset or breaking status/role change.

Final full `civicfix:test` suite: 230 passed, 0 failed. Additional browser journey used a real disposable local API; both public privacy and resident/officer transition surfaces were checked. Contract extension is coordinated in CONTRACT.md/INTERFACES.md. The reusable `npm run civicfix:preview` launcher isolates its own MongoDB and temporary media, binds loopback, and sets the frontend to the real API. Details, verified source context and ward/moderation deferrals are in [TESTING_REVIEW.md](TESTING_REVIEW.md). Earlier checkpoints below are historical.

Owner: backend developer/agent. Branch: `feat/civicfix-backend` (from `main` @ a85ef48, which already contains the merged planning pack).
Mode: coordinator + parallel coding subagents; coordinator owns decisions, shared skeleton, review and verification.

- Phase 1: **complete (local)** — identity, resident reporting, media adapters, public projection groundwork, contract fixtures. Cloudinary provider integration is implemented but **blocked on credentials** (mock-tested only).
- Phase 2: **complete (local + real cloud services)** — officer queue/detail/assign/start/notes/resolve with conditional writes, public list/search/detail/photos, full-collection insights.
- Phase 3: **complete for the agreed P0 scope** — City Pulse, nearby + idempotent confirmations, notifications + read receipts, 8-week trends, resolution averages, protected hotspots, demo SLA/priority, guarded demo reset (80 synthetic reports), Render config + deploy guide. P1/P2 extensions blocked/deferred as recorded below. Not deployed (needs account + authorisation).
- Integration: frontend branch merged (`64ce975`); integration commits `integration(web): …` (apps/web only, for frontend-owner review) and backend fixes `3a99907`, `061f729`.
- Current commit / exact checks: see Evidence log below.
- Dependencies/credentials (values live only in git-ignored `apps/api/.env.civicfix`; never here):
  - MongoDB Atlas: supplied 2026-12-02; connectivity verified (ping ok, dedicated `civicfix` database, empty). Used for local dev runs only; tests use in-memory MongoDB; demo reset refuses hosted DBs by design.
  - Cloudinary: **verified 2026-12-02** with the real cloud name (the earlier `CivicFix-Backend` value was the key label, not the cloud name). Dev env now uses `MEDIA_PROVIDER=cloudinary`. Check anytime: `npm --workspace apps/api run civicfix:check-cloudinary` (ping, authenticated upload, signed server read, unsigned `/upload/` 404 and `/authenticated/` 401, delete confirmed via Admin API).
  - Node host (Render) account: not supplied; config prepared only.

## Backend architecture decisions (coordinator)

| Topic | Decision | Why |
| --- | --- | --- |
| Isolation | New entry `apps/api/src/civicfix/index.js` + `app.js` factory; own mongoose connection (`createConnection`) and DB `civicfix` (tests: in-memory). Legacy `src/server.js` untouched. | Preserve RoadSense data/code; no vision/Socket.IO in CivicFix startup/health. |
| Run | `npm --workspace apps/api run civicfix:dev` (port 3100), env file `apps/api/.env.civicfix` (example committed). | Separate from RoadSense port 3000. |
| Auth | JWT HS256 in HttpOnly cookie `civicfix.sid`, iss/aud/exp verified, `jti` checked against DB session + active user on every request (instant revoke/deactivate). scrypt passwords (reused). Stateless CSRF token = HMAC(secret, jti) returned in session bodies, sent as `X-CSRF-Token`; Origin allow-list on all unsafe methods. | THREE_PHASES JWT/RBAC requirement without losing revocation; no tokens in JS-readable storage. |
| Roles | `resident` (self-register only), `officer` (CLI `civicfix:provision-officer`, password from env only). Registration rejects any `role` key. | No public privileged registration. |
| Media | `sharp` decode-by-content → rotate → re-encode JPEG/PNG without metadata; 5 MB / 20 MP. Stores: `local` (dev) and `cloudinary` (`type: authenticated`, API streams bytes; provider URLs never reach clients). Production refuses local; cloud errors never fall back. | Contract media rules; Cloudinary privacy boundary stays in API. |
| Public boundary | Server-derived `public` sub-document (screened text, ~110 m rounded point, eligibility). Public routes read only that. | No raw-input public fallback. |
| Writes | One conditional `findOneAndUpdate` per mutation matching status/owner/assignee/version; `$inc version`; history pushed atomically. | Concurrency rules (one claim winner, stale edits fail). |
| Tests | `node:test` + `mongodb-memory-server` (disposable DB, temp media dir): `npm --workspace apps/api run civicfix:test`. | Runs without Docker or local mongod. |
| Hosting | Express API on a Node host (Render config to follow in phase 3); app factory is serverless-adaptable. Vercel serves the frontend and rewrites `/api` to the API origin (frontend owns vercel.json). | THREE_PHASES topology. |

## Map library recommendation (for frontend owner; backend shapes data for it)

**Leaflet 1.9 + react-leaflet 4.2 with OpenStreetMap tiles** — already in `apps/web/package.json`, React 18 compatible, no API key/billing, works on Vercel, satisfies the mandated Leaflet kit. Most frictionless choices:
- Pins as `CircleMarker` (colour + text legend) — avoids the Vite default-marker-icon asset bug and needs no extra plugin.
- Officer hotspots: backend returns ~250 m cells with centre + counts → render as `Circle`/`CircleMarker`; no heatmap/cluster plugin needed. Add `react-leaflet-cluster` only if public pins exceed a few hundred (City Pulse pins are bounded server-side).
- Location input: tap-to-place draggable pin + GPS on user action; text landmark/area fallback; no geocoding service (no location inference requirement, no extra key).
- Keep visible OSM attribution; list fallback on tile failure.
Backend wire format: DTO points are `{lat,lng}`; storage is GeoJSON `[lng,lat]`.

## Contract questions / requests to frontend

(Recorded, not silently changed. Backend implements the interpretation shown until agreed otherwise.)
1. CONTRACT says wire format GeoJSON `[longitude, latitude]` but the public DTO shows `point?: {lat,lng}`. Backend emits `{lat,lng}` in DTOs.
2. Multipart field names for create/edit (not in contract): `category, description, landmark, area, lat, lng, requestKey, photoPublishable, photo` (+ `version, clearLocation, removePhoto` on PATCH). JSON bodies accepted when no photo.
3. CSRF transport: `csrfToken` in `/auth/session|login|register` body, send as `X-CSRF-Token` on every unsafe request.
4. `SessionResponse = {user:{id,email,displayName,role,phone}|null, csrfToken, expiresAt?}`; register auto-signs-in (201).
5. Duplicate registration email returns 409 `EMAIL_TAKEN` (reveals account existence; acceptable for demo, revisit before public release).

## Phase 1 delivered (Backend 1)

- Isolated entry `apps/api/src/civicfix/` (config/env validation, own DB connection, health = DB + storage, JSON 404 for retired RoadSense routes and unknown `/api` paths).
- Auth: `POST /auth/register` (resident only; any `role` key → 400 NOT_ALLOWED), `POST /auth/login`, `GET /auth/session` (returns csrfToken after reload), `POST /auth/logout` (DB revocation). JWT HS256 cookie + DB session/active-user check per request; Origin allow-list + CSRF on unsafe methods; failed-login and registration throttles (configurable: `CIVICFIX_LOGIN_FAILURE_LIMIT`, `CIVICFIX_REGISTER_LIMIT_PER_HOUR`).
- Officer provisioning: `CIVICFIX_OFFICER_PASSWORD=… npm --workspace apps/api run civicfix:provision-officer -- --email E --name N` (idempotent; refuses to promote a resident).
- Resident reports: `GET/POST /me/reports`, `GET/PATCH /me/reports/:id`, `POST /me/reports/:id/withdraw`, `GET /me/reports/:id/photos/:kind`. Request-key replay (200, one report), version-conditional single-write edits/withdrawal, 409 `VERSION_CONFLICT` / `INVALID_TRANSITION`, foreign → 404.
- Media: sharp re-encode (EXIF/GPS stripped), 5 MB / 20 MP, JPEG/PNG by content; local + Cloudinary (`authenticated`) adapters; staged upload with cleanup of failed/superseded photos; `no-store` + `nosniff` photo responses.
- Public projection stored on every write: screened text (emails/phones and reporter's own contact redacted), ~110 m rounded point, eligibility (withdrawn → hidden; resolved stays public).
- Contract fixtures: `apps/api/contracts/*.json` (16 files) generated from real responses by `npm --workspace apps/api run civicfix:fixtures`.

Coordinator review fixes applied on top of subagent output: CSRF token missing from session response after reload; bcrypt-format dummy hash (timing leak) → real scrypt dummy; throttle counted successful logins and was disabled in test mode; `Math.random` session/public IDs → crypto; unhandled DB errors in auth middleware; resolved reports wrongly hidden from public; reporter contact not passed to screening; lenient `parseFloat` coordinate parsing; Cloudinary URL config not parsed; resident timeline exposed assignee IDs; hollow/skipping tests rewritten.

## Original P1/P2 extensions (THREE_PHASES Backend 3)

| Item | Status |
| --- | --- |
| Other category, duplicate/invalid disposition, internal-note visibility, ward/date queries (P1) | **Blocked on contract agreement**: THREE_PHASES requires agreed enum/operation additions in CONTRACT.md (frozen shared file) before coding. Proposal to frontend: `category: other`; `disposition: duplicate|invalid` (+ `duplicateOf` publicId) separate from status; note `visibility: public|internal`; officer query `ward`, `from`, `to`. |
| Admin authorisation/provisioning console (P2) | Deferred: no admin role in contract; officer provisioning is CLI-only (no public privileged registration). |
| New-report officer alerts, real-time channel, email/SMS adapters (P2) | Deferred: no provider settings/requirements supplied; request-based refresh remains the supported path. Never claimed as delivered. |

## Evidence log

- 2026-12-02 Phase 1: `npm --workspace apps/api run civicfix:test` → **95 tests, 95 pass, 0 fail** (auth 28, media 26, screening 12, projection 16, resident reports 14 incl. concurrency/privacy). Legacy `npm --workspace apps/api test` → 6/6 pass.
- Real-process smoke (`node src/civicfix/index.js` on disposable mongodb-memory-server, no vision service): `/api/health` 200 `{ok:true,db:ok,storage:ok}`; `/api/surveys` and `/api/dashboard/summary` → 404 JSON; register 201 with `HttpOnly; SameSite=Lax` cookie; provisioning CLI created then updated officer; officer login 200 role officer.
- Not verified: real Cloudinary (no credentials), Atlas, hosted deployment, browser/frontend integration.

Update only this progress file; never mark frontend complete on its behalf.
- 2026-12-02 Cloudinary live: `civicfix:check-cloudinary` 6/6 PASS. Real-process e2e (API on disposable in-memory DB, Cloudinary storage, prefix `civicfix_e2echeck`): health `mediaProvider: cloudinary`; resident multipart create 201; owner photo 200 `image/jpeg`, EXIF stripped, `no-store`; signed-out public original 200; officer assign/start 200; resolve with after-photo 200; public after-photo 200; City Pulse gallery 1 / fixed 1; public JSON contains no Cloudinary URL/key; withdrawn report's public photo 404. 3 test assets deleted afterwards. Note: a just-fetched signed delivery URL can be CDN-cached briefly after delete (`invalidate: true` queued); signed URLs never leave the API, so this is not client-exposed.
- 2026-12-02 Backend integration pass (branch feat/civicfix-backend):
  - Full suite before fixes: `cd apps/api && node --test --test-concurrency=1 --test-timeout=90000 test/civicfix/` → 215 tests, 215 pass, 0 fail, 43 s. Legacy `npm test` → 6/6.
  - Slow-test report (reports-me "resident B gets 404", ~95 s under load): NOT reproduced. Full suite and a 3x CPU-stress rerun of reports-me + demo show max test ~1.4 s. Hardening: `startTestApi().stop()` now calls `server.closeAllConnections()` so keep-alive sockets from `fetch` never delay `server.close()`.
  - Full suite after fixes: 218 tests, 218 pass, 0 fail, 43 s (3 new regression tests: blank edit landmark/area + clearLocation semantics; blank public list filters; blank officer queue filters). Legacy `npm test` 6/6.
  - Demo reset (local only, memory mongod on 127.0.0.1, env per CIVICFIX_DEMO_MODE/… ; command in CIVICFIX_DEPLOY.md): run 1 and run 2 both exit 0 with identical output; stored state after each: 4 users, 80 reports, 192 history events, 64 public-eligible, 6 resolved with publishable after-photo, 2 demoFixture, 32 media files. Guards exit 1 before any connection for `mongodb+srv://`, non-loopback host, and non-`civicfix_demo_` DB.
  - Contract fixtures regenerated (`npm run civicfix:fixtures`, 40 files). Public fixtures contain no email/phone; only owner/officer/session fixtures carry contact.
  - Cloudinary: `npm run civicfix:check-cloudinary` → PASS API ping, PASS upload authenticated asset, PASS signed server-side read (268 bytes), PASS unsigned /upload/ denied (404), PASS unsigned /authenticated/ denied (401), PASS delete (admin API reports 404). 6/6.
  - Real cloud smoke (`node scripts/civicfix-cloud-run.mjs --name api --port 3101 --origins http://127.0.0.1:5173`, Atlas `civicfix_integ_api`, Cloudinary `civicfix_integ_api/`): health 200 `mediaProvider: cloudinary`; resident multipart create with photo 201; owner photo 200 image/jpeg, no-store, nosniff, inline, EXIF stripped; officer assign/start 200, resolve with after-photo 200; officer after-photo and original 200; public original and after 200 (no-store); public DTO has no email/ids/storage keys; withdraw → public photo 404 and detail 404; retired `/api/surveys` 404 JSON; unknown `/api/x` 404 JSON. Result 27 pass, 0 fail.
  - Cleanup: `node scripts/civicfix-cloud-run.mjs --name api --cleanup` → "dropped Atlas DB civicfix_integ_api; deleted 4 Cloudinary assets under civicfix_integ_api/" (first attempt hit an Atlas TLS timeout, retry succeeded).
  - Frontend integration requests (/tmp/civicfix-integration-requests.md): 3 items, all FIXED in 3a99907 (blank filters accepted; blank landmark/area clears on edit; clearLocation keeps same-body text). Frontend wrote ALL-DONE.
  - Not verified: bare non-/api root `/` returns Express HTML 404 (outside the API contract; left as is).
- 2026-12-02 Phase 2/3 final (coordinator): `npm --workspace apps/api run civicfix:test` → **218/218 pass** (43 s); legacy `npm --workspace apps/api test` → 6/6; `npm --workspace apps/web run build` ✓. Coordinator review fixes over subagent output: officer queue `.lean()` on aggregate (500), unawaited async DTOs, ALREADY_ASSIGNED ordering, note screening without reporter contact, N+1 lookups, status filter widening views; notifications GET unreadCount ignoring receipts + concurrent upsert races; insights totals limited to 8 weeks, overdue using the shortest SLA for all categories, averages only current week; City Pulse `pinsTotal` capped by limit; report `createdAt` not taken from the injectable clock; confirmation miss order; demo reset deleting the whole media dir + echoing URI; screening swallowing whitespace.
- 2026-12-02 Real-cloud integrated journey (coordinator; `scripts/civicfix-cloud-run.mjs --name coord`, Atlas DB `civicfix_integ_coord` + Cloudinary folder, through the Vite proxy with `VITE_CIVICFIX_DEMO=false`): 15/15 PASS — register 201; multipart create with EXIF photo 201; officer queue/assign/start/note 200; resolve with after-photo 200; notifications unread=3 (assigned, in_progress, resolved); public detail timeline submitted>assigned>in_progress>note>resolved with phone redacted; public JSON free of contact/name/provider keys; public original/after photos image/jpeg with EXIF stripped; City Pulse reported 2 / fixed 1. Browser screenshots of City Pulse and public detail rendered live data. Namespace cleaned up afterwards. Integration agents: web 77/77 e2e checks on `civicfix_integ_web`, api 27/27 cloud smoke on `civicfix_integ_api`, both cleaned up.
- Not verified: camera/GPS on a phone (needs HTTPS preview), Hindi/visual audits (frontend-owned), hosted deployment, Vercel rewrite + cookies in a real preview.


## Integrated hardening checkpoint — 2026-12-03

Coordinator change authorised by the user's full-project audit request: patched dependencies, migrated stable field codes to Zod 4, bounded/trimmed auth input and handled concurrent registration conflicts; Mongo-backed HMAC/TTL rate limits replace per-process maps; database cold starts no longer sync/drop indexes, pools are bounded and failed connections close; safe logs and request IDs added. Photo ceiling now 4 MiB for Vercel. City Pulse pins expose only screened 240-character excerpts and labels. Node 24 LTS pinned. Hosted smoke testing caught Zod 4 defaults skipping boolean transforms; defaults now use boolean outputs and four production/default tests prevent a recurrence. Full API regression: 239 pass on Node 24; final lifecycle checks: 5 pass. See TESTING_REVIEW.md and CONTRACT.md for evidence and remaining operational gates. No hosted reset or credential rotation.


## Account milestone — 2026-12-03

Account security: credential-version revocation, current-password change, all-device logout, one-time expiring recovery/verification, optional real Resend transport and honest disabled capability. Nine new security tests plus full regression: 248 pass on Node 24. Public token delivery is never simulated as live mail.
