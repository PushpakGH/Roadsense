// Stable error shape: {error:{code,message,fields?}}. Never leak stacks, paths, storage keys or private records.
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const badRequest = (message = 'Invalid request.', fields, code = 'VALIDATION_FAILED') => new ApiError(400, code, message, fields);
export const unauthenticated = (message = 'Sign in required.') => new ApiError(401, 'UNAUTHENTICATED', message);
export const forbidden = (message = 'You are not allowed to do this.', code = 'FORBIDDEN') => new ApiError(403, code, message);
export const notFound = (message = 'Not found.') => new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message = 'This changed since you loaded it. Refresh and try again.', code = 'CONFLICT') => new ApiError(409, code, message);
export const tooLarge = (message = 'Upload is too large.') => new ApiError(413, 'PAYLOAD_TOO_LARGE', message);
export const throttled = (message = 'Too many attempts. Try again later.') => new ApiError(429, 'RATE_LIMITED', message);

// Convert a zod error into field -> stable code map.
export function zodFields(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (fields[key]) continue;
    if (issue.code === 'custom' && /^[A-Z_]+$/.test(issue.message)) fields[key] = issue.message;
    else if (issue.code === 'unrecognized_keys') { for (const k of issue.keys) fields[k] = 'NOT_ALLOWED'; }
    else if ((issue.code === 'too_small' || issue.code === 'too_big') && issue.origin === 'number') fields[key] = 'OUT_OF_RANGE';
    else if (issue.code === 'too_small') fields[key] = issue.minimum === 1 && issue.origin === 'string' ? 'REQUIRED' : 'TOO_SHORT';
    else if (issue.code === 'too_big') fields[key] = 'TOO_LONG';
    else if (issue.code === 'invalid_value') fields[key] = issue.input === undefined ? 'REQUIRED' : 'INVALID_CHOICE';
    else if (issue.code === 'invalid_type' && issue.input === undefined) fields[key] = 'REQUIRED';
    else if (issue.code === 'invalid_format' && issue.format === 'email') fields[key] = 'INVALID_EMAIL';
    else fields[key] = 'INVALID';
  }
  return fields;
}

// Parse with a zod schema or throw a 400 ApiError carrying field codes.
export function parseOr400(schema, value) {
  const result = schema.safeParse(value, { reportInput: true });
  if (!result.success) throw badRequest('Check the highlighted fields.', zodFields(result.error));
  return result.data;
}

// Wrap async route handlers so rejections reach the error handler.
export const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function errorHandler(logger = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) return;
    let error = err;
    if (err?.code === 'LIMIT_FILE_SIZE') error = tooLarge('Photo must be 4 MB or smaller.');
    else if (err?.code === 'LIMIT_UNEXPECTED_FILE' || err?.code === 'LIMIT_FILE_COUNT' || err?.code === 'LIMIT_PART_COUNT' || err?.code === 'LIMIT_FIELD_COUNT') error = badRequest('Unexpected upload field.', undefined, 'INVALID_UPLOAD');
    else if (err?.type === 'entity.parse.failed') error = badRequest('Malformed JSON body.', undefined, 'MALFORMED_JSON');
    else if (err?.type === 'entity.too.large') error = tooLarge('Request body is too large.');
    else if (err?.name === 'CastError') error = new ApiError(404, 'NOT_FOUND', 'Not found.');
    if (!(error instanceof ApiError)) {
      // Exception messages/stacks may contain connection strings, input or storage keys.
      logger.error?.('[civicfix] unhandled error', { requestId: req.requestId, method: req.method, path: req.route?.path || 'unmatched', name: err?.name || 'Error' });
      error = new ApiError(500, 'INTERNAL', 'Something went wrong. Try again.');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.fields ? { fields: error.fields } : {}) } });
  };
}
