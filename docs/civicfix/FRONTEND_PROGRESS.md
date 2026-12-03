# Frontend checkpoint — 2026-12-02

Branch: `feat/civicfix-frontend`.

## Redux / TanStack frontend optimization — 2026-12-03

Replaced manual route switching/full reloads with TanStack Router 1.170.46 and lazy page modules. Redux Toolkit 2.16.0 / React Redux 9.3.1 own appearance/language/navigation preferences. TanStack Query 5.108.4 owns server/session state, aborts, deduplication, identity-isolated private cache, expiry/logout clearing and mutation invalidation. Filters/page/sort are validated in the URL with debounced search and Back/Forward support. Local fixture code is a separate lazy module. Theme/language changes preserve form text, and temporary image URLs are cleaned up. Vite is patched to 6.4.6; React 18 remains the compatible baseline.

Checks: 9 frontend tests and production build passed; frontend-scoped audit zero advisories. Real API browser photo→resolution→reopen, privacy/account-switch/401 guards, fixture mode, filter/history/cache reuse and 390/768/1440 views passed. Production login/list do not load map/globe/fixture chunks; list→detail→Back made one list read and one session read with the document retained. Entry JS about 321 kB vs 370.05 kB; initial CSS about 29.68 kB vs 49.94 kB. Full architecture, cache policy, package/lock integration decision, precise limits and evidence are in [apps/web/FRONTEND_ARCHITECTURE.md](../../apps/web/FRONTEND_ARCHITECTURE.md). Existing large lazy globe warning and backend audit advisories are separate remaining work.

Deployed `6625f43` as ready Preview `dpl_EPZMgXYRw8rcqGzzEdXv8FSVCVCD`, moved the stable alias to it and preserved https://civicfix-14ssiuwmu-binary-owl4.vercel.app through the existing exact-host CDN rewrite. Live health returned db=ok/storage=ok. Chrome on that submitted hostname verified login bundle gating, public list→detail→Back, pagination/history and no document reload with zero page errors; one list read and one session read sufficed for the navigation round-trip. Hosted records, accounts and provider variables were not changed for this frontend release. Rollback alias target: `https://civicfix-bxc7mastw-binary-owl4.vercel.app` / `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh`. No GitHub push performed in this milestone.

## Testing recommendation integration — 2026-12-03

Published feature commit `c30c655` to the existing submitted Vercel hostname via ready Preview `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh`. Hosted role journey and 390px officer page passed; deployment guide contains the exact evidence and rollback target. Temporary release-check accounts were deactivated after verification.

Added a distinct `/officer/insights` Trends & hotspots page: six live counts, eight-week chart/exact-count table, category counts/nullable resolution averages, no-after-photo total, protected Leaflet cells and an unmapped count. Queue rows show priority/due/overdue, with explicit server sort choices. Hotspot list buttons focus cells and Show all resets the map. Resident resolved detail offers Not fixed with a retained reason, displays reopen history, and distinguishes absent from unpublished after-photo. Officers receive reopen notifications. Browser-only preview metrics now match the real aggregate shapes.

Real local API browser journey passed photo submission, assignment/start/resolve, public timeline, owner reopen, officer alert/read and priority +10. Rendered 390/768/1440 views were inspected with no document overflow. Hindi/dark 390px and keyboard chart table passed; empty/null/API-error/tile-failure states passed with fault injection. Frontend build and 3 preview-metric tests pass. See [TESTING_REVIEW.md](TESTING_REVIEW.md) for full evidence, contract extension and deliberate ward/moderation deferrals. Earlier progress entries below are historical.

## Globe framing and appearance controls

Light appearance uses a sea-glass ocean, teal land dots, ochre India and deep teal report pins with pale outlines. React synchronizes the rendered materials and loading poster with the resolved appearance. Chrome checks covered explicit overrides, system theme changes, blocked WebGL module loading and retaining the same canvas on a theme switch.

The landing page anchors the globe on the right of wide panels. Report cards fade as they approach the globe so that their text and the India markers have distinct reading areas. At panel widths of 450px or less, the globe moves to the centre above three compact scrolling rows. This breakpoint follows the panel width, including split-screen tablet layouts. Chrome checks at 320, 390, 768, 954 and 1440px covered horizontal overflow, narrow-panel separation, report pin tooltips and feed controls.

The City Pulse globe opens from a world overview into a circular India detail view. Its camera centres on 21° N, 82.5° E and enlarges the terrain 2.55× relative to unit zoom. The highlighted geography includes the mainland, Northeast and island polygons from Natural Earth's public-domain 1:50m India geometry (ne_50m_admin_0_countries, ADM0_A3 IND). Keep report pins projected through the same camera. The static poster remains the fallback when WebGL is unavailable.

Three alternating, continuously looping rows behind the globe use the supplied 21st.dev marquee pattern adapted to public report data. Each card shows public display name, category, description and location. The header control pauses/resumes all rows and the reduced-motion preference keeps them still. Chrome verified three rows, working pause/resume and no horizontal overflow at 954, 768 and 390px. Focused screenshots are under apps/web/artifacts/india-lanes-*.png.

The header has a compact sun/moon/monitor control opening an Appearance menu. Light, Dark and System are native radio choices, with keyboard arrows, Escape dismissal and outside-click dismissal. System is the initial preference, updates automatically with the OS and is restored by clearing the override. Explicit choices persist locally and synchronize across tabs. The head script applies saved overrides before React paints. Light and dark palettes cover surfaces, controls, status badges, errors, tooltips and map tiles. Tablet navigation collapses below 900px.

Playwright/Chrome verified globe motion and exact return to overview, theme persistence, system light/dark changes, keyboard radio selection and Escape, and horizontal overflow at 320, 390, 768, 954 and 1440px. Screenshots of the focused globe, Appearance menu and light report detail were visually inspected. Additional browser checks passed for interrupted motion, public marker tooltip, cross-tab preference synchronization, outside-click dismissal and direct map-marker navigation. Reduced-motion view was exercised. Production web build and git diff whitespace check passed. Evidence scripts/screenshots are local ignored files under apps/web/artifacts/polish-*. The existing dynamically loaded globe bundle still produces Vite's chunk-size warning.

## Backend merge verification

Merged origin/main 3a89f86 (Ashesh's backend phases and frontend integration) into the frontend branch with a merge commit and no conflicts. Earlier globe, marquee and appearance improvements remain present.

All 218 CivicFix API tests passed against disposable MongoDB instances. Changed civicfix:test to use test/civicfix/*.test.js for Windows/Node 23 compatibility. The production web build passed with the existing globe chunk-size warning.

A separate MongoMemoryServer instance was seeded with 80 reports, two resident accounts and two officer accounts using local media. Vite at localhost:5181 connects to that API at localhost:3181 with VITE_CIVICFIX_DEMO=false. Chrome verified registration, report submission with dummy image and landmark, resident detail, logout, officer login, assignment, start and resolution. The public detail showed the full four-stage timeline and resolution note. Screenshots and test logs are ignored under apps/web/artifacts/merged-*. Disposable credentials were used. The test database exists for the running process lifetime.

npm audit found nine affected packages (eight high and one moderate). Major-version remediation is proposed for sharp and zod. Remediation remains open. Remote history includes 32 tracked sample-media files under apps/storage, requiring review against the repository media policy before release. Hosted deployment and real Cloudinary were outside this local verification.

The older phase checklist below is historical. Real API integration and the primary report lifecycle now have the evidence above. Analytics UI and other extensions require their own acceptance checks.

## Dashboard globe interactions

The globe displays pins after either the poster loads or the 3D scene draws its first ready frame. Hover turns the camera towards India and eases closer over 1100 ms. The overview returns over 800 ms. Leaving returns it to the overview. Reduced motion applies the destination immediately. Report pins support hover, keyboard focus and touch. The tooltip follows the pin and shows category, status, public name, description and location. Playback controls were removed. Leaflet markers now open the public report directly. The local recent-reports list honours the requested page size.

Verified the loading order with delayed assets, measured intermediate camera positions and return to the original view, inspected the pin tooltip and followed a neighbourhood marker to its report. TasteSkill captured the dashboard in Chrome at 390, 768, 1024 and 1440 px. The phone tooltip flips vertically when neither side has room.

## Previous milestone — interactive report locations and account forms

- The globe loads its 3D scene when near the viewport and smoothly zooms towards India on pointer entry, keyboard focus or scrolling through the section. Reduced motion disables the transition. The recenter control resets the view.
- Globe pins and Leaflet markers expose public display name, screened public description and approximate location on hover/focus; touch supports pin selection and map popups. Six additional city fixtures make geographically separated reports visible. Original fixture IDs are retained for existing tab sessions.
- Removed the Indore/India heading, demo radar label and manual 3D activation text. The footer still identifies the local sample workspace.
- `/register` and `/login` now show actual forms. Local development uses browser IndexedDB account records with salted PBKDF2 verifiers, email uniqueness, sign-out/sign-in, optional public-name consent and return to the report form. Production continues through the shared API client. The local officer role preview remains under a disclosure on login.
- Local accounts are a development adapter. MongoDB-backed CivicFix registration, authentication, consent persistence and the optional `publicDisplayName` public DTO need backend integration. Display only that explicit public field, with Anonymous resident as the fallback. Screening is conservative and does not guarantee automatic anonymisation.
- Latest production build and `git diff --check` passed. The globe bundle still raises the documented deferred chunk-size warning. Browser checks passed for globe hover/scroll zoom, 12 public pins, hover details on both maps, popup report links, registration, return to the report form, a newly submitted report tooltip, wrong-password rejection, sign-out/sign-in, duplicate-email rejection and the officer preview. Rendered 1440/768/390/320px views had no horizontal overflow. Browser page-error collection was empty. Phone account and report screenshots were visually inspected.

## Earlier milestone — India report radar

City Pulse opens with a dark India-centred globe, a saffron report action and the weekly totals above the street map and recent reports. The same dark controls and locally served Chivo type carry through the resident and officer screens. Hindi uses the device's Devanagari font. Desktop has two hero columns. At 700px they stack, and the phone header keeps language, sign-in and navigation available.

**Data and behaviour.** The radar reads only bounded, approximate public pins from `GET /api/city-pulse`. It cycles through mapped reports every 5.5 seconds and links to the selected public record. Pause, next, reduced motion and keyboard rotation are supported. Missing coordinates exclude a record from the globe only. Weekly totals come from the aggregate response. Public data refreshes every 30 seconds while visible and on window focus. The development preview starts with six synthetic Indore reports and accepts additional tab-local submissions.

**Rendering.** A 91 kB locally rendered globe and projected report pins load first. “Rotate in 3D” loads the Three.js scene on demand (about 536 kB gzipped). The scene adapts the hexagon, atmosphere, point and ring layers from the [Aceternity Globe registry](https://ui.aceternity.com/registry/globe.json). Both views use the same [Natural Earth 1:110m map geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson). The street map retains Leaflet and external OpenStreetMap tiles. A WebGL failure keeps the default globe, report controls and links usable.

**Design tools.** TasteSkill 2.5.1 was installed in `apps/web`. Its software type selection supplied Chivo and its brand tool was run with the CivicFix dark/saffron palette. The shared Button follows the shadcn/ui Radix Slot composition. UI SDK core handles accessible announcements. The installed skill revision is in `apps/web/skills-lock.json`; a teammate can run `npx skills add Leonxlnx/taste-skill --skill design-taste-frontend -a codex --copy -y` from that directory. The design kit is development tooling and is excluded from the site bundle.

**Run independently.** From `apps/web`, run `npm install --workspaces=false --package-lock=false`, then `npm run dev -- --port 5181 --strictPort`. The integrator should regenerate the root workspace lockfile from the merged frontend manifest. The local web install and build passed; production backend integration is still outstanding.

**Verified in the browser.** Checked widths of 320, 390, 768 and 1440px for overflow, inspected screenshots and corrected the 320px header. Tested radar pause/next, WebGL rotation with the keyboard, reset, forced WebGL failure, reduced motion, Hindi on a phone, mobile navigation/search and both demo role landing pages. Created a new synthetic pothole report with a map pin, opened it from the radar and verified its public detail showed Submitted. The production build passes with a size warning for the deferred globe bundle.

## Previous milestone — initial frontend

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


## Integrated loading/responsive checkpoint — 2026-12-03

Fixed measured first-load composition jump, false empty reports, guest-control flash during session check and Insights tab scrollbar. Stable skeleton/WebGL/failure transitions; ten-second fallback and retry; real screened report captions; 4 MiB upload validation for both forms; route titles/chunk-reload recovery; deployment CSP/security headers. Ten frontend tests and production build pass. Chrome delayed-load geometry, light/dark responsive views at 390/820/1440 px, fallback/empty/error/retry and real photo-to-resolution/reopen journey pass. See TESTING_REVIEW.md; hosted phone/globe/sign-in/register, health/auth/CSP and screened captions passed on ready Preview dpl_J47NZaGuxt798E3bXPhX753KrCXQ; the stable alias was updated and the exact submitted hostname passed smoke checks. Previous phase notes above are historical, not current blockers already completed by integration.


## Brave alignment checkpoint

User requires Brave, a visible/maximized task window, and preservation of the normal window after responsive checks. This is recorded in AGENTS.md. Replaced inconsistent footer/header/main frames with one pageFrame and safe-area gutters; reserved scrollbar space prevents route-to-route horizontal shifts. Narrow header spacing and grid intrinsic widths were corrected. Real Brave executable verified (navigator.brave), native viewport 1313x657: audited 41 route/role/width combinations across public list/detail/auth, resident list/new/detail and officer queue/detail/insights. Header/main/footer left/right frames match within 1 px and no document overflow. Window returned to maximized. The native globe's desktop overview/focus/return was also inspected; phone/palette/failure checks follow final integration.


## Account milestone — 2026-12-03

Protected /account for both roles; forgot/reset/verify pages, compact native account disclosure and notification bell. Brave real API journey passed current-password rejection, password replacement, reload, all-device logout/new-password sign-in and disabled/missing-link states. Phone/tablet/native views 320/390/768/1313 pass without overflow; signed-in header stays one row. Frontend tests: 11 pass; production build pass.
