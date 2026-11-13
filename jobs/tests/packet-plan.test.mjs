import{test}from'node:test';import assert from'node:assert/strict';import{spawnSync}from'node:child_process';import{fileURLToPath}from'node:url';import{existsSync}from'node:fs';
const module=fileURLToPath(new URL('../../personal/owner/packets/build_manifest.py',import.meta.url));
// The planner lives in the owner's private workspace; copies shared without personal/ skip this check.
test('shortlist planning keeps new, stale, changed, closed and missing-evidence jobs out of reviewed',{skip:!existsSync(module)&&'owner workspace not present'},()=>{
const code=String.raw`
import importlib.util,json,tempfile,hashlib,copy
from pathlib import Path
from datetime import datetime,timezone,timedelta
spec=importlib.util.spec_from_file_location('planner',__import__('sys').argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
with tempfile.TemporaryDirectory() as temp:
 root=Path(temp);person=root/'person';jobs=root/'jobs';(jobs/'config').mkdir(parents=True)
 for p,text in [(jobs/'cv.md','Approved fictional facts'),(jobs/'config/cv-facts.json','{}'),(jobs/'config/document-policy.json','{"maxResumePages":1,"maxLetterPages":1}')]:p.write_text(text)
 sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
 stem='Example';hashes={};proof={}
 for folder,suffixes in [('tailoring',['.json','.tex','.pdf']),('letters',['.md','.review.html','.review.pdf'])]:
  (person/folder).mkdir(parents=True)
  for suffix in suffixes:
   path=person/folder/(stem+suffix);path.write_text('%PDF-fictional'if suffix.endswith('pdf')else'Fictional source');hashes[str(path.relative_to(person))]=sha(path)
 evidence={'cvSha256':sha(jobs/'cv.md'),'factsSha256':sha(jobs/'config/cv-facts.json')}
 for kind,folder,source_suffix,prefix in [('resume','tailoring','.tex',''),('letter','letters','.html','.review')]:
  source=person/folder/(stem+prefix+source_suffix);pdf=person/folder/(stem+prefix+'.pdf');proof[kind]={'sourceSha256':sha(source),'pdfSha256':sha(pdf)}
  manifest={'ok':True,'validationRules':'scope-v2','pdf':{'pages':1},'artifacts':{'source':{'sha256':sha(source)},'pdf':{'sha256':sha(pdf)}},'policy':{'sha256':sha(jobs/'config/document-policy.json')},'evidence':[{'path':str(jobs/'cv.md'),'sha256':evidence['cvSha256']},{'path':str(jobs/'config/cv-facts.json'),'sha256':evidence['factsSha256']}]}
  (person/folder/(stem+prefix+'.validation.json')).write_text(json.dumps(manifest))
 now=datetime(2026,11,12,tzinfo=timezone.utc);fingerprint='a'*64
 target={'id':'example','company':'Example','role':'Engineer','track':'Backend','url':'https://example.com/jobs/1','documentBase':stem}
 observation={'id':'example','url':target['url'],'state':'open','verifiedAt':now.isoformat(),'descriptionSha256':fingerprint}
 review={'reviewer':'independent-fixture','packets':[{'id':stem,'verdict':'reviewed_owner_checks_pending','blockingContentFindings':[],'evidence':evidence,'artifacts':proof,'postingSha256':fingerprint}],'artifactHashes':{stem:hashes}}
 def plan(t=target,o=observation,r=review):return m.planned_packets([t],{'postings':[o]},r,person,jobs,now)['packets'][0]
 assert plan()['status']=='reviewed_owner_checks_pending'
 fresh_new=plan(dict(target,id='new',documentBase=None));assert fresh_new['status']=='needs_review'and 'resume'not in fresh_new
 for changed in [dict(observation,verifiedAt=(now-timedelta(days=8)).isoformat()),dict(observation,descriptionSha256='b'*64),dict(observation,state='unknown'),dict(observation,verifiedAt=42)]:
  row=plan(o=changed);assert row['status']=='needs_review'and 'resume'not in row
 closed=plan(o=dict(observation,state='closed'));assert closed['status']=='hold'and 'resume'not in closed
 missing=plan(r={});assert missing['status']=='needs_review'
 unnamed=copy.deepcopy(review);unnamed.pop('reviewer');row=plan(r=unnamed);assert row['status']=='needs_review'and 'reviewer identity'in row['review']['summary']
 named=copy.deepcopy(unnamed);named['packets'][0]['reviewer']='per-packet-reviewer';assert plan(r=named)['status']=='reviewed_owner_checks_pending'
 (jobs/'cv.md').write_text('Changed candidate evidence');row=plan();assert row['status']=='needs_review'and 'resume'not in row
 try:m.planned_packets([target,target],{'postings':[observation]},review,person,jobs,now);raise AssertionError('duplicate ID accepted')
 except ValueError:pass
 print('planning cases passed')
`;
const r=spawnSync('python3',['-c',code,module],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/planning cases passed/);
});
