// Shared CivicFix wire constants. Mirrors docs/civicfix/CONTRACT.md. Do not change values without a contract revision.
export const CATEGORIES = Object.freeze(['pothole', 'garbage', 'streetlight', 'water_leak']);
export const STATUSES = Object.freeze(['submitted', 'assigned', 'in_progress', 'resolved', 'withdrawn']);
export const OPEN_STATUSES = Object.freeze(['submitted', 'assigned', 'in_progress']);
export const TERMINAL_STATUSES = Object.freeze(['resolved', 'withdrawn']);
export const ROLES = Object.freeze(['resident', 'officer']);
export const PHOTO_KINDS = Object.freeze(['original', 'after']);

// History event kinds. Status events carry fromStatus/toStatus; note/edit events do not change status.
export const EVENT_KINDS = Object.freeze(['submitted', 'edited', 'assigned', 'in_progress', 'resolved', 'withdrawn', 'note', 'reopened', 'publication']);
// Events that are public in the safe timeline (edited is owner/officer only).
export const PUBLIC_EVENT_KINDS = Object.freeze(['submitted', 'assigned', 'in_progress', 'resolved', 'note', 'reopened']);
// Events that produce resident (owner) notifications.
export const NOTIFY_EVENT_KINDS = Object.freeze(['assigned', 'in_progress', 'resolved']);
export const REOPEN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Frozen text/media limits (CONTRACT.md recommendation, accepted by backend for slice 1).
export const LIMITS = Object.freeze({
  descriptionMin: 10,
  descriptionMax: 2000,
  noteMin: 1,
  noteMax: 2000,
  landmarkMax: 200,
  areaMax: 200,
  displayNameMin: 2,
  displayNameMax: 80,
  passwordMin: 8,
  passwordMax: 128,
  emailMax: 254,
  phoneMax: 32,
  requestKeyMax: 100,
  searchMax: 100,
  photoBytes: 4 * 1024 * 1024,
  photoPixels: 20_000_000
});

export const PAGE = Object.freeze({ defaultSize: 20, maxSize: 50 });

// Demo triage policy (CONTRACT.md "Proposed calculation rules"). Not an official response promise.
export const SLA = Object.freeze({
  water_leak: { severity: 4, targetHours: 24 },
  pothole: { severity: 3, targetHours: 48 },
  garbage: { severity: 2, targetHours: 48 },
  streetlight: { severity: 2, targetHours: 72 }
});

export const NEARBY_RADIUS_M = 150;
export const HOTSPOT_CELL_M = 250;
export const TREND_WEEKS = 8;
// Public pins are rounded to this many decimal degrees (~110 m) so the submitted point stays protected.
export const PUBLIC_POINT_DECIMALS = 3;
