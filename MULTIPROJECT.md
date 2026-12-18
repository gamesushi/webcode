# Multi-Project Workspace (alpha.4.1.0)

The Bridge keeps one persistent local registry (`~/.webcode/projects.json`), whose IDs are random and stable. The registry contains only project names and absolute directories, **no tokens**. The registry is created with file permissions `0600`; additional projects, renames and removals from the browser always require confirmation in the local Bridge terminal. `--project` explicitly registers the initial project via a local CLI invocation.

## Start

```bash
python3 bridge.py --project /absolute/path/to/webcode --mode standard
python3 build_webcode.py
```

Install the generated `webcode.user.js` into Tampermonkey, replacing the previous version. In WebCode Settings, click **Set / update token** and paste the Bridge token only into the native browser prompt (plaintext), never into chat. In the WebCode Workspace, select the initial project and click Check Connection. Use **+ Add** and input the absolute directory of a second project. Confirm registration in the **Bridge terminal** (`y`).

Open a second ChatGPT conversation, select that project's binding in WebCode and check the connection there. Conversation bindings persist by ChatGPT conversation ID. New unsaved conversations use a separate temporary binding per browser tab and require selection again when the conversation acquires a stable ID.

## Protocol

- `GET /projects` lists registered projects.
- `POST /projects/add` accepts `{name,root}` (local confirmation required).
- `POST /projects/remove` accepts `{project_id}` (local confirmation required; removes authorization, **not** files).
- `POST /projects/rename` accepts `{project_id,name}` (local confirmation required).
- `GET /health?project_id=<id>` returns health and policy for exactly that registered project.
- `POST /execute` and `POST /turbo/stop` accept the chosen `project_id` in their JSON body.

Once multiple projects are registered, all commands and health checks **must** specify a project. Single-project legacy clients may omit this field for compatibility. Request deduplication keys include `(project_id, request_id)`, and execution replies include `project_id` for browser-side validation. The browser obtains this ID from the explicit chat binding rather than the AI-generated JSON command.

## Turbo isolation

Turbo is **off by default** for projects added through the UI. With `--mode turbo`, initial CLI `--turbo-read` and `--turbo-write` grants apply **only** to the initial CLI project. Additional projects need separate explicit local CLI grant configuration:

```json
{
  "p_REPLACE_WITH_REGISTERED_PROJECT_ID": {
    "read_paths": ["README.md"],
    "write_paths": [],
    "max_steps": 10,
    "ttl": 900
  }
}
```

Start Bridge with `--mode turbo --turbo-config /absolute/path/to/grants.json` to load additional grants. Never share the grants file or token with the AI. Each project's quota, timeout and stop action is independent. Never use the same unconstrained rules for both projects by accident.

## Security model and limitations

This is project *routing*, **not** OS-level filesystem isolation. Approved arbitrary subprocesses still run with your local account's permissions and can access other folders. Structured file operations enforce project-relative path restrictions, but shell programs are not sandboxed. Always review each command and its arguments. Registration changes are confirmed in the local terminal, not just in the web UI. A Bridge restart issues a fresh connection token and resets in-memory Turbo sessions; projects and chat bindings persist separately. If using multiple simultaneous tabs, don't reuse the same chat conversation URL with different intended project identities—the binding is intentionally per conversation. Existing pending results must be reviewed before switching projects.
