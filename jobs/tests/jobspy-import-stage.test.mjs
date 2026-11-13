import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { importJobSpy,parseJobSpyCsv } from '../lib/hunt/jobspy-import.mjs';
import { diagnoseFit } from '../lib/hunt/fit-diagnostics.mjs';
import { paths } from '../lib/root.mjs';
const stamp='2026-11-09T12:00:00Z';
const fixture=new URL('./fixtures/jobspy-import/example.json',import.meta.url);
const example=readFileSync(fixture,'utf8');
const one={id:'1',title:'Engineer',company:'Example',site:'indeed',job_url:'https://example.com/jobs/1'};
const convert=(rows,options={})=>importJobSpy(JSON.stringify(rows),{observedAt:stamp,...options});
test('preserves per-site failures and raw evidence instead of claiming complete search',()=>{
 const r=importJobSpy(example,{observedAt:stamp});assert.equal(r.status,'partial');assert.equal(r.jobs.length,2);assert.equal(r.errors.glassdoor,'Synthetic timeout; demonstrates partial results');assert.equal(r.jobs[0].provenance.raw.currency,'usd');assert.equal(r.jobs[0].salary.currency,'USD');assert.equal(r.jobs[0].validation.liveness,'unchecked');
});
test('hourly pay stays separate from annual salary',()=>{
 const r=importJobSpy(example,{observedAt:stamp});assert.equal(r.jobs[1].salary,null);assert.equal(r.jobs[1].compensation.min,65);assert.ok(r.jobs[1].validation.issues.includes('nonannual_salary_not_converted'));
});
test('strict CSV accepts quotes commas multiline Unicode and BOM',()=>{
 const csv='\uFEFFtitle,company,job_url,description\r\n"Data, Engineer",Éxample,https://example.com/1,"SQL\n""Python"""\r\n';const r=importJobSpy(csv,{format:'csv',observedAt:stamp});assert.equal(r.jobs[0].title,'Data, Engineer');assert.equal(r.jobs[0].description,'SQL\n"Python"');
});
test('malformed CSV is rejected instead of silently shifting columns',()=>{
 for(const value of ['a,a\n1,2','a,b\n1','a,b\n"x,y','a,b\n"x"oops,y'])assert.throws(()=>parseJobSpyCsv(value));
});
test('JSONL exports accepted',()=>assert.equal(importJobSpy(JSON.stringify(one)+'\n',{format:'jsonl',observedAt:stamp}).jobs.length,1));
test('invalid URL and missing identity are reported with raw source rows',()=>{
 const r=convert([{...one,job_url:'javascript:alert(1)'},{...one,job_url:'https://user:pass@example.com/1'},{...one,company:''}]);assert.equal(r.counts.rejected,3);assert.equal(r.jobs.length,0);assert.equal(r.rejected[0].raw.job_url,'javascript:alert(1)');
});
test('exact normalized URLs dedup; same company distinct jobs remain',()=>{
 const r=convert([one,{...one,job_url:one.job_url+'?utm_source=test'},{...one,id:'2',job_url:'https://example.com/jobs/2'}]);assert.equal(r.jobs.length,2);assert.equal(r.duplicates.length,1);assert.equal(r.duplicates[0].firstIndex,0);
});
test('stable import IDs and hashes independent of observation timestamp',()=>{
 const a=convert([one]),b=convert([one],{observedAt:'2026-11-10T12:00:00Z'});assert.equal(a.jobs[0].importId,b.jobs[0].importId);assert.equal(a.inputSha256,b.inputSha256);assert.notEqual(a.observedAt,b.observedAt);
});
test('rejects size row timestamp and payload errors',()=>{
 assert.throws(()=>importJobSpy('x'.repeat(8_000_001),{observedAt:stamp}));assert.throws(()=>convert(Array(10001).fill(one)));assert.throws(()=>importJobSpy('[]'));assert.throws(()=>convert([],{observedAt:'yesterday'}));assert.throws(()=>convert([],{observedAt:'2026-11-09'}));assert.throws(()=>convert({rows:[]}));assert.throws(()=>convert({jobs:[],errors:'hidden'}));
});
test('reversed unknown currency and invalid dates are visible',()=>{
 const j=convert([{...one,min_amount:150,max_amount:100,currency:'?',interval:'yearly',date_posted:'2026-02-30'}]).jobs[0];assert.equal(j.salary,null);assert.equal(j.postedAt,undefined);assert.ok(j.validation.issues.includes('reversed_salary_range'));assert.ok(j.validation.issues.includes('unknown_salary_currency'));
});
test('preview does not create data and enqueue uses existing backlog plus evidence',()=>{
 const before=existsSync(paths().scanFound);
 const out=JSON.parse(execFileSync(process.execPath,['scripts/scan/import-jobspy.mjs','--input',fixture.pathname,'--observed-at',stamp],{encoding:'utf8'}));assert.equal(out.counts.accepted,2);assert.equal(existsSync(paths().scanFound),before);
 const result=JSON.parse(execFileSync(process.execPath,['scripts/scan/import-jobspy.mjs','--input',fixture.pathname,'--observed-at',stamp,'--enqueue'],{encoding:'utf8'}));assert.ok(existsSync(result.enqueued.evidence));assert.ok(readFileSync(paths().scanFound,'utf8').includes('eligibility/liveness unchecked'));assert.equal(existsSync(paths().jobs),false);
 JSON.parse(execFileSync(process.execPath,['scripts/scan/import-jobspy.mjs','--input',fixture.pathname,'--observed-at',stamp,'--enqueue'],{encoding:'utf8'}));assert.equal(readFileSync(paths().scanFound,'utf8').trim().split('\n').length,3);
});
test('fit diagnostic identifies literal coverage with exact approved source IDs',()=>{
 const result=diagnoseFit(JSON.parse(readFileSync(new URL('./fixtures/jobspy-import/fit-example.json',import.meta.url),'utf8')));assert.equal(result.requirements[0].status,'literal_coverage');assert.deepEqual(result.requirements[0].terms[0].evidence,['f1']);assert.equal(result.requirements[1].status,'not_evidenced');assert.equal(result.score,undefined);
});
test('fit diagnostic respects token boundaries and missing evidence is not disqualification',()=>{
 const r=diagnoseFit({requirements:[{id:'r1',text:'Go and SQL',terms:['Go','SQL']}],facts:[{id:'f',text:'Used Google and PostgreSQL',approved:true}]});assert.equal(r.requirements[0].status,'not_evidenced');assert.ok(r.limitations.some(x=>x.includes('not a confirmed lack')));
});
test('fit rejects unapproved facts duplicate IDs and malformed terms',()=>{
 assert.throws(()=>diagnoseFit({requirements:[],facts:[{id:'f',text:'x'}]}));assert.throws(()=>diagnoseFit({requirements:[{id:'r',text:'x',terms:[]}],facts:[]}));assert.throws(()=>diagnoseFit({requirements:[],facts:[{id:'f',text:'x',approved:true},{id:'f',text:'y',approved:true}]}));
});
