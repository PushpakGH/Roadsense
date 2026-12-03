# RoadSense agent instructions

## Second hackathon: CivicFix responsibility routing

For CivicFix requests or a teammate saying “I own frontend” / “I own backend”, read `docs/civicfix/START_HERE.md`, `THREE_PHASES.md`, `CONTRACT.md` and that role's progress file first. The user requests three phases per role using MERN, JWT/RBAC, Leaflet, Cloudinary and Vercel. The responsibility statement authorises local implementation of that role's documented phases; start after inspection without repeating generic approval questions. Respect the file ownership/dependency protocol, retain research/design/refinement and meaningful checks, and update only your role's progress. Coordinate shared-contract changes; do not edit another owner's files or overwrite their work. This routing does not grant publishing, paid-resource, credential or destructive-action permissions. Existing RoadSense notes describe the baseline, not CivicFix completion.

Read `docs/START_HERE.md`, `docs/CONTEXT_INDEX.md`, `docs/ai/STATE.md`, `docs/ai/HANDOFF.md`, `docs/ai/TASKS.md`, and `docs/CONTRACTS.md` before substantial changes. Inspect current code and `git status`, preserve existing work, then continue the next useful task. Update the portable context files after meaningful changes. Never put secrets in documentation.

RoadSense is an evidence-backed road inspection workspace. Keep claims honest: an observation is one frame detection; confidence is not severity; only call detections potholes when the selected model actually has that class; never imply model evaluation without labeled data. Keep unauthenticated demos bound to localhost. Do not commit `.env`, uploaded media, database files, model weights, or runtime outputs.

## Browser verification preference

Use the installed **Brave** browser for CivicFix visual/interaction checks. Do not use Chrome Guest or rely on a minimized browser window. Launch a separate Brave task profile, show/maximize it, first inspect its real viewport, then check representative phone/tablet/desktop widths and restore the normal window. When restoring a minimized/fullscreen task window, restore it to normal before maximizing, clear viewport emulation and bring the task page to the foreground. Never measure a minimized page. Verify shared left/right content edges and overflow on every distinct route, including both roles and Hindi. This preference comes from the user's 2026-12-03 correction; preserve their existing browser windows/profile.
