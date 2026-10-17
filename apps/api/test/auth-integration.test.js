import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { hashPassword } from '../src/auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const fixtureId = `roadsense_auth_integration_${process.pid}_${Date.now()}`;
const mongoUri = `mongodb://127.0.0.1:27017/${fixtureId}`;
const port = 3400 + Math.floor(Math.random() * 400);
const baseUrl = `http://127.0.0.1:${port}/api`;
const storage = path.resolve(appRoot, '../../../storage/runtime', fixtureId);
const origin = 'http://127.0.0.1:5173';
const secretHash = value => createHash('sha256').update(value).digest('hex');

function cookieFrom(response, name) {
  const values = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  const match = values.join('; ').match(new RegExp(`${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function waitForApi(child) {
  let stderr = '';
  child.stderr.on('data', data => { stderr += data.toString(); });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Test API did not become ready. ${stderr}`);
}

async function request(pathname, { jar, method = 'GET', body, originValue = origin, includeCsrf = true } = {}) {
  const headers = { origin: originValue };
  if (jar) {
    headers.cookie = `roadsense.sid=${encodeURIComponent(jar.sid)}; roadsense.csrf=${encodeURIComponent(jar.csrf)}`;
    if (method !== 'GET' && includeCsrf) headers['x-csrf-token'] = jar.csrf;
  }
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${baseUrl}${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  return { response, data };
}

async function login(email, password) {
  const { response, data } = await request('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(response.status, 200, data?.error?.message);
  const sid = cookieFrom(response, 'roadsense.sid');
  const csrf = cookieFrom(response, 'roadsense.csrf');
  assert.ok(sid, 'login should set an HttpOnly session cookie');
  assert.ok(csrf, 'login should set a CSRF cookie');
  return { sid, csrf };
}

test('auth routes enforce workspace, role, ownership, revocation and private media', async t => {
  let connection;
  let server;
  try {
    connection = await mongoose.createConnection(mongoUri, { serverSelectionTimeoutMS: 1500 }).asPromise();
  } catch (error) {
    t.skip(`MongoDB is unavailable for the isolated integration fixture: ${error.message}`);
    return;
  }

  try {
    await mkdir(path.join(storage, 'uploads'), { recursive: true });
    await mkdir(path.join(storage, 'evidence'), { recursive: true });
    server = spawn(process.execPath, ['src/server.js'], {
      cwd: appRoot,
      env: {
        ...process.env,
        AUTH_ENABLED: 'true',
        ALLOW_LOCAL_AUTH_SETUP: 'true',
        MONGODB_URI: mongoUri,
        STORAGE_DIR: storage,
        PORT: String(port),
        HOST: '127.0.0.1',
        ALLOWED_ORIGINS: origin,
        COOKIE_SAMESITE: 'lax',
        COOKIE_SECURE: 'false',
        VISION_URL: 'http://127.0.0.1:65535'
      },
      stdio: ['ignore', 'ignore', 'pipe']
    });
    await waitForApi(server);

    let setup = await request('/auth/session');
    assert.equal(setup.data.setupRequired, true, 'empty local workspace offers first-admin setup');
    setup = await request('/auth/initial-admin', { method: 'POST', originValue: 'https://attacker.example', body: { email: 'local.admin@test.invalid', name: 'Local admin', password: 'first-admin-password' } });
    assert.equal(setup.response.status, 403, 'first-admin setup rejects an untrusted origin');
    setup = await request('/auth/initial-admin', { method: 'POST', body: { email: 'local.admin@test.invalid', name: 'Local admin', password: 'first-admin-password' } });
    assert.equal(setup.response.status, 201, 'loopback first-admin setup creates an administrator');
    assert.equal(setup.data.user.role, 'admin');
    setup = await request('/auth/session');
    assert.equal(setup.data.setupRequired, false, 'first-admin setup closes after administrator creation');
    setup = await request('/auth/initial-admin', { method: 'POST', body: { email: 'second.admin@test.invalid', name: 'Second admin', password: 'second-admin-password' } });
    assert.equal(setup.response.status, 409, 'first-admin setup cannot create a second initial administrator');

    const db = connection.db;
    const [workspaceA, workspaceB] = await db.collection('workspaces').insertMany([
      { name: 'Alpha roads', slug: `alpha-${fixtureId}`, createdAt: new Date(), updatedAt: new Date() },
      { name: 'Beta roads', slug: `beta-${fixtureId}`, createdAt: new Date(), updatedAt: new Date() }
    ]).then(result => Object.values(result.insertedIds));
    const password = 'fixture-password-123';
    const passwordHash = await hashPassword(password);
    const userRows = await db.collection('users').insertMany([
      { workspaceId: workspaceA, email: 'admin@alpha.test', name: 'Alpha admin', role: 'admin', passwordHash, active: true, createdAt: new Date(), updatedAt: new Date() },
      { workspaceId: workspaceA, email: 'inspector@alpha.test', name: 'Alpha inspector', role: 'inspector', passwordHash, active: true, createdAt: new Date(), updatedAt: new Date() },
      { workspaceId: workspaceA, email: 'reporter@alpha.test', name: 'Alpha reporter', role: 'reporter', passwordHash, active: true, createdAt: new Date(), updatedAt: new Date() },
      { workspaceId: workspaceB, email: 'admin@beta.test', name: 'Beta admin', role: 'admin', passwordHash, active: true, createdAt: new Date(), updatedAt: new Date() }
    ]);
    const [adminA, inspectorA, reporterA] = Object.values(userRows.insertedIds);
    const surveyRows = await db.collection('surveys').insertMany([
      { workspaceId: workspaceA, createdBy: String(reporterA), name: 'Reporter drive', mediaType: 'image', mediaStorageKey: 'alpha.jpg', originalFilename: 'alpha.jpg', status: 'completed', locationSource: 'none', routePoints: [], createdAt: new Date(), updatedAt: new Date() },
      { workspaceId: workspaceB, createdBy: String(adminA), name: 'Other workspace drive', mediaType: 'image', mediaStorageKey: 'beta.jpg', originalFilename: 'beta.jpg', status: 'completed', locationSource: 'none', routePoints: [], createdAt: new Date(), updatedAt: new Date() }
    ]);
    const [surveyA, surveyB] = Object.values(surveyRows.insertedIds);
    const jobId = new mongoose.Types.ObjectId();
    const observationId = new mongoose.Types.ObjectId();
    const issueId = new mongoose.Types.ObjectId();
    await db.collection('observations').insertOne({ _id: observationId, workspaceId: workspaceA, surveyId: surveyA, jobId, frameIndex: 0, detectionIndex: 0, timestampSec: 0, className: 'pothole', confidence: 0.92, bbox: [0.1, 0.1, 0.3, 0.3], evidenceStorageKey: 'alpha-evidence.jpg', createdAt: new Date(), updatedAt: new Date() });
    await db.collection('issues').insertOne({ _id: issueId, workspaceId: workspaceA, surveyId: surveyA, observationIds: [observationId], representativeObservationId: observationId, visualPriority: 'high', priorityReason: 'fixture', reviewStatus: 'needs_inspection', createdAt: new Date(), updatedAt: new Date() });
    await writeFile(path.join(storage, 'uploads', 'alpha.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    await writeFile(path.join(storage, 'uploads', 'beta.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    await writeFile(path.join(storage, 'uploads', 'alpha-evidence.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    let result = await request('/surveys');
    assert.equal(result.response.status, 401, 'unauthenticated requests must be denied');

    const reporter = await login('reporter@alpha.test', password);
    result = await request(`/surveys/${surveyA}`, { jar: reporter });
    assert.equal(result.response.status, 200, 'reporters can read their own survey');
    result = await request(`/surveys/${surveyB}`, { jar: reporter });
    assert.equal(result.response.status, 404, 'reporters cannot read another workspace survey');
    result = await request('/dashboard/summary', { jar: reporter });
    assert.equal(result.response.status, 403, 'reporters cannot open workspace summary');
    result = await request(`/issues/${issueId}/review`, { jar: reporter, method: 'PATCH', body: { decision: 'confirmed' }, includeCsrf: false });
    assert.equal(result.response.status, 403, 'state changes require the session CSRF token');
    result = await request(`/media/${surveyA}`, { jar: reporter });
    assert.equal(result.response.status, 200, 'reporters can read their own media');
    result = await request(`/media/${surveyB}`, { jar: reporter });
    assert.equal(result.response.status, 404, 'reporters cannot read other workspace media');

    const inspector = await login('inspector@alpha.test', password);
    result = await request(`/issues/${issueId}/review`, { jar: inspector, method: 'PATCH', body: { decision: 'confirmed', note: 'fixture confirmed' } });
    assert.equal(result.response.status, 200, 'inspectors can review workspace issues');
    result = await request(`/surveys/${surveyB}`, { jar: inspector });
    assert.equal(result.response.status, 404, 'inspectors cannot cross workspace survey boundaries');

    const admin = await login('admin@alpha.test', password);
    result = await request('/auth/login', { method: 'POST', originValue: 'https://attacker.example', body: { email: 'admin@alpha.test', password } });
    assert.equal(result.response.status, 403, 'login rejects an untrusted browser origin');
    result = await request('/auth/invitations', { jar: admin, method: 'POST', body: { email: 'new.reporter@alpha.test', role: 'reporter' } });
    assert.equal(result.response.status, 201, 'admins can invite members');
    const token = new URL(`http://fixture${result.data.invitation.acceptUrl}`).searchParams.get('token');
    assert.ok(token, 'admin invitation includes one-time acceptance token');
    result = await request('/auth/accept-invite', { method: 'POST', body: { token, name: 'New reporter', password } });
    assert.equal(result.response.status, 201, 'invited member can activate an account');
    result = await request('/auth/accept-invite', { method: 'POST', body: { token, name: 'Duplicate reporter', password } });
    assert.equal(result.response.status, 400, 'invitation tokens are one-time use');
    result = await request(`/auth/members/${reporterA}`, { jar: admin, method: 'PATCH', body: { active: false } });
    assert.equal(result.response.status, 200, 'admins can deactivate members');
    result = await request(`/surveys/${surveyA}`, { jar: reporter });
    assert.equal(result.response.status, 401, 'deactivation revokes existing sessions');

    const expiredToken = randomBytes(32).toString('base64url');
    await db.collection('sessions').insertOne({ workspaceId: workspaceA, userId: inspectorA, tokenHash: secretHash(expiredToken), csrfHash: secretHash('expired-csrf'), expiresAt: new Date(Date.now() - 60_000), idleExpiresAt: new Date(Date.now() - 60_000), createdAt: new Date(), updatedAt: new Date() });
    result = await request('/surveys', { jar: { sid: expiredToken, csrf: 'expired-csrf' } });
    assert.equal(result.response.status, 401, 'expired sessions cannot access protected routes');

    result = await request('/auth/logout', { jar: admin, method: 'POST' });
    assert.equal(result.response.status, 204, 'logout succeeds');
    result = await request('/auth/members', { jar: admin });
    assert.equal(result.response.status, 401, 'logout revokes the session immediately');

    for (let attempt = 0; attempt < 8; attempt += 1) {
      result = await request('/auth/login', { method: 'POST', body: { email: 'unknown@alpha.test', password: 'wrong-password' } });
      assert.equal(result.response.status, 401, 'failed sign-ins use a generic credential response');
    }
    result = await request('/auth/login', { method: 'POST', body: { email: 'unknown@alpha.test', password: 'wrong-password' } });
    assert.equal(result.response.status, 429, 'repeated sign-in failures are rate limited');
    assert.ok(Number(result.response.headers.get('retry-after')) > 0, 'throttled sign-in provides a retry delay');
  } finally {
    if (server && !server.killed) server.kill();
    await connection?.dropDatabase().catch(() => {});
    await connection?.close().catch(() => {});
    await rm(storage, { recursive: true, force: true }).catch(() => {});
  }
});
