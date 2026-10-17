# Product brief

## User and problem

Road-maintenance officers need a faster way to discover and triage road damage. Complaint-only reporting is late; manual surveys take time. RoadSense organizes volunteer or municipal drive media into evidence-backed candidate issues.

## Current workflow

1. Save a survey by uploading road imagery/video or recording up to 30 seconds from a phone browser.
2. Optionally attach a video-relative GPS CSV or opt into GPS capture with phone recording.
3. Process sampled frames with the local pothole detector.
4. Review each grouped candidate with evidence and timestamp; save a human decision and note.
5. Filter/map GPS-located candidates on surveyed route segments, export a CSV, and compare two passes by proximity.
6. Use activity reports to understand saved survey/review volume.

## Product boundaries

- The model is pothole-only. Cracks are unsupported.
- Confidence is model confidence, not severity. Visual priority is normalized bounding-box area.
- GPS is the camera location approximation. Camera angle/offset are not corrected.
- A repeated pass currently receives a read-only proximity comparison, not a permanent shared defect identity.
- A candidate absent from a later pass is not automatically marked repaired.
- Accuracy is not measured without a representative, labeled local dataset.