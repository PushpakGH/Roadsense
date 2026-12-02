// Media store factory and utilities.
import { randomUUID } from 'node:crypto';
import { badRequest } from '../errors.js';
import { PHOTO_KINDS } from '../constants.js';
import { createLocalStore } from './local.js';
import { createCloudinaryStore } from './cloudinary.js';

/**
 * Create a media store based on config.media.provider.
 * Synchronous callable so app.js can call without await.
 * Note: cloudinary.js has top-level await for SDK loading, so by the time this is called,
 * the SDK is available and createCloudinaryStore can be called synchronously.
 * @param {object} config
 * @returns {MediaStore}
 */
export function createMediaStore(config) {
  if (config.media.provider === 'local') {
    return createLocalStore(config.media.dir);
  }
  if (config.media.provider === 'cloudinary') {
    return createCloudinaryStore(config.media);
  }
  throw new Error(`Unknown media provider: ${config.media.provider}`);
}

/**
 * Generate a photo storage key.
 * Format: <prefix>/reports/<kind>/<uuid>
 * @param {object} config
 * @param {string} kind - 'original' or 'after'
 * @returns {string}
 */
export function newPhotoKey(config, kind) {
  if (!PHOTO_KINDS.includes(kind)) {
    throw badRequest(`Invalid photo kind: ${kind}`, { kind: 'INVALID_CHOICE' }, 'INVALID_CHOICE');
  }
  return `${config.media.prefix}/reports/${kind}/${randomUUID()}`;
}
