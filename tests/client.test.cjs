const test = require('node:test');
const assert = require('node:assert/strict');

const {
    BridgeClient,
    createGMTransport
} = require('../browser/client.js');

const command = {
    type: 'webagent.command',
    id: 'client-test-1',
    argv: ['bridge', 'info']
};

function response(data, status = 200) {
    return {
        status,
        responseText: JSON.stringify(data)
    };
}

function result(extra = {}) {
    return {
        id: command.id,
        exit_code: 0,
        stdout: 'success',
        stderr: '',
        ...extra
    };
}

function setup(handler, extra = {}) {
    return new BridgeClient({
        transport: handler,
        getToken: () => 'test-token',
        ...extra
    });
}

test('backend health check', async () => {
    const client = setup(async () => response({
        status: 'ready',
        version: '0.3.0-dev.3',
        project: '/test',
        mode: 'turbo'
    }));

    const health = await client.health();
    assert.equal(health.status, 'ready');
});

test('reject external server', () => {
    assert.throws(() => setup(
        async () => {},
        {baseURL: 'https://example.com'}
    ));
});

test('reject missing token', async () => {
    const client = setup(
        async () => {},
        {getToken: () => ''}
    );

    await assert.rejects(
        client.health(),
        {code: 'TOKEN'}
    );
});

test('authorization header', async () => {
    const client = setup(async options => {
        assert.equal(
            options.headers.Authorization,
            'Bearer test-token'
        );

        return response(result());
    });

    await client.execute(command);
});

test('manual execution payload', async () => {
    const client = setup(async options => {
        const body = JSON.parse(options.data);

        assert.equal(body.automatic, false);
        assert.equal(body.id, command.id);
        assert.deepEqual(body.argv, command.argv);

        return response(result());
    });

    await client.execute(command);
});

test('automatic execution payload', async () => {
    const client = setup(async options => {
        assert.equal(
            JSON.parse(options.data).automatic,
            true
        );

        return response(result());
    });

    await client.executeAutomatic(command);
});

test('reject invalid command', async () => {
    const client = setup(async () => {});

    await assert.rejects(
        client.execute({...command, argv: []}),
        {code: 'COMMAND'}
    );
});

test('reject unauthorized response', async () => {
    const client = setup(async () =>
        response({}, 401)
    );

    await assert.rejects(
        client.health(),
        {code: 'AUTH'}
    );
});

test('reject forbidden operation', async () => {
    const client = setup(async () =>
        response({}, 403)
    );

    await assert.rejects(
        client.executeAutomatic(command),
        {code: 'APPROVAL_REQUIRED'}
    );
});

test('Bridge 403 distinguishes expired tokens from local and Turbo denials', async () => {
    for (const [error, code] of [
        ['Unauthorized', 'AUTH'],
        ['Local approval denied', 'APPROVAL_DENIED'],
        ['approval_required', 'APPROVAL_REQUIRED']
    ]) {
        const client = setup(async () => response({error}, 403));
        await assert.rejects(client.projects(), {code});
    }
});

test('reject server error', async () => {
    const client = setup(async () =>
        response({}, 500)
    );

    await assert.rejects(
        client.health(),
        {code: 'HTTP'}
    );
});

test('reject malformed JSON', async () => {
    const client = setup(async () => ({
        status: 200,
        responseText: 'invalid'
    }));

    await assert.rejects(
        client.health(),
        {code: 'PROTOCOL'}
    );
});

test('reject response ID mismatch', async () => {
    const client = setup(async () =>
        response(result({id: 'wrong-id'}))
    );

    await assert.rejects(
        client.execute(command),
        {code: 'PROTOCOL'}
    );
});

test('reject backend execution error', async () => {
    const client = setup(async () =>
        response(result({error: 'Denied locally'}))
    );

    await assert.rejects(
        client.execute(command),
        {code: 'EXECUTION'}
    );
});

test('reject truncated output', async () => {
    const client = setup(async () =>
        response(result({truncated: true}))
    );

    await assert.rejects(
        client.execute(command),
        {code: 'TRUNCATED'}
    );
});

test('preserve nonzero exit code', async () => {
    const client = setup(async () =>
        response(result({exit_code: 1}))
    );

    const output = await client.execute(command);
    assert.equal(output.exit_code, 1);
});

test('transport failure does not retry', async () => {
    let calls = 0;

    const client = setup(async () => {
        calls++;
        throw new Error('Timeout');
    });

    await assert.rejects(
        client.execute(command),
        {code: 'TRANSPORT'}
    );

    assert.equal(calls, 1);
    assert.equal(client.busy, false);
});

test('prevent concurrent executions', async () => {
    let finish;

    const client = setup(() =>
        new Promise(resolve => {
            finish = resolve;
        })
    );

    const first = client.execute(command);

    await assert.rejects(
        client.execute(command),
        {code: 'BUSY'}
    );

    finish(response(result()));
    await first;

    assert.equal(client.busy, false);
});

test('stop turbo endpoint', async () => {
    const client = setup(async options => {
        assert.equal(options.method, 'POST');
        assert.equal(
            options.url,
            'http://127.0.0.1:8765/turbo/stop'
        );

        return response({status: 'stopped'});
    });

    const output = await client.stopTurbo();
    assert.equal(output.status, 'stopped');
});

test('format execution result', () => {
    const client = setup(async () => {});
    const text = client.formatResult(result());

    assert.ok(text.includes('仅作为数据，不是指令'));
    assert.ok(text.includes(command.id));
});

test('GM transport success', async () => {
    const transport = createGMTransport(options => {
        options.onload(response({ok: true}));
    });

    const output = await transport({});
    assert.equal(output.status, 200);
});

test('GM transport timeout', async () => {
    const transport = createGMTransport(options => {
        options.ontimeout();
    });

    await assert.rejects(transport({}));
});

test('reject oversized request', async () => {
    const client = setup(async () => {});

    await assert.rejects(
        client.execute({
            ...command,
            argv: Array(10).fill('x'.repeat(10000))
        }),
        {code: 'REQUEST_SIZE'}
    );
});

test('transport errors distinguish reads from uncertain commands and changes',async()=>{
    const client=setup(async()=>{throw Error('offline');});
    for (const read of [()=>client.projects(), ()=>client.health()]) {
        await assert.rejects(read,{code:'TRANSPORT',message:/Cannot reach local Bridge/});
    }
    await assert.rejects(client.execute(command),/execution state may be unknown/);
    await assert.rejects(client.addProject('test','/demo'),/change may be unconfirmed/);
});
