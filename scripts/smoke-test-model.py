#!/usr/bin/env python3
"""Run actual pothole inference and save annotated image plus normalized JSON."""
import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("image", type=Path, help="Local road image")
    parser.add_argument("--model", type=Path, default=Path(os.getenv("MODEL_PATH", "services/vision/models/pothole.onnx")))
    parser.add_argument("--class-map", type=Path, default=Path("services/vision/models/class-map.json"))
    parser.add_argument("--out", type=Path, default=Path("artifacts"))
    parser.add_argument("--confidence", type=float, default=0.35)
    args = parser.parse_args()
    if not args.model.is_file():
        parser.error(f"Model weights not found: {args.model}. Acquire reviewed pothole weights; see services/vision/models/README.md")
    if not args.image.is_file():
        parser.error(f"Image not found: {args.image}")
    project_root = Path(__file__).resolve().parents[1]
    os.environ.setdefault("YOLO_CONFIG_DIR", str(project_root / "storage" / "runtime" / "ultralytics"))
    os.environ.setdefault("MPLCONFIGDIR", str(project_root / "storage" / "runtime" / "matplotlib"))
    Path(os.environ["YOLO_CONFIG_DIR"]).mkdir(parents=True, exist_ok=True)
    Path(os.environ["MPLCONFIGDIR"]).mkdir(parents=True, exist_ok=True)
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        parser.error(f"Ultralytics is not installed: {exc}. Install services/vision/requirements.txt")
    args.out.mkdir(parents=True, exist_ok=True)
    if not args.class_map.is_file():
        parser.error(f"Reviewed class map not found: {args.class_map}")
    class_manifest = json.loads(args.class_map.read_text(encoding="utf-8"))
    class_names = class_manifest.get("classes", [])
    model = YOLO(str(args.model), task="detect")
    names = model.names
    if len(names) != len(class_names) or not any(str(name).lower() == "pothole" for name in class_names):
        parser.error(f"Model class count does not match reviewed class map; model.names={names}, map={class_names}")
    results = model.predict(source=str(args.image), conf=args.confidence, imgsz=640, device="cpu", verbose=False)
    if not results:
        parser.error("Model returned no result for the input image")
    result = results[0]
    h, w = result.orig_shape
    detections = []
    for idx, box in enumerate(result.boxes):
        x1, y1, x2, y2 = map(float, box.xyxy[0].tolist())
        cls = int(box.cls[0])
        detections.append({"detectionIndex": idx, "className": class_names[cls], "confidence": float(box.conf[0]),
          "bbox": [max(0,x1/w), max(0,y1/h), min(1,x2/w), min(1,y2/h)], "pixelBbox": [x1,y1,x2,y2], "imageWidth": w, "imageHeight": h})
    annotated = args.out / f"{args.image.stem}-annotated.jpg"
    result.save(filename=str(annotated))
    checksum = hashlib.sha256(args.model.read_bytes()).hexdigest()
    payload = {"sourceImage": str(args.image), "modelPath": str(args.model), "modelSha256": checksum, "modelNames": names,
      "modelVersion": args.model.name, "imageWidth": w, "imageHeight": h, "confidenceThreshold": args.confidence,
      "detections": detections, "annotatedImage": str(annotated)}
    target = args.out / f"{args.image.stem}-detections.json"
    target.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps({"detections":len(detections),"annotatedImage":str(annotated),"json":str(target),"sha256":checksum}))

if __name__ == "__main__":
    try: main()
    except Exception as exc:
        print(f"Inference failed: {exc}", file=sys.stderr)
        sys.exit(1)
