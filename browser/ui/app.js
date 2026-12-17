function mountWebCode() {
    const host = document.createElement('div');
    const root = host.attachShadow({mode:'closed'});
    const style = document.createElement('style');
    style.textContent = WEBCODE_CSS;
    root.append(style);
    const make = (tag, text, parent) => { const e=document.createElement(tag); if(text) e.textContent=text; if(parent) parent.append(e); return e; };
    const languages = {
      en:['Workspace','Activity','Settings','Connect local service','Connection token','Check connection','Developer mode','Theme','Language','No persistent history yet. Results are retained in the current session.','Project permissions are configured locally.','Close','Start by connecting the local service, then start a session.'],
      zh:['工作台','执行历史','设置','连接本地服务','连接令牌','检查连接','开发者模式','主题','语言','尚无持久化历史。当前会话保留执行结果。','项目权限由本地服务配置。','收起','先连接本地服务，再启动会话。'],
      ja:['ワークスペース','履歴','設定','ローカルサービスに接続','接続トークン','接続確認','開発者モード','テーマ','言語','永続履歴は未対応です。現在のセッションの結果を保持します。','権限はローカルサービスで設定します。','閉じる','サービスに接続してセッションを開始してください。']
    };
    let lang=GM_getValue('wc.language',navigator.language.startsWith('zh')?'zh':navigator.language.startsWith('ja')?'ja':'en');
    if(!languages[lang]) lang='en';
    const launcher=make('button','',root); launcher.innerHTML=WEBCODE_LOGO; launcher.className='launcher'; launcher.setAttribute('aria-label','Open WebCode');
    const panel=make('section','',root); panel.className='panel'; panel.hidden=true;
    const grip=make('div','',panel);grip.className='resize-grip';grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize WebCode');grip.setAttribute('aria-valuemin','280');grip.setAttribute('aria-valuemax','600');const header=make('header','',panel); const brand=make('span','',header);brand.className='brand';brand.innerHTML=WEBCODE_LOGO;make('strong','WebCode',brand); const close=make('button','×',header); close.setAttribute('aria-label','Close WebCode');
    const connection=make('div','',panel); connection.className='connection';
    const nav=make('nav','',panel); const pages=[0,1,2].map(()=>make('div','',panel));
    const tabs=pages.map((p,i)=>{const b=make('button','',nav); b.onclick=()=>select(i); return b;});
    function select(i){pages.forEach((p,j)=>{p.hidden=i!==j;tabs[j].setAttribute('aria-pressed',String(i===j));});}
    const layoutStatus=make('small','',header);
    const pin=make('button','',header);
    const layout=new WebCodeLayout(host,panel,grip,mode=>{layoutStatus.textContent=extra[lang][mode]||'';launcher.hidden=mode!=='collapsed';pin.textContent=layout.preference==='pinned'?'◆':'◇';pin.setAttribute('aria-label',extra[lang].pin);pin.setAttribute('aria-pressed',String(layout.preference==='pinned'));});
    panel.hidden=false;
    launcher.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){layout.over=true;layout.hover();}});
    launcher.onclick=()=>layout.setOpen(true);
    close.onclick=()=>{layout.setOpen(false);launcher.focus();};
    pin.onclick=()=>{layout.setPreference(layout.preference==='pinned'?'edge':'pinned');layoutSelect.value=layout.preference;};
    const projectsView=make('div','',pages[0]); projectsView.className='project-manager';
    const projectHeading=make('strong','Projects / 项目',projectsView);
    const projectInfo=make('p','',projectsView); projectInfo.className='project-note';
    const picker=make('select','',projectsView);picker.setAttribute('aria-label','Bind this chat to a local project');
    const projectActions=make('div','',projectsView);projectActions.className='project-actions';
    const addProject=make('button','+ Add',projectActions);
    const renameProject=make('button','Rename',projectActions);
    const removeProject=make('button','Remove',projectActions);
    const refreshProjectsButton=make('button','↻',projectActions);
    const newProjectForm=make('div','',projectsView);newProjectForm.hidden=true;
    const newName=make('input','',newProjectForm);newName.placeholder='Project name';
    const newPath=make('input','',newProjectForm);newPath.placeholder='/absolute/path/to/project';
    const saveProject=make('button','Register (approve in terminal)',newProjectForm);
    const cancelProject=make('button','Cancel',newProjectForm);
    const intro=make('p','',pages[0]); const work=make('div','',pages[0]);
    const activity=make('p','',pages[1]); const settings=pages[2];
    const tokenLabel=make('label','',settings); const token=make('input','',settings); token.type='password'; token.autocomplete='off'; token.setAttribute('aria-label','Connection token');
    const connect=make('button','',settings); const permission=make('p','',settings);
    const langLabel=make('label','',settings); const language=make('select','',settings); for(const [v,n] of [['en','English'],['zh','简体中文'],['ja','日本語']]){const o=make('option',n,language);o.value=v;} language.value=lang;
    const themeLabel=make('label','',settings); const theme=make('select','',settings); for(const v of ['auto','light','dark']){const o=make('option',v,theme);o.value=v;} theme.value=GM_getValue('wc.theme','auto');
    const layoutLabel=make('label','',settings);const layoutSelect=make('select','',settings);for(const [v,n] of [['edge','Edge'],['pinned','Pinned']]){const o=make('option',n,layoutSelect);o.value=v;}layoutSelect.value=layout.preference;layoutSelect.onchange=()=>layout.setPreference(layoutSelect.value); const devLabel=make('label','',settings); const dev=make('input','',devLabel); dev.type='checkbox'; const devText=make('span','',devLabel); dev.checked=GM_getValue('wc.developer',false)===true;
    const debug=make('div','',settings); debug.hidden=!dev.checked;
    const BASE='http://127.0.0.1:8765';
    function bindingKey() {
      const matched=location.pathname.match(/\/c\/([a-zA-Z0-9-]+)/);
      return matched ? 'wc.project.chat.'+matched[1] : 'wc.project.newChat';
    }
    function getBinding() {
      const key=bindingKey();
      return key==='wc.project.newChat' ? sessionStorage.getItem(key) : GM_getValue(key,null);
    }
    function setBinding(value) {
      const key=bindingKey();
      if(key==='wc.project.newChat') {
        if(value) sessionStorage.setItem(key,value);else sessionStorage.removeItem(key);
      } else GM_setValue(key,value||'');
    }
    const controller=mountTurboPanel({body:work,panel:host,BASE,getProjectId:getBinding});
    let registeredProjects=[];
    let lastPage=location.pathname;
    function canChangeBinding() {
      const state=controller.session?.state;
      return !controller.busy&&!controller.pending&&(!state||['IDLE','STOPPED','COMPLETED'].includes(state));
    }
    function drawProjects() {
      const bound=getBinding();
      picker.replaceChildren();
      const placeholder=make('option','— Select project / 选择项目 —',picker);placeholder.value='';
      for(const p of registeredProjects) {
        const o=make('option',p.name+' · '+p.root,picker);o.value=p.id;
      }
      picker.value=registeredProjects.some(p=>p.id===bound)?bound:'';
      const project=registeredProjects.find(p=>p.id===picker.value);
      projectInfo.textContent=project ? 'Bound to this chat: '+project.root : 'Unbound chat: execution disabled until you select a project.';
      renameProject.disabled=removeProject.disabled=!project;
    }
    async function refreshProjects() {
      try {
        registeredProjects=await controller.client.projects();
        if(registeredProjects.length===1&&!getBinding())setBinding(registeredProjects[0].id);
        drawProjects();
      } catch(e) {projectInfo.textContent='Project registry unavailable: '+e.message;}
    }
    picker.onchange=()=>{
      if(!canChangeBinding()){
        projectInfo.textContent='Stop or complete the current Turbo session before switching projects.';
        drawProjects();return;
      }
      setBinding(picker.value);
      drawProjects();
      connection.textContent=picker.value?'Project selected. Check connection.':'No project selected.';
    };
    addProject.onclick=()=>{newProjectForm.hidden=false;newName.focus();};
    cancelProject.onclick=()=>{newProjectForm.hidden=true;};
    saveProject.onclick=async()=>{
      if(!canChangeBinding()){projectInfo.textContent='Finish the current session first.';return;}
      const name=newName.value.trim(),rootPath=newPath.value.trim();
      if(!name||!rootPath.startsWith('/')){projectInfo.textContent='Provide a name and absolute directory path.';return;}
      saveProject.disabled=true;projectInfo.textContent='Confirm project authorization in the Bridge terminal.';
      try {const added=await controller.client.addProject(name,rootPath);newProjectForm.hidden=true;newName.value='';newPath.value='';await refreshProjects();setBinding(added.project.id);drawProjects();}
      catch(e){projectInfo.textContent='Project registration failed: '+e.message;}
      finally{saveProject.disabled=false;}
    };
    renameProject.onclick=async()=>{
      if(!canChangeBinding())return;
      const pid=getBinding(),p=registeredProjects.find(x=>x.id===pid);if(!p)return;
      const proposed=prompt('New project name',p.name);if(!proposed||!proposed.trim())return;
      try{await controller.client.renameProject(pid,proposed.trim());await refreshProjects();}
      catch(e){projectInfo.textContent='Rename failed: '+e.message;}
    };
    removeProject.onclick=async()=>{
      if(!canChangeBinding())return;
      const pid=getBinding(),p=registeredProjects.find(x=>x.id===pid);if(!p)return;
      if(!confirm('Revoke local project authorization? Files will not be deleted.\n'+p.root))return;
      try{await controller.client.removeProject(pid);setBinding(null);await refreshProjects();}
      catch(e){projectInfo.textContent='Remove failed: '+e.message;}
    };
    refreshProjectsButton.onclick=refreshProjects;
    setInterval(()=>{if(lastPage!==location.pathname){lastPage=location.pathname;drawProjects();connection.textContent='Chat changed. Check project binding.';}},1000);
    refreshProjects();
    // Existing controls remain functional; move only diagnostics to developer settings.
    const details=work.querySelector('details'); if(details) debug.append(details);
    function apply(){const t=languages[lang];tabs.forEach((b,i)=>b.textContent=t[i]); tokenLabel.textContent=t[4];connect.textContent=t[5];devText.textContent=t[6];themeLabel.textContent=t[7];langLabel.textContent=t[8];activity.textContent=t[9];permission.textContent=t[10];intro.textContent=t[12];if(!connection.textContent)connection.textContent=t[3];panel.dataset.theme=theme.value;const x=extra[lang];layoutLabel.textContent=x.layout;for(const o of layoutSelect.options)o.textContent=x[o.value];for(const o of theme.options)o.textContent=x[o.value];pin.setAttribute('aria-label',x.pin);launcher.setAttribute('aria-label',x.launch);close.setAttribute('aria-label',t[11]);external.textContent=x.external;layoutStatus.textContent=x[host.dataset.layout]||'';}
    language.onchange=()=>{lang=language.value;GM_setValue('wc.language',lang);apply();};theme.onchange=()=>{GM_setValue('wc.theme',theme.value);apply();};dev.onchange=()=>{GM_setValue('wc.developer',dev.checked);debug.hidden=!dev.checked;};
    connect.onclick=async()=>{if(controller.busy||controller.session?.active()||controller.pending){connection.textContent='Stop the session and review pending results first.';return;}connect.disabled=true;try{if(token.value.trim()){GM_setValue('token',token.value.trim());token.value='';}await refreshProjects();if(!getBinding())throw new Error('Bind a project to this chat first');const h=await controller.client.health();connection.textContent=h.project+' · '+h.mode;select(0);}catch(e){connection.textContent='Connection failed: '+e.message;}finally{connect.disabled=false;}};
    const external=make('p','',settings); external.className='external-note';
    const extra={en:{layout:'Panel mode',edge:'Auto-hide',pinned:'Pinned',pin:'Toggle pin',launch:'Open WebCode',auto:'Auto',docked:'Docked',floating:'Floating',drawer:'Drawer',blocked:'Docking unavailable',collapsed:'',light:'Light',dark:'Dark',notice:'Docking unavailable. Open floating panel instead?',external:'Use your native terminal alongside Chrome. Start the local Bridge as usual.'},zh:{layout:'面板模式',edge:'边缘自动隐藏',pinned:'固定浮动',pin:'切换固定',launch:'打开 WebCode',auto:'自动',docked:'停靠',floating:'浮动',drawer:'抽屉',blocked:'无法停靠',collapsed:'',light:'浅色',dark:'深色',notice:'无法安全停靠。是否改用浮动面板？',external:'请将原生终端与 Chrome 并排使用，照常启动本地 Bridge。'},ja:{layout:'パネルモード',edge:'自動非表示',pinned:'固定表示',pin:'固定切替',launch:'WebCode を開く',auto:'自動',docked:'ドッキング',floating:'フローティング',drawer:'ドロワー',blocked:'ドッキング不可',collapsed:'',light:'ライト',dark:'ダーク',notice:'ドッキングできません。フローティング表示に切り替えますか？',external:'Chrome と標準ターミナルを並べて、通常どおり Bridge を起動してください。'}};
    apply();select(0);document.body.append(host);layout.setOpen(layout.preference==='pinned');
}
