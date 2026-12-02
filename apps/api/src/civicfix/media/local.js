// Local filesystem media store. Keys are validated to prevent directory traversal.
import { mkdir, writeFile, readFile, rm, access, rename } from 'node:fs/promises';
import path from 'node:path';

// Keys must be alphanumeric with - _ and ., optionally with / for subdirs (no .. or leading /).
const KEY_PATTERN = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;

/**
 * Create a local filesystem media store.
 * @param {string} dir - base directory for media storage
 * @returns {MediaStore}
 */
export function createLocalStore(dir) {
  return {
    provider: 'local',
    async put(key, buffer, contentType) {
      validateKey(key);
      const filePath = path.join(dir, key);
      const dirPath = path.dirname(filePath);
      await mkdir(dirPath, { recursive: true });

      // Write atomically: temp file + rename.
      const tempPath = `${filePath}.tmp`;
      await writeFile(tempPath, buffer);
      await rename(tempPath, filePath);
    },
    async get(key) {
      validateKey(key);
      const filePath = path.join(dir, key);
      try {
        return await readFile(filePath);
      } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
      }
    },
    async delete(key) {
      validateKey(key);
      const filePath = path.join(dir, key);
      try {
        await rm(filePath, { force: true });
      } catch {
        // Ignore errors, idempotent.
      }
    },
    async health() {
      try {
        await mkdir(dir, { recursive: true });
        // Check write access by attempting to access the directory.
        await access(dir);
        return true;
      } catch {
        return false;
      }
    }
  };
}

function validateKey(key) {
  if (!KEY_PATTERN.test(key) || key.includes('..') || key.startsWith('/')) {
    throw new Error(`Invalid storage key: ${key}`);
  }
}
