// Duet's board in the clone (docs/duet.md, tracking/): job number → stage, read leniently because Duet
// writes it by hand. A stage: line in tracking/jobs/<n>.md wins over the board. Read-only.

import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const NUMBER_HEADERS = new Set(['number', '#', 'job', 'job #', 'job number', 'no', 'no.', 'num']);
const STAGE_HEADERS = new Set(['stage', 'status']);

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return null; } };
const header = (cell) => cell.replace(/[*`_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const firstNumber = (cell) => { const m = String(cell).match(/\d+/); return m ? Number(m[0]) : null; };
export const stageWord = (text) => { const m = String(text).replace(/[*`_[\]]/g, ' ').match(/[a-z]+/i); return m ? m[0].toLowerCase() : null; };

// A table row's cells, split on pipes that aren't escaped.
function cells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map(c => c.trim());
}

// The first markdown table with a number column and a stage column, by header name.
export function parseBoard(text) {
  const lines = String(text || '').split('\n');
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].trim().startsWith('|') || !/^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) continue;
    const heads = cells(lines[i]).map(header);
    const numAt = heads.findIndex(h => NUMBER_HEADERS.has(h));
    const stageAt = heads.findIndex(h => STAGE_HEADERS.has(h));
    if (numAt < 0 || stageAt < 0) continue;
    const board = new Map();
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j++) {
      const row = cells(lines[j]);
      const num = firstNumber(row[numAt] ?? '');
      const stage = stageWord(row[stageAt] ?? '');
      if (num != null && stage) board.set(num, stage);
    }
    return board;
  }
  return new Map();
}

// A job file's stage: a "stage:" line before its first "## " heading.
export function jobFileStage(text) {
  for (const line of String(text || '').split('\n')) {
    if (line.startsWith('## ')) break;
    const m = line.match(/^[\s\-*]*stage[\s*_]*:[\s*_]*(.+)$/i);
    if (m) return stageWord(m[1]);
  }
  return null;
}

export function readBoard(cloneDir) {
  const board = parseBoard(read(join(cloneDir, 'tracking', 'board.md')));
  let files = [];
  try { files = readdirSync(join(cloneDir, 'tracking', 'jobs')); } catch { /* no job files yet */ }
  for (const name of files) {
    const num = name.match(/^(\d+).*\.md$/)?.[1];
    const stage = num && jobFileStage(read(join(cloneDir, 'tracking', 'jobs', name)));
    if (stage) board.set(Number(num), stage);
  }
  return board;
}

export const isOpen = (stage) => stage !== 'closed';
