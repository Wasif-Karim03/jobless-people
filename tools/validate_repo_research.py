#!/usr/bin/env python3
"""Validate saved research links, evidence hashes and preservation; no network or upstream execution."""
from pathlib import Path
import hashlib,json,re,tarfile
from urllib.parse import unquote
ROOT=Path(__file__).resolve().parents[1]; D=ROOT/'docs/research'
load=lambda name:json.loads((D/name).read_text())
errors=[]
code=load('code-evidence.json')+load('code-evidence-extra.json')
source_checks=[]
for row in code:
 p=ROOT/'research/upstreams'/row['repo']/row['path']
 if not p.exists():errors.append('Missing cache: '+str(p));continue
 data=p.read_bytes(); blob=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
 ok=blob==row['sha']
 if not ok:errors.append('Blob mismatch: '+row['repo']+'/'+row['path'])
 if not re.fullmatch('[a-f0-9]{40}',row['ref']):errors.append('Invalid ref: '+row['repo'])
 source_checks.append({'repo':row['repo'],'path':row['path'],'blob_matches':ok,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)})
saved=load('preserved-research.json'); archive=ROOT/saved['snapshot']
backup_ok=archive.exists() and hashlib.sha256(archive.read_bytes()).hexdigest()==saved['sha256']
if not backup_ok:errors.append('Snapshot checksum mismatch')
notebook=[]
with tarfile.open(archive) as t:
 for member in t.getmembers():
  if not member.isfile():continue
  relative=member.name
  # Archive starts at pipeline/; resolve against docs.
  path=ROOT/'docs'/relative
  data=t.extractfile(member).read()
  ok=path.exists() and path.read_bytes()==data
  notebook.append({'file':relative,'unchanged':ok})
  # Working notes intentionally evolve after implementation; the checksummed archive preserves the original.
links=0
for path in D.rglob('*.md'):
 for match in re.finditer(r'\[[^\]]*\]\(([^)]+)\)',path.read_text()):
  url=match.group(1)
  if re.match(r'\w+://',url) or url.startswith(('#','mailto:')):continue
  target=unquote(url.split('#')[0]); target=target.strip('<>')
  if not target:continue
  links+=1
  if not (path.parent/target).exists():errors.append('Broken link: '+str(path.relative_to(ROOT))+' -> '+target)
readmes={}
for name in ['readme-evidence.json','readmes-extra-candidates.json','readmes-final-extra.json','readme-alex.json','readme-jobfunnel.json']:
 rows=load(name);rows=rows if isinstance(rows,list) else [rows]
 for row in rows:
  if row.get('readme'):readmes[row['repo']]=row
catalog=load('catalog.json')['repositories']
if len(catalog)!=54:errors.append('Unexpected catalog count')
for row in catalog:
 if row['full_name'] not in readmes:errors.append('No README evidence: '+row['full_name'])
 if row['source_files'] and not row['commit']:errors.append('Missing source commit: '+row['full_name'])
report={'validated_on':'2026-11-09','scope':'Offline documentation/evidence checks only; no live integrations or full upstream test suites.','repositories':len(catalog),'documentation_retrieved':len(readmes),'source_reviewed_repositories':len(set(r['repo'] for r in code)),'pinned_source_files':len(code),'empty_source_files':sum(x['bytes']==0 for x in source_checks),'dossiers':len(list((D/'dossiers').glob('*.md')))-1,'local_markdown_links_checked':links,'snapshot_checksum_matches':backup_ok,'preserved_notebook_files':notebook,'source_hashes':source_checks,'errors':errors,'ok':not errors}
(D/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k not in ('source_hashes','preserved_notebook_files')},indent=2))
raise SystemExit(0 if report['ok'] else 1)
