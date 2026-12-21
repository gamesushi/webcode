class TurboController {
    constructor({
        adapter,
        client,
        diagnostics = null,
        createSession,
        confirmCommand,
        confirmResult = () => false,
        onStatus = () => {},
        onResult = () => {},
        getPage = () => location.href,
        delay = ms => new Promise(
            resolve => setTimeout(resolve, ms)
        )
    } = {}) {
        if (!adapter || !client ||
            typeof createSession !== 'function' ||
            typeof confirmCommand !== 'function') {
            throw new Error('Missing controller dependencies');
        }

        this.adapter = adapter;
        this.diagnostics = diagnostics;
        this.client = client;
        this.createSession = createSession;
        this.confirmCommand = confirmCommand;
        this.confirmResult = confirmResult;
        this.onStatus = onStatus;
        this.onResult = onResult;
        this.getPage = getPage;
        this.delay = delay;

        this.session = null;
        this.project = null;
        this.projectId = null;
        this.grantId = null;
        this.page = null;
        this.pending = null;
        this.pendingMeta = null;
        this.busy = false;
        this.epoch = 0;
    }

    log(level, event, details = {}) {
        try {
            this.diagnostics?.record(
                level,
                event,
                {
                    ...details,
                    state: this.session?.state,
                    sequence: this.session?.sequence
                }
            );
        } catch {
            // Diagnostics must not interrupt execution.
        }
    }

    logComposer(expected, attempt, matched) {
        try {
            const actual = this.adapter.composerText();

            this.log('INFO', 'composer.verify', {
                attempt,
                matched: Boolean(matched),
                expectedLength: expected.length,
                actualLength:
                    typeof actual === 'string'
                    ? actual.length : 0,
                exactMatch: actual === expected,
                composerAvailable: actual !== null,
                generating: this.adapter.generating()
            });
        } catch {
            // Diagnostic inspection is non-critical.
        }
    }

    status() {
        return {
            busy: this.busy,
            project: this.project,
            pending: Boolean(this.pending),
            session: this.session?.status() || null
        };
    }

    notify(message) {
        this.onStatus(message, this.status());
    }

    static grantIssue(health) {
        if (health.mode !== 'turbo') return 'mode';
        const grant = health.turbo;
        if (!grant) return 'missing';
        if (typeof grant.active !== 'boolean' ||
            !Number.isInteger(grant.remaining) || grant.remaining < 0 ||
            !Number.isInteger(grant.expires_in) || grant.expires_in < 0) return 'invalid';
        if (!grant.remaining) return 'exhausted';
        if (!grant.expires_in) return 'expired';
        return grant.active ? null : 'stopped';
    }

    async requestReadOnlyGrant(confirmGrant) {
        if (this.busy || this.pending || this.session?.active()) {
            throw new Error('Session busy');
        }
        const page = this.getPage();
        const pid = this.client.projectId();
        const token = this.client.getToken();
        const epoch = ++this.epoch;
        const checkContext = () => {
            if (!pid || page !== this.getPage() || pid !== this.client.projectId() ||
                epoch !== this.epoch || token !== this.client.getToken()) {
                throw new Error('Grant context changed');
            }
        };
        this.busy = true;
        try {
            const health = await this.client.health();
            checkContext();
            if (health.project_id !== pid || health.mode !== 'turbo' ||
                !['production', 'custom'].includes(health.environment) ||
                typeof health.instance_id !== 'string' || !/^[a-f0-9]{32}$/.test(health.instance_id) ||
                (health.turbo !== null && (typeof health.turbo?.grant_id !== 'string' ||
                    !/^[a-f0-9]{32}$/.test(health.turbo.grant_id)))) {
                return 'unavailable';
            }
            if (confirmGrant(health) !== true) return 'cancelled';
            checkContext();
            await this.client.requestReadOnlyGrant(health);
            checkContext();
            // A replacement needs a fresh handshake, even in the same chat.
            this.session = null;
            this.project = this.projectId = this.page = this.grantId = null;
            return 'granted';
        } finally {
            this.busy = false;
        }
    }

    async start() {
        if (this.busy || this.session?.active()) {
            throw new Error('Controller already active');
        }

        if (this.pending) {
            throw new Error('Previous result needs review');
        }

        this.busy = true;
        const epoch = ++this.epoch;

        try {
            const page = this.getPage();
            const health = await this.client.health();

            if (epoch !== this.epoch || page !== this.getPage() ||
                (health.project_id && this.client.projectId() !== health.project_id)) {
                throw new Error('Startup cancelled');
            }

            const issue = TurboController.grantIssue(health);
            if (issue) {
                const error = new Error('Turbo grant: ' + issue);
                error.grantIssue = issue;
                throw error;
            }

            const remaining = health.turbo.remaining;
            const expiresIn = health.turbo.expires_in;

            this.session = this.createSession({
                maxSteps: Math.min(
                    20,
                    Math.floor(remaining)
                ),
                ttl: Math.min(
                    1800,
                    Math.floor(expiresIn)
                )
            });

            this.project = health.project;
            this.projectId = health.project_id || null;
            this.grantId = health.turbo.grant_id ?? null;
            this.page = page;

            this.session.start();
            this.log('INFO', 'session.start');
            this.adapter.snapshot();

            this.notify('HANDSHAKE');

            return {
                session: this.session.id,
                project: this.project,
                readmeOnly: health.turbo.readme_only === true,
                maxSteps: this.session.maxSteps
            };

        } catch (error) {
            this.session?.pause(error.message);
            this.notify(error.message);
            throw error;

        } finally {
            this.busy = false;
        }
    }

    ready() {
        if (!this.session || this.busy) {
            throw new Error('Session unavailable');
        }

        if (!this.sameContext() ||
            !this.session.active()) {
            this.pause('Session changed or expired');
            throw new Error('Session unavailable');
        }

        this.session.ready();
        this.log('INFO', 'session.ready');
        this.notify('WAITING');
    }

    sameContext() {
        try {
            return this.getPage() === this.page &&
                (!this.projectId || this.client.projectId() === this.projectId);
        } catch {
            // A missing or revoked binding cannot identify the original project.
            return false;
        }
    }

    ensureCurrent(epoch) {
        if (epoch !== this.epoch ||
            !this.session ||
            !this.sameContext() ||
            ['PAUSED', 'STOPPED', 'COMPLETED']
                .includes(this.session.state) ||
            this.session.clock() >= this.session.deadline) {
            throw new Error('Session changed or expired');
        }
    }

    async executeAssisted(
        command,
        {confirmPreviousDelivery = false} = {}
    ) {
        if (this.busy) {
            throw new Error('Controller is busy');
        }

        const previous = this.pending;
        const previousMeta = this.pendingMeta;

        if (previous && (
            confirmPreviousDelivery !== true ||
            !previousMeta?.successful ||
            previousMeta.session !== this.session?.id ||
            previousMeta.sequence !== this.session?.sequence ||
            !this.session?.seen.has(previousMeta.commandId) ||
            previousMeta.project !== this.project ||
            (this.projectId && previousMeta.projectId !== this.projectId) ||
            previousMeta.page !== this.page ||
            this.getPage() !== this.page ||
            this.session?.state !== 'WAITING'
        )) {
            throw new Error('Previous result needs review');
        }

        if (!this.session?.active()) {
            throw new Error('No active session');
        }

        this.busy = true;
        const epoch = this.epoch;

        try {
            this.ensureCurrent(epoch);

            // Freeze the exact command shown for approval.
            const approved = JSON.parse(
                JSON.stringify(command)
            );

            this.session.validate(approved);

            if (this.adapter.generating() ||
                this.adapter.composerText() === null ||
                this.adapter.normalize(
                    this.adapter.composerText()
                )) {
                throw new Error('Composer is unavailable or busy');
            }

            const health = await this.client.health();

            this.ensureCurrent(epoch);

            if ((health.turbo?.grant_id ?? null) !== this.grantId ||
                health.project !== this.project ||
                (this.projectId && health.project_id !== this.projectId) ||
                TurboController.grantIssue(health)) {
                throw new Error('Backend authorization changed');
            }

            const accepted = await this.confirmCommand({
                project: this.project,
                command: JSON.parse(
                    JSON.stringify(approved)
                ),
                previousDelivery: previous ? {
                    commandId: previousMeta.commandId,
                    sequence: previousMeta.sequence,
                    result: previous
                } : null
            });

            this.ensureCurrent(epoch);

            if (accepted !== true) {
                this.log('INFO', 'command.declined');
                this.notify('Command declined');
                return {status: 'declined'};
            }

            // Recheck authorization after human approval.
            const latestHealth = await this.client.health();

            this.ensureCurrent(epoch);

            if (
                (latestHealth.turbo?.grant_id ?? null) !== this.grantId ||
                latestHealth.project !== this.project ||
                (this.projectId && latestHealth.project_id !== this.projectId) ||
                TurboController.grantIssue(latestHealth)
            ) {
                throw new Error(
                    'Backend authorization changed after approval'
                );
            }

            if (
                this.pending !== previous ||
                this.pendingMeta !== previousMeta
            ) {
                throw new Error(
                    'Previous result changed during approval'
                );
            }

            if (
                this.adapter.generating() ||
                this.adapter.composerText() === null ||
                this.adapter.normalize(
                    this.adapter.composerText()
                )
            ) {
                throw new Error(
                    'Composer changed during approval'
                );
            }

            this.session.validate(approved);

            if (previous) {
                this.pending = null;
                this.pendingMeta = null;

                this.log('INFO', 'result.acknowledged', {
                    pending: false
                });
            }

            this.session.consume(approved);
            this.log('INFO', 'command.approved');
            this.notify('EXECUTING');

            this.log('INFO', 'backend.start');

            const backendStarted = Date.now();

            let result;

            try {
                result =
                    await this.client.executeAutomatic(approved, this.projectId, this.grantId);
            } catch (error) {
                this.log('ERROR', 'backend.failure', {
                    elapsedMs: Date.now() - backendStarted
                });
                throw error;
            }

            this.log(
                result.exit_code === 0 ? 'INFO' : 'WARN',
                result.exit_code === 0
                    ? 'backend.success'
                    : 'backend.failure',
                {
                    exitCode: result.exit_code,
                    elapsedMs: Date.now() - backendStarted
                }
            );

            // Keep the result even if the session was paused.
            this.pending = this.client.formatResult(result);

            this.pendingMeta = Object.freeze({
                session: this.session.id,
                sequence: this.session.sequence,
                commandId: approved.id,
                project: this.project,
                projectId: this.projectId,
                page: this.page,
                successful:
                    result.exit_code === 0 &&
                    result.id === approved.id &&
                    result.truncated !== true
            });
            this.log('INFO', 'result.pending', {
                pending: true
            });

            this.onResult(this.pending, result);

            this.ensureCurrent(epoch);

            if (result.exit_code !== 0) {
                throw new Error('Command failed; review result');
            }

            if (await this.confirmResult(this.pending) !== true) {
                throw new Error('Result retained for manual delivery');
            }
            this.ensureCurrent(epoch);
            this.session.returning();
            this.notify('RETURNING');

            this.log('INFO', 'composer.insert.start', {
                expectedLength: this.pending.length
            });

            let verified = this.adapter.fill(this.pending);

            this.log('INFO', 'composer.insert.end', {
                matched: Boolean(verified)
            });

            this.logComposer(this.pending, 0, verified);

            for (let attempt = 0;
                !verified && attempt < 10;
                attempt++) {

                await this.delay(200);
                this.ensureCurrent(epoch);

                if (this.adapter.generating()) {
                    throw new Error('Response is generating');
                }

                const current = this.adapter.composerText();

                verified =
                    typeof this.adapter.matchesText === 'function'
                    ? this.adapter.matchesText(
                        current, this.pending
                    )
                    : current !== null &&
                        this.adapter.normalize(current) ===
                        this.adapter.normalize(this.pending);

                this.logComposer(
                    this.pending,
                    attempt + 1,
                    verified
                );
            }

            if (!verified) {
                this.log('ERROR', 'composer.verify.failed');
                throw new Error('Composer verification failed');
            }

            await this.delay(500);

            this.ensureCurrent(epoch);

            let sendButtonAvailable;

            try {
                sendButtonAvailable =
                    typeof this.adapter.sendButton === 'function'
                    ? Boolean(this.adapter.sendButton())
                    : undefined;
            } catch {
                sendButtonAvailable = undefined;
            }

            this.log('INFO', 'composer.send.start', {
                sendButtonAvailable,
                generating: this.adapter.generating()
            });

            this.adapter.send(this.pending);

            this.log('INFO', 'composer.send.clicked');

            // A click is not proof of successful submission.
            await this.delay(1000);

            this.ensureCurrent(epoch);

            if (this.adapter.composerText() === null ||
                this.adapter.normalize(
                    this.adapter.composerText()
                )) {
                this.log(
                    'WARN',
                    'composer.send.unconfirmed'
                );

                throw new Error('Send not confirmed; review result');
            }

            // Retain a copy until the user confirms delivery.
            this.log('INFO', 'composer.send.observed');

            this.session.returned();
            this.notify('Result submitted; review delivery');

            return {
                status: 'submitted',
                result
            };

        } catch (error) {
            this.log('ERROR', 'controller.failure', {
                pending: Boolean(this.pending)
            });

            if (this.session?.state !== 'STOPPED') {
                this.pause(error.message);
            }

            throw error;

        } finally {
            this.busy = false;
        }
    }

    dismissStoppedResult() {
        if (this.busy || !this.pending || this.session?.state !== 'STOPPED' ||
            !this.sameContext()) {
            throw new Error('Stop the original session and review the result first');
        }
        this.pending = null;
        this.pendingMeta = null;
        this.notify('Result reviewed without confirming delivery');
    }

    acknowledgeResult() {
        if (this.busy) {
            throw new Error('Controller is busy');
        }
        if (!this.pending || !this.sameContext() ||
            this.pendingMeta?.session !== this.session?.id ||
            this.pendingMeta.page !== this.page ||
            this.pendingMeta.projectId !== this.projectId) {
            throw new Error('Return to the original chat and project to review delivery');
        }

        this.pending = null;
        this.pendingMeta = null;

        this.log('INFO', 'result.acknowledged', {
            pending: false
        });

        this.notify('Result acknowledged');
    }

    canRecoverDelivery() {
        const meta = this.pendingMeta;
        const session = this.session;

        return Boolean(
            !this.busy &&
            this.pending &&
            meta?.successful &&
            session &&
            session.state === 'PAUSED' &&
            session.id === meta.session &&
            session.sequence === meta.sequence &&
            session.seen.has(meta.commandId) &&
            this.project === meta.project &&
            (!this.projectId || meta.projectId === this.projectId) &&
            this.sameContext() &&
            this.page === meta.page &&
            session.clock() < session.deadline
        );
    }

    async recoverAfterDelivery(confirmed) {
        if (confirmed !== true) {
            throw new Error('Delivery confirmation required');
        }

        if (!this.canRecoverDelivery()) {
            throw new Error('Recovery is not available');
        }

        const epoch = this.epoch;
        const session = this.session;
        const meta = this.pendingMeta;

        // The final successful result needs no new execution.
        // Completing it must not require unused backend quota.
        if (session.sequence >= session.maxSteps) {
            if (
                this.adapter.generating() ||
                this.adapter.composerText() === null ||
                this.adapter.normalize(
                    this.adapter.composerText()
                )
            ) {
                throw new Error(
                    'Wait until the composer is idle'
                );
            }

            const state = session.resumeAfterDelivery();

            this.pending = null;
            this.pendingMeta = null;

            this.log('INFO', 'result.acknowledged', {
                pending: false
            });

            this.notify('Session completed');

            return {status: state};
        }

        this.busy = true;

        try {
            const health = await this.client.health();

            if (
                epoch !== this.epoch ||
                this.session !== session ||
                this.pendingMeta !== meta ||
                !this.pending ||
                session.state !== 'PAUSED' ||
                session.clock() >= session.deadline ||
                !this.sameContext() ||
                (health.turbo?.grant_id ?? null) !== this.grantId ||
                health.project !== meta.project ||
                (this.projectId && health.project_id !== this.projectId) ||
                health.mode !== 'turbo' ||
                !health.turbo?.active ||
                !Number.isFinite(
                    health.turbo.remaining
                ) ||
                !Number.isFinite(
                    health.turbo.expires_in
                ) ||
                health.turbo.expires_in < 1
            ) {
                throw new Error(
                    'Recovery authorization changed'
                );
            }

            if (
                session.sequence < session.maxSteps &&
                health.turbo.remaining < 1
            ) {
                throw new Error(
                    'Backend step limit reached'
                );
            }

            if (
                this.adapter.generating() ||
                this.adapter.composerText() === null ||
                this.adapter.normalize(
                    this.adapter.composerText()
                )
            ) {
                throw new Error(
                    'Wait until the composer is idle'
                );
            }

            const state = session.resumeAfterDelivery();

            this.pending = null;
            this.pendingMeta = null;

            this.log('INFO', 'result.acknowledged', {
                pending: false
            });

            this.notify(
                state === 'COMPLETED'
                    ? 'Session completed'
                    : 'Session recovered'
            );

            return {status: state};

        } finally {
            this.busy = false;
        }
    }

    pause(reason = 'User paused') {
        this.epoch++;
        this.session?.pause(reason);
        this.log('WARN', 'session.pause', {
            pending: Boolean(this.pending)
        });
        this.notify(reason);
    }

    async stop() {
        if (this.session && !this.sameContext()) {
            throw new Error('Return to the original chat and project to stop Turbo');
        }
        this.epoch++;
        this.session?.stop();
        this.log('INFO', 'session.stop');
        this.notify('STOPPED');

        if (!this.session) {
            const page = this.getPage();
            const epoch = this.epoch;
            const health = await this.client.health();
            if (page !== this.getPage() || epoch !== this.epoch || !health.project_id) {
                throw new Error('Stop context changed');
            }
            return this.client.stopTurbo(health.project_id, health.turbo?.grant_id);
        }
        return this.client.stopTurbo(this.projectId, this.grantId);
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TurboController };
}
