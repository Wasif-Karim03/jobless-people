#!/usr/bin/env node
// Persistent local packet coordinator. Closing the phone does not close this process.
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { processIdentity } from '../../lib/packets/process-identity.mjs';
import { rootOf } from '../../lib/root.mjs';
import { openStore } from '../../lib/packets/mobile-store.mjs';
import { executeRun, readRunnerConfig, checkOutputAccess } from '../../lib/packets/runner-core.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
// One reclaimer at a time: under an exclusive guard, re-read owner.json and reclaim only if it is still exactly
// the stale owner judged above. Otherwise two runners could each rename the other's fresh lock away and both win.
// The new owner.json is written before the guard is released, so a later reclaimer never sees an ownerless
// fresh lock. A guard abandoned by a crash is taken over by an atomic rename (only one taker can win).
function reclaimStaleLock(lock,judged,writeOwner){
 const guard=lock+'.reclaim';
 try{mkdirSync(guard)}catch(error){if(error.code!=='EEXIST')throw error;if(Date.now()-statSync(guard).mtimeMs<120000)throw Error('Another packet runner is reclaiming the lock; retry shortly.');const abandoned=guard+'.abandoned-'+randomUUID();try{renameSync(guard,abandoned)}catch(e){if(e.code==='ENOENT')throw Error('Another packet runner is reclaiming the lock; retry shortly.');throw e}rmSync(abandoned,{recursive:true,force:true});mkdirSync(guard)}
 try{
  let now=null;try{now=readFileSync(join(lock,'owner.json'),'utf8')}catch(error){if(error.code!=='ENOENT')throw error}
  if(!existsSync(lock)||now!==judged)throw Error('Packet runner lock changed while it was being reclaimed; retry shortly.');
  const prior=lock+'.interrupted-'+randomUUID();renameSync(lock,prior);try{mkdirSync(lock);writeOwner()}finally{rmSync(prior,{recursive:true,force:true})}
 }finally{rmSync(guard,{recursive:true,force:true})}
}
export function takeRunnerLock(root){const folder=join(root,'data/packets');mkdirSync(folder,{recursive:true,mode:0o700});const lock=join(folder,'runner.lock'),token=randomUUID();
 const writeOwner=()=>writeFileSync(join(lock,'owner.json'),JSON.stringify({pid:process.pid,token,...processIdentity(),at:new Date().toISOString()}),{mode:0o600});
 const release=()=>{try{if(JSON.parse(readFileSync(join(lock,'owner.json'))).token===token)rmSync(lock,{recursive:true,force:true})}catch{}};
 try{mkdirSync(lock)}catch(error){if(error.code!=='EEXIST')throw error;let owner,ownerText=null;try{ownerText=readFileSync(join(lock,'owner.json'),'utf8');owner=JSON.parse(ownerText)}catch{if(Date.now()-statSync(lock).mtimeMs<120000)throw Error('Packet runner is starting or its lock needs inspection.');}if(owner?.pid){let live=false;try{process.kill(owner.pid,0);live=true}catch(e){if(e.code!=='ESRCH')throw e}if(live){const identity=processIdentity(owner.pid);if(!owner.boot||!owner.started)throw Error('Existing runner lock has no process identity; inspect it before retrying.');if(owner.boot===identity.boot&&owner.started===identity.started)throw Error('A packet runner is already active.')}}reclaimStaleLock(lock,ownerText,writeOwner);return release}
 writeOwner();return release;
}
export async function main(args=process.argv.slice(2)){
 if(args.some(a=>!['--watch','--once','--check'].includes(a))||args.length>1)throw Error('Usage: runner.mjs [--watch|--once|--check]');const root=rootOf(),store=openStore(root),watch=args.includes('--watch'),workerId='mac-coordinator:'+randomUUID();let release,stopping=false,controller,checkedExport;
 if(args.includes('--check')){try{readRunnerConfig(root);console.log(JSON.stringify({configured:true,workerAccess:'checked when a run starts',workflow:'packets_only'}));return}finally{store.close()}}
 try{release=takeRunnerLock(root)}catch(error){store.close();throw error}
 const stop=()=>{stopping=true;controller?.abort()};process.once('SIGTERM',stop);process.once('SIGINT',stop);
 try{do{
  try{const config=readRunnerConfig(root);if(checkedExport!==config.exportDir){checkOutputAccess(root,config);checkedExport=config.exportDir}store.setHealth({ready:true,state:'ready',reason:'Mac packet runner available; worker access is checked at run start.'})}catch(error){store.setHealth({ready:false,state:'blocked',reason:error.message})}
  let next;try{store.recoverRuns();next=store.activeRun()}catch(error){/* a busy database is retried on the next tick instead of ending --watch */store.setHealth?.({ready:false,state:'blocked',reason:'Packet store busy: '+String(error.message).slice(0,200)});if(!watch)throw error;await new Promise(r=>setTimeout(r,2000));continue}
  if(next&&['queued','recovering'].includes(next.status)&&store.claimRun(next.id,workerId,{leaseSeconds:180})){
   controller=new AbortController();store.setHealth({ready:true,state:'working',reason:'A packet run is active.'});
   let leaseFailures=0;const lease=setInterval(()=>{try{const run=store.run(next.id);if(run?.status==='cancelled')controller?.abort();else{store.renewRunLease(next.id,workerId,{leaseSeconds:180});leaseFailures=0}}catch{/* one busy write is not a lost lease; three in a row (15 s of a 180 s lease) is */if(++leaseFailures>=3)controller?.abort()}},5000);
   try{await executeRun(store,next.id,{root,signal:controller.signal,workerId})}finally{clearInterval(lease);controller=null;if(stopping){const r=store.run(next.id);if(r&&['running','pausing','recovering'].includes(r.status))store.updateRun(r.id,{status:r.status==='pausing'?'paused':'recovering',leaseExpires:new Date(0).toISOString(),line:'Runner stopped; saved work will be reconciled automatically on restart.'})}}
  }
  if(!watch||stopping)break;await new Promise(r=>setTimeout(r,2000));
 }while(!stopping)}finally{process.removeListener('SIGTERM',stop);process.removeListener('SIGINT',stop);try{store.setHealth({ready:false,state:'offline',reason:'Mac packet runner is not running.'})}catch{}release();store.close()}
}
if(isMainModule(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1});
