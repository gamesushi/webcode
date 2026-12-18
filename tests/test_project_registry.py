import tempfile
import unittest
from pathlib import Path
from project_registry import ProjectRegistry, ProjectError


class RegistryTests(unittest.TestCase):
    def test_persistence_rename_remove_and_directory_swap(self):
        with tempfile.TemporaryDirectory() as t:
            # Registry roots are canonical, including macOS /var -> /private/var.
            base = Path(t).resolve(strict=True)
            a, b = base/'a', base/'b'
            a.mkdir(); b.mkdir()
            config = base/'settings'/'projects.json'
            r = ProjectRegistry(config)
            entry = r.register('A', str(a))
            self.assertEqual(entry['id'], r.register('A-again', str(a))['id'])
            r.register('B', str(b))
            self.assertEqual(len(ProjectRegistry(config).list()), 2)
            r.rename(entry['id'], 'WebCode')
            self.assertEqual(ProjectRegistry(config).projects[entry['id']]['name'], 'WebCode')
            self.assertEqual(config.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(ProjectError):
                r.resolve('p_'+'0'*32)
            a.rename(base/'a-old')
            a.symlink_to(b, target_is_directory=True)
            with self.assertRaises(ProjectError):
                r.resolve(entry['id'])
            a.unlink()
            (base/'a-old').rename(a)
            self.assertEqual(r.resolve(entry['id']), a)
            r.remove(entry['id'])
            self.assertEqual(len(ProjectRegistry(config).list()), 1)

    def test_invalid_roots_and_symlink_registry(self):
        with tempfile.TemporaryDirectory() as t:
            base=Path(t)
            config=base/'config.json'
            r=ProjectRegistry(config)
            with self.assertRaises(ProjectError):
                r.register('x', '../not-absolute')
            config.write_text('{"version":1,"projects":[]}')
            config.chmod(0o666)
            with self.assertRaises(ProjectError):
                ProjectRegistry(config)
            config.unlink()
            target=base/'target.json'
            target.write_text('{"version":1,"projects":[]}')
            config.symlink_to(target)
            with self.assertRaises(ProjectError):
                ProjectRegistry(config)


if __name__ == '__main__':
    unittest.main()
