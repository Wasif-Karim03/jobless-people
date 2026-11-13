import{test}from'node:test';import assert from'node:assert/strict';
import{sourceOutcome,summarizeSources}from'../lib/scan/source-outcomes.mjs';
test('partial zero-row responses are not misreported as empty boards',()=>{
 const jobs=[];jobs.providerCoverage={status:'partial',reason:'fetch-error'};const row=sourceOutcome(jobs,{name:'Fixture',provider:'workday'});assert.equal(row.status,'partial');assert.equal(row.reason,'fetch-error');
 assert.equal(sourceOutcome([]).status,'empty');assert.equal(sourceOutcome([{postedAt:Date.now(),description:'job'}]).status,'fetched');
});
test('source summaries retain gaps and unknown evidence separately from failures',()=>{
 const jobs=[{}, {postedAt:Date.now(),description:'Build robots.'}];jobs.providerCapped=true;const row=sourceOutcome(jobs);assert.equal(row.status,'partial');assert.equal(row.unknownDates,1);assert.equal(row.missingDescriptions,1);
 const stats=summarizeSources([row,{status:'failed'},{status:'handoff'},{status:'fetched'}]);assert.equal(stats.coverageStatus,'partial');assert.equal(stats.failed,1);assert.equal(stats.handoff,1);assert.equal(stats.partial,1);
});

test('actual curated command records a partial zero-row board instead of reporting empty',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');const{tmpdir}=await import('node:os');const{join}=await import('node:path');const{spawnSync}=await import('node:child_process');const{pathToFileURL}=await import('node:url');const{ROOT}=await import('./helpers.mjs');
 const root=mkdtempSync(join(tmpdir(),'source-coverage-command-'));
 try{
  mkdirSync(join(root,'config'));writeFileSync(join(root,'config/portals.yml'),JSON.stringify({tracked_companies:[{name:'Fixture',provider:'workday',careers_url:'https://fixture.wd1.myworkdayjobs.com/Careers'}]}));
  const preload=join(root,'fixture.mjs');writeFileSync(preload,`import p from ${JSON.stringify(pathToFileURL(join(ROOT,'providers/workday.mjs')).href)};p.fetch=async()=>{const rows=[];rows.providerCoverage={status:'partial',reason:'fetch-error'};return rows;};`);
  const r=spawnSync(process.execPath,['--import',preload,join(ROOT,'scripts/scan/scan.mjs'),'--quiet'],{encoding:'utf8',env:{...process.env,JOB_SEARCH_ROOT:root},timeout:30000});assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(readFileSync(join(root,'data/scan/sources.latest.json'),'utf8'));assert.equal(report.summary.partial,1);assert.equal(report.summary.empty,0);assert.match(report.policyHash,/^[0-9a-f]{64}$/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
