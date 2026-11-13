import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {recordStage} from '../lib/shared/stage-record.mjs';
import {validateDocument,verifyDocumentManifest} from '../lib/cv/document-validation.mjs';
const invoke=(root,stage,input)=>spawnSync(process.execPath,['scripts/pipeline/run-stage.mjs',stage,'--input',input],{env:{...process.env,JOB_SEARCH_ROOT:root},encoding:'utf8'});
test('independent: partial source import remains partial in ledger and CLI',async()=>{
 const root=mkdtempSync(join(tmpdir(),'stage-partial-review-'));
 try {
  const record=await recordStage({root,name:'jobspy-import',inputs:{},operation:()=>({status:'partial',jobs:[],errors:{indeed:'synthetic timeout'}})});
  assert.equal(record.stage.status,'partial');
  const source=join(root,'source.json'),input=join(root,'input.json');
  writeFileSync(source,JSON.stringify({jobs:[],errors:{indeed:'synthetic timeout'}}));
  writeFileSync(input,JSON.stringify({path:source,options:{observedAt:'2026-11-09T12:00:00Z'}}));
  const result=invoke(root,'jobspy-import',input);assert.notEqual(result.status,0);assert.equal(JSON.parse(result.stdout).stage.status,'partial');
 } finally {rmSync(root,{recursive:true,force:true});}
});
test('independent: blocked validation and missing evidence are never passed',async()=>{
 const root=mkdtempSync(join(tmpdir(),'stage-blocked-review-'));
 try {
  const blocked=await recordStage({root,name:'document-validation',inputs:{},operation:()=>({ok:false,facts:{verdict:'block'}})});
  assert.equal(blocked.stage.status,'blocked');
  const input=join(root,'input.json');writeFileSync(input,JSON.stringify({source:'source.tex',pdf:'final.pdf',kind:'resume'}));
  const result=invoke(root,'document-validation',input);assert.notEqual(result.status,0);
  const dir=join(root,'data/work/pipeline'),records=readdirSync(dir).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8')));
  assert.equal(records.filter(r=>r.status==='failed').length,1);assert.equal(records.filter(r=>r.status==='passed').length,0);
 } finally {rmSync(root,{recursive:true,force:true});}
});

test('independent: manifest needs a finite numeric coverage result',()=>{
 const root=mkdtempSync(join(tmpdir(),'manifest-shape-review-'));
 try {
  const text='Built reporting tools using SQL and saved 20 hours for the team.';
  mkdirSync(join(root,'config'));writeFileSync(join(root,'cv.md'),text);writeFileSync(join(root,'config/cv-facts.json'),'{}');
  const source=join(root,'letter.html'),pdf=join(root,'letter.pdf');writeFileSync(source,'<p>'+text+'</p>');writeFileSync(pdf,'%PDF-synthetic');
  const manifest=validateDocument({root,source,pdf,kind:'letter',extract:()=>({text,engine:'synthetic'})});assert.equal(manifest.ok,true);
  for(const coverage of [undefined,NaN,Infinity,'1',-1,1.1]) {
   const changed=structuredClone(manifest);changed.pdf.coverage=coverage;
   assert.throws(()=>verifyDocumentManifest(changed,{root}),/incomplete|coverage|blocked/);
  }
 } finally {rmSync(root,{recursive:true,force:true});}
});
