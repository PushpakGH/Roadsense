# RoadSense agent instructions

Read `docs/START_HERE.md`, `docs/CONTEXT_INDEX.md`, `docs/ai/STATE.md`, `docs/ai/HANDOFF.md`, `docs/ai/TASKS.md`, and `docs/CONTRACTS.md` before substantial changes. Inspect current code and `git status`, preserve existing work, then continue the next useful task. Update the portable context files after meaningful changes. Never put secrets in documentation.

RoadSense is an evidence-backed road inspection workspace. Keep claims honest: an observation is one frame detection; confidence is not severity; only call detections potholes when the selected model actually has that class; never imply model evaluation without labeled data. Keep unauthenticated demos bound to localhost. Do not commit `.env`, uploaded media, database files, model weights, or runtime outputs.
