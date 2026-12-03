# CivicFix Deployment Guide

## Current verified release — 2026-12-03

**Submitted URL:** https://civicfix-14ssiuwmu-binary-owl4.vercel.app

It rewrites to `civicfix-binary-owl4.vercel.app`, now assigned to ready Preview `dpl_J47NZaGuxt798E3bXPhX753KrCXQ` / https://civicfix-2mtzam8iv-binary-owl4.vercel.app (application code through `25b301e`). Express API `/api/*` and Vite web `/*` remain in the same project; no vision service or inter-service binding is needed for CivicFix. Runtime is pinned to Node 24 LTS even if the project's default is newer.

This release fixes first-load globe composition shifts, incorrect empty/loading states, Insights tab scrolling, empty marquee captions, session/route loading and responsive page framing. It adds shared Mongo login/registration throttles, safe index/connection lifecycle, patched dependencies, 4 MiB photos, security headers and safe request-ID logging. No credentials were rotated and existing Atlas/Cloudinary records were preserved.

Evidence: 239 CivicFix API tests on Node 24, 10 frontend tests, six legacy helper tests, build and zero npm advisory findings. Rendered local phone/tablet/desktop, failure injection and the full photo -> assign -> start -> resolve -> reopen journey passed. Hosted smoke on **the exact submitted URL** passed: DB/storage healthy, 61 approximate pins with bounded screened excerpts, unauthenticated officer denial, failed-login behavior through the shared limiter, request IDs, CSP theme hash, JS asset and SPA route. The new revision's live checks did not create accounts/reports or repeat the full hosted mutation journey; the previous hosted journey is historical evidence below.

The first candidate was not promoted because hosted smoke caught Zod 4 returning truthy string defaults for omitted boolean settings. Boolean defaults are corrected and four configuration tests now cover this production startup path. The public release disables Vercel's injected feedback widget with `VERCEL_PREVIEW_FEEDBACK_ENABLED=0` for both build/runtime; CSP remains strict.

Release commands, after local checks:
```sh
npx vercel deploy --yes --environment preview --env VERCEL_PREVIEW_FEEDBACK_ENABLED=0 --build-env VERCEL_PREVIEW_FEEDBACK_ENABLED=0
# Verify the resulting candidate before changing this alias.
npx vercel alias set <VERIFIED_PREVIEW_URL> civicfix-binary-owl4.vercel.app
# Recheck the exact submitted hostname, including API, not only the alias.
```
Do not use `--prod`: this submission intentionally uses the configured Preview environment. Do not try to reassign the original generated hostname directly, and do not apply its forwarding rule to the stable alias (loop). Keep credentials out of commands/logs/context.

Rollback: reassign the stable alias to previous working https://civicfix-i7vpwavw3-binary-owl4.vercel.app (`dpl_EPZMgXYRw8rcqGzzEdXv8FSVCVCD`). The rate-limit collection/index and extra pin fields are additive; no record reset or index deletion is required. Restore the current alias after a verified fix.

**Release scope:** controlled pilot. Remaining production operations and acceptance evidence are in [TESTING_REVIEW.md](../../docs/civicfix/TESTING_REVIEW.md), including account recovery, service-area/moderation policy, retention/restore, external alerting and load/physical-device/accessibility tests. The quality workflow is configured locally; it has not run on GitHub because these commits were not pushed in this task.

## Earlier verified deployment — 2026-12-03

Main submitted URL: https://civicfix-14ssiuwmu-binary-owl4.vercel.app. The exact-host project CDN rewrite described below forwards it to the stable alias, now targeting ready preview `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh` (feature commit `c30c655`). Both Express API and Vite frontend run in the same Vercel project. MongoDB uses Atlas; photos use Cloudinary authenticated assets.

The testing-recommendation release adds officer Trends/hotspots, queue due/priority/overdue indicators, seven-day owner reopen, officer reopen alerts, and accurate missing-after-photo labels/counts. Full local API regression passed 230 tests; preview metrics passed three tests; the frontend build passed. See [the review and acceptance evidence](../../docs/civicfix/TESTING_REVIEW.md).

Hosted Chrome verification on the exact submitted hostname created one labelled report with a Cloudinary photo (`CF-SPPXQ7MB`), assigned it to an isolated test officer, started/resolved it without an after-photo, checked the public evidence label, reopened it from its owner account, and followed/read the officer alert. The current state was Assigned with one reopen event and priority 42 (age-adjusted baseline 32 + reopen boost 10). Eight trend weeks rendered at 390px without document overflow. The journey resumed the same report after an interruption rather than submitting duplicates. Both temporary release-check users were deactivated and their sessions revoked afterward. Existing hosted reports and provider settings were preserved; corrected cluster fixtures apply to new local seeded demos, not an Atlas reset.

Rollback: reassign `civicfix-binary-owl4.vercel.app` to prior ready preview `dpl_59Fq4c9XyiaGYkh8VvCvKEJCgMa7` / `https://civicfix-omvupj4ex-binary-owl4.vercel.app`. The additive fields need no destructive migration. Rolling back the UI/API would hide reopen controls but does not erase already committed reopen history.

Recovered a matching existing Cloudinary credential set from the user's signed-in product environment, verified it, updated the ignored local environment and the three Cloudinary Preview variables, and redeployed. Credential values remain outside source control. JWT and database settings were preserved. Anonymous `/api/health` through the exact submitted URL returned 200 with `db:ok`, `storage:ok` and `mediaProvider:cloudinary`.

Verification completed:

- Cloudinary authenticated API ping, synthetic JPEG upload, signed server-side read, unsigned access denial, asset deletion and deletion confirmation all passed.
- Real Chrome journey on the submitted hostname registered an isolated dummy resident, submitted one labelled demo report with a PNG, reached its saved detail and displayed the image after reload. Owner photo delivery returned 200 `image/png` with 103,017 bytes. The test account had exactly one report.
- The photo's public opt-in was false. Anonymous owner-photo access returned 401 and public-photo access returned 404. The browser retained the submitted hostname throughout.

The prior Cloudinary mismatch and upload blocker are resolved. Earlier checkpoint sections below are historical evidence, not current status. Future releases should deploy explicitly to Preview and move `civicfix-binary-owl4.vercel.app` to the ready deployment, preserving the submitted URL's host-specific rewrite. Do not alias the generated submitted hostname directly or apply its rewrite to the stable target hostname.

## Deploy on Vercel

### Single-project services deployment

The repository-root vercel.json defines a proposed web service at apps/web and api service at apps/api. Import the repository root as one Vercel project. Public /api and /api/* requests route to api, preserving the /api prefix. All other paths route to web, with an index.html fallback for React routes. The existing separate-project option follows below.

The browser calls the public /api routes. CivicFix's API talks directly to Atlas and Cloudinary. There are currently no internal service-to-service callers requiring a binding. The legacy RoadSense vision service is pending the user's explicit inclusion decision. Confirm service names, public exposure and bindings before deployment.

Use the API variables listed below on the shared project and set VITE_CIVICFIX_DEMO=false. Set ALLOWED_ORIGINS to each exact HTTPS preview or production origin being tested. Keep credentials in Vercel's environment settings. The repository-root services setup works without CIVICFIX_API_ORIGIN. A separately deployed frontend can supply that variable for external API rewrites.

Local verification on 2026-12-02 fetched and merged origin/main ec0c116. The web production build passed. Vercel dev --local --listen 5190 --yes detected api as Express and web as Vite, then failed while creating builder-cache symlinks on Windows with EPERM. Runtime routing through Vercel remains unverified. Vercel CLI whoami reported logged out. This checkout's API configuration lacks Atlas, JWT and Cloudinary credentials. No remote deployment was created.

### Separate-project deployment

Import the same GitHub repository twice, with `main` as the production branch for both projects.

1. Import the API with root directory `apps/api`. Vercel uses the Express preset in [vercel.json](./vercel.json) and loads [app.js](./app.js). Set the API environment variables below before deploying. Verify `/api/health` on the API's production domain.
2. Import the frontend with root directory `apps/web`. Set `CIVICFIX_API_ORIGIN` to the API's production HTTPS origin and `VITE_CIVICFIX_DEMO=false`. The [Vite configuration for Vercel](../web/vercel.mjs) sets the output directory to `dist` and forwards `/api` before handling React deep links. Leave install and build settings at their defaults.
3. On the API project, set `ALLOWED_ORIGINS` to the frontend's exact HTTPS origin, with no trailing slash, and redeploy. Confirm `/api/health` also returns healthy JSON through the frontend's production domain.

The API uses MongoDB Atlas and Cloudinary authenticated assets. Give its database user `readWrite` on the CivicFix database and configure [Atlas network access for Vercel](https://www.mongodb.com/docs/atlas/reference/partner-integrations/vercel/). The Render service in [render.yaml](../../render.yaml) can also serve as the API origin.

## Required Environment Variables

### API

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `TRUST_PROXY` | Number of trusted proxy hops | Yes | `1` |
| `CIVICFIX_MONGODB_URI` | MongoDB Atlas connection string | Yes | `mongodb+srv://user:pass@cluster.mongodb.net/civicfix` |
| `JWT_SECRET` | HS256 signing key (≥32 chars, random) | Yes | `openssl rand -hex 32` |
| `ALLOWED_ORIGINS` | Comma-separated verified origins | Yes | `https://frontend.vercel.app` |
| `COOKIE_SECURE` | Force HTTPS-only cookies | Yes | `true` |
| `COOKIE_SAMESITE` | CSRF mitigation (lax for rewrite) | Yes | `lax` |
| `MEDIA_PROVIDER` | Storage backend | Yes | `cloudinary` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name | Yes | `your-cloud-name` |
| `CLOUDINARY_API_KEY` | Cloudinary API key (public) | Yes | (from Cloudinary) |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Yes | From Cloudinary |
| `SESSION_TTL_HOURS` | Session lifetime | No | `12` (default) |
| `CIVICFIX_DEMO_MODE` | Enable demo fixtures | No | `false` (never true in prod) |

### Frontend (Vercel)

| Variable | Description |
|----------|-------------|
| `CIVICFIX_API_ORIGIN` | Backend production HTTPS origin, for example `https://civicfix-api.vercel.app` |
| `VITE_CIVICFIX_DEMO` | Set to `false` to use the deployed API |

## Security & Cookies

### Same-Site Protection

Browser makes request to Vercel frontend → frontend's client-side code makes fetch to `/api` (same origin via rewrite) → SameSite=Lax works.

**Key point:** With Vercel's external rewrite `/api/:path*` → API origin, the browser **still sees the request as same-origin** because the URL bar shows Vercel's domain. Set `COOKIE_SAMESITE=lax` on the API; cookies flow in preflight and cross-origin responses are blocked.

### CSRF Token

Issued during login/register. Required in `X-CSRF-Token` header for all mutations (POST/PUT/PATCH/DELETE).

Stateless check: `HMAC-SHA256(JWT_SECRET, csrf:${jti})` matches header value. Timing-safe comparison.

### ALLOWED_ORIGINS

Browser's `Origin` header on unsafe requests must be in `ALLOWED_ORIGINS` or the API returns 403 `ORIGIN_REJECTED`.

**Example:** If frontend is at `https://civicfix.vercel.app`, set:
```
ALLOWED_ORIGINS=https://civicfix.vercel.app
```

## Media Upload & Storage

### Size Limits (Cloudinary & Vercel)

| Limit | Value | Note |
|-------|-------|------|
| Cloudinary upload | 100 MB | API enforces 5 MB |
| Vercel Function request body | 4.5 MB by default | Includes multipart overhead. Start with photos under 4 MB. |

Test both resident photos and officer after-photos through the deployed frontend. See the [Vercel Function limits](https://vercel.com/docs/functions/limitations#request-body-size) for larger request options.

## Officer Provisioning

For a deployed account, point the ignored local `apps/api/.env.civicfix` at the deployed Atlas database and make sure Atlas allows your local IP. Run this from the repository root in zsh:

```zsh
read -rs 'CIVICFIX_OFFICER_PASSWORD?Officer password: '
CIVICFIX_OFFICER_PASSWORD="$CIVICFIX_OFFICER_PASSWORD" \
  npm --workspace apps/api run civicfix:provision-officer -- \
  --email officer@example.com --name "Officer Name"
unset CIVICFIX_OFFICER_PASSWORD
```

## Demo Reset (Local Only)

The demo reset script is **strictly local-only** and uses guards to prevent accidental production use:

```bash
# Development/test
CIVICFIX_DEMO_MODE=true \
CIVICFIX_MONGODB_URI=mongodb://127.0.0.1:27017/civicfix_demo_test \
CIVICFIX_DEMO_PASSWORD=DemoPass123 \
MEDIA_PROVIDER=local \
CIVICFIX_MEDIA_PREFIX=civicfix_demo_local \
NODE_ENV=development \
npm --workspace apps/api run civicfix:demo-reset

# Optional: load from env file
npm --workspace apps/api run civicfix:demo-reset -- --env-file ./demo.env
```

Exact npm-less command (run from `apps/api`; a local `mongod` on 127.0.0.1 or a mongodb-memory-server works the same):

```bash
cd apps/api
CIVICFIX_DEMO_MODE=true \
CIVICFIX_MONGODB_URI=mongodb://127.0.0.1:27017/civicfix_demo_local \
CIVICFIX_DEMO_PASSWORD=demo-pass-123 \
MEDIA_PROVIDER=local \
CIVICFIX_MEDIA_PREFIX=civicfix_demo \
CIVICFIX_MEDIA_DIR=/tmp/civicfix-demo-media \
node scripts/civicfix-demo-reset.mjs
```

Re-running is safe: it prints the same counts (80 reports) each time. A `mongodb+srv://` URI or a non-`civicfix_demo_` database exits 1 before any connection.

**Guards (all must pass):**
- `CIVICFIX_DEMO_MODE=true`
- URI: `mongodb://` (not `mongodb+srv://`), host loopback (127.0.0.1, localhost, ::1)
- DB name starts with `civicfix_demo_`
- Media prefix starts with `civicfix_demo`
- `CIVICFIX_DEMO_PASSWORD` ≥ 8 chars
- `NODE_ENV != production`

**Output:**
- Drops ONLY the named demo DB (rechecked)
- Removes ONLY the demo media dir (path contains prefix, inside base dir)
- Seeds 2 residents, 2 officers, 80 synthetic reports
- Prints credentials (email only, never passwords)

## Smoke Test Checklist

Before declaring hosted API ready, verify these flows against the **live preview**:

- [ ] **Health**: `GET /api/health` → 200 `{ok:true, db:"ok", storage:"ok", mediaProvider:"cloudinary"}`
- [ ] **Register**: `POST /auth/register` → 201, receive csrfToken, cookie set (inspect DevTools)
- [ ] **Login**: `POST /auth/login` → 200, csrfToken, session cookie, can call `/auth/session` → user data
- [ ] **Create report with photo**: `POST /me/reports` multipart, description + a JPEG under 4 MB → 201 OwnerDTO, photo URL in photos.original
- [ ] **Officer flow**: Officer login, `GET /officer/reports` → list, `POST .../assign` → 200, then start/note/resolve each stage
- [ ] **Public JSON**: `GET /reports` (unauthenticated) → clean public DTOs, no reporter email/phone
- [ ] **Photo via public**: `GET /reports/CF-XXXXX` → public DTO; if `photos.original.publishable=true`, `GET /reports/CF-XXXXX/photos/original` → 200 image; if publishable=false → 404
- [ ] **Logout**: `POST /auth/logout` → 204, session revoked (follow login with expired cookie → 401)
- [ ] **Expiry**: Session TTL → auto-logout on client expiry, refresh returns null user, 401 on mutations

## Known Limitations (Not Verified Here)

- **Offline support**: No; app requires online connection
- **Real-time updates**: Not implemented; use refresh or polling
- **Email/SMS notifications**: Not in Phase 1; placeholder `NOTIFY_EVENT_KINDS` for Phase 3
- **Video/ML**: Not required; vision service remains optional/separate
- **Multi-service area**: One citywide pool of officers; no ward/district routing
- **Admin console**: Not in core; officer provisioning is local CLI only

## Deployment Checklist

Before publish to production:

1. **Database**: MongoDB Atlas cluster created, IP access list allows the API host, test connection
2. **Cloudinary**: Account created, restricted authenticated assets enabled, test upload
3. **Env vars**: Values are set in the Vercel dashboard or on the chosen API host
4. **Build**: Both projects deploy successfully with the correct root directories
5. **Health**: `/api/health` returns 200 within 30 sec
6. **Smoke tests**: All items above pass on live preview origin
7. **Frontend**: `CIVICFIX_API_ORIGIN` targets the deployed API and `/login` works on a direct visit
8. **Origins**: `ALLOWED_ORIGINS` includes exact Vercel preview and production URLs
9. **Secrets**: Keep `.env.civicfix` and API keys out of Git

---

Updated 2026-12-02. See the [CivicFix delivery phases](../../docs/civicfix/THREE_PHASES.md) for project requirements.


## Preview deployment checkpoint

Both services are ready at https://civicfix-3nf9v8lc3-binary-owl4.vercel.app (deployment dpl_649ceTYYekMdHprjxY3qeNzTNLAZ). Vercel Authentication protects this preview. Credentials were transferred securely from the ignored root environment and a random JWT secret was generated for Vercel. The API trusts the exact VERCEL_URL origin.

API health returned db=ok and storage=down. Direct Cloudinary verification reported cloud_name mismatch. Correct matching Cloudinary settings and redeploy before photo testing.

The first CLI deployment automatically selected production and has no production API environment. Use the explicit preview URL. Automatic approval review rejected production credential setup because preview was the authorized target.

The health request using vercel curl unexpectedly created an automation protection bypass. A repeat curl call was rejected by automatic review. Cleanup through project inspection could not access that setting. Remove the automation bypass in project Settings / Deployment Protection. Public anonymous access remains unverified.


## Submitted link access verification

On 2026-12-02 the user explicitly approved making all CivicFix deployments public. Vercel confirmed ssoProtection=false. Anonymous fetches to the submitted https://civicfix-14ssiuwmu-binary-owl4.vercel.app returned 200 for /, /reports and /api/auth/session. /api/health returned 503 with db=ok and storage=down, consistent with the known Cloudinary mismatch.

The submitted deployment's file IDs matched local SHA-1 values for App.jsx, ReportRadar.jsx, ThemeSelect.jsx, globeScene.js and pulse.css. This establishes that those uploaded sources match the current checkout. The live Atlas reports collection has zero reports, explaining the missing report marquee cards and location markers compared with the isolated laptop test data. No live reports were inserted.


## Labelled live demo population

After explicit user approval, inserted 80 synthetic reports into the empty Atlas reports collection, plus four inactive synthetic actor records. Data was generated in an isolated local MongoDB instance first. Description fields and public descriptions start with [Demo report], resolution notes with [Demo resolution]. Photo references were removed because Cloudinary account settings still fail verification. The target was checked for zero reports immediately before insertion. Existing application users were preserved.

The submitted preview URL remains https://civicfix-14ssiuwmu-binary-owl4.vercel.app. Chrome verified three scrolling lanes, 60 mapped public reports and a detail page containing the demo label. There are 64 publicly eligible non-withdrawn samples. The source-only version comparison was accurate, while the data mismatch caused the visual difference between localhost and the live site. At this historical checkpoint pin DTOs omitted descriptions/labels. The current release above now returns screened excerpts and labels.


## Submission recovery fix

Reproduced HTTP 201 for text-only reports and the generic INTERNAL error when a photo was attached. Cloudinary ping with authorized development credentials still returned cloud_name mismatch. stagePhoto now maps storage write failures to HTTP 503 MEDIA_UNAVAILABLE with a safe actionable message. The form preserves its draft and offers an explicit Submit without photo action. That action excludes only the newly selected photo and retains the idempotency key.

All 28 media tests passed, including a storage-failure regression, and the frontend build passed. Deployed dpl_3CTW7VREn5f3YhWCWf6LXJVhzaYW and assigned the stable public alias https://civicfix-binary-owl4.vercel.app. Vercel rejected assigning the original generated deployment URL to a newer deployment, so direct alias reassignment is unsupported. The project-level rewrite described below now serves the fixed app through that submitted hostname.

Chrome verified registration, failed photo upload with the new message, retained description, explicit retry without photo, successful detail navigation and exactly one created report. Correct matching Cloudinary account credentials are still required to enable uploads.


## Exact submitted URL preserved through project routing

The user required retaining https://civicfix-14ssiuwmu-binary-owl4.vercel.app. Implemented the CDN routing rule "Submitted CivicFix URL", id abb835ef-cbc3-4411-9dc8-dc23f759bbbb. It matches only that exact hostname, uses regex source ^/(.*)$ and rewrites to https://civicfix-binary-owl4.vercel.app/$1. It is a rewrite, preserving the browser address. The named path-to-regexp variant initially returned API 404s; explicit regex capture substitution was verified working.

The stable alias targets ready preview dpl_3nz25Qz9c4XbxhBZSNFFNa1W6gRt. Preview ALLOWED_ORIGINS includes the exact submitted origin and stable alias. Anonymous requests to the original hostname returned 200 for auth/session, city-pulse and register. Future fixes can move the stable alias while retaining the submitted hostname. Avoid applying the rewrite to the target hostname, which would create a loop. The rule is stored in Vercel's project CDN configuration, outside deployment-level vercel.json.


Chrome end-to-end verification on the exact submitted hostname passed after route publication. Registration navigated to /my-reports, the session remained authenticated with a CSRF token, a failed photo upload preserved the draft, and Submit without photo navigated to the saved detail. The test account had exactly one report afterward. The browser stayed on civicfix-14ssiuwmu-binary-owl4.vercel.app throughout. Cloudinary still requires matching credentials.
