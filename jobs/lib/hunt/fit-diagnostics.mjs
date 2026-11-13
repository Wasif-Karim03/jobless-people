// Deterministic requirement-to-approved-evidence coverage, not a hiring probability.
import { createHash } from 'node:crypto';
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fold = x => x.normalize('NFKC').toLowerCase();
const includesTerm = (text, term) => {
  const escaped=fold(term).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,'u').test(fold(text));
};
export function diagnoseFit({requirements, facts}) {
  if (!Array.isArray(requirements) || !Array.isArray(facts) || requirements.length>500 || facts.length>5000) throw new Error('requirements[] and facts[] required within limits');
  const ids=new Set();
  for (const fact of facts) {
    if (!fact || typeof fact.id!=='string' || !fact.id.trim() || ids.has(fact.id) || typeof fact.text!=='string' || !fact.text.trim() || fact.approved!==true) throw new Error('Facts need unique IDs, text and explicit approved:true');
    if (fact.text.length>100000) throw new Error('Fact text exceeds limit');
    ids.add(fact.id);
  }
  const reqids=new Set();
  const rows=requirements.map(req=>{
    if (!req || typeof req.id!=='string' || !req.id.trim() || reqids.has(req.id) || typeof req.text!=='string' || !req.text.trim() || !Array.isArray(req.terms) || !req.terms.length || req.terms.length>50 || req.terms.some(t=>typeof t!=='string' || !t.trim() || t.length>200)) throw new Error('Requirements need unique IDs, text and nonempty bounded terms[]');
    if (req.required!==undefined && typeof req.required!=='boolean') throw new Error('required must be boolean');
    reqids.add(req.id);
    const terms=req.terms.map(term=>({term,evidence:facts.filter(f=>includesTerm(f.text,term)).map(f=>f.id)}));
    const matched=terms.filter(t=>t.evidence.length).length;
    return {id:req.id,text:req.text,required:req.required===true,status:matched===terms.length?'literal_coverage':matched?'partial_literal_coverage':'not_evidenced',terms};
  });
  return {schemaVersion:1,stage:'fit-diagnostics',rubric:'literal-approved-evidence-v1',inputSha256:hash({requirements,facts}),requirements:rows,
    counts:{requirements:rows.length,covered:rows.filter(r=>r.status==='literal_coverage').length,partial:rows.filter(r=>r.status==='partial_literal_coverage').length,notEvidenced:rows.filter(r=>r.status==='not_evidenced').length},
    limitations:['Literal term coverage is not proof of proficiency, years, eligibility or semantic fit.','No match means not evidenced, not a confirmed lack of experience.','Caller must supply genuinely approved candidate facts; the approval flag is not independently authenticated.','Posting requirements must not be passed as candidate evidence.']};
}
