// Capability boundary for the repository helpers, not same-user OS isolation.
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
export const PACKETS_ONLY_MESSAGE = 'Packets-only mode: find jobs and prepare local documents; application accounts, form filling, uploads and sending are disabled.';
export function workflowPolicy(root) {
  const file = join(root, 'config/workflow-policy.json');
  try { lstatSync(file); } catch (error) {
    // Absent policy fails closed: legacy automation needs an explicit {"mode":"applications"} file.
    if (error.code === 'ENOENT') return { mode: 'packets_only', configured: false, valid: true };
    return { mode: 'packets_only', configured: true, valid: false };
  }
  try {
    const policy = JSON.parse(readFileSync(file, 'utf8'));
    if (!policy || Array.isArray(policy) || !['packets_only', 'applications'].includes(policy.mode)) throw new Error('Invalid mode');
    return { mode: policy.mode, configured: true, valid: true };
  } catch { return { mode: 'packets_only', configured: true, valid: false }; }
}
export const applicationAutomationAllowed = root => workflowPolicy(root).mode === 'applications';
export function assertApplicationAutomation(root) {
  if (!applicationAutomationAllowed(root)) throw Object.assign(new Error(PACKETS_ONLY_MESSAGE), { code: 'packets_only' });
}
export const EXTERNAL_APPLICATION_ACTS = new Set(['prepare', 'confirm', 'send', 'send-back', 'fix', 'fixed', 'allow', 'did', 'answered', 'retry', 'fix-them', 'looks-sent']);
// Contact/people search is outside the packet product (AGENTS.md): refused unless legacy automation is explicit.
export const PEOPLE_SEARCH_ACTS = new Set(['find-people', 'found-person']);
