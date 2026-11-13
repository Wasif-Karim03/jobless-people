// Validates structure and declared provenance. Human approval and truth are not inferred from JSON.
export function validateStoryBank(bank) {
  const errors=[];
  const check=(ok,path,message)=>{if(!ok)errors.push({path,message});};
  check(bank && typeof bank==='object' && !Array.isArray(bank),'$','Expected story bank object');
  if(errors.length)return {version:1,valid:false,errors};
  check(bank.version===1,'version','Expected version 1');
  check(Array.isArray(bank.stories),'stories','Expected stories array');
  const ids=new Set();
  for(const [i,story] of (Array.isArray(bank.stories)?bank.stories:[]).entries()) {
    const path=`stories[${i}]`;
    if(!story || typeof story!=='object' || Array.isArray(story)){errors.push({path,message:'Expected story object'});continue;}
    const idOK=typeof story.id==='string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(story.id);
    check(idOK,path+'.id','Expected stable ID');
    check(!ids.has(story.id),path+'.id','Duplicate story ID');ids.add(story.id);
    check(typeof story.text==='string' && story.text.trim(),path+'.text','Expected approved story text');
    check(Array.isArray(story.tags) && story.tags.length && story.tags.every(t=>typeof t==='string'&&t.trim()),path+'.tags','Expected nonempty role/theme tags');
    check(Array.isArray(story.sourceIds) && story.sourceIds.length && story.sourceIds.every(s=>typeof s==='string'&&s.trim()),path+'.sourceIds','Expected candidate evidence source IDs');
    check(story.approval?.by==='owner',path+'.approval.by','Approval must be explicitly attributed to owner');
    const date=story.approval?.at;
    check(typeof date==='string' && /^\d{4}-\d{2}-\d{2}T/.test(date) && Number.isFinite(Date.parse(date)),path+'.approval.at','Expected ISO approval timestamp');
  }
  return {version:1,valid:errors.length===0,errors,storyCount:Array.isArray(bank.stories)?bank.stories.length:0,
    limitations:['Declared approvals/source IDs require owner confirmation and resolution against the approved candidate evidence; shape validation cannot prove either.']};
}
export function selectApprovedStories(bank, ids) {
  const result=validateStoryBank(bank);
  if(!result.valid)throw new Error('Invalid story bank: '+result.errors.map(x=>x.path+': '+x.message).join('; '));
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw new Error('Select nonempty unique story IDs');
  return ids.map(id=>{const story=bank.stories.find(s=>s.id===id);if(!story)throw new Error('Unknown story ID: '+id);return structuredClone(story);});
}
