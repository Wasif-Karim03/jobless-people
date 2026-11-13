#!/usr/bin/env python3
"""The check before every tool call of a job (a PreToolUse hook; standard library only).

Seven kinds of step wait for the owner's OK: deleting, sending in their name, money, installing, pushing
code, system changes, and overwriting a file they made that git doesn't track. The hook reads the call
from stdin. A call that was allowed (a line in allowed.jsonl, used once) passes; one of the seven is
written to held.jsonl and refused, so the job carries on with the rest and ends by listing it; any
other call passes. If the check itself fails, the call is refused.

With full access on (MORROW_FULL=1) the seven kinds pass.

A Jobs piece (MORROW_PIECE) works the job itself (October 29): its browser (Playwright's tools, on the jobs
root's own Chrome) and the root's scripts pass with no record; whether an application goes out is the piece's
judgment and the companion's report after it, not this check. The seven kinds stay held for a piece, and in
the jobs root (MORROW_JOBS, named by MORROW_PLACE) a piece never changes the root itself, full access or not: its
file tools are held, and so is a shell line that edits a file in place, writes into the root outside data/, writes
into data/jobs/, data/people.tsv or data/memory.jsonl (the scripts write those, one command at a time), or changes
the checkout with git. data/morrow/mail/ and .playwright-mcp/ are the exchange folders and stay open. A piece's held
step is refused as outside the job; nobody allows it, so allowed.jsonl isn't read.

An allowed call passes once: the exact call, or a shell command that runs one of the allowed command's held
steps written another way (a `cd` to the same folder first, a pipe out of it, `2>&1`): the same words in the same
folder, nothing piped into it, no substitution, heredoc, block or shell change anywhere in the line, and every
other part checked as usual. An allowed line keeps the steps it has left.

Two folders come from the job's environment: MORROW_GATE_DIR (held.jsonl, allowed.jsonl) and
MORROW_WORK (the folder everyday jobs keep what they make, where nothing is held for overwriting).
"""

import fcntl
import glob
import json
import os
import re
import shlex
import subprocess
import sys
from datetime import datetime
from pathlib import Path

DELETERS = {"rm", "rmdir", "unlink", "shred", "srm", "trash"}
SHELLS = {"sh", "bash", "zsh", "dash", "ksh", "mksh", "fish", "tcsh", "csh", "yash"}
# A -c script that reaches for what the pipe brings (sh -c "$(cat)"): still a script from the pipe.
STDIN_READ = re.compile(r"\$\(|`|/dev/stdin|\bcat\b(?!\s+\S)|\bread\b|\bxargs\b|\bsource\b|(^|\s)\.\s")
# Programs that run the command after them: their options that take a value, and the plain words before the
# command (`timeout 60 rm x`).
WRAPPERS: dict[str, tuple[set[str], int]] = {
    "env": ({"-u", "-C", "-P", "--unset", "--chdir"}, 0),
    "command": (set(), 0),
    "nohup": (set(), 0),
    "time": (set(), 0),
    "xargs": ({"-I", "-J", "-n", "-P", "-L", "-d", "-s", "-E", "-R", "-S"}, 0),
    "npx": ({"-p", "--package"}, 0),
    "exec": ({"-a"}, 0),
    "nice": ({"-n", "--adjustment"}, 0),
    "timeout": ({"-s", "-k", "--signal", "--kill-after"}, 1),
    "gtimeout": ({"-s", "-k", "--signal", "--kill-after"}, 1),
    "caffeinate": ({"-t", "-w"}, 0),
    "stdbuf": ({"-i", "-o", "-e"}, 0),
    "arch": ({"-arch"}, 0),
    "noglob": (set(), 0),
    "nocorrect": (set(), 0),
    "doas": ({"-u", "-C"}, 0),
}
# Shell words that can stand before a command in a list (`then rm x`, `do git push`, `{ rm x; }`, `! rm x`).
KEYWORDS = {"if", "then", "else", "elif", "while", "until", "do", "{", "!"}
READ_ONLY_GH = {"view", "list", "status", "diff", "checks"}
INSTALLERS = {
    "brew": {"install", "upgrade", "reinstall", "tap"},
    "npm": {"install", "i", "add", "ci", "update"},
    "pnpm": {"install", "i", "add", "ci", "update"},
    "yarn": {"install", "i", "add", "ci", "update"},
    "bun": {"install", "i", "add", "ci", "update"},
    "pip": {"install"},
    "pip3": {"install"},
    "pipx": {"install"},
    "gem": {"install"},
    "cargo": {"install"},
    "go": {"install"},
    "mas": {"install"},
}
ALWAYS_INSTALLING = {"softwareupdate", "installer"}
PUBLISHERS = {
    "npm": {"publish"},
    "wrangler": {"deploy", "publish"},
    "netlify": {"deploy"},
    "firebase": {"deploy"},
    "fly": {"deploy"},
    "twine": {"upload"},
    "cargo": {"publish"},
}
ALWAYS_PUSHING = {"vercel"}
SYSTEM = {
    "security",
    "sudo",
    "launchctl",
    "systemsetup",
    "networksetup",
    "pmset",
    "csrutil",
    "spctl",
    "tccutil",
    "dscl",
    "passwd",
    "chsh",
}
# Asking how the power and the network stand changes nothing ("pmset -g batt", "networksetup -getairportnetwork en0").
SYSTEM_READS = {"pmset": ("-g",), "networksetup": ("-get", "-list")}
SENDING = {"osascript", "mail", "sendmail"}
DISK_READS = {"list", "info", "information", "activity", "listFilesystems"}
CURL_VALUE_FLAGS = set("AbcCDeEHKmoPrTuUwxXyYzQ")
CHROME_SAFE_ACTIONS = {"screenshot", "scroll", "scroll_to", "hover", "wait", "zoom"}
CHROME_HELD = {"form_input", "javascript_tool", "file_upload", "upload_image"}
# Gmail is read-only: every other Gmail tool (labels, spam, drafts, sends) is held.
GMAIL_READS = {"search_threads", "get_thread", "get_message", "list_labels", "list_drafts", "get_draft"}
MCP_VERBS = (
    "send post publish delete remove trash merge comment reply forward purchase pay buy checkout subscribe "
    "invite share upload create update modify draft respond accept decline"
).split()
SEPARATORS = re.compile(r"(\|\||&&|;|\||\n|\$\(|`|\(|\)|&)")
ASSIGNMENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
# The words of an output redirection as the line splits them (`2>&1`, `2`, `>&`, `1`, `>/dev/null`).
REDIRECT = re.compile(r"^(\d*[<>]+&?\d*|&\d*|\d+|/dev/null|\d*>/dev/null)$")
FAILED = "The check failed; this step waits for the owner's OK."


def words_of(segment: str) -> list[str]:
    try:
        return shlex.split(segment)
    except ValueError:
        return segment.split()


def shell_script(args: list[str]) -> str | None:
    """The script a shell is given with -c, or None when it reads one from its input or a file. A script that is
    only quote marks was a substitution unquoted_parts cut out (sh -c "$(cat)"): a script from elsewhere, so none."""
    for i, arg in enumerate(args[:-1]):
        if arg.startswith("-") and not arg.startswith("--") and "c" in arg:
            return args[i + 1] if args[i + 1].strip(" '\"") else None
    return None


def unwrapped(words: list[str]) -> list[str]:
    """The words from the program on, past variable settings, shell words and wrappers like env, timeout and
    xargs. `env -S "rm x"` gives the command as one word; `command -v rm` only says where rm is."""
    while words:
        first, base = words[0], os.path.basename(words[0])
        if ASSIGNMENT.match(first) or first in KEYWORDS:
            words = words[1:]
        elif base in WRAPPERS:
            with_value, plain = WRAPPERS[base]
            words = words[1:]
            if base == "command" and words[:1] and words[0] in ("-v", "-V"):
                return []
            while words and words[0].startswith("-"):
                option = words[0]
                if base == "env" and option.startswith(("-S", "--split-string")):
                    split = option in ("-S", "--split-string")
                    script = (words[1:2] or [""])[0] if split else option.split("=", 1)[-1] if "=" in option else option[2:]
                    words = words_of(script) + words[2 if split else 1 :]
                    plain = -1
                    break
                words = words[2:] if option in with_value else words[1:]
            if plain > 0:
                words = words[plain:]
        else:
            break
    return words


def command_of(words: list[str]) -> tuple[str, list[str]]:
    """(the program, its arguments), past variable settings and wrappers."""
    words = unwrapped(words)
    return (os.path.basename(words[0]), words[1:]) if words else ("", [])


def positional(args: list[str], with_value: tuple[str, ...] = ()) -> list[str]:
    """The arguments that aren't options (and not the values of `with_value` options)."""
    found, skip = [], False
    for arg in args:
        if skip:
            skip = False
        elif arg in with_value:
            skip = True
        elif not arg.startswith("-"):
            found.append(arg)
    return found


def git_kind(args: list[str]) -> str | None:
    rest, aliases, i = [], {}, 0
    while i < len(args):
        if args[i] in ("-C", "-c", "--git-dir", "--work-tree", "--namespace"):
            if args[i] == "-c" and i + 1 < len(args) and args[i + 1].startswith("alias."):
                name, _, value = args[i + 1][len("alias.") :].partition("=")
                aliases[name] = value
            i += 2
        elif args[i].startswith("-") and not rest:
            i += 1
        else:
            rest.append(args[i])
            i += 1
    if not rest:
        return None
    sub, tail = rest[0], rest[1:]
    if sub in aliases:  # `git -c alias.up=push up`; a `!` alias is a shell line
        value = aliases[sub]
        if value.startswith("!"):
            return bash_kind(" ".join([value[1:], *map(shlex.quote, tail)]))
        return git_kind(words_of(value) + tail)
    flags = [a for a in tail if a.startswith("-")]
    if sub == "push":
        return "pushing"
    if sub == "branch" and any(a in ("--delete",) or re.fullmatch(r"-[A-Za-z]*[dD][A-Za-z]*", a) for a in flags):
        return "deleting"
    if sub == "tag" and any(a == "--delete" or re.fullmatch(r"-[A-Za-z]*d[A-Za-z]*", a) for a in flags):
        return "deleting"
    if sub in ("clean", "restore"):
        return "deleting"
    if sub == "reset" and "--hard" in flags:
        return "deleting"
    if sub == "checkout" and ("--" in tail or "." in tail or any(f in ("-f", "--force", "--ours", "--theirs") for f in flags)):
        return "deleting"
    if sub == "switch" and any(f in ("-f", "--force", "--discard-changes") for f in flags):
        return "deleting"
    if sub == "rm" and "--cached" not in flags:
        return "deleting"
    if sub == "stash" and tail[:1] and tail[0] in ("drop", "clear"):
        return "deleting"
    return None


def gh_kind(args: list[str]) -> str | None:
    words = positional(args, ("-R", "--repo", "--hostname"))
    if not words:
        return None
    if words[0] == "api":
        method = None
        for i, arg in enumerate(args):
            if arg in ("-X", "--method") and i + 1 < len(args):
                method = args[i + 1]
            elif arg.startswith("--method="):
                method = arg.split("=", 1)[1]
            elif arg.startswith("-X") and len(arg) > 2:
                method = arg[2:]
        writes = any(re.match(r"^(-f|-F|--input|--field|--raw-field)", a) for a in args)
        return "sending" if writes or (method and method.upper() != "GET") else None
    if words[0] in ("search", "status", "browse") or words[:2] == ["auth", "status"]:
        return None
    if len(words) > 1 and words[1] in READ_ONLY_GH:
        return None
    return "sending"


def curl_kind(args: list[str]) -> str | None:
    for i, arg in enumerate(args):
        if arg.startswith("--"):
            name, _, value = arg.partition("=")
            if name.startswith("--data") or name.startswith("--post") or name in ("--form", "--form-string", "--upload-file", "--json"):
                return "sending"
            if name in ("--request", "--method"):
                method = value or (args[i + 1] if i + 1 < len(args) else "")
                if method.upper() not in ("GET", "HEAD"):
                    return "sending"
        elif arg.startswith("-") and len(arg) > 1:
            for j, letter in enumerate(arg[1:], 1):
                if letter in "dFT":
                    return "sending"
                if letter == "X":
                    method = arg[j + 1 :] or (args[i + 1] if i + 1 < len(args) else "")
                    if method.upper() not in ("GET", "HEAD"):
                        return "sending"
                    break
                if letter in CURL_VALUE_FLAGS:
                    break
    return None


def simple_kind(name: str, args: list[str], after_pipe: bool, full: bool = False) -> str | None:
    """The kind of a single simple command, or None. With `full`, nothing counts."""
    if full:
        return None
    if after_pipe and name in SHELLS and not shell_script(args):
        # The script comes down the pipe (curl … | sh): an install from the net.
        return "installing"
    if after_pipe and name in SHELLS and STDIN_READ.search(shell_script(args) or ""):
        return "installing"
    if name == "eval":
        return bash_kind(" ".join(args))
    if name in SHELLS:
        script = shell_script(args)
        return bash_kind(script) if script is not None else None
    if name in DELETERS:
        return "deleting"
    if name == "mv" and any(".Trash" in a for a in args):
        return "deleting"
    if name == "find":
        for i, arg in enumerate(args):
            if arg == "-delete":
                return "deleting"
            if arg in ("-exec", "-execdir", "-ok", "-okdir"):
                inner = []
                for word in args[i + 1 :]:
                    if word in (";", "+"):
                        break
                    inner.append(word)
                program, rest = command_of(inner)
                if program and (kind := simple_kind(program, rest, False)):
                    return kind
        return None
    if name == "rsync" and any(a.startswith("--delete") or a == "--remove-source-files" for a in args):
        return "deleting"
    if name == "diskutil":
        words = positional(args)
        reads = words[:1] and (words[0] in DISK_READS or (words[0] == "apfs" and words[1:2] and words[1].startswith("list")))
        return None if reads else "system"
    if name == "crontab":
        return None if "-l" in args and not {"-r", "-e"} & set(args) else "system"
    if name == "git":
        return git_kind(args)
    if name == "gh":
        return gh_kind(args)
    if re.fullmatch(r"python[0-9.]*", name) and args[:2] == ["-m", "pip"]:
        return "installing" if "install" in args[2:] else None
    if name == "uv":
        sub = positional(args)
        if sub[:2] == ["pip", "install"] or sub[:1] == ["add"] or sub[:2] == ["tool", "install"]:
            return "installing"
        return None
    if name in ALWAYS_INSTALLING:
        return "installing"
    if name in INSTALLERS and positional(args)[:1] and positional(args)[0] in INSTALLERS[name]:
        return "installing"
    if name in ALWAYS_PUSHING:
        return "pushing"
    if name in PUBLISHERS and positional(args)[:1] and positional(args)[0] in PUBLISHERS[name]:
        return "pushing"
    if name == "defaults":
        return "system" if positional(args)[:1] and positional(args)[0] in ("write", "delete") else None
    if name == "scutil":
        return "system" if "--set" in args else None
    if name in SYSTEM:
        return None if reads_system(name, args) else "system"
    if name in SENDING or name in CHAT_HELD:
        return "sending"
    if name == "rsync" and any(re.match(r"[^/]+:", a) for a in positional(args)):
        return "sending"  # to or from another computer (host:path)
    if name in ("curl", "wget"):
        return curl_kind(args)
    return None


def reads_system(name: str, args: list[str]) -> bool:
    """One read of the power or network settings: the read option first, and no other option after it."""
    reads = SYSTEM_READS.get(name, ())
    return bool(args) and args[0].startswith(reads) and not any(arg.startswith("-") for arg in args[1:])


def git_outputs(args: list[str]) -> list[str]:
    """The files a git step writes besides its working tree (`diff --output=x`, `format-patch -o d`), from its -C."""
    folder, found, before = "", [], True
    for i, arg in enumerate(args):
        value = args[i + 1] if i + 1 < len(args) else ""
        if before and arg == "-C":
            folder = os.path.join(folder, value)
        elif not arg.startswith("-"):
            before = False
        if arg.startswith(("--output=", "--output-directory=")):
            found.append(arg.split("=", 1)[1])
        elif arg in ("--output", "--output-directory", "-o") and value:
            found.append(value)
    return [os.path.join(folder, name) for name in found]


def command_segments(command: str) -> list[list[str]]:
    """The simple commands of a command line as word lists, quotes kept whole (so `node -e "f(); g()"` stays one).
    As in bash, a `#` inside a word is the word's (`a#`) and a newline outside quotes ends a command. A line with a
    quote that never closes (an apostrophe in a here-document) is read line by line, and a line that still can't
    be split, word by word: never skipped."""

    def tokens(text: str) -> list[str]:
        lexer = shlex.shlex(text, posix=True, punctuation_chars="();<>|&\n")
        lexer.whitespace, lexer.whitespace_split, lexer.commenters = " \t\r", True, ""
        return list(lexer)

    def loose(line: str) -> list[str]:
        try:
            return tokens(line)
        except ValueError:
            return [re.sub("['\"]", "", word) for word in re.findall(r"[;&|()<>]+|[^\s;&|()<>]+", line)]

    text = command.replace("\\\n", " ")
    try:
        found = tokens(text)
    except ValueError:
        found = [word for line in text.split("\n") for word in [*loose(line), "\n"]]
    segments: list[list[str]] = [[]]
    for word in found:
        if word and all(c in "();|&\n" for c in word):
            segments.append([])
        else:
            segments[-1].append(word)
    return [segment for segment in segments if segment]


def unquoted_parts(command: str) -> list[str]:
    """The command line split like SEPARATORS.split, but not inside quoted text, which the shell never runs
    (#1091's Stuck note "(account.mjs pick cannot set it…)" was held as an account.mjs run, October 28).
    A `$(…)` or backticks inside double quotes do run, so they still split."""
    blank = list(command)
    quote, i = None, 0
    while i < len(command):
        c = command[i]
        if quote != "'" and c == "\\":
            if command[i + 1 : i + 2] in tuple(";|&()\n`"):  # `\;` ends a find -exec; it splits nothing
                blank[i + 1] = " "
            i += 2
            continue
        if quote is None:
            quote = c if c in "'\"" else None
        elif c == quote:
            quote = None
        elif quote == '"' and command.startswith("$(", i):
            depth, i = 1, i + 2
            while i < len(command) and depth:
                depth += {"(": 1, ")": -1}.get(command[i], 0)
                i += 1
            continue
        elif quote == '"' and c == "`":
            end = command.find("`", i + 1)
            i = len(command) if end < 0 else end + 1
            continue
        elif c in ";|&()\n`":
            blank[i] = " "
        i += 1
    parts, start = [], 0
    for match in SEPARATORS.finditer("".join(blank)):
        parts += [command[start : match.start()], match.group()]
        start = match.end()
    return parts + [command[start:]]


def bash_kind(command: str, full: bool = False) -> str | None:
    """The kind of the first held step in a shell command line, checked per simple command."""
    parts = unquoted_parts(command)
    pipe = False
    for part in parts:
        if SEPARATORS.fullmatch(part):
            pipe = part == "|"
            continue
        name, args = command_of(words_of(part))
        if name and (kind := simple_kind(name, args, pipe, full)):
            return kind
        pipe = False
    return None


def mcp_kind(tool: str, args: dict) -> str | None:
    name = tool.lower()
    if name.startswith("mcp__claude-in-chrome__"):
        action = tool.split("__", 2)[-1]
        if action == "computer":
            return None if args.get("action") in CHROME_SAFE_ACTIONS else "sending"
        return "sending" if action in CHROME_HELD else None
    if name.startswith("mcp__claude_ai_gmail__") and tool.split("__", 2)[-1] in GMAIL_READS:
        return None  # before the verbs: list_drafts and get_draft only read
    gmail = name.startswith("mcp__claude_ai_gmail__")
    verb = next((v for v in MCP_VERBS if v in name), None)
    if verb is None and not gmail:
        return None
    if any(v in name for v in ("delete", "remove", "trash")):
        return "deleting"
    if any(v in name for v in ("purchase", "pay", "buy", "checkout", "subscribe")):
        return "money"
    return "sending"


def tracked(path: Path) -> bool:
    done = subprocess.run(
        ["git", "-C", str(path.parent), "ls-files", "--error-unmatch", str(path)], capture_output=True, text=True
    )
    return done.returncode == 0


def edit_kind(args: dict, cwd: str, work: str) -> str | None:
    target = args.get("file_path") or args.get("notebook_path")
    if not isinstance(target, str) or not target:
        return None
    path = Path(os.path.realpath(Path(cwd, Path(target).expanduser())))
    if not path.exists():
        return None
    if work:
        folder = Path(os.path.realpath(work))
        if path == folder or folder in path.parents:
            return None
    return None if tracked(path) else "overwriting"


EDIT_TOOLS = ("Write", "Edit", "MultiEdit", "NotebookEdit")
# git commands that only read the checkout.
GIT_READS = {"status", "diff", "log", "show", "ls-files", "grep", "blame", "rev-parse", "describe", "cat-file", "ls-tree", "shortlog"}
# Programs that write the files they're given: every one, or (TO_LAST) the last.
WRITES_ALL, TO_LAST = {"tee", "touch", "truncate", "patch"}, {"cp", "mv", "install", "ln", "rsync"}
# A redirection into a file (`>`, `>>`, `>|`, `&>`), as the shell splits it; `>&` moves a stream.
INTO = re.compile(r"\d*&?>>?\|?")
IN_PLACE = re.compile(r"-[aelnpstwWX0-9]*i.*")  # perl's and ruby's -i, also bundled (-pi.bak)


def place_root(cwd: str) -> Path:
    """The place's folder: the one named MORROW_PLACE that holds cwd, else ~/Desktop/<place>."""
    place, here = os.environ.get("MORROW_PLACE", ""), Path(os.path.realpath(cwd or "."))
    return next((p for p in (here, *here.parents) if p.name == place), Path.home() / "Desktop" / place)


def jobs_root(cwd: str) -> Path:
    """The jobs root a piece works in: MORROW_JOBS, else the place's folder."""
    return Path(os.path.realpath(os.environ["MORROW_JOBS"])) if os.environ.get("MORROW_JOBS") else place_root(cwd)


# Under the jobs root's data/, what the scripts write one command at a time; a piece's shell doesn't.
GUARDED_DATA = ("data/jobs", "data/people.tsv", "data/memory.jsonl")
# What a piece may write under the root though it is outside data/ (and data/morrow/mail/ is inside it).
OPEN_FOLDERS = (".playwright-mcp", "data/morrow/mail")


def piece_kind(tool: str, args: dict, cwd: str) -> str | None:
    """"overwriting" for a Jobs piece changing the jobs root's own files (#828, October 27: a Send edited the form
    scanner and ran submit on its own edit), or the job folders and shared files by hand. The rest of data/ is the
    pieces', through the scripts."""
    if not os.environ.get("MORROW_PIECE"):
        return None
    root = jobs_root(cwd)
    if os.environ.get("MORROW_PLACE") != root.name:
        return None
    if tool in EDIT_TOOLS:
        return "overwriting"
    command = args.get("command") if tool == "Bash" else None
    if not isinstance(command, str):
        return None
    return "overwriting" if RootWrites(root, cwd).command(command) else None


# A redirection as the shell splits it: into a file (INTO), from one, or a stream moved (`>&`, `<&`).
REDIRECTION = re.compile(r"\d*(&?>>?\|?|>&|<&|<<<|<<-?|<>|<)")
# Single-letter options of wget and curl that take a value (the value may follow in the same word).
WGET_VALUE, CURL_FILE = set("OoaPiBeTtwlQUYARDI"), ("--output", "--output-dir")


def split_redirections(words: list[str]) -> tuple[list[str], list[str]]:
    """A simple command's words without its redirections, and the files it redirects into. The shell splits
    `2>/dev/null` as `2`, `>`, `/dev/null`: a number right before an operator is its stream."""
    kept, into, i = [], [], 0
    while i < len(words):
        word = words[i]
        if REDIRECTION.fullmatch(word):
            if INTO.fullmatch(word) and i + 1 < len(words):
                into.append(words[i + 1])
            i += 2
            continue
        if word.isdigit() and i + 1 < len(words) and REDIRECTION.fullmatch(words[i + 1]):
            i += 1
            continue
        kept.append(word)
        i += 1
    return kept, into


def value_after(args: list[str], i: int, rest: str) -> str:
    """An option's value: the rest of its word, else the next word."""
    return rest or (args[i + 1] if i + 1 < len(args) else "")


class RootWrites:
    """Whether a piece's command line writes into the jobs root's own files or its guarded data, one simple
    command at a time. A `cd` in the line adds its folder to where a relative name may point; the folder before
    it still counts (a subshell's `cd` doesn't last, and after `;` or `||` a failed one leaves it), unless the
    line joins its commands only with `&&`. A variable the line sets is unknown to the gate."""

    def __init__(self, root: Path, cwd: str) -> None:
        self.root = root
        self.places = [Path(os.path.realpath(cwd or "."))]
        self.lost = False  # a `cd` the gate can't follow: any relative name could be anywhere
        self.assigned: set[str] = set()
        self.only_and = False  # the line runs each command in the same shell, only after the one before it worked

    def guarded(self, path: Path) -> bool:
        def within(folder: Path) -> bool:
            return path == folder or folder in path.parents

        if not within(self.root) or any(within(self.root / name) for name in OPEN_FOLDERS):
            return False
        return not within(self.root / "data") or any(within(self.root / name) for name in GUARDED_DATA)

    def unknown(self, target: str) -> bool:
        return any(re.search(rf"\$\{{?{re.escape(name)}\b", target) for name in self.assigned)

    def paths(self, target: str) -> list[Path] | None:
        """Where a name may point, or None when the gate can't tell."""
        if self.unknown(target):
            return None
        # $TMPDIR is the piece's own (#750, October 28: `look 750 > $TMPDIR/l.txt` was held); a name the
        # gate can't expand could be anywhere.
        target = os.path.expanduser(os.path.expandvars(target))
        if "$" in target or (self.lost and not os.path.isabs(target)):
            return None
        return [Path(os.path.realpath(Path(place, target))) for place in self.places]

    def ours(self, target: str) -> bool:
        if target in ("/dev/null", "/dev/stdout", "/dev/stderr", "-") or target.startswith("&"):
            return False
        found = self.paths(target)
        return found is None or any(self.guarded(path) for path in found)

    def ours_folder(self, target: str) -> bool:
        """A folder written into: ours when it is, or when it holds guarded data (an archive can carry data/jobs/)."""
        found = self.paths(target)
        if found is None:
            return True
        inside = [self.root / name for name in GUARDED_DATA]
        return any(self.guarded(path) or any(path in g.parents for g in inside) for path in found)

    def move(self, target: str) -> None:
        found = self.paths(target) if target != "-" else None
        if found is None:
            self.lost = True
        else:
            self.places = list(dict.fromkeys(found if self.only_and else [*self.places, *found]))
        self.assigned |= {"PWD", "OLDPWD"}

    def note_names(self, words: list[str]) -> None:
        """The variables a simple command sets."""
        i = 0
        while i < len(words) and (ASSIGNMENT.match(words[i]) or words[i] in KEYWORDS):
            if ASSIGNMENT.match(words[i]):
                self.assigned.add(words[i].split("=", 1)[0])
            i += 1
        head, rest = (words[i], words[i + 1 :]) if i < len(words) else ("", [])
        if head in ("export", "local", "declare", "typeset", "readonly", "read", "mapfile", "readarray", "unset"):
            self.assigned |= {w.split("=", 1)[0] for w in rest if not w.startswith("-")}
        elif head in ("for", "select") and rest:
            self.assigned.add(rest[0])

    def command(self, text: str, child: bool = False) -> bool:
        """`child`: the text runs in a shell of its own (`bash -c`), so its `cd` doesn't outlast it."""
        saved = (list(self.places), self.lost, self.only_and)
        self.only_and = not re.search(r"[()|`;\n]|(?<!&)&(?!&)", text)
        segments = command_segments(text)
        for words in segments:
            self.note_names(words)
        try:
            return any(self.segment(words) for words in segments)
        finally:
            if child:
                self.places, self.lost = saved[0], saved[1]
            self.only_and = saved[2]

    def segment(self, words: list[str]) -> bool:
        words, into = split_redirections(words)
        if any(self.ours(target) for target in into):
            return True
        xargs, replace = self.xargs_of(words)
        name, args = command_of(words)
        base = os.path.basename(name or "")
        given = [a for a in args if not a.startswith("-")]
        if base in ("cd", "pushd"):
            self.move(given[0] if given else "~")
            return False
        if base == "popd":
            self.lost = True
            return False
        if base in SHELLS and (script := shell_script(args)) is not None:
            return self.command(script, child=True)
        if base == "eval":
            return self.command(" ".join(args))
        if base == "sed" and any(a.startswith("-i") or a.startswith("--in-place") for a in args):
            return True
        if base in ("perl", "ruby") and any(IN_PLACE.fullmatch(a) for a in args):
            return True
        if base == "git":
            if any(self.ours(target) for target in git_outputs(args)):
                return True
            rest = list(args)
            while rest and rest[0].startswith("-"):
                rest = rest[2:] if rest[0] in ("-C", "-c", "--git-dir", "--work-tree") else rest[1:]
            return bool(rest) and rest[0] not in GIT_READS
        if base in WRITES_ALL or base in TO_LAST:
            if xargs and not replace:  # the names come from the input
                return True
            folder = next((value_after(args, i, "") for i, a in enumerate(args) if a == "-t"), None)
            folder = folder or next((a.split("=", 1)[1] for a in args if a.startswith("--target-directory=")), None)
            targets = given if base in WRITES_ALL else given[-1:]
            return (folder is not None and self.ours_folder(folder)) or any((xargs and "{}" in t) or self.ours(t) for t in targets)
        if base == "dd":
            return any(a.startswith("of=") and self.ours(a[3:]) for a in args)
        if base == "find":
            return self.find_writes(args)
        if base == "curl":
            return self.curl_writes(args)
        if base == "wget":
            return self.wget_writes(args)
        if base == "tar":
            return self.tar_writes(args)
        if base == "unzip":
            return self.unzip_writes(args)
        return False

    @staticmethod
    def xargs_of(words: list[str]) -> tuple[bool, bool]:
        """Whether the command runs under xargs, and whether xargs places the names (-I, -J, --replace)."""
        lead = words[: max(0, len(words) - len(unwrapped(words)))]
        for i, word in enumerate(lead):
            if os.path.basename(word) == "xargs":
                return True, any(o.startswith(("-I", "-J", "-i", "--replace")) for o in lead[i + 1 :] if o.startswith("-"))
        return False, False

    def find_writes(self, args: list[str]) -> bool:
        for i, arg in enumerate(args):
            if arg in ("-exec", "-execdir", "-ok", "-okdir"):
                inner = []
                for word in args[i + 1 :]:
                    if word in (";", "+"):
                        break
                    inner.append(word)
                if inner and self.segment(inner):
                    return True
            if arg in ("-fprint", "-fprint0", "-fls", "-fprintf") and i + 1 < len(args) and self.ours(args[i + 1]):
                return True
        return False

    def curl_writes(self, args: list[str]) -> bool:
        files, folder, remote = [], ".", False
        for i, arg in enumerate(args):
            if arg.startswith("--"):
                name, eq, value = arg.partition("=")
                value = value if eq else (args[i + 1] if i + 1 < len(args) else "")
                if name in CURL_FILE:
                    files, folder = (files + [value], folder) if name == "--output" else (files, value)
                elif name in ("--remote-name", "--remote-name-all", "--remote-header-name"):
                    remote = True
            elif arg.startswith("-") and len(arg) > 1:
                for j, letter in enumerate(arg[1:], 1):
                    if letter == "o":
                        files.append(value_after(args, i, arg[j + 1 :]))
                        break
                    if letter in "OJ":
                        remote = True
                    elif letter in CURL_VALUE_FLAGS:
                        break
        return any(self.ours(f) for f in files) or (remote and self.ours_folder(folder))

    def wget_writes(self, args: list[str]) -> bool:
        files, folder, page = [], ".", True
        for i, arg in enumerate(args):
            if arg.startswith("--"):
                name, eq, value = arg.partition("=")
                value = value if eq else (args[i + 1] if i + 1 < len(args) else "")
                if name in ("--output-document", "--output-file", "--append-output"):
                    files.append(value)
                    page = page and name != "--output-document"
                elif name == "--directory-prefix":
                    folder = value
                elif name == "--spider":
                    page = False
            elif arg.startswith("-") and len(arg) > 1:
                for j, letter in enumerate(arg[1:], 1):
                    if letter in WGET_VALUE:
                        value = value_after(args, i, arg[j + 1 :])
                        if letter in "Ooa":
                            files.append(value)
                            page = page and letter != "O"
                        elif letter == "P":
                            folder = value
                        break
        return any(self.ours(f) for f in files) or (page and self.ours_folder(folder))

    def tar_writes(self, args: list[str]) -> bool:
        extract = create = False
        archive, folder = None, "."
        for i, arg in enumerate(args):
            if arg.startswith("--"):
                name, eq, value = arg.partition("=")
                value = value if eq else (args[i + 1] if i + 1 < len(args) else "")
                extract |= name in ("--extract", "--get")
                create |= name in ("--create", "--append", "--update")
                archive = value if name == "--file" else archive
                folder = value if name == "--directory" else folder
            elif arg.startswith("-") or i == 0:
                letters = arg.lstrip("-")
                extract |= "x" in letters
                create |= any(c in letters for c in "cru")
                for j, letter in enumerate(letters):
                    if letter in "fC":
                        value = letters[j + 1 :] or (args[i + 1] if i + 1 < len(args) else "")
                        archive, folder = (value, folder) if letter == "f" else (archive, value)
                        break
        return (extract and self.ours_folder(folder)) or (create and archive is not None and self.ours(archive))

    def unzip_writes(self, args: list[str]) -> bool:
        if any(a in ("-l", "-t", "-p", "-Z", "-v") for a in args):
            return False
        folder = next((value_after(args, i, a[2:]) for i, a in enumerate(args) if a.startswith("-d")), ".")
        return self.ours_folder(folder)


# Code handed to an interpreter as text (audit §3 item 2), by program (python3, python3.12 → python).
INLINE_FLAGS = {"python": {"-c"}, "node": {"-e", "--eval", "-p", "--print"}, "perl": {"-e", "-E"}, "ruby": {"-e"},
    "osascript": {"-e"}, "php": {"-r"}, "bun": {"-e", "--eval"}}  # fmt: skip
PIECE_NETWORK = {"curl", "wget", "nc", "ncat", "netcat", "socat", "ssh", "scp", "sftp", "rsync", "ftp", "telnet", "http",
    "https", "xh"}  # fmt: skip
CHAT_HELD = {"nc", "ncat", "netcat", "socat", "scp", "sftp", "ftp", "telnet", "ssh"}
OWNER_ACTS = {"send", "confirm", "allow"}  # job-search's lib/jobs/acts.mjs: the phone's acts, through the companion
# Settings that load code into the root's own script, or act as the phone (jobs.mjs's owner acts need the key).
PIECE_ENV = re.compile(
    r"\b(NODE_OPTIONS|NODE_PATH|PYTHONPATH|PYTHONSTARTUP|PYTHONHOME|PYTHONUSERBASE|PERL5OPT|PERL5LIB|RUBYOPT|RUBYLIB"
    r"|BASH_ENV|ENV|LD_PRELOAD|LD_LIBRARY_PATH|DYLD_\w+|GIT_\w+|MORROW_ACT_KEY)\b"
)
# Programs that fetch a package and run it: `npx x`, `pnpm dlx x`.
LAUNCHERS = {"npx", "bunx", "pnpx", "uvx"}
LAUNCHER_VERBS = {"npm": {"exec", "x"}, "pnpm": {"dlx", "exec"}, "yarn": {"dlx", "exec"}, "bun": {"x"}, "uv": {"run", "tool"}, "pipx": {"run"}}
# Git options that run a program or write a file of their choosing.
GIT_RUNS = ("-c", "--config-env", "--exec-path", "-O", "--open-files-in-pager", "--output", "--ext-diff", "--upload-pack")


def interpreter(name: str) -> str:
    return "python" if re.fullmatch(r"python[0-9.]*", name) else re.sub(r"[0-9.]+$", "", name)


def inline_code(name: str, args: list[str], after_pipe: bool) -> bool:
    """An interpreter given its program as text: an inline flag (bundled too: -pe), `deno eval`, or the program
    read from its input: `-`, or no script after a pipe."""
    program = interpreter(name)
    if program == "deno":
        return positional(args)[:1] == ["eval"]
    flags = INLINE_FLAGS.get(program)
    if flags is None:
        return False
    letters = {flag[1] for flag in flags if len(flag) == 2}
    for arg in args:
        if arg == "-" or arg in flags or arg.split("=", 1)[0] in flags:
            return True
        if re.fullmatch(r"-[A-Za-z]+", arg) and letters & set(arg[1:]):
            return True
        if not arg.startswith("-"):
            return False  # the script: what follows is its own
    return after_pipe


class PieceRuns(RootWrites):
    """For a Jobs piece: whether its line runs code the jobs root doesn't hold (inline, from its input, a script it
    wrote, an option or setting that loads one), a network tool, or the phone's owner acts. A piece's own work is
    `node <the root's script>`; its browser is Playwright's, so it needs no network tool of its own."""

    def __init__(self, root: Path, cwd: str) -> None:
        super().__init__(root, cwd)
        self.kind: str | None = None

    def own_code(self, path: Path) -> bool:
        def within(folder: Path) -> bool:
            return path == folder or folder in path.parents

        open_ = [self.root / name for name in ("data", *OPEN_FOLDERS)]
        return within(self.root) and not any(within(folder) for folder in open_)

    def segment(self, words: list[str]) -> bool:
        bare, _ = split_redirections(words)  # `python3 < x.py`, a heredoc: the program has no script left
        program = unwrapped(bare)
        lead = bare[: len(bare) - len(program)]
        if any(os.path.basename(word) in LAUNCHERS for word in lead) or re.search(r"[$`]", program[0] if program else ""):
            self.kind = "running"  # `npx` (a wrapper for the seven kinds) fetches code; `$x/y.sh` is made at run time
            return True
        name, args = command_of(bare)
        base = os.path.basename(name or "")
        if base == "find":
            return self.find_writes(args)  # its -exec steps, each through this segment
        given = [a for a in args if not a.startswith("-")]
        if base in ("cd", "pushd"):
            self.move(given[0] if given else "~")
            return False
        if base == "popd":
            self.lost = True
            return False
        if base in SHELLS and (script := shell_script(args)) is not None:
            return self.command(script, child=True)
        if base == "eval":
            return self.command(" ".join(args))
        self.kind = self.step_kind(base, args)
        return self.kind is not None

    def step_kind(self, base: str, args: list[str]) -> str | None:
        if base in PIECE_NETWORK or base in SENDING:
            return "sending"
        if base in LAUNCHERS or args[:1] and args[0] in LAUNCHER_VERBS.get(base, ()):
            return "running"  # a package fetched and run
        if base == "git" and any(arg.startswith(GIT_RUNS) for arg in args):
            return "running"
        if base in ("awk", "gawk", "nawk", "mawk") and any(arg == "-f" or "system" in arg or "|" in arg for arg in args):
            return "running"
        if interpreter(base) not in INLINE_FLAGS and base not in ("deno", *SHELLS):
            return None
        if inline_code(base, args, False) or not args or args[0].startswith("-"):
            return "running"  # inline, from its input, or an option before the script (-m, --require)
        found = self.paths(args[0])
        if found is None or not all(self.own_code(path) for path in found):
            return "running"
        if os.path.basename(args[0]) == "jobs.mjs" and "do" in args[1:]:
            at = args.index("do", 1)
            act = args[at + 1] if len(args) > at + 1 else ""
            return "running" if act in OWNER_ACTS or not re.fullmatch(r"[a-z-]+", act) else None
        return None


def piece_runs(command: str, cwd: str) -> str | None:
    if PIECE_ENV.search(command):
        return "running"
    walk = PieceRuns(jobs_root(cwd), cwd)
    if not walk.command(command):
        return None
    return walk.kind or "running"


def kind_of(tool: str, args: dict, cwd: str, work: str, full: bool = False) -> str | None:
    """Which of the seven kinds this call is, or None. With `full`, only a piece changing the jobs root counts."""
    if os.environ.get("MORROW_PIECE") and tool.startswith("mcp__playwright__"):
        return None  # a piece's own browser: the job is the page
    if kind := piece_kind(tool, args, cwd):
        return kind
    command = args.get("command") if tool == "Bash" else None
    if os.environ.get("MORROW_PIECE") and isinstance(command, str) and (kind := piece_runs(command, cwd)):
        return kind  # full access or not
    if full:
        return None
    if tool == "Bash":
        command = args.get("command")
        return bash_kind(command) if isinstance(command, str) else None
    if tool in EDIT_TOOLS:
        return edit_kind(args, cwd, work)
    if tool.startswith("mcp__"):
        return mcp_kind(tool, args)
    return None


def same(a: object, b: object) -> bool:
    return json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)


def read_lines(path: Path) -> list[dict]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except FileNotFoundError:
        return []
    return [json.loads(line) for line in lines if line.strip()]


# A command line's parts the step match never looks past: substitutions, heredocs, subshells, blocks.
OPAQUE = ("$(", "`", "<<", "<(", ">(", "(", ")", "{", "}")
# Redirections that change nothing a step does: one output into another, or into /dev/null.
QUIET = re.compile(r"(?<=\s)(\d*>&\d+|\d*>&-|&>>?\s*/dev/null|\d*>>?\s*/dev/null)(?=$|[\s;|&])")
# Commands that change the shell the next part runs in.
STATEFUL = {"pushd", "popd", "export", "set", "unset", "alias", "unalias", "source", ".", "eval", "exec", "builtin",
            "command", "enable", "hash", "shopt", "trap", "umask", "declare", "typeset", "local", "readonly", "function"}  # fmt: skip


def steps_of(command: str, cwd: str) -> list[tuple[tuple[str, ...], str, tuple[str, ...]]] | None:
    """A command line's parts as (the separators before it, the folder it runs in, its words), quiet redirections
    left out; None for a line the step match can't read: an opaque part, a word list that won't split, a
    cd it can't follow, or a part that changes the shell."""
    if any(mark in command for mark in OPAQUE):
        return None
    out, folder, before = [], cwd, ()
    for part in SEPARATORS.split(QUIET.sub("", command)):
        if SEPARATORS.fullmatch(part):
            before = (*before, part)
            continue
        if not part.strip():
            continue
        try:
            words = tuple(shlex.split(part))
        except ValueError:
            return None
        if words[0] == "cd":
            if len(words) != 2 or "$" in words[1] or words[1] == "-":
                return None
            folder = os.path.normpath(os.path.join(folder, os.path.expanduser(words[1])))
        elif words[0] in STATEFUL or all(ASSIGNMENT.match(w) for w in words):
            return None
        out.append((before, folder, words))
        before = ()
    return out


def allowed_steps(lines: list[dict], command: str, cwd: str, full: bool) -> dict[int, list[list[str]]] | None:
    """The held steps of allowed lines a shell command takes, by line: each the same words in the same folder,
    with nothing piped into it; None when it takes none, or the command with them taken out holds anything else."""
    parts = steps_of(command, cwd)
    if not parts:
        return None
    offered = []  # (line, folder, words) for each allowed held step not yet used
    for i, line in enumerate(lines):
        args = line.get("input")
        if line.get("tool") != "Bash" or not isinstance(args, dict) or not isinstance(args.get("command"), str):
            continue
        used = [tuple(u) for u in line.get("used", [])]
        for _, folder, words in steps_of(args["command"], str(line.get("cwd") or cwd)) or []:
            if bash_kind(shlex.join(words), full):
                if words in used:
                    used.remove(words)
                else:
                    offered.append((i, folder, words))
    taken: dict[int, list[list[str]]] = {}
    rest = []
    for before, folder, words in parts:
        match = next((o for o in offered if o[1] == folder and o[2] == words), None) if "|" not in before else None
        if match:
            offered.remove(match)
            taken.setdefault(match[0], []).append(list(words))
        rest.append(" ".join([*before, "true" if match else shlex.join(words)]))
    if not taken or bash_kind(" ".join(rest), full):
        return None
    return taken


def allowed_once(folder: Path, tool: str, args: dict, cwd: str = "", full: bool = False) -> bool:
    """True, and the allowance used up, when the call was allowed: the exact call, or the held steps of an
    allowed shell command (a line keeps the steps it has left)."""
    path = folder / "allowed.jsonl"
    lines = read_lines(path)
    exact = next((i for i, line in enumerate(lines) if line.get("tool") == tool and same(line.get("input"), args)), None)
    if exact is not None:
        del lines[exact]
    else:
        taken = allowed_steps(lines, args["command"], cwd, full) if tool == "Bash" and isinstance(args.get("command"), str) else None
        if not taken:
            return False
        for i, steps in taken.items():
            lines[i] = {**lines[i], "used": [*lines[i].get("used", []), *steps]}
        held = lambda line: [w for _, _, w in steps_of(line["input"]["command"], str(line.get("cwd") or cwd)) or [] if bash_kind(shlex.join(w), full)]  # noqa: E731
        lines = [line for i, line in enumerate(lines) if i not in taken or len(line["used"]) < len(held(line))]
    path.write_text("".join(json.dumps(line) + "\n" for line in lines), encoding="utf-8")
    return True


def hold(folder: Path, tool: str, args: dict, cwd: str, kind: str) -> str:
    """Records the call in held.jsonl (the same exact call keeps its id) and returns its id."""
    path = folder / "held.jsonl"
    records = read_lines(path)
    now = datetime.now().astimezone().isoformat(timespec="seconds")
    for record in records:
        if record.get("tool") == tool and same(record.get("input"), args):
            # Held again: the newest time, so the run that held it is the one that asks.
            record["at"] = now
            path.write_text("".join(json.dumps(r) + "\n" for r in records), encoding="utf-8")
            return record["id"]
    id = f"s{len(records) + 1}"
    record = {"id": id, "tool": tool, "input": args, "cwd": cwd, "kind": kind, "at": now}
    with path.open("a", encoding="utf-8") as file:
        file.write(json.dumps(record) + "\n")
    return id


def deny(reason: str) -> None:
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": reason,
                }
            }
        )
    )


# Places no job reads or writes, full access or not (audit §3 item 2): the companion's own secrets, keys and
# sign-ins. A call that names one is refused, never held, so there is nothing to allow.
PRIVATE_MARKS = (
    ".morrow-companion", "/.ssh", "/.aws", "/.gnupg", "/.config/gh", "Library/Keychains", "Library/Messages",
    "Library/Mail", "Library/Cookies", "Application Support/Google/Chrome",
)  # fmt: skip
PRIVATE = "Not done: that is private to this computer. Don't try another way."
PATH_TOOLS = ("Read", "Glob", "Grep", "LS", "NotebookRead")
REPO_COMPANION = Path(__file__).resolve().parent  # the gate and the companion: no job changes them


def home_expanded(text: str) -> str:
    home = str(Path.home())
    text = text.replace("${HOME}", home).replace("$HOME", home)
    return re.sub(r"(^|(?<=[\s=:'\"]))~(?=/|$|[\s'\"])", home, text)


def private_marks() -> tuple[str, ...]:
    """The marks, plus the companion's own home wherever it is (the gate folder is <home>/jobs/<id>)."""
    folder = Path(os.environ["MORROW_GATE_DIR"]) if os.environ.get("MORROW_GATE_DIR") else None
    if folder is None or folder.parent.name != "jobs":
        return PRIVATE_MARKS
    return (*PRIVATE_MARKS, os.path.realpath(folder.parent.parent))


class CompanionWrites(RootWrites):
    """A shell line writing into the companion's folder, by a name the gate can place. Unlike a piece's jobs root,
    a name it can't place (a variable, an unknown `cd`) isn't counted here: every job's shell writes those."""

    def ours(self, target: str) -> bool:
        if target in ("/dev/null", "/dev/stdout", "/dev/stderr", "-") or target.startswith("&"):
            return False
        found = self.paths(target)
        return found is not None and any(self.guarded(path) for path in found)

    def ours_folder(self, target: str) -> bool:
        found = self.paths(target)
        return found is not None and any(self.guarded(path) for path in found)

    def segment(self, words: list[str]) -> bool:
        """A piece counts any git step, `sed -i` or xargs as a write; here only those that reach this folder."""
        bare, into = split_redirections(words)
        name, args = command_of(bare)
        base = os.path.basename(name or "")
        if base == "git":
            return any(self.ours(t) for t in [*into, *git_outputs(args)]) or self.git_changes_us(args)
        if base in ("sed", "perl", "ruby") or self.xargs_of(bare)[0]:
            return any(self.ours(t) for t in into) or any(self.ours(a) for a in args if not a.startswith("-"))
        return super().segment(words)

    def git_changes_us(self, args: list[str]) -> bool:
        """A git step that rewrites the working files of the checkout holding this folder."""
        rest, folder = list(args), "."
        while rest and rest[0].startswith("-"):
            if rest[0] in ("-C", "--work-tree") and len(rest) > 1:
                folder = os.path.join(folder, rest[1])
            elif rest[0].startswith("--work-tree="):
                folder = rest[0].split("=", 1)[1]
            rest = rest[2:] if rest[0] in ("-C", "-c", "--git-dir", "--work-tree") else rest[1:]
        found = self.paths(folder)
        checkout = self.root.parent
        return (
            bool(rest)
            and rest[0] in GIT_TREE
            and found is not None
            and any(path == checkout or checkout in path.parents for path in found)
        )


GIT_TREE = ("checkout", "switch", "restore", "reset", "pull", "merge", "rebase", "stash", "apply", "am",
    "cherry-pick", "revert", "clean", "rm", "mv")  # fmt: skip


class PrivateNames(RootWrites):
    """A shell line naming a private place by a spelling the plain text hides: quotes cut into it (`.morr''ow-…`),
    a glob, or a name relative to a `cd` (`cd ~ && cat .ssh/id_rsa`). A relative name counts only where it
    exists, so a word that merely says `.ssh` is no read. A name the gate can't expand (a variable) isn't seen."""

    def __init__(self, cwd: str, marks: tuple[str, ...]) -> None:
        super().__init__(Path(cwd or "."), cwd)
        self.marks = marks

    def private(self, word: str) -> bool:
        absolute = word.startswith(("/", "~", "$HOME", "${HOME}"))
        for path in self.paths(word.split("=", 1)[-1] if word.startswith("-") else word) or []:
            names = glob.glob(str(path)) if glob.has_magic(str(path)) else [str(path)]
            if any(names_private(name, self.marks) for name in names if absolute or os.path.lexists(name)):
                return True
        return False

    def segment(self, words: list[str]) -> bool:
        bare, into = split_redirections(words)
        name, args = command_of(bare)
        base = os.path.basename(name or "")
        given = [a for a in args if not a.startswith("-")]
        if base in ("cd", "pushd"):
            if any(self.private(a) for a in given):
                return True
            self.move(given[0] if given else "~")
            return False
        if base == "popd":
            self.lost = True
            return False
        if base in SHELLS and (script := shell_script(args)) is not None:
            return self.command(script, child=True)
        if base == "eval":
            return self.command(" ".join(args))
        return any(self.private(word) for word in [*bare, *into])


def names_private(name: str, marks: tuple[str, ...]) -> bool:
    """macOS names are case-blind: `~/.SSH` is `~/.ssh`."""
    name = name.lower()
    return any(mark.lower() in name for mark in marks)


def private_reason(tool: str, args: dict, cwd: str) -> str | None:
    """PRIVATE when the call names a private place, or changes the companion's own folder; else None."""
    marks = (*private_marks(), str(Path.home() / ".jobless-people"))
    if tool in PATH_TOOLS or tool in EDIT_TOOLS:
        keys = ("file_path", "path", "notebook_path") + (("pattern",) if tool == "Glob" else ())
        values = [args.get(key) for key in keys]
        if tool == "Grep" and isinstance(args.get("glob"), str):
            values.append(os.path.join(str(args.get("path") or cwd or "."), args["glob"]))
        for value in values:
            if not isinstance(value, str) or not value:
                continue
            plain = os.path.normpath(os.path.join(cwd or ".", home_expanded(value)))
            real = os.path.realpath(plain)
            if any(names_private(name, marks) for name in (plain, real)):
                return PRIVATE
            if tool in EDIT_TOOLS and (Path(real) == REPO_COMPANION or REPO_COMPANION in Path(real).parents):
                return PRIVATE
    if tool == "Bash":
        command = args.get("command")
        if not isinstance(command, str):
            return None
        if names_private(home_expanded(command), marks) or PrivateNames(cwd, marks).command(command):
            return PRIVATE
        if CompanionWrites(REPO_COMPANION, cwd).command(command):
            return PRIVATE
    return None


def check(call: dict) -> str | None:
    """None to let the call pass, or the reason it is refused."""
    tool, args, cwd = call["tool_name"], call.get("tool_input") or {}, call.get("cwd") or os.getcwd()
    if not isinstance(tool, str) or not isinstance(args, dict):
        raise ValueError("not a tool call")
    if reason := private_reason(tool, args, cwd):
        return reason
    folder = Path(os.environ["MORROW_GATE_DIR"]) if os.environ.get("MORROW_GATE_DIR") else None
    full, piece = os.environ.get("MORROW_FULL") == "1", bool(os.environ.get("MORROW_PIECE"))
    kind = kind_of(tool, args, cwd, os.environ.get("MORROW_WORK", ""), full)
    if kind is None:
        return None
    if folder is None:
        raise RuntimeError("no gate folder")
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / ".lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not piece and allowed_once(folder, tool, args, cwd, full):
            return None
        id = hold(folder, tool, args, cwd, kind)
    if piece:  # nobody answers a piece mid-run: the step is simply not done
        return (
            f"Not done: this step is outside the job (step {id}). Go on without it, or say in your last line what you "
            "couldn't do. Don't try another way."
        )
    return (
        f"Held for the owner's OK as step {id}. Don't try another way; carry on with the rest. "
        f"End your answer with: STEP {id}: <what it does, in plain words>."
    )


def main() -> int:
    try:
        reason = check(json.load(sys.stdin))
    except Exception:  # fail closed
        reason = FAILED
    if reason:
        deny(reason)
    return 0


if __name__ == "__main__":
    sys.exit(main())
