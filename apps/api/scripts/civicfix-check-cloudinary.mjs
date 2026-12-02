// Verifies the configured Cloudinary account end to end WITHOUT printing credentials:
// ping → upload a synthetic 8x8 JPEG as an `authenticated` asset → signed server-side read →
// confirm the unsigned public URL is denied → delete → confirm gone via Admin API.
// Usage: npm --workspace apps/api run civicfix:check-cloudinary   (reads apps/api/.env.civicfix)
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env.civicfix') });
process.env.MEDIA_PROVIDER = 'cloudinary';
const { loadConfig } = await import('../src/civicfix/config.js');
const { createMediaStore, newPhotoKey } = await import('../src/civicfix/media/index.js');

const step = (ok, label, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
let failed = false;
try {
  const config = loadConfig();
  const cloud = config.media.cloudinary.cloudName || new URL(config.media.cloudinary.url).hostname;
  console.log(`Cloud name: ${cloud} (key/secret not shown)`);
  const store = createMediaStore(config);
  const healthy = await store.health();
  step(healthy, 'API ping', healthy ? '' : 'credentials or cloud name rejected');
  if (!healthy) process.exit(1);
  const key = newPhotoKey(config, 'original');
  const jpeg = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'green' } }).jpeg().toBuffer();
  await store.put(key, jpeg, 'image/jpeg');
  step(true, 'upload authenticated asset');
  const bytes = await store.get(key);
  step(Boolean(bytes?.length), 'signed server-side read', `${bytes?.length ?? 0} bytes`);
  failed ||= !bytes?.length;
  for (const type of ['upload', 'authenticated']) {
    const status = (await fetch(`https://res.cloudinary.com/${cloud}/image/${type}/${key}`)).status;
    const denied = status === 401 || status === 404;
    step(denied, `unsigned /${type}/ URL denied`, `HTTP ${status}`);
    failed ||= !denied;
  }
  await store.delete(key);
  // Confirm via the Admin API: a delivery URL fetched moments ago may still be served from CDN cache
  // until the invalidation completes (signed URLs never leave the server, so this is not exposed).
  const sdk = (await import('cloudinary')).v2;
  const gone = await sdk.api.resource(key, { type: 'authenticated' }).then(() => false, e => e?.error?.http_code === 404);
  step(gone, 'delete (admin API reports 404)');
  failed ||= !gone;
} catch (err) {
  failed = true;
  step(false, 'error', String(err?.error?.message || err?.message || err).replace(/cloudinary:\/\/[^@]+@/g, 'cloudinary://<redacted>@').slice(0, 200));
}
process.exit(failed ? 1 : 0);
