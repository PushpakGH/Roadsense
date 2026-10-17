"""Create a tiny repeat-frame MP4 for pipeline plumbing checks (not driving footage)."""
from pathlib import Path
import cv2

root = Path(__file__).resolve().parents[1]
source = cv2.imread(str(root / "fixtures" / "road-sample-2.jpg"))
if source is None:
    raise SystemExit("CC0 sample image missing")
output = root / "fixtures" / "smoke-clip.mp4"
height, width = source.shape[:2]
writer = cv2.VideoWriter(str(output), cv2.VideoWriter_fourcc(*"mp4v"), 2, (width, height))
if not writer.isOpened():
    raise SystemExit("OpenCV could not create an MP4 writer")
try:
    for _ in range(4):
        writer.write(source)
finally:
    writer.release()
print(output)
