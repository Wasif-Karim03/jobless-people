// The live view on the person's phone (November 1: a robot check from the phone, on the home Wi-Fi only). The
// first slot's view also listens on the Wi-Fi at PHONE_PORT for one job's tab, behind that job's key, which rides
// in the robot ask's `view` link (lib/jobs/list.mjs). The key opens nothing once the check is no longer his: no
// robot ask or robot stop, and no "did" of his in the last half hour without a pass after it.

import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { networkInterfaces } from 'os';
import { dirname, join } from 'path';
import { ROOT } from './jobs.mjs';
import { paths } from '../root.mjs';
import { stageOf, blockerOf } from './sheet.mjs';
import { morrowOf } from '../jobs/store.mjs';

export const PHONE_PORT = Number(process.env.APPLY_PHONE_PORT || 9339);
const DID_FOR = 30 * 60 * 1000;
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

// A peer the phone server answers: this Mac or the home network (an IPv4-mapped address judged as its IPv4).
export function isPrivatePeer(address) {
  const a = String(address || '').replace(/^::ffff:/i, '');
  return a === '127.0.0.1' || a === '::1' || PRIVATE.test(a);
}

// The Mac's address on the home network, Wi-Fi (en0) first; null when it has none.
export function lanAddress(nets = networkInterfaces()) {
  const names = Object.keys(nets).sort((a, b) => (b === 'en0') - (a === 'en0') || a.localeCompare(b));
  for (const name of names) {
    const hit = (nets[name] || []).find(n => (n.family === 'IPv4' || n.family === 4) && !n.internal && PRIVATE.test(n.address));
    if (hit) return hit.address;
  }
  return null;
}

// One secret per Mac, made on first use; a job's key is it signed with the job's number.
function secret(root) {
  const file = join(paths(root).morrow, 'view.key');
  try { return readFileSync(file, 'utf8').trim(); } catch {}
  mkdirSync(dirname(file), { recursive: true });
  try { writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  return readFileSync(file, 'utf8').trim();
}

export const phoneKey = (num, root = ROOT) => createHmac('sha256', secret(root)).update(`view ${Number(num)}`).digest('hex').slice(0, 32);

export function keyFits(num, key, root = ROOT) {
  const want = Buffer.from(phoneKey(num, root));
  const got = Buffer.from(String(key || ''));
  return got.length === want.length && timingSafeEqual(got, want);
}

export function phoneLink(num, { root = ROOT, address = lanAddress() } = {}) {
  return address ? `http://${address}:${PHONE_PORT}/job/${Number(num)}?k=${phoneKey(num, root)}` : null;
}

// The job's robot check is his now: its ask or its robot stop stands, or he said he did it in the last half hour
// and no pass came after.
export function phoneOpen(run, now = Date.now()) {
  const m = morrowOf(run);
  if (m.ask) return m.ask.kind === 'robot';
  if (stageOf(run) === 'computer' && blockerOf(run) === 'captcha') return true;
  const did = Date.parse((m.did || []).at(-1)?.at || '');
  return now - did < DID_FOR && !(Date.parse(m.robotPassed || '') >= did);
}
