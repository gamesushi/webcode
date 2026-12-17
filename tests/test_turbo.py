import unittest
from turbo import TurboPolicy


class TurboTests(unittest.TestCase):
    def setUp(self):
        self.now = 100
        self.policy = TurboPolicy(read_paths=['README.md', 'bridge_editor_test.txt'], write_paths=['bridge_editor_test.txt'], max_steps=2, ttl=60, clock=lambda: self.now)

    def test_info(self):
        self.assertTrue(self.policy.allows(['bridge', 'info']))

    def test_read_scope(self):
        self.assertTrue(self.policy.allows(['bridge', 'read', 'README.md']))
        self.assertFalse(self.policy.allows(['bridge', 'read', 'bridge.py']))

    def test_write_scope(self):
        self.assertTrue(self.policy.allows(['bridge', 'create', 'bridge_editor_test.txt', 'test']))
        self.assertFalse(self.policy.allows(['bridge', 'replace', 'bridge.py', 'hash', 'test']))

    def test_arbitrary_commands(self):
        for argv in [['python3', '-c', 'print(1)'], ['bash'], ['git', 'push'], ['rm', 'test.txt']]:
            self.assertFalse(self.policy.allows(argv))

    def test_step_limit(self):
        self.assertTrue(self.policy.consume(['bridge', 'info']))
        self.assertTrue(self.policy.consume(['bridge', 'info']))
        self.assertFalse(self.policy.consume(['bridge', 'info']))

    def test_expiration(self):
        self.now += 61
        self.assertFalse(self.policy.available())

    def test_stop(self):
        self.policy.stop()
        self.assertFalse(self.policy.allows(['bridge', 'info']))

    def test_invalid_paths(self):
        for path in ['../test.py', '/tmp/test.py', '.env', 'backups/test.txt']:
            with self.assertRaises(ValueError):
                TurboPolicy(write_paths=[path])

    def test_invalid_arguments(self):
        self.assertFalse(self.policy.allows(['bridge', 'read', 'README.md', 'extra']))

    def test_denied_does_not_consume(self):
        self.assertFalse(self.policy.consume(['bash']))
        self.assertEqual(self.policy.used, 0)
