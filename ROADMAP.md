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
