import{test}from'node:test';import assert from'node:assert/strict';
import lever,{leverDescription}from'../providers/lever.mjs';
import{htmlToText}from'../providers/_html-to-text.mjs';
import{buildVisaFilter}from'../scripts/scan/scan.mjs';
test('Lever provider retains requirement lists and late employment restrictions',async()=>{
 const payload={text:'Backend Engineer',hostedUrl:'https://jobs.lever.co/fixture/1',descriptionPlain:'Build backend APIs.',lists:[{text:'Required',content:'<ul><li>Active security clearance or eligibility.</li></ul>'}],additionalPlain:'No visa sponsorship now or in the future.'};
 const [job]=await lever.fetch({name:'Fixture',careers_url:'https://jobs.lever.co/fixture'},{fetchJson:async()=>[payload]});
 assert.match(job.description,/Active security clearance/);assert.match(job.description,/No visa sponsorship/);
 assert.equal(buildVisaFilter({enabled:true})(job.description),false);
 assert.equal(buildVisaFilter({enabled:true})(payload.descriptionPlain),true);
});
test('full Lever section conversion does not silently drop restrictions after 4000 characters',()=>{
 const content='<p>'+('Background '.repeat(500))+'</p><p>No visa sponsorship.</p>';
 const text=leverDescription({lists:[{text:'Requirements',content}],additional:'<p>Work onsite.</p>'});
 assert.match(text,/No visa sponsorship/);assert.match(text,/Work onsite/);assert.equal(htmlToText(content).length,4000);
 assert.equal(leverDescription({description:'<p>Fallback &amp; text</p>',lists:[null]}),'Fallback & text');
});
