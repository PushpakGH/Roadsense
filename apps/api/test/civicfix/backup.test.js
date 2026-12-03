import test from 'node:test';
import assert from 'node:assert/strict';
import {startTestApi,makeJpeg,photoForm} from './helpers.js';
import {createSnapshot,encryptSnapshot,decryptSnapshot,restoreSnapshot,validateRecoveryTarget} from '../../src/civicfix/operations/backup.js';
const passphrase='fixture-only-backup-passphrase-with-entropy';
test('encrypted backup restores users/reports/private media and excludes live sessions/recovery tokens',async t=>{
 const source=await startTestApi(),target=await startTestApi();t.after(()=>source.stop());t.after(()=>target.stop());
 const user=await source.createUser({email:'backup@example.test',phone:'+91 98765 43210'}),client=source.client();await client.login(user.email);
 await source.models.User.updateOne({_id:user._id},{$set:{recovery:{digest:'must-not-back-up',expiresAt:new Date(Date.now()+10000)}}});
 const created=await client.post('/me/reports',{form:photoForm({category:'garbage',description:'Synthetic private photo backup roundtrip',photoPublishable:false},await makeJpeg())});assert.equal(created.status,201);
 const snapshot=await createSnapshot({models:source.models,media:source.app.locals.ctx.media});assert.ok(!JSON.stringify(snapshot).includes('must-not-back-up'));assert.equal(snapshot.media.length,1);
 const archive=await encryptSnapshot(snapshot,passphrase);assert.ok(!archive.includes(Buffer.from(user.email)));const decoded=await decryptSnapshot(archive,passphrase);
 const counts=await restoreSnapshot({snapshot:decoded,models:target.models,media:target.app.locals.ctx.media});assert.deepEqual(counts,{users:1,reports:1,photos:1});
 assert.equal(await target.models.Session.countDocuments(),0);const owner=target.client();await owner.login(user.email);const report=await owner.get(`/me/reports/${created.body.id}`);assert.equal(report.status,200);assert.equal(report.body.description,created.body.description);
 assert.equal((await target.client().get(`/reports/${created.body.publicId}/photos/original`)).status,404);
 const before=await client.get(`/me/reports/${created.body.id}/photos/original`),after=await owner.get(`/me/reports/${created.body.id}/photos/original`);assert.equal(after.status,200);assert.deepEqual(after.buffer,before.buffer);
 const restored=await target.models.User.findById(user._id);assert.equal(restored.authVersion,1);assert.ok(!restored.recovery?.digest);
});
test('wrong passphrase and archive tampering fail authentication before any restore',async()=>{
 const archive=await encryptSnapshot({schema:1,collections:{users:[],reports:[],notification_receipts:[]},media:[]},passphrase);
 await assert.rejects(decryptSnapshot(archive,'different-fixture-passphrase'),/authentication failed/);archive[archive.length-1]^=1;await assert.rejects(decryptSnapshot(archive,passphrase),/authentication failed/);
 await assert.rejects(encryptSnapshot({},'short'),/passphrase/);
});
test('restore refuses a nonempty target and preserves existing records',async t=>{
 const h=await startTestApi();t.after(()=>h.stop());await h.createUser({email:'preserve@example.test'});const snapshot={schema:1,collections:{users:[],reports:[],notification_receipts:[]},media:[]};
 await assert.rejects(restoreSnapshot({snapshot,models:h.models,media:h.app.locals.ctx.media}),/must be empty/);assert.equal(await h.models.User.countDocuments(),1);
});
test('restore target cannot be remote or use the live/default database namespace',()=>{
 assert.equal(validateRecoveryTarget('mongodb://127.0.0.1:27017/civicfix_restore_local'),true);
 for(const uri of ['mongodb+srv://example.test/civicfix_restore_test','mongodb://127.0.0.1:27017/civicfix','mongodb://example.test/civicfix_restore_test'])assert.throws(()=>validateRecoveryTarget(uri),/loopback/);
});

test('operator CLI writes, authenticates and restores an actual encrypted archive using a fresh local namespace',async t=>{
 const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{readFile,mkdir}=await import('node:fs/promises'),path=await import('node:path'),{fileURLToPath}=await import('node:url'),{connectModels,disconnectModels}=await import('../../src/civicfix/models.js');
 const run=promisify(execFile),h=await startTestApi();t.after(()=>h.stop());await h.createUser({email:'cli-backup@example.test'});
 const out=path.join(h.mediaDir,'snapshot.civicfix.enc'),mediaDir=path.join(h.mediaDir,'recovered');await mkdir(mediaDir);
 const uri=new URL(h.config.mongoUri);uri.pathname='/civicfix_restore_cli';
 const cli=fileURLToPath(new URL('../../scripts/civicfix-backup.mjs',import.meta.url));
 const env={...process.env,NODE_ENV:'test',CIVICFIX_MONGODB_URI:h.config.mongoUri,MEDIA_PROVIDER:'local',MAIL_PROVIDER:'disabled',CIVICFIX_MEDIA_DIR:h.mediaDir,CIVICFIX_BACKUP_PASSPHRASE:passphrase,CIVICFIX_RESTORE_MONGODB_URI:uri.href};
 const backed=await run(process.execPath,[cli,'backup','--quiesced','--out='+out],{env});assert.equal(JSON.parse(backed.stdout).written,true);assert.ok(!(await readFile(out)).includes(Buffer.from('cli-backup@example.test')));
 assert.equal(JSON.parse((await run(process.execPath,[cli,'check','--file='+out],{env})).stdout).valid,true);
 assert.equal(JSON.parse((await run(process.execPath,[cli,'restore','--file='+out,'--media-dir='+mediaDir],{env})).stdout).restored,true);
 const restored=await connectModels(uri.href);try{assert.equal(await restored.User.countDocuments(),1);}finally{await disconnectModels(uri.href);}
});
