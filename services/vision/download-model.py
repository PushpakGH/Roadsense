"""Fetch and verify the exact ONNX artifact documented by docs/MODEL_CARD.md."""
import hashlib
import json
import urllib.request
from pathlib import Path

REVISION = "da7747eea7abb4319a0f55961f31809a16c1b10a"
EXPECTED_SHA256 = "91dd7de7a110c61314ea19a958fcc85c7b3461cc6d60d87fefc08b41ac6e32c5"
URL = f"https://huggingface.co/peterhdd/pothole-detection-yolov8/resolve/{REVISION}/pothole.onnx"
DEST = Path(__file__).parent / "models" / "pothole.onnx"

DEST.parent.mkdir(parents=True, exist_ok=True)
if not DEST.is_file() or hashlib.sha256(DEST.read_bytes()).hexdigest() != EXPECTED_SHA256:
    temporary = DEST.with_suffix(".onnx.download")
    request = urllib.request.Request(URL, headers={"User-Agent": "RoadSense/0.1 model bootstrap"})
    with urllib.request.urlopen(request, timeout=120) as response, temporary.open("wb") as output:
        while chunk := response.read(1024 * 1024):
            output.write(chunk)
    actual = hashlib.sha256(temporary.read_bytes()).hexdigest()
    if actual != EXPECTED_SHA256:
        temporary.unlink(missing_ok=True)
        raise SystemExit(f"Model checksum mismatch: expected {EXPECTED_SHA256}, got {actual}")
    temporary.replace(DEST)

class_map = DEST.parent / "class-map.json"
if not class_map.is_file():
    raise SystemExit(f"Required class map is missing: {class_map}")
print(json.dumps({"model": str(DEST), "sha256": EXPECTED_SHA256, "revision": REVISION}))
