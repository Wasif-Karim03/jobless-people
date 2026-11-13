// Enforced gateway in the actual local Worker runtime; fictional credentials only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
const folder=join(import.meta.dirname,'..'),id='fixture-worker-client',secret='fixture-worker-secret-only',auth={'CF-Access-Client-Id':id,'CF-Access-Client-Secret':secret};
let child,base,state;
before(async()=>{
 const port=await new Promise(resolve=>{const s=createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
 base=`http://127.0.0.1:${port}`;state=mkdtempSync(join(tmpdir(),'relay-protected-test-'));
 child=spawn(join(folder,'node_modules/.bin/wrangler'),['dev','--local','--inspector-port','0','--config','wrangler.personal.toml','--port',String(port),'--ip','127.0.0.1','--persist-to',state,'--show-interactive-dev-session=false','--var','RELAY_ACCESS_ID:'+id,'--var','RELAY_ACCESS_SECRET:'+secret],{cwd:folder,env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
 let said='';child.stdout.on('data',d=>{said+=d});child.stderr.on('data',d=>{said+=d});
 for(let i=0;i<300;i++){try{if((await fetch(base)).status===401)return}catch{}if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100))}
 throw Error('Protected local Worker did not start: '+said);
});
after(async()=>{if(child&&child.exitCode===null){const closed=new Promise(r=>child.once('close',r));child.kill('SIGTERM');await Promise.race([closed,new Promise(r=>setTimeout(r,5000))]);if(child.exitCode===null){child.kill('SIGKILL');await closed}}if(state)rmSync(state,{recursive:true,force:true,maxRetries:10,retryDelay:100})});

test('actual protected Worker rejects anonymous/bad headers and authorizes the WebSocket upgrade',async()=>{
 const path='/v1/rooms/'+randomBytes(32).toString('hex')+'?role=phone';
 const shell=await fetch(base+'/web/');assert.equal(shell.status,200);assert.equal(new URL(shell.url).pathname,'/web/');assert.match(await shell.text(),/Jobless People/);
 assert.equal((await fetch(base)).status,401);
 assert.equal((await fetch(base+path,{headers:{...auth,'CF-Access-Client-Secret':'fictional-wrong-secret'}})).status,401);
 assert.equal((await fetch(base,{headers:auth})).status,200);
 assert.equal((await fetch(base+path,{headers:auth})).status,426);
 const upgrade=()=>new Promise((resolve,reject)=>{
  const req=request(base+path,{headers:{...auth,Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Key':randomBytes(16).toString('base64'),'Sec-WebSocket-Version':'13'}});
  req.once('upgrade',(res,socket)=>{socket.destroy();resolve(res.statusCode)});req.once('response',res=>{res.resume();resolve(res.statusCode)});req.once('error',reject);req.setTimeout(5000,()=>req.destroy(Error('WebSocket handshake timed out')));req.end();
 });
 assert.equal(await upgrade(),101);
});
