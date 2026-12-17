import tempfile
import unittest
from pathlib import Path
from editor import create_file, replace_file, patch_file, digest, ConflictError, MAX_WRITE_BYTES
from security import SecurityError


class EditorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.path = self.root / 'main.py'
        self.original = b'print(1)'
        self.path.write_bytes(self.original)
        self.sha = digest(self.original)

    def test_create(self):
        result = create_file(self.root, 'new.py', 'print(2)')
        self.assertTrue(result['created'])
        self.assertEqual((self.root / 'new.py').read_text(), 'print(2)')

    def test_no_overwrite(self):
        with self.assertRaises(FileExistsError):
            create_file(self.root, 'main.py', 'other')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_replace_and_backup(self):
        result = replace_file(self.root, 'main.py', self.sha, 'print(2)')
        self.assertEqual(self.path.read_text(), 'print(2)')
        backup = self.root / 'backups' / (result['backup_id'] + '.bak')
        self.assertEqual(backup.read_bytes(), self.original)

    def test_conflict(self):
        with self.assertRaises(ConflictError):
            replace_file(self.root, 'main.py', '0' * 64, 'other')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_patch(self):
        patch_file(self.root, 'main.py', self.sha, '1', '3')
        self.assertEqual(self.path.read_text(), 'print(3)')

    def test_patch_missing(self):
        with self.assertRaises(ConflictError):
            patch_file(self.root, 'main.py', self.sha, 'missing', '3')

    def test_patch_ambiguous(self):
        self.path.write_text('abc abc')
        with self.assertRaises(ConflictError):
            patch_file(self.root, 'main.py', digest(b'abc abc'), 'abc', 'xyz')

    def test_traversal(self):
        with self.assertRaises(SecurityError):
            create_file(self.root, '../outside.py', 'x')

    def test_sensitive(self):
        with self.assertRaises(SecurityError):
            create_file(self.root, '.env', 'dummy')

    def test_symlink(self):
        (self.root / 'link.py').symlink_to(self.path)
        with self.assertRaises(OSError):
            replace_file(self.root, 'link.py', self.sha, 'other')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_size_limit(self):
        with self.assertRaises(ValueError):
            create_file(self.root, 'large.py', 'x' * (MAX_WRITE_BYTES + 1))

    def test_no_change(self):
        result = replace_file(self.root, 'main.py', self.sha, 'print(1)')
        self.assertFalse(result['changed'])
        self.assertFalse((self.root / 'backups').exists())
