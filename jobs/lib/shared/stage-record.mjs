// Durable diagnostics for local stages, separate from protected accepted-job state.
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { paths } from '../root.mjs';
import { writeAtomic } from '../store/atomic.mjs';
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const STAGES = ['preflight', 'writing-review', 'revision', 'stories', 'fit-diagnostics', 'jobspy-import', 'document-validation'];
export async function recordStage({ root, name, inputs, operation, now = () => new Date() }) {
  if (!STAGES.includes(name) || typeof operation !== 'function') throw new Error('Unknown stage or missing operation');
  const id = randomUUID(), file = join(paths(root).work, 'pipeline', `${id}.json`);
  const record = { version: 1, id, name, status: 'running', startedAt: now().toISOString(), inputSha256: sha(inputs) };
  writeAtomic(file, JSON.stringify(record, null, 2) + '\n');
  let result;
  try {
    result = await operation();
    record.status = result?.ok === false || result?.valid === false || result?.verdict === 'block' || result?.readyForLocalPreparation === false ? 'blocked' : 'passed';
    if (record.status === 'passed' && result?.status === 'partial') record.status = 'partial';
    record.outputSha256 = sha(result);
  } catch (error) {
    record.status = 'failed';
    // Avoid persisting arbitrary exception messages that could contain profile values.
    record.error = 'Stage execution failed; inspect the local command error';
    record.finishedAt = now().toISOString();writeAtomic(file, JSON.stringify(record, null, 2) + '\n');
    throw error;
  }
  record.finishedAt = now().toISOString();writeAtomic(file, JSON.stringify(record, null, 2) + '\n');
  return { stage: record, result, recordPath: file };
}
