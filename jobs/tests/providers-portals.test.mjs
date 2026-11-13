// Every board config/portals.yml turns on has a provider here (only the boards it names were carried
// over), or is a websearch entry the scan hands to an agent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as yaml from 'js-yaml';
import { ROOT } from './helpers.mjs';
import { loadProviders, resolveProvider } from '../providers/_registry.mjs';

test('every enabled portals.yml entry resolves to a provider', async () => {
  const portals = yaml.load(readFileSync(join(ROOT, 'config', 'portals.yml'), 'utf8'));
  const providers = await loadProviders(join(ROOT, 'providers'));
  const entries = [...(portals.tracked_companies || []), ...(portals.job_boards || [])].filter(e => e && e.enabled !== false);
  assert.ok(entries.length > 0);
  const missing = entries.filter(e => e.scan_method !== 'websearch' && !resolveProvider(e, providers)).map(e => e.name);
  assert.deepEqual(missing, []);
});
