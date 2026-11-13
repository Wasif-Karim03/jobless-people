export const fields=[
 ['firstName','First name'],['lastName','Last name'],['fullName','Full name'],['email','Email'],['phone','Phone'],['city','City'],['state','State / region'],['country','Country'],['postalCode','Postal code'],['address','Street address'],['linkedin','LinkedIn URL'],['github','GitHub URL'],['website','Website / portfolio URL'],['currentCompany','Current employer'],['currentTitle','Current title'],['university','University'],['degree','Degree'],['graduationYear','Graduation year']
];
export function validateProfile(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||!raw.fields||typeof raw.fields!=='object'||Array.isArray(raw.fields))throw Error('Choose a Jobless People profile export (version 1).');
 const known=new Set(fields.map(([key])=>key)),result={version:1,fields:{},answers:[]};
 for(const [key,value]of Object.entries(raw.fields)){if(!known.has(key)||typeof value!=='string'||value.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw Error('Invalid profile field: '+key);result.fields[key]=value.trim()}
 for(const key of['linkedin','github','website'])if(result.fields[key]){let url;try{url=new URL(result.fields[key])}catch{throw Error('Use a complete https:// URL for '+key)}if(url.protocol!=='https:'||url.username||url.password)throw Error('Use a complete https:// URL for '+key)}
 if(result.fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.fields.email))throw Error('Check your email address.');
 if(raw.answers!==undefined&&!Array.isArray(raw.answers))throw Error('Saved answers must be a list.');if((raw.answers||[]).length>100)throw Error('Keep at most 100 saved answers.');
 const seen=new Set();for(const a of raw.answers||[]){if(!a||typeof a.question!=='string'||typeof a.answer!=='string'||!a.question.trim()||!a.answer.trim()||a.question.length>500||a.answer.length>6000)throw Error('Each saved answer needs a question and answer.');if(typeof a.scopeUrl!=='string'||!a.scopeUrl||a.scopeUrl.length>2000)throw Error('Each saved answer needs its application URL.');let scope;try{scope=new URL(a.scopeUrl);if(!['https:','http:'].includes(scope.protocol)||scope.username||scope.password)throw Error()}catch{throw Error('Use a complete application URL for each saved answer.')}const key=scope.href+' '+normalize(a.question);if(seen.has(key))throw Error('A question appears twice in saved answers.');seen.add(key);result.answers.push({question:a.question.trim(),answer:a.answer.trim(),scopeUrl:scope.href})}return result;
}
export const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases={
 firstName:['first name','given name'],lastName:['last name','surname','family name'],fullName:['full name','your name','name'],email:['email','email address','your email'],phone:['phone','phone number','telephone','mobile phone','mobile number'],city:['city','current city'],state:['state','state province','state region','province','region'],country:['country','country of residence'],postalCode:['zip','zip code','postal code','zip postal code'],address:['street address','address line 1','address 1'],linkedin:['linkedin','linkedin url','linkedin profile','linkedin profile url'],github:['github','github url','github profile','github profile url'],website:['website','website url','personal website','portfolio','portfolio url','website portfolio','website portfolio url'],currentCompany:['current company','current employer','current organization'],currentTitle:['current title','current job title','current role'],university:['university','school','school name','university name','college university'],degree:['degree','degree name'],graduationYear:['graduation year','year of graduation']
};
export function sensitiveQuestion(label){return /\b(?:password|passcode|verification|one time|security|social security|ssn|birth|date of birth|passport|credit card|bank account|signature|certify|certification|agree|consent|terms|privacy|subscribe|gender|sex|sexual|orientation|race|ethnicity|hispanic|latino|veteran|disability|medical|religion)\b/.test(normalize(label))}
// Sections about someone other than the applicant: profile values never go there (saved exact answers still can).
export function otherPersonSection(text){return /\b(?:reference|references|referee|referrer|referral|referred|emergency|next of kin|guardian|parent|spouse|recommender|recommendation|supervisor contact|manager contact|contact person)\b/.test(normalize(text||''))}
export function matchField(field,profile,pageUrl=''){
 if(sensitiveQuestion(field.label))return null;
 const exact=normalize(field.label).replace(/\s+(?:required|optional)$/,'');
 let scope='';try{const u=new URL(pageUrl);scope=u.href}catch{}const answer=profile.answers.find(a=>normalize(a.question)===exact&&a.scopeUrl===scope);if(answer)return{value:answer.answer,source:'Saved exact-question answer'};
 // The visible/accessible question wins. Code names/IDs are never used as labels.
 if(otherPersonSection(field.section))return null;
 const key=Object.keys(aliases).find(k=>aliases[k].includes(exact));if(!key||!profile.fields[key])return null;
 return{key,value:profile.fields[key],source:fields.find(([k])=>k===key)[1]};
}
