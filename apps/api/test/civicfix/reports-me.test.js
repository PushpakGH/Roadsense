// Resident report integration tests: auth guards, create variants, photos, ownership, versioned edits,
// withdrawal, concurrency and privacy of the stored public projection. Disposable in-memory DB only.
import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { makeJpeg, photoForm, startTestApi } from './helpers.js';

let api;
let n = 0;
async function resident(extra = {}) {
  const email = `resident${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Resident ${n}`, phone: '+91 98765 43210', ...extra });
  const client = api.client();
  await client.login(email);
  return { user, client, email };
}
const DESC = 'Deep pothole near the school gate';

test.before(async () => { api = await startTestApi(); });
test.after(async () => { await api.stop(); });

test('signed out: 401 on read and write (with allowed origin)', async () => {
  const c = api.client();
  assert.equal((await c.get('/me/reports')).status, 401);
  const r = await c.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, 'UNAUTHENTICATED');
});

test('officer cannot use resident routes (403)', async () => {
  await api.createUser({ email: 'officer-me@example.com', role: 'officer' });
  const c = api.client();
  await c.login('officer-me@example.com');
  assert.equal((await c.get('/me/reports')).status, 403);
  assert.equal((await c.post('/me/reports', { json: { category: 'pothole', description: DESC } })).status, 403);
});

test('create text-only report with no location → unknown indicator, submitted event, owner actions', async () => {
  const { client } = await resident();
  const r = await client.post('/me/reports', { json: { category: 'garbage', description: 'Garbage pile not collected for a week' } });
  assert.equal(r.status, 201);
  assert.match(r.body.publicId, /^CF-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.equal(r.body.status, 'submitted');
  assert.equal(r.body.version, 1);
  assert.equal(r.body.location.indicator, 'unknown');
  assert.equal(r.body.location.label, 'Unknown location');
  assert.deepEqual(r.body.allowedActions, ['edit', 'withdraw']);
  assert.equal(r.body.timeline.length, 1);
  assert.equal(r.body.timeline[0].kind, 'submitted');
  assert.equal(r.body.publication.eligible, true);
});

test('create with pin only (multipart strings) and landmark only', async () => {
  const { client } = await resident();
  const pin = await client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC, lat: '19.0760123', lng: '72.8777456' }) });
  assert.equal(pin.status, 201, JSON.stringify(pin.body));
  assert.equal(pin.body.location.indicator, 'approximate');
  assert.deepEqual(pin.body.location.point, { lat: 19.0760123, lng: 72.8777456 });
  assert.equal(pin.body.location.label, 'Pinned location');
  const stored = await api.models.Report.findById(pin.body.id).lean();
  assert.deepEqual(stored.public.point.coordinates, [72.878, 19.076], 'public point is rounded');

  const lm = await client.post('/me/reports', { json: { category: 'streetlight', description: 'Streetlight flickering all night', landmark: 'Opposite City Library' } });
  assert.equal(lm.status, 201);
  assert.equal(lm.body.location.indicator, 'approximate');
  assert.equal(lm.body.location.label, 'Opposite City Library');
  assert.equal(lm.body.location.point, null);
});

test('validation errors return stable field codes and create nothing', async () => {
  const { client, user } = await resident();
  const cases = [
    [{ category: 'pothole', description: 'short' }, 'description', 'TOO_SHORT'],
    [{ category: 'volcano', description: DESC }, 'category', 'INVALID_CHOICE'],
    [{ category: 'pothole', description: DESC, lat: 19 }, 'lng', 'REQUIRED'],
    [{ category: 'pothole', description: DESC, lat: 95, lng: 72 }, 'lat', 'OUT_OF_RANGE'],
    [{ category: 'pothole', description: DESC, lat: '12abc', lng: '72' }, 'lat', 'INVALID'],
    [{ category: 'pothole', description: DESC, status: 'resolved' }, 'status', 'NOT_ALLOWED'],
    [{ description: DESC }, 'category', 'REQUIRED']
  ];
  for (const [json, field, code] of cases) {
    const r = await client.post('/me/reports', { json });
    assert.equal(r.status, 400, JSON.stringify(json));
    assert.equal(r.body.error.code, 'VALIDATION_FAILED');
    assert.equal(r.body.error.fields[field], code, `${JSON.stringify(json)} → ${JSON.stringify(r.body.error.fields)}`);
  }
  assert.equal(await api.models.Report.countDocuments({ reporterId: user._id }), 0);
});

test('requestKey replay returns the same report (200) and stores one', async () => {
  const { client, user } = await resident();
  const body = { category: 'water_leak', description: 'Water leaking from main pipe', requestKey: 'draft-123' };
  const first = await client.post('/me/reports', { json: body });
  const [second, third] = await Promise.all([client.post('/me/reports', { json: body }), client.post('/me/reports', { json: body })]);
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(third.status, 200);
  assert.equal(second.body.id, first.body.id);
  assert.equal(await api.models.Report.countDocuments({ reporterId: user._id }), 1);
});

test('photo upload: EXIF stripped, owner can read, publishable flag kept, no storage key leaked', async () => {
  const { client } = await resident();
  const jpeg = await makeJpeg();
  assert.ok((await sharp(jpeg).metadata()).exif, 'fixture has EXIF');
  const r = await client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC, photoPublishable: 'true' }, jpeg) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.photos.original.publishable, true);
  assert.equal(r.body.photos.original.url, `/api/me/reports/${r.body.id}/photos/original`);
  assert.ok(!JSON.stringify(r.body).includes('civicfix/reports/'), 'no storage key in DTO');
  const photo = await client.get(`/me/reports/${r.body.id}/photos/original`);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(photo.headers.get('cache-control'), 'no-store');
  assert.equal(photo.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await sharp(photo.buffer).metadata()).exif, undefined);
  assert.equal((await client.get(`/me/reports/${r.body.id}/photos/after`)).status, 404);
});

test('invalid photo → 400 field photo, no report and no orphan media', async () => {
  const { client, user } = await resident();
  const r = await client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC }, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), { filename: 'x.jpg' }) });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.fields.photo, 'INVALID_PHOTO');
  assert.equal(await api.models.Report.countDocuments({ reporterId: user._id }), 0);
});

test('resident B gets 404 for A\'s report, photo, edit and withdraw', async () => {
  const a = await resident();
  const b = await resident();
  const r = await a.client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC }, await makeJpeg()) });
  const id = r.body.id;
  assert.equal((await b.client.get(`/me/reports/${id}`)).status, 404);
  assert.equal((await b.client.get(`/me/reports/${id}/photos/original`)).status, 404);
  assert.equal((await b.client.patch(`/me/reports/${id}`, { json: { version: 1, description: 'Hijacked description text' } })).status, 404);
  assert.equal((await b.client.post(`/me/reports/${id}/withdraw`, { json: { version: 1 } })).status, 404);
  assert.equal((await b.client.get('/me/reports')).body.total, 0);
  assert.equal((await a.client.get(`/me/reports/${id}`)).body.version, 1, 'A\'s report untouched');
  assert.equal((await a.client.get('/me/reports/not-an-id')).status, 404);
});

test('edit: version bump, edited event, stale version 409, photo replace and remove', async () => {
  const { client } = await resident();
  const created = (await client.post('/me/reports', { form: photoForm({ category: 'pothole', description: DESC }, await makeJpeg()) })).body;
  const oldKey = (await api.models.Report.findById(created.id).lean()).photos.original.key;

  const edited = await client.patch(`/me/reports/${created.id}`, { form: photoForm({ version: '1', description: 'Pothole has grown wider overnight', landmark: 'Near bus stop 4' }, await makeJpeg({ width: 40 })) });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(edited.body.version, 2);
  assert.equal(edited.body.description, 'Pothole has grown wider overnight');
  assert.equal(edited.body.location.label, 'Near bus stop 4');
  assert.equal(edited.body.timeline.at(-1).kind, 'edited');
  const stored = await api.models.Report.findById(created.id).lean();
  assert.notEqual(stored.photos.original.key, oldKey);
  assert.equal(await api.app.locals.ctx.media.get(oldKey), null, 'superseded photo cleaned up');

  const stale = await client.patch(`/me/reports/${created.id}`, { json: { version: 1, description: 'Stale edit should not apply' } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, 'VERSION_CONFLICT');

  const removed = await client.patch(`/me/reports/${created.id}`, { json: { version: 2, removePhoto: true } });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.photos.original, null);
  assert.equal(await api.app.locals.ctx.media.get(stored.photos.original.key), null);

  const missingVersion = await client.patch(`/me/reports/${created.id}`, { json: { description: 'No version supplied here' } });
  assert.equal(missingVersion.status, 400);
  assert.equal(missingVersion.body.error.fields.version, 'REQUIRED');
});

test('withdraw: terminal, hides from public projection, double withdraw and edit-after-withdraw 409', async () => {
  const { client } = await resident();
  const created = (await client.post('/me/reports', { json: { category: 'garbage', description: 'Overflowing bin on 5th street' } })).body;
  const w = await client.post(`/me/reports/${created.id}/withdraw`, { json: { version: 1 } });
  assert.equal(w.status, 200);
  assert.equal(w.body.status, 'withdrawn');
  assert.deepEqual(w.body.allowedActions, []);
  assert.equal(w.body.publication.eligible, false);
  assert.deepEqual(w.body.timeline.map(e => e.kind), ['submitted', 'withdrawn']);
  const again = await client.post(`/me/reports/${created.id}/withdraw`, { json: { version: 2 } });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'INVALID_TRANSITION');
  const edit = await client.patch(`/me/reports/${created.id}`, { json: { version: 2, description: 'Editing after withdrawal' } });
  assert.equal(edit.status, 409);
  assert.equal((await client.get(`/me/reports/${created.id}`)).body.status, 'withdrawn', 'owner still reads retained record');
});

test('concurrent edit + withdraw on the same version: exactly one wins, history consistent', async () => {
  const { client } = await resident();
  const created = (await client.post('/me/reports', { json: { category: 'pothole', description: DESC } })).body;
  const [edit, withdraw] = await Promise.all([
    client.patch(`/me/reports/${created.id}`, { json: { version: 1, description: 'Concurrent edit description' } }),
    client.post(`/me/reports/${created.id}/withdraw`, { json: { version: 1 } })
  ]);
  assert.deepEqual([edit.status, withdraw.status].sort(), [200, 409]);
  const stored = await api.models.Report.findById(created.id).lean();
  assert.equal(stored.version, 2);
  assert.equal(stored.history.length, 2);
});

test('list: owner-scoped pagination, newest first, status filter, page size cap', async () => {
  const { client } = await resident();
  for (let i = 0; i < 3; i++) await client.post('/me/reports', { json: { category: 'pothole', description: `Pothole number ${i} on the road` } });
  const p1 = await client.get('/me/reports?page=1&pageSize=2');
  assert.equal(p1.status, 200);
  assert.equal(p1.body.total, 3);
  assert.equal(p1.body.items.length, 2);
  assert.equal(p1.body.items[0].description, 'Pothole number 2 on the road');
  const p2 = await client.get('/me/reports?page=2&pageSize=2');
  assert.equal(p2.body.items.length, 1);
  assert.equal((await client.get('/me/reports?status=withdrawn')).body.total, 0);
  assert.equal((await client.get('/me/reports?pageSize=51')).status, 400);
  assert.equal((await client.get('/me/reports')).body.pageSize, 20);
});

test('privacy: reporter contact in text is redacted from the stored public projection', async () => {
  const { client, email } = await resident();
  const r = await client.post('/me/reports', { json: { category: 'water_leak', description: `Leak near my house, call me on 98765 43210 or mail ${email}`, landmark: `Flat of ${email}` } });
  assert.equal(r.status, 201);
  const stored = await api.models.Report.findById(r.body.id).lean();
  const publicJson = JSON.stringify(stored.public);
  assert.ok(!publicJson.includes(email), publicJson);
  assert.ok(!publicJson.includes('98765'), publicJson);
  assert.ok(!/43210/.test(publicJson), publicJson);
  assert.equal(stored.public.eligible, true);
  // Owner still sees their canonical text.
  assert.ok(r.body.description.includes('98765 43210'));
});

test('edit location: blank landmark clears it, absent keeps it, clearLocation keeps same-body text', async () => {
  const { client } = await resident();
  const created = (await client.post('/me/reports', { json: { category: 'pothole', description: DESC, landmark: 'Old landmark', area: 'Old area', lat: 19.076, lng: 72.877 } })).body;
  assert.equal(created.location.landmark, 'Old landmark');

  // Absent landmark/area keep stored values (photo-free JSON edit of the description only).
  const kept = await client.patch(`/me/reports/${created.id}`, { json: { version: 1, description: 'Pothole edit one, text changed' } });
  assert.equal(kept.status, 200, JSON.stringify(kept.body));
  assert.equal(kept.body.location.landmark, 'Old landmark');

  // Multipart blank landmark clears only the landmark; the pin and area stay.
  const blanked = await client.patch(`/me/reports/${created.id}`, { form: photoForm({ version: '2', landmark: '' }) });
  assert.equal(blanked.status, 200, JSON.stringify(blanked.body));
  assert.equal(blanked.body.location.landmark, undefined);
  assert.equal(blanked.body.location.area, 'Old area');
  assert.ok(blanked.body.location.point);

  // clearLocation removes the pin and stored text, but values sent in the same body are kept.
  const cleared = await client.patch(`/me/reports/${created.id}`, { json: { version: 3, clearLocation: true, landmark: 'Kept landmark' } });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.body));
  assert.equal(cleared.body.location.point, null);
  assert.equal(cleared.body.location.landmark, 'Kept landmark');
  assert.equal(cleared.body.location.area, undefined);
  assert.equal(cleared.body.location.indicator, 'approximate');

  // clearLocation with nothing else clears everything (existing behaviour).
  const all = await client.patch(`/me/reports/${created.id}`, { json: { version: 4, clearLocation: true } });
  assert.equal(all.status, 200, JSON.stringify(all.body));
  assert.equal(all.body.location.landmark, undefined);
  assert.equal(all.body.location.indicator, 'unknown');
  assert.equal(all.body.location.label, 'Unknown location');
});
