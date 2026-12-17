class TurboDiagnostics {
    constructor({
        limit = 200,
        clock = () => Date.now()
    } = {}) {
        if (!Number.isInteger(limit) ||
            limit < 1 || limit > 1000) {
            throw new Error('Invalid diagnostics limit');
        }

        this.limit = limit;
        this.clock = clock;
        this.entries = [];
        this.listeners = new Set();
    }

    record(level, event, details = {}) {
        const levels = ['INFO', 'WARN', 'ERROR'];

        const events = [
            'session.start',
            'session.ready',
            'session.pause',
            'session.stop',
            'command.approved',
            'command.declined',
            'backend.start',
            'backend.success',
            'backend.failure',
            'composer.insert.start',
            'composer.insert.end',
            'composer.verify',
            'composer.verify.failed',
            'composer.send.start',
            'composer.send.clicked',
            'composer.send.unconfirmed',
            'composer.send.observed',
            'result.pending',
            'result.acknowledged',
            'controller.failure'
        ];

        if (!levels.includes(level) ||
            !events.includes(event)) {
            throw new Error('Invalid diagnostics event');
        }

        const safe = {};

        const numbers = [
            'sequence',
            'remaining',
            'elapsedMs',
            'expectedLength',
            'actualLength',
            'attempt',
            'exitCode'
        ];

        const booleans = [
            'matched',
            'exactMatch',
            'jsonMatch',
            'composerAvailable',
            'sendButtonAvailable',
            'generating',
            'pending',
            'pasteHandled'
        ];

        for (const key of numbers) {
            if (Number.isFinite(details[key])) {
                safe[key] = details[key];
            }
        }

        for (const key of booleans) {
            if (typeof details[key] === 'boolean') {
                safe[key] = details[key];
            }
        }

        const methods = [
            'paste',
            'insertText',
            'textarea',
            'unknown'
        ];

        if (methods.includes(details.method)) {
            safe.method = details.method;
        }

        const states = [
            'IDLE',
            'HANDSHAKE',
            'WAITING',
            'EXECUTING',
            'RETURNING',
            'PAUSED',
            'STOPPED',
            'COMPLETED'
        ];

        if (states.includes(details.state)) {
            safe.state = details.state;
        }

        const entry = {
            time: new Date(this.clock()).toISOString(),
            level,
            event,
            details: safe
        };

        this.entries.push(entry);

        if (this.entries.length > this.limit) {
            this.entries.splice(
                0,
                this.entries.length - this.limit
            );
        }

        this.notify();
    }

    info(event, details = {}) {
        this.record('INFO', event, details);
    }

    warn(event, details = {}) {
        this.record('WARN', event, details);
    }

    error(event, details = {}) {
        this.record('ERROR', event, details);
    }

    snapshot() {
        return this.entries.map(entry => ({
            ...entry,
            details: {...entry.details}
        }));
    }

    format() {
        return this.entries.map(entry => {
            const details = Object.entries(entry.details)
                .map(([key, value]) => `${key}=${value}`)
                .join(' ');

            return [
                entry.time,
                entry.level,
                entry.event,
                details
            ].filter(Boolean).join(' ');
        }).join('\n');
    }

    subscribe(listener) {
        if (typeof listener !== 'function') {
            throw new Error('Invalid diagnostics listener');
        }

        this.listeners.add(listener);

        return () => this.listeners.delete(listener);
    }

    notify() {
        for (const listener of this.listeners) {
            try {
                listener(this.snapshot());
            } catch {
                // Diagnostics must not interrupt execution.
            }
        }
    }

    clear() {
        this.entries = [];
        this.notify();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TurboDiagnostics };
}
