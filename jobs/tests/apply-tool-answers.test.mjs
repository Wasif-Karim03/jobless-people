// tests/apply-tool-answers.test.mjs — the apply tool's option chooser (lib/apply/answers.mjs). The
// question rules are gone: the agent answers from the profile and the brief by meaning.

import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { chooseOption, choosePercentBand, chooseSalaryBand } from '../lib/apply/answers.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };

ok('chooser: yes/no/decline/regex', () => {
  assert.equal(chooseOption(['Select...', 'Yes', 'No'], { yes: true }), 1);
  assert.equal(chooseOption(['Yes, I am authorized', 'No, I am not'], { no: true }), 1);
  assert.equal(chooseOption(['Male', 'Female', 'I decline to self-identify'], { decline: true }), 2);
  assert.equal(chooseOption(['LinkedIn', 'Acme Website', 'Indeed'], { regex: /acme|company website/ }), 1);
  assert.equal(chooseOption(['LinkedIn', 'Indeed', 'Other'], { regex: /acme|company website/, alt: [/^other\b/] }), 2);
});

ok('chooser: words pick the nearest option, and "not" is the option\'s own claim', () => {
  assert.equal(chooseOption(['Female', 'Male'], { text: 'Male' }), 1);
  const vet = ['I identify as a veteran, just not a protected veteran', 'I am not a protected veteran', 'I prefer not to answer'];
  assert.equal(chooseOption(vet, { text: 'not a protected veteran' }), 1);
});

ok('salary band: floor on a band edge goes to the band above', () => {
  const bands = ['40-45k', '51-55k', '56-60k', '61-65k', '66-70k', '70k+'];
  assert.equal(chooseSalaryBand(bands, 60000), 3);
  assert.equal(chooseSalaryBand(bands, 67000), 4);
  assert.equal(chooseSalaryBand(['$50,000 - $70,000', '$70,000 - $90,000'], 60000), 0);
  assert.equal(chooseOption(bands, { salaryFloor: 67000 }), 4);
});

ok('placeholders are skipped, but "Choose not to disclose" is a real option', () => {
  assert.equal(chooseOption(['Asian', 'White', 'Choose not to disclose'], { decline: true }), 2);
  assert.equal(chooseOption(['Select...', 'Yes', 'No'], { yes: true }), 1);
  assert.equal(chooseOption(['-- Select --', 'Yes', 'No'], { no: true }), 2);
  assert.equal(chooseOption(['Please select', 'Choose one', 'Yes'], { yes: true }), 2);
});

ok('a No answer finds "X not needed" options', () => {
  assert.equal(chooseOption(['', 'Sponshorship needed', 'Sponsorship not needed'], { no: true }), 2);
});

ok('percentage bands pick the band holding the max, else the highest below it', () => {
  const bands = ['0%', '1-10%', '11-20%', '21-30%', '31-40%', '41-50%'];
  assert.equal(chooseOption(bands, { percentMax: 50 }), 5);
  assert.equal(chooseOption(['0%', '1-10%', '11-20%'], { percentMax: 50 }), 2);
  assert.equal(choosePercentBand(['Yes', 'No'], 50), -1);
  assert.equal(chooseOption(['0%', '1-10%', '11-25%', '26-50%'], { yes: true }), -1);
});
