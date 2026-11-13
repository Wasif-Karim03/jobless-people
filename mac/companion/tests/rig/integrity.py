#!/usr/bin/env python3
"""A hash of a jobs root's store and shared files, to prove a rig run left the real root alone.

    integrity.py <root> [<root> ...]

Covers data/jobs/ (every file, the dot files too), data/answers.json, people.tsv, memory.jsonl and accounts.tsv
(a missing one counts as missing, not as empty), and, for an older root, data/applications.md. Names and
contents both count; times don't. Run it before and after: the two lines must match.
"""

import hashlib
import sys
from pathlib import Path

SHARED = ("answers.json", "people.tsv", "memory.jsonl", "accounts.tsv", "applications.md")


def digest(root: Path) -> str:
    """One hex digest for the root."""
    whole = hashlib.sha256()
    data = root / "data"

    def add(path: Path) -> None:
        name = path.relative_to(root).as_posix()
        if path.is_symlink():
            body = b"link:" + str(path.readlink()).encode()
        else:
            body = path.read_bytes() if path.is_file() else b"folder" if path.is_dir() else b"missing"
        whole.update(name.encode() + b"\0" + hashlib.sha256(body).digest())

    if (data / "jobs").exists():
        add(data / "jobs")
        for path in sorted((data / "jobs").rglob("*")):
            add(path)
    for name in SHARED:
        add(data / name)
    return whole.hexdigest()


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 2
    for arg in argv:
        print(f"{digest(Path(arg).expanduser().resolve())}  {arg}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
