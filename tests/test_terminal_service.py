import base64, tempfile, time, unittest
from terminal_service import Terminal

class TerminalTests(unittest.TestCase):
    def test_shell_roundtrip(self):
        with tempfile.TemporaryDirectory() as root:
            t=Terminal(root)
            try:
                t.start(); t.resize(24,80)
                with self.assertRaises(ValueError): t.start()
                t.write(base64.b64encode(b"printf 'WC_%s\\n' READY\n").decode())
                output=b''
                for _ in range(100):
                    output+=base64.b64decode(t.poll()['data'])
                    if b'WC_READY' in output: break
                    time.sleep(.03)
                self.assertIn(b'WC_READY',output)
            finally: t.close()
            self.assertFalse(t.poll()['open'])
    def test_closed_input(self):
        with tempfile.TemporaryDirectory() as root:
            t=Terminal(root)
            with self.assertRaises(ValueError): t.write('YQ==')
            with self.assertRaises(ValueError): t.resize(24,80)
