#!/usr/bin/env node
// Checks the personal layer a person writes at onboarding (modes/onboard.md): config/profile.yml,
// modes/_profile.md, cv.md, config/cv-facts.json, and voice-dna.md when there is one. Read-only.
//
//   node scripts/onboard/check.mjs
//
// Prints the problems (what a mode or a tool needs and can't find), then the notes (optional things left out).
// Exit 1 when there is a problem, 0 otherwise. Names keys and lines, never values.

import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { paths, rootOf } from '../../lib/root.mjs';
import { TRACK_TAGS } from '../../lib/cv/track-tags.mjs';

// What a mode or a tool reads from the profile. A key here is one a person can't do without.
const REQUIRED = [
  ['candidate.full_name', 'text'], ['candidate.email', 'text'],
  ['location.country', 'text'], ['location.timezone', 'text'],
  ['location.authorized_in', 'list'], ['location.needs_sponsorship', 'boolean'],
  ['target_roles.primary', 'list'], ['tracker.min_score', 'number'],
];
// Read where present; their absence costs a feature, not a run.
const OPTIONAL = [
  ['candidate.school', 'the people rows show no school'],
  ['location.home_words', 'no job ranks higher for being near home'],
  ['location.status_words', 'nothing extra is kept out of the Duet export'],
];
// The _profile.md headings a mode cites by name (modes/_writing.md, modes/resume.md).
const PROFILE_HEADINGS = ['## Writing Style', '## Your Letters'];
const BANNED = '## 3. BANNED LIST';
// A bullet that opens with a bracketed word is a track tag: "- [data] Built …".
const TAGGED = /^\s*[-*]\s+\[([a-z][a-z0-9-]+)\]\s/;

const at = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
const holds = (v, kind) => (kind === 'list' ? Array.isArray(v) && v.length > 0
  : kind === 'boolean' ? typeof v === 'boolean'
    : kind === 'number' ? typeof v === 'number' && Number.isFinite(v)
      : typeof v === 'string' ? v.trim() !== '' : v != null);
const hasHeading = (text, heading) => text.split('\n').some(l => l.trim() === heading || l.trim().startsWith(`${heading} `));

export function checkPersonalLayer(root = rootOf()) {
  const p = paths(root);
  const problems = [], notes = [];
  const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

  const profileText = read(p.profile);
  if (profileText === null) problems.push('config/profile.yml: missing (config/profile.example.yml lists the keys)');
  else {
    let profile = null;
    try { profile = yaml.load(profileText) || {}; } catch { problems.push('config/profile.yml: not valid YAML (details omitted to protect personal values)'); }
    if (profile) {
      for (const [key, kind] of REQUIRED) if (!holds(at(profile, key), kind)) problems.push(`profile.yml: ${key}`);
      for (const [key, cost] of OPTIONAL) if (!holds(at(profile, key), 'any')) notes.push(`profile.yml: no ${key} (${cost})`);
    }
  }

  const profileMd = read(join(p.root, 'modes', '_profile.md'));
  if (profileMd === null) problems.push('modes/_profile.md: missing (modes/_profile.example.md lists the headings)');
  else for (const h of PROFILE_HEADINGS) if (!hasHeading(profileMd, h)) problems.push(`modes/_profile.md: no "${h}"`);

  const cv = read(p.cv);
  if (cv === null) problems.push('cv.md: missing');
  else cv.split('\n').forEach((line, i) => {
    const tag = line.match(TAGGED)?.[1];
    if (tag && !TRACK_TAGS.includes(tag)) problems.push(`cv.md:${i + 1}: [${tag}] is not a tag (${TRACK_TAGS.join(', ')})`);
  });

  if (!existsSync(p.cvFacts)) problems.push('config/cv-facts.json: missing (config/cv-facts.example.json is the shape)');

  const voice = read(join(p.root, 'voice-dna.md'));
  if (voice === null) notes.push('voice-dna.md: none (optional: written only from a writing sample)');
  else if (!hasHeading(voice, BANNED)) problems.push(`voice-dna.md: no "${BANNED}"`);

  if (!existsSync(p.portalsLocal)) notes.push('config/portals.local.yml: none (the tracked config/portals.yml is used as is)');
  if (!existsSync(p.privateTerms)) notes.push('data/private-terms.txt: none (scripts/onboard/private-scan.mjs needs it)');
  return { problems, notes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { problems, notes } = checkPersonalLayer();
  console.log(problems.length ? `Problems:\n${problems.map(l => `- ${l}`).join('\n')}` : 'No problems.');
  if (notes.length) console.log(`Notes:\n${notes.map(l => `- ${l}`).join('\n')}`);
  process.exit(problems.length ? 1 : 0);
}
