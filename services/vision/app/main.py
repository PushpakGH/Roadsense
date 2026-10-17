import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from .video import sample_frames
from .schemas import DetectionRequest
from .detector import detect

app = FastAPI(title="RoadSense Vision", version="0.1.0")
STORAGE = Path(os.getenv("STORAGE_DIR", Path(__file__).parents[3] / "storage")).resolve()
FRAMES = (STORAGE / "frames").resolve()
EVIDENCE = (STORAGE / "evidence").resolve()
FRAMES.mkdir(parents=True, exist_ok=True)
EVIDENCE.mkdir(parents=True, exist_ok=True)

class VideoRequest(BaseModel):
    job_id: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    storage_key: str = Field(min_length=1, max_length=120)
    confidence: float = Field(default=0.35, ge=0.01, le=0.99)

@app.get("/health")
def health():
    from .detector import MODEL_PATH
    return {"ok": True, "modelReady": MODEL_PATH.is_file(), "modelPath": str(MODEL_PATH)}

@app.post("/detect")
def run_detection(body: DetectionRequest):
    target = (STORAGE / "uploads" / Path(body.storage_key).name).resolve()
    if not target.is_relative_to((STORAGE / "uploads").resolve()):
        raise HTTPException(400, "Invalid storage key")
    if not target.is_file():
        raise HTTPException(404, "Media not found")
    try:
        result = detect(str(target), body.confidence)
        result["evidencePath"] = str(target)
        return result
    except Exception as exc:
        raise HTTPException(503, str(exc)) from exc

@app.post("/process-video")
def process_video(body: VideoRequest):
    target = (STORAGE / "uploads" / Path(body.storage_key).name).resolve()
    if not target.is_relative_to((STORAGE / "uploads").resolve()) or not target.is_file():
        raise HTTPException(404, "Video not found")
    output_dir = (EVIDENCE / body.job_id).resolve()
    if not output_dir.is_relative_to(EVIDENCE):
        raise HTTPException(400, "Invalid job id")
    output_dir.mkdir(parents=True, exist_ok=True)
    try:
        frames = sample_frames(str(target), str(output_dir), frames_per_second=2.0, max_duration=30)
        results = []
        for idx, frame in enumerate(frames):
            result = detect(frame["path"], body.confidence)
            result.update(frameIndex=idx, timestampSec=frame["timestampSec"], evidenceStorageKey=f"{body.job_id}/{Path(frame['path']).name}")
            results.append(result)
        return {"frames": results}
    except Exception as exc:
        raise HTTPException(422, str(exc)) from exc
