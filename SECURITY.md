# Security and privacy

Use disposable test projects first. Only the current alpha is being developed. There is no guaranteed support window.

## Report privately

Use the repository's Security tab to submit a private vulnerability report if the option is enabled. If unavailable, ask the maintainer to enable a private channel without describing the vulnerability in public. Include versions and a minimal synthetic reproduction. Do not include tokens, private URLs, registry files, personal paths, backups or original chat content.

## Trust boundaries

- Run one Bridge on loopback. Anyone with its token can make authenticated requests. Restarting rotates the token. Secure the local account, browser profile and extensions.
- Model replies and tool output are untrusted. Check every argument, project and file. A project binding routes operations but cannot sandbox programs running with your account's permissions.
- A grant applies across chats for one project. Read-only access still exposes content to anyone you choose to send it to. The project info operation includes a local path. Inspect the complete payload before sending. The clipboard can retain copied handshakes and results.
- Chat sites receive anything you submit to them. Use only accounts, data and workflows you have permission to use. Host page changes can break detection and delivery checks. Never bypass site security or approval checks.
- If a send or execution is uncertain, inspect the original chat and terminal. Preserve results before refreshing. Do not repeat a command to resend its output.
- If a credential may have been shared, stop the service, rotate affected credentials, review local grants and contact the maintainer privately. Removing a file from the latest revision cannot recall previous copies.
