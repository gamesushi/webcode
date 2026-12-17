import hashlib
import os
import re
import stat
import uuid
from pathlib import Path
from contextlib import contextmanager
from security import blocked_name, TEXT_SUFFIXES, TEXT_NAMES, SecurityError

MAX_WRITE_BYTES = 48000


class ConflictError(ValueError):
    pass


def encode_content(content):
    if not isinstance(content, str) or chr(0) in content:
        raise ValueError('Invalid text content')
    data = content.encode('utf-8')
    if len(data) > MAX_WRITE_BYTES:
        raise ValueError('Content exceeds write limit')
    return data


def digest(data):
    return hashlib.sha256(data).hexdigest()


@contextmanager
def target_directory(root, relative):
    if not isinstance(relative, str) or not relative or len(relative) > 4096 or chr(0) in relative or chr(92) in relative:
        raise SecurityError('Invalid path')
    parts = relative.split('/')
    if any(p in ('', '.', '..') or blocked_name(p) for p in parts):
        raise SecurityError('Blocked path')
    name = parts[-1]
    if Path(name).suffix.lower() not in TEXT_SUFFIXES and name not in TEXT_NAMES:
        raise SecurityError('Unsupported file type')
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    fd = os.open(root, flags)
    try:
        for part in parts[:-1]:
            next_fd = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = next_fd
        yield fd, name
    finally:
        os.close(fd)


def read_existing(fd, name):
    file_fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
    with os.fdopen(file_fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise SecurityError('Unsafe target file')
        data = stream.read(MAX_WRITE_BYTES + 1)
    if len(data) > MAX_WRITE_BYTES or bytes([0]) in data:
        raise SecurityError('Unsupported target content')
    data.decode('utf-8')
    return data, info


def write_exclusive(fd, name, data, mode=0o600):
    file_fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode, dir_fd=fd)
    with os.fdopen(file_fd, 'wb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def backup_original(root, data):
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    root_fd = os.open(root, flags)
    try:
        try:
            os.mkdir('backups', mode=0o700, dir_fd=root_fd)
        except FileExistsError:
            pass
        backup_fd = os.open('backups', flags, dir_fd=root_fd)
        try:
            info = os.fstat(backup_fd)
            if info.st_uid != os.getuid() or info.st_mode & 0o077:
                raise SecurityError('Backup directory permissions are unsafe')
            backup_id = uuid.uuid4().hex
            write_exclusive(backup_fd, backup_id + '.bak', data)
            return backup_id
        finally:
            os.close(backup_fd)
    finally:
        os.close(root_fd)


def create_file(root, relative, content):
    data = encode_content(content)
    with target_directory(root, relative) as (fd, name):
        write_exclusive(fd, name, data, 0o644)
    return {'path': relative, 'sha256': digest(data), 'size': len(data), 'created': True}


def replace_file(root, relative, expected_sha256, content):
    if not isinstance(expected_sha256, str) or not re.fullmatch('[a-f0-9]{64}', expected_sha256):
        raise ValueError('Invalid expected SHA-256')
    data = encode_content(content)
    with target_directory(root, relative) as (fd, name):
        original, info = read_existing(fd, name)
        if digest(original) != expected_sha256:
            raise ConflictError('File content changed; read it again')
        if original == data:
            return {'path': relative, 'sha256': expected_sha256, 'changed': False}
        backup_id = backup_original(root, original)
        temp = '.bridge-' + uuid.uuid4().hex + '.tmp'
        try:
            write_exclusive(fd, temp, data, stat.S_IMODE(info.st_mode) & 0o777)
            current, current_info = read_existing(fd, name)
            if current != original or (current_info.st_dev, current_info.st_ino) != (info.st_dev, info.st_ino):
                raise ConflictError('Target changed during edit')
            os.replace(temp, name, src_dir_fd=fd, dst_dir_fd=fd)
        finally:
            try:
                os.unlink(temp, dir_fd=fd)
            except FileNotFoundError:
                pass
    return {'path': relative, 'sha256': digest(data), 'previous_sha256': expected_sha256, 'backup_id': backup_id, 'size': len(data), 'changed': True}


def patch_file(root, relative, expected_sha256, old_text, new_text):
    if not isinstance(old_text, str) or not old_text or not isinstance(new_text, str):
        raise ValueError('Invalid patch content')
    with target_directory(root, relative) as (fd, name):
        original, _ = read_existing(fd, name)
    if digest(original) != expected_sha256:
        raise ConflictError('File content changed; read it again')
    text = original.decode('utf-8')
    if text.count(old_text) != 1:
        raise ConflictError('Patch must match exactly one location')
    return replace_file(root, relative, expected_sha256, text.replace(old_text, new_text, 1))
