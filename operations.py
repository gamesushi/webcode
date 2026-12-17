from pathlib import Path
import os
import hashlib
from security import blocked_name, resolve_project_path, validate_text_file, SecurityError, open_project_file

MAX_READ_BYTES = 48000
MAX_ENTRIES = 500
MAX_DEPTH = 6


def project_info(root):
    root = Path(root).resolve(strict=True)
    return {'name': root.name, 'path': str(root), 'git_present': (root / '.git').exists(), 'operations': ['project.info', 'files.list', 'files.read']}


def list_files(root, relative='.', depth=3):
    if type(depth) is not int or not 1 <= depth <= MAX_DEPTH:
        raise ValueError('Invalid depth')
    root = Path(root).resolve(strict=True)
    start = resolve_project_path(root, relative)
    if not start.is_dir():
        raise ValueError('Not a directory')
    entries = []
    truncated = False
    def walk(directory, level):
        nonlocal truncated
        with os.scandir(directory) as children:
            for child in children:
                if blocked_name(child.name) or child.is_symlink():
                    continue
                if len(entries) >= MAX_ENTRIES:
                    truncated = True
                    return
                path = Path(child.path)
                if child.is_dir(follow_symlinks=False):
                    entries.append({'path': path.relative_to(root).as_posix(), 'type': 'directory'})
                    if level < depth:
                        walk(path, level + 1)
                elif child.is_file(follow_symlinks=False):
                    entries.append({'path': path.relative_to(root).as_posix(), 'type': 'file', 'size': child.stat(follow_symlinks=False).st_size})
    walk(start, 1)
    entries.sort(key=lambda item: item['path'])
    return {'entries': entries, 'truncated': truncated, 'depth': depth}


def read_file(root, relative):
    with open_project_file(root, relative) as stream:
        data = stream.read(MAX_READ_BYTES + 1)
    if len(data) > MAX_READ_BYTES:
        raise ValueError('File exceeds read limit')
    if bytes([0]) in data:
        raise SecurityError('Binary file blocked')
    content = data.decode('utf-8')
    return {'path': relative, 'content': content, 'size': len(data), 'sha256': hashlib.sha256(data).hexdigest()}


def dispatch(root, operation, params):
    if not isinstance(params, dict):
        raise ValueError('Invalid parameters')
    if operation == 'project.info' and not params:
        return project_info(root)
    if operation == 'files.list' and set(params) <= {'path', 'depth'}:
        return list_files(root, params.get('path', '.'), params.get('depth', 3))
    if operation == 'files.read' and set(params) == {'path'}:
        return read_file(root, params['path'])
    raise ValueError('Unknown operation or invalid parameters')
