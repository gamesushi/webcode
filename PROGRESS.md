# WebCode — Development Progress

Last updated: 2026-12-21
Current development target: finish 0.4.1.x acceptance on the local 0.4.2.1 candidate
Git branch: main
Current source: browser 0.4.2.1 (local Alpha), Bridge 0.4.2.0
Takeover baseline: ed38c18 (browser 0.4.1.1 at bcd584a)
Historical baseline: b90ee26

For current status and next actions, read the latest entries below and HANDOFF.md. Earlier sections below describe historical milestones; they are not statements about the current version.

## Completed
- Implemented Python local HTTP backend.
- Implemented authenticated browser-to-local communication.
- Upgraded running backend to v0.2.0.
- Upgraded installed Tampermonkey script to v0.2.0.
- Verified pwd execution: exit code 0, 16 ms.
- Verified directory listing: exit code 0, 20 ms.
- Verified source file reading: exit code 0, 9 ms.
- Verified new file creation: exit code 0, 59 ms.
- Initialized local Git repository.
- Created and verified .gitignore.
- Reviewed staged source files.
- Created initial Git baseline commit b90ee26.

## Historical state at 0.2.0
- Backend source version: 0.2.0.
- Repository browser script version: 0.2.0.
- Installed browser script synchronized by user; repository version marker verified.
- README and prompt documentation updated for v0.2.0.
- No remote repository configured or verified.
- Core command execution works with user approval.

## Known Limitations
- No filesystem sandbox.
- Single-threaded HTTP server.
- Terminal approval blocks request processing.
- Request cache is in memory and unbounded.
- Output is truncated only after capture.
- Command timeout may not terminate descendant processes.
- Browser DOM selectors may change.
- Cache behavior, approval exemptions and composer integration need further verification.
- No automated test suite yet.

## Next Tasks
1. Establish persistent development documentation.
2. Synchronize repository browser script with the installed version.
3. Update README.md and prompt.txt.
4. Implement structured project file operations.
5. Implement path validation and sensitive-file protection.
6. Implement approved writes, backups and recovery.
7. Improve request handling and execution history.
8. Add automated tests.
9. Review changes and prepare v0.3.0 release.

## Handoff Instructions
Read AGENTS.md and ROADMAP.md, inspect Git status and current source code, then continue the next incomplete task. Update this document with verified results and unresolved issues. Do not assume the running Python service has loaded source changes until it is restarted and checked.

## Milestone: Project Standardization
- Created AGENTS.md, ROADMAP.md and PROGRESS.md.
- Synchronized browser client source to version 0.2.0.
- Updated README.md and prompt.txt.
- Browser URL format and JavaScript syntax require verification.
- Next milestone: structured project operations and automated tests.

## Milestone: Structured Read Operations

Date: 2026-12-17
Backend: 0.3.0-dev.1
Browser client: 0.2.0

### Completed and verified
- Added security.py and operations.py.
- Added structured project.info, files.list and files.read operations.
- Added path validation, sensitive filename filtering and bounded file reads.
- Added descriptor-based file opening with O_NOFOLLOW and regular-file checks.
- Added hard-link, symbolic-link and special-file protection tests.
- All 16 module-level automated tests passed.
- Live HTTP project.info test passed in 1 ms.
- Live HTTP files.list test passed in 3 ms.
- Live HTTP files.read test passed in 3 ms.
- Existing browser client remains compatible with the new backend.
- Browser script version and local service URL verified.

### Known limitations
- Structured operations still require terminal approval.
- Filename filtering cannot detect all secrets embedded in ordinary source files.
- Directory traversal requires further resource and race-condition hardening.
- Git ignore rules are not integrated into file listing.
- Request cache is unbounded and in-memory only.
- HTTP server is single-threaded.
- Structured writes, backups and rollback are not implemented.
- HTTP integration and approval behavior need automated tests.
- Project working directory is not a filesystem sandbox.

### Next development tasks
1. Add bounded request cache and HTTP integration tests.
2. Implement structured file creation and modification with explicit approval.
3. Add expected-content SHA-256 checks and atomic writes.
4. Implement backup and recovery operations.
5. Improve browser command identification and execution history.
6. Review approval policies and strengthen read-operation security.
7. Update documentation and prepare the v0.3.0 release.

## Milestone: Structured File Editing

Date: 2026-12-17
Backend: 0.3.0-dev.2

### Completed and verified
- Added editor.py and tests/test_editor.py.
- Implemented exclusive file creation, full replacement and exact-match patching.
- Added SHA-256 conflict detection and original-content backups.
- Integrated all three editing operations into the HTTP backend.
- Preserved terminal approval for all structured writes.
- All 28 automated tests passed.
- All six core operations passed live HTTP tests.
- Live create: 2 ms; replace: 2 ms; patch: 4 ms.
- Verified both live backup hashes and final test-file content.
- Verified stale hash rejection and unchanged content at module level.

### Remaining limitations
- Backup metadata, indexing and restore operations are not implemented.
- Request cache is unbounded; replay behavior needs integration testing.
- Concurrent external modifications cannot be completely excluded.
- Structured write payloads remain constrained by the HTTP argument limit.
- File creation is exclusive but not yet crash-atomic.

### Next milestone
- v0.3.0-dev.3: backup metadata, recovery and execution history.

## v0.3.0-dev.4.6 — Modular Browser Integration

Status: Implemented and partially validated in a live browser.

### Completed
- Modular browser architecture:
  - TurboSession
  - CommandDetector
  - ChatGPTAdapter
  - BridgeClient
  - TurboController
  - Turbo Assisted panel
- Browser build pipeline.
- 86 JavaScript tests passed.
- 38 Python tests passed.
- Live authenticated backend communication.
- Scoped automatic execution without terminal approval.
- Authorized structured file reads.
- Automatic composer insertion.
- Unauthorized operation rejection.
- Backend Turbo authorization revocation.
- Rejected operations do not consume the backend step budget.

### Known Issues
- Composer verification fails after multiline text insertion.
- Automatic submission is not yet reliable.
- Continuous execution within one session remains unverified.
- Paused sessions cannot resume.
- Refreshing the page loses session state and pending results.
- Assistant message origin cannot be reliably identified.
- Legacy and Turbo panels do not share an execution lock.
- Candidate discovery and result acknowledgement require manual actions.

### Next Milestone: v0.3.0-dev.4.7
- Fix composer content verification.
- Improve submission verification.
- Implement safe session recovery.
- Automatically discover candidate commands.
- Simplify human approval.
- Persist pending execution results.
- Coordinate execution across legacy and Turbo panels.

Autonomous execution remains disabled until reliable message
provenance and submission verification are available.

## 2026-12-17 — v0.3.0-dev.4.7.2

Status: Core live browser validation passed.

### Completed

- ClipboardEvent-based composer insertion.
- Exact and structured JSON content verification.
- Asynchronous composer verification.
- Automatic result submission.
- Bounded diagnostic logging.
- Diagnostic panel with copy and clear controls.
- Clipboard regression tests.

### Validation

- JavaScript: 116/116 passed.
- Python: 38/38 passed.
- Total: 154 automated tests passed.
- Three consecutive live commands succeeded.
- Automatic result submission: 3/3.
- First-attempt exact text verification: 3/3.
- No errors or warnings in supplied diagnostic logs.
- Average execution workflow: approximately 1.67 seconds.

### Remaining Limitations

- Manual acknowledgement blocks the next command.
- Independent delivery verification is incomplete.
- Command source verification remains incomplete.
- Controller integration tests need expansion.
- Session recovery and persistence are incomplete.

Next milestone: v0.3.0-dev.4.7.3.

## Milestone: 0.3.0-dev.4.7.3

Implemented:
- Combined previous-result acknowledgement and next-command approval.
- Explicit recovery of paused sessions with successful pending results.
- Post-approval backend authorization validation.
- Final-step recovery without additional execution quota.
- Preservation of command IDs and sequence numbers during recovery.
- Updated Turbo Assisted panel.

Validation:
- 149 JavaScript tests passed.
- 38 Python tests passed.
- Four live read-only commands succeeded.
- Pause and recovery preserved the original session and sequence.
- Execution continued successfully after recovery.

Remaining limitations:
- Live approval cancellation was not independently confirmed.
- Dedicated panel integration tests remain incomplete.
- Message provenance and independent delivery verification remain unresolved.
- Manual command identification and explicit approval remain required.

## 2026-12-18 — WebCode alpha.4.1.1 browser focus fix

- Replaced the token input with a trusted-click native dialog to avoid ChatGPT redirecting keystrokes or paste into the composer. Existing token is never prefilled; blank input or cancellation preserves it.
- Replaced project-registration text fields with native prompts. Terminal approval remains required.
- Backend stays at 0.4.1.0; browser at 0.4.1.1. Live browser confirmation is pending.
- Added UI dialog regression coverage.
- JavaScript regression suite: 161/161 passed; generated userscript syntax check passed.


## 2026-12-18 — Codex handoff

- Repository: gamesushi/webcode, main. Alpha 4.1.0 published at 30eceff; browser focus fix merged via PR #1 at bcd584a.
- Product renamed WebCode; edge auto-hide with optional pin accepted after three-column overlay failures. Embedded terminal deferred; retain experiment files but use native terminal separately.
- Multi-project registry and per-chat bindings implemented. Project A is WebCode itself; project B is a real development project to surface bugs. Fix tools in A, business logic in B, with independent authorization and history.
- Native Token/project entry dialogs implemented in 0.4.1.1; live validation pending. Last JS result 161/161 and syntax check passed; Python 38/38 is historical, not a fresh full-suite result.
- Local developer reported GitHub remote configured and fetch succeeded with clean git status. Local/remote common ancestry was not demonstrated; avoid destructive synchronization or forced merges.
- Added HANDOFF.md, updated AGENTS.md and prioritized current ROADMAP.md. No code changes or tests rerun for this documentation-only milestone.
- Next step: run full current regression suite and validate native dialog input, two-project isolation, and core Turbo Assisted actions in real Chrome; then implement P0 fixes. Do not mark live validation completed until observed.

## 2026-12-18 — Alpha 4.1.x takeover and binding checks

- Verified a clean checkout and fast-forwarded main from 30eceff to ed38c18. Read all six handoff documents. The 0.4.1.1 build matched Git byte for byte. Node 24.18.0 passed 161/161 tests and Python 3.14.6 passed 43/43 before changes.
- Local browser build 0.4.1.2, backend unchanged at 0.4.1.0. Distinguish invalid tokens from local refusals and scope denials. Discard stale registry responses after token changes, stop connection checks on registry failure and require a visible, registered chat selection even with one project. Guard asynchronous add/remove against changing another chat's binding. Closed HTTP error responses in the integration test.
- All five new regressions failed before the fixes. After rebuilding, Node passed 166/166 and Python passed 43/43, including a loopback Bridge using temporary projects. Python compilation, generated script syntax and git diff --check passed. The deferred terminal test emits a Python forkpty deprecation warning.
- Native prompt focus, clipboard behavior and two-chat routing in Chrome remain unverified. Next check Turbo session transitions, command source and result delivery across navigation.

## 2026-12-18 — Turbo Assisted context, review and regression checks

- Browser 0.4.1.2 local candidate with Bridge 0.4.1.0. Require a stable chat before startup because sending the handshake in an unsaved chat changes its URL. Check chat and project at startup, before execution and result insertion, during recovery, and for acknowledgement, copying and stop. Verify the project in the stop reply. Preserve pending output on navigation or cancelled preview. Stopped sessions can release a reviewed result without claiming delivery.
- Panel recognition now uses CommandDetector for role, identity, freshness, uniqueness and stability checks. Recheck the recognized candidate before approval. Manual input still requires source review, session and sequence validation, human approval and a scoped backend grant. Result submission now has a separate user confirmation before composer insertion. The browser still requires delivery review after sending.
- Node 179/179 including a simulated three-command panel flow. Python 44/44 including two temporary loopback projects, denied registration, same-name files and shared request IDs, cache hits, rejected paths and commands, independent revocation and quota exhaustion. No changes to Bridge runtime, grants on user projects, terminal experiment, logo or layout. The terminal test warning noted above remains.
- Live Chrome smoke check on the pre-existing installation only, without independently verifying its installed version. Observed edge launcher expansion and retraction, native prompt focus, dummy paste and cancel, reopening with no prefill, empty confirmation and successful standard health check. Project prompts accepted dummy text and cancellation left the chat composer empty. No messages were sent. The saved credential and project registrations were left unchanged.
- Repeated builds produced byte-identical webcode.user.js. Python compilation, Node syntax checks for browser modules, tests and the generated script, and git diff --check passed.
- Updated README and MULTIPROJECT with the current workflow and isolated test procedure. Checked both zsh snippets for syntax and verified the grant example selects only project B with temporary data.
- Pending: install the candidate in Tampermonkey and run the Chrome acceptance steps in MULTIPROJECT.md. Verify fresh/wrong token, two saved chats, live DOM recognition, three approved read-only executions, refusal, draft protection and recovery. A cleared composer cannot establish delivery. Page refresh can still lose pending results, DOM role detection is heuristic, and cross-tab execution locks remain future work. Keep Alpha validation open until live evidence is recorded.

## 2026-12-18 — Chrome installation and pre-authorization checks

- Updated the existing WebCode script in Chrome via Tampermonkey's local file import from 0.4.1.1 to 0.4.1.2. The dashboard showed one enabled WebCode entry. Two new dedicated test conversations received separate readiness replies and distinct stable URLs. Only the two approved test prompts were sent.
- Observed no automatic selection in a new chat with a single registered project. Turbo refused to start before a stable conversation existed. Verified pin/unpin, resizing from 340 to 411 px and back, and restored edge mode.
- Found low contrast on the Turbo warning in the light theme. Added a failing assertion to the panel test and changed the fixed yellow status to use the workspace foreground. Cancelled Tampermonkey's same-version reinstall warning to preserve settings, applied just the matching declaration through the installed script editor and saved. Reloaded both test pages, visually confirmed readable status text in light and dark themes, then restored Auto.
- Rebuilt the userscript, checked generated JS syntax and Python compilation, reran 179/179 Node and 44/44 Python tests and git diff --check. The deferred terminal warning persists. Prepared two ignored disposable project folders containing different README.md markers and a separate launcher with explicit operator choices. No project authorization or token entry was performed by the agent.
- Pending manual step: the existing service occupies 8765. The operator must switch to the isolated standard Bridge, authorize the test project and enter its token in the native prompt. Then verify registration and per-chat bindings, followed by separately approved scoped Turbo reads, result review, delivery and revocation. Do not count these as passed yet.

## 2026-12-18 — Chrome standard-mode connection and chat binding

- After the operator started the isolated standard service and entered its credential, the WebCode 0.4.1.2 picker offered only temporary project A. Selected A in its saved chat. Check connection showed the expected root and standard mode, including after reloading the tab. The B conversation could refresh the registry and stayed unbound. Confirmed the disposable registry still contained only A.
- Next step is operator approval of B in the native terminal. Both projects' read-only Turbo tests and delivery checks remain pending. No source changes for this check.

## 2026-12-18 — ChatGPT final answers and Turbo grant recovery

- Chrome with WebCode 0.4.1.2 and Bridge 0.4.1.0. The isolated registry contained both projects. The operator confirmed B in standard mode. Check connection in both saved chats returned the correct distinct roots in turbo mode. B diagnostics recorded two stops at sequence zero. A successful health response can show turbo while that project's grant is inactive. The earlier advice to replace the token for this message was incorrect.
- Three visible B assistant JSON blocks shared the old session and sequence. They lacked the legacy author-role attribute. All three matched the observed turn, answer, final assistant response and response-body chain. Checked these markers directly on the page. No execution, delivery or renewed grant is inferred.
- Built 0.4.1.3 locally. Support this explicit final-answer structure, snapshot response IDs and retain legacy roles, uniqueness, stability and approval-time rechecks. Explain ambiguous candidates and active sessions. Distinguish service mode, missing, stopped, expired, exhausted and malformed grants at connection and startup. Pause allows a new handshake without revoking a grant when no result is pending. Remove absolute roots from copied handshakes. Review outputs separately because project info still includes a path.
- Four new tests failed before fixes. Node 186/186 passed including the adapter-to-panel ambiguity check. Python 44/44 passed after resolving the macOS temporary directory alias in the registry test. One later run hit PermissionError in the deferred PTY test during killpg cleanup. Full rerun passed 44/44 with the forkpty warning. No terminal or backend runtime changes. Repeated builds matched byte for byte. Generated JS syntax and git diff --check passed.
- Chrome automation blocked access to the extension dashboard. Operator import of webcode.user.js is pending. Keep one enabled WebCode, verify 0.4.1.3 and reload both test chats after preserving drafts and results. Confirm B's grant status before local renewal. Use fresh handshakes requesting only README.md for the path-free test. Verify independent quotas, declined approval, A-only/B-only outputs, draft protection and actual message delivery per MULTIPROJECT.md. Live 0.4.1.3 acceptance remains open.

## 2026-12-18 — 0.4.1.3 installed and grant-state live check

- Operator reimported the generated userscript and refreshed B. The live panel now renders the 0.4.1.3 grant-specific message `当前项目的 Turbo 授权已停止`, proving the new controller and panel are installed. The selected binding remains project B and the service header remains turbo.
- The prior B session is retained in chat history and contains three old command replies. No old reply was executed. The new adapter path is present in source and unit-tested against the exact final-answer marker chain observed in ChatGPT.
- Live execution is paused until the operator restarts the isolated Turbo Bridge. The previous stop action intentionally revoked B's in-memory grant. After restart, update the token in the native dialog and start a fresh handshake. Continue with a path-free `bridge read README.md`, one approval, result review and delivery verification. Token entry, local authorization and command approval remain manual.
- The operator restarted the isolated Turbo Bridge in Turbo mode and refreshed the B token. The live B panel then showed `Turbo 已授权，剩余次数 3`. Starting a fresh session succeeded and copied a new handshake. The old chat replies remain historical. Waiting for the operator to paste and send the fresh handshake before recognizing the first new assistant command.
- B `bridge info` was approved and delivered successfully. The result identified project B and its scoped operations. The next model command used `files list`, which the exact Turbo grant rejected with `Operation requires approval`. The browser retained the result, paused the session at sequence 2/3 and did not widen the backend grant. A fresh session was started to continue with the authorized structured command `bridge read README.md`.
- In the fresh B session, `bridge info` (seq 1) was again approved and confirmed delivered. The model then emitted an invalid `project info` seq 2; it was left unapproved. A follow-up generated the correct `bridge read README.md`, but the old and new seq 2 candidates coexisted in the same chat, so source recognition failed closed with a multiple-candidate error. The session was paused without changing the grant, and a new Turbo handshake was started for the final acceptance.
- Operator confirmed the final fresh-session acceptance completed: authorized `bridge info` executed successfully with `exit_code: 0`, and the session reached its execution target. No unauthorized command was approved, no grant was widened, and the temporary project boundary remained intact.

## 2026-12-18 — Gemini web Alpha 0.4.1.4

- Added Gemini app matches and host-specific adapter selection. Saved Gemini chat bindings use the conversation ID and account path. ChatGPT storage, shared Bridge token, local approval rules and backend 0.4.1.0 are unchanged.
- Check the model answer, unique turn, visibility, freshness and generation state before recognizing JSON. Reuse the detector, manual approval, reviewed result insertion and separate delivery acknowledgement. Restrict sending to a known label in the current editor area and reject detected attachments, busy editors and interrupted focus. Construct the bundled SVG through DOM nodes without assigning HTML strings.
- Local verification passed 197/197 Node tests and 44/44 Python tests. Repeated builds were byte identical. Generated script syntax and git diff --check passed. The deferred Python terminal test still emits a forkpty deprecation warning. Simulated DOM tests include the Gemini approval and return flow, ambiguous and stale messages, interrupted submission, independent bindings and the generated bundle in narrow edge and pinned modes with theme switching.
- Chrome inspection on Gemini verified the new-chat editor, 16-digit hexadecimal conversation link format and Chinese send control using an unsent draft, then cleared that draft. A public share showed the answer body and collapsed code markup. No test message or local result was sent. Public shares lack the required signed-in chat context.
- Pending installation and live verification of this userscript in a saved Gemini conversation. Follow [Gemini acceptance](MULTIPROJECT.md#gemini-acceptance) to check actual model turn markers, streaming, Quill insertion, read-only execution, delivery, cancellation and cross-site project isolation. Recheck ChatGPT after updating the same Tampermonkey entry.

## 2026-12-18 — Trilingual README and repository submission

- Updated the English README and added Simplified Chinese and Japanese editions with reciprocal language links. All three cover 0.4.1.4 installation and upgrades, Gemini's experimental scope, Turbo approval and recovery, project bindings, structured operations, limitations and development commands.
- Rebuilt the userscript and reran 197/197 Node tests and 44/44 Python tests before submission. Generated script syntax, git diff --check, local README links and identical shell examples across languages passed. The deferred terminal forkpty warning remains.
- Submission includes the existing 0.4.1.x stabilization changes, Gemini implementation, generated artifact, regression coverage and accompanying documentation. Gemini installation and full live execution/delivery acceptance remain pending. No license or stable release is declared.

## 2026-12-20 — Local Alpha 0.4.2.0 · Read-only Turbo grants

- Started from main at `87b93ec` with five modified files containing the environment display and a draft terminal-approved grant endpoint and button. The initial working tree passed 196/197 Node and 44/44 Python tests. The failing connection label displayed an extra unknown environment on older servers.
- Kept the existing Tampermonkey namespace. The connection label shows a known registry environment when available. A saved conversation can request a 20-step, 30-minute grant for project info and reading README.md. The browser and terminal both explain that approval replaces any previous in-memory grant for all chats of that project. A fresh handshake is required. The README-only handshake requests the file first.
- Check the service instance and prior grant on renewal. Bind automatic execution, stop, recovery and cached results to the appropriate grant. Reject stale requests without rerunning them. Browser tests cover navigation during approval, a changed token, grant replacement in another tab, local refusal, uncertainty and responses for the wrong project. Loopback HTTP tests cover first grant, renewal, denied scope, cache conflicts, revocation and isolated project quotas.
- Rebuilt the userscript. Node 24.18.0 passed 207/207 tests and Python 3.14.6 passed 46/46. Generated script syntax and whitespace checks passed. The deferred PTY test emits a forkpty deprecation warning. Panel and bundle tests use a simulated DOM.
- A separate integration smoke check connected the actual Node BridgeClient and TurboController to Python Bridge over loopback using two disposable projects, scripted local approvals and a simulated editor. Verified denial, first grant, renewal, rejection of a stale execution and stop, a B-only read despite an incorrect model-supplied project ID, retention after declining submission, revocation and unchanged A quota. This check is separate from the suite counts.
- No installation, live chat submission or changes to user project authorizations in this milestone. Next run [Chrome acceptance](MULTIPROJECT.md#chrome-acceptance), including the [renewal checks](MULTIPROJECT.md#grant-acceptance), then [Gemini acceptance](MULTIPROJECT.md#gemini-acceptance). A timed-out request may still be awaiting terminal input. Inspect the original project before taking another action. Cross-tab locking and refresh recovery remain open.

## 2026-12-20 — Chrome baseline and connection feedback

- Tampermonkey's installed WebCode entry showed **0.4.1.4**. In fresh ChatGPT and Gemini tabs the edge panel opened, and both the read-only request and Turbo startup were blocked in unsaved chats. On ChatGPT the native token prompt opened and was cancelled without input. No messages were sent, and no credentials or project grants were changed.
- Chrome showed a registry transport error in English in the Chinese UI with a warning about uncertain execution. The installed settings page did not identify the running script. These observations apply to the installed copy only. The live Bridge version could not be verified.
- Updated the local 0.4.2.0 candidate. Settings displays the version from the same build constant as the userscript header and shows the Bridge version after a successful health check. Read failures, unconfirmed project changes and uncertain command execution have distinct feedback. Project controls and connection errors follow the selected language. Discard stale health errors after selection changes and clear offline status on successful registry refresh without implying a successful health check.
- Six new regression cases failed before fixes. Node 213/213 and Python 46/46 passed. Repeated builds matched, and generated script syntax and whitespace checks passed. The deferred PTY test still emits the forkpty warning.
- Next verify the installed candidate on both hosts, then run the isolated two-project checks. The old-version UI checks above do not establish execution, grant renewal or delivery on 0.4.2.0.

## 2026-12-20 — 0.4.2.0 installed · Chrome pre-connection checks

- After the operator updated Tampermonkey, new ChatGPT and Gemini pages both showed **WebCode 0.4.2.0** in Settings. Verified the edge launcher, Chinese project controls and connection feedback on both hosts. Both unsaved conversations blocked the read-only grant action and Turbo startup. No chat messages or local results were submitted.
- At a 320 × 630 viewport in Gemini, verified the connection notice, project header, settings and pinned mode. Restored edge mode and reset the viewport. The theme control showed Auto. Explicit live dark/light switching remains unverified on this build.
- Connection checks on both hosts reported the local service unavailable. A separate TCP connection to loopback port 8765 was refused. No backend version, credential, authorization, command execution or delivery has been verified by this check.
- Prepared a fresh ignored two-project fixture because the prior registry no longer contained exactly two projects. Verified launcher syntax and cancel without registration. Checked both mode selections and terminal input against a stub in disposable copies. The launcher requires an explicit local operator choice. No changes to the existing registry.
- No tracked runtime changes in this milestone. Latest full regression remains 213/213 Node and 46/46 Python from the preceding milestone. Next check the isolated Bridge connection, bind the two saved chats and complete the [read-only and renewal checks](MULTIPROJECT.md#chrome-acceptance).

## 2026-12-21 — Chrome connection and saved-chat bindings · local browser 0.4.2.1

- Chrome with WebCode and Bridge 0.4.2.0. The two project pickers listed only the intended disposable A and B. Both hosts reported the custom registry and turbo mode after explicit selection. ChatGPT showed A with five steps and Gemini showed B with three at check time. Settings on both showed the matching Bridge version.
- With operator permission, submitted one readiness message to each site and observed the corresponding reply and stable URL. Verified the visible ChatGPT final-answer chain and Gemini model-response structure for ordinary text. Neither test used JSON commands. Re-selected A and B in the saved chats, checked the corresponding roots and quotas, then reloaded the draft-free pages. Both selections persisted independently.
- The open edge panel covered the send controls on both sites. Confirmed the original drafts were still present and unsent before closing the panel and submitting. On ChatGPT the saved chat had no selection but still showed the temporary project's prior quota. No Turbo handshake, command, result submission or change to Bridge permissions in these checks.
- Local browser 0.4.2.1 clears idle grant feedback when changing chat, project or token, losing the selected registry entry or failing a connection check. Pending review and session state remain intact. Edge mode collapses when a page editor receives focus. Pinned mode stays open. Bridge remains 0.4.2.0.
- Four new regressions failed before the changes. Added a fifth case for preserving pending reviews. Node passed 218/218 and Python 46/46. Generated JS syntax and whitespace checks passed. The deferred terminal forkpty warning persists.
- Next install the updated browser script, verify these UI changes in Chrome and recheck current grant status before any new handshake. Live JSON recognition, approved test reads, result delivery and renewal remain pending. Health status is a snapshot and grants expire.

## 2026-12-21 — WebCode 0.4.2.1 Chrome UI validation

- Both dedicated tabs initially ran 0.4.2.0. After checking for drafts and pending work, reloaded the pages and verified 0.4.2.1 in Settings on ChatGPT and Gemini. Both projects reported expired Turbo grants on fresh checks. The Bridge remained reachable.
- In both saved chats, clicked the empty host editor and observed focus, no text insertion and automatic edge-panel collapse. Pinned mode stayed open under the same action. Restored edge mode on both sites.
- Visited the blank new-chat view on each site, then returned to the original saved URLs. The old grant status cleared and the panel requested a connection check. The saved chats retained A and B respectively. Expiry reappeared only after a new check. No messages, execution or new grants were needed for these UI tests.
- Next verify a terminal-approved read-only renewal, fresh handshake, candidate recognition, individual approval and reviewed submission in the isolated environment. The UI checks alone provide no evidence of execution or delivery.

## 2026-12-21 — Browser client and Bridge integration regression · 0.4.2.1 / 0.4.2.0

- Added `test_browser_client_roundtrip` to the Python multiproject suite. It runs `tests/bridge_roundtrip.cjs` against a disposable loopback Bridge using the actual JS client, session and controller. Terminal responses, editor and submission are simulated. The test skips when Node is unavailable.
- Read the same file name with the same command ID in A and B. B returned its own content even with A in the command payload. Verified denial, first grant, renewal, stale execution and stop rejection, then three reviewed B reads. A kept its remaining three steps and its original grant.
- After each simulated submission an unreviewed result blocked further execution without using quota. Declining the fourth submission kept the result through stop until explicit dismissal. No messages were sent to either website by this test.
- Node 218/218, Python 47/47. Rebuilding produced identical userscript bytes. Syntax and whitespace checks passed. The deferred terminal test still emits a forkpty warning. Live renewal and reviewed delivery on Chrome remain pending.

## 2026-12-21 — Chrome renewal timeout · 0.4.2.1 / 0.4.2.0

- Verified the saved chats and separate custom A and B bindings. Requested read-only renewal once for A in ChatGPT. The panel first showed that it was waiting for terminal approval and later reported an unconfirmed grant. The subsequent connection check cleared the visible project list. A loopback HTTP probe also timed out. These observations do not establish approval or denial.
- Expanded the existing registry recovery test. During a timeout the project cannot be used. The saved ID survives and a successful registry refresh selects the same project even with the list reordered. Only a fresh health response shows the new quota. This recovery was verified in the automated test only.
- Documented the 120-second browser timeout in MULTIPROJECT.md. The generated script remained byte-identical. Node 218/218 and Python 47/47 passed with the existing terminal forkpty warning. Syntax and whitespace checks passed.
- Resume after the operator checks the original terminal prompt. Verify A with Check connection before the next action. No second grant request, B renewal, handshake, command or result submission in this attempt.

## 2026-12-21 — Live renewal and command recognition on both sites · 0.4.2.1 / 0.4.2.0

- After the operator confirmed the original terminal prompt, Check connection restored the original A selection and showed 20 remaining steps. No duplicate renewal or manual rebind was needed.
- Started a fresh A session and sent one approved handshake in the saved ChatGPT conversation. It used the generated session ID and requested only a single README read. Verified the posted user message, one visible JSON block with the current session, sequence 1, a valid request ID and exactly `["bridge","read","README.md"]`. WebCode recognized the candidate for human review. No execution or result submission.
- Submitted the separate B renewal once in the saved Gemini conversation. The panel reported approval and a fresh connection check showed B with 20 remaining steps. Started a distinct session, sent one authorized README-only handshake and verified the posted message. Gemini returned one visible JSON code block matching the new session, sequence 1, a valid request ID and the same exact README command. WebCode recognized it for human review.
- Both candidates were left for manual approval. No files read or results submitted through these sessions. Next verify grant validity, then test command review, execution, project-specific results and separately approved delivery. A 30-minute grant can expire while waiting.
- Browser verification and documentation only. Prior automated results were Node 218/218 and Python 47/47.

## 2026-12-21 — Live cancellation before execution · 0.4.2.1 / 0.4.2.0

- Rechecked both saved conversations, empty editors and one current-session README command per assistant response. Each passed the pre-execution checks and opened a confirmation dialog. Dismissed each once.
- Both panels reported a declined command, WAITING, 0/20 and no pending result. These are session counters. A fresh server-side budget comparison and successful execution are still pending. In the Chinese panel, the decline message and session state were in English.
- No runtime changes. Previous regression totals remain 218 Node and 47 Python. Next review A in the original tab, then B, checking each result before any submission.

## 2026-12-21 — ChatGPT A live read and delivery · 0.4.2.1 / 0.4.2.0

- Following operator review, A showed 1/20 and a pending acknowledgement. The original ChatGPT conversation contained exactly one user result message with the matching request ID, exit code 0 and A-only, without B-only. The editor was empty. The panel's delivery acknowledgement was left for human review.
- Gemini still showed 0/20 with no pending result, an empty editor and one valid B-session README command. Independent server-side quota checks and live B execution remain pending.
- Browser and documentation checks only. Prior regression totals were 218 Node and 47 Python. Next review B, verify its result independently, and do not replay A.

## 2026-12-21 — Gemini B delivery and two-project isolation · 0.4.2.1 / 0.4.2.0

- After operator approval, both original panels showed 1/20, pending human acknowledgement and empty host editors. Both conversations had exactly one user result matching their own first command. Parsed the Gemini message body separately from its abbreviated accessibility summary.
- Each result had exit code 0, empty stderr and no truncation. The same relative README path returned the expected seven-byte content for A and B respectively, with different project IDs, sessions and file hashes. Neither message contained the other project's marker.
- Opened the saved conversations in two temporary tabs without changing bindings. Both still showed one user result. Fresh authenticated checks displayed 19 remaining for A and 19 for B, down from 20 each after one declined and one approved command per site. Closed only those temporary tabs. No new messages, approvals, file reads or retries during verification.
- Original delivery acknowledgements remain with the operator. Next test consecutive commands, drafts, refusal to submit and recovery with separate approval. Do not replay the completed reads.
- Browser and documentation changes only. Prior automated results were 218/218 Node and 47/47 Python. Whitespace check passed.

## 2026-12-21 — Open-source preparation · browser 0.4.2.2 / Bridge 0.4.2.0

- Added English, simplified Chinese and Japanese Turbo actions, prompts, status, handshake, result framing and diagnostic controls. Translation changes preserve command drafts and previously produced payloads. Result verification requires the same localized header and matching data.
- The workspace now follows the session state. Idle editors are hidden. Manual entry, past results, project management and revocation use disclosures. The next action is highlighted. Approval, submission and delivery reviews remain separate. Pending results are concealed outside the original context. Added tests for clipboard event isolation and command editing.
- Selected MIT with owner approval. Added notices, contribution and security guidance, release and rollback instructions, read-only CI permissions, and a manifest-based archive with no Git metadata. The former publishing script is checks-only. No commit, push, change of repository visibility or history rewrite.
- Public source scan covered 70 listed files. Review of 99 historical blobs found no remaining pattern matches after excluding GitHub's SSH address. Commit identities still require review. The scanner is heuristic and does not sanitize existing public history.
- Node 226/226 and Python 50/50 passed. Build, syntax and whitespace checks passed. A fresh source ZIP rebuilt the identical userscript and passed both suites. The deferred PTY test still emits a forkpty warning. Browser layout tests use a simulated DOM. Live ChatGPT and Gemini evidence is for 0.4.2.1. Hosted CI and the new Chrome interface have not been verified.
- Next review Git author metadata, preserve pending results and install one candidate userscript for the [release checks](RELEASE.md).
