import { readFile } from 'node:fs/promises';

const base = process.env.API_BASE || 'http://127.0.0.1:3000/api';
const imagePath = new URL('../fixtures/road-sample-2.jpg', import.meta.url);
const trackPath = new URL('../fixtures/gps-track.csv', import.meta.url);
const body = new FormData();
body.set('name', `RoadSense local smoke ${new Date().toISOString()}`);
body.set('media', new Blob([await readFile(imagePath)], { type: 'image/jpeg' }), 'road-sample-2.jpg');
body.set('track', new Blob([await readFile(trackPath)], { type: 'text/csv' }), 'gps-track.csv');

const createdResponse = await fetch(`${base}/surveys`, { method: 'POST', body });
const created = await createdResponse.json();
if (!createdResponse.ok) throw new Error(created.error?.message || 'Survey upload failed');

const startResponse = await fetch(`${base}/surveys/${created.survey._id}/process`, { method: 'POST' });
const started = await startResponse.json();
if (!startResponse.ok) throw new Error(started.error?.message || 'Job start failed');

let job;
for (let i = 0; i < 120; i += 1) {
  await new Promise(resolve => setTimeout(resolve, 1000));
  const response = await fetch(`${base}/jobs/${started.job._id}`);
  if (!response.ok) continue;
  ({ job } = await response.json());
  if (['completed', 'failed', 'interrupted'].includes(job.status)) break;
}
if (!job || job.status !== 'completed') throw new Error(`Image inference ended with ${job?.status || 'timeout'}: ${job?.errorMessage || ''}`);

const [issuesResponse, observationsResponse] = await Promise.all([
  fetch(`${base}/surveys/${created.survey._id}/issues`),
  fetch(`${base}/surveys/${created.survey._id}/observations`),
]);
const { issues } = await issuesResponse.json();
const { observations } = await observationsResponse.json();
if (!observations.some(o => o.location?.type === 'Point')) throw new Error('GPS track was not attached to the first frame');
console.log(JSON.stringify({ surveyId: created.survey._id, jobId: job._id, status: job.status, processedFrames: job.processedFrames, observations: observations.length, gpsMatched: observations.filter(o => o.location?.type === 'Point').length, issues: issues.length, groupingMethod: issues[0]?.groupingMethod || null, modelVersion: observations[0]?.modelVersion || null }));
