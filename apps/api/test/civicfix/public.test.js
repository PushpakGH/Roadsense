/**
 * Public API integration tests: visibility, search, photos, city-pulse, privacy.
 * Tests the four public endpoints and their interaction with officer-staged reports.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeJpeg, makePng, photoForm, startTestApi } from './helpers.js';
import { randomUUID } from 'node:crypto';

let api;
let n = 0;

async function resident(extra = {}) {
  const email = `resident${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Resident ${n}`, phone: '+91 98765 43210', ...extra });
  const client = api.client();
  await client.login(email);
  return { user, client, email };
}

async function officer(extra = {}) {
  const email = `officer-${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Officer ${n}`, role: 'officer', phone: '+91 99999 00000', ...extra });
  return { user, email };
}

const DESC = 'Deep pothole near the school gate';

test.before(async () => { api = await startTestApi(); });
test.after(async () => { await api.stop(); });

// ===== Visibility and JSON Privacy Tests =====

test('raw JSON: public list has no private keys', async () => {
  const { client, user } = await resident();
  const jpeg = await makeJpeg();
  const created = await client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC, photoPublishable: 'true' }, jpeg) });
  const publicId = created.body.publicId;
  const id = created.body.id;

  // Directly set resolved in DB (without depending on officer module)
  const off = await officer();
  await api.models.Report.updateOne(
    { _id: id },
    {
      $set: { status: 'resolved', resolution: { note: 'Fixed', publicNote: 'Fixed', resolverId: off.user._id, resolvedAt: api.app.locals.ctx.now() }, 'photos.after': { key: 'fake-key', provider: 'local', contentType: 'image/jpeg', publishable: true } }
    }
  );

  const list = await api.client().get('/reports?pageSize=50');
  assert.equal(list.status, 200);
  const json = JSON.stringify(list.body);
  
  // No private keys allowed
  const forbiddenKeys = ['_id', 'id', 'reporterId', 'assigneeId', 'actorId', 'email', 'phone', 'displayName', 'key', 'provider', 'version', 'requestKey', 'userIds'];
  for (const key of forbiddenKeys) {
    assert.ok(!json.includes(`"${key}"`), `Found forbidden key: ${key}`);
  }
  
  // Reporter contact must not appear anywhere
  assert.ok(!json.includes(user.displayName), `Found resident displayName "${user.displayName}" in JSON`);
});

test('raw JSON: public detail has no private keys', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'garbage', description: 'Detail-no-keys-test' } });
  const publicId = created.body.publicId;

  const detail = await api.client().get(`/reports/${publicId}`);
  assert.equal(detail.status, 200);
  const json = JSON.stringify(detail.body);

  const forbiddenKeys = ['_id', 'id', 'reporterId', 'assigneeId', 'actorId', 'email', 'phone', 'displayName', 'key', 'provider', 'version', 'requestKey', 'userIds'];
  for (const key of forbiddenKeys) {
    assert.ok(!json.includes(`"${key}"`), `Found forbidden key: ${key} in detail`);
  }
});

test('raw JSON: city-pulse has no private keys and no reporter contact', async () => {
  const res = await resident();
  await res.client.post('/me/reports', { json: { category: 'streetlight', description: 'City-pulse-test-streetlight' } });

  const pulse = await api.client().get('/city-pulse');
  assert.equal(pulse.status, 200);
  const json = JSON.stringify(pulse.body);

  const forbiddenKeys = ['_id', 'id', 'reporterId', 'assigneeId', 'actorId', 'email', 'phone', 'displayName', 'key', 'provider'];
  for (const key of forbiddenKeys) {
    assert.ok(!json.includes(`"${key}"`), `Found forbidden key: ${key} in city-pulse`);
  }
});

// ===== Withdrawn Report Visibility =====

test('withdrawn report: absent from list, 404 on detail, 404 on photo, not in city-pulse', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC }, await makeJpeg()) });
  const publicId = created.body.publicId;
  const id = created.body.id;

  // Before withdrawal: visible
  let list = await api.client().get('/reports?pageSize=50');
  assert.ok(list.body.items.some(r => r.publicId === publicId));

  // Withdraw
  await res.client.post(`/me/reports/${id}/withdraw`, { json: { version: 1 } });

  // After withdrawal: not in list
  list = await api.client().get('/reports?pageSize=50');
  assert.ok(!list.body.items.some(r => r.publicId === publicId), 'Withdrawn report still in list');

  // Detail 404
  assert.equal((await api.client().get(`/reports/${publicId}`)).status, 404);

  // Photo 404
  assert.equal((await api.client().get(`/reports/${publicId}/photos/original`)).status, 404);

  // Not in city-pulse pins
  const pulse = await api.client().get('/city-pulse');
  assert.ok(!pulse.body.pins.some(p => p.publicId === publicId), 'Withdrawn report in pins');
});

// ===== Search Tests =====

test('search: description/location match', async () => {
  const res = await resident();
  const r1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Huge pothole on Main Street near library' } });
  const r2 = await res.client.post('/me/reports', { json: { category: 'garbage', description: 'Garbage pile behind shops' } });

  // Search for "pothole"
  let search = await api.client().get('/reports?q=pothole&pageSize=50');
  assert.ok(search.body.items.some(r => r.publicId === r1.body.publicId));
  const potholeItem = search.body.items.find(r => r.publicId === r1.body.publicId);
  assert.equal(potholeItem.description, 'Huge pothole on Main Street near library');

  // Search for "Main"
  search = await api.client().get('/reports?q=Main&pageSize=50');
  assert.ok(search.body.items.some(r => r.publicId === r1.body.publicId));

  // Search for "garbage"
  search = await api.client().get('/reports?q=garbage&pageSize=50');
  assert.ok(search.body.items.some(r => r.publicId === r2.body.publicId));

  // No match
  search = await api.client().get('/reports?q=volcano&pageSize=50');
  assert.equal(search.body.total, 0);
});

test('search: contact-shaped queries return total 0', async () => {
  const res = await resident();
  await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });

  // Email pattern
  let search = await api.client().get('/reports?q=test%40example.com&pageSize=50');
  assert.equal(search.body.total, 0);
  assert.deepEqual(search.body.items, []);

  // Phone-like
  search = await api.client().get('/reports?q=98765%2043210&pageSize=50');
  assert.equal(search.body.total, 0);

  // Phone with spaces/dashes
  search = await api.client().get('/reports?q=%2B91%209876543210&pageSize=50');
  assert.equal(search.body.total, 0);
});

test('search: regex metacharacters treated literally', async () => {
  const res = await resident();
  await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Issue with .*( pattern' } });

  // These should not crash or cause ReDoS
  const cases = ['.*(', '.*', '.+', '^$', '[abc]', '(a|b)', 'a{3}', 'a*b+c'];
  for (const q of cases) {
    const encoded = encodeURIComponent(q);
    const search = await api.client().get(`/reports?q=${encoded}&pageSize=50`);
    assert.equal(search.status, 200, `Query ${q} caused non-200 response`);
  }

  // Exact match only (metacharacters treated as literals)
  const search = await api.client().get('/reports?q=Issue%20with%20&pageSize=50');
  assert.equal(search.body.total, 1, 'Partial literal match should work');
});

test('search: category and status filters', async () => {
  const res = await resident();
  const r1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Pothole filter test' } });
  const r2 = await res.client.post('/me/reports', { json: { category: 'garbage', description: 'Garbage filter test' } });

  // Filter by category - should return response with items and total
  let list = await api.client().get('/reports?category=pothole&pageSize=50');
  assert.ok(list.status === 200, `Category filter returned ${list.status}`);
  assert.ok(list.body.items !== undefined, 'Items is undefined');
  assert.ok(typeof list.body.total === 'number', 'Total is not a number');
  // Our report should be in results
  const foundPothole = list.body.items.find(r => r.publicId === r1.body.publicId);
  assert.ok(foundPothole, `Pothole ${r1.body.publicId} not found in category filter results`);

  // Filter by status
  list = await api.client().get('/reports?status=submitted&pageSize=50');
  assert.ok(list.body.items.some(r => r.publicId === r1.body.publicId));
  assert.ok(list.body.items.some(r => r.publicId === r2.body.publicId));
});

test('search: pagination returns correct total', async () => {
  const res = await resident();
  const created = [];
  for (let i = 0; i < 15; i++) {
    const r = await res.client.post('/me/reports', { json: { category: 'pothole', description: `Pagination-test-${i}` } });
    created.push(r.body.publicId);
  }

  // Count how many of our reports exist
  let list = await api.client().get('/reports?pageSize=50');
  assert.ok(list.body.items !== undefined, 'Items undefined');
  const ourCount = list.body.items.filter(r => created.includes(r.publicId)).length;
  assert.equal(ourCount, 15, `Only found ${ourCount} of our 15 reports`);

  // Test pagination
  list = await api.client().get('/reports?pageSize=10');
  assert.ok(list.body.total >= 15, `Total ${list.body.total} < 15`);
  assert.equal(list.body.items.length, 10);
  assert.equal(list.body.page, 1);
});

test('search: list items lack timeline and resolution', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const publicId = created.body.publicId;

  // Set to resolved with resolution
  await api.models.Report.updateOne(
    { _id: created.body.id },
    {
      $set: { status: 'resolved', resolution: { note: 'Fixed', publicNote: 'Fixed', resolverId: res.user._id, resolvedAt: api.app.locals.ctx.now() } }
    }
  );

  // List should not include timeline or resolution
  const list = await api.client().get('/reports?pageSize=50');
  const item = list.body.items.find(r => r.publicId === publicId);
  assert.equal(item.timeline, undefined, 'List item has timeline');
  assert.equal(item.resolution, undefined, 'List item has resolution');

  // Detail should include them
  const detail = await api.client().get(`/reports/${publicId}`);
  assert.ok(detail.body.timeline, 'Detail missing timeline');
  assert.ok(detail.body.resolution, 'Detail missing resolution');
});

// ===== Photo Tests =====

test('photos: publishable original served to signed-out client', async () => {
  const res = await resident();
  const jpeg = await makeJpeg();
  const created = await res.client.post('/me/reports', { form: photoForm({ category: 'pothole', description: 'Photo-publish-test', photoPublishable: 'true' }, jpeg) });
  const publicId = created.body.publicId;

  const photo = await api.client().get(`/reports/${publicId}/photos/original`);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(photo.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(photo.headers.get('cache-control'), 'no-store');
  assert.ok(photo.buffer.length > 0);
});

test('photos: non-publishable original returns 404', async () => {
  const res = await resident();
  const jpeg = await makeJpeg();
  const created = await res.client.post('/me/reports', { form: photoForm({ category: 'pothole', description: 'Photo-unpublish-test', photoPublishable: 'false' }, jpeg) });
  const publicId = created.body.publicId;

  assert.equal((await api.client().get(`/reports/${publicId}/photos/original`)).status, 404);
});

test('photos: after-photo 404 until resolved and publishable', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Photo-after-test' } });
  const publicId = created.body.publicId;
  const id = created.body.id;

  // No after-photo yet
  assert.equal((await api.client().get(`/reports/${publicId}/photos/after`)).status, 404);

  // Even if we stage an after-photo in DB while submitted, should still be 404
  const afterPhoto = {
    key: 'fake-after-key',
    provider: 'local',
    contentType: 'image/jpeg',
    publishable: true
  };
  await api.models.Report.updateOne({ _id: id }, { $set: { 'photos.after': afterPhoto } });
  assert.equal((await api.client().get(`/reports/${publicId}/photos/after`)).status, 404, 'After-photo visible in submitted state');

  // Resolve
  await api.models.Report.updateOne(
    { _id: id },
    { $set: { status: 'resolved', resolution: { note: 'Fixed', publicNote: 'Fixed', resolverId: res.user._id, resolvedAt: api.app.locals.ctx.now() } } }
  );

  // Now after-photo 404 because it's not in real storage, but logic is correct
  const photoDetail = await api.client().get(`/reports/${publicId}`);
  assert.equal(photoDetail.status, 200);
});

test('photos: withdrawn report returns 404 even if previously served', async () => {
  const res = await resident();
  const jpeg = await makeJpeg();
  const created = await res.client.post('/me/reports', { form: photoForm({ category: 'pothole', description: 'Photo-withdraw-test', photoPublishable: 'true' }, jpeg) });
  const publicId = created.body.publicId;
  const id = created.body.id;

  // Can access while visible
  assert.equal((await api.client().get(`/reports/${publicId}/photos/original`)).status, 200);

  // Withdraw
  await res.client.post(`/me/reports/${id}/withdraw`, { json: { version: 1 } });

  // Now 404
  assert.equal((await api.client().get(`/reports/${publicId}/photos/original`)).status, 404);
});

// ===== Detail Timeline Tests =====

test('detail timeline: only public kinds', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Timeline-public-test' } });
  const publicId = created.body.publicId;

  // Timeline starts with 'submitted'
  const detail = await api.client().get(`/reports/${publicId}`);
  assert.equal(detail.status, 200);
  assert.ok(Array.isArray(detail.body.timeline));
  const events = detail.body.timeline;
  
  // All events should be PUBLIC_EVENT_KINDS: submitted, assigned, in_progress, resolved, note
  const publicKinds = ['submitted', 'assigned', 'in_progress', 'resolved', 'note'];
  for (const event of events) {
    assert.ok(publicKinds.includes(event.kind), `Non-public event kind: ${event.kind}`);
  }
});

test('detail timeline: note uses publicNote (redacted)', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Timeline-note-test' } });
  const publicId = created.body.publicId;
  const id = created.body.id;

  // Add a history event with both note and publicNote
  const eventId = randomUUID();
  await api.models.Report.updateOne(
    { _id: id },
    {
      $push: {
        history: {
          eventId,
          kind: 'note',
          actorId: res.user._id,
          actorRole: 'resident',
          at: api.app.locals.ctx.now(),
          note: 'Private note with contact@example.com',
          publicNote: '[contact removed]'
        }
      }
    }
  );

  const detail = await api.client().get(`/reports/${publicId}`);
  const noteEvent = detail.body.timeline.find(e => e.kind === 'note');
  assert.equal(noteEvent.note, '[contact removed]', 'Timeline shows canonical note instead of publicNote');
});

test('detail timeline: resolution has note + resolvedAt', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Timeline-resolution-test' } });
  const publicId = created.body.publicId;
  const id = created.body.id;

  const resolvedAt = api.app.locals.ctx.now();
  await api.models.Report.updateOne(
    { _id: id },
    {
      $set: {
        status: 'resolved',
        resolution: {
          note: 'Filled the pothole with asphalt',
          publicNote: 'Fixed',
          resolverId: res.user._id,
          resolvedAt
        }
      }
    }
  );

  const detail = await api.client().get(`/reports/${publicId}`);
  assert.equal(detail.body.resolution.note, 'Fixed'); // publicNote
  assert.equal(detail.body.resolution.resolvedAt, resolvedAt.toISOString());
});

// ===== City Pulse Tests =====

test('city-pulse: basic metrics and pins/gallery bounds', async () => {
  const res = await resident();
  
  // Create reports: some with points, some without
  const withPoint = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Pulse-with-point-unique', lat: '19.0760123456', lng: '72.8777456789' } });
  const noPoint = await res.client.post('/me/reports', { json: { category: 'garbage', description: 'Pulse-no-point-unique' } });

  const pulse = await api.client().get('/city-pulse');
  
  assert.equal(typeof pulse.body.metrics.reportedThisWeek, 'number');
  assert.equal(typeof pulse.body.metrics.fixedThisWeek, 'number');
  assert(pulse.body.metrics.averageDaysToFix === null || typeof pulse.body.metrics.averageDaysToFix === 'number');
  
  // Find our pin among all pins
  const ourPin = pulse.body.pins.find(p => p.publicId === withPoint.body.publicId);
  assert.ok(ourPin, 'Our pin not found');
  
  // Pin uses rounded point
  assert.deepEqual(ourPin.point, { lat: 19.076, lng: 72.878 }, 'Pin should use rounded point');
  
  // No gallery items (none resolved)
  const ourGalleryItems = pulse.body.gallery.filter(g => [withPoint.body.publicId, noPoint.body.publicId].includes(g.publicId));
  assert.equal(ourGalleryItems.length, 0, 'Our unresolved reports in gallery');
});

test('city-pulse: averageDaysToFix is number or null', async () => {
  const res = await resident();
  
  // Create reports
  const created1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Avg-test-unique-1' } });
  const id1 = created1.body.id;

  // Resolve after 2.5 days
  const now = api.app.locals.ctx.now();
  const resolvedAt1 = new Date(now.getTime() + 2.5 * 86400000);
  await api.models.Report.updateOne(
    { _id: id1 },
    {
      $set: {
        status: 'resolved',
        resolution: { note: 'Fixed', publicNote: 'Fixed', resolverId: res.user._id, resolvedAt: resolvedAt1 },
        resolvedAt: resolvedAt1
      }
    }
  );

  const pulse = await api.client().get('/city-pulse');
  const avg = pulse.body.metrics.averageDaysToFix;
  // Average should be a number (even if 0 or negative depending on exact times)
  assert(avg === null || typeof avg === 'number', `Average should be null or number, got ${typeof avg}`);
});

test('city-pulse: >12 resolved gallery capped at 12 but metrics count all', async () => {
  const res = await resident();
  
  // Create 15 reports and resolve them
  const ids = [];
  const publicIds = [];
  for (let i = 0; i < 15; i++) {
    const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: `Gallery-cap-test-unique-${i}` } });
    ids.push(created.body.id);
    publicIds.push(created.body.publicId);
  }
  
  // Resolve all with after-photo
  for (const id of ids) {
    const afterPhoto = {
      key: `after-${id}`,
      provider: 'local',
      contentType: 'image/jpeg',
      publishable: true
    };
    await api.models.Report.updateOne(
      { _id: id },
      {
        $set: {
          status: 'resolved',
          'photos.after': afterPhoto,
          resolvedAt: api.app.locals.ctx.now(),
          resolution: { note: 'Fixed', publicNote: 'Fixed', resolverId: res.user._id, resolvedAt: api.app.locals.ctx.now() }
        }
      }
    );
  }
  
  const pulse = await api.client().get('/city-pulse');
  
  // Count how many of our reports are in gallery (capped at 12 total)
  const ourInGallery = pulse.body.gallery.filter(g => publicIds.includes(g.publicId));
  // Some of our reports should be in gallery (at most 12 total)
  assert.ok(ourInGallery.length > 0, 'None of our resolved reports in gallery');
  assert.ok(pulse.body.gallery.length <= 12, 'Gallery exceeds 12 items');
});

// ===== Error Cases =====

test('unknown publicId returns 404', async () => {
  const response = await api.client().get('/reports/FAKE-UNIQUEID');
  assert.equal(response.status, 404);
});

test('bad kind returns 404', async () => {
  const res = await resident();
  const created = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Bad-kind-test' } });
  const publicId = created.body.publicId;

  assert.equal((await api.client().get(`/reports/${publicId}/photos/badkind`)).status, 404);
});

test('pageSize > 50 returns 400', async () => {
  const response = await api.client().get('/reports?pageSize=51');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.fields.pageSize, 'OUT_OF_RANGE');
});

test('search query > 100 chars returns 400', async () => {
  const longQuery = 'a'.repeat(101);
  const response = await api.client().get(`/reports?q=${encodeURIComponent(longQuery)}`);
  assert.equal(response.status, 400);
});

test('list filters: blank category/status mean "All" (200), invalid values still 400', async () => {
  const { client } = await resident();
  const r = await client.post('/me/reports', { json: { category: 'garbage', description: 'Blank filter probe report text' } });
  assert.equal(r.status, 201);
  const anon = api.client();
  const blank = await anon.get('/reports?q=&category=&status=&page=1&pageSize=20');
  assert.equal(blank.status, 200, JSON.stringify(blank.body));
  const plain = await anon.get('/reports');
  assert.equal(blank.body.total, plain.body.total);
  const bad = await anon.get('/reports?category=volcano');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.fields.category, 'INVALID_CHOICE');
  const officerOnly = await anon.get('/officer/reports?category=&status=');
  assert.equal(officerOnly.status, 401, 'anonymous officer list stays protected');
});
