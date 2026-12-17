function mountTurboPanel({body, panel, BASE, getProjectId = () => null}) {
    const section = document.createElement('div');

    section.style.cssText = `
        border-top:1px solid #555;
        margin-top:12px;
        padding-top:12px;
        display:flex;
        flex-direction:column;
        gap:8px;
    `;

    body.append(section);

    const heading = document.createElement('strong');
    heading.textContent = '⚡ Turbo Assisted';
    section.append(heading);

    const status = document.createElement('div');
    status.style.cssText = `
        color:#f4c56a;
        white-space:pre-wrap;
        font-size:12px;
    `;
    status.textContent = 'Turbo 未启动';
    section.append(status);

    function textarea(placeholder, readonly = false) {
        const el = document.createElement('textarea');

        el.placeholder = placeholder;
        el.readOnly = readonly;

        el.style.cssText = `
            width:100%;
            min-height:100px;
            box-sizing:border-box;
            background:#171717;
            color:#eee;
            border:1px solid #555;
            border-radius:6px;
            padding:8px;
            font-size:12px;
        `;

        section.append(el);
        return el;
    }

    function action(label, handler) {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = label;

        el.style.cssText = `
            padding:8px;
            background:#333;
            color:#eee;
            border:1px solid #555;
            border-radius:6px;
            cursor:pointer;
        `;

        el.addEventListener('click', async () => {
            if (el.disabled) return;
            el.disabled = true;

            try {
                await handler();
            } catch (error) {
                status.textContent =
                    '错误：' + error.message;
            } finally {
                el.disabled = false;
            }
        });

        section.append(el);
        return el;
    }

    const commandBox = textarea(
        '粘贴或识别当前会话的 JSON 指令'
    );

    const resultBox = textarea(
        '执行结果将在这里保留',
        true
    );

    const adapter = new ChatGPTAdapter({
        doc: document,
        panel
    });

    const detector = new CommandDetector();

    const client = new BridgeClient({
        baseURL: BASE,
        transport: createGMTransport(
            GM_xmlhttpRequest
        ),
        getToken: () => GM_getValue('token', ''),
        getProjectId
    });

    const diagnostics = new TurboDiagnostics({
        limit: 200
    });

    const controller = new TurboController({
        diagnostics,
        adapter,
        client,
        createSession: options =>
            new TurboSession(options),

        confirmCommand: async ({
            project,
            command,
            previousDelivery
        }) => {
            const sections = [];

            if (previousDelivery) {
                sections.push(
                    '【上一条执行结果】',
                    '序号：' + previousDelivery.sequence,
                    '指令：' + previousDelivery.commandId,
                    '',
                    '请核对以下结果已发送到当前聊天：',
                    previousDelivery.result,
                    '',
                    '确认后将同时确认上一条结果，',
                    '并授权执行下面的新指令。',
                    ''
                );
            }

            sections.push(
                '【下一条待执行指令】',
                '请核对指令来源及全部执行参数。',
                '',
                '项目：' + project,
                '',
                JSON.stringify(command, null, 2)
            );

            return confirm(sections.join('\n'));
        },

        onStatus(message, state) {
            const s = state.session;

            status.textContent = [
                message,
                state.pending
                    ? '结果：等待人工确认送达'
                    : '结果：无待确认结果',
                s ? '状态：' + s.state : '',
                s ? '次数：' + s.sequence +
                    ' / ' +
                    (s.sequence + s.remaining) : '',
                s ? '剩余时间：' +
                    s.expiresIn + ' 秒' : ''
            ].filter(Boolean).join('\n');
        },

        onResult(text) {
            resultBox.value = text;
        }
    });

    action('启动 Turbo / 复制握手消息', async () => {
        if (!confirm(
            '启动 Turbo Assisted？\n' +
            '每条指令仍需人工确认。' +
            '仅执行后端已授权的操作。'
        )) return;

        const info = await controller.start();

        detector.snapshot(adapter.rawBlocks());

        const handshake = [
            '启动 WebAgent Bridge Turbo Assisted 会话。',
            '当前会话 ID：' + info.session,
            '当前项目：' + info.project,
            '最大执行次数：' + info.maxSteps,
            '',
            '请使用 webagent.command JSON 协议。',
            '每条指令必须包含 type、session、seq、id、argv。',
            'session 必须等于当前会话 ID。',
            'seq 从 1 开始，每次执行后递增。',
            '每轮只输出一个待执行的 JSON 代码块。',
            '只使用后端已授权的结构化操作。',
            '不要请求凭证、任意 Shell 或外部路径。',
            '等待执行结果后再生成下一条指令。',
            '任务完成后停止生成指令。',
            '',
            '现在先执行 bridge info。'
        ].join('\n');

        GM_setClipboard(handshake);

        controller.ready();

        status.textContent =
            '会话已启动。\n' +
            '握手消息已复制，请粘贴到聊天框发送。';
    });

    action('识别当前会话指令', () => {
        const session = controller.session;

        if (!session?.active() ||
            session.state !== 'WAITING') {
            throw new Error('没有可用会话');
        }

        if (location.href !== controller.page) {
            controller.pause('聊天页面已切换');
            throw new Error('聊天页面已切换');
        }

        if (adapter.generating()) {
            throw new Error('请等待 AI 回复完成');
        }

        const candidates = new Map();

        for (const block of adapter.rawBlocks()) {
            const cmd = detector.parse(block.text);

            if (!cmd ||
                cmd.session !== session.id ||
                detector.baseline.has(cmd.id) ||
                session.seen.has(cmd.id)) {
                continue;
            }

            try {
                session.validate(cmd);
            } catch {
                continue;
            }

            candidates.set(
                JSON.stringify(cmd),
                cmd
            );
        }

        if (candidates.size !== 1) {
            throw new Error(
                candidates.size === 0
                    ? '未找到有效指令，请手动粘贴'
                    : '发现多个候选指令，请手动选择'
            );
        }

        commandBox.value = JSON.stringify(
            candidates.values().next().value,
            null,
            2
        );

        status.textContent =
            '候选指令已识别，请人工核对来源及参数。';
    });

    action('审批并执行 / 合并确认', async () => {
        const command = detector.parse(
            commandBox.value
        );

        if (!command) {
            throw new Error('JSON 指令无效');
        }

        if (detector.baseline.has(command.id)) {
            throw new Error('拒绝执行历史指令');
        }

        const output =
            await controller.executeAssisted(command, {
                confirmPreviousDelivery:
                    Boolean(controller.pending)
            });

        if (output.status === 'submitted') {
            commandBox.value = '';
        }
    });

    action('确认送达 / 恢复会话', async () => {
        if (!controller.pending) {
            throw new Error('没有待确认结果');
        }

        const recovering =
            controller.session?.state === 'PAUSED';

        if (
            recovering &&
            !controller.canRecoverDelivery()
        ) {
            throw new Error(
                '当前会话不能安全恢复，请复制并保留结果。'
            );
        }

        if (!confirm(
            '请确认以下执行结果已经正确发送到当前聊天：' +
            '\n\n' + controller.pending +
            '\n\n' +
            (recovering
                ? '确认后尝试恢复当前会话。'
                : '确认后解除待确认状态。')
        )) return;

        if (recovering) {
            await controller.recoverAfterDelivery(true);
        } else {
            controller.acknowledgeResult();
        }
    });

    action('复制执行结果', () => {
        if (!resultBox.value) {
            throw new Error('没有执行结果');
        }

        GM_setClipboard(resultBox.value);
    });

    action('暂停 Turbo', () => {
        controller.pause('用户暂停');
    });

    action('停止后端授权', async () => {
        const result = await controller.stop();

        if (result.status !== 'stopped') {
            throw new Error('后端停止状态未确认');
        }

        status.textContent = '后端授权已停止';
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' &&
            (
                controller.busy ||
                controller.session?.active()
            )) {
            controller.pause('Escape 紧急暂停');
        }
    });

    // Independent diagnostics panel.
    const diagnosticSection =
        document.createElement('details');

    diagnosticSection.style.cssText =
        'margin-top:10px;padding-top:8px;border-top:1px solid #8885';

    const diagnosticSummary =
        document.createElement('summary');

    diagnosticSummary.textContent = 'Diagnostics (0)';

    diagnosticSummary.style.cssText =
        'cursor:pointer;font-weight:600;font-size:12px';

    const diagnosticOutput =
        document.createElement('textarea');

    diagnosticOutput.readOnly = true;
    diagnosticOutput.placeholder = '暂无诊断记录';

    diagnosticOutput.setAttribute(
        'aria-label',
        'Turbo diagnostics'
    );

    diagnosticOutput.style.cssText = [
        'display:block',
        'width:100%',
        'height:180px',
        'box-sizing:border-box',
        'margin:8px 0',
        'padding:6px',
        'resize:vertical',
        'font:11px monospace',
        'background:#111',
        'color:#ddd',
        'border:1px solid #666',
        'border-radius:4px'
    ].join(';');

    const diagnosticActions =
        document.createElement('div');

    diagnosticActions.style.cssText =
        'display:flex;gap:6px;margin-bottom:6px';

    const copyDiagnostics =
        document.createElement('button');

    copyDiagnostics.type = 'button';
    copyDiagnostics.textContent = '复制日志';

    copyDiagnostics.addEventListener('click', () => {
        const text = diagnostics.format();
        if (text) GM_setClipboard(text);
    });

    const clearDiagnostics =
        document.createElement('button');

    clearDiagnostics.type = 'button';
    clearDiagnostics.textContent = '清空日志';

    clearDiagnostics.addEventListener('click', () => {
        diagnostics.clear();
    });

    for (const button of [
        copyDiagnostics,
        clearDiagnostics
    ]) {
        button.style.cssText =
            'flex:1;padding:6px;cursor:pointer;font-size:12px';

        diagnosticActions.append(button);
    }

    diagnosticSection.append(
        diagnosticSummary,
        diagnosticOutput,
        diagnosticActions
    );

    diagnostics.subscribe(entries => {
        diagnosticSummary.textContent =
            'Diagnostics (' + entries.length + ')';

        diagnosticOutput.value =
            diagnostics.format();

        diagnosticOutput.scrollTop =
            diagnosticOutput.scrollHeight;
    });

    body.append(diagnosticSection);

    return controller;
}
