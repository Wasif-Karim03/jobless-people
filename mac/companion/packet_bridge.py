"""Typed packet-only phone bridge and supervised local runner.

The CLI owns durable acceptance. Relay storage and this process's queue are not
success acknowledgements. No employer browser, arbitrary path or shell route.
"""
from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
from pathlib import Path
import signal
import subprocess
import tempfile
import threading
import time
import uuid
from typing import Callable

log = logging.getLogger("companion.packets")
OPS = frozenset({"sync", "start", "pause", "resume", "cancel", "retry", "track", "approve", "file"})
REQUEST_MAX = 65536
OUTPUT_MAX = 1_048_576
ASSET_MAX = 573440
RELAY_LIMIT = 1_048_576 - 1024


def packet_mode(root: Path) -> bool:
    """Packet mode unless the policy explicitly says {"mode": "applications"} (missing/malformed fails closed)."""
    try:
        policy = json.loads((root / "config/workflow-policy.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return True
    return not (isinstance(policy, dict) and policy.get("mode") == "applications")


def packet_policy_configured(root: Path) -> bool:
    """Serve packet requests only under an explicit, valid {"mode": "packets_only"} policy."""
    try:
        policy = json.loads((root / "config/workflow-policy.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(policy, dict) and policy.get("mode") == "packets_only"


def envelope_size(message: dict) -> int:
    size = len(json.dumps(message).encode()) + 28
    return 4 * ((size + 2) // 3)


def request_problem(message: object) -> str | None:
    if not isinstance(message, dict) or message.get("type") != "packet" or type(message.get("v")) is not int or message["v"] != 1:
        return "This phone packet protocol is not supported."
    try:
        ident = message["id"]
        if not isinstance(ident, str) or str(uuid.UUID(ident)) != ident.lower():
            raise ValueError()
    except (KeyError, ValueError, AttributeError):
        return "The packet command needs a valid request ID."
    if not isinstance(message.get("op"), str) or message["op"] not in OPS:
        return "That packet operation is not supported."
    if len(json.dumps(message).encode()) > REQUEST_MAX:
        return "That packet command is too large."
    return None


class PacketBridge:
    def __init__(self, root: Path, home: Path, node: Callable[[], str | None], environment: Callable[[], dict], emit: Callable[[str, dict], None]) -> None:
        self.root, self.home = Path(root), Path(home)
        self.node, self.environment, self.emit = node, environment, emit
        self.runner: subprocess.Popen | None = None
        self.runner_log = None
        self.tracker: subprocess.Popen | None = None
        self.tracker_log = None
        self.tracker_status = "not_started"
        self.tracker_retry_at = 0.0
        self.tracker_delay = 2.0
        self.tracker_started = 0.0
        self.runner_status = "not_started"
        self.runner_retry_at = 0.0
        self.runner_delay = 2.0
        self.runner_started = 0.0
        self.last_snapshot: str | None = None
        self.last_poll = 0.0
        self.force_snapshot = threading.Event()
        self.command_lock = threading.Lock()

    @property
    def cli(self) -> Path:
        return self.root / "scripts/packets/mobile.mjs"

    def invoke(self, arguments: list[str], payload: dict | None = None, timeout: float = 30) -> dict:
        executable = self.node()
        if not executable:
            raise RuntimeError("Node is unavailable for packet preparation.")
        # Fixed CLI path/argv, JSON stdin and bounded on-disk output. A malformed
        # trusted child cannot exhaust parent RAM by printing an unbounded reply.
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            process = subprocess.Popen([executable, str(self.cli), *arguments], cwd=self.root,
                env=self.environment(), stdin=subprocess.PIPE if payload is not None else subprocess.DEVNULL,
                stdout=stdout, stderr=stderr, start_new_session=True)
            if process.stdin is not None:
                data = json.dumps(payload).encode()

                def feed() -> None:  # beside the wait loop, so a child that never reads cannot outlast the timeout
                    try:
                        process.stdin.write(data)
                        process.stdin.close()
                    except (BrokenPipeError, OSError, ValueError):
                        pass

                threading.Thread(target=feed, daemon=True).start()
            # Watch the on-disk output while waiting: a runaway child is stopped before it can fill the disk.
            deadline = time.monotonic() + timeout
            while True:
                try:
                    process.wait(timeout=0.1)
                    break
                except subprocess.TimeoutExpired:
                    pass
                if os.fstat(stdout.fileno()).st_size > OUTPUT_MAX or os.fstat(stderr.fileno()).st_size > OUTPUT_MAX:
                    self.stop_process(process)
                    raise RuntimeError("The packet reply is too large to send.")
                if time.monotonic() >= deadline:
                    self.stop_process(process)
                    raise RuntimeError("The packet service took too long; reconnect and check the command outcome.") from None
            stdout.seek(0)
            raw = stdout.read(OUTPUT_MAX + 1)
            if len(raw) > OUTPUT_MAX:
                raise RuntimeError("The packet reply is too large to send.")
            try:
                answer = json.loads(raw)
            except (ValueError, UnicodeDecodeError):
                raise RuntimeError("The packet service returned an unreadable response.") from None
            if not isinstance(answer, dict):
                raise RuntimeError("The packet service returned an invalid response.")
            # A typed CLI refusal may intentionally use a nonzero exit code.
            if process.returncode and answer.get("ok") is not False:
                raise RuntimeError("The packet service could not complete this request.")
            return answer

    @staticmethod
    def stop_process(process: subprocess.Popen) -> None:
        if process.poll() is not None:
            return
        try:
            os.killpg(process.pid, signal.SIGTERM)
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait(timeout=5)
        except ProcessLookupError:
            pass

    def annotate_health(self, snapshot: dict) -> dict:
        health = snapshot.setdefault("health", {})
        if not isinstance(health, dict):
            raise RuntimeError("Invalid packet health")
        running = self.runner is not None and self.runner.poll() is None
        health["runnerRunning"] = running
        health["runnerStatus"] = self.runner_status
        health["desktopTrackerRunning"] = self.tracker is not None and self.tracker.poll() is None
        health["desktopTrackerStatus"] = self.tracker_status
        if not running:
            health["ready"] = False
            health["state"] = "blocked"
            health["reason"] = {
                "restarting": "Search runner is restarting; saved packets remain available.",
                "disabled": "Search runner is disabled; saved packets remain available.",
                "unavailable": "Search runner is unavailable; saved packets remain available.",
            }.get(self.runner_status, "Search runner has not started yet; saved packets remain available.")
        return health

    def reply(self, message: dict) -> dict:
        ident = message.get("id", "invalid") if isinstance(message, dict) else "invalid"
        failure = lambda text: {"type": "packet-back", "v": 1, "id": ident, "ok": False, "error": text}
        problem = request_problem(message)
        if problem:
            return failure(problem)
        if not packet_policy_configured(self.root):
            return failure("Packet mode must be enabled before using this control.")
        try:
            # Avoid an overlapping import/request in this bridge. SQLite remains
            # authoritative for other processes and replayed command IDs.
            with self.command_lock:
                answer = self.invoke(["request"], message)
            if answer.get("type") != "packet-back" or type(answer.get("v")) is not int or answer.get("v") != 1 or answer.get("id") != ident or type(answer.get("ok")) is not bool:
                raise RuntimeError("The packet service returned a mismatched response.")
            file = answer.get("file")
            if message["op"] == "file" and answer.get("ok") and not isinstance(file, dict):
                raise RuntimeError("The packet document is missing from its response.")
            if isinstance(file, dict) and answer.get("ok"):
                try:
                    raw = base64.b64decode(file["data"], validate=True)
                    if file.get("mime") != "application/pdf" or type(file.get("bytes")) is not int or len(raw) > ASSET_MAX or len(raw) != file["bytes"] or not raw.startswith(b"%PDF-") or hashlib.sha256(raw).hexdigest() != file["sha256"]:
                        raise ValueError()
                except (ValueError, KeyError, TypeError):
                    raise RuntimeError("The packet document failed its transfer checks.") from None
            if isinstance(answer.get("snapshot"), dict):
                self.annotate_health(answer["snapshot"])
            if envelope_size(answer) > RELAY_LIMIT:
                raise RuntimeError("The packet reply is too large for the encrypted connection.")
            self.force_snapshot.set()
            return answer
        except (RuntimeError, OSError) as error:
            # Never forward stderr, stack traces, paths, prompts or raw worker
            # output into phone progress. Known bridge errors are plain words.
            return failure(str(error) if isinstance(error, RuntimeError) else "The local packet service is unavailable.")

    def poll(self, online: bool, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        if not online or not packet_policy_configured(self.root) or (now - self.last_poll < 3 and not self.force_snapshot.is_set()):
            return
        self.last_poll = now
        force = self.force_snapshot.is_set()
        self.force_snapshot.clear()
        try:
            data = self.invoke(["snapshot"], timeout=20)
            snapshot = data.get("snapshot") if data.get("type") == "packet-back" else data
            if not isinstance(snapshot, dict) or not isinstance(snapshot.get("epoch"), str) or type(snapshot.get("revision")) is not int:
                raise RuntimeError("Invalid packet snapshot")
            health = self.annotate_health(snapshot)
            stable_health = {key: value for key, value in health.items() if key not in ("lastSeenAt", "updatedAt")}
            stable_snapshot = {key: value for key, value in snapshot.items() if key != "at"}
            stable_snapshot["health"] = stable_health
            # Preserve real readiness/asset changes caused by source expiry or
            # evidence-file changes even when the database revision did not move.
            # Wall-clock-only heartbeat fields must not force relay publication.
            fingerprint = hashlib.sha256(json.dumps(stable_snapshot, sort_keys=True).encode()).hexdigest()
            answer = {"type": "packet-back", "v": 1, "id": "snapshot", "ok": True, "snapshot": snapshot}
            if envelope_size(answer) > RELAY_LIMIT:
                raise RuntimeError("Packet snapshot exceeds relay size")
            if force or fingerprint != self.last_snapshot:
                # Stable envelope ID replaces older queued snapshots in relay.
                self.emit("packet-snapshot", answer)
                self.last_snapshot = fingerprint
        except (OSError, RuntimeError):
            log.warning("Packet snapshot temporarily unavailable")

    def supervise(self, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        if not packet_policy_configured(self.root):
            if self.runner is not None:
                self.stop_process(self.runner)
                self.runner = None
            if self.runner_log:
                self.runner_log.close()
                self.runner_log = None
            self.runner_status = "disabled"
            return
        if self.runner is not None:
            if self.runner.poll() is None:
                if now - self.runner_started > 60:
                    self.runner_delay = 2
                self.runner_status = "running"
                return
            log.warning("Packet runner stopped; restarting after backoff")
            self.runner = None
            if self.runner_log:
                self.runner_log.close()
                self.runner_log = None
            self.runner_status = "restarting"
            self.runner_retry_at = now + self.runner_delay
            self.runner_delay = min(60, self.runner_delay * 2)
        if now < self.runner_retry_at:
            return
        executable = self.node()
        script = self.root / "scripts/packets/runner.mjs"
        if not executable or not script.is_file():
            self.runner_status = "unavailable"
            self.runner_retry_at = now + 10
            return
        try:
            self.home.mkdir(parents=True, exist_ok=True)
            path = self.home / "packet-runner.log"
            if path.exists() and path.stat().st_size > 5_000_000:
                path.replace(path.with_suffix(".previous.log"))
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
            self.runner_log = os.fdopen(descriptor, "ab", buffering=0)
            self.runner = subprocess.Popen([executable, str(script), "--watch"], cwd=self.root,
                env=self.environment(), stdin=subprocess.DEVNULL, stdout=self.runner_log, stderr=self.runner_log, start_new_session=True)
            self.runner_started = now
            self.runner_status = "running"
            self.force_snapshot.set()
        except OSError:
            self.runner_status = "unavailable"
            self.runner_retry_at = now + self.runner_delay
            if self.runner_log:
                self.runner_log.close()
                self.runner_log = None

    def supervise_tracker(self, now: float | None = None) -> None:
        """The shared tracker binds loopback only; never kill an existing port owner."""
        now = time.monotonic() if now is None else now
        if not packet_policy_configured(self.root):
            if self.tracker is not None:
                self.stop_process(self.tracker)
                self.tracker = None
            if self.tracker_log:
                self.tracker_log.close()
                self.tracker_log = None
            self.tracker_status = "disabled"
            return
        if self.tracker is not None:
            if self.tracker.poll() is None:
                if now - self.tracker_started > 60:
                    self.tracker_delay = 2
                self.tracker_status = "running"
                return
            self.tracker = None
            if self.tracker_log:
                self.tracker_log.close()
                self.tracker_log = None
            self.tracker_status = "restarting"
            self.tracker_retry_at = now + self.tracker_delay
            self.tracker_delay = min(60, self.tracker_delay * 2)
        if now < self.tracker_retry_at:
            return
        executable = self.node()
        if not executable or not self.cli.is_file():
            self.tracker_status = "unavailable"
            self.tracker_retry_at = now + 10
            return
        try:
            self.home.mkdir(parents=True, exist_ok=True)
            path = self.home / "packet-tracker.log"
            if path.exists() and path.stat().st_size > 5_000_000:
                path.replace(path.with_suffix(".previous.log"))
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
            self.tracker_log = os.fdopen(descriptor, "ab", buffering=0)
            self.tracker = subprocess.Popen([executable, str(self.cli), "serve", "--port", "8769", "--web"], cwd=self.root,
                env=self.environment(), stdin=subprocess.DEVNULL, stdout=self.tracker_log, stderr=self.tracker_log, start_new_session=True)
            self.tracker_started = now
            self.tracker_status = "running"
            self.force_snapshot.set()
        except OSError:
            self.tracker_status = "unavailable"
            self.tracker_retry_at = now + self.tracker_delay
            if self.tracker_log:
                self.tracker_log.close()
                self.tracker_log = None

    def run(self, stop: threading.Event, connected: Callable[[], bool]) -> None:
        try:
            while not stop.is_set():
                self.supervise()
                self.supervise_tracker()
                self.poll(connected())
                stop.wait(1)
        finally:
            self.close()

    def close(self) -> None:
        if self.tracker is not None:
            self.stop_process(self.tracker)
            self.tracker = None
        if self.tracker_log:
            self.tracker_log.close()
            self.tracker_log = None
        if self.runner is not None:
            self.stop_process(self.runner)
            self.runner = None
        if self.runner_log:
            self.runner_log.close()
            self.runner_log = None
