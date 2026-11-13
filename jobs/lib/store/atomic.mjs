// Temp-then-rename writes: a reader sees the old file or the new one, never half of one. A rename that
// meets EPERM, EBUSY or EACCES (another process holding the file) is tried again.

import { mkdirSync, renameSync, rmSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { randomUUID } from 'crypto';

const BUSY = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RETRIES = 8;

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function renameWithRetry(from, to, rename = renameSync) {
  for (let i = 0; ; i++) {
    try {
      return rename(from, to);
    } catch (e) {
      if (!BUSY.has(e?.code) || i >= RETRIES) throw e;
      pause(10 * 2 ** Math.min(i, 5));
    }
  }
}

// `rename` is for tests that inject a failure between the temp write and the rename. The file is its owner's
// alone (0600), and so is any folder made for it (0700); a file already there keeps its mode until rewritten.
export function writeAtomic(path, data, { rename = renameSync, mode = 0o600 } = {}) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    writeFileSync(temp, data, { mode });
    renameWithRetry(temp, path, rename);
  } catch (e) {
    rmSync(temp, { force: true });
    throw e;
  }
}
