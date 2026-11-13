import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRoot, prepared, Q } from './fixtures/jobs-env.mjs';
import { doAct, hashOf } from '../lib/jobs/acts.mjs';
import { readGrant, readJob, updateJob, grantMac } from '../lib/jobs/store.mjs';
import { writeGrantFile } from '../lib/store/write.mjs';
import { bumpEpoch } from '../lib/store/stamp.mjs';
import { validateDocument } from '../lib/cv/document-validation.mjs';
import { resolveJob } from '../lib/apply/jobs.mjs';
import { validateSendGrant } from '../lib/apply/send-authorization.mjs';
const KEY = '9'.repeat(64);
function fixture(fn) { const root = makeRoot(); try { prepared(root, 7, [Q.first, Q.salary]); return fn(root); } finally { rmSync(root, { recursive: true, force: true }); } }
const send = (root, sheet = hashOf(7, root)) => doAct('send', { nums: [7], sheet }, { root, key: KEY });
const check = root => validateSendGrant(readGrant(7, root), readJob(7, root), resolveJob('7', { root }), { root });
test('signed Send verifies without worker secret and retains existing Mac HMAC', () => fixture(root => {
  assert.equal(send(root).ok, true); const grant = readGrant(7, root);
  assert.equal(grant.mac, grantMac(KEY, 7, grant.sheet)); assert.equal(grant.version, 1);
  assert.equal(check(root).ok, true); assert.equal(grant.artifacts.resume.bytes, 1);
}));
test('same-path PDF replacement invalidates phone review and existing Send', () => fixture(root => {
  const hash = hashOf(7, root); assert.equal(send(root, hash).ok, true);
  writeFileSync(join(root, 'data/jobs/7/resume.pdf'), 'changed bytes');
  assert.notEqual(hashOf(7, root), hash); assert.equal(check(root).ok, false);
  assert.match(check(root).why, /documents changed/); assert.equal(send(root, hash).ok, false);
}));
test('cover letter addition and replacement participate in reviewed hash', () => fixture(root => {
  const before = hashOf(7, root); writeFileSync(join(root, 'data/jobs/7/letter.pdf'), 'letter one');
  assert.notEqual(hashOf(7, root), before); assert.equal(send(root).ok, true);
  writeFileSync(join(root, 'data/jobs/7/letter.pdf'), 'letter two'); assert.equal(check(root).ok, false);
}));
test('tampered answers, timestamp, artifact digest, signature and job ID fail verification', () => fixture(root => {
  assert.equal(send(root).ok, true); const original = readGrant(7, root);
  for (const change of [g => {g.answers[0][1]='Mallory';},g=>{g.at=new Date(0).toISOString();},g=>{g.artifacts.resume.sha256='0'.repeat(64);},g=>{g.signature=Buffer.alloc(64).toString('base64');},g=>{g.num=8;},g=>{g.mac='0'.repeat(64);}]) {
    const g=structuredClone(original);change(g);writeGrantFile(root,7,g);assert.equal(check(root).ok,false);
  }
}));
test('legacy unsigned grant requires a new owner review', () => fixture(root => {
  writeGrantFile(root,7,{num:7,sheet:hashOf(7,root),answers:[],at:new Date().toISOString()});
  assert.equal(check(root).ok,false);assert.match(check(root).why,/new review/);
}));
test('rapid Confirm-Send works; subsequent answer changes fail preflight', () => fixture(root => {
  const prior=hashOf(7,root);
  assert.equal(doAct('confirm',{nums:[7],sheet:prior,typed:[{label:'Salary expectations',value:'100,000 CAD'}]},{root,key:KEY}).ok,true);
  assert.equal(send(root,prior).ok,true);assert.equal(check(root).ok,true);
  updateJob(7,(m,run)=>{run.lastFill.filled[0].value='Another name';},root);assert.equal(check(root).ok,false);
}));
test('pending submit cannot be blindly resubmitted', () => fixture(root => {
  assert.equal(send(root).ok,true);updateJob(7,(m,run)=>{run.pendingSubmit={at:new Date().toISOString(),state:'unknown'};},root);
  assert.equal(check(root).ok,false);assert.match(check(root).why,/reconcile/);
}));
test('attachment symlink escaping the job fails closed', () => fixture(root => {
  const resume=join(root,'data/jobs/7/resume.pdf');rmSync(resume);const outside=join(root,'outside.pdf');writeFileSync(outside,'outside');symlinkSync(outside,resume);
  const result=send(root);assert.equal(result.ok,false);assert.match(result.why,/outside/);assert.equal(check(root).ok,false);
}));
test('form grant CLI refuses substituted documents without Chrome', () => fixture(root => {
  assert.equal(send(root).ok,true);
  const script=fileURLToPath(new URL('../scripts/apply/form.mjs',import.meta.url));
  const call=()=>spawnSync(process.execPath,[script,'grant','7'],{env:{...process.env,JOB_SEARCH_ROOT:root},encoding:'utf8'});
  assert.equal(call().status,0);writeFileSync(join(root,'data/jobs/7/resume.pdf'),'changed');const result=call();assert.equal(result.status,2,result.stderr+result.stdout);assert.match(result.stdout,/documents changed/);
}));

test('present invalid validation manifests fail preflight; legacy missing manifests are explicit unchecked', () => fixture(root => {
  assert.equal(send(root).ok,true);assert.ok(check(root).unchecked.includes('resume-validation-manifest'));
  writeFileSync(join(root,'data/jobs/7/resume.validation.json'),JSON.stringify({version:1,kind:'resume',ok:true}));
  assert.equal(check(root).ok,false);assert.match(check(root).why,/validation record/);
}));

test('a correctly signed grant cannot be replayed after store epoch reset', () => fixture(root => {
  assert.equal(send(root).ok,true); bumpEpoch(root); assert.equal(check(root).ok,false);assert.match(check(root).why,/older job store/);
}));

test('strict policy refuses attached PDF without a passed manifest and invalid policy fails closed', () => fixture(root => {
  assert.equal(send(root).ok,true);
  const policy=join(root,'config/document-policy.json');writeFileSync(policy,JSON.stringify({requireValidatedPdf:true}));
  assert.equal(check(root).ok,false);assert.match(check(root).why,/needs a passed/);
  writeFileSync(policy,'{broken');assert.equal(check(root).ok,false);assert.match(check(root).why,/policy is invalid/);
}));
test('strict policy accepts an exact validated artifact and rejects later candidate-evidence changes', () => fixture(root => {
  const text='Experience Education Skills. Built reporting tools for the operations team.';
  writeFileSync(join(root,'cv.md'),text);writeFileSync(join(root,'config/cv-facts.json'),'{}');
  writeFileSync(join(root,'config/document-policy.json'),JSON.stringify({requireValidatedPdf:true}));
  const source=join(root,'data/jobs/7/resume.tex'),pdf=join(root,'data/jobs/7/resume.pdf');
  writeFileSync(source,text);writeFileSync(pdf,'%PDF-1.7 synthetic fixture');
  const manifest=validateDocument({root,source,pdf,extract:()=>({text,engine:'synthetic-fixture'})});
  assert.equal(manifest.ok,true);writeFileSync(join(root,'data/jobs/7/resume.validation.json'),JSON.stringify(manifest));
  assert.equal(send(root).ok,true);assert.equal(check(root).ok,true);
  writeFileSync(join(root,'cv.md'),text+' Changed approved evidence.');assert.equal(check(root).ok,false);assert.match(check(root).why,/validation record/);
}));
