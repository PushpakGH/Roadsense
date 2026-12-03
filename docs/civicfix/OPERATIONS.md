# CivicFix operator runbook

This repository runs a **multi-city community pilot**. It is not connected to a municipality and does not promise government response times. Visitors see screened reports, residents manage their own reports, and officers see the shared pilot queue. Assignee checks still apply to protected updates. Do not invent ward boundaries or official ownership.

## Runtime and release

Use Node.js 24 LTS. Run `npm ci`, frontend tests/build and the full CivicFix API suite before release. GitHub quality automation is configured, but local tests do not establish a passing remote CI run. Keep the exact submitted hostname and stable-alias routing in [CIVICFIX_DEPLOY.md](../../apps/api/CIVICFIX_DEPLOY.md). Use Brave in a separate, maximized task profile and restore the window after responsive checks; see AGENTS.md.

## Account access and email

Both roles have `/account` for current-password change and all-device signout. Credential versions invalidate old sessions even if a login was already in flight. Forgotten-password and verification flows use random, hashed, single-use expiring links. Links use URL fragments and are removed from the address after entry. No session/recovery token is exposed by a public endpoint.

Live email requires an operator's verified sender and provider key. No provider account or credentials were created in this task. Configure these server-only Preview variables when ready:

```dotenv
MAIL_PROVIDER=resend
RESEND_API_KEY=<private provider key>
MAIL_FROM=<verified sender email>
APP_PUBLIC_URL=https://civicfix-14ssiuwmu-binary-owl4.vercel.app
```

Keep `MAIL_PROVIDER=disabled` until all settings are valid. Empty optional settings are tolerated while disabled. With disabled delivery, pages tell users recovery is unavailable; they do not claim to send a message. A recovery request never confirms whether an email is registered. Provider errors are logged with a request ID and no recipient/token/key. Verification is optional in the pilot; it is proof of email access, not proof of a person's real identity.

## Publication review

The assigned officer (or any officer while Submitted/unassigned) can withhold/restore public visibility with a reason. The reason and audit event are officer-only. Owners see that the report is under review, can still view their evidence and can edit eligible Submitted reports. An edit does not clear the hold. Withholding also denies public photos, search, map pins, gallery and counters. Restoring recomputes the screened projection and cannot override withdrawal. The repair status does not change.

Before a wider public launch, publish a genuine project-owner contact and a moderation/appeal process. This deployment has no fabricated support address, ward responsibility or municipal SLA.

## Encrypted laptop backups and recovery drill

The offline CLI reads the root private `.env` for database/media settings. It never exposes a web backup/restore endpoint. Choose and securely retain `CIVICFIX_BACKUP_PASSPHRASE` (16–256 characters, preferably generated/stored in a password manager) privately in the process environment. Keep it separately from backup copies. The tool deliberately has no default key. Archives and recovery media are ignored by Git and deployment packaging.

Pause writes before exporting and acknowledge with `--quiesced`. This is a logical snapshot, not a managed point-in-time database backup. It includes users/password hashes, reports, notification receipts and all referenced original/after/archived photos; it omits sessions and recovery/verification tokens. Required missing media aborts the backup. AES-256-GCM authenticates encrypted, compressed extended JSON and media checksums. The current bounded tool rejects snapshots over 128 MiB and media over 64 MiB; use a managed/streaming backup process for larger datasets.

From the repository root:

```powershell
npm run civicfix:backup -- backup --quiesced
npm run civicfix:backup -- check --file=storage/backups/<chosen-file>.civicfix.enc
```

For a recovery drill, explicitly select a fresh local database and an empty private media directory:

```powershell
$env:CIVICFIX_RESTORE_MONGODB_URI='mongodb://127.0.0.1:27017/civicfix_restore_drill'
npm run civicfix:backup -- restore --file=storage/backups/<chosen-file>.civicfix.enc --media-dir=storage/civicfix-recovery-media
```

Restore refuses non-loopback/non-`civicfix_restore_*` database URIs and nonempty targets. It preserves IDs/dates/ownership, rewrites media references to local storage, rebuilds screened publication and increments credential versions. It never restores sessions or drops a database. If a restore is interrupted, inspect the partial recovery target; the tool does not delete it automatically. Validate sign-in, report totals, ownership, public visibility and private photo access before considering a separately authorised production cutover. Do not point the app at an unverified recovery target.

The automated drill uses disposable local MongoDB and synthetic private images, including actual encrypted-file CLI backup/check/restore. No shared Atlas database was reset or restored. An organisation still needs an operator, backup frequency, off-device copies, retention policy and a regular restore drill; a tool does not establish those operations by itself.

## Health and bounded load checks

```powershell
npm run civicfix:health
npm run civicfix:health -- http://127.0.0.1:5197
npm run civicfix:load-check -- --url=http://127.0.0.1:5197 --requests=90 --concurrency=6
```

The health command checks JSON/DB/storage, includes request IDs, retries at most three times and exits nonzero on failure. It prints no cookies or provider secrets. Use it in your chosen external monitor; no 24/7 alert recipient or schedule has been invented. The load check is deliberately limited to loopback, at most 200 requests and concurrency eight. Use a disposable preview (`CIVICFIX_DEMO_PASSWORD` plus `npm run civicfix:preview`); its default web port is 5191, while this verification session selected 5197. Use the actual URL printed by the runner for all commands. `npm run civicfix:browser -- -Url <printed-url>` launches a separate maximized Brave task profile on Windows. never run it against the shared free deployment. Its timing is local evidence, not hosted capacity/SLA proof.

## Privacy and remaining human operations

Do not put photos, archives, connection strings, mail links or keys in Git/logs/screenshots. Retention/deletion rules, backup custody/frequency, incident/abuse ownership, support/appeal contacts and physical-device acceptance must be chosen by the actual pilot operator. No automatic deletion of existing users/reports/media is enabled. Browser and automated accessibility evidence is recorded in TESTING_REVIEW.md; it is not a screen-reader certification or a physical road-device test.
