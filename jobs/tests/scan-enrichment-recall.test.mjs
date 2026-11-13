import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {ROOT} from './helpers.mjs';
function run(concurrent){
 const dir=mkdtempSync(join(tmpdir(),'scan-enrich-recall-'));
 try{
  mkdirSync(join(dir,'config'));
  const entry={name:'Fixture Robotics',provider:'workday',careers_url:'https://fixture.wd1.myworkdayjobs.com/Careers'};
  writeFileSync(join(dir,'config/portals.yml'),JSON.stringify({title_filter:{positive:['Software Engineer']},location_filter:{block:['United Kingdom']},tracked_companies:concurrent?[entry,entry]:[entry]}));
  const preload=join(dir,'fixture.mjs');
  writeFileSync(preload,`import provider from ${JSON.stringify(pathToFileURL(join(ROOT,'providers/workday.mjs')).href)};
let calls=0;
provider.fetch=async()=>${concurrent?`[{title:'Software Engineer',company:'Fixture Robotics',url:'https://fixture.wd1.myworkdayjobs.com/Careers/job/A_R1',location:'United States'}]`:`[{title:'Software Engineer',company:'Fixture Robotics',url:'https://fixture.wd1.myworkdayjobs.com/Careers/job/Old_R1',location:'3 Locations'},{title:'Software Engineer',company:'Fixture Robotics',url:'https://fixture.wd1.myworkdayjobs.com/Careers/job/New_R2',location:'United States'}]`};
provider.enrich=async()=>{const n=++calls;await new Promise(r=>setTimeout(r,n*5));return {location:${concurrent?`'United States'`:`n===1?'United Kingdom':'United States'`}};};`);
  const out=spawnSync(process.execPath,['--import',preload,join(ROOT,'scripts/scan/scan.mjs'),'--dry-run','--quiet'],{encoding:'utf8',env:{...process.env,JOB_SEARCH_ROOT:dir},timeout:30000});
  assert.equal(out.status,0,out.stderr);assert.match(out.stdout,/New offers added:\s+1/);
  if(!concurrent){assert.match(out.stdout,/New_R2|Fixture Robotics \| Software Engineer/);}
  assert.equal(existsSync(join(dir,'data/scan/found.tsv')),false,'dry-run must not enqueue');
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test('an enrichment-rejected posting does not suppress a later eligible same-title requisition',()=>run(false));
test('concurrently enriched accepted duplicates still collapse to one posting',()=>run(true));
