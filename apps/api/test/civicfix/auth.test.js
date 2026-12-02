import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../src/civicfix/config.js';
import { connectModels, disconnectModels } from '../../src/civicfix/models.js';
import { hashPassword } from '../../src/auth.js';
import { asyncRoute, errorHandler } from '../../src/civicfix/errors.js';
import { authenticate, requireAuth, requireRole } from '../../src/civicfix/auth/middleware.js';
import { Client, startTestApi } from './helpers.js';

const ORIGIN = 'http://127.0.0.1:5173';

let api;

test.before(async () => {
  // Full CivicFix app (all route modules) on a disposable in-memory MongoDB.
  api = await startTestApi();
});

test.after(async () => {
  await api.stop();
});

test('register creates resident with 201, sets cookie, session returns user', async () => {
  const client = api.client();
  const payload = {
    displayName: 'Alice',
    email: 'alice-first@example.com',
    password: 'SecurePass123'
  };

  const res = await client.post('/auth/register', { json: payload });
  assert.equal(res.status, 201);
  assert.ok(res.body.user);
  assert.equal(res.body.user.email, 'alice-first@example.com');
  assert.equal(res.body.user.displayName, 'Alice');
  assert.equal(res.body.user.role, 'resident');
  assert.ok(res.body.csrfToken);
  assert.ok(res.body.expiresAt);
  assert.ok(!res.body.user.passwordHash);

  // Cookie should be set
  assert.ok(client.cookies.has('civicfix.sid'));

  // Check session
  const sessionRes = await client.get('/auth/session');
  assert.equal(sessionRes.status, 200);
  assert.equal(sessionRes.body.user.id, res.body.user.id);
});

test('register with role:officer in body returns 400 with fields.role NOT_ALLOWED', async () => {
  const client = api.client();
  const payload = {
    displayName: 'Bob',
    email: 'bob-officer@example.com',
    password: 'SecurePass123',
    role: 'officer'
  };

  const res = await client.post('/auth/register', { json: payload });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_FAILED');
  assert.equal(res.body.error.fields.role, 'NOT_ALLOWED');

  // User should not be created
  const user = await api.models.User.findOne({ email: 'bob-officer@example.com' });
  assert.equal(user, null);
});

test('register with unknown key in body returns 400 NOT_ALLOWED', async () => {
  const client = api.client();
  const payload = {
    displayName: 'Charlie',
    email: 'charlie-unknown@example.com',
    password: 'SecurePass123',
    unknownField: 'value'
  };

  const res = await client.post('/auth/register', { json: payload });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.unknownField, 'NOT_ALLOWED');
});

test('register duplicate email (case-insensitive) returns 409 EMAIL_TAKEN', async () => {
  const client = api.client();
  
  const res1 = await client.post('/auth/register', {
    json: {
      displayName: 'David',
      email: 'david-dup@example.com',
      password: 'SecurePass123'
    }
  });
  assert.equal(res1.status, 201);

  const res2 = await client.post('/auth/register', {
    json: {
      displayName: 'David2',
      email: 'DAVID-DUP@EXAMPLE.COM',
      password: 'SecurePass123'
    }
  });
  assert.equal(res2.status, 409);
  assert.equal(res2.body.error.code, 'EMAIL_TAKEN');
  assert.equal(res2.body.error.fields.email, 'TAKEN');
});

test('register validation errors (short password, bad email, missing displayName)', async () => {
  const client = api.client();

  // Short password
  let res = await client.post('/auth/register', {
    json: {
      displayName: 'User',
      email: 'user-short-pass@example.com',
      password: 'short'
    }
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.password, 'TOO_SHORT');

  // Bad email
  res = await client.post('/auth/register', {
    json: {
      displayName: 'User',
      email: 'not-an-email',
      password: 'SecurePass123'
    }
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.email, 'INVALID_EMAIL');

  // Missing displayName
  res = await client.post('/auth/register', {
    json: {
      email: 'user-no-name@example.com',
      password: 'SecurePass123'
    }
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.displayName, 'REQUIRED');
});

test('login with good credentials returns 200', async () => {
  const client = api.client();

  // Register first
  await client.post('/auth/register', {
    json: {
      displayName: 'Eve',
      email: 'eve@example.com',
      password: 'SecurePass123'
    }
  });

  // Create a new client (no session)
  const client2 = api.client();
  const res = await client2.post('/auth/login', {
    json: { email: 'eve@example.com', password: 'SecurePass123' }
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.user);
  assert.equal(res.body.user.email, 'eve@example.com');
  assert.equal(res.body.user.role, 'resident');
});

test('login with bad password returns 401 INVALID_CREDENTIALS', async () => {
  const client = api.client();

  // Register first
  await client.post('/auth/register', {
    json: {
      displayName: 'Frank',
      email: 'frank-bad@example.com',
      password: 'SecurePass123'
    }
  });

  // Try login with wrong password
  const client2 = api.client();
  const res = await client2.post('/auth/login', {
    json: { email: 'frank-bad@example.com', password: 'WrongPassword' }
  });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
});

test('login with unknown email returns 401 INVALID_CREDENTIALS', async () => {
  const client = api.client();
  const res = await client.post('/auth/login', {
    json: { email: 'nonexist-999@example.com', password: 'SomePassword123' }
  });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
});

test('login with inactive user returns 401 INVALID_CREDENTIALS', async () => {
  // Create inactive user
  await api.createUser({
    email: 'inactive-user@example.com',
    displayName: 'Inactive User',
    active: false,
    password: 'SecurePass123'
  });

  const client = api.client();
  const res = await client.post('/auth/login', {
    json: { email: 'inactive-user@example.com', password: 'SecurePass123' }
  });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
});

test('missing session on requireAuth route returns 401', async () => {
  // Create a mini express app with the ctx and requireAuth middleware
  const app = express();
  const ctx = { config: api.config, models: api.models, now: () => new Date() };

  app.use(authenticate(ctx));
  app.get('/protected', requireAuth, asyncRoute((req, res) => {
    res.status(200).json({ ok: true });
  }));
  app.use((err, req, res, next) => {
    res.status(err.status || 401).json({ error: { code: err.code } });
  });

  // Start server
  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/protected`, {
      headers: { origin: api.config.allowedOrigins[0] }
    });
    assert.equal(res.status, 401);
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('requireRole checks authorization (401 if signed out, 403 if role not allowed)', async () => {
  const app = express();
  const ctx = { config: api.config, models: api.models, now: () => new Date() };

  app.use(authenticate(ctx));
  app.get('/officer-only', requireRole('officer'), asyncRoute((req, res) => {
    res.status(200).json({ ok: true });
  }));

  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: { code: err.code } });
  });

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = server.address().port;
    
    // Not signed in
    let res = await fetch(`http://127.0.0.1:${port}/officer-only`, {
      headers: { origin: api.config.allowedOrigins[0] }
    });
    assert.equal(res.status, 401);

    // Signed in as resident (wrong role)
    const client = api.client();
    await client.post('/auth/register', {
      json: {
        displayName: 'Resident',
        email: 'resident@example.com',
        password: 'SecurePass123'
      }
    });

    const cookie = [...client.cookies.entries()][0];
    res = await fetch(`http://127.0.0.1:${port}/officer-only`, {
      headers: {
        cookie: `${cookie[0]}=${cookie[1]}`,
        origin: api.config.allowedOrigins[0]
      }
    });
    assert.equal(res.status, 403);
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('logout revokes session, clears cookie, returns 204', async () => {
  const client = api.client();

  // Register
  await client.post('/auth/register', {
    json: {
      displayName: 'Grace',
      email: 'grace@example.com',
      password: 'SecurePass123'
    }
  });

  // Logout
  const res = await client.post('/auth/logout', { json: {} });
  assert.equal(res.status, 204);

  // Cookie should be cleared
  assert.ok(!client.cookies.has('civicfix.sid'));
});

test('deactivating user in DB makes next request treated as signed out', async () => {
  const client = api.client();

  // Register
  const res1 = await client.post('/auth/register', {
    json: {
      displayName: 'Henry',
      email: 'henry-deact@example.com',
      password: 'SecurePass123'
    }
  });

  // Deactivate user
  await api.models.User.updateOne(
    { _id: res1.body.user.id },
    { active: false }
  );

  // Try to get session
  const res2 = await client.get('/auth/session');
  assert.equal(res2.status, 200);
  assert.equal(res2.body.user, null);
});

test('tampered JWT is treated as signed out', async () => {
  const client = api.client();

  // Register
  await client.post('/auth/register', {
    json: {
      displayName: 'Iris',
      email: 'iris-tamper@example.com',
      password: 'SecurePass123'
    }
  });

  // Tamper with cookie
  const cookie = [...client.cookies.entries()][0];
  client.cookies.set(cookie[0], cookie[1] + 'tampered');

  // Try to get session
  const res = await client.get('/auth/session');
  assert.equal(res.status, 200);
  assert.equal(res.body.user, null);
});

test('CSRF: authenticated POST without x-csrf-token returns 403 CSRF_FAILED', async () => {
  const client = api.client();

  // Register
  await client.post('/auth/register', {
    json: {
      displayName: 'Jack',
      email: 'jack-csrf@example.com',
      password: 'SecurePass123'
    }
  });

  // Create a mini app to test CSRF
  const app = express();
  const ctx = { config: api.config, models: api.models, now: () => new Date() };

  app.use(authenticate(ctx));
  app.post('/test', (req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: { code: err.code } });
  });

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = server.address().port;
    
    // Send POST with cookie but no CSRF token
    const cookie = [...client.cookies.entries()][0];
    const res = await fetch(`http://127.0.0.1:${port}/test`, {
      method: 'POST',
      headers: {
        cookie: `${cookie[0]}=${cookie[1]}`,
        origin: api.config.allowedOrigins[0]
      }
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.error.code, 'CSRF_FAILED');
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('CSRF: POST with wrong Origin returns 403 ORIGIN_REJECTED', async () => {
  const app = express();
  const ctx = { config: api.config, models: api.models, now: () => new Date() };

  app.use(authenticate(ctx));
  app.post('/test', (req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: { code: err.code } });
  });

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = server.address().port;
    
    // Send POST with disallowed origin
    const res = await fetch(`http://127.0.0.1:${port}/test`, {
      method: 'POST',
      headers: {
        origin: 'http://evil.com'
      }
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.error.code, 'ORIGIN_REJECTED');
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('login with disallowed Origin returns 403 ORIGIN_REJECTED', async () => {
  const client = api.client();
  
  const res = await client.post('/auth/login', {
    json: { email: 'any-evil@example.com', password: 'password' },
    origin: 'http://evil.com'
  });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'ORIGIN_REJECTED');
});

test('login throttle: failures are limited, successes are not counted', async () => {
  const limited = await startTestApi({ env: { CIVICFIX_LOGIN_FAILURE_LIMIT: '3' } });
  try {
    await limited.createUser({ email: 'throttle-ok@example.com' });
    const client = limited.client();
    // Successful logins never consume the failure budget.
    for (let i = 0; i < 5; i++) assert.equal((await client.post('/auth/login', { json: { email: 'throttle-ok@example.com', password: 'password123' } })).status, 200);
    for (let i = 0; i < 3; i++) {
      const res = await client.post('/auth/login', { json: { email: 'throttle-ok@example.com', password: 'wrong-password' } });
      assert.equal(res.status, 401, `failure ${i} should be 401`);
    }
    const blocked = await client.post('/auth/login', { json: { email: 'throttle-ok@example.com', password: 'password123' } });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'RATE_LIMITED');
  } finally { await limited.stop(); }
});

test('provisionOfficer creates officer, second call idempotent', async () => {
  const { provisionOfficer } = await import('../../src/civicfix/auth/provision.js');

  // First call
  const result1 = await provisionOfficer(api.models, {
    email: 'officer-prov-1@example.com',
    displayName: 'Officer Name',
    password: 'SecurePass123'
  });
  assert.ok(result1.created);
  assert.equal(result1.user.role, 'officer');
  assert.equal(result1.user.email, 'officer-prov-1@example.com');

  // Second call (idempotent)
  const result2 = await provisionOfficer(api.models, {
    email: 'officer-prov-1@example.com',
    displayName: 'Updated Name',
    password: 'NewPassword123'
  });
  assert.ok(!result2.created);
  assert.equal(result2.user.email, 'officer-prov-1@example.com');
  assert.equal(result2.user.displayName, 'Updated Name');

  // Officer should be able to log in with new password
  const client = api.client();
  const res = await client.post('/auth/login', {
    json: { email: 'officer-prov-1@example.com', password: 'NewPassword123' }
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.role, 'officer');
});

test('provisionOfficer refuses to promote existing resident', async () => {
  const { provisionOfficer } = await import('../../src/civicfix/auth/provision.js');

  // Create resident
  await api.createUser({
    email: 'resident-prov-no@example.com',
    displayName: 'Resident',
    role: 'resident'
  });

  // Try to provision officer with same email
  try {
    await provisionOfficer(api.models, {
      email: 'resident-prov-no@example.com',
      displayName: 'Officer',
      password: 'SecurePass123'
    });
    assert.fail('Should have thrown');
  } catch (err) {
    assert.ok(err.message.includes('Cannot promote resident'));
  }
});

test('register throttle: limited per IP per hour', async () => {
  const limited = await startTestApi({ env: { CIVICFIX_REGISTER_LIMIT_PER_HOUR: '2' } });
  try {
    const client = limited.client();
    for (let i = 0; i < 2; i++) {
      const res = await limited.client().post('/auth/register', { json: { displayName: `Reg ${i}`, email: `reg-throttle-${i}@example.com`, password: 'SecurePass123' } });
      assert.equal(res.status, 201);
    }
    const res = await client.post('/auth/register', { json: { displayName: 'Reg 3', email: 'reg-throttle-3@example.com', password: 'SecurePass123' } });
    assert.equal(res.status, 429);
    assert.equal(await limited.models.User.countDocuments({ email: 'reg-throttle-3@example.com' }), 0);
  } finally { await limited.stop(); }
});

test('session endpoint returns a usable CSRF token after reload', async () => {
  const client = api.client();
  await client.post('/auth/register', { json: { displayName: 'Reload User', email: 'reload@example.com', password: 'SecurePass123' } });
  client.csrf = null; // simulate a page reload: only the HttpOnly cookie survives
  const session = await client.get('/auth/session');
  assert.equal(session.body.user.email, 'reload@example.com');
  assert.ok(session.body.csrfToken, 'csrfToken must be returned for signed-in session');
  const logout = await client.post('/auth/logout');
  assert.equal(logout.status, 204);
});

test('register response has no passwordHash or token in body', async () => {
  const client = api.client();
  const res = await client.post('/auth/register', {
    json: {
      displayName: 'NoSecrets',
      email: 'nosecrets@example.com',
      password: 'SecurePass123'
    }
  });
  assert.equal(res.status, 201);
  assert.ok(!res.body.user.passwordHash);
  assert.ok(!res.body.token);
  assert.equal(res.body.user.role, 'resident');
});

test('signed-out logout returns 204', async () => {
  const client = api.client();
  const res = await client.post('/auth/logout', { json: {} });
  assert.equal(res.status, 204);
});

test('GET /auth/session when signed out returns null user and null csrfToken', async () => {
  const client = api.client();
  const res = await client.get('/auth/session');
  assert.equal(res.status, 200);
  assert.equal(res.body.user, null);
  assert.equal(res.body.csrfToken, null);
});

test('phone validation allows valid formats', async () => {
  const client = api.client();
  const res = await client.post('/auth/register', {
    json: {
      displayName: 'UserPhoneGood',
      email: 'user-phone-good@example.com',
      password: 'SecurePass123',
      phone: '+1 (555) 123-4567'
    }
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.phone, '+1 (555) 123-4567');
});

test('phone validation rejects invalid characters', async () => {
  const client = api.client();
  const res = await client.post('/auth/register', {
    json: {
      displayName: 'UserPhoneBad',
      email: 'user-phone-bad@example.com',
      password: 'SecurePass123',
      phone: 'abc!@#$'
    }
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.phone, 'INVALID');
});
