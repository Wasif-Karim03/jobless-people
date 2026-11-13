import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkMachineSummary,parseMachineSummary} from '../lib/view/machine-summary.mjs';
import {job} from '../bin/job.mjs';
const report=(extra='',decision='Apply')=>'## Machine Summary\n\n```yaml\ncompany: Fixture\nrole: Robotics Engineer\nscore: 4\nfinal_decision: '+decision+'\n'+extra+'\n```\n';
test('Apply cannot contradict declared blockers or explicit incompatible sponsorship',()=>{
 for(const extra of ['hard_stops: ["Required credential confirmed absent"]','work_auth: no_sponsorship'])assert.match(checkMachineSummary(report(extra)).problems.join(' '),/Apply contradicts/);
 for(const decision of ['Skip','Research first'])assert.deepEqual(checkMachineSummary(report('hard_stops: ["Needs resolution"]',decision)).problems,[]);
});
test('malformed blockers are rejected while existing minimal reports remain valid',()=>{
 for(const extra of ['hard_stops: clearance','hard_stops: [false]','hard_stops: [""]'])assert.match(checkMachineSummary(report(extra)).problems.join(' '),/list of nonempty strings/);
 assert.deepEqual(checkMachineSummary(report()).problems,[]);
 assert.deepEqual(checkMachineSummary(report('hard_stops: []\nwork_auth: unstated','Research first')).problems,[]);
 assert.equal(parseMachineSummary(report()).interviewOdds,null);
});
test('job add refuses contradictory evaluation before taking a number or writing a report',async()=>{
 const scratch=mkdtempSync(join(tmpdir(),'eval-consistency-'));const root=join(scratch,'root'),file=join(scratch,'report.md');
 try{
  writeFileSync(file,report('hard_stops: ["Confirmed unmet mandatory credential"]'));
  const result=await job(['add','--url','https://fixture.example/jobs/1','--company','Fixture','--role','Robotics Engineer','--report',file],{root});
  assert.notEqual(result.code,0);assert.match(result.stderr,/Apply contradicts/);assert.equal(existsSync(join(root,'data')),false);
 }finally{rmSync(scratch,{recursive:true,force:true});}
});
