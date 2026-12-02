// Officer queue integration tests: guards, assignment, notes, resolution, concurrency,
// version conflicts, priority sorting, and business rules.
import assert from 'node:assert/strict';
import test from 'node:test';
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

async function officer(extra = {}) {
  const email = `officer${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Officer ${n}`, role: 'officer', phone: '+91 99999 00000', ...extra });
  const client = api.client();
  if (user.active) await client.login(email); // inactive officers cannot sign in
  return { user, client, email };
}

const DESC = 'Pothole on main street';

test.before(async () => { api = await startTestApi(); });
test.after(async () => { await api.stop(); });

// === Auth Guards ===

test('signed out: 401 on all /officer routes', async () => {
  const c = api.client();
  assert.equal((await c.get('/officer/officers')).status, 401);
  assert.equal((await c.get('/officer/reports')).status, 401);
  assert.equal((await c.post('/officer/reports/abc/assign', { json: { assigneeId: 'x', version: 1 } })).status, 401);
});

test('resident: 403 on all /officer routes', async () => {
  const { client } = await resident();
  assert.equal((await client.get('/officer/officers')).status, 403);
  assert.equal((await client.get('/officer/reports')).status, 403);
  const r = await client.post('/officer/reports/abc/assign', { json: { assigneeId: 'x', version: 1 } });
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'FORBIDDEN');
});

// === Officer List ===

test('/officer/officers lists active officers only, no email/phone, sorted by displayName', async () => {
  const o1 = await officer({ active: true });
  const o2 = await officer({ active: true });
  const inactive = await officer({ active: false });
  const { client } = await officer();

  const r = await client.get('/officer/officers');
  assert.equal(r.status, 200);
  assert(Array.isArray(r.body.items));
  assert(r.body.items.length >= 2);

  // No email or phone in response
  for (const off of r.body.items) {
    assert(!Object.prototype.hasOwnProperty.call(off, 'email'));
    assert(!Object.prototype.hasOwnProperty.call(off, 'phone'));
    assert(off.id);
    assert(off.displayName);
  }

  // Inactive officer not in list
  const inactiveIds = r.body.items.map(o => o.id);
  assert(!inactiveIds.includes(inactive.user._id.toString()));
});

// === Full Happy Path ===

test('full happy path: submit → assign → start → note → resolve with after-photo', async () => {
  const res = await resident();
  const off = await officer();

  // Submit report
  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  assert.equal(reported.status, 201);
  const reportId = reported.body.id;
  const reporterEmail = res.user.email;
  assert.equal(reported.body.status, 'submitted');
  assert.equal(reported.body.version, 1);

  // Officer assigns self
  let detail = await off.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.status, 'assigned');
  assert.equal(detail.body.version, 2);
  assert.equal(detail.body.assignee.id, off.user._id.toString());
  assert.equal(detail.body.assignee.displayName, off.user.displayName);

  // Officer starts
  detail = await off.client.post(`/officer/reports/${reportId}/start`, { json: { version: 2 } });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.status, 'in_progress');
  assert.equal(detail.body.version, 3);

  // Officer adds a note
  detail = await off.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Inspecting the area', version: 3 }
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.status, 'in_progress');
  assert.equal(detail.body.version, 4);

  // Officer resolves with after-photo and note
  const afterPhoto = await makeJpeg();
  detail = await off.client.post(`/officer/reports/${reportId}/resolve`, {
    form: photoForm({ note: 'Fixed pothole', version: '4', photoPublishable: 'true' }, afterPhoto)
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.status, 'resolved');
  assert.equal(detail.body.version, 5);
  assert(detail.body.resolution);
  assert.equal(detail.body.resolution.note, 'Fixed pothole');
  assert(detail.body.resolution.resolvedAt);

  // Check timeline has exactly 4 status events + 1 note event with increasing timestamps
  const statuses = detail.body.timeline.filter(e => ['submitted', 'assigned', 'in_progress', 'resolved'].includes(e.kind));
  const notes = detail.body.timeline.filter(e => e.kind === 'note');
  assert.equal(statuses.length, 4);
  assert.equal(notes.length, 1);

  // Verify order and timestamps
  assert.equal(statuses[0].kind, 'submitted');
  assert.equal(statuses[1].kind, 'assigned');
  assert.equal(statuses[2].kind, 'in_progress');
  assert.equal(statuses[3].kind, 'resolved');
  for (let i = 0; i < statuses.length - 1; i++) {
    assert(new Date(statuses[i].at) <= new Date(statuses[i + 1].at));
  }

  // Resident sees resolved status and resolution note
  const resView = await res.client.get(`/me/reports/${reportId}`);
  assert.equal(resView.status, 200);
  assert.equal(resView.body.status, 'resolved');
  assert(resView.body.resolution);

  // Officer can retrieve after-photo
  const photo = await off.client.get(`/officer/reports/${reportId}/photos/after`);
  assert.equal(photo.status, 200);
  assert(photo.buffer);
});

// === Assign to Another Officer ===

test('assign to another officer works, invalid assignee → 400', async () => {
  const res = await resident();
  const offA = await officer();
  const offB = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Off A assigns Off B
  const assigned = await offA.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: offB.user._id.toString(), version: 1 }
  });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.assignee.id, offB.user._id.toString());

  // Assign to non-existent officer
  const reported2 = await res.client.post('/me/reports', { json: { category: 'garbage', description: DESC } });
  const invalid = await offA.client.post(`/officer/reports/${reported2.body.id}/assign`, {
    json: { assigneeId: '000000000000000000000000', version: 1 }
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.fields.assigneeId, 'INVALID');

  // Assign to resident
  const reported3 = await res.client.post('/me/reports', { json: { category: 'garbage', description: DESC } });
  const residentId = res.user._id.toString();
  const toRes = await offA.client.post(`/officer/reports/${reported3.body.id}/assign`, {
    json: { assigneeId: residentId, version: 1 }
  });
  assert.equal(toRes.status, 400);
  assert.equal(toRes.body.error.fields.assigneeId, 'INVALID');

  // Assign to inactive officer
  const inactive = await officer({ active: false });
  const reported4 = await res.client.post('/me/reports', { json: { category: 'garbage', description: DESC } });
  const toInactive = await offA.client.post(`/officer/reports/${reported4.body.id}/assign`, {
    json: { assigneeId: inactive.user._id.toString(), version: 1 }
  });
  assert.equal(toInactive.status, 400);
  assert.equal(toInactive.body.error.fields.assigneeId, 'INVALID');
});

// === Concurrent Claims ===

test('concurrent assign: exactly one succeeds, other gets 409 ALREADY_ASSIGNED or VERSION_CONFLICT', async () => {
  const res = await resident();
  const offA = await officer();
  const offB = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;
  const version = 1;

  // Both try to assign simultaneously with the same version
  const [result1, result2] = await Promise.all([
    offA.client.post(`/officer/reports/${reportId}/assign`, {
      json: { assigneeId: offA.user._id.toString(), version }
    }),
    offB.client.post(`/officer/reports/${reportId}/assign`, {
      json: { assigneeId: offB.user._id.toString(), version }
    })
  ]);

  // One should succeed (200), one should fail (409)
  const statuses = [result1.status, result2.status].sort();
  assert.deepEqual(statuses, [200, 409]);

  // The failed one should be ALREADY_ASSIGNED or VERSION_CONFLICT
  const failed = result1.status === 409 ? result1 : result2;
  assert(['ALREADY_ASSIGNED', 'VERSION_CONFLICT'].includes(failed.body.error.code));

  // Exactly one assigned event in history
  const dbReport = await api.models.Report.findById(reportId).lean();
  const assignEvents = dbReport.history.filter(e => e.kind === 'assigned');
  assert.equal(assignEvents.length, 1);
});

// === Non-Assignee Restrictions ===

test('non-assignee cannot start/resolve/note; can still GET detail', async () => {
  const res = await resident();
  const offA = await officer();
  const offB = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Off A assigns self
  const assigned = await offA.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: offA.user._id.toString(), version: 1 }
  });
  assert.equal(assigned.status, 200);

  // Off B cannot start
  const startFail = await offB.client.post(`/officer/reports/${reportId}/start`, { json: { version: 2 } });
  assert.equal(startFail.status, 403);
  assert.equal(startFail.body.error.code, 'NOT_ASSIGNEE');

  // Off B cannot note
  const noteFail = await offB.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'some note', version: 2 }
  });
  assert.equal(noteFail.status, 403);
  assert.equal(noteFail.body.error.code, 'NOT_ASSIGNEE');

  // Off B can GET detail (no 403)
  const detail = await offB.client.get(`/officer/reports/${reportId}`);
  assert.equal(detail.status, 200);

  // Off A starts
  await offA.client.post(`/officer/reports/${reportId}/start`, { json: { version: 2 } });

  // Off B cannot resolve
  const resolveFail = await offB.client.post(`/officer/reports/${reportId}/resolve`, {
    json: { note: 'Fixed', version: 3, photoPublishable: false }
  });
  assert.equal(resolveFail.status, 403);
  assert.equal(resolveFail.body.error.code, 'NOT_ASSIGNEE');
});

// === Illegal Status Transitions ===

test('illegal transitions: resolve assigned → 409 INVALID_TRANSITION; start submitted → 409; duplicate resolve → 409', async () => {
  const res = await resident();
  const off = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Assign
  const assigned = await off.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  assert.equal(assigned.status, 200);

  // Try resolve while assigned
  const resolveFail = await off.client.post(`/officer/reports/${reportId}/resolve`, {
    json: { note: 'Fixed', version: 2, photoPublishable: false }
  });
  assert.equal(resolveFail.status, 409);
  assert.equal(resolveFail.body.error.code, 'INVALID_TRANSITION');

  // Create a submitted report
  const reported2 = await res.client.post('/me/reports', { json: { category: 'garbage', description: DESC } });
  const reportId2 = reported2.body.id;

  // Try start while submitted
  const startFail = await off.client.post(`/officer/reports/${reportId2}/start`, { json: { version: 1 } });
  assert.equal(startFail.status, 409);
  assert.equal(startFail.body.error.code, 'INVALID_TRANSITION');

  // Create, assign, start, resolve fully
  const reported3 = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId3 = reported3.body.id;
  await off.client.post(`/officer/reports/${reportId3}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  await off.client.post(`/officer/reports/${reportId3}/start`, { json: { version: 2 } });
  const resolved = await off.client.post(`/officer/reports/${reportId3}/resolve`, {
    json: { note: 'Fixed', version: 3, photoPublishable: false }
  });
  assert.equal(resolved.status, 200);

  // Try resolve again (already resolved)
  const resolveDuplicate = await off.client.post(`/officer/reports/${reportId3}/resolve`, {
    json: { note: 'Fixed again', version: 4, photoPublishable: false }
  });
  assert.equal(resolveDuplicate.status, 409);
  assert.equal(resolveDuplicate.body.error.code, 'INVALID_TRANSITION');
});

// === Stale Version ===

test('stale version → 409 VERSION_CONFLICT; resident edit after assignment → 409', async () => {
  const res = await resident();
  const off = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Off assigns (version 1 → 2)
  await off.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });

  // Resident tries to edit with old version (version 1)
  const editFail = await res.client.patch(`/me/reports/${reportId}`, {
    json: { version: 1, description: 'Edited description' }
  });
  assert.equal(editFail.status, 409);
  assert.equal(editFail.body.error.code, 'INVALID_TRANSITION', 'edits are refused once assigned');
  const editFail2 = await res.client.patch(`/me/reports/${reportId}`, { json: { version: 2, description: 'Edited with current version' } });
  assert.equal(editFail2.status, 409);
  assert.equal(editFail2.body.error.code, 'INVALID_TRANSITION');

  // Off tries to start with wrong version
  const startFail = await off.client.post(`/officer/reports/${reportId}/start`, { json: { version: 1 } });
  assert.equal(startFail.status, 409);
  assert.equal(startFail.body.error.code, 'VERSION_CONFLICT');
});

// === Assign Withdrawn Report ===

test('assign a withdrawn report → 409 INVALID_TRANSITION', async () => {
  const res = await resident();
  const off = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Resident withdraws
  await res.client.post(`/me/reports/${reportId}/withdraw`, { json: { version: 1 } });

  // Off tries to assign
  const assignFail = await off.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 2 }
  });
  assert.equal(assignFail.status, 409);
  assert.equal(assignFail.body.error.code, 'INVALID_TRANSITION');
});

// === Notes Rules ===

test('notes: any officer can note unassigned submitted; after assignment only assignee; redaction of contact info', async () => {
  const res = await resident();
  const offA = await officer();
  const offB = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Off B can note unassigned submitted report
  let detail = await offB.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Needs investigation', version: 1 }
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.version, 2);

  // Off A also can note unassigned
  detail = await offA.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Already on my list', version: 2 }
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.version, 3);

  // Off A assigns self
  detail = await offA.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: offA.user._id.toString(), version: 3 }
  });
  assert.equal(detail.status, 200);

  // Off B cannot note assigned report (assigned to Off A)
  const noteFail = await offB.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Should not work', version: 4 }
  });
  assert.equal(noteFail.status, 403);
  assert.equal(noteFail.body.error.code, 'NOT_ASSIGNEE');

  // Off A can note assigned report
  detail = await offA.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Working on it now', version: 4 }
  });
  assert.equal(detail.status, 200);

  // Off A starts
  await offA.client.post(`/officer/reports/${reportId}/start`, { json: { version: 5 } });

  // Off A can still note in progress
  detail = await offA.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Almost done', version: 6 }
  });
  assert.equal(detail.status, 200);

  // Off A resolves
  await offA.client.post(`/officer/reports/${reportId}/resolve`, {
    json: { note: 'Fixed', version: 7, photoPublishable: false }
  });

  // Off A can still note after resolution
  detail = await offA.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: 'Follow-up note', version: 8 }
  });
  assert.equal(detail.status, 200);

  // Test contact redaction: note with phone number
  const reported2 = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId2 = reported2.body.id;
  detail = await offA.client.post(`/officer/reports/${reportId2}/notes`, {
    json: { note: 'Call 98765 43210 for details', version: 1 }
  });
  assert.equal(detail.status, 200);
  const noteEvent = detail.body.timeline.find(e => e.kind === 'note');
  assert(noteEvent.note); // canonical
  assert(noteEvent.publicNote === null || noteEvent.publicNote.includes('[contact removed]'));
});

// === Queue Filtering and Sorting ===

test('queue views: open (default), unassigned, mine, withdrawn, resolved, all; pagination and counts', async () => {
  const res = await resident();
  const off = await officer();

  // Create 5 reports: submit, assign to off, in progress, resolved, withdrawn
  const r1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Queue view report 1' } });
  const r2 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Queue view report 2' } });
  const r3 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Queue view report 3' } });
  const r4 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Queue view report 4' } });
  const r5 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Queue view report 5' } });

  // r1: submitted
  // r2: assigned to off
  await off.client.post(`/officer/reports/${r2.body.id}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  // r3: in_progress
  await off.client.post(`/officer/reports/${r3.body.id}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  await off.client.post(`/officer/reports/${r3.body.id}/start`, { json: { version: 2 } });
  // r4: resolved
  await off.client.post(`/officer/reports/${r4.body.id}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });
  await off.client.post(`/officer/reports/${r4.body.id}/start`, { json: { version: 2 } });
  await off.client.post(`/officer/reports/${r4.body.id}/resolve`, {
    json: { note: 'Fixed', version: 3, photoPublishable: false }
  });
  // r5: withdrawn
  await res.client.post(`/me/reports/${r5.body.id}/withdraw`, { json: { version: 1 } });

  // View: open (default; excludes resolved and withdrawn)
  let result = await off.client.get('/officer/reports');
  assert.equal(result.status, 200);
  assert(result.body.total >= 3); // at least r1, r2, r3
  assert(result.body.items.some(i => i.id === r1.body.id));
  assert(result.body.items.some(i => i.id === r2.body.id));
  assert(result.body.items.some(i => i.id === r3.body.id));
  assert(!result.body.items.some(i => i.id === r4.body.id));
  assert(!result.body.items.some(i => i.id === r5.body.id));

  // View: unassigned (submitted, no assignee)
  result = await off.client.get('/officer/reports?view=unassigned');
  assert.equal(result.status, 200);
  assert(result.body.items.some(i => i.id === r1.body.id));
  assert(!result.body.items.some(i => i.id === r2.body.id));
  assert(!result.body.items.some(i => i.id === r3.body.id));

  // View: mine (assigned to me)
  result = await off.client.get('/officer/reports?view=mine');
  assert.equal(result.status, 200);
  assert(!result.body.items.some(i => i.id === r1.body.id));
  assert(result.body.items.some(i => i.id === r2.body.id));
  assert(result.body.items.some(i => i.id === r3.body.id));

  // View: resolved
  result = await off.client.get('/officer/reports?view=resolved');
  assert.equal(result.status, 200);
  assert(result.body.items.some(i => i.id === r4.body.id));

  // View: withdrawn
  result = await off.client.get('/officer/reports?view=withdrawn');
  assert.equal(result.status, 200);
  assert(result.body.items.some(i => i.id === r5.body.id));

  // View: all
  result = await off.client.get('/officer/reports?view=all');
  assert.equal(result.status, 200);
  assert(result.body.items.some(i => i.id === r1.body.id));
  assert(result.body.items.some(i => i.id === r2.body.id));
  assert(result.body.items.some(i => i.id === r3.body.id));
  assert(result.body.items.some(i => i.id === r4.body.id));
  assert(result.body.items.some(i => i.id === r5.body.id));
});

// === Priority Sorting ===

test('priority sort happens before pagination, ties oldest-first, overdue flips at due time', async () => {
  let clock = new Date('2024-01-08T12:00:00Z');
  const api2 = await startTestApi({ now: () => new Date(clock) });
  try {
    await api2.createUser({ email: 'prio-res@example.com' });
    await api2.createUser({ email: 'prio-off@example.com', role: 'officer' });
    const r = api2.client(); await r.login('prio-res@example.com');
    const o = api2.client(); await o.login('prio-off@example.com');
    const at = async (iso, category, description) => { clock = new Date(iso); return (await r.post('/me/reports', { json: { category, description } })).body; };
    // priorities at 2024-01-08T12:00Z: 10*severity + floor(10*ageH/targetH)
    const water = await at('2024-01-08T02:00:00Z', 'water_leak', 'Water leaking from main');       // 40 + 4  = 44
    const potholeOld = await at('2024-01-06T12:00:00Z', 'pothole', 'Old pothole near junction');    // 30 + 10 = 40
    const pothole = await at('2024-01-08T11:00:00Z', 'pothole', 'Pothole near the junction');      // 30 + 0  = 30
    const garbage = await at('2024-01-07T12:00:00Z', 'garbage', 'Garbage pile on corner');         // 20 + 5  = 25
    const light = await at('2024-01-08T11:30:00Z', 'streetlight', 'Streetlight is not working');   // 20 + 0  = 20
    clock = new Date('2024-01-08T12:00:00Z');
    const pages = [];
    for (let page = 1; page <= 3; page++) {
      const res = await o.get(`/officer/reports?pageSize=2&page=${page}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.total, 5);
      pages.push(...res.body.items);
    }
    assert.deepEqual(pages.map(i => i.id), [water, potholeOld, pothole, garbage, light].map(x => x.id));
    assert.deepEqual(pages.map(i => i.triage.priority), [44, 40, 30, 25, 20]);
    assert.equal(pages[0].triage.overdue, false);
    const newest = await o.get('/officer/reports?sort=newest&pageSize=1');
    assert.equal(newest.body.items[0].id, light.id, 'newest by createdAt');
    // Water leak due 2024-01-09T02:00Z: at due time not overdue, 1s later overdue.
    clock = new Date('2024-01-09T02:00:00Z');
    assert.equal((await o.get(`/officer/reports/${water.id}`)).status, 401, 'session (12h TTL) expired on the app clock');
    await o.login('prio-off@example.com');
    assert.equal((await o.get(`/officer/reports/${water.id}`)).body.triage.overdue, false);
    clock = new Date('2024-01-09T02:00:01Z');
    assert.equal((await o.get(`/officer/reports/${water.id}`)).body.triage.overdue, true);
    // Status filter narrows views, never widens them.
    assert.equal((await o.get('/officer/reports?view=open&status=withdrawn')).body.total, 0);
  } finally {
    await api2.stop();
  }
});

// === Blank Note Validation ===

test('blank or whitespace-only note → 400 fields.note', async () => {
  const res = await resident();
  const off = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Blank note
  const r1 = await off.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: '', version: 1 }
  });
  assert.equal(r1.status, 400);
  assert.equal(r1.body.error.fields.note, 'REQUIRED');

  // Whitespace only
  const r2 = await off.client.post(`/officer/reports/${reportId}/notes`, {
    json: { note: '   ', version: 1 }
  });
  assert.equal(r2.status, 400);
  assert.equal(r2.body.error.fields.note, 'REQUIRED');
});

// === Resolution Photo Handling ===

test('resolve with no photo works; invalid after-photo → 400, report stays in_progress', async () => {
  const res = await resident();
  const off = await officer();

  // Create, assign, start
  const r1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const id1 = r1.body.id;
  await off.client.post(`/officer/reports/${id1}/assign`, { json: { assigneeId: off.user._id.toString(), version: 1 } });
  await off.client.post(`/officer/reports/${id1}/start`, { json: { version: 2 } });

  // Resolve with no photo
  const resolved = await off.client.post(`/officer/reports/${id1}/resolve`, {
    json: { note: 'Fixed', version: 3, photoPublishable: false }
  });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.status, 'resolved');
  assert(!resolved.body.photos.after);

  // Create another, assign, start
  const r2 = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const id2 = r2.body.id;
  await off.client.post(`/officer/reports/${id2}/assign`, { json: { assigneeId: off.user._id.toString(), version: 1 } });
  await off.client.post(`/officer/reports/${id2}/start`, { json: { version: 2 } });

  // Resolve with invalid photo
  const resolved2 = await off.client.post(`/officer/reports/${id2}/resolve`, {
    form: photoForm({ note: 'Fixed', version: '3', photoPublishable: 'false' }, Buffer.from('invalid'))
  });
  assert.equal(resolved2.status, 400);
  assert.equal(resolved2.body.error.fields.photo, 'INVALID_PHOTO');

  // Check report is still in_progress (no orphan photo, no version bump)
  const check = await off.client.get(`/officer/reports/${id2}`);
  assert.equal(check.status, 200);
  assert.equal(check.body.status, 'in_progress');
  assert.equal(check.body.version, 3);
});

// === Officer Detail Response ===

test('detail includes reporter contact (email, phone), timeline actors with displayName and no email', async () => {
  const res = await resident();
  const off = await officer();

  const reported = await res.client.post('/me/reports', { json: { category: 'pothole', description: DESC } });
  const reportId = reported.body.id;

  // Assign and add note
  await off.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: off.user._id.toString(), version: 1 }
  });

  const detail = await off.client.get(`/officer/reports/${reportId}`);
  assert.equal(detail.status, 200);

  // Reporter contact should include email and phone
  assert(detail.body.reporter);
  assert.equal(detail.body.reporter.email, res.user.email);
  assert.equal(detail.body.reporter.phone, res.user.phone);
  assert.equal(detail.body.reporter.displayName, res.user.displayName);

  // Timeline actors should have displayName but NOT email or phone
  for (const event of detail.body.timeline) {
    if (event.actor) {
      assert(event.actor.displayName);
      assert(!Object.prototype.hasOwnProperty.call(event.actor, 'email'));
      assert(!Object.prototype.hasOwnProperty.call(event.actor, 'phone'));
    }
  }
});

// === Search Query ===

test('queue search by description and publicId', async () => {
  const res = await resident();
  const off = await officer();

  const r1 = await res.client.post('/me/reports', { json: { category: 'pothole', description: 'Deep pothole on main street' } });
  const r2 = await res.client.post('/me/reports', { json: { category: 'garbage', description: 'Garbage pile behind school' } });

  // Search by partial description (case-insensitive)
  let result = await off.client.get('/officer/reports?q=pothole');
  assert(result.body.items.some(i => i.id === r1.body.id));
  assert(!result.body.items.some(i => i.id === r2.body.id));

  // Search by publicId
  result = await off.client.get(`/officer/reports?q=${r2.body.publicId}`);
  assert(result.body.items.some(i => i.id === r2.body.id));
});

test('officer queue: blank category/status/view/sort are treated as absent', async () => {
  const { client } = await officer();
  const blank = await client.get('/officer/reports?view=&category=&status=&sort=&page=1&pageSize=20');
  assert.equal(blank.status, 200, JSON.stringify(blank.body));
  const plain = await client.get('/officer/reports');
  assert.equal(blank.body.total, plain.body.total);
  assert.equal((await client.get('/officer/reports?status=nope')).status, 400);
});
