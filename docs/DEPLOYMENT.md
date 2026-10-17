# RoadSense demo deployment

This is a deployable **demo topology**, not an operations-grade municipal service. The Render blueprint serves the built React app and Express API on one origin (for session-cookie reliability) and runs the Python detector as a separate authenticated service. MongoDB Atlas stores records; a private Cloudflare R2 bucket stores uploads and evidence. No credentials or private data belong in Git.

## Prerequisites

- A Git remote connected to Render, Cloudflare and MongoDB Atlas accounts.
- A private R2 bucket and an S3 API token restricted to that bucket. Configure endpoint `https://<account-id>.r2.cloudflarestorage.com`, region `auto`, bucket, access key and secret.
- An Atlas database user with access to the RoadSense database and a network rule that permits the Render service's egress. Prefer a narrow egress allowlist; use a broad rule only for a short-lived demo if the provider's egress cannot be constrained.
- Review the source model card and local-data policy before uploading any real road or bystander footage.

## Deploy

1. Push this repository to a private or public GitHub repository and create a Render Blueprint from `render.yaml`.
2. Supply the prompted secrets in the Render dashboard. Use the same R2 bucket credentials on both services. The blueprint generates one `VISION_API_TOKEN` in a shared environment group.
3. Set `VISION_URL` on `roadsense-app` to the public HTTPS URL of `roadsense-vision`, for example `https://roadsense-vision.onrender.com`.
4. Set `ALLOWED_ORIGINS` to the exact HTTPS origin Render assigned to `roadsense-app` (no trailing slash). This is required for CSRF/origin checks even though the app and API share an origin.
5. Wait for both services to pass their health checks. Confirm the app's service page reports MongoDB connected, model ready and vision reachable.
6. From a trusted local checkout with the Atlas URI set temporarily in the shell, run `npm --workspace apps/api run auth:bootstrap` once to create the first administrator. Do not commit that URI. Sign in, create workspace users by invitation, and test a throwaway upload before using any real footage.
7. Confirm evidence playback goes through the authenticated app URL; the R2 bucket must remain private. Remove the throwaway survey after verification.

## Free-tier limits and deployment gate

`render.yaml` chooses free web services as a starting point. Render free services sleep when idle, have ephemeral local files, and have limited memory. R2 keeps media durable and Atlas stores records, but cold starts and inference may be slow. The Ultralytics/ONNX service has **not** been built or load-tested in a container here; its memory use may exceed a free instance and the detector may need a paid plan or an external inference host. The blueprint is not proof that the free deployment will run successfully.

Before sharing a URL, validate the Docker builds, login/logout and invite flow, cross-workspace denial, image/video inference, GPS track matching, evidence range playback, report export, and restart behavior using disposable demo data. Do not use this free configuration for sensitive municipal data or a repair SLA. No public deployment has been performed from this workspace because provider credentials and a GitHub remote are not connected.
