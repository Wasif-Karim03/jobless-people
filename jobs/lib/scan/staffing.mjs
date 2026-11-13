// Staffing/recruiting intermediaries repost other employers' roles (often on LinkedIn). Their
// listings hide the real employer, so they are excluded from packet candidates. Conservative:
// explicit names seen in discovery plus unambiguous staffing words; a real employer whose name
// merely contains "Solutions" or "Technologies" is not matched.
import { normalizeCompany } from '../shared/names.mjs';

const KNOWN = [
  'SynergisticIT', 'Lumicity', 'US Tech Solutions', 'Emonics', 'ECLARO', 'SkillStorm', 'Intelliswift',
  'Revature', 'Jobot', 'Dice', 'CyberCoders', 'Robert Half', 'TEKsystems', 'Insight Global', 'Randstad',
  'Kforce', 'Apex Systems', 'Motion Recruitment', 'Harnham', 'Hays', 'Adecco', 'ManpowerGroup', 'Collabera',
  'Diverse Lynx', 'Mindlance', 'Cynet Systems', 'Akkodis', 'Experis', 'Hired by Matrix', 'Phaxis',
  'Software Guidance & Assistance', 'Infojini', 'Pyramid Consulting', 'Hirekeyz', 'Wiraa', 'Jobs via Dice',
];
const KNOWN_KEYS = new Set(KNOWN.map(name => normalizeCompany(name)));
const WORDS = /\b(?:staffing|recruit(?:ing|ment|ers?)|talent (?:solutions|acquisition partners)|headhunt(?:er|ing)|placement services|employment agency)\b/i;

export function isStaffingAgency(company) {
  const name = String(company || '').trim();
  if (!name) return false;
  return KNOWN_KEYS.has(normalizeCompany(name)) || WORDS.test(name);
}
