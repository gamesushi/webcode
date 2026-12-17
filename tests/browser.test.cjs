const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.crypto ??= require('node:crypto').webcrypto;

const { TurboSession } = require('../browser/session.js');

function setup(options = {}) {
    const s = new TurboSession(options);
    s.start();
    s.ready();
    return s;
}

function command(s, extra = {}) {
    return {
        type: 'webagent.command',
        session: s.id,
        seq: s.sequence + 1,
        id: 'test-' + (s.sequence + 1),
        argv: ['bridge', 'info'],
        ...extra
    };
}

test('session handshake', () => {
    const s = setup();
    assert.equal(s.state, 'WAITING');
    assert.equal(s.active(), true);
});

test('valid command', () => {
    const s = setup();
    assert.equal(s.validate(command(s)), true);
});

test('reject wrong session', () => {
    const s = setup();
    assert.throws(() =>
        s.validate(command(s, {session: 'old'}))
    );
});

test('reject wrong sequence', () => {
    const s = setup();
    assert.throws(() =>
        s.validate(command(s, {seq: 99}))
    );
});

test('reject duplicate command', () => {
    const s = setup();
    s.consume(command(s));
    s.returning();
    s.returned();

    assert.throws(() =>
        s.validate(command(s, {id: 'test-1'}))
    );
});

test('execution state transitions', () => {
    const s = setup();
    s.consume(command(s));
    assert.equal(s.state, 'EXECUTING');
    s.returning();
    assert.equal(s.state, 'RETURNING');
    s.returned();
    assert.equal(s.state, 'WAITING');
});

test('step limit', () => {
    const s = setup({maxSteps: 1});
    s.consume(command(s));
    s.returning();
    s.returned();
    assert.equal(s.state, 'COMPLETED');
    assert.equal(s.active(), false);
});

test('expired session', () => {
    let now = 0;
    const s = setup({ttl: 1, clock: () => now});
    now = 2000;
    assert.equal(s.active(), false);
});

test('pause session', () => {
    const s = setup();
    s.pause('manual');
    assert.equal(s.active(), false);
    assert.equal(s.state, 'PAUSED');
});

test('stop session', () => {
    const s = setup();
    s.stop();
    assert.equal(s.active(), false);
    assert.equal(s.state, 'STOPPED');
});

test('reject invalid arguments', () => {
    const s = setup();
    assert.throws(() =>
        s.validate(command(s, {argv: []}))
    );
});

test('reject invalid state transition', () => {
    const s = setup();
    assert.throws(() => s.returning());
});

test('reject invalid limits', () => {
    assert.throws(() =>
        new TurboSession({maxSteps: 100})
    );
});

test('reject invalid command ID', () => {
    const s = setup();
    assert.throws(() =>
        s.validate(command(s, {id: 'bad id'}))
    );
});
