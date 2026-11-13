// account.mjs mail asks the Morrow companion for their mail (October 29): the want it leaves while it waits, and
// every mail coming back as it is for the agent to read; nothing picks the site's mail, code or link for it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitForMail, mailLines, mailSince } from '../lib/apply/mail-wait.mjs';

// A clock the fake sleep moves, and a companion that answers on its second look.
function rig(answer, { after = 2, root = mkdtempSync(join(tmpdir(), 'mail-wait-')) } = {}) {
  const dir = join(root, 'data', 'morrow', 'mail');
  let t = Date.parse('2026-10-29T03:45:00Z');
  let looks = 0;
  const seen = [];
  const sleep = async (ms) => {
    t += ms;
    looks++;
    if (existsSync(join(dir, '1758.want.json'))) seen.push(JSON.parse(readFileSync(join(dir, '1758.want.json'), 'utf8')));
    if (answer && looks >= after) writeFileSync(join(dir, '1758.json'), JSON.stringify(answer));
  };
  return { root, dir, seen, opts: { root, now: () => t, sleep } };
}

const GLOBEX = { from: 'admin@globex.com', subject: 'Globex Corporation / Career Opportunities', at: '2026-10-29T03:40:02+00:00',
  text: 'To fill out an application click Apply.', links: [{ words: 'Apply', url: 'https://recruit.globex.com/videsktopex/viRecruitSelfApply/RecApplyValidEmail.aspx?Tag=2d91' }] };
const OTHER = { from: 'recruitingnoreply@initech.com', subject: 'Thank you for your interest in Initech!', at: '2026-10-29T03:31:00+00:00', text: 'We got it.', links: [] };

test('every mail comes back with its words and links, the new ones marked, and the want goes', async () => {
  const { root, dir, seen, opts } = rig({ at: 'x', mails: [GLOBEX, OTHER] });
  try {
    const result = await waitForMail(1758, 60, opts);
    assert.equal(result.state, 'mail');
    assert.deepEqual(seen[0], { since: '2026-10-29T03:15:00.000Z', until: '2026-10-29T03:46:00.000Z' });
    assert.equal(existsSync(join(dir, '1758.want.json')), false);
    const lines = mailLines(1758, result, 60).join('\n');
    assert.match(lines, /NEW \d\d:\d\d from admin@globex\.com, "Globex Corporation \/ Career Opportunities"\n  To fill out an application click Apply\.\n  link "Apply": https:\/\/recruit\.globex\.com\/.*RecApplyValidEmail/);
    assert.match(lines, /from recruitingnoreply@initech\.com/);
    assert.match(lines, /Read them and decide which, if any, this site sent/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a second look waits for a mail it has not shown, and says what is there when none comes', async () => {
  const first = rig({ at: 'x', mails: [OTHER] });
  try {
    assert.equal((await waitForMail(1758, 60, first.opts)).state, 'mail');
    const again = rig({ at: 'x', mails: [OTHER] }, { root: first.root, after: 1 });
    const result = await waitForMail(1758, 10, again.opts);
    assert.equal(result.state, 'none');
    assert.match(mailLines(1758, result, 10).join('\n'), /nothing new in 10 s\. The person's mail since \d\d:\d\d, newest first[\s\S]*initech/);
    const third = rig({ at: 'x', mails: [GLOBEX, OTHER] }, { root: first.root, after: 1 });
    const fresh = await waitForMail(1758, 10, third.opts);
    assert.equal(fresh.state, 'mail');
    const lines = mailLines(1758, fresh, 10).join('\n');
    assert.match(lines, /NEW \d\d:\d\d from admin@globex\.com/);
    assert.doesNotMatch(lines, /NEW \d\d:\d\d from recruitingnoreply/);
  } finally { rmSync(first.root, { recursive: true, force: true }); }
});

test('no mail, no password, and no companion each say so', async () => {
  for (const [answer, state, words] of [
    [{ at: 'x', mails: [] }, 'none', /no mail at all since \d\d:\d\d, after 10 s/],
    [{ at: 'x', error: "Morrow can't read mail on this computer yet: Bamyani runs companion.py mail" }, 'error', /can't read mail.*ask 1758 stuck/],
    [null, 'no-reader', /isn't reading mail/],
  ]) {
    const { root, opts } = rig(answer, { after: 1 });
    try {
      const result = await waitForMail(1758, 10, opts);
      assert.equal(result.state, state);
      assert.match(mailLines(1758, result, 10).join('\n'), words);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
});

// October 29: the link came in one run and was needed in a later one, past 30 minutes.
test('their mail is read from when the job\'s form was first opened, at least 30 minutes and at most a day back', () => {
  const now = Date.parse('2026-10-29T18:00:00Z');
  assert.equal(mailSince({ agent: { at: '2026-10-29T16:41:00Z' } }, now).toISOString(), '2026-10-29T16:41:00.000Z');
  assert.equal(mailSince({ agent: { at: '2026-10-29T17:50:00Z' } }, now).toISOString(), '2026-10-29T17:30:00.000Z');
  assert.equal(mailSince({ agent: { at: '2026-10-27T09:00:00Z' } }, now).toISOString(), '2026-10-28T18:00:00.000Z');
  assert.equal(mailSince({}, now).toISOString(), '2026-10-29T17:30:00.000Z');
});

test('the want carries the since it was given', async () => {
  const { root, seen, opts } = rig({ at: 'x', mails: [GLOBEX] });
  try {
    const result = await waitForMail(1758, 60, { ...opts, since: new Date('2026-10-29T02:10:00Z') });
    assert.equal(seen[0].since, '2026-10-29T02:10:00.000Z');
    assert.equal(result.since, '2026-10-29T02:10:00.000Z');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
