// Advisory, local style findings. These are editing suggestions, never authorship or truth scores.
const RULES = [
  ['filler', /\b(?:proven track record|results-oriented|in today's fast-paced world|I would love the opportunity|I'm passionate about)\b/gi, 'Replace generic self-description with relevant, approved evidence.'],
  ['vague-verb', /\b(?:leveraged|spearheaded|facilitated)\b/gi, 'Consider a plainer verb, while retaining the actual level of ownership.'],
  ['contrast-template', /\bnot (?:just|only)\b[^.!?\n]{0,100}\bbut (?:also )?/gi, 'Consider a direct statement rather than a stock contrast.'],
  ['em-dash', /—/g, 'Review this punctuation against the applicant voice preference.'],
];
export function reviewWriting(text, { genre = 'resume', ignoredRules = [] } = {}) {
  if (!['resume', 'letter', 'answer'].includes(genre)) throw new Error('genre must be resume, letter or answer');
  if (!Array.isArray(ignoredRules) || ignoredRules.some(x => typeof x !== 'string')) throw new Error('ignoredRules must be strings');
  const source = String(text ?? '');
  const findings = [];
  const add = (rule, index, excerpt, message) => {
    if (ignoredRules.includes(rule)) return;
    const preceding = source.slice(0, index);
    findings.push({ rule, severity: 'advisory', index, length: excerpt.length, line: preceding.split('\n').length,
      column: index - preceding.lastIndexOf('\n'), excerpt, message });
  };
  for (const [rule, regex, message] of RULES) {
    regex.lastIndex = 0;
    for (const m of source.matchAll(regex)) add(rule, m.index, m[0], message);
  }
  if (genre === 'resume') {
    for (const m of source.matchAll(/\b(?:I'm|I've|I'd|I'll|we're|we've|can't|don't|it's)\b/gi)) {
      add('resume-contraction', m.index, m[0], 'Review informal contractions in this resume; possessives are allowed.');
    }
    let offset = 0, prior = null;
    for (const line of source.split('\n')) {
      const m = line.match(/^\s*(?:[-*•]|\d+\.)\s+(\p{L}+)/u);
      if (m) {
        const word = m[1].toLowerCase();
        if (word === prior) add('repeated-bullet-opening', offset + line.indexOf(m[1]), m[1], 'Consecutive bullets share an opening. Change only if another true verb fits.');
        prior = word;
      } else if (line.trim()) prior = null;
      offset += line.length + 1;
    }
  }
  findings.sort((a,b) => a.index - b.index || a.rule.localeCompare(b.rule));
  return { version: 1, genre, advisory: true, findings, limitations: ['Pattern matches can be false positives; keep applicant voice and accurate qualifications.', 'No authorship detection or semantic fact verification is performed.'] };
}
