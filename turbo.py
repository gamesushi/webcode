import secrets
import time
from security import blocked_name


class TurboPolicy:
    def __init__(self, read_paths=(), write_paths=(), max_steps=20, ttl=1800, clock=time.monotonic, *, require_grant_id=False):
        if type(max_steps) is not int or not 1 <= max_steps <= 50:
            raise ValueError('Invalid step limit')
        if not 1 <= ttl <= 3600:
            raise ValueError('Invalid session duration')
        self.read_paths = frozenset(self.validate_path(p) for p in read_paths)
        self.write_paths = frozenset(self.validate_path(p) for p in write_paths)
        self.clock = clock
        self.deadline = clock() + ttl
        self.max_steps = max_steps
        self.used = 0
        self.active = True
        self.grant_id = secrets.token_hex(16)
        self.require_grant_id = require_grant_id

    def matches_grant(self, data):
        # Older clients may use startup grants, never a replacement issued mid-run.
        if 'grant_id' not in data:
            return not self.require_grant_id
        return data['grant_id'] == self.grant_id

    @staticmethod
    def validate_path(path):
        if not isinstance(path, str) or not path or chr(0) in path or chr(92) in path:
            raise ValueError('Invalid authorization path')
        if any(p in ('', '.', '..') or blocked_name(p) for p in path.split('/')):
            raise ValueError('Blocked authorization path')
        return path

    def available(self):
        return self.active and self.clock() < self.deadline and self.used < self.max_steps

    def stop(self):
        self.active = False

    def allows(self, argv):
        if not self.available():
            return False
        if argv == ['bridge', 'info']:
            return True
        if not isinstance(argv, list) or len(argv) < 3 or argv[0] != 'bridge':
            return False
        operation, path = argv[1:3]
        if operation == 'read' and len(argv) == 3:
            return path in self.read_paths
        if operation == 'create' and len(argv) == 4:
            return path in self.write_paths
        if operation == 'replace' and len(argv) == 5:
            return path in self.write_paths
        if operation == 'patch' and len(argv) == 6:
            return path in self.write_paths
        return False

    def consume(self, argv):
        if not self.allows(argv):
            return False
        self.used += 1
        return True

    def status(self):
        return {
            'grant_id': self.grant_id,
            'readme_only': self.read_paths == {'README.md'} and not self.write_paths,
            'active': self.available(), 'used': self.used, 'max_steps': self.max_steps,
            'remaining': max(0, self.max_steps - self.used),
            'expires_in': max(0, int(self.deadline - self.clock()))
        }
