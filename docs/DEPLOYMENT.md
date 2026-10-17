# RoadSense demo deployment

This is a deployable **demo topology**, not an operations-grade municipal service. The Render blueprint serves the built React app and Express API on one origin (for session-cookie reliability) and runs the Python detector as a separate authenticated service. MongoDB Atlas stores records; a private Cloudflare R2 bucket stores uploads and evidence. No credentials or private data belong in Git.

## Prerequisites

- A Git remote connected to Render, Cloudflare and MongoDB Atlas accounts.
- A private R2 bucket and an S3 API token restricted to that bucket. Configure endpoint `https://<account-id>.r2.cloudflarestorage.com`, region `auto`, bucket, access key and secret.
- An Atlas database user with access to the RoadSense database and a network rule that permits the Render service's egress. Prefer a narrow egress allowlist; use a broad rule only for a short-lived demo if the provider's egress cannot be constrained.
- Review the source model card and local-data policy before uploading any real road or bystander footage.

The current workspace has no Git remote. GitHub is connected in the app, but Render and Atlas are not connected, and no Cloudflare credentials are configured. The deployment files are ready, but the hosted deployment cannot be created until a repository is pushed and the provider setup below is completed. Never paste account passwords or API tokens into chat. For local laptop testing with local disk storage, use [LOCAL_FIELD_TEST.md](LOCAL_FIELD_TEST.md) instead; no hosted account is required.

## Deploy

1. Push this repository to a private or public GitHub repository and create a Render Blueprint from `render.yaml`. The repository must include the latest deployment commit.
2. Supply the prompted secrets in the Render dashboard. Use the same R2 bucket credentials on both services. The blueprint generates one `VISION_API_TOKEN` in a shared environment group.
3. Set `VISION_URL` on `roadsense-app` to the public HTTPS URL of `roadsense-vision`, for example `https://roadsense-vision.onrender.com`.
4. Set `ALLOWED_ORIGINS` to the exact HTTPS origin Render assigned to `roadsense-app` (no trailing slash). This is required for CSRF/origin checks even though the app and API share an origin.
5. Wait for both services to pass their health checks. Confirm the app's service page reports MongoDB connected, model ready and vision reachable.
6. Put the Atlas URI in the ignored `apps/api/.env` file in a trusted local checkout, then run `npm --workspace apps/api run auth:bootstrap` once to create the first administrator. The CLI prompts for email/name and a hidden password; it also assigns legacy local records to the default workspace. Do not commit the URI. Sign in, create workspace users by invitation, and test a throwaway upload before using any real footage.
7. Confirm evidence playback goes through the authenticated app URL; the R2 bucket must remain private. Remove the throwaway survey after verification.

## First road test

1. Sign in with the initial admin account. For a one-person field test, use that account; for a crew, invite a Reporter and have them accept the one-time link before leaving.
2. Open the app on the phone over the deployed HTTPS URL. Grant camera and location access only when starting capture, mount the phone securely, and have a passenger operate it. Do not handle the phone while driving.
3. Start with a short, low-speed 10–20 second clip on a familiar road. Enable GPS capture and keep the phone orientation and mount stable. The current video pipeline samples at 2 FPS and accepts up to 30 seconds; uploads are limited to 50 MB.
4. After the drive, submit the capture and wait for the survey job to complete. Check evidence frames, timestamps, GPS match coverage and the map route. The point is the camera location estimate, not a surveyed pothole coordinate.
5. Treat candidates and image-size priority as review leads only. The model is pothole-only, has no locally measured precision/recall, and has not been validated on your roads. Do not use the result as a repair order or a road-safety assessment.
6. Review the stored survey/media with your team, then delete the test capture if it contains identifiable people or vehicle details you do not intend to retain.

## Free-tier limits and deployment gate

`render.yaml` chooses free web services as a starting point. Render free services sleep when idle, have ephemeral local files, and have limited memory. R2 keeps media durable and Atlas stores records, but cold starts and inference may be slow. The Ultralytics/ONNX service has **not** been built or load-tested in a container here; its memory use may exceed a free instance and the detector may need a paid plan or an external inference host. The blueprint is not proof that the free deployment will run successfully. The login throttle is in-process, so use one app instance for this free field demo; multi-instance deployment needs a shared rate-limit store.

Before sharing a URL, validate the Docker builds, login/logout and invite flow, cross-workspace denial, image/video inference, GPS track matching, evidence range playback, report export, and restart behavior using disposable demo data. Do not use this free configuration for sensitive municipal data or a repair SLA. No public deployment has been performed from this workspace because provider credentials and a GitHub remote are not connected.
