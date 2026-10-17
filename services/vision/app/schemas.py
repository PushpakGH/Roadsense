from pydantic import BaseModel, Field

class DetectionRequest(BaseModel):
    storage_key: str = Field(min_length=1, max_length=120)
    confidence: float = Field(default=0.35, ge=0.01, le=0.99)

class JobRequest(BaseModel):
    job_id: str
    storage_key: str
    media_type: str
