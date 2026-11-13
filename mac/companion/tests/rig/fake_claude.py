#!/usr/bin/env python3
"""A stand-in for `claude -p` for the Jobs rig. It speaks stream-json like Claude Code and walks a job's piece
with the root's own scripts and fake-form.mjs (no browser).

It takes the companion's arguments and ignores what it has no use for (the model, the gate, the MCP config).
The rig folder (RIG_DIR, default: beside this file) holds:

  asks.json     {"3": ["allow", "<words>"]}: job 3's first piece ends with that ask (allow, robot or stuck).
                A third item names the piece it waits for: ["robot", "<words>", "send"]. A list of such
                lists gives several, one per piece. Each is used once (asks-used.json).
  hold-<n>      while this file exists, job n's Send waits before it presses (the Undo test).
  calls.jsonl   one line per run: the arguments and the piece's environment.

Pieces (MORROW_PIECE): prepare, send, fix, find, tidy. No piece: a chat, answered "Echo: <request>".
The jobs root is MORROW_JOBS, else the folder it runs in.
"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
RIG = Path(os.environ.get("RIG_DIR") or HERE)
ROOT = Path(os.environ.get("MORROW_JOBS") or os.getcwd())
HOLD_LIMIT = 120  # seconds a Send waits at most
PAGE = [
    {"label": "First name", "value": "Ada", "source": "profile", "kind": "text", "required": True},
    {"label": "Email", "value": "ada@example.test", "source": "profile", "kind": "text", "required": True},
    {"label": "Why do you want this job?", "value": "The work matters to me.", "source": "drafted", "kind": "textarea", "required": True},
]


def emit(event: dict) -> None:
    sys.stdout.write(json.dumps(event, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def say(text: str) -> None:
    emit({"type": "assistant", "message": {"content": [{"type": "text", "text": text}]}})


def finish(text: str, session: str | None, code: int = 0) -> None:
    emit({"type": "result", "subtype": "success", "is_error": False, "result": text, "session_id": session, "num_turns": 1})
    sys.exit(code)


def environment() -> dict[str, str]:
    env = {**os.environ, "JOB_SEARCH_ROOT": str(ROOT)}
    env.setdefault("APPLY_PROFILE_DIR", str(RIG / "apply-profile"))
    env["APPLY_CDP_PORT"] = "1"  # nothing here reaches a real Chrome
    return env


def tool(shown: str, argv: list[str]) -> subprocess.CompletedProcess[str]:
    """Shows `shown` as the command (what the real agent would type), runs `argv`."""
    emit({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Bash", "input": {"command": shown}}]}})
    return subprocess.run(argv, cwd=ROOT, env=environment(), capture_output=True, text=True, timeout=120)


def form(shown_args: str, *args: str) -> subprocess.CompletedProcess[str]:
    return tool(f"node scripts/apply/form.mjs {shown_args}", ["node", str(HERE / "fake-form.mjs"), *args])


def script(path: str, *args: str) -> subprocess.CompletedProcess[str]:
    return tool("node " + " ".join([path, *args]), ["node", str(ROOT / path), *args])


def read_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def scripted(num: str, piece: str) -> tuple[str, str] | None:
    """The next ask asks.json holds for this job and piece, marked used."""
    entry = read_json(RIG / "asks.json").get(num)
    if not isinstance(entry, list) or not entry:
        return None
    items = entry if isinstance(entry[0], list) else [entry]
    used = read_json(RIG / "asks-used.json")
    for index, item in enumerate(items):
        key = f"{num}:{index}"
        if key in used or len(item) < 2 or (len(item) > 2 and item[2] != piece):
            continue
        used[key] = True
        (RIG / "asks-used.json").write_text(json.dumps(used), encoding="utf-8")
        return str(item[0]), str(item[1])
    return None


def ask_and_end(num: str, piece: str, session: str | None) -> None:
    found = scripted(num, piece)
    if found:
        kind, words = found
        out = form(f'ask {num} {kind} "{words}"', "ask", num, kind, words)
        finish(f"#{num} asks ({kind}): {words}" if out.returncode == 0 else out.stdout.strip() or "The ask was refused.", session)


def walk_prepare(num: str, session: str | None) -> None:
    form(f"begin {num}", "begin", num)
    form(f"record {num} '[…]'", "record", num, json.dumps(PAGE))
    ask_and_end(num, "prepare", session)
    form(f"finish {num}", "finish", num)
    finish(f"Prepared #{num} up to the submit control.", session)


def walk_send(num: str, session: str | None) -> None:
    form(f"begin {num}", "begin", num)
    if form(f"grant {num}", "grant", num).returncode != 0:
        finish(f"No Send stands for #{num}; I did not press it.", session)
    ask_and_end(num, "send", session)
    hold, waited = RIG / f"hold-{num}", 0.0
    while hold.exists() and waited < HOLD_LIMIT:  # the Undo line: the companion kills this run if he takes it back
        time.sleep(0.1)
        waited += 0.1
    if form(f"grant {num}", "grant", num).returncode != 0:
        finish(f"His Send for #{num} was taken back; I did not press it.", session)
    emit({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "mcp__playwright__browser_click", "input": {"element": "Submit application"}}]}})
    out = form(f'outcome {num} --sent "Thank you. Your application has been received."', "submit", num)
    finish(f"Sent #{num}." if out.returncode == 0 else out.stdout.strip() or f"#{num} is not known to be sent.", session)


def walk_fix(num: str, session: str | None) -> None:
    sheet = script("scripts/apply/jobs.mjs", "sheet", num)
    try:
        notes = json.loads(sheet.stdout)[0].get("notes") or []
    except (ValueError, IndexError, AttributeError):
        notes = []
    for note in notes:
        if note.get("label") and not note.get("done"):
            script("scripts/apply/jobs.mjs", "fix", num, note["label"], "Changed as asked.")
    script("scripts/apply/jobs.mjs", "fixed", num)
    finish(f"Fixed #{num}.", session)


def main() -> None:
    args = sys.argv[1:]
    prompt = args[args.index("-p") + 1] if "-p" in args else ""
    session = next((args[args.index(f) + 1] for f in ("--session-id", "--resume") if f in args), None)
    RIG.mkdir(parents=True, exist_ok=True)
    piece, num = os.environ.get("MORROW_PIECE"), os.environ.get("MORROW_JOB")
    with open(RIG / "calls.jsonl", "a", encoding="utf-8") as calls:
        keep = {k: v for k, v in os.environ.items() if k.startswith("MORROW_") or k == "APPLY_PROFILE_DIR"}
        calls.write(json.dumps({"args": args, "env": keep, "cwd": os.getcwd()}) + "\n")
    emit({"type": "system", "subtype": "init", "session_id": session})
    if not piece:
        finish("Echo: " + prompt.strip(), session)
    if piece in ("prepare", "send", "fix") and not num:
        finish("No job was named.", session, 1)
    if piece == "prepare":
        walk_prepare(num, session)
    elif piece == "send":
        walk_send(num, session)
    elif piece == "fix":
        walk_fix(num, session)
    elif piece == "find":
        script("scripts/apply/jobs.mjs", "found", num, "--name", "Fay Fixture", "--title", "Recruiter", "--kind", "recruiter", "--note", "source: the rig")
        finish("Found 1 person.", session)
    elif piece == "tidy":
        script("scripts/apply/jobs.mjs", "tidy-read")
        finish("0 merges.", session)
    else:
        finish(f"The rig has no piece called {piece}.", session, 1)


if __name__ == "__main__":
    main()
