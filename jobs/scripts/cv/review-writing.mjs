#!/usr/bin/env node
// Read-only JSON CLI; approved filing stays with job.mjs.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { rootOf } from '../../lib/root.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { verifyRevision, applyVerifiedRevisions } from '../../lib/cv/verified-revisions.mjs';
import { reviewWriting } from '../../lib/cv/writing-review.mjs';
import { validateStoryBank, selectApprovedStories } from '../../lib/cv/story-bank.mjs';
export function runCli(args=process.argv.slice(2)) {
  try {
    const [command,...rest]=args, files=[];let genre='resume',knownTerms=[];
    const read=file=>readFileSync(resolve(rootOf(),file),'utf8');
    for(let i=0;i<rest.length;i++) {
      if(rest[i]==='--genre'){if(!rest[i+1])throw new Error('--genre needs a value');genre=rest[++i];}
      else if(rest[i]==='--known-terms'){if(!rest[i+1])throw new Error('--known-terms needs a JSON file');knownTerms=JSON.parse(read(rest[++i]));}
      else if(rest[i].startsWith('--'))throw new Error('Unknown option: '+rest[i]);
      else files.push(rest[i]);
    }
    let result;
    if(command==='style'&&files.length===1)result=reviewWriting(read(files[0]),{genre});
    else if(command==='revision'&&files.length===2)result=verifyRevision(read(files[0]),read(files[1]),{genre,knownTerms});
    else if(command==='apply'&&files.length===2)result=applyVerifiedRevisions(read(files[0]),JSON.parse(read(files[1])),{genre,knownTerms});
    else if(command==='stories'&&files.length>=1&&files.length<=2){const bank=JSON.parse(read(files[0]));result=validateStoryBank(bank);if(result.valid&&files[1])result.selectedStories=selectApprovedStories(bank,JSON.parse(read(files[1])));}
    else throw new Error('Usage: review-writing.mjs style FILE | revision BEFORE AFTER | apply DOCUMENT EDITS.json | stories BANK.json [IDS.json] [--genre resume|letter|answer] [--known-terms TERMS.json]');
    console.log(JSON.stringify(result,null,2));return result.verdict==='block'||result.valid===false?1:0;
  }catch(error){console.log(JSON.stringify({verdict:'block',errors:[error.message]}));return 1;}
}
if(isMainModule(import.meta.url))process.exitCode=runCli();
