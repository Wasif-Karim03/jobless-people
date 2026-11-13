// Independent encrypted browser room: opening the website cannot replace the phone socket.
import {existsSync,readFileSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomBytes,randomUUID} from 'node:crypto';
import WebSocket from 'ws';
import {derive,seal,open} from '../../../web/crypto.mjs';
const homeDefault=()=>join(homedir(),'.jobless-people');
function readPrivate(path){const stat=lstatSync(path);if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077))throw Error('Private browser configuration permissions need repair');return readFileSync(path,'utf8')}
export function webConfiguration(home=homeDefault()){
 const path=join(home,'web-connection.json');if(!existsSync(path))return null;const c=JSON.parse(readPrivate(path)),door=JSON.parse(readPrivate(join(home,'door'))),url=new URL(c.relay);
 if(c.v!==1||url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!/^[A-Za-z0-9_-]{43}$/.test(c.seed)||!['id','secret'].every(k=>/^[A-Za-z0-9._-]{8,200}$/.test(door[k]||'')))throw Error('Invalid private browser configuration');return{...c,relay:url.origin,door};
}
export function enableWeb(home=homeDefault()){
 mkdirSync(home,{recursive:true,mode:0o700});const path=join(home,'web-connection.json');if(!existsSync(path)){const relay=readPrivate(join(home,'relay')).trim();writeFileSync(path,JSON.stringify({v:1,relay,seed:randomBytes(32).toString('base64url')}),{mode:0o600,flag:'wx'})}return !!webConfiguration(home);
}
export function webPairing(home=homeDefault()) {const c=webConfiguration(home);if(!c)throw Error('Remote browser access is not enabled on the Mac.');return{url:c.relay+'/web/',code:'JPWEB1.'+Buffer.from(JSON.stringify({v:1,relay:c.relay,seed:c.seed,door:c.door})).toString('base64url')}}
export async function startWebBridge({store,home=homeDefault(),Socket=WebSocket,onState=()=>{}}={}){
 const c=webConfiguration(home);if(!c)return null;const keys=await derive(new Uint8Array(Buffer.from(c.seed,'base64url')));let socket,stopped=false,timer,heartbeat,ready=false,epoch,queue=Promise.resolve(),delay=1000;
 const send=async object=>{const data=await seal(keys.key,object,'mac');if(socket?.readyState===1)socket.send(JSON.stringify({t:'send',id:'web-'+randomUUID(),data}))};
 const connect=()=>{if(stopped)return;ready=false;socket=new Socket(c.relay.replace(/^https:/,'wss:')+'/v1/rooms/'+keys.room+'?role=computer',{headers:{'CF-Access-Client-Id':c.door.id,'CF-Access-Client-Secret':c.door.secret,'User-Agent':'JoblessPeople/1.0 (Mac Web)'},maxPayload:1_049_600,perMessageDeflate:false,followRedirects:false,handshakeTimeout:20000});
 socket.on('open',()=>{onState('connected');delay=1000;heartbeat=setInterval(()=>{if(socket.readyState===1)socket.send('{"t":"ping"}')},25000);heartbeat.unref?.()});
 socket.on('message',raw=>{queue=queue.then(async()=>{if(raw.length>1_049_600)return;let frame;try{frame=JSON.parse(raw.toString())}catch{return}if(frame.t==='peer'&&!frame.online){ready=false;return}if(frame.t!=='msg'||typeof frame.id!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(frame.id))return;
  try{const request=await open(keys.key,frame.data,'browser');if(request.type!=='packet'||request.v!==1||typeof request.id!=='string'||!/^[0-9a-f-]{36}$/i.test(request.id)||!['sync','start','pause','resume','cancel','retry','track','approve','file'].includes(request.op))return;
   if(request.op!=='sync'&&(!ready||request.epoch!==epoch)){await send({type:'packet-back',v:1,id:request.id,ok:false,error:'Synchronize with the Mac before making changes.'});return}
   const answer=store.acceptRequest(request);if(request.op==='sync'&&answer.ok&&answer.snapshot){ready=true;epoch=answer.snapshot.epoch}try{await send(answer)}catch{/* never drop a reply silently: an oversized snapshot gets an explicit, small error */if(request.op==='sync')ready=false;await send({type:'packet-back',v:1,id:request.id,ok:false,error:'The Mac reply is too large for the encrypted link. Shorten long notes or archive old packets, then refresh.'})}
  }catch{/* Consume invalid ciphertext without logging secrets, payloads or candidate data. */}
  finally{if(socket.readyState===1)socket.send(JSON.stringify({t:'ack',id:frame.id}))}
 }).catch(()=>{})});
 socket.on('unexpected-response',(_request,response)=>{onState('handshake refused HTTP '+response.statusCode);response.resume();socket.terminate()});socket.on('error',()=>{onState('connection error')});socket.on('close',()=>{onState('disconnected');ready=false;clearInterval(heartbeat);if(!stopped){timer=setTimeout(connect,delay);delay=Math.min(30000,delay*2)}});
 };connect();return{stop(){stopped=true;clearTimeout(timer);clearInterval(heartbeat);socket?.close(1000,'Mac service stopping')}};
}
