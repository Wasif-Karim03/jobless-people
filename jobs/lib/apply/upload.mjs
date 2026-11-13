// The files a form uploads carry his name, not the store's fixed one: data/jobs/<n>/resume.pdf goes up as
// First_Last_Resume.pdf (and the letter as First_Last_Cover_Letter.pdf), copied into a temp folder per job.

import { copyFileSync, mkdirSync, readFileSync, realpathSync } from 'fs';
import { tmpdir } from 'os';
import { isAbsolute, join, sep } from 'path';
import * as yaml from 'js-yaml';
import { paths } from '../root.mjs';

// Where the named copies go: one folder per job.
export const uploadsDir = () => process.env.JOB_SEARCH_UPLOADS || join(tmpdir(), 'job-search-uploads');

const real = (p) => { try { return realpathSync(p); } catch { return null; } };
const inside = (file, dir) => !!dir && (file === dir || file.startsWith(dir.endsWith(sep) ? dir : dir + sep));

// The real path of a file a form may upload: one under the jobs or the upload copies, symlinks resolved.
// Anything else, or a file that isn't there, is null.
export function confinedUpload(path, { root }) {
  const file = real(path);
  if (!file) return null;
  return inside(file, real(paths(root).jobs)) || inside(file, real(uploadsDir())) ? file : null;
}

const SUFFIX = { resume: 'Resume', coverLetter: 'Cover_Letter' };

function namePart(root) {
  try {
    const doc = yaml.load(readFileSync(join(root, 'config', 'profile.yml'), 'utf8')) || {};
    const name = String(doc.candidate?.full_name || '').trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
    return name ? `${name}_` : '';
  } catch { return ''; }
}

// The absolute path to upload for job[kind] ('resume' or 'coverLetter'), or null when there is none or
// its source is not one of the jobs' own files (real path inside data/jobs/; checked before any copy).
export function uploadFile(job, kind, root) {
  const rel = job?.[kind];
  if (!rel) return null;
  const src = real(isAbsolute(rel) ? rel : join(root, rel));
  if (!src || !inside(src, real(paths(root).jobs))) return null;
  const dir = join(uploadsDir(), String(job.num ?? 'job'));
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, `${namePart(root)}${SUFFIX[kind]}.pdf`);
  copyFileSync(src, dest);
  return dest;
}
