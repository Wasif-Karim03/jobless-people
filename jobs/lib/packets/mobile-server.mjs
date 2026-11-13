// Same-machine tracker backed by the packet repository. No LAN/public listener or employer actions.
import { createServer } from 'node:http';
import {webAsset} from './web-assets.mjs';
export async function serveMobile({store,port=8769,pairing}={}) {
 if(!store||!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid local tracker configuration');
 let origin;
 const server=createServer(async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'self' blob:; object-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
  const send=(status,value,type='application/json')=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(type==='application/json'?JSON.stringify(value):value)};
  try{
   if(req.headers.host!==new URL(origin).host||req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')return send(403,{ok:false,error:'Only same-origin local tracker requests are allowed.'});
   const url=new URL(req.url,origin);if(url.search)return send(400,{ok:false,error:'Unexpected query'});
   if(req.method==='GET'){const asset=webAsset(url.pathname);if(asset)return send(200,asset.body,asset.type);}
   if(req.method==='POST'&&url.pathname==='/api/web-pairing'){if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json')return send(403,{ok:false,error:'Same-origin JSON POST required.'});req.resume();if(!pairing)return send(503,{ok:false,error:'Remote browser access is not enabled.'});return send(200,pairing());}
   if(req.method==='GET'&&url.pathname==='/api/snapshot')return send(200,store.snapshot());
   if(req.method==='GET'&&/^\/assets\/[a-f0-9]{64}$/.test(url.pathname)){const file=store.asset(url.pathname.split('/').at(-1));res.writeHead(200,{...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="'+file.name.replace(/["\r\n]/g,'_')+'"'});return res.end(Buffer.from(file.data,'base64'));}
   if(req.method==='POST'&&url.pathname==='/api/request'){
    if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json')return send(403,{ok:false,error:'Same-origin JSON POST required.'});
    let bytes=0,parts=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>80000){send(413,{ok:false,error:'Request too large'});return;}parts.push(chunk)}const request=JSON.parse(Buffer.concat(parts).toString('utf8'));return send(200,store.acceptRequest(request));
   }
   return send(404,{ok:false,error:'Not found'});
  }catch(error){return send(400,{ok:false,error:error.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});origin='http://127.0.0.1:'+server.address().port;return {server,origin,close:()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}
