// tests/apply-phone.test.mjs — the phone's view of a robot check (lib/apply/phone.mjs): the Mac's address on the
// home network, a key per job, and when the key opens anything. Offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lanAddress, phoneKey, keyFits, phoneLink, phoneOpen, isPrivatePeer, PHONE_PORT } from '../lib/apply/phone.mjs';

const nic = (address, more = {}) => ({ address, family: 'IPv4', internal: false, ...more });

test('the Mac on the home network: Wi-Fi first, never loopback or a public address', () => {
  assert.equal(lanAddress({ lo0: [nic('127.0.0.1', { internal: true })], en5: [nic('10.0.0.4')], en0: [nic('fe80::1', { family: 'IPv6' }), nic('192.168.1.20')] }), '192.168.1.20');
  assert.equal(lanAddress({ en1: [nic('172.20.3.9')] }), '172.20.3.9');
  assert.equal(lanAddress({ en0: [nic('8.8.8.8')], lo0: [nic('127.0.0.1', { internal: true })] }), null);
});

test('a peer on the home network or this Mac is private; the internet is not', () => {
  for (const a of ['192.168.1.20', '::ffff:10.0.0.2', '127.0.0.1', '::1', '172.20.3.9']) assert.equal(isPrivatePeer(a), true, a);
  for (const a of ['8.8.8.8', '::ffff:8.8.8.8', '', undefined]) assert.equal(isPrivatePeer(a), false, String(a));
});

test('a key per job, from one secret made once and kept to its owner', () => {
  const root = mkdtempSync(join(tmpdir(), 'phone-'));
  try {
    const k6 = phoneKey(6, root);
    assert.match(k6, /^[0-9a-f]{32}$/);
    assert.equal(phoneKey(6, root), k6);
    assert.notEqual(phoneKey(7, root), k6);
    assert.equal(statSync(join(root, 'data', 'morrow', 'view.key')).mode & 0o777, 0o600);
    assert.ok(keyFits(6, k6, root));
    assert.ok(!keyFits(7, k6, root));
    assert.ok(!keyFits(6, '', root) && !keyFits(6, null, root) && !keyFits(6, k6.slice(1), root));
    const other = mkdtempSync(join(tmpdir(), 'phone-'));
    assert.notEqual(phoneKey(6, other), k6);
    rmSync(other, { recursive: true, force: true });
    assert.equal(phoneLink(6, { root, address: '192.168.1.20' }), `http://192.168.1.20:${PHONE_PORT}/job/6?k=${k6}`);
    assert.equal(phoneLink(6, { root, address: null }), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the key opens the tab only while the robot check is theirss', () => {
  const now = Date.parse('2026-11-01T12:00:00Z');
  const run = (morrow, more = {}) => ({ num: 6, events: [], morrow, ...more });
  assert.ok(phoneOpen(run({ ask: { kind: 'robot' } }), now));
  assert.ok(!phoneOpen(run({ ask: { kind: 'allow' } }), now));
  assert.ok(!phoneOpen(run({}), now));
  // The old fill script's robot stop: no ask, the page wants them.
  assert.ok(phoneOpen(run({}, { events: [{ type: 'fill', at: '2026-11-01T11:00:00Z' }], lastFill: { wall: 'robot check' } }), now));
  assert.ok(!phoneOpen(run({}, { events: [{ type: 'fill', at: '2026-11-01T11:00:00Z' }], lastFill: { wall: 'terms to agree to' } }), now));
  // They said they did it: open for the half hour, closed by a pass after it.
  const did = { did: [{ words: 'Robot check', at: '2026-11-01T11:45:00Z' }] };
  assert.ok(phoneOpen(run(did), now));
  assert.ok(!phoneOpen(run({ ...did, robotPassed: '2026-11-01T11:50:00Z' }), now));
  assert.ok(phoneOpen(run({ ...did, robotPassed: '2026-11-01T11:00:00Z' }), now));
  assert.ok(!phoneOpen(run(did), Date.parse('2026-11-01T12:16:00Z')));
});
