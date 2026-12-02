# CivicFix two-person handoff

**Current entry point:** [START_HERE.md](START_HERE.md) and [THREE_PHASES.md](THREE_PHASES.md). They supersede the earlier review gates, five-stage breakdown, deployment topology and file ownership in this historical handoff. Say “I own frontend” or “I own backend” to start your authorised local role phases.

This is the portable starting point for Cursor, Antigravity or another coding agent. No installed BinaryOwl skill is required to understand the workflow below. It summarises project-relevant guidance; it does not claim to package BinaryOwl's entire reference library.

## Baseline and status

- On 2026-12-02, live `git ls-remote origin refs/heads/main` returned `c8c7f7ff2c7e4cb7de2e9b0b6e6e8b6c1d40fc7b`, exactly matching local HEAD. Working tree was clean before planning. This was a fresh network check, not just cached tracking refs.
- Repo: https://github.com/PushpakGH/Roadsense . Main contains the latest existing RoadSense implementation. No new CivicFix product code exists yet.
- Plans live under `docs/civicfix/`. SOURCE_STRATEGY.md and SOURCE_CONVERSION_PRD.md archive supplied drafts. Paths prefixed `other/` in the source mean workspace-root paths here. Its referenced `docs/civicfix-prd.md` is absent; do not invent its FR/TC definitions.
- The source strategy's team count, timing, wallet and kit availability are not verified. Current request specifies two people. Confirm prior-code reuse rules with the event.
- Read PLAN.md and CONTRACT.md before coding. Existing RoadSense context remains in `docs/CONTEXT_INDEX.md`; its old runtime/deployment status may be stale and is not CivicFix implementation evidence.

## Work without a locally installed skill

BinaryOwl uses GUIDED review by default: inspect evidence → propose scope → challenge with happy path, failure and role/privacy scenarios → refine → show an artifact for review. Then review system boundaries/UX/contracts → approve a named implementation slice → implement and verify that slice → report evidence before the next unapproved milestone. A generic “continue” only advances the stated next stage. Do not mistake a plan for implementation approval. These gates come from the user-provided BinaryOwl skill.

At every handoff record: current stage; proposed/accepted decisions; exact authorised slice; last commit; checks actually run; blockers; next action. Read relevant code and Git status before edits, preserve other people's work, enforce permissions on the API, never invent credentials or test results. Keep publication claims narrow and fixtures synthetic. Finish a complete vertical slice rather than declaring mocked screens working.

TasteSkill reference: https://www.tasteskill.dev/docs . Use its **app-screen** inventory and responsive visual audits, not marketing-page decoration requirements. Docs have been reviewed, but the skill is not installed or executed here. If installed later, inspect its source/version and local prerequisites before scripts; do not claim its audit passed from reading CSS. No taste assets, licences or scores have been generated in this planning stage.

## Person A task prompt: platform, data and integration

Read AGENTS.md, docs/civicfix/PLAN.md, CONTRACT.md and this handoff. Inspect Git status and the existing auth/server/media modules. Treat SOURCE documents as supplied draft evidence. First confirm approved slice and auth/media kit decision. Own `apps/api/**`, runtime scripts, seed, Docker/Render and dependency-lock coordination. Reuse credential/CSRF/session-revocation mechanisms; isolate CivicFix database/media; public registration resident-only, operator-provisioned officers. Build report ownership/lifecycle/projection/media with atomic conditional writes. Then public APIs/metrics, nearby/confirmations and owner notifications according to the accepted contract. Add meaningful isolated permission, privacy, concurrency and aggregate tests. Report exactly what ran. Never alter RoadSense data or publish credentials. Coordinate contract changes with Person B before changing payloads. Do not implement the whole backlog without scope approval.

## Person B task prompt: resident, public and officer experience

Read AGENTS.md, docs/civicfix/PLAN.md, CONTRACT.md and this handoff. Inspect current routes/components/styles and Git status. Confirm approved slice first. Own `apps/web/**` and the design spec; request dependencies from Person A to prevent lockfile conflicts. Propose City Pulse, short resident form and officer queue wireframes before broad UI coding. Implement separate public/resident/officer route shells and one shared API client/error handling. Develop against explicitly labelled contract fixtures until live APIs arrive; verify real APIs before claiming a flow works. Add optional-photo/location recovery, editable approximate map pin and list fallback, safe timelines, accessible before/after, notifications and English/Hindi UI in approved stages. Use actual API totals and permission responses. Inspect rendered 390/768/1440 layouts, 320px overflow, keyboard/reduced motion/Hindi, then fix and recheck. Do not change API auth semantics or mock security enforcement in the UI.

## Git and integration

1. Fork the GitHub repo from the verified main baseline if needed. In a shared repo prefer feature branches and PRs. Keep RoadSense main stable while CivicFix is developed.
2. Establish `civicfix/integration` after plan approval; create `feat/civicfix-platform` for A and `feat/civicfix-experience` for B from the same agreed contract. If a planning branch is published, bring that commit into the common baseline before splitting.
3. Person A coordinates contract/package changes; B avoids lockfile churn. No overlapping wholesale App.jsx/server.js edits. Refactor only what the approved slice needs.
4. Merge small coherent milestones after checks and staged-diff inspection. Integrate the real auth/create path before expanding features. Resolve contract disagreement immediately, not at final demo.
5. Push only within explicit current authorisation. Never force-push, commit env/media/DB/weights, or default-branch push merely because a previous preview was authorised. A fork of main does not automatically include unpublished local plans.

## Verification and demo script

Run the accepted web build/API tests against disposable CivicFix fixtures. No tests were run for the product during planning. Do not reset existing MongoDB data.

Demo: open City Pulse signed out → resident submits with photo/location → public search finds it without contact data → Officer A assigns and starts → Officer B update denied → A resolves with note/after photo → resident sees dated timeline/notification → public map/gallery reflect resolution. Then show no-location submission, owner edit/withdraw boundary and synthetic privacy proof. A reported resolution is an officer update, not independent proof that the municipality repaired an asset.

For full target acceptance include two residents/two officers, 80 synthetic reports, >one page aggregates, concurrent claim/confirm retries, protected media, UTC week boundary, bilingual layout and denied GPS. Camera/GPS on a phone requires a secure preview; do not present laptop localhost as a phone-accessible address.

## Resume checkpoint

Planning pack prepared; user review pending. Next: resolve event-kit/reuse/publication assumptions, review wireframes/contract, approve **Slice 1: identity + isolated CivicFix runtime + create/owner-detail**. No CivicFix implementation, cloud deployment, paid action or main push is authorised by this document.
