# RoadSense pothole detector

This workspace has the pinned ONNX model at `pothole.onnx` and its checked class map in `class-map.json`. See [`docs/MODEL_CARD.md`](../../../docs/MODEL_CARD.md) for source revision, checksum, actual smoke result, and limits. The 44.7 MB weights file is ignored by git; each developer machine must acquire it from the pinned Hugging Face revision and verify SHA-256 `91dd7de7a110c61314ea19a958fcc85c7b3461cc6d60d87fefc08b41ac6e32c5` before running inference.

The service defaults to this ONNX path. It fails closed if the model or class map is missing or the class count differs. Model is pothole-only; cracks and physical severity are out of scope for this model.
