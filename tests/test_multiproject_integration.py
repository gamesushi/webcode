import concurrent.futures
import json
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from project_registry import ProjectRegistry

ROOT=Path(__file__).resolve().parents[1]


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        return sock.getsockname()[1]


class BridgeMultiprojectTests(unittest.TestCase):
    def test_project_routing_auth_confirmation_and_cache(self):
        self.run_bridge(turbo=False)

    def test_turbo_isolation_and_revocation(self):
        self.run_bridge(turbo=True)

    def test_read_only_grant_and_renewal(self):
        self.run_bridge(turbo=True, check_grant=True)

    def test_first_grant_on_unconfigured_project(self):
        self.run_bridge(turbo=True, first_grant=True)

    @unittest.skipUnless(shutil.which('node'), 'Node required for browser client integration')
    def test_browser_client_roundtrip(self):
        self.run_bridge(turbo=True, first_grant=True, browser_client=True)

    def run_bridge(self, turbo, check_grant=False, first_grant=False, browser_client=False):
        with tempfile.TemporaryDirectory() as folder:
            base=Path(folder)
            a,b=base/'a',base/'b'
            a.mkdir();b.mkdir()
            (a/'README.md').write_text('A content')
            (b/'README.md').write_text('B content')
            options=[]
            if turbo:
                registry=ProjectRegistry(base/'config.json')
                aid=registry.register('A',str(a))['id']
                bid=registry.register('B',str(b))['id']
                grants=base/'grants.json'
                grants.write_text(json.dumps({bid:{'read_paths':['README.md'],'max_steps':3}}))
                options=['--mode','turbo','--turbo-read','README.md','--turbo-steps','4']
                if not first_grant:
                    options.extend(['--turbo-config',str(grants)])
            p=port()
            proc=subprocess.Popen([
                sys.executable,'-u',str(ROOT/'bridge.py'),
                '--registry',str(base/'config.json'),
                '--project',str(a), '--port',str(p), *options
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
                        with err:
                            return err.code,json.load(err)
                self.assertEqual(req('GET','/projects',token_override='invalid'),(403,{'error':'Unauthorized'}))
                if browser_client:
                    # Only this disposable Bridge receives the simulated operator input.
                    proc.stdin.write('n\ny\ny\n')
                    proc.stdin.flush()
                    fixture = dict(port=p, token=token, a=aid, b=bid)
                    subprocess.run(
                        ['node', str(ROOT / 'tests' / 'bridge_roundtrip.cjs')],
                        input=json.dumps(fixture), text=True, check=True, timeout=15
                    )
                    return
                if first_grant:
                    health = req('GET', '/health?project_id=' + bid)[1]
                    self.assertIsNone(health['turbo'])
                    request = dict(project_id=bid, instance_id=health['instance_id'], grant_id=None)
                    proc.stdin.write('y\n')
                    proc.stdin.flush()
                    status, result = req('POST', '/turbo/grant', request)
                    self.assertEqual(status, 200)
                    self.assertEqual(result['project_id'], bid)
                    self.assertTrue(result['turbo']['readme_only'])
                    self.assertEqual(req('POST', '/turbo/grant', request)[0], 409)
                    self.assertEqual(req('GET', '/health?project_id=' + aid)[1]['turbo']['remaining'], 4)
                    return
                if check_grant:
                    self.check_grant(req, proc, aid, bid)
                    return
                if turbo:
                    self.check_turbo(req,aid,bid)
                    return
                projects=req('GET','/projects')[1]['projects']
                self.assertEqual(len(projects),1)
                aid=projects[0]['id']
                self.assertEqual(req('POST','/turbo/grant',{'project_id':aid})[0],409)
                proc.stdin.write('n\n');proc.stdin.flush()
                self.assertEqual(req('POST','/projects/add',{'name':'B','root':str(b)}),
                                 (403,{'error':'Local approval denied'}))
                self.assertEqual(req('GET','/projects')[1]['projects'],projects)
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

    def check_turbo(self, req, aid, bid):
        def run(pid, rid, argv=None):
            return req('POST','/execute',{
                'project_id':pid,'type':'webagent.command','id':rid,'automatic':True,
                'argv':argv or ['bridge','read','README.md']
            })

        def policy(pid):
            return req('GET','/health?project_id='+pid)[1]['turbo']

        for argv in [['pwd'], ['bridge','read','other.txt'], ['bridge','read','../b/README.md']]:
            self.assertEqual(run(aid,'blocked',argv)[0],403)
        self.assertEqual(policy(aid)['used'],0)
        for pid, expected in [(aid,'A content'), (bid,'B content')]:
            status, result=run(pid,'shared-id')
            self.assertEqual((status,result['project_id']),(200,pid))
            self.assertIn(expected,result['stdout'])
            self.assertTrue(run(pid,'shared-id')[1]['cached'])
            self.assertEqual(policy(pid)['used'],1)
        self.assertEqual(req('POST','/turbo/stop',{})[0],400)
        self.assertEqual(req('POST','/turbo/stop',{'project_id':aid}),
                         (200,{'status':'stopped','project_id':aid}))
        self.assertEqual(run(aid,'after-stop')[0],403)
        self.assertFalse(policy(aid)['active'])
        self.assertTrue(policy(bid)['active'])
        for rid in ['second','third']:
            self.assertEqual(run(bid,rid)[1]['exit_code'],0)
        self.assertEqual(run(bid,'over-budget')[0],403)
        self.assertEqual(policy(bid)['remaining'],0)

    def check_grant(self, req, proc, aid, bid):
        def health(pid):
            return req('GET', '/health?project_id=' + pid)[1]

        def approve(answer):
            proc.stdin.write(answer + '\n')
            proc.stdin.flush()

        before = health(aid)
        self.assertEqual(before['environment'], 'custom')
        self.assertRegex(before['instance_id'], r'^[a-f0-9]{32}$')
        previous = before['turbo']['grant_id']
        request = dict(project_id=aid, instance_id=before['instance_id'], grant_id=previous)
        self.assertEqual(req('POST', '/turbo/grant', request, 'invalid')[0], 403)
        for change in [dict(write_paths=['README.md']), dict(max_steps=50), dict(project_id=None)]:
            self.assertEqual(req('POST', '/turbo/grant', {**request, **change})[0], 400)
        for change in [dict(instance_id='old'), dict(grant_id=None), dict(project_id=bid)]:
            self.assertEqual(req('POST', '/turbo/grant', {**request, **change})[0], 409)
        approve('n')
        self.assertEqual(req('POST', '/turbo/grant', request), (403, {'error':'Local approval denied'}))
        self.assertEqual(health(aid)['turbo']['grant_id'], previous)

        def run(rid, argv, **extra):
            return req('POST', '/execute', dict(project_id=aid, type='webagent.command',
                       id=rid, automatic=True, argv=argv, **extra))

        read = ['bridge', 'read', 'README.md']
        self.assertEqual(run('old', read, grant_id=previous)[0], 200)
        approve('y')
        status, result = req('POST', '/turbo/grant', request)
        self.assertEqual(status, 200)
        self.assertEqual(result['instance_id'], before['instance_id'])
        self.assertEqual(result['project_id'], aid)
        grant = result['turbo']
        current = grant['grant_id']
        self.assertNotEqual(previous, current)
        self.assertTrue(grant['readme_only'])
        self.assertEqual((grant['used'], grant['remaining'], grant['max_steps']), (0, 20, 20))
        self.assertTrue(0 < grant['expires_in'] <= 1800)
        self.assertEqual(req('POST', '/turbo/grant', request)[0], 409)
        self.assertEqual(req('POST', '/turbo/stop', dict(project_id=aid, grant_id=previous))[0], 409)
        self.assertEqual(run('stale', read, grant_id=previous)[0], 409)
        self.assertEqual(run('missing', read)[0], 409)
        self.assertEqual(run('old', read, grant_id=current)[0], 409)
        for argv in [['pwd'], ['bridge','list'], ['bridge','read','other.txt'],
                     ['bridge','create','README.md','text']]:
            self.assertEqual(run('blocked', argv, grant_id=current)[0], 403)
        self.assertEqual(health(aid)['turbo']['used'], 0)
        self.assertIn('A content', run('new', read, grant_id=current)[1]['stdout'])
        self.assertEqual(run('info', ['bridge','info'], grant_id=current)[0], 200)
        self.assertEqual(req('POST', '/turbo/stop', dict(project_id=aid, grant_id=current))[0], 200)
        self.assertEqual(run('stopped', read, grant_id=current)[0], 403)
        self.assertEqual(health(bid)['turbo']['remaining'], 3)
        approve('y')
        request['grant_id'] = current
        self.assertEqual(req('POST', '/turbo/grant', request)[1]['turbo']['remaining'], 20)
