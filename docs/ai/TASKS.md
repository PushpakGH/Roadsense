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
- [x] `npm run build` and API syntax check passed after current changes.
- [x] Git repository initialized (initial commit still pending workspace `.git` write permission).

## Remaining prototype/product work

- [ ] Verify browser camera/GPS capture and WebM processing on a physical supported phone/browser.
- [ ] Validate against real moving road footage and matching GPS track; test timestamp drift.
- [ ] Persist cross-survey defect identity; define one-to-one matching, route overlap and review conflict resolution.
- [ ] Add human-verified repair status and before/after workflow.
- [ ] Add authoritative road-network geometry and defensible road condition rollup; current polylines are GPS track segments colored by nearby candidate priority.
- [ ] Create labeled local evaluation set, measure precision/recall and condition breakdowns.
- [ ] Replace in-process jobs with durable worker/retry and production storage; add auth/roles, tenant isolation and retention controls.
- [ ] Run operator usability review.
- [ ] Make professional Git commits after obtaining write access to `.git`.