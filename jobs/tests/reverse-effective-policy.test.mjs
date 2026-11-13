import{test}from'node:test';import assert from'node:assert/strict';
import{mkdtempSync,mkdirSync,writeFileSync,rmSync}from'node:fs';import{join}from'node:path';import{tmpdir}from'node:os';import{spawnSync}from'node:child_process';import{pathToFileURL}from'node:url';
import{ROOT}from'./helpers.mjs';import{discoveryPolicyFingerprint,checkpointCompatible}from'../scripts/scan/scan-ats-full.mjs';
test('reverse checkpoint binds effective local policy and candidate country',()=>{
 const a=discoveryPolicyFingerprint({title_filter:{positive:['Robotics Engineer']},skip_tiers:['senior']},'United States');
 const reordered=discoveryPolicyFingerprint({skip_tiers:['senior'],title_filter:{positive:['Robotics Engineer']}},'United States');assert.equal(a,reordered);
 const opts={ats:['greenhouse'],limit:Infinity,includeUndated:false,policyHash:a};const cp={ats:opts.ats,limit:null,includeUndated:false,policyHash:a};assert.ok(checkpointCompatible(cp,opts));
 assert.equal(checkpointCompatible({...cp,policyHash:undefined},opts),false);
 assert.equal(checkpointCompatible(cp,{...opts,policyHash:discoveryPolicyFingerprint({title_filter:{positive:['Analyst']}},'United States')}),false);
 assert.notEqual(a,discoveryPolicyFingerprint({title_filter:{positive:['Robotics Engineer']},skip_tiers:['senior']},'Canada'));
});
test('actual reverse command uses local override, not inherited role filters',()=>{
 const dir=mkdtempSync(join(tmpdir(),'reverse-effective-'));
 try{
  mkdirSync(join(dir,'config'));writeFileSync(join(dir,'config/portals.yml'),JSON.stringify({title_filter:{positive:['Data Analyst']}}));
  writeFileSync(join(dir,'config/portals.local.yml'),JSON.stringify({title_filter:{positive:['Robotics Engineer']},visa_filter:{enabled:true,negative:['cannot sponsor']},salary_filter:{min:50000,currency:'USD'}}));
  const cache=join(dir,'data/scan/cache/ats-companies');mkdirSync(cache,{recursive:true});writeFileSync(join(cache,'greenhouse.json'),JSON.stringify(['fixture']));
  const preload=join(dir,'preload.mjs');writeFileSync(preload,`import provider from ${JSON.stringify(pathToFileURL(join(ROOT,'providers/greenhouse.mjs')).href)};provider.fetch=async()=>[
  {title:'Robotics Engineer',url:'https://job-boards.greenhouse.io/fixture/jobs/1',company:'Fixture',location:'United States',postedAt:Date.now(),description:'Build robots.'},
  {title:'Data Analyst',url:'https://job-boards.greenhouse.io/fixture/jobs/2',company:'Fixture',location:'United States',postedAt:Date.now()},
  {title:'Robotics Engineer',url:'https://job-boards.greenhouse.io/fixture/jobs/3',company:'Fixture',location:'United States',postedAt:Date.now(),description:'We cannot sponsor.'},
  {title:'Robotics Engineer',url:'https://job-boards.greenhouse.io/fixture/jobs/4',company:'Fixture',location:'United States',postedAt:Date.now(),salary:{min:10000,max:20000,currency:'USD'}}];`);
  const result=spawnSync(process.execPath,['--import',preload,join(ROOT,'scripts/scan/scan-ats-full.mjs'),'--ats','greenhouse','--dry-run','--json'],{encoding:'utf8',env:{...process.env,JOB_SEARCH_ROOT:dir},timeout:30000});assert.equal(result.status,0,result.stderr);const data=JSON.parse(result.stdout);
  assert.match(JSON.stringify(data),/Robotics Engineer/);assert.doesNotMatch(JSON.stringify(data),/Data Analyst/);
  const matches=data.offers||data.matches||[];assert.equal(matches.length,1,JSON.stringify(data));assert.match(matches[0].url,/\/1$/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
