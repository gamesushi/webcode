"""Opt-in, single-user local PTY service. Not a sandbox."""
import argparse, base64, hmac, json, os, pty, secrets, select, signal, struct, termios, fcntl, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

class Terminal:
    def __init__(self, root):
        self.root = root
        self.pid = self.fd = None
        self.last = time.monotonic()
    def start(self):
        if self.fd is not None: raise ValueError('Terminal already open')
        shell = os.environ.get('SHELL', '/bin/sh')
        pid, fd = pty.fork()
        if pid == 0:
            try:
                os.chdir(self.root)
                os.environ['TERM'] = 'xterm-256color'
                os.execv(shell, [shell, '-i'])
            finally: os._exit(127)
        self.pid, self.fd = pid, fd
        os.set_blocking(fd, False)
        self.last = time.monotonic()
    def close(self):
        if self.fd is None: return
        fd, pid = self.fd, self.pid
        self.fd = self.pid = None
        try: os.close(fd)
        except OSError: pass
        try: os.killpg(pid, signal.SIGHUP)
        except ProcessLookupError: pass
        for _ in range(20):
            if os.waitpid(pid, os.WNOHANG)[0]: return
            time.sleep(.01)
        try: os.killpg(pid, signal.SIGKILL)
        except ProcessLookupError: pass
        os.waitpid(pid, 0)
    def poll(self):
        if self.fd is None: return {'data':'', 'open':False}
        self.last = time.monotonic()
        try: data = os.read(self.fd, 32768)
        except BlockingIOError: data = None
        except OSError: data = b''
        if data == b'': self.close()
        return {'data':base64.b64encode(data or b'').decode(), 'open':self.fd is not None}
    def write(self, data):
        if self.fd is None: raise ValueError('Terminal closed')
        raw = base64.b64decode(data, validate=True)
        if len(raw)>8192: raise ValueError('Input too large')
        if raw and os.write(self.fd, raw)!=len(raw): raise ValueError('Partial input; do not retry automatically')
    def resize(self, rows, cols):
        if self.fd is None: raise ValueError('Terminal closed')
        if type(rows) is not int or type(cols) is not int or not 2<=rows<=300 or not 2<=cols<=500: raise ValueError('Invalid dimensions')
        fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack('HHHH',rows,cols,0,0))

def main():
    p=argparse.ArgumentParser(); p.add_argument('--project',required=True); args=p.parse_args()
    root=Path(args.project).expanduser().resolve(strict=True)
    if not root.is_dir(): p.error('Not a directory')
    token=secrets.token_urlsafe(32); terminal=Terminal(root)
    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup(); self.connection.settimeout(3)
        def log_message(self,*args): pass
        def reply(self,status,obj):
            body=json.dumps(obj).encode(); self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Length',str(len(body))); self.end_headers(); self.wfile.write(body)
        def do_POST(self):
            if self.headers.get('Host')!='127.0.0.1:8766' or not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+token): return self.reply(401,{'error':'Unauthorized'})
            origin=self.headers.get('Origin')
            if origin and origin!='https://chatgpt.com' and not origin.startswith('chrome-extension://'): return self.reply(403,{'error':'Origin denied'})
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 1<=n<=16384: raise ValueError('Invalid body size')
                data=json.loads(self.rfile.read(n))
                if not isinstance(data,dict): raise ValueError('Invalid body')
                if self.path=='/start': terminal.start()
                elif self.path=='/poll': return self.reply(200,terminal.poll())
                elif self.path=='/input': terminal.write(data['data'])
                elif self.path=='/resize': terminal.resize(data['rows'],data['cols'])
                elif self.path=='/close': terminal.close()
                else: return self.reply(404,{'error':'Unknown endpoint'})
                self.reply(200,{'open':terminal.fd is not None})
            except (ValueError, KeyError, TypeError, OSError) as e: self.reply(400,{'error':str(e)})
    server=HTTPServer(('127.0.0.1',8766),Handler); server.timeout=.5
    print(f'WebCode terminal (full local shell access)\nProject: {root}\nTerminal token: {token}\nCtrl+C to stop',flush=True)
    try:
        while True:
            server.handle_request()
            if terminal.fd is not None and time.monotonic()-terminal.last>60: terminal.close()
    except KeyboardInterrupt: pass
    finally: terminal.close(); server.server_close()
if __name__=='__main__': main()
