// Officer insights integration tests: auth, aggregates, trends, reconciliation, overdue, hotspots.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trendWeeks, weekStartUTC, elapsedDays } from '../../src/civicfix/time.js';
import { cellFor } from '../../src/civicfix/insights/grid.js';
import { startTestApi } from './helpers.js';

let api;
let n = 0;

async function resident(extra = {}) {
  const email = `resident${++n}@example.com`;
  const user = await api.createUser({ email, displayName: `Resident ${n}`, ...extra });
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

test('insights: 401 signed out, 403 resident on both endpoints', async () => {
  const c = api.client();
  assert.equal((await c.get('/officer/insights')).status, 401);
  assert.equal((await c.get('/officer/hotspots')).status, 401);

  const { client } = await resident();
  assert.equal((await client.get('/officer/insights')).status, 403);
  assert.equal((await client.get('/officer/hotspots')).status, 403);
});

test('insights: empty dataset returns zero totals, null averages, empty trend weeks, no cells', async () => {
  const { client } = await officer();
  const r = await client.get('/officer/insights');
  assert.equal(r.status, 200);
  assert.equal(r.body.totals.open, 0);
  assert.equal(r.body.totals.submitted, 0);
  assert.equal(r.body.totals.assigned, 0);
  assert.equal(r.body.totals.inProgress, 0);
  assert.equal(r.body.totals.resolved, 0);
  assert.equal(r.body.totals.overdue, 0);

  // 8 trend weeks of zeros
  assert.equal(r.body.trend.length, 8);
  for (const week of r.body.trend) {
    assert.equal(week.created, 0);
    assert.equal(week.resolved, 0);
  }

  // All 4 categories with zero counts
  assert.equal(r.body.byCategory.length, 4);
  for (const cat of r.body.byCategory) {
    assert.equal(cat.open, 0);
    assert.equal(cat.resolved, 0);
    assert.equal(cat.total, 0);
  }

  // Resolution averages: null for all categories
  assert.equal(r.body.resolutionAverages.length, 4);
  for (const item of r.body.resolutionAverages) {
    assert.strictEqual(item.averageDays, null, `${item.category} should have null averageDays`);
    assert.equal(item.resolvedCount, 0);
  }
});

test('hotspots: empty dataset returns zero cells and zero unmappedCount', async () => {
  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);
  assert.equal(r.body.cells.length, 0);
  assert.equal(r.body.unmappedCount, 0);
  assert.equal(r.body.cellSizeM, 250);
  assert.equal(r.body.minReports, 2);
});

test('insights: >50 reports reconciliation — totals match counts, byCategory sums agree', async () => {
  // Clear data from previous tests
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  // Create 60 reports across different statuses and categories
  const reports = [];
  const categories = ['pothole', 'garbage', 'streetlight', 'water_leak'];
  const statuses = ['submitted', 'assigned', 'in_progress', 'resolved', 'withdrawn'];
  let idx = 0;

  for (let i = 0; i < 60; i++) {
    const category = categories[i % 4];
    const status = statuses[i % 5];
    const createdAt = new Date(weeks[0].start.getTime() + (i % 5) * 1000 * 60 * 60); // spread within first week
    const doc = {
      publicId: `CF-TEST${String(i).padStart(4, '0')}`,
      reporterId: resident1._id,
      category,
      description: `Test report ${i}`,
      location: { indicator: 'unknown' },
      status,
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt,
      updatedAt: createdAt
    };
    if (status === 'resolved') {
      doc.resolvedAt = new Date(createdAt.getTime() + 2 * 24 * 60 * 60 * 1000);
      doc.resolution = {
        note: `Fixed ${i}`,
        publicNote: `Fixed ${i}`,
        resolverId: resident1._id,
        resolvedAt: doc.resolvedAt
      };
    }
    reports.push(doc);
  }

  // Insert without timestamps override
  await api.models.Report.collection.insertMany(reports);

  // Fetch insights
  const { client } = await officer();
  const r = await client.get('/officer/insights');
  assert.equal(r.status, 200);

  // Count actual values from data
  const actualOpen = reports.filter(rp => ['submitted', 'assigned', 'in_progress'].includes(rp.status)).length;
  const actualResolved = reports.filter(rp => rp.status === 'resolved').length;
  const actualWithdrawn = reports.filter(rp => rp.status === 'withdrawn').length;

  // Verify totals exclude withdrawn
  assert.equal(r.body.totals.open, actualOpen, 'open total should match');
  assert.equal(r.body.totals.resolved, actualResolved, 'resolved total should match');

  // Verify byCategory sums match totals
  let sumOpen = 0, sumResolved = 0, sumTotal = 0;
  for (const cat of r.body.byCategory) {
    sumOpen += cat.open;
    sumResolved += cat.resolved;
    sumTotal += cat.total;
  }
  assert.equal(sumOpen, r.body.totals.open, 'byCategory open sum should match totals.open');
  assert.equal(sumResolved, r.body.totals.resolved, 'byCategory resolved sum should match totals.resolved');
  assert.equal(sumTotal, sumOpen + sumResolved, 'byCategory total should equal open + resolved');
});

test('insights: trend weeks — created/resolved per week from fixtures, 8-week window', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  // Create reports in each of the 8 trend weeks
  const reports = [];
  for (let w = 0; w < 8; w++) {
    const weekStart = weeks[w].start;
    // Report created at the start of this week
    const createdAt = new Date(weekStart.getTime() + 1000);
    reports.push({
      publicId: `CF-WEEK${w}-A`,
      reporterId: resident1._id,
      category: 'pothole',
      description: `Report in week ${w}`,
      location: { indicator: 'unknown' },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt,
      updatedAt: createdAt
    });

    // One report resolved in this week (resolved at week midpoint)
    if (w < 7) {
      const resolvedAt = new Date(weekStart.getTime() + 3.5 * 24 * 60 * 60 * 1000);
      reports.push({
        publicId: `CF-WEEK${w}-R`,
        reporterId: resident1._id,
        category: 'garbage',
        description: `Resolved in week ${w}`,
        location: { indicator: 'unknown' },
        status: 'resolved',
        version: 2,
        history: [],
        public: { eligible: true },
        createdAt: new Date(weeks[0].start.getTime() - 100 * 24 * 60 * 60 * 1000), // created 100 days before window
        updatedAt: resolvedAt,
        resolvedAt,
        resolution: { note: 'Done', resolverId: resident1._id, resolvedAt }
      });
    }
  }

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/insights');
  assert.equal(r.status, 200);

  // Verify 8 weeks
  assert.equal(r.body.trend.length, 8);

  // Each week should have created: 1
  for (let w = 0; w < 8; w++) {
    assert.equal(r.body.trend[w].created, 1, `week ${w} should have 1 created`);
  }

  // Weeks 0-6 should have 1 resolved each, week 7 should have 0
  for (let w = 0; w < 7; w++) {
    assert.equal(r.body.trend[w].resolved, 1, `week ${w} should have 1 resolved`);
  }
  assert.equal(r.body.trend[7].resolved, 0, 'week 7 should have 0 resolved');
});

test('insights: report created on Sunday 23:59:59.999Z lands in next Monday week', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);
  const currentWeekStart = weeks[7].start; // Most recent Monday

  // Report created just before Monday at week boundary
  const sundayLastMs = new Date(currentWeekStart.getTime() - 1); // 23:59:59.999Z of Sunday
  const mondayStart = currentWeekStart;

  const reports = [
    {
      publicId: 'CF-SUNDAY',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Created Sunday night',
      location: { indicator: 'unknown' },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: sundayLastMs,
      updatedAt: sundayLastMs
    },
    {
      publicId: 'CF-MONDAY',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Created Monday morning',
      location: { indicator: 'unknown' },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: mondayStart,
      updatedAt: mondayStart
    }
  ];

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/insights');

  // Sunday report should be in week 6, Monday in week 7
  assert.equal(r.body.trend[6].created, 1, 'week 6 (previous week) should have Sunday report');
  assert.equal(r.body.trend[7].created, 1, 'week 7 (current week) should have Monday report');
});

test('insights: reports older than 8 weeks excluded from trend', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);
  const oldestWeek = weeks[0];

  // Create a report 9 weeks old (before the oldest trend window)
  const nineWeeksAgo = new Date(oldestWeek.start.getTime() - 7 * 24 * 60 * 60 * 1000);

  const reports = [
    {
      publicId: 'CF-ANCIENT',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Ancient report',
      location: { indicator: 'unknown' },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: nineWeeksAgo,
      updatedAt: nineWeeksAgo
    }
  ];

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/insights');

  // Full-collection totals: old open work still counts (and is overdue); only the trend is windowed.
  assert.equal(r.body.totals.open, 1, 'old open report still counts in full-collection totals');
  assert.equal(r.body.totals.overdue, 1);
  assert.equal(r.body.byCategory.find(c => c.category === 'pothole').open, 1);

  // Verify all trend weeks are 0
  for (let w = 0; w < 8; w++) {
    assert.equal(r.body.trend[w].created, 0, `week ${w} should have 0 (ancient excluded)`);
  }
});

test('insights: resolve transition reconciliation — open -1, resolved +1, category counts update', async () => {
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();

  // Create in_progress report
  const created = new Date(now.getTime() - 1000 * 60); // 1 minute ago
  const report = {
    _id: await api.models.Report.collection.insertOne({
      publicId: 'CF-RESOLVE-TEST',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Needs resolution',
      location: { indicator: 'unknown' },
      status: 'in_progress',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: created,
      updatedAt: created
    }).then(r => r.insertedId)
  };

  // Get initial insights
  let { client } = await officer();
  let r = await client.get('/officer/insights');
  const before = { open: r.body.totals.open, resolved: r.body.totals.resolved };
  const categoryBefore = r.body.byCategory.find(c => c.category === 'pothole');

  // Resolve the report
  const resolvedAt = now;
  await api.models.Report.collection.updateOne(
    { _id: report._id },
    {
      $set: {
        status: 'resolved',
        resolvedAt,
        resolution: { note: 'Fixed', resolverId: resident1._id, resolvedAt },
        updatedAt: now
      }
    }
  );

  // Get new insights
  r = await client.get('/officer/insights');
  const after = { open: r.body.totals.open, resolved: r.body.totals.resolved };
  const categoryAfter = r.body.byCategory.find(c => c.category === 'pothole');

  // Verify counts
  assert.equal(after.open, before.open - 1, 'open should decrease by 1');
  assert.equal(after.resolved, before.resolved + 1, 'resolved should increase by 1');
  assert.equal(categoryAfter.open, categoryBefore.open - 1, 'category open should decrease');
  assert.equal(categoryAfter.resolved, categoryBefore.resolved + 1, 'category resolved should increase');
});

test('insights: resolutionAverages correct average days for category, null for none', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);
  const weekStart = weeks[7].start; // Current week

  // Create 3 pothole reports: 1, 2, 3 days to resolve
  const reports = [];
  for (let d = 1; d <= 3; d++) {
    const createdAt = new Date(weekStart.getTime() + 1000);
    const resolvedAt = new Date(createdAt.getTime() + d * 24 * 60 * 60 * 1000);
    reports.push({
      publicId: `CF-DAYS${d}`,
      reporterId: resident1._id,
      category: 'pothole',
      description: `Resolved in ${d} days`,
      location: { indicator: 'unknown' },
      status: 'resolved',
      version: 2,
      history: [],
      public: { eligible: true },
      createdAt,
      updatedAt: resolvedAt,
      resolvedAt,
      resolution: { note: 'Done', resolverId: resident1._id, resolvedAt }
    });
  }

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/insights');

  const pothole = r.body.resolutionAverages.find(c => c.category === 'pothole');
  assert(pothole, 'should have pothole category');
  assert.equal(pothole.resolvedCount, 3, 'should have 3 resolved');
  // Average of 1, 2, 3 = 2 days
  assert.equal(pothole.averageDays, 2, 'average should be 2 days');

  // Other categories should have null
  const garbage = r.body.resolutionAverages.find(c => c.category === 'garbage');
  assert.strictEqual(garbage.averageDays, null, 'garbage should have null averageDays');
  assert.equal(garbage.resolvedCount, 0, 'garbage should have 0 resolved');
});

test('insights: overdue flag only while open and now > dueAt', async () => {
  // Use injectable clock
  const fixedNow = new Date('2026-12-02T12:00:00Z');
  const api2 = await startTestApi({ now: () => fixedNow });

  try {
    const { user: res1 } = await (async () => {
      const email = 'resident_ov@example.com';
      const user = await api2.createUser({ email });
      return { user };
    })();

    // Report created 2 days ago with water_leak SLA (24h due)
    // Created: 2026-11-30T12:00:00Z → due: 2026-12-01T12:00:00Z → now 2026-12-02T12:00:00Z → overdue
    const created = new Date('2026-11-30T12:00:00Z');

    const reports = [
      {
        publicId: 'CF-OD-OPEN',
        reporterId: res1._id,
        category: 'water_leak',
        description: 'Open overdue',
        location: { indicator: 'unknown' },
        status: 'submitted',
        version: 1,
        history: [],
        public: { eligible: true },
        createdAt: created,
        updatedAt: created
      },
      {
        publicId: 'CF-OD-CLOSED',
        reporterId: res1._id,
        category: 'water_leak',
        description: 'Resolved overdue (should not count)',
        location: { indicator: 'unknown' },
        status: 'resolved',
        version: 2,
        history: [],
        public: { eligible: true },
        createdAt: created,
        updatedAt: fixedNow,
        resolvedAt: fixedNow,
        resolution: { note: 'Fixed', resolverId: res1._id, resolvedAt: fixedNow }
      }
    ];

    await api2.models.Report.collection.insertMany(reports);

    const c = api2.client();
    const { user: off } = await (async () => {
      const email = 'officer_ov@example.com';
      const user = await api2.createUser({ email, role: 'officer' });
      const client = api2.client();
      await client.login(email);
      return { user, client };
    })();
    // Note: re-fetch client after officer login
    const c2 = api2.client();
    await c2.login('officer_ov@example.com');

    const r = await c2.get('/officer/insights');
    assert.equal(r.status, 200);
    // Only the open one should be overdue
    assert.equal(r.body.totals.overdue, 1, 'only open should be overdue');
  } finally {
    await api2.stop();
  }
});

test('hotspots: cluster of 3 within one cell → one cell with byCategory', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  // Mumbai: ~19.0760, 72.8777 (from test reference)
  const baseLat = 19.0760;
  const baseLng = 72.8777;
  const baseCell = cellFor(baseLat, baseLng);

  // Create 3 reports within same cell, different categories
  const reports = [];
  const categories = ['pothole', 'garbage', 'pothole'];
  for (let i = 0; i < 3; i++) {
    // Add tiny offset to stay within same cell
    const offset = i * 0.0001; // ~11 meters
    reports.push({
      publicId: `CF-CLUSTER${i}`,
      reporterId: resident1._id,
      category: categories[i],
      description: `Cluster report ${i}`,
      location: {
        indicator: 'approximate',
        point: { type: 'Point', coordinates: [baseLng + offset, baseLat + offset] }
      },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: weeks[7].start,
      updatedAt: weeks[7].start
    });
  }

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);

  // Should have 1 cell (minimum 2 reports)
  assert.equal(r.body.cells.length, 1, 'should have 1 cell with 3+ reports');
  const cell = r.body.cells[0];
  assert.equal(cell.total, 3, 'cell should have total 3');
  assert.equal(cell.cellId, baseCell.cellId, 'cellId should match computed cell');
  assert.equal(cell.byCategory.pothole, 2, 'should have 2 potholes');
  assert.equal(cell.byCategory.garbage, 1, 'should have 1 garbage');
});

test('hotspots: isolated single report → no cell', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  // Single report with location
  const reports = [{
    publicId: 'CF-SINGLE',
    reporterId: resident1._id,
    category: 'pothole',
    description: 'Alone',
    location: {
      indicator: 'approximate',
      point: { type: 'Point', coordinates: [72.8777, 19.0760] }
    },
    status: 'submitted',
    version: 1,
    history: [],
    public: { eligible: true },
    createdAt: weeks[7].start,
    updatedAt: weeks[7].start
  }];

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);

  // Should have 0 cells (minReports = 2)
  assert.equal(r.body.cells.length, 0, 'isolated report should not form a cell');
  assert.equal(r.body.unmappedCount, 0, 'report has point, so not unmapped');
});

test('hotspots: reports without points counted in unmappedCount', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  // 3 reports without location
  const reports = [];
  for (let i = 0; i < 3; i++) {
    reports.push({
      publicId: `CF-NOPOINT${i}`,
      reporterId: resident1._id,
      category: 'pothole',
      description: 'No location',
      location: { indicator: 'unknown' }, // no point
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: weeks[7].start,
      updatedAt: weeks[7].start
    });
  }

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);

  assert.equal(r.body.cells.length, 0, 'no cells from unmapped');
  assert.equal(r.body.unmappedCount, 3, 'all 3 should be unmapped');
});

test('hotspots: withdrawn reports excluded', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  const baseLat = 19.0760;
  const baseLng = 72.8777;

  // Create 2 reports in same cell: 1 submitted, 1 withdrawn
  const reports = [
    {
      publicId: 'CF-HOTSPOT-ACTIVE',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Active',
      location: {
        indicator: 'approximate',
        point: { type: 'Point', coordinates: [baseLng, baseLat] }
      },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: weeks[7].start,
      updatedAt: weeks[7].start
    },
    {
      publicId: 'CF-HOTSPOT-WITHDRAWN',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Withdrawn',
      location: {
        indicator: 'approximate',
        point: { type: 'Point', coordinates: [baseLng + 0.0001, baseLat + 0.0001] }
      },
      status: 'withdrawn',
      version: 1,
      history: [],
      public: { eligible: false },
      createdAt: weeks[7].start,
      updatedAt: weeks[7].start
    }
  ];

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);

  // Withdrawn should not form a cell (only 1 active, need 2)
  assert.equal(r.body.cells.length, 0, 'withdrawn should be excluded');
});

test('hotspots: 8-week window (older reports excluded)', async () => {
  // Clear data
  await api.models.Report.deleteMany({});
  const { user: resident1 } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);

  const baseLat = 19.0760;
  const baseLng = 72.8777;

  // Create 2 reports: 1 in current week, 1 before 8-week window
  const reports = [
    {
      publicId: 'CF-RECENT',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Recent',
      location: {
        indicator: 'approximate',
        point: { type: 'Point', coordinates: [baseLng, baseLat] }
      },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: weeks[7].start,
      updatedAt: weeks[7].start
    },
    {
      publicId: 'CF-ANCIENT-HOTSPOT',
      reporterId: resident1._id,
      category: 'pothole',
      description: 'Too old',
      location: {
        indicator: 'approximate',
        point: { type: 'Point', coordinates: [baseLng + 0.0001, baseLat + 0.0001] }
      },
      status: 'submitted',
      version: 1,
      history: [],
      public: { eligible: true },
      createdAt: new Date(weeks[0].start.getTime() - 1000),
      updatedAt: new Date(weeks[0].start.getTime() - 1000)
    }
  ];

  await api.models.Report.collection.insertMany(reports);

  const { client } = await officer();
  const r = await client.get('/officer/hotspots');
  assert.equal(r.status, 200);

  // Only 1 recent report within window → no cell (need 2)
  assert.equal(r.body.cells.length, 0, 'ancient report excluded, only 1 recent');
});

test('insights: overdue uses each category SLA (25h-old pothole is not overdue, 25h-old water leak is)', async () => {
  await api.models.Report.deleteMany({});
  const { user } = await resident();
  const now = api.app.locals.ctx.now();
  const at = new Date(now.getTime() - 25 * 3600000);
  const base = { reporterId: user._id, location: { indicator: 'unknown' }, status: 'submitted', version: 1, history: [], public: { eligible: true }, createdAt: at, updatedAt: at };
  await api.models.Report.collection.insertMany([
    { ...base, publicId: 'CF-OVER0001', category: 'pothole', description: 'Pothole 25 hours old' },
    { ...base, publicId: 'CF-OVER0002', category: 'water_leak', description: 'Leak 25 hours old' }
  ]);
  const { client } = await officer();
  const r = await client.get('/officer/insights');
  assert.equal(r.body.totals.open, 2);
  assert.equal(r.body.totals.overdue, 1);
});

test('insights: resolution averages use the whole 8-week window, not only this week', async () => {
  await api.models.Report.deleteMany({});
  const { user } = await resident();
  const now = api.app.locals.ctx.now();
  const weeks = trendWeeks(now);
  const created = new Date(weeks[2].start.getTime() + 3600000);
  const resolvedAt = new Date(created.getTime() + 2 * 86400000); // 2 days, resolved weeks ago
  await api.models.Report.collection.insertOne({ reporterId: user._id, publicId: 'CF-AVG00001', category: 'garbage', description: 'Garbage resolved earlier', location: { indicator: 'unknown' }, status: 'resolved', resolvedAt, version: 4, history: [], public: { eligible: true }, createdAt: created, updatedAt: resolvedAt });
  const { client } = await officer();
  const r = await client.get('/officer/insights');
  const garbage = r.body.resolutionAverages.find(a => a.category === 'garbage');
  assert.equal(garbage.averageDays, 2);
  assert.equal(garbage.resolvedCount, 1);
  assert.equal(r.body.resolutionAverages.find(a => a.category === 'pothole').averageDays, null);
});
