# Portable context map

Second hackathon: the proposed CivicFix conversion is documented in [civicfix/PLAN.md](civicfix/PLAN.md), with a shared [contract](civicfix/CONTRACT.md) and [two-person handoff](civicfix/TEAM_HANDOFF.md). For current three-phase execution and role ownership start at [civicfix/START_HERE.md](civicfix/START_HERE.md); the runtime below remains RoadSense until implemented. Supplied drafts are archived alongside the plan.

Use this index to resume RoadSense work in Cursor, Antigravity, or another coding agent. Read only the focused context needed, then check the working tree and current app before editing.

- `AGENTS.md`: mandatory working rules and model-claim boundaries.
- `docs/START_HERE.md`: short resume sequence.
- `docs/PRODUCT.md`: user, workflow, product scope and boundaries.
- `docs/ARCHITECTURE.md`: service/data-flow topology.
- `docs/CONTRACTS.md`: domain/API semantics and geospatial rules.
- `docs/DESIGN_SYSTEM.md`: UI intent and interaction rules.
- `docs/COMPONENT_LIBRARY_REVIEW.md`: supplied component catalog disposition.
- `docs/MODEL_CARD.md`: model identity, runtime and evaluation caveats.
- `docs/ai/STATE.md`: current implementation and runtime status.
- `docs/ai/HANDOFF.md`: next continuation steps.
- `docs/ai/TASKS.md`: feature tracker.
- `docs/ai/KNOWN_ISSUES.md`: remaining limits and risks.
- `docs/ai/DECISIONS.md`: durable technical choices.
- `docs/ai/ACTION_LOG.md`: chronological work notes.
- `docs/ai/TEST_STATUS.md`: checks actually run and their outcomes.
- `docs/DEPLOYMENT.md`: Render/Atlas/R2 demo deployment prerequisites, steps and free-tier caveats.
- `render.yaml`, `apps/api/Dockerfile`, `services/vision/Dockerfile`: container deployment configuration; container builds still need a running Docker engine.
- `prompts/resume.md`: compact continuation prompt.

Always keep model evaluation, privacy boundaries, supported media, and remaining product scope explicit in handoff notes. Do not place `.env`, media uploads, database files or model weights into Git.
