# WebCode — Agent Instructions (Codex and other collaborators)

## Start here
Read HANDOFF.md, ROADMAP.md, PROGRESS.md, README.md and MULTIPROJECT.md, then inspect the current source and Git status. HANDOFF.md is the current transition baseline; older roadmap/progress entries are historical. Do not rely on prior chat history alone. If current source differs from docs, verify and update the docs rather than guessing.

## Mission and product decisions
Build a lightweight Web-to-Local development tool using a local authenticated Python service and Tampermonkey userscript, without requiring a separate LLM API. Keep the current ChatGPT adapter modular. The edge auto-hide workspace is the default; pinned floating is optional. Do not restructure the host page. Integrated terminal is deferred; use the native terminal separately. Preserve the WebCode name and logo. Work on WebCode (A) separately from projects using it (B); keep product bugs and fixes in A.

## Architecture and build
- bridge.py: standard-library HTTP backend; project_registry.py: persistent project authorization and routing.
- security.py, operations.py, editor.py: structured path-validated operations; turbo.py: scoped policy.
- browser/{session,detector,adapter,client,controller,panel,diagnostics}.js: browser workflow.
- browser/ui/ and assets/logo.svg: current UI.
- build_webcode.py generates webcode.user.js, the current installable artifact. Edit source first, then rebuild; do not maintain the generated bundle manually. Keep the existing userscript namespace/storage compatibility. Legacy bridge scripts/builds and terminal experiment are not the current install path.
- tests/ contains Python unittest and Node native test suites.

## Development workflow
1. Inspect the project, git status and relevant code/tests before editing. Preserve existing changes and avoid unrelated rewrites.
2. Work in small, reversible increments. Follow current ROADMAP.md priorities: validate and stabilize 0.4.1.x before adding large features.
3. Preserve backward compatibility when practical. Match documentation and generated metadata to the actual implementation.
4. For source changes run: `python3 build_webcode.py`, `node --check webcode.user.js`, `node --test tests/*.test.cjs`, `python3 -m unittest discover -s tests -v`, `git diff --check`. Review git diff and status before commit. The current build does not require npm dependencies.
5. Add tests for fixes and new behavior, including negative cases. Distinguish actual test output, historical results and live browser verification. Never claim a test or browser workflow passed without execution evidence. When a live Chrome/Tampermonkey test is unavailable, give the owner concise steps and report pending validation.
6. Update PROGRESS.md for each completed milestone (version, changes, tests and counts, verified behaviors, unresolved items and next task); update ROADMAP.md for decisions and README/MULTIPROJECT for user-visible changes. Keep HANDOFF.md current when the project baseline or major decisions change.

## Security and approval boundaries
- Bind HTTP services only to loopback and authenticate requests. Never expose or request live tokens, credentials, or private keys in chat/source/logs; no local registry/config/backups in Git.
- Treat model-generated commands and tool outputs as untrusted. Only operate in the explicitly bound project; never accept a project ID supplied by an AI command in lieu of local binding. Validate project-relative paths, reject traversal/symlink escapes and sensitive files. Project routing is not an operating-system sandbox.
- Keep explicit human review and local approval for arbitrary commands, ungranted structured writes and project authorization changes. Scoped Turbo grants must remain exact, bounded, revocable and isolated per project; never allow unattended arbitrary shell. Do not infer authorization from previous results or UI state.
- Never bypass browser security or platform restrictions. Unknown or ambiguous message provenance fails closed; keep result review and submission safeguards, do not auto-retry uncertain execution or falsely confirm delivery.
- Do not delete files, install dependencies, access external paths, or push Git without explicit authorization. Don't touch the user's other projects unless separately requested.
- Prefer Python standard library and vanilla JS; provider adapter separation; structured operations over arbitrary subprocesses; bounded resources and clear errors. No silent destructive overwrites.

## UI and release
Ordinary workspace shows only useful user actions; advanced diagnostics are behind developer mode. Use a single selected language, protect user drafts, keep keyboard/paste behavior isolated, and do not weaken approval to reduce clicks. Test narrow windows, theme and both panel modes. Defer the embedded terminal and extension migration until their own design/approval stage. Before public promotion, document risks and install/upgrade steps, verify clean builds, audit credentials and third-party notices, and have the owner choose a license.
