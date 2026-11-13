#!/usr/bin/env python3
"""Summarize completed local test logs. Fails if any required suite lacks a passing result."""
import hashlib,json,re,tarfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def read(name):return (ROOT/'checks'/name).read_text()
def count(pattern,text):
 hits=re.findall(pattern,text)
 if not hits:raise ValueError('Expected completed test result missing: '+pattern)
 return int(hits[-1])
jobs=read('staged-final-jobs.log');mac=read('submission-agent-mac.log');relay=read('staged-relay-tests.log');ios=read('staged-ios-cache-tests.log')
results={
 'jobs':{'passed':count(r'(\d+) passed, 0 failed',jobs),'failed':0,'log':'checks/staged-final-jobs.log'},
 'mac':{'passed':count(r'Ran (\d+) tests',mac),'failed':0,'log':'checks/submission-agent-mac.log','notes':'Inherited unclosed-stream ResourceWarnings; suite passed.'},
 'relay':{'passed':count(r'ℹ pass (\d+)',relay),'failed':count(r'ℹ fail (\d+)',relay),'log':'checks/staged-relay-tests.log'},
 'ios':{'passed':count(r'Test run with (\d+) tests',ios),'failed':0,'log':'checks/staged-ios-cache-tests.log'}}
if not re.search(r'^OK\s*$',mac,re.M) or '** TEST SUCCEEDED **' not in ios or results['relay']['failed']:raise ValueError('A suite did not pass')
current=json.loads((ROOT/'docs/pipeline/source-inventory.json').read_text())['files']
with tarfile.open(ROOT/'research/snapshots/pipeline-2026-11-09.tar.gz') as t:baseline=json.loads(t.extractfile('pipeline/source-inventory.json').read())['files']
old={f['path']:f['sha256'] for f in baseline}
changed=[f['path'] for f in current if f['path'] in old and old[f['path']]!=f['sha256']]
new=[f['path'] for f in current if f['path'] not in old]
readiness=json.loads(read('staged-preflight.json'))
report={'validated_on':'2026-11-09','status':'local regression suites passed',**results,
 'integration':'Synthetic discovery -> evidence coverage -> real Chromium PDF -> local extraction -> checked filing -> recorded form review -> signed Send preflight -> post-review substitution rejection. No live submission.',
 'independent_agent_regressions':['PDF-only invented claims','Blocked manifest with flipped top-level flag','Finite PDF coverage','Malformed personal YAML diagnostic privacy','Negation/ownership relocation','Currency/tool changes','Partial source failures','Same-path document substitution','Signed grant tampering and epoch changes','Changed phone review cache/in-flight response invalidation'],
 'readiness':{'readyForLocalPreparation':readiness['readyForLocalPreparation'],'blockedStages':[s['name'] for s in readiness['stages'] if s['status']=='blocked'],'log':'checks/staged-preflight.json'},
 'physical_iphone':'Currently unavailable to devicectl; this update has not been reinstalled on the physical phone.',
 'source_inventory_changes':{'changed':changed,'new':new},
 'scope':'Local fixture/browser/simulator tests. No live search, applications, model/paid requests, account/mail access, relay deployment or unrelated frontend redesign.',
 'limitations':['No comprehensive raw-browser action interception','No authenticated live DOM/upload-byte receipt','Lexical checks cannot prove semantic truth','PDF geometry and hyperlink destinations remain unchecked','Personal setup/compiler/pairing missing'],
 'log_sha256':{r['log']:hashlib.sha256((ROOT/r['log']).read_bytes()).hexdigest() for r in results.values()}}
(ROOT/'docs/pipeline/staged-validation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k in ['status','jobs','mac','relay','ios','readiness']},indent=2))
