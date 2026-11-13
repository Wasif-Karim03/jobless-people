// Local, review-only document packets. No browser, application-store or network calls.
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { verifyDocumentManifest } from '../cv/document-validation.mjs';
import { normalizeUrl } from '../hunt/url-key.mjs';

export const STATUSES = Object.freeze({ reviewed_owner_checks_pending: 'Reviewed — owner checks pending', needs_review: 'Needs review', hold: 'Hold', applied_by_owner: 'Applied by me (self-reported)' });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const slug = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,65) || 'Job';
const inside = (file, dir) => file === dir || file.startsWith(dir + sep);
export const PACKET_LAYOUT_VERSION = 3;
export function packetFolder(p) {
 const track=String(p.track).toLowerCase();
 const group=/robot|autonomy/.test(track)?'01 Robotics':/vision|perception|3d/.test(track)?'02 Computer Vision':/backend|front.?end|full.?stack|software/.test(track)?'03 Software Engineering':'04 Other Roles';
 const fullRole=slug(p.role),role=fullRole.length<=72?fullRole:fullRole.slice(0,72).replace(/_[^_]*$/,'');
 return join('Jobs',group,slug(p.company),role+' - '+slug(p.id).slice(0,30)+'-'+digest(p.id).slice(0,6));
}
function jobDetails(p,url,status,notes,hasDocs,resumeName,letterName) {
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+esc(p.company)+' - '+esc(p.role)+'</title><style>body{font:17px/1.6 -apple-system,BlinkMacSystemFont,Arial,sans-serif;max-width:800px;margin:50px auto;padding:0 24px;color:#17253c}h1{line-height:1.25}a{color:#173f76}pre{white-space:pre-wrap;font:inherit;background:#f3f5f8;padding:20px;border-radius:10px}.files{display:flex;gap:20px;flex-wrap:wrap}</style><p>'+esc(p.company)+' | '+esc(p.track)+'</p><h1>'+esc(p.role)+'</h1><p>'+esc(p.location||'')+'</p><p>Reference: '+esc(p.id)+'</p><p>Status at export: '+esc(STATUSES[status])+'. Use the main tracker for your latest manual progress.</p><p><a href="'+esc(url)+'">Open official job posting</a></p>'+(hasDocs?'<div class="files"><a href="'+encodeURIComponent(resumeName)+'">Open résumé PDF</a><a href="'+encodeURIComponent(letterName)+'">Open cover-letter PDF</a></div><p>Drag these two PDFs from this folder in Finder when applying.</p>':'<p>Documents are not prepared for this job. No application PDFs are provided.</p>')+'<h2>Checks and notes</h2><pre>'+esc(notes||'No additional notes.')+'</pre><p><a href="../../../../index.html">Open offline export</a> · <a href="http://127.0.0.1:8769">Open live workspace (synced)</a></p></html>';
}

function canonical(path) { let p=resolve(path), tail=[]; while(!existsSync(p)){tail.unshift(p.split(sep).at(-1));p=dirname(p)} return resolve(realpathSync(p),...tail); }
function noSymlink(path) { for(let p=resolve(path);;p=dirname(p)){ let info;try{info=lstatSync(p)}catch(error){if(error.code!=='ENOENT')throw error}if(info?.isSymbolicLink())throw new Error('Refusing symbolic-link output: '+path);if(dirname(p)===p)break; } }
function httpsUrl(value) { const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw new Error('Posting URL must be HTTPS without credentials');return u.href; }
export function csv(rows) { const cell = v => { const s=String(v??'');return '"'+(/^[\s]*[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'; };return rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'; }
function trackerRuntime(packets,statuses) {
 'use strict';
 const byId=new Map(packets.map(p=>[p.id,p])),storageKey='job-packets-tracker-v1:'+location.href.split('#')[0].split('?')[0];
 let changes=Object.create(null),history=Object.create(null);
 const $=id=>document.getElementById(id),message=s=>{$('message').textContent=s};
 function reviewEligible(p){const age=Date.now()-Date.parse(p.posting?.verifiedAt);return p.canMarkReviewed&&p.posting?.state==='open'&&Number.isFinite(age)&&age>= -300000&&age<=7*86400000}
 function fallback(p){return reviewEligible(p)?p.status:(p.status==='hold'?'hold':'needs_review')}
 function valid(e){return e&&typeof e==='object'&&typeof e.id==='string'&&e.id.trim()&&e.id.length<=128&&Object.hasOwn(statuses,e.status)&&typeof e.note==='string'&&e.note.length<=10000&&(e.revision==null||typeof e.revision==='string'&&/^[a-f0-9]{64}$/.test(e.revision))}
 function applyUpdates(entries,detached=[]){
  if(!Array.isArray(entries)||!Array.isArray(detached)||entries.some(e=>!valid(e)||!byId.has(e.id))||detached.some(e=>!valid(e))||new Set([...entries,...detached].map(e=>e.id)).size!==entries.length+detached.length)throw Error('Invalid tracking file, duplicate or unknown packet IDs; nothing imported.');
  const next=Object.assign(Object.create(null),changes),past=Object.assign(Object.create(null),history);let reset=0;
  for(const e of [...entries,...detached]){const p=byId.get(e.id);let status=e.status;if(p&&status==='reviewed_owner_checks_pending'&&(!reviewEligible(p)||e.revision!==p.revision)){status=fallback(p);reset++}const entry={id:e.id,status,note:e.note,revision:e.revision||null};if(p){next[e.id]=entry;delete past[e.id]}else past[e.id]=entry}
  changes=next;history=past;return reset;
 }
 try{const v=localStorage.getItem(storageKey);if(v){const saved=JSON.parse(v);if(!Array.isArray(saved))throw Error('Invalid saved data');const reset=applyUpdates(saved.filter(e=>e&&byId.has(e.id)),saved.filter(e=>!e||!byId.has(e.id)));if(reset)message('Some saved review statuses were reset because the packet or review changed. Notes were kept.')}}catch{message('Browser storage unavailable or saved data invalid. Download JSON to keep your changes.')}
 function current(p){const entry=Object.hasOwn(changes,p.id)?changes[p.id]:{id:p.id,status:p.status,note:'',revision:p.revision};return entry.status==='reviewed_owner_checks_pending'&&!reviewEligible(p)?{...entry,status:fallback(p)}:entry}
 function persist(){try{localStorage.setItem(storageKey,JSON.stringify([...packets.map(current),...Object.values(history)]));message('Saved in this browser. Download JSON for a portable backup.')}catch{message('Browser storage is unavailable. Download tracking JSON before closing.')}}
 function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
 function link(label,href,cls){const a=node('a',label,cls);a.href=href;return a}
 function render(){
  const q=$('search').value.toLowerCase(),filter=$('filter').value;$('cards').replaceChildren();let count=0;
  for(const p of packets){const c=current(p);if(filter&&c.status!==filter)continue;if(!(p.company+' '+p.role+' '+p.track+' '+p.notes+' '+c.note).toLowerCase().includes(q))continue;count++;
   const card=node('article',undefined,'card');card.append(node('div',p.company,'company'),node('h2',p.role),node('div',[p.track,p.location].filter(Boolean).join(' | '),'meta'));
   if(p.posting?.verifiedAt){const checked=Date.parse(p.posting.verifiedAt),stale=!Number.isFinite(checked)||Date.now()-checked>7*86400000||Date.now()-checked< -300000;card.append(node('p',stale?'Posting check is older than seven days; recheck availability.':'Posting checked: '+new Date(checked).toLocaleDateString(),'meta'))}
   const actions=node('div',undefined,'actions');if(p.resumeLink)actions.append(link('Resume PDF',p.resumeLink,'pdf'),link('Cover letter PDF',p.letterLink,'pdf'));actions.append(link('Packet folder',p.folderLink),link('Job posting',p.url));card.append(actions);
   const status=node('select');status.setAttribute('aria-label','Status for '+p.company+' '+p.role);for(const[v,t]of Object.entries(statuses)){if(v==='reviewed_owner_checks_pending'&&!reviewEligible(p))continue;const o=node('option',t);o.value=v;o.selected=v===c.status;status.append(o)}
   status.onchange=()=>{changes[p.id]={...current(p),status:status.value==='reviewed_owner_checks_pending'&&!reviewEligible(p)?fallback(p):status.value,revision:p.revision};persist();render()};card.append(status,node('p',p.notes||'No review notes supplied.','notes'));
   if(c.status==='applied_by_owner'&&c.revision!==p.revision)card.append(node('p',c.revision==null?'This applied record predates document-version tracking; its original document version is unknown.':'Documents changed since this applied status was recorded. The applied status still refers to your earlier record.','notes'));
   const note=node('textarea');note.maxLength=10000;note.placeholder='My notes, application date, next step…';note.setAttribute('aria-label','My notes for '+p.company+' '+p.role);note.value=c.note;note.oninput=()=>{changes[p.id]={...current(p),note:note.value.slice(0,10000)};persist()};card.append(note,node('small','ID: '+p.id+(p.resumeLink?' | PDFs verified at export; review findings are separate.':' | Documents not prepared.')));$('cards').append(card)
  }
  if(!count)$('cards').append(node('p','No packets match these filters.'));
 }
 function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
 $('search').oninput=render;$('filter').onchange=render;
 $('save').onclick=()=>download('Tracking_Updates.json',JSON.stringify({version:1,updates:packets.map(current),history:Object.values(history)},null,2),'application/json');
 function csvCell(v){const s=String(v??'');return '"'+(/^[\s]*[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'}
 $('csv').onclick=()=>{const rows=[['ID','Company','Role','Status','My notes','Posting URL'],...packets.map(p=>[p.id,p.company,p.role,statuses[current(p).status],current(p).note,p.url])];download('Job_Tracker.csv',rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n','text/csv')};
 $('load').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f)return;if(f.size>2000000)throw Error('Tracking file is too large.');const d=JSON.parse(await f.text());if(d.version!==1)throw Error('Unsupported tracking file version.');const reset=applyUpdates(d.updates,d.history===undefined?[]:d.history);persist();render();if(reset)message('Imported notes; incompatible review statuses were reset to the current packet review.')}catch(e){message(e.message)}finally{$('file').value=''}};render();
}

function trackerHtml(packets) {
 const data=JSON.stringify(packets).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
 const options=Object.entries(STATUSES).map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('');
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>My job packets</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f5f8;color:#152238;font:16px/1.5 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif}main{max-width:1160px;margin:auto;padding:44px 24px}h1{font-size:34px;margin:0 0 8px}p{margin:8px 0}.intro{color:#526078;max-width:790px}.tools{display:flex;gap:10px;flex-wrap:wrap;margin:26px 0}input,select,button{font:inherit;padding:10px;border:1px solid #c9d1de;border-radius:8px;background:white;color:inherit}input[type=search]{flex:1;min-width:220px}button{cursor:pointer}button:hover,a:hover{background:#e8eef8}#cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:18px}.card{background:white;border:1px solid #dce1e9;border-radius:14px;padding:22px}.company{color:#526078;font-size:14px}.card h2{font-size:20px;margin:4px 0 8px}.meta{font-size:14px;color:#526078}.actions{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}.actions a{padding:8px 12px;border-radius:7px;border:1px solid #bac9df;color:#173f76;text-decoration:none}.actions .pdf{background:#173f76;color:white}.card select{width:100%;font-size:14px}.notes{font-size:14px;background:#f5f7fa;padding:12px;border-radius:8px;white-space:pre-wrap}textarea{width:100%;min-height:70px;resize:vertical;font:inherit;border:1px solid #c9d1de;border-radius:7px;padding:10px;margin-top:8px}small{color:#526078}#message{min-height:26px}.footer{font-size:13px;color:#526078;margin-top:24px}@media(max-width:430px){main{padding:24px 14px}#cards{grid-template-columns:1fr}.card{padding:16px}}
</style><main><h1>Offline packet export</h1><p class="intro"><strong>This is a saved archive, not the live dashboard.</strong> Changes here stay in this browser until imported. <a href="http://127.0.0.1:8769">Open the live workspace for phone and website sync.</a></p><p class="intro">Find the job, review the documents, then apply yourself. Open a packet folder in Finder to drag its résumé and cover-letter PDFs into an application. This tracker never fills or submits an application.</p><div class="tools"><input id="search" type="search" aria-label="Search jobs" placeholder="Search company, role or notes"><select id="filter" aria-label="Filter status"><option value="">All statuses</option>${options}</select><button id="save">Download tracking JSON</button><button id="csv">Download CSV</button><button id="load">Import tracking JSON</button><input id="file" type="file" accept="application/json,.json" hidden></div><p id="message" role="status"></p><div id="cards"></div><p class="footer">Status and personal notes are saved in this browser when available. Download tracking JSON to back them up or move them to another browser. “Applied by me” is your own record, not employer confirmation. Links open only when you choose them. No network service is used.</p></main><script>
(${trackerRuntime.toString()})(${data},${JSON.stringify(STATUSES)});
</script></html>`;
}

/** Export all documents only after validation and collision checks; never touch application stores. */
export function exportPackets(manifest, { root, out, base = process.cwd(), verify = verifyDocumentManifest, now = new Date() } = {}) {
 if(!root||!out)throw new Error('root and out are required');const output=canonical(out),protectedRoot=canonical(join(root,'data'));
 if(inside(output,protectedRoot))throw new Error('Packet output must be outside protected runtime data');noSymlink(out);
 if(!manifest||!Array.isArray(manifest.packets)||!manifest.packets.length)throw new Error('Manifest needs a nonempty packets list');
 if(manifest.candidateName!==undefined&&(typeof manifest.candidateName!=='string'||!manifest.candidateName.trim()||manifest.candidateName.length>120))throw new Error('candidateName must be a nonempty name of at most 120 characters');
 const existingIndex=join(output,'.packet-export.json');let assignedFolders=Object.create(null);
 if(existsSync(existingIndex)){
  noSymlink(existingIndex);const existing=JSON.parse(readFileSync(existingIndex,'utf8'));
  if(existing.layoutVersion!==PACKET_LAYOUT_VERSION)throw Error('Older packet folder layout: run scripts/packets/organize.mjs to preserve it and migrate safely.');
  if(existing.folders!==undefined){
   if(!existing.folders||typeof existing.folders!=='object'||Array.isArray(existing.folders))throw Error('Invalid packet folder map');
   for(const[id,path]of Object.entries(existing.folders)){
    if(typeof path!=='string'||path.split(sep).length!==4||path.split(sep)[0]!=='Jobs'||path.split(sep).some(part=>!part||part==='.'||part==='..')||!inside(resolve(output,path),output))throw Error('Unsafe packet folder map');
    assignedFolders[id]=path;
   }
  }
 }
 const ids=new Set(),urls=new Set(),files=new Map(),rows=[],activePacketFolders=new Set();const loadPath=p=>{if(typeof p!=='string'||!p)throw new Error('Missing document path');return resolve(base,p)};
 const put=(name,bytes)=>{if(files.has(name))throw new Error('Duplicate output path');files.set(name,Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes));};
 for(const p of manifest.packets){
  for(const field of ['id','company','role','track','url'])if(typeof p[field]!=='string'||!p[field].trim())throw new Error('Packet missing '+field);
  if(p.id.length>128||ids.has(p.id))throw new Error('Duplicate or invalid packet ID');ids.add(p.id);
  const status=p.status||'needs_review';if(!Object.hasOwn(STATUSES,status))throw new Error('Unknown packet status');
  const hasDocs=!!(p.resume&&p.letter),artifacts={};if(!hasDocs&&(!['hold','needs_review'].includes(status)||p.resume||p.letter))throw new Error('Missing documents are allowed only for a hold or needs_review row with neither document');
  const url=httpsUrl(p.url),key=normalizeUrl(url);if(urls.has(key))throw new Error('Duplicate canonical posting URL');urls.add(key);
  const folder=Object.hasOwn(assignedFolders,p.id)?assignedFolders[p.id]:packetFolder(p),namePrefix=manifest.candidateName?slug(manifest.candidateName)+'_'+slug(p.company).slice(0,35)+'_':'';
  const resumeName=namePrefix+'Resume.pdf',letterName=namePrefix+'Cover_Letter.pdf';
  activePacketFolders.add(folder);
  for(const [key,label,kind]of(hasDocs?[['resume','Resume','resume'],['letter','Cover_Letter','letter']]:[])){
   const d=p[key];if(!d)throw new Error('Missing '+key+' document');const source=loadPath(d.source),pdf=loadPath(d.pdf),validation=loadPath(d.validation);const m=JSON.parse(readFileSync(validation,'utf8'));
   if(m.pdf?.pages!==1)throw new Error('Packet '+kind+' must have exactly one validated page');
   if(verify(m,{root:resolve(root),kind,source,pdf})!==true)throw new Error('Document validation failed');
   const bytes=readFileSync(pdf);if(bytes.subarray(0,5).toString()!=='%PDF-')throw new Error('Document is not PDF');if(digest(bytes)!==m.artifacts?.pdf?.sha256||digest(readFileSync(source))!==m.artifacts?.source?.sha256)throw new Error('Document changed while preparing packet');
   artifacts[key]={sourceSha256:m.artifacts.source.sha256,pdfSha256:digest(bytes)};put(join(folder,key==='resume'?resumeName:letterName),bytes);put(join(folder,'Review',label+'.validation.json'),JSON.stringify(m,null,2)+'\n');
  }
  if(status==='reviewed_owner_checks_pending'){
   if(!p.review||p.review.verdict!==status||typeof p.review.reviewer!=='string'||!p.review.reviewer.trim()||!Array.isArray(p.review.blockingContentFindings)||p.review.blockingContentFindings.length)throw new Error('Reviewed packet requires an identified review with no blocking content findings');
   const verified=Date.parse(p.posting?.verifiedAt),age=new Date(now).getTime()-verified;
   if(p.posting?.state!=='open'||typeof p.posting?.url!=='string'||httpsUrl(p.posting.url)!==url||!Number.isFinite(age)||age< -300000||age>7*86400000||!/^([a-f0-9]{64})$/.test(p.posting?.descriptionSha256||'')||p.review.postingSha256!==p.posting.descriptionSha256)throw new Error('Reviewed packet requires a matching open posting checked within seven days');
   for(const[key,path]of[['cvSha256',join(root,'cv.md')],['factsSha256',join(root,'config/cv-facts.json')]])if(p.review.evidence?.[key]!==digest(readFileSync(path)))throw new Error('Independent review candidate evidence changed');
   for(const key of ['resume','letter'])for(const hash of ['sourceSha256','pdfSha256'])if(p.review.artifacts?.[key]?.[hash]!==artifacts[key]?.[hash])throw new Error('Independent review is not bound to current '+key+' bytes');
  }
  const notes=[p.notes,...(Array.isArray(p.reviewNotes)?p.reviewNotes:[]),p.review?.summary].filter(x=>typeof x==='string'&&x.trim()).join('\n');
  put(join(folder,'Review','Review.json'),JSON.stringify({id:p.id,review:p.review||null,status,notes,technicalValidation:hasDocs?'Both exact PDF/source manifests verified. This does not establish semantic truth, owner approval or job eligibility.':'Documents not prepared; technical validation not performed.'},null,2)+'\n');
  put(join(folder,'Job Details.html'),jobDetails(p,url,status,notes,hasDocs,resumeName,letterName));
  put(join(folder,'Job Posting.webloc'),'<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>URL</key><string>'+esc(url)+'</string></dict></plist>');
  const href=folder.split(sep).map(encodeURIComponent).join('/');rows.push({revision:digest(JSON.stringify({artifacts,url,role:p.role})),canMarkReviewed:status==='reviewed_owner_checks_pending',id:p.id,company:p.company,role:p.role,track:p.track,url,posting:p.posting||null,location:String(p.location||''),status,notes,folderLink:href+'/',resumeLink:hasDocs?href+'/'+encodeURIComponent(resumeName):null,letterLink:hasDocs?href+'/'+encodeURIComponent(letterName):null});
 }
 put('index.html',trackerHtml(rows));put('Packets.json',JSON.stringify({version:1,packets:rows},null,2)+'\n');put('Job_Tracker.csv',csv([['ID','Company','Role','Track','Location','Status','Posting URL','Review notes'],...rows.map(p=>[p.id,p.company,p.role,p.track,p.location,STATUSES[p.status],p.url,p.notes])]));
 put('README.txt','For the synced phone/laptop workspace on this Mac, open http://127.0.0.1:8769. The index.html file is an OFFLINE export, not the live dashboard; its local changes require explicit import. Open index.html for the offline archive. Find job folders under Jobs, grouped by role area and company. Each complete folder has a clearly named resume and cover-letter PDF, Job Posting.webloc and Job Details.html. Validation files are inside Review. Folder locations stay stable; update progress in the tracker. Browser changes are saved locally when available: download Tracking_Updates.json for backup and import it in another browser. No application is submitted. Re-export does not overwrite edited output files.\n');
 const lock=join(dirname(output),'.packet-export-lock-'+digest(output).slice(0,16));mkdirSync(dirname(output),{recursive:true});
 // A lock left by a killed exporter (dead PID, or older than six hours) is reclaimed instead of blocking every export.
 const takeLock=()=>{mkdirSync(lock);writeFileSync(join(lock,'owner.json'),JSON.stringify({pid:process.pid,at:new Date().toISOString()}))};
 try{takeLock()}catch(error){if(error.code!=='EEXIST')throw error;let owner=null;try{owner=JSON.parse(readFileSync(join(lock,'owner.json'),'utf8'))}catch{}let alive=false;if(Number.isInteger(owner?.pid))try{process.kill(owner.pid,0);alive=true}catch(e){alive=e.code==='EPERM'}const age=Date.now()-(Date.parse(owner?.at)||statSync(lock).mtimeMs);if(alive&&age<6*3600000||!owner&&age<120000)throw new Error('Packet export already in progress; try again shortly.');rmSync(lock,{recursive:true,force:true});takeLock()}
 try {
 const ownedFile=join(output,'.packet-export.json');let previous={files:{}};if(existsSync(ownedFile)){noSymlink(ownedFile);previous=JSON.parse(readFileSync(ownedFile,'utf8'));if(previous.version!==1||!previous.files||Array.isArray(previous.files)||typeof previous.files!=='object')throw new Error('Invalid prior export index');if(previous.layoutVersion!==PACKET_LAYOUT_VERSION)throw new Error('Older packet folder layout: run scripts/packets/organize.mjs to preserve it and migrate safely.');}
 const retire=[];
 for(const[name,hash]of Object.entries(previous.files)){
  const folder=[...activePacketFolders].find(path=>name.startsWith(path+sep));
  if(!folder||files.has(name)||!/(?:Resume|Cover_Letter)(?:\.validation\.json|\.pdf)$/.test(name))continue;
  const source=resolve(output,name);if(!inside(source,output))throw new Error('Unsafe prior export entry: '+name);noSymlink(source);if(!existsSync(source))continue;
  const bytes=readFileSync(source);if(digest(bytes)!==hash)throw new Error('Refusing to withdraw owner-modified document: '+name);
  const archive=join('.previous-packets',folder,hash+'_'+name.split(sep).at(-1));put(archive,bytes);retire.push({name,source,hash});
 }
 // Recheck at publication as well as preflight; cooperative exporters serialize on the lock.
 // Generated tracker/detail files (index.html, Job_Tracker.csv, Job Details.html, ...) that the owner edited — opening the
 // CSV in Numbers is enough — are kept as a dated copy and regenerated, so one edit never blocks every later export.
 // Documents (résumé/letter PDFs and their validation) are still never overwritten.
 const generated=name=>/\.(?:html|csv|json|txt|webloc|md)$/i.test(name)&&!/(?:^|[\/_ ])(?:Resume|Cover_Letter)[^\/]*$/.test(name);const preserve=new Map();
 const checkDestination=(name,bytes)=>{const dest=resolve(output,name);if(!inside(dest,output)||dest===output)throw new Error('Unsafe destination');noSymlink(dest);if(existsSync(dest)){if(!lstatSync(dest).isFile())throw new Error('Output collision is not a regular file: '+name);const current=digest(readFileSync(dest));if(current!==digest(bytes)&&current!==previous.files[name]){if(!generated(name))throw new Error('Refusing to overwrite owner-modified or unowned file: '+name);const dot=dest.lastIndexOf('.');preserve.set(dest,dest.slice(0,dot)+' (your edits '+new Date().toISOString().slice(0,10)+' '+current.slice(0,8)+')'+dest.slice(dot))}}return dest};
 for(const[name,bytes]of files)checkDestination(name,bytes);
 const staging=join(dirname(output),'.packet-stage-'+randomUUID());mkdirSync(staging,{recursive:true});
 try{for(const[name,bytes]of files){const dest=join(staging,name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes)}mkdirSync(output,{recursive:true});for(const[dest,copy]of preserve)if(!existsSync(copy))copyFileSync(dest,copy);for(const[name,bytes]of files){const dest=checkDestination(name,bytes);mkdirSync(dirname(dest),{recursive:true});renameSync(join(staging,name),dest)}for(const{source,hash}of retire){noSymlink(source);if(digest(readFileSync(source))!==hash)throw new Error('Document changed during withdrawal');rmSync(source)}const index={version:1,layoutVersion:PACKET_LAYOUT_VERSION,folders:Object.assign(Object.create(null),assignedFolders,Object.fromEntries(rows.map(row=>[row.id,decodeURIComponent(row.folderLink).replace(/\/$/,'' )]))),files:Object.assign(Object.create(null),previous.files,Object.fromEntries([...files].map(([name,bytes])=>[name,digest(bytes)])))};for(const{name}of retire)delete index.files[name];const tmp=join(output,'.packet-export-'+randomUUID()+'.tmp');writeFileSync(tmp,JSON.stringify(index,null,2)+'\n');renameSync(tmp,ownedFile);}finally{rmSync(staging,{recursive:true,force:true})}
 return {ok:true,out:output,packets:rows.length,tracker:join(output,'index.html'),files:files.size};
 }finally{rmSync(lock,{recursive:true,force:true})}
}
