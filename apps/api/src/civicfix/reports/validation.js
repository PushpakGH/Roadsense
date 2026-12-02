// Zod schemas for resident report requests. Multipart fields arrive as strings; JSON may send real types.
import { z } from 'zod';
import { CATEGORIES, LIMITS, PAGE, STATUSES } from '../constants.js';

// '' / null → undefined so optional multipart fields can be left blank.
const blank = v => (v === '' || v === null ? undefined : v);
const trimmed = max => z.preprocess(v => (typeof v === 'string' ? blank(v.trim()) : blank(v)), z.string().max(max).optional());
// Edit-only: an explicit blank (or JSON null) clears the text field; an absent field keeps the stored value.
const clearableText = max => z.preprocess(
  v => (v === null ? '' : typeof v === 'string' ? v.trim() : v),
  z.string().max(max).optional()
);
// Filter params: a blank value means "not filtered" (UI leaves 'All' selected as '').
export const blankAbsent = v => (typeof v === 'string' && v.trim() === '' ? undefined : v);
export const optionalChoice = values => z.preprocess(blankAbsent, z.enum(values).optional());
// Strict numeric parse: '12abc' is invalid (unlike parseFloat).
const coord = (min, max) => z.preprocess(
  v => (typeof v === 'string' ? (v.trim() === '' ? undefined : Number(v)) : blank(v)),
  z.number({ invalid_type_error: 'INVALID' }).finite().min(min).max(max).optional()
);
export const boolField = z.preprocess(v => {
  if (v === 'true' || v === true) return true;
  if (v === 'false' || v === false) return false;
  return blank(v);
}, z.boolean().optional());
export const versionField = z.preprocess(
  v => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v),
  z.number({ required_error: 'REQUIRED' }).int().positive()
);
const description = z.preprocess(v => (typeof v === 'string' ? v.trim() : v), z.string().min(LIMITS.descriptionMin).max(LIMITS.descriptionMax));

const locationFields = {
  landmark: trimmed(LIMITS.landmarkMax),
  area: trimmed(LIMITS.areaMax),
  lat: coord(-90, 90),
  lng: coord(-180, 180)
};

function pairedCoords(data, ctx) {
  if ((data.lat === undefined) !== (data.lng === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [data.lat === undefined ? 'lat' : 'lng'], message: 'REQUIRED' });
  }
}

export const createReportSchema = z.object({
  category: z.enum(CATEGORIES),
  description,
  ...locationFields,
  requestKey: trimmed(LIMITS.requestKeyMax),
  photoPublishable: boolField
}).strict().superRefine(pairedCoords);

export const editReportSchema = z.object({
  version: versionField,
  category: z.enum(CATEGORIES).optional(),
  description: description.optional(),
  ...locationFields,
  landmark: clearableText(LIMITS.landmarkMax),
  area: clearableText(LIMITS.areaMax),
  clearLocation: boolField,
  removePhoto: boolField,
  photoPublishable: boolField
}).strict().superRefine(pairedCoords);

export const withdrawReportSchema = z.object({ version: versionField }).strict();
export const reopenReportSchema = z.object({
  version: versionField,
  reason: z.string().trim().min(10, 'TOO_SHORT').max(LIMITS.noteMax, 'TOO_LONG')
}).strict();

const intParam = (def, max) => z.preprocess(
  v => (v === undefined || v === '' ? def : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v),
  z.number().int().min(1).max(max)
);
export const pageQuery = {
  page: intParam(1, 100000),
  pageSize: intParam(PAGE.defaultSize, PAGE.maxSize)
};
export const listReportsQuerySchema = z.object({
  ...pageQuery,
  status: optionalChoice(STATUSES),
  category: optionalChoice(CATEGORIES),
  q: trimmed(LIMITS.searchMax)
}).strict();
