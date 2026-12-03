# Frontend optimization — 2026-12-03

Goal: preserve the public/resident/officer journeys while reducing full reloads, duplicate requests and unnecessary route downloads. Keep React/Vite and the existing visual system; modernize the state/navigation boundaries rather than change the backend contract.

- Redux Toolkit 2.16.0 + React Redux 9.3.1: theme, language and mobile navigation only. Persist validated appearance/language; never credentials, photos or private reports.
- TanStack Query 5.108.4: session and server records, request deduplication, abort signals, bounded GET retries, background refresh and mutation invalidation. Private cache keys include user identity and are removed on sign-out/expiry/account change. Mutations never retry automatically.
- TanStack Router 1.170.46: explicit routes, browser history, lazy page modules, accessible native-link behavior and validated URL filters. Existing role checks remain in the UI; API authorization remains authoritative.
- Route split: account / directory / report form / report detail / officer insights / City Pulse. Map and WebGL code load only where used. Reuse the existing globe art direction and static fallback.
- Keep request and form errors actionable. Theme/language changes and internal navigation must not reload the document. Retry refetches a failed query; safe metadata refresh must not reset an officer's unsaved note.

Acceptance: build and state/cache/search tests; browser role journey including confirmation/reopen; back/forward/filter links; account-switch cache isolation; abort/stale-result tests; 390/768/1440 rendered views. Compare the build entry with baseline 370.05 kB (113.00 kB gzip), CSS 49.94 kB, separately loaded globe 1,895.26 kB (549.50 kB gzip). Bundle numbers are transfer/build evidence, not a claim about real-device latency.

Dependency integration: the user requested new frontend dependencies in this integrated checkout. The web manifest and root workspace lock are updated together as the integration step for reproducible installs; backend source and contracts stay untouched. Future separate frontend contributors should use the dependency handoff protocol in docs/civicfix/START_HERE.md.

References: [Redux Toolkit](https://redux-toolkit.js.org/usage/usage-guide), [Query defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults), [query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation), [Router](https://tanstack.com/router/latest/docs/framework/react/quick-start).

## Verification and measured results

- `npm --workspace apps/web test`: 9 passed, including aborts, deduplication, identity-isolated keys, private-cache clearing, CSRF handling and the stale-session/login race. `npm run build` passed. Frontend-scoped `npm audit --workspace apps/web --json` reports zero advisories after Vite 6.4.4 → 6.4.6. The earlier full-workspace audit also contains backend advisories; those have not been remediated in this frontend-only change.
- Build entry about 321 kB vs 370.05 kB (about 13% smaller uncompressed); gzip about 106.5 kB vs 113 kB. Initial CSS about 29.68 kB vs 49.94 kB (about 41% smaller). Route/map/globe chunks are additional downloads when used. The globe remains 1,895.26 kB / 549.50 kB gzip and still produces a Vite advisory; it already renders on demand and keeps its static fallback. Do not claim a measured real-device speedup from these figures.
- Chrome on the production preview loaded only the entry and AccountPage JavaScript on `/login`. Login and directory pages did not download Leaflet, City Pulse, the globe or fixture code. List → detail → Back reused a fresh list response: one list read and one session read. Pagination/Back and document preservation passed with no page errors.
- Real disposable API browser journey passed photo creation → assignment/start/resolve → Back with filters retained and resolved row removed → resident reopen. Theme/language changes retained the unsaved report text. Switching to resident B did not show resident A's filtered report. A simulated 401 replaced protected rows with the sign-in guard. Browser-only fixture officer/trend navigation passed too.
- Rendered dark-mode officer pages were inspected at 390, 768 and 1440 px without document overflow. The native exact-count table and hotspot map/list remain. Router active links were changed to exact matching so both officer tabs are not highlighted together.

The transport forwards Query's AbortSignal, requests no-store JSON, keeps CSRF in module memory, rejects malformed successful responses and never persists query/mutation data. Query defaults: 15-second freshness, five-minute inactive retention, bounded network/5xx GET retry, no mutation retry. Session refresh is shared and polled every minute; notifications and the active report detail refresh every 30 seconds. Mutations invalidate only mounted data requests immediately and mark inactive entries stale. Auth changes cancel pending reads and purge data before a new identity is used. No API endpoint, role or backend source was changed.

## Hosted checkpoint

Feature commit `6625f43` is deployed as ready Preview `dpl_EPZMgXYRw8rcqGzzEdXv8FSVCVCD` at the existing submitted https://civicfix-14ssiuwmu-binary-owl4.vercel.app through the stable-alias rewrite. Anonymous health returned DB/storage healthy. Live Chrome repeated the production navigation measurement: only entry + account JavaScript on login, no Leaflet/globe/fixture downloads on login/list, one list read and one session read for list→detail→Back, pagination/history preserved, zero page errors and no document reload. No hosted fixture reseed or account/provider changes were made. The complete protected workflow and simulated expiry were exercised against the disposable local API, not against hosted accounts in this frontend milestone.


## Loading and release invariants

Reserve the globe's final layout before data/WebGL arrive; never select grid dimensions from the presence of fetched cards. Keep the poster for failure, and keep loading/empty/error distinct. Don't show guest navigation while session identity is pending. Scope header link decoration to avoid overflow in secondary navigation. Original and after-photo inputs share PHOTO_MAX_BYTES (4 MiB). Vercel CSP permits only self-hosted active content and hashes the early theme script; update/test that hash if the inline bootstrap changes. Screened pin excerpts/labels come from the public projection; no name/contact may be reconstructed from private data. Read docs/civicfix/TESTING_REVIEW.md for the current release audit.


## Native globe optimisation

The general ThreeGlobe/D3 layer is replaced with a native Three.js textured sphere, using the same country/India geography and deterministic baked land dots. scripts/civicfix-globe-assets.py regenerates globe-land.json from the retained source. A CanvasTexture is redrawn only for palette changes; existing OrbitControls, smooth focus/return, frame-driven marker projection and WebGL failure fallback remain. GPU textures/geometries/materials/controls are disposed. Observed scene bundle: 615.60 kB raw / 162.83 kB gzip (previously 1,895.26 / 549.50). Production build has no large-chunk advisory. Desktop overview/focus and return were inspected in Chrome before accepting this change.


The ambient hover light belongs to `.sphere::before`, not the report-stream panel. Its position follows the globe's responsive grid cell and its low-alpha gradient remains faint in both palettes. Do not reintroduce the old full-width panel glow when moving/resizing the globe.
