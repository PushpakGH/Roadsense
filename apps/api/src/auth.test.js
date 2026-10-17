import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessRole, digestSecret, hashPassword, newSecret, originAllowed, ownsRecord, ownershipFilter, parseCookies, reporterMayUsePath, ROLES, verifyPassword, workspaceFilter } from './auth.js';

test('password hash verifies only the original value', async () => {
  const encoded = await hashPassword('roadsense-example-passphrase');
  assert.equal(await verifyPassword('roadsense-example-passphrase', encoded), true);
  assert.equal(await verifyPassword('wrong-passphrase', encoded), false);
  assert.equal(await verifyPassword('x', 'not-a-hash'), false);
});

test('session and invitation secret helpers produce opaque values', () => {
  const secret = newSecret();
  assert.ok(secret.length >= 40);
  assert.notEqual(digestSecret(secret), secret);
  assert.equal(digestSecret(secret), digestSecret(secret));
});

test('cookie parsing handles empty, encoded and malformed values', () => {
  assert.deepEqual(parseCookies(''), {});
  assert.deepEqual(parseCookies('sid=abc%2Fdef; csrf=a%20b'), { sid: 'abc/def', csrf: 'a b' });
  assert.equal(parseCookies('sid=%E0%A4%A').sid, '');
});

test('origin and role checks fail closed', () => {
  assert.equal(originAllowed('https://app.example.org', ['https://app.example.org']), true);
  assert.equal(originAllowed('https://evil.example.org', ['https://app.example.org']), false);
  assert.equal(originAllowed('null', ['https://app.example.org']), false);
  assert.deepEqual(ROLES, ['reporter', 'inspector', 'admin']);
  assert.equal(canAccessRole('reporter', ['inspector', 'admin']), false);
});

test('workspace and reporter ownership filters cannot be overridden by client fields', () => {
  assert.deepEqual(workspaceFilter('workspace-a',{workspaceId:'workspace-b',status:'completed'}),{workspaceId:'workspace-a',status:'completed'});
  assert.deepEqual(ownershipFilter('workspace-a','reporter','user-1',{createdBy:'user-2'}),{createdBy:'user-1',workspaceId:'workspace-a'});
  assert.equal(ownsRecord({id:'user-1',workspaceId:'workspace-a',role:'reporter'},{createdBy:'user-1',workspaceId:'workspace-a'}),true);
  assert.equal(ownsRecord({id:'user-1',workspaceId:'workspace-a',role:'reporter'},{createdBy:'user-2',workspaceId:'workspace-a'}),false);
  assert.equal(ownsRecord({id:'user-1',workspaceId:'workspace-a',role:'inspector'},{createdBy:'user-2',workspaceId:'workspace-a'}),true);
  assert.equal(ownsRecord({id:'user-1',workspaceId:'workspace-a',role:'admin'},{createdBy:'user-1',workspaceId:'workspace-b'}),false);
});

test('reporters are limited to submission, own evidence, logout and password routes',()=>{
  assert.equal(reporterMayUsePath('/surveys'),true);
  assert.equal(reporterMayUsePath('/surveys/123/report'),true);
  assert.equal(reporterMayUsePath('/media/123'),true);
  assert.equal(reporterMayUsePath('/auth/password'),true);
  assert.equal(reporterMayUsePath('/dashboard/summary'),false);
  assert.equal(reporterMayUsePath('/issues/123/review'),false);
  assert.equal(reporterMayUsePath('/auth/members'),false);
});
