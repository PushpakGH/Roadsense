# CivicFix: choose your responsibility and start

Current instruction, 2026-12-02: deliver CivicFix in **three phases for backend and three matching phases for frontend**, using MERN, JWT/RBAC, Leaflet, Cloudinary and Vercel. This file and THREE_PHASES.md supersede earlier planning-stage scope/gate/ownership text where they conflict. Product safeguards in PLAN.md and CONTRACT.md still apply. Source drafts remain historical context.

Tell your agent either:

> I own backend. Read AGENTS.md and docs/civicfix/START_HERE.md. Execute my three phases in order, following the shared contract and file ownership. Commit verified milestones and update only my progress file. Start now.

> I own frontend. Read AGENTS.md and docs/civicfix/START_HERE.md. Execute my three phases in order, following the shared contract and file ownership. Commit verified milestones and update only my progress file. Start now.

The role statement authorises that person's local implementation within these documented phases, including design/refinement/checks. Do not repeatedly ask for general plan approval. Explain routine decisions, record evidence, and keep working. Stop dependent work for genuinely missing credentials, disputed contract changes, paid actions or unsafe/destructive operations; continue independent work. This does not authorise another developer's files, main pushes or deployment/account creation. A deadline does not make unverified behavior complete.

## Get the shared baseline

Planning branch: `docs/civicfix-plan` in https://github.com/PushpakGH/Roadsense . A default fork may copy only main, which does not contain this handoff. Either fork with **Copy the main branch only unchecked**, or fetch the planning branch from the original repo explicitly:

```sh
git clone https://github.com/YOUR_USERNAME/Roadsense.git
cd Roadsense
git remote add upstream https://github.com/PushpakGH/Roadsense.git
git fetch upstream docs/civicfix-plan
git switch -c feat/civicfix-backend upstream/docs/civicfix-plan
# Frontend person uses feat/civicfix-frontend instead of feat/civicfix-backend.
```

If `upstream` already exists, inspect it and reuse it rather than replacing it. Use separate clones/worktrees; do not switch branches in a checkout another agent is editing. Preserve uncommitted work. The commands assume a fresh clean clone.

## Read order and precedence

1. Root AGENTS.md, this file, THREE_PHASES.md and CONTRACT.md.
2. PLAN.md for research, user journeys, design direction and privacy assumptions.
3. BACKEND_PROGRESS.md or FRONTEND_PROGRESS.md for your current checkpoint.
4. Relevant actual RoadSense code; do not treat its old STATE.md as CivicFix completion evidence.

Scope order: latest human request → this start guide/THREE_PHASES → contract → original plan → archived drafts. No full BinaryOwl installation is necessary: inspect, draft, challenge using happy/failure/privacy scenarios, refine, implement authorised phase, verify and record evidence. TasteSkill app-screen guidance informs frontend design and real browser audits; do not claim installation or audit results unless actually run.

## Avoiding conflicting edits

| Owner | Writable paths |
| --- | --- |
| Backend | `apps/api/**`, root `scripts/**`, root `package.json`, root `package-lock.json`, root `.gitignore`, root `.dockerignore`, `render.yaml`, backend deployment configuration, `docs/civicfix/BACKEND_PROGRESS.md` |
| Frontend | `apps/web/**` including its package manifest and Vite configuration, `vercel.json` at repo root, `docs/civicfix/FRONTEND_PROGRESS.md` |
| Frozen shared baseline | `AGENTS.md`, `README.md`, `docs/civicfix/START_HERE.md`, `THREE_PHASES.md`, `PLAN.md`, `CONTRACT.md`, TEAM_HANDOFF.md and source documents |

Do not edit another owner's paths. Backend coordinates a deliberate shared-contract revision only after both agree; do not independently implement conflicting payloads. Record requests/blockers in your own progress file. Backend is the integration owner, using one small reviewed PR per role/phase into the chosen integration branch. Person B's UI changes do not modify server.js; Person A's API changes do not rewrite App.jsx or CSS.

**Dependency protocol:** frontend may change `apps/web/package.json` but never the root lockfile. Record added packages with version ranges in FRONTEND_PROGRESS.md. Backend integrates the manifest first, then runs `npm install` once to regenerate/commit the root lockfile. Frontend may install for local work, but must not stage root lock changes or discard pre-existing changes. Independent local installs do not authorise editing another person's tracked files.

**API protocol:** use `/api`, categories/statuses/errors/DTOs from CONTRACT.md. Backend publishes concrete sample response fixtures under `apps/api/contracts/`; frontend keeps labelled local mocks under `apps/web/src/mocks/` matching that contract. At each phase, switch to the real API and record which flows passed. Missing API is a pending integration, not permission to redefine it. Version checks, auth and ownership always live on the server.

**Progress protocol:** update your own progress file with completed items, exact check results, dependency requests, contract questions, current commit and next step. The other person reads it after fetching/merging their branch; files are not a live cross-fork messaging system. Exchange PR/branch links at phase boundaries.

These boundaries reduce merge conflicts; they cannot guarantee zero conflicts. Unexpected overlap requires coordination rather than overwriting work. Keep one stable baseline, no force pushes, no secrets/media/database/weights in Git, and no default-branch push without explicit authorisation.
