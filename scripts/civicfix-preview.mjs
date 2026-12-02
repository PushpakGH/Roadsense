// Disposable real-API demo. Uses its own loopback MongoDB and temporary local media.
// Never reads the project .env or resets a shared database.
import { MongoMemoryServer } from "mongodb-memory-server";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { loadConfig } from "../apps/api/src/civicfix/config.js";
import { createApp } from "../apps/api/src/civicfix/app.js";
import { connectModels } from "../apps/api/src/civicfix/models.js";
import { createMediaStore } from "../apps/api/src/civicfix/media/index.js";
import { seedDemo } from "../apps/api/src/civicfix/demo/seed.js";

const password = process.env.CIVICFIX_DEMO_PASSWORD;
if (!password || password.length < 8)
  throw Error(
    "Set CIVICFIX_DEMO_PASSWORD to a local-only password of at least 8 characters.",
  );
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiPort = Number(process.env.CIVICFIX_PREVIEW_API_PORT || 3191);
const webPort = Number(process.env.CIVICFIX_PREVIEW_WEB_PORT || 5191);
const webOrigin = `http://127.0.0.1:${webPort}`;
let mongo,
  models,
  mediaDir,
  server,
  web,
  stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  web?.kill();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await models?.connection.close();
  await mongo?.stop();
  // Only delete the unique directory created by this process under the OS temp root.
  if (
    mediaDir &&
    path.dirname(mediaDir) === path.resolve(tmpdir()) &&
    path.basename(mediaDir).startsWith("civicfix-preview-")
  )
    await rm(mediaDir, { recursive: true, force: true });
  process.exitCode = code;
}
try {
  mongo = await MongoMemoryServer.create();
  mediaDir = await mkdtemp(
    path.join(path.resolve(tmpdir()), "civicfix-preview-"),
  );
  const config = loadConfig({
    NODE_ENV: "development",
    HOST: "127.0.0.1",
    PORT: String(apiPort),
    CIVICFIX_MONGODB_URI: mongo.getUri("civicfix_demo_preview"),
    ALLOWED_ORIGINS: webOrigin,
    MEDIA_PROVIDER: "local",
    CIVICFIX_MEDIA_DIR: mediaDir,
    CIVICFIX_MEDIA_PREFIX: "civicfix_demo_preview",
    CIVICFIX_DEMO_MODE: "true",
    CIVICFIX_REGISTER_LIMIT_PER_HOUR: "1000",
    CIVICFIX_LOGIN_FAILURE_LIMIT: "1000",
  });
  models = await connectModels(config.mongoUri);
  const media = createMediaStore(config);
  const now = () => new Date();
  const counts = await seedDemo({ models, media, config, now, password });
  const app = await createApp(config, { models, media, now });
  server = await new Promise((resolve, reject) => {
    const s = app.listen(apiPort, "127.0.0.1", () => resolve(s));
    s.once("error", reject);
  });
  web = spawn(
    process.execPath,
    [
      path.join(root, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      String(webPort),
      "--strictPort",
    ],
    {
      cwd: path.join(root, "apps/web"),
      env: {
        ...process.env,
        VITE_CIVICFIX_DEMO: "false",
        CIVICFIX_API_ORIGIN: `http://127.0.0.1:${apiPort}`,
      },
      stdio: "inherit",
    },
  );
  web.once("exit", (code) => {
    if (!stopping) void stop(code || 0);
  });
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
  console.log(
    `[CivicFix] ${counts.total} synthetic reports on a disposable real API. Preview: ${webOrigin}`,
  );
  console.log(
    "[CivicFix] Residents: resident1@demo.local, resident2@demo.local. Officers: officer1@demo.local, officer2@demo.local. Password: CIVICFIX_DEMO_PASSWORD. All data disappears on exit.",
  );
} catch (error) {
  console.error(error.message);
  await stop(1);
}
