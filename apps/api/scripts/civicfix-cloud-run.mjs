// Run the CivicFix API against the REAL cloud services (MongoDB Atlas + Cloudinary) from apps/api/.env.civicfix,
// isolated in a disposable integration namespace. Credentials are never printed.
//
//   node scripts/civicfix-cloud-run.mjs --name web --port 3100 [--origins http://127.0.0.1:5173]
//     → API on :port using Atlas DB `civicfix_integ_web` and Cloudinary folder `civicfix_integ_web/`
//   node scripts/civicfix-cloud-run.mjs --name web --provision-officer officer.a@example.com "Officer A"
//     → idempotent officer in that namespace (password from CIVICFIX_OFFICER_PASSWORD)
//   node scripts/civicfix-cloud-run.mjs --name web --cleanup
//     → drops ONLY Atlas DB `civicfix_integ_web` and deletes ONLY Cloudinary prefix `civicfix_integ_web/`
//
// Namespace names are restricted to [a-z0-9_] and always prefixed `civicfix_integ_`, so this can never touch
// the dev database (`civicfix`), RoadSense data, or other Cloudinary folders.
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const here = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(here, '..');
const fileEnv = dotenv.config({ path: path.join(apiDir, '.env.civicfix') }).parsed || {};
const arg = (flag, fallback) => { const i = process.argv.indexOf(flag); return i >= 0 ? process.argv[i + 1] : fallback; };
const name = arg('--name');
if (!/^[a-z0-9_]{1,30}$/.test(name || '')) { console.error('--name must match [a-z0-9_]{1,30}'); process.exit(2); }
const ns = `civicfix_integ_${name}`;
const baseUri = fileEnv.CIVICFIX_MONGODB_URI;
if (!baseUri?.startsWith('mongodb')) { console.error('CIVICFIX_MONGODB_URI missing in .env.civicfix'); process.exit(2); }
if (!fileEnv.CLOUDINARY_API_SECRET) { console.error('Cloudinary credentials missing in .env.civicfix'); process.exit(2); }
const u = new URL(baseUri.replace(/^mongodb(\+srv)?:/, 'http:')); // parse safely, keep scheme separately
const scheme = baseUri.startsWith('mongodb+srv') ? 'mongodb+srv:' : 'mongodb:';
u.pathname = `/${ns}`;
const uri = scheme + u.toString().slice('http:'.length);
const redacted = uri.replace(/\/\/[^@]*@/, '//<credentials>@');
const env = {
  ...process.env, ...fileEnv,
  NODE_ENV: 'development', HOST: '127.0.0.1', PORT: arg('--port', '3100'),
  CIVICFIX_MONGODB_URI: uri, MEDIA_PROVIDER: 'cloudinary', CIVICFIX_MEDIA_PREFIX: ns,
  ALLOWED_ORIGINS: arg('--origins', 'http://127.0.0.1:5173,http://localhost:5173'),
  CIVICFIX_DEMO_MODE: 'false'
};

if (process.argv.includes('--cleanup')) {
  if (!ns.startsWith('civicfix_integ_')) process.exit(3);
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 15000 }).asPromise();
  if (conn.db.databaseName !== ns) throw new Error('Refusing: unexpected database name');
  await conn.dropDatabase(); await conn.close();
  const c = (await import('cloudinary')).v2;
  c.config({ cloud_name: fileEnv.CLOUDINARY_CLOUD_NAME, api_key: fileEnv.CLOUDINARY_API_KEY, api_secret: fileEnv.CLOUDINARY_API_SECRET });
  let deleted = 0;
  for (const type of ['authenticated', 'upload']) {
    const r = await c.api.delete_resources_by_prefix(`${ns}/`, { type, resource_type: 'image' });
    deleted += Object.keys(r.deleted || {}).length;
  }
  console.log(`[cloud-run] cleanup: dropped Atlas DB ${ns}; deleted ${deleted} Cloudinary assets under ${ns}/`);
  process.exit(0);
}

const officerIdx = process.argv.indexOf('--provision-officer');
if (officerIdx >= 0) {
  const out = execFileSync('node', ['scripts/civicfix-provision-officer.mjs', '--email', process.argv[officerIdx + 1], '--name', process.argv[officerIdx + 2] || 'Officer'], { cwd: apiDir, env });
  process.stdout.write(out);
  process.exit(0);
}

console.log(`[cloud-run] API :${env.PORT} → Atlas ${redacted} (db ${ns}), Cloudinary folder ${ns}/`);
const child = spawn('node', ['src/civicfix/index.js'], { cwd: apiDir, env, stdio: 'inherit' });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', code => process.exit(code ?? 0));
