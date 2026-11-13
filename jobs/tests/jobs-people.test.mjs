// lib/jobs/people.mjs: who is listed for a job and in what order, who is who, Find people's adds and
// its state on the job. People come from data/people.tsv, for every job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as P from '../lib/jobs/people.mjs';
import { PEOPLE_COLUMNS, readPeople, schoolOf } from '../lib/store/people.mjs';
import { addJob } from './fixtures/jobs-env.mjs';
import { job } from '../bin/job.mjs';

// [jobs, company, name, title, kind, owu, degree, linkedin, note]
function env(rows = []) {
  const root = mkdtempSync(join(tmpdir(), 'jobs-people-'));
  mkdirSync(join(root, 'data'), { recursive: true });
  const line = ([jobs, company, name, title, kind, owu, degree, linkedin = '', note = '']) =>
    [jobs, company, name, title, kind, owu, degree, linkedin, '', note, '2026-10-01'].join('\t');
  writeFileSync(join(root, 'data', 'people.tsv'), [PEOPLE_COLUMNS.join('\t'), ...rows.map(line)].join('\n') + '\n');
  // The school's short name is the person's (profile.yml candidate.school_short), never the code's.
  mkdirSync(join(root, 'config'), { recursive: true });
  writeFileSync(join(root, 'config', 'profile.yml'), 'candidate:\n  school_short: Elmridge\n');
  return root;
}
const row = (jobs, name, kind, owu, degree, linkedin = '', title = 'T') => [jobs, 'Acme', name, title, kind, owu, degree, linkedin];

test('order: school, then 1st and 2nd, then the hiring side (closest connection first), then the rest', () => {
  const root = env([
    row('5', 'Zed Peer', 'peer', 'no', ''),
    row('5', 'Rita Recruiter', 'recruiter', 'no', '3rd'),
    row('5', 'Hugh Manager', 'hiring-manager', 'no', ''),
    row('5', 'Sam Second', 'employee', 'no', '2nd'),
    row('5', 'Olive Alum', 'employee', 'yes', '3rd'),
    row('5', 'First Fran', 'employee', 'no', '1st'),
    row('6', 'Other Job', 'recruiter', 'no', ''),
  ]);
  try {
    const people = P.peopleFor(5, { company: 'Acme', root });
    assert.deepEqual(people.map(p => p.name), ['Olive Alum', 'First Fran', 'Sam Second', 'Rita Recruiter', 'Hugh Manager', 'Zed Peer']);
    const olive = people.find(p => p.name === 'Olive Alum');
    assert.equal(olive.school, 'Elmridge');
    assert.equal(olive.degree, '3rd');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('one person found for two jobs shows on both', () => {
  const root = env([row('5,6', 'Ann Lee', 'recruiter', 'no', '', 'https://www.linkedin.com/in/annlee')]);
  try {
    assert.deepEqual(P.peopleFor(5, { root }).map(p => p.name), ['Ann Lee']);
    assert.deepEqual(P.peopleFor(6, { root }).map(p => p.name), ['Ann Lee']);
    assert.equal(P.peopleFor(5, { root })[0].id, P.peopleFor(6, { root })[0].id);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('someone kept by company with no job shows under a job at that company, and nowhere else', () => {
  const root = env([row('5', 'Own Job', 'peer', 'no', ''), row('', 'Kept Alum', 'employee', 'yes', ''),
    ['', 'Other Co', 'Far Away', 'T', 'employee', 'no', '']]);
  try {
    assert.deepEqual(P.peopleFor(5, { company: 'ACME', root }).map(p => p.name), ['Kept Alum', 'Own Job']);
    assert.deepEqual(P.peopleFor(9, { company: 'Acme', root }).map(p => p.name), ['Kept Alum']);
    assert.deepEqual(P.peopleFor(9, { root }).map(p => p.name), [], 'no company, no one kept by company');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('merge only on an address or a LinkedIn page; the name alone never merges', () => {
  assert.notEqual(P.personId('Ann Lee', 'Acme'), P.personId('Ann Lee', 'Beta'));
  assert.equal(P.sameAs({ name: 'Ann Lee' }, { name: 'Ann Lee' }), false);
  assert.equal(P.sameAs({ email: 'A@x.co' }, { email: 'a@x.co' }), true);
  assert.equal(P.sameAs({ linkedin: 'https://www.linkedin.com/in/annlee/' }, { linkedin: 'https://linkedin.com/in/annlee?x=1' }), true);
});

test('the id stays the same across sheets', () => {
  const root = env([row('5', 'Ann Lee', 'recruiter', 'no', '')]);
  try {
    const a = P.peopleFor(5, { company: 'Acme', root })[0].id;
    const b = P.peopleFor(5, { company: 'Acme', root })[0].id;
    assert.equal(a, b);
    assert.equal(a, P.personId('ann lee', 'ACME'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Find people adds who it confirmed, never a nameless one, never twice', () => {
  const root = env([row('5', 'Ann Lee', 'recruiter', 'no', '')]);
  try {
    assert.equal(P.addContact(5, 'Acme', { name: 'Bo Chen', title: 'Head of Data', kind: 'hiring-manager', linkedin: 'https://www.linkedin.com/in/bochen' }, { root }), true);
    assert.equal(P.addContact(5, 'Acme', { name: 'Bo Chen', linkedin: 'https://linkedin.com/in/bochen' }, { root }), false);
    assert.throws(() => P.addContact(5, 'Acme', { name: ' ' }, { root }), /name/);
    const bo = P.readContacts(root).find(c => c.name === 'Bo Chen');
    assert.deepEqual([bo.kind, bo.degree, bo.jobs], ['hiring-manager', null, [5]]);
    assert.ok(P.peopleFor(5, { company: 'Acme', root }).some(p => p.name === 'Bo Chen'));
    // Found again for another job: one row, both jobs.
    assert.equal(P.addContact(7, 'Acme', { name: 'Bo Chen', linkedin: 'https://www.linkedin.com/in/bochen' }, { root }), true);
    assert.deepEqual(P.readContacts(root).filter(c => c.name === 'Bo Chen').map(c => c.jobs), [[5, 7]]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Find people\'s state lives on the job: looking, none, cleared', () => {
  const root = mkdtempSync(join(tmpdir(), 'jobs-people-'));
  try {
    const n = addJob(root, { company: 'Acme', role: 'Analyst', url: 'https://boards.greenhouse.io/acme/jobs/1' });
    assert.equal(P.findingOf(n, root), null);
    P.setFinding(n, 'looking', root);
    assert.equal(P.findingOf(n, root), 'looking');
    P.setFinding(n, null, root);
    assert.equal(P.findingOf(n, root), null);
    assert.throws(() => P.setFinding(99, 'looking', root), /no job #99/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a note shows only when it is written for them, never the agents\' record of where they saw someone', () => {
  const at = (note) => ['5', 'Acme', `N ${note.length}`, 'T', 'recruiter', 'no', '', '', note];
  const root = env([at('source: LinkedIn people search 2026-10-21 (signed-in, read-only); not an Elmridge alum'), at('-'), at('Leads the platform team on the posting')]);
  try {
    assert.deepEqual(P.peopleFor(5, { root }).map(p => p.note).filter(Boolean), ['Leads the platform team on the posting']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a person found is kept in the words the phone reads: hiring-manager, peer, an alum from their school, 2nd', () => {
  const root = env([]);
  try {
    P.addContact(5, 'Acme', { name: 'Dana Lead', kind: 'manager', degree: '2' }, { root });
    P.addContact(5, 'Acme', { name: 'Tom Team', kind: 'team', degree: '3rd' }, { root });
    P.addContact(5, 'Acme', { name: 'Olu Alum', kind: 'alum' }, { root });
    P.addContact(5, 'Acme', { name: 'Ann Odd', kind: 'wizard' }, { root });
    const by = Object.fromEntries(P.peopleFor(5, { root }).map(p => [p.name, [p.kind, p.degree ?? null, p.school ?? null]]));
    assert.deepEqual(by, {
      'Dana Lead': ['hiring-manager', '2nd', null], 'Tom Team': ['peer', '3rd', null],
      'Olu Alum': ['employee', null, 'Elmridge'], 'Ann Odd': ['employee', null, null],
    });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('people with a "-" for LinkedIn stay apart; owu "no" is no alum; a re-find keeps an alum', () => {
  const root = env([]);
  try {
    P.addContact(5, 'Acme', { name: 'Dee Nolink', kind: 'alum', linkedin: '-' }, { root });
    P.addContact(5, 'Beta', { name: 'Eli Nolink', owu: 'no', linkedin: '-' }, { root });
    P.addContact(7, 'Acme', { name: 'Dee Nolink', kind: 'peer' }, { root });
    const by = Object.fromEntries(P.readContacts(root).map(c => [c.name, [c.jobs, c.owu, c.linkedin]]));
    assert.deepEqual(by, { 'Dee Nolink': [[5, 7], true, null], 'Eli Nolink': [[5], false, null] });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a person found in an Ohio evening is found that day, not the next (UTC) one', () => {
  const root = env([]);
  const tz = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    P.addContact(5, 'Acme', { name: 'Ivy Late' }, { root, now: '2026-11-04T02:00:00Z' });
    assert.equal(P.readContacts(root).find(c => c.name === 'Ivy Late').found, '2026-11-03');
  } finally {
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
    rmSync(root, { recursive: true, force: true });
  }
});

test('Find people with --checked marks the person current that day; without it, unchecked', () => {
  const root = env([]);
  try {
    P.addContact(5, 'Acme', { name: 'Fay Now', checked: true }, { root, now: '2026-11-03T15:00:00Z' });
    P.addContact(5, 'Acme', { name: 'Gus Then' }, { root, now: '2026-11-03T15:00:00Z' });
    const by = Object.fromEntries(readPeople(root).map(r => [r.name, [r.check, r.checked]]));
    assert.deepEqual(by, { 'Fay Now': ['current', '2026-11-03'], 'Gus Then': ['', ''] });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a re-find with --checked records the check on the person already listed, and adds no one', () => {
  const root = env([]);
  try {
    P.addContact(5, 'Acme', { name: 'Gus Then', title: 'Lead' }, { root, now: '2026-11-03T15:00:00Z' });
    assert.equal(P.addContact(5, 'Acme', { name: 'gus then', checked: true }, { root, now: '2026-11-04T15:00:00Z' }), false);
    assert.deepEqual(readPeople(root).map(r => [r.name, r.jobs, r.title, r.check, r.checked]), [['Gus Then', [5], 'Lead', 'current', '2026-11-04']]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('nothing here writes to people: no replies, drafts, contacted or follow-up log', () => {
  for (const gone of ['addReply', 'readReplies', 'saveDraft', 'readDrafts', 'writeBegin', 'writeFail', 'markContacted', 'logFollowUp', 'isTeamInbox']) {
    assert.equal(P[gone], undefined, gone);
  }
});

test('schoolOf: the school\'s short name from the profile, seen on a day or unconfirmed', () => {
  assert.equal(schoolOf({ owu: 'yes', owuSeen: '2026-11-01' }, 'Elmridge'), 'Elmridge seen 2026-11-01');
  assert.equal(schoolOf({ owu: 'yes' }, 'Elmridge'), 'Elmridge?');
  assert.equal(schoolOf({ owu: 'no' }, 'Elmridge'), '');
});

test('person add: --school yes marks the school column; --owu yes still does', async () => {
  const root = env([]);
  try {
    addJob(root, { company: 'Acme', role: 'Analyst', url: 'https://acme.example/jobs/1' });
    for (const [flag, name] of [['--school', 'Sal School'], ['--owu', 'Oz Owu']]) {
      const out = await job(['person', 'add', '1', '--name', name, '--company', 'Acme', flag, 'yes'], { root });
      assert.equal(out.code, 0, out.stderr);
    }
    const by = Object.fromEntries(readPeople(root).map(p => [p.name, p.owu]));
    assert.deepEqual(by, { 'Sal School': 'yes', 'Oz Owu': 'yes' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
