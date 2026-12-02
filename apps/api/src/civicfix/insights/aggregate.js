// MongoDB aggregation queries for /officer/insights and /officer/hotspots.
import { OPEN_STATUSES, SLA, CATEGORIES } from '../constants.js';
import { trendWeeks } from '../time.js';
import { cellFor, cellCenter } from './grid.js';

const DAY_MS = 86400000;
const WEEK_MS = 7 * DAY_MS;

/** Per-category "overdue" expression: open AND now > createdAt + targetHours (CONTRACT demo SLA). */
function overdueExpression(now) {
  return {
    $and: [
      { $in: ['$status', OPEN_STATUSES] },
      { $switch: {
        branches: Object.entries(SLA).map(([category, { targetHours }]) => ({
          case: { $eq: ['$category', category] },
          then: { $gt: [new Date(now), { $add: ['$createdAt', targetHours * 3600000] }] }
        })),
        default: false
      } }
    ]
  };
}

/**
 * GET /officer/insights aggregation over the FULL collection (withdrawn excluded), never a page.
 * totals/byCategory: current state of every non-withdrawn report.
 * trend: 8 Monday-UTC weeks; created by createdAt, resolved by resolvedAt.
 * resolutionAverages: reports resolved inside the 8-week window, mean days createdAt→resolvedAt, null if none.
 */
export async function insightsAggregation(collection, now) {
  const weeks = trendWeeks(now);
  const windowStart = weeks[0].start;
  const windowEnd = weeks[weeks.length - 1].end;
  const weekIndex = field => ({ $floor: { $divide: [{ $subtract: [field, windowStart] }, WEEK_MS] } });
  const isOpen = { $in: ['$status', OPEN_STATUSES] };
  const count = cond => ({ $sum: { $cond: [cond, 1, 0] } });

  const [facets] = await collection.aggregate([
    { $match: { status: { $ne: 'withdrawn' } } },
    { $facet: {
      totals: [{ $group: {
        _id: null,
        open: count(isOpen),
        submitted: count({ $eq: ['$status', 'submitted'] }),
        assigned: count({ $eq: ['$status', 'assigned'] }),
        inProgress: count({ $eq: ['$status', 'in_progress'] }),
        resolved: count({ $eq: ['$status', 'resolved'] }),
        overdue: count(overdueExpression(now)),
        resolvedWithoutPhoto: count({ $and: [{ $eq: ['$status', 'resolved'] }, { $eq: [{ $ifNull: ['$photos.after', null] }, null] }] })
      } }],
      byCategory: [{ $group: { _id: '$category', open: count(isOpen), resolved: count({ $eq: ['$status', 'resolved'] }), total: { $sum: 1 } } }],
      created: [
        { $match: { createdAt: { $gte: windowStart, $lt: windowEnd } } },
        { $group: { _id: weekIndex('$createdAt'), n: { $sum: 1 } } }
      ],
      resolvedTrend: [
        { $match: { status: 'resolved', resolvedAt: { $gte: windowStart, $lt: windowEnd } } },
        { $group: { _id: weekIndex('$resolvedAt'), n: { $sum: 1 } } }
      ],
      averages: [
        { $match: { status: 'resolved', resolvedAt: { $gte: windowStart, $lt: windowEnd } } },
        { $group: { _id: '$category', avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } }, resolvedCount: { $sum: 1 } } }
      ]
    } }
  ]).toArray();

  const t = facets.totals[0] || {};
  const totals = { open: t.open || 0, submitted: t.submitted || 0, assigned: t.assigned || 0, inProgress: t.inProgress || 0, resolved: t.resolved || 0, overdue: t.overdue || 0, resolvedWithoutPhoto: t.resolvedWithoutPhoto || 0 };
  const byCat = new Map(facets.byCategory.map(r => [r._id, r]));
  const byCategory = CATEGORIES.map(category => {
    const r = byCat.get(category);
    return { category, open: r?.open || 0, resolved: r?.resolved || 0, total: r?.total || 0 };
  });
  const created = new Map(facets.created.map(r => [r._id, r.n]));
  const resolved = new Map(facets.resolvedTrend.map(r => [r._id, r.n]));
  const trend = weeks.map((w, i) => ({ weekStart: w.start.toISOString(), created: created.get(i) || 0, resolved: resolved.get(i) || 0 }));
  const avg = new Map(facets.averages.map(r => [r._id, r]));
  const resolutionAverages = CATEGORIES.map(category => {
    const r = avg.get(category);
    return { category, averageDays: r ? Math.round((r.avgMs / DAY_MS) * 10) / 10 : null, resolvedCount: r?.resolvedCount || 0 };
  });
  return { totals, byCategory, trend, resolutionAverages };
}

/**
 * Aggregation for GET /officer/hotspots: 8-week protected location clustering.
 * Returns { cells, unmappedCount }.
 */
export async function hotspotsAggregation(collection, now) {
  const weeks = trendWeeks(now);
  const windowStart = weeks[0].start;
  const windowEnd = now;

  // Fetch all reports with/without location in the window (not withdrawn)
  const reports = await collection
    .find({
      status: { $ne: 'withdrawn' },
      createdAt: { $gte: windowStart, $lt: windowEnd }
    })
    .project({ 'location.point': 1, category: 1 })
    .toArray();

  // Separate mapped and unmapped, cluster mapped into cells
  const cells = new Map(); // cellId -> { row, col, total, byCategory }
  let unmappedCount = 0;

  for (const report of reports) {
    if (report.location?.point) {
      const [lng, lat] = report.location.point.coordinates;
      const { row, col, cellId } = cellFor(lat, lng);
      if (!cells.has(cellId)) {
        cells.set(cellId, { row, col, total: 0, byCategory: {} });
      }
      const cell = cells.get(cellId);
      cell.total++;
      cell.byCategory[report.category] = (cell.byCategory[report.category] || 0) + 1;
    } else {
      unmappedCount++;
    }
  }

  // Filter to cells with at least 2 reports and build result
  const cellResults = [];
  for (const [cellId, cellData] of cells) {
    if (cellData.total >= 2) {
      const { lat, lng } = cellCenter(cellData.row, cellData.col);
      cellResults.push({
        cellId,
        center: { lat, lng },
        total: cellData.total,
        byCategory: cellData.byCategory
      });
    }
  }

  // Sort cells by total descending, then cellId
  cellResults.sort((a, b) => b.total - a.total || a.cellId.localeCompare(b.cellId));

  return { cells: cellResults, unmappedCount };
}

