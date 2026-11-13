"""The Jobs rig, headless: the companion's real code against a copy of the real job-search checkout.

The copy is made by tests/rig/make_copy.py. The fake claude and fake-form.mjs (tests/rig) stand in for the
agent and the browser; the list, the acts, the sheets, the dailies and every write to the store are
job-search's own node scripts. No relay, no Chrome, no simulator. Skipped without ~/Desktop/job-search or node.
"""

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "tests" / "rig"))

import companion  # noqa: E402
import integrity  # noqa: E402
import make_copy  # noqa: E402

REAL = make_copy.SOURCE
FAKE_CLAUDE = HERE / "tests" / "rig" / "fake_claude.py"
NODE = companion.find_node(dict(os.environ))
SKIP = (
    "needs node" if NODE is None else f"needs {REAL} (a job-search checkout)" if not (REAL / "bin" / "job.mjs").is_file() else None
)


@unittest.skipIf(SKIP, SKIP or "")
class RigTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.dir = Path(self.temp.name).resolve()
        self.before = integrity.digest(REAL)
        self.addCleanup(self.real_is_untouched)
        self.rig = self.dir / "rig"
        self.rig.mkdir()
        environment = {
            "RIG_DIR": str(self.rig), "MORROW_RIG": "1", "APPLY_PROFILE_DIR": str(self.dir / "apply-profile"),
            "PATH": str(Path(NODE).parent) + ":" + os.environ.get("PATH", ""),
        }  # fmt: skip
        patch = mock.patch.dict(os.environ, environment)
        patch.start()
        self.addCleanup(patch.stop)
        # A piece keeps only the names it needs; the rig's own two reach the fake agent and the fake form too.
        kept = mock.patch.object(companion, "PIECE_ENV_NAMES", {*companion.PIECE_ENV_NAMES, "RIG_DIR", "MORROW_RIG"})
        kept.start()
        self.addCleanup(kept.stop)
        self.root = make_copy.make(self.dir / "copy", REAL)
        # This fictional fake-worker rig tests the legacy application path explicitly.
        # Never inherit the personal fork's packets-only policy or alter the real root.
        (self.root / "config" / "workflow-policy.json").write_text('{"mode":"applications"}', encoding="utf-8")
        self.home, self.exports = self.dir / "home", []
        self.home.mkdir(mode=0o700)
        self.t = [1000.0]
        self.c = companion.Companion(
            self.home, [sys.executable, str(FAKE_CLAUDE)], clock=lambda: datetime(2026, 11, 3, 9, 0), workdir=self.dir / "work",
            desktop=self.dir / "desktop", morrow=self.home / "morrow", jobs=self.root,
        )  # fmt: skip
        self.c.tool = lambda _arguments: ""
        self.c.status_gap = 0
        self.c.tick = lambda: self.t[0]
        self.c.spawn = lambda fn, *args: fn(*args)

        self.assertNotEqual(self.c.career, REAL)

    def real_is_untouched(self) -> None:
        self.assertEqual(integrity.digest(REAL), self.before, "the real job-search changed during a rig run")

    # helpers

    def node(self, *args: str, input: str | None = None) -> str:
        done = subprocess.run(
            [NODE, *args], cwd=self.root, env={**os.environ, "JOB_SEARCH_ROOT": str(self.root)}, capture_output=True, text=True, input=input, timeout=60,
        )
        self.assertEqual(done.returncode, 0, done.stderr)
        return done.stdout

    def stored(self, num: int, name: str = "job.json") -> dict:
        return json.loads((self.root / "data" / "jobs" / str(num) / name).read_text())

    def listed(self) -> dict[int, dict]:
        return {j["num"]: j for j in self.c.read_list()["jobs"]}

    def pump(self) -> list[tuple[str, dict]]:
        while self.c.career_once(block=False):
            pass
        return self.c.drain()

    def lane(self) -> None:
        while self.c.browser_once(block=False):
            pass

    def phone(self) -> None:
        self.c.on_message({"type": "jobs-ask", "sent": "x"})
        self.c.online = True
        self.pump()

    def act(self, id: str, kind: str, **fields: object) -> dict:
        self.c.on_message({"type": "act", "id": id, "sent": "x", "kind": kind, "epoch": self.c.read_list()["epoch"], **fields})
        done = [m for relay, m in self.pump() if relay == f"done-{id}"]
        self.assertEqual(len(done), 1)
        return done[0]

    def calls(self) -> list[dict]:
        path = self.rig / "calls.jsonl"
        return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []

    def prepared(self, num: int) -> None:
        self.assertTrue(self.act(f"p{num}", "prepare", nums=[num])["ok"])
        self.lane()

    # the list

    def test_the_list_comes_from_the_real_script_with_the_epoch_and_the_seeded_jobs(self) -> None:
        data = self.c.read_list()
        self.assertNotIn("error", data)
        self.assertEqual(data["epoch"], 1)
        self.assertEqual({j["num"]: j["state"] for j in data["jobs"]}, {1: "new", 2: "new", 3: "sent", 4: "sent"})
        self.assertEqual(self.c.state["epoch"], 1)
        self.assertEqual(self.listed()[3]["sentAt"], "2026-10-22")
        for key in ("accountOk", "fixing", "walkedToSubmitAt", "tabId"):  # the fields that replace the run-file reads
            self.assertIn(key, data["jobs"][0])

    def test_a_new_epoch_drops_the_numbers_kept_here(self) -> None:
        self.c.read_list()
        self.c.state["slots"], self.c.state["held"] = {"1": 0}, {"0": 1}
        self.assertEqual(json.loads(self.node("bin/job.mjs", "epoch", "--bump", "--json").splitlines()[-1])["epoch"], 2)
        self.assertEqual(self.c.read_list()["epoch"], 2)
        self.assertEqual(self.c.state["epoch"], 2)
        self.assertNotIn("slots", self.c.state)
        self.assertNotIn("held", self.c.state)

    def test_the_piece_rules_come_from_the_real_mode_file(self) -> None:
        text = (self.root / "modes" / "morrow.md").read_text()
        for kind in ("prepare", "fix", "send", "tidy"):
            self.assertIn("never press the control that submits", companion.mode_rules(text, kind))

    # a prepare, from the phone

    def test_prepare_from_the_phone_goes_through_jobs_do_and_the_fake_agent_prepares_the_job(self) -> None:
        self.phone()
        self.assertEqual(self.act("a1", "prepare", nums=[1]), {"type": "done", "id": "a1", "ok": True, "at": self.c.now()})
        self.assertIn("prepareAt", self.stored(1, "run.json")["morrow"])  # jobs.mjs do prepare wrote it, through the store
        self.assertEqual(self.listed()[1]["state"], "line")
        self.lane()
        entry = self.listed()[1]
        self.assertEqual(entry["state"], "ready")
        self.assertTrue(entry["sheet"])
        self.assertEqual(self.stored(1, "run.json")["agent"]["pages"][0]["questions"][0]["label"], "First name")
        call = self.calls()[0]
        self.assertEqual(call["env"]["MORROW_PIECE"], "prepare")
        self.assertEqual(call["env"]["MORROW_JOB"], "1")
        self.assertEqual(call["env"]["MORROW_JOBS"], str(self.root))
        self.assertIn("--no-chrome", call["args"])
        self.assertEqual(self.node("bin/job.mjs", "check").strip(), "the store is sound")

    # asks

    def test_a_scripted_ask_surfaces_as_the_pieces_ask_and_his_allow_goes_on(self) -> None:
        (self.rig / "asks.json").write_text(json.dumps({"2": ["allow", "Continue with Acme Careers"]}))
        self.phone()
        self.prepared(2)
        entry = self.listed()[2]
        self.assertEqual((entry["state"], entry["ask"]["words"]), ("allow", "Continue with Acme Careers"))
        self.assertEqual(self.stored(2, "run.json")["morrow"]["ask"]["kind"], "allow")
        self.assertTrue(self.act("a2", "allow", nums=[2], ask=entry["ask"]["id"])["ok"])
        self.assertEqual(self.stored(2, "run.json")["morrow"]["allowed"][0]["words"], "Continue with Acme Careers")
        self.lane()  # the piece his answer starts; the ask is used up
        self.assertEqual(self.listed()[2]["state"], "ready")
        self.assertIn("Continue with Acme Careers", self.calls()[-1]["args"][self.calls()[-1]["args"].index("-p") + 1])

    def test_a_robot_ask_is_a_robot_state(self) -> None:
        (self.rig / "asks.json").write_text(json.dumps({"1": ["robot", "A robot check on the apply page"]}))
        self.phone()
        self.prepared(1)
        entry = self.listed()[1]
        self.assertEqual((entry["state"], entry["ask"]["words"]), ("robot", "A robot check on the apply page"))

    # a send

    def test_a_send_ends_applied_through_fake_form_and_the_list_shows_sent(self) -> None:
        self.phone()
        self.prepared(1)
        sheet = self.listed()[1]["sheet"]
        self.assertTrue(self.act("c1", "confirm", nums=[1], sheet=sheet)["ok"])
        self.assertTrue(self.act("s1", "send", nums=[1], sheet=sheet)["ok"])
        self.assertTrue((self.root / "data" / "jobs" / "1" / "grant.json").is_file())
        self.exports.clear()
        self.lane()
        job = self.stored(1)
        self.assertEqual(job["status"], "applied")
        self.assertRegex(job["applied"]["date"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual(job["history"][-1]["by"], "form.mjs outcome")
        self.assertEqual(self.stored(1, "run.json")["submitted"]["state"], "submitted")
        self.assertFalse((self.root / "data" / "jobs" / "1" / "grant.json").exists())  # his Send is spent
        entry = self.listed()[1]
        self.assertEqual((entry["state"], entry["sentAt"][:4]), ("sent", "2026"))
        self.assertEqual(self.exports, [])  # this product never exports to outreach repos
        self.assertEqual(self.node("bin/job.mjs", "check").strip(), "the store is sound")
        self.assertEqual(self.calls()[-1]["env"]["MORROW_PIECE"], "send")

    def test_undo_takes_a_send_back_while_it_waits_on_the_hold_file(self) -> None:
        self.phone()
        self.prepared(1)
        sheet = self.listed()[1]["sheet"]
        self.act("c1", "confirm", nums=[1], sheet=sheet)
        (self.rig / "hold-1").write_text("")
        self.assertTrue(self.act("s1", "send", nums=[1], sheet=sheet)["ok"])
        lane = threading.Thread(target=self.lane)
        lane.start()
        deadline = time.time() + 30
        while time.time() < deadline and len(self.calls()) < 2:  # the send piece is up and waiting
            time.sleep(0.1)
        time.sleep(1)
        self.assertTrue(lane.is_alive())
        self.assertEqual(self.stored(1)["status"], "evaluated")
        self.assertTrue(self.act("u1", "undo", nums=[1])["ok"])
        lane.join(30)
        self.assertFalse(lane.is_alive())
        self.assertEqual(self.stored(1)["status"], "evaluated")
        self.assertNotIn("submitted", self.stored(1, "run.json"))
        self.assertFalse((self.root / "data" / "jobs" / "1" / "grant.json").exists())
        self.assertEqual(self.listed()[1]["state"], "ready")

    # the dailies

    def test_the_leave_daily_runs_the_real_leave_with_the_busy_numbers(self) -> None:
        self.phone()
        self.listed()
        self.c.state["held"] = {"0": 4}  # job 4 (applied in August) holds a Chrome: it must stay
        self.c.daily_busy.add("leave")
        self.c.run_leave()
        self.assertEqual(json.loads((self.home / "leave.json").read_text()), [4])
        self.assertTrue((self.root / "data" / "jobs" / "4" / "job.json").is_file())
        self.assertFalse((self.root / "data" / "archive" / "4").exists())
        self.assertNotIn("leave", self.c.daily_busy)
        self.assertFalse(json.loads(self.node("scripts/apply/jobs.mjs", "due"))["leave"])  # stamped
        self.c.state["held"] = {}
        self.node("scripts/apply/jobs.mjs", "stamp", "closed")
        self.node("scripts/apply/jobs.mjs", "stamp", "tidy")
        daily = self.root / "data" / "morrow" / "daily.json"
        data = json.loads(daily.read_text())
        del data["leave"]
        daily.write_text(json.dumps(data))  # due again: the companion's own dailies check starts it
        self.c.daily_checked = None
        self.c.check_dailies()
        self.assertEqual(json.loads((self.home / "leave.json").read_text()), [])
        self.assertFalse((self.root / "data" / "jobs" / "4").exists())
        self.assertTrue((self.root / "data" / "archive" / "4" / "job.json").is_file())
        self.assertEqual({j for j in self.listed()}, {1, 2, 3})
        self.assertEqual(self.node("bin/job.mjs", "check").strip(), "the store is sound")

    # the real root

    def test_the_real_root_is_the_same_after_a_whole_run(self) -> None:
        self.phone()
        self.prepared(1)
        self.c.run_leave()
        self.assertEqual(integrity.digest(REAL), self.before)
        self.assertNotEqual(integrity.digest(self.root), integrity.digest(REAL))  # the copy did change


class CopyTests(unittest.TestCase):
    """make_copy and integrity, without node scripts that need the companion."""

    def test_integrity_sees_a_changed_job_a_shared_file_and_nothing_else(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data" / "jobs" / "1").mkdir(parents=True)
            (root / "data" / "jobs" / "1" / "job.json").write_text("{}")
            first = integrity.digest(root)
            (root / "data" / "scan").mkdir()
            (root / "data" / "scan" / "history.tsv").write_text("not covered")
            self.assertEqual(integrity.digest(root), first)
            (root / "data" / "people.tsv").write_text("x")
            second = integrity.digest(root)
            self.assertNotEqual(second, first)
            (root / "data" / "jobs" / "1" / "run.json").write_text("{}")
            self.assertNotEqual(integrity.digest(root), second)

    @unittest.skipIf(SKIP, SKIP or "")
    def test_a_copy_has_no_sign_in_profiles_and_its_own_git(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            data = Path(temp) / "data"
            (data / "jobs").mkdir(parents=True)
            (data / "duet").mkdir()
            (data / "answers.json").write_text("{}")
            root = make_copy.make(Path(temp) / "rig", REAL, data=data)
            self.assertTrue((root / ".git").is_dir())
            self.assertFalse(list(root.glob(".apply-profile*")))
            self.assertTrue((root / "data" / "answers.json").is_file())
            self.assertFalse((root / "data" / "duet").exists())
            self.assertTrue((root / "bin" / "job.mjs").is_file())


if __name__ == "__main__":
    unittest.main()
