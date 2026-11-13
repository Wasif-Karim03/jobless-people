#!/usr/bin/env node
// Offline import; optional enqueue enters the existing unresolved discovery backlog.
// Never executes JobSpy, contacts boards or marks jobs evaluated/applied.
import { readFileSync, statSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importJobSpy, IMPORT_LIMITS } from '../../lib/hunt/jobspy-import.mjs';
import { paths } from '../../lib/root.mjs';

export async function main(args = process.argv.slice(2)) {
  const known = new Set(['--input','--format','--observed-at','--enqueue','--help']);
  const options = {};
  for (let i=0;i<args.length;i++) {
    const flag=args[i]; if (!known.has(flag) || Object.hasOwn(options,flag)) throw new Error(`Unknown or duplicate option: ${flag}`);
    if (['--enqueue','--help'].includes(flag)) options[flag]=true;
    else { if (!args[i+1] || args[i+1].startsWith('--')) throw new Error(`${flag} requires a value`); options[flag]=args[++i]; }
  }
  if (options['--help']) return {usage:'node scripts/scan/import-jobspy.mjs --input export.json --observed-at 2026-11-09T12:00:00Z [--format json|csv|jsonl] [--enqueue]',note:'Default: JSON preview only. --enqueue saves provenance and appends through existing backlog helper; normal evaluation is still required.'};
  const input=options['--input']; if (!input) throw new Error('--input is required');
  if (statSync(input).size > IMPORT_LIMITS.bytes) throw new Error('JobSpy export exceeds byte limit');
  const format=options['--format'] || extname(input).slice(1).toLowerCase();
  const report=importJobSpy(readFileSync(input,'utf8'), {format,observedAt:options['--observed-at'],sourceName:input});
  if (options['--enqueue']) {
    const p=paths(); const dir=join(p.scan,'imports'); mkdirSync(dir,{recursive:true});
    const name=`jobspy-${report.inputSha256}-${report.observedAt.replace(/[^0-9]/g,'')}.json`;
    const target=join(dir,name), temp=`${target}.${process.pid}.tmp`;
    writeFileSync(temp,JSON.stringify(report,null,2)+'\n',{mode:0o600}); renameSync(temp,target);
    const {appendToFound}=await import('./scan.mjs');
    await appendToFound(report.jobs,{root:p.root,foundPath:p.scanFound,today:report.observedAt.slice(0,10)});
    report.enqueued={backlog:p.scanFound,evidence:target,state:'requires_evaluation'};
  }
  return report;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().then(r => console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(`import-jobspy: ${e.message}`);process.exitCode=1;});
}
