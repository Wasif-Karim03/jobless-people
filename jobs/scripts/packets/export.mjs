#!/usr/bin/env node
// node scripts/packets/export.mjs manifest.json --out "/path/to/Job Applications"
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {rootOf} from '../../lib/root.mjs';
import {exportPackets} from '../../lib/packets/export.mjs';
import {isMainModule} from '../../lib/shared/is-main-module.mjs';
export function main(argv){const [manifest,flag,out,...extra]=argv;if(!manifest||flag!=='--out'||!out||extra.length)throw new Error('Usage: export.mjs manifest.json --out DIRECTORY');const input=resolve(manifest);const result=exportPackets(JSON.parse(readFileSync(input,'utf8')),{root:rootOf(),out,base:dirname(input)});console.log(JSON.stringify(result));return result;}
if(isMainModule(import.meta.url)){try{main(process.argv.slice(2))}catch(error){console.error(error.message);process.exitCode=1}}
