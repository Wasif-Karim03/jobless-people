// The person's own facts from config/profile.yml (config/profile.example.yml lists the keys). Read-only;
// {} when there is no profile. One parse per root until the file changes.

import { readFileSync, statSync } from 'fs';
import * as yaml from 'js-yaml';
import { paths, rootOf } from './root.mjs';

const cache = new Map();

export function readProfile(root = rootOf()) {
  const file = paths(root).profile;
  let stamp;
  try { const s = statSync(file); stamp = `${s.mtimeMs}:${s.size}`; } catch { return {}; }
  const hit = cache.get(file);
  if (hit?.stamp === stamp) return hit.profile;
  const profile = yaml.load(readFileSync(file, 'utf8')) || {};
  cache.set(file, { stamp, profile });
  return profile;
}

// The school's short name, as people rows and Duet show it: "School" when the profile names none.
export const schoolShort = (root) => {
  const c = readProfile(root).candidate || {};
  return String(c.school_short || c.school || 'School');
};
