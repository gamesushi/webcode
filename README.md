# WebCode

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

WebCode connects web AI conversations to local development projects through an authenticated Python service and a Tampermonkey userscript. It supports ChatGPT and experimental Gemini web integration without a separate LLM API key.

The workspace auto-hides at the right edge, with optional pinned mode. Use a native terminal alongside the browser. The integrated terminal experiment is deferred.

## Current status

- Browser userscript **0.4.2.2 Alpha**, Python Bridge **0.4.2.0**.
- ChatGPT supports saved conversations under `/c/…`.
- Gemini support is experimental for ordinary saved conversations under `/app/<16-hex-digit ID>` and `/u/<number>/app/<ID>`. Temporary chats, shared links and Gem-specific routes are outside the supported workflow.
- The workspace, approval prompts, new handshakes and result headers follow the selected English, Chinese or Japanese language. Existing payloads and technical log events retain their original text.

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

Settings shows the installed userscript version even when offline. After a successful connection check for a selected project, the Bridge version appears alongside it. If the local service is unreachable, check the terminal and port 8765 before trying the connection check again.

### Request read-only access

Start Bridge with `--mode turbo` in place of `--mode standard`, update the token and bind a saved chat. Choose **Request or renew read-only Turbo**. Verify the project directory and registry in the terminal. The default registry is labelled `production` and other registries are labelled `custom`.

Approval in the local terminal **replaces the project's current in-memory grant across all chats**, including any write access. It allows only `bridge info` and `bridge read README.md`, sharing 20 steps over 30 minutes. Start a fresh handshake. On timeout, check the terminal and connection before proceeding. See [renewal checks](MULTIPROJECT.md#grant-acceptance).

## Upgrade

Preserve drafts and pending results, update the repository, rebuild, and replace the existing Tampermonkey entry with `webcode.user.js`. Confirm version 0.4.2.2 and reload the chat pages. Existing ChatGPT bindings and token storage are retained. Restarting Bridge creates a new token, which must be entered in the native dialog.

## Turbo Assisted workflow

The workspace shows the next available actions. Expand **Manage projects** to add, rename, remove or refresh projects. Choose **Start & copy handshake**, then **Find command** and **Review & run**. Expand **Enter JSON manually** only when needed. **Last result** contains the copy action. **Confirm delivery** appears after submission. **Session options** contains project-wide revocation.

1. Use a saved conversation with a stable URL. For a new Gemini chat, send a harmless greeting and wait for its permanent URL before selecting the project. Check that the selected project has an active Turbo grant.
2. Start Turbo and review the copied handshake before sending. It omits the local root. A README-only grant requests `bridge read README.md` first. Other grants default to `bridge info`, whose result can include the absolute path. Review all file content before sharing.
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

**0.4.2.2 Alpha** passed 226 Node tests, 50 Python tests and generated-script syntax checks. The deferred PTY test emits a Python forkpty warning. Chrome verification of this new interface is pending.

**0.4.2.1 live baseline** · ChatGPT and Gemini each completed one approved README read in separate test projects. Each saved conversation contained exactly one matching result. Both grants went from 20 to 19 steps. Consecutive reads, write workflows and recovery require further live testing. See [acceptance](MULTIPROJECT.md#chrome-acceptance) and [test records](PROGRESS.md).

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

[MIT](LICENSE) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Release and rollback](RELEASE.md)
