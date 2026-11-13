#!/usr/bin/env node
// Explicit allowlisted local stages. Never executes arbitrary commands or live searches.
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { rootOf } from '../../lib/root.mjs';
import { recordStage } from '../../lib/shared/stage-record.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { preflight } from './preflight.mjs';
import { reviewWriting } from '../../lib/cv/writing-review.mjs';
import { verifyRevision } from '../../lib/cv/verified-revisions.mjs';
import { validateStoryBank } from '../../lib/cv/story-bank.mjs';
import { diagnoseFit } from '../../lib/hunt/fit-diagnostics.mjs';
import { importJobSpy } from '../../lib/hunt/jobspy-import.mjs';
import { validateDocument } from '../../lib/cv/document-validation.mjs';
export async function main(argv) {
  const [name, flag, input, ...extra] = argv;
  if (flag !== '--input' || !input || extra.length) throw new Error('usage: run-stage.mjs <stage> --input input.json');
  if (statSync(input).size > 8_000_000) throw new Error('Stage input exceeds 8MB');
  const args = JSON.parse(readFileSync(input, 'utf8')), root = rootOf();
  const file = name => resolve(root, name);
  const operations = {
    preflight: () => preflight({ root }),
    'writing-review': () => reviewWriting(args.text, args.options),
    revision: () => verifyRevision(args.before, args.after, args.options),
    stories: () => validateStoryBank(args),
    'fit-diagnostics': () => diagnoseFit(args),
    'jobspy-import': () => {
      const path = file(args.path);if (statSync(path).size > 8_000_000) throw new Error('Import exceeds 8MB');
      return importJobSpy(readFileSync(path, 'utf8'), args.options);
    },
    'document-validation': () => validateDocument({ root, source: file(args.source), pdf: file(args.pdf), kind: args.kind }),
  };
  const out = await recordStage({ root, name, inputs: args, operation: operations[name] });
  console.log(JSON.stringify(out, null, 2));return out.stage.status === 'passed' ? 0 : 1;
}
if (isMainModule(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); } catch (e) { console.error(e.message);process.exitCode = 1; }
}
