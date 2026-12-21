# WebCode — Codex 开发交接 / Engineering handoff

更新于 2026-12-21。当前 Git 基线为 `87b93ec`（浏览器 0.4.1.4、Bridge 0.4.1.0）。

### 当前本地候选版为浏览器 0.4.2.2、Bridge 0.4.2.0（Alpha）

0.4.2.2 新增三语审批、按状态显示操作和隐私发布检查。未安装到现有测试对话，切勿清除原面板待审结果。发布前须核实 Git 提交身份、复测新版浏览器，并按 [RELEASE.md](RELEASE.md) 检查发布包。旧版同名发布脚本现仅作本地检查。许可证已选 MIT。

上一次实测时，Chrome 中的 ChatGPT 和 Gemini 均已加载 0.4.2.1，后端为 0.4.2.0。两个已保存的测试对话分别绑定 A、B。实测切换对话会清除旧授权提示，返回后绑定保留。网页输入框获得焦点时边缘面板收起，固定面板保持展开。两个项目均完成只读续期，复查时各剩 20 次。A 曾在浏览器超时，终端批准后检查连接恢复原绑定。两个专用对话各发了一条握手，WebCode 均识别出本会话序号 1 的 README 只读指令。两站点分别取消过一次执行审批，面板均显示等待中、0/20、无待确认结果。人工批准后两个原面板均显示 1/20。ChatGPT 的 A 和 Gemini 的 B 各有一条请求编号匹配的结果消息，分别读到 A-only、B-only。临时标签页重新打开两个已保存对话，仍各有一条结果，检查连接均显示剩余 19 次。原面板保留待人工确认送达的结果，不要重跑。授权有效期为 30 分钟，继续前核对当前会话和授权。详见 [PROGRESS.md](PROGRESS.md)。

## 1. 产品定位与已确认决策

WebCode 是轻量的 Web-to-Local 编程工具：用户在网页 AI 对话中讨论与开发本地项目，由本地 Python Bridge 和 Tampermonkey userscript 完成人工审阅的指令执行与结果回传。当前支持 ChatGPT，并试验 Gemini 网页适配。项目名 WebCode，保留现有 logo。

- 先把 WebCode 本身（项目 A）做成实用工具，再用它开发真实的项目 B；B 暴露的工具缺陷和需求回到 A 修复，B 的业务逻辑留在 B。在独立 Git 仓库和独立聊天绑定中工作。
- 当前采用 Tampermonkey + Python 标准库，后续再评估原生浏览器扩展/Native Messaging；不为切换技术栈而重写稳定功能。
- 右边缘自动隐藏面板是当前选定方案。此前三栏停靠实验侵占网页空间、遮挡对话或无法安全停靠；不要默认修改 ChatGPT 主页面布局。固定浮动模式为可选。
- 内嵌终端已延期：焦点冲突、输入延迟、连接和 CSP 问题；现阶段使用独立原生 Terminal 窗口与 Chrome 并排。实验源文件保留，发布版不挂载终端。
- 普通用户界面聚焦项目、连接状态、当前指令、明确审批、执行结果和暂停/停止；诊断日志保留在 developer mode；不要把调试按钮、三语混排或内部状态码强加给正常用户。
- Turbo Assisted 的目标是减少重复操作，不是任意 Shell 无人值守执行。安全边界见 AGENTS.md。

## 2. 当前可用基线

| 组件 | 版本 / 状态 |
| --- | --- |
| Bridge Python backend | 0.4.2.0 |
| Tampermonkey browser | 0.4.2.2，待安装验收 |
| 项目路由与本地审批 | 按项目 ID 路由，面板续期校验服务实例和原授权 ID |
| 产品阶段 | Alpha，适合受控试用；尚非稳定发行 |

历史里程碑：0.1–0.2 本地命令和手动结果回传；0.3 结构化读写、SHA-256 冲突保护和备份；0.3-dev.4.6–4.7 模块化 Turbo、剪贴板插入/校验、自动结果提交、合并审批和结果恢复；0.4 品牌与 UI、终端实验、边缘自动隐藏；0.4.1.0 多项目；0.4.1.1 Token 和项目登记改用原生输入对话框，避免焦点进入聊天编辑器。

已实现：
- 随机本地 Token、loopback HTTP、strict/standard/turbo 模式；严格参数校验，默认 shell=False。
- 项目信息/列表/文本读取、创建/替换/精确补丁，路径安全检查、写入内容哈希与备份。
- Turbo 会话顺序、请求去重、时间和步数限制、授权路径、确认、暂停、停止、结果保留及显式恢复。
- 真实浏览器此前验证了连续只读操作、自动提交结果、恢复后继续执行。这些是历史版本记录，当前候选版有待实测。
- 在已绑定聊天申请或续期固定只读权限，终端确认后替换该项目的内存授权，旧会话须重新握手。该权限只含项目信息和读取 README.md，共 20 次、30 分钟。
- 本地持久化项目注册表、每个聊天的项目绑定、项目改名和撤销授权（不删除项目文件）；初始项目 CLI 授权；注册/改名/移除需要本地终端确认。
- 项目 ID 来自客户端绑定而不是 AI 指令，服务端路由、去重与 Turbo 权限按项目区分；这不是操作系统沙箱。
- 外壳含工作台/历史/设置、主题、语言、边缘自动隐藏和固定浮动；诊断日志移入 developer mode。未实现的历史页入口已隐藏，Turbo 界面、审批及新消息按所选语言显示。
- 新版 Token 输入通过可信点击触发原生 prompt；取消/空白保留原值，旧值不预填。弹窗是明文显示。项目新增使用两个 prompt。

## 3. 源码地图（优先编辑源文件，不直接编辑生成文件）

- `bridge.py`：CLI、HTTP、鉴权、审批、按 project_id 路由、缓存。
- `project_registry.py`：项目注册表及持久化；默认 ~/.webcode/projects.json，文件权限 0600。
- `security.py` / `operations.py` / `editor.py`：路径与文件校验、结构化读写、哈希冲突控制和备份。
- `turbo.py`：授权范围、额度、TTL 和撤销。
- `browser/session.js` / `detector.js`：会话状态机、协议及候选识别。
- `browser/adapter.js` / `client.js`：ChatGPT 与 Gemini 的网址、绑定键和 DOM/编辑器适配、本地 HTTP。
- `browser/controller.js` / `panel.js` / `diagnostics.js`：Turbo 人工审批执行流、面板、脱敏有界诊断。
- `browser/ui/app.js` / `layout.js` / `styles.css`、`assets/logo.svg`：WebCode 外壳、项目选择、语言和布局。
- `build_webcode.py`：组装当前唯一发布 userscript `webcode.user.js`。旧 bridge.user.js、bridge.generated.user.js、bridge.legacy.user.js 和 build_browser.py 为历史兼容/构建输入，别把它们误当成当前发布入口；当前 builder 从 legacy 取 metadata。
- `terminal_service.py` / `terminal_realtime.py` / `browser/ui/terminal.js` / `TERMINAL_ALPHA3.md` / npm 依赖：延期实验，非当前主构建。
- `tests/`：Python unittest 与 Node 原生 test；`MULTIPROJECT.md` 为多项目协议与启动指南。

## 4. 接手第一步（P0）

1. 核对本地 Git 状态和版本，保留未提交改动。先查看最新进度和候选版验收步骤。
2. 运行以下验证（Node 版本应支持 node --test，Python 3；当前主构建不需要 npm install）：

```sh
python3 build_webcode.py
node --check webcode.user.js
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -v
git diff --check
git status --short
```

最近记录为浏览器 0.4.2.2 的 Node 226/226、Python 50/50。Python 套件中的 test_browser_client_roundtrip 通过 Node 调用浏览器客户端和控制器，连接临时 Bridge，模拟审批和网页发送。没有 Node 时该项跳过。延期的终端测试仍有 forkpty 弃用警告。

3. 在 macOS + Chrome + Tampermonkey 实测（提供清晰步骤给用户；未执行的项目标记 pending）：
   - 只启用一个 WebCode userscript，确认版本；启动 Bridge（先用 disposable 项目或明确指定的项目、standard 模式），设置 Token、检查连接。Token 输入、Cmd+V、取消、空白、旧值不回显、错误 Token/刷新/重新连接；聊天框不应出现 Token 或项目路径。
   - 两个测试项目 A/B，分别建立聊天绑定，检查项目名与根目录，读取同名但内容不同的测试文件；切换/刷新/新聊天/旧聊天/注册取消/撤销项目；活动会话及待确认结果时拒绝切换。
   - 启用各自窄范围 Turbo 只读授权，测试连续 3 次执行、拒绝错误项目/旧会话/路径/额度、取消审批、暂停/恢复/停止；结果不会重复执行或误送别的聊天。实际写入测试仅用明确授权的测试文件。
   - 边缘面板自动隐藏、固定、调整宽度、不同窗口与主题；不改变原页面布局，不覆盖用户草稿；语言一次仅显示所选语言。
4. 修复本次发现的错误后更新 PROGRESS.md、测试、README；有用户确认再标为实测通过。暂不开始终端重写或大规模功能扩展。

## 5. 未解决问题 / 风险

- 0.4.2.1 已核实网页输入焦点与面板模式。两站点各完成一次只读续期、握手、指令识别、取消审批、人工批准读取和结果回传。仍需验证连续执行、草稿保护、暂停恢复及跨标签页旧授权失效。
- ChatGPT 和 Gemini DOM 会调整且虚拟化；历史指令、用户消息和未知来源不得被当作可信 AI 指令。一些旧选择器失效过。
- 结果提交可观察到编辑器清空，但独立可靠送达证明不足，仍需人工确认；页面刷新可能丢失留存结果和状态。不能静默重试未知执行结果。
- 当前 Turbo 识别和审批仍需用户动作；需复测三语、操作显隐与错误提示，历史记录尚未实现。
- 标准服务使用 HTTPServer，审批可能阻塞请求；缓存未设大小上限、输出截断发生在捕获之后，超时可能不能终止所有后代进程。并发、多标签页执行互斥和项目生命周期需进一步审计。
- 备份恢复机制、完整原子性、并发写入保护仍待完善；项目注册隔离不是 OS sandbox，任意已获批准程序仍有本地账户权限。
- 项目配置只在本机，凭证和备份不入 Git；不要把真实 Token、授权文件、路径、聊天数据写入测试或发布文档。
- 终端历史实验不是发布功能；不要为接入本地 WebSocket 关闭或绕过网页安全策略。

## 6. 后续路线

详见 ROADMAP.md 末尾当前优先级。先实测与真实项目试用，再优化 UX/错误恢复/安全/发布，最后再单独评估终端与扩展。版本编号与发布时间为建议，不是已实现功能。

## 7. Codex 开工提示词

请接手 gamesushi/webcode 的 main 分支。先读 AGENTS.md、HANDOFF.md、ROADMAP.md、PROGRESS.md、README.md、MULTIPROJECT.md，并以当前代码为准确认版本及 Git 状态。第一阶段完成 0.4.2.2 候选版的真实使用验收、全量自动化回归和明确的 P0 缺陷修复；保留现有架构、边缘自动隐藏方案、多项目绑定和人工审批，终端暂缓。按小批次修改源码并重建 webcode.user.js，新增针对性测试，记录真实已通过与待人工验证的项目。每次完成后更新 PROGRESS.md 与相关文档、提供 diff/测试结果；未经授权不要推送、删除、安装依赖、改变本地项目权限或读取凭据。无法在当前环境实测 Chrome 时，不得宣称实测完成，给出用户可执行的验收步骤。
