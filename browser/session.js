class TurboSession {
    constructor({
        maxSteps = 20,
        ttl = 1800,
        clock = () => Date.now()
    } = {}) {
        if (!Number.isInteger(maxSteps) ||
            maxSteps < 1 || maxSteps > 50) {
            throw new Error('Invalid step limit');
        }

        if (!Number.isInteger(ttl) ||
            ttl < 1 || ttl > 3600) {
            throw new Error('Invalid TTL');
        }

        this.id = crypto.randomUUID();
        this.maxSteps = maxSteps;
        this.clock = clock;
        this.deadline = clock() + ttl * 1000;
        this.sequence = 0;
        this.state = 'IDLE';
        this.seen = new Set();
        this.reason = '';
    }

    active() {
        return ![
            'IDLE',
            'PAUSED',
            'STOPPED',
            'COMPLETED'
        ].includes(this.state) &&
            this.clock() < this.deadline &&
            this.sequence < this.maxSteps;
    }

    start() {
        if (this.state !== 'IDLE' ||
            this.clock() >= this.deadline) {
            throw new Error('Session cannot start');
        }

        this.state = 'HANDSHAKE';
        return this.id;
    }

    ready() {
        if (this.state !== 'HANDSHAKE') {
            throw new Error('Invalid handshake state');
        }

        this.state = 'WAITING';
    }

    validate(command) {
        if (!this.active() ||
            this.state !== 'WAITING') {
            throw new Error('Session unavailable');
        }

        if (!command ||
            command.type !== 'webagent.command') {
            throw new Error('Invalid command type');
        }

        if (command.session !== this.id) {
            throw new Error('Session mismatch');
        }

        if (command.seq !== this.sequence + 1) {
            throw new Error('Sequence mismatch');
        }

        if (typeof command.id !== 'string' ||
            !/^[A-Za-z0-9_-]{1,80}$/.test(command.id) ||
            this.seen.has(command.id)) {
            throw new Error('Invalid or duplicate ID');
        }

        if (!Array.isArray(command.argv) ||
            command.argv.length < 1 ||
            command.argv.length > 64 ||
            !command.argv[0] ||
            !command.argv.every(x =>
                typeof x === 'string' &&
                x.length <= 16000 &&
                !x.includes('\0')
            )) {
            throw new Error('Invalid arguments');
        }

        return true;
    }

    consume(command) {
        this.validate(command);
        this.seen.add(command.id);
        this.sequence++;
        this.state = 'EXECUTING';
    }

    returning() {
        if (this.state !== 'EXECUTING') {
            throw new Error('Invalid execution state');
        }

        this.state = 'RETURNING';
    }

    returned() {
        if (this.state !== 'RETURNING') {
            throw new Error('Invalid return state');
        }

        this.state =
            this.sequence >= this.maxSteps ||
            this.clock() >= this.deadline
                ? 'COMPLETED'
                : 'WAITING';
    }

    pause(reason = '') {
        if (['STOPPED', 'COMPLETED'].includes(this.state)) {
            return;
        }

        this.reason = reason;
        this.state = 'PAUSED';
    }

    resumeAfterDelivery() {
        if (this.state !== 'PAUSED') {
            throw new Error('Session is not paused');
        }

        if (this.clock() >= this.deadline) {
            throw new Error('Session expired');
        }

        if (this.sequence < 1) {
            throw new Error('No executed command to recover');
        }

        this.reason = '';

        this.state =
            this.sequence >= this.maxSteps
                ? 'COMPLETED'
                : 'WAITING';

        return this.state;
    }

    stop() {
        this.state = 'STOPPED';
    }

    status() {
        return {
            session: this.id,
            state: this.state,
            sequence: this.sequence,
            remaining: this.maxSteps - this.sequence,
            expiresIn: Math.max(
                0,
                Math.ceil(
                    (this.deadline - this.clock()) / 1000
                )
            ),
            reason: this.reason
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TurboSession };
}
