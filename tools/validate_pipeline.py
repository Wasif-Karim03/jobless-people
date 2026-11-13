#!/usr/bin/env python3
"""Validate notebook links and current inventory fingerprints, without running the application."""
import ast,hashlib,json,re
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import unquote
ROOT=Path(__file__).resolve().parents[1]; D=ROOT/'docs/pipeline'
inventory=json.loads((D/'source-inventory.json').read_text())['files']
broken=[];stale=[]
for file in inventory:
 path=ROOT/file['path']
 if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=file['sha256']:stale.append(file['path'])
for path in D.glob('*.md'):
 for value in re.findall(r'\[[^\]]*\]\(([^)]+)\)',path.read_text()):
  if re.match(r'\w+://',value) or value.startswith(('#','mailto:')):continue
  target=unquote(value.split('#')[0]).strip('<>')
  if target and not (path.parent/target).exists():broken.append({'file':path.name,'target':target})
for path in [ROOT/'tools/index_pipeline.py',ROOT/'tools/validate_pipeline.py']:ast.parse(path.read_text())
report={'validated_on':datetime.now(timezone.utc).date().isoformat(),'files_indexed':len(inventory),'source_lines_indexed':sum(f['lines'] for f in inventory),'declaration_candidates':sum(len(f['symbols']) for f in inventory),'broken_local_links':broken,'stale_source_fingerprints':stale,'inventory_tool_parses':True,'runtime_changes_during_implementation':True,'test_results':'See staged-validation.json for current runtime suites; historical original review is in the preserved archive.','ok':not broken and not stale}
(D/'validation.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));raise SystemExit(0 if report['ok'] else 1)
