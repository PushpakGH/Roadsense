# RoadSense production readiness plan

**Status:** execution in progress. Report, auth, and responsive map implementation is committed. The isolated auth route matrix passes. S3-compatible private media support, same-origin production web/API packaging, pinned model bootstrap and a Render Blueprint are implemented. Narrow-viewport acceptance, container builds, free-tier inference capacity and public deployment remain unverified.
**Date:** 2026-10-17
**Scope:** a secure, understandable field-operations product and a deployable public demo. “Production-oriented” describes engineering discipline; a free-tier demo is not represented as a dependable municipal production service.

## Product outcome

A field contributor can submit a road capture and see its processing state. An inspector can inspect evidence, correct the model’s candidate list, review GPS context, and produce a traceable report. An administrator can manage workspace access. A small-screen user can complete the same core tasks without desktop-only tables or map controls. Reports describe what the detector actually processed and what a human has reviewed; they do not invent accuracy or road condition.

## Architecture decisions

### Roles and authorization

Use three roles in a workspace:

| Role | Main work | Access boundary |
|---|---|---|
| **Reporter** | Create/upload a survey, see its processing state, inspect own submitted survey evidence | Own submissions only; cannot review issues, access workspace-wide maps/reports, export other reporters’ data, or manage members |
| **Inspector** | Create surveys, inspect all workspace submissions, confirm/reject/request inspection, use map, compare drives, export operational reports | Workspace-wide operational data; cannot manage users or system configuration |
| **Admin** | All inspector work; invite/deactivate users, assign roles, view audit trail and workspace settings | Workspace-wide administration |

Every account belongs to one workspace for this release. A future multi-workspace account model is not assumed. Put `workspaceId` on every persisted domain record and derive it from the authenticated session, never request body/query parameters. Every lookup, aggregation, update, media stream, evidence lookup, export and job poll must include the authenticated workspace filter. Reporter ownership checks use `createdBy`. Role checks alone are insufficient without that resource scope.

Use opaque, random server-side sessions in MongoDB, represented in the browser only by an HttpOnly, SameSite cookie (Secure in deployment). Store only a hash of the session secret; rotate on login and role changes; revoke on logout/user deactivation/password change; idle and absolute expiry; CSRF token and Origin checks for state-changing requests; bounded login throttling by source and email; scrypt password hashes; security headers; validated inputs and generic auth errors. Seed the first administrator through a one-time CLI command that prompts for credentials, never a default password. Admin-created invitations use one-time, hashed, expiring tokens; because no mail provider is configured, initial deployment can provision users locally by CLI and show invite links once to an admin. Never log credentials, cookies, tokens, or private media URLs.

### Detection reporting

Add a per-survey report endpoint backed by saved jobs, observations, issues, and review history. Report at least: job status and errors; sampled/processed frames; observations (frame-level detections) versus grouped candidate issues; review-state counts; confidence distribution (clearly identified as model confidence); visual-priority distribution and its bounding-box-area heuristic; GPS matched/unmatched observations and match rate; capture interval, track provenance, detector name/version, generated time, and counts by class. Link every issue to timestamp/evidence and location when available. Include empty, failed, partially processed and GPS-missing states. CSV export is formula-injection safe; add a human-readable print/PDF-ready report view. “Precision”, “recall”, “accuracy”, and “repair completed” are unavailable until independently labeled truth/repair evidence exists. Mark automated candidates as needing human review.

### UI and interaction model

Keep distinct destinations for Overview, Surveys, New capture, Review queue, Map, Reports, Compare, and Admin. Add an explicit sign-in and access-denied/empty/loading/error state. Make navigation responsive (desktop sidebar, mobile drawer), use readable local/bundled typography and a restrained municipal-operations visual system, consistent heading and body scale, visible focus, keyboard access, semantic controls, and minimum touch targets. Use shadcn components selectively for accessible primitives (dialog/sheet, buttons, inputs, badges, tables, tabs, tooltips) after checking compatibility with the existing React 18/Vite setup; no wholesale framework upgrade. Aceternity is optional and restricted to a small, nonessential effect only if it remains readable, reduced-motion aware, and dependency-compatible. Treat the supplied JSON files as stale discovery metadata, not executable packages or pinned dependency manifests. Avoid generic gradients, excessive cards, tiny type, and animation that obscures inspection.

At narrow widths, convert tabular content to stacked labeled rows/cards; allow upload actions to wrap; preserve visible selection and action feedback. Review decisions require an explicit confirmation affordance and remain attributable. On the map, pair the map with a filterable issue list; selecting either keeps selection synchronized. Provide priority/status filters, fit-to-results, reset/locate route, layer visibility, visible loading/empty/error/offline-tile states, legend and caveat. On mobile use a full-width map with a dismissible details sheet and large controls. Provide a keyboard-operable list equivalent; do not rely on color alone. Do not imply neutral track segments are clear or use sparse points to claim verified segment condition.

### Data and operations

Add schema migration/backfill for existing local rows into an explicit demo workspace and mark existing smoke data as demo/test data. A migration must be repeatable, report what it changed, and never silently delete uploads. Add indexes for workspace-scoped query patterns and geospatial lookup. Fix job accounting to persist actual attempted/successful/failed frame counts and elapsed times, keep retry history, prevent accidental duplicate processing, and make failures actionable without leaking internals. Retain bounded upload size/type/signature checks; add filename normalization, quotas, cancellation/deletion plan, and private media authorization. Local unauthenticated mode must remain loopback-only; production config must fail closed if session secrets, DB, storage, or trusted origins are absent.

## Delivery phases and gates

### Phase 0 — Baseline and plan checkpoint

- Capture current repository/service state; inventory all API routes and data paths; preserve context docs.
- Write/review this plan against the actual code and platform constraints before edits.
- Gate: clean Git baseline, scope and trust boundaries agreed internally, plan checkpoint committed.

### Phase 1 — Trustworthy report and data semantics

- Add explicit detection-report contracts and endpoint; use jobs/observations/issues/reviews as source of truth.
- Track job/frame counts accurately; surface failed/partial/no-detection and GPS matching cases.
- Add per-survey report page, print layout and safe report CSV; label heuristics and model limits.
- Add repeatable demo-workspace backfill and indexes before enabling authorization.
- Gate: fixtures cover zero detections, GPS gaps, failed job, multi-frame grouping and reviewed/unreviewed issues; report totals reconcile to database records; no unsupported accuracy claim.

### Phase 2 — Authentication, role UI and data isolation

- Implement users, workspace, invitations, hashed credentials and revocable server sessions.
- Add login/logout/session endpoints, CSRF/origin protections, throttling and CLI bootstrap.
- Apply authentication, workspace scoping, reporter ownership and role policies to every route and file stream.
- Add role-aware navigation, sign-in, forbidden and member-management pages.
- Gate: route matrix verifies unauthenticated denial, reporter ownership, inspector capabilities, admin capabilities, cross-workspace IDOR denial, deactivated-user revocation, expiry, and private media/export access.

**Execution:** Implementation and an isolated MongoDB route matrix are present. It covers unauthenticated denial, Reporter ownership, Inspector review, Admin invitations/deactivation, cross-workspace denial, CSRF, Origin denial, one-time invitation use, logout/session revocation, expiry, private media and login throttling. First-admin setup remains operator-driven via hidden-password CLI. Login-throttle state is process-local and intended for the single-instance demo only.

### Phase 3 — Responsive design and map usability

- Establish typography/type scale, spacing, controls, focus and loading/error patterns; selectively adopt compatible accessible primitives.
- Rework layouts at 360/390/768/1024+ widths; replace overflow tables and refine drawer/forms/evidence actions.
- Rebuild map interaction around selected candidates, synchronized list/detail, filters, fit/reset, keyboard alternatives and mobile sheet.
- Gate: build and browser QA across target viewports; no horizontal page overflow, covered actions remain operable, keyboard/reduced motion works, map selection and list selection stay synchronized.

**Execution:** Map selection and responsive single-column CSS are implemented. Desktop browser flow was checked; target-width and keyboard acceptance remain open.

### Phase 4 — Edge cases, operations and security hardening

- Add automated API/domain/UI checks for auth/report/GPS/uploads/jobs; run checks only against isolated test data.
- Verify malformed/oversized media, invalid GPS, sparse GPS, zero detections, duplicate processing, failed/restarted jobs, stale sessions and missing services.
- Add request IDs, structured non-secret logs, health/readiness separation, safe errors, backups/retention and deployment config validation.
- Gate: all targeted checks pass; known gaps and model limits remain visible in docs and UI.

### Phase 5 — Public demo deployment

- Use a static frontend host plus API/vision runtime, managed database and private object storage. Keep credentials out of Git. Deploy only with authentication and private-media controls working.
- Current deployable shape: a Render Docker web service serves React and Express from one origin; a second authenticated Render service runs vision; Atlas holds records and R2 holds private uploads/evidence. `render.yaml` and `docs/DEPLOYMENT.md` contain the bootstrap. The free plan is only a starting point: the Python model image has not been container-built or memory-tested, and may need a paid inference host. Do not treat this as a service-level commitment.
- Gate: production build, HTTPS and cookie/origin configuration, no demo secrets, private storage authorization, clean demo tenant/data, successful sign-in and full survey/report/review flow, rollback instructions, verified public URL. If account credentials or required external setup are unavailable, finish deploy-ready configuration and ask for the minimum access only after all local work is reviewable.

## Reanalysis of the plan

Before execution, challenge the initial direction against the current code and constraints:

1. **Three roles may be more than the prototype needs.** Reporter, Inspector and Admin correspond to separate field submission, decision, and access-management duties. Two roles would force field staff to see workspace data or grant inspectors membership powers. Keep three, but do not add a fourth “analyst” until a distinct permission need appears.
2. **Auth without tenant filters would create a false sense of safety.** Add workspace scoping to records and media before public exposure; migrate existing data explicitly and prove cross-workspace access fails.
3. **JWT is not needed for a first-party browser app.** Revocable server sessions reduce token refresh/storage complexity and make user deactivation practical. Cookie/CSRF/origin protections and HTTPS remain mandatory.
4. **A report can be numerically precise but epistemically misleading.** Keep observations separate from grouped issues, confidence separate from severity, image-size priority separate from engineering assessment, and measurement metrics unavailable without labels.
5. **The provided UI catalogs do not prove package compatibility.** Keep React 18 and Leaflet, verify each chosen component/dependency, and avoid a risky full Tailwind migration as a prerequisite for better usability.
6. **“Free deployment” conflicts with uptime and heavy inference.** Free services may sleep, cap memory, and lose local files. Treat the destination as a demo, externalize persistent media, and do not claim a reliable municipal production service on free tiers.
7. **Broad cleanups would slow the highest-value user outcome.** Phase the report first, then access control, then interaction and deployment. Do not add persistent road-defect identity, crack detection, verified road-segment scoring, or automatic repair claims in this phase; they require new evidence/data policy.

## Evidence and references checked

- shadcn Vite installation and component approach: https://ui.shadcn.com/docs/installation/vite
- shadcn sidebar patterns: https://ui.shadcn.com/docs/components/base/sidebar
- Aceternity grouped-sidebar reference (optional, not a dependency decision): https://ui.aceternity.com/blocks/sidebars/grouped-sidebar
- Render free instance limitations: https://render.com/docs/free
- Cloudflare R2 pricing/free tier: https://developers.cloudflare.com/r2/pricing/
- MongoDB Atlas free shared-cluster limits: https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/

