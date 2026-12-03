# RoadSense task tracker

## Current CivicFix release — 2026-12-03

- [x] First-load globe/frame stability, accurate loading/error/empty states, Insights tab overflow and responsive page framing.
- [x] Screened pin captions, shared Mongo auth limits, safe index/pool lifecycle, dependency fixes, Node 24 and security headers.
- [x] 239 API tests on Node 24, 10 frontend tests, build, dated zero-advisory audit, responsive/failure/real-workflow browser verification.
- [x] Ready Preview dpl_J47NZaGuxt798E3bXPhX753KrCXQ serves the exact submitted hostname; health/auth/CSP/assets and delayed-load geometry verified there.
- [ ] Operational production gates: account recovery/verification, service-area/moderation policy, retention/restore, alert ownership and load/physical-device/accessibility evidence. See docs/civicfix/TESTING_REVIEW.md; don't infer completion from the pilot deployment.
- [ ] GitHub push/remote CI for these local commits requires a later explicit push instruction; no default-branch push was made.

## Historical RoadSense completed work

- [x] Portable project/product/model/architecture/UI/continuation contexts split across docs.
- [x] Local pothole-only ONNX model and provenance card; inference plumbing smoke recorded.
- [x] Express/Mongoose surveys, jobs, observations, issues, reviews and CSV export.
- [x] Image/video processing, GPS CSV validation/interpolation, within-survey distance/time grouping and evidence retrieval.
- [x] Custom multi-view operations UI: overview, surveys, create, survey detail, map, review queue, analytics, repeat-drive compare and service status.
- [x] Live data summary/issues/analytics routes; issue context includes survey route points for map overlays.
- [x] Optional browser phone recording to WebM with opt-in GPS CSV capture.
- [x] Browser navigation verified all main views against actual persisted local records, including GPS candidate route overlays.
- [x] `npm run build`, API syntax check and six auth-helper checks passed after current changes.
- [x] Git repository initialized; plan and report milestones committed.
- [x] Production-readiness plan and reanalysis committed; three roles and deployment caveats specified.
- [x] Per-survey detection report API, CSV and print view added; output separates observations, grouped candidates, jobs, GPS coverage and reviews.
- [x] Authentication foundation: scrypt credentials, revocable cookie sessions, CSRF/origin checks, one-time invitations, reporter/inspector/admin access boundaries, member deactivation and first-admin bootstrap.
- [x] Responsive typography and an interactive map with synchronized marker/list selection, route toggle, fit/reset controls and mobile layout.
- [x] Role-aware sign-in/invitation/profile/admin views; local authentication bootstrap and portable setup instructions.
- [x] Isolated MongoDB integration test for unauthenticated denial, roles, workspace/ownership isolation, session revocation/expiry, invitations and private media.
- [x] S3-compatible private media adapter with authorized proxy streaming and byte-range support for video playback.
- [x] Same-origin production app/API container, pinned/checksummed model bootstrap, vision token gate, Render Blueprint and deploy handoff documentation.
- [x] Rechecked production web build, API helper tests, isolated auth integration matrix and model checksum after storage/deployment changes.
- [x] Hardened login failure throttling with bounded source/email windows and uniform unknown-user password hashing; expanded auth integration for CSRF, untrusted origins, one-time invitations, logout revocation and lockout behavior.
- [x] Added a local-only first-admin setup flow and role-specific access overview; local browser mode now uses authenticated accounts while media remains on laptop storage.
- [x] Added a one-command Windows local launcher for MongoDB, API and web, plus first-run/login instructions and portable handoff context.
- [x] Made first-admin registration discoverable, reduced the password minimum consistently to 8 characters, and routed each role to its own home page after authentication.
- [x] Added local-only recovery for an active admin who forgot their password; existing sessions are revoked and the new session opens the Admin panel.

## Remaining prototype/product work

- [ ] Verify browser camera/GPS capture and WebM processing on a physical supported phone/browser.
- [ ] Validate against real moving road footage and matching GPS track; test timestamp drift.
- [ ] Persist cross-survey defect identity; define one-to-one matching, route overlap and review conflict resolution.
- [ ] Add human-verified repair status and before/after workflow.
- [ ] Add authoritative road-network geometry and defensible road condition rollup; current polylines are GPS track segments colored by nearby candidate priority.
- [ ] Create labeled local evaluation set, measure precision/recall and condition breakdowns.
- [ ] Extend the isolated auth route matrix when new protected routes are added.
- [ ] Finish UI browser QA at 320/390/768/desktop widths and with keyboard-only navigation.
- [ ] Start Docker engine and build/load-test both containers; validate S3-compatible upload, authorized range playback and full vision flow with throwaway data.
- [ ] Provision Render/Atlas/R2 and complete hosted end-to-end acceptance; choose a paid inference host if free-tier memory is insufficient.
- [ ] Complete first-admin setup in the local browser, then create Reporter and Inspector test accounts from Workspace access and verify sign-in/navigation for all three roles.
- [ ] Add durable worker/retry and retention/delete controls.
- [ ] Run operator usability review.
- [x] Make a professional Git commit for the verified storage/deployment preparation phase.
