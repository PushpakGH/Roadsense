// Officer insights endpoints: /officer/insights and /officer/hotspots.
import { requireRole } from '../auth/middleware.js';
import { asyncRoute } from '../errors.js';
import { REPORTING_TIMEZONE } from '../time.js';
import { insightsAggregation, hotspotsAggregation } from './aggregate.js';

export async function register(api, ctx) {
  const officer = requireRole('officer');

  /**
   * GET /officer/insights
   * Full-collection aggregates: totals, byCategory, trend (8 weeks), resolutionAverages.
   */
  api.get('/officer/insights', officer, asyncRoute(async (req, res) => {
    const now = ctx.now();
    const result = await insightsAggregation(ctx.models.Report.collection, now);

    res.json({
      timezone: REPORTING_TIMEZONE,
      generatedAt: now.toISOString(),
      scope: 'all CivicFix reports (withdrawn excluded)',
      totals: result.totals || {
        open: 0,
        submitted: 0,
        assigned: 0,
        inProgress: 0,
        resolved: 0,
        overdue: 0
      },
      byCategory: result.byCategory || [],
      trend: result.trend || [],
      resolutionAverages: result.resolutionAverages || []
    });
  }));

  /**
   * GET /officer/hotspots
   * Protected location clustering: cells with 2+ reports, unmappedCount.
   */
  api.get('/officer/hotspots', officer, asyncRoute(async (req, res) => {
    const now = ctx.now();
    const weeks = (await import('../time.js')).trendWeeks(now);
    const result = await hotspotsAggregation(ctx.models.Report.collection, now);

    res.json({
      cellSizeM: 250,
      windowStart: weeks[0].start.toISOString(),
      windowEnd: now.toISOString(),
      minReports: 2,
      cells: result.cells || [],
      unmappedCount: result.unmappedCount || 0
    });
  }));
}
