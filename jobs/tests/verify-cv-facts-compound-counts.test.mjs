import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { metricClaims, auditClaims, verifyFacts } from '../scripts/cv/verify-cv-facts.mjs';

test('compound benchmark counts are actually extracted and compare with plural prose', () => {
  assert.deepEqual([...metricClaims('Built a 67-example benchmark and a 9-sample suite.')], ['67 examples','9 samples']);
  assert.deepEqual(auditClaims('Used a 67-example benchmark.', 'Curated 67 examples.').invented, []);
  assert.deepEqual(auditClaims('Used a 68-example benchmark.', 'Curated 67 examples.').invented, ['68 examples']);
  assert.deepEqual(auditClaims('Ran a 10-test suite.', 'Ran a 9-test suite.').invented, ['10 tests']);
});
test('compound benchmark coverage passes supported claims and blocks inflated claims without exemptions', () => {
  const root=mkdtempSync(join(tmpdir(),'compound-facts-'));
  try {
    mkdirSync(join(root,'config'));
    writeFileSync(join(root,'cv.md'),'Built a 67-example benchmark and 9-example regression suite.');
    writeFileSync(join(root,'config/cv-facts.json'),'{}');
    const opts={cwd:root,sourcePaths:['cv.md'],configPath:'config/cv-facts.json'};
    const good=verifyFacts('Built a 67-example benchmark and 9-example regression suite.',opts);
    assert.equal(good.verdict,'pass');assert.equal(good.coverage,null);
    const bad=verifyFacts('Built a 670-example benchmark and 90-example regression suite.',opts);
    assert.equal(bad.verdict,'block');assert.deepEqual(bad.invented,['670 examples','90 examples']);
  } finally {rmSync(root,{recursive:true,force:true});}
});
