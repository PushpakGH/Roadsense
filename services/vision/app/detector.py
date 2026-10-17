import os
import json
from pathlib import Path

MODEL_PATH = Path(os.getenv("MODEL_PATH", Path(__file__).parents[1] / "models" / "pothole.onnx"))
CLASS_MAP_PATH = Path(os.getenv("CLASS_MAP_PATH", Path(__file__).parents[1] / "models" / "class-map.json"))
PROJECT_ROOT = Path(__file__).parents[3]
os.environ.setdefault("YOLO_CONFIG_DIR", str(PROJECT_ROOT / "storage" / "runtime" / "ultralytics"))
os.environ.setdefault("MPLCONFIGDIR", str(PROJECT_ROOT / "storage" / "runtime" / "matplotlib"))
Path(os.environ["YOLO_CONFIG_DIR"]).mkdir(parents=True, exist_ok=True)
Path(os.environ["MPLCONFIGDIR"]).mkdir(parents=True, exist_ok=True)
_model = None

def get_model():
    global _model
    if _model is None:
        if not MODEL_PATH.is_file():
            raise RuntimeError(f"Model weights missing: {MODEL_PATH}. See services/vision/models/README.md")
        from ultralytics import YOLO
        _model = YOLO(str(MODEL_PATH), task="detect")
        manifest = json.loads(CLASS_MAP_PATH.read_text(encoding="utf-8"))
        class_names = manifest.get("classes", [])
        if len(_model.names) != len(class_names) or not any(name.lower() == "pothole" for name in class_names):
            model_names = _model.names
            _model = None
            raise RuntimeError(f"Model class count does not match reviewed class map {CLASS_MAP_PATH}: model={model_names}, map={class_names}")
        _model._roadsense_class_names = class_names
    return _model

def detect(image_path: str, confidence: float = 0.35):
    model = get_model()
    results = model.predict(source=image_path, conf=confidence, imgsz=640, device="cpu", verbose=False)
    if not results:
        return {"width": 0, "height": 0, "detections": [], "modelVersion": Path(model.ckpt_path).name}
    result = results[0]
    width, height = result.orig_shape[1], result.orig_shape[0]
    detections = []
    for idx, box in enumerate(result.boxes):
        x1, y1, x2, y2 = [float(x) for x in box.xyxy[0].tolist()]
        cls = int(box.cls[0])
        detections.append({"detectionIndex": idx, "className": model._roadsense_class_names[cls], "confidence": float(box.conf[0]),
          "bbox": [max(0,x1/width), max(0,y1/height), min(1,x2/width), min(1,y2/height)],
          "pixelBbox": [x1,y1,x2,y2], "width": width, "height": height})
    return {"width": width, "height": height, "detections": detections, "modelVersion": Path(model.ckpt_path).name}
