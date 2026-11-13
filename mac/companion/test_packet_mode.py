"""Packet policy prevents browser work before workers/credentials are touched."""
import io
import tempfile
from types import SimpleNamespace
import unittest
from pathlib import Path
from unittest.mock import patch
import companion


class PacketModeTests(unittest.TestCase):
    def make(self, folder):
        career = Path(folder) / "career"
        (career / "config").mkdir(parents=True)
        (career / "config/workflow-policy.json").write_text('{"mode":"packets_only"}')
        return companion.Companion(Path(folder) / "home", ["unused"], jobs=career)

    def test_external_phone_acts_are_refused_before_data_or_worker_calls(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            with patch.object(app, "data_act") as data, patch.object(app, "queue_piece") as queue:
                for kind in companion.PACKET_BLOCKED_ACTS:
                    result = app.perform(kind, {"nums": [1]})
                    self.assertFalse(result["ok"])
                    self.assertIn("Packets-only", result["why"])
                data.assert_not_called()
                queue.assert_not_called()

    def test_legacy_phone_messages_and_dailies_never_run_in_packet_mode(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            self.assertTrue(app.packet_only)
            with patch.object(app, "career_node") as node, patch.object(app, "queue_piece") as queue, patch.object(app, "spawn") as spawn:
                for kind in ("jobs-ask", "act", "answers-ask", "file", "sheet-ask"):
                    app.on_message({"type": kind, "id": "stale-client", "nums": [1], "num": 1})
                self.assertTrue(app.career_work.empty())
                self.assertFalse(app.v8, "jobs-ask cannot permanently enable the legacy dailies")
                app.v8 = True  # even a v8 flag persisted by an older build
                app.online = True
                app.housekeeping()
                app.check_dailies()
                node.assert_not_called()
                queue.assert_not_called()
                spawn.assert_not_called()
            app.on_message({"type": "packet", "id": "packet-request"})
            self.assertEqual(app.career_work.get_nowait()[0], "packet")

    def test_queued_and_direct_browser_workers_are_blocked(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            with patch.object(app, "stream") as stream, patch.object(app, "ensure_chrome") as chrome:
                for kind in companion.BROWSER_PIECES:
                    self.assertFalse(app.queue_piece({"num": 1, "piece": kind}))
                    with self.assertRaisesRegex(PermissionError, "Packets-only"):
                        app.run_agent({"num": 1, "piece": kind})
                stream.assert_not_called()
                chrome.assert_not_called()
                self.assertEqual(app.pieces8, {})

    def test_missing_malformed_and_unknown_policy_all_deny(self):
        with tempfile.TemporaryDirectory() as folder:
            career = Path(folder)
            self.assertFalse(companion.application_automation_allowed(career), "a missing policy fails closed")
            self.assertTrue(companion.packet_mode(career))
            (career / "config").mkdir()
            for content in ("{", "null", "[]", '{"mode":"unknown"}'):
                (career / "config/workflow-policy.json").write_text(content)
                self.assertFalse(companion.application_automation_allowed(career))
            (career / "config/workflow-policy.json").write_text('{"mode":"applications"}')
            self.assertTrue(companion.application_automation_allowed(career))

    def test_dangling_policy_is_not_an_absent_legacy_configuration(self):
        with tempfile.TemporaryDirectory() as folder:
            career = Path(folder)
            (career / "config").mkdir()
            (career / "config/workflow-policy.json").symlink_to(career / "missing.json")
            self.assertFalse(companion.application_automation_allowed(career))

    def test_packet_mode_never_reads_mail_credentials_or_receipts(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            with patch.object(companion, "mail_address") as address, patch.object(companion.mailcodes, "password") as password, patch.object(app, "listed") as listed, patch.object(companion.mailcodes, "receipt_since") as receipt:
                self.assertEqual(app.mail_reader(), companion.PACKETS_ONLY_MESSAGE)
                app.check_receipt(1, "prepare", 1.0)
                address.assert_not_called()
                password.assert_not_called()
                listed.assert_not_called()
                receipt.assert_not_called()

    def test_packet_mode_ignores_stale_background_mail_requests(self):
        class Stop:
            stopped = False
            def is_set(self):
                return self.stopped
            def wait(self, seconds):
                self.stopped = True
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            with patch.object(companion.mailcodes, "serve_once") as serve, patch.object(app, "mail_reader") as reader:
                app.mail_forever(Stop())
                serve.assert_not_called()
                reader.assert_not_called()

    def test_packet_mode_rejects_mail_setup_before_keychain_or_login(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            args = SimpleNamespace(home=app.home, jobs=app.career, address="fiction@example.test", check=True)
            with patch.object(companion.mailcodes, "password") as password, patch.object(companion.subprocess, "run") as run, patch.object(companion.sys, "stderr", io.StringIO()):
                self.assertEqual(companion.mail(args), 2)
                password.assert_not_called()
                run.assert_not_called()

    def test_stale_queued_piece_is_discarded_before_slot_or_worker_activity(self):
        with tempfile.TemporaryDirectory() as folder:
            app = self.make(folder)
            piece = {"num": 1, "piece": "prepare"}
            key = app.piece_key(piece)
            app.pieces8[key] = piece
            with patch.object(app, "work_agent") as worker, patch.object(app, "request_jobs") as request, patch.object(app, "save") as save:
                app.run_piece(piece, slot=2)
                self.assertNotIn(key, app.pieces8)
                self.assertNotIn("running", piece)
                worker.assert_not_called()
                request.assert_not_called()
                save.assert_not_called()
                self.assertNotIn("1", app.state.get("slots", {}))
