// Deterministic checks supplement—not replace—the independent factual/PDF review.
export function normalizeLetterParagraphs(paragraphs) {
 if(!Array.isArray(paragraphs)||paragraphs.some(p=>typeof p!=='string'))throw Error('Return four substantive cover-letter paragraphs.');
 return paragraphs.map(p=>p.trim().replace(/\s*Thank you for considering my application\.[\s]*$/i,'').trim());
}
// Words that introduce an organization ("at Google", "with Acme Robotics"). A phrase is supported only when it
// appears in the approved evidence, the posting itself or the target company name.
const ORG_INTRO=/\b(?:at|with|for|from|joined|interned at)\s+([A-Z][A-Za-z0-9&.'’-]+(?:\s+(?:[A-Z][A-Za-z0-9&.'’-]+|of|&))*)/g;
const GENERIC=new Set(['I','The','My','This','That','These','Our','Your','A','An','Hiring','Team','It','In','On','We']);
const supported=(phrase,haystack)=>haystack.includes(phrase.toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ').trim());
export function checkDraftLanguage(paragraphs,{evidence='',posting='',company=''}={}) {
 const text=paragraphs.join('\n');
 const context=[evidence,posting,company].join('\n').toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ');
 if(/\b(?:on my own|single[- ]handedly|sole (?:developer|author|engineer))\b/i.test(text))throw Error('Do not assert sole ownership. An independent-project label does not establish working alone. Describe the approved implementation without this assertion.');
 if(/\bI\s+(?:have not|haven['’]t|never)\s+(?:used|worked with|built|trained)\b/i.test(text))throw Error('Do not invent negative experience claims from missing evidence. Omit unsupported claims of never using a technology and describe the supported work directly.');
 if(!evidence)return true; // the checks below need the approved evidence to compare against
 const problems=[];
 const eligibility=text.match(/\b(?:U\.?S\.? citizen\w*|citizenship|green card|permanent resident|sponsor(?:ship|ed|ing)?|visas?|work authori[sz]ation|authori[sz]ed to work|security clearance|clearance|start immediately|start date|available to start|availability|relocat\w*|salary|compensation|notice period)\b/i);
 if(eligibility)problems.push(`Remove "${eligibility[0]}": eligibility, sponsorship, availability, relocation and compensation are answered by the owner personally, never in the letter.`);
 const greeting=text.match(/\b(?:Dear|Hello|Hi there|To whom it may concern|referred by|referral from)\b|\b(?:Mr|Ms|Mrs|Dr)\.\s+[A-Z][a-z]+/);
 if(greeting)problems.push(`Remove "${greeting[0]}": the template supplies "Dear Hiring Team"; do not name a recipient or claim a referral.`);
 for(const m of text.matchAll(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|million|dozens?|several|many)\s+(?:years?|engineers?|people|members|customers|clients|users|teams?|projects?|papers?|patents?|interns?|countries)\b/gi))if(!supported(m[0],context))problems.push(`Unsupported count "${m[0]}": use only counts stated in the approved evidence.`);
 for(const m of text.matchAll(/\b(?:led|managed|supervised|mentored|headed|directed)\s+(?:a|the|an|our|my)?\s*(?:\w+\s+)?(?:team|group|squad|engineers?|interns?|developers?)\b|\b(?:team|tech(?:nical)?|engineering) lead\b|\bI alone\b|\b(?:architected|owned)\b[^.]{0,40}\bentire\b/gi))if(!supported(m[0],context))problems.push(`Unsupported leadership or ownership claim "${m[0]}": describe only the approved scope.`);
 for(const m of text.matchAll(/\b(?:Ph\.?\s?D\.?|doctorate|master['’]?s(?: degree)?|M\.S\.|MBA)(?=\W|$)/gi))if(!supported(m[0].replace(/\.$/,''),context))problems.push(`Unsupported degree "${m[0]}": use only the approved education.`);
 for(const m of text.matchAll(/\b(?:(?:in|to|into) production|production (?:deployment|systems?|traffic|environment)|from scratch)\b/gi))if(!supported(m[0],context))problems.push(`Unsupported "${m[0]}": keep the approved deployment and training scope (for example staging or pretrained).`);
 for(const m of text.matchAll(ORG_INTRO)){const phrase=m[1].replace(/[.,;:]+$/,'').trim();if(GENERIC.has(phrase.split(/\s+/)[0])||supported(phrase,context))continue;problems.push(`Unsupported organization or tool "${phrase}": name only employers, projects and tools in the approved evidence, or the posting's own company.`)}
 if(problems.length)throw Error([...new Set(problems)].slice(0,8).join(' '));
 return true;
}
export function appendFeedback(previous,findings) { return [...new Set([...previous,...findings].filter(x=>typeof x==='string'&&x.trim()))].slice(-24); }
export function validationFindings(proof,kind){
 const findings=[];for(const facts of [proof.facts,proof.pdf?.facts]){if(!facts)continue;for(const value of facts.invented||[])findings.push(`Unsupported numeric claim: ${value}. Use the exact approved claim or remove it; do not invent support.`);for(const fact of facts.unsupportedFacts||[])findings.push(`Unsupported ${fact.kind}: ${fact.value}. Remove or reword this phrase using approved evidence; do not imply unconfirmed candidate experience.`);for(const value of facts.forbidden||[])findings.push(`Unapproved or forbidden statement: ${value}. Remove it.`);for(const value of facts.warnings||[])findings.push(`Fact warning needs resolution: ${value}`);if(facts.coverage)findings.push('Fact-extraction coverage needs review; use ordinary readable prose.')}
 for(const value of [...(proof.pdf?.errors||[]),...(proof.pdf?.pageErrors||[])])findings.push(String(value));if(proof.pdf?.pages!==1)findings.push(`${kind} must fit one page; shorten the text without changing font size or margins.`);if(!proof.ok&&!findings.length)findings.push(`${kind} validation did not pass; inspect the saved validation report.`);return [...new Set(findings)];
}
