import cv2

def sample_frames(video_path: str, output_dir: str, frames_per_second: float = 2.0, max_duration: int = 30):
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError("Video could not be decoded")
    fps = cap.get(cv2.CAP_PROP_FPS) or 0
    count = cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0
    duration = count / fps if fps else 0
    if duration > max_duration:
        cap.release()
        raise ValueError(f"Video duration {duration:.1f}s exceeds {max_duration}s limit")
    interval = 1 / frames_per_second
    frames, timestamp = [], 0.0
    while timestamp <= duration:
        cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
        ok, frame = cap.read()
        if not ok:
            break
        output = f"{output_dir}/frame-{len(frames):04d}.jpg"
        if not cv2.imwrite(output, frame):
            raise RuntimeError("Could not save sampled video frame")
        frames.append({"timestampSec": timestamp, "path": output})
        timestamp += interval
    cap.release()
    return frames
