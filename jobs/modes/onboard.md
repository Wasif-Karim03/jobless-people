# Onboard

Set up a new person's own layer in one session, from their resume and a short interview. Read `modes/_shared.md` first: its never-invent rules bind here. Every fact you write comes from their resume or from what they tell you, in their words.

## 1. The resume

Ask for it as a file: md, txt, docx or pdf. If you can't read it, ask them to paste it.

## 2. The interview

Ask only what a resume can't say, a few questions at a time, and write down the answers as given:

- Target roles and archetypes, most wanted first.
- Where they can work, and their work authorization in plain words: the countries they may work in, and whether they need sponsorship.
- Comp floor and target.
- Interview hours and time zone.
- Links: LinkedIn, portfolio, GitHub.
- Hard no's: employers, kinds of work, claims they never make.
- Their school and its short form.
- Home words: the town and region names that mark a job as near home.
- Status words they never want written anywhere (an immigration status, say).
- Language, and letter paper (US Letter or A4).
- An optional writing sample (a letter or an email they wrote).

## 3. Write

Use the examples as the shape: `config/profile.example.yml`, `modes/_profile.example.md`, `config/cv-facts.example.json`.

- `config/profile.yml`: every key the example has that they answered.
- `modes/_profile.md`: the example's headings, filled from the interview.
- `cv.md`: their facts verbatim, each bullet opening with a tag from `TRACK_TAGS` in `lib/cv/track-tags.mjs` (`[data] Built …`).
- `config/cv-facts.json`: `allow_metrics` = the numbers in `cv.md`; `forbidden_phrases` from their hard no's.
- `config/portals.local.yml`: their places (`location_filter`) and title words (`title_filter`) over `config/portals.yml`. Lists there replace the tracked ones.
- `data/private-terms.txt`: their own terms for `scripts/onboard/private-scan.mjs` (name, email, phone, towns, school, employers), one per line.
- `voice-dna.md`: only if they gave a sample.

Never write into `data/jobs/`. If any of these files exists, show what would change and ask before writing it.

## 4. Check

Run `node scripts/onboard/check.mjs` and `node bin/job.mjs check`. Report what's weak or missing in plain words, problems first, then notes.
