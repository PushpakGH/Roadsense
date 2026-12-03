// Resident report lifecycle. Every mutation is ONE conditional findOneAndUpdate (owner + status + version),
// so concurrent edits/withdrawals/claims respect the latest committed state and never leave partial history.
import { randomBytes, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { badRequest, conflict, notFound } from '../errors.js';
import { discardPhoto, stagePhoto } from '../media/photos.js';
import { buildPublicProjection } from './projection.js';
import { canReopen } from './reopen.js';
import { REOPEN_WINDOW_MS } from '../constants.js';
import { screenText } from './screening.js';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newPublicId() {
  const bytes = randomBytes(8);
  let id = '';
  for (let i = 0; i < 8; i++) id += CROCKFORD[bytes[i] & 31];
  return `CF-${id}`;
}

export function toObjectId(value) {
  return mongoose.isValidObjectId(value) && /^[a-f\d]{24}$/i.test(String(value)) ? new mongoose.Types.ObjectId(String(value)) : null;
}

export function buildLocation({ landmark, area, lat, lng }) {
  const location = { indicator: 'unknown' };
  if (landmark) location.landmark = landmark;
  if (area) location.area = area;
  if (lat !== undefined && lng !== undefined) location.point = { type: 'Point', coordinates: [lng, lat] };
  if (location.landmark || location.area || location.point) location.indicator = 'approximate';
  return location;
}

export function historyEvent(ctx, actor, kind, extra = {}) {
  return { eventId: randomUUID(), kind, actorId: toObjectId(actor.id), actorRole: actor.role, at: ctx.now(), ...extra };
}

export async function reporterOf(ctx, reporterId) {
  return ctx.models.User.findById(reporterId).select('email phone displayName').lean();
}

/** Explain why a conditional write matched nothing: 404 for missing/foreign, 409 otherwise. */
export async function explainMiss(ctx, filter, expected) {
  const current = await ctx.models.Report.findOne(filter).select('status version').lean();
  if (!current) throw notFound();
  if (expected.status && !expected.status.includes(current.status)) throw conflict('This report can no longer be changed in its current status.', 'INVALID_TRANSITION');
  if (expected.version !== undefined && current.version !== expected.version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');
  throw conflict();
}

export async function createReport(ctx, user, data, file) {
  const { Report } = ctx.models;
  const reporterId = toObjectId(user.id);
  if (data.requestKey) {
    const existing = await Report.findOne({ reporterId, requestKey: data.requestKey });
    if (existing) return { report: existing, replayed: true };
  }
  const staged = file ? await stagePhoto(ctx, file, { kind: 'original', publishable: data.photoPublishable === true }) : null;
  try {
    const location = buildLocation(data);
    const base = { category: data.category, description: data.description, location, status: 'submitted' };
    const reporter = await reporterOf(ctx, reporterId);
    const doc = {
      ...base,
      reporterId,
      ...(data.requestKey ? { requestKey: data.requestKey } : {}),
      photos: staged ? { original: staged } : {},
      version: 1,
      history: [historyEvent(ctx, user, 'submitted', { toStatus: 'submitted' })],
      public: buildPublicProjection(base, reporter || {})
    };
    for (let attempt = 0; ; attempt++) {
      try {
        // createdAt comes from the injectable clock (SLA, trends and City Pulse depend on it).
        const at = ctx.now();
        const report = await new Report({ ...doc, publicId: newPublicId(), createdAt: at, updatedAt: at }).save({ timestamps: false });
        return { report, replayed: false };
      } catch (err) {
        if (err?.code !== 11000) throw err;
        if (err.keyPattern?.requestKey) {
          if (staged) await discardPhoto(ctx, staged);
          const existing = await Report.findOne({ reporterId, requestKey: data.requestKey });
          if (existing) return { report: existing, replayed: true };
          throw err;
        }
        if (!err.keyPattern?.publicId || attempt >= 4) throw err; // publicId collision: retry with a new id
      }
    }
  } catch (err) {
    if (staged) await discardPhoto(ctx, staged);
    throw err;
  }
}

export async function listOwnReports(ctx, user, { page, pageSize, status, category, q }) {
  const filter = { reporterId: toObjectId(user.id), ...(status ? { status } : {}), ...(category ? { category } : {}) };
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = ['description', 'publicId', 'location.landmark', 'location.area'].map(key => ({ [key]: { $regex: escaped, $options: 'i' } }));
  }
  const [items, total] = await Promise.all([
    ctx.models.Report.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    ctx.models.Report.countDocuments(filter)
  ]);
  return { items, page, pageSize, total };
}

export async function getOwnReport(ctx, user, id) {
  const _id = toObjectId(id);
  const report = _id && await ctx.models.Report.findOne({ _id, reporterId: toObjectId(user.id) }).lean();
  if (!report) throw notFound();
  return report;
}

export async function editOwnReport(ctx, user, id, data, file) {
  if (file && data.removePhoto) throw badRequest('Choose either a new photo or remove the photo.', { photo: 'NOT_ALLOWED' });
  const current = await getOwnReport(ctx, user, id);
  if (current.status !== 'submitted') throw conflict('Only submitted reports can be edited.', 'INVALID_TRANSITION');
  if (current.version !== data.version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');

  // Merge the edit onto the version we just read; the version condition below guarantees nobody changed it since.
  const loc = current.location || {};
  const currentCoords = loc.point ? { lng: loc.point.coordinates[0], lat: loc.point.coordinates[1] } : {};
  // clearLocation first wipes the stored pin, landmark and area; values sent in the same body then apply on top.
  // A blank landmark/area ('' from the schema) clears that field; an absent one keeps the stored value.
  const location = buildLocation({
    landmark: data.landmark ?? (data.clearLocation ? undefined : loc.landmark),
    area: data.area ?? (data.clearLocation ? undefined : loc.area),
    ...(data.lat !== undefined ? { lat: data.lat, lng: data.lng } : data.clearLocation ? {} : currentCoords)
  });
  const staged = file ? await stagePhoto(ctx, file, { kind: 'original', publishable: data.photoPublishable === true }) : null;
  const oldPhoto = current.photos?.original;
  let original = oldPhoto;
  if (staged) original = staged;
  else if (data.removePhoto) original = undefined;
  else if (original && data.photoPublishable !== undefined) original = { ...original, publishable: data.photoPublishable };

  const base = { category: data.category ?? current.category, description: data.description ?? current.description, location, status: 'submitted', moderation: current.moderation };
  const reporter = await reporterOf(ctx, current.reporterId);
  const set = {
    category: base.category,
    description: base.description,
    location,
    public: buildPublicProjection(base, reporter || {})
  };
  const update = { $set: set, $inc: { version: 1 }, $push: { history: historyEvent(ctx, user, 'edited') } };
  if (original) set['photos.original'] = original; else update.$unset = { 'photos.original': '' };

  const filter = { _id: current._id, reporterId: current.reporterId, status: 'submitted', version: data.version };
  let updated;
  try {
    updated = await ctx.models.Report.findOneAndUpdate(filter, update, { new: true, lean: true });
  } catch (err) {
    if (staged) await discardPhoto(ctx, staged);
    throw err;
  }
  if (!updated) {
    if (staged) await discardPhoto(ctx, staged);
    await explainMiss(ctx, { _id: current._id, reporterId: current.reporterId }, { status: ['submitted'], version: data.version });
  }
  if (oldPhoto && oldPhoto.key !== original?.key) await discardPhoto(ctx, oldPhoto);
  return updated;
}

export async function withdrawOwnReport(ctx, user, id, { version }) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();
  const owner = { _id, reporterId: toObjectId(user.id) };
  const updated = await ctx.models.Report.findOneAndUpdate(
    { ...owner, status: 'submitted', version },
    {
      $set: { status: 'withdrawn', 'public.eligible': false, 'public.withheldReason': 'withdrawn' },
      $inc: { version: 1 },
      $push: { history: historyEvent(ctx, user, 'withdrawn', { fromStatus: 'submitted', toStatus: 'withdrawn' }) }
    },
    { new: true, lean: true }
  );
  if (!updated) await explainMiss(ctx, owner, { status: ['submitted'], version });
  return updated;
}

export async function reopenOwnReport(ctx, user, id, { version, reason }) {
  const current = await getOwnReport(ctx, user, id);
  const now = ctx.now();
  if (current.status !== 'resolved') throw conflict('Only resolved reports can be reopened.', 'INVALID_TRANSITION');
  if (current.version !== version) throw conflict('This report changed. Refresh and try again.', 'VERSION_CONFLICT');
  if (!canReopen(current, now)) throw conflict('The seven-day window for reopening this resolution has ended.', 'REOPEN_WINDOW_CLOSED');
  const assignee = await ctx.models.User.exists({ _id: current.assigneeId, role: 'officer', active: true });
  if (!assignee) throw conflict('The previous officer is unavailable. Contact the service operator for reassignment.', 'ASSIGNEE_UNAVAILABLE');
  const reporter = await reporterOf(ctx, current.reporterId);
  const { text: publicNote } = screenText(reason, { reporter: reporter || {} });
  const updated = await ctx.models.Report.findOneAndUpdate({
    _id: current._id, reporterId: current.reporterId, version, status: 'resolved',
    'resolution.resolvedAt': { $gte: new Date(now.getTime() - REOPEN_WINDOW_MS), $lte: now }
  }, {
    $set: { status: 'assigned', resolvedAt: null, resolution: null },
    $unset: { 'photos.after': '' },
    $inc: { version: 1, reopenCount: 1 },
    $push: {
      history: historyEvent(ctx, user, 'reopened', { fromStatus: 'resolved', toStatus: 'assigned', note: reason, publicNote: publicNote || null, assigneeId: current.assigneeId }),
      resolutionHistory: { ...current.resolution, ...(current.photos?.after ? { afterPhoto: current.photos.after } : {}) }
    }
  }, { new: true, lean: true });
  if (!updated) await explainMiss(ctx, { _id: current._id, reporterId: current.reporterId }, { status: ['resolved'], version });
  return updated;
}
