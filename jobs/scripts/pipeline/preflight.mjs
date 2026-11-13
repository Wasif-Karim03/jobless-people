#!/usr/bin/env node
// Read-only readiness. Reports key/file presence, never profile values, credentials or account contents.
import { existsSync, readFileSync, accessSync, constants } from 'node:fs';
import { chromium } from 'playwright';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { workflowPolicy } from '../../lib/shared/workflow-policy.mjs';
import { rootOf } from '../../lib/root.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { checkPersonalLayer } from '../onboard/check.mjs';

const executable = command => {
  const result = spawnSync(command, ['--version'], { encoding: 'utf8', timeout: 5000, stdio: 'ignore' });
  return !result.error && result.status === 0;
};
const bundledBrowserAvailable = () => {
  try { accessSync(chromium.executablePath(), constants.X_OK); return true; } catch { return false; }
};
export function preflight({ root = rootOf(), companionHome = join(homedir(), '.jobless-people'), available = executable, rendererAvailable = bundledBrowserAvailable } = {}) {
  const personal = checkPersonalLayer(root);
  const stages = [];
  const workflow = workflowPolicy(root);
  const packetsOnly = workflow.mode === 'packets_only';
  stages.push({ name: 'workflow-policy', status: workflow.valid ? 'passed' : 'blocked', mode: workflow.mode });
  stages.push({ name: 'personal-inputs', status: personal.problems.length ? 'blocked' : 'passed', problems: personal.problems, notes: personal.notes });
  let policy;
  try {
    policy = JSON.parse(readFileSync(join(root, 'config/document-policy.json'), 'utf8'));
    if (policy.requireValidatedPdf !== true) throw new Error('Validated PDF filing is not required');
    for (const key of ['maxResumePages', 'maxLetterPages']) {
      if (policy[key] != null && (!Number.isInteger(policy[key]) || policy[key] < 1)) throw new Error('Invalid document page limit');
    }
    stages.push({ name: 'document-policy', status: 'passed' });
  } catch { stages.push({ name: 'document-policy', status: 'blocked', problems: ['Missing, invalid or disabled config/document-policy.json'] }); }
  stages.push({ name: 'node-runtime', status: Number(process.versions.node.split('.')[0]) >= 24 ? 'passed' : 'blocked' });
  const latex = available('tectonic') || available('pdflatex');
  stages.push({ name: 'resume-compiler', status: latex ? 'passed' : 'blocked' });
  let renderer = false;
  try { renderer = rendererAvailable() === true; } catch { /* an unusable browser is blocked */ }
  stages.push({ name: 'letter-renderer', status: renderer ? 'passed' : 'blocked', notes: ['Executable presence only; render and validate a document to verify Chromium works'] });
  const pdf = available('pdftotext') || (process.platform === 'darwin' && available('/usr/bin/swift'));
  stages.push({ name: 'pdf-text-extraction', status: pdf ? 'passed' : 'blocked', notes: ['Executable detection only; validate a generated document to establish extraction works'] });
  stages.push({ name: 'claude-cli', status: packetsOnly ? 'not-required' : available('claude') ? 'passed' : 'blocked', notes: ['Executable detection does not establish login or model access'] });
  const missing = ['secret', 'relay', 'door'].filter(name => !existsSync(join(companionHome, name)));
  stages.push({ name: 'companion-configuration', status: packetsOnly ? 'not-required' : missing.length ? 'blocked' : 'passed', missing, notes: ['Presence only; connectivity/authentication not tested'] });
  stages.push({ name: 'live-connectivity', status: 'not-tested', notes: ['No relay, account, mail or employer requests made'] });
  return { version: 1, workflowMode: workflow.mode, readyForLocalPreparation: stages.filter(s => s.name !== 'live-connectivity').every(s => ['passed', 'not-required'].includes(s.status)), stages };
}
if (isMainModule(import.meta.url)) {
  try { const result = preflight(); console.log(JSON.stringify(result, null, 2)); process.exitCode = result.readyForLocalPreparation ? 0 : 1; }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
