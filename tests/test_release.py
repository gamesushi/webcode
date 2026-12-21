from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from tools.release import export, findings, read_sources, safe_name


class ReleaseTests(unittest.TestCase):
    def test_rejects_local_paths_and_credentials(self):
        for path in ['../file', '/root', '.git/config', 'tmp/.webcode/db', '.env.local',
                     'projects.json', 'grants-A.json', 'logs/file', 'file.pem', 'data.zip']:
            self.assertFalse(safe_name(path), path)
        for sample in ['Bearer ' + 'x'*32, 'ghp_' + 'a'*35, '/Users/' + 'example',
                       'person' + '@private.test', 'p_' + 'a'*32,
                       'https://chatgpt.com/c/' + 'a'*32, '-----BEGIN ' + 'PRIVATE KEY-----']:
            self.assertTrue(findings(sample.encode()))
        self.assertFalse(findings(b'git' + b'@github.com:owner/repo.git'))

    def test_refuses_links_and_does_not_log_private_values(self):
        with TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            (root / 'private').write_text('Bearer ' + 'x'*32)
            (root / 'README.md').symlink_to(root / 'private')
            with self.assertRaises(ValueError):
                read_sources(root, ['README.md'])
            with self.assertRaises(ValueError) as caught:
                read_sources(root, ['private'])
            self.assertNotIn('x'*32, str(caught.exception))

    def test_archive_is_reproducible_and_never_overwrites(self):
        with TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            a, b = root/'a.zip', root/'b.zip'
            (root / 'README.md').write_text('test')
            (root / 'outside').write_text('ignore me')
            files = read_sources(root, ['README.md'])
            export(files, a)
            export(files, b)
            with self.assertRaises(FileExistsError):
                export(files, a)
            self.assertEqual(a.read_bytes(), b.read_bytes())
            with ZipFile(a) as archive:
                self.assertEqual(archive.namelist(), ['webcode/README.md'])
