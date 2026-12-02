// Demo triage policy (CONTRACT.md): due time, overdue flag and priority score. Not official response promises.
import { OPEN_STATUSES, SLA } from './constants.js';

const HOUR_MS = 3600000;

export function slaFor(category) {
  return SLA[category] || null;
}

export function dueAt(category, createdAt) {
  const sla = slaFor(category);
  return sla ? new Date(new Date(createdAt).getTime() + sla.targetHours * HOUR_MS) : null;
}

/** priority = 10*severity + floor(10*ageHours/targetHours) + min(confirmations, 10). Open reports only. */
export function priorityScore(report, now) {
  const sla = slaFor(report.category);
  if (!sla || !OPEN_STATUSES.includes(report.status)) return null;
  const ageHours = Math.max(0, (new Date(now).getTime() - new Date(report.createdAt).getTime()) / HOUR_MS);
  return 10 * sla.severity + Math.floor((10 * ageHours) / sla.targetHours) + Math.min(report.confirmations?.count || 0, 10) + 10 * (report.reopenCount || 0);
}

/** {dueAt, overdue, priority, severity, targetHours, policy}. overdue only while open and now > dueAt. */
export function triageFor(report, now) {
  const sla = slaFor(report.category);
  const due = dueAt(report.category, report.createdAt);
  const open = OPEN_STATUSES.includes(report.status);
  return {
    dueAt: due,
    overdue: Boolean(open && due && new Date(now).getTime() > due.getTime()),
    priority: priorityScore(report, now),
    severity: sla?.severity ?? null,
    targetHours: sla?.targetHours ?? null,
    policy: 'demo'
  };
}

/**
 * MongoDB aggregation expression computing the same priority server-side so sorting happens BEFORE pagination.
 * Use in $addFields: { priority: priorityExpression(now) }. Ties: createdAt asc, _id asc.
 */
export function priorityExpression(now) {
  const branches = Object.entries(SLA).map(([category, { severity, targetHours }]) => ({
    case: { $eq: ['$category', category] },
    then: {
      $add: [
        10 * severity,
        { $floor: { $divide: [{ $multiply: [10, { $max: [0, { $divide: [{ $subtract: [new Date(now), '$createdAt'] }, HOUR_MS] }] }] }, targetHours] } },
        { $min: [{ $ifNull: ['$confirmations.count', 0] }, 10] },
        { $multiply: [10, { $ifNull: ['$reopenCount', 0] }] }
      ]
    }
  }));
  return { $switch: { branches, default: 0 } };
}
