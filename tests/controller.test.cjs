const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.crypto ??= require('node:crypto').webcrypto;

const { TurboSession } = require('../browser/session.js');
const { TurboController } = require('../browser/controller.js');

function setup(options = {}) {
    let text = '';
    let page = 'https://chatgpt.com/c/test';
    let executions = 0;
    let sends = 0;
    let stops = 0;

    const adapter = {
        snapshot: () => 0,
        generating: () => false,
        composerText: () => text,
        normalize: value => String(value).trim(),
        fill(value) {
            text = value;
            return true;
        },
        send() {
            sends++;
            text = '';
            return true;
        },
        ...options.adapter
    };

    const client = {
        async health() {
            return {
                project: '/test',
                mode: 'turbo',
                turbo: {
                    active: true,
                    remaining: 20,
                    expires_in: 1800
                }
            };
        },
        async executeAutomatic(command) {
            executions++;

            return {
                id: command.id,
                exit_code: 0,
                stdout: 'success',
                stderr: ''
            };
        },
        formatResult: result => JSON.stringify(result),
        async stopTurbo() {
            stops++;
            return {status: 'stopped'};
        },
        ...options.client
    };

    const controller = new TurboController({
        adapter,
        client,
        createSession: config =>
            new TurboSession(config),
        confirmCommand: async () => true,
        confirmResult: async () => true,
        getPage: () => page,
        delay: async () => {},
        ...options.controller
    });

    return {
        controller,
        adapter,
        client,
        setText: value => { text = value; },
        setPage: value => { page = value; },
        executions: () => executions,
        sends: () => sends,
        stops: () => stops
    };
}

async function ready(options = {}) {
    const x = setup(options);

    await x.controller.start();
    x.controller.ready();

    return x;
}

function command(x, extra = {}) {
    const session = x.controller.session;

    return {
        type: 'webagent.command',
        session: session.id,
        seq: session.sequence + 1,
        id: 'controller-' + (session.sequence + 1),
        argv: ['bridge', 'info'],
        ...extra
    };
}

test('start controller', async () => {
    const x = setup();
    const result = await x.controller.start();

    assert.equal(result.project, '/test');
    assert.equal(
        x.controller.session.state,
        'HANDSHAKE'
    );
});

test('complete handshake', async () => {
    const x = await ready();

    assert.equal(
        x.controller.session.state,
        'WAITING'
    );
});

test('reject unavailable backend turbo', async () => {
    const x = setup({
        client: {
            health: async () => ({
                mode: 'standard'
            })
        }
    });

    await assert.rejects(
        x.controller.start()
    );
});

test('reject duplicate startup', async () => {
    const x = await ready();

    await assert.rejects(
        x.controller.start()
    );
});

test('startup distinguishes per-project grants from service mode and authentication', async () => {
    const grant = {active:false, remaining:3, expires_in:100};
    for (const [mode,turbo,reason] of [
        ['standard',null,'mode'], ['turbo',null,'missing'],
        ['turbo',grant,'stopped'], ['turbo',{...grant,remaining:0},'exhausted'],
        ['turbo',{...grant,expires_in:0},'expired'],
        ['turbo',{...grant,active:'true'},'invalid']
    ]) {
        const x = setup({client:{health: async () => ({mode,turbo})}});
        await assert.rejects(x.controller.start(), {grantIssue:reason});
        assert.equal(x.controller.session,null);
    }
});

test('assisted execution and submission', async () => {
    const x = await ready();

    const result =
        await x.controller.executeAssisted(command(x));

    assert.equal(result.status, 'submitted');
    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 1);
    assert.ok(x.controller.pending);
});

test('declined command is not executed', async () => {
    const x = await ready({
        controller: {
            confirmCommand: async () => false
        }
    });

    const result =
        await x.controller.executeAssisted(command(x));

    assert.equal(result.status, 'declined');
    assert.equal(x.executions(), 0);
    assert.equal(x.controller.session.sequence, 0);
});

test('reject wrong session', async () => {
    const x = await ready();

    await assert.rejects(
        x.controller.executeAssisted(
            command(x, {session: 'wrong'})
        )
    );

    assert.equal(x.executions(), 0);
});

test('reject changed page', async () => {
    const x = await ready();
    x.setPage('https://chatgpt.com/c/other');

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
});

test('protect existing composer text', async () => {
    const x = await ready();
    x.setText('user draft');

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
});

test('preserve result when fill fails', async () => {
    const x = await ready({
        adapter: {
            fill: () => false
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.ok(x.controller.pending);
    assert.equal(x.sends(), 0);
});

test('preserve result when send fails', async () => {
    const x = await ready({
        adapter: {
            send() {
                throw new Error('Send failed');
            }
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.ok(x.controller.pending);
    assert.equal(
        x.controller.session.state,
        'PAUSED'
    );
});

test('block execution with pending result', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 1);
});

test('acknowledge result and continue', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));
    x.controller.acknowledgeResult();

    await x.controller.executeAssisted(command(x));

    assert.equal(x.executions(), 2);
    assert.equal(x.sends(), 2);
});

test('pause prevents further execution', async () => {
    const x = await ready();
    x.controller.pause();

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
});

test('stop revokes backend authorization', async () => {
    const x = await ready();

    await x.controller.stop();

    assert.equal(x.stops(), 1);
    assert.equal(
        x.controller.session.state,
        'STOPPED'
    );
});

test('transport error pauses without retry', async () => {
    let calls = 0;

    const x = await ready({
        client: {
            async executeAutomatic() {
                calls++;
                throw new Error('Timeout');
            }
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(calls, 1);
    assert.equal(
        x.controller.session.state,
        'PAUSED'
    );
});

test('nonzero exit preserves result without sending', async () => {
    const x = await ready({
        client: {
            async executeAutomatic(cmd) {
                return {
                    id: cmd.id,
                    exit_code: 1,
                    stdout: '',
                    stderr: 'failed'
                };
            }
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.ok(x.controller.pending);
    assert.equal(x.sends(), 0);
});

test('pause during execution prevents sending', async () => {
    let finish;

    const x = await ready({
        client: {
            executeAutomatic: () =>
                new Promise(resolve => {
                    finish = resolve;
                })
        }
    });

    const cmd = command(x);
    const running = x.controller.executeAssisted(cmd);

    await new Promise(resolve => setImmediate(resolve));

    assert.equal(typeof finish, 'function');

    x.controller.pause();

    finish({
        id: cmd.id,
        exit_code: 0,
        stdout: 'success',
        stderr: ''
    });

    await assert.rejects(running);

    assert.ok(x.controller.pending);
    assert.equal(x.sends(), 0);
});

async function pausedWithResult(options = {}) {
    const x = await ready({
        ...options,
        adapter: {
            fill: () => false,
            ...options.adapter
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    return x;
}

test('successful result allows delivery recovery', async () => {
    const x = await pausedWithResult();

    assert.equal(
        x.controller.canRecoverDelivery(),
        true
    );

    const result =
        await x.controller.recoverAfterDelivery(true);

    assert.equal(result.status, 'WAITING');
    assert.equal(x.controller.pending, null);
    assert.equal(x.controller.pendingMeta, null);
    assert.equal(x.controller.session.sequence, 1);
    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 0);
});

test('recovery requires explicit confirmation', async () => {
    const x = await pausedWithResult();

    await assert.rejects(
        x.controller.recoverAfterDelivery(false)
    );

    assert.ok(x.controller.pending);
});

test('recovery rejects changed page', async () => {
    const x = await pausedWithResult();

    x.setPage('https://chatgpt.com/c/other');

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.ok(x.controller.pending);
});

test('recovery rejects stopped session', async () => {
    const x = await pausedWithResult();

    await x.controller.stop();

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.ok(x.controller.pending);
});

test('recovery rejects revoked backend authorization', async () => {
    const x = await pausedWithResult();

    x.client.health = async () => ({
        project: '/test',
        mode: 'turbo',
        turbo: {
            active: false,
            remaining: 19,
            expires_in: 1000
        }
    });

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.ok(x.controller.pending);
});

test('recovery rejects nonzero exit result', async () => {
    const x = await pausedWithResult({
        client: {
            async executeAutomatic(cmd) {
                return {
                    id: cmd.id,
                    exit_code: 1,
                    stdout: '',
                    stderr: 'failed'
                };
            }
        }
    });

    assert.equal(
        x.controller.canRecoverDelivery(),
        false
    );

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );
});

test('recovery rejects unknown execution outcome', async () => {
    const x = await pausedWithResult({
        client: {
            async executeAutomatic() {
                throw new Error('Timeout');
            }
        }
    });

    assert.equal(
        x.controller.canRecoverDelivery(),
        false
    );

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );
});

test('recovery protects existing composer draft', async () => {
    const x = await pausedWithResult();

    x.setText('Unsent user draft');

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.ok(x.controller.pending);
});

test('recovery never executes or sends again', async () => {
    const x = await pausedWithResult();

    await x.controller.recoverAfterDelivery(true);

    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 0);

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.equal(x.executions(), 1);
});

test('recovered session accepts next sequence', async () => {
    const x = await pausedWithResult();

    await x.controller.recoverAfterDelivery(true);

    const next = command(x);

    assert.equal(next.seq, 2);

    assert.equal(
        x.controller.session.validate(next),
        true
    );
});

test('combined approval acknowledges and executes', async () => {
    const approvals = [];

    const x = await ready({
        controller: {
            confirmCommand: async details => {
                approvals.push(details);
                return true;
            }
        }
    });

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;
    const next = command(x);

    const result =
        await x.controller.executeAssisted(next, {
            confirmPreviousDelivery: true
        });

    assert.equal(result.status, 'submitted');
    assert.equal(x.executions(), 2);
    assert.equal(x.sends(), 2);
    assert.equal(approvals.length, 2);

    assert.equal(
        approvals[1].previousDelivery.result,
        previous
    );

    assert.equal(
        approvals[1].previousDelivery.sequence,
        1
    );

    assert.equal(
        x.controller.pendingMeta.sequence,
        2
    );
});

test('combined approval decline preserves result', async () => {
    let approvals = 0;

    const x = await ready({
        controller: {
            confirmCommand: async () => {
                approvals++;
                return approvals === 1;
            }
        }
    });

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    const result =
        await x.controller.executeAssisted(
            command(x),
            {confirmPreviousDelivery: true}
        );

    assert.equal(result.status, 'declined');
    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
    assert.equal(x.controller.session.sequence, 1);
});

test('combined approval rejects wrong sequence', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    await assert.rejects(
        x.controller.executeAssisted(
            command(x, {seq: 99}),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
});

test('combined approval rejects duplicate ID', async () => {
    const x = await ready();

    const first = command(x);

    await x.controller.executeAssisted(first);

    const previous = x.controller.pending;

    await assert.rejects(
        x.controller.executeAssisted(
            command(x, {id: first.id}),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
});

test('combined approval rejects changed page', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    x.setPage('https://chatgpt.com/c/other');

    await assert.rejects(
        x.controller.executeAssisted(
            command(x),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
});

test('combined approval protects new user draft', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    x.controller.confirmCommand = async () => {
        x.setText('New user draft');
        return true;
    };

    await assert.rejects(
        x.controller.executeAssisted(
            command(x),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
});

test('combined approval rejects concurrent execution', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    let approve;

    x.controller.confirmCommand = () =>
        new Promise(resolve => {
            approve = resolve;
        });

    const next = command(x);

    const running = x.controller.executeAssisted(
        next,
        {confirmPreviousDelivery: true}
    );

    await new Promise(resolve =>
        setImmediate(resolve)
    );

    assert.equal(typeof approve, 'function');

    await assert.rejects(
        x.controller.executeAssisted(
            next,
            {confirmPreviousDelivery: true}
        )
    );

    approve(true);

    await running;

    assert.equal(x.executions(), 2);
    assert.equal(x.sends(), 2);
});

test('combined approval rejects stopped authorization', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    x.client.health = async () => ({
        project: '/test',
        mode: 'turbo',
        turbo: {
            active: false,
            remaining: 19,
            expires_in: 1000
        }
    });

    await assert.rejects(
        x.controller.executeAssisted(
            command(x),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
});

test('authorization revoked during approval', async () => {
    const x = await ready();

    x.controller.confirmCommand = async () => {
        x.client.health = async () => ({
            project: '/test',
            mode: 'turbo',
            turbo: {
                active: false,
                remaining: 20,
                expires_in: 1000
            }
        });

        return true;
    };

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
    assert.equal(x.sends(), 0);
    assert.equal(x.controller.session.sequence, 0);
});

test('quota exhausted during approval', async () => {
    const x = await ready();

    x.controller.confirmCommand = async () => {
        x.client.health = async () => ({
            project: '/test',
            mode: 'turbo',
            turbo: {
                active: true,
                remaining: 0,
                expires_in: 1000
            }
        });

        return true;
    };

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
    assert.equal(x.controller.session.sequence, 0);
});

test('authorization expiry during approval', async () => {
    const x = await ready();

    x.controller.confirmCommand = async () => {
        x.client.health = async () => ({
            project: '/test',
            mode: 'turbo',
            turbo: {
                active: true,
                remaining: 20,
                expires_in: 0
            }
        });

        return true;
    };

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 0);
});

test('combined approval preserves result if authorization changes', async () => {
    const x = await ready();

    await x.controller.executeAssisted(command(x));

    const previous = x.controller.pending;

    x.controller.confirmCommand = async () => {
        x.client.health = async () => ({
            project: '/test',
            mode: 'turbo',
            turbo: {
                active: false,
                remaining: 19,
                expires_in: 1000
            }
        });

        return true;
    };

    await assert.rejects(
        x.controller.executeAssisted(
            command(x),
            {confirmPreviousDelivery: true}
        )
    );

    assert.equal(x.controller.pending, previous);
    assert.equal(x.executions(), 1);
    assert.equal(x.controller.session.sequence, 1);
});

test('final-step recovery requires no remaining quota', async () => {
    const x = await pausedWithResult({
        controller: {
            createSession: options =>
                new TurboSession({
                    ...options,
                    maxSteps: 1
                })
        }
    });

    x.client.health = async () => ({
        project: '/test',
        mode: 'turbo',
        turbo: {
            active: false,
            remaining: 0,
            expires_in: 1000
        }
    });

    const result =
        await x.controller.recoverAfterDelivery(true);

    assert.equal(result.status, 'COMPLETED');
    assert.equal(x.controller.pending, null);
    assert.equal(x.controller.session.active(), false);
    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 0);
});

test('final-step recovery protects composer draft', async () => {
    const x = await pausedWithResult({
        controller: {
            createSession: options =>
                new TurboSession({
                    ...options,
                    maxSteps: 1
                })
        }
    });

    x.setText('Unsent draft');

    await assert.rejects(
        x.controller.recoverAfterDelivery(true)
    );

    assert.ok(x.controller.pending);
    assert.equal(x.executions(), 1);
});

test('completed recovery cannot execute another command', async () => {
    const x = await pausedWithResult({
        controller: {
            createSession: options =>
                new TurboSession({
                    ...options,
                    maxSteps: 1
                })
        }
    });

    await x.controller.recoverAfterDelivery(true);

    await assert.rejects(
        x.controller.executeAssisted(command(x))
    );

    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 0);
});

test('startup cannot adopt a different chat during health check', async () => {
    const x = setup();
    const starting = x.controller.start();
    x.setPage('https://chatgpt.com/c/other');
    await assert.rejects(starting);
    assert.equal(x.controller.session, null);
});

test('another chat cannot acknowledge a result or stop its own project via an old session', async () => {
    const x = await ready();
    await x.controller.executeAssisted(command(x));
    const pending = x.controller.pending;
    x.setPage('https://chatgpt.com/c/other');
    assert.throws(() => x.controller.acknowledgeResult());
    assert.equal(x.controller.pending, pending);
    await assert.rejects(x.controller.stop());
    assert.equal(x.stops(), 0);
    x.setPage('https://chatgpt.com/c/test');
    x.controller.acknowledgeResult();
    await x.controller.stop();
    assert.equal(x.stops(), 1);
});

test('binding changes during recovery preserve the original pending result', async () => {
    let binding = 'A';
    const x = await pausedWithResult({client: {
        projectId: () => binding,
        health: async () => ({
            project_id: 'A', project: '/a', mode: 'turbo',
            turbo: {active:true, remaining:3, expires_in:120}
        })
    }});
    const pending = x.controller.pending;
    const recovery = x.controller.recoverAfterDelivery(true);
    binding = 'B';
    await assert.rejects(recovery);
    assert.equal(x.controller.pending, pending);
    assert.equal(x.controller.session.state, 'PAUSED');
    assert.throws(() => x.controller.acknowledgeResult());
    await assert.rejects(x.controller.stop());
    assert.equal(x.stops(), 0);
});

test('declining result submission retains output without touching the composer', async () => {
    let preview;
    const x = await ready({controller: {
        confirmResult: text => { preview = text; return false; }
    }});
    await assert.rejects(x.controller.executeAssisted(command(x)));
    assert.ok(preview);
    assert.equal(x.controller.pending, preview);
    assert.equal(x.adapter.composerText(), '');
    assert.equal(x.executions(), 1);
    assert.equal(x.sends(), 0);
    assert.equal(x.controller.canRecoverDelivery(), true);
});

test('navigation during result review prevents insertion and submission', async () => {
    const x = await ready({controller: {
        confirmResult: () => { x.setPage('/c/other'); return true; }
    }});
    await assert.rejects(x.controller.executeAssisted(command(x)));
    assert.ok(x.controller.pending);
    assert.equal(x.adapter.composerText(), '');
    assert.equal(x.sends(), 0);
});

test('withheld result can be released only after stopping in the original chat', async () => {
    const x = await pausedWithResult();
    assert.throws(() => x.controller.dismissStoppedResult());
    await x.controller.stop();
    x.setPage('/c/other');
    assert.throws(() => x.controller.dismissStoppedResult());
    assert.ok(x.controller.pending);
    x.setPage('https://chatgpt.com/c/test');
    x.controller.dismissStoppedResult();
    assert.equal(x.controller.pending, null);
    assert.equal(x.controller.pendingMeta, null);
    assert.equal(x.controller.session.state, 'STOPPED');
    assert.equal(x.sends(), 0);
    assert.equal(x.executions(), 1);
});

test('renewal in another tab during command approval cancels execution', async () => {
    let grant = 'a'.repeat(32);
    const x = await ready({
        client:{health:async()=>({project:'/test', mode:'turbo',
            turbo:{grant_id:grant, active:true, remaining:10, expires_in:60}})},
        controller:{confirmCommand:async()=>{grant='b'.repeat(32);return true;}}
    });
    await assert.rejects(x.controller.executeAssisted(command(x)), /authorization changed/);
    assert.equal(x.executions(),0);
    assert.equal(x.controller.session.sequence,0);
});

test('recovery cannot resume a session with a replacement grant', async () => {
    let grant = 'a'.repeat(32);
    const x = await pausedWithResult({client:{health:async()=>({project:'/test', mode:'turbo',
        turbo:{grant_id:grant, active:true, remaining:10, expires_in:60}})}});
    grant = 'b'.repeat(32);
    await assert.rejects(x.controller.recoverAfterDelivery(true), /authorization changed/);
    assert.ok(x.controller.pending);
    assert.equal(x.executions(),1);
});
