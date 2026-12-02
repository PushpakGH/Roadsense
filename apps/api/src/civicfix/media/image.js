// Image processing with sharp: format validation, dimension checks, EXIF stripping, re-encoding.
import sharp from 'sharp';
import { ApiError, badRequest } from '../errors.js';
import { LIMITS } from '../constants.js';

/**
 * Process an image buffer: validate format/size, rotate via EXIF, re-encode without metadata.
 * Only JPEG and PNG are accepted.
 *
 * @param {Buffer} buffer - raw image bytes
 * @returns {Promise<{buffer: Buffer, contentType: 'image/jpeg'|'image/png', width: number, height: number, bytes: number}>}
 * @throws {ApiError} 413 PHOTO_TOO_LARGE (> 5MB bytes), 400 INVALID_PHOTO, or 400 PHOTO_TOO_MANY_PIXELS
 */
export async function processImage(buffer) {
  // Check raw buffer size first (before decoding).
  if (buffer.length > LIMITS.photoBytes) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Photo must be 5 MB or smaller.', { photo: 'PHOTO_TOO_LARGE' });
  }

  let image;
  let metadata;
  try {
    // Create sharp instance with pixel limit and strict error handling.
    image = sharp(buffer, {
      limitInputPixels: LIMITS.photoPixels,
      failOn: 'error'
    });
    metadata = await image.metadata();
  } catch (err) {
    // Sharp errors during decode: pixel limit exceeded or corrupt/unsupported format.
    if (String(err.message).includes('pixel limit')) {
      throw badRequest('Photo has too many pixels.', { photo: 'PHOTO_TOO_MANY_PIXELS' }, 'INVALID_PHOTO');
    }
    throw badRequest('Invalid photo.', { photo: 'INVALID_PHOTO' }, 'INVALID_PHOTO');
  }

  // Validate format.
  if (!['jpeg', 'png'].includes(metadata.format)) {
    throw badRequest('Invalid photo.', { photo: 'INVALID_PHOTO' }, 'INVALID_PHOTO');
  }

  // Check decoded dimensions against pixel limit (also checked via limitInputPixels above).
  const { width, height } = metadata;
  if (width * height > LIMITS.photoPixels) {
    throw badRequest('Photo has too many pixels.', { photo: 'PHOTO_TOO_MANY_PIXELS' }, 'INVALID_PHOTO');
  }

  // Apply EXIF rotation (sharp.rotate() reads EXIF orientation automatically).
  let rotated = image.rotate();

  // Re-encode: strip all metadata (EXIF, GPS, ICC profile, comments).
  let encoded;
  if (metadata.format === 'jpeg') {
    encoded = rotated.jpeg({ quality: 82, mozjpeg: false });
  } else {
    // PNG
    encoded = rotated.png({ compressionLevel: 9 });
  }

  // Get output buffer.
  const outputBuffer = await encoded.toBuffer();
  const outputImage = sharp(outputBuffer);
  const outputMeta = await outputImage.metadata();

  return {
    buffer: outputBuffer,
    contentType: metadata.format === 'jpeg' ? 'image/jpeg' : 'image/png',
    width: outputMeta.width,
    height: outputMeta.height,
    bytes: outputBuffer.length
  };
}
