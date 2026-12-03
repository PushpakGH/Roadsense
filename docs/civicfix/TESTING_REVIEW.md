# CivicFix recommendation review — 2026-12-03

The user's [supplied recommendations](sources/testing-recommendations-2026-12-03.txt) are input for assessment. This review reconciles them with actual code, the current contract and the civic reporting MVP. Existing deployed records and provider credentials must be preserved. Use disposable local MongoDB for resets and test data.

## Implementation scope and acceptance

| Recommendation | Decision / acceptance |
| --- | --- |
| Full officer trends | Render all six totals, eight-week created/resolved chart with exact-count table, category counts and nullable resolution averages from the protected API. Match preview DTOs. |
| Priority and overdue | Queue displays score, due date and overdue state. Default priority sorting remains server-side before pagination; newest/oldest are explicit choices. Label the demo policy. |
| Hotspots | Dedicated officer Trends page shows protected 250 m cells with two or more reports, cell count list and unmapped count. Missing map pins stay in queue/statistics. |
| Resident reopen | Owner-only POST, expected version, reason 10–2000 chars, resolved within seven days inclusive. Return to previous active assignee, increment count/priority, clear current resolution. Preserve prior completion/photo privately. Public reason is screened. Notify only the assigned officer. |
| Real API journey | Use a disposable seeded local API with VITE_CIVICFIX_DEMO=false. Check photo submission, confirmation priority, assignment/start/resolve, public timeline, reopen, notification/read and permission failures. Never run the reset against shared Atlas. |
| Ward routing | Deferred. A useful ward selector needs a defined municipality, ward catalogue and officer assignment policy. The current product accepts reports in multiple cities; inventing a citywide ward list would misroute work. Keep optional approximate pin / landmark / no-location reporting. |
| Missing after-photo | Retain optional photo. Distinguish no photo recorded from a private photo. Count current resolutions without after-photo in officer insights. A photo does not independently verify a repair. |
| Invalid reports | Deferred. The attachment proposes a new terminal status, while THREE_PHASES requires a separate duplicate/invalid disposition. Agree on appeal, public visibility and metrics before extending moderation; retain the four-step working pipeline. |
| Second-resident confirmation | Already present; include priority increase and duplicate-confirmation idempotency in regression/demo checks. |
| README / pitch | Replace stale not-started claim with actual run steps and scope. Pitch only verified features; OTP, AI video processing, government integration and independent repair verification remain future work. |

## Cross-role contract extension

This change is coordinated in the integrated checkout under the user's request to fill the reviewed gaps. Additive API details live in [CONTRACT.md](CONTRACT.md) and [INTERFACES.md](../../apps/api/src/civicfix/INTERFACES.md). Existing status/category values and role boundaries are preserved.

| Actor | Actions / data | Routes |
| --- | --- | --- |
| Visitor | Screened timeline and permitted photo evidence; no contact or storage references | `/reports`, `/reports/:publicId` |
| Resident | Own eligible repair dispute; other residents' reports return 404 | `/my-reports/:id`, `/api/me/reports/:id/reopen` |
| Officer | Queue triage, aggregate trends and protected hotspot cells; own reopen alerts | `/officer`, `/officer/insights`, `/officer/reports/:id`, `/api/officer/notifications` |

Reopening keeps the old resolution and after-photo reference in protected `resolutionHistory`, not public DTOs. Current after-photo routes stop serving that prior completion. A new resolution needs fresh optional evidence. An inactive prior assignee produces 409 ASSIGNEE_UNAVAILABLE; reassignment administration is a separate remaining extension. Concurrency uses one owner/status/version-conditional write.

## Officer UI direction

Use the existing Chivo typography, light/dark semantic tokens, quiet borders and saffron/green chart keys. Queue and Trends are separate destinations. Max content width follows the existing app; 24 px desktop panel padding, 16 px on phones, 8 px spacing rhythm. Six totals become two rows of three below 1000 px. Charts stay eight columns with exact values in a keyboard-operable details/table fallback. Tables scroll within their panel. Hotspots retain an accessible count list when tiles fail. No animation is needed for task data. Verify 390 / 768 / 1440 px actual browser views.

## Source integrity and synthetic scenarios

The supplied incident list is not uniformly verified. Its Moshi-landfill and Nashik-road entries reuse the same Times of India URL; that page could not be accessed during this review. Do not use the list as a statistical dataset or label seeded reports as real complaints.

The [NHRC notice published by PIB on 1 January 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2210551) confirms that the commission took notice of reported contaminated-water deaths and allegations that earlier complaints went unanswered. It is a notice requesting an investigation, not a final finding. This supports testing complaint continuity and follow-up. The attachment's tender-delay and other incident claims have not been independently verified here.

Use clearly synthetic reports across pothole, garbage, streetlight and water leak. Include no photo, private photo, public photo, missing/approximate location, overdue work, repeated confirmation and disputed resolution. Do not copy victim identities, casualty counts or news photos into the demo.

## Honest pitch outline

- Problem: a complaint can be easy to submit but difficult to follow through to completion.
- CivicFix demo: resident report → accountable assignee → resolution note and optional photo → visible timeline → seven-day resident dispute.
- Officer tools: priority with a labelled demo policy, confirmation count, eight-week trends and protected report clusters.
- Public trust boundary: screened text, approximate points, explicit photo publication choice and protected contact details.
- Limits: no government-system connection, no OTP, no guaranteed municipal response, no independent repair verification. Ward routing and moderation need agreed service-area rules.

## Verification checkpoint

| Gate | Result / evidence | Remaining limit |
| --- | --- | --- |
| API regression | PASS: `npm --workspace apps/api run civicfix:test`, 230/230 tests, including owner/role boundaries, stale/concurrent reopen, seven-day edge, inactive assignee, notification receipts, confirmation priority and owner-filter isolation | Uses disposable local MongoDB/local media |
| Preview shape | PASS: `node --test apps/web/test/preview-metrics.test.mjs`, 3/3 | Browser-only fixture transport remains explicitly gated |
| Build / diff | PASS: `npm run build`; `git diff --check` | Existing lazy globe chunk exceeds Vite's 700 kB advisory; build succeeds |
| Real API browser journey | PASS: photo report → assign → start → note-only resolve → public/resident timeline → Not fixed/reason → Assigned → officer alert/read → priority +10 | Disposable local API; no shared Atlas reset |
| Responsive / language | PASS: rendered/read at 390, 768, 1440 px; no document horizontal overflow. Hindi/dark phone view inspected. Native details/table works with Enter; hotspot list buttons focus a cell and Show all resets it | Not a full accessibility certification or physical-phone camera test |
| Failure/empty UI | PASS: empty weekly/cell data, null averages, API 503 message and blocked tile requests with retained cell-count list (browser fault injection) | No offline synchronization |
| Seed | PASS: 80 category-consistent labelled reports; three deterministic 250 m hotspot cells. Old kilometre-wide jitter corrected | Hosted demo records are preserved, not reseeded |
| Hosted release | PASS: `c30c655` deployed as ready Preview `dpl_3gPmt1vyM2jLt2yfLEMfeKp9dNMh` through the original submitted hostname. Cloudinary photo→assign/start/resolve→public evidence label→resident reopen→officer alert/read passed. One reopen increased age-adjusted priority 32→42. Eight-week officer UI rendered at 390px without overflow | One labelled release-check report retained; two temporary test accounts deactivated and sessions revoked. Existing Atlas records were not reset. |

Browser artifacts and logs remain in ignored `apps/web/artifacts/`. One early browser attempt checked queue metadata before the fetch completed; the completed journey explicitly waited for the rendered queue. Local API and UI verification are distinct from a hosted release; see the deployment guide for the published checkpoint.


## Loading, responsive layout and production audit — 2026-12-03

The observed "old UI" was a real composition change: before data, the globe was ~160 px left of its final position and its container was 75 px taller. Styles depended on the presence of report cards, and a static poster preceded WebGL with different framing. The layout now reserves the final composition, uses quiet skeletons until the first rendered frame, and shows the poster only on failure. Loading, empty and failed API states are distinct. Slow scene loading falls back after ten seconds and can retry. Officer tabs now wrap and suppress the inherited navigation underline overflow; the 61 px content/47 px box no longer creates a vertical scrollbar. Route/session placeholders also avoid false guest controls and collapsing content.

| Gate | Result | Evidence / limit |
| --- | --- | --- |
| Full CivicFix API | PASS | 239 tests on Node 24.23.0; disposable MongoDB/local media. Includes cross-instance throttling, concurrent counters, TTL-window expiry, input validation, custom-index preservation, screened pin excerpts and all existing owner/role/privacy/concurrency tests. Final pool/connection changes rechecked by the five hardening tests. Four production/default-boolean tests cover the Zod 4 transform/default change caught by hosted smoke testing. |
| Frontend | PASS | 10 Node tests, production build. CSP test pins the exact early theme script hash. Existing state/cache/auth race/fixture checks retained. |
| Dependencies | PASS | Full `npm audit --json`: 0 advisories after patching Express/body-parser, Mongoose, Multer, websocket dependencies, Sharp and Zod. This is a dated advisory check, not a security guarantee. |
| Loading regression | PASS | Chrome delayed both City Pulse and scene imports. Globe coordinates and dimensions were identical before/after at 390, 820 and 1440 px. No false empty message. |
| Responsive inspection | PASS | Actually rendered and inspected phone/dark, tablet/light and desktop. No document horizontal overflow. Tabs' scrollHeight equals clientHeight with visible overflow. |
| Failure recovery | PASS | Browser module abort -> static fallback -> interactive retry; empty response -> true empty message without stale skeleton cards; API 503 -> retry -> reports. No false empty result on failure. |
| Full browser workflow | PASS | Real disposable API, 390 px: photo submission with landmark/no pin -> officer assign/start/note-only resolve -> public timeline -> resident reopen. Zero page errors on that journey. |
| Legacy RoadSense | PARTIAL | Six helper tests pass; separate legacy auth integration skips because local MongoDB :27017 is unavailable. It is outside the deployed CivicFix service. |
| CI automation | CONFIGURED / NOT RUN remotely | GitHub Actions uses Node 24, npm ci, frontend/helper/API tests and build; no credentials or hosted database. A successful local run does not claim a passing remote workflow. |
| Hosted release | PASS (scoped smoke) | Ready Preview dpl_J47NZaGuxt798E3bXPhX753KrCXQ through the exact submitted URL: healthy Atlas/Cloudinary, screened captions, auth denials, request IDs, matching theme CSP hash, assets/SPA routing. Phone globe/login/register rendered with zero page/CSP errors. Delayed API/scene loading on the exact submitted hostname measured 0 px globe shift at 390/1440 px, with 0.022 px/0 px container difference and no overflow. Full protected workflow remains local evidence for this revision; existing hosted data was preserved. |

### Production decision and remaining gates

Suitable for a controlled pilot after the hosted smoke check. Do not present this as a fully operated municipal production service. The following require operational/product decisions and evidence, not another visual refactor:
- Define the service area, officer ownership/ward routing and moderation/appeal policy before promising municipal response or accepting unmonitored real complaints.
- Choose an account recovery channel and identity verification policy. Current email/password registration, sessions and offline officer provisioning work; self-service password recovery and verified email are not implemented. Do not add a token-returning fake recovery endpoint.
- Configure retention/deletion procedures, lawful publication guidance, Atlas/Cloudinary backup/export and a tested restore. Never reset hosted data to simulate this gate.
- Assign an operator for error/uptime alerts and abuse response. Request IDs and safe logs are available; external alerting and incident response are not configured.
- Run an agreed concurrency/load test within free-tier quotas, plus physical phone camera/GPS checks and a full keyboard/screen-reader audit. Current browser checks are not these tests.
- The lazy WebGL scene remains ~1.90 MB raw / 550 kB gzip. It is outside the entry route bundle and now has stable loading/fallback UI; a smaller renderer is a future measured optimisation, not a reason to remove the globe without approval.

Art-direction refinement follows the applicable BinaryOwl and TasteSkill maintenance guidance: preserve the product's readable Chivo typography, saffron/green status vocabulary and data-first layout; avoid introducing a second visual design during loading. No vendor Taste inspector result is claimed. Artifacts/logs stay ignored under `apps/web/artifacts/`.


Primary references used in hardening: [TasteSkill maintenance/design guidance](https://www.tasteskill.dev/docs), [Vercel function body limits](https://vercel.com/docs/functions/limitations), [CSP/security headers](https://vercel.com/docs/cdn-security/security-headers), [preview toolbar controls](https://vercel.com/docs/vercel-toolbar/managing-toolbar), [supported Node release policy](https://nodejs.org/en/about/previous-releases). The implementation/check evidence above comes from this repository and observed runs.
