// Zod schemas for officer requests. Reuses shared validation helpers.
import { z } from 'zod';
import { CATEGORIES, LIMITS } from '../constants.js';
import { versionField, boolField, pageQuery } from '../reports/validation.js';

const blank = v => (v === '' || v === null ? undefined : v);

// Note: 1-2000 chars, trimmed
const noteFieldSchema = z.preprocess(
  v => (typeof v === 'string' ? v.trim() : v),
  z.string().min(LIMITS.noteMin, { message: 'TOO_SHORT' }).max(LIMITS.noteMax, { message: 'TOO_LONG' })
);

// Officer assigneeId must be a valid ObjectId string
const assigneeIdField = z.string({ required_error: 'REQUIRED' }).regex(/^[a-f\d]{24}$/i, 'INVALID');

export const listReportsQuerySchema = z.object({
  ...pageQuery,
  view: z.enum(['open', 'unassigned', 'mine', 'resolved', 'withdrawn', 'all']).optional(),
  sort: z.enum(['priority', 'newest', 'oldest']).optional(),
  category: z.enum(CATEGORIES).optional(),
  status: z.enum(['submitted', 'assigned', 'in_progress', 'resolved', 'withdrawn']).optional(),
  q: z.preprocess(
    v => (typeof v === 'string' ? blank(v.trim()) : blank(v)),
    z.string().max(LIMITS.searchMax).optional().nullable()
  )
}).strict();

export const assignSchema = z.object({
  assigneeId: assigneeIdField,
  version: versionField
}).strict();

export const startSchema = z.object({
  version: versionField
}).strict();

export const noteSchema = z.object({
  note: noteFieldSchema,
  version: versionField
}).strict();

export const resolveSchema = z.object({
  note: noteFieldSchema,
  version: versionField,
  photoPublishable: boolField
}).strict();
