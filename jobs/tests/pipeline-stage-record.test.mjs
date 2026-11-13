import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordStage } from '../lib/shared/stage-record.mjs';

test('stage ledger distinguishes passed, blocked and failed and stores no input values', async () => {
  const root = mkdtempSync(join(tmpdir(), 'stage-record-'));
  try {
    const secret = 'PRIVATE-SYNTHETIC-INPUT';
    const a = await recordStage({ root, name: 'revision', inputs: { secret }, operation: () => ({ verdict: 'pass' }) });
    const b = await recordStage({ root, name: 'revision', inputs: {}, operation: () => ({ verdict: 'block' }) });
    assert.equal(a.stage.status, 'passed');assert.equal(b.stage.status, 'blocked');
    assert.equal(readFileSync(a.recordPath, 'utf8').includes(secret), false);
    await assert.rejects(recordStage({ root, name: 'revision', inputs: {}, operation: () => { throw new Error(secret); } }), /PRIVATE/);
    const records = readdirSync(join(root, 'data/work/pipeline')).map(x => JSON.parse(readFileSync(join(root, 'data/work/pipeline', x))));
    assert.equal(records.filter(x => x.status === 'failed').length, 1);assert.equal(JSON.stringify(records).includes(secret), false);
    await assert.rejects(recordStage({ root, name: '../../arbitrary', inputs: {}, operation: () => true }), /Unknown stage/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
