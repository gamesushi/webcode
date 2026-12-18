const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../browser/ui/app.js'),'utf8');

function setup(answers=[]){
  const nodes=[], calls=[], values=new Map([['token','old-test-token']]);
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.value='';this.textContent='';nodes.push(this);}
    append(...els){this.children.push(...els);}
    attachShadow(){return new Element('shadow');}
    setAttribute(){}
    addEventListener(){}
    querySelector(){return null;}
    replaceChildren(){this.children=[];}
    get options(){return this.children;}
  }
  const controller={busy:false,pending:null,session:null,client:{
    projects:async()=>[],
    addProject:async(name,path)=>{calls.push(['add',name,path]);return {project:{id:'test-project'}};}
  }};
  const doc={createElement:tag=>new Element(tag),body:new Element('body')};
  const ctx={document:doc,navigator:{language:'en'},location:{pathname:'/c/test'},
    WEBCODE_CSS:'',WEBCODE_LOGO:'',GM_getValue:(k,d)=>values.has(k)?values.get(k):d,
    GM_setValue:(k,v)=>values.set(k,v),sessionStorage:{},setInterval:()=>{},
    WebCodeLayout:class {constructor(){this.preference='edge';}setOpen(){}},
    mountTurboPanel:()=>controller,
    prompt:(label,initial)=>{calls.push(['prompt',label,initial]);return answers.shift()??null;}
  };
  vm.runInNewContext(source+'\nmountWebCode();',ctx);
  const button=label=>nodes.find(el=>el.tag==='button'&&el.textContent===label);
  return {button,nodes,calls,values,controller};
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
