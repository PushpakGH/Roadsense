// Officer report management service. Every mutation is ONE conditional findOneAndUpdate
// with status/assignee/version in the filter, ensuring concurrent mutations respect committed state.
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { discardPhoto, stagePhoto } from '../media/photos.js';
import { screenText } from '../reports/screening.js';
import { buildPublicProjection } from '../reports/projection.js';
import { toObjectId, historyEvent, reporterOf } from '../reports/service.js';
import { OPEN_STATUSES } from '../constants.js';
import { triageFor, priorityExpression } from '../triage.js';

export async function listActiveOfficers(ctx) {
  const officers = await ctx.models.User.find({ role: 'officer', active: true })
    .select('_id displayName')
    .sort({ displayName: 1 })
    .lean();
  return officers.map(o => ({ id: o._id.toString(), displayName: o.displayName }));
}

export async function listOfficerReports(ctx, officer, { view = 'open', sort = null, category, status, q, page, pageSize }) {
  const filter = {};

  // View filter
  if (view === 'unassigned') {
    filter.status = { $in: ['submitted'] };
    filter.assigneeId = null;
  } else if (view === 'mine') {
    filter.assigneeId = toObjectId(officer.id);
    filter.status = { $in: OPEN_STATUSES };
  } else if (view === 'open') {
    filter.status = { $in: OPEN_STATUSES };
  } else if (view === 'withdrawn') {
    filter.status = 'withdrawn';
  } else if (view === 'resolved') {
    filter.status = 'resolved';
  } else if (view === 'all') {
    // No status filter
  }

  if (category) filter.category = category;
  if (status) {
    // A status filter narrows the view; it never widens it (view=open&status=withdrawn → empty).
    const allowed = filter.status === undefined ? null : (filter.status.$in || [filter.status]);
    filter.status = !allowed || allowed.includes(status) ? status : { $in: [] };
  }

  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ description: rx }, { 'location.landmark': rx }, { 'location.area': rx }, { publicId: rx }];
  }

  // Determine actual sort (default depends on view)
  const actualSort = sort || (['open', 'unassigned', 'mine'].includes(view) ? 'priority' : 'newest');

  // Build aggregation pipeline with priority
  const now = ctx.now();
  const pipeline = [
    { $match: filter },
    { $addFields: { priority: priorityExpression(now) } }
  ];

  // Add sort stage
  if (actualSort === 'priority') {
    pipeline.push({ $sort: { priority: -1, createdAt: 1, _id: 1 } });
  } else if (actualSort === 'oldest') {
    pipeline.push({ $sort: { createdAt: 1, _id: 1 } });
  } else {
    pipeline.push({ $sort: { createdAt: -1, _id: -1 } });
  }

  // Count total (before pagination)
  const total = await ctx.models.Report.countDocuments(filter);

  // Add pagination
  pipeline.push(
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize }
  );

  const items = await ctx.models.Report.aggregate(pipeline);

  return { items, page, pageSize, total };
}

export async function getOfficerReport(ctx, officer, id) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();

  const report = await ctx.models.Report.findById(_id).lean();
  if (!report) throw notFound();

  return report;
}

export async function assignReport(ctx, officer, id, { assigneeId, version }) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();

  // Validate assignee is an active officer
  if (!assigneeId) throw badRequest('Assignee ID is required.', { assigneeId: 'REQUIRED' });
  const assignee = await ctx.models.User.findById(toObjectId(assigneeId)).select('role active').lean();
  if (!assignee || assignee.role !== 'officer' || !assignee.active) {
    throw badRequest('Assignee must be an active officer.', { assigneeId: 'INVALID' });
  }

  const filter = { _id, status: 'submitted', assigneeId: null, version };
  const update = {
    $set: { status: 'assigned', assigneeId: toObjectId(assigneeId) },
    $inc: { version: 1 },
    $push: { history: historyEvent(ctx, officer, 'assigned', { fromStatus: 'submitted', toStatus: 'assigned', assigneeId: toObjectId(assigneeId) }) }
  };

  const updated = await ctx.models.Report.findOneAndUpdate(filter, update, { new: true, lean: true });
  if (!updated) {
    // Explain the miss
    const current = await ctx.models.Report.findById(_id).select('status assigneeId version').lean();
    if (!current) throw notFound();
    if (current.assigneeId) throw conflict('Another officer already claimed this report.', 'ALREADY_ASSIGNED');
    if (current.status !== 'submitted') throw conflict('This report cannot be assigned in its current status.', 'INVALID_TRANSITION');
    if (current.version !== version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');
    throw conflict();
  }

  return updated;
}

export async function startReport(ctx, officer, id, { version }) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();
  const officerId = toObjectId(officer.id);

  const filter = { _id, status: 'assigned', assigneeId: officerId, version };
  const update = {
    $set: { status: 'in_progress' },
    $inc: { version: 1 },
    $push: { history: historyEvent(ctx, officer, 'in_progress', { fromStatus: 'assigned', toStatus: 'in_progress' }) }
  };

  const updated = await ctx.models.Report.findOneAndUpdate(filter, update, { new: true, lean: true });
  if (!updated) {
    const current = await ctx.models.Report.findById(_id).select('status assigneeId version').lean();
    if (!current) throw notFound();
    if (current.status !== 'assigned') throw conflict('This report cannot be started in its current status.', 'INVALID_TRANSITION');
    if (!current.assigneeId?.equals(officerId)) throw forbidden('You are not assigned to this report.', 'NOT_ASSIGNEE');
    if (current.version !== version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');
    throw conflict();
  }

  return updated;
}

export async function addNote(ctx, officer, id, { note, version }) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();
  const officerId = toObjectId(officer.id);

  // Trim and validate
  const trimmed = note.trim();
  if (!trimmed) throw badRequest('Note cannot be blank.', { note: 'REQUIRED' });
  if (trimmed.length > 2000) throw badRequest('Note is too long.', { note: 'TOO_LONG' });

  const current = await ctx.models.Report.findById(_id).select('status assigneeId version reporterId').lean();
  if (!current) throw notFound();
  // Screen with the reporter's own contact so it can never reach the public note.
  const { text: publicNote } = screenText(trimmed, { reporter: (await reporterOf(ctx, current.reporterId)) || {} });

  // Rule: unassigned submitted reports: any officer can note
  //       after assignment: only assignee can note (until resolution)
  //       assignee can still note after resolution
  const isUnassignedSubmitted = current.status === 'submitted' && !current.assigneeId;
  const isAssignee = current.assigneeId && current.assigneeId.equals(officerId);
  const isTerminal = current.status === 'withdrawn';

  if (isTerminal) {
    throw conflict('Cannot add notes to withdrawn reports.', 'INVALID_TRANSITION');
  }

  if (!isUnassignedSubmitted && !isAssignee) {
    throw forbidden('You are not allowed to add notes to this report.', 'NOT_ASSIGNEE');
  }

  const filter = { _id, version };
  if (!isUnassignedSubmitted) {
    // Assignee only: check status is not withdrawn
    filter.assigneeId = officerId;
    filter.status = { $ne: 'withdrawn' };
  } else {
    // Unassigned submitted: check status is submitted
    filter.status = 'submitted';
    filter.assigneeId = null;
  }

  const update = {
    $inc: { version: 1 },
    $push: { history: historyEvent(ctx, officer, 'note', { note: trimmed, publicNote: publicNote || null }) }
  };

  const updated = await ctx.models.Report.findOneAndUpdate(filter, update, { new: true, lean: true });
  if (!updated) {
    // Re-check the conditions
    const recheck = await ctx.models.Report.findById(_id).select('status assigneeId version').lean();
    if (!recheck) throw notFound();
    if (recheck.version !== version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');
    throw forbidden('You are not allowed to add notes to this report.', 'NOT_ASSIGNEE');
  }

  return updated;
}

export async function resolveReport(ctx, officer, id, { note, version, photoPublishable }, file) {
  const _id = toObjectId(id);
  if (!_id) throw notFound();
  const officerId = toObjectId(officer.id);

  // Trim and validate note
  const trimmed = note.trim();
  if (!trimmed) throw badRequest('Resolution note is required.', { note: 'REQUIRED' });
  if (trimmed.length > 2000) throw badRequest('Note is too long.', { note: 'TOO_LONG' });

  const existing = await ctx.models.Report.findById(_id).select('reporterId').lean();
  if (!existing) throw notFound();
  const { text: publicNote } = screenText(trimmed, { reporter: (await reporterOf(ctx, existing.reporterId)) || {} });

  // Stage photo if provided
  let staged = null;
  if (file) {
    staged = await stagePhoto(ctx, file, { kind: 'after', publishable: photoPublishable === true });
  }

  try {
    const filter = { _id, status: 'in_progress', assigneeId: officerId, version };
    const now = ctx.now();
    const resolution = {
      note: trimmed,
      publicNote: publicNote || null,
      resolverId: officerId,
      resolvedAt: now
    };
    const set = {
      status: 'resolved',
      resolvedAt: now,
      resolution
    };

    if (staged) {
      set['photos.after'] = staged;
    }

    const update = {
      $set: set,
      $inc: { version: 1 },
      $push: { history: historyEvent(ctx, officer, 'resolved', { fromStatus: 'in_progress', toStatus: 'resolved', note: trimmed, publicNote: publicNote || null }) }
    };

    const updated = await ctx.models.Report.findOneAndUpdate(filter, update, { new: true, lean: true });
    if (!updated) {
      if (staged) await discardPhoto(ctx, staged);
      const current = await ctx.models.Report.findById(_id).select('status assigneeId version').lean();
      if (!current) throw notFound();
      if (current.status !== 'in_progress') throw conflict('This report cannot be resolved in its current status.', 'INVALID_TRANSITION');
      if (!current.assigneeId?.equals(officerId)) throw forbidden('You are not assigned to this report.', 'NOT_ASSIGNEE');
      if (current.version !== version) throw conflict('This report changed since you loaded it. Refresh and try again.', 'VERSION_CONFLICT');
      throw conflict();
    }

    return updated;
  } catch (err) {
    if (staged) await discardPhoto(ctx, staged);
    throw err;
  }
}

/** Load {id → displayName} for officers/users in one query (never email/phone). */
export async function displayNames(ctx, ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const users = await ctx.models.User.find({ _id: { $in: unique } }).select('displayName role').lean();
  return new Map(users.map(u => [String(u._id), u]));
}

export function officerSummaryDTO(report, now, names = new Map()) {
  const loc = report.location || {};
  const assigneeUser = report.assigneeId ? names.get(String(report.assigneeId)) : null;
  return {
    id: report._id.toString(),
    publicId: report.publicId,
    category: report.category,
    description: report.description,
    status: report.status,
    location: { label: loc.landmark || loc.area || (loc.point ? 'Pinned location' : 'Unknown location'), indicator: loc.indicator === 'approximate' ? 'approximate' : 'unknown' },
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    version: report.version,
    assignee: report.assigneeId ? { id: String(report.assigneeId), displayName: assigneeUser?.displayName ?? null } : null,
    confirmationCount: report.confirmations?.count || 0,
    hasPhoto: { original: Boolean(report.photos?.original), after: Boolean(report.photos?.after) },
    triage: triageFor(report, now)
  };
}

export async function officerDetailDTO(ctx, report, officer) {
  const now = ctx.now();
  const triage = triageFor(report, now);

  // Load reporter
  let reporter = null;
  if (report.reporterId) {
    const user = await ctx.models.User.findById(report.reporterId).select('displayName email phone').lean();
    if (user) {
      reporter = { displayName: user.displayName, email: user.email, phone: user.phone };
    }
  }

  const names = await displayNames(ctx, [report.assigneeId, report.resolution?.resolverId, ...(report.history || []).map(e => e.actorId)]);
  const assignee = report.assigneeId ? { id: String(report.assigneeId), displayName: names.get(String(report.assigneeId))?.displayName ?? null } : null;

  const timeline = [];
  for (const evt of (report.history || [])) {
    const actorUser = names.get(String(evt.actorId));
    const actor = actorUser ? { _id: actorUser._id, displayName: actorUser.displayName, role: actorUser.role } : null;
    timeline.push({
      eventId: evt.eventId,
      kind: evt.kind,
      ...(evt.toStatus ? { status: evt.toStatus } : {}),
      ...(evt.fromStatus ? { fromStatus: evt.fromStatus } : {}),
      at: evt.at,
      ...(evt.note ? { note: evt.note } : {}),
      ...(evt.publicNote !== undefined ? { publicNote: evt.publicNote } : {}),
      actor: actor ? { id: actor._id.toString(), displayName: actor.displayName, role: actor.role } : null
    });
  }

  // Allowed actions
  const allowedActions = [];
  if (report.status === 'submitted' && !report.assigneeId) allowedActions.push('assign');
  if (report.status === 'assigned' && report.assigneeId?.equals(toObjectId(officer.id))) allowedActions.push('start');
  
  // Note rule: unassigned submitted (any officer), or assignee, and not withdrawn
  const canNote = (report.status === 'submitted' && !report.assigneeId) || (report.assigneeId?.equals(toObjectId(officer.id)) && report.status !== 'withdrawn');
  if (canNote) allowedActions.push('note', 'publication');
  
  if (report.status === 'in_progress' && report.assigneeId?.equals(toObjectId(officer.id))) allowedActions.push('resolve');

  const dto = {
    id: report._id.toString(),
    publicId: report.publicId,
    category: report.category,
    description: report.description,
    status: report.status,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    version: report.version,
    location: {
      landmark: report.location?.landmark,
      area: report.location?.area,
      indicator: report.location?.indicator === 'approximate' ? 'approximate' : 'unknown',
      point: report.location?.point ? {
        lat: report.location.point.coordinates[1],
        lng: report.location.point.coordinates[0]
      } : null,
      label: report.location?.indicator === 'approximate' ? (report.location?.landmark || report.location?.area || 'Pinned location') : 'Unknown location'
    },
    reporter,
    assignee,
    confirmationCount: report.confirmations?.count || 0,
    photos: {
      original: report.photos?.original ? { url: `/api/officer/reports/${report._id}/photos/original`, publishable: report.photos.original.publishable || false } : null,
      after: report.photos?.after ? { url: `/api/officer/reports/${report._id}/photos/after`, publishable: report.photos.after.publishable || false } : null
    },
    publication: {
      eligible: report.public?.eligible || false,
      ...(report.public?.withheldReason ? { withheldReason: report.public.withheldReason } : {})
    },
    moderation: { hidden: Boolean(report.moderation?.hidden), reason: report.moderation?.reason || null, at: report.moderation?.at || null },
    resolution: report.resolution ? {
      note: report.resolution.note,
      publicNote: report.resolution.publicNote,
      resolvedAt: report.resolution.resolvedAt,
      hasAfterPhoto: Boolean(report.photos?.after),
      resolver: null
    } : null,
    timeline,
    triage,
    allowedActions
  };

  // Load resolver displayName if resolved
  if (dto.resolution && report.resolution.resolverId) {
    const resolver = names.get(String(report.resolution.resolverId));
    if (resolver) {
      dto.resolution.resolver = { id: resolver._id.toString(), displayName: resolver.displayName };
    }
  }

  // Add demoFixture flag only in demo mode
  if (ctx.config.demoMode && report.demoFixture) {
    dto.demoFixture = true;
  }

  return dto;
}


export async function moderatePublication(ctx, officer, id, {version,hidden,reason}) {
  const current = await getOfficerReport(ctx,officer,id);
  const mine = current.assigneeId && String(current.assigneeId) === officer.id;
  if (current.status === 'withdrawn' || (!mine && !(current.status === 'submitted' && !current.assigneeId))) throw forbidden('Only the assigned officer can review this publication.');
  if (current.version !== version) throw conflict(undefined,'VERSION_CONFLICT');
  const moderation = {hidden,reason,at:ctx.now(),actorId:toObjectId(officer.id)};
  const reporter = await reporterOf(ctx,current.reporterId);
  const projection = buildPublicProjection({...current,moderation},reporter || {});
  const updated = await ctx.models.Report.findOneAndUpdate({_id:current._id,version,status:current.status,assigneeId:current.assigneeId || null},{$set:{moderation,public:projection},$inc:{version:1},$push:{history:historyEvent(ctx,officer,'publication',{note:(hidden?'Withheld: ':'Review cleared: ')+reason})}},{new:true,lean:true});
  if (!updated) throw conflict(undefined,'VERSION_CONFLICT');
  return updated;
}
