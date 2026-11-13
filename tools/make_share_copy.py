#!/usr/bin/env python3
"""Build a shareable copy of this repository without the owner's personal workspace.

The copy contains the app, web workspace, engine, companion, relay, extension and docs from the
committed HEAD, but:
  * drops personal/ (résumés, original PDFs, profile, search research) and the archived notebook
    snapshot that predates scrubbing;
  * replaces the owner's name, contact details, school, employers and relay address in text files
    with neutral placeholders, and turns links into personal/ into plain text;
  * fails if any personal term is still present anywhere in the output (text or binary).

Personal terms are read at run time from personal/owner/profile.json and jobs/data/private-terms.txt,
so this script itself contains no personal data.

  python3.13 tools/make_share_copy.py OUTPUT_DIR          # build and verify
  python3.13 tools/make_share_copy.py OUTPUT_DIR --check  # only verify an existing copy
"""
import json, re, shutil, subprocess, sys, tarfile, io
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
DROP = ('personal/', 'research/snapshots/')
TEXT_SUFFIXES = {'.md', '.mjs', '.js', '.cjs', '.json', '.yml', '.yaml', '.toml', '.swift', '.py', '.html', '.css',
                 '.txt', '.tsv', '.csv', '.sh', '.plist', '.xcconfig', '.svg', '.pbxproj', '.tex', '.cls', '.webloc', ''}


def personal_terms():
    """Exact strings to remove, with their neutral replacements (longest first)."""
    profile = json.loads((REPO / 'personal/owner/profile.json').read_text())
    name = profile['name']
    first, *rest = name.split()
    pairs = {name: 'the owner', first: 'the owner', profile['email']: 'owner@example.com', 'personal/' + first.lower(): 'personal/owner'}
    if rest:
        pairs[' '.join(rest)] = 'Owner'
    phone = profile.get('phone') or ''
    if phone:
        pairs[phone] = '(555) 010-0000'
        digits = re.sub(r'\D', '', phone)
        pairs[f'{digits[-10:-7]}) {digits[-7:-4]}-{digits[-4:]}'] = '555) 010-0000'
        pairs[f'{digits[-7:-4]}-{digits[-4:]}'] = '010-0000'
    for key in ('linkedin', 'github', 'website'):
        value = profile.get(key)
        if isinstance(value, str) and value:
            pairs[value] = f'https://example.com/{key}'
            pairs[re.sub(r'^https?://(www\.)?', '', value).rstrip('/')] = f'example.com/{key}'
    terms_file = REPO / 'jobs/data/private-terms.txt'
    if terms_file.exists():
        for line in terms_file.read_text().splitlines():
            line = line.strip()
            if line and line not in pairs:
                pairs[line] = 'the owner' if line.split()[0] == first else 'an organization'
    # Employers, schools and the personal relay host named in profile facts.
    current = (profile.get('current_role') or {}).get('company')
    if current:
        pairs[current] = 'the current employer'
    school = (profile.get('education') or {}).get('school')
    if school:
        pairs[school] = 'the university'
    # The private repository name and this Mac's home folder also identify the owner.
    remote = subprocess.run(['git', 'remote', 'get-url', 'origin'], cwd=REPO, capture_output=True, text=True).stdout.strip()
    repo_name = re.sub(r'\.git$', '', remote.rstrip('/').split('/')[-1]) if remote else ''
    if remote:
        pairs[remote] = "<this repository's clone URL>"
    if repo_name:
        pairs[repo_name] = 'jobless-people'
    pairs[str(Path.home())] = '~'
    pairs[Path.home().name] = 'you'
    for host in sorted(set(re.findall(r'[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev', '\n'.join(_tracked_text())))):
        if not host.startswith('your-'):  # skip this script's own placeholder
            pairs[host] = 'your-relay.your-subdomain.workers.dev'
    # Bare school acronyms are skipped: the inherited engine uses `owu` as a legacy people-store field name.
    for extra in ('an employer', 'an employer', 'a university'):
        pairs.setdefault(extra, 'an employer' if extra in ('an employer', 'an employer') else 'a university')
    return sorted(((k, v) for k, v in pairs.items() if k and len(k) >= 3), key=lambda kv: -len(kv[0]))


def _tracked_text():
    out = subprocess.run(['git', 'grep', '-hoE', r'[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev'], cwd=REPO, capture_output=True, text=True)
    return out.stdout.splitlines()


def scrub(text, pairs):
    # Links into the removed personal workspace become plain text.
    text = re.sub(r'\[([^\]]+)\]\((?:\.\./)*personal/[^)]*\)', r'\1 (owner-only, not in this copy)', text)
    for old, new in pairs:
        # Whole words only, so a short term never rewrites part of an identifier (e.g. inside "followup").
        text = re.sub(r'(?<![A-Za-z0-9])' + re.escape(old) + r'(?![A-Za-z0-9])', new, text, flags=re.IGNORECASE)
    return text


def build(out):
    if out.exists() and any(out.iterdir()):
        sys.exit(f'{out} is not empty; choose a new folder.')
    out.mkdir(parents=True, exist_ok=True)
    pairs = personal_terms()
    archive = subprocess.run(['git', 'archive', '--format=tar', 'HEAD'], cwd=REPO, capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        for member in tar.getmembers():
            if not member.isfile() or member.name.startswith(DROP):
                continue
            data = tar.extractfile(member).read()
            target = out / member.name
            target.parent.mkdir(parents=True, exist_ok=True)
            suffix = Path(member.name).suffix.lower()
            if suffix in TEXT_SUFFIXES:
                try:
                    data = scrub(data.decode('utf-8'), pairs).encode('utf-8')
                except UnicodeDecodeError:
                    pass
            target.write_bytes(data)
            target.chmod(member.mode & 0o777 or 0o644)
    (out / 'personal').mkdir(exist_ok=True)
    (out / 'personal/README.md').write_text(
        '# Personal workspace (not included)\n\nThe owner keeps résumés, profile facts and search research here in a separate private '
        'repository. To use this project yourself, follow `jobs/modes/onboard.md` to create your own profile, then '
        'README.md and docs/NEW-LAPTOP.md.\n')
    return pairs


def verify(out, pairs):
    needles = [k for k, _ in pairs if len(k) >= 4]
    hits = []
    for path in out.rglob('*'):
        if not path.is_file() or '.git' in path.parts:
            continue
        data = path.read_bytes().lower()
        for needle in needles:
            if needle.lower().encode() in data:
                hits.append(f'{path.relative_to(out)}: {needle[:2]}…')
    if hits:
        sys.exit('Personal terms remain:\n' + '\n'.join(sorted(set(hits))[:50]))
    print(f'Verified {sum(1 for p in out.rglob("*") if p.is_file() and ".git" not in p.parts)} files: no personal terms found.')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    target = Path(sys.argv[1]).expanduser().resolve()
    if REPO in [target, *target.parents]:
        sys.exit('Choose an output folder outside this repository.')
    terms = personal_terms()
    if '--check' not in sys.argv:
        build(target)
    verify(target, terms)
