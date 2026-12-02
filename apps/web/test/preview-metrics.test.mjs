import test from "node:test";
import assert from "node:assert/strict";
import {
  previewInsights,
  previewHotspots,
  previewTriage,
} from "../src/previewMetrics.js";

const now = new Date("2026-12-03T12:00:00Z");
const rows = [
  {
    category: "water_leak",
    status: "assigned",
    createdAt: "2026-12-01T00:00:00Z",
    confirmationCount: 2,
    reopenCount: 1,
    location: { point: { lat: 19.076, lng: 72.878 } },
  },
  {
    category: "pothole",
    status: "submitted",
    createdAt: "2026-12-01T01:00:00Z",
    location: { point: { lat: 19.076, lng: 72.878 } },
  },
  {
    category: "garbage",
    status: "resolved",
    createdAt: "2026-11-29T00:00:00Z",
    resolution: { resolvedAt: "2026-12-01T00:00:00Z" },
    photos: {},
    location: {},
  },
  {
    category: "streetlight",
    status: "withdrawn",
    createdAt: "2026-12-01T00:00:00Z",
    location: {},
  },
];
test("preview insights match API shape, exclude withdrawn, retain zero categories and null averages", () => {
  const d = previewInsights(rows, now);
  assert.deepEqual(d.totals, {
    open: 2,
    submitted: 1,
    assigned: 1,
    inProgress: 0,
    resolved: 1,
    overdue: 2,
    resolvedWithoutPhoto: 1,
  });
  assert.equal(d.timezone, "UTC");
  assert.equal(d.trend.length, 8);
  assert.equal(d.byCategory.length, 4);
  assert.equal(d.trend.at(-1).created, 2);
  assert.equal(d.trend.at(-1).resolved, 1);
  assert.deepEqual(
    d.resolutionAverages.find((c) => c.category === "garbage"),
    { category: "garbage", averageDays: 2, resolvedCount: 1 },
  );
  assert.equal(
    d.resolutionAverages.find((c) => c.category === "streetlight").averageDays,
    null,
  );
});
test("preview triage includes reopen and confirmation increments, closed reports have no priority", () => {
  const r = rows[0],
    base = previewTriage({ ...r, reopenCount: 0, confirmationCount: 0 }, now);
  assert.equal(previewTriage(r, now).priority, base.priority + 12);
  assert.equal(previewTriage(rows[2], now).priority, null);
});
test("preview hotspots cluster counts, missing location fallback and empty shape", () => {
  const h = previewHotspots(rows, now);
  assert.equal(h.cells.length, 1);
  assert.equal(h.cells[0].total, 2);
  assert.equal(h.unmappedCount, 1);
  assert.equal(h.cellSizeM, 250);
  assert.equal(h.minReports, 2);
  assert.equal(previewHotspots([], now).cells.length, 0);
});
