import assert from 'node:assert/strict';
import test from 'node:test';
import { currentWeek, trendWeeks, weekStartUTC } from '../../src/civicfix/time.js';
import { dueAt, priorityScore, triageFor } from '../../src/civicfix/triage.js';

test('weekStartUTC: Monday 00:00 UTC boundaries', () => {
  assert.equal(weekStartUTC('2026-12-02T09:00:00Z').toISOString(), '2026-11-30T00:00:00.000Z'); // Wed
  assert.equal(weekStartUTC('2026-11-30T00:00:00Z').toISOString(), '2026-11-30T00:00:00.000Z'); // Mon exact
  assert.equal(weekStartUTC('2026-11-29T23:59:59.999Z').toISOString(), '2026-11-23T00:00:00.000Z'); // Sun last ms
  assert.equal(currentWeek('2026-12-06T23:00:00Z').end.toISOString(), '2026-12-07T00:00:00.000Z');
  const weeks = trendWeeks('2026-12-02T00:00:00Z');
  assert.equal(weeks.length, 8);
  assert.equal(weeks[7].start.toISOString(), '2026-11-30T00:00:00.000Z');
  assert.equal(weeks[0].start.toISOString(), '2026-10-12T00:00:00.000Z');
});

test('triage: due, overdue boundaries and priority formula', () => {
  const created = new Date('2026-12-01T00:00:00Z');
  const r = { category: 'water_leak', createdAt: created, status: 'submitted', confirmations: { count: 12 } };
  assert.equal(dueAt('water_leak', created).toISOString(), '2026-12-02T00:00:00.000Z');
  assert.equal(triageFor(r, '2026-12-01T23:59:59Z').overdue, false);
  assert.equal(triageFor(r, '2026-12-02T00:00:00Z').overdue, false, 'at deadline is not overdue');
  assert.equal(triageFor(r, '2026-12-02T00:00:01Z').overdue, true);
  assert.equal(triageFor({ ...r, status: 'resolved' }, '2026-12-05T00:00:00Z').overdue, false, 'badge removed on close');
  // 36h old water leak: 10*4 + floor(10*36/24)=15 + min(12,10)=10 → 65
  assert.equal(priorityScore(r, '2026-12-02T12:00:00Z'), 65);
  assert.equal(priorityScore({ ...r, status: 'withdrawn' }, '2026-12-02T12:00:00Z'), null);
});
