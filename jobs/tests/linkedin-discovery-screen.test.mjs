import{test}from'node:test';import assert from'node:assert/strict';
import{screenEnrichedOffers,profileDefaults}from'../scripts/scan/linkedin-guest-scan.mjs';
test('LinkedIn descriptions are rechecked for configured content and sponsorship exclusions',()=>{
 const config={title_filter:{positive:['Software Engineer']},content_filter:{negative:['unrelated-domain']},visa_filter:{enabled:true,negative:['cannot sponsor'],require_mention:false}};
 const result=screenEnrichedOffers([{title:'Software Engineer',description:'We cannot sponsor now or later.'},{title:'Software Engineer',description:'unrelated-domain'},{title:'Software Engineer',description:'Build APIs.'},{title:'Software Engineer'}],config,'United States');
 assert.equal(result.offers.length,2);assert.equal(result.filteredVisa,1);assert.equal(result.filteredContent,1);assert.equal(result.offers[1].description,undefined);
});
test('national first location is explicit and profile aliases are retained',()=>{
 const p=profileDefaults({scan:{queries:['Perception Engineer','Computer Vision Engineer'],locations:['United States','New York City']}});
 assert.deepEqual(p.keywords||p.queries,['Perception Engineer','Computer Vision Engineer']);assert.equal(p.location,'United States');
});
