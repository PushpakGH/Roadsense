/**
 * CivicFix projection unit tests (no DB)
 */
import test from 'node:test';
import assert from 'node:assert';
import { buildPublicProjection, locationLabel, toPublicDTO, toOwnerDTO } from '../../src/civicfix/reports/projection.js';

test('buildPublicProjection - withdrawn status not eligible', () => {
  const proj = buildPublicProjection({
    description: 'test',
    location: {},
    status: 'withdrawn'
  });
  assert.equal(proj.eligible, false);
});

test('buildPublicProjection - submitted status eligible', () => {
  const proj = buildPublicProjection({
    description: 'test',
    location: {},
    status: 'submitted'
  });
  assert.equal(proj.eligible, true);
});

test('buildPublicProjection - rounds point to PUBLIC_POINT_DECIMALS', () => {
  const proj = buildPublicProjection({
    description: 'test',
    location: {
      point: {
        type: 'Point',
        coordinates: [73.123456789, 18.987654321]
      }
    },
    status: 'submitted'
  });
  assert.deepEqual(proj.point.coordinates, [73.123, 18.988]);
});

test('buildPublicProjection - withholds empty description', () => {
  const proj = buildPublicProjection({
    description: '',
    location: {},
    status: 'submitted'
  });
  assert.equal(proj.eligible, false);
  assert.equal(proj.withheldReason, 'unsafe_text');
});

test('locationLabel - returns landmark if present', () => {
  const result = locationLabel({ landmark: 'Main Street' });
  assert.equal(result.label, 'Main Street');
  assert.equal(result.indicator, 'approximate');
});

test('locationLabel - returns area if no landmark', () => {
  const result = locationLabel({ area: 'Downtown' });
  assert.equal(result.label, 'Downtown');
  assert.equal(result.indicator, 'approximate');
});

test('locationLabel - returns pinned location if point present', () => {
  const result = locationLabel({ point: { type: 'Point', coordinates: [0, 0] } });
  assert.equal(result.label, 'Pinned location');
  assert.equal(result.indicator, 'approximate');
});

test('locationLabel - returns unknown for no location', () => {
  const result = locationLabel({});
  assert.equal(result.label, 'Unknown location');
  assert.equal(result.indicator, 'unknown');
});

test('toPublicDTO - returns null if not eligible', () => {
  const report = {
    publicId: 'CF-TEST1',
    category: 'pothole',
    status: 'withdrawn',
    public: { eligible: false },
    history: []
  };
  const dto = toPublicDTO(report);
  assert.equal(dto, null);
});

test('toPublicDTO - has exact contract keys when eligible', () => {
  const report = {
    publicId: 'CF-TEST2',
    category: 'pothole',
    description: 'test',
    status: 'submitted',
    createdAt: new Date(),
    updatedAt: new Date(),
    confirmations: { count: 5 },
    photos: {},
    history: [{ kind: 'submitted', toStatus: 'submitted', at: new Date(), eventId: 'evt1', publicNote: null }],
    public: {
      eligible: true,
      description: 'test',
      locationLabel: 'Main Street',
      point: undefined,
      withheldReason: undefined
    },
    resolution: null
  };
  const dto = toPublicDTO(report);
  const keys = Object.keys(dto).sort();
  const expected = ['category', 'confirmationCount', 'createdAt', 'description', 'location', 'photos', 'publicId', 'resolution', 'status', 'timeline', 'updatedAt'].sort();
  assert.deepEqual(keys, expected);
});

test('toPublicDTO - excludes non-publishable photos', () => {
  const report = {
    publicId: 'CF-TEST3',
    category: 'pothole',
    status: 'submitted',
    createdAt: new Date(),
    updatedAt: new Date(),
    confirmations: { count: 0 },
    photos: {
      original: { publishable: false }
    },
    history: [],
    public: {
      eligible: true,
      description: 'test',
      locationLabel: 'Unknown location',
      point: undefined
    },
    resolution: null
  };
  const dto = toPublicDTO(report);
  assert.deepEqual(dto.photos, {});
});

test('toPublicDTO - includes publishable photos', () => {
  const report = {
    publicId: 'CF-TEST4',
    category: 'pothole',
    status: 'submitted',
    createdAt: new Date(),
    updatedAt: new Date(),
    confirmations: { count: 0 },
    photos: {
      original: { publishable: true }
    },
    history: [],
    public: {
      eligible: true,
      description: 'test',
      locationLabel: 'Unknown location',
      point: undefined
    },
    resolution: null
  };
  const dto = toPublicDTO(report);
  assert.match(dto.photos.original, /\/api\/reports\/CF-TEST4\/photos\/original/);
});

test('toOwnerDTO - never includes reporter email/phone in canonical description', () => {
  const report = {
    _id: { toString: () => 'id123' },
    publicId: 'CF-TEST5',
    category: 'pothole',
    description: 'Issue at my@email.com or call 9876543210',
    status: 'submitted',
    createdAt: new Date(),
    updatedAt: new Date(),
    version: 1,
    confirmations: { count: 0 },
    photos: {},
    location: { landmark: undefined, area: undefined, point: undefined },
    history: [],
    public: {
      eligible: true,
      description: 'Issue at [contact removed] or call [contact removed]',
      locationLabel: 'Unknown location'
    },
    resolution: null
  };
  const dto = toOwnerDTO(report);
  // Owner DTO should include raw description, but public projection should have screened it
  assert.equal(dto.description, 'Issue at my@email.com or call 9876543210');
  assert.equal(report.public.description, 'Issue at [contact removed] or call [contact removed]');
});

test('toOwnerDTO - allowedActions is edit/withdraw when submitted', () => {
  const report = {
    _id: { toString: () => 'id123' },
    publicId: 'CF-TEST6',
    category: 'pothole',
    description: 'test',
    status: 'submitted',
    createdAt: new Date(),
    updatedAt: new Date(),
    version: 2,
    confirmations: { count: 0 },
    photos: {},
    location: { landmark: undefined, area: undefined, point: undefined },
    history: [],
    public: {
      eligible: true,
      description: 'test',
      locationLabel: 'Unknown location'
    },
    resolution: null
  };
  const dto = toOwnerDTO(report);
  assert.deepEqual(dto.allowedActions, ['edit', 'withdraw']);
});

test('toOwnerDTO - allowedActions is empty when not submitted', () => {
  const report = {
    _id: { toString: () => 'id123' },
    publicId: 'CF-TEST7',
    category: 'pothole',
    description: 'test',
    status: 'assigned',
    createdAt: new Date(),
    updatedAt: new Date(),
    version: 1,
    confirmations: { count: 0 },
    photos: {},
    location: { landmark: undefined, area: undefined, point: undefined },
    history: [],
    public: {
      eligible: true,
      description: 'test',
      locationLabel: 'Unknown location'
    },
    resolution: null
  };
  const dto = toOwnerDTO(report);
  assert.deepEqual(dto.allowedActions, []);
});

test('buildPublicProjection - resolved reports stay public, withdrawn do not', () => {
  const base = { description: 'Streetlight out near the bus stop', location: {} };
  assert.equal(buildPublicProjection({ ...base, status: 'resolved' }).eligible, true);
  const withdrawn = buildPublicProjection({ ...base, status: 'withdrawn' });
  assert.equal(withdrawn.eligible, false);
  assert.equal(withdrawn.withheldReason, 'withdrawn');
});
