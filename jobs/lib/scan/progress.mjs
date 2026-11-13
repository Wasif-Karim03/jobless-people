// Opt-in public-source progress. Never includes posting bodies, credentials or raw errors.
const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120);
export function sourceProgress({company,provider,state,completed,total,count}) {
 if(!['running','completed','failed'].includes(state)||!Number.isInteger(completed)||!Number.isInteger(total)||completed<0||total<completed)throw Error('Invalid source progress');
 return 'PACKET_PROGRESS '+JSON.stringify({company:clean(company),provider:clean(provider),state,completed,total,...(Number.isInteger(count)&&count>=0?{count}:{})});
}
