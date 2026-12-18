# WebCode

A lightweight bridge connecting web-based AI assistants with local development environments through an authenticated local Python service and a Tampermonkey userscript.

## Current Version
- Backend: 0.4.1.0
- Browser client: 0.4.1.1 (Edge Workspace)
- Current milestone: multi-project registry and per-conversation binding.

## Requirements
- Python 3
- Chrome or a compatible browser
- Tampermonkey
- Git recommended

## Quick Start
1. Run python3 bridge.py --project /absolute/path/to/project --mode standard
2. Run python3 build_webcode.py and install webcode.user.js in Tampermonkey.
3. Open ChatGPT and use Settings → Set / update token. Paste the session token only in the native browser dialog, never in chat. The dialog shows plaintext.
4. Click Check Connection in the bridge panel.
5. Select the project binding for this ChatGPT conversation. See MULTIPROJECT.md.
6. Provide prompt.txt to the AI assistant.
7. Inspect the generated JSON command and explicitly confirm execution.
8. Approve the command in the terminal when required.
9. Review the returned result, fill the chat composer and manually submit it.

## Approval Modes
- strict: every new command requires terminal approval.
- standard: only exact pwd, ls and ls -la commands are exempt from terminal approval.
- Browser confirmation remains required.

## Security
The service binds to loopback and requires a random session token. Never share the token with the AI assistant. The project working directory is not a filesystem sandbox. Approved programs can access other files available to the local user. Review every command and its output. Avoid secrets and use a disposable worktree where practical. Output truncation occurs after capture. Timeouts may not terminate descendants. Do not use unattended automation.

## Development
Read [AGENTS.md](AGENTS.md), [HANDOFF.md](HANDOFF.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md), and [MULTIPROJECT.md](MULTIPROJECT.md) before contributing. HANDOFF.md describes the current Codex transition and live acceptance checklist; keep documentation and tests synchronized with implementation.

The supported installable artifact is webcode.user.js. The browser panel uses edge auto-hide by default; the integrated terminal experiment is deferred. Use your native terminal alongside Chrome.

## License
Not yet selected.

## Structured project operations

Current backend: 0.4.1.0.

- `bridge info`: project information.
- `bridge list [path]`: bounded project file listing.
- `bridge read PATH`: UTF-8 content and SHA-256.
- `bridge create PATH CONTENT`: exclusive file creation.
- `bridge replace PATH SHA256 CONTENT`: full replacement.
- `bridge patch PATH SHA256 OLD_TEXT NEW_TEXT`: exact unique text replacement.

Structured writes require local terminal approval unless explicitly authorized by a scoped Turbo policy. Existing files require an expected SHA-256. Successful modifications preserve original content in the ignored backups directory. Backup restoration is not yet implemented. Concurrent external edits remain a limitation. The working directory is not a security sandbox.


## Turbo Assisted Mode

Turbo Assisted supports scoped local execution and automatic
submission of execution results to the chat composer.

### Workflow

1. Configure the local session token.
2. Start Turbo and submit the handshake message.
3. Identify the current session command.
4. Review and explicitly approve execution.
5. The bridge executes the authorized operation.
6. The browser inserts, verifies and submits the result.
7. Confirm previous delivery together with approval of the next command, or acknowledge it separately.

Turbo authorization is restricted by exact paths, operation
types, execution count and expiration time.

Arbitrary shell commands are not eligible for automatic execution.

### Browser Architecture

- session.js: session state and sequence validation.
- detector.js: structured command detection.
- adapter.js: browser and composer interaction.
- client.js: authenticated backend communication.
- diagnostics.js: bounded, filtered diagnostic logs.
- controller.js: execution and result submission workflow.
- panel.js: Turbo Assisted interface.

### Validation

- Browser 0.4.1.1: 161 JavaScript tests passed; generated script syntax check passed.
- Python 38 tests passed in an earlier milestone; rerun the current complete Python suite before release.
- Four live read-only commands succeeded, including execution after session recovery.
- Automatic result submission was validated in the previous milestone.
- First-attempt exact content verification succeeded in earlier Turbo validation; live browser verification of 0.4.1.1 and the full multi-project workflow remains pending.

### Known Limitations

- Command identification and approval remain manual.
- Result delivery requires manual acknowledgement.
- An empty composer alone does not prove message delivery.
- Reliable assistant message provenance is not established.
- Successful pending results support explicit session recovery. Session persistence remains incomplete.
- The project directory is not an operating system sandbox.

## Multi-project development

See [MULTIPROJECT.md](MULTIPROJECT.md) for the API, local approval requirements, ChatGPT conversation binding, Turbo isolation, setup and known limitations.
