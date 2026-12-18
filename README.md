# WebCode

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

WebCode connects web AI conversations to local development projects through an authenticated Python service and a Tampermonkey userscript. It supports ChatGPT and experimental Gemini web integration without a separate LLM API key.

The workspace auto-hides at the right edge, with optional pinned mode. Use a native terminal alongside the browser. The integrated terminal experiment is deferred.

## Current status

- Browser userscript **0.4.1.4 Alpha**, Python Bridge **0.4.1.0**.
- ChatGPT supports saved conversations under `/c/…`.
- Gemini support is experimental for ordinary saved conversations under `/app/<16-hex-digit ID>` and `/u/<number>/app/<ID>`. Temporary chats, shared links and Gem-specific routes are outside the supported workflow.
- English, Chinese and Japanese workspace settings are available. Some project controls and Turbo messages still have incomplete translations.

## Install and connect

You need Python 3, Chrome or a compatible browser, and Tampermonkey. Git is recommended. The current build uses Python's standard library and vanilla JavaScript, with no npm dependencies.

1. Clone this repository and enter its directory.

   ```sh
   git clone https://github.com/gamesushi/webcode.git
   cd webcode
   python3 build_webcode.py
   ```

2. Import [webcode.user.js](webcode.user.js) into Tampermonkey. This is the current installable script. Enable only one WebCode entry and allow the supported sites.
3. Start Bridge in a native terminal, replacing the example with your project directory.

   ```sh
   python3 bridge.py --project /absolute/path/to/project --mode standard
   ```

4. Open [ChatGPT](https://chatgpt.com/) or [Gemini](https://gemini.google.com/app). Open WebCode Settings and choose **Set / update token**. Enter the terminal's session token only in the native dialog. It is visible in plaintext there. Never paste it into chat.
5. Choose **Check connection**, select a project in Workspace even when only one is listed, then check again and verify the directory and service mode.

Standard mode supports connection and registry checks in the current panel. Command execution uses Turbo Assisted and requires a local scoped grant. Follow the [isolated read-only walkthrough](MULTIPROJECT.md#chrome-acceptance) to try it.

## Upgrade

Preserve drafts and pending results, update the repository, rebuild, and replace the existing Tampermonkey entry with `webcode.user.js`. Confirm version 0.4.1.4 and reload the chat pages. Existing ChatGPT bindings and token storage are retained. Restarting Bridge creates a new token, which must be entered in the native dialog.

## Turbo Assisted workflow

1. Use a saved conversation with a stable URL. For a new Gemini chat, send a harmless greeting and wait for its permanent URL before selecting the project. Check that the selected project has an active Turbo grant.
2. Start Turbo and review the copied handshake before sending. It omits the local root, but the default `bridge info` result can contain the absolute path. For a path-free test, request `bridge read README.md` in a disposable project with that exact grant.
3. Wait for the assistant to finish. Expand the JSON code block and identify one fresh command. Recognition checks source, identity and stability over two seconds. If the page structure is unsupported, inspect the original reply before manually pasting the JSON.
4. Check the project, sequence, unique request ID and every argument, then approve the command.
5. Review the result for sensitive content. A separate confirmation allows insertion, verification and submission to the original chat. Cancelling pauses the session and retains the result. If the preview is truncated, cancel and read the full result in the panel.
6. Verify that the result appeared in the conversation and confirm delivery. An empty editor alone does not prove delivery. If submission is uncertain, inspect the chat and draft before manually sending the retained result. Do not execute the command again just to resend its output.

Pause and restart to create a new handshake when no result is pending. Stopping backend authorization revokes that project's grant across chats. Renew it locally before restarting. A new handshake or token update alone cannot restore the grant. Review and recover successful pending results in the original chat and project. To withhold a result, stop the grant and release the reviewed result without confirming delivery.

## Projects and approvals

Each chat requires an explicit project binding. Gemini bindings are separate from ChatGPT and include the numeric account path or default path. Check the binding after switching accounts. Both sites share the local Bridge token and registry. Conversations bound to the same project share its quota and revocation state.

- `strict` requires terminal approval for every new command.
- `standard` exempts only exact `pwd`, `ls` and `ls -la` commands from terminal approval.
- `turbo` permits locally granted structured operations within exact paths, operation types, execution counts and expiration times. The browser still requires command approval and result review. Arbitrary shell commands are ineligible for automatic execution.

Registering, renaming or removing projects through the browser requires local terminal approval. Removal revokes authorization and leaves project files in place. See [MULTIPROJECT.md](MULTIPROJECT.md) for configuration, routing and acceptance steps.

## Structured operations

| Command | Purpose |
| --- | --- |
| `bridge info` | Project information |
| `bridge list [path]` | Bounded file listing |
| `bridge read PATH` | UTF-8 text and SHA-256 |
| `bridge create PATH CONTENT` | Create a new file exclusively |
| `bridge replace PATH SHA256 CONTENT` | Replace a file after checking its expected hash |
| `bridge patch PATH SHA256 OLD_TEXT NEW_TEXT` | Replace one exact, unique match after checking the hash |

Writes require terminal approval unless explicitly covered by a scoped Turbo grant. Successful modifications preserve original content in the ignored backups directory. Backup restoration is not implemented, and concurrent external edits remain a limitation.

## Security and limitations

Bridge listens only on loopback and authenticates requests with a random token. Keep credentials, local registry files and backups out of Git and chat. Project routing is not an operating-system sandbox. Approved programs run with your local account's permissions. Review commands and outputs, and avoid unattended operation.

DOM checks cannot prove message authenticity. Delivery acknowledgement remains manual. Refreshing can lose session state and pending results. Persistent history and cross-tab execution locks are incomplete. Output is truncated after capture, and timeouts may leave descendant processes running.

## Validation and development

The 0.4.1.4 automated suite passed **197 Node tests and 44 Python tests**, plus generated-script syntax and whitespace checks. The deferred terminal test emits a Python `forkpty` deprecation warning. Chrome inspection covered Gemini's new-chat editor and send control using an unsent draft. **Installation and a complete Gemini execution-and-delivery workflow remain unverified.** Follow [Gemini acceptance](MULTIPROJECT.md#gemini-acceptance). Historical ChatGPT results are recorded in [PROGRESS.md](PROGRESS.md).

Read [AGENTS.md](AGENTS.md), [HANDOFF.md](HANDOFF.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md) and [MULTIPROJECT.md](MULTIPROJECT.md) before contributing. Edit source files first, then rebuild the userscript.

```sh
python3 build_webcode.py
node --check webcode.user.js
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -v
git diff --check
```

`browser/adapter.js` provides ChatGPT and Gemini adapters. The session, detector, client, controller, panel and diagnostics modules handle the shared workflow. `browser/ui/` contains the workspace. `bridge.py` and `project_registry.py` provide the local service and routing, with structured operations in `security.py`, `operations.py`, `editor.py` and `turbo.py`.

## License

A license has not yet been selected.
