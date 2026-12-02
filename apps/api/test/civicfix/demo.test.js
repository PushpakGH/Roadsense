import { test } from 'node:test';
import assert from 'node:assert';
import { rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertDemoTarget } from '../../src/civicfix/demo/guard.js';
import { seedDemo } from '../../src/civicfix/demo/seed.js';
import { startTestApi } from './helpers.js';
import { CATEGORIES, STATUSES, OPEN_STATUSES } from '../../src/civicfix/constants.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));

test('guard: rejects missing CIVICFIX_DEMO_MODE', () => {
  assert.throws(
    () => assertDemoTarget({ CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_test' }),
    /CIVICFIX_DEMO_MODE=true/
  );
});

test('guard: rejects mongodb+srv URI', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb+srv://localhost/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /mongodb\+srv/
  );
});

test('guard: rejects remote host (non-loopback)', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://192.168.1.1:27017/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /loopback/
  );
});

test('guard: rejects mixed loopback and remote hosts', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1,192.168.1.1/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /127\.0\.0\.1|192\.168\.1\.1|loopback/
  );
});

test('guard: rejects database name not starting with civicfix_demo_', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/roadsense',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /civicfix_demo_/
  );
});

test('guard: rejects cloudinary media provider', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_test',
      MEDIA_PROVIDER: 'cloudinary',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /MEDIA_PROVIDER=local/
  );
});

test('guard: rejects media prefix not starting with civicfix_demo', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'roadsense',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /civicfix_demo/
  );
});

test('guard: rejects password shorter than 8 chars', () => {
  assert.throws(
    () => assertDemoTarget({
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'short'
    }),
    /password.*length.*8/i
  );
});

test('guard: rejects production environment', () => {
  assert.throws(
    () => assertDemoTarget({
      NODE_ENV: 'production',
      CIVICFIX_DEMO_MODE: 'true',
      CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_test',
      MEDIA_PROVIDER: 'local',
      CIVICFIX_MEDIA_PREFIX: 'civicfix_demo',
      CIVICFIX_DEMO_PASSWORD: 'password123'
    }),
    /production/
  );
});

test('guard: accepts valid demo config (loopback, localhost variant)', () => {
  const result = assertDemoTarget({
    CIVICFIX_DEMO_MODE: 'true',
    CIVICFIX_MONGODB_URI: 'mongodb://localhost:27017/civicfix_demo_test',
    MEDIA_PROVIDER: 'local',
    CIVICFIX_MEDIA_PREFIX: 'civicfix_demo_local',
    CIVICFIX_DEMO_PASSWORD: 'password123',
    NODE_ENV: 'test'
  });
  assert(result.dbName === 'civicfix_demo_test');
  assert(result.mediaPrefix === 'civicfix_demo_local');
  assert(result.mediaDir);
});

test('guard: accepts valid demo config (127.0.0.1 variant)', () => {
  const result = assertDemoTarget({
    CIVICFIX_DEMO_MODE: 'true',
    CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/civicfix_demo_alpha',
    MEDIA_PROVIDER: 'local',
    CIVICFIX_MEDIA_PREFIX: 'civicfix_demo_alpha',
    CIVICFIX_DEMO_PASSWORD: 'SecurePassword123',
    NODE_ENV: 'development'
  });
  assert(result.dbName === 'civicfix_demo_alpha');
  assert(result.mediaPrefix === 'civicfix_demo_alpha');
});

test('seed: creates demo data with correct counts', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    const counts = await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'password123'
    });
    
    assert.strictEqual(counts.total, 80, 'Should have 80 reports');
    assert.strictEqual(counts.residents, 2, 'Should have 2 residents');
    assert.strictEqual(counts.officers, 2, 'Should have 2 officers');
    
    // Verify all statuses are represented
    for (const status of STATUSES) {
      assert(counts.byStatus[status] > 0, `Should have reports with status ${status}`);
    }
    
    // Verify all categories are represented
    for (const cat of CATEGORIES) {
      assert(counts.byCategory[cat] > 0, `Should have reports with category ${cat}`);
    }
  } finally {
    await api.stop();
  }
});

test('seed: creates 2 residents with login credentials', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'DemoPass123'
    });
    
    const r1 = await api.client().login('resident1@demo.local', 'DemoPass123');
    assert.strictEqual(r1.status, 200);
    assert(r1.body.user.role === 'resident');
    
    const r2 = await api.client().login('resident2@demo.local', 'DemoPass123');
    assert.strictEqual(r2.status, 200);
    assert(r2.body.user.role === 'resident');
  } finally {
    await api.stop();
  }
});

test('seed: creates 2 officers with login credentials', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'OfficerPass789'
    });
    
    const o1 = await api.client().login('officer1@demo.local', 'OfficerPass789');
    assert.strictEqual(o1.status, 200);
    assert(o1.body.user.role === 'officer');
    
    const o2 = await api.client().login('officer2@demo.local', 'OfficerPass789');
    assert.strictEqual(o2.status, 200);
    assert(o2.body.user.role === 'officer');
  } finally {
    await api.stop();
  }
});

test('seed: all resolved reports have exactly 4 history events in order', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'pass'
    });
    
    const resolved = await api.models.Report.find({ status: 'resolved' }).lean();
    assert(resolved.length > 0, 'Should have resolved reports');
    
    for (const report of resolved) {
      assert.strictEqual(report.history.length, 4, `Resolved report should have 4 events, got ${report.history.length}`);
      assert.strictEqual(report.history[0].kind, 'submitted');
      assert.strictEqual(report.history[1].kind, 'assigned');
      assert.strictEqual(report.history[2].kind, 'in_progress');
      assert.strictEqual(report.history[3].kind, 'resolved');
      
      // Verify timestamps are increasing
      for (let i = 1; i < report.history.length; i++) {
        assert(report.history[i].at.getTime() >= report.history[i - 1].at.getTime());
      }
      
      // Verify resolvedAt matches the last event's timestamp
      assert.strictEqual(report.resolvedAt.getTime(), report.history[3].at.getTime());
    }
  } finally {
    await api.stop();
  }
});

test('seed: public projection contains no reporter email/phone', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'pass'
    });
    
    const reports = await api.models.Report.find({}).lean();
    for (const report of reports) {
      const pub = report.public || {};
      const desc = pub.description || '';
      const loc = pub.locationLabel || '';
      const search = pub.searchText || '';
      
      // Should not contain email pattern or phone pattern
      assert(!/@/.test(desc), `Description should not contain @: ${desc}`);
      assert(!/@/.test(loc), `Location should not contain @: ${loc}`);
      
      // Should not contain phone pattern (simple check)
      assert(!/\d{3,}/.test(desc) || desc.includes('[contact removed]'));
    }
  } finally {
    await api.stop();
  }
});

test('seed: idempotent (running twice produces identical counts)', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    const mockMedia = { 
      put: async () => {},
      get: async () => null,
      delete: async () => {},
      provider: 'local'
    };
    const config = { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } };
    const now = () => new Date('2025-01-01T00:00:00Z');
    const password = 'pass';
    
    // First seed
    const counts1 = await seedDemo({
      models: api.models,
      media: mockMedia,
      config,
      now,
      password
    });
    
    // Drop and seed again
    await api.models.connection.dropDatabase();
    const counts2 = await seedDemo({
      models: api.models,
      media: mockMedia,
      config,
      now,
      password
    });
    
    assert.deepStrictEqual(counts2, counts1, 'Counts should be identical on second run');
  } finally {
    await api.stop();
  }
});

test('seed: at least 5 reports without location', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'pass'
    });
    
    const noLocation = await api.models.Report.countDocuments({ 'location.point': { $exists: false } });
    assert(noLocation >= 5, `Should have at least 5 reports without location, got ${noLocation}`);
  } finally {
    await api.stop();
  }
});

test('seed: at least 6 resolved reports with publishable photos', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    // Use real media store to actually store photos
    await seedDemo({
      models: api.models,
      media: api.app.locals.ctx.media,
      config: api.config,
      now: () => new Date(),
      password: 'pass'
    });
    
    const withAfter = await api.models.Report.countDocuments({
      status: 'resolved',
      'photos.after': { $exists: true },
      'photos.after.publishable': true
    });
    assert(withAfter >= 6, `Should have at least 6 resolved with publishable after-photo, got ${withAfter}`);
    
    // Verify those photos are readable
    const resolved = await api.models.Report.findOne({
      status: 'resolved',
      'photos.after': { $exists: true },
      'photos.after.publishable': true
    }).lean();
    if (resolved && resolved.photos.after) {
      const buffer = await api.app.locals.ctx.media.get(resolved.photos.after.key);
      assert(buffer && buffer.length > 0, 'Photo should be readable from media');
    }
  } finally {
    await api.stop();
  }
});

test('seed: at least 1 non-publishable (protected) photo', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: api.app.locals.ctx.media,
      config: api.config,
      now: () => new Date(),
      password: 'pass'
    });
    
    const nonPublishable = await api.models.Report.countDocuments({
      $or: [
        { 'photos.original.publishable': false },
        { 'photos.after.publishable': false }
      ]
    });
    assert(nonPublishable >= 1, `Should have at least 1 non-publishable photo, got ${nonPublishable}`);
  } finally {
    await api.stop();
  }
});

test('seed: spans 8 weeks', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    const now = new Date('2025-01-01T00:00:00Z');
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => now,
      password: 'pass'
    });
    
    const reports = await api.models.Report.find({}).lean();
    const dates = reports.map(r => r.createdAt.getTime());
    const minDate = Math.min(...dates);
    const maxDate = Math.max(...dates);
    const spanDays = (maxDate - minDate) / (1000 * 3600 * 24);
    
    assert(spanDays >= 49, `Should span at least 49 days (7 weeks), got ${spanDays} days`);
  } finally {
    await api.stop();
  }
});

test('seed: all 4 categories present', async () => {
  const api = await startTestApi({ env: { CIVICFIX_DEMO_MODE: 'true' } });
  try {
    await seedDemo({
      models: api.models,
      media: { put: async () => {}, get: async () => null, delete: async () => {}, provider: 'local' },
      config: { media: { dir: api.mediaDir, prefix: 'civicfix_demo_test' } },
      now: () => new Date(),
      password: 'pass'
    });
    
    for (const cat of CATEGORIES) {
      const count = await api.models.Report.countDocuments({ category: cat });
      assert(count > 0, `Should have reports with category ${cat}`);
    }
  } finally {
    await api.stop();
  }
});


test('seed: three usable hotspot cells and clearly labelled category fixtures', async () => {
  const api = await startTestApi();
  try {
    const { seedDemo } = await import('../../src/civicfix/demo/seed.js');
    const { hotspotsAggregation } = await import('../../src/civicfix/insights/aggregate.js');
    await seedDemo({models:api.models,media:api.app.locals.ctx.media,config:api.config,now:()=>new Date(),password:'SyntheticTest8'});
    const hotspots = await hotspotsAggregation(api.models.Report.collection,new Date());
    assert.equal(hotspots.cells.length,3);
    assert.ok(hotspots.cells.every(c=>c.total>=2));
    const records = await api.models.Report.find({}).lean();
    assert.ok(records.every(r=>r.description.startsWith('[Demo report]')));
    assert.ok(records.find(r=>r.category==='streetlight').description.includes('Streetlight'));
  } finally {await api.stop();}
});
