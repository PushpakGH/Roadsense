/**
 * Public visibility rule: applies to all public endpoints.
 * A report is visible iff public.eligible === true && status !== 'withdrawn'.
 */
export function isPublicVisible(report) {
  return report && report.public?.eligible && report.status !== 'withdrawn';
}
