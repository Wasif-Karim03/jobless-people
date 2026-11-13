import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkMachineSummary,parseMachineSummary} from '../lib/view/machine-summary.mjs';
import {job} from '../bin/job.mjs';
import {readJob} from '../lib/store/job.mjs';
import {readMemory} from '../lib/store/memory.mjs';
const report=({company='Fixture',role='Robotics Engineer',score=4,decision='Consider',extra='',header=''}={})=>header+'\n## Machine Summary\n\n```yaml\n'+`company: ${JSON.stringify(company)}\nrole: ${JSON.stringify(role)}\nscore: ${score}\nfinal_decision: ${JSON.stringify(decision)}\n`+extra+'\n```\n';
function fixture(){const dir=mkdtempSync(join(tmpdir(),'eval-handoff-'));const root=join(dir,'root');let n=0;return{dir,root,put:text=>{const file=join(dir,++n+'.md');writeFileSync(file,text);return file;},close:()=>rmSync(dir,{recursive:true,force:true})};}
const add=(f,text,extra=[])=>job(['add','--url','https://fixture.example/jobs/1','--company','Fixture','--role','Robotics Engineer','--report',f.put(text),...extra],{root:f.root});
test('strict writes reject conditional decision prose, duplicate summaries and conflicting score headers; legacy reads stay lenient',()=>{
 assert.equal(parseMachineSummary(report({decision:'Apply after checking sponsorship'})).decision,'apply');
 for(const decision of ['Apply after checking sponsorship','Consideration','Skipple','constructor','__proto__'])assert.match(checkMachineSummary(report({decision})).problems.join(' '),/final_decision/);
 assert.match(checkMachineSummary(report()+report()).problems.join(' '),/multiple Machine Summary/);
 assert.match(checkMachineSummary(report({header:'**Score:** 4.5/5'})).problems.join(' '),/Score header/);
 assert.deepEqual(checkMachineSummary(report({header:'**Score:** 4.0/5'})).problems,[]);
});
test('new reports bind company and role before assigning a number; whitespace and case do not create false mismatches',async()=>{
 const f=fixture();try{
  for(const text of [report({company:'Other'}),report({role:'Other Engineer'})]){const r=await add(f,text);assert.notEqual(r.code,0);assert.match(r.stderr,/does not match this job/);}
  assert.equal(existsSync(join(f.root,'data/jobs/.counter')),false);
  assert.equal((await add(f,report({company:' FIXTURE ',role:'Robotics   Engineer'}))).code,0);
  assert.equal(readJob(f.root,1).num,1);
 }finally{f.close();}
});
test('report replacement validates and synchronizes score and decision read by downstream consumers',async()=>{
 const f=fixture();try{
  assert.equal((await add(f,report())).code,0);
  const next=report({score:2.6,decision:'Research first',extra:'unresolved_requirements: ["Confirm 3D tracking experience"]'});
  const r=await job(['file','1','report',f.put(next)],{root:f.root});assert.equal(r.code,0,r.stderr);
  const stored=readJob(f.root,1,{verify:true});assert.equal(stored.score,2.6);assert.equal(stored.decision,'research');
  const filed=readFileSync(join(f.root,'data/jobs/1/report.md'),'utf8');assert.equal(filed,next);
  assert.ok(parseMachineSummary(filed).softGaps.includes('Unverified requirement: Confirm 3D tracking experience'));
 }finally{f.close();}
});
test('rejected replacements and a valid dry-run leave report and metadata byte-for-byte unchanged',async()=>{
 const f=fixture();try{
  assert.equal((await add(f,report())).code,0);
  const files=['report.md','job.json'].map(x=>join(f.root,'data/jobs/1',x));const before=files.map(x=>readFileSync(x,'utf8'));
  for(const text of ['# No summary',report({company:'Other'}),report({role:'Other'}),report({decision:'Apply',extra:'unresolved_requirements: ["Sponsorship support"]'}),report({decision:'Apply',extra:'hard_stops: ["Scope conflict"]'})]){
   const r=await job(['file','1','report',f.put(text)],{root:f.root});assert.notEqual(r.code,0);assert.deepEqual(files.map(x=>readFileSync(x,'utf8')),before);
  }
  assert.equal((await job(['file','1','report',f.put(report({score:2,decision:'Skip'})),'--dry-run'],{root:f.root})).code,0);
  assert.deepEqual(files.map(x=>readFileSync(x,'utf8')),before);
 }finally{f.close();}
});
test('scored-low memory requires a matching Skip report with explicitly settled required evidence',async()=>{
 const f=fixture();try{
  const args=['forget','--url','https://fixture.example/jobs/1','--company','Fixture','--role','Robotics Engineer','--why','scored-low'];
  const refused=[[],['--report',f.put(report({decision:'Research first',extra:'unresolved_requirements: []'}))],['--report',f.put(report({decision:'Skip',extra:'unresolved_requirements: ["Unknown skill"]'}))],['--report',f.put(report({decision:'Skip'}))],['--report',f.put(report({company:'Other',decision:'Skip',extra:'unresolved_requirements: []'}))]];
  for(const extra of refused){const r=await job([...args,...extra],{root:f.root});assert.notEqual(r.code,0);assert.deepEqual(readMemory(f.root),[]);}
  const r=await job([...args,'--report',f.put(report({score:2,decision:'Skip',extra:'unresolved_requirements: []'}))],{root:f.root});assert.equal(r.code,0,r.stderr);assert.equal(readMemory(f.root)[0].outcome,'scored-low');
 }finally{f.close();}
});
test('unresolved required evidence cannot become Apply and malformed lists cannot be silently ignored',async()=>{
 const f=fixture();try{
  for(const extra of ['unresolved_requirements: ["Confirm eligibility"]','unresolved_requirements: unknown','unresolved_requirements: [false]']){
   assert.notEqual((await add(f,report({decision:'Apply',extra}))).code,0);
  }
  assert.notEqual((await add(f,report({decision:'Apply'}),['--decision','Apply after review'])).code,0);
  assert.equal(existsSync(join(f.root,'data/jobs/.counter')),false);
 }finally{f.close();}
});
