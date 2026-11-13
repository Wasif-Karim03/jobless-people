// Gateway authorization is tested before routing or WebSocket/DO construction.
// All credentials are fictional local fixtures; nothing is deployed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
const room='a'.repeat(64),address=`https://relay.example/v1/rooms/${room}?role=phone`;
const credentials={REQUIRE_ACCESS:'true',RELAY_ACCESS_ID:'fixture-client-id',RELAY_ACCESS_SECRET:'fictional-secret-for-tests'};
const headers={'CF-Access-Client-Id':credentials.RELAY_ACCESS_ID,'CF-Access-Client-Secret':credentials.RELAY_ACCESS_SECRET};
function environment(extra={}){const calls=[];return {calls,env:{...credentials,ROOMS:{idFromName(id){calls.push(['room',id]);return id},get(id){calls.push(['get',id]);return {async fetch(){calls.push(['fetch']);return new Response('routed')}}}},...extra}}}

test('protected relay refuses missing gateway setup and never creates a room',async()=>{
 for(const bad of [{RELAY_ACCESS_ID:undefined},{RELAY_ACCESS_SECRET:undefined},{RELAY_ACCESS_SECRET:''},{REQUIRE_ACCESS:'TRUE'},{REQUIRE_ACCESS:true}]){
  const {env,calls}=environment(bad);const response=await worker.fetch(new Request(address,{headers:{...headers,Upgrade:'websocket'}}),env);
  assert.equal(response.status,503);assert.deepEqual(calls,[]);assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.doesNotMatch(await response.text(),/fixture-client|fictional-secret/);
 }
});

test('missing, wrong or malformed credentials are refused before URL or upgrade checks',async()=>{
 for(const supplied of [{},{'CF-Access-Client-Id':credentials.RELAY_ACCESS_ID},{...headers,'CF-Access-Client-Id':'wrong-client-id'},{...headers,'CF-Access-Client-Secret':'wrong-secret-value'},{...headers,'CF-Access-Client-Secret':'x'.repeat(201)}]){
  const {env,calls}=environment();
  for(const url of ['https://relay.example/',address,'https://relay.example/unknown']){
   const response=await worker.fetch(new Request(url,{headers:supplied}),env);assert.equal(response.status,401);assert.deepEqual(calls,[]);assert.equal(await response.text(),'Unauthorized');
  }
  const upgrade=await worker.fetch(new Request(address,{headers:{...supplied,Upgrade:'websocket'}}),env);assert.equal(upgrade.status,401);assert.deepEqual(calls,[]);
 }
});

test('valid gateway credentials allow health, route validation and exact WebSocket forwarding',async()=>{
 const {env,calls}=environment();
 assert.equal((await worker.fetch(new Request('https://relay.example/',{headers}),env)).status,200);
 assert.equal((await worker.fetch(new Request(address,{headers}),env)).status,426);assert.deepEqual(calls,[]);
 const request=new Request(address,{headers:{...headers,Upgrade:'websocket'}});const response=await worker.fetch(request,env);
 assert.equal(await response.text(),'routed');assert.deepEqual(calls,[['room',room],['get',room],['fetch']]);
});

test('unset or explicitly disabled gateway keeps legacy relay fixtures compatible',async()=>{
 for(const enabled of [undefined,'false']){
  const {env,calls}=environment({REQUIRE_ACCESS:enabled,RELAY_ACCESS_ID:undefined,RELAY_ACCESS_SECRET:undefined});
  assert.equal((await worker.fetch(new Request('https://relay.example/'),env)).status,200);
  assert.equal((await worker.fetch(new Request(address),env)).status,426);assert.deepEqual(calls,[]);
 }
});
