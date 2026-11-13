import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {workflowPolicy,applicationAutomationAllowed} from '../lib/shared/workflow-policy.mjs';
import {doAct} from '../lib/jobs/acts.mjs';
import {validateSendGrant} from '../lib/apply/send-authorization.mjs';
import {preflight} from '../scripts/pipeline/preflight.mjs';
const rootOfTest=()=>{const root=mkdtempSync(join(tmpdir(),'packet-mode-'));mkdirSync(join(root,'config'));return root};
const set=(root,text)=>writeFileSync(join(root,'config/workflow-policy.json'),text);
test('explicit packet policy blocks external actions before job/store/grant mutation',()=>{
 const root=rootOfTest();try{set(root,'{"mode":"packets_only"}');
 for(const kind of ['prepare','confirm','send','send-back','fix','fixed','allow','did','answered','retry','fix-them','looks-sent']){
  const out=doAct(kind,{nums:[1]},{root,key:'owner-test-key'});assert.equal(out.ok,false,kind);assert.match(out.why,/Packets-only/);
 }
 assert.equal(existsSync(join(root,'data')),false);
 const grant=validateSendGrant({version:1},{},{num:1},{root});assert.equal(grant.ok,false);assert.match(grant.why,/Packets-only/);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('missing, malformed and unknown policy all fail closed; only an explicit applications file allows automation',()=>{
 const root=rootOfTest();try{assert.equal(applicationAutomationAllowed(root),false,'a missing policy is packets-only');assert.equal(workflowPolicy(root).mode,'packets_only');
  const out=doAct('prepare',{nums:[1]},{root,key:'owner-test-key'});assert.equal(out.ok,false);assert.match(out.why,/Packets-only/);
  for(const kind of ['find-people','found-person']){const people=doAct(kind,{nums:[1]},{root});assert.equal(people.ok,false,kind);assert.match(people.why,/Packets-only/)}
  const view=spawnSync(process.execPath,[new URL('../scripts/apply/view.mjs',import.meta.url).pathname],{encoding:'utf8',timeout:10000,env:{...process.env,JOB_SEARCH_ROOT:root}});assert.equal(view.status,2,view.stderr);assert.match(view.stderr,/Packets-only/);assert.equal(existsSync(join(root,'data')),false);
 for(const text of ['{','null','[]','{"mode":"unknown"}','{}']){set(root,text);assert.equal(workflowPolicy(root).valid,false);assert.equal(applicationAutomationAllowed(root),false)}
 set(root,'{"mode":"applications"}');assert.equal(applicationAutomationAllowed(root),true);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('apply and credential CLIs refuse packet mode before resolving jobs or opening browser/keychain',()=>{
 const root=rootOfTest();try{set(root,'{"mode":"packets_only"}');
 for(const [file,args]of [['form.mjs',['begin','1']],['form.mjs',['fill','1','[]']],['form.mjs',['page','1']],['form.mjs',['press','1','f1']],['form.mjs',['replay','1']],['form.mjs',['grant','1']],['account.mjs',['--set']],['account.mjs',['password','1']],['account.mjs',['mail','1']]]){
  const r=spawnSync(process.execPath,[new URL('../scripts/apply/'+file,import.meta.url).pathname,...args],{encoding:'utf8',env:{...process.env,JOB_SEARCH_ROOT:root}});assert.equal(r.status,2,JSON.stringify({file,args,out:r.stdout,err:r.stderr}));assert.match(r.stdout+r.stderr,/Packets-only/);assert.equal(existsSync(join(root,'data')),false);
 }
 const r=spawnSync(process.execPath,['--input-type=module','-e',`import {ensureBrowser} from ${JSON.stringify(new URL('../lib/apply/browser.mjs',import.meta.url).href)}; await ensureBrowser();`],{encoding:'utf8',env:{...process.env,JOB_SEARCH_ROOT:root,APPLY_CHROME_BIN:'/missing-browser'}});assert.notEqual(r.status,0);assert.match(r.stderr,/Packets-only/);assert.doesNotMatch(r.stderr,/Chrome not found/);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('packet preflight excludes companion and model CLI from required local-document dependencies',()=>{
 const root=rootOfTest();try{set(root,'{"mode":"packets_only"}');writeFileSync(join(root,'config/document-policy.json'),'{"requireValidatedPdf":true}');
 const r=preflight({root,companionHome:join(root,'absent'),available:()=>false});
 assert.equal(r.workflowMode,'packets_only');assert.equal(r.stages.find(x=>x.name==='claude-cli').status,'not-required');assert.equal(r.stages.find(x=>x.name==='companion-configuration').status,'not-required');assert.equal(r.stages.find(x=>x.name==='resume-compiler').status,'blocked');assert.equal(r.readyForLocalPreparation,false);
 mkdirSync(join(root,'modes'));writeFileSync(join(root,'modes/_profile.md'),'## Writing Style\nPlain\n## Your Letters\nNone');writeFileSync(join(root,'cv.md'),'# Fictional candidate');writeFileSync(join(root,'config/cv-facts.json'),'{}');writeFileSync(join(root,'config/profile.yml'),JSON.stringify({candidate:{full_name:'Fictional Candidate',email:'candidate@example.test'},location:{country:'United States',timezone:'UTC',authorized_in:['United States'],needs_sponsorship:false},target_roles:{primary:['Software Engineer']},tracker:{min_score:3}}));
 const local=preflight({root,companionHome:join(root,'absent'),available:command=>command!=='claude',rendererAvailable:()=>true});assert.equal(local.readyForLocalPreparation,true,'Missing companion/model CLI does not prevent local document preparation');
 set(root,'{');const invalid=preflight({root,available:()=>true});assert.equal(invalid.stages.find(x=>x.name==='workflow-policy').status,'blocked');assert.equal(invalid.readyForLocalPreparation,false);
 }finally{rmSync(root,{recursive:true,force:true})}
});

test('a dangling configured policy is invalid and cannot reopen legacy automation',()=>{
 const root=rootOfTest();try{
  symlinkSync(join(root,'missing-policy.json'),join(root,'config/workflow-policy.json'));
  assert.equal(workflowPolicy(root).configured,true);assert.equal(workflowPolicy(root).valid,false);
  assert.equal(applicationAutomationAllowed(root),false);
  const result=doAct('prepare',{nums:[1]},{root});assert.equal(result.ok,false);assert.match(result.why,/Packets-only/);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('preflight blocks local preparation when the actual letter renderer is unavailable',()=>{
 const root=rootOfTest();try{set(root,'{"mode":"packets_only"}');
  const result=preflight({root,available:()=>true,rendererAvailable:()=>false});
  assert.equal(result.stages.find(s=>s.name==='letter-renderer').status,'blocked');assert.equal(result.readyForLocalPreparation,false);
  const failure=preflight({root,available:()=>true,rendererAvailable:()=>{throw Error('unusable')}});
  assert.equal(failure.stages.find(s=>s.name==='letter-renderer').status,'blocked');
 }finally{rmSync(root,{recursive:true,force:true})}
});

test('preflight does not accept invalid document page limits that validation would reject',()=>{
 const root=rootOfTest();try{set(root,'{"mode":"packets_only"}');
  for(const [key,value]of [['maxResumePages',0],['maxLetterPages',-1],['maxLetterPages','1']]){
   writeFileSync(join(root,'config/document-policy.json'),JSON.stringify({requireValidatedPdf:true,[key]:value}));
   const result=preflight({root,available:()=>true,rendererAvailable:()=>true});
   assert.equal(result.stages.find(s=>s.name==='document-policy').status,'blocked');assert.equal(result.readyForLocalPreparation,false);
  }
 }finally{rmSync(root,{recursive:true,force:true})}
});
