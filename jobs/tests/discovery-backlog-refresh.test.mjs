import{test}from'node:test';import assert from'node:assert/strict';import{mkdtempSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';
import{appendToFound,readFound}from'../scripts/scan/scan.mjs';
test('repeat observations refresh metadata, retain first-found and preserve uncertain checks accurately',async()=>{
 const root=mkdtempSync(join(tmpdir(),'found-refresh-'));const foundPath=join(root,'data/scan/found.tsv');
 try{
  const base={url:'https://example.com/jobs/1',company:'Fixture',title:'Robotics Engineer',location:'Unknown',source:'feed'};
  await appendToFound([base],{root,foundPath,today:'2026-01-01'});
  await appendToFound([{...base,location:'San Francisco, CA',source:'employer',liveness:'uncertain',checkedAt:'2026-01-03T00:00:00Z',livenessReason:'HTTP 429'}],{root,foundPath,today:'2026-01-03'});
  let rows=readFound(foundPath);assert.equal(rows.length,1);assert.equal(rows[0].found,'2026-01-01');assert.equal(rows[0].last_seen,'2026-01-03');assert.equal(rows[0].location,'San Francisco, CA');assert.equal(rows[0].liveness,'uncertain');assert.match(rows[0].source,/feed.*employer/);
  await appendToFound([{...base,location:'-'}],{root,foundPath,today:'2026-01-04'});rows=readFound(foundPath);assert.equal(rows[0].liveness,'uncertain');assert.equal(rows[0].location,'San Francisco, CA');assert.equal(rows[0].checked_at,'2026-01-03T00:00:00Z');
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('explicit expired exclusions prune prior backlog rows without adding application records',async()=>{
 const root=mkdtempSync(join(tmpdir(),'found-expired-'));const foundPath=join(root,'data/scan/found.tsv');
 try{await appendToFound([{url:'https://example.com/jobs/1',title:'Engineer'}],{root,foundPath});await appendToFound([],{root,foundPath,excludeUrls:['https://example.com/jobs/1?utm_source=test']});assert.equal(readFound(foundPath).length,0);}finally{rmSync(root,{recursive:true,force:true});}
});
