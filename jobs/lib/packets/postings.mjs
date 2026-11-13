// Explicit public GET checks only. No browser accounts, form interaction or credentials.
import { createHash } from 'node:crypto';
import { jdHtmlToText, workdayCxsUrl } from '../../scripts/scan/browser-extract.mjs';
import { classifyLiveness } from '../hunt/liveness-core.mjs';
import { rejectPrivateOrInvalid, validateUrlSecurity } from '../hunt/liveness-browser.mjs';
import { ycJobDetail } from '../scan/yc-jobs.mjs';
/** Public JSON posting APIs (Lever, Workable, SmartRecruiters): { title, text, closed } or null when unreadable. */
export function boardPostingDetail(kind, body, source = {}) {
  let d; try { d = JSON.parse(body); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  if (kind === 'lever') {
    if (d.ok === false || typeof d.text !== 'string') return null;
    const lists = Array.isArray(d.lists) ? d.lists.map(l => `${l.text || ''}\n${jdHtmlToText(l.content || '')}`).join('\n') : '';
    if (source.jobId && d.id !== source.jobId) throw Error('Lever posting identity mismatch');
    return { title: d.text.trim(), text: [d.descriptionPlain || jdHtmlToText(d.description || ''), lists, d.additionalPlain || ''].join('\n').trim(), closed: false };
  }
  if (kind === 'workable') {
    if (typeof d.title !== 'string') return null;
    if (source.jobId && d.shortcode && d.shortcode !== source.jobId) throw Error('Workable posting identity mismatch');
    return { title: d.title.trim(), text: jdHtmlToText([d.description, d.requirements, d.benefits].filter(Boolean).join('\n')), closed: d.state !== 'published' };
  }
  if (kind === 'smartrecruiters') {
    if (typeof d.name !== 'string') return null;
    if (source.jobId && String(d.id) !== String(source.jobId)) throw Error('SmartRecruiters posting identity mismatch');
    const sections = d.jobAd?.sections && typeof d.jobAd.sections === 'object' ? Object.values(d.jobAd.sections).map(x => jdHtmlToText(x?.text || '')).join('\n') : '';
    return { title: d.name.trim(), text: sections.trim(), closed: d.active === false };
  }
  return null;
}
/** LinkedIn's public guest job fragment: title, closure marker and description, or null. */
export function linkedinJobDetail(html) {
  const body = String(html || '');
  const title = /<h2\b[^>]*class="[^"]*top-card-layout__title[^"]*"[^>]*>([\s\S]*?)<\/h2>/i.exec(body)?.[1];
  if (!title) return null;
  const start = body.search(/<div\b[^>]*class="[^"]*show-more-less-html__markup/i);
  let markup = start < 0 ? '' : body.slice(start);
  const end = markup.search(/show-more-less-html__button|<\/section>/i);
  if (end > 0) markup = markup.slice(0, end);
  return { title: jdHtmlToText(title).trim(), description: jdHtmlToText(markup), closed: /No longer accepting applications/i.test(body) };
}
const hash = text => createHash('sha256').update(text).digest('hex');
export function publicUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || rejectPrivateOrInvalid(u.href)) throw new Error('Only public HTTPS posting sources without credentials are allowed');
  return u.href;
}
export async function readPublic(url, { fetchImpl = fetch, guard = validateUrlSecurity, maxBytes = 12_000_000 } = {}) {
  let next = publicUrl(url);
  for (let redirects = 0; redirects <= 5; redirects++) {
    await guard(next);
    const response = await fetchImpl(next, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(20_000) });
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get('location'); if (!location) throw new Error('Redirect has no destination');
      next = publicUrl(new URL(location, next).href); continue;
    }
    if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('Posting source exceeds size limit');
    const chunks = []; let bytes = 0;
    if (response.body) for await (const chunk of response.body) { bytes += chunk.length; if (bytes > maxBytes) throw new Error('Posting source exceeds size limit'); chunks.push(Buffer.from(chunk)); }
    return { status: response.status, finalUrl: next, body: Buffer.concat(chunks).toString('utf8') };
  }
  throw new Error('Too many posting redirects');
}
function bindApiIdentity(target) {
  const source=target.source, page=new URL(target.url), api=new URL(source.api), parts=page.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if(source.kind==='ashby') {
    const match=api.pathname.match(/^\/posting-api\/job-board\/([^/]+)\/?$/);
    if(api.hostname!=='api.ashbyhq.com'||!match||page.hostname!=='jobs.ashbyhq.com'||parts.length!==2||parts[0]!==decodeURIComponent(match[1])||parts[1]!==source.jobId)throw Error('Ashby source identity mismatch');
  } else if(source.kind==='greenhouse') {
    const match=api.pathname.match(/^\/v1\/boards\/([^/]+)\/jobs\/(\d+)\/?$/);
    const hosted=['job-boards.greenhouse.io','boards.greenhouse.io','job-boards.eu.greenhouse.io'].includes(page.hostname)&&parts.length===3&&parts[0]===decodeURIComponent(match?.[1]||'')&&parts[1]==='jobs'&&parts[2]===String(source.jobId);const ids=page.searchParams.getAll('gh_jid'),custom=source.custom===true&&ids.length>0&&ids.every(id=>id===String(source.jobId));if(api.hostname!=='boards-api.greenhouse.io'||!match||!(hosted||custom)||match[2]!==String(source.jobId))throw Error('Greenhouse source identity mismatch');
  }
}
export function parsePosting(target, response, { now = new Date() } = {}) {
  const url = publicUrl(target.url), base = { id: target.id, url, verifiedAt: now.toISOString(), state: 'unknown' };
  if ([404,410].includes(response.status)) return { ...base, state: target.source?.kind === 'ashby' ? 'unknown' : 'closed', reason: `HTTP ${response.status}; ${target.source?.kind === 'ashby' ? 'board availability does not establish individual job closure' : 'posting unavailable'}` };
  if (response.status !== 200) return { ...base, reason: `HTTP ${response.status}; availability not established` };
  const source = target.source || { kind: 'html' }; let text = '', title = '';
  if(['ashby','greenhouse'].includes(source.kind))bindApiIdentity(target);
  if(source.kind==='workday'&&workdayCxsUrl(target.url)!==source.api)throw Error('Workday source identity mismatch');
  if (source.kind === 'ashby') {
    const jobs = JSON.parse(response.body).jobs; if (!Array.isArray(jobs) || !source.jobId) throw new Error('Invalid Ashby source');
    const job = jobs.find(row => row.id === source.jobId);
    if (!job) return { ...base, state: 'closed', reason: 'Job absent from official board response' };
    text = job.descriptionPlain || jdHtmlToText(job.descriptionHtml || ''); title = job.title || '';
  } else if (source.kind === 'greenhouse') {
    const job = JSON.parse(response.body); if (!source.jobId || String(job.id) !== String(source.jobId) || !url.includes(String(source.jobId))) throw new Error('Greenhouse source identity mismatch');
    if(source.custom){const observed=new URL(job.absolute_url||'https://invalid.example'),expected=new URL(url);if(observed.origin!==expected.origin||observed.pathname.replace(/\/$/,'')!==expected.pathname.replace(/\/$/,'')||!observed.searchParams.getAll('gh_jid').includes(String(source.jobId)))throw Error('Greenhouse custom posting identity mismatch');}
    text = jdHtmlToText(job.content || ''); title = job.title || '';
  } else if(source.kind==='workday'){
    const info=JSON.parse(response.body).jobPostingInfo;if(!info||typeof info!=='object')return {...base,reason:'Workday detail missing'};
    const expected=new URL(url),actual=new URL(info.externalUrl||'https://invalid.example');if(actual.origin!==expected.origin||actual.pathname!==expected.pathname)throw Error('Workday posting identity mismatch');
    if(info.canApply===false||info.posted===false)return {...base,state:'closed',reason:'Workday posting is not accepting applications'};
    if(info.canApply!==true||info.posted!==true)return {...base,reason:'Workday application availability not established'};
    text=jdHtmlToText(info.jobDescription||'');title=info.title||'';
  } else if (source.kind === 'yc') {
    // Public YC job page: the server render embeds the posting as JSON. Applying needs the owner's own YC sign-in.
    const detail = ycJobDetail(response.body);
    if (!detail) return { ...base, reason: 'YC job data missing from the public page; availability not established' };
    if (detail.url && !url.endsWith(detail.url)) throw Error('YC posting identity mismatch');
    text = detail.description; title = detail.title;
  } else if (['lever', 'workable', 'smartrecruiters'].includes(source.kind)) {
    const detail = boardPostingDetail(source.kind, response.body, source);
    if (!detail) return { ...base, reason: `${source.kind} posting data unreadable; availability not established` };
    if (detail.closed) return { ...base, state: 'closed', reason: `${source.kind} reports the posting is no longer open` };
    text = detail.text; title = detail.title;
  } else if (source.kind === 'linkedin') {
    const detail = linkedinJobDetail(response.body);
    if (!detail) return { ...base, reason: 'LinkedIn public job data missing; availability not established' };
    if (detail.closed) return { ...base, state: 'closed', reason: 'LinkedIn shows the job is no longer accepting applications' };
    text = detail.description; title = detail.title;
  } else if (source.kind === 'html') {
    text = jdHtmlToText(response.body);
    const headings = [...response.body.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map(match => jdHtmlToText(match[1]).trim().toLowerCase().replace(/\s+/g,' '));
    const expected=!!target.role&&headings.includes(target.role.trim().toLowerCase().replace(/\s+/g,' '));
    const controls=[...response.body.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi)].filter(([,tag,attrs])=>{
      if(/(?:^|\s)(?:disabled|hidden)(?:\s|=|$)|aria-(?:disabled|hidden)\s*=\s*["']?true|style\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs))return false;
      if(tag.toLowerCase()==='a'){const href=attrs.match(/\bhref\s*=\s*["']([^"']*)["']/i)?.[1];if(!href||href==='#'||/^javascript:/i.test(href))return false;}
      return true;
    }).map(match=>jdHtmlToText(match[3])).filter(label=>/^apply(?:\s+now|\s+for this (?:job|role))?$/i.test(label.trim()));
    const live = classifyLiveness({ status: response.status, requestedUrl: url, finalUrl: response.finalUrl, bodyText: text, applyControls: controls });
    if (live.result !== 'active') return { ...base, state: live.result === 'expired' && live.code !== 'insufficient_content' && !(expected&&controls.length) ? 'closed' : 'unknown', reason: live.reason };
    if (!expected) return { ...base, reason: 'Expected role title not established in posting headings' };
    if(response.finalUrl&&new URL(response.finalUrl).origin!==new URL(url).origin)return {...base,reason:'Posting redirected to another origin; source requires review'};
    title = target.role;
  } else throw new Error('Unsupported source kind; add a reviewed extractor');
  if (text.trim().length < 300) return { ...base, reason: 'Insufficient job description; no review freshness established' };
  if (source.kind !== 'html' && title.toLowerCase().trim() !== String(target.role).toLowerCase().trim()) return { ...base, reason: 'Role title changed; source identity needs review', observedTitle: title };
  return { ...base, state: 'open', title, descriptionSha256: hash(text), characters: text.length, extraction: source.kind };
}
export async function checkPosting(target, options = {}) {
  const now = options.now || new Date();
  try {
    const url = publicUrl(target.url), source = target.source || {kind:'html'};
    const fetchUrl = source.kind === 'html' ? url : publicUrl(source.api);
    if (source.kind === 'ashby' && new URL(fetchUrl).hostname !== 'api.ashbyhq.com') throw new Error('Ashby checks require the official posting API');
    if (source.kind === 'greenhouse' && new URL(fetchUrl).hostname !== 'boards-api.greenhouse.io') throw new Error('Greenhouse checks require the official posting API');
    if(['ashby','greenhouse'].includes(source.kind))bindApiIdentity(target);
    const response=await readPublic(fetchUrl,options);
    if(source.kind!=='html'){const actual=new URL(response.finalUrl),expected=new URL(fetchUrl);if(actual.origin!==expected.origin||actual.pathname.replace(/\/$/,'')!==expected.pathname.replace(/\/$/,''))throw Error('Official API redirected to a different source endpoint');}
    return parsePosting(target,response,{now});
  } catch (error) { return { id: target.id, url: target.url, verifiedAt: now.toISOString(), state: 'unknown', reason: String(error.message).slice(0,240) }; }
}
