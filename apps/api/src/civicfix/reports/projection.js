/**
 * CivicFix public projection and DTO builders.
 * Public projection is computed once per mutation and stored.
 * DTOs are computed on read using the projection + current state.
 */
import { PUBLIC_EVENT_KINDS, PUBLIC_POINT_DECIMALS } from '../constants.js';
import { screenText } from './screening.js';
import { canReopen, reopenDeadline } from './reopen.js';

/**
 * Build the public projection subdocument.
 * Stored once per mutation; never sent to public API as a whole.
 * @param {object} reportLike - {category, description, location, photos, status, ...}
 * @param {object} [reporter] - {email, phone} for screening
 * @returns {object} public projection
 */
export function buildPublicProjection(reportLike, reporter = {}) {
  // Screen the description
  const { text: screenedDesc } = screenText(reportLike.description || '', { reporter });
  // Withdrawn reports are never public; resolved reports stay public (the public record of the fix).
  const withdrawn = reportLike.status === 'withdrawn';
  const held = Boolean(reportLike.moderation?.hidden);
  const eligible = !withdrawn && !held && Boolean(screenedDesc && screenedDesc.trim());
  
  // Build location label
  const { landmark, area, point } = reportLike.location || {};
  const locationLabel = locationLabelFor({ landmark, area, point }, reporter);

  // Screen landmark and area
  const screenedLandmark = landmark ? screenText(landmark, { reporter }).text : undefined;
  const screenedArea = area ? screenText(area, { reporter }).text : undefined;

  // Determine if we can publish description
  let withheldReason = null;
  if (withdrawn) withheldReason = 'withdrawn';
  else if (held) withheldReason = 'officer_review';
  else if (!eligible) withheldReason = 'unsafe_text';

  // Approximate point (rounded for public safety)
  let approximatePoint = undefined;
  if (point) {
    approximatePoint = {
      type: 'Point',
      coordinates: [
        Math.round(point.coordinates[0] * Math.pow(10, PUBLIC_POINT_DECIMALS)) / Math.pow(10, PUBLIC_POINT_DECIMALS),
        Math.round(point.coordinates[1] * Math.pow(10, PUBLIC_POINT_DECIMALS)) / Math.pow(10, PUBLIC_POINT_DECIMALS)
      ]
    };
  }

  // Build searchText from screened description + location label
  const searchText = (screenedDesc + ' ' + locationLabel).toLowerCase();

  return {
    eligible,
    description: screenedDesc,
    locationLabel,
    point: approximatePoint,
    searchText,
    withheldReason: withheldReason || undefined
  };
}

/**
 * Compute the location indicator and label.
 * indicator: 'approximate' if any of point/landmark/area, else 'unknown'
 * label: screened landmark, screened area, 'Pinned location', or 'Unknown location'
 * @param {object} location - {landmark?, area?, point?}
 * @param {object} [reporter]
 * @returns {object} {indicator, label}
 */
export function locationLabel(location = {}, reporter = {}) {
  const { landmark, area, point } = location;

  const indicator = landmark || area || point ? 'approximate' : 'unknown';
  
  let label = 'Unknown location';
  if (landmark) {
    label = screenText(landmark, { reporter }).text;
  } else if (area) {
    label = screenText(area, { reporter }).text;
  } else if (point) {
    label = 'Pinned location';
  }

  return { indicator, label };
}

/**
 * Helper to build location label for projection (also used in buildPublicProjection).
 */
function locationLabelFor(location = {}, reporter = {}) {
  const { landmark, area, point } = location;
  
  if (landmark) {
    return screenText(landmark, { reporter }).text;
  } else if (area) {
    return screenText(area, { reporter }).text;
  } else if (point) {
    return 'Pinned location';
  }
  return 'Unknown location';
}

/**
 * Convert report to public DTO (for GET /reports/:publicId and other public endpoints).
 * @param {object} report - full Report document
 * @param {{detail?: boolean}} [opts]
 * @returns {object} public DTO
 */
export function toPublicDTO(report, { detail = false } = {}) {
  const { publicId, category, status, createdAt, updatedAt, public: pub, photos, history } = report;

  // Check if report is public-eligible
  if (!pub?.eligible) {
    return null; // Not eligible for public view
  }

  const dto = {
    publicId,
    category,
    description: pub.description,
    status,
    location: {
      label: pub.locationLabel,
      indicator: report.location?.indicator === 'approximate' ? 'approximate' : 'unknown'
    },
    createdAt,
    updatedAt,
    confirmationCount: report.confirmations?.count || 0
  };

  // Add point if present
  if (pub.point) {
    dto.location.point = {
      lat: pub.point.coordinates[1],
      lng: pub.point.coordinates[0]
    };
  }

  // Timeline: only PUBLIC_EVENT_KINDS
  dto.timeline = (history || [])
    .filter(evt => PUBLIC_EVENT_KINDS.includes(evt.kind))
    .map(evt => ({
      eventId: evt.eventId,
      kind: evt.kind,
      status: evt.toStatus,
      at: evt.at,
      ...(evt.publicNote ? { note: evt.publicNote } : {})
    }));

  // Photos: only if publishable and ref exists
  dto.photos = {};
  if (photos?.original && photos.original.publishable) {
    dto.photos.original = `/api/reports/${publicId}/photos/original`;
  }
  if (photos?.after && photos.after.publishable) {
    dto.photos.after = `/api/reports/${publicId}/photos/after`;
  }

  // Resolution
  if (report.resolution) {
    dto.resolution = {
      note: report.resolution.publicNote,
      resolvedAt: report.resolution.resolvedAt,
      hasAfterPhoto: Boolean(photos?.after)
    };
  } else {
    dto.resolution = null;
  }

  return dto;
}

/**
 * Convert report to owner DTO (for GET /me/reports/:id and other owner endpoints).
 * @param {object} report - full Report document
 * @param {{now?: Function}} [opts]
 * @returns {object} owner DTO
 */
export function toOwnerDTO(report, { now } = {}) {
  const { _id, publicId, category, description, status, createdAt, updatedAt, version, location, photos, history, public: pub, confirmations, resolution } = report;

  const dto = {
    id: _id.toString(),
    publicId,
    category,
    description, // canonical, unscreened
    status,
    createdAt,
    updatedAt,
    version,
    confirmationCount: confirmations?.count || 0
  };

  // Location with canonical point and labels
  dto.location = {
    landmark: location?.landmark,
    area: location?.area,
    indicator: location?.indicator === 'approximate' ? 'approximate' : 'unknown'
  };

  // Add unrounded point if present
  if (location?.point) {
    dto.location.point = {
      lat: location.point.coordinates[1],
      lng: location.point.coordinates[0]
    };
  } else {
    dto.location.point = null;
  }

  dto.location.label = pub?.locationLabel || 'Unknown location';

  // Photos: original and after with publication status
  dto.photos = {
    original: photos?.original ? {
      url: `/api/me/reports/${_id}/photos/original`,
      publishable: photos.original.publishable || false
    } : null,
    after: photos?.after ? {
      url: `/api/me/reports/${_id}/photos/after`,
      publishable: photos.after.publishable || false
    } : null
  };

  // Publication status
  dto.publication = {
    eligible: pub?.eligible || false
  };
  if (pub?.withheldReason) {
    dto.publication.withheldReason = pub.withheldReason;
  }

  // Timeline: all event kinds including 'edited' and 'withdrawn'
  dto.timeline = (history || []).filter(evt => evt.kind !== 'publication').map(evt => ({
    eventId: evt.eventId,
    kind: evt.kind,
    ...(evt.toStatus ? { status: evt.toStatus } : {}),
    at: evt.at,
    ...(evt.note ? { note: evt.note } : {}) // canonical; no actor/assignee ids for residents
  }));

  // Allowed actions: only ['edit', 'withdraw'] if status is 'submitted'
  dto.allowedActions = status === 'submitted' ? ['edit', 'withdraw'] : [];
  if (canReopen(report, now ? now() : new Date())) dto.allowedActions.push('reopen');
  dto.reopenCount = report.reopenCount || 0;
  dto.reopenUntil = status === 'resolved' ? reopenDeadline(report) : null;

  // Resolution
  if (resolution) {
    dto.resolution = {
      note: resolution.note, // canonical, unscreened
      resolvedAt: resolution.resolvedAt,
      hasAfterPhoto: Boolean(photos?.after)
    };
  } else {
    dto.resolution = null;
  }

  return dto;
}
