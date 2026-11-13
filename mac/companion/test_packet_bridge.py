"""Fictional packet CLI/worker fixtures; no relay, employer, model or credentials."""
import base64
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import uuid

import companion
from packet_bridge import PacketBridge, envelope_size


class PacketBridgeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / "jobs"
        self.home = Path(self.temp.name) / "home"
        (self.root / "config").mkdir(parents=True)
        (self.root / "config/workflow-policy.json").write_text('{"mode":"packets_only"}')
        (self.root / "scripts/packets").mkdir(parents=True)
        self.sent = []
        self.bridge = PacketBridge(self.root, self.home, lambda: sys.executable, lambda: dict(os.environ), lambda *value: self.sent.append(value))
        self.fake('''import json,sys
if sys.argv[1]=='snapshot': print(json.dumps({'epoch':'fictional','revision':1,'packets':[],'runs':[],'health':{}}))
else:
 r=json.load(sys.stdin);print(json.dumps({'type':'packet-back','v':1,'id':r['id'],'ok':True,'snapshot':{'epoch':'fictional','revision':1}}))
''')

    def tearDown(self):
        self.bridge.close()
        self.temp.cleanup()

    def fake(self, source):
        (self.root / "scripts/packets/mobile.mjs").write_text(source)

    def request(self, **extra):
        return {'type':'packet','v':1,'id':str(uuid.uuid4()),'op':'sync',**extra}

    def test_runaway_output_is_stopped_before_it_fills_the_disk(self):
        self.fake("import sys\nwhile True: sys.stdout.write('x'*65536)")
        started = time.monotonic()
        result = self.bridge.reply(self.request())
        self.assertFalse(result['ok'])
        self.assertLess(time.monotonic() - started, 20, 'stopped on size, not the 30 s timeout')

    def test_typed_request_runs_fixed_cli_and_preserves_correlation(self):
        request = self.request()
        result = self.bridge.reply(request)
        self.assertTrue(result['ok'])
        self.assertEqual(result['id'],request['id'])
        self.assertTrue(self.bridge.force_snapshot.is_set())
        for bad in [dict(request,v=2),dict(request,id='../path'),dict(request,op='shell'),dict(request,op=[]),dict(request,note='x'*65536)]:
            with patch.object(self.bridge,'invoke') as invoke:
                self.assertFalse(self.bridge.reply(bad)['ok'])
                invoke.assert_not_called()

    def test_configured_packet_policy_required(self):
        for text in ['{','{"mode":"applications"}','null']:
            (self.root/'config/workflow-policy.json').write_text(text)
            with patch.object(self.bridge,'invoke') as invoke:
                self.assertFalse(self.bridge.reply(self.request())['ok'])
                invoke.assert_not_called()

    def test_failed_or_mismatched_child_response_never_exposes_stderr(self):
        self.fake("import sys;sys.stderr.write('PRIVATE-CREDENTIAL-PATH');sys.exit(1)")
        result = self.bridge.reply(self.request())
        self.assertFalse(result['ok'])
        self.assertNotIn('PRIVATE',json.dumps(result))
        self.fake("import json;print(json.dumps({'type':'packet-back','v':1,'id':'other','ok':True}))")
        self.assertIn('mismatched',self.bridge.reply(self.request())['error'])
        self.fake("print('x'*1048577)")
        self.assertIn('too large',self.bridge.reply(self.request())['error'])

    def test_corrupt_documents_and_oversized_envelopes_are_refused(self):
        request = self.request(op='file',assetId='opaque')
        raw = b'%PDF-fictional'
        file={'mime':'application/pdf','data':base64.b64encode(raw).decode(),'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()}
        reply={'type':'packet-back','v':1,'id':request['id'],'ok':True,'file':file}
        with patch.object(self.bridge,'invoke',return_value=reply):
            self.assertTrue(self.bridge.reply(request)['ok'])
        file['sha256']='0'*64
        with patch.object(self.bridge,'invoke',return_value=reply):
            self.assertIn('transfer checks',self.bridge.reply(request)['error'])
        reply={'type':'packet-back','v':1,'id':request['id'],'ok':True,'snapshot':{'large':'x'*800000}}
        self.assertGreater(envelope_size(reply),1047552)
        with patch.object(self.bridge,'invoke',return_value=reply):
            self.assertIn('encrypted connection',self.bridge.reply(dict(request,op='sync'))['error'])

    def test_timed_out_cli_process_group_is_stopped(self):
        marker=Path(self.temp.name)/'cli-pid'
        self.fake('import os,time\nfrom pathlib import Path\nPath('+repr(str(marker))+').write_text(str(os.getpid()))\ntime.sleep(60)\n')
        with self.assertRaisesRegex(RuntimeError,'too long'):
            self.bridge.invoke(['snapshot'],timeout=.2)
        self.assertTrue(marker.exists())
        with self.assertRaises(ProcessLookupError):os.kill(int(marker.read_text()),0)

    def test_poll_coalesces_snapshots_and_reconnect_can_force_refresh(self):
        self.bridge.poll(False,now=10)
        self.assertEqual(self.sent,[])
        self.bridge.poll(True,now=10)
        self.bridge.poll(True,now=14)
        self.assertEqual(len(self.sent),1)
        self.assertEqual(self.sent[0][0],'packet-snapshot')
        self.bridge.force_snapshot.set()
        self.bridge.poll(True,now=14.5)
        self.assertEqual(len(self.sent),2)
        self.assertEqual(self.sent[0][1]['snapshot']['health']['runnerRunning'],False)

    def test_poll_ignores_time_only_changes_but_retains_expiry_and_force_updates(self):
        def snapshot(stamp, status="reviewed_owner_checks_pending"):
            return {"epoch":"fictional","revision":1,"at":stamp,"packets":[{"id":"packet","status":status}],"runs":[],"health":{"ready":True,"state":"ready","lastSeenAt":stamp,"updatedAt":stamp}}
        values=[snapshot("first"),snapshot("second"),snapshot("third","needs_review"),snapshot("fourth","needs_review")]
        with patch.object(self.bridge,"invoke",side_effect=values):
            self.bridge.poll(True,now=10)
            self.bridge.poll(True,now=14)
            self.assertEqual(len(self.sent),1)
            self.assertEqual(self.sent[0][1]["snapshot"]["health"]["lastSeenAt"],"first")
            self.bridge.poll(True,now=18)
            self.assertEqual(len(self.sent),2,"real packet expiry must still publish without a DB revision change")
            self.bridge.force_snapshot.set()
            self.bridge.poll(True,now=18.5)
            self.assertEqual(len(self.sent),3)
            self.assertEqual(self.sent[-1][1]["snapshot"]["health"]["lastSeenAt"],"fourth")

    def test_direct_sync_does_not_advertise_stale_ready_health_when_runner_is_down(self):
        request=self.request()
        reply={"type":"packet-back","v":1,"id":request["id"],"ok":True,"snapshot":{"epoch":"fictional","revision":1,"health":{"ready":True,"state":"ready"}}}
        self.bridge.runner_status="restarting"
        with patch.object(self.bridge,"invoke",return_value=reply):
            answer=self.bridge.reply(request)
        self.assertTrue(answer["ok"])
        health=answer["snapshot"]["health"]
        self.assertFalse(health["ready"])
        self.assertEqual(health["state"],"blocked")
        self.assertIn("restarting",health["reason"])

    def test_supervisor_restarts_after_crash_with_backoff_and_stops_on_close(self):
        script=self.root/'scripts/packets/runner.mjs'
        script.write_text('import time\ntime.sleep(60)\n')
        self.bridge.supervise(now=10)
        first=self.bridge.runner
        self.assertIsNotNone(first)
        self.bridge.supervise(now=11)
        self.assertIs(self.bridge.runner,first)
        first.kill();first.wait()
        self.bridge.supervise(now=12)
        self.assertIsNone(self.bridge.runner)
        self.bridge.supervise(now=13)
        self.assertIsNone(self.bridge.runner)
        self.bridge.supervise(now=14)
        second=self.bridge.runner
        self.assertNotEqual(first.pid,second.pid)
        self.bridge.close()
        self.assertIsNotNone(second.poll())

    def test_tracker_uses_fixed_loopback_server_command_and_restarts_without_port_killing(self):
        self.fake("import time\ntime.sleep(60)\n")
        self.bridge.supervise_tracker(now=10)
        first=self.bridge.tracker
        self.assertIsNotNone(first)
        self.assertEqual(first.args[-4:],['serve','--port','8769','--web'])
        self.bridge.supervise_tracker(now=11)
        self.assertIs(self.bridge.tracker,first)
        first.kill();first.wait()
        self.bridge.supervise_tracker(now=12)
        self.assertIsNone(self.bridge.tracker)
        self.bridge.supervise_tracker(now=13)
        self.assertIsNone(self.bridge.tracker)
        self.bridge.supervise_tracker(now=14)
        second=self.bridge.tracker
        self.assertIsNotNone(second)
        self.assertNotEqual(first.pid,second.pid)
        self.bridge.close()
        self.assertIsNotNone(second.poll())

    def test_companion_queues_packet_without_legacy_action_or_browser(self):
        app=companion.Companion(self.home,['unused'],jobs=self.root)
        request=self.request()
        app.on_message(request)
        self.assertEqual(app.career_work.qsize(),1)
        with patch.object(app.packets,'reply',return_value={'type':'packet-back','v':1,'id':request['id'],'ok':True}) as reply,patch.object(app,'handle_act') as old:
            app.career_once(False)
            reply.assert_called_once_with(request)
            old.assert_not_called()
        relay_id,result=app.outbox.get_nowait()
        self.assertLessEqual(len(relay_id),64)
        self.assertTrue(result['ok'])
        self.assertFalse(app.perform('prepare',{'nums':[1]})['ok'])

    def test_launch_path_contains_actual_node_python_and_compiler_locations(self):
        with patch.object(companion,'find_node',return_value='/fictional/node26/bin/node'),patch.object(companion.shutil,'which',return_value='/fictional/claude/bin/claude'):
            data=companion.launch_plist(self.home)
        entries=data['EnvironmentVariables']['PATH'].split(':')
        self.assertIn('/fictional/node26/bin',entries)
        self.assertIn(str(Path(sys.executable).parent),entries)
        self.assertIn(str(Path.home()/'.local/bin'),entries)
        self.assertTrue(data['RunAtLoad']and data['KeepAlive'])

    def test_missing_pairing_keeps_local_runner_active_and_sigterm_cleans_up(self):
        marker=Path(self.temp.name)/'runner-pid'
        (self.root/'scripts/packets/runner.mjs').write_text('import os,time\nfrom pathlib import Path\nPath('+repr(str(marker))+').write_text(str(os.getpid()))\ntime.sleep(60)\n')
        env={**os.environ,'NODE':sys.executable}
        child=subprocess.Popen([sys.executable,str(Path(companion.__file__).resolve()),'--home',str(self.home),'--jobs',str(self.root)],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
        try:
            limit=time.monotonic()+8
            while not marker.exists()and time.monotonic()<limit:
                if child.poll()is not None:
                    self.fail('companion exited before local runner started: '+child.communicate()[1])
                time.sleep(.05)
            self.assertTrue(marker.exists(),'runner starts before relay/pairing setup')
            child.send_signal(signal.SIGTERM)
            _,stderr=child.communicate(timeout=12)
            self.assertEqual(child.returncode,0,stderr)
            self.assertIn('waiting for phone pairing',stderr)
            runner=int(marker.read_text());gone=time.monotonic()+5
            while time.monotonic()<gone:  # under heavy load the orphaned runner is reaped a moment later
                try:os.kill(runner,0)
                except ProcessLookupError:break
                time.sleep(.05)
            with self.assertRaises(ProcessLookupError):os.kill(runner,0)
        finally:
            if child.poll()is None:
                os.killpg(child.pid,signal.SIGKILL);child.communicate()


if __name__=='__main__':unittest.main()
