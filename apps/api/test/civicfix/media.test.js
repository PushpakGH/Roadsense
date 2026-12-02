// CivicFix media module tests: image processing, stores, middleware, photo delivery.
import test from 'node:test';
import assert from 'node:assert';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { processImage } from '../../src/civicfix/media/image.js';
import { createLocalStore } from '../../src/civicfix/media/local.js';
import { createCloudinaryStore } from '../../src/civicfix/media/cloudinary.js';
import { createMediaStore, newPhotoKey } from '../../src/civicfix/media/index.js';
import { photoUpload, stagePhoto, discardPhoto, sendPhoto } from '../../src/civicfix/media/photos.js';
import { badRequest, tooLarge, errorHandler } from '../../src/civicfix/errors.js';
import { makeJpeg, makePng, photoForm } from './helpers.js';

test('processImage: JPEG with EXIF -> strips EXIF, preserves dimensions', async () => {
  const buffer = await makeJpeg({ width: 100, height: 80, exif: true });
  const result = await processImage(buffer);

  assert.strictEqual(result.contentType, 'image/jpeg');
  assert.strictEqual(result.width, 100);
  assert.strictEqual(result.height, 80);
  assert(result.bytes > 0);
  assert(result.buffer instanceof Buffer);

  // Verify EXIF is stripped.
  const sharp = (await import('sharp')).default;
  const meta = await sharp(result.buffer).metadata();
  assert.strictEqual(meta.exif, undefined, 'EXIF should be stripped');
});

test('processImage: PNG works', async () => {
  const buffer = await makePng({ width: 50, height: 50 });
  const result = await processImage(buffer);

  assert.strictEqual(result.contentType, 'image/png');
  assert.strictEqual(result.width, 50);
  assert.strictEqual(result.height, 50);
  assert(result.bytes > 0);
});

test('processImage: spoofed type (text buffer) -> INVALID_PHOTO', async () => {
  const textBuffer = Buffer.from('This is not an image at all');
  try {
    await processImage(textBuffer);
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.status, 400);
    assert.strictEqual(err.code, 'INVALID_PHOTO');
    assert.deepStrictEqual(err.fields, { photo: 'INVALID_PHOTO' });
  }
});

test('processImage: SVG -> INVALID_PHOTO', async () => {
  const svgBuffer = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>'
  );
  try {
    await processImage(svgBuffer);
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.code, 'INVALID_PHOTO');
  }
});

test('processImage: GIF -> INVALID_PHOTO', async () => {
  // Minimal GIF header + data (not valid GIF, but will fail format check).
  const gifBuffer = Buffer.from([0x47, 0x49, 0x46]);
  try {
    await processImage(gifBuffer);
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.code, 'INVALID_PHOTO');
  }
});

test('processImage: too-large bytes (> 5MB) -> PHOTO_TOO_LARGE without decode', async () => {
  // Create a 6MB buffer (all zeros).
  const largeBuffer = Buffer.alloc(6 * 1024 * 1024);
  try {
    await processImage(largeBuffer);
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.status, 413);
    assert.strictEqual(err.code, 'PAYLOAD_TOO_LARGE');
    assert.deepStrictEqual(err.fields, { photo: 'PHOTO_TOO_LARGE' });
  }
});

test('processImage: too many pixels -> PHOTO_TOO_MANY_PIXELS', async () => {
  const sharp = (await import('sharp')).default;
  // Create a 5000x4100 PNG (20.5MP, beyond 20MP limit). Solid color compresses small.
  const buffer = await sharp({
    create: { width: 5000, height: 4100, channels: 3, background: { r: 128, g: 128, b: 128 } }
  }).png().toBuffer();

  try {
    await processImage(buffer);
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.status, 400);
    assert.strictEqual(err.code, 'INVALID_PHOTO');
    assert.deepStrictEqual(err.fields, { photo: 'PHOTO_TOO_MANY_PIXELS' });
  }
});

test('local store: put/get/delete round trip', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-local-test-'));
  try {
    const store = createLocalStore(tempDir);

    const buffer = Buffer.from('test image data');
    await store.put('civicfix/reports/original/abc123', buffer, 'image/jpeg');

    const retrieved = await store.get('civicfix/reports/original/abc123');
    assert.deepStrictEqual(retrieved, buffer);

    await store.delete('civicfix/reports/original/abc123');
    const deleted = await store.get('civicfix/reports/original/abc123');
    assert.strictEqual(deleted, null);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('local store: unsafe keys rejected', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-local-test-'));
  try {
    const store = createLocalStore(tempDir);

    const unsafeKeys = ['../etc/passwd', '/etc/passwd', 'path\\with\\backslash', 'path with space'];
    for (const key of unsafeKeys) {
      try {
        await store.put(key, Buffer.from('data'), 'image/jpeg');
        assert.fail(`Should reject unsafe key: ${key}`);
      } catch (err) {
        assert(err.message.includes('Invalid storage key'));
      }
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('local store: delete missing is idempotent', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-local-test-'));
  try {
    const store = createLocalStore(tempDir);
    // Should not throw.
    await store.delete('civicfix/reports/nonexistent/abc');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('local store: health checks writable directory', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-local-test-'));
  try {
    const store = createLocalStore(tempDir);
    const health = await store.health();
    assert.strictEqual(health, true);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('cloudinary store: put calls upload_stream with correct options', async () => {
  const mockSdk = {
    uploader: {
      upload_stream(options, callback) {
        return {
          end(buffer) {
            assert.strictEqual(options.resource_type, 'image');
            assert.strictEqual(options.type, 'authenticated');
            assert.strictEqual(options.public_id, 'civicfix/reports/original/abc123');
            assert.strictEqual(options.overwrite, false);
            assert.strictEqual(options.unique_filename, false);
            assert.strictEqual(options.use_filename, false);
            callback(null, { public_id: 'civicfix/reports/original/abc123' });
          }
        };
      }
    },
    config: () => {}
  };

  const store = createCloudinaryStore(
    { cloudinary: { url: 'cloudinary://key:secret@cloud' } },
    mockSdk
  );
  await store.put('civicfix/reports/original/abc123', Buffer.from('data'), 'image/jpeg');
});

test('cloudinary store: get uses signed authenticated URL and fetches', async () => {
  const mockFetch = async (url) => {
    // Cloudinary URLs can include auth params in various ways
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    };
  };

  const mockSdk = {
    url(key, opts) {
      assert.strictEqual(opts.type, 'authenticated');
      assert.strictEqual(opts.sign_url, true);
      assert.strictEqual(opts.secure, true);
      // Return a mock URL with auth params
      return 'https://res.cloudinary.com/authenticated/url?auth=token';
    },
    config: () => {}
  };

  const store = createCloudinaryStore(
    { cloudinary: { url: 'cloudinary://key:secret@cloud' } },
    { ...mockSdk, fetchImpl: mockFetch }
  );
  const buffer = await store.get('test/key');
  assert(buffer instanceof Buffer);
  assert(buffer.length === 4);
});

test('cloudinary store: get on 404 returns null', async () => {
  const mockFetch = async () => ({
    ok: false,
    status: 404
  });

  const mockSdk = {
    url() { return 'https://res.cloudinary.com/url'; },
    config: () => {}
  };

  const store = createCloudinaryStore(
    { cloudinary: { url: 'cloudinary://key:secret@cloud' } },
    { ...mockSdk, fetchImpl: mockFetch }
  );
  const result = await store.get('civicfix/reports/original/abc123');
  assert.strictEqual(result, null);
});

test('cloudinary store: upload error rejects', async () => {
  const mockSdk = {
    uploader: {
      upload_stream(options, callback) {
        return {
          end() {
            callback(new Error('Upload failed'));
          }
        };
      }
    },
    config: () => {}
  };

  const store = createCloudinaryStore(
    { cloudinary: { url: 'cloudinary://key:secret@cloud' } },
    mockSdk
  );
  try {
    await store.put('civicfix/reports/original/abc123', Buffer.from('data'), 'image/jpeg');
    assert.fail('Should reject');
  } catch (err) {
    assert.strictEqual(err.message, 'Upload failed');
  }
});

test('cloudinary store: delete calls destroy with type authenticated', async () => {
  let destroyOptions = null;
  const mockSdk = {
    uploader: {
      async destroy(key, options) {
        destroyOptions = options;
        return {};
      }
    },
    config: () => {}
  };

  const store = createCloudinaryStore(
    { cloudinary: { url: 'cloudinary://key:secret@cloud' } },
    mockSdk
  );
  await store.delete('civicfix/reports/original/abc123');
  assert.deepStrictEqual(destroyOptions, {
    type: 'authenticated',
    resource_type: 'image',
    invalidate: true
  });
});

test('createMediaStore picks provider from config', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-local-test-'));
  try {
    const config = { media: { provider: 'local', dir: tempDir, prefix: 'test' } };
    const store = createMediaStore(config);
    assert.strictEqual(store.provider, 'local');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('newPhotoKey generates correct format', async () => {
  const config = { media: { prefix: 'civicfix' } };
  const key = newPhotoKey(config, 'original');
  assert(key.startsWith('civicfix/reports/original/'));
  assert(key.match(/^civicfix\/reports\/original\/[0-9a-f-]{36}$/));
});

test('newPhotoKey rejects invalid kind', () => {
  const config = { media: { prefix: 'civicfix' } };
  try {
    newPhotoKey(config, 'invalid');
    assert.fail('Should throw');
  } catch (err) {
    assert.strictEqual(err.code, 'INVALID_CHOICE');
  }
});

test('photoUpload middleware: multipart uploads via multer', async (t) => {
  const app = express();
  app.use(photoUpload('photo'));
  app.post('/upload', (req, res) => {
    res.json({ file: req.file ? { size: req.file.size } : null });
  });
  app.use(errorHandler());

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const serverAddr = server.address();
  const uploadUrl = `http://127.0.0.1:${serverAddr.port}/upload`;

  try {
    const buffer = await makeJpeg({ width: 50, height: 50 });
    const form = photoForm({}, buffer);
    const res = await fetch(uploadUrl, { method: 'POST', body: form });
    const body = await res.json();
    assert(body.file);
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('photoUpload middleware: 6MB file -> 413 from error handler', async () => {
  const app = express();
  app.use(photoUpload('photo'));
  app.post('/upload', (req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler());

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const serverAddr = server.address();
  const uploadUrl = `http://127.0.0.1:${serverAddr.port}/upload`;

  try {
    const largeBuffer = Buffer.alloc(6 * 1024 * 1024);
    const form = new FormData();
    form.append('photo', new Blob([largeBuffer]), 'large.jpg');

    const res = await fetch(uploadUrl, { method: 'POST', body: form });
    assert.strictEqual(res.status, 413);
    const body = await res.json();
    assert(body.error);
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('photoUpload middleware: JSON request passes through untouched', async () => {
  const app = express();
  app.use(express.json());
  app.use(photoUpload('photo'));
  app.post('/upload', (req, res) => {
    res.json({ file: req.file, body: req.body });
  });

  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const serverAddr = server.address();
  const uploadUrl = `http://127.0.0.1:${serverAddr.port}/upload`;

  try {
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'pothole' })
    });
    const body = await res.json();
    assert(body.file === null || body.file === undefined);
    assert.deepStrictEqual(body.body, { category: 'pothole' });
  } finally {
    await new Promise(r => server.close(r));
  }
});

test('stagePhoto: storage failure returns a safe recoverable error', async () => {
  const ctx = {
    config: { media: { prefix: 'civicfix' } },
    media: { async put() { throw new Error('provider credentials rejected'); } },
    now: () => new Date()
  };
  await assert.rejects(
    stagePhoto(ctx, { buffer: await makeJpeg({ width: 50, height: 50 }) }, { kind: 'original', publishable: false }),
    err => err.status === 503 && err.code === 'MEDIA_UNAVAILABLE' &&
      !err.message.includes('credentials')
  );
});

test('stagePhoto: processes and stores photo correctly', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-stage-test-'));
  try {
    const store = createLocalStore(tempDir);
    const ctx = {
      config: { media: { prefix: 'civicfix' } },
      media: store,
      now: () => new Date()
    };

    const buffer = await makeJpeg({ width: 100, height: 80 });
    const file = { buffer };
    const ref = await stagePhoto(ctx, file, { kind: 'original', publishable: true });

    assert.strictEqual(ref.contentType, 'image/jpeg');
    assert.strictEqual(ref.width, 100);
    assert.strictEqual(ref.height, 80);
    assert(ref.bytes > 0);
    assert.strictEqual(ref.publishable, true);
    assert(ref.uploadedAt instanceof Date);

    // Verify stored.
    const stored = await store.get(ref.key);
    assert(stored instanceof Buffer);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('discardPhoto: best-effort delete', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-discard-test-'));
  try {
    const store = createLocalStore(tempDir);
    const ctx = { media: store };

    // Store a photo.
    const buffer = Buffer.from('test');
    await store.put('civicfix/reports/original/photo123', buffer, 'image/jpeg');
    const ref = { key: 'civicfix/reports/original/photo123', bytes: 4 };

    // Discard it.
    await discardPhoto(ctx, ref);

    // Should be gone.
    const result = await store.get('civicfix/reports/original/photo123');
    assert.strictEqual(result, null);

    // Discard nonexistent should not throw.
    await discardPhoto(ctx, { key: null, bytes: 0 });
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('sendPhoto: returns photo with correct headers', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'civicfix-send-test-'));
  try {
    const store = createLocalStore(tempDir);
    const ctx = { media: store };

    // Store a photo.
    const buffer = await makeJpeg({ width: 50, height: 50 });
    const key = 'civicfix/reports/original/photo123';
    await store.put(key, buffer, 'image/jpeg');

    const ref = { key, contentType: 'image/jpeg', bytes: buffer.length };

    // Mock Express response.
    const headers = new Map();
    const res = {
      setHeader(name, value) { headers.set(name, value); },
      send(data) { res.sent = data; }
    };

    await sendPhoto(ctx, res, ref);

    assert.strictEqual(headers.get('Content-Type'), 'image/jpeg');
    assert.strictEqual(headers.get('X-Content-Type-Options'), 'nosniff');
    assert.strictEqual(headers.get('Cache-Control'), 'no-store');
    assert.strictEqual(headers.get('Content-Disposition'), 'inline');
    assert.deepStrictEqual(res.sent, buffer);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('sendPhoto: throws notFound if photo missing', async () => {
  const store = createLocalStore('/tmp');
  const ctx = { media: store };

  try {
    await sendPhoto(ctx, {}, { key: 'nonexistent.jpg', bytes: 0 });
    assert.fail('Should throw notFound');
  } catch (err) {
    assert.strictEqual(err.code, 'NOT_FOUND');
  }
});

test('createMediaStore wires real config shape into the Cloudinary adapter (no network)', async () => {
  const { loadConfig } = await import('../../src/civicfix/config.js');
  const { createMediaStore: create } = await import('../../src/civicfix/media/index.js');
  const config = loadConfig({ NODE_ENV: 'test', MEDIA_PROVIDER: 'cloudinary', CLOUDINARY_URL: 'cloudinary://key123:secret456@democloud' });
  const store = create(config);
  assert.equal(store.provider, 'cloudinary');
  const config2 = loadConfig({ NODE_ENV: 'test', MEDIA_PROVIDER: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'democloud', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' });
  assert.equal(create(config2).provider, 'cloudinary');
  assert.throws(() => loadConfig({ NODE_ENV: 'test', MEDIA_PROVIDER: 'cloudinary' }), /requires CLOUDINARY/);
});
