import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

test('deployment CSP permits the exact early theme bootstrap and restricts active content', async () => {
  const root = new URL('../../../', import.meta.url);
  const config = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  const html = await readFile(new URL('apps/web/index.html', root), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(script).digest('base64');
  const headers = Object.fromEntries(config.headers[0].headers.map(({key,value}) => [key,value]));
  const policy = headers['Content-Security-Policy'];
  assert.ok(policy.includes(`'sha256-${hash}'`));
  assert.ok(policy.includes("object-src 'none'"));
  assert.ok(policy.includes("frame-ancestors 'none'"));
  assert.ok(!policy.match(/script-src[^;]*(unsafe-inline|unsafe-eval)/));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
});
