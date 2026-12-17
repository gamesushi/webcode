import concurrent.futures
import json
import re
import socket
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[1]


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        return sock.getsockname()[1]


class BridgeMultiprojectTests(unittest.TestCase):
    def test_project_routing_auth_confirmation_and_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            base=Path(folder)
            a,b=base/'a',base/'b'
            a.mkdir();b.mkdir()
            (a/'README.md').write_text('A content')
            (b/'README.md').write_text('B content')
            p=port()
            proc=subprocess.Popen([
                sys.executable,'-u',str(ROOT/'bridge.py'),
                '--registry',str(base/'config.json'),
                '--project',str(a), '--port',str(p)
            ],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
            try:
                token=None
                for _ in range(8):
                    line=proc.stdout.readline()
                    match=re.search(r'Session token: (\S+)',line)
                    if match:
                        token=match.group(1);break
                self.assertIsNotNone(token)
                def req(method,path,obj=None,token_override=None):
                    data=json.dumps(obj).encode() if obj is not None else None
                    request=Request('http://127.0.0.1:'+str(p)+path,data=data,
                        headers={'Authorization':'Bearer '+(token_override or token),'Content-Type':'application/json'},method=method)
                    try:
                        with urlopen(request,timeout=10) as res:
                            return res.status,json.load(res)
                    except HTTPError as err:
                        return err.code,json.load(err)
                self.assertEqual(req('GET','/projects',token_override='invalid')[0],403)
                projects=req('GET','/projects')[1]['projects']
                self.assertEqual(len(projects),1)
                aid=projects[0]['id']
                with concurrent.futures.ThreadPoolExecutor() as pool:
                    operation=pool.submit(req,'POST','/projects/add',{'name':'Project B','root':str(b)})
                    proc.stdin.write('y\n');proc.stdin.flush()
                    status,data=operation.result(timeout=10)
                self.assertEqual(status,200,data)
                bid=data['project']['id']
                self.assertNotEqual(aid,bid)
                self.assertEqual(req('GET','/projects')[1]['projects'][-1]['id'],bid)
                self.assertEqual(req('GET','/health')[0],400)
                self.assertEqual(req('POST','/execute',{'type':'webagent.command','id':'u1','argv':['pwd']})[0],400)
                for pid,expected in [(aid,'A content'),(bid,'B content')]:
                    status,health=req('GET','/health?project_id='+pid)
                    self.assertEqual((status,health['project_id']),(200,pid))
                    status,result=req('POST','/execute',{'project_id':pid,'type':'webagent.command','id':'same-id','argv':['ls']})
                    self.assertEqual(status,200,result)
                    self.assertEqual(result['project_id'],pid)
                    # Confirm structured read in the terminal; different project same request id.
                    with concurrent.futures.ThreadPoolExecutor() as pool:
                        operation=pool.submit(req,'POST','/execute',{'project_id':pid,'type':'webagent.command','id':'read-'+pid,'argv':['bridge','read','README.md']})
                        proc.stdin.write('y\n');proc.stdin.flush()
                        status,result=operation.result(timeout=10)
                    self.assertEqual(status,200,result)
                    self.assertIn(expected,result['stdout'])
                status,blocked=req('POST','/execute',{'project_id':bid,'type':'webagent.command','id':'traverse','automatic':True,'argv':['bridge','read','../a/README.md']})
                self.assertEqual(status,403)
                self.assertEqual(blocked['error'],'approval_required')
                status,missing=req('POST','/execute',{'project_id':'p_'+'0'*32,'type':'webagent.command','id':'missing','argv':['ls']})
                self.assertEqual(status,400)

            finally:
                proc.terminate()
                try:proc.communicate(timeout=3)
                except subprocess.TimeoutExpired:proc.kill();proc.communicate()
