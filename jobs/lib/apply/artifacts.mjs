// Byte identities for application review. Not a live-browser upload receipt.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { rootOf, paths } from '../root.mjs';
export function artifactSnapshot(run, job, { root = job?._root || rootOf() } = {}) {
  const num = run.num ?? job?.num;
  const base = num == null ? root : paths(root).job(num);
  const identify = (file) => {
    if (!file) return null;
    const path = String(file);
    try {
      const target = realpathSync(resolve(root, path));
      const rel = relative(realpathSync(base), target);
      if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return { path, error: 'outside-job' };
      const bytes = readFileSync(target);
      return { path, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
    } catch { return { path, error: 'unreadable' }; }
  };
  return { resume: identify(run.resume || job?.resume), coverLetter: identify(job?.coverLetter) };
}
export const artifactsReadable = (artifacts) => Object.values(artifacts).every(item => item == null || !item.error);
