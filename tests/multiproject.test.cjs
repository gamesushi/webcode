const test=require('node:test');
const assert=require('node:assert/strict');
const {BridgeClient}=require('../browser/client.js');

const pA='p_'+'a'.repeat(32);
const pB='p_'+'b'.repeat(32);
const response=(v,status=200)=>({status,responseText:JSON.stringify(v)});

function make(getProjectId,transport){
  return new BridgeClient({getProjectId,getToken:()=> 'token',transport});
}

test('health selects bound project without changing other tabs',async()=>{
  const urls=[];
  const transport=async opt=>{
    urls.push(opt.url);
    const id=opt.url.includes(pB)?pB:pA;
    return response({status:'ready',version:'0.4.1.0',project_id:id,project:'/tmp/'+id,mode:'standard'});
  };
  const a=make(()=>pA,transport),b=make(()=>pB,transport);
  assert.equal((await a.health()).project_id,pA);
  assert.equal((await b.health()).project_id,pB);
  assert.match(urls[0],new RegExp(pA));
  assert.match(urls[1],new RegExp(pB));
});

test('execution routes from binding, not untrusted AI project_id',async()=>{
  let sent;
  const client=make(()=>pA,async opt=>{
    sent=JSON.parse(opt.data);
    return response({id:'c1',project_id:pA,exit_code:0,stdout:'ok',stderr:''});
  });
  await client.execute({type:'webagent.command',id:'c1',argv:['bridge','info'],project_id:pB});
  assert.equal(sent.project_id,pA);
});

test('refuse execution result from wrong project',async()=>{
  const client=make(()=>pA,async()=>response({id:'c1',project_id:pB,exit_code:0,stdout:'ok',stderr:''}));
  await assert.rejects(client.execute({type:'webagent.command',id:'c1',argv:['bridge','info']}),{code:'PROJECT'});
});

test('health refuses backend cross project route',async()=>{
  const client=make(()=>pA,async()=>response({status:'ready',version:'0.4.1.0',project_id:pB,project:'/b'}));
  await assert.rejects(client.health(),{code:'PROJECT'});
});

test('project list parses and rejects invalid ids',async()=>{
  const client=make(()=>pA,async()=>response({version:1,projects:[{id:pA,name:'A',root:'/a'}]}));
  assert.equal((await client.projects())[0].id,pA);
  const bad=make(()=>pA,async()=>response({projects:[{id:'../../etc',name:'evil',root:'/tmp'}]}));
  await assert.rejects(bad.projects(),{code:'PROTOCOL'});
});

test('invalid binding fails closed before sending',async()=>{
  const client=make(()=>'/etc',async()=>{throw Error('Should not be requested')});
  await assert.rejects(client.health(),{code:'PROJECT'});
});

test('Turbo controller refuses project binding changed mid-session',async()=>{
  globalThis.crypto ??= require('node:crypto').webcrypto;
  const {TurboController}=require('../browser/controller.js');
  const {TurboSession}=require('../browser/session.js');
  let active=pA;
  const client={
    projectId:()=>active,
    health:async()=>({project_id:active,project:'/tmp/a',mode:'turbo',turbo:{active:true,remaining:20,expires_in:1800}}),
    executeAutomatic:async()=>{throw Error('Should never execute')},
    formatResult:JSON.stringify
  };
  const controller=new TurboController({
    adapter:{snapshot:()=>{},composerText:()=>'',generating:()=>false,normalize:x=>x},
    client,
    createSession:c=>new TurboSession(c),
    confirmCommand:async()=>true,
    getPage:()=>'/c/current',
    delay:async()=>{}
  });
  await controller.start();controller.ready();
  active=pB;
  assert.throws(()=>controller.ensureCurrent(controller.epoch),/Session changed/);
});

test('Turbo stop checks the project in the response',async()=>{
  const client=make(()=>pA,async opt=>{
    assert.equal(JSON.parse(opt.data).project_id,pA);
    return response({status:'stopped',project_id:pB});
  });
  await assert.rejects(client.stopTurbo(),{code:'PROJECT'});
});

test('changed binding blocks stop and execution before transport', async()=>{
  let requests=0;
  const client=make(()=>pB,async()=>{requests++;});
  await assert.rejects(client.stopTurbo(pA),{code:'PROJECT'});
  await assert.rejects(client.executeAutomatic({
    type:'webagent.command',id:'check',argv:['bridge','info']
  },pA),{code:'PROJECT'});
  assert.equal(requests,0);
});
