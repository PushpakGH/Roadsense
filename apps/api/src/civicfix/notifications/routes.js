// Resident notifications, derived from committed report history (one alert per status event; no separate
// notification store). Read receipts are unique per {userId, eventId}.
import { z } from 'zod';
import { requireRole } from '../auth/middleware.js';
import { asyncRoute, notFound, parseOr400 } from '../errors.js';
import { NOTIFY_EVENT_KINDS } from '../constants.js';
import { toObjectId } from '../reports/service.js';
import { pageQuery } from '../reports/validation.js';

const listSchema = z.object(pageQuery).strict();
const readSchema = z.object({
  eventIds: z.array(z.string().min(1).max(100)).min(1).max(100).optional(),
  all: z.literal(true).optional()
}).strict().superRefine((d, c) => {
  if (!d.eventIds && !d.all) c.addIssue({ code: z.ZodIssueCode.custom, path: ['eventIds'], message: 'REQUIRED' });
});

/** Aggregation stages producing one row per notification event owned by `userId`, with a `read` flag. */
function notificationStages(userId, role = 'resident') {
  const officer = role === 'officer';
  const eventMatch = officer ? { 'history.kind': 'reopened', 'history.assigneeId': userId } : { 'history.kind': { $in: NOTIFY_EVENT_KINDS } };
  return [
    { $match: officer ? { history: { $elemMatch: { kind: 'reopened', assigneeId: userId } } } : { reporterId: userId, 'history.kind': { $in: NOTIFY_EVENT_KINDS } } },
    { $unwind: '$history' },
    { $match: eventMatch },
    { $lookup: {
      from: 'notification_receipts',
      let: { eventId: '$history.eventId' },
      pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$eventId', '$$eventId'] }, { $eq: ['$userId', userId] }] } } }, { $limit: 1 }],
      as: 'receipt'
    } },
    { $project: {
      _id: 0,
      eventId: '$history.eventId', kind: '$history.kind', status: '$history.toStatus', at: '$history.at',
      read: { $gt: [{ $size: '$receipt' }, 0] },
      report: { id: { $toString: '$_id' }, publicId: '$publicId', category: '$category' }
    } }
  ];
}

async function unreadCount(ctx, userId, role) {
  const [row] = await ctx.models.Report.aggregate([...notificationStages(userId, role), { $match: { read: false } }, { $count: 'n' }]);
  return row?.n || 0;
}

export function register(api, ctx) {
  registerFor(api, ctx, '/me', 'resident');
  registerFor(api, ctx, '/officer', 'officer');
}

function registerFor(api, ctx, scope, role) {
  const guard = requireRole(role);

  api.get(scope + '/notifications', guard, asyncRoute(async (req, res) => {
    const { page, pageSize } = parseOr400(listSchema, req.query);
    const userId = toObjectId(req.auth.user.id);
    const [result] = await ctx.models.Report.aggregate([
      ...notificationStages(userId, role),
      { $facet: {
        items: [{ $sort: { at: -1, eventId: 1 } }, { $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        total: [{ $count: 'n' }],
        unread: [{ $match: { read: false } }, { $count: 'n' }]
      } }
    ]);
    res.json({ items: result.items, page, pageSize, total: result.total[0]?.n || 0, unreadCount: result.unread[0]?.n || 0 });
  }));

  api.post(scope + '/notifications/read', guard, asyncRoute(async (req, res) => {
    const data = parseOr400(readSchema, req.body || {});
    const userId = toObjectId(req.auth.user.id);
    const owned = await ctx.models.Report.aggregate([
      ...notificationStages(userId, role).slice(0, 3),
      ...(data.all ? [] : [{ $match: { 'history.eventId': { $in: data.eventIds } } }]),
      { $project: { _id: 0, eventId: '$history.eventId' } }
    ]);
    const ownedIds = new Set(owned.map(o => o.eventId));
    const eventIds = data.all ? [...ownedIds] : [...new Set(data.eventIds)];
    // Validate ownership of EVERY id before writing anything.
    if (eventIds.some(id => !ownedIds.has(id))) throw notFound('Notification not found.');
    if (eventIds.length) {
      try {
        await ctx.models.NotificationReceipt.bulkWrite(eventIds.map(eventId => ({
          updateOne: { filter: { userId, eventId }, update: { $setOnInsert: { userId, eventId, readAt: ctx.now() } }, upsert: true }
        })), { ordered: false });
      } catch (err) {
        // Concurrent identical upserts can race on the unique index; the receipt exists either way.
        const errors = err?.writeErrors || [];
        if (!(err?.code === 11000 || (errors.length && errors.every(e => e.code === 11000)))) throw err;
      }
    }
    res.json({ unreadCount: await unreadCount(ctx, userId, role) });
  }));
}
