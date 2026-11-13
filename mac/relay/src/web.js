// Public app shell, private room-bound browser sessions. No candidate data or pairing seeds here.
const ROOM=/^[a-f0-9]{64}$/;
const NAME='__Secure-jobless-web';
const encoder=new TextEncoder();
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const un64=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'self' blob:; object-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
async function key(env){if(typeof env.RELAY_ACCESS_SECRET!=='string'||typeof env.RELAY_ACCESS_ID!=='string')throw Error('Unavailable');return crypto.subtle.importKey('raw',encoder.encode('jobless-web-session-v1\0'+env.RELAY_ACCESS_ID+'\0'+env.RELAY_ACCESS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
export async function issueSession(room,env,now=Date.now()){if(!ROOM.test(room))throw Error('Invalid room');const data=b64(encoder.encode(JSON.stringify({room,exp:now+7*86400000})));return data+'.'+b64(await crypto.subtle.sign('HMAC',await key(env),encoder.encode(data)))}
export async function validSession(token,room,env,now=Date.now()){try{if(!ROOM.test(room)||typeof token!=='string'||token.length>512)return false;const [data,signature,extra]=token.split('.');if(extra||!data||!signature||!/^[A-Za-z0-9_-]+$/.test(data+signature))return false;if(!await crypto.subtle.verify('HMAC',await key(env),un64(signature),encoder.encode(data)))return false;const p=JSON.parse(new TextDecoder().decode(un64(data)));return p.room===room&&Number.isFinite(p.exp)&&p.exp>now&&p.exp<=now+7*86400000}catch{return false}}
export async function webRoute(request,env,authorize){
 const url=new URL(request.url);if(!url.pathname.startsWith('/web'))return null;
 const reply=(status,value,extra={})=>new Response(value,{status,headers:{...headers,...extra}});
 if(url.pathname==='/web/session'&&request.method==='POST'){
  if(env.REQUIRE_ACCESS!=='true')return reply(503,'Protected browser access is not configured');
  if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply(403,'Same-origin pairing required');
  const refusal=await authorize(request,env);if(refusal)return refusal;
  try{let count=0,parts=[];for await(const part of request.body||[]){count+=part.length;if(count>256)return reply(413,'Pairing request too large');parts.push(part)}const joined=new Uint8Array(count);let offset=0;for(const part of parts){joined.set(part,offset);offset+=part.length}const data=JSON.parse(new TextDecoder().decode(joined));if(Object.keys(data).length!==1||!ROOM.test(data.room))return reply(400,'Invalid browser room');const token=await issueSession(data.room,env);return reply(200,'{"ok":true}',{'Content-Type':'application/json','Set-Cookie':NAME+'='+token+'; Path=/web; HttpOnly; Secure; SameSite=Strict; Max-Age=604800'})}catch{return reply(400,'Invalid pairing request')}
 }
 if(url.pathname==='/web/session-check'&&request.method==='POST'){
  if(env.REQUIRE_ACCESS!=='true')return reply(503,'Protected browser access is not configured');
  if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply(403,'Same-origin request required');
  try{let count=0,parts=[];for await(const part of request.body||[]){count+=part.length;if(count>256)return reply(413,'Request too large');parts.push(part)}const joined=new Uint8Array(count);let offset=0;for(const part of parts){joined.set(part,offset);offset+=part.length}const data=JSON.parse(new TextDecoder().decode(joined));if(!data||Object.keys(data).length!==1||!ROOM.test(data.room))return reply(400,'Invalid browser room');const cookie=request.headers.get('Cookie')?.split(';').map(p=>p.trim()).find(p=>p.startsWith(NAME+'='))?.slice(NAME.length+1);if(!await validSession(cookie,data.room,env))return reply(401,'Pair this browser again');return reply(200,'{"ok":true}',{'Content-Type':'application/json'})}catch{return reply(400,'Invalid request')}
 }
 if(url.pathname==='/web/logout'&&request.method==='POST'){if(request.headers.get('Origin')!==url.origin)return reply(403,'Same-origin request required');return reply(200,'{"ok":true}',{'Content-Type':'application/json','Set-Cookie':NAME+'=; Path=/web; HttpOnly; Secure; SameSite=Strict; Max-Age=0'})}
 const match=url.pathname.match(/^\/web\/rooms\/([a-f0-9]{64})$/);
 if(match){if(env.REQUIRE_ACCESS!=='true')return reply(503,'Protected browser access is not configured');if(request.method!=='GET'||url.search||request.headers.get('Origin')!==url.origin)return reply(403,'Same-origin connection required');const cookie=request.headers.get('Cookie')?.split(';').map(p=>p.trim()).find(p=>p.startsWith(NAME+'='))?.slice(NAME.length+1);if(!await validSession(cookie,match[1],env))return reply(401,'Pair this browser again');if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return reply(426,'Expected a WebSocket');const target=new URL('/v1/rooms/'+match[1]+'?role=phone',url);return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(new Request(target,request))}
 if(request.method!=='GET'||url.search)return reply(404,'Not found');
 if(url.pathname==='/web'||url.pathname==='/web/'||/^\/web\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:mjs|css|png|woff2|svg)$/.test(url.pathname)){
  if(!env.WEB_ASSETS)return reply(503,'Web dashboard is not deployed');const path=url.pathname.replace(/^\/web\/?/,'/');const asset=await env.WEB_ASSETS.fetch(new Request(new URL(path,url),request));const result=new Response(asset.body,asset);for(const [k,v]of Object.entries(headers))result.headers.set(k,v);return result;
 }
 return reply(404,'Not found');
}
