/**
 * City Pulse: weekly metrics, pins, and gallery.
 * Uses aggregation pipeline to compute metrics independent of pin/gallery limits.
 */
import { currentWeek, elapsedDays, REPORTING_TIMEZONE } from '../time.js';
import { isPublicVisible } from './visibility.js';

export async function getCityPulse(ctx) {
  const Report = ctx.models.Report;
  const now = ctx.now();
  const { start, end } = currentWeek(now);

  // Get metrics via aggregation (independent of pin/gallery limits)
  const metricsAgg = await Report.aggregate([
    {
      $match: {
        'public.eligible': true,
        status: { $ne: 'withdrawn' }
      }
    },
    {
      $facet: {
        reportedThisWeek: [
          { $match: { createdAt: { $gte: start, $lt: end } } },
          { $count: 'count' }
        ],
        fixedThisWeek: [
          { $match: { resolvedAt: { $gte: start, $lt: end } } },
          { $count: 'count' }
        ],
        resolvedStats: [
          {
            $match: {
              resolvedAt: { $gte: start, $lt: end },
              status: 'resolved'
            }
          },
          {
            $project: {
              daysToFix: {
                $divide: [
                  { $subtract: ['$resolvedAt', '$createdAt'] },
                  86400000 // ms per day
                ]
              }
            }
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              avgDays: { $avg: '$daysToFix' }
            }
          }
        ]
      }
    }
  ]);

  const [result] = metricsAgg;
  const reportedCount = result.reportedThisWeek[0]?.count || 0;
  const fixedCount = result.fixedThisWeek[0]?.count || 0;
  let averageDaysToFix = null;
  if (result.resolvedStats.length > 0 && result.resolvedStats[0].count > 0) {
    const avg = result.resolvedStats[0].avgDays;
    averageDaysToFix = Math.round(avg * 10) / 10; // round to 1 decimal
  }

  // Get pins: visible reports with point, newest first, limit 500
  const pinFilter = { 'public.eligible': true, status: { $ne: 'withdrawn' }, 'public.point': { $exists: true } };
  const [pinsRaw, pinsTotal] = await Promise.all([
    Report.find(pinFilter).select('publicId category status public.point public.description public.locationLabel').sort({ createdAt: -1, _id: -1 }).limit(500).lean(),
    Report.countDocuments(pinFilter) // true total, independent of the 500-pin bound
  ]);

  const pins = pinsRaw.map(report => ({
    publicId: report.publicId,
    category: report.category,
    status: report.status,
    // Only the screened projection, never canonical text or reporter identity.
    description: (report.public.description || '').slice(0, 240),
    locationLabel: report.public.locationLabel || '',
    point: {
      lat: report.public.point.coordinates[1],
      lng: report.public.point.coordinates[0]
    }
  }));

  // Get gallery: visible resolved reports with publishable after-photo, newest resolvedAt first, limit 12
  const galleryRaw = await Report.find({
    'public.eligible': true,
    status: 'resolved',
    'photos.after': { $exists: true },
    'photos.after.publishable': true
  }).sort({ resolvedAt: -1, createdAt: -1, _id: -1 }).limit(12).lean();

  const gallery = galleryRaw.map(report => {
    const item = {
      publicId: report.publicId,
      category: report.category,
      resolvedAt: report.resolvedAt,
      photos: {}
    };
    if (report.photos?.original?.publishable) {
      item.photos.original = `/api/reports/${report.publicId}/photos/original`;
    }
    if (report.photos?.after?.publishable) {
      item.photos.after = `/api/reports/${report.publicId}/photos/after`;
    }
    return item;
  });

  return {
    timezone: REPORTING_TIMEZONE,
    week: { start, end },
    metrics: {
      reportedThisWeek: reportedCount,
      fixedThisWeek: fixedCount,
      averageDaysToFix
    },
    pins,
    pinsTotal,
    gallery,
    generatedAt: now
  };
}
