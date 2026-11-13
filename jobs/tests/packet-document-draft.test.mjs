import{test}from'node:test';import assert from'node:assert/strict';import{normalizeLetterParagraphs,checkDraftLanguage,appendFeedback,validationFindings}from'../lib/packets/document-draft.mjs';
test('renderer-owned closing is removed without altering substantive approved sentences',()=>{const original=['First factual paragraph.','Second factual paragraph.','Third factual paragraph.','A supported final paragraph. Thank you for considering my application.'];const clean=normalizeLetterParagraphs(original);assert.equal(clean[3],'A supported final paragraph.');assert.equal(original[3].endsWith('Thank you for considering my application.'),true);assert.equal(normalizeLetterParagraphs(clean)[3],clean[3]);assert.throws(()=>normalizeLetterParagraphs([null]),/four substantive/)});
test('draft checks block recurring sole-ownership and invented negative experience assertions',()=>{for(const text of ['On my own, I built a booking platform.','I have not used AWS Lambda yet.'])assert.throws(()=>checkDraftLanguage([text]));assert.equal(checkDraftLanguage(['I integrated a pretrained model and checked held-out camera views.']),true);assert.deepEqual(appendFeedback(['First blocking finding'],['Second blocking finding','First blocking finding']),['First blocking finding','Second blocking finding'])});

test('real fact-validator fields reach repair prompts instead of an empty findings property',()=>{const p={ok:false,facts:{verdict:'block',invented:['999 examples'],unsupportedFacts:[{kind:'tool',value:'unconfirmed device experience'}],forbidden:[]},pdf:{pages:1,facts:{verdict:'block',invented:['999 examples'],unsupportedFacts:[{kind:'tool',value:'unconfirmed device experience'}]},errors:[],pageErrors:[]}};const findings=validationFindings(p,'letter');assert.equal(findings.length,2);assert.ok(findings.some(s=>s.includes('999 examples')));assert.ok(findings.some(s=>s.includes('unconfirmed device experience')));});

test('letter claims are checked against approved evidence, the posting and the target company', async () => {
  const { checkDraftLanguage } = await import('../lib/packets/document-draft.mjs');
  const evidence = 'the current employer AI Research Engineer. Built a calibrated multiview reconstruction pipeline in Python and PyTorch, verified in staging. Pretrained detector. B.S. Computer Science. Led the robotics club build team.';
  const ok = ['At the current employer, I built a calibrated multiview reconstruction pipeline in Python and verified it in staging.', 'Your perception roadmap at Acme Robotics matches the reconstruction work I have done.', 'I used a pretrained detector and measured it before integration.', 'I would welcome the chance to discuss the role.'];
  assert.equal(checkDraftLanguage(ok, { evidence, posting: 'Acme Robotics builds warehouse robots with ROS 2.', company: 'Acme Robotics' }), true, 'supported content passes');
  const bad = [
    ['At Google, I led a team of twelve engineers on perception.', /Google|twelve engineers|led a team/],
    ['I am a U.S. citizen, authorized to work without sponsorship, and available to start immediately.', /eligibility|sponsorship|availability/],
    ['I bring five years of professional experience and hold a PhD.', /five years|PhD/],
    ['I alone architected and owned the entire stack as technical lead.', /I alone|technical lead|entire/],
    ['I trained the detection network from scratch and deployed it to production.', /from scratch|to production/],
    ['Dear Ms. Lopez, I was referred by your VP of Engineering.', /Dear|referred by|Ms\. Lopez/],
  ];
  for (const [paragraph, pattern] of bad) assert.throws(() => checkDraftLanguage([paragraph, ...ok.slice(1)], { evidence, posting: 'Acme Robotics builds robots.', company: 'Acme Robotics' }), pattern, paragraph);
  assert.equal(checkDraftLanguage(['I led the robotics club build team.', ...ok.slice(1)], { evidence, company: 'Acme Robotics' }), true, 'a claim stated in the evidence passes');
  assert.equal(checkDraftLanguage(['At Google, I led a team.'], {}), true, 'without evidence only the original language rules apply (legacy callers)');
});
