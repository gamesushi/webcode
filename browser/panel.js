function mountTurboPanel({body, adapter, BASE, getProjectId = () => null, getLanguage = () => 'zh',
                          onGrantStopped = () => {}, onGrantApproved = () => {}}) {
    const t = key => turboText(getLanguage(), key);
    const grant = key => readOnlyGrantText[getLanguage()][key];
    const node = (parent, tag, name) => {
        const el = document.createElement(tag);
        if (name) el.className = name;
        parent.append(el);
        return el;
    };
    const section = node(body, 'div', 'turbo');
    // Keep manual JSON editing and clipboard actions out of host chat shortcuts.
    for (const type of ['keydown','keyup','beforeinput','input','paste','cut','copy']) {
        section.addEventListener(type, event => {
            if (event.key !== 'Escape') event.stopPropagation();
        });
    }
    const header = node(section, 'div', 'turbo-header');
    node(header, 'strong').textContent = 'Turbo';
    const meter = node(header, 'span', 'step-count');
    const status = node(section, 'div', 'turbo-status');
    status.style.cssText = 'color:var(--fg)';
    status.setAttribute('role', 'status');
    let feedback = () => t('idle');
    function show(value) {
        feedback = typeof value === 'function' ? value : () => t(value);
        status.textContent = feedback();
    }
    function fail(key) {
        throw Object.assign(new Error(key), {panelKey:key});
    }

    function action(parent, key, handler) {
        const el = node(parent, 'button');
        el.type = 'button';
        el.textContent = key === 'grant' ? grant('label') : t(key);
        el.setAttribute('data-action', key);
        el.addEventListener('click', async event => {
            if (!event.isTrusted || el.disabled) return;
            if (controller.busy && !['pause','copy','copyLog','clearLog'].includes(key)) return;
            el.disabled = true;
            try {
                await handler();
            } catch (error) {
                if (error.grantIssue) show(() => grantMessages[getLanguage()][error.grantIssue]);
                else show(error.panelKey || turboFeedback(error.message, error.code));
            } finally {
                el.disabled = false;
                render();
            }
        });
        return el;
    }

    const commandDetails = node(section, 'details', 'command');
    const commandTitle = node(commandDetails, 'summary');
    const commandBox = node(commandDetails, 'textarea');
    commandBox.spellcheck = false;
    commandBox.addEventListener('input', () => render());
    const result = node(section, 'details', 'result');
    const resultTitle = node(result, 'summary');
    const resultBox = node(result, 'textarea');
    resultBox.readOnly = true;
    const main = node(section, 'div', 'turbo-actions');
    const more = node(section, 'details', 'options');
    const moreTitle = node(more, 'summary');

    const detector = new CommandDetector();
    let recognized = null;

    const client = new BridgeClient({
        baseURL: BASE,
        transport: createGMTransport(
            GM_xmlhttpRequest
        ),
        getToken: () => GM_getValue('token', ''),
        getProjectId, getLanguage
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
                sections.push(t('previous'), 'seq ' + previousDelivery.sequence,
                    'id ' + previousDelivery.commandId, previousDelivery.result, t('both'), '');
            }
            sections.push(t('next'), t('project') + ' · ' + project, JSON.stringify(command, null, 2));
            return confirm(sections.join('\n'));
        },
        confirmResult: text => confirm(t('send') + '\n\n' + text),
        onStatus(message) {
            show(turboFeedback(message));
            render();
        },
        onResult(text) {
            resultBox.value = text;
            result.open = true;
            render();
        }
    });

    const grantButton = action(main, 'grant', async () => {
        if (controller.busy || controller.pending || controller.session?.active()) {
            show(() => grant('busy'));
            return;
        }
        try {
            if (!adapter.bindingKey(location.pathname) || !client.projectId()) {
                show(() => grant('bind'));
                return;
            }
        } catch {
            show(() => grant('bind'));
            return;
        }
        try {
            let reviewed;
            const outcome = await controller.requestReadOnlyGrant(health => {
                if (!confirm([health.environment, health.project, '', grant('review')].join('\n'))) return false;
                reviewed = health;
                show(() => grant('waiting'));
                return true;
            });
            if (outcome === 'granted') {
                onGrantApproved(reviewed);
                commandBox.value = resultBox.value = '';
                recognized = null;
            }
            if (outcome !== 'cancelled') show(() => grant(outcome));
        } catch (error) {
            show(() => grant(error.code === 'APPROVAL_DENIED' ? 'denied' : 'uncertain'));
        }
    });
    grantButton.setAttribute('data-read-only-grant', '');

    const start = action(main, 'start', async () => {
        if (!adapter.bindingKey(location.pathname)) fail('saved');
        if (controller.pending) fail('pending');
        if (controller.session?.active()) fail('active');
        if (!confirm(t('startPrompt'))) return;

        const info = await controller.start();

        resultBox.value = '';
        commandBox.value = '';
        recognized = null;
        detector.snapshot(adapter.rawBlocks());

        commandDetails.open = result.open = more.open = false;
        GM_setClipboard(turboHandshake(getLanguage(), info));
        controller.ready();
        show('started');
    });

    const detect = action(main, 'detect', async () => {
        const session = controller.session;

        if (!session?.active() ||
            session.state !== 'WAITING') {
            fail('expired');
        }

        if (!controller.sameContext()) {
            controller.pause();
            fail('wrongChat');
        }

        if (adapter.generating()) {
            fail('composer');
        }

        // A candidate must remain unchanged across both observations.
        const draft = commandBox.value;
        detector.reset();
        const first = detector.scan(adapter.rawBlocks(), session);
        if (first.status !== 'stabilizing') {
            if (first.status === 'invalid') {
                show(() => t('invalid') + (session.sequence + 1));
                return;
            }
            fail(['ambiguous', 'unverified', 'waiting'].includes(first.status) ? first.status : 'changed');
        }

        await controller.delay(detector.stableMs);
        if (controller.session !== session || !controller.sameContext() ||
            controller.busy || commandBox.value !== draft || adapter.generating()) {
            fail('changed');
        }
        const candidate = detector.scan(adapter.rawBlocks(), session);
        if (candidate.status !== 'ready') {
            fail('changed');
        }
        commandBox.value = JSON.stringify(candidate.command, null, 2);
        recognized = commandBox.value;

        commandDetails.open = true;
        show('recognized');
    });

    const execute = action(main, 'execute', async () => {
        const command = detector.parse(
            commandBox.value
        );

        if (!command) {
            fail('json');
        }

        if (detector.baseline.has(command.id)) {
            fail('history');
        }

        if (commandBox.value === recognized) {
            const current = detector.scan(adapter.rawBlocks(), controller.session);
            if (current.status !== 'ready' ||
                JSON.stringify(current.command, null, 2) !== recognized) {
                fail('changed');
            }
        }

        const output =
            await controller.executeAssisted(command, {
                confirmPreviousDelivery:
                    Boolean(controller.pending)
            });

        if (output.status === 'submitted') {
            commandBox.value = '';
            commandDetails.open = result.open = false;
        }
    });

    const review = action(main, 'review', async () => {
        if (!controller.pending) {
            fail('noResult');
        }
        if (!controller.sameContext()) {
            fail('wrongChat');
        }
        if (controller.session?.state === 'STOPPED') {
            if (confirm(t('discard'))) {
                controller.dismissStoppedResult();
                result.open = false;
            }
            return;
        }

        const recovering =
            controller.session?.state === 'PAUSED';

        if (
            recovering &&
            !controller.canRecoverDelivery()
        ) {
            fail('noRecovery');
        }

        if (!confirm([t('delivered'), controller.pending, t(recovering ? 'recover' : 'review')].join('\n\n'))) return;

        if (recovering) {
            await controller.recoverAfterDelivery(true);
        } else {
            controller.acknowledgeResult();
        }
        result.open = false;
    });

    const copy = action(result, 'copy', () => {
        if (!resultBox.value || !controller.sameContext()) {
            fail('noResult');
        }

        GM_setClipboard(resultBox.value);
    });

    const pause = action(main, 'pause', () => {
        controller.pause();
        show('paused');
    });

    const stop = action(more, 'stop', async () => {
        if (!confirm(t('stopPrompt'))) return;
        const page = location.pathname;
        const pid = getProjectId();
        const result = await controller.stop();

        if (result.status !== 'stopped') {
            fail('stoppedUnknown');
        }

        show(() => grantMessages[getLanguage()].stopped);
        if (page === location.pathname && pid === getProjectId()) onGrantStopped();
        more.open = false;
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' &&
            (
                controller.busy ||
                controller.session?.active()
            )) {
            controller.pause();
            show('paused');
        }
    });

    const diagnosticsBox = node(body, 'details', 'diagnostics');
    const logTitle = node(diagnosticsBox, 'summary');
    const log = node(diagnosticsBox, 'textarea');
    log.readOnly = true;
    const copyLog = action(diagnosticsBox, 'copyLog', () => {
        if (log.value) GM_setClipboard(log.value);
    });
    const clearLog = action(diagnosticsBox, 'clearLog', () => diagnostics.clear());
    let count = 0;
    diagnostics.subscribe(entries => {
        count = entries.length;
        logTitle.textContent = t('diagnostic') + ' (' + count + ')';
        log.value = diagnostics.format();
        log.scrollTop = log.scrollHeight;
    });

    function render() {
        const s = controller.session;
        const pending = !!controller.pending;
        const active = !!s?.active();
        const original = !s || controller.sameContext();
        const waiting = original && active && s.state === 'WAITING';
        const hasCommand = !!commandBox.value.trim();
        const state = s?.state;
        const reviewKey = state === 'STOPPED' ? 'dismiss' : state === 'PAUSED' ? 'recover' : 'review';
        const running = active || (controller.busy && !!s);
        const expired = s && s.status().expiresIn === 0 && !['STOPPED','COMPLETED'].includes(state);
        updateMeter();
        status.textContent = [!original && (active || pending) ? t('wrongChat') : expired ? t('expired') : feedback(), pending ? t('pending') : '']
            .filter((line,i,lines) => lines.indexOf(line) === i).join('\n');
        commandDetails.hidden = !waiting;
        commandTitle.textContent = t(hasCommand ? 'command' : 'manual');
        commandBox.placeholder = t('placeholder');
        commandBox.setAttribute('aria-label', t('command'));
        result.hidden = !original || !resultBox.value;
        resultTitle.textContent = t('result');
        resultBox.setAttribute('aria-label', t('result'));
        start.hidden = grantButton.hidden = active || pending;
        start.textContent = t('start');
        grantButton.textContent = grant('label');
        detect.hidden = !waiting;
        detect.textContent = t('detect');
        execute.hidden = !waiting || !hasCommand;
        execute.textContent = t(pending ? 'combined' : 'execute');
        review.hidden = !pending || !original;
        review.textContent = t(reviewKey);
        copy.textContent = t('copy');
        moreTitle.textContent = t('more');
        stop.textContent = t('stop');
        pause.hidden = !running;
        pause.textContent = t('pause');
        const primary = pending ? review : waiting ? hasCommand ? execute : detect : start;
        for (const el of [start, detect, execute, review, grantButton]) {
            el.className = el === primary ? 'primary' : '';
        }
        logTitle.textContent = t('diagnostic') + ' (' + count + ')';
        log.placeholder = t('empty');
        log.setAttribute('aria-label', t('diagnostic'));
        copyLog.textContent = t('copyLog');
        clearLog.textContent = t('clearLog');
    }

    function updateMeter() {
        const s = controller.session?.status();
        const left = s?.expiresIn;
        const time = left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : '0:00';
        const value = s ? [t(s.state), s.sequence + '/' + (s.sequence + s.remaining),
            ['STOPPED','COMPLETED'].includes(s.state) ? '' : time].filter(Boolean).join(' · ') : '';
        if (meter.textContent !== value) meter.textContent = value;
    }

    controller.refreshLanguage = render;
    controller.refreshContext = render;
    controller.refreshExpiry = () => {
        updateMeter();
        const s = controller.session;
        if (s?.state === 'WAITING' && !s.active() && (!commandDetails.hidden || !pause.hidden)) render();
    };
    controller.showHint = value => { show(value); render(); };
    render();
    return controller;
}
