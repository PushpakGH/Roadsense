import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestApi, ORIGIN } from './helpers.js';
import { verifyPassword } from '../../src/auth.js';
import { loadConfig } from '../../src/civicfix/config.js';
const noWait = async()=>{};
const credentials = {email:'security@example.test',password:'password123'};
async function fixture(t,extra={}){const sent=[];const mail={available:true,publicUrl:ORIGIN,send:async message=>sent.push(message)};const h=await startTestApi({mail,recoveryWait:noWait,...extra});t.after(()=>h.stop());await h.createUser({email:credentials.email});return {...h,sent};}
const tokenFrom = message => new URLSearchParams(message.text.match(/https?:\/\/\S+/)[0].split('#')[1]).get('token');

test('mail capabilities are honest and disabled recovery never returns a token',async t=>{
 const h=await startTestApi();t.after(()=>h.stop());const capabilities=await h.client().get('/auth/capabilities');assert.deepEqual(capabilities.body,{passwordRecovery:false,emailVerification:false});
 for(const email of ['known@example.test','unknown@example.test']){const r=await h.client().post('/auth/password/forgot',{json:{email}});assert.equal(r.status,503);assert.equal(r.body.error.code,'MAIL_UNAVAILABLE');assert.ok(!JSON.stringify(r.body).includes(email));}
});

test('password change requires current password and CSRF, retains current session and revokes all older credentials',async t=>{
 const h=await fixture(t),a=h.client(),b=h.client();await a.login(credentials.email);await b.login(credentials.email);
 const rejected=await a.post('/auth/password',{json:{currentPassword:'wrong',newPassword:'NextPassword8!'}});assert.equal(rejected.status,403);assert.equal((await a.get('/auth/session')).body.user.email,credentials.email);
 assert.equal((await a.post('/auth/password',{csrf:false,json:{currentPassword:'password123',newPassword:'NextPassword8!'}})).status,403);
 const changed=await a.post('/auth/password',{json:{currentPassword:'password123',newPassword:'NextPassword8!'}});assert.equal(changed.status,200);assert.ok(changed.body.csrfToken);
 assert.equal((await a.get('/auth/session')).body.user.email,credentials.email);assert.equal((await b.get('/auth/session')).body.user,null);
 assert.equal((await h.client().post('/auth/login',{json:credentials})).status,401);await h.client().login(credentials.email,'NextPassword8!');
});

test('all-device signout invalidates even a session inserted after revocation with the old credential version',async t=>{
 const h=await fixture(t),a=h.client(),b=h.client();await a.login(credentials.email);await b.login(credentials.email);
 const session=await h.models.Session.findOne({userId:(await h.models.User.findOne({email:credentials.email}))._id}).lean();
 assert.equal((await a.post('/auth/logout-all',{json:{}})).status,204);
 // Simulate a login request that had already verified the old password before revocation.
 await h.models.Session.updateMany({userId:session.userId},{$set:{revokedAt:null}});
 assert.equal((await b.get('/auth/session')).body.user,null);assert.equal((await a.get('/auth/session')).body.user,null);
});

test('known/unknown recovery responses match; raw token is mail-only; reset consumes once and revokes sessions',async t=>{
 const h=await fixture(t),owner=h.client();await owner.login(credentials.email);
 const known=await h.client().post('/auth/password/forgot',{json:{email:credentials.email}}),unknown=await h.client().post('/auth/password/forgot',{json:{email:'unknown@example.test'}});
 assert.equal(known.status,202);assert.deepEqual(known.body,unknown.body);assert.equal(h.sent.length,1);
 const token=tokenFrom(h.sent[0]);assert.match(token,/^[a-f0-9]{64}$/);const stored=await h.models.User.findOne({email:credentials.email}).lean();assert.notEqual(stored.recovery.digest,token);assert.ok(!JSON.stringify(known.body).includes(token));
 const reset=await h.client().post('/auth/password/reset',{json:{token,newPassword:'ResetPassword8!'}});assert.equal(reset.status,204);
 assert.equal((await owner.get('/auth/session')).body.user,null);assert.equal((await h.client().post('/auth/password/reset',{json:{token,newPassword:'AnotherPassword8!'}})).body.error.code,'LINK_INVALID');
 const signed=await h.client().login(credentials.email,'ResetPassword8!');assert.equal(signed.body.user.emailVerified,true);
});

test('concurrent reset consumes the token exactly once',async t=>{
 const h=await fixture(t);await h.client().post('/auth/password/forgot',{json:{email:credentials.email}});const token=tokenFrom(h.sent[0]);
 const results=await Promise.all(['FirstPassword8!','SecondPassword8!'].map(newPassword=>h.client().post('/auth/password/reset',{json:{token,newPassword}})));
 assert.deepEqual(results.map(r=>r.status).sort(),[204,400]);const user=await h.models.User.findOne({email:credentials.email});assert.equal(user.authVersion,1);assert.ok(!user.recovery?.digest);
});

test('recovery expires at the boundary, rejects inactive users and newer password changes invalidate it',async t=>{
 let at=new Date();const h=await fixture(t,{now:()=>at});
 await h.client().post('/auth/password/forgot',{json:{email:credentials.email}});const token=tokenFrom(h.sent[0]);at=new Date(at.getTime()+20*60000);
 assert.equal((await h.client().post('/auth/password/reset',{json:{token,newPassword:'NewPassword8!'}})).status,400);
 await h.client().post('/auth/password/forgot',{json:{email:credentials.email}});const fresh=tokenFrom(h.sent[1]);
 const signed=h.client();await signed.login(credentials.email);await signed.post('/auth/password',{json:{currentPassword:'password123',newPassword:'ChangedPassword8!'}});
 assert.equal((await h.client().post('/auth/password/reset',{json:{token:fresh,newPassword:'NewPassword8!'}})).status,400);
 await h.client().post('/auth/password/forgot',{json:{email:credentials.email}});const inactiveToken=tokenFrom(h.sent[2]);await h.models.User.updateOne({email:credentials.email},{$set:{active:false}});
 assert.equal((await h.client().post('/auth/password/reset',{json:{token:inactiveToken,newPassword:'NewPassword8!'}})).status,400);
});

test('verification uses a private one-time expiring link and is visible in the session',async t=>{
 const h=await fixture(t),signed=h.client();assert.equal((await signed.post('/auth/email/request',{json:{}})).status,401);await signed.login(credentials.email);
 assert.equal((await signed.get('/auth/session')).body.user.emailVerified,false);assert.equal((await signed.post('/auth/email/request',{json:{}})).status,202);
 const token=tokenFrom(h.sent[0]);assert.equal((await h.client().post('/auth/email/verify',{json:{token}})).status,204);assert.equal((await signed.get('/auth/session')).body.user.emailVerified,true);
 assert.equal((await h.client().post('/auth/email/verify',{json:{token}})).status,400);
});

test('recovery mail failure does not enumerate accounts or log provider secrets',async t=>{
 const logs=[],saved=console.error;console.error=(...args)=>logs.push(args);t.after(()=>{console.error=saved;});
 const h=await fixture(t,{mail:{available:true,publicUrl:ORIGIN,send:async()=>{throw new Error('private-provider-token');}}});
 const known=await h.client().post('/auth/password/forgot',{json:{email:credentials.email}}),unknown=await h.client().post('/auth/password/forgot',{json:{email:'unknown@example.test'}});
 assert.equal(known.status,202);assert.deepEqual(known.body,unknown.body);assert.ok(!JSON.stringify(logs).includes('private-provider-token'));assert.ok(!(await h.models.User.findOne({email:credentials.email})).recovery?.digest);
});

test('mailer configuration requires a trusted origin and complete sender settings',()=>{
 assert.throws(()=>loadConfig({MAIL_PROVIDER:'resend'}),/requires/);
 assert.throws(()=>loadConfig({MAIL_PROVIDER:'resend',RESEND_API_KEY:'fixture-key-with-length',MAIL_FROM:'sender@example.test',APP_PUBLIC_URL:'https://attacker.example.test'}),/allowed app origin/);
});
