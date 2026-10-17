# RoadSense model and evaluation record

## Detector

- Source: [peterhdd/pothole-detection-yolov8](https://huggingface.co/peterhdd/pothole-detection-yolov8)
- Pinned repository revision: `da7747eea7abb4319a0f55961f31809a16c1b10a`
- Card description: YOLOv8s, one `pothole` class; card states Apache-2.0.
- Local model: `services/vision/models/pothole.onnx`, exported ONNX file, 44,746,345 bytes.
- SHA-256: `91dd7de7a110c61314ea19a958fcc85c7b3461cc6d60d87fefc08b41ac6e32c5`.
- Class map: `services/vision/models/class-map.json`; the ONNX graph exposes class index 0 numerically. Startup checks that the model has one class and maps that index to the model card's one documented `pothole` class.
- Inference runtime: ONNX Runtime CPU execution provider, loaded through Ultralytics. Locally installed versions at verification: Ultralytics 8.3.55, ONNX Runtime 1.24.2, OpenCV 5.0.0, FastAPI 0.115.6.
- The source model and training data provenance should be reviewed before redistribution or commercial deployment. See the source card for license and dataset claims.

## Smoke check (not an evaluation)

Ran `scripts/smoke-test-model.py` using `fixtures/road-sample-2.jpg`. The actual ONNX detector returned **2 detections** and wrote an annotated preview plus JSON under ignored `artifacts/`. Other three downloaded CC0 pothole dataset images returned 0 each in the prior smoke run. These four samples are not a representative or independently labeled test set. They do not establish precision, recall, or local-road performance. Confidence values are not physical severity measurements.

## Limits and deployment notes

The detector identifies potholes only; it does not identify cracks. Transfer to local road surfaces, weather, camera angles, motion blur, and lighting has not been established. Bounding-box area is only a visual prioritization heuristic. The service is a local prototype bound to loopback; do not expose it publicly without authentication, upload isolation, and production job/storage controls.
