import { REOPEN_WINDOW_MS } from "../constants.js";

export function reopenDeadline(report) {
  const resolvedAt = report.resolution?.resolvedAt || report.resolvedAt;
  return resolvedAt
    ? new Date(new Date(resolvedAt).getTime() + REOPEN_WINDOW_MS)
    : null;
}

export function canReopen(report, now) {
  const end = reopenDeadline(report);
  const start = report.resolution?.resolvedAt || report.resolvedAt;
  return Boolean(
    report.status === "resolved" &&
      report.assigneeId &&
      start &&
      end &&
      new Date(now) >= new Date(start) &&
      new Date(now) <= end,
  );
}
