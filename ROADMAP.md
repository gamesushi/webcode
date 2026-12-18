# WebAgent Bridge - Product Roadmap

## Vision
A provider-independent Web-to-Local Development Agent connecting browser-based AI assistants with local project files, development tools and Git workflows.

## v0.1.0 - Proof of Concept
- Local authenticated HTTP service.
- Browser command extraction.
- Terminal approval and command execution.
- Manual result return.

## v0.2.0 - Reliable Interaction
- Command preview and confirmation.
- Connection health check.
- Request ID caching.
- Strict and standard approval modes.
- Result display, clipboard and composer integration.
- Basic local read and write validation.

## v0.3.0 - Local Development Toolkit
- Git baseline and persistent development documentation.
- Synchronize browser script and backend versions.
- Structured project information and file listing.
- Project-relative file reading and editing.
- Path validation and sensitive-file protection.
- Explicit approval for writes.
- File backups and recovery support.
- Execution history and bounded request cache.
- Automated tests and upgrade documentation.

## v0.4.0 - Multi-project Workspace
- Project registration and switching.
- Persistent project configuration.
- Task history and development context recovery.
- Provider-independent browser adapter architecture.
- Improved workspace interface.

## v0.5.0 - Assisted Development Workflow
- Structured development plans and task queues.
- Human-approved edit, test and repair cycles.
- Git diff and change summaries.
- Task interruption and recovery.
- Configurable approval policies with safe defaults.

## v1.0.0 - Stable Release
- Stable versioned protocol.
- Multiple supported AI providers.
- Reliable installation and upgrade process.
- Comprehensive documentation and security testing.
- Human-controlled local development workflows.

## Long-term Considerations
- Browser extension with native messaging.
- Optional OS-level sandboxing.
- Desktop workspace interface.
- Remote development through explicitly authorized connections.

## Turbo Assisted Automation Roadmap

### v0.3.0-dev.4.7.2 — Validated

- Reliable composer insertion.
- Automatic result submission.
- Diagnostic logging.
- Live sequential execution.

### v0.3.0-dev.4.7.3 — Delivery and Recovery

- Verify delivery using observable message evidence.
- Automatically acknowledge verified results.
- Retain manual acknowledgement as fallback.
- Recover paused sessions without repeating execution.
- Preserve pending results on failure.

### v0.3.0-dev.4.7.4 — Command Detection

- Automatically identify fresh session commands.
- Reject ambiguous, stale or duplicate commands.
- Retain explicit execution approval.

### v0.3.0-dev.4.7.5 — Streamlined Execution

- Consolidate repetitive browser operations.
- Explore scoped continuous execution after
  reliable command provenance is established.

### v0.3.0-dev.4.7.6 — Persistence

- Persist safe session metadata.
- Recover interrupted browser sessions.
- Avoid persisting sensitive result content.

### v0.3.0-dev.4.7.7 — Execution Coordination

- Shared execution lock.
- Duplicate execution prevention.
- Legacy and Turbo panel coordination.

### v0.3.0-dev.4.7.8 — Integration Validation

- End-to-end regression tests.
- Failure recovery tests.
- Authorization boundary tests.
- Documentation synchronization.

## Milestone Update: dev.4.7.3

Core combined approval and session recovery are implemented
and validated through unit tests and live read-only execution.

Next: dev.4.7.4 automatic candidate identification.

Candidate detection must remain separate from execution.
Unknown message provenance must not be treated as trusted.
Explicit human approval remains mandatory.

## Current delivery plan (2026-12-18, supersedes conflicting historical next steps)

Baseline: WebCode browser 0.4.1.1, Bridge 0.4.1.0. See HANDOFF.md for the product decisions, code map and acceptance checklist. Milestones below are proposed delivery order, not completed work or guaranteed dates.

| Priority / milestone | Scope | Exit criteria |
| --- | --- | --- |
| P0 / 0.4.1.x | Stabilize existing release: fix token/input focus regression, validate two projects, clean startup/install/update | Full Node/Python regression results recorded, live Chrome checklist completed, correct project routing, no credential in chat, no inappropriate command execution |
| P1 / 0.4.2 | Everyday workflow: one clear approval path, clear project indicator and onboarding, explicit pending/result status, usable error messages, UI i18n, accessible edge/pin controls | Two real development projects tested; ordinary UI contains only needed actions; diagnostics in developer mode; no mixed-language UI |
| P1 / 0.4.3 | Safe recovery and reliability: persist minimally necessary non-sensitive metadata, explicit pending result recovery, project/tab execution locks, bounded request cache/output, reliable delivery evidence | No duplicate execution on refresh, timeout or tab switch; stale/ambiguous command rejected; documented manual recovery when evidence unavailable |
| P1 / 0.4.4 | Maintainability and alpha release: simplify build and legacy docs, CI, installation/upgrade guide, cross-platform smoke tests, review security and credential handling, choose license and third-party notices before promotion | Clean checkout builds the exact userscript; CI green; no local config/credentials; clear release notes, limits and rollback instructions |
| P2 / 0.5 | Assisted development workflow: task/history UI per project, Git diff previews, backup/restore, human-approved edit/test cycles and limited command presets | Real project B completes typical change/test/review cycle without modifying project A; safe rollback verified |
| P3 / later | Separate feasibility study for browser extension/native messaging and optional integrated terminal, further provider adapters | Design review covers permissions, local-process isolation, focus and IME, latency, authentication and lifecycle; no browser security bypass; no commitment to replacing working userscript prematurely |

### Non-negotiable constraints
- Native terminal alongside Chrome remains the supported terminal workflow. No active terminal in the current generated userscript.
- Edge auto-hide remains the default layout. Do not revive risky three-column DOM manipulation merely for visual polish.
- Candidate detection, local authorization, explicit human approval, and result submission/delivery checks are separate. Do not infer authorization from model output, historical messages, a cleared composer or a project name alone.
- No arbitrary unattended command execution. UI simplification must not remove permission boundaries.
- Test with disposable projects first. Run real project A/B in separate repositories and conversations, track bugs found in B back in A.
- Update PROGRESS.md with tests, real-browser evidence and limitations after every milestone. Preserve old roadmap entries as historical context, not as current commitments.

### 2026-12-18 — Gemini web Alpha

0.4.1.4 adds an experimental Gemini adapter for ordinary saved conversations. Keep the shared approval flow, per-project grants and existing ChatGPT storage keys. Bind Gemini chats separately. Before promoting support, validate live model-answer recognition, draft protection, reviewed delivery and cross-provider project isolation using the [Gemini checklist](MULTIPROJECT.md#gemini-acceptance). Other providers and terminal work remain deferred.
