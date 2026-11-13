// The boards to scan: config/portals.yml (shared) with config/portals.local.yml (the person's own,
// gitignored) laid over it. Maps merge key by key; a list or a value in the overlay replaces the shared one.

import { existsSync, readFileSync } from 'fs';
import * as yaml from 'js-yaml';
import { paths, rootOf } from '../root.mjs';

const isMap = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

export function mergeOverlay(base, over) {
  if (!isMap(base) || !isMap(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isMap(out[k]) && isMap(v) ? mergeOverlay(out[k], v) : v;
  return out;
}

function read(file) {
  try { return yaml.load(readFileSync(file, 'utf8')) ?? {}; }
  catch (e) { throw new Error(`${file}: ${e.message}`); }
}

// portals.yml with the overlay on top; {} for a missing portals.yml. Throws "<path>: <yaml message>".
export function loadPortals(root = rootOf()) {
  const p = paths(root);
  const base = existsSync(p.portals) ? read(p.portals) : {};
  return existsSync(p.portalsLocal) ? mergeOverlay(base, read(p.portalsLocal)) : base;
}
