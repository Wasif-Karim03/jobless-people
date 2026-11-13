// The site a job's application is on, in the name he knows (Workday), else the host.

const SITES = { workday: 'Workday', greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', icims: 'iCIMS', smartrecruiters: 'SmartRecruiters', rippling: 'Rippling', oracle: 'Oracle', taleo: 'Taleo', dayforce: 'Dayforce', successfactors: 'SuccessFactors', ukg: 'UKG', avature: 'Avature', linkedin: 'LinkedIn' };

export function siteOf(url, ats) {
  if (SITES[ats]) return SITES[ats];
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
}
