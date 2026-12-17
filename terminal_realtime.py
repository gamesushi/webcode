"""Loopback WebSocket terminal, separate from the AI bridge."""
import asyncio, argparse, base64, hmac, json, os, secrets, time
from pathlib import Path
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed
from terminal_service import Terminal

async def run(root):
    token = secrets.token_urlsafe(32)
    terminal = Terminal(root)
    owner = None
    detached = None
    async def handler(ws):
        nonlocal owner, detached
        try:
            raw = await asyncio.wait_for(ws.recv(), 5)
            auth = json.loads(raw)
            if not isinstance(auth, dict) or not isinstance(auth.get('token'), str) or not hmac.compare_digest(auth['token'], token):
                await ws.close(1008, 'Unauthorized'); return
            if owner is not None:
                await ws.close(1008, 'Another client connected'); return
            owner = ws
            if terminal.fd is None: terminal.start()
            detached = None
            await ws.send(json.dumps({'type':'ready'}))
            async def output():
                while True:
                    r = terminal.poll()
                    if r['data']: await ws.send(json.dumps({'type':'output','data':r['data']}))
                    if not r['open']:
                        await ws.send(json.dumps({'type':'exit'})); await ws.close(); return
                    await asyncio.sleep(.005)
            task = asyncio.create_task(output())
            try:
                async for raw in ws:
                    msg = json.loads(raw)
                    if msg['type']=='input':
                        data = base64.b64decode(msg['data'], validate=True)
                        if len(data)>8192: raise ValueError('Input too large')
                        while data:
                            try: n=os.write(terminal.fd,data)
                            except BlockingIOError:
                                await asyncio.sleep(.005); continue
                            data=data[n:]
                    elif msg['type']=='resize': terminal.resize(msg['rows'],msg['cols'])
                    elif msg['type']=='close': terminal.close(); await ws.close(); break
                    else: raise ValueError('Unknown operation')
            finally:
                task.cancel(); await asyncio.gather(task,return_exceptions=True)
        except (ConnectionClosed, asyncio.TimeoutError): pass
        except (ValueError, TypeError, KeyError, OSError) as e:
            try: await ws.send(json.dumps({'type':'error','error':str(e)})); await ws.close(1008)
            except ConnectionClosed: pass
        finally:
            if owner is ws: owner=None; detached=time.monotonic()
    async with serve(handler,'127.0.0.1',8767,origins=['https://chatgpt.com'],max_size=16384,max_queue=16,ping_interval=15,ping_timeout=15,compression=None):
        print(f'WebCode realtime terminal (full local shell access)\nProject: {root}\nTerminal token: {token}',flush=True)
        try:
            while True:
                await asyncio.sleep(.5)
                if owner is None and detached is not None and time.monotonic()-detached>60: terminal.close(); detached=None
        finally: terminal.close()

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--project',required=True); a=p.parse_args(); root=Path(a.project).expanduser().resolve(strict=True)
    if not root.is_dir(): p.error('Not a directory')
    try: asyncio.run(run(root))
    except KeyboardInterrupt: pass
