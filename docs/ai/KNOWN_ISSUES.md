# Known limits

- The model detects potholes only, not cracks. Local labeled accuracy, precision and recall have not been measured.
- Visual priority is bbox area, not physical severity. GPS is the camera position approximation.
- Cross-survey comparison is transient and read-only, matching GPS candidate positions within 25 m. It is not a persistent defect identity or repair confirmation. Map segments are colored by nearby candidate visual priority only; neutral segments are not verified road condition. The map is not an authoritative road-network condition rollup.
- Browser camera recording uses local MediaRecorder WebM, is limited to 30 seconds and requires a supported browser/device. Phone camera + location behavior has not been verified on a physical phone. GPS can be unavailable or sparse.
- API jobs run in process and can be interrupted by restart; there is no BullMQ/Redis durability, retry, or cancellation model.
- Authentication implements Reporter, Inspector and Admin roles, one-workspace scoping, scrypt credentials, revocable sessions, CSRF/origin checks, bounded process-local login throttling and media/evidence access checks when `AUTH_ENABLED=true`. The isolated route matrix passes. A first-admin account is never seeded; local development has a one-time loopback setup screen or hidden-password CLI. Role pages still need a manual browser sign-in pass after the user creates test accounts.
- S3-compatible private media support and Render/Atlas/R2 deployment files are present, but R2 integration and public deployment are not verified. The workspace has no Git remote or provider credentials. Login throttle state is process-local and needs a shared store before multi-instance deployment.
- Deletion/retention management, durable jobs/retries, full production operations hardening remain incomplete. Free hosting is proposed only for a demo and vision memory fit is unknown.
- The per-survey report summarizes saved data, but in-process job metadata can undercount partial/failed frame attempts. Reports do not establish accuracy metrics.
- Real drive footage and GPS alignment must be validated before operational use. Smoke fixtures repeat a still image and do not represent road drives.
- User testing with municipal operators remains outstanding.
