// One-time layout migration: build first, preserve the entire old tree, then swap.
import{createHash,randomUUID}from'node:crypto';
import{existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync}from'node:fs';
import{dirname,join,resolve,sep}from'node:path';
import{exportPackets,PACKET_LAYOUT_VERSION}from'./export.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
function canonical(path){let p=resolve(path),tail=[];while(!existsSync(p)){tail.unshift(p.split(sep).at(-1));p=dirname(p)}return resolve(realpathSync(p),...tail)}
function noSymlink(path){for(let p=resolve(path);;p=dirname(p)){let info;try{info=lstatSync(p)}catch(error){if(error.code!=='ENOENT')throw error}if(info?.isSymbolicLink())throw Error('Refusing symbolic-link output');if(dirname(p)===p)break}}
export function organizePackets(manifest,{root,out,base=process.cwd(),verify,now=new Date()}={}){
 if(!root||!out)throw Error('root and out are required');noSymlink(out);
 const output=canonical(out),data=canonical(join(root,'data'));
 if(output===data||output.startsWith(data+sep))throw Error('Packet output must be outside protected runtime data');
 if(!existsSync(output))return {...exportPackets(manifest,{root,out:output,base,verify,now}),migrated:false};
 const index=join(output,'.packet-export.json');noSymlink(index);if(!existsSync(index))throw Error('Existing directory is not a recognized packet export; no files moved');
 const previous=JSON.parse(readFileSync(index,'utf8'));
 if(previous.layoutVersion===PACKET_LAYOUT_VERSION)return {...exportPackets(manifest,{root,out:output,base,verify,now}),migrated:false};
 if(previous.version!==1||!previous.files||typeof previous.files!=='object'||Array.isArray(previous.files))throw Error('Invalid previous export ownership index');
 const lock=join(dirname(output),'.packet-export-lock-'+hash(output).slice(0,16));
 try{mkdirSync(lock)}catch(e){if(e.code==='EEXIST')throw Error('Packet export already in progress; no files moved');throw e}
 const token=randomUUID(),staging=join(dirname(output),'.organizing-packets-'+token),backup=join(dirname(output),'.previous-packet-layout-'+token);
 try{
  const result=exportPackets(manifest,{root,out:staging,base,verify,now});
  const edited=[];
  for(const[name,expected]of Object.entries(previous.files)){
   const path=resolve(output,name);if(!path.startsWith(output+sep))throw Error('Invalid previous export path');
   if(existsSync(path)&&lstatSync(path).isFile()&&hash(readFileSync(path))!==expected)edited.push(name);
  }
  renameSync(output,backup);
  try{renameSync(staging,output)}catch(error){renameSync(backup,output);throw error}
  const archive=join(output,'Archive','Previous layout - '+new Date(now).toISOString().replace(/[:.]/g,'-')+' - '+token.slice(0,6));
  mkdirSync(dirname(archive),{recursive:true});
  try{renameSync(backup,archive)}catch(error){
   writeFileSync(join(output,'MIGRATION_RECOVERY.txt'),'The complete previous folder remains at:\n'+backup+'\nThe new tracker is ready. Preserve that backup.\n');
   return {...result,out:output,tracker:join(output,'index.html'),migrated:true,archive:backup,editedFiles:edited,warning:'Previous-layout archive remains beside the new folder; see MIGRATION_RECOVERY.txt'};
  }
  const report={layoutVersion:PACKET_LAYOUT_VERSION,migratedAt:new Date(now).toISOString(),previousLayout:archive,editedFilesPreserved:edited,notes:'Entire previous export, including unknown/personal files and old CSV, preserved. New packets are generated from validated sources. Tracker URL and job IDs remain stable; browser status/notes are not cleared.'};
  writeFileSync(join(output,'Archive','Migration.json'),JSON.stringify(report,null,2)+'\n');
  writeFileSync(join(output,'Archive','README.txt'),'The complete previous folder layout is preserved here, including any personal edits. Old tracker links work relative to that archived layout. The active documents are under Jobs. Nothing here is deleted by normal export.\n');
  return {...result,out:output,tracker:join(output,'index.html'),migrated:true,archive,editedFiles:edited};
 }finally{rmSync(lock,{recursive:true,force:true})}
}
