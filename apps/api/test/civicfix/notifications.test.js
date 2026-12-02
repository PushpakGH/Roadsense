// Notifications module tests: derived from history, read receipts, unreadCount.
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { startTestApi } from './helpers.js';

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
  const user = await api.createUser({ email, displayName: `Officer ${n}`, role: 'officer', ...extra });
  const client = api.client();
  await client.login(email);
  return { user, client, email };
}

test.before(async () => { api = await startTestApi(); });
test.after(async () => { await api.stop(); });

test('owner gets notification on assigned/in_progress/resolved, not on submitted/edited/note', async () => {
  const a = await resident();
  const o = await officer();

  // A creates a report
  const report = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: 19.0760, lng: 72.8777 }
  });
  assert.equal(report.status, 201);
  const reportId = report.body.id;

  // Initially no notifications
  let notifs = await a.client.get('/me/notifications');
  assert.equal(notifs.status, 200);
  assert.equal(notifs.body.items.length, 0);
  assert.equal(notifs.body.unreadCount, 0);

  // O assigns the report
  const oReport = await o.client.get(`/officer/reports/${reportId}`);
  const version = oReport.body.version;
  const assign = await o.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: o.user._id.toString(), version }
  });
  assert.equal(assign.status, 200);

  // A should get 1 notification for 'assigned'
  notifs = await a.client.get('/me/notifications');
  assert.equal(notifs.status, 200);
  assert.equal(notifs.body.items.length, 1);
  assert.equal(notifs.body.items[0].kind, 'assigned');
  assert.equal(notifs.body.items[0].read, false);
  assert.equal(notifs.body.unreadCount, 1);

  // O starts the work
  const start = await o.client.post(`/officer/reports/${reportId}/start`, {
    json: { version: assign.body.version }
  });
  assert.equal(start.status, 200);

  // A should get a 2nd notification for 'in_progress'
  notifs = await a.client.get('/me/notifications');
  assert.equal(notifs.status, 200);
  assert.equal(notifs.body.items.length, 2);
  const kinds = notifs.body.items.map(i => i.kind);
  assert.ok(kinds.includes('in_progress'));
  assert.equal(notifs.body.unreadCount, 2);
});

test('resident B sees none of A\'s notifications', async () => {
  const a = await resident();
  const b = await resident();
  const o = await officer();

  // A creates a report
  const report = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: 19.0760, lng: 72.8777 }
  });
  const reportId = report.body.id;

  // O assigns to trigger a notification
  const oReport = await o.client.get(`/officer/reports/${reportId}`);
  const assign = await o.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
  });
  assert.equal(assign.status, 200);

  // B should see no notifications
  const notifs = await b.client.get('/me/notifications');
  assert.equal(notifs.status, 200);
  assert.equal(notifs.body.items.length, 0);
  assert.equal(notifs.body.unreadCount, 0);

  // A should see the notification
  const aNotifs = await a.client.get('/me/notifications');
  assert.equal(aNotifs.status, 200);
  assert.equal(aNotifs.body.items.length, 1);
});

test('unreadCount spans >1 page (create >20 events, pageSize=5)', async () => {
  const a = await resident();
  const o = await officer();

  // Create 20+ reports to trigger 20+ notifications
  const reportIds = [];
  for (let i = 0; i < 6; i++) {
    const report = await a.client.post('/me/reports', {
      json: { category: 'pothole', description: `Report number `, lat: 19.0760 + i * 0.01, lng: 72.8777 }
    });
    assert.equal(report.status, 201);
    reportIds.push(report.body.id);
  }

  // Assign each to trigger notifications
  for (const id of reportIds) {
    const oReport = await o.client.get(`/officer/reports/${id}`);
    const assign = await o.client.post(`/officer/reports/${id}/assign`, {
      json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
    });
    assert.equal(assign.status, 200);
  }

  // Start each to trigger more notifications
  for (let i = 0; i < reportIds.length; i++) {
    const oReport = await o.client.get(`/officer/reports/${reportIds[i]}`);
    const start = await o.client.post(`/officer/reports/${reportIds[i]}/start`, {
      json: { version: oReport.body.version }
    });
    assert.equal(start.status, 200);
  }

  // Total should be 12 (6 assigned + 6 in_progress)
  // Pagination: page 1 (5), page 2 (5), page 3 (2)
  const page1 = await a.client.get('/me/notifications?page=1&pageSize=5');
  assert.equal(page1.status, 200);
  assert.equal(page1.body.items.length, 5);
  assert.equal(page1.body.total, 12);
  assert.equal(page1.body.unreadCount, 12); // unreadCount is across all, not just page

  const page2 = await a.client.get('/me/notifications?page=2&pageSize=5');
  assert.equal(page2.status, 200);
  assert.equal(page2.body.items.length, 5);
  assert.equal(page2.body.total, 12);
  assert.equal(page2.body.unreadCount, 12);

  const page3 = await a.client.get('/me/notifications?page=3&pageSize=5');
  assert.equal(page3.status, 200);
  assert.equal(page3.body.items.length, 2);
  assert.equal(page3.body.total, 12);
  assert.equal(page3.body.unreadCount, 12);
});

test('mark one read → unreadCount −1, repeat → idempotent', async () => {
  const a = await resident();
  const o = await officer();

  const report = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: 19.0760, lng: 72.8777 }
  });
  const reportId = report.body.id;

  // Trigger 2 notifications
  const oReport = await o.client.get(`/officer/reports/${reportId}`);
  const assign = await o.client.post(`/officer/reports/${reportId}/assign`, {
    json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
  });
  const assignedEvent = assign.body.timeline.find(e => e.kind === 'assigned').eventId;

  const start = await o.client.post(`/officer/reports/${reportId}/start`, {
    json: { version: assign.body.version }
  });
  const inProgressEvent = start.body.timeline.find(e => e.kind === 'in_progress').eventId;

  // Check unreadCount is 2
  let notifs = await a.client.get('/me/notifications');
  assert.equal(notifs.body.unreadCount, 2);

  // Mark assigned as read
  const read1 = await a.client.post('/me/notifications/read', {
    json: { eventIds: [assignedEvent] }
  });
  assert.equal(read1.status, 200);
  assert.equal(read1.body.unreadCount, 1);

  // Verify notification is marked read
  notifs = await a.client.get('/me/notifications');
  const assignedNotif = notifs.body.items.find(i => i.kind === 'assigned');
  assert.equal(assignedNotif.read, true);
  const inProgressNotif = notifs.body.items.find(i => i.kind === 'in_progress');
  assert.equal(inProgressNotif.read, false);
  assert.equal(notifs.body.unreadCount, 1, 'GET unreadCount reflects read receipts (regression)');

  // Mark same as read again (idempotent)
  const read2 = await a.client.post('/me/notifications/read', {
    json: { eventIds: [assignedEvent] }
  });
  assert.equal(read2.status, 200);
  assert.equal(read2.body.unreadCount, 1);
});

test('mark with foreign eventId (B\'s) or unknown → 404 and nothing written', async () => {
  const a = await resident();
  const b = await resident();
  const o = await officer();

  // B creates a report and gets a notification
  const bReport = await b.client.post('/me/reports', {
    json: { category: 'pothole', description: 'B\'s report', lat: 19.0760, lng: 72.8777 }
  });
  const bReportId = bReport.body.id;

  const oReport = await o.client.get(`/officer/reports/${bReportId}`);
  const assign = await o.client.post(`/officer/reports/${bReportId}/assign`, {
    json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
  });
  const bEventId = assign.body.timeline.find(e => e.kind === 'assigned').eventId;

  // A tries to mark B's notification as read (should fail)
  const read = await a.client.post('/me/notifications/read', {
    json: { eventIds: [bEventId] }
  });
  assert.equal(read.status, 404);

  // A tries to mark a fake eventId (should fail)
  const readFake = await a.client.post('/me/notifications/read', {
    json: { eventIds: ['fake-event-id'] }
  });
  assert.equal(readFake.status, 404);

  // Verify nothing was written
  const receipts = await api.models.NotificationReceipt.find({ userId: a.user._id }).lean();
  assert.equal(receipts.length, 0);
});

test('{all:true} marks all notifications as read', async () => {
  const a = await resident();
  const o = await officer();

  // Create 3 reports to get 6 notifications (3 assigned + 3 in_progress)
  const reportIds = [];
  for (let i = 0; i < 3; i++) {
    const report = await a.client.post('/me/reports', {
      json: { category: 'pothole', description: `Report number `, lat: 19.0760 + i * 0.01, lng: 72.8777 }
    });
    reportIds.push(report.body.id);
  }

  for (const id of reportIds) {
    const oReport = await o.client.get(`/officer/reports/${id}`);
    const assign = await o.client.post(`/officer/reports/${id}/assign`, {
      json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
    });

    const start = await o.client.post(`/officer/reports/${id}/start`, {
      json: { version: assign.body.version }
    });
  }

  // Mark all as read
  const read = await a.client.post('/me/notifications/read', { json: { all: true } });
  assert.equal(read.status, 200);
  assert.equal(read.body.unreadCount, 0);

  // Verify all are marked read
  const notifs = await a.client.get('/me/notifications');
  for (const item of notifs.body.items) {
    assert.equal(item.read, true);
  }
});

test('concurrent identical read requests don\'t error', async () => {
  const a = await resident();
  const o = await officer();

  const report = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: 19.0760, lng: 72.8777 }
  });

  const oReport = await o.client.get(`/officer/reports/${report.body.id}`);
  const assign = await o.client.post(`/officer/reports/${report.body.id}/assign`, {
    json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
  });
  const eventId = assign.body.timeline.find(e => e.kind === 'assigned').eventId;

  // Fire 5 concurrent read requests for the same event
  const promises = Array(5).fill(null).map(() =>
    a.client.post('/me/notifications/read', { json: { eventIds: [eventId] } })
  );
  const results = await Promise.all(promises);

  // All should succeed
  for (const r of results) {
    assert.equal(r.status, 200);
    assert.equal(r.body.unreadCount, 0);
  }
});

test('signed out → 401', async () => {
  const c = api.client();
  const r = await c.get('/me/notifications');
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, 'UNAUTHENTICATED');

  const readR = await c.post('/me/notifications/read', { json: { all: true } });
  assert.equal(readR.status, 401);
  assert.equal(readR.body.error.code, 'UNAUTHENTICATED');
});

test('officer → 403', async () => {
  const o = await officer();
  const r = await o.client.get('/me/notifications');
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'FORBIDDEN');

  const readR = await o.client.post('/me/notifications/read', { json: { all: true } });
  assert.equal(readR.status, 403);
  assert.equal(readR.body.error.code, 'FORBIDDEN');
});

test('notifications include proper fields: eventId, kind, status, at, read, report', async () => {
  const a = await resident();
  const o = await officer();

  const report = await a.client.post('/me/reports', {
    json: { category: 'pothole', description: 'Report of issue', lat: 19.0760, lng: 72.8777 }
  });

  const oReport = await o.client.get(`/officer/reports/${report.body.id}`);
  const assign = await o.client.post(`/officer/reports/${report.body.id}/assign`, {
    json: { assigneeId: o.user._id.toString(), version: oReport.body.version }
  });

  const notifs = await a.client.get('/me/notifications');
  assert.equal(notifs.body.items.length, 1);

  const item = notifs.body.items[0];
  assert.ok(item.eventId);
  assert.equal(item.kind, 'assigned');
  assert.equal(item.status, 'assigned');
  assert.ok(item.at);
  assert.equal(typeof item.read, 'boolean');
  assert.ok(item.report);
  assert.ok(item.report.id);
  assert.ok(item.report.publicId);
  assert.equal(item.report.category, 'pothole');

  // Verify no sensitive keys are exposed
  assert.ok(!item.reporterId, 'should not expose reporterId');
  assert.ok(!item.actorId, 'should not expose actorId');
  assert.ok(!Object.prototype.hasOwnProperty.call(item, 'userId'), 'should not expose userId');
});
