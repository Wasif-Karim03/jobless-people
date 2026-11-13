import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ycHiringCompanies, ycCompanyJobs, ycJobDetail, ycPageProps, relativeAgeMs, minExperienceYears } from '../lib/scan/yc-jobs.mjs';
import { simplifyOffer, simplifyOffers } from '../lib/scan/simplify.mjs';
import { isStaffingAgency } from '../lib/scan/staffing.mjs';
import { screenOffers, parseArgs, collect, YC_ENGINEERING_TITLE } from '../scripts/scan/startup-sources-scan.mjs';
import { linkedinJobDetail, parsePosting } from '../lib/packets/postings.mjs';

const NOW = new Date('2026-11-13T12:00:00Z');
const page = props => `<html><body><div id="app" data-page="${JSON.stringify({ component: 'X', props }).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div></body></html>`;
const ycJob = (over = {}) => ({ id: 1, title: 'Software Engineer', url: '/companies/fictional-robots/jobs/AbC123-software-engineer', location: 'New York, NY, US', type: 'Full-time', role: 'eng', minExperience: 'Any (new grads ok)', visa: 'Will sponsor', salaryRange: '$120K - $150K', companyName: 'Fictional Robots', companyBatchName: 'S24', lastActive: '4 days', createdAt: 'about 1 month', ...over });
const company = { slug: 'fictional-robots', name: 'Fictional Robots', batch: 'S24', teamSize: 12, tags: ['Robotics'] };

test('YC hiring list keeps active US/remote hiring companies with safe slugs only', () => {
  const rows = ycHiringCompanies([
    { slug: 'fictional-robots', name: 'Fictional Robots', isHiring: true, status: 'Active', regions: ['United States of America'], team_size: 12, batch: 'S24' },
    { slug: 'remote-co', name: 'Remote Co', status: 'Active', regions: ['Fully Remote'] },
    { slug: 'eu-only', name: 'EU Only', status: 'Active', regions: ['Europe'] },
    { slug: 'not-hiring', name: 'Paused', isHiring: false, regions: ['United States of America'] },
    { slug: 'gone', name: 'Gone', status: 'Inactive', regions: ['United States of America'] },
    { slug: '../evil', name: 'Bad slug', status: 'Active' },
    { slug: 'fictional-robots', name: 'Duplicate', status: 'Active' },
  ]);
  assert.deepEqual(rows.map(r => r.slug), ['fictional-robots', 'remote-co']);
  assert.equal(rows[0].teamSize, 12);
});

test('YC relative dates and experience are read conservatively', () => {
  assert.equal(relativeAgeMs('4 days'), 4 * 86400000);
  assert.equal(relativeAgeMs('about 1 month'), 30 * 86400000);
  assert.equal(relativeAgeMs('almost 2 years'), 2 * 365 * 86400000);
  assert.equal(relativeAgeMs('a day'), 86400000);
  assert.equal(relativeAgeMs('less than a minute'), 0);
  assert.equal(relativeAgeMs('sometime'), null);
  assert.equal(minExperienceYears('Any (new grads ok)'), 0);
  assert.equal(minExperienceYears('1+ years'), 1);
  assert.equal(minExperienceYears('3+ years'), 3);
  assert.equal(minExperienceYears(''), null);
  assert.equal(minExperienceYears(null), null);
});

test('YC company page jobs become dated rows with an explicitly approximate date and facts in the note', () => {
  const html = page({ company: { name: 'Fictional Robots' }, jobPostings: [ycJob(), ycJob({ url: '/companies/other-co/jobs/X1-y', title: 'Mismatched company' }), ycJob({ url: 'https://evil.example/x', title: 'Absolute URL' })] });
  const rows = ycCompanyJobs(html, company, { now: NOW });
  assert.equal(rows.length, 1, 'only this company\'s relative job paths are accepted');
  const [row] = rows;
  assert.equal(row.url, 'https://www.ycombinator.com/companies/fictional-robots/jobs/AbC123-software-engineer');
  assert.equal(row.posted, '2026-10-14', 'date comes from createdAt (about 1 month), not the later lastActive');
  assert.equal(ycCompanyJobs(page({ jobPostings: [ycJob({ createdAt: null })] }), company, { now: NOW })[0].posted, '2026-11-09', 'lastActive is only the fallback');
  assert.equal(row.source, 'yc-fictional-robots');
  assert.equal(row.experienceYears, 0);
  assert.match(row.note, /YC S24/); assert.match(row.note, /new grads ok/); assert.match(row.note, /approximate date/); assert.match(row.note, /Will sponsor/);
  assert.equal(ycPageProps('<div data-page="{not json"></div>'), null);
  assert.deepEqual(ycCompanyJobs('<html>no data</html>', company), []);
});

test('YC job detail page yields title and description', () => {
  const detail = ycJobDetail(page({ job: { title: 'Software Engineer', description: 'Build things. '.repeat(40), url: '/companies/fictional-robots/jobs/AbC123-software-engineer' } }));
  assert.equal(detail.title, 'Software Engineer');
  assert.ok(detail.description.length > 300);
  assert.equal(ycJobDetail(page({})), null);
});

test('Simplify rows require active, visible, dated, in-window postings and drop doctorate-only roles', () => {
  const base = { active: true, is_visible: true, url: 'https://job-boards.greenhouse.io/fictional/jobs/123?utm_source=Simplify&ref=Simplify', title: 'Software Engineer, New Grad', company_name: 'Fictional', locations: ['New York, NY', 'Remote in USA'], date_posted: Math.floor(Date.parse('2026-11-01T00:00:00Z') / 1000), category: 'Software', degrees: ["Bachelor's"] };
  const row = simplifyOffer(base, { now: NOW, sinceDays: 60 });
  assert.equal(row.url, 'https://job-boards.greenhouse.io/fictional/jobs/123', 'tracking parameters are removed');
  assert.equal(row.posted, '2026-11-01');
  assert.equal(row.location, 'New York, NY; Remote in USA');
  assert.equal(row.source, 'simplify-newgrad');
  for (const bad of [{ active: false }, { is_visible: false }, { url: 'http://insecure.example/job' }, { date_posted: 0 }, { date_posted: Math.floor(Date.parse('2026-08-01T00:00:00Z') / 1000) }, { degrees: ['PhD'] }, { title: '' }])
    assert.equal(simplifyOffer({ ...base, ...bad }, { now: NOW, sinceDays: 60 }), null, JSON.stringify(bad));
  assert.ok(simplifyOffer({ ...base, degrees: ["Bachelor's", 'PhD'] }, { now: NOW }), 'a doctorate alternative is not a doctorate-only requirement');
  assert.equal(simplifyOffers({ not: 'a list' }).length, 0);
});

test('staffing intermediaries are recognized without matching ordinary employers', () => {
  for (const name of ['SynergisticIT', 'Lumicity', 'US Tech Solutions', 'Acme Staffing Group', 'Bright Recruiting LLC', 'Jobs via Dice']) assert.equal(isStaffingAgency(name), true, name);
  for (const name of ['Fictional Robots', 'Bedrock Robotics', 'Palantir Technologies', 'Rockwell Automation', 'Deloitte', '']) assert.equal(isStaffingAgency(name), false, name);
});

test('shared screening applies title, tier, location, age, experience, type, staffing and dedup rules', () => {
  const seenCompanyRoles = new Set(), offers = [
    { url: 'https://a.example/1', company: 'A', title: 'Robotics Software Engineer', location: 'New York, NY', postedAt: +NOW, type: 'Full-time', source: 'yc-a', experienceYears: 0 },
    { url: 'https://a.example/2', company: 'B', title: 'Founding Engineer', location: 'New York, NY', postedAt: +NOW, type: 'Full-time', source: 'yc-b', experienceYears: 1 },
    { url: 'https://a.example/3', company: 'C', title: 'Founding Engineer', location: 'New York, NY', postedAt: +NOW, type: 'Full-time', source: 'yc-c', experienceYears: null },
    { url: 'https://a.example/4', company: 'D', title: 'Software Engineer', location: 'New York, NY', postedAt: +NOW, type: 'Internship', source: 'yc-d' },
    { url: 'https://a.example/5', company: 'E', title: 'Senior Software Engineer', location: 'New York, NY', postedAt: +NOW },
    { url: 'https://a.example/6', company: 'F', title: 'Software Engineer', location: 'London', postedAt: +NOW },
    { url: 'https://a.example/7', company: 'G', title: 'Software Engineer', location: 'New York, NY', postedAt: +NOW, source: 'yc-g', experienceYears: 5 },
    { url: 'https://a.example/8', company: 'SynergisticIT', title: 'Software Engineer', location: 'New York, NY', postedAt: +NOW },
    { url: 'https://a.example/9', company: 'H', title: 'Software Engineer', location: 'New York, NY', postedAt: +NOW - 90 * 86400000 },
    { url: 'https://a.example/1', company: 'A', title: 'Robotics Software Engineer', location: 'New York, NY', postedAt: +NOW },
    { url: 'https://a.example/10', company: 'Marketing Co', title: 'Marketing Manager', location: 'New York, NY', postedAt: +NOW },
    { url: 'https://a.example/11', company: 'I', title: 'Forward Deployed Engineer, Sales', location: 'New York, NY', postedAt: +NOW, type: 'Full-time', source: 'yc-i', experienceYears: 0 },
  ];
  const { kept, counts } = screenOffers(offers, {
    titleFilter: t => /software engineer|robotics/i.test(t) && !/\bsales\b/i.test(t), tierDrop: t => /senior/i.test(t), locationFilter: l => !/london/i.test(l || ''),
    postingAgeFilter: at => at != null && +NOW - at <= 60 * 86400000, seenUrls: new Set(), seenCompanyRoles, maxExperience: 2,
  });
  assert.deepEqual(kept.map(o => o.company), ['A', 'B'], 'founding titles pass only with a stated experience within the limit, and configured negatives still apply');
  assert.deepEqual(counts, { scanned: 12, title: 3, tier: 1, location: 1, age: 1, experience: 1, type: 1, staffing: 1, dupes: 1 });
  assert.ok(YC_ENGINEERING_TITLE.test('Founding Software Engineer') && !YC_ENGINEERING_TITLE.test('Founding Account Executive'));
});

test('arguments are validated', () => {
  assert.throws(() => parseArgs(['node', 'x']), /--source/);
  assert.throws(() => parseArgs(['node', 'x', '--source', 'yc', '--since', '500']), /--since/);
  assert.throws(() => parseArgs(['node', 'x', '--source', 'yc', '--bogus']), /Unknown argument/);
  assert.equal(parseArgs(['node', 'x', '--source', 'simplify']).sinceDays, 60);
});

test('YC collection stops politely with partial coverage when YC rate-limits', async () => {
  const companies = Array.from({ length: 6 }, (_, i) => ({ slug: 'co-' + i, name: 'Co ' + i, status: 'Active', regions: ['United States of America'] }));
  let pages = 0;
  const fetchImpl = async url => {
    if (url.includes('yc-oss')) return new Response(JSON.stringify(companies));
    pages++;
    if (url.includes('co-2')) return new Response('slow down', { status: 429 });
    return new Response(page({ jobPostings: [ycJob({ url: '/companies/' + url.split('/companies/')[1].split('/')[0] + '/jobs/J1-x', companyName: 'Co' })] }));
  };
  const result = await collect({ source: 'yc', concurrency: 1 }, { fetchImpl, now: NOW });
  assert.equal(result.blocked, true);
  assert.equal(result.offers.length, 2, 'pages before the 429 are kept');
  assert.equal(pages, 3, 'no further requests after the 429');
});

test('LinkedIn public job fragments verify title, open state and description', () => {
  const body = '<section><h2 class="top-card-layout__title font-sans">Software Engineer, Backend</h2><div class="show-more-less-html__markup relative">' + '<p>Build reliable services. </p>'.repeat(30) + '</div><button class="show-more-less-html__button">Show more</button></section>';
  const detail = linkedinJobDetail(body);
  assert.equal(detail.title, 'Software Engineer, Backend'); assert.equal(detail.closed, false); assert.ok(detail.description.length > 300);
  const target = { id: 'job-x', role: 'Software Engineer, Backend', url: 'https://www.linkedin.com/jobs/view/4486601950', source: { kind: 'linkedin', api: 'https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4486601950' } };
  assert.equal(parsePosting(target, { status: 200, body }, { now: NOW }).state, 'open');
  assert.equal(parsePosting(target, { status: 200, body: body.replace('</section>', '<span>No longer accepting applications</span></section>') }, { now: NOW }).state, 'closed');
  assert.match(parsePosting({ ...target, role: 'Different Role' }, { status: 200, body }, { now: NOW }).reason, /Role title changed/);
  assert.equal(parsePosting(target, { status: 200, body: '<html>sign in</html>' }, { now: NOW }).state, 'unknown');
});

test('YC job pages verify through embedded data and bind the job path', () => {
  const url = 'https://www.ycombinator.com/companies/fictional-robots/jobs/AbC123-software-engineer';
  const body = page({ job: { title: 'Software Engineer', description: 'Build robots for real customers. '.repeat(20), url: '/companies/fictional-robots/jobs/AbC123-software-engineer' } });
  const target = { id: 'job-y', role: 'Software Engineer', url, source: { kind: 'yc', api: url } };
  assert.equal(parsePosting(target, { status: 200, body }, { now: NOW }).state, 'open');
  assert.throws(() => parsePosting({ ...target, url: url.replace('AbC123', 'Other9') }, { status: 200, body }, { now: NOW }), /identity/);
  assert.equal(parsePosting(target, { status: 200, body: '<html></html>' }, { now: NOW }).state, 'unknown');
  assert.equal(parsePosting(target, { status: 404, body: '' }, { now: NOW }).state, 'closed');
});
test('re-seeing a backlog row merges source labels part by part instead of growing the field', async () => {
  const { appendToFound } = await import('../scripts/scan/scan.mjs');
  const { mkdtempSync, readFileSync } = await import('node:fs'); const { join } = await import('node:path'); const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'found-merge-')), foundPath = join(dir, 'found.tsv');
  const row = source => ({ url: 'https://job-boards.greenhouse.io/acme/jobs/1', company: 'Acme', title: 'Software Engineer', location: 'New York, NY', postedAt: Date.parse('2026-11-10'), source });
  for (let i = 0; i < 3; i++) { await appendToFound([row('greenhouse-acme')], { foundPath, root: dir }); await appendToFound([row('LinkedIn — Software Engineer')], { foundPath, root: dir }); }
  const [, line] = readFileSync(foundPath, 'utf8').trim().split('\n');
  assert.ok(line.includes('greenhouse-acme | LinkedIn — Software Engineer'));
  assert.equal(line.split('greenhouse-acme').length - 1, 1, 'each source label appears once');
});
test('Lever, Workable and SmartRecruiters postings verify through their public APIs with identity checks', async () => {
  const { boardPostingDetail } = await import('../lib/packets/postings.mjs');
  const long = 'Build and test perception software for real robots. '.repeat(10);
  const lever = JSON.stringify({ id: '9234d6e2-f306-48d9-9cd6-9192d34d889c', text: 'Robotics Engineer', descriptionPlain: long, lists: [{ text: 'Requirements', content: '<li>C++</li>' }] });
  assert.equal(boardPostingDetail('lever', lever, { jobId: '9234d6e2-f306-48d9-9cd6-9192d34d889c' }).title, 'Robotics Engineer');
  assert.throws(() => boardPostingDetail('lever', lever, { jobId: '00000000-0000-0000-0000-000000000000' }), /identity/);
  assert.equal(boardPostingDetail('lever', JSON.stringify({ ok: false, error: 'Document not found' })), null);
  const workable = { title: 'Software Engineer', shortcode: '9D0C64C055', state: 'published', description: `<p>${long}</p>`, requirements: '<p>Python</p>' };
  assert.equal(boardPostingDetail('workable', JSON.stringify(workable), { jobId: '9D0C64C055' }).closed, false);
  assert.equal(boardPostingDetail('workable', JSON.stringify({ ...workable, state: 'closed' }), { jobId: '9D0C64C055' }).closed, true);
  const sr = { id: '3743990016228326', name: 'Software Developer', active: true, jobAd: { sections: { jobDescription: { text: `<p>${long}</p>` }, qualifications: { text: '<p>Degree</p>' } } } };
  const detail = boardPostingDetail('smartrecruiters', JSON.stringify(sr), { jobId: '3743990016228326' });
  assert.ok(detail.text.length > 300); assert.equal(detail.closed, false);
  assert.equal(boardPostingDetail('smartrecruiters', JSON.stringify({ ...sr, active: false }), { jobId: '3743990016228326' }).closed, true);
  const target = { id: 'job-z', role: 'Software Developer', url: 'https://jobs.smartrecruiters.com/Fictional/3743990016228326-software-developer', source: { kind: 'smartrecruiters', api: 'https://api.smartrecruiters.com/v1/companies/Fictional/postings/3743990016228326', jobId: '3743990016228326' } };
  assert.equal(parsePosting(target, { status: 200, body: JSON.stringify(sr) }, { now: NOW }).state, 'open');
  assert.equal(parsePosting(target, { status: 404, body: '' }, { now: NOW }).state, 'closed');
});
