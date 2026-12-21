# WebCode — Product Roadmap

## 当前计划（2026-12-21）

本地候选版为 WebCode 浏览器 0.4.2.2、Bridge 0.4.2.0 Alpha。0.4.1.x 的浏览器验收仍未结束。下表和文末交付计划优先于历史版本设想。

| 阶段 | 当前证据 | 下一步和完成条件 |
| --- | --- | --- |
| P0 连接与项目绑定 | Chrome 两站点已验证 0.4.2.1。切换清除旧授权提示，绑定保留。两项目各取消一次、批准一次，同名文件内容隔离，服务端额度各从 20 降到 19 | 实测终端拒绝、撤销和跨标签页续期后旧会话失效。确认其他项目授权和额度不受影响 |
| P0 指令与结果 | ChatGPT 的 A 与 Gemini 的 B 均完成一次握手、识别、读取和回传。重新打开对话仍各有一条匹配结果。连续三次读取仅通过自动化测试 | 原面板人工确认送达。后续在单独授权后验证连续三次只读、草稿保护、取消回传、拒绝旧回复、切换聊天和暂停恢复。参见 [Gemini 步骤](MULTIPROJECT.md#gemini-acceptance) |
| P1 日常使用 | 三语覆盖面板、审批、新握手和结果标题，操作按状态显示。固定只读申请仍需终端批准 | 实测新版三语切换、窄屏、主题、两种面板模式和结果保留 |
| P1 开源准备 | 已选 MIT，添加发布清单、隐私检查、贡献和安全报告指南及 CI 配置 | 核对既有公开提交身份、检查新增提交元数据、实际运行远端 CI，按 [发布清单](RELEASE.md) 验收 |
| P1 可靠性 | 按项目和授权校验请求，仍缺少跨标签页互斥和刷新恢复 | 限制缓存和输出资源，保护待处理结果。超时、刷新、重复点击均不得静默重试 |
| P2 真实编程试用 | 后端已有结构化修改、哈希检查和备份 | 在单独授权的可丢弃项目 B 读取文件、核对哈希、审批单处补丁，在原生终端运行测试并审阅 Git diff。验证冲突时原文不变，再评估恢复和历史功能 |

内嵌终端继续延期。当前通过浏览器审阅指令，在原生终端启动 Bridge、确认授权和运行独立测试。浏览器只读申请不包含写入或 Shell 权限。详见 [验证记录](PROGRESS.md) 和 [隔离验收](MULTIPROJECT.md#chrome-acceptance)。

## Historical milestones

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

## Current delivery plan (2026-12-21)

Local Alpha candidate 0.4.2.1 for the browser with Bridge 0.4.2.0. The 0.4.1.x acceptance gate remains open. See HANDOFF.md for the product decisions, code map and acceptance checklist. Milestones below are proposed delivery order, not completed work or guaranteed dates.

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
