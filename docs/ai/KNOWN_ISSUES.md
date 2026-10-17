# Known limits

- The model detects potholes only, not cracks. Local labeled accuracy, precision and recall have not been measured.
- Visual priority is bbox area, not physical severity. GPS is the camera position approximation.
- Cross-survey comparison is transient and read-only, matching GPS candidate positions within 25 m. It is not a persistent defect identity or repair confirmation. Map segments are colored by nearby candidate visual priority only; neutral segments are not verified road condition. The map is not an authoritative road-network condition rollup.
- Browser camera recording uses local MediaRecorder WebM, is limited to 30 seconds and requires a supported browser/device. Phone camera + location behavior has not been verified on a physical phone. GPS can be unavailable or sparse.
- API jobs run in process and can be interrupted by restart; there is no BullMQ/Redis durability, retry, or cancellation model.
- Optional authentication implements Reporter, Inspector and Admin roles, one-workspace scoping, session security and media/evidence access checks when `AUTH_ENABLED=true`. Local development may disable auth only while bound to loopback. Route isolation still needs fixture-backed integration verification.
- Production object storage, deletion/retention management, durable jobs/retries, external deployment and production operations hardening remain incomplete. Free hosting is proposed only for a demo.
- The per-survey report summarizes saved data, but in-process job metadata can undercount partial/failed frame attempts. Reports do not establish accuracy metrics.
- Real drive footage and GPS alignment must be validated before operational use. Smoke fixtures repeat a still image and do not represent road drives.
- User testing with municipal operators remains outstanding.
