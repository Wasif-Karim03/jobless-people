#!/usr/bin/env node
import{readFileSync}from'node:fs';import{dirname,resolve}from'node:path';import{rootOf}from'../../lib/root.mjs';import{isMainModule}from'../../lib/shared/is-main-module.mjs';import{organizePackets}from'../../lib/packets/organize.mjs';
export function main(args){const[input,flag,out,...extra]=args;if(!input||flag!=='--out'||!out||extra.length)throw Error('Usage: organize.mjs manifest.json --out DIRECTORY');const file=resolve(input);const result=organizePackets(JSON.parse(readFileSync(file,'utf8')),{root:rootOf(),out,base:dirname(file)});console.log(JSON.stringify(result));return result}
if(isMainModule(import.meta.url)){try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}}
