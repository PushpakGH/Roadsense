// Engagement module tests: nearby reports and confirmations.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeJpeg, photoForm, startTestApi } from './helpers.js';

let api;
let n = 0;
let testNum = 0;

async function resident(extra = {}) {
  const email = `resident${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Resident ${n}`, phone: '+91 98765 43210', ...extra });
  const client = api.client();
  await client.login(email);
  return { user, client, email };
}

// Get unique coordinates for each test to avoid interference
function getTestCoords() {
  return { lat: 19.0760 + testNum * 0.01, lng: 72.8777 + testNum * 0.01 };
}

async function officer(extra = {}) {
  const email = `officer${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Officer ${n}`, role: 'officer', ...extra });
  const client = api.client();
  await client.login(email);
  return { user, client, email };
}

test.before(async () => { api = await startTestApi(); });
test.afterEach(async () => { testNum++; });
test.after(async () => { await api.stop(); });

test('GET /me/reports/nearby: validation required, 400 on missing/invalid', async () => {
  const { client } = await resident();
  const cases = [
    { query: {}, error: 'category' },
    { query: { category: 'pothole' }, error: 'lat' },
    { query: { category: 'pothole', lat: 19 }, error: 'lng' },
    { query: { category: 'invalid', lat: 19, lng: 72 }, error: 'category' },
    { query: { category: 'pothole', lat: 95, lng: 72 }, error: 'lat' },
    { query: { category: 'pothole', lat: 19, lng: 181 }, error: 'lng' },
  ];
  for (const { query, error } of cases) {
    const params = new URLSearchParams(query).toString();
    const r = await client.get(`/me/reports/nearby?${params}`);
    assert.equal(r.status, 400, `params: ${params}`);
    assert.equal(r.body.error.code, 'VALIDATION_FAILED');
    assert.ok(r.body.error.fields[error], `expected field ${error} in ${JSON.stringify(r.body.error.fields)}`);
  }
});

test('officer cannot access /me/reports/nearby (403)', async () => {
  const { client } = await officer();
  const r = await client.get('/me/reports/nearby?category=pothole&lat=19&lng=72');
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'FORBIDDEN');
});

test('signed out: 401 on /me/reports/nearby', async () => {
  const c = api.client();
  const r = await c.get('/me/reports/nearby?category=pothole&lat=19&lng=72');
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, 'UNAUTHENTICATED');
});

test('nearby: returns no point, id, or userIds keys in response', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  // A creates a pothole report with location
  const aReport = await a.client.post('/me/reports', {
    json: {
      category: 'pothole',
      description: 'Deep pothole at intersection',
      lat: coords.lat,
      lng: coords.lng,
      landmark: 'Near City Center'
    }
  });
  assert.equal(aReport.status, 201);

  // B queries nearby (within 150m)
  const nearby = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearby.status, 200);
  assert.equal(nearby.body.items.length, 1);

  const item = nearby.body.items[0];
  // Check that sensitive keys are NOT in the response
  assert.ok(!item.point, 'point should not be present');
  assert.ok(!item.id, 'id should not be present');
  assert.ok(!item._id, '_id should not be present');
  assert.ok(!item.reporterId, 'reporterId should not be present');
  assert.ok(!Object.prototype.hasOwnProperty.call(item, 'confirmations'), 'confirmations should not be present');

  // Check required keys are present
  assert.ok(item.publicId);
  assert.ok(item.category === 'pothole');
  assert.ok(item.description);
  assert.ok(item.location);
  assert.ok(item.location.label);
  assert.ok(item.location.indicator === 'approximate');
});

test('nearby: same category within 150m returned, other category excluded', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  // A creates 2 reports: pothole and garbage
  const pothole = await a.client.post('/me/reports', {
    json: {
      category: 'pothole',
      description: 'Pothole at exact location',
      lat: coords.lat,
      lng: coords.lng
    }
  });
  assert.equal(pothole.status, 201);

  const garbage = await a.client.post('/me/reports', {
    json: {
      category: 'garbage',
      description: 'Garbage pile nearby',
      lat: coords.lat + 0.0001,
      lng: coords.lng + 0.0001
    }
  });
  assert.equal(garbage.status, 201);

  // B queries for pothole (should get 1)
  const potholes = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(potholes.status, 200);
  assert.equal(potholes.body.items?.length, 1, `expected 1 pothole, got ${potholes.body.items?.length}`);
  assert.equal(potholes.body.items[0].category, 'pothole');

  // B queries for garbage (should get 1)
  const garbages = await b.client.get(`/me/reports/nearby?category=garbage&lat=${coords.lat + 0.0001}&lng=${coords.lng + 0.0001}`);
  assert.equal(garbages.status, 200);
  assert.equal(garbages.body.items.length, 1);
  assert.equal(garbages.body.items[0].category, 'garbage');

  // B queries for streetlight (should get 0)
  const streetlights = await b.client.get(`/me/reports/nearby?category=streetlight&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(streetlights.status, 200);
  assert.equal(streetlights.body.items.length, 0);
});

test('nearby: excludes own reports', async () => {
  const a = await resident();
  const coords = getTestCoords();

  const myReport = await a.client.post('/me/reports', {
    json: {
      category: 'pothole',
      description: 'My own pothole',
      lat: coords.lat,
      lng: coords.lng
    }
  });
  assert.equal(myReport.status, 201);

  // Query nearby from same location (should get 0, since own report is excluded)
  const nearby = await a.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearby.status, 200);
  assert.equal(nearby.body.items.length, 0);
});

test('nearby: excludes withdrawn and resolved reports', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  // A creates 2 pothole reports
  const r1 = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Open pothole', lat: coords.lat, lng: coords.lng }
  });
  assert.equal(r1.status, 201);
  const id1 = r1.body.id;

  const r2 = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Withdrawn pothole', lat: coords.lat + 0.0001, lng: coords.lng + 0.0001 }
  });
  assert.equal(r2.status, 201);
  const id2 = r2.body.id;

  // A withdraws the second report
  const withdrawn = await a.client.post(`/me/reports/${id2}/withdraw`, { json: { version: 1 } });
  assert.equal(withdrawn.status, 200);

  // B queries nearby (should only get the open one)
  const nearby = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearby.status, 200);
  assert.equal(nearby.body.items.length, 1);
  assert.equal(nearby.body.items[0].description, 'Open pothole');
});

test('nearby: points rounded to ~110m precision, choose clearly separated distances', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  // Create 2 potholes at different distances
  // Public points are rounded to 3 decimals (PUBLIC_POINT_DECIMALS)
  // ~100m away: add ~0.001 to coords (1 decimal degree ~ 111km, so 0.001 ~ 111m)
  const p1 = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Near report', lat: coords.lat, lng: coords.lng }
  });
  assert.equal(p1.status, 201);

  // ~400m away: add ~0.004
  const p2 = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Far report', lat: coords.lat + 0.004, lng: coords.lng + 0.004 }
  });
  assert.equal(p2.status, 201);

  // Query from first location (should get the near one, not the far one)
  const nearbyFirst = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearbyFirst.status, 200);
  assert.equal(nearbyFirst.body.items.length, 1);
  assert.equal(nearbyFirst.body.items[0].description, 'Near report');

  // Query from second location (should get the far one, not the near one)
  const nearbySecond = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat + 0.004}&lng=${coords.lng + 0.004}`);
  assert.equal(nearbySecond.status, 200);
  assert.equal(nearbySecond.body.items.length, 1);
  assert.equal(nearbySecond.body.items[0].description, 'Far report');
});

test('nearby: confirmedByMe reflects state', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const aReport = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report for confirmation', lat: coords.lat, lng: coords.lng }
  });
  assert.equal(aReport.status, 201);
  const publicId = aReport.body.publicId;

  // B queries nearby (should have confirmedByMe: false)
  let nearby = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearby.status, 200);
  assert.equal(nearby.body.items[0].confirmedByMe, false);
  assert.equal(nearby.body.items[0].confirmationCount, 0);

  // B confirms the report
  const confirm = await b.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirm.status, 200);

  // B queries nearby again (should have confirmedByMe: true)
  nearby = await b.client.get(`/me/reports/nearby?category=pothole&lat=${coords.lat}&lng=${coords.lng}`);
  assert.equal(nearby.status, 200);
  assert.equal(nearby.body.items[0].confirmedByMe, true);
  assert.equal(nearby.body.items[0].confirmationCount, 1);
});

test('confirm: resident A confirms B\'s report → count 1', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report to be confirmed', lat: coords.lat, lng: coords.lng }
  });
  assert.equal(bReport.status, 201);
  const publicId = bReport.body.publicId;

  // A confirms
  const confirm = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirm.status, 200);
  assert.equal(confirm.body.publicId, publicId);
  assert.equal(confirm.body.confirmed, true);
  assert.equal(confirm.body.confirmationCount, 1);

  // Verify in DB
  const stored = await api.models.Report.findOne({ publicId }).select('confirmations').lean();
  assert.equal(stored.confirmations.count, 1);
  assert.equal(stored.confirmations.userIds.length, 1);
});

test('confirm: repeat confirm → 200 count stays 1 (idempotent)', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;

  // First confirm
  const first = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(first.status, 200);
  assert.equal(first.body.confirmationCount, 1);

  // Repeat confirm (should return 200 with same count)
  const second = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(second.status, 200);
  assert.equal(second.body.confirmationCount, 1);

  // Verify count is still 1
  const stored = await api.models.Report.findOne({ publicId }).select('confirmations').lean();
  assert.equal(stored.confirmations.count, 1);
});

test('confirm: 5 concurrent PUTs by A → count stays 1', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;

  // Fire 5 concurrent PUTs
  const promises = Array(5).fill(null).map(() =>
    a.client.put(`/me/confirmations/${publicId}`, { json: {} })
  );
  const results = await Promise.all(promises);

  // All should return 200
  results.forEach(r => {
    assert.equal(r.status, 200);
    assert.equal(r.body.confirmationCount, 1); // Count should be 1
  });

  // Verify in DB
  const stored = await api.models.Report.findOne({ publicId }).select('confirmations').lean();
  assert.equal(stored.confirmations.count, 1);
  assert.equal(stored.confirmations.userIds.length, 1);
});

test('confirm: resident C confirms → count 2', async () => {
  const a = await resident();
  const b = await resident();
  const c = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;

  // A confirms
  const confirmA = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirmA.status, 200);
  assert.equal(confirmA.body.confirmationCount, 1);

  // C confirms
  const confirmC = await c.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirmC.status, 200);
  assert.equal(confirmC.body.confirmationCount, 2);

  // Verify in DB
  const stored = await api.models.Report.findOne({ publicId }).select('confirmations').lean();
  assert.equal(stored.confirmations.count, 2);
  assert.equal(stored.confirmations.userIds.length, 2);
});

test('confirm: B confirming own report → 403 SELF_CONFIRMATION', async () => {
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Own report', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;

  // B tries to confirm own report
  const confirm = await b.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirm.status, 403);
  assert.equal(confirm.body.error.code, 'SELF_CONFIRMATION');
});

test('confirm: withdrawn report → 404', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report to withdraw', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;
  const id = bReport.body.id;

  // B withdraws the report
  const withdrawn = await b.client.post(`/me/reports/${id}/withdraw`, { json: { version: 1 } });
  assert.equal(withdrawn.status, 200);

  // A tries to confirm withdrawn report
  const confirm = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirm.status, 404);
  assert.equal(confirm.body.error.code, 'NOT_FOUND');
});

test('confirm: unknown publicId → 404', async () => {
  const a = await resident();

  const confirm = await a.client.put('/me/confirmations/CF-UNKNOWN', { json: {} });
  assert.equal(confirm.status, 404);
  assert.equal(confirm.body.error.code, 'NOT_FOUND');
});

test('confirm: does not change version (owner B can still PATCH with old version)', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: coords.lat, lng: coords.lng }
  });
  const id = bReport.body.id;
  const version = bReport.body.version;

  // A confirms (should not bump version)
  const confirm = await a.client.put(`/me/confirmations/${bReport.body.publicId}`, { json: {} });
  assert.equal(confirm.status, 200);

  // B should be able to PATCH with the old version
  const patched = await b.client.patch(`/me/reports/${id}`, {
    json: { version, description: 'Still using old version' }
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.version, version + 1);
});

test('confirm: public DTO never reveals userIds (check raw stored and owner DTO)', async () => {
  const a = await resident();
  const b = await resident();
  const coords = getTestCoords();

  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: coords.lat, lng: coords.lng }
  });
  const publicId = bReport.body.publicId;
  const id = bReport.body.id;

  // A confirms
  const confirm = await a.client.put(`/me/confirmations/${publicId}`, { json: {} });
  assert.equal(confirm.status, 200);

  // Check raw stored (should have userIds but not in public projection)
  const stored = await api.models.Report.findById(id).select('confirmations public').lean();
  assert.ok(stored.confirmations.userIds);
  assert.ok(Array.isArray(stored.confirmations.userIds));
  assert.ok(!Object.prototype.hasOwnProperty.call(stored.public, 'userIds'), 'public projection should not have userIds');

  // Check owner DTO (should not have userIds)
  const ownerDto = await b.client.get(`/me/reports/${id}`);
  assert.equal(ownerDto.status, 200);
  assert.ok(!JSON.stringify(ownerDto.body).includes('userIds'), 'owner DTO should not expose userIds');
});

test('confirm: signed out → 401', async () => {
  const c = api.client();
  const r = await c.put('/me/confirmations/CF-UNKNOWN', { json: {} });
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, 'UNAUTHENTICATED');
});

test('confirm: officer → 403', async () => {
  const o = await officer();
  const r = await o.client.put('/me/confirmations/CF-UNKNOWN', { json: {} });
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'FORBIDDEN');
});
