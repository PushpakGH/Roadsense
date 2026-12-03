import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestApi, Client } from './helpers.js';
import { createApp } from '../../src/civicfix/app.js';
import { createRateLimiter } from '../../src/civicfix/auth/rate-limit.js';
import { connectModels, disconnectModels } from '../../src/civicfix/models.js';

test('auth failure budget is shared by separate server instances', async t => {
  const h = await startTestApi({ env: { CIVICFIX_LOGIN_FAILURE_LIMIT: '2' } });
  t.after(() => h.stop());
  await h.createUser({ email: 'shared@example.test' });
  const client = h.client();
  for (let i = 0; i < 2; i++) assert.equal((await client.post('/auth/login', { json: { email: 'shared@example.test', password: 'incorrect' } })).status, 401);
  const app2 = await createApp(h.config, { models: h.models });
  const server = await new Promise(resolve => { const s = app2.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const second = new Client(`http://127.0.0.1:${server.address().port}/api`);
  const denied = await second.post('/auth/login', { json: { email: 'shared@example.test', password: 'password123' } });
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  assert.match(denied.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
});

test('shared counters consume atomically, protect identities and expire without waiting for TTL', async t => {
  const h = await startTestApi(); t.after(() => h.stop());
  const options = { model: h.models.RateLimit, scope: 'test', secret: h.config.jwt.secret, limit: 3, windowMs: 1000 };
  const a = createRateLimiter(options), b = createRateLimiter(options);
  const now = 100000, key = 'private@example.test';
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).consume(key, now)));
  assert.equal(results.filter(Boolean).length, 3);
  assert.equal(await a.blocked(key, now), true);
  assert.equal(await b.blocked(key, now + 1000), false);
  assert.equal(await b.consume(key, now + 1000), true);
  const rows = await h.models.RateLimit.find().lean();
  assert.equal(rows.length, 2);
  assert.equal(rows.find(row => row.count === 20).count, 20);
  assert.ok(!JSON.stringify(rows).includes(key));
  assert.ok(rows.every(row => /^[0-9a-f]{64}$/.test(row._id)));
  const indexes = await h.models.RateLimit.collection.indexes();
  assert.ok(indexes.some(index => index.expireAfterSeconds === 0 && index.key.resetAt === 1));
});

test('registration trims before validation and rejects blank names; login bounds password input', async t => {
  const h = await startTestApi(); t.after(() => h.stop());
  const client = h.client();
  const blank = await client.post('/auth/register', { json: { email: 'blank@example.test', displayName: '  ', password: 'password123' } });
  assert.equal(blank.status, 400); assert.equal(blank.body.error.fields.displayName, 'TOO_SHORT');
  const valid = await client.post('/auth/register', { json: { email: '  TRIM@example.test  ', displayName: '  Test Resident  ', password: 'password123' } });
  assert.equal(valid.status, 201); assert.equal(valid.body.user.email, 'trim@example.test');
  assert.equal(valid.body.user.displayName, 'Test Resident');
  const long = await h.client().post('/auth/login', { json: { email: 'trim@example.test', password: 'x'.repeat(129) } });
  assert.equal(long.status, 400); assert.equal(long.body.error.fields.password, 'TOO_LONG');
  const invalid = await h.client().post('/auth/login', { json: { email: 123, password: 'abc' } });
  assert.equal(invalid.status, 400); assert.equal(invalid.body.error.fields.email, 'INVALID');
});

test('database reconnect preserves independently managed indexes', async t => {
  const h = await startTestApi(); t.after(() => h.stop());
  await h.models.Report.collection.createIndex({ demoFixture: 1 }, { name: 'managed_outside_app' });
  await disconnectModels(h.config.mongoUri);
  const reconnected = await connectModels(h.config.mongoUri);
  const indexes = await reconnected.Report.collection.indexes();
  assert.ok(indexes.some(index => index.name === 'managed_outside_app'));
});


test('city pulse returns bounded screened descriptions and location labels, never private text or contact', async t => {
  const h = await startTestApi(); t.after(() => h.stop());
  await h.createUser({ email: 'pin@example.test', displayName: 'Private Identity' });
  const client = h.client(); await client.login('pin@example.test');
  const created = await client.post('/me/reports', { json: { category: 'pothole', description: 'Visible damaged road near the school crossing', landmark: 'School crossing', lat: 19.0760123, lng: 72.8777456 } });
  assert.equal(created.status, 201);
  await h.models.Report.updateOne({ _id: created.body.id }, { $set: { description: 'Private canonical description pin@example.test', 'public.description': 'Screened public excerpt '.repeat(20), 'public.locationLabel': 'School crossing' } });
  const result = await h.client().get('/city-pulse');
  const pin = result.body.pins.find(pin => pin.publicId === created.body.publicId);
  assert.deepEqual(Object.keys(pin).sort(), ['category','description','locationLabel','point','publicId','status']);
  assert.equal(pin.description.length, 240);
  assert.ok(pin.description.startsWith('Screened public excerpt'));
  assert.equal(pin.locationLabel, 'School crossing');
  assert.deepEqual(pin.point, { lat: 19.076, lng: 72.878 });
  assert.ok(!JSON.stringify(result.body.pins).includes('Private'));
  assert.ok(!JSON.stringify(result.body.pins).includes('pin@example.test'));
});
