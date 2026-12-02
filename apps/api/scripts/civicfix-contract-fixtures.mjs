// Regenerates apps/api/contracts/*.json from REAL responses of the CivicFix API running on a disposable
// in-memory MongoDB (synthetic data only). Run: npm --workspace apps/api run civicfix:fixtures
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeJpeg, photoForm, startTestApi } from '../test/civicfix/helpers.js';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../contracts');
await mkdir(out, { recursive: true });
const api = await startTestApi();
const fixtures = {};
const save = (name, method, route, res, note) => { fixtures[name] = { method, route, status: res.status, ...(note ? { note } : {}), body: res.body }; };
try {
  const anon = api.client();
  save('health', 'GET', '/api/health', await anon.get('/health'));
  save('session-signed-out', 'GET', '/api/auth/session', await anon.get('/auth/session'));
  const resident = api.client();
  save('register', 'POST', '/api/auth/register', await resident.post('/auth/register', { json: { displayName: 'Asha Resident', email: 'asha@example.com', password: 'password123', phone: '+91 90000 00000' } }), 'Sets HttpOnly civicfix.sid cookie. Send csrfToken as X-CSRF-Token on unsafe requests.');
  save('register-role-injection', 'POST', '/api/auth/register', await api.client().post('/auth/register', { json: { displayName: 'X', email: 'x@example.com', password: 'password123', role: 'officer' } }));
  save('register-duplicate', 'POST', '/api/auth/register', await api.client().post('/auth/register', { json: { displayName: 'Asha Again', email: 'ASHA@example.com', password: 'password123' } }));
  save('login-invalid', 'POST', '/api/auth/login', await api.client().post('/auth/login', { json: { email: 'asha@example.com', password: 'wrong-password' } }));
  save('session-signed-in', 'GET', '/api/auth/session', await resident.get('/auth/session'));
  const created = await resident.post('/me/reports', { form: photoForm({ category: 'pothole', description: 'Deep pothole near the school gate', landmark: 'Opposite City Library', lat: '19.07601', lng: '72.87774', photoPublishable: 'true', requestKey: 'draft-1' }, await makeJpeg()) });
  save('me-report-create', 'POST', '/api/me/reports (multipart: category, description, landmark?, area?, lat?, lng?, requestKey?, photoPublishable?, photo?)', created);
  save('me-report-create-validation', 'POST', '/api/me/reports', await resident.post('/me/reports', { json: { category: 'volcano', description: 'short', lat: 95 } }));
  await resident.post('/me/reports', { json: { category: 'garbage', description: 'Garbage pile not collected for a week' } });
  save('me-report-list', 'GET', '/api/me/reports?page=1&pageSize=20', await resident.get('/me/reports'));
  save('me-report-edit', 'PATCH', `/api/me/reports/:id (JSON or multipart; version required)`, await resident.patch(`/me/reports/${created.body.id}`, { json: { version: 1, description: 'Deep pothole near the school gate, getting wider' } }));
  save('me-report-edit-stale', 'PATCH', '/api/me/reports/:id', await resident.patch(`/me/reports/${created.body.id}`, { json: { version: 1, description: 'Stale edit attempt here' } }));
  save('me-report-withdraw', 'POST', '/api/me/reports/:id/withdraw', await resident.post(`/me/reports/${created.body.id}/withdraw`, { json: { version: 2 } }));
  save('me-report-withdraw-again', 'POST', '/api/me/reports/:id/withdraw', await resident.post(`/me/reports/${created.body.id}/withdraw`, { json: { version: 3 } }));
  save('me-reports-signed-out', 'GET', '/api/me/reports', await anon.get('/me/reports'));
  save('csrf-missing', 'POST', '/api/me/reports', await resident.post('/me/reports', { json: { category: 'pothole', description: 'Missing CSRF header test' }, csrf: false }));
  for (const [name, f] of Object.entries(fixtures)) {
    await writeFile(path.join(out, `${name}.json`), JSON.stringify(f, (k, v) => (k === 'csrfToken' && typeof v === 'string' ? '<csrf-token>' : v), 2) + '\n');
  }
  console.log(`Wrote ${Object.keys(fixtures).length} fixtures to ${out}`);
} finally { await api.stop(); }
