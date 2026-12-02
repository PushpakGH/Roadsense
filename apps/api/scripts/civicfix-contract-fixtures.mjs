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
  // ---- Phase 2/3: officer lifecycle, public surfaces, insights, engagement, notifications ----
  await api.createUser({ email: 'officer.a@example.com', displayName: 'Officer A', role: 'officer' });
  await api.createUser({ email: 'officer.b@example.com', displayName: 'Officer B', role: 'officer' });
  const officerA = api.client(); await officerA.login('officer.a@example.com');
  const officerB = api.client(); await officerB.login('officer.b@example.com');
  const neighbour = api.client();
  await neighbour.post('/auth/register', { json: { displayName: 'Neel Neighbour', email: 'neel@example.com', password: 'password123' } });
  const live = (await resident.post('/me/reports', { form: photoForm({ category: 'water_leak', description: 'Water leaking from the main pipe, call 98765 43210', area: 'Ward 5 market', lat: '19.07601', lng: '72.87774', photoPublishable: 'true' }, await makeJpeg()) })).body;
  save('officer-officers', 'GET', '/api/officer/officers', await officerA.get('/officer/officers'));
  save('officer-queue', 'GET', '/api/officer/reports?view=open&sort=priority&page=1&pageSize=20', await officerA.get('/officer/reports'));
  save('nearby', 'GET', '/api/me/reports/nearby?category=water_leak&lat=19.0761&lng=72.8778', await neighbour.get('/me/reports/nearby?category=water_leak&lat=19.0761&lng=72.8778'));
  save('confirm', 'PUT', '/api/me/confirmations/:publicId (no body)', await neighbour.put(`/me/confirmations/${live.publicId}`));
  save('confirm-self', 'PUT', '/api/me/confirmations/:publicId', await resident.put(`/me/confirmations/${live.publicId}`));
  const officerIdA = (await officerA.get('/auth/session')).body.user.id;
  save('officer-assign', 'POST', '/api/officer/reports/:id/assign {assigneeId, version}', await officerA.post(`/officer/reports/${live.id}/assign`, { json: { assigneeId: officerIdA, version: 1 } }));
  save('officer-assign-race-loser', 'POST', '/api/officer/reports/:id/assign', await officerB.post(`/officer/reports/${live.id}/assign`, { json: { assigneeId: officerIdA, version: 1 } }));
  save('officer-start', 'POST', '/api/officer/reports/:id/start {version}', await officerA.post(`/officer/reports/${live.id}/start`, { json: { version: 2 } }));
  save('officer-not-assignee', 'POST', '/api/officer/reports/:id/resolve', await officerB.post(`/officer/reports/${live.id}/resolve`, { json: { note: 'Not mine', version: 3 } }));
  save('officer-note', 'POST', '/api/officer/reports/:id/notes {note, version}', await officerA.post(`/officer/reports/${live.id}/notes`, { json: { note: 'Crew dispatched. Resident can call 98765 43210 for access.', version: 3 } }));
  save('officer-resolve', 'POST', '/api/officer/reports/:id/resolve (multipart: note, version, photoPublishable?, photo?)', await officerA.post(`/officer/reports/${live.id}/resolve`, { form: photoForm({ note: 'Pipe joint replaced and road surface restored.', version: '4', photoPublishable: 'true' }, await makeJpeg({ width: 40 })) }));
  save('officer-resolve-blank', 'POST', '/api/officer/reports/:id/resolve', await officerA.post(`/officer/reports/${live.id}/resolve`, { json: { note: '   ', version: 5 } }));
  save('officer-detail', 'GET', '/api/officer/reports/:id', await officerA.get(`/officer/reports/${live.id}`));
  save('public-list', 'GET', '/api/reports', await anon.get('/reports'));
  save('public-list-blank-filters', 'GET', '/api/reports?q=&category=&status=&page=1&pageSize=20', await anon.get('/reports?q=&category=&status=&page=1&pageSize=20'), 'Blank filter values mean All (same body as public-list).');
  save('public-detail', 'GET', '/api/reports/:publicId', await anon.get(`/reports/${live.publicId}`));
  save('public-search-contact', 'GET', '/api/reports?q=98765%2043210', await anon.get('/reports?q=98765%2043210'));
  save('public-withdrawn-404', 'GET', '/api/reports/:publicId (withdrawn)', await anon.get(`/reports/${created.body.publicId}`));
  save('city-pulse', 'GET', '/api/city-pulse', await anon.get('/city-pulse'));
  save('officer-insights', 'GET', '/api/officer/insights', await officerA.get('/officer/insights'));
  save('officer-hotspots', 'GET', '/api/officer/hotspots', await officerA.get('/officer/hotspots'));
  const notes = await resident.get('/me/notifications');
  save('notifications', 'GET', '/api/me/notifications?page=1&pageSize=20', notes);
  save('notifications-read', 'POST', '/api/me/notifications/read {eventIds?: string[], all?: true}', await resident.post('/me/notifications/read', { json: { eventIds: [notes.body.items[0].eventId] } }));
  save('resident-officer-route', 'GET', '/api/officer/reports (as resident)', await resident.get('/officer/reports'));

  for (const [name, f] of Object.entries(fixtures)) {
    await writeFile(path.join(out, `${name}.json`), JSON.stringify(f, (k, v) => (k === 'csrfToken' && typeof v === 'string' ? '<csrf-token>' : v), 2) + '\n');
  }
  console.log(`Wrote ${Object.keys(fixtures).length} fixtures to ${out}`);
} finally { await api.stop(); }
