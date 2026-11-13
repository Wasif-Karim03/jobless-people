#!/usr/bin/env python3
"""Makes a rig root: a copy of job-search to run the companion against, never the real one.

    make_copy.py <parent dir> [--source <job-search>] [--data <a data/ dir to copy>] [--bare]

`git archive` of the source's HEAD goes to <parent>/job-search and gets its own `git init`. The store is
seeded through its own `bin/job.mjs add` (a few fictional jobs), or `--data` copies a given data/ instead
(the Phase 7 dry-run output), or `--bare` leaves it empty. Sign-in profiles (.apply-profile*) and the Duet
clone (data/duet: its origin is real, and the export pushes) are never copied; the rig's Chrome profile
is a scratch folder beside the root (node_env).
"""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[4] / "jobs"
NAME = "job-search"


def report(company: str, role: str, score: float) -> str:
    """A report job.mjs add accepts: a Machine Summary with the company, role's score and decision."""
    return (
        f"# Evaluation: {company}\n\n## Machine Summary\n\n```yaml\ncompany: \"{company}\"\nrole: \"{role}\"\n"
        f"score: {score}\nfinal_decision: \"Apply\"\n```\n"
    )


# (company, role, url, score, found, applied date or None)
SEED = [
    ("Acme", "Data Analyst", "https://boards.greenhouse.io/acme/jobs/101", 4.2, "2026-10-30", None),
    ("Beta", "Analyst", "https://boards.greenhouse.io/beta/jobs/102", 4.1, "2026-10-31", None),
    ("Gamma", "Data Engineer", "https://boards.greenhouse.io/gamma/jobs/103", 3.9, "2026-10-20", "2026-10-22"),
    ("Delta", "Analyst", "https://boards.greenhouse.io/delta/jobs/104", 3.6, "2026-08-01", "2026-08-10"),
]


def node_env(root: Path) -> dict[str, str]:
    return {**os.environ, "JOB_SEARCH_ROOT": str(root), "APPLY_PROFILE_DIR": str(root.parent / "apply-profile")}


def job(root: Path, *args: str) -> str:
    done = subprocess.run(["node", "bin/job.mjs", *args], cwd=root, env=node_env(root), capture_output=True, text=True, timeout=60)
    if done.returncode != 0:
        raise RuntimeError(f"job {' '.join(args)}: exit {done.returncode}: {done.stderr.strip()}")
    return done.stdout


def seed(root: Path) -> None:
    files = root.parent / "seed-files"
    files.mkdir(exist_ok=True)
    for company, role, url, score, found, applied in SEED:
        path = files / f"report-{company}.md"
        path.write_text(report(company, role, score), encoding="utf-8")
        out = job(root, "add", "--url", url, "--company", company, "--role", role, "--report", str(path), "--found", found, "--json")
        num = out.strip().splitlines()[-1].split('"num":')[1].split(",")[0]
        if applied:
            job(root, "status", num, "applied", "--date", applied, "--by", "rig")


def make(parent: Path, source: Path = SOURCE, data: Path | None = None, bare: bool = False) -> Path:
    """The rig root <parent>/job-search. Raises when the source isn't a git checkout or a step fails."""
    root = parent / NAME
    if root.exists():
        raise FileExistsError(f"{root} exists")
    root.mkdir(parents=True)
    shutil.copytree(source, root, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git", "node_modules", "data", ".apply-profile*", ".playwright-mcp"))
    subprocess.run(["git", "init", "-q"], cwd=root, check=True)
    if (source / "node_modules").is_dir():
        (root / "node_modules").symlink_to(source / "node_modules")  # read only; the archive carries none
    (parent / "apply-profile").mkdir(exist_ok=True)
    if data is not None:
        # Not the Duet clone: its origin is a real GitHub repo, and the export pushes to it.
        shutil.copytree(data, root / "data", symlinks=False, dirs_exist_ok=True, ignore=shutil.ignore_patterns("duet", "duet.lock", ".apply-profile*"))
    elif not bare:
        seed(root)
    return root


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("parent", type=Path, help="an empty folder to put job-search in")
    parser.add_argument("--source", type=Path, default=SOURCE)
    parser.add_argument("--data", type=Path, help="copy this data/ instead of seeding")
    parser.add_argument("--bare", action="store_true", help="no jobs")
    args = parser.parse_args(argv)
    root = make(args.parent.resolve(), args.source, args.data, args.bare)
    print(root)
    return 0


if __name__ == "__main__":
    sys.exit(main())
