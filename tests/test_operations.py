import tempfile
import unittest
from pathlib import Path
from operations import dispatch, read_file, list_files, MAX_READ_BYTES
from security import SecurityError


class OperationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'project'
        self.root.mkdir()
        (self.root / 'main.py').write_text('print(123)', encoding='utf-8')
        (self.root / '.env').write_text('dummy', encoding='utf-8')
        (self.root / 'credentials.json').write_text('{}', encoding='utf-8')
        (self.root / 'assets').mkdir()
        (self.root / 'assets' / 'data.json').write_text('{}', encoding='utf-8')

    def test_project_info(self):
        self.assertEqual(dispatch(self.root, 'project.info', {})['name'], 'project')

    def test_read(self):
        result = read_file(self.root, 'main.py')
        self.assertEqual(result['content'], 'print(123)')
        self.assertEqual(len(result['sha256']), 64)

    def test_nested_read(self):
        self.assertEqual(read_file(self.root, 'assets/data.json')['content'], '{}')

    def test_listing(self):
        names = {x['path'] for x in list_files(self.root)['entries']}
        self.assertIn('main.py', names)
        self.assertIn('assets/data.json', names)
        self.assertNotIn('.env', names)
        self.assertNotIn('credentials.json', names)

    def test_traversal(self):
        with self.assertRaises(SecurityError):
            read_file(self.root, '../outside.txt')

    def test_absolute_path(self):
        with self.assertRaises(SecurityError):
            read_file(self.root, str(self.root / 'main.py'))

    def test_sensitive_files(self):
        for name in ('.env', 'credentials.json'):
            with self.subTest(name=name), self.assertRaises(SecurityError):
                read_file(self.root, name)

    def test_symlink(self):
        outside = self.root.parent / 'outside.txt'
        outside.write_text('dummy', encoding='utf-8')
        (self.root / 'link.txt').symlink_to(outside)
        with self.assertRaises(SecurityError):
            read_file(self.root, 'link.txt')

    def test_large_file(self):
        (self.root / 'large.txt').write_bytes(b'a' * (MAX_READ_BYTES + 1))
        with self.assertRaises(ValueError):
            read_file(self.root, 'large.txt')

    def test_binary(self):
        (self.root / 'binary.txt').write_bytes(bytes([0, 1, 2]))
        with self.assertRaises(SecurityError):
            read_file(self.root, 'binary.txt')

    def test_invalid_depth(self):
        with self.assertRaises(ValueError):
            list_files(self.root, depth=999)

    def test_unknown_operation(self):
        with self.assertRaises(ValueError):
            dispatch(self.root, 'unknown', {})


if __name__ == '__main__':
    unittest.main()
