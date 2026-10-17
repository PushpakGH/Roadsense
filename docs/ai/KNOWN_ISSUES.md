# Known limits

- The model detects potholes only, not cracks. Local labeled accuracy, precision and recall have not been measured.
- Visual priority is bbox area, not physical severity. GPS is the camera position approximation.
- Cross-survey comparison is transient and read-only, matching GPS candidate positions within 25 m. It is not a persistent defect identity or repair confirmation. Map markers are candidates, not verified road-segment condition.
- Browser camera recording uses local MediaRecorder WebM, is limited to 30 seconds and requires a supported browser/device. Phone camera + location behavior has not been verified on a physical phone. GPS can be unavailable or sparse.
- API jobs run in process and can be interrupted by restart; there is no BullMQ/Redis durability, retry, or cancellation model.
- No authentication, authorization, multi-tenant isolation, secure production media storage, deletion/retention management, external deployment or production network hardening. Services bind to loopback.
- Real drive footage and GPS alignment must be validated before operational use. Smoke fixtures repeat a still image and do not represent road drives.
- User testing with municipal operators remains outstanding.
