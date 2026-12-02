# CivicFix Deployment Guide

## Hosting Topology

```
┌─────────────────────────────────────────────────────────────────────┐
│ Vercel (Frontend)                                                   │
│ - Hosts React SPA built with Vite                                   │
│ - `vercel.json`: rewrites `/api/:path*` → API_ORIGIN before SPA    │
│   fallback (must come before `{"source": "/(.*)", "destination": "/"}`)|
│ - Browser sees same origin via rewrite → SameSite=Lax works         │
│ - VITE_API_URL=/api (relative)                                     │
└─────────────────────────────────────────────────────────────────────┘
            │
            │ /api/:path* (rewritten)
            ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Render (Backend - Node 22)                                          │
│ Service: civicfix-api                                               │
│ - Runs: `npm --workspace apps/api run civicfix:start`               │
│ - Health: GET /api/health                                           │
│ - Env: NODE_ENV=production, HOST=0.0.0.0, TRUST_PROXY=1,           │
│        COOKIE_SECURE=true, COOKIE_SAMESITE=lax,                   │
│        MEDIA_PROVIDER=cloudinary                                   │
└─────────────────────────────────────────────────────────────────────┘
      │                     │
      │ MongoDB             │ Cloudinary
      ▼                     ▼
  MongoDB Atlas         Cloudinary
  (Dedicated M0+)       (Authenticated Assets)
```

## Required Environment Variables

### API (Render civicfix-api service)

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `NODE_ENV` | Set to `production` | Yes | `production` |
| `HOST` | Bind address (Render sets PORT) | Yes | `0.0.0.0` |
| `PORT` | Inject via Render; API respects this | Yes | (auto-injected) |
| `TRUST_PROXY` | CloudFlare/proxy hop count | Yes | `1` |
| `CIVICFIX_MONGODB_URI` | MongoDB Atlas connection string | Yes | `mongodb+srv://user:pass@cluster.mongodb.net/civicfix` |
| `JWT_SECRET` | HS256 signing key (≥32 chars, random) | Yes | Generated during setup |
| `ALLOWED_ORIGINS` | Comma-separated verified origins | Yes | `https://frontend.vercel.app` |
| `COOKIE_SECURE` | Force HTTPS-only cookies | Yes | `true` |
| `COOKIE_SAMESITE` | CSRF mitigation (lax for rewrite) | Yes | `lax` |
| `MEDIA_PROVIDER` | Storage backend | Yes | `cloudinary` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name | Yes | `your-cloud-name` |
| `CLOUDINARY_API_KEY` | Cloudinary API key (public) | Yes | (from Cloudinary) |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Yes | (from Cloudinary, stored as sync:false) |
| `SESSION_TTL_HOURS` | Session lifetime | No | `12` (default) |
| `CIVICFIX_DEMO_MODE` | Enable demo fixtures | No | `false` (never true in prod) |

### Frontend (Vercel)

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | API origin via Vercel rewrite; set to `/api` (relative) in Vercel build env |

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
| Vercel proxy request body | ~1 MB default, 4.5 MB max | Verify live for `/api/me/reports` |
| Vercel rewrite timeout | 60 sec | Photos must upload and process within this |

**Action:** Test a 5 MB image upload through the preview link. If Vercel proxy truncates, consider:
- Direct-to-Cloudinary signed upload intents (backend change required + contract update)
- Compress client-side before upload
- Reduce limit to Vercel safe size (e.g. 2 MB)

For now, assume 5 MB API limit is verified live before claiming readiness.

## Officer Provisioning

Create an officer account (idempotent, never publicly exposed):

```bash
# Local development
CIVICFIX_OFFICER_PASSWORD=TempPass123 npm --workspace apps/api run civicfix:provision-officer \
  --email officer@example.com --name "Officer Name"

# Production (Render shell / one-off)
# Note: requires SSH access to Render service or manual Dashboard creation
# Not recommended in hosted CI/CD
```

The password is **never committed** and is provided via environment variable only.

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
- [ ] **Create report with photo**: `POST /me/reports` multipart, description + photo (≤5 MB JPEG) → 201 OwnerDTO, photo URL in photos.original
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

1. **Database**: MongoDB Atlas cluster created, IP whitelist includes Render, test connection
2. **Cloudinary**: Account created, restricted authenticated assets enabled, test upload
3. **Env vars**: All sync:false vars set in Render dashboard (never committed to git)
4. **Build**: `npm ci` succeeds, `npm --workspace apps/api run civicfix:start` starts without errors
5. **Health**: `/api/health` returns 200 within 30 sec
6. **Smoke tests**: All items above pass on live preview origin
7. **Frontend**: Vercel build ready, `vercel.json` has rewrite before SPA fallback
8. **Origins**: `ALLOWED_ORIGINS` includes exact Vercel preview and production URLs
9. **Secrets**: No `.env.civicfix` or API keys in repo, all env vars in Render dashboard

---

**Last updated:** 2025-01-02  
**Author:** Backend Team  
**Next steps:** See THREE_PHASES.md for Phase 2 and Phase 3 requirements.
