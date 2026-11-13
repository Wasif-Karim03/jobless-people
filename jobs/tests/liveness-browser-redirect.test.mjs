// tests/liveness-browser-redirect.test.mjs — checkUrlLiveness never reads a page reached through a private
// redirect hop (lib/hunt/liveness-browser.mjs). A fake page: no browser, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUrlLiveness } from '../lib/hunt/liveness-browser.mjs';

const hop = (url, from = null) => ({ url: () => url, redirectedFrom: () => from });
const fakePage = (chain) => ({
  goto: async () => ({ status: () => 200, request: () => chain }),
  waitForTimeout: async () => {},
  url: () => chain.url(),
  evaluate: async () => 'Apply now for this job',
  frames: () => [],
  mainFrame: () => null,
});

test('a redirect through a private address makes the verdict uncertain (private_redirect)', async () => {
  const chain = hop('https://example.org/jobs/1', hop('http://10.0.0.5/admin', hop('https://example.com/jobs/1')));
  const r = await checkUrlLiveness(fakePage(chain), 'https://example.com/jobs/1');
  assert.equal(r.result, 'uncertain');
  assert.equal(r.code, 'private_redirect');
});
