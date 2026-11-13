"""mailcodes.py: his mail since an account step began, read-only, for account.mjs mail to read (October 29)."""

from __future__ import annotations

import imaplib
import json
import ssl
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import mailcodes  # noqa: E402


def mail(sender: str, subject: str, plain: str | None = None, markup: str | None = None, cte: str | None = None) -> bytes:
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = sender, "owner@example.com", subject
    message["Date"] = "Wed, 28 Oct 2026 23:40:12 -0400"
    if plain is not None:
        message.set_content(plain, cte=cte) if cte else message.set_content(plain)
    if markup is not None:
        if plain is None:
            message.set_content(markup, subtype="html", cte=cte) if cte else message.set_content(markup, subtype="html")
        else:
            message.add_alternative(markup, subtype="html")
    return bytes(message)


ORACLE = mail(
    "nwnd.fa.sender@workflow.mail.us2.cloud.oracle.com",
    "Confirm your identity",
    "Hello Alex,\n\nJust one more step before you get started.\n\nYou must confirm your identity using the one-time "
    "pass code : 482916\n\nNote : This code will expire in 10 minutes.\n\nNorthwind Career Site Recruiting Team.\n",
)
WORKDAY = mail(
    "contoso@myworkday.com",
    "Verify your account",
    markup='<p>Welcome to Contoso careers.</p><p><a href="https://contoso.wd5.myworkdayjobs.com/en-US/External/'
    'activate?token=abc&amp;x=1">Verify my account</a></p><p><a href="https://www.contoso.com/privacy">Privacy</a></p>'
    "<p>&copy; 2026 Contoso</p>",
)
QUOTED = mail(
    "no-reply@talent.icims.com",
    "Your security code",
    markup="<div>Fabrikam: your verification code is <b>Q4M81Z</b>. It expires in 15 minutes.</div>"
    "<div>" + "x" * 90 + "=</div>",
    cte="quoted-printable",
)
TAILSPIN = mail(
    "admin@tailspintoys.com",
    "Tailspin Toys / Career Opportunities",
    markup='<p>To fill out an application click <a href="https://recruit.tailspintoys.com/videsktopex/viRecruitSelfApply/'
    'RecApplyValidEmail.aspx?Tag=2d91">Apply</a>.</p>',
)
BANK = mail("alerts@woodgrovebank.com", "Your Woodgrove Bank code", "Your one-time code is 551200. Don't share it.\n")


class ReadingTests(unittest.TestCase):
    def test_a_code_stays_in_the_words_for_the_agent_to_read(self) -> None:
        read = mailcodes.read_mail(ORACLE)
        self.assertIn("pass code : 482916", read["text"])
        self.assertEqual(read["links"], [])
        self.assertEqual(read["subject"], "Confirm your identity")
        self.assertTrue(read["at"].startswith("2026-10-29T03:40:12"))

    def test_every_link_with_its_words_none_picked(self) -> None:
        read = mailcodes.read_mail(WORKDAY)
        self.assertEqual(read["links"], [
            {"words": "Verify my account", "url": "https://contoso.wd5.myworkdayjobs.com/en-US/External/activate?token=abc&x=1"},
            {"words": "Privacy", "url": "https://www.contoso.com/privacy"},
        ])  # fmt: skip

    def test_a_link_named_only_apply_reaches_the_agent(self) -> None:
        read = mailcodes.read_mail(TAILSPIN)
        self.assertEqual(read["links"], [{"words": "Apply", "url": "https://recruit.tailspintoys.com/videsktopex/viRecruitSelfApply/RecApplyValidEmail.aspx?Tag=2d91"}])

    def test_quoted_printable_html_reads_as_words(self) -> None:
        self.assertIn("verification code is Q4M81Z", mailcodes.read_mail(QUOTED)["text"])

    def test_all_mail_and_spam_by_their_flags(self) -> None:
        lines = [
            b'(\\HasNoChildren) "/" "INBOX"',
            b'(\\All \\HasNoChildren) "/" "[Gmail]/Alle Nachrichten"',
            b'(\\HasNoChildren \\Junk) "/" "[Gmail]/Spam"',
            b'(\\HasNoChildren \\Sent) "/" "[Gmail]/Sent Mail"',
        ]
        self.assertEqual(mailcodes.folders(lines), ['"[Gmail]/Alle Nachrichten"', '"[Gmail]/Spam"'])


class FakeImap:
    """Gmail as imaplib shows it: two folders, a mail per UID, and every call written down."""

    refuse = False

    def __init__(self, host: str, port: int, ssl_context=None, timeout: float | None = None) -> None:
        self.ssl_context = ssl_context
        self.calls: list[tuple] = []
        self.box = ""
        FakeImap.last = self

    def login(self, user: str, secret: str) -> None:
        if FakeImap.refuse:
            raise imaplib.IMAP4.error("[AUTHENTICATIONFAILED] Invalid credentials")

    def list(self):
        return "OK", [b'(\\All \\HasNoChildren) "/" "[Gmail]/All Mail"', b'(\\HasNoChildren \\Junk) "/" "[Gmail]/Spam"']

    def select(self, box: str, readonly: bool = False):
        self.calls.append(("select", box, readonly))
        self.box = box
        return "OK", [b"1"]

    def uid(self, command: str, *args):
        self.calls.append(("uid", command, *args))
        if command == "SEARCH":
            return "OK", [b"7 8" if "All" in self.box else b"3"]
        uid = args[0]
        raw, when = {
            ("All", "7"): (BANK, "28-Oct-2026 23:30:00 -0400"),
            ("All", "8"): (WORKDAY, "28-Oct-2026 23:41:00 -0400"),
            ("Spam", "3"): (ORACLE, "28-Oct-2026 23:40:30 -0400"),
        }[("All" if "All" in self.box else "Spam", uid)]
        return "OK", [(f'{uid} (INTERNALDATE "{when}" BODY[] {{{len(raw)}}}'.encode(), raw), b")"]

    def logout(self) -> None:
        self.calls.append(("logout",))


class ServingTests(unittest.TestCase):
    def setUp(self) -> None:
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.career = Path(temp.name)
        self.folder = self.career / "data" / "morrow" / "mail"
        self.folder.mkdir(parents=True)
        self.now = datetime(2026, 10, 29, 3, 45, tzinfo=timezone.utc)
        FakeImap.refuse = False

    def want(self, num: str, since: timedelta = timedelta(minutes=15), until: timedelta = timedelta(minutes=1)):
        (self.folder / f"{num}.want.json").write_text(
            json.dumps({"since": (self.now - since).isoformat(), "until": (self.now + until).isoformat()})
        )

    def test_a_wait_gets_every_mail_since_it_began_spam_too_newest_first(self) -> None:
        self.want("1843")
        reader = mailcodes.Reader("owner@example.com", "secret", connect=FakeImap)
        self.assertTrue(mailcodes.serve_once(self.career, lambda: reader, now=self.now))
        answer = json.loads((self.folder / "1843.json").read_text())
        self.assertEqual([m["from"] for m in answer["mails"]], ["contoso@myworkday.com", "nwnd.fa.sender@workflow.mail.us2.cloud.oracle.com", "alerts@woodgrovebank.com"])
        self.assertEqual(set(answer["mails"][0]), {"from", "subject", "at", "text", "links"})
        self.assertIn("482916", answer["mails"][1]["text"])
        # Read-only: every folder examined, every mail peeked.
        calls = FakeImap.last.calls
        self.assertTrue(all(c[2] is True for c in calls if c[0] == "select"))
        self.assertTrue(all("BODY.PEEK[]" in c[3] for c in calls if c[:2] == ("uid", "FETCH")))
        # A second look reads no mail again.
        fetched = sum(1 for c in calls if c[:2] == ("uid", "FETCH"))
        mailcodes.serve_once(self.career, lambda: reader, now=self.now)
        self.assertEqual(sum(1 for c in FakeImap.last.calls if c[:2] == ("uid", "FETCH")), fetched)

    def test_the_connection_verifies_the_certificate(self) -> None:
        reader = mailcodes.Reader("a@b.c", "s", connect=FakeImap)
        reader.open()
        context = FakeImap.last.ssl_context
        self.assertIsNotNone(context)
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertIs(context.check_hostname, True)

    def test_mail_from_before_the_wait_doesnt_count(self) -> None:
        self.want("828", since=timedelta(minutes=5))
        mailcodes.serve_once(self.career, lambda: mailcodes.Reader("a@b.c", "s", connect=FakeImap), now=self.now)
        self.assertEqual(json.loads((self.folder / "828.json").read_text())["mails"][0]["links"][0]["url"][:40],
                         "https://contoso.wd5.myworkdayjobs.com/en")  # fmt: skip
        self.want("828", since=timedelta(minutes=2))
        mailcodes.serve_once(self.career, lambda: mailcodes.Reader("a@b.c", "s", connect=FakeImap), now=self.now)
        self.assertEqual(json.loads((self.folder / "828.json").read_text())["mails"], [])

    def test_no_password_or_a_refused_one_says_so_and_isnt_tried_again(self) -> None:
        self.want("1843")
        mailcodes.serve_once(self.career, lambda: "Morrow can't read mail on this computer yet", now=self.now)
        self.assertIn("can't read mail", json.loads((self.folder / "1843.json").read_text())["error"])
        FakeImap.refuse = True
        reader = mailcodes.Reader("a@b.c", "wrong", connect=FakeImap)
        mailcodes.serve_once(self.career, lambda: reader, now=self.now)
        self.assertIn("refused the sign-in", json.loads((self.folder / "1843.json").read_text())["error"])
        FakeImap.last = None  # type: ignore[assignment]
        mailcodes.serve_once(self.career, lambda: reader, now=self.now)
        self.assertIsNone(FakeImap.last)  # no second sign-in

    def test_an_ended_wait_is_left_then_cleared(self) -> None:
        self.want("1843", until=timedelta(seconds=-20))
        self.assertFalse(mailcodes.serve_once(self.career, lambda: "x", now=self.now))
        self.assertTrue((self.folder / "1843.want.json").exists())
        self.want("1843", until=timedelta(minutes=-2))
        self.assertFalse(mailcodes.serve_once(self.career, lambda: "x", now=self.now))
        self.assertFalse((self.folder / "1843.want.json").exists())
        self.assertFalse((self.folder / "1843.json").exists())


class ReceiptTests(unittest.TestCase):
    """The companion's own look after a Prepare or a Fix (S18): a receipt naming the company."""

    def test_a_receipt_names_the_company_and_says_it_came(self) -> None:
        since = datetime(2026, 11, 2, 12, 0, tzinfo=timezone.utc)
        mails = [
            {"from": "no-reply@greenhouse-mail.io", "subject": "Thank you for applying to Acme", "text": ""},
            {"from": "no-reply@icims.com", "subject": "Your application was received", "text": "Hi Alex, thanks for applying to Acme Corp."},
            {"from": "no-reply@greenhouse-mail.io", "subject": "Thank you for applying to Other", "text": ""},
            {"from": "careers@acme.com", "subject": "Verify your account", "text": "Acme careers: your code is 551200"},
            {"from": "careers@acme.com", "subject": "An update on your application", "text": "Acme"},
        ]

        class Reader:
            def mails(self, after: datetime) -> list[dict]:
                assert after == since
                return mails

        found = mailcodes.receipt_since(Reader(), ["Acme", " "], since)  # type: ignore[arg-type]
        self.assertEqual([m["subject"] for m in found], ["Thank you for applying to Acme", "Your application was received"])
        self.assertEqual(mailcodes.receipt_since(Reader(), ["Initech"], since), [])  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
