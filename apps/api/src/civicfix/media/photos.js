// Photo upload middleware and utilities.
import multer from 'multer';
import { ApiError, notFound } from '../errors.js';
import { LIMITS, PHOTO_KINDS } from '../constants.js';
import { processImage } from './image.js';
import { newPhotoKey } from './index.js';

/**
 * Express middleware for uploading a single photo field.
 * Only processes multipart/form-data; passes through JSON untouched.
 * Errors are passed to next(err) for the error handler.
 * @param {string} [field='photo'] - form field name
 * @returns {function}
 */
export function photoUpload(field = 'photo') {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: LIMITS.photoBytes,
      files: 1,
      fields: 30,
      fieldSize: 16 * 1024
    }
  });

  return (req, res, next) => {
    const contentType = req.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return next();
    }
    upload.single(field)(req, res, next);
  };
}

/**
 * Process and store an uploaded photo.
 * @param {object} ctx - { config, media, now }
 * @param {object} file - multer file object { buffer, ... }
 * @param {object} opts - { kind, publishable }
 * @returns {Promise<object>} - photoRef (db schema shape)
 */
export async function stagePhoto(ctx, file, { kind, publishable }) {
  if (!PHOTO_KINDS.includes(kind)) {
    throw new Error(`Invalid photo kind: ${kind}`);
  }

  const processed = await processImage(file.buffer);
  const key = newPhotoKey(ctx.config, kind);
  try {
    await ctx.media.put(key, processed.buffer, processed.contentType);
  } catch {
    throw new ApiError(
      503,
      'MEDIA_UNAVAILABLE',
      'Photo storage is temporarily unavailable. You can submit without the new photo or try again later.'
    );
  }

  return {
    key,
    provider: ctx.media.provider,
    contentType: processed.contentType,
    bytes: processed.bytes,
    width: processed.width,
    height: processed.height,
    publishable: Boolean(publishable),
    uploadedAt: ctx.now()
  };
}

/**
 * Best-effort delete of a photo reference.
 * Swallows errors.
 * @param {object} ctx - { media }
 * @param {object} ref - photoRef
 */
export async function discardPhoto(ctx, ref) {
  if (!ref || !ref.key) return;
  try {
    await ctx.media.delete(ref.key);
  } catch {
    // Best effort; silently ignore.
  }
}

/**
 * Send a photo to the client.
 * Sets headers for photo delivery: nosniff, no-store, content-type, inline.
 * @param {object} ctx - { media }
 * @param {object} res - Express response
 * @param {object} ref - photoRef
 * @throws {ApiError} notFound if photo missing
 */
export async function sendPhoto(ctx, res, ref) {
  if (!ref || !ref.key || !ref.bytes) {
    throw notFound('Photo not found.');
  }

  const buffer = await ctx.media.get(ref.key);
  if (!buffer) {
    throw notFound('Photo not found.');
  }

  res.setHeader('Content-Type', ref.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Disposition', 'inline');
  res.send(buffer);
}
