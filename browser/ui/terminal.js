function mountLocalTerminal(root, panel, layout, make) {
  const button=make('button','Terminal',panel.querySelector('header'));
  const area=make('section','',root); area.className='wc-terminal'; area.hidden=true;
  const bar=make('div','',area);bar.className='terminal-bar';
  const grip=make('div','',area);grip.className='terminal-grip';
  const status=make('span','Terminal · disconnected',bar);
  const start=make('button','Connect',bar), stop=make('button','End shell',bar), hide=make('button','×',bar);
  const tokenButton=make('button','Set Token',bar);
  const tokenStatus=make('span','Token not set',bar);
  let configuredToken='';
  const screen=make('div','',area);screen.className='terminal-screen';
  const frame=make('iframe','',screen);
  frame.title='WebCode local terminal';
  frame.setAttribute('sandbox','allow-same-origin');
  frame.style.cssText='display:block;width:100%;height:100%;border:0;background:#141417';
  let lastTrustedInput=0; let socket=null;
  let term=null,fit=null,active=false,busy=false,secret='',queue=[],timer=null,epoch=0;
  let frameDoc=null, pendingSize=null, lastSize=null;
  tokenButton.onclick=e=>{
    if(!e.isTrusted||active||busy)return;
    const value=window.prompt('Enter Terminal Token','');
    if(value===null)return;
    configuredToken=value.trim();
    tokenStatus.textContent=configuredToken?'Token configured':'Token not set';
  };
  function initTerminal(){
    if(term)return;
    frameDoc=frame.contentDocument;
    if(!frameDoc?.body)throw Error('Terminal frame unavailable');
    const css=frameDoc.createElement('style');
    css.textContent=WEBCODE_XTERM_CSS+'\nhtml,body{margin:0;width:100%;height:100%;overflow:hidden;background:#141417}#terminal{height:100%;width:100%;box-sizing:border-box;padding:4px}';
    frameDoc.head.append(css);
    const mount=frameDoc.createElement('div');mount.id='terminal';frameDoc.body.append(mount);
    for(const type of ['keydown','paste','beforeinput','compositionend','input']){
      frameDoc.addEventListener(type,e=>{
        if(!e.isTrusted){e.stopImmediatePropagation();return;}
        lastTrustedInput=performance.now();
      },true);
    }
    term=new WCXterm.Terminal({cursorBlink:true,scrollback:2000,theme:{background:'#141417'},allowProposedApi:false});
    fit=new WCFit.FitAddon();term.loadAddon(fit);term.open(mount);
    mount.addEventListener('pointerdown',e=>{if(e.isTrusted)term.focus();});
    term.onData(data=>{
      if(!active){
        status.textContent='Input blocked: inactive shell';
        return;
      }
      if(!lastTrustedInput || performance.now()-lastTrustedInput>500){
        status.textContent='Input blocked: trusted event expired';
        return;
      }
      if(frameDoc.activeElement!==term.textarea && !term.element?.contains(frameDoc.activeElement)){
        status.textContent='Input blocked: textarea focus';
        return;
      }
      if(!frameDoc.hasFocus() && document.activeElement!==frame && root.activeElement!==frame){
        status.textContent='Input blocked: document focus';
        return;
      }
      status.textContent='Input accepted';
      const bytes=new TextEncoder().encode(data);
      if(!socket || socket.readyState!==WebSocket.OPEN)return;
      if(socket.bufferedAmount+bytes.length*2>262144){status.textContent='Input buffer full; input not sent';return;}
      for(let i=0;i<bytes.length;i+=8192){
        socket.send(JSON.stringify({type:'input',data:btoa(String.fromCharCode(...bytes.subarray(i,i+8192)))}));
      }
    });
  }
  function resize(){
    if(!term||area.hidden||frame.clientWidth<20||frame.clientHeight<20)return;
    try{fit.fit();const rows=term.rows,cols=term.cols;
      if(active&&socket?.readyState===WebSocket.OPEN&&rows>=2&&rows<=300&&cols>=2&&cols<=500){
        const key=rows+'x'+cols;if(key!==lastSize){socket.send(JSON.stringify({type:'resize',rows,cols}));lastSize=key;}
      }
    }catch(e){status.textContent='Fit: '+e.message;}
  }
  function show(open){if(open&&layout.host.dataset.layout!=='docked'&&!confirm('Docking unavailable. Terminal may cover part of the page. Continue?'))return;area.hidden=!open;layout.terminalOpen=open;layout.apply();if(open)requestAnimationFrame(resize);}
  panel.querySelector('header button[aria-label="Close WebCode"]').addEventListener('click',()=>show(false));
  button.onclick=e=>{if(e.isTrusted)show(area.hidden);};hide.onclick=e=>{if(e.isTrusted)show(false);};
  start.onclick=async e=>{
    if(!e.isTrusted||active||busy)return;
    if(!configuredToken){status.textContent='Set Terminal Token first';return;}
    if(!confirm('Open a full-access local shell? Commands run with your OS account permissions.'))return;
    start.disabled=true;busy=true;
    try{
      initTerminal();
      const ws=new WebSocket('ws://127.0.0.1:8767');socket=ws;
      const timeout=setTimeout(()=>{if(!active)ws.close();},8000);
      ws.onopen=()=>ws.send(JSON.stringify({token:configuredToken}));
      ws.onmessage=e=>{
        if(socket!==ws)return;
        try{const r=JSON.parse(e.data);
          if(r.type==='ready'){clearTimeout(timeout);active=true;busy=false;lastSize=null;status.textContent='Terminal · realtime';resize();term.focus();}
          else if(r.type==='output')term.write(Uint8Array.from(atob(r.data),c=>c.charCodeAt(0)));
          else if(r.type==='error')status.textContent=r.error;
          else if(r.type==='exit')status.textContent='Shell exited';
        }catch(err){status.textContent=err.message;ws.close();}
      };
      ws.onerror=()=>{status.textContent='WebSocket unavailable; check browser policy and local service';};
      ws.onclose=e=>{clearTimeout(timeout);if(socket!==ws)return;active=false;busy=false;start.disabled=false;socket=null;status.textContent+=' · disconnected '+(e.reason||e.code);};
    }catch(err){active=false;busy=false;start.disabled=false;status.textContent=err.message;}
  };
  stop.onclick=e=>{if(!e.isTrusted||!active||!socket)return;if(confirm('End shell and running tasks?'))socket.send(JSON.stringify({type:'close'}));};
  grip.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.button===0){grip.setPointerCapture(e.pointerId);e.preventDefault();}});
  grip.addEventListener('pointermove',e=>{if(grip.hasPointerCapture(e.pointerId)){layout.terminalHeight=Math.max(150,Math.min(window.innerHeight*.55,window.innerHeight-e.clientY));layout.apply();}});
  grip.addEventListener('pointerup',e=>{if(grip.hasPointerCapture(e.pointerId)){grip.releasePointerCapture(e.pointerId);resize();}});
  window.addEventListener('resize',()=>requestAnimationFrame(resize));
  window.addEventListener('pagehide',()=>{active=false;socket?.close();});
}
