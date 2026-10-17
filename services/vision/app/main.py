import os
import secrets
import shutil
from pathlib import Path
from fastapi import Depends, FastAPI, Header, HTTPException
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
REMOTE_STORAGE = os.getenv("STORAGE_PROVIDER", "local").lower() == "s3"
S3_BUCKET = os.getenv("S3_BUCKET")
S3_CLIENT = None
if REMOTE_STORAGE:
    import boto3
    from botocore.config import Config
    endpoint = os.getenv("S3_ENDPOINT")
    if not endpoint or not S3_BUCKET or not os.getenv("S3_ACCESS_KEY_ID") or not os.getenv("S3_SECRET_ACCESS_KEY"):
        raise RuntimeError("S3 storage requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.")
    S3_CLIENT = boto3.client("s3", endpoint_url=endpoint, region_name=os.getenv("S3_REGION", "auto"),
        aws_access_key_id=os.getenv("S3_ACCESS_KEY_ID"), aws_secret_access_key=os.getenv("S3_SECRET_ACCESS_KEY"),
        config=Config(s3={"addressing_style": "path"}))
VISION_TOKEN = os.getenv("VISION_API_TOKEN")
if os.getenv("NODE_ENV") == "production" and not VISION_TOKEN:
    raise RuntimeError("VISION_API_TOKEN is required in production.")

def require_internal_token(authorization: str | None = Header(default=None)):
    if VISION_TOKEN and not secrets.compare_digest(authorization or "", f"Bearer {VISION_TOKEN}"):
        raise HTTPException(401, "Not authorized")
    if os.getenv("NODE_ENV") == "production" and not VISION_TOKEN:
        raise HTTPException(503, "Vision authentication is not configured")

def local_media_path(storage_key: str) -> Path:
    key = str(storage_key or "")
    if not key or key.startswith("/") or "\\" in key or any(part in ("", ".", "..") for part in key.split("/")):
        raise HTTPException(400, "Invalid media key")
    target = (STORAGE / "uploads" / Path(key).name).resolve()
    if not target.is_relative_to((STORAGE / "uploads").resolve()):
        raise HTTPException(400, "Invalid media key")
    if REMOTE_STORAGE:
        target.parent.mkdir(parents=True, exist_ok=True)
        try:
            S3_CLIENT.download_file(S3_BUCKET, key, str(target))
        except Exception as exc:
            if target.exists(): target.unlink()
            raise HTTPException(404, "Media not found") from exc
    if not target.is_file():
        raise HTTPException(404, "Media not found")
    return target

def store_evidence(key: str, file_path: str):
    if REMOTE_STORAGE:
        S3_CLIENT.upload_file(file_path, S3_BUCKET, key, ExtraArgs={"ContentType": "image/jpeg"})

def remove_evidence(key: str):
    if REMOTE_STORAGE:
        S3_CLIENT.delete_object(Bucket=S3_BUCKET, Key=key)

class VideoRequest(BaseModel):
    job_id: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    storage_key: str = Field(min_length=1, max_length=120)
    confidence: float = Field(default=0.35, ge=0.01, le=0.99)

@app.get("/health")
def health():
    from .detector import MODEL_PATH
    return {"ok": True, "modelReady": MODEL_PATH.is_file()}

@app.post("/detect", dependencies=[Depends(require_internal_token)])
def run_detection(body: DetectionRequest):
    target = local_media_path(body.storage_key)
    try:
        return detect(str(target), body.confidence)
    except Exception as exc:
        raise HTTPException(503, str(exc)) from exc
    finally:
        if REMOTE_STORAGE: target.unlink(missing_ok=True)

@app.post("/process-video", dependencies=[Depends(require_internal_token)])
def process_video(body: VideoRequest):
    target = local_media_path(body.storage_key)
    output_dir = (EVIDENCE / body.job_id).resolve()
    if not output_dir.is_relative_to(EVIDENCE):
        raise HTTPException(400, "Invalid job id")
    output_dir.mkdir(parents=True, exist_ok=True)
    uploaded_evidence = []
    try:
        frames = sample_frames(str(target), str(output_dir), frames_per_second=2.0, max_duration=30)
        results = []
        for idx, frame in enumerate(frames):
            result = detect(frame["path"], body.confidence)
            result.update(frameIndex=idx, timestampSec=frame["timestampSec"], evidenceStorageKey=f"{body.job_id}/{Path(frame['path']).name}")
            if REMOTE_STORAGE:
                store_evidence(result["evidenceStorageKey"], frame["path"])
                uploaded_evidence.append(result["evidenceStorageKey"])
            results.append(result)
        return {"frames": results}
    except Exception as exc:
        for key in uploaded_evidence:
            try:
                remove_evidence(key)
            except Exception:
                pass
        raise HTTPException(422, str(exc)) from exc
    finally:
        if REMOTE_STORAGE:
            target.unlink(missing_ok=True)
            shutil.rmtree(output_dir, ignore_errors=True)
