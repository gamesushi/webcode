# Multi-Project Workspace (Alpha 4.1.x)

The Bridge keeps one persistent local registry (`~/.webcode/projects.json`), whose IDs are random and stable. The registry contains only project names and absolute directories, **no tokens**. The registry is created with file permissions `0600`; additional projects, renames and removals from the browser always require confirmation in the local Bridge terminal. `--project` explicitly registers the initial project via a local CLI invocation.

## Start

```bash
python3 bridge.py --project /absolute/path/to/webcode --mode standard
python3 build_webcode.py
```

Install the generated `webcode.user.js` into Tampermonkey, replacing the previous version. In WebCode Settings, click **Set / update token** and paste the Bridge token only into the native browser prompt (plaintext), never into chat. Click **Check connection** to load projects, select the initial project in Workspace and check the connection again. A new chat never auto-selects a sole registry entry. Use **+ Add** and input the absolute directory of a second project. Confirm registration in the **Bridge terminal** (`y`).

Open a second ChatGPT or Gemini conversation, select that project's binding in WebCode and check the connection there. ChatGPT keeps the original conversation keys. Gemini uses a separate key per conversation ID and numeric account path (or the default path). The path is not proof of an account identity. Verify the selected project after switching accounts. Both sites use the same Bridge token and registry. If two conversations select the same project, they share its quota and revocation state. New unsaved conversations use a temporary binding per browser tab. Select the project again after the conversation acquires a stable ID. Turbo startup requires a saved chat. Return to the original chat and project for delivery review, recovery and stop.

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

## Chrome acceptance

以下是 0.4.1.4 的待验收步骤。使用两个可丢弃的测试项目和两个独立测试聊天。若 8765 端口已有服务，先结束自己的测试会话并妥善保留待处理结果，再安排切换。不要覆盖日常项目注册表。重启服务会轮换 Token。

1. 在仓库目录构建脚本。仅在 Tampermonkey 中启用一份 WebCode，替换原脚本并确认版本为 0.4.1.4，刷新测试聊天。以下命令在临时目录中创建独立的测试数据。保持同一个终端窗口，后面还会用到变量。

   ```sh
   python3 build_webcode.py
   demo="$(mktemp -d)" && mkdir "$demo/A" "$demo/B" &&
     printf 'A-only\n' > "$demo/A/README.md" &&
     printf 'B-only\n' > "$demo/B/README.md" &&
     printf 'B directory: %s\n' "$demo/B" &&
     python3 bridge.py --registry "$demo/projects.json" --project "$demo/A" --mode standard
   ```

2. 在聊天框保留无敏感信息的草稿。点「设置 / 更新 Token」，先用假值测试粘贴和取消。再次打开应为空，草稿不变。保存错误值后检查连接应提示令牌错误。仅在原生弹窗中粘贴终端的正确 Token。首次检查应载入项目，未绑定的聊天须手动选择 A，再检查应显示 A 的路径和 standard。取消、输入空白及刷新后应仍能连接。
3. 在另一个已有固定地址的聊天中点 **+ Add**，使用终端打印的 B 目录。分别测试取消弹窗、终端拒绝、再试并批准。只有批准后才应登记。刷新并切换聊天，核对各自项目。改名应要求终端批准并保留绑定。检查悬停收放、固定、窄窗口拖动和主题切换，聊天布局与草稿应保持不变。
4. 用 Ctrl+C 停止测试 Bridge，再执行下列命令。它只读取测试注册表，按 B 的 ID 生成单独的只读授权。若 B 未正确登记，先检查上一步。

   ```sh
   python3 - "$demo" <<'PY' && python3 bridge.py --registry "$demo/projects.json" --project "$demo/A" --mode turbo --turbo-read README.md --turbo-steps 5 --turbo-config "$demo/grants.json"
   import json, sys
   from pathlib import Path
   root = Path(sys.argv[1])
   projects = json.loads((root / 'projects.json').read_text())['projects']
   bid, = [p['id'] for p in projects if p['root'] == str((root / 'B').resolve())]
   with (root / 'grants.json').open('x') as output:
       json.dump({bid: dict(read_paths=['README.md'], max_steps=3, ttl=900)}, output)
   PY
   ```

5. 在原生弹窗更新新 Token，检查两个聊天的绑定和各自剩余次数。顶部的 turbo 只表示服务模式。核对 A 的握手已省略本机路径。默认的 `bridge info` 结果含绝对路径，如需避免外发，在发送握手前将首条要求改成 `bridge read README.md`。依次测试三条只读指令，每次使用新的请求 ID。先取消一次审批，终端应无执行记录。再逐条批准，核对结果后确认发送，每条仅执行一次，读取应为 A-only。若同一会话有多条候选，应拒绝执行。无待确认结果时点「暂停 Turbo」再启动，发送新握手，不要复用旧回复或停止后端授权。
6. 有待确认结果时尝试切换项目，应被阻止。在同一标签页切到另一聊天，不应能确认上一条结果或停止另一项目的授权。回到 A，暂停后核对实际聊天消息，再确认恢复，不应重复执行或发送。停止 A 后在 B 独立握手，读取应为 B-only，最多三步。另测旧会话、错误序号、未授权路径及额度耗尽，均不得执行。需要重新测试时可重启测试服务并更新 Token。
7. 取消结果发送时，草稿不应被写入，结果应留在面板。若不打算发送，先停止授权，再点「已审阅结果 / 结束处理」。最后仅在测试注册表撤销 B，确认终端询问、B 文件仍在、A 的绑定未变。结束测试服务，恢复原服务后仅在原生弹窗更新连接信息。验收记录不要附 Token、私有路径或原始聊天内容。

## Gemini acceptance

在上面的隔离环境里，可让 A 使用 ChatGPT，B 使用 [Gemini](https://gemini.google.com/app)。只在两个专用测试聊天中操作。

1. 更新原脚本，确认已允许 Gemini 应用页面并刷新。普通新对话先发一句无敏感信息的问候。等地址变成 `/app/<16 位十六进制 ID>` 或 `/u/<数字>/app/<ID>`，再手动选择 B 并检查连接。核对 ChatGPT 仍绑定 A。分享链接和未保存的对话不能启动 Turbo。
2. 在 B 启动新握手，首条只要求 `bridge read README.md`，让模型只返回一个 JSON 代码块。等生成结束、代码块展开后识别。检查来源、参数和序号，先拒绝一次，再审批。确认读取到 B-only，且只消耗一次额度。
3. 分别测试有草稿、取消回传、发送后人工核对、切换对话后无法继续原会话。遇到输入框变化、内容不符或发送状态不明，先核对原聊天及草稿，必要时手动发送保留结果，不要重新执行。回到原对话后再确认送达。
