import test from 'node:test';
import assert from 'node:assert/strict';
import {createMailer} from '../../src/civicfix/auth/mail.js';
import {loadConfig} from '../../src/civicfix/config.js';
test('mail adapter uses the documented private API, bounded timeout and idempotency key',async()=>{
 let sent;const mail=createMailer({provider:'resend',apiKey:'fixture-key',from:'sender@example.test'},async(url,options)=>{sent={url,options};return Response.json({id:'fixture-message-id'});});
 await mail.send({email:'recipient@example.test',subject:'Fixture',text:'Private fixture link',key:'recovery/fixture-digest'});
 assert.equal(sent.url,'https://api.resend.com/emails');assert.equal(sent.options.method,'POST');assert.equal(sent.options.headers['idempotency-key'],'recovery/fixture-digest');assert.ok(sent.options.signal instanceof AbortSignal);assert.deepEqual(JSON.parse(sent.options.body).to,['recipient@example.test']);
});
test('disabled, rejected and malformed mail responses never count as delivery',async()=>{
 await assert.rejects(createMailer({provider:'disabled'}).send({}),/unavailable/);
 for(const response of [new Response(null,{status:503}),Response.json({unexpected:true})])await assert.rejects(createMailer({provider:'resend'},async()=>response).send({}),/unavailable/);
 assert.equal(loadConfig({MAIL_PROVIDER:'disabled',RESEND_API_KEY:'',MAIL_FROM:'',APP_PUBLIC_URL:''}).mail.provider,'disabled');
});
