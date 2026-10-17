# Local RoadSense field test

RoadSense can run without GitHub, Render, Atlas, Cloudflare, or any remote media store. Keep these settings in `apps/api/.env`:

```dotenv
HOST=127.0.0.1
MONGODB_URI=mongodb://127.0.0.1:27017/roadsense
VISION_URL=http://127.0.0.1:8000
STORAGE_PROVIDER=local
STORAGE_DIR=../../../storage
COOKIE_SECURE=false
AUTH_ENABLED=true
ALLOW_LOCAL_AUTH_SETUP=true
```

Leave the S3/R2 settings blank. Uploaded video, source images, and evidence stay under the ignored local `storage/` directory; MongoDB records stay under `storage/mongodb/`. Do not commit `.env`, real road footage, or the MongoDB data directory.

## Start the local services (Windows)

Run the web/API/MongoDB launcher in one PowerShell terminal at the repository root:

```powershell
npm run dev:local
```

It starts MongoDB against `storage/mongodb` if port 27017 is not already listening, then runs the API and web app. Keep the terminal open while using RoadSense. MongoDB startup logs are in `storage/runtime/`. Open `http://127.0.0.1:5173/`.

To start MongoDB manually instead, use:

```powershell
New-Item -ItemType Directory -Force storage/mongodb | Out-Null
mongod --dbpath (Join-Path (Get-Location) 'storage/mongodb') --bind_ip 127.0.0.1 --port 27017
```

Start the vision service in another terminal:

   ```powershell
   services/vision/.venv/Scripts/uvicorn.exe services.vision.app.main:app --host 127.0.0.1 --port 8000
   ```

   If `.venv` is missing, create it with `py -3.12 -m venv services/vision/.venv` and install `services/vision/requirements.txt`. The pinned model is downloaded into the ignored local model directory on first setup if it is not already present.

## Sign in and test

The recommended local setup keeps authentication enabled. If the workspace has no active admin, RoadSense shows an explicit first-admin registration form. It is enabled only when `ALLOW_LOCAL_AUTH_SETUP=true`, `NODE_ENV` is not production, the API binds to loopback, and the request comes from the same laptop. Choose your own email and password (8 or more characters); no password is seeded. Registration closes as soon as the first active admin is created. `auth:bootstrap` remains available as a terminal alternative:

```powershell
npm --workspace apps/api run auth:bootstrap
```

The command securely prompts for an email, display name, and password; no default password is created. Sign in with that account. For a private, single-user laptop demo only, authentication may be disabled by removing `AUTH_ENABLED=true`; the API then binds to loopback and grants local operator access. Never expose that mode to a LAN or public tunnel.

The first admin setup runs only when the local MongoDB workspace has no active administrator. Later visits show the email/password sign-in page. Passwords are stored as scrypt hashes in MongoDB, and the browser gets a revocable HttpOnly session cookie. Local database files remain under `storage/mongodb`; MongoDB startup diagnostics are under `storage/runtime`. MongoDB continues running after Ctrl+C stops the web app and API; end `mongod.exe` from Task Manager when you want to stop the database.

If the admin account is still active but you forgot its password, choose **Reset it on this laptop** on the sign-in page. Enter its existing email and choose a new password; this local-only action signs out the admin's other sessions. If no active admin exists, use **Register the first admin** instead. Admin accounts cannot be self-registered after setup; use invitation links for other people and roles.

## Test each role

The first account is an **Admin** and signs in to **Workspace access**. Create two invitations using unique email-shaped local addresses such as `reporter@local.test` and `inspector@local.test`. No email is sent: copy each one-time link from the page. Sign out, open the link (now `/register?token=…`), and set a password of 8 or more characters. After login, Admin lands on `/admin` (Workspace access), Inspector on `/review` (Review queue), and Reporter on `/surveys` (My submissions). The `.test` addresses are local labels; invitation acceptance does not verify or send email.

| Role | Pages and access |
| --- | --- |
| Reporter | My submissions, New capture, and evidence/report pages for surveys that reporter created. Cannot use map, workspace review, analytics, repeat-drive comparison, or member administration. |
| Inspector | Overview, Survey drives, Road map, Review queue, Field reports, and Repeat drives for the workspace. Can review candidates; cannot manage members. |
| Admin | All inspector pages plus Workspace access, member invitations, role changes, deactivation, and account security. |

To compare roles on one laptop, create the accounts once and sign out between them. Create a new capture as Reporter, review the workspace from Inspector, and use Admin to manage the two accounts. Existing unowned local surveys are assigned to the first admin during setup; the Reporter sees surveys they submit after sign-in.

For a first test, upload a short phone-recorded video and a CSV track with columns `timeSec,latitude,longitude`. Track times are seconds from the start of the video. Keep the clip under 30 seconds and 50 MB. The detector samples two frames per second and currently identifies potholes only. Review every candidate as a lead, not a measured road condition or repair instruction.

## Phone camera and GPS limitation

Browsers generally require a secure HTTPS origin for camera and precise geolocation access. `http://127.0.0.1` is considered secure only on the same device. When the site is opened from a phone using the laptop's LAN IP, those browser permissions may be unavailable. For now, the reliable no-cloud test is to record the phone video/track and upload the files from the laptop. A live phone-browser capture needs a trusted HTTPS setup; if you later choose a tunnel, enable authentication first and understand that the app becomes reachable from outside the laptop even though media remains on local disk.

## Hosted path stays optional

Render, Atlas, and S3-compatible private media support remain available in `render.yaml` and [DEPLOYMENT.md](DEPLOYMENT.md). Do not create or configure hosted resources to use this local workflow. To switch later, back up the local database and media, configure hosted secrets, and test a disposable survey before using real footage.
