// tests/providers/ip-guard.test.mjs — private addresses refused in every spelling, on the first URL and on
// every redirect hop (providers/_ip-guard.mjs, providers/_http.mjs, providers/_dns-cache.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBlockedAddress, assertPublicUrl, providerFetchContext } from '../../providers/_ip-guard.mjs';
import { fetchText } from '../../providers/_http.mjs';
import { createGuardedLookup } from '../../providers/_dns-cache.mjs';

test('isBlockedAddress: the hex-mapped IPv6 form is judged as its IPv4', () => {
  assert.equal(isBlockedAddress('::ffff:7f00:1'), true);
  assert.equal(isBlockedAddress('::ffff:a00:1'), true);
  assert.equal(isBlockedAddress('93.184.216.34'), false);
});

test('assertPublicUrl: private literals in any spelling and other schemes throw; a public URL comes back', () => {
  for (const url of ['http://2130706433/', 'http://0x7f.1/', 'http://[::ffff:127.0.0.1]/', 'http://10.0.0.5:9339/']) {
    assert.throws(() => assertPublicUrl(url), (e) => e.code === 'ECAREEROPS_BLOCKED_ADDRESS', url);
  }
  assert.throws(() => assertPublicUrl('file:///etc/passwd'), /not http\(s\)/);
  const u = assertPublicUrl('https://example.com/jobs');
  assert.ok(u instanceof URL);
  assert.equal(u.href, 'https://example.com/jobs');
});

test('fetchText: each redirect hop is checked; a public hop is followed; a sixth hop is too many', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } });
    await assert.rejects(fetchText('https://example.com/a'), (e) => e.code === 'ECAREEROPS_BLOCKED_ADDRESS');

    const seen = [];
    globalThis.fetch = async (url) => {
      seen.push(String(url));
      return String(url) === 'https://example.org/b' ? new Response('ok', { status: 200 }) : new Response(null, { status: 302, headers: { location: 'https://example.org/b' } });
    };
    assert.equal(await fetchText('https://example.com/a'), 'ok');
    assert.deepEqual(seen, ['https://example.com/a', 'https://example.org/b']);

    let n = 0;
    globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: `https://example.org/hop${++n}` } });
    await assert.rejects(fetchText('https://example.com/a'), /too many redirects/);
  } finally {
    globalThis.fetch = real;
  }
});

test('createGuardedLookup: an address from the resolver that is private fails inside a provider fetch', async () => {
  const fakeLookup = (hostname, options, callback) => process.nextTick(callback, null, '10.1.2.3', 4);
  const lookup = createGuardedLookup(fakeLookup);
  const err = await new Promise((done) => providerFetchContext.run({}, () => lookup('evil.example', {}, (e) => done(e))));
  assert.equal(err?.code, 'ECAREEROPS_BLOCKED_ADDRESS');
  const ok = await new Promise((done) => lookup('evil.example', {}, (e, address) => done([e, address])));
  assert.deepEqual(ok, [null, '10.1.2.3'], 'outside a provider fetch loopback and LAN stay usable');
});
