"""A site's verification code or link from the owner's Gmail, for a job at an account step (October 29).

The Gmail connector the pieces search hides verification mail (an Oracle code and two
Workday links: none showed, though each came), and a piece's sandbox can't reach IMAP. So the companion reads
it: `account.mjs mail` in the jobs root (job-search) writes data/morrow/mail/<#>.want.json ({since, until}), and while that
stands the companion reads all mail and Spam over IMAP, read-only, and writes <#>.json ({at, mails, error}):
every mail since `since`, newest first, with its sender, subject, time, words and links. Nothing here guesses
which mail is the site's or which link or code matters: the agent reads them and decides (Bamyani, October
29). The one guess, `receipt_since`, is the companion's own report after a Prepare or a Fix (S18).

The app password is in the Keychain ("Morrow mail"), put there by `companion.py mail`; the gate holds a
piece's `security`, so no piece reads it. Standard library only.
"""

from __future__ import annotations

import email
import email.policy
import email.utils
import html
import imaplib
import json
import logging
import os
import re
import ssl
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

log = logging.getLogger("companion")

SERVICE = "Morrow mail"
HOST = "imap.gmail.com"
LATEST = 40  # mails per folder looked at, newest first
SHOWN = 10  # mails written back, newest first
TEXT = 2000  # characters of a mail's words written back
LINKS = 20  # links of a mail written back

URL = re.compile(r"https?://[^\s\"'<>()\[\]]+")
TAG = re.compile(r"<(script|style)\b.*?</\1>|<[^>]+>", re.I | re.S)
ANCHOR = re.compile(r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", re.I | re.S)


def plain(markup: str) -> str:
    """An HTML body as its words."""
    return " ".join(html.unescape(TAG.sub(" ", markup)).split())


def links_of(text: str, markup: str = "") -> list[dict]:
    """Every link in the mail with its words, as the HTML shows it; the agent judges which one is the site's."""
    found: list[dict] = []
    candidates = [(html.unescape(href), plain(words)) for href, words in ANCHOR.findall(markup)]
    candidates += [(url, "") for url in URL.findall(text)]
    for url, words in candidates:
        url = url.rstrip(".,;:!?")
        if url.startswith("http") and all(link["url"] != url for link in found):
            found.append({"words": words, "url": url})
    return found[:LINKS]


def read_mail(raw: bytes) -> dict:
    """One mail as {from, subject, at, text, links}."""
    message = email.message_from_bytes(raw, policy=email.policy.default)
    markup = text = ""
    for part in message.walk():
        if part.get_content_maintype() != "text" or part.get_filename():
            continue
        try:
            body = part.get_content()
        except (LookupError, ValueError):
            continue
        if part.get_content_subtype() == "html":
            markup += body
        elif part.get_content_subtype() == "plain":
            text += body
    words = " ".join(text.split()) or plain(markup)
    try:
        at = email.utils.parsedate_to_datetime(str(message["Date"])).astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError):
        at = None
    subject = " ".join(str(message["Subject"] or "").split())
    return {
        "from": str(message["From"] or ""),
        "subject": subject,
        "at": at,
        "text": words,
        "links": links_of(text, markup),
    }


def folders(lines: list) -> list[str]:
    """All Mail and Spam, by their special-use flags (the names change with Gmail's language)."""
    found = []
    for line in lines:
        text = line.decode("utf-8", "replace") if isinstance(line, bytes) else str(line)
        match = re.match(r'\((?P<flags>[^)]*)\) "[^"]*" (?P<name>.+)$', text)
        if match and ({"\\All", "\\Junk"} & set(match["flags"].split())):
            found.append(match["name"].strip())
    return found or ['"[Gmail]/All Mail"', '"[Gmail]/Spam"']


def password(address: str) -> str | None:
    try:
        out = subprocess.run(
            ["security", "find-generic-password", "-s", SERVICE, "-a", address, "-w"],
            capture_output=True, text=True, timeout=10, check=False,
        )  # fmt: skip
    except (OSError, subprocess.SubprocessError):
        return None
    return out.stdout.rstrip("\n") or None


class Reader:
    """One IMAP sign-in kept open while a wait stands, read-only (EXAMINE, BODY.PEEK: nothing is marked read)."""

    def __init__(self, address: str, secret: str, connect=imaplib.IMAP4_SSL) -> None:
        self.address, self.secret, self.connect = address, secret, connect
        self.imap = None
        self.boxes: list[str] = []
        self.seen: dict[tuple[str, str], dict] = {}
        # A refused sign-in isn't tried again every few seconds (Gmail locks an account that does).
        self.refused: str | None = None

    def open(self) -> None:
        if self.refused:
            raise imaplib.IMAP4.error(f"Gmail refused the sign-in ({self.refused}): run companion.py mail again")
        if self.imap is None:
            # Gmail's certificate is verified: IMAP4_SSL's default context checks nothing.
            imap = self.connect(HOST, 993, ssl_context=ssl.create_default_context(), timeout=20)
            try:
                imap.login(self.address, self.secret)
            except imaplib.IMAP4.error as error:
                self.refused = str(error)
                raise imaplib.IMAP4.error(f"Gmail refused the sign-in ({error}): run companion.py mail again")
            self.boxes = folders(imap.list()[1] or [])
            self.imap = imap

    def close(self) -> None:
        if self.imap is not None:
            try:
                self.imap.logout()
            except (imaplib.IMAP4.error, OSError):
                pass
        self.imap = None

    def mails(self, since: datetime) -> list[dict]:
        """Every mail in All Mail and Spam since `since`, newest first."""
        self.open()
        assert self.imap is not None
        out = []
        day = (since - timedelta(days=1)).strftime("%d-%b-%Y")
        for box in self.boxes:
            if self.imap.select(box, readonly=True)[0] != "OK":
                continue
            found = (self.imap.uid("SEARCH", f"SINCE {day}")[1] or [b""])[0]
            uids = [u.decode() for u in (found if isinstance(found, bytes) else b"").split()][-LATEST:]
            for uid in reversed(uids):
                key = (box, uid)
                if key not in self.seen:
                    data = self.imap.uid("FETCH", uid, "(INTERNALDATE BODY.PEEK[])")[1] or []
                    raw = next((part[1] for part in data if isinstance(part, tuple)), None)
                    stamp = next((part[0] for part in data if isinstance(part, tuple)), b"")
                    when = imaplib.Internaldate2tuple(stamp)
                    if raw is None or when is None:
                        continue
                    mail = read_mail(raw)
                    mail["received"] = datetime(*when[:6]).astimezone(timezone.utc).isoformat()
                    self.seen[key] = mail
                mail = self.seen[key]
                if datetime.fromisoformat(mail["received"]) >= since:
                    out.append(mail)
        return sorted(out, key=lambda m: m["received"], reverse=True)


RECEIPT_ABOUT = re.compile(r"application|applying|applied", re.I)
RECEIPT_SAID = re.compile(r"received|submitted|thank you|thanks for", re.I)


def receipt_since(reader: Reader, names: list[str], since: datetime) -> list[dict]:
    """Application receipts since `since`, newest first: a subject or sender about an application that says it was
    received, submitted or thanks him, naming one of `names` (the company) in its sender, subject or first lines. The
    companion's report after a Prepare or a Fix (S18, November 5); the agents' mail stays unfiltered."""
    found = []
    for mail in reader.mails(since):
        head = f"{mail['from']} {mail['subject']}"
        top = f"{head} {mail['text'][:600]}".lower()
        if RECEIPT_ABOUT.search(head) and RECEIPT_SAID.search(head) and any(n.lower() in top for n in names if n.strip()):
            found.append(mail)
    return found


def shown(mail: dict) -> dict:
    """A mail as the agent reads it: who, when, what it says and its links."""
    return {"from": mail["from"], "subject": mail["subject"], "at": mail["received"], "text": mail["text"][:TEXT], "links": mail["links"]}


def serve_once(root: Path, reader_for, now: datetime | None = None) -> bool:
    """Answers every standing wait; True while one stands. `reader_for()` gives the Reader, or a reason it can't."""
    now = now or datetime.now(timezone.utc)
    folder = root / "data" / "morrow" / "mail"
    wants = []
    for path in sorted(folder.glob("*.want.json")) if folder.is_dir() else []:
        try:
            want = json.loads(path.read_text(encoding="utf-8"))
            until = datetime.fromisoformat(want["until"].replace("Z", "+00:00"))
            since = datetime.fromisoformat(want["since"].replace("Z", "+00:00"))
        except (OSError, ValueError, KeyError, TypeError):
            path.unlink(missing_ok=True)
            continue
        if until < now - timedelta(minutes=1):
            path.unlink(missing_ok=True)
        elif until >= now:
            wants.append((path.name.removesuffix(".want.json"), since))
    if not wants:
        return False
    reader = reader_for()
    for num, since in wants:
        answer: dict = {"at": now.isoformat()}
        if isinstance(reader, str):
            answer["error"] = reader
        else:
            try:
                answer["mails"] = [shown(m) for m in reader.mails(since)[:SHOWN]]
            except imaplib.IMAP4.error as error:
                reader.close()
                answer["error"] = str(error)
            except (OSError, ValueError) as error:
                reader.close()
                answer["error"] = f"Gmail didn't answer: {error}"
        target = folder / f"{num}.json"
        temporary = target.with_name(f".{target.name}.tmp")
        temporary.write_text(json.dumps(answer) + "\n", encoding="utf-8")
        os.replace(temporary, target)
    return True
