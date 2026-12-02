/**
 * Guard function to validate demo environment before any writes.
 * Pure function returning {dbName, mediaDir, mediaPrefix} or throwing a clear error.
 * Refuses unless all constraints pass.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function assertDemoTarget(env) {
  // Require CIVICFIX_DEMO_MODE=true
  if (env.CIVICFIX_DEMO_MODE !== 'true') {
    throw new Error('Demo reset requires CIVICFIX_DEMO_MODE=true.');
  }

  // Parse MongoDB URI
  const uri = env.CIVICFIX_MONGODB_URI;
  if (!uri) {
    throw new Error('CIVICFIX_MONGODB_URI not set.');
  }
  if (!uri.startsWith('mongodb://')) {
    throw new Error('Demo reset only allows mongodb:// URIs (not mongodb+srv://). Use a loopback connection.');
  }

  // Parse and validate hosts
  let parsed;
  try {
    const url = new URL(uri);
    parsed = url;
  } catch {
    throw new Error('Failed to parse CIVICFIX_MONGODB_URI (value not shown).');
  }

  const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1']);
  const hostStr = parsed.hostname || '';
  if (!loopbackHosts.has(hostStr)) {
    throw new Error(`Demo reset requires loopback host (127.0.0.1, localhost, or ::1); got ${hostStr}.`);
  }

  // Extract and validate database name
  const dbName = parsed.pathname.replace(/^\//, '') || 'civicfix';
  if (!dbName.startsWith('civicfix_demo_')) {
    throw new Error(`Demo reset requires database name starting with 'civicfix_demo_'; got '${dbName}'.`);
  }

  // Validate MEDIA_PROVIDER
  if (env.MEDIA_PROVIDER !== 'local') {
    throw new Error('Demo reset requires MEDIA_PROVIDER=local.');
  }

  // Validate CIVICFIX_MEDIA_PREFIX
  const mediaPrefix = env.CIVICFIX_MEDIA_PREFIX || 'civicfix';
  if (!mediaPrefix.startsWith('civicfix_demo')) {
    throw new Error(`Demo reset requires CIVICFIX_MEDIA_PREFIX starting with 'civicfix_demo'; got '${mediaPrefix}'.`);
  }

  // Validate CIVICFIX_DEMO_PASSWORD (required)
  const password = env.CIVICFIX_DEMO_PASSWORD;
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Demo reset requires CIVICFIX_DEMO_PASSWORD env var with length ≥ 8.');
  }

  // Reject production
  if (env.NODE_ENV === 'production') {
    throw new Error('Demo reset is not allowed in production (NODE_ENV=production).');
  }

  // Reject non-loopback bindings (double-check HOST if present)
  const host = env.HOST || '127.0.0.1';
  if (!loopbackHosts.has(host)) {
    throw new Error(`Demo reset requires loopback HOST (127.0.0.1, localhost, or ::1); got ${host}.`);
  }

  // Compute mediaDir from config (mirror config.js logic)
  const appRoot = path.resolve(here, '../../../..');
  const mediaDir = path.resolve(appRoot, env.CIVICFIX_MEDIA_DIR || 'storage/civicfix-media');

  // Only the demo prefix folder inside the media dir may ever be deleted.
  const demoMediaDir = path.resolve(mediaDir, mediaPrefix);
  if (!demoMediaDir.startsWith(mediaDir + path.sep)) throw new Error('Demo media path escapes the media directory.');
  return { dbName, mediaDir, mediaPrefix, demoMediaDir };
}
