const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.crypto ??= require('node:crypto').webcrypto;

const { TurboSession } = require('../browser/session.js');
const { CommandDetector } = require('../browser/detector.js');

function setup() {
    let now = 0;

    const session = new TurboSession();
    session.start();
    session.ready();

    const detector = new CommandDetector({
        clock: () => now
    });

    const command = {
        type: 'webagent.command',
        session: session.id,
        seq: 1,
        id: 'test-1',
        argv: ['bridge', 'info']
    };

    function block(extra = {}, changes = {}) {
        return {
            source: 'assistant',
            complete: true,
            fresh: true,
            messageId: 'message-1',
            text: JSON.stringify({
                ...command,
                ...changes
            }),
            ...extra
        };
    }

    return {
        session,
        detector,
        command,
        block,
        advance: ms => { now += ms; }
    };
}

test('parse valid command', () => {
    const x = setup();

    assert.deepEqual(
        x.detector.parse(x.block().text),
        x.command
    );
});

test('reject malformed JSON', () => {
    const x = setup();
    assert.equal(x.detector.parse('{invalid'), null);
});

test('ignore unrelated JSON', () => {
    const x = setup();
    assert.equal(x.detector.parse('{"hello":1}'), null);
});

test('reject oversized input', () => {
    const x = setup();
    assert.equal(
        x.detector.parse('x'.repeat(70000)),
        null
    );
});

test('ignore historical commands', () => {
    const x = setup();

    x.detector.snapshot([x.block()]);

    assert.equal(
        x.detector.scan([x.block()], x.session).status,
        'waiting'
    );
});

test('ignore old sessions', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({}, {session: 'old'})
        ], x.session).status,
        'waiting'
    );
});

test('reject user message source', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({source: 'user'})
        ], x.session).status,
        'unverified'
    );
});

test('reject unknown message source', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({source: 'unknown'})
        ], x.session).status,
        'unverified'
    );
});

test('reject incomplete response', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({complete: false})
        ], x.session).status,
        'unverified'
    );
});

test('reject non-fresh response', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({fresh: false})
        ], x.session).status,
        'unverified'
    );
});

test('reject missing message identity', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({messageId: ''})
        ], x.session).status,
        'unverified'
    );
});

test('reject wrong sequence', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block({}, {seq: 3})
        ], x.session).status,
        'invalid'
    );
});

test('wait for stable command', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([x.block()], x.session).status,
        'stabilizing'
    );

    x.advance(2100);

    assert.equal(
        x.detector.scan([x.block()], x.session).status,
        'ready'
    );
});

test('reset when command changes', () => {
    const x = setup();

    x.detector.scan([x.block()], x.session);
    x.advance(2100);

    assert.equal(
        x.detector.scan([
            x.block({}, {id: 'changed'})
        ], x.session).status,
        'stabilizing'
    );
});

test('reject multiple commands', () => {
    const x = setup();

    assert.equal(
        x.detector.scan([
            x.block(),
            x.block({}, {id: 'test-2'})
        ], x.session).status,
        'ambiguous'
    );
});

test('deduplicate identical code blocks', () => {
    const x = setup();

    x.detector.scan([
        x.block(),
        x.block()
    ], x.session);

    x.advance(2100);

    assert.equal(
        x.detector.scan([
            x.block(),
            x.block()
        ], x.session).status,
        'ready'
    );
});

test('ignore consumed commands', () => {
    const x = setup();

    x.session.consume(x.command);
    x.session.returning();
    x.session.returned();

    assert.equal(
        x.detector.scan([x.block()], x.session).status,
        'waiting'
    );
});
