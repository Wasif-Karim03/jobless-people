import{test}from'node:test';import assert from'node:assert/strict';import{mkdtempSync,mkdirSync,writeFileSync,rmSync}from'node:fs';import{join}from'node:path';import{tmpdir}from'node:os';
import{stripMarkup,metricClaims,verifyFacts}from'../scripts/cv/verify-cv-facts.mjs';import{comparePdfText}from'../lib/cv/document-validation.mjs';
test('HTML apostrophe and punctuation references project to the actual PDF text',()=>{
 const html='<!doctype html><html><head><title>999 users</title><style>p{font-size:10pt}</style></head><body><p>I&#x27;m applying for the engineer role. I checked the team&#39;s code &amp; tests.</p></body></html>';
 assert.ok(stripMarkup(html).includes("I'm applying for the engineer role. I checked the team's code & tests."));
 assert.equal(comparePdfText(html,"I'm applying for the engineer role. I checked the team's code & tests.").ok,true);
 assert.ok(!stripMarkup(html).includes('x27'));assert.deepEqual([...metricClaims(html)],[]);
});
test('encoded numbers remain visible claims and unsupported inflation still blocks',()=>{
 assert.deepEqual([...metricClaims('<p>Supported &#49;&#50; users.</p>')],['12 users']);
 assert.deepEqual([...metricClaims('<p>Supported &#x661;&#x662;&nbsp;users.</p>')],['12 users']);
 assert.deepEqual([...metricClaims('<p>Saved &#128;25 for the team.</p>')],['€25']);
 const root=mkdtempSync(join(tmpdir(),'html-facts-'));try{mkdirSync(join(root,'config'));writeFileSync(join(root,'cv.md'),'Supported 12 users.');writeFileSync(join(root,'config/cv-facts.json'),'{}');const opts={cwd:root,sourcePaths:['cv.md'],configPath:'config/cv-facts.json'};
 assert.equal(verifyFacts('<p>Supported &#49;&#50; users.</p>',opts).verdict,'pass');const bad=verifyFacts('<p>Supported &#49;&#51; users.</p>',opts);assert.equal(bad.verdict,'block');assert.deepEqual(bad.invented,['13 users']);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('HTML head, doctype, comments, style and script metadata cannot manufacture body facts',()=>{
 const html='<!DOCTYPE html><html><head><title>800 users</title><meta name="x" content="500 users"></head><body><!-- 400 users --><style>/*300 users*/</style><script>const example="200 users"</script><p>Built a test package.</p></body></html>';
 assert.deepEqual([...metricClaims(html)],[]);assert.ok(!stripMarkup(html).includes('DOCTYPE'));assert.ok(!stripMarkup(html).includes('users'));
});
test('single decoding preserves escaped literal tags and does not recursively decode entities',()=>{
 assert.equal(stripMarkup('<p>&lt;b&gt;literal&lt;/b&gt; &amp;#49; &amp;lt;body&amp;gt;</p>'),'. <b>literal</b> &#49; &lt;body&gt;.');
 assert.equal(comparePdfText('<p>&lt;tool&gt; &amp;#49; literal text is shown here</p>','<tool> &#49; literal text is shown here').ok,true);
 assert.deepEqual([...metricClaims('<p>&lt;head&gt;100 users&lt;/head&gt;</p>')],['100 users']);
 assert.equal(stripMarkup('<p>&constructor; &toString;</p>'),'. &constructor; &toString;.');
 assert.equal(stripMarkup('<p>&quot;Quoted&quot; &apos;word&apos; &unknown;</p>'),'. "Quoted" \'word\' &unknown;.');
});
test('bare comparison math and TeX comments retain their original distinctions',()=>{
 assert.equal(stripMarkup('p<0.001 and latency <30 min; accuracy >90%'),'p<0.001 and latency <30 min; accuracy >90%');
 assert.deepEqual([...metricClaims('\\documentclass{article}\n% 900 users\n\\begin{document}Saved 20\\% of time.\\end{document}')],['20%']);
 assert.ok(stripMarkup('HTML prose improved 20% of responses.').includes('20%'));
});
