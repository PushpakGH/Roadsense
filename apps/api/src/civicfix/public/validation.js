// Zod schemas for public API query parameters.
import { z } from 'zod';
import { CATEGORIES, LIMITS, PAGE, STATUSES } from '../constants.js';
import { optionalChoice } from '../reports/validation.js';

const intParam = (def, max) => z.preprocess(
  v => (v === undefined || v === '' ? def : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v),
  z.number().int().min(1).max(max)
);

const searchQuery = z.preprocess(
  v => (typeof v === 'string' ? v.trim() : v),
  z.string().max(LIMITS.searchMax).optional()
);

export const publicListQuerySchema = z.object({
  q: searchQuery,
  category: optionalChoice(CATEGORIES),
  status: optionalChoice(STATUSES),
  page: intParam(1, 100000),
  pageSize: intParam(PAGE.defaultSize, PAGE.maxSize)
}).strict();

export const publicListNonTerminalQuerySchema = z.object({
  q: searchQuery,
  category: optionalChoice(CATEGORIES),
  status: optionalChoice(['submitted', 'assigned', 'in_progress', 'resolved']),
  page: intParam(1, 100000),
  pageSize: intParam(PAGE.defaultSize, PAGE.maxSize)
}).strict();
