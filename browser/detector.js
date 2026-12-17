class CommandDetector {
    constructor({
        maxBytes = 65536,
        stableMs = 2000,
        clock = () => Date.now()
    } = {}) {
        this.maxBytes = maxBytes;
        this.stableMs = stableMs;
        this.clock = clock;
        this.baseline = new Set();
        this.reset();
    }

    reset() {
        this.candidate = null;
        this.candidateSince = 0;
    }

    parse(raw) {
        if (typeof raw !== 'string') return null;

        if (new TextEncoder().encode(raw).length >
            this.maxBytes) return null;

        let command;

        try {
            command = JSON.parse(raw.trim());
        } catch {
            return null;
        }

        if (!command ||
            Array.isArray(command) ||
            command.type !== 'webagent.command' ||
            typeof command.id !== 'string' ||
            typeof command.session !== 'string' ||
            !Number.isInteger(command.seq) ||
            !Array.isArray(command.argv)) {
            return null;
        }

        return command;
    }

    snapshot(blocks) {
        this.baseline.clear();

        for (const block of blocks) {
            const command = this.parse(block.text);

            if (command) {
                this.baseline.add(command.id);
            }
        }

        this.reset();
    }

    scan(blocks, session) {
        const candidates = new Map();

        for (const block of blocks) {
            const command = this.parse(block.text);

            if (!command) continue;

            if (this.baseline.has(command.id) ||
                session.seen.has(command.id) ||
                command.session !== session.id) {
                continue;
            }

            if (block.source !== 'assistant' ||
                block.complete !== true ||
                block.fresh !== true ||
                typeof block.messageId !== 'string' ||
                !block.messageId) {
                this.reset();

                return {
                    status: 'unverified',
                    reason: 'Unverified message source'
                };
            }

            const key = JSON.stringify([
                block.messageId,
                command
            ]);

            candidates.set(key, command);
        }

        if (candidates.size === 0) {
            this.reset();
            return {status: 'waiting'};
        }

        if (candidates.size > 1) {
            this.reset();

            return {
                status: 'ambiguous',
                reason: 'Multiple commands detected'
            };
        }

        const [key, command] =
            candidates.entries().next().value;

        try {
            session.validate(command);
        } catch (error) {
            this.reset();

            return {
                status: 'invalid',
                reason: error.message
            };
        }

        if (this.candidate !== key) {
            this.candidate = key;
            this.candidateSince = this.clock();

            return {status: 'stabilizing'};
        }

        if (this.clock() - this.candidateSince <
            this.stableMs) {
            return {status: 'stabilizing'};
        }

        return {
            status: 'ready',
            command
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CommandDetector };
}
