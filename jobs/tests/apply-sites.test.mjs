// tests/apply-sites.test.mjs — site logic as pure functions (lib/apply/sites.mjs): where a job's form is, and its tab's id.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert/strict';
const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
import { SITES } from '../lib/apply/sites.mjs';

console.log('\napply sites — lib/apply/sites.mjs');
ok('company-page Greenhouse links open the embed form: board or gh_board, plus the job id', () => {
  const f = SITES.greenhouse.formUrl;
  const want = 'https://job-boards.greenhouse.io/embed/job_app?for=urbancompass&token=8202202';
  assert.equal(f('https://www.compass.com/careers/?gh_jid=8202202&gh_board=urbancompass'), want);
  assert.equal(f('https://x.com/careers?gh_jid=8202202&board=urbancompass'), want);
  assert.equal(f('https://abnormal.ai/careers/jobs/8001641003?gh_jid=8001641003'), 'https://abnormal.ai/careers/jobs/8001641003?gh_jid=8001641003');
  assert.equal(f('https://job-boards.greenhouse.io/acme/jobs/123456#app'), 'https://job-boards.greenhouse.io/acme/jobs/123456');
});

ok('generic marker: a query id names the job when every posting shares the path (#829, #1328; UKG)', () => {
  const m = (u) => SITES.generic.marker(u);
  assert.equal(m('https://statejobs.ny.gov/public/vacancyDetailsView.cfm?id=227354'), 'id=227354');
  assert.notEqual(m('https://statejobs.ny.gov/public/vacancyDetailsView.cfm?id=227354'), m('https://statejobs.ny.gov/public/vacancyDetailsView.cfm?id=227134'));
  assert.equal(m('https://recruiting.ultipro.com/PAR1035PPTL/JobBoard/e104637a-c3c6-4682-96d2-d7cc2662dc13/OpportunityDetail?opportunityId=1f500b28-076a-44e0-acb0-9650b6fb3b50'), 'opportunityId=1f500b28-076a-44e0-acb0-9650b6fb3b50');
  assert.equal(m('https://careers.example.com/jobs/data-analyst-12345?utm_source=x&gclid=abc123'), 'data-analyst-12345', 'tracking ids are not the job');
});
