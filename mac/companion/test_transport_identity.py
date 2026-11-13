"""Legitimate app UA on relay HTTP and raw WebSocket requests; no external host."""
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import unittest
from unittest.mock import patch
import companion


class TransportIdentityTests(unittest.TestCase):
    def test_header_defaults_do_not_mutate_or_override_case_insensitive_explicit_ua(self):
        source={'CF-Access-Client-Id':'fictional-value'}
        result=companion.relay_request_headers(source)
        self.assertEqual(result['User-Agent'],'JoblessPeople/1.0')
        self.assertNotIn('User-Agent',source)
        for key in ['user-agent','USER-AGENT','uSeR-aGeNt']:
            supplied={key:'PersonalClient/2.0','Other':'kept'}
            result=companion.relay_request_headers(supplied)
            self.assertEqual(result,supplied)
            self.assertEqual(len([k for k in result if k.lower()=='user-agent']),1)

    def test_http_status_sends_own_app_identity_and_preserves_explicit_ua(self):
        seen=[]
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append(self.headers.get_all('User-Agent'))
                self.send_response(200);self.end_headers()
            def log_message(self,*args):pass
        server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            url=f'http://127.0.0.1:{server.server_port}/'
            self.assertEqual(companion.http_status(url,{}),200)
            self.assertEqual(companion.http_status(url,{'uSeR-aGeNt':'PersonalClient/2.0'}),200)
            self.assertEqual(seen,[['JoblessPeople/1.0'],['PersonalClient/2.0']])
        finally:
            server.shutdown();server.server_close();thread.join(timeout=2)

    def test_raw_upgrade_uses_explicit_case_insensitive_ua_without_duplicate(self):
        class Socket:
            sent=b''
            def sendall(self,data):self.sent+=data
            def recv(self,_):
                text=self.sent.decode();key=next(line.split(': ',1)[1]for line in text.split('\r\n')if line.startswith('Sec-WebSocket-Key:'))
                accept=base64.b64encode(hashlib.sha1(key.encode()+companion.GUID).digest()).decode()
                return f'HTTP/1.1 101 Switching Protocols\r\nSec-WebSocket-Accept: {accept}\r\n\r\n'.encode()
            def close(self):pass
        sock=Socket()
        with patch.object(companion.socket,'create_connection',return_value=sock):
            ws=companion.WebSocket.connect('ws://relay.example/room',headers={'user-agent':'PersonalClient/2.0'})
        lines=[line for line in sock.sent.decode().split('\r\n')if line.lower().startswith('user-agent:')]
        self.assertEqual(lines,['user-agent: PersonalClient/2.0'])
        ws.sock.close()


if __name__=='__main__':unittest.main()
