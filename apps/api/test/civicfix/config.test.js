import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../src/civicfix/config.js';
const production = {
  NODE_ENV: 'production', CIVICFIX_MONGODB_URI: 'mongodb://127.0.0.1:27017/config_only_test',
  JWT_SECRET: 'config-test-secret-at-least-32-characters', ALLOWED_ORIGINS: 'https://example.test',
  MEDIA_PROVIDER: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'fixture-cloud', CLOUDINARY_API_KEY: 'fixture-key', CLOUDINARY_API_SECRET: 'fixture-secret'
};
test('production boots with absent optional boolean env variables', () => {
  const config = loadConfig(production);
  assert.equal(config.demoMode, false); assert.equal(config.serveWebDist, false);
  assert.equal(config.cookie.secure, true); assert.equal(config.production, true);
});
test('development boolean defaults are boolean false, never truthy strings', () => {
  const config = loadConfig({});
  assert.equal(config.demoMode, false); assert.equal(config.serveWebDist, false);
  assert.equal(config.cookie.secure, false);
});
test('explicit boolean env strings retain their intended values', () => {
  const enabled = loadConfig({ CIVICFIX_DEMO_MODE: 'true', SERVE_WEB_DIST: 'true', COOKIE_SECURE: 'true' });
  assert.equal(enabled.demoMode, true); assert.equal(enabled.serveWebDist, true); assert.equal(enabled.cookie.secure, true);
  const disabled = loadConfig({ ...production, CIVICFIX_DEMO_MODE: 'false', SERVE_WEB_DIST: 'false' });
  assert.equal(disabled.demoMode, false); assert.equal(disabled.serveWebDist, false);
});
test('unsafe production demo mode and invalid boolean values fail closed', () => {
  assert.throws(() => loadConfig({ ...production, CIVICFIX_DEMO_MODE: 'true' }), /must be false in production/);
  assert.throws(() => loadConfig({ ...production, COOKIE_SECURE: 'invalid-private-value' }), error => error.message.includes('COOKIE_SECURE') && !error.message.includes('invalid-private-value'));
});
