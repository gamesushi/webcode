"""Local, explicitly approved project registry. No project path comes from AI commands."""
import json
import os
import secrets
import stat
import tempfile
import uuid
from pathlib import Path


class ProjectError(ValueError):
    pass


class ProjectRegistry:
    def __init__(self, config=None):
        self.config = Path(config).expanduser() if config else Path.home() / '.webcode' / 'projects.json'
        self.projects = {}
        self._load()

    def _load(self):
        if self.config.is_symlink():
            raise ProjectError('Project registry must not be a symlink')
        if not self.config.exists():
            return
        if not self.config.is_file():
            raise ProjectError('Invalid registry file')
        if self.config.stat().st_mode & (stat.S_IWGRP | stat.S_IWOTH):
            raise ProjectError('Registry file is writable by other users')
        data = json.loads(self.config.read_text('utf-8'))
        if data.get('version') != 1 or not isinstance(data.get('projects'), list):
            raise ProjectError('Unsupported project registry')
        for item in data['projects']:
            if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not item['id'].startswith('p_'):
                raise ProjectError('Invalid registered project')
            if not isinstance(item.get('name'), str) or not item['name'].strip() or len(item['name']) > 100:
                raise ProjectError('Invalid registered project name')
            path = item.get('root')
            if not isinstance(path, str) or not Path(path).is_absolute():
                raise ProjectError('Invalid registered project path')
            if item['id'] in self.projects or any(p['root'] == path for p in self.projects.values()):
                raise ProjectError('Duplicate registered project')
            self.projects[item['id']] = dict(id=item['id'], name=item['name'], root=path)

    def _save(self):
        parent = self.config.parent
        parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if parent.is_symlink():
            raise ProjectError('Registry directory must not be a symlink')
        if self.config.is_symlink():
            raise ProjectError('Project registry must not be a symlink')
        payload = json.dumps({'version': 1, 'projects': list(self.projects.values())}, ensure_ascii=False, indent=2) + '\n'
        descriptor, temporary = tempfile.mkstemp(prefix='.projects-', suffix='.tmp', dir=parent)
        try:
            os.fchmod(descriptor, 0o600)
            with os.fdopen(descriptor, 'w', encoding='utf-8') as file:
                file.write(payload)
                file.flush()
                os.fsync(file.fileno())
            os.replace(temporary, self.config)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)

    def list(self):
        return [dict(p) for p in self.projects.values()]

    def register(self, name, root):
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100 or '\0' in name:
            raise ProjectError('Invalid project name')
        if not isinstance(root, str) or not root.startswith('/') or '\0' in root:
            raise ProjectError('Project root must be an absolute path')
        path = Path(root).expanduser().resolve(strict=True)
        if not path.is_dir():
            raise ProjectError('Project root must be a directory')
        path_string = str(path)
        for p in self.projects.values():
            if p['root'] == path_string:
                return dict(p)
        pid = 'p_' + uuid.uuid4().hex
        entry = dict(id=pid, name=name.strip(), root=path_string)
        self.projects[pid] = entry
        try:
            self._save()
        except Exception:
            self.projects.pop(pid, None)
            raise
        return dict(entry)

    def resolve(self, pid):
        if not isinstance(pid, str) or pid not in self.projects:
            raise ProjectError('Unknown or unbound project')
        entry = self.projects[pid]
        path = Path(entry['root'])
        if not path.is_dir() or str(path.resolve(strict=True)) != entry['root']:
            raise ProjectError('Project root missing or replaced')
        return path

    def remove(self, pid):
        self.resolve(pid)
        entry = self.projects.pop(pid)
        try:
            self._save()
        except Exception:
            self.projects[pid] = entry
            raise
        return entry

    def rename(self, pid, name):
        self.resolve(pid)
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100 or '\0' in name:
            raise ProjectError('Invalid project name')
        old = self.projects[pid]['name']
        self.projects[pid]['name'] = name.strip()
        try:
            self._save()
        except Exception:
            self.projects[pid]['name'] = old
            raise
        return dict(self.projects[pid])
