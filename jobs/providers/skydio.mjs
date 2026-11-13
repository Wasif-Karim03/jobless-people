// Public server-rendered employer board. The former Greenhouse tenant now 404s.
import{htmlToText}from'./_html-to-text.mjs';
const HOSTS=new Set(['www.skydio.com','skydio.com']);
function allowed(value,detail=false){
 const u=new URL(value);if(u.protocol!=='https:'||!HOSTS.has(u.hostname)||!(detail?/^\/jobs\/[^/]+\/?$/:/^\/careers\/?$/).test(u.pathname))throw Error('skydio: unsupported public career URL');if(detail)u.pathname=u.pathname.replace(/\/$/,'');return u.href;
}
export function parseBoard(html,name='Skydio'){
 const jobs=[];const seen=new Set();
 const pattern=/<h5\b[^>]*class=["'][^"']*\bjob-listings__title\b[^"']*["'][^>]*>([\s\S]*?)<\/h5>\s*<p\b[^>]*class=["'][^"']*\bjob-listings__location\b[^"']*["'][^>]*>([\s\S]*?)<\/p>[\s\S]*?<a\b[^>]*href=["']([^"']+)["']/gi;
 for(const m of html.matchAll(pattern)){
  let url;try{url=allowed(new URL(m[3].replace(/&amp;/g,'&'),'https://www.skydio.com').href,true);}catch{continue;}
  if(seen.has(url))continue;seen.add(url);jobs.push({title:htmlToText(m[1]),location:htmlToText(m[2]),url,company:name});
 }
 jobs.providerCoverage={status:jobs.length?'complete':'partial',reason:jobs.length?'public-ssr-board':'empty-or-unrecognized-markup',returned:jobs.length};
 return jobs;
}
export function parseDetail(html){
 const candidates=[];const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){if([].concat(v['@type']||[]).includes('JobPosting'))candidates.push(v);if(v['@graph'])walk(v['@graph']);}};
 for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{walk(JSON.parse(m[1]));}catch{}}
 const d=candidates[0]||{},out={};const date=Date.parse(d.datePosted);if(Number.isFinite(date))out.postedAt=date;
 if(typeof d.description==='string')out.description=htmlToText(d.description);
 const locations=[].concat(d.jobLocation||[]).map(x=>x?.address).filter(Boolean).map(a=>[a.addressLocality,a.addressRegion,typeof a.addressCountry==='object'?a.addressCountry.name:a.addressCountry].filter(Boolean).join(', ')).filter(Boolean);if(locations.length)out.location=locations.join('; ');
 // This employer's current detail page has SSR prose but no JobPosting schema.
 // Restrict the fallback to the actual job module; never use whole-page/nav text.
 if(!out.description){
  const module=html.match(/<skydio-module\b[^>]*class=["'][^"']*\bjob-post\b[^"']*["'][^>]*>([\s\S]*?)<\/skydio-module>/i)?.[1];
  const opening=module&&/<div\b[^>]*class=["'][^"']*\bprose\b[^"']*["'][^>]*>/i.exec(module);
  if(opening){const rest=module.slice(opening.index+opening[0].length);let depth=1;for(const tag of rest.matchAll(/<\/?div\b[^>]*>/gi)){depth+=tag[0].startsWith('</')?-1:1;if(depth===0){out.description=htmlToText(rest.slice(0,tag.index));break;}}}
 }
 return Object.keys(out).length?out:null;
}
export default{id:'skydio',sourceType:'public-html',detect(entry){try{return{url:allowed(entry.careers_url)};}catch{return null;}},async fetch(entry,ctx){const html=await ctx.fetchText(allowed(entry.careers_url),{redirect:'error'});return parseBoard(html,entry.name);},async enrich(job,entry,ctx){return parseDetail(await ctx.fetchText(allowed(job.url,true),{redirect:'error'}));}};
