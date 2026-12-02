// Labelled browser-only preview calculations. Live mode always uses protected API aggregates.
const policy = {
  water_leak: [4, 24],
  pothole: [3, 48],
  garbage: [2, 48],
  streetlight: [2, 72],
};
const day = 86400000,
  week = 7 * day;
export function previewTriage(r, now = new Date()) {
  const [severity, targetHours] = policy[r.category];
  const dueAt = new Date(
    +new Date(r.createdAt) + targetHours * 3600000,
  ).toISOString();
  const open = ["submitted", "assigned", "in_progress"].includes(r.status);
  return {
    dueAt,
    overdue: open && +now > +new Date(dueAt),
    priority: open
      ? severity * 10 +
        Math.floor(
          (10 * Math.max(0, +now - +new Date(r.createdAt))) /
            (targetHours * 3600000),
        ) +
        Math.min(r.confirmationCount || 0, 10) +
        10 * (r.reopenCount || 0)
      : null,
    severity,
    targetHours,
    policy: "demo",
  };
}
function monday(now) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return +date;
}
export function previewInsights(records, now = new Date()) {
  const rows = records.filter((r) => r.status !== "withdrawn"),
    start = monday(now) - 7 * week;
  const open = rows.filter((r) =>
    ["submitted", "assigned", "in_progress"].includes(r.status),
  );
  const resolved = rows.filter((r) => r.status === "resolved");
  const recent = resolved.filter(
    (r) =>
      +new Date(r.resolution?.resolvedAt) >= start &&
      +new Date(r.resolution?.resolvedAt) < start + 8 * week,
  );
  return {
    timezone: "UTC",
    generatedAt: now.toISOString(),
    scope: "all CivicFix reports (withdrawn excluded)",
    totals: {
      open: open.length,
      submitted: rows.filter((r) => r.status === "submitted").length,
      assigned: rows.filter((r) => r.status === "assigned").length,
      inProgress: rows.filter((r) => r.status === "in_progress").length,
      resolved: resolved.length,
      overdue: open.filter((r) => previewTriage(r, now).overdue).length,
      resolvedWithoutPhoto: resolved.filter((r) => !r.photos?.after).length,
    },
    trend: Array.from({ length: 8 }, (_, i) => ({
      weekStart: new Date(start + i * week).toISOString(),
      created: rows.filter(
        (r) =>
          +new Date(r.createdAt) >= start + i * week &&
          +new Date(r.createdAt) < start + (i + 1) * week,
      ).length,
      resolved: resolved.filter(
        (r) =>
          +new Date(r.resolution?.resolvedAt) >= start + i * week &&
          +new Date(r.resolution?.resolvedAt) < start + (i + 1) * week,
      ).length,
    })),
    byCategory: Object.keys(policy).map((category) => ({
      category,
      open: open.filter((r) => r.category === category).length,
      resolved: resolved.filter((r) => r.category === category).length,
      total: rows.filter((r) => r.category === category).length,
    })),
    resolutionAverages: Object.keys(policy).map((category) => {
      const items = recent.filter((r) => r.category === category);
      return {
        category,
        averageDays: items.length
          ? Math.round(
              (items.reduce(
                (n, r) =>
                  n +
                  (+new Date(r.resolution.resolvedAt) -
                    +new Date(r.createdAt)) /
                    day,
                0,
              ) /
                items.length) *
                10,
            ) / 10
          : null,
        resolvedCount: items.length,
      };
    }),
  };
}
export function previewHotspots(records, now = new Date()) {
  const start = monday(now) - 7 * week,
    cells = new Map();
  let unmappedCount = 0;
  for (const r of records) {
    if (
      r.status === "withdrawn" ||
      +new Date(r.createdAt) < start ||
      +new Date(r.createdAt) >= +now
    )
      continue;
    const p = r.location?.point;
    if (!p) {
      unmappedCount++;
      continue;
    }
    const dy = 250 / 111320,
      row = Math.floor(p.lat / dy),
      lat = (row + 0.5) * dy,
      dx = 250 / (111320 * Math.cos((lat * Math.PI) / 180)),
      col = Math.floor(p.lng / dx),
      cellId = `${row}:${col}`;
    const c = cells.get(cellId) || {
      cellId,
      center: { lat, lng: (col + 0.5) * dx },
      total: 0,
      byCategory: {},
    };
    c.total++;
    c.byCategory[r.category] = (c.byCategory[r.category] || 0) + 1;
    cells.set(cellId, c);
  }
  return {
    cellSizeM: 250,
    windowStart: new Date(start).toISOString(),
    windowEnd: now.toISOString(),
    minReports: 2,
    unmappedCount,
    cells: [...cells.values()]
      .filter((c) => c.total >= 2)
      .sort((a, b) => b.total - a.total || a.cellId.localeCompare(b.cellId)),
  };
}
