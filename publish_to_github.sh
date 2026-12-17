#!/bin/bash
# Publish the current checked-out Git history to gamesushi/webcode without force-pushing.
set -euo pipefail
cd "$(dirname "$0")"
TARGET='https://github.com/gamesushi/webcode.git'
REMOTE='webcode-github'

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo 'ERROR: Run this inside the original WebCode Git checkout (with its .git history).' >&2
  exit 1
fi
if git remote get-url "$REMOTE" >/dev/null 2>&1; then
  current="$(git remote get-url "$REMOTE")"
  if [[ "$current" != "$TARGET" && "$current" != 'git@github.com:gamesushi/webcode.git' ]]; then
    echo "ERROR: Remote $REMOTE already points to $current. Refusing to overwrite." >&2
    exit 1
  fi
else
  git remote add "$REMOTE" "$TARGET"
fi

# Untrack previously vendored dependencies without removing your local install.
if git ls-files --error-unmatch node_modules/.package-lock.json >/dev/null 2>&1; then
  git rm -r --cached -q node_modules
fi

# Stage only the requested new WebCode version files.
git add .gitignore README.md MULTIPROJECT.md \
  bridge.py project_registry.py build_webcode.py webcode.user.js \
  browser/client.js browser/controller.js browser/panel.js \
  browser/ui/app.js browser/ui/styles.css \
  tests/multiproject.test.cjs tests/test_project_registry.py \
  tests/test_multiproject_integration.py publish_to_github.sh

printf '\nFiles prepared for the PUBLIC repository:\n'
git diff --cached --stat
printf '\nIMPORTANT: Verify your Git history contains no secrets before publishing.\n'
printf 'Remote: %s\n' "$TARGET"
read -r -p 'Commit and push to gamesushi/webcode main? [y/N] ' answer
if [[ "$answer" != y && "$answer" != Y ]]; then
  echo 'Cancelled. Files remain staged but nothing was pushed.'
  exit 0
fi

if ! git diff --cached --quiet; then
  git commit -m 'feat: add secure multi-project workspaces and chat bindings'
fi
# No force. A non-fast-forward will be rejected rather than overwriting any remote work.
git push -u "$REMOTE" HEAD:refs/heads/main
printf '\nPublished: https://github.com/gamesushi/webcode\n'
