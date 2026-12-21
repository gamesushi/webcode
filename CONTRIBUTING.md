# Contributing to WebCode

WebCode is an alpha. Start with a disposable directory, a separate registry and a saved test chat. Test data in a public repository must be synthetic. The browser and Bridge share a local approval workflow. Preserve the project binding, explicit review, result retention and separate delivery checks.

## Small changes welcome

- Check [current priorities](ROADMAP.md) and [browser acceptance](MULTIPROJECT.md#chrome-acceptance). Useful starting points include keyboard navigation, translation quality and reproducible provider fixtures.
- For bugs, include the script and Bridge versions, provider, language, panel mode, expected behavior and minimal reproduction. Never attach a real conversation, local registry, token, terminal screenshot or raw tool result. Use [private reporting](SECURITY.md) for security issues.
- Work on a topic branch. Check your author name and use your GitHub-provided private commit email before committing. Signed-off lines and co-author trailers are public too.
- Edit browser sources and rebuild. Add failure cases to tests. Keep provider-specific DOM handling in the adapter. Update all three READMEs when a workflow changes.
- For new public files, inspect their contents and add only their individual relative paths to the sorted list in [tools/public-files.txt](tools/public-files.txt).

## Checks

Use a POSIX development environment with Python 3 and Node 22 or newer. The active build needs no npm or pip install. A terminal experiment test requires a POSIX PTY.

```sh
python3 build_webcode.py
node --check webcode.user.js
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -v
python3 tools/release.py
git diff --check
git diff --cached --check
```

After staging reviewed changes, run `python3 tools/release.py --tracked`. The public file list, Git index and working copies must agree. The scanner is a heuristic. Inspect the complete staged diff and new filenames manually before publishing.

In a pull request, summarize the change, known limitations, tests run and any unverified browser steps. Mark simulated and live checks separately. Contributions are under the [MIT license](LICENSE).
