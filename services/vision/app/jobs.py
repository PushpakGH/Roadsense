from threading import Lock
_lock = Lock()
_jobs = {}

def create(job_id: str):
    with _lock:
        if any(job.get("status") == "running" for job in _jobs.values()):
            raise RuntimeError("Another inference job is already running")
        _jobs[job_id] = {"id": job_id, "status": "queued", "processedFrames": 0, "sampledFrames": 0}
        return _jobs[job_id]

def get(job_id: str):
    return _jobs.get(job_id)
