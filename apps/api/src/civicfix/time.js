// Reporting-week helpers. Weeks start Monday 00:00 UTC (CONTRACT.md demo default). Label timezone 'UTC'.
import { TREND_WEEKS } from './constants.js';

const DAY_MS = 86400000;
export const WEEK_MS = 7 * DAY_MS;
export const REPORTING_TIMEZONE = 'UTC';

/** Monday 00:00:00.000 UTC of the week containing `date`. */
export function weekStartUTC(date) {
  const d = new Date(date);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const daysSinceMonday = (d.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  return new Date(midnight - daysSinceMonday * DAY_MS);
}

/** Current week window [start, end) for `now`. */
export function currentWeek(now) {
  const start = weekStartUTC(now);
  return { start, end: new Date(start.getTime() + WEEK_MS) };
}

/** The last `weeks` week windows, oldest first, ending with the current week. */
export function trendWeeks(now, weeks = TREND_WEEKS) {
  const current = weekStartUTC(now).getTime();
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(current - (weeks - 1 - i) * WEEK_MS);
    return { start, end: new Date(start.getTime() + WEEK_MS) };
  });
}

/** Elapsed days between two dates (fractional). */
export function elapsedDays(from, to) {
  return (new Date(to).getTime() - new Date(from).getTime()) / DAY_MS;
}
