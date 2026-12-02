// Zod schemas for resident report requests. Multipart fields arrive as strings; JSON may send real types.
import { z } from 'zod';
import { CATEGORIES, LIMITS, PAGE, STATUSES } from '../constants.js';

// '' / null → undefined so optional multipart fields can be left blank.
const blank = v => (v === '' || v === null ? undefined : v);
const trimmed = max => z.preprocess(v => (typeof v === 'string' ? blank(v.trim()) : blank(v)), z.string().max(max).optional());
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
  clearLocation: boolField,
  removePhoto: boolField,
  photoPublishable: boolField
}).strict().superRefine(pairedCoords);

export const withdrawReportSchema = z.object({ version: versionField }).strict();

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
  status: z.enum(STATUSES).optional()
}).strict();
