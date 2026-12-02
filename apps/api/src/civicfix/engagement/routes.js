// Engagement routes: nearby reports and confirmations. Resident-only.
// Registered BEFORE reports/me-routes so GET /me/reports/nearby is captured here.
import { requireRole } from '../auth/middleware.js';
import { asyncRoute, badRequest, conflict, forbidden, notFound, parseOr400 } from '../errors.js';
import { NEARBY_RADIUS_M, OPEN_STATUSES } from '../constants.js';
import { toObjectId } from '../reports/service.js';
import { z } from 'zod';

const nearbyQuerySchema = z.object({
  category: z.enum(['pothole', 'garbage', 'streetlight', 'water_leak']),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180)
}).strict();

const confirmationSchema = z.object({}).strict(); // empty body

export async function register(api, ctx) {
  const resident = requireRole('resident');

  /**
   * GET /me/reports/nearby?category&lat&lng
   * Find nearby visible reports of the same category, excluding own reports and closed ones.
   * Uses $geoNear (must be first aggregation stage) to find reports within NEARBY_RADIUS_M.
   */
  api.get('/me/reports/nearby', resident, asyncRoute(async (req, res) => {
    const query = parseOr400(nearbyQuerySchema, req.query);
    const myId = toObjectId(req.auth.user.id);

    // Build the aggregation pipeline with $geoNear as the first stage.
    // key: 'public.point' specifies which 2dsphere index to use (there are two in the schema).
    const pipeline = [
      {
        $geoNear: {
          near: {
            type: 'Point',
            coordinates: [query.lng, query.lat]
          },
          key: 'public.point',
          distanceField: 'distance',
          maxDistance: NEARBY_RADIUS_M,
          spherical: true,
          query: {
            'public.eligible': true,
            status: { $in: OPEN_STATUSES },
            category: query.category,
            reporterId: { $ne: myId }
          }
        }
      },
      { $limit: 5 }
    ];

    const reports = await ctx.models.Report.aggregate(pipeline);

    // Build response without exposing point, id, or confirmer userIds
    const items = reports.map(report => ({
      publicId: report.publicId,
      category: report.category,
      description: report.public.description,
      status: report.status,
      location: {
        label: report.public.locationLabel,
        indicator: report.location?.indicator === 'approximate' ? 'approximate' : 'unknown'
      },
      createdAt: report.createdAt,
      confirmationCount: report.confirmations?.count || 0,
      confirmedByMe: (report.confirmations?.userIds || []).some(uid => uid.equals(myId))
    }));

    res.json({ items });
  }));

  /**
   * PUT /me/confirmations/:publicId
   * Confirm (add oneself to the confirmation set) on another resident's report.
   * ONE conditional update: add userId to confirmations.userIds and increment count.
   * No version bump.
   */
  api.put('/me/confirmations/:publicId', resident, asyncRoute(async (req, res) => {
    parseOr400(confirmationSchema, req.body || {});
    const myId = toObjectId(req.auth.user.id);
    const { publicId } = req.params;

    // First check: is it my own report? (before attempting the update)
    const ownCheck = await ctx.models.Report.findOne({ publicId, reporterId: myId }).select('_id').lean();
    if (ownCheck) throw forbidden('You cannot confirm your own report.', 'SELF_CONFIRMATION');

    // Try to update with all constraints in one conditional write.
    const updated = await ctx.models.Report.findOneAndUpdate(
      {
        publicId,
        'public.eligible': true,
        status: { $in: OPEN_STATUSES },
        reporterId: { $ne: myId },
        'confirmations.userIds': { $ne: myId } // Only add if not already confirmed
      },
      {
        $addToSet: { 'confirmations.userIds': myId },
        $inc: { 'confirmations.count': 1 }
      },
      { new: true, lean: true }
    );

    if (updated) {
      // Successfully added
      return res.json({
        publicId: updated.publicId,
        confirmed: true,
        confirmationCount: updated.confirmations?.count || 0
      });
    }

    // Update failed; explain why
    const current = await ctx.models.Report.findOne({ publicId }).select('status reporterId confirmations public').lean();
    if (!current) throw notFound('Report not found.');

    // Visibility first: hidden/withdrawn reports are 404 regardless of past confirmations.
    if (!current.public?.eligible || current.status === 'withdrawn') throw notFound('Report not found.');
    if (!OPEN_STATUSES.includes(current.status)) throw conflict('This report is closed.', 'INVALID_TRANSITION');
    // Already confirmed → idempotent success with the current count.
    if ((current.confirmations?.userIds || []).some(uid => uid.equals(myId))) {
      return res.json({ publicId, confirmed: true, confirmationCount: current.confirmations?.count || 0 });
    }

    throw notFound('Report not found.');
  }));
}
