# RoadSense task tracker

## Completed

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

## Remaining prototype/product work

- [ ] Verify browser camera/GPS capture and WebM processing on a physical supported phone/browser.
- [ ] Validate against real moving road footage and matching GPS track; test timestamp drift.
- [ ] Persist cross-survey defect identity; define one-to-one matching, route overlap and review conflict resolution.
- [ ] Add human-verified repair status and before/after workflow.
- [ ] Add authoritative road-network geometry and defensible road condition rollup; current polylines are GPS track segments colored by nearby candidate priority.
- [ ] Create labeled local evaluation set, measure precision/recall and condition breakdowns.
- [ ] Complete auth flow verification against isolated workspace fixtures and review all route authorization boundaries.
- [ ] Finish UI browser QA at 320/390/768/desktop widths and with keyboard-only navigation.
- [ ] Add durable worker/retry, private production storage and retention controls.
- [ ] Run operator usability review.
- [ ] Make a professional Git commit for this auth/UI phase.
