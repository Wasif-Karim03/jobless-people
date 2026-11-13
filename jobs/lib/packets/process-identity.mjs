// Private worker recovery by boot/process identity; never reads a command line.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

let boot;
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const missing = () => Object.assign(new Error('Recorded worker process is no longer present.'), { code: 'ESRCH' });
const validPid = pid => Number.isInteger(pid) && pid > 1 && pid <= 0x7fffffff;

/** Identity of a live PID, without arguments/environment. Missing PIDs throw ESRCH. */
export function processIdentity(pid = process.pid) {
  if (!validPid(pid)) throw Object.assign(new Error('Invalid worker process ID.'), { code: 'EINVAL' });
  if (process.platform === 'darwin') {
    boot ||= execFileSync('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid'], {
      encoding: 'utf8', timeout: 3000, maxBuffer: 4096, stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    let started;
    try {
      started = execFileSync('/bin/ps', ['-p', String(pid), '-o', 'lstart='], {
        encoding: 'utf8', timeout: 3000, maxBuffer: 4096, stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch (error) {
      if (error.status === 1) throw missing();
      throw error;
    }
    if (!boot || !started) throw missing();
    return { boot, started };
  }
  if (process.platform === 'linux') {
    boot ||= readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
    let stat;
    try { stat = readFileSync(`/proc/${pid}/stat`, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') throw missing(); throw error; }
    // comm may contain spaces/parentheses. Tokens after the final ')' begin at
    // field3; starttime is field22, so its index in that tail is19.
    const tail = stat.slice(stat.lastIndexOf(')') + 1).trim().split(/\s+/);
    const ticks = tail[19];
    if (!boot || !/^\d+$/.test(ticks || '') || tail[0] === 'Z') throw missing();
    return { boot, started: `ticks:${ticks}` };
  }
  throw Object.assign(new Error('Worker process identity is supported on macOS and Linux.'), { code: 'ENOTSUP' });
}

function matches(record) {
  try {
    const identity = processIdentity(record.pid);
    return identity.boot === record.boot && identity.started === record.started;
  } catch (error) {
    if (error.code === 'ESRCH' || error.code === 'ENOENT') return false;
    throw error;
  }
}

function signalGroup(record, signal) {
  // No individual-PID fallback: only recorded detached process-group leaders
  // are eligible. Every signal is preceded by a fresh identity check.
  if (!matches(record)) return false;
  try { process.kill(-record.pid, signal); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

async function changedBefore(record, deadline) {
  while (matches(record)) {
    const left = deadline - Date.now();
    if (left <= 0) return false;
    await pause(Math.min(40, left));
  }
  return true;
}

/**
 * Stop one recorded detached worker group only while its live identity matches.
 * false: absent/reused/invalid PID or no matching process group. true: a matched
 * group was signalled and its leader exited. Permission/termination errors throw.
 * This is best-effort identity checking, not an atomic OS process capability.
 */
export async function stopRecordedProcess(record, { graceMs = 3000 } = {}) {
  if (!record || !validPid(record.pid) || record.pid === process.pid ||
      typeof record.boot !== 'string' || !record.boot || typeof record.started !== 'string' || !record.started) return false;
  if (!Number.isFinite(graceMs) || graceMs < 0 || graceMs > 60000) throw new Error('Invalid worker termination grace period.');
  if (!signalGroup(record, 'SIGTERM')) return false;
  if (await changedBefore(record, Date.now() + graceMs)) return true;
  if (!signalGroup(record, 'SIGKILL')) return true;
  if (!await changedBefore(record, Date.now() + 2000)) throw new Error('Recorded worker did not stop after forced termination.');
  return true;
}
