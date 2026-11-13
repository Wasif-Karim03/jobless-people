import{test}from'node:test';import assert from'node:assert/strict';import{readFileSync,writeFileSync,mkdtempSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import{spawnSync}from'node:child_process';import{fileURLToPath}from'node:url';
const builder=fileURLToPath(new URL('../scripts/cv/build-cv-latex.mjs',import.meta.url));
function build(summary){const dir=mkdtempSync(join(tmpdir(),'navy-cv-'));try{const input=join(dir,'in.json'),output=join(dir,'out.tex');writeFileSync(input,JSON.stringify({name:'Fictional Example',summary,experience:[{role:'Engineer',company:'Fixture',bullets:['Built test systems.']}],education:[{institution:'Example University',degree:'BS Computer Science'}],skills:[{category:'Languages',items:'Python'}]}));const r=spawnSync(process.execPath,[builder,input,output,'--template=navy'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);return readFileSync(output,'utf8');}finally{rmSync(dir,{recursive:true,force:true});}}
test('navy summary is escaped and section order preserves the approved outline',()=>{
 const t=build(String.raw`Worked on C++ & \input{untrusted}`);assert.match(t,/\\textbackslash/);assert.ok(!t.includes('\\input{untrusted}'));
 const section=x=>t.indexOf('\\section{'+x+'}');assert.ok(section('Summary')<section('Skills'));assert.ok(section('Skills')<section('Experience'));assert.ok(section('Experience')<section('Education'));assert.ok(!t.includes('\\section{Projects}'));assert.match(t,/tabularx/);
});
test('absent optional summary drops its heading without losing subsequent sections or document end',()=>{
 const t=build('');assert.ok(!t.includes('\\section{Summary}'));assert.ok(t.includes('\\section{Skills}'));assert.ok(t.includes('\\section{Experience}'));assert.ok(t.includes('\\end{document}'));assert.ok(!t.includes('{{SUMMARY}}'));
});
