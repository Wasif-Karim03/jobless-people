#!/usr/bin/env python3
"""Restore pinned public research files into the ignored cache; verify Git blob identities.

No credentials, installs or downloaded-code execution. Existing valid files are reused.
Run --check for an offline cache verification. URLs derive only from the saved repo/ref/path.
"""
import argparse, hashlib, json, os, re, tempfile, urllib.request
from pathlib import Path, PurePosixPath
from urllib.parse import quote
ROOT=Path(__file__).resolve().parents[1]
D=ROOT/'docs/research'; CACHE=ROOT/'research/upstreams'
def blob(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
def restore(check=False):
 rows=json.loads((D/'code-evidence.json').read_text())+json.loads((D/'code-evidence-extra.json').read_text())
 downloaded=0;verified=0
 for row in rows:
  repo,ref,path,expected=(row[k] for k in ['repo','ref','path','sha'])
  if not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',repo) or not re.fullmatch(r'[a-f0-9]{40}',ref) or not re.fullmatch(r'[a-f0-9]{40}',expected):raise ValueError('Invalid pinned repository identity')
  parts=PurePosixPath(path)
  if parts.is_absolute() or '..' in parts.parts or '\\' in path:raise ValueError('Invalid research source path')
  target=CACHE/repo/path
  target.resolve().relative_to(CACHE.resolve())
  if target.is_file() and blob(target.read_bytes())==expected:verified+=1;continue
  if check:raise ValueError('Missing or mismatched cache: '+repo+'/'+path)
  url='https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+quote(path,safe='/')
  request=urllib.request.Request(url,headers={'User-Agent':'JoblessPeople-research-restore'})
  with urllib.request.urlopen(request,timeout=30) as response:data=response.read(8_000_001)
  if len(data)>8_000_000 or blob(data)!=expected:raise ValueError('Downloaded content failed pinned blob check: '+repo+'/'+path)
  target.parent.mkdir(parents=True,exist_ok=True)
  fd,temp=tempfile.mkstemp(prefix='.restore-',dir=target.parent)
  try:
   with os.fdopen(fd,'wb') as f:f.write(data)
   os.replace(temp,target)
  finally:
   if os.path.exists(temp):os.unlink(temp)
  downloaded+=1;verified+=1
 print(json.dumps({'verified':verified,'downloaded':downloaded,'files':len(rows),'mode':'offline check' if check else 'restore'},indent=2))
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
 restore(args.check)
