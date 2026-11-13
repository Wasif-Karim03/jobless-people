// Observation coverage, not a statement that a board or market was exhaustively searched.
export function sourceOutcome(jobs, {name,provider}={}) {
  const metadata=jobs?.providerCoverage;
  const partial=metadata?.status==='partial'||Boolean(jobs?.workdayTruncated||jobs?.providerCapped||jobs?.icimsTruncated);
  return {name,provider,status:partial?'partial':jobs.length?'fetched':'empty',returned:jobs.length,
    reason:metadata?.reason||(jobs?.workdayTruncated?'pagination-fetch-error':jobs?.providerCapped||jobs?.icimsTruncated?'page-cap':'adapter-returned'),
    unknownDates:jobs.filter(j=>j.postedAt==null||!Number.isFinite(j.postedAt)).length,
    missingDescriptions:jobs.filter(j=>typeof j.description!=='string'||!j.description.trim()).length};
}
export function summarizeSources(sources) {
  const counts={fetched:0,empty:0,partial:0,failed:0,handoff:0};
  for(const s of sources)if(Object.hasOwn(counts,s.status))counts[s.status]++;
  return {...counts,coverageStatus:counts.partial||counts.failed||counts.handoff?'partial':'adapter-responses-received'};
}
