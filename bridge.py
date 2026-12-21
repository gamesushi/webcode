
import argparse
import json
import secrets
import subprocess
import re
import time
import hmac

from operations import dispatch
from turbo import TurboPolicy
from editor import create_file, replace_file, patch_file
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, parse_qs
from project_registry import ProjectRegistry, ProjectError

VERSION = "0.4.2.0"

parser = argparse.ArgumentParser()
parser.add_argument("--project", help="Initial authorized project; optional when registry exists")
parser.add_argument("--registry", help="Project registry JSON (default ~/.webcode/projects.json)")
parser.add_argument("--turbo-config", help="Explicit per-project Turbo grants JSON")
parser.add_argument("--port", type=int, default=8765)
parser.add_argument(
    "--mode",
    choices=["strict", "standard", "turbo"],
    default="standard"
)
parser.add_argument('--turbo-read', action='append', default=[])
parser.add_argument('--turbo-write', action='append', default=[])
parser.add_argument('--turbo-steps', type=int, default=20)
parser.add_argument('--turbo-ttl', type=int, default=1800)
args = parser.parse_args()

registry = ProjectRegistry(args.registry)
registry_path = registry.config.resolve()
environment = 'production' if registry_path == Path('~/.webcode/projects.json').expanduser().resolve() else 'custom'
instance_id = secrets.token_hex(16)
initial = None
if args.project:
    root = Path(args.project).expanduser().resolve(strict=True)
    if not root.is_dir():
        parser.error("Project must be a directory")
    # --project is explicit local CLI authorization, not an AI request.
    initial = registry.register(root.name, str(root))
elif not registry.projects:
    parser.error('No projects registered; specify --project to authorize the first project')
else:
    initial = registry.list()[0]

root = registry.resolve(initial['id'])
token = secrets.token_urlsafe(32)
cache = {}
turbos = {}
if args.mode == 'turbo':
    turbos[initial['id']] = TurboPolicy(read_paths=args.turbo_read, write_paths=args.turbo_write, max_steps=args.turbo_steps, ttl=args.turbo_ttl)
    if args.turbo_config:
        config = json.loads(Path(args.turbo_config).expanduser().read_text('utf-8'))
        if not isinstance(config, dict):
            parser.error('Invalid Turbo configuration')
        for pid, grant in config.items():
            registry.resolve(pid)
            if not isinstance(grant, dict):
                parser.error('Invalid Turbo grant')
            if pid in turbos:
                parser.error('Initial project Turbo policy may only use CLI flags')
            turbos[pid] = TurboPolicy(read_paths=grant.get('read_paths', []), write_paths=grant.get('write_paths', []), max_steps=grant.get('max_steps', 20), ttl=grant.get('ttl', 1800))


def select_project(pid):
    if pid is None and len(registry.projects) == 1:
        pid = next(iter(registry.projects))
    if pid is None:
        raise ProjectError('Select and bind a project before execution')
    return pid, registry.resolve(pid)


def local_approval(action, detail):
    print(f'\n[LOCAL PROJECT AUTHORIZATION] {action}: {detail}', flush=True)
    try:
        return input('Approve project change on this computer? [y/N] ').strip().lower() == 'y'
    except EOFError:
        return False


def safe_command(argv):
    # Only exact, narrowly scoped read-only commands
    if argv == ["pwd"]:
        return ["/bin/pwd"]

    if argv == ["ls"] or argv == ["ls", "-la"]:
        return ["/bin/ls", *argv[1:]]

    return None


def internal_command(project_root, argv):
    if argv == ['bridge', 'info']:
        return dispatch(project_root, 'project.info', {})
    if argv == ['bridge', 'list']:
        return dispatch(project_root, 'files.list', {})
    if len(argv) == 3 and argv[:2] == ['bridge', 'list']:
        return dispatch(project_root, 'files.list', {'path': argv[2]})
    if len(argv) == 3 and argv[:2] == ['bridge', 'read']:
        return dispatch(project_root, 'files.read', {'path': argv[2]})
    if len(argv) == 4 and argv[:2] == ['bridge', 'create']:
        return create_file(project_root, argv[2], argv[3])
    if len(argv) == 5 and argv[:2] == ['bridge', 'replace']:
        return replace_file(project_root, argv[2], argv[3], argv[4])
    if len(argv) == 6 and argv[:2] == ['bridge', 'patch']:
        return patch_file(project_root, argv[2], argv[3], argv[4], argv[5])
    raise ValueError('Unknown bridge command or invalid arguments')


class Handler(BaseHTTPRequestHandler):

    def reply(self, status, data):
        body = json.dumps(
            data, ensure_ascii=False
        ).encode("utf-8")

        self.send_response(status)
        self.send_header(
            "Content-Type",
            "application/json; charset=utf-8"
        )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()

        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            print("Browser disconnected", flush=True)

    def authorized(self):
        return hmac.compare_digest(
            self.headers.get("Authorization", ""),
            "Bearer " + token
        )

    def read_body(self):
        try:
            n = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            raise ValueError('Invalid request size')
        if not 0 < n <= 65536:
            raise ValueError('Invalid request size')
        data = json.loads(self.rfile.read(n))
        if not isinstance(data, dict):
            raise ValueError('Expected object')
        return data

    def do_GET(self):
        if not self.authorized():
            return self.reply(403, {'error': 'Unauthorized'})
        url = urlsplit(self.path)
        if url.path == '/projects' and not url.query:
            return self.reply(200, {'version': 1, 'projects': registry.list()})
        if url.path == '/health':
            try:
                query = parse_qs(url.query, keep_blank_values=True)
                if set(query) - {'project_id'} or len(query.get('project_id', [])) > 1:
                    raise ValueError('Invalid health query')
                pid, project_root = select_project(query.get('project_id', [None])[0])
                policy = turbos.get(pid)
                return self.reply(200, {
                    'version': VERSION, 'project_id': pid,
                    'environment': environment, 'instance_id': instance_id,
                    'project': str(project_root), 'mode': args.mode,
                    'status': 'ready',
                    'turbo': policy.status() if policy else None
                })
            except (ValueError, OSError) as e:
                return self.reply(400, {'error': str(e)})
        return self.reply(404, {'error': 'Not found'})

    def do_POST(self):
        if not self.authorized():
            return self.reply(403, {'error': 'Unauthorized'})
        try:
            data = self.read_body()
            if self.path.startswith('/projects/'):
                if self.path not in ('/projects/add', '/projects/remove', '/projects/rename'):
                    return self.reply(404, {'error': 'Not found'})
                if self.path == '/projects/add':
                    name, path = data.get('name'), data.get('root')
                    if not isinstance(name, str) or not isinstance(path, str) or not path.startswith('/'):
                        raise ValueError('Invalid project')
                    resolved = Path(path).resolve(strict=True)
                    if not resolved.is_dir():
                        raise ValueError('Project is not a directory')
                    existing = next((p for p in registry.list() if p['root'] == str(resolved)), None)
                    if existing:
                        return self.reply(200, {'project': existing, 'existing': True})
                    if not local_approval('ADD', f'{name} => {resolved}'):
                        return self.reply(403, {'error': 'Local approval denied'})
                    return self.reply(200, {'project': registry.register(name, str(resolved))})
                pid = data.get('project_id')
                registry.resolve(pid)
                if self.path == '/projects/remove':
                    if not local_approval('REMOVE', str(registry.projects[pid])):
                        return self.reply(403, {'error': 'Local approval denied'})
                    turbos.pop(pid, None)
                    return self.reply(200, {'project': registry.remove(pid)})
                new_name = data.get('name')
                if not isinstance(new_name, str):
                    raise ValueError('Invalid project name')
                if not local_approval('RENAME', f'{pid} -> {new_name}'):
                    return self.reply(403, {'error': 'Local approval denied'})
                return self.reply(200, {'project': registry.rename(pid, new_name)})

            if self.path == '/turbo/grant':
                if args.mode != 'turbo':
                    return self.reply(409, {'error': 'Bridge must run in turbo mode'})
                if (set(data) != {'project_id', 'instance_id', 'grant_id'} or
                        not isinstance(data['project_id'], str)):
                    raise ValueError('Explicit project and grant context required')
                pid, project_root = select_project(data['project_id'])
                previous = turbos.get(pid)
                if (data['instance_id'] != instance_id or
                        data['grant_id'] != (previous.grant_id if previous else None)):
                    return self.reply(409, {'error': 'Grant context changed'})
                detail = (
                    f'{environment} {str(project_root)!r} ({pid})\n'
                    'Replace the in-memory grant for ALL chats of this project.\n'
                    'Allow only bridge info (includes local path) and bridge read README.md.\n'
                    'No writes or shell. New limit: 20 steps, 30 minutes.'
                )
                if not local_approval('TURBO GRANT', detail):
                    return self.reply(403, {'error': 'Local approval denied'})
                registry.resolve(pid)
                policy = TurboPolicy(read_paths=['README.md'], max_steps=20, ttl=1800,
                                     require_grant_id=True)
                turbos[pid] = policy
                return self.reply(200, {'project_id': pid, 'instance_id': instance_id,
                                        'turbo': policy.status()})
            if self.path == '/turbo/stop':
                pid, _ = select_project(data.get('project_id'))
                policy = turbos.get(pid)
                if policy:
                    if not policy.matches_grant(data):
                        return self.reply(409, {'error': 'Grant context changed'})
                    policy.stop()
                return self.reply(200, {'status': 'stopped', 'project_id': pid})
            if self.path != '/execute':
                return self.reply(404, {'error': 'Not found'})

            pid, project_root = select_project(data.get('project_id'))
            policy = turbos.get(pid)
            rid, argv = data['id'], data['argv']
            if (
                data.get('type') != 'webagent.command'
                or not isinstance(rid, str)
                or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', rid)
                or not isinstance(argv, list)
                or not 1 <= len(argv) <= 64
                or not all(isinstance(x, str) and len(x) <= 16000 and '\0' not in x for x in argv)
                or not argv[0]
            ):
                raise ValueError('Invalid command')
            automatic = data.get('automatic', False)
            if type(automatic) is not bool:
                raise ValueError('Invalid automatic flag')
            if automatic and policy and not policy.matches_grant(data):
                return self.reply(409, {'error': 'Grant context changed'})
            if automatic and (policy is None or not policy.allows(argv)):
                return self.reply(403, {'id': rid, 'error': 'approval_required', 'turbo': policy.status() if policy else None})

            cache_key = (pid, rid)
            grant_id = policy.grant_id if automatic else None
            if cache_key in cache:
                previous_argv, previous_grant, result = cache[cache_key]
                if previous_grant != grant_id:
                    return self.reply(409, {'error': 'ID belongs to a different authorization'})
                if previous_argv != argv:
                    return self.reply(409, {'error': 'ID reused for different command'})
                return self.reply(200, {**result, 'cached': True})

            print('\nProject:', project_root, flush=True)
            print('Request:', rid, flush=True)
            print('Command:', repr(argv), flush=True)
            safe = safe_command(argv)
            if automatic:
                if not policy.consume(argv):
                    return self.reply(403, {'id': rid, 'error': 'approval_required'})
            elif args.mode == 'strict' or safe is None:
                try:
                    approved = input('Execute this command? [y/N] ').strip().lower() == 'y'
                except EOFError:
                    approved = False
                if not approved:
                    result = {'id': rid, 'error': 'Denied locally', 'project_id': pid}
                    cache[cache_key] = (argv, grant_id, result)
                    return self.reply(200, result)
            start = time.monotonic()
            if argv[0] == 'bridge':
                try:
                    value = internal_command(project_root, argv)
                    output = {'id': rid, 'project_id': pid, 'exit_code': 0, 'stdout': json.dumps(value, ensure_ascii=False), 'stderr': '', 'truncated': False}
                except (ValueError, OSError) as e:
                    output = {'id': rid, 'project_id': pid, 'exit_code': 1, 'stdout': '', 'stderr': str(e), 'truncated': False}
                output['elapsed_ms'] = round((time.monotonic() - start) * 1000)
                cache[cache_key] = (argv, grant_id, output)
                return self.reply(200, output)
            try:
                result = subprocess.run(safe if safe is not None else argv, cwd=project_root, stdin=subprocess.DEVNULL, capture_output=True, timeout=60, check=False, shell=False)
                output = {
                    'id': rid, 'project_id': pid, 'exit_code': result.returncode,
                    'stdout': result.stdout[:24000].decode(errors='replace'),
                    'stderr': result.stderr[:24000].decode(errors='replace'),
                    'truncated': len(result.stdout) > 24000 or len(result.stderr) > 24000
                }
            except subprocess.TimeoutExpired:
                output = {'id': rid, 'project_id': pid, 'error': 'Command timed out'}
            except OSError as e:
                output = {'id': rid, 'project_id': pid, 'error': str(e)}
            output['elapsed_ms'] = round((time.monotonic() - start) * 1000)
            cache[cache_key] = (argv, grant_id, output)
            print('Finished:', rid, flush=True)
            return self.reply(200, output)
        except (ValueError, KeyError, TypeError, OSError) as e:
            return self.reply(400, {'error': str(e)})


print(
    f"WebAgent Bridge v{VERSION}\n"
    f"Initial project: {root}\n"
    f"Registered projects: {len(registry.projects)}\n"
    f"Mode: {args.mode}\n"
    f"Environment: {environment}\n"
    f"Registry: {registry_path}\n"
    f"URL: http://127.0.0.1:{args.port}\n"
    f"Session token: {token}\n"
    "Keep this terminal open. Ctrl+C to stop.",
    flush=True
)

HTTPServer(
    ("127.0.0.1", args.port),
    Handler
).serve_forever()
