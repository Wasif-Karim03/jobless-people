import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { processIdentity, stopRecordedProcess } from '../lib/packets/process-identity.mjs';

async function fixture(ignoreTerm = false) {
  const child = spawn(process.execPath, ['-e', `${ignoreTerm ? "process.on('SIGTERM',()=>{});" : ''}process.stdout.write('ready');setInterval(()=>{},1000)`], {
    detached: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  await Promise.race([once(child.stdout, 'data'), once(child, 'error').then(([e]) => Promise.reject(e)), new Promise((_, reject) => { const timer=setTimeout(()=>reject(Error('Fixture did not start')),5000);timer.unref(); })]);
  const closed = once(child, 'close');
  return { child, closed, record: { pid: child.pid, ...processIdentity(child.pid) }, async cleanup() {
    if (child.exitCode === null && child.signalCode === null) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }
    await closed;
  }};
}

test('worker identity is stable within the current boot and excludes arguments/environment', () => {
  const a=processIdentity(),b=processIdentity();
  assert.deepEqual(a,b);assert.deepEqual(Object.keys(a).sort(),['boot','started']);
  assert.equal(typeof a.boot,'string');assert.ok(a.boot.length);assert.equal(typeof a.started,'string');assert.ok(a.started.length);
  assert.throws(()=>processIdentity(-1),{code:'EINVAL'});
});

test('wrong boot or start identity never terminates a live unrelated group', async () => {
  const f=await fixture(true);
  try {
    assert.equal(await stopRecordedProcess({...f.record,boot:'different-boot'},{graceMs:30}),false);
    assert.equal(await stopRecordedProcess({...f.record,started:'different-start'},{graceMs:30}),false);
    assert.equal(f.child.exitCode,null);assert.equal(f.child.signalCode,null);
    assert.deepEqual(processIdentity(f.child.pid),{boot:f.record.boot,started:f.record.started});
  } finally { await f.cleanup(); }
});

test('matching detached worker receives graceful termination and then is absent', async () => {
  const f=await fixture();
  try {
    assert.equal(await stopRecordedProcess(f.record,{graceMs:1000}),true);
    await f.closed;assert.equal(f.child.signalCode,'SIGTERM');
    assert.equal(await stopRecordedProcess(f.record,{graceMs:20}),false);
  } finally { await f.cleanup(); }
});

test('SIGTERM-ignoring worker is forcibly terminated after bounded grace', async () => {
  const f=await fixture(true);
  try {
    const begin=Date.now();assert.equal(await stopRecordedProcess(f.record,{graceMs:80}),true);
    await f.closed;assert.equal(f.child.signalCode,'SIGKILL');assert.ok(Date.now()-begin<3000);
  } finally { await f.cleanup(); }
});

test('invalid records and the current coordinator cannot be terminated',async()=>{
  for(const record of [null,{}, {pid:-1,boot:'x',started:'y'}, {pid:process.pid,...processIdentity()}])assert.equal(await stopRecordedProcess(record),false);
  const f=await fixture(true);
  try{await assert.rejects(stopRecordedProcess(f.record,{graceMs:-1}),/grace/);assert.equal(f.child.signalCode,null)}finally{await f.cleanup()}
});
