# WebCode 0.4.2.2 Alpha

Browser 0.4.2.2 pairs with Bridge 0.4.2.0. The browser keeps the existing userscript namespace and local storage keys. This preview focuses on language selection and a smaller workspace.

- English, simplified Chinese and Japanese cover new handshakes, result headers, approval and delivery dialogs. Existing drafts and already generated payloads keep their original contents.
- Start and access requests appear before a session. Command review appears after detection or manual entry. Delivery review appears with a pending result. Expand the last result to copy it. Pausing keeps the grant. Revoking from session options affects all chats bound to that project.
- Pending results stay in memory. Save them before installing. Replace the previous Tampermonkey entry, reload the tabs and verify the version in Settings. Never enable two copies.
- For rollback, preserve drafts and results, disable the candidate, restore your saved previous userscript and reload. Keep the matching Bridge version. After a server restart update its token in Settings and recheck every binding and grant.

## Before making a release

1. Review the source list, staged changes, author metadata and reachable history. Run the [contributor checks](CONTRIBUTING.md) and `python3 tools/release.py --history`. Historical author warnings require separate review. Never republish unreviewed history, use force pushes or add private files to a public branch.
2. Run `python3 tools/release.py --zip webcode-source.zip` with a new output name. The archive contains only listed source files and no Git history. The legacy `publish_to_github.sh` now performs checks only.
3. Extract into a fresh directory. Rebuild, compare the script byte for byte, and rerun both suites. Review the MIT license and dependency notices. Confirm CI passed on the intended commit.
4. Verify the candidate in a disposable environment with [both providers](MULTIPROJECT.md#chrome-acceptance), three languages, both layouts, narrow windows and both themes. Test manual approvals, cancellation, preserved drafts, expired grants and cross-chat isolation. Record untested scenarios explicitly.
5. Publish only after maintainer approval. Verify repository visibility, private reporting availability and the exact release artifacts. Do not include a working directory, installed packages, credentials, logs or backups.
