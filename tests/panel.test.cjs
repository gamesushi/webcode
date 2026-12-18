const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
globalThis.crypto ??= require('node:crypto').webcrypto;

function panel(location = {hostname:'chatgpt.com', pathname:'/c/test'}) {
    const buttons = new Map(), fields = [], requests = [], confirmations = [], nodes = [];
    const pid = 'p_' + 'a'.repeat(32);
    const document = {
        createElement(tag) {
            const el = {
                style:{}, value:'', append(){}, setAttribute(){},
                addEventListener(event, handler) {
                    if (event === 'click') buttons.set(el.textContent, handler);
                }
            };
            if (tag === 'textarea') fields.push(el);
            nodes.push(el);
            return el;
        },
        addEventListener(){}, querySelectorAll(){return [];}
    };
    const ctx = {
        document, location, GM_getValue: () => 'test-only', GM_setClipboard(text){ctx.clipboard=text;},
        confirm: message => { confirmations.push(message); return true; },
        GM_xmlhttpRequest(options) {
            const data = options.data && JSON.parse(options.data);
            requests.push(data);
            const result = data ?
                {id:data.id, project_id:pid, exit_code:0, stdout:'ok', stderr:''} :
                {status:'ready', project:'/a', version:'0.4.1.0', project_id:pid,
                 mode:'turbo', turbo:{active:true, remaining:3, expires_in:60}};
            options.onload({status:200, responseText:JSON.stringify(result)});
        }
    };
    for (const name of ['session','detector','client','controller','diagnostics','adapter']) {
        Object.assign(ctx, require('../browser/'+name+'.js'));
    }
    let now = 0;
    ctx.CommandDetector = class extends ctx.CommandDetector {
        constructor(){ super({clock:() => now}); }
    };
    const source = fs.readFileSync(path.join(__dirname,'../browser/panel.js'),'utf8');
    const mount = vm.runInNewContext(source+'\nmountTurboPanel', ctx);
    const adapter = ctx.createChatAdapter(location,{doc:document});
    const controller = mount({body:document.createElement('div'), adapter, getProjectId:()=>pid});
    controller.delay = async ms => {now += ms;};
    const click = (label, isTrusted=true) => buttons.get(label)({isTrusted});
    return {controller, click, fields, requests, confirmations, location, nodes,ctx};
}

const start = '启动 Turbo / 复制握手消息';
const detect = '识别当前会话指令';
const execute = '审批并执行 / 合并确认';

test('real adapter and detector require one stable final answer through the approval click', async () => {
    const x = panel();
    const rows = [];
    x.ctx.document.querySelectorAll = key => key === 'pre code' ? rows : [];
    await x.click(start);
    const session = x.controller.session.id;
    function reply(id) {
        const nodes = {};
        const closest = key => nodes[key] || null;
        nodes['[data-turn-key]'] = {getAttribute: ()=>'turn-'+id};
        nodes['[data-turn-response="answer"]'] = {closest};
        nodes['[data-chatgpt-assistant-response][data-final-response]'] = {closest};
        nodes['[data-response-body]'] = {closest,getAttribute: ()=>'body-'+id};
        return {closest,getBoundingClientRect:()=>({height:134}),
            textContent:JSON.stringify({type:'webagent.command',session,seq:1,id,argv:['bridge','info']})};
    }
    rows.push(reply('first'));
    await x.click(detect);
    assert.equal(JSON.parse(x.fields[0].value).id,'first');
    rows.push(reply('second'));
    await x.click(execute);
    assert.equal(x.confirmations.length,1);
    assert.equal(x.requests.filter(Boolean).length,0);
    await x.click(detect);
    assert.ok(x.nodes.some(el=>el.textContent?.includes('多条候选指令')));
});

test('restart via pause keeps the grant, omits local paths and rejects old commands', async () => {
    const x = panel();
    await x.click(start);
    assert.doesNotMatch(x.ctx.clipboard,/\/a/);
    const old = x.controller.session.id;
    await x.click(start);
    assert.equal(x.controller.session.id,old);
    assert.ok(x.nodes.some(el=>el.textContent?.includes('暂停 Turbo')));
    await x.click('暂停 Turbo');
    await x.click(start);
    assert.notEqual(x.controller.session.id,old);
    assert.equal(x.requests.filter(Boolean).length,0);
    x.controller.adapter.rawBlocks = () => [{
        source:'assistant',fresh:true,complete:true,messageId:'old',
        text:JSON.stringify({type:'webagent.command',session:old,seq:1,id:'old',argv:['bridge','info']})
    }];
    await x.click(detect);
    assert.equal(x.fields[0].value,'');
});

test('project health reports a stopped grant without asking for a replacement credential', async () => {
    const x = panel();
    x.controller.client.health = async()=>({mode:'turbo',turbo:{active:false,remaining:3,expires_in:80}});
    await x.click(start);
    assert.ok(x.nodes.some(el=>el.textContent?.includes('授权已停止')));
    assert.equal(x.ctx.clipboard,undefined);
});

test('panel ignores synthetic startup and requires a stable chat before handshake', async () => {
    const x = panel();
    await x.click(start, false);
    x.location.pathname = '/';
    await x.click(start);
    const warning = x.nodes.find(el => el.textContent?.includes('固定地址'));
    assert.ok(warning);
    assert.match(warning.style.cssText, /color:\s*var\(--fg[,)]/);
    assert.equal(x.requests.length, 0);
    assert.equal(x.confirmations.length, 0);
});

test('recognition rejects user, unknown, changing and ambiguous replies before approval', async () => {
    const x = panel();
    await x.click(start);
    const c = x.controller;
    const block = {
        source:'assistant',fresh:true,complete:true,messageId:'reply',
        text:JSON.stringify({type:'webagent.command',session:c.session.id,seq:1,id:'first',argv:['bridge','info']})
    };
    for (const blocks of [[{...block,source:'user'}], [{...block,source:'unknown'}],
                          [block,{...block,messageId:'other'}]]) {
        c.adapter.rawBlocks = () => blocks;
        await x.click(detect);
        assert.equal(x.fields[0].value, '');
    }
    let pass = 0;
    c.adapter.rawBlocks = () => [{...block, messageId:String(++pass)}];
    await x.click(detect);
    assert.equal(x.fields[0].value, '');
    c.adapter.rawBlocks = () => [block];
    await x.click(detect);
    assert.equal(JSON.parse(x.fields[0].value).id, 'first');
    assert.equal(x.requests.filter(Boolean).length, 0);
    c.adapter.rawBlocks = () => [{...block,source:'unknown'}];
    await x.click(execute);
    assert.equal(x.confirmations.length, 1);
    assert.equal(x.requests.length, 1);
});

test('three read-only approvals include separate result reviews and retain the final result', async () => {
    const x = panel();
    await x.click(start);
    const c = x.controller;
    let draft = '', sends = 0;
    c.adapter.composerText = () => draft;
    c.adapter.fill = value => {draft = value; return true;};
    c.adapter.send = value => {assert.equal(draft,value); sends++; draft='';};
    for (let seq=1; seq<=3; seq++) {
        x.fields[0].value = JSON.stringify({
            type:'webagent.command',session:c.session.id,seq,id:'read-'+seq,argv:['bridge','info']
        });
        await x.click(execute);
        assert.equal(sends, seq);
        assert.equal(c.pending, x.fields[1].value);
    }
    assert.equal(c.session.state, 'COMPLETED');
    assert.equal(x.confirmations.filter(s=>s.includes('确认后将填入并发送')).length, 3);
    assert.equal(x.requests.filter(Boolean).length, 3);
    x.location.pathname = '/c/other';
    await x.click('确认送达 / 恢复会话');
    assert.ok(c.pending);
    x.location.pathname = '/c/test';
    await x.click('确认送达 / 恢复会话');
    assert.equal(c.pending,null);
});

function geminiPanel() {
    const x = panel({hostname:'gemini.google.com', pathname:'/app/0123456789abcdef'});
    const fixture = {turns:[], blocks:[], sends:[], generating:false, attachment:false};
    const visible = {
        closest:()=>null, getBoundingClientRect:()=>({height:30})
    };
    const area = {
        querySelector:()=>fixture.attachment ? {} : null,
        querySelectorAll:selector=>selector.includes('[data-test-id="send-button-container"] button')
            ? fixture.buttons : []
    };
    const editor = {
        ...visible, innerText:'', tagName:'DIV',
        closest:selector=>selector==='input-area-v2' ? area : null,
        focus(){},
        dispatchEvent(event) {
            assert.equal(event.type,'paste');
            event.preventDefault();
            editor.innerText = event.clipboardData.getData('text/plain');
        }
    };
    const button = {
        ...visible, label:'发送',
        getAttribute:key=>key==='aria-label' ? button.label : null,
        click(){fixture.sends.push(editor.innerText); editor.innerText='';}
    };
    fixture.editors = [editor];
    fixture.buttons = [button];
    x.ctx.document.defaultView = {
        DataTransfer:class {
            setData(type,text){this[type]=text;}
            getData(type){return this[type];}
        },
        ClipboardEvent:class {
            constructor(type,options){this.type=type;Object.assign(this,options);}
            preventDefault(){this.defaultPrevented=true;}
        }
    };
    x.ctx.document.querySelectorAll = selector=>{
        if (selector==='.conversation-container') return fixture.turns;
        if (selector==='pre code, code-block code') return fixture.blocks;
        if (selector==='input-area-v2 rich-textarea .ql-editor[contenteditable="true"][role="textbox"]') return fixture.editors;
        if (selector.includes('.send-button.stop')) return fixture.generating ? [visible] : [];
        return [];
    };
    function reply(id='abc123') {
        const turn = {id};
        fixture.turns.push(turn);
        const parents = {
            '.conversation-container':turn,
            'model-response':{closest:key=>parents[key]},
            '.presented-response-container message-content .markdown':{closest:key=>parents[key]}
        };
        const block = {
            ...visible, closest:key=>parents[key] || null,
            textContent:JSON.stringify({type:'webagent.command',session:x.controller.session.id,
                seq:1, id:'read-'+id, argv:['bridge','read','README.md']})
        };
        fixture.blocks.push(block);
        return {parents,block,turn};
    }
    return {...x,fixture,editor,button,reply,adapter:x.controller.adapter};
}

test('Gemini requires a saved app conversation before starting Turbo',async()=>{
    const x=geminiPanel();
    for (const path of ['/app','/app/','/app/new','/app/settings','/u/0/app','/share/0123456789abcdef',
                        '/c/test','/app/0123456789abcdef/edit']) {
        x.location.pathname=path;
        await x.click(start);
    }
    assert.equal(x.requests.length,0);
    x.location.pathname='/u/0/app/0123456789abcdef';
    await x.click(start);
    assert.match(x.ctx.clipboard,/webagent.command/);
    x.location.pathname='/u/1/app/0123456789abcdef';
    assert.equal(x.controller.sameContext(),false);
});

test('Gemini verifies a fresh answer, approves one read and reviews delivery separately',async()=>{
    const x=geminiPanel();
    await x.click(start);
    x.reply();
    await x.click(detect);
    assert.equal(JSON.parse(x.fields[0].value).id,'read-abc123');
    assert.equal(x.requests.filter(Boolean).length,0);
    await x.click(execute);
    assert.equal(x.confirmations.length,3);
    assert.equal(x.requests.filter(Boolean).length,1);
    assert.deepEqual(x.fixture.sends,[x.controller.pending]);
    assert.match(x.controller.pending,/stdout/);
    await x.click('确认送达 / 恢复会话');
    assert.equal(x.controller.pending,null);
});

test('Gemini refuses historical, unidentified, duplicate, hidden, user and thought blocks',async()=>{
    const x=geminiPanel();
    x.fixture.turns.push({id:'old'});
    await x.click(start);
    x.fixture.turns.length=0;
    const {parents,block,turn}=x.reply('old');
    const current=()=>x.adapter.rawBlocks()[0];
    assert.equal(current().fresh,false);
    turn.id='';
    assert.equal(current().complete,false);
    turn.id='now';
    assert.equal(current().complete,true);
    x.fixture.turns.push({id:turn.id});
    assert.equal(current().complete,false);
    x.fixture.turns.pop();
    for (const key of ['user-query, .user-query-container','model-thoughts, thinking-overlay, [contenteditable="true"]',
                       '[hidden], [inert], [aria-hidden="true"]']) {
        parents[key]={};
        assert.equal(current().complete,false);
        delete parents[key];
    }
    block.checkVisibility=()=>false;
    assert.equal(current().complete,false);
    delete block.checkVisibility;
    for (const key of ['model-response','.presented-response-container message-content .markdown']) {
        const original=parents[key];
        delete parents[key];
        assert.equal(current().source,'unknown');
        parents[key]=original;
    }
    x.fixture.generating=true;
    assert.equal(current().complete,false);
    await x.click(detect);
    assert.equal(x.fields[0].value,'');
});

test('Gemini rechecks the candidate and blocks ambiguous replies before approval',async()=>{
    const x=geminiPanel();
    await x.click(start);
    x.reply();
    await x.click(detect);
    assert.ok(x.fields[0].value);
    x.reply('other');
    await x.click(execute);
    assert.equal(x.requests.filter(Boolean).length,0);
    assert.equal(x.confirmations.length,1);
});

test('Gemini protects existing drafts, attachments and ambiguous editors',()=>{
    const {adapter,editor,fixture}=geminiPanel();
    editor.innerText='unsent';
    assert.throws(()=>adapter.fill('result'),/already contains/);
    assert.equal(editor.innerText,'unsent');
    editor.innerText='';
    fixture.attachment=true;
    assert.equal(adapter.composer(),null);
    fixture.attachment=false;
    fixture.editors.push(editor);
    assert.equal(adapter.composer(),null);
    fixture.editors.pop();
    fixture.generating=true;
    assert.throws(()=>adapter.fill('result'),/generating/);
    assert.equal(editor.innerText,'');
});

test('Gemini never clicks a reused stop, unknown, disabled or ambiguous send control',()=>{
    const {adapter,editor,button,fixture}=geminiPanel();
    editor.innerText='result';
    for (const label of ['Stop response','停止回答','语音输入','Send feedback',null]) {
        button.label=label;
        assert.throws(()=>adapter.send('result'),/unavailable/);
    }
    for (const label of ['发送','Send message','送信']) {
        button.label=label;
        assert.equal(adapter.sendButton(),button);
    }
    button.disabled=true;
    assert.equal(adapter.sendButton(),null);
    button.disabled=false;
    fixture.buttons.push(button);
    assert.equal(adapter.sendButton(),null);
    fixture.buttons.pop();
    assert.throws(()=>adapter.send('changed'),/mismatch/);
    assert.deepEqual(fixture.sends,[]);
});

test('Gemini refuses to paste if focus moves to another input',()=>{
    const x=geminiPanel();
    x.ctx.document.activeElement={};
    assert.throws(()=>x.adapter.fill('result'),/focus/);
    assert.equal(x.editor.innerText,'');
});

test('Gemini keeps the result without sending after navigation during insertion',async()=>{
    const x=geminiPanel();
    await x.click(start);
    x.reply();
    await x.click(detect);
    x.controller.delay=async()=>{x.location.pathname='/app/1234567890abcdef';};
    await x.click(execute);
    assert.ok(x.controller.pending);
    assert.equal(x.controller.session.state,'PAUSED');
    assert.deepEqual(x.fixture.sends,[]);
    assert.equal(x.requests.filter(Boolean).length,1);
});
