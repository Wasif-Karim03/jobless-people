#!/usr/bin/env node
// Validates source facts and final PDF text; writes a hash-bound manifest only on success.
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { validateDocument } from '../../lib/cv/document-validation.mjs';
import { writeAtomic } from '../../lib/store/atomic.mjs';
import { rootOf, paths } from '../../lib/root.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
export function safeManifestOutput(output, root) {
  const canonical = path => {
    let parent = resolve(path); const tail = [];
    while (!existsSync(parent) && dirname(parent) !== parent) { tail.unshift(basename(parent)); parent = dirname(parent); }
    return resolve(realpathSync(parent), ...tail);
  };
  const rel = relative(canonical(paths(root).work), canonical(output));
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Validation manifests must be written inside data/work/ with symlinks resolved');
  return resolve(output);
}
export function main(argv) {
  const [kind, source, pdf, output, ...extra] = argv;
  if (!output || extra.length) throw new Error('usage: validate-document.mjs <resume|letter> <source.tex|html> <final.pdf> <manifest.json>');
  if ([source, pdf].some(p => resolve(p) === resolve(output))) throw new Error('Manifest output must differ from inputs');
  const destination = safeManifestOutput(output, rootOf());
  const result = validateDocument({ root: rootOf(), kind, source, pdf });
  if (result.ok) writeAtomic(destination, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
  return result.ok ? 0 : 1;
}
if (isMainModule(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
