# Frontend checkpoint — 2026-12-02

Branch: feat/civicfix-frontend. First rebuilt frontend milestone implemented. Production build passes. Backend-owned files and root lockfile have no tracked changes.

## Implemented
- New CivicFix public header, City Pulse, live weekly metric slots, Leaflet map and public report list/detail.
- Separate resident and officer routes, account forms and role guards, create/edit/withdraw form, optional photo and corrected approximate pin, manual text/no location fallback.
- Officer assignment, start, public notes and resolve controls with optional after photo. Resident/public timelines and resolution content.
- Nearby suggestion/confirmation UI, resident notification popover and read action, keyboard-native before/after range comparison.
- English/Hindi primary UI copy and language persistence. Some demo errors and navigation accessibility labels still need translation.
- New DM Sans/Noto Sans Devanagari reading system, warm canvas/green palette, responsive columns/mobile navigation and visible focus.
- UI SDK core beta.23 announce is actually imported for saved-report screen-reader feedback. Its React adapter requires a broader compatibility decision, so only framework-independent core is used.
- TasteSkill documentation reviewed and app-screen principles used. Vendor draw/inspect tools were not installed/run. No claimed TasteSkill audit score.

## Runtime
Preview at http://127.0.0.1:5181/ during this session.
Development defaults to explicitly labelled synthetic demo with tab-scoped sessionStorage. Choose resident or either officer from /login to inspect workflow. Do not enter real personal information in this fixture preview.
Production defaults to real /api calls. Set VITE_CIVICFIX_DEMO=false for live local integration. Vite proxy target is CIVICFIX_API_ORIGIN or http://127.0.0.1:3000.
The current backend checkout is RoadSense. Real CivicFix auth, media and protected APIs remain unverified.

## Verification
- npm run build passed after all additions.
- git diff --check passed.
- Actual Playwright browser journey passed: synthetic resident login, no-photo/text-only submission, officer login, assign, start, resolve, signed-in public detail shows resolution.
- Desktop and phone screenshots visually inspected, including 768px tablet. 390px public page measured scroll width equal to viewport width.
- Captures taken at 320/768/1440 and Hindi switch reached the Hindi City Pulse heading. Full translated-page and all-route accessibility checks are still pending.
- New nearby, notification and comparison code builds, but full interaction checks and photo upload/denied GPS tests remain pending.
- Browser artifacts are local ignored apps/web/artifacts/. Favicon 404 found during initial audit was fixed with an inline favicon.

## Dependency request for backend integrator
apps/web/package.json adds @ui-sdk/core exactly 0.1.0-beta.23. Install was scoped to web with --package-lock=false. Integrator should merge that manifest and regenerate root package-lock once, per ownership protocol.
No framework migration was required for the new visual system.

## Remaining phase work
- Phase 1 real API integration, secure session/CSRF expiry handling and draft preservation through re-authentication.
- Phase 2 real API payload checks, direct backend permission evidence, photo replacement/removal and complete conflict refresh UX.
- Phase 3 officer analytics/charts, SLA/priority sorting, hotspots, complete gallery fixtures, demo privacy proof, complete language/error coverage, and admin/other optional extension contracts. Notifications/nearby response shapes are provisional until backend fixture examples arrive.
- Vercel API rewrite needs the actual backend origin. Configure only when supplied, then verify cookies/uploads/SPA routing on a real preview.
- No deployment or remote frontend push performed in this milestone.

## Design and handoff
Keep the public map/list composition, compact reporting form and separate officer detail actions. Each route owns its state. All mutations use api() in src/data.js. Demo transport is explicitly gated by environment. Backend authorisation remains server responsibility.
Next: integrate against backend's canonical response fixtures and complete remaining phase-3 experience. Avoid editing shared contract or backend files to hide integration differences.
