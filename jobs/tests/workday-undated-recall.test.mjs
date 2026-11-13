import{test}from'node:test';import assert from'node:assert/strict';
import workday,{pageIsPastWindow}from'../providers/workday.mjs';
const stale=Date.now()-80*86400000,cutoff=Date.now()-7*86400000;
test('mixed stale/undated pages do not early-stop when undated jobs are requested',()=>{
 assert.equal(pageIsPastWindow([{postedAt:stale},{}],cutoff,{includeUndated:true}),false);
 assert.equal(pageIsPastWindow([{postedAt:stale}],cutoff,{includeUndated:true}),true);
});
test('provider fetch reaches an undated next page instead of silently truncating recall',async()=>{
 const calls=[];const job=(id,postedOn)=>({title:'Robotics Engineer',externalPath:'/job/Place/'+id,locationsText:'United States',postedOn});
 const rows=Array.from({length:20},(_,i)=>job('old-'+i,'Posted 80 Days Ago'));rows[0]=job('unknown-0',undefined);
 const jobs=await workday.fetch({name:'Fixture',careers_url:'https://fixture.wd1.myworkdayjobs.com/Careers'},{sinceMs:cutoff,includeUndated:true,sleep:async()=>{},fetchJson:async(url,opts)=>{const offset=JSON.parse(opts.body).offset;calls.push(offset);return offset===0?{total:21,jobPostings:rows}:{total:21,jobPostings:[job('unknown-final',undefined)]};}});
 assert.deepEqual(calls,[0,20]);assert.equal(jobs.length,21);assert.ok(jobs.some(j=>j.url.endsWith('unknown-final')));assert.equal(jobs.providerCoverage.status,'complete');
});
