const test = require('node:test');
const assert = require('node:assert/strict');

const {
    TurboDiagnostics
} = require('../browser/diagnostics.js');

test('record diagnostics event', () => {
    const d = new TurboDiagnostics({
        clock: () => 0
    });

    d.info('session.start', {sequence: 1});

    assert.deepEqual(d.snapshot()[0], {
        time: '1970-01-01T00:00:00.000Z',
        level: 'INFO',
        event: 'session.start',
        details: {sequence: 1}
    });
});

test('diagnostics bounded history', () => {
    const d = new TurboDiagnostics({limit: 2});

    for (let i = 0; i < 3; i++) {
        d.info('composer.verify', {attempt: i});
    }

    assert.equal(d.snapshot().length, 2);
    assert.equal(d.snapshot()[0].details.attempt, 1);
});

test('diagnostics reject invalid limit', () => {
    assert.throws(() =>
        new TurboDiagnostics({limit: 0})
    );

    assert.throws(() =>
        new TurboDiagnostics({limit: 1001})
    );
});

test('diagnostics exclude sensitive fields', () => {
    const d = new TurboDiagnostics();

    d.info('backend.success', {
        token: 'secret-token',
        stdout: 'private file content',
        stderr: 'private error content',
        argv: ['private command'],
        content: 'private data',
        elapsedMs: 5
    });

    assert.deepEqual(
        d.snapshot()[0].details,
        {elapsedMs: 5}
    );
});

test('diagnostics reject arbitrary event names', () => {
    const d = new TurboDiagnostics();

    assert.throws(() =>
        d.info('private arbitrary content')
    );
});

test('diagnostics reject invalid level', () => {
    const d = new TurboDiagnostics();

    assert.throws(() =>
        d.record('INVALID', 'session.start')
    );
});

test('diagnostics validate metadata types', () => {
    const d = new TurboDiagnostics();

    d.info('composer.verify', {
        matched: 'private text',
        actualLength: Infinity,
        expectedLength: 157,
        exactMatch: false,
        method: 'paste',
        state: 'RETURNING'
    });

    assert.deepEqual(d.snapshot()[0].details, {
        expectedLength: 157,
        exactMatch: false,
        method: 'paste',
        state: 'RETURNING'
    });
});

test('diagnostics snapshot is independent', () => {
    const d = new TurboDiagnostics();

    d.info('composer.verify', {matched: true});

    const snapshot = d.snapshot();
    snapshot[0].details.matched = false;

    assert.equal(
        d.snapshot()[0].details.matched,
        true
    );
});

test('diagnostics format plain text', () => {
    const d = new TurboDiagnostics({
        clock: () => 0
    });

    d.warn('composer.verify', {
        matched: false,
        actualLength: 165
    });

    assert.match(d.format(), /WARN composer.verify/);
    assert.match(d.format(), /matched=false/);
    assert.match(d.format(), /actualLength=165/);
});

test('diagnostics clear history', () => {
    const d = new TurboDiagnostics();

    d.info('session.start');
    d.clear();

    assert.equal(d.snapshot().length, 0);
    assert.equal(d.format(), '');
});

test('diagnostics subscription and unsubscribe', () => {
    const d = new TurboDiagnostics();

    let calls = 0;

    const unsubscribe = d.subscribe(() => {
        calls++;
    });

    d.info('session.start');
    unsubscribe();
    d.info('session.ready');

    assert.equal(calls, 1);
});

test('diagnostics listener failure is isolated', () => {
    const d = new TurboDiagnostics();

    d.subscribe(() => {
        throw new Error('Listener failed');
    });

    assert.doesNotThrow(() =>
        d.info('session.start')
    );

    assert.equal(d.snapshot().length, 1);
});
