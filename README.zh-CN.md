# WebCode

[English](README.md) · **简体中文** · [日本語](README.ja.md)

WebCode 通过经过身份验证的本地 Python 服务和 Tampermonkey 用户脚本，将网页 AI 对话连接到本地开发项目。支持 ChatGPT 和实验性的 Gemini 网页适配，无需单独的 LLM API Key。

工作台默认在右侧边缘自动隐藏，也可固定显示。请将原生终端与浏览器并排使用，内嵌终端实验已延期。

## 当前状态

- 浏览器脚本为 **0.4.2.2 Alpha**，Python Bridge 为 **0.4.2.0**。
- ChatGPT 支持 `/c/…` 下已保存的对话。
- Gemini 实验性支持 `/app/<16 位十六进制 ID>` 和 `/u/<数字>/app/<ID>` 下的普通已保存对话。临时对话、分享链接和 Gem 专用路径不在当前支持范围内。
- 工作台、审批提示、新握手和新结果标题均支持中、英、日三语。已经生成的消息和技术日志保留原文。

## 安装与连接

需要 Python 3、Chrome 或兼容浏览器，以及 Tampermonkey。建议安装 Git。当前构建使用 Python 标准库和原生 JavaScript，无需 npm 依赖。

1. 克隆仓库并进入目录。

   ```sh
   git clone https://github.com/gamesushi/webcode.git
   cd webcode
   python3 build_webcode.py
   ```

2. 将 [webcode.user.js](webcode.user.js) 导入 Tampermonkey。这是当前安装脚本。仅启用一份 WebCode，并允许其在支持的网站运行。
3. 在原生终端启动 Bridge，将示例路径替换为自己的项目目录。

   ```sh
   python3 bridge.py --project /absolute/path/to/project --mode standard
   ```

4. 打开 [ChatGPT](https://chatgpt.com/) 或 [Gemini](https://gemini.google.com/app)。进入 WebCode 设置，选择「设置 / 更新 Token」。仅在原生弹窗中输入终端显示的会话 Token。弹窗中为明文显示，请勿粘贴到聊天框。
5. 点击「检查连接」，在工作台选择项目，即使列表中只有一个项目也需选择。再次检查连接，核对目录和服务模式。

当前面板在 standard 模式下支持连接和项目列表检查。指令执行使用 Turbo Assisted，需要本地授予限定范围的权限。可按[隔离只读测试步骤](MULTIPROJECT.md#chrome-acceptance)试用。

离线时也可在「设置」查看当前脚本版本。选定项目并成功检查连接后，旁边会显示 Bridge 版本。若提示无法连接，请在终端核对服务和端口 8765，再点击「检查连接」。

### 申请只读权限

启动 Bridge 时将 `--mode standard` 改为 `--mode turbo`，更新 Token 并在已保存的对话中绑定项目。点击「申请 / 续期 Turbo（只读）」，核对项目目录和终端中的注册表路径。默认注册表显示 `production`，其他注册表显示 `custom`。

在本机终端批准后，**该项目所有聊天共用的内存授权会被替换**，原写入权限也会失效。新授权仅允许 `bridge info` 和 `bridge read README.md`，30 分钟内合计 20 次。批准后需重新握手。超时后先检查终端和连接状态，详见[续期验收](MULTIPROJECT.md#grant-acceptance)。

## 升级

先保存草稿和待确认结果，再更新仓库、重新构建，并用 `webcode.user.js` 替换原 Tampermonkey 条目。确认版本为 0.4.2.2，然后刷新聊天页面。原有 ChatGPT 绑定和 Token 存储会保留。重启 Bridge 会生成新 Token，需要在原生弹窗重新输入。

## Turbo Assisted 使用流程

面板按当前步骤显示操作。展开「管理项目」可添加、改名、移除或刷新项目。先点「启动并复制握手」，再点「识别指令」和「审批并执行」。如需手动输入，可展开 JSON 输入框。展开「上次结果」可复制内容。提交后可「确认送达」。「会话选项」中可停止该项目所有聊天的授权。

1. 使用地址固定的已保存对话。Gemini 新对话先发送一句无敏感信息的问候，等生成固定地址后再选择项目。确认所选项目有有效的 Turbo 授权。
2. 启动 Turbo，审阅复制的握手消息后发送。握手省略本地根目录。仅授权读取 README.md 时，首条要求为 `bridge read README.md`。其他授权默认先请求 `bridge info`，其结果可能包含绝对路径。发送前也需检查文件内容。
3. 等待助手回复完成，展开 JSON 代码块，识别一条新指令。识别会检查来源、消息标识及两秒内的稳定性。若页面结构不受支持，手动粘贴 JSON 前先核对原始回复。
4. 检查项目、序号、唯一请求 ID 和全部参数，再批准执行。
5. 检查结果是否包含敏感信息。单独确认后，脚本会填入、核对并提交到原聊天。取消会暂停会话并保留结果。若预览截断，请取消后在面板查看完整结果。
6. 核对结果已出现在聊天中，再确认送达。输入框清空本身不能证明送达。发送状态不明时，先检查聊天和草稿，再决定是否手动发送保留结果。不要仅为重新发送输出而重复执行指令。

没有待确认结果时，可暂停并重新启动以生成新握手。停止后端授权会撤销该项目在所有聊天中的授权，需在本地重新授权后才能继续。仅生成新握手或更新 Token 无法恢复授权。请回到原聊天和原项目审阅、恢复成功的待确认结果。如不准备发送结果，可停止授权后结束结果处理，不标记送达。

## 项目与审批

每个聊天都需明确绑定项目。Gemini 绑定与 ChatGPT 独立，并区分账号数字路径或默认路径。切换账号后请核对绑定。两个网站共用本地 Bridge Token 和项目注册表。同一项目的不同聊天共用额度与撤销状态。

- `strict` 对每条新指令要求终端审批。
- `standard` 仅对完全匹配的 `pwd`、`ls` 和 `ls -la` 免除终端审批。
- `turbo` 允许执行本地明确授权的结构化操作，并限定精确路径、操作类型、次数和有效期。浏览器仍要求指令审批和结果审阅。任意 Shell 指令不能自动执行。

通过浏览器注册、改名或移除项目时，均需本地终端批准。移除仅撤销授权，保留项目文件。配置、路由和验收步骤见 [MULTIPROJECT.md](MULTIPROJECT.md)。

## 结构化操作

| 指令 | 用途 |
| --- | --- |
| `bridge info` | 项目信息 |
| `bridge list [path]` | 有数量限制的文件列表 |
| `bridge read PATH` | UTF-8 文本和 SHA-256 |
| `bridge create PATH CONTENT` | 仅在文件不存在时创建 |
| `bridge replace PATH SHA256 CONTENT` | 核对预期哈希后替换整个文件 |
| `bridge patch PATH SHA256 OLD_TEXT NEW_TEXT` | 核对哈希后替换唯一的精确匹配文本 |

写操作需终端审批，除非已被限定范围的 Turbo 授权明确覆盖。成功修改会将原内容保存在 Git 忽略的备份目录中。尚未实现备份恢复，外部并发编辑仍有限制。

## 安全与限制

Bridge 仅监听本机回环地址，并通过随机 Token 验证请求。不要将凭证、本地项目注册表或备份提交到 Git 或聊天。项目路由不提供操作系统级沙箱。获准运行的程序具有本地账户权限。请检查指令及输出，避免无人值守运行。

DOM 检查无法证明消息真实性，结果送达仍需人工确认。刷新页面可能丢失会话状态和待确认结果。持久历史和跨标签页执行锁尚未完善。输出在捕获后才截断，超时可能无法终止后代进程。

## 验证与开发

**0.4.2.2 Alpha** 已通过 226 项 Node 测试、50 项 Python 测试和生成脚本语法检查。延期的终端实验仍有 forkpty 弃用警告。新版界面尚待 Chrome 实测。

**0.4.2.1 实测基线** · ChatGPT 和 Gemini 各在独立项目完成一次人工批准的 README 读取。重新打开后，各有一条匹配结果，服务端额度分别从 20 降到 19。连续执行、写入与异常恢复仍待实测。详见[验收步骤](MULTIPROJECT.md#chrome-acceptance)和[验证记录](PROGRESS.md)。

参与开发前，请阅读 [AGENTS.md](AGENTS.md)、[HANDOFF.md](HANDOFF.md)、[ROADMAP.md](ROADMAP.md)、[PROGRESS.md](PROGRESS.md) 和 [MULTIPROJECT.md](MULTIPROJECT.md)。先修改源码，再重新构建用户脚本。

```sh
python3 build_webcode.py
node --check webcode.user.js
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -v
git diff --check
```

`browser/adapter.js` 提供 ChatGPT 与 Gemini 适配器。session、detector、client、controller、panel 和 diagnostics 模块处理共用流程，`browser/ui/` 提供工作台。`bridge.py` 和 `project_registry.py` 提供本地服务与路由，结构化操作由 `security.py`、`operations.py`、`editor.py` 和 `turbo.py` 实现。

## 许可证

[MIT 许可证](LICENSE) · [参与贡献](CONTRIBUTING.md) · [安全与隐私](SECURITY.md) · [第三方说明](THIRD_PARTY_NOTICES.md) · [发布与回退](RELEASE.md)
