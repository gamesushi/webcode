const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.crypto ??=
    require('node:crypto').webcrypto;

const {
    TurboSession
} = require('../browser/session.js');

function setup(options = {}) {
    const session = new TurboSession(options);

    session.start();
    session.ready();

    return session;
}

function execute(session) {
    const command = {
        type: 'webagent.command',
        session: session.id,
        seq: session.sequence + 1,
        id: 'recovery-' + (session.sequence + 1),
        argv: ['bridge', 'info']
    };

    session.consume(command);

    return command;
}

test('recover paused session after delivery', () => {
    const session = setup();

    execute(session);
    session.returning();
    session.pause('Delivery uncertain');

    assert.equal(
        session.resumeAfterDelivery(),
        'WAITING'
    );

    assert.equal(session.sequence, 1);
    assert.equal(session.reason, '');
});

test('recovery preserves executed command IDs', () => {
    const session = setup();
    const command = execute(session);

    session.pause();
    session.resumeAfterDelivery();

    assert.ok(session.seen.has(command.id));

    assert.throws(() => {
        session.validate({
            ...command,
            seq: 2
        });
    });
});

test('recovery preserves sequence', () => {
    const session = setup();

    execute(session);
    session.pause();
    session.resumeAfterDelivery();

    const next = execute(session);

    assert.equal(next.seq, 2);
    assert.equal(session.sequence, 2);
});

test('reject recovery of stopped session', () => {
    const session = setup();

    execute(session);
    session.stop();

    assert.throws(() =>
        session.resumeAfterDelivery()
    );

    assert.equal(session.state, 'STOPPED');
});

test('reject recovery of expired session', () => {
    let now = 1000;

    const session = setup({
        ttl: 1,
        clock: () => now
    });

    execute(session);
    session.pause();

    now += 2000;

    assert.throws(() =>
        session.resumeAfterDelivery()
    );

    assert.equal(session.state, 'PAUSED');
});

test('reject recovery without executed command', () => {
    const session = setup();

    session.pause();

    assert.throws(() =>
        session.resumeAfterDelivery()
    );
});

test('last step recovery completes session', () => {
    const session = setup({
        maxSteps: 1
    });

    execute(session);
    session.pause();

    assert.equal(
        session.resumeAfterDelivery(),
        'COMPLETED'
    );

    assert.equal(session.active(), false);
});

test('reject recovery of waiting session', () => {
    const session = setup();

    assert.throws(() =>
        session.resumeAfterDelivery()
    );
});
