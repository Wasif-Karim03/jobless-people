#!/usr/bin/env python3
"""Build source-linked research navigation from saved GitHub responses; no network or upstream execution."""
from pathlib import Path
import ast, hashlib, json, re
ROOT=Path(__file__).resolve().parents[1]; D=ROOT/'docs/research'
load=lambda p:json.loads((D/p).read_text())
meta=load('repositories.json')+load('repositories-extra.json')+load('repositories-final-extra.json')
trees=load('source-trees.json')+load('trees-extra.json')+load('trees-final-extra.json')
code=load('code-evidence.json')+load('code-evidence-extra.json')
annotations=load('assessments.json')
source_by={}
for row in code:source_by.setdefault(row['repo'],[]).append(row)
rows=[]
for m in meta:
 a=annotations[m['full_name']]; sources=source_by.get(m['full_name'],[])
 rows.append({**m,**a,'review':'selected implementation paths' if sources else 'metadata and documentation','source_files':len(sources),'commit':next((t['commit'] for t in trees if t['repo']==m['full_name']),None),'sources':[{'path':x['path'],'url':x['url'],'sha':x.get('sha')} for x in sources]})
(D/'catalog.json').write_text(json.dumps({'reviewed_on':'2026-11-09','scope':'Bounded landscape; not every GitHub repository, not a complete security or runtime audit. Metadata is a point-in-time snapshot.','repositories':rows},indent=2)+'\n')
md=['# Repository comparison','', 'Verified GitHub metadata sampled 2026-11-09. Push dates and stars are activity signals, not evidence of quality or working live integrations. `NOASSERTION` is GitHub’s unclassified license label, not permission to reuse. See assessments and pinned sources before selecting code.', '', '| Repository | Segment / use | License label | Last push | Review | Assessment |','|---|---|---|---|---|---|']
for r in rows:
 esc=lambda s:str(s or 'not identified').replace('|',' / ').replace('\n',' ')
 md.append(f'| [{r["full_name"]}]({r["url"]}) | {esc(r["category"])}: {esc(r["role"])} | {esc(r["license"])} | {(r.get("last_push") or "unknown")[:10]}{"; archived" if r.get("archived") else ""} | {r["review"]}; {r["source_files"]} files | {esc(r["assessment"])} |')
(D/'catalog.md').write_text('\n'.join(md)+'\n')
index=['# Pinned implementation sources','', 'These are selected files, not whole-repository audits. Full downloaded text is in ignored `research/upstreams/`; the saved commit/blob IDs and GitHub links make the evidence retrievable. External SKILL/AGENTS files were research data, not installed or adopted instructions.', '']
functions=[]
for t in trees:
 rs=source_by.get(t['repo'],[])
 if not rs:continue
 index += [f'## {t["repo"]}', '',f'Commit: `{t["commit"]}`. Tree entries: {len(t.get("files") or [])}.', '']
 for r in rs:
  index.append(f'- [{r["path"]}]({r["url"]}) — {r["characters"]} characters; blob `{r.get("sha")}`.')
  file=ROOT/'research/upstreams'/r['repo']/r['path']
  if not file.exists():continue
  s=file.read_text(); syms=[]
  if file.suffix=='.py':
   try:
    for n in ast.walk(ast.parse(s)):
     if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef)):syms.append({'name':n.name,'line':n.lineno,'kind':type(n).__name__})
   except SyntaxError:pass
  else:
   for i,line in enumerate(s.splitlines(),1):
    if line.lstrip().startswith(('//','*','#')):continue
    m=re.search(r'\b(?:function|class)\s+(\w+)|\b(?:export\s+)?(?:const|function)\s+(\w+)\s*(?:=\s*(?:async\s*)?\([^;]*\)\s*=>|\()',line)
    if m:syms.append({'name':next(x for x in m.groups() if x),'line':i,'kind':'lexical candidate'})
  functions.append({'repo':r['repo'],'path':r['path'],'ref':r['ref'],'symbols':syms})
 index.append('')
(D/'source-index.md').write_text('\n'.join(index).rstrip()+'\n')
(D/'symbols.json').write_text(json.dumps(functions,indent=2)+'\n')
print(json.dumps({'repositories':len(rows),'repos_with_selected_source_files':len(source_by),'selected_source_files':len(code),'indexed_source_symbols':sum(len(x['symbols']) for x in functions)},indent=2))
