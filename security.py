import os
import stat
from contextlib import contextmanager
from pathlib import Path

BLOCKED_NAMES = {'.git', '.ssh', '.aws', '.gnupg', '.venv', 'venv', 'node_modules', '__pycache__', 'backups', 'logs', '.pytest_cache', '.DS_Store', '.npmrc', '.netrc', '.pypirc', 'config.local.json', 'credentials.json', 'secrets.json'}
BLOCKED_SUFFIXES = {'.pem', '.key', '.p12', '.pfx', '.token', '.bak', '.log', '.kdbx', '.jks'}
TEXT_SUFFIXES = {'.py', '.js', '.ts', '.jsx', '.tsx', '.md', '.txt', '.html', '.css', '.scss', '.json', '.yaml', '.yml', '.toml', '.xml', '.csv', '.gd', '.gdshader', '.tscn', '.tres', '.rs', '.go', '.java', '.kt', '.swift', '.c', '.cpp', '.h', '.hpp', '.sql', '.sh'}
TEXT_NAMES = {'README', 'LICENSE', 'Makefile', 'Dockerfile', '.gitignore', '.editorconfig'}

class SecurityError(ValueError):
    pass


def blocked_name(name):
    name = name.lower()
    return (name in {x.lower() for x in BLOCKED_NAMES} or name.startswith('.') and name not in {'.gitignore', '.editorconfig'} or Path(name).suffix in BLOCKED_SUFFIXES or any(word in name for word in ('credential', 'secret', 'password', 'private_key', 'private-key', 'id_rsa', 'id_ed25519', 'token', 'apikey', 'api_key', 'api-key')))


def resolve_project_path(root, relative):
    root = Path(root).resolve(strict=True)
    if not isinstance(relative, str) or not relative or len(relative) > 4096 or chr(0) in relative:
        raise SecurityError('Invalid path')
    if relative == '.':
        return root
    parts = relative.split('/')
    if relative.startswith('/') or any(p in ('', '.', '..') or blocked_name(p) for p in parts) or chr(92) in relative:
        raise SecurityError('Blocked path')
    current = root
    for part in parts:
        current = current / part
        if current.is_symlink():
            raise SecurityError('Symbolic links are not allowed')
    resolved = current.resolve(strict=True)
    try:
        resolved.relative_to(root)
    except ValueError:
        raise SecurityError('Path escapes project')
    return resolved


def validate_text_file(path):
    path = Path(path)
    if not path.is_file():
        raise SecurityError('Not a regular file')
    if blocked_name(path.name):
        raise SecurityError('Sensitive file blocked')
    if path.suffix.lower() not in TEXT_SUFFIXES and path.name not in TEXT_NAMES:
        raise SecurityError('Unsupported file type')
    return path


@contextmanager
def open_project_file(root, relative):
    path = validate_text_file(resolve_project_path(root, relative))
    if not hasattr(os, 'O_NOFOLLOW') or not hasattr(os, 'O_DIRECTORY') or os.open not in os.supports_dir_fd:
        raise SecurityError('Secure file opening is unavailable on this platform')
    parts = relative.split('/')
    directory_flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    file_flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    directory_fd = os.open(root, directory_flags)
    file_fd = None
    try:
        for part in parts[:-1]:
            next_fd = os.open(part, directory_flags, dir_fd=directory_fd)
            os.close(directory_fd)
            directory_fd = next_fd
        file_fd = os.open(parts[-1], file_flags, dir_fd=directory_fd)
        info = os.fstat(file_fd)
        if not stat.S_ISREG(info.st_mode):
            raise SecurityError('Not a regular file')
        if info.st_nlink != 1:
            raise SecurityError('Hard-linked files are blocked')
        with os.fdopen(file_fd, 'rb') as stream:
            file_fd = None
            yield stream
    finally:
        if file_fd is not None:
            os.close(file_fd)
        os.close(directory_fd)
