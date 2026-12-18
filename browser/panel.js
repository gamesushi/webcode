const grantMessages = {
    zh: {
        mode:'当前服务未开启 Turbo。请在本机启动 Turbo 并授权。',
        missing:'当前项目没有 Turbo 授权。请在本机为此项目单独授权。',
        stopped:'当前项目的 Turbo 授权已停止。请在本机重新授权后再启动会话。',
        expired:'当前项目的 Turbo 授权已过期。请在本机重新授权。',
        exhausted:'当前项目的 Turbo 次数已用完。请在本机重新授权。',
        invalid:'无法核实 Turbo 授权，请检查 Bridge 版本和连接。'
    },
    en: {
        mode:'Start Bridge in Turbo mode and grant access locally.',
        missing:'This project needs a local Turbo grant.',
        stopped:'Turbo was stopped for this project. Renew the grant locally.',
        expired:'Turbo expired for this project. Renew the grant locally.',
        exhausted:'No Turbo steps left for this project. Renew the grant locally.',
        invalid:'Cannot verify Turbo. Check the Bridge version and connection.'
    },
    ja: {
        mode:'ローカルで Bridge を Turbo モードで起動し、許可してください。',
        missing:'このプロジェクトにはローカルで Turbo の許可が必要です。',
        stopped:'このプロジェクトの Turbo は停止済みです。ローカルで再承認してください。',
        expired:'Turbo の期限が切れました。ローカルで再承認してください。',
        exhausted:'Turbo の残り回数がありません。ローカルで再承認してください。',
        invalid:'Turbo を確認できません。Bridge のバージョンと接続を確認してください。'
    }
};

function mountTurboPanel({body, adapter, BASE, getProjectId = () => null, getLanguage = () => 'zh',
                          onGrantStopped = () => {}}) {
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
        color:var(--fg, #f4c56a);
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

        el.addEventListener('click', async event => {
            if (!event.isTrusted || el.disabled) return;
            el.disabled = true;

            try {
                await handler();
            } catch (error) {
                status.textContent = error.grantIssue
                    ? grantMessages[getLanguage()][error.grantIssue]
                    : '错误：' + error.message;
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

    const detector = new CommandDetector();
    let recognized = null;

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
        getPage: () => location.pathname,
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

        confirmResult: text => confirm(
            '请检查结果中是否包含敏感信息。确认后将填入并发送到当前聊天。\n' +
            '取消会保留结果并暂停，可手动处理。\n\n' + text
        ),

        onStatus(message, state) {
            const s = state.session;
            if (!state.busy && !state.pending && (!s || ['STOPPED','COMPLETED'].includes(s.state))) {
                status.textContent = message;
                return;
            }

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
        if (!adapter.bindingKey(location.pathname)) {
            throw new Error('请先建立有固定地址的聊天并绑定项目，再启动 Turbo。');
        }
        if (controller.pending) throw new Error('请先核对并处理上次执行结果。');
        if (controller.session?.active()) {
            throw new Error('会话已启动。请识别当前回复。如需新握手，先点“暂停 Turbo”，无需停止后端授权。');
        }
        if (!confirm(
            '启动 Turbo Assisted？\n' +
            '每条指令仍需人工确认。' +
            '仅执行后端已授权的操作。'
        )) return;

        const info = await controller.start();

        resultBox.value = '';
        commandBox.value = '';
        recognized = null;
        detector.snapshot(adapter.rawBlocks());

        const handshake = [
            '启动 WebAgent Bridge Turbo Assisted 会话。',
            '当前会话 ID：' + info.session,
            '最大执行次数：' + info.maxSteps,
            '',
            '请使用 webagent.command JSON 协议。',
            '每条指令必须包含 type、session、seq、id、argv。',
            'session 必须等于当前会话 ID。',
            'seq 从 1 开始，每次执行后递增。',
            '每条指令使用新的唯一 id，不要复用历史会话的 id。',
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

    action('识别当前会话指令', async () => {
        const session = controller.session;

        if (!session?.active() ||
            session.state !== 'WAITING') {
            throw new Error('没有可用会话');
        }

        if (!controller.sameContext()) {
            controller.pause('聊天页面已切换');
            throw new Error('聊天页面已切换');
        }

        if (adapter.generating()) {
            throw new Error('请等待 AI 回复完成');
        }

        // A candidate must remain unchanged across both observations.
        const draft = commandBox.value;
        detector.reset();
        const first = detector.scan(adapter.rawBlocks(), session);
        if (first.status !== 'stabilizing') {
            const errors = {
                ambiguous:'当前会话有多条候选指令，已拒绝执行。请暂停 Turbo，重新启动并发送新握手。',
                unverified:'无法核实回复来源、可见性或时间，请检查助手的完整回复。',
                invalid:'请核对指令 ID、参数和序号。下一条序号应为 ' + (session.sequence + 1) + '。',
                waiting:'未找到本会话的新指令。请确认助手使用了最新握手中的会话 ID 和 JSON 代码块。'
            };
            throw new Error(errors[first.status] || '请重新核对指令。');
        }

        await controller.delay(detector.stableMs);
        if (controller.session !== session || !controller.sameContext() ||
            controller.busy || commandBox.value !== draft || adapter.generating()) {
            throw new Error('会话或输入已变化，请重新识别。');
        }
        const candidate = detector.scan(adapter.rawBlocks(), session);
        if (candidate.status !== 'ready') {
            throw new Error('指令发生变化或来源不明，请重新核对。');
        }
        commandBox.value = JSON.stringify(candidate.command, null, 2);
        recognized = commandBox.value;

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

        if (commandBox.value === recognized) {
            const current = detector.scan(adapter.rawBlocks(), controller.session);
            if (current.status !== 'ready' ||
                JSON.stringify(current.command, null, 2) !== recognized) {
                throw new Error('候选指令已变化或无法核实，请重新识别。');
            }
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

    const review = action('确认送达 / 恢复会话', async () => {
        if (!controller.pending) {
            throw new Error('没有待确认结果');
        }
        if (!controller.sameContext()) {
            throw new Error('请返回原聊天和项目核对结果。');
        }
        if (controller.session?.state === 'STOPPED') {
            if (confirm('请先自行保留所需内容。解除待确认状态？不会发送结果或标记送达。')) {
                controller.dismissStoppedResult();
                review.textContent = '确认送达 / 恢复会话';
            }
            return;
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
        if (!resultBox.value || !controller.sameContext()) {
            throw new Error('当前聊天和项目没有可复制的执行结果');
        }

        GM_setClipboard(resultBox.value);
    });

    action('暂停 Turbo', () => {
        controller.pause('已暂停，保留后端授权。处理完待确认结果后可重新启动并发送新握手。');
    });

    action('停止后端授权（需在本机重新授权）', async () => {
        const page = location.pathname;
        const pid = getProjectId();
        const result = await controller.stop();

        if (result.status !== 'stopped') {
            throw new Error('后端停止状态未确认');
        }

        status.textContent = grantMessages[getLanguage()].stopped;
        if (page === location.pathname && pid === getProjectId()) onGrantStopped();
        if (controller.pending) review.textContent = '已审阅结果 / 结束处理';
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
