"""Application-only protocol boundaries; no external services or credentials."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import companion


class ApplicationProtocolTests(unittest.TestCase):
    def test_general_companion_messages_cannot_enqueue_work(self):
        with tempfile.TemporaryDirectory() as folder:
            app = companion.Companion(Path(folder), ["unused"])
            for kind in ("request", "copy", "stop", "accept", "find-people"):
                app.on_message({"type": kind, "id": "ignored", "words": "anything"})
            self.assertTrue(app.career_work.empty())
            self.assertEqual(app.jobs, [])
            app.on_message({"type": "sheet-ask", "num": 3})
            self.assertTrue(app.career_work.empty(), "no policy file is packets-only: legacy asks are ignored")
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "config").mkdir()
            (Path(folder) / "config/workflow-policy.json").write_text('{"mode":"applications"}')
            app = companion.Companion(Path(folder), ["unused"], jobs=Path(folder))
            app.on_message({"type": "sheet-ask", "num": 3})
            self.assertEqual(app.career_work.get_nowait()[0], "sheet-ask")

    def test_stale_or_missing_epoch_cannot_execute_an_action(self):
        with tempfile.TemporaryDirectory() as folder:
            app = companion.Companion(Path(folder), ["unused"])
            with patch.object(app, "read_list", return_value={"epoch": 9}), patch.object(app, "perform") as perform:
                for epoch in (None, 8):
                    app.handle_act({"id": "test-action", "kind": "send", "epoch": epoch, "nums": [1]})
                    _, message = app.outbox.get_nowait()
                    self.assertFalse(message["ok"])
                perform.assert_not_called()
