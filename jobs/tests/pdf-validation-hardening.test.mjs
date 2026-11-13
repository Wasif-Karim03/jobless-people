import{test}from'node:test';import assert from'node:assert/strict';import{mkdtempSync,mkdirSync,writeFileSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';
import{comparePdfText,validateDocument,verifyDocumentManifest,extractPdf}from'../lib/cv/document-validation.mjs';
const text='Built reporting tools using SQL and saved 20 hours for the team.';
function fixture(){const root=mkdtempSync(join(tmpdir(),'pdf-hardening-'));mkdirSync(join(root,'config'));writeFileSync(join(root,'cv.md'),text);writeFileSync(join(root,'config/cv-facts.json'),'{}');const policy=join(root,'config/document-policy.json');writeFileSync(policy,'{"requireValidatedPdf":true,"maxResumePages":1}');const source=join(root,'resume.html'),pdf=join(root,'resume.pdf');writeFileSync(source,'<p>'+text+'</p>');writeFileSync(pdf,'%PDF-synthetic');return{root,policy,source,pdf,make:(pages=1)=>validateDocument({root,source,pdf,extract:()=>({text,pages,engine:'synthetic-fixture'})}),close:()=>rmSync(root,{recursive:true,force:true})};}
test('same allowed numbers reassigned to different accomplishments fail the PDF round trip',()=>{
 const r=comparePdfText('Built a 500-example benchmark and a 50-example regression suite.','Built a 50-example benchmark and a 500-example regression suite.');assert.equal(r.coverage,1);assert.equal(r.ok,false);assert.ok(r.changedNumberContexts.length);
});
test('negation loss cannot hide inside a greater-than-95-percent word coverage result',()=>{
 const s='Implemented Java schema compatibility checks and retry backoff with unit tests, verified in staging with peer review and automated regression checks but not production deployment.';
 const r=comparePdfText(s,s.replace('not ',''));assert.ok(r.coverage>=.95);assert.equal(r.ok,false);assert.deepEqual(r.missingProtected,['not']);
 assert.equal(comparePdfText(s,s.replace('staging ', '')).ok,false);
});
test('appended text and dropped repetitions cannot hide behind a set of distinct source terms',()=>{
 assert.equal(comparePdfText(text,text+' Expert in Kubernetes and Kafka.').ok,false);
 assert.equal(comparePdfText(text,text+' Go').ok,false);
 assert.equal(comparePdfText(text,'No '+text).ok,false);
 assert.equal(comparePdfText(text,text+' saved hours for the team').ok,false);
 const r=comparePdfText(text+' '+text,text);assert.equal(r.coverage,1);assert.ok(r.occurrenceCoverage<.95);assert.equal(r.ok,false);
});
test('layout whitespace and punctuation normalization do not create numeric-context failures',()=>{
 const r=comparePdfText('Built a 500-example benchmark and a 50-example suite.','Built a 500–example\nbenchmark and a 50-example suite.');assert.equal(r.ok,true,JSON.stringify(r));
});
test('resume page policy blocks overflow and unknown page counts and is independently verified',()=>{
 const f=fixture();try{for(const pages of[2,null]){const m=f.make(pages);assert.equal(m.ok,false);assert.ok(m.pdf.pageErrors.length);m.ok=true;assert.throws(()=>verifyDocumentManifest(m,{root:f.root}),/incomplete or blocked/);}
 const m=f.make();assert.equal(m.ok,true);assert.equal(verifyDocumentManifest(m,{root:f.root}),true);m.pdf.pages=2;assert.throws(()=>verifyDocumentManifest(m,{root:f.root}),/page limit/);
 }finally{f.close();}
});
test('changed validation policy and added/removed optional evidence invalidate previous manifests',()=>{
 const f=fixture();try{const m=f.make();writeFileSync(f.policy,'{"requireValidatedPdf":true,"maxResumePages":2}');assert.throws(()=>verifyDocumentManifest(m,{root:f.root}),/policy changed/);
 const current=f.make();writeFileSync(join(f.root,'article-digest.md'),'Additional approved project context.');assert.throws(()=>verifyDocumentManifest(current,{root:f.root}),/evidence set changed/);
 const withDigest=f.make();rmSync(join(f.root,'article-digest.md'));assert.throws(()=>verifyDocumentManifest(withDigest,{root:f.root}),/evidence set changed/);
 }finally{f.close();}
});
test('old or incomplete manifests require revalidation rather than claiming the new checks passed',()=>{
 const f=fixture();try{const m=f.make();m.version=1;assert.throws(()=>verifyDocumentManifest(m),/has not passed/);m.version=2;delete m.pdf.changedNumberContexts;assert.throws(()=>verifyDocumentManifest(m),/incomplete or blocked/);}finally{f.close();}
});

test('loss of existing-model ownership or part-time employment scope blocks otherwise high-coverage PDFs',()=>{
 const detail='Implemented the calibrated camera capture and repair pipeline with reference checks on input images and reconstructed output while preserving test examples and reviewing artifacts across multiple captures. ';
 const existing='Built a repair step using an existing model. '+detail.repeat(4);
 const ownership=comparePdfText(existing,existing.replace('existing ',''));
 assert.ok(ownership.coverage>.95);assert.equal(ownership.ok,false);assert.deepEqual(ownership.missingProtected,['existing']);
 const employment='Worked as an Engineer (Part-time). '+detail.repeat(4)+' Maintained release documentation, reviewed database migrations, paired with colleagues on integration failures, and wrote a troubleshooting guide covering deployment rollback procedures, input validation, cache invalidation, authentication, observability, incident escalation, and maintenance planning.';
 const basis=comparePdfText(employment,employment.replace('Part-time',''));
 assert.ok(basis.coverage>.95);assert.equal(basis.ok,false);assert.deepEqual(basis.missingProtected,['part time']);
 assert.equal(comparePdfText(employment,employment.replace('Part-time','Part time')).ok,true);
 const repeated=employment+' Another Part-time role.';
 assert.equal(comparePdfText(repeated,repeated.replace('Another Part-time role.','Another role.')).ok,false);
});
test('letter page policy rejects overflow and unavailable page counts',()=>{
 const f=fixture();try{
  writeFileSync(f.policy,'{"requireValidatedPdf":true,"maxResumePages":1,"maxLetterPages":1}');
  const make=pages=>validateDocument({root:f.root,kind:'letter',source:f.source,pdf:f.pdf,extract:()=>({text,pages,engine:'synthetic-fixture'})});
  for(const pages of[2,null]){const m=make(pages);assert.equal(m.ok,false);assert.ok(m.pdf.pageErrors.length);}
  const m=make(1);assert.equal(m.ok,true);assert.equal(verifyDocumentManifest(m,{root:f.root,kind:'letter'}),true);
 }finally{f.close();}
});
test('PDFKit recovers page count when pdftotext succeeds but pdfinfo is unavailable',()=>{
 const calls=[];const run=(command)=>{calls.push(command);if(command==='pdftotext')return{status:0,stdout:text};if(command==='pdfinfo')return{status:1,stdout:''};return{status:0,stdout:JSON.stringify({text,pages:1,engine:'PDFKit'})};};
 const result=extractPdf('/fictional/resume.pdf',{run,platform:'darwin'});assert.equal(result.pages,1);assert.equal(result.engine,'PDFKit');assert.deepEqual(calls,['pdftotext','pdfinfo','/usr/bin/swift']);
 const textOnly=extractPdf('/fictional/resume.pdf',{run,platform:'linux'});assert.equal(textOnly.pages,null);
 const broken=extractPdf('/fictional/resume.pdf',{platform:'darwin',run:command=>command==='pdftotext'?{status:0,stdout:text}:command==='pdfinfo'?{status:1,stdout:''}:{status:0,stdout:'invalid JSON'}});assert.equal(broken.pages,null);
});

test('older version-two manifests cannot claim scope protections they never ran',()=>{
 const f=fixture();try{
  const current=f.make();assert.equal(current.validationRules,'scope-v2');assert.equal(verifyDocumentManifest(current,{root:f.root}),true);
  const older=structuredClone(current);delete older.validationRules;assert.throws(()=>verifyDocumentManifest(older,{root:f.root}),/has not passed/);
  older.validationRules='scope-v1';assert.throws(()=>verifyDocumentManifest(older,{root:f.root}),/has not passed/);
 }finally{f.close();}
});
