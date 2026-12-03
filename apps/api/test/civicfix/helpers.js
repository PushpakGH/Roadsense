// Shared CivicFix integration harness: disposable in-memory MongoDB + temp local media dir + in-process API.
// Never points at RoadSense or a hosted database.
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { loadConfig } from '../../src/civicfix/config.js';
import { createApp } from '../../src/civicfix/app.js';
import { connectModels, disconnectModels } from '../../src/civicfix/models.js';
import { hashPassword } from '../../src/auth.js';

export const ORIGIN = 'http://127.0.0.1:5173';

export async function startTestApi({ env = {}, now, mail, recoveryWait } = {}) {
  const mongo = await MongoMemoryServer.create();
  const mediaDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-media-'));
  const uri = mongo.getUri('civicfix_test');
  const config = loadConfig({
    NODE_ENV: 'test',
    CIVICFIX_MONGODB_URI: uri,
    JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
    ALLOWED_ORIGINS: ORIGIN,
    MEDIA_PROVIDER: 'local',
    CIVICFIX_MEDIA_DIR: mediaDir,
    // Many users register from 127.0.0.1 in one file; throttle tests override these explicitly.
    CIVICFIX_REGISTER_LIMIT_PER_HOUR: '10000',
    CIVICFIX_LOGIN_FAILURE_LIMIT: '10000',
    ...env
  });
  const models = await connectModels(uri);
  const app = await createApp(config, { models, ...(now ? { now } : {}), ...(mail ? { mail } : {}), ...(recoveryWait ? { recoveryWait } : {}) });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  return {
    config, models, app, baseUrl, mediaDir,
    client: () => new Client(baseUrl),
    async createUser({ email, password = 'password123', displayName = 'Test User', role = 'resident', phone = null, active = true }) {
      return models.User.create({ email, displayName, role, phone, active, passwordHash: await hashPassword(password) });
    },
    async stop() {
      // Drop keep-alive sockets left by fetch() so server.close() never waits on idle clients.
      const closed = new Promise(r => server.close(r));
      server.closeAllConnections();
      await closed;
      await disconnectModels(uri);
      await mongo.stop();
      await rm(mediaDir, { recursive: true, force: true });
    }
  };
}

// Minimal cookie-jar client. Sends Origin on every request and X-CSRF-Token after sign-in.
export class Client {
  constructor(baseUrl) { this.baseUrl = baseUrl; this.cookies = new Map(); this.csrf = null; this.origin = ORIGIN; }
  cookieHeader() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  absorb(res) {
    for (const line of res.headers.getSetCookie?.() || []) {
      const [pair, ...attrs] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
      const expired = attrs.some(a => /max-age=0/i.test(a) || /expires=thu, 01 jan 1970/i.test(a));
      if (!value || expired) this.cookies.delete(name); else this.cookies.set(name, value);
    }
  }
  /**
   * @param {string} method
   * @param {string} pathname  path under /api, e.g. '/auth/login'
   * @param {{json?:any, form?:FormData, headers?:object, csrf?:boolean, origin?:string|null}} [opts]
   * @returns {Promise<{status:number, body:any, headers:Headers, buffer?:Buffer}>}
   */
  async request(method, pathname, { json, form, headers = {}, csrf = true, origin } = {}) {
    const h = { ...headers };
    const o = origin === undefined ? this.origin : origin;
    if (o) h.origin = o;
    if (this.cookies.size) h.cookie = this.cookieHeader();
    if (csrf && this.csrf && method !== 'GET') h['x-csrf-token'] = this.csrf;
    let body;
    if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
    else if (form) body = form;
    const res = await fetch(this.baseUrl + pathname, { method, headers: h, body, redirect: 'manual' });
    this.absorb(res);
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      const parsed = await res.json();
      if (parsed && typeof parsed.csrfToken === 'string') this.csrf = parsed.csrfToken;
      return { status: res.status, body: parsed, headers: res.headers };
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: null, buffer, headers: res.headers };
  }
  get(p, o) { return this.request('GET', p, o); }
  post(p, o) { return this.request('POST', p, o); }
  patch(p, o) { return this.request('PATCH', p, o); }
  put(p, o) { return this.request('PUT', p, o); }
  async login(email, password = 'password123') {
    const r = await this.post('/auth/login', { json: { email, password } });
    if (r.status !== 200) throw new Error(`login failed ${r.status} ${JSON.stringify(r.body)}`);
    return r;
  }
}

// Tiny real images for upload tests (generated with sharp, include EXIF to prove stripping).
export async function makeJpeg({ width = 32, height = 24, exif = true } = {}) {
  const sharp = (await import('sharp')).default;
  let img = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } }).jpeg();
  if (exif) img = img.withExif({ IFD0: { Make: 'TestCam', Model: 'GPS-Leaky', Copyright: 'secret-owner' } });
  return img.toBuffer();
}
export async function makePng({ width = 16, height = 16 } = {}) {
  const sharp = (await import('sharp')).default;
  return sharp({ create: { width, height, channels: 4, background: { r: 0, g: 100, b: 200, alpha: 1 } } }).png().toBuffer();
}
export function photoForm(fields, buffer, { filename = 'photo.jpg', type = 'image/jpeg', field = 'photo' } = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) fd.append(k, String(v));
  if (buffer) fd.append(field, new Blob([buffer], { type }), filename);
  return fd;
}
