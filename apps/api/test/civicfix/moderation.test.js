import test from 'node:test';
import assert from 'node:assert/strict';
import {startTestApi,makeJpeg,photoForm} from './helpers.js';
async function fixture(t){const h=await startTestApi();t.after(()=>h.stop());const owner=h.client(),a=h.client(),b=h.client();const u=await h.createUser({email:'owner@example.test'}),o=await h.createUser({email:'officer@example.test',role:'officer'});await h.createUser({email:'other@example.test',role:'officer'});await owner.login(u.email);await a.login(o.email);await b.login('other@example.test');const r=await owner.post('/me/reports',{form:photoForm({category:'pothole',description:'Damaged road near the synthetic school crossing',lat:19.076,lng:72.878,photoPublishable:true},await makeJpeg())});assert.equal(r.status,201);return{...h,owner,a,b,officer:o,report:r.body};}
const review=(client,r,version,hidden)=>client.post(`/officer/reports/${r.id}/publication`,{json:{version,hidden,reason:'Private officer review: contact exposure needs inspection'}});
test('publication hold denies every public surface and media, survives owner edit, and can be restored without changing lifecycle',async t=>{
 const h=await fixture(t),r=h.report;
 assert.equal((await h.client().get(`/reports/${r.publicId}/photos/original`)).status,200);
 const held=await review(h.a,r,1,true);assert.equal(held.status,200);assert.equal(held.body.status,'submitted');assert.equal(held.body.publication.eligible,false);assert.equal(held.body.moderation.hidden,true);
 for(const path of [`/reports/${r.publicId}`,`/reports/${r.publicId}/photos/original`])assert.equal((await h.client().get(path)).status,404);
 assert.equal((await h.client().get('/reports')).body.total,0);assert.equal((await h.client().get('/city-pulse')).body.pins.length,0);
 const own=await h.owner.get(`/me/reports/${r.id}`);assert.equal(own.body.publication.withheldReason,'officer_review');assert.ok(!JSON.stringify(own.body).includes('Private officer review'));assert.equal((await h.owner.get(`/me/reports/${r.id}/photos/original`)).status,200);
 const edited=await h.owner.patch(`/me/reports/${r.id}`,{json:{version:2,description:'Updated damaged road description with additional repair details'}});assert.equal(edited.status,200);assert.equal(edited.body.publication.eligible,false);assert.equal((await h.client().get(`/reports/${r.publicId}`)).status,404);
 const restored=await review(h.a,r,3,false);assert.equal(restored.status,200);assert.equal(restored.body.status,'submitted');assert.equal(restored.body.publication.eligible,true);const publicView=await h.client().get(`/reports/${r.publicId}`);assert.equal(publicView.status,200);assert.ok(publicView.body.timeline.every(e=>e.kind!=='publication'));assert.ok(!JSON.stringify(publicView.body).includes('Private officer review'));
 assert.equal((await h.client().get(`/reports/${r.publicId}/photos/original`)).status,200);
});
test('publication moderation enforces role, CSRF and assigned-officer boundaries',async t=>{
 const h=await fixture(t),r=h.report;
 assert.equal((await review(h.client(),r,1,true)).status,401);assert.equal((await review(h.owner,r,1,true)).status,403);
 const missingCsrf=await h.a.post(`/officer/reports/${r.id}/publication`,{csrf:false,json:{version:1,hidden:true,reason:'Publication privacy review'}});assert.equal(missingCsrf.status,403);
 await h.a.post(`/officer/reports/${r.id}/assign`,{json:{version:1,assigneeId:String(h.officer._id)}});
 assert.equal((await review(h.b,r,2,true)).status,403);assert.equal((await review(h.a,r,2,true)).status,200);
});
test('concurrent publication reviews commit exactly one event/version',async t=>{
 const h=await fixture(t),r=h.report;const results=await Promise.all([review(h.a,r,1,true),review(h.b,r,1,true)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);const stored=await h.models.Report.findById(r.id);assert.equal(stored.version,2);assert.equal(stored.history.filter(e=>e.kind==='publication').length,1);
});
test('withdrawal cannot be bypassed by restoring publication',async t=>{
 const h=await fixture(t),r=h.report;await review(h.a,r,1,true);assert.equal((await h.owner.post(`/me/reports/${r.id}/withdraw`,{json:{version:2}})).status,200);assert.equal((await review(h.a,r,3,false)).status,403);assert.equal((await h.client().get(`/reports/${r.publicId}`)).status,404);
});
