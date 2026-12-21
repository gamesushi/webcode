// Launched by test_multiproject_integration.py with a disposable Bridge.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {BridgeClient} = require('../browser/client.js');
const {TurboSession} = require('../browser/session.js');
const {TurboController} = require('../browser/controller.js');

globalThis.crypto ??= require('node:crypto').webcrypto;
const {port, token, a, b} = JSON.parse(readFileSync(0, 'utf8'));

function tab(projectId, approveResult = () => false) {
    const client = new BridgeClient({
        baseURL: 'http://127.0.0.1:' + port,
        getToken: () => token,
        getProjectId: () => projectId,
        transport: async ({method, url, headers, data}) => {
            const res = await fetch(url, {
                method, headers, body: data, redirect: 'error',
                signal: AbortSignal.timeout(4000)
            });
            return {status: res.status, responseText: await res.text()};
        }
    });
    let draft = '';
    const sent = [];
    const controller = new TurboController({
        client,
        createSession: options => new TurboSession(options),
        getPage: () => '/c/test-' + projectId,
        confirmCommand: () => true,
        confirmResult: approveResult,
        delay: async () => {},
        adapter: {
            snapshot() {},
            generating: () => false,
            composerText: () => draft,
            normalize: text => text.trim(),
            fill(text) {
                draft = text;
                return true;
            },
            send(expected) {
                assert.equal(draft, expected);
                sent.push(draft);
                draft = '';
                return true;
            }
        }
    });
    return {client, controller, sent};
}

function read(controller) {
    const seq = controller.session.sequence + 1;
    return {
        type: 'webagent.command', session: controller.session.id,
        seq, id: 'read-' + seq, argv: ['bridge', 'read', 'README.md'],
        project_id: a // An untrusted field must never override the B binding.
    };
}

async function main() {
    const first = tab(a, () => true);
    const old = tab(b).controller;
    let approve = true;
    const {client, controller, sent} = tab(b, () => approve);
    // Reuse the first command ID and file name in both projects.
    await first.controller.start();
    first.controller.ready();
    await first.controller.executeAssisted(read(first.controller));
    assert.equal(first.sent.length, 1);
    assert.match(first.sent[0], /A content/);
    assert.doesNotMatch(first.sent[0], /B content/);
    first.controller.acknowledgeResult();
    const initialA = (await first.client.health()).turbo;
    assert.equal(initialA.remaining, 3);

    assert.equal((await client.health()).turbo, null);
    await assert.rejects(old.requestReadOnlyGrant(() => true), {code: 'APPROVAL_DENIED'});
    assert.equal((await client.health()).turbo, null);
    assert.equal(await old.requestReadOnlyGrant(() => true), 'granted');
    await old.start();
    old.ready();

    assert.equal(await controller.requestReadOnlyGrant(() => true), 'granted');
    await assert.rejects(old.executeAssisted(read(old)), /authorization changed/);
    await assert.rejects(old.stop(), /409/);
    assert.equal((await controller.start()).readmeOnly, true);
    controller.ready();
    for (let i = 1; i <= 3; i++) {
        const response = await controller.executeAssisted(read(controller));
        assert.equal(response.status, 'submitted');
        assert.equal(sent.length, i);
        assert.equal(sent[i - 1], controller.pending);
        assert.match(controller.pending, /B content/);
        assert.doesNotMatch(controller.pending, /A content/);
        await assert.rejects(controller.executeAssisted(read(controller)), /needs review/);
        assert.equal((await client.health()).turbo.remaining, 20 - i);
        controller.acknowledgeResult();
    }

    approve = false;
    await assert.rejects(controller.executeAssisted(read(controller)), /retained for manual delivery/);
    assert.equal(sent.length, 3);
    assert.equal((await client.health()).turbo.remaining, 16);
    assert.equal((await controller.stop()).status, 'stopped');
    assert.match(controller.pending, /B content/);
    controller.dismissStoppedResult();
    assert.equal(controller.pending, null);
    assert.equal((await client.health()).turbo.active, false);
    const finalA = (await first.client.health()).turbo;
    assert.equal(finalA.remaining, initialA.remaining);
    assert.equal(finalA.grant_id, initialA.grant_id);
    assert.equal(finalA.active, true);
}

main().catch(error => {
    // Keep request headers and fixture credentials out of failures.
    const location = error.stack.split('\n').find(line => line.includes('bridge_roundtrip.cjs:'));
    console.error(error.name, error.code || '', location || 'Bridge roundtrip failed');
    process.exitCode = 1;
});
