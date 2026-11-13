#!/usr/bin/env node
// Read explicitly selected public postings; unknown/failed checks never become fresh/open.
import{readFileSync}from'node:fs';import{resolve}from'node:path';
import{checkPosting}from'../../lib/packets/postings.mjs';import{writeAtomic}from'../../lib/store/atomic.mjs';import{rootOf}from'../../lib/root.mjs';import{safeManifestOutput}from'../cv/validate-document.mjs';import{isMainModule}from'../../lib/shared/is-main-module.mjs';
export async function main(args){
 const[input,live,flag,output,...extra]=args;
 if(!input||live!=='--live'||flag!=='--out'||!output||extra.length)throw Error('Usage: check-sources.mjs targets.json --live --out <data/work/.../source-checks.json>');
 const targets=JSON.parse(readFileSync(resolve(input),'utf8')).targets;if(!Array.isArray(targets)||targets.length>100)throw Error('Expected at most 100 explicitly selected targets');
 const destination=safeManifestOutput(output,rootOf()),seen=new Set(),postings=[];
 for(const target of targets){if(!target.id||seen.has(target.id))throw Error('Missing or duplicate target ID');seen.add(target.id);postings.push(await checkPosting(target));}
 const result={version:1,checkedAt:new Date().toISOString(),postings};writeAtomic(destination,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({output:destination,states:postings.map(({id,state,reason})=>({id,state,reason}))}));return result;
}
if(isMainModule(import.meta.url))main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
