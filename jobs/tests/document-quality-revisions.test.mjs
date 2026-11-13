import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.mjs';
import { verifyRevision, applyVerifiedRevisions } from '../lib/cv/verified-revisions.mjs';
import { reviewWriting } from '../lib/cv/writing-review.mjs';
import { validateStoryBank, selectApprovedStories } from '../lib/cv/story-bank.mjs';
test('revision rejects invented and dropped numbers, including units and Unicode digits',()=>{
 for(const [before,after] of [['Saved 20 hours using SQL.','Saved 20 hours using SQL and increased revenue 90%.'],['Saved 20 hours using SQL.','Improved reporting using SQL.'],['Saved 20 hours.','Saved 20% of time.'],['Supported 20 users.','Supported 20 engineers.'],['Saved ２０ hours.','Saved ２１ hours.']])assert.equal(verifyRevision(before,after).verdict,'block',`${before} -> ${after}`);
});
test('revision rejects ownership, negation and certainty changes',()=>{
 for(const [before,after] of [['I supported the SQL migration.','I led the SQL migration.'],['I supported the migration.','I own the migration.'],['I did not lead the SQL migration.','I did lead the SQL migration.'],['Saved approximately 20 hours.','Saved 20 hours.']])assert.equal(verifyRevision(before,after).verdict,'block');
});
test('plain wording change and grouped-number formatting preserve facts',()=>{assert.equal(verifyRevision('Built reporting for 1,000 users.','Created reporting for 1000 users.').verdict,'pass');});
test('known skills are protected with token boundaries',()=>{
 assert.equal(verifyRevision('Built a tool using SQL.','Built a tool using Python.',{knownTerms:['SQL','Python']}).verdict,'block');
 assert.equal(verifyRevision('Used C++ for simulation.','Used C++ for modeling.',{knownTerms:['C++']}).verdict,'pass');
});
test('revision hashes bind exact original and proposed bytes',()=>{
 const a=verifyRevision('Built a tool.','Created a tool.'), b=verifyRevision('Built a tool.','Created a tool. ');assert.equal(a.beforeSha256,b.beforeSha256);assert.notEqual(a.afterSha256,b.afterSha256);
});
test('batch revision is all-or-nothing and rejects ambiguous originals',()=>{
 const original='Built reporting. Saved 20 hours.';
 const rejected=applyVerifiedRevisions(original,[{before:'Built reporting.',after:'Created reporting.'},{before:'Saved 20 hours.',after:'Saved 90 hours.'}]);
 assert.equal(rejected.document,original);assert.equal(rejected.verdict,'block');
 assert.equal(applyVerifiedRevisions('Built a tool. Built a tool.',[{before:'Built a tool.',after:'Created a tool.'}]).verdict,'block');
 assert.equal(applyVerifiedRevisions(original,[{before:'Built reporting.',after:'Created reporting.'}]).document,'Created reporting. Saved 20 hours.');
});
test('style findings locate phrases and respect genre and exceptions',()=>{
 const text="Notes\nI've leveraged SQL — effectively.";const resume=reviewWriting(text), letter=reviewWriting(text,{genre:'letter'});
 const verb=resume.findings.find(x=>x.rule==='vague-verb');assert.equal(verb.line,2);assert.equal(text.slice(verb.index,verb.index+verb.length),'leveraged');
 assert(resume.findings.some(x=>x.rule==='resume-contraction'));assert(!letter.findings.some(x=>x.rule==='resume-contraction'));
 assert(!reviewWriting(text,{ignoredRules:['em-dash']}).findings.some(x=>x.rule==='em-dash'));
});
test('style preserves legitimate date dashes and passive voice',()=>{
 assert.deepEqual(reviewWriting('2020–2024\nThe tool was built for a team.').findings,[]);assert.equal(reviewWriting('- Built a tool.\n- Built reporting.').findings[0].rule,'repeated-bullet-opening');
});
const story={id:'reporting',text:'Built reporting for a team.',tags:['analytics'],sourceIds:['cv:reporting'],approval:{by:'owner',at:'2026-11-09T12:00:00Z'}};
test('story bank requires explicit approval, unique IDs and candidate source references',()=>{
 const bank={version:1,stories:[story]};assert.equal(validateStoryBank(bank).valid,true);
 for(const invalid of [{...story,sourceIds:[]},{...story,approval:{by:'model',at:'2026-11-09'}},{...story,id:''}])assert.equal(validateStoryBank({version:1,stories:[invalid]}).valid,false);
 assert.equal(validateStoryBank({version:1,stories:[story,story]}).valid,false);
 const selected=selectApprovedStories(bank,['reporting']);selected[0].text='changed';assert.equal(bank.stories[0].text,story.text);assert.throws(()=>selectApprovedStories(bank,['unknown']),/Unknown story/);
});
test('CLI reports a blocked rewrite with nonzero exit',()=>{
 const dir=mkdtempSync(join(tmpdir(),'writing-review-'));try{const before=join(dir,'before.txt'),after=join(dir,'after.txt');writeFileSync(before,'I supported the migration.');writeFileSync(after,'I led the migration.');
 const run=spawnSync(process.execPath,[join(ROOT,'scripts/cv/review-writing.mjs'),'revision',before,after],{encoding:'utf8'});assert.equal(run.status,1,run.stderr);assert.equal(JSON.parse(run.stdout).verdict,'block');}finally{rmSync(dir,{recursive:true,force:true});}
});

test('revision blocks negation relocation and swapped ownership with unchanged token counts',()=>{
 assert.equal(verifyRevision('I did not lead the rollout but supported reporting.','I did lead the rollout but not supported reporting.').verdict,'block');
 assert.equal(verifyRevision('I supported deployment while my manager led planning.','I led deployment while my manager supported planning.').verdict,'block');
});
test('revision protects currency and common tools without configured terms',()=>{
 assert.equal(verifyRevision('Saved USD 20 on hosting.','Saved EUR 20 on hosting.').verdict,'block');
 assert.equal(verifyRevision('Built Python APIs.','Built Rust APIs.').verdict,'block');
});
test('tool positioning changes retain the same named tool',()=>{
 assert.equal(verifyRevision('Built a reporting service using SQL.','Built a SQL reporting service.').verdict,'pass');
});

test('revision blocks compact currency and numeric/date reassociation',()=>{
 assert.equal(verifyRevision('Saved USD20 on hosting.','Saved USD90 on hosting.').verdict,'block');
 assert.equal(verifyRevision('Employment 2020–2024.','Employment 2024–2020.').verdict,'block');
});
