#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { diagnoseFit } from '../../lib/hunt/fit-diagnostics.mjs';
export function main(args=process.argv.slice(2)) {
  if(args.length!==2 || args[0]!=='--input') throw new Error('Usage: node scripts/scan/diagnose-fit.mjs --input approved-evidence.json');
  if(statSync(args[1]).size>8_000_000) throw new Error('Input exceeds byte limit');
  return diagnoseFit(JSON.parse(readFileSync(args[1],'utf8')));
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {console.log(JSON.stringify(main(),null,2));} catch(e) {console.error(`diagnose-fit: ${e.message}`);process.exitCode=1;}
}
