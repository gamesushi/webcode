"""Review an explicit public source list and export a reproducible zip without Git metadata."""
import argparse
import hashlib
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = 'tools/public-files.txt'
FORBIDDEN = re.compile(
    r'(^|/)(?:\.git|\.webcode|\.env(?:\..*)?|node_modules|logs|backups|\.ssh|\.venv|'
    r'projects\.json|grants[^/]*\.json|config\.local\.json|turbo-config[^/]*\.json|'
    r'id_(?:rsa|ed25519)|credentials(?:\.json)?)(/|$)|'
    r'\.(?:token|key|pem|p12|pfx|jks|log|bak|zip|swp|pyc|sqlite3?|gz)$', re.I)
RULES = {
    'private key': r'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----',
    'access key': r'\b(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[\w]{40,}|sk-[\w-]{24,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|xox[baprs]-[\w-]{20,})',
    'credential': r'''(?i)(?:bearer\s+|session token:\s*|["']?(?:token|password|api[_-]?key|client_secret)["']?\s*[:=]\s*["'])[a-z0-9._/+\-=]{20,}''',
    'authenticated URL': r'https?://[^/\s@"\']+:[^/\s@"\']+@',
    'home directory': r'(?i)(?:/(?:users|home)/|[a-z]:\\+users\\+)[\w.-]+',
    'private conversation': r'https://(?:chatgpt\.com/c/|gemini\.google\.com/(?:u/\d+/)?app/)[\da-f-]{16,}',
    'project identifier': r'\bp_[0-9a-f]{32}\b',
    'personal email': r'(?i)\b(?!git@github\.com:)[\w.+-]+@(?!users\.noreply\.github\.com\b|example\.(?:org|com|net)\b)[a-z0-9.-]+\.[a-z]{2,}\b',
}
CHECKS = {kind: re.compile(pattern) for kind, pattern in RULES.items()}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, stderr=subprocess.DEVNULL)


def findings(data):
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError:
        return {'binary'}
    return {name for name, check in CHECKS.items() if check.search(text)}


def safe_name(name):
    path = PurePosixPath(name)
    return (bool(path.parts) and not path.is_absolute() and '..' not in path.parts
            and str(path) == name and re.fullmatch(r'[a-zA-Z0-9._/-]+', name)
            and not FORBIDDEN.search(name))


def read_sources(root, names):
    files = {}
    for index, name in enumerate(names, 1):
        if not safe_name(name) or name in files:
            raise ValueError(f'Invalid or repeated manifest entry {index}')
        path = root / name
        if path.resolve() != path or not path.is_file() or path.stat().st_nlink != 1:
            raise ValueError(f'Missing, linked or unsafe manifest entry {index}')
        data = path.read_bytes()
        issues = findings(data)
        if issues:
            raise ValueError(f'Manifest entry {index}: ' + ', '.join(sorted(issues)))
        files[name] = data
    return files


def history():
    # Report only counts, never matching text, filenames or author addresses.
    totals = Counter()
    blobs = set()
    for row in git('rev-list', '--objects', '--all').splitlines():
        obj, _, name = row.partition(b' ')
        if not name:
            continue
        if not safe_name(name.decode('utf-8', 'replace')):
            totals['restricted historical path'] += 1
        oid = obj.decode()
        if git('cat-file', '-t', oid).strip() == b'blob':
            blobs.add(oid)
            totals.update(findings(git('cat-file', 'blob', oid)))
    for commit in git('rev-list', '--all').splitlines():
        payload = git('cat-file', 'commit', commit.decode())
        header, _, message = payload.partition(b'\n\n')
        totals.update(findings(message))
        if any(b'@' in line and b'noreply.github.com>' not in line
               for line in header.splitlines() if line.startswith((b'author ', b'committer '))):
            totals['commit identity needs review'] += 1
    print('Reachable history:', len(blobs), 'blobs.', dict(totals))
    return bool(totals)


def export(files, destination):
    with ZipFile(destination, 'x') as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo('webcode/' + name)
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith('.sh') else 0o100644) << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED)
    return hashlib.sha256(destination.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--history', action='store_true', help='also check local reachable Git objects and commit identities')
    parser.add_argument('--tracked', action='store_true', help='require tracked paths to match the manifest')
    parser.add_argument('--zip', type=Path, help='create a new source archive, never overwrite')
    args = parser.parse_args()
    manifest = ROOT / MANIFEST
    if manifest.resolve() != manifest or manifest.stat().st_nlink != 1:
        raise ValueError('Unsafe manifest')
    names = manifest.read_text(encoding='utf-8').splitlines()
    if not {MANIFEST, 'LICENSE', 'webcode.user.js', 'tools/release.py'} <= set(names):
        raise ValueError('Incomplete public manifest')
    files = read_sources(ROOT, names)
    print('Reviewed', len(files), 'public files. No matching privacy patterns.')
    if args.tracked:
        if set(git('ls-files', '-z').decode().rstrip('\0').split('\0')) != set(files):
            raise ValueError('Git index and public file list differ. Review paths locally.')
        for name, data in files.items():
            if git('show', ':' + name) != data:
                raise ValueError('Working files and Git index differ. Review changes locally.')
    if args.history and history():
        return 1
    if args.zip:
        print('Source ZIP SHA-256', export(files, args.zip))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except ValueError as error:
        print(error, file=sys.stderr)
        sys.exit(1)
    except (OSError, subprocess.CalledProcessError):
        sys.exit('Cannot check files or create a new archive. Verify paths and Git access.')
