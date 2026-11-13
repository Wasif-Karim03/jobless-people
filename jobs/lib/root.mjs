// The one root every entry point reads and writes under: JOB_SEARCH_ROOT, or this checkout. Data paths
// are built from it here and nowhere else (tests/root-guard.test.mjs holds the rest of the code to that).

import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const rootOf = (root) => resolve(root || process.env.JOB_SEARCH_ROOT || CHECKOUT);

// Every path the store owns, under one root.
export function paths(root) {
  const r = rootOf(root);
  const data = join(r, 'data');
  const jobs = join(data, 'jobs');
  return {
    root: r,
    data,
    jobs,
    job: (n) => join(jobs, String(n)),
    archive: join(data, 'archive'),
    archived: (n) => join(data, 'archive', String(n)),
    counter: join(jobs, '.counter'),
    changed: join(jobs, '.changed'),
    epoch: join(jobs, '.epoch'),
    viewHash: join(jobs, '.view'),
    lock: join(data, 'store'), // the lock dir is data/store.lock
    people: join(data, 'people.tsv'),
    memory: join(data, 'memory.jsonl'),
    view: join(data, 'applications.md'),
    duet: join(data, 'duet'),
    // The migration from career-ops: the old-to-new number map, and the plan it was built from.
    oldToNew: join(data, 'old-to-new.tsv'),
    migrate: join(data, 'migrate'),
    // Shared files beside the jobs (not owned by the store's one rule): his answers, the apply accounts,
    // site lessons, learned form answers, and the companion's exchange folder.
    answers: join(data, 'answers.json'),
    accounts: join(data, 'accounts.tsv'),
    sites: join(data, 'sites'),
    learned: join(data, 'apply-answers.tsv'),
    morrow: join(data, 'morrow'),
    // Scratch for one job's resume and letter before `job file` takes them in: data/work/<n>/.
    work: join(data, 'work'),
    // Terms that must never be committed (names, places, employers), one per line: scripts/onboard/private-scan.mjs.
    privateTerms: join(data, 'private-terms.txt'),
    // The scanner's own files: its seen log (not the dedupe: that is the store and the memory), its run
    // log, the boards' health and cache, the companies he never wants, and the last run's new postings.
    scan: join(data, 'scan'),
    scanHistory: join(data, 'scan', 'history.tsv'),
    scanRuns: join(data, 'scan', 'runs.tsv'),
    portalHealth: join(data, 'scan', 'portal-health.tsv'),
    blacklist: join(data, 'scan', 'blacklist.md'),
    scanFound: join(data, 'scan', 'found.tsv'),
    scanCache: join(data, 'scan', 'cache'),
    // His config, beside data/: profile, the boards to scan, the CV and its facts.
    profile: join(r, 'config', 'profile.yml'),
    portals: join(r, 'config', 'portals.yml'),
    portalsLocal: join(r, 'config', 'portals.local.yml'),
    cvFacts: join(r, 'config', 'cv-facts.json'),
    duetTemplates: join(r, 'config', 'duet'),
    cv: join(r, 'cv.md'),
  };
}

// "Now" for every rule that counts days: JOB_SEARCH_NOW (an ISO time) stands in for tests.
export const nowOf = (now) => now || (process.env.JOB_SEARCH_NOW ? new Date(process.env.JOB_SEARCH_NOW) : new Date());

// A date where he is (Eastern for him), as YYYY-MM-DD.
export const localDay = (d) => new Date(d).toLocaleDateString('en-CA');
