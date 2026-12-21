#!/bin/bash
# Local preflight only. No staging, commits, remote changes or network writes.
set -euo pipefail
cd "$(dirname "$0")"
python3 tools/release.py --tracked --history
git diff --check
git diff --cached --check
echo 'Review the staged changes and the release checklist. Nothing has been pushed.'
