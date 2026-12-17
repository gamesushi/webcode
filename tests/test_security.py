import os
import tempfile
import unittest
from pathlib import Path
from operations import read_file
from security import SecurityError


class SecurityTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'project'
        self.root.mkdir()

    def test_hardlink(self):
        outside = self.root.parent / 'outside.txt'
        outside.write_text('dummy', encoding='utf-8')
        os.link(outside, self.root / 'linked.txt')
        with self.assertRaises(SecurityError):
            read_file(self.root, 'linked.txt')

    def test_fifo(self):
        os.mkfifo(self.root / 'pipe.txt')
        with self.assertRaises(SecurityError):
            read_file(self.root, 'pipe.txt')

    def test_directory_symlink(self):
        outside = self.root.parent / 'external'
        outside.mkdir()
        (outside / 'data.txt').write_text('dummy', encoding='utf-8')
        (self.root / 'linked').symlink_to(outside, target_is_directory=True)
        with self.assertRaises(SecurityError):
            read_file(self.root, 'linked/data.txt')

    def test_normal_nested_file(self):
        folder = self.root / 'src'
        folder.mkdir()
        (folder / 'main.py').write_text('print(1)', encoding='utf-8')
        self.assertEqual(read_file(self.root, 'src/main.py')['content'], 'print(1)')
