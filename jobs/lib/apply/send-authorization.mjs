// Helper-level Send check: not same-user OS isolation, DOM verification or raw-click interception.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { verifyDocumentManifest } from '../cv/document-validation.mjs';
import { join, resolve } from 'node:path';
import { applicationAutomationAllowed, PACKETS_ONLY_MESSAGE } from '../shared/workflow-policy.mjs';
import { paths } from '../root.mjs';
import { readEpoch } from '../store/stamp.mjs';
import { artifactSnapshot, artifactsReadable } from './artifacts.mjs';
import { sheetOf, sheetPairs } from './sheet.mjs';
export const verifierFile = (root) => join(paths(root).morrow, 'send-verifier.pem');
const payload = (g) => JSON.stringify({ version: g.version, num: g.num, epoch: g.epoch, sheet: g.sheet, answers: g.answers, artifacts: g.artifacts, mac: g.mac, at: g.at });
export function signSendGrant(grant, key) {
  const seed = createHash('sha256').update(`jobless-people/send-signature/v1\0${key}`).digest();
  const privateKey = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
  const signed = { ...grant, version: 1 };
  return { grant: { ...signed, signature: sign(null, Buffer.from(payload(signed)), privateKey).toString('base64') }, publicKey: createPublicKey(privateKey).export({ format: 'pem', type: 'spki' }).toString() };
}
export function validateSendGrant(grant, run, job, { root = job?._root } = {}) {
  const no = (why) => ({ ok: false, why });
  if (root && !applicationAutomationAllowed(root)) return no(PACKETS_ONLY_MESSAGE);
  if (!grant) return no('No Send stands.');
  if (!root) return no('No application root is available.');
  if (grant.version !== 1 || grant.num !== Number(job.num) || typeof grant.signature !== 'string' || !Array.isArray(grant.answers)) return no('This Send needs a new review and Send from the phone.');
  try {
    const publicKey = readFileSync(verifierFile(root), 'utf8');
    if (!verify(null, Buffer.from(payload(grant)), publicKey, Buffer.from(grant.signature, 'base64'))) return no('The Send signature is invalid.');
  } catch { return no('The Send signature could not be verified.'); }
  if (grant.epoch !== readEpoch(root)) return no('This Send belongs to an older job store. Review the job again.');
  if (run.submitted || run.pendingSubmit) return no('A submission is already recorded or awaiting confirmation; reconcile it before any new Submit.');
  const artifacts = artifactSnapshot(run, job, { root });
  if (!artifactsReadable(artifacts)) return no('An application document is missing, unreadable or outside this job.');
  if (JSON.stringify(grant.artifacts) !== JSON.stringify(artifacts)) return no('The application documents changed after review. Open the job again.');
  const sheet = sheetOf(run, job, { root });
  if (grant.sheet !== sheet.hash || JSON.stringify(grant.answers) !== JSON.stringify(sheetPairs(sheet.questions))) return no('The reviewed answers changed. Open the job again.');
  let requireValidatedPdf = false;
  const policyPath = join(root, 'config', 'document-policy.json');
  if (existsSync(policyPath)) {
    try {
      const policy = JSON.parse(readFileSync(policyPath, 'utf8'));
      if (!policy || Array.isArray(policy) || typeof policy.requireValidatedPdf !== 'boolean') throw new Error('Invalid document policy');
      requireValidatedPdf = policy.requireValidatedPdf;
    } catch { return no('The document validation policy is invalid. Repair it before sending.'); }
  }
  const unchecked = ['live-browser-form', 'uploaded-byte-receipt'];
  for (const [kind, item, extension] of [['resume', artifacts.resume, 'tex'], ['letter', artifacts.coverLetter, 'html']]) {
    if (!item) continue;
    const dir = paths(root).job(job.num);
    const manifest = join(dir, `${kind}.validation.json`);
    if (!existsSync(manifest)) {
      if (requireValidatedPdf) return no(`The ${kind} needs a passed document validation record before sending.`);
      unchecked.push(`${kind}-validation-manifest`); continue;
    }
    try {
      verifyDocumentManifest(JSON.parse(readFileSync(manifest, 'utf8')), {
        source: join(dir, `${kind}.${extension}`), pdf: resolve(root, item.path), root, kind,
      });
    } catch { return no(`The ${kind} validation record is invalid or stale. Validate the document and review it again.`); }
  }
  return { ok: true, artifacts, unchecked };
}
