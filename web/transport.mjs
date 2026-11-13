import {derive,seal,open} from './crypto.mjs';
const LOCAL=['127.0.0.1','localhost'].includes(location.hostname)&&location.pathname==='/';
const FORGOTTEN='jobless-web-disconnected';
function dbAction(mode,action){return new Promise((resolve,reject)=>{const request=indexedDB.open('jobless-web-pairing',1);request.onupgradeneeded=()=>request.result.createObjectStore('keys');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('keys',mode),operation=action(tx.objectStore('keys'));let value;operation.onsuccess=()=>{value=operation.result};tx.oncomplete=()=>{db.close();resolve(value)};tx.onerror=()=>{db.close();reject(tx.error)}}})}
async function boundedFetch(url,options={},timeout=10000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{return await fetch(url,{...options,signal:controller.signal})}finally{clearTimeout(timer)}}
export class Transport extends EventTarget {
 local=LOCAL;ready=false;socket=null;keys=null;pending=new Map();timer=null;generation=0;closed=false;needsPairing=false;peerOnline=false;syncing=false;state='Connecting to your Mac…';
 stateChanged(text){this.state=text;this.dispatchEvent(new Event('state'))}
 cancelPending(message){for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(Error(message))}this.pending.clear()}
 requirePairing(message){this.ready=false;this.closed=true;this.needsPairing=true;this.stateChanged(message);this.dispatchEvent(new Event('pairing-required'))}
 async init(){
  if(this.local){this.ready=true;this.stateChanged('This Mac · connected');return}
  try{if(localStorage.getItem(FORGOTTEN)!=='1')this.keys=await dbAction('readonly',s=>s.get('pairing'))}catch{}
  if(this.keys)await this.connect();else this.stateChanged('Pair this browser to your Mac');
 }
 async pair(code,remember){
  if(!code.startsWith('JPWEB1.')||code.length>2500)throw Error('Paste the private connection code from your Mac.');
  let data;try{data=JSON.parse(atob(code.slice(7).replaceAll('-','+').replaceAll('_','/')))}catch{throw Error('The connection code is invalid.')}
  if(data.v!==1||data.relay!==location.origin||!/^[A-Za-z0-9_-]{43}$/.test(data.seed)||!data.door||!['id','secret'].every(k=>/^[A-Za-z0-9._-]{8,200}$/.test(data.door[k]||'')))throw Error('This code does not belong to this website.');
  const seed=Uint8Array.from(atob(data.seed.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),keys=await derive(seed);
  const response=await boundedFetch('/web/session',{method:'POST',headers:{'Content-Type':'application/json','CF-Access-Client-Id':data.door.id,'CF-Access-Client-Secret':data.door.secret},body:JSON.stringify({room:keys.room}),credentials:'same-origin',cache:'no-store'});
  if(!response.ok)throw Error('The connection code was refused. Copy the current code from your Mac.');
  this.keys=keys;try{localStorage.removeItem(FORGOTTEN);await dbAction('readwrite',s=>remember?s.put(keys,'pairing'):s.delete('pairing'))}catch{}
  this.closed=false;this.needsPairing=false;await this.connect();if(this.needsPairing)throw Error('This browser did not retain the private session. Allow cookies for this website, then connect again.');
 }
 async connect(){
  if(!this.keys||this.local)return;
  this.closed=false;const generation=++this.generation;clearTimeout(this.timer);this.cancelPending('Connection changed. Synchronize to check whether your change was saved.');this.socket?.close();this.socket=null;this.ready=false;this.syncing=false;this.peerOnline=false;this.stateChanged('Checking your private connection…');
  try{
   const check=await boundedFetch('/web/session-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:this.keys.room}),credentials:'same-origin',cache:'no-store'});
   if(generation!==this.generation||this.closed)return;
   if(check.status===401){this.requirePairing('Browser session expired · reconnect with your private code');return}
   if(!check.ok)throw Error('Gateway unavailable');
  }catch{if(generation===this.generation&&!this.closed){this.stateChanged('Connection unavailable · reconnecting');this.timer=setTimeout(()=>this.connect(),5000)}return}
  const socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/web/rooms/'+this.keys.room);this.socket=socket;let heartbeat;
  socket.onopen=()=>{if(generation!==this.generation)return;this.stateChanged('Connected to relay · waiting for your Mac');heartbeat=setInterval(()=>{if(socket.readyState===1)socket.send('{"t":"ping"}')},25000)};
  socket.onmessage=async event=>{
   if(generation!==this.generation||typeof event.data!=='string'||event.data.length>1_049_600)return;
   let frame;
   try{
    frame=JSON.parse(event.data);
    if(frame.t==='peer'){
     this.peerOnline=frame.online===true;
     if(!this.peerOnline){this.ready=false;this.stateChanged('Mac offline · waiting to reconnect')}
     else if(!this.ready)void this.synchronize(socket,generation);
     return;
    }
    if(frame.t!=='msg')return;
    const reply=await open(this.keys.key,frame.data,'mac');if(generation!==this.generation)return;
    if(reply.type==='packet-back'&&reply.v===1){const pending=this.pending.get(reply.id);if(pending){clearTimeout(pending.timer);this.pending.delete(reply.id);pending.resolve(reply)}}
   }catch{/* Invalid ciphertext cannot make this connection ready. */}
   finally{if(frame?.t==='msg'&&/^[A-Za-z0-9-]{1,64}$/.test(frame.id||'')&&socket.readyState===1)socket.send(JSON.stringify({t:'ack',id:frame.id}))}
  };
  socket.onclose=event=>{
   clearInterval(heartbeat);if(generation!==this.generation)return;
   this.ready=false;this.syncing=false;this.cancelPending('Connection interrupted. Synchronize to check whether your change was saved.');
   if(event.code===4000){this.closed=true;this.stateChanged('Open in another browser · reconnect here when needed');return}
   if(!this.closed){this.stateChanged('Connection unavailable · reconnecting');this.timer=setTimeout(()=>this.connect(),5000)}
  };
 }
 async synchronize(socket,generation){
  if(this.syncing||generation!==this.generation)return;this.syncing=true;
  try{
   const reply=await this.call('sync',{},true);if(generation!==this.generation)return;
   if(!reply.ok||!reply.snapshot)throw Error('Synchronization refused');
   if(!this.peerOnline){this.stateChanged('Mac offline · waiting to reconnect');return}
   this.ready=true;this.stateChanged('Mac connected · encrypted');this.dispatchEvent(new CustomEvent('snapshot',{detail:reply.snapshot}));
  }catch{if(generation===this.generation){if(this.peerOnline)socket.close();else this.stateChanged('Mac offline · waiting to reconnect')}}
  finally{if(generation===this.generation)this.syncing=false}
 }
 async call(op,fields={},handshake=false){
  if(!this.local&&!this.ready&&!handshake)throw Error('Wait for your Mac to reconnect before making changes.');
  const request={type:'packet',v:1,id:crypto.randomUUID(),op,...fields};
  if(this.local){const response=await boundedFetch('/api/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),cache:'no-store'},45000);if(!response.ok)throw Error('The Mac connection is unavailable.');return response.json()}
  const generation=this.generation;if(this.socket?.readyState!==1)throw Error('Your Mac connection is unavailable.');
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.pending.delete(request.id);reject(Error('The Mac did not answer in time. Refresh to check the saved outcome before trying again.'))},op==='file'?45000:30000);this.pending.set(request.id,{resolve,reject,timer});
   seal(this.keys.key,request,'browser').then(data=>{if(generation!==this.generation||this.socket?.readyState!==1)throw Error('Connection changed');this.socket.send(JSON.stringify({t:'send',id:'web-'+request.id,data}))}).catch(error=>{clearTimeout(timer);this.pending.delete(request.id);reject(error)})
  });
 }
 async snapshot(){if(this.local){const response=await boundedFetch('/api/snapshot',{cache:'no-store'});if(!response.ok)throw Error('Mac tracker unavailable');this.ready=true;this.stateChanged('This Mac · connected');return response.json()}const answer=await this.call('sync');if(!answer.ok)throw Error(answer.error||'Synchronization failed');return answer.snapshot}
 async pairing(){if(!this.local)throw Error('Open connection settings on your Mac to connect another laptop.');const response=await boundedFetch('/api/web-pairing',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const data=await response.json();if(!response.ok)throw Error(data.error||'Remote access is not ready');return data}
 async forget(){
  this.closed=true;this.generation++;clearTimeout(this.timer);this.cancelPending('This browser was disconnected.');this.socket?.close();this.socket=null;this.keys=null;this.ready=false;this.needsPairing=false;
  try{localStorage.setItem(FORGOTTEN,'1')}catch{}
  this.stateChanged('Browser disconnected');this.dispatchEvent(new Event('forgot'));
  const cleanup=[dbAction('readwrite',s=>s.delete('pairing'))];if(!this.local)cleanup.push(boundedFetch('/web/logout',{method:'POST'},5000));await Promise.allSettled(cleanup);
 }
}
