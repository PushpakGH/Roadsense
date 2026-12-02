// Grid cell calculation tests: boundary conditions, cell consistency, center validity.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cellFor, cellCenter } from '../../src/civicfix/insights/grid.js';

const D_LAT = 250 / 111320; // ~0.002247

test('cellFor: points 10m apart in same cell share cellId', () => {
  // Mumbai coordinates around 19.0760, 72.8777
  const p1 = cellFor(19.0760, 72.8777);
  const p2 = cellFor(19.0760 + 10 / 111320, 72.8777 + 10 / (111320 * Math.cos((19.0760 * Math.PI) / 180)));
  assert.equal(p1.cellId, p2.cellId, 'points 10m apart should be in same cell');
});

test('cellFor: points straddling row boundary differ in row', () => {
  const lat = 1 * D_LAT; // exact row boundary
  const p1 = cellFor(lat - 0.00001, 72.0);
  const p2 = cellFor(lat + 0.00001, 72.0);
  assert.notEqual(p1.row, p2.row, 'points straddling row should differ in row');
  assert.notEqual(p1.cellId, p2.cellId);
});

test('cellFor: points straddling col boundary differ in col', () => {
  const lng = 1 * (250 / (111320 * Math.cos((19.0 * Math.PI) / 180))); // exact col boundary at lat ~19
  const p1 = cellFor(19.0, lng - 0.00001);
  const p2 = cellFor(19.0, lng + 0.00001);
  assert.notEqual(p1.col, p2.col, 'points straddling col should differ in col');
  assert.notEqual(p1.cellId, p2.cellId);
});

test('cellCenter: center of cell lies inside its cell', () => {
  const cell = cellFor(19.0760, 72.8777);
  const center = cellCenter(cell.row, cell.col);
  const recomputed = cellFor(center.lat, center.lng);
  assert.equal(recomputed.cellId, cell.cellId, 'center should map back to same cell');
});

test('cellFor: works with negative lat/lng', () => {
  const p1 = cellFor(-33.8688, 151.2093); // Sydney
  const p2 = cellFor(-33.8688, 151.2093);
  assert.equal(p1.cellId, p2.cellId);
  assert.strictEqual(typeof p1.row, 'number');
  assert.strictEqual(typeof p1.col, 'number');
  assert(Number.isFinite(p1.row) && Number.isFinite(p1.col));
});

test('cellCenter: adjacent cells are ~250m apart', () => {
  const c1 = cellCenter(0, 0);
  const c2 = cellCenter(0, 1); // col+1
  const c3 = cellCenter(1, 0); // row+1

  // Distance between adjacent cells (Haversine approximation)
  const toRad = (d) => (d * Math.PI) / 180;
  const haversine = (lat1, lng1, lat2, lng2) => {
    const R = 6371000; // Earth radius in meters
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const distCol = haversine(c1.lat, c1.lng, c2.lat, c2.lng);
  const distRow = haversine(c1.lat, c1.lng, c3.lat, c3.lng);

  // Distance should be ~250m ± 2.5% (tolerance for curvature near equator)
  const tolerance = 250 * 0.025;
  assert(Math.abs(distCol - 250) < tolerance, `col distance ${distCol}m not within ±${tolerance}m of 250m`);
  assert(Math.abs(distRow - 250) < tolerance, `row distance ${distRow}m not within ±${tolerance}m of 250m`);
});

test('cellFor/cellCenter: round-trip consistency', () => {
  const cases = [
    { lat: 0, lng: 0 },
    { lat: 19.0760, lng: 72.8777 }, // Mumbai
    { lat: 51.5074, lng: -0.1278 }, // London
    { lat: -33.8688, lng: 151.2093 }, // Sydney
    { lat: 40.7128, lng: -74.0060 } // New York
  ];

  for (const { lat, lng } of cases) {
    const cell = cellFor(lat, lng);
    const center = cellCenter(cell.row, cell.col);
    const recomputed = cellFor(center.lat, center.lng);
    assert.equal(
      recomputed.cellId, cell.cellId,
      `round-trip failed for (${lat}, ${lng}): got cellId ${recomputed.cellId}, expected ${cell.cellId}`
    );
  }
});
