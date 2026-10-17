import { readFile } from 'node:fs/promises';

const base = process.env.API_BASE || 'http://127.0.0.1:3000/api';
const root = new URL('../fixtures/', import.meta.url);
const body = new FormData();
body.set('name', `RoadSense synthetic video smoke ${new Date().toISOString()}`);
body.set('media', new Blob([await readFile(new URL('smoke-clip.mp4', root))], { type: 'video/mp4' }), 'smoke-clip.mp4');
body.set('track', new Blob([await readFile(new URL('gps-track.csv', root))], { type: 'text/csv' }), 'gps-track.csv');

const createdResponse = await fetch(`${base}/surveys`, { method: 'POST', body });
const created = await createdResponse.json();
if (!createdResponse.ok) throw new Error(created.error?.message || 'Video survey upload failed');
const startResponse = await fetch(`${base}/surveys/${created.survey._id}/process`, { method: 'POST' });
const started = await startResponse.json();
if (!startResponse.ok) throw new Error(started.error?.message || 'Video job start failed');

let job;
for (let i = 0; i < 120; i += 1) {
  await new Promise(resolve => setTimeout(resolve, 1000));
  const response = await fetch(`${base}/jobs/${started.job._id}`);
  if (!response.ok) continue;
  ({ job } = await response.json());
  if (['completed', 'failed', 'interrupted'].includes(job.status)) break;
}
if (!job || job.status !== 'completed') throw new Error(`Video inference ended with ${job?.status || 'timeout'}: ${job?.errorMessage || ''}`);

const [issuesResponse, observationsResponse] = await Promise.all([
  fetch(`${base}/surveys/${created.survey._id}/issues`),
  fetch(`${base}/surveys/${created.survey._id}/observations`),
]);
const { issues } = await issuesResponse.json();
const { observations } = await observationsResponse.json();
if (job.processedFrames < 2 || !observations.some(o => o.location?.type === 'Point')) throw new Error('Video frames or interpolated GPS locations were not persisted');
const evidenceKey = observations[0]?.evidenceStorageKey;
const evidence = await fetch(`${base}/evidence/${evidenceKey}`);
if (!evidence.ok) throw new Error(`Evidence retrieval failed with HTTP ${evidence.status}`);
let review = null;
if (issues[0]) {
  const response = await fetch(`${base}/issues/${issues[0]._id}/review`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ decision: 'confirmed', note: 'Local synthetic pipeline check' }) });
  const result = await response.json();
  if (!response.ok || result.issue?.reviewStatus !== 'confirmed') throw new Error('Persistent review API failed');
  review = result.issue.reviewStatus;
}
const csv = await fetch(`${base}/surveys/${created.survey._id}/export.csv`);
if (!csv.ok || !(csv.headers.get('content-type') || '').includes('text/csv')) throw new Error('CSV export failed');
console.log(JSON.stringify({ surveyId: created.survey._id, jobId: job._id, status: job.status, sampledFrames: job.sampledFrames, processedFrames: job.processedFrames, observations: observations.length, gpsMatched: observations.filter(o => o.location?.type === 'Point').length, issues: issues.length, groupingMethod: issues[0]?.groupingMethod || null, evidenceRetrieval: evidence.status, persistedReview: review, csvExport: csv.status, note: 'Synthetic repeated still frames; plumbing check only.' }));
