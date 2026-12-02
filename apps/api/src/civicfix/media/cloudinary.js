// Cloudinary media store with authenticated delivery and cleanup.
// SDK is loaded at module level to ensure synchronous availability in createMediaStore.

const cloudinary = await import('cloudinary');
const sdk = cloudinary.v2;

/**
 * Create a Cloudinary media store.
 * @param {object} config - config.media.cloudinary with url/cloudName/apiKey/apiSecret
 * @param {object} [sdkOverride] - optional SDK override with { uploader, url, utils, api, config } and optional { fetchImpl }
 * @returns {MediaStore}
 */
export function createCloudinaryStore(config, sdkOverride) {
  const activeSdk = sdkOverride || sdk;
  let fetchImpl = undefined;
  if (sdkOverride?.fetchImpl) {
    fetchImpl = sdkOverride.fetchImpl;
  }

  // Configure with provided credentials (not global env mutation).
  // The SDK only reads CLOUDINARY_URL from process.env, so parse cloudinary://KEY:SECRET@CLOUD explicitly.
  if (config.cloudinary.url) {
    const parsed = new URL(config.cloudinary.url);
    if (parsed.protocol !== 'cloudinary:') throw new Error('CLOUDINARY_URL must start with cloudinary://');
    activeSdk.config({
      cloud_name: parsed.hostname,
      api_key: decodeURIComponent(parsed.username),
      api_secret: decodeURIComponent(parsed.password),
      secure: true
    });
  } else {
    activeSdk.config({
      cloud_name: config.cloudinary.cloudName,
      api_key: config.cloudinary.apiKey,
      api_secret: config.cloudinary.apiSecret,
      secure: true
    });
  }

  let lastHealthCheck = null;
  let healthCheckTime = 0;

  return {
    provider: 'cloudinary',
    async put(key, buffer, contentType) {
      return new Promise((resolve, reject) => {
        const stream = activeSdk.uploader.upload_stream(
          {
            resource_type: 'image',
            type: 'authenticated',
            public_id: key,
            overwrite: false,
            unique_filename: false,
            use_filename: false
          },
          (err, result) => {
            if (err) reject(err);
            else resolve(result);
          }
        );
        stream.end(buffer);
      });
    },
    async get(key) {
      // Build a short-lived signed authenticated delivery URL and fetch it server-side.
      const url = activeSdk.url(key, {
        type: 'authenticated',
        sign_url: true,
        secure: true,
        resource_type: 'image'
      });

      const fetch = fetchImpl || globalThis.fetch;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Cloudinary fetch failed: ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
      } catch (err) {
        if (err?.name === 'AbortError') {
          throw new Error('Cloudinary fetch timeout');
        }
        throw err;
      }
    },
    async delete(key) {
      try {
        await activeSdk.uploader.destroy(key, {
          type: 'authenticated',
          resource_type: 'image',
          invalidate: true
        });
      } catch (err) {
        // 'not found' result is idempotent; silently ignore.
        if (!String(err.message).includes('not found')) {
          throw err;
        }
      }
    },
    async health() {
      const now = Date.now();
      if (lastHealthCheck !== null && now - healthCheckTime < 60000) {
        return lastHealthCheck;
      }
      try {
        await activeSdk.api.ping();
        lastHealthCheck = true;
        healthCheckTime = now;
        return true;
      } catch (err) {
        lastHealthCheck = false;
        healthCheckTime = now;
        return false;
      }
    }
  };
}
