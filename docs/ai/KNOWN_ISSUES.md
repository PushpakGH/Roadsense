# Known limits

- The model detects potholes only, not cracks. Local labeled accuracy, precision and recall have not been measured.
- Visual priority is bbox area, not physical severity. GPS is the camera position approximation.
- Cross-survey comparison is transient and read-only, matching GPS candidate positions within 25 m. It is not a persistent defect identity or repair confirmation. Map segments are colored by nearby candidate visual priority only; neutral segments are not verified road condition. The map is not an authoritative road-network condition rollup.
- Browser camera recording uses local MediaRecorder WebM, is limited to 30 seconds and requires a supported browser/device. Phone camera + location behavior has not been verified on a physical phone. GPS can be unavailable or sparse.
- API jobs run in process and can be interrupted by restart; there is no BullMQ/Redis durability, retry, or cancellation model.
- No authentication, authorization, multi-tenant isolation, secure production media storage, deletion/retention management, external deployment or production network hardening. Services bind to loopback.
- The per-survey report summarizes saved data, but in-process job metadata can undercount partial/failed frame attempts. Reports do not establish accuracy metrics and have no workspace isolation until auth is implemented.
- Real drive footage and GPS alignment must be validated before operational use. Smoke fixtures repeat a still image and do not represent road drives.
- User testing with municipal operators remains outstanding.
