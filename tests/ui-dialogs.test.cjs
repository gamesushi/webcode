const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../browser/ui/app.js'),'utf8');

function setup(answers=[],location={hostname:'chatgpt.com', pathname:'/c/test'},bundle=false){
  let tick;
  const windowListeners={};
  const temporary = new Map();
  const nodes=[], calls=[], values=new Map([['token','old-test-token']]);
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.value='';this.textContent='';nodes.push(this);}
    style={setProperty:(k,v)=>{this.style[k]=v;}};
    set innerHTML(value){throw Error('Trusted HTML required');}
    append(...els){this.children.push(...els);}
    attachShadow(){return new Element('shadow');}
    setAttribute(name,value){this[name]=value;}
    addEventListener(){}
    querySelector(selector){
      if(selector==='[data-read-only-grant]')return nodes.find(el=>'data-read-only-grant' in el);
      return null;
    }
    replaceChildren(){this.children=[];}
    get options(){return this.children;}
  }
  const controller={busy:false,pending:null,session:null,notify:message=>calls.push(['status',message]),client:{
    projects:async()=>[],
    addProject:async(name,path)=>{calls.push(['add',name,path]);return {project:{id:'test-project'}};}
  }};
  const doc={createElementNS:(_,tag)=>new Element(tag),createElement:tag=>new Element(tag),body:new Element('body')};
  let binding;
  const ctx={document:doc,navigator:{language:'en'},location,
    createChatAdapter:require('../browser/adapter.js').createChatAdapter,
    TurboController:require('../browser/controller.js').TurboController,
    grantMessages:{en:{stopped:'Grant stopped'}},
    WEBCODE_VERSION:'test',WEBCODE_CSS:'',WEBCODE_LOGO:['svg',{},[]],GM_getValue:(k,d)=>values.has(k)?values.get(k):d,
    GM_setValue:(k,v)=>values.set(k,v),sessionStorage:{getItem:k=>temporary.get(k),setItem:(k,v)=>temporary.set(k,v),removeItem:k=>temporary.delete(k)},
    setInterval:fn=>{tick=fn;},
    WebCodeLayout:class {constructor(){this.preference='edge';}setOpen(){}},
    mountTurboPanel:options=>{binding=options.getProjectId;return controller;},
    confirm:()=>true,
    prompt:(label,initial)=>{calls.push(['prompt',label,initial]);return answers.shift()??null;}
  };
  if (bundle) {
    doc.addEventListener=()=>{};
    Object.assign(ctx,{URL,clearTimeout,setTimeout:()=>1,innerWidth:300,window:{addEventListener(type,listener){windowListeners[type]=listener;}},
      GM_xmlhttpRequest:opts=>{
        calls.push([opts.method,opts.url]);
        opts.onload({status:200,responseText:'{"projects":[]}'});
      }});
    const script=fs.readFileSync(require('node:path').join(__dirname,'../webcode.user.js'),'utf8');
    vm.runInNewContext(script,ctx);
  } else vm.runInNewContext(source+'\nmountWebCode();',ctx);
  const button=label=>nodes.find(el=>el.tag==='button'&&el.textContent===label);
  return {button,nodes,calls,values,controller,binding,tick,windowListeners,location:ctx.location,
    picker:nodes.find(n=>n.tag==='select'),connection:nodes.find(n=>n.className==='connection')};
}
const click={isTrusted:true};
test('token uses a trusted native prompt, never a password or text input',()=>{
  const x=setup(['  new-test-token  ']);
  assert.equal(x.nodes.filter(n=>n.tag==='input'&&n.type!=='checkbox').length,0);
  x.button('Set / update token').onclick(click);
  assert.equal(x.values.get('token'),'new-test-token');
  assert.equal(x.calls[0][2],'');
  assert.ok(!x.nodes.some(n=>n.textContent.includes('new-test-token')));
});
test('cancel or empty token preserves saved token',()=>{
  for(const value of [null,'  ']){
    const x=setup([value]);x.button('Set / update token').onclick(click);
    assert.equal(x.values.get('token'),'old-test-token');
  }
});
test('token dialog rejects synthetic click and busy or pending session',()=>{
  const x=setup(['new-test-token']);const b=x.button('Set / update token');
  b.onclick({isTrusted:false});x.controller.busy=true;b.onclick(click);
  x.controller.busy=false;x.controller.pending={};b.onclick(click);
  assert.equal(x.calls.length,0);assert.equal(x.values.get('token'),'old-test-token');
});
test('project registration uses two native prompts',async()=>{
  const x=setup(['Project B','/tmp/project-b']);
  await x.button('+ Add').onclick(click);
  assert.deepEqual(x.calls.filter(c=>c[0]==='add'),[['add','Project B','/tmp/project-b']]);
});
test('cancelled or relative project path does not register',async()=>{
  for(const value of [null,'relative']){
    const x=setup(['Project B',value]);await x.button('+ Add').onclick(click);
    assert.ok(!x.calls.some(c=>c[0]==='add'));
  }
});

const project={id:'p_'+'a'.repeat(32),name:'A',root:'/a'};
const key='wc.project.chat.test';

test('connection check distinguishes turbo mode from a stopped project grant', async()=>{
  const x=setup();
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  const turbo={active:false,remaining:3,expires_in:200};
  x.controller.client.health=async()=>({mode:'turbo',project:'/a',turbo});
  await x.button('Check connection').onclick();
  assert.equal(x.connection.textContent,'/a · turbo');
  assert.deepEqual(x.calls.at(-1),['status','Grant stopped']);
  turbo.active=true;
  await x.button('Check connection').onclick();
  assert.match(x.calls.at(-1)[1],/remaining 3/);
});

test('single project still requires explicit selection in the workspace',async()=>{
  const x=setup();
  x.controller.client.projects=async()=>[project];
  await x.button('↻').onclick();
  assert.equal(x.values.has(key),false);
  assert.throws(x.binding,/Bind/);
  x.picker.value=project.id;
  x.picker.onchange(click);
  assert.equal(x.binding(),project.id);
  x.controller.pending='result';
  x.picker.value='';
  x.picker.onchange(click);
  assert.equal(x.binding(),project.id);
  assert.equal(x.picker.value,project.id);
});

test('failed authentication stops connection before health and clears stale choices',async()=>{
  const x=setup();
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  await x.button('↻').onclick();
  let checks=0;
  x.controller.client.health=async()=>{checks++;};
  x.controller.client.projects=async()=>{throw Object.assign(Error('Invalid or expired token'),{code:'AUTH'});};
  await x.button('Check connection').onclick();
  assert.equal(checks,0);
  assert.match(x.connection.textContent,/Invalid or expired token/);
  assert.equal(x.picker.value,'');
  assert.throws(x.binding,/Bind/);
});

test('late registry response from before token replacement is ignored',async()=>{
  const x=setup(['new-test-token']);
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  const loading=x.button('↻').onclick();
  x.button('Set / update token').onclick(click);
  await loading;
  assert.equal(x.picker.value,'');
  assert.throws(x.binding,/Bind/);
});

test('remove returning after navigation cannot erase a different chat binding',async()=>{
  const x=setup();
  x.values.set(key,project.id);
  x.values.set('wc.project.chat.other','other');
  x.controller.client.projects=async()=>[project];
  await x.button('↻').onclick();
  x.controller.client.removeProject=async()=>{x.location.pathname='/c/other';};
  await x.button('Remove').onclick(click);
  assert.equal(x.values.get('wc.project.chat.other'),'other');
});

test('Gemini bindings stay separate from ChatGPT, unsaved chats and other account paths',async()=>{
  const id='1234567890abcdef';
  const x=setup([],{hostname:'gemini.google.com',pathname:'/app'});
  x.values.set('wc.project.chat.'+id,project.id);
  x.controller.client.projects=async()=>[project];
  await x.button('↻').onclick();
  x.picker.value=project.id;
  x.picker.onchange(click);
  x.location.pathname='/app/'+id;
  assert.throws(x.binding,/Bind/);
  x.tick();
  assert.equal(x.picker.value,'');
  x.picker.value=project.id;
  x.picker.onchange(click);
  assert.equal(x.binding(),project.id);
  assert.equal(x.values.get('wc.project.gemini.default.'+id),project.id);
  x.location.pathname='/u/1/app/'+id;
  x.tick();
  assert.throws(x.binding,/Bind/);
  x.location.pathname='/app/'+id;
  x.tick();
  assert.equal(x.binding(),project.id);
  x.picker.value='';
  x.picker.onchange(click);
  assert.equal(x.values.get('wc.project.chat.'+id),project.id);
});

test('installable bundle mounts both providers with SVG, narrow edge/pin layout and theme changes',()=>{
  for (const [hostname,pathname] of [['chatgpt.com','/c/test'],['gemini.google.com','/app'],
                                     ['gemini.google.com','/u/1/app/0123456789abcdef']]) {
    const x=setup([],{hostname,pathname},true);
    const [host]=x.nodes.find(n=>n.tag==='body').children;
    const panel=x.nodes.find(n=>n.tag==='section');
    assert.equal(x.nodes.filter(n=>n.tag==='svg').length,2);
    assert.equal(host.dataset.layout,'collapsed');
    assert.equal(host.style['--wc-width'],'288px');
    x.nodes.find(n=>n.className==='launcher').onclick();
    assert.equal(host.dataset.layout,'edge');
    x.button('◇').onclick();
    assert.equal(host.dataset.layout,'pinned');
    x.button('◆').onclick();
    assert.equal(host.dataset.layout,'edge');
    const theme=x.nodes.find(n=>n.tag==='select'&&n.options.some(o=>o.value==='dark'));
    for (const mode of ['dark','light','auto']) {
      theme.value=mode;
      theme.onchange();
      assert.equal(panel.dataset.theme,mode);
    }
    assert.deepEqual(x.calls,[['GET','http://127.0.0.1:8765/projects']]);
  }
});

test('installable bundle ignores Gemini shares, unrelated routes and lookalike hosts',()=>{
  for (const [hostname,pathname] of [['gemini.google.com','/share/0123456789ab'],
                                    ['gemini.google.com','/apps'],['gemini.google.com.example','/app']]) {
    const x=setup([],{hostname,pathname},true);
    assert.equal(x.nodes.find(n=>n.tag==='body').children.length,0);
    assert.deepEqual(x.calls,[]);
  }
});

test('connection names the Bridge registry only for known environments', async()=>{
  const x=setup();
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  for(const environment of ['custom','production','unexpected']){
    x.controller.client.health=async()=>({mode:'standard',project:'/a',environment});
    await x.button('Check connection').onclick();
    assert.equal(x.connection.textContent, '/a · standard'+(environment==='unexpected'?'':' · '+environment));
  }
});

test('read-only request button follows language changes in the built userscript',()=>{
  const x=setup([],undefined,true);
  const language=x.nodes.find(n=>n.tag==='select'&&n.options.some(o=>o.value==='zh'));
  const button=x.button('Request or renew read-only Turbo');
  assert.ok(button);
  language.value='ja';
  language.onchange();
  assert.match(button.textContent,/読み取り専用/);
  language.value='zh';
  language.onchange();
  assert.match(button.textContent,/只读/);
});

test('settings identify the installed bundle even while Bridge is offline',()=>{
  const script=fs.readFileSync(require('node:path').join(__dirname,'../webcode.user.js'),'utf8');
  const version=script.match(/@version\s+(\S+)/)[1];
  const x=setup([],undefined,true);
  assert.ok(x.nodes.some(el=>el.textContent==='WebCode '+version));
});

test('read failures are localized on language change without a request or leaking details',async()=>{
  const x=setup();
  let requests=0;
  x.controller.client.projects=async()=>{
    requests++;
    throw Object.assign(Error('untrusted detail'),{code:'TRANSPORT'});
  };
  await x.button('Check connection').onclick();
  assert.match(x.connection.textContent,/127\.0\.0\.1:8765/);
  const language=x.nodes.find(n=>n.tag==='select'&&n.options.some(o=>o.value==='zh'));
  for (const [lang,expected,add] of [['zh',/无法连接/,'+ 添加'],['ja',/接続できません/,'+ 追加']]){
    language.value=lang;
    language.onchange();
    assert.match(x.connection.textContent,expected);
    assert.doesNotMatch(x.connection.textContent,/untrusted|执行状态|execution state/);
    assert.ok(x.button(add));
  }
  assert.equal(requests,1);
  assert.throws(x.binding);
});

test('settings clear a stale Bridge version on failed health or credential change',async()=>{
  const x=setup(['replacement']);
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  const check=x.button('Check connection');
  const version=()=>x.nodes.some(el=>el.textContent.includes('Bridge 0.4.1.0'));
  const ok=async()=>({project:'/a',version:'0.4.1.0',mode:'standard'});
  x.controller.client.health=ok;
  await check.onclick();
  assert.ok(version());
  x.controller.client.health=async()=>{throw Object.assign(Error(),{code:'AUTH'});};
  await check.onclick();
  assert.match(x.connection.textContent,/Invalid or expired token/);
  assert.ok(!version());
  x.controller.client.health=ok;
  await check.onclick();
  assert.ok(version());
  x.button('Set / update token').onclick(click);
  assert.ok(!version());
});

test('late failed health response cannot overwrite a different project selection',async()=>{
  const x=setup();
  x.values.set(key,project.id);
  x.controller.client.projects=async()=>[project];
  x.controller.client.health=async()=>{
    x.picker.value='';
    x.picker.onchange(click);
    throw Object.assign(Error(),{code:'TRANSPORT'});
  };
  await x.button('Check connection').onclick();
  assert.equal(x.connection.textContent,'No project selected.');
});

test('registry timeout blocks access but restores the original binding without a stale quota',async()=>{
  const x=await grantedView();
  const check=x.button('Check connection');
  let healthChecks=0;
  x.controller.client.health=async()=>{
    healthChecks++;
    return {project:'/a',version:'0.4.2.0',mode:'turbo',
      turbo:{active:true,remaining:20,expires_in:1790}};
  };
  x.controller.client.projects=async()=>{throw Object.assign(Error(),{code:'TRANSPORT'});};
  await check.onclick();
  assert.match(x.connection.textContent,/Cannot reach/);
  assert.equal(x.picker.value,'');
  assert.throws(x.binding);
  assert.equal(x.values.get(key),project.id);
  assert.doesNotMatch(x.lastStatus(),/remaining/);
  x.controller.client.projects=async()=>[x.other,project];
  await x.button('↻').onclick();
  assert.equal(x.connection.textContent,'Project selected. Check connection.');
  assert.equal(x.binding(),project.id);
  assert.ok(!x.nodes.some(el=>el.textContent.includes(' · Bridge ')));
  assert.doesNotMatch(x.lastStatus(),/remaining/);
  assert.equal(healthChecks,0);
  await check.onclick();
  assert.equal(healthChecks,1);
  assert.match(x.lastStatus(),/remaining 20/);
});

async function grantedView(pathname='/c/test'){
  const x=setup(['new-test-token'],{hostname:'chatgpt.com',pathname});
  const other={id:'p_'+'b'.repeat(32),name:'B',root:'/b'};
  x.controller.client.projects=async()=>[project,other];
  x.controller.client.health=async()=>({project:'/a',version:'0.4.2.0',mode:'turbo',
    turbo:{active:true,remaining:5,expires_in:30}});
  await x.button('↻').onclick();
  x.picker.value=project.id;
  x.picker.onchange(click);
  await x.button('Check connection').onclick();
  assert.match(x.calls.at(-1)[1],/remaining 5/);
  return {...x,other,lastStatus:()=>x.calls.filter(c=>c[0]==='status').at(-1)[1]};
}

test('saving a new chat clears its temporary Turbo quota display without binding it',async()=>{
  const x=await grantedView('/');
  x.location.pathname='/c/new-saved-chat';
  x.tick();
  assert.equal(x.picker.value,'');
  assert.match(x.lastStatus(),/Bind this chat/);
  assert.throws(x.binding);
});

test('a different project or token never inherits an idle quota display',async()=>{
  const x=await grantedView();
  x.picker.value=x.other.id;
  x.picker.onchange(click);
  assert.match(x.lastStatus(),/Check connection/);
  const y=await grantedView();
  y.button('Set / update token').onclick(click);
  assert.match(y.lastStatus(),/Bind this chat/);
});

test('registry removal or failed health invalidates the last grant display',async()=>{
  const x=await grantedView();
  x.controller.client.projects=async()=>[x.other];
  await x.button('↻').onclick();
  assert.equal(x.picker.value,'');
  assert.doesNotMatch(x.connection.textContent,/\/a/);
  assert.match(x.lastStatus(),/Bind this chat/);
  const y=await grantedView();
  y.controller.client.health=async()=>{throw Object.assign(Error(),{code:'TRANSPORT'});};
  await y.button('Check connection').onclick();
  assert.doesNotMatch(y.lastStatus(),/remaining 5/);
});

test('navigation preserves pending review and never resets an ongoing session',async()=>{
  const x=await grantedView();
  x.controller.pending='retained';
  x.controller.session={state:'PAUSED'};
  x.controller.notify('Review pending');
  x.location.pathname='/c/other';
  x.tick();
  assert.equal(x.lastStatus(),'Review pending');
  assert.equal(x.controller.pending,'retained');
  assert.equal(x.controller.session.state,'PAUSED');
});

test('edge panel yields to the host editor without closing pinned or internal controls',()=>{
  const x=setup([],undefined,true);
  const host=x.nodes.find(n=>n.tag==='body').children[0];
  const focus=x.windowListeners.focusin;
  const editor={isContentEditable:true};
  x.nodes.find(n=>n.className==='launcher').onclick();
  assert.equal(typeof focus,'function');
  focus({target:host,isTrusted:true});
  focus({target:editor,isTrusted:false});
  assert.equal(host.dataset.layout,'edge');
  focus({target:editor,isTrusted:true});
  assert.equal(host.dataset.layout,'collapsed');
  x.nodes.find(n=>n.className==='launcher').onclick();
  x.button('◇').onclick();
  focus({target:editor,isTrusted:true});
  assert.equal(host.dataset.layout,'pinned');
});

test('English installable panel has no Chinese controls and re-renders in place',async()=>{
  const x=setup([],undefined,true);
  const lang=x.nodes.find(n=>n.tag==='select'&&n.options.some(o=>o.value==='zh'));
  const action=name=>x.nodes.find(n=>n['data-action']===name);
  for (const code of ['en','ja','zh','en']) {
    lang.value=code;
    lang.onchange();
    const labels=x.nodes.filter(n=>!['style','option'].includes(n.tag))
      .flatMap(n=>[n.textContent,n.placeholder,n['aria-label']]).filter(Boolean).join(' ');
    if(code==='en') assert.doesNotMatch(labels,/\p{Script=Han}/u);
    assert.equal(action('start').textContent,{en:'Start & copy handshake',zh:'启动并复制握手',ja:'開始してハンドシェイクをコピー'}[code]);
    assert.equal(action('review').hidden,true);
    assert.equal(action('detect').hidden,true);
  }
  assert.equal(x.calls.length,1);
});
