function mountWebCode() {
    const host = document.createElement('div');
    const adapter = createChatAdapter(location, {doc:document, panel:host});
    if (!adapter) return;
    function logo([name, attributes, children]) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', name);
        for (const [attr, value] of Object.entries(attributes)) node.setAttribute(attr, value);
        for (const child of children) node.append(logo(child));
        return node;
    }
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
    const projectText = {
      en:{
        title:'Projects', choose:'Select a project', add:'+ Add', rename:'Rename', remove:'Remove', refresh:'Refresh projects',
        bound:'Bound to this chat', unbound:'Bind this chat to a project to enable execution.',
        selected:'Project selected. Check connection.', none:'No project selected.',
        changed:'Chat changed. Check project binding.', select:'Select a project, then check connection again.',
        offline:'Cannot reach Bridge at 127.0.0.1:8765. Check the local terminal, then check the connection again.',
        missing:'Set the Bridge token in Settings.', auth:'Invalid or expired token. Update it in Settings.',
        invalid:'Cannot verify the Bridge response. Check the project and Bridge version.',
        denied:'The local terminal declined the change.', uncertain:'Project change unconfirmed. Check the terminal and refresh the project list.',
        revoke:'Revoke authorization for this project? Its files will be kept.'
      },
      zh:{
        title:'项目', choose:'选择项目', add:'+ 添加', rename:'改名', remove:'移除', refresh:'刷新项目列表',
        bound:'当前聊天已绑定', unbound:'选择项目后才能在此聊天执行指令。',
        selected:'已选择项目，请检查连接。', none:'尚未选择项目。',
        changed:'聊天已切换，请核对绑定的项目。', select:'请选择项目，再次检查连接。',
        offline:'无法连接本机 Bridge（127.0.0.1:8765）。请在终端检查服务，再点「检查连接」。',
        missing:'请在设置中输入 Bridge 的 Token。', auth:'Token 无效或已过期，请在设置中更新。',
        invalid:'无法核实 Bridge 响应，请检查所选项目和服务版本。',
        denied:'本机终端已拒绝此次操作。', uncertain:'项目变更未确认，请检查终端并刷新项目列表。',
        revoke:'撤销该项目的本地授权？项目文件将保留。'
      },
      ja:{
        title:'プロジェクト', choose:'プロジェクトを選択', add:'+ 追加', rename:'名前変更', remove:'解除', refresh:'一覧を更新',
        bound:'このチャットのプロジェクト', unbound:'実行するにはこのチャットのプロジェクトを選択してください。',
        selected:'選択しました。接続を確認してください。', none:'プロジェクトが未選択です。',
        changed:'チャットが変わりました。プロジェクトを確認してください。', select:'選択後にもう一度接続を確認してください。',
        offline:'ローカルの Bridge（127.0.0.1:8765）に接続できません。端末を確認してから再接続してください。',
        missing:'設定で Bridge のトークンを入力してください。', auth:'トークンが無効か期限切れです。設定で更新してください。',
        invalid:'Bridge の応答を確認できません。プロジェクトとバージョンを確認してください。',
        denied:'ローカル端末で拒否されました。', uncertain:'変更は未確認です。端末を確認し、一覧を更新してください。',
        revoke:'このプロジェクトの許可を取り消しますか？ファイルは保持されます。'
      }
    };
    let lang=GM_getValue('wc.language',navigator.language.startsWith('zh')?'zh':navigator.language.startsWith('ja')?'ja':'en');
    if(!languages[lang]) lang='en';
    const launcher=make('button','',root); launcher.append(logo(WEBCODE_LOGO)); launcher.className='launcher'; launcher.setAttribute('aria-label','Open WebCode');
    const panel=make('section','',root); panel.className='panel'; panel.hidden=true;
    const grip=make('div','',panel);grip.className='resize-grip';grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize WebCode');grip.setAttribute('aria-valuemin','280');grip.setAttribute('aria-valuemax','600');const header=make('header','',panel); const brand=make('span','',header);brand.className='brand';brand.append(logo(WEBCODE_LOGO));make('strong','WebCode',brand); const close=make('button','×',header); close.setAttribute('aria-label','Close WebCode');
    const connection=make('div','',panel); connection.className='connection';
    const nav=make('nav','',panel); const pages=[0,1,2].map(()=>make('div','',panel));
    const tabs=pages.map((p,i)=>{const b=make('button','',nav); b.onclick=()=>select(i); return b;});
    tabs[1].hidden=true; // No history is persisted yet.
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
    const projectHeading=make('strong','',projectsView);
    const projectInfo=make('p','',projectsView); projectInfo.className='project-note';
    const picker=make('select','',projectsView);
    const manageProjects=make('details','',projectsView);
    const manageLabel=make('summary','',manageProjects);
    const projectActions=make('div','',manageProjects);projectActions.className='project-actions';
    const addProject=make('button','',projectActions);
    const renameProject=make('button','',projectActions);
    const removeProject=make('button','',projectActions);
    const refreshProjectsButton=make('button','↻',projectActions);
    const intro=make('p','',pages[0]); const work=make('div','',pages[0]);
    const activity=make('p','',pages[1]); const settings=pages[2];
    const scriptVersion='WebCode '+WEBCODE_VERSION;
    const versions=make('small',scriptVersion,settings);
    const tokenLabel=make('p','',settings);
    const setToken=make('button','',settings);
    const connect=make('button','',settings); const permission=make('p','',settings);
    const langLabel=make('label','',settings); const language=make('select','',settings); for(const [v,n] of [['en','English'],['zh','简体中文'],['ja','日本語']]){const o=make('option',n,language);o.value=v;} language.value=lang;
    const themeLabel=make('label','',settings); const theme=make('select','',settings); for(const v of ['auto','light','dark']){const o=make('option',v,theme);o.value=v;} theme.value=GM_getValue('wc.theme','auto');
    const layoutLabel=make('label','',settings);const layoutSelect=make('select','',settings);for(const [v,n] of [['edge','Edge'],['pinned','Pinned']]){const o=make('option',n,layoutSelect);o.value=v;}layoutSelect.value=layout.preference;layoutSelect.onchange=()=>layout.setPreference(layoutSelect.value); const devLabel=make('label','',settings); const dev=make('input','',devLabel); dev.type='checkbox'; const devText=make('span','',devLabel); dev.checked=GM_getValue('wc.developer',false)===true;
    const debug=make('div','',settings); debug.hidden=!dev.checked;
    const BASE='http://127.0.0.1:8765';
    function bindingKey() {
      return adapter.bindingKey(location.pathname) || 'wc.project.newChat';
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
    let registeredProjects=[];
    let registryRequest=0;
    let lastPage=location.pathname;
    function boundProjectId() {
      const pid=getBinding();
      if(!pid || pid!==picker.value || lastPage!==location.pathname ||
          !registeredProjects.some(p=>p.id===pid)) {
        throw new Error(projectText[lang].unbound);
      }
      return pid;
    }
    let connectionKey=null;
    let initialConnection=true;
    function hint(text) {
      if (controller.showHint) controller.showHint(text);
      else controller.notify(text());
    }
    function resetGrantHint() {
      // An idle health check describes one chat and project only.
      if(canChangeBinding()) {
        hint(()=>picker.value?projectText[lang].selected:projectText[lang].unbound);
      }
    }
    function showMessage(key) {
      initialConnection=false;
      connectionKey=key;
      connection.textContent=projectText[lang][key];
      resetGrantHint();
      versions.textContent=scriptVersion;
    }
    function connectionError(e) {
      const key={AUTH:'auth', TOKEN:'missing', TRANSPORT:'offline'}[e.code];
      showMessage(key || 'invalid');
    }
    function changeError(e) {
      projectInfo.textContent=projectText[lang][e.code==='APPROVAL_DENIED'?'denied':'uncertain'];
    }
    function showConnection(h) {
      initialConnection=false;
      connectionKey=null;
      versions.textContent=/^\d+(?:\.\d+){2,3}$/.test(h.version) ? scriptVersion+' · Bridge '+h.version : scriptVersion;
      const environment=['production','custom'].includes(h.environment)?' · '+h.environment:'';
      connection.textContent=h.project+' · '+h.mode+environment;
    }
    const controller=mountTurboPanel({body:work,adapter,BASE,getProjectId:boundProjectId,
      getLanguage:()=>lang, onGrantApproved:showConnection,
      onGrantStopped:()=>{connectionKey='stopped';connection.textContent=grantMessages[lang].stopped;}});
    function canChangeBinding() {
      const state=controller.session?.state;
      return !controller.busy&&!controller.pending&&(!state||['IDLE','STOPPED','COMPLETED'].includes(state));
    }
    function drawProjects() {
      const t=projectText[lang];
      projectHeading.textContent=t.title;
      manageLabel.textContent=({en:'Manage projects',zh:'管理项目',ja:'プロジェクト管理'})[lang];
      picker.setAttribute('aria-label',t.choose);
      addProject.textContent=t.add;
      renameProject.textContent=t.rename;
      removeProject.textContent=t.remove;
      refreshProjectsButton.setAttribute('aria-label',t.refresh);
      const bound=getBinding();
      picker.replaceChildren();
      const placeholder=make('option','— '+t.choose+' —',picker);placeholder.value='';
      for(const p of registeredProjects) {
        const o=make('option',p.name+' · '+p.root,picker);o.value=p.id;
      }
      picker.value=registeredProjects.some(p=>p.id===bound)?bound:'';
      const project=registeredProjects.find(p=>p.id===picker.value);
      projectInfo.textContent=project ? t.bound+' · '+project.root : t.unbound;
      renameProject.disabled=removeProject.disabled=!project;
      controller.refreshContext?.();
    }
    async function refreshProjects() {
      const request=++registryRequest;
      try {
        const projects=await controller.client.projects();
        if(request!==registryRequest)return false;
        const previous=picker.value;
        registeredProjects=projects;
        drawProjects();
        if((previous && previous!==picker.value) || ['offline','missing','auth','invalid'].includes(connectionKey)) {
          showMessage(picker.value?'selected':'select');
        }
        return true;
      } catch(e) {
        if(request!==registryRequest)return false;
        registeredProjects=[];
        drawProjects();
        connectionError(e);
        return false;
      }
    }
    picker.onchange=event=>{
      if(!event.isTrusted || lastPage!==location.pathname || !canChangeBinding()){
        drawProjects();
        projectInfo.textContent=dialogText[lang].busy;
        return;
      }
      setBinding(picker.value);
      drawProjects();
      showMessage(picker.value?'selected':'none');
    };
    // Native dialogs keep text input out of the chat composer.
    addProject.onclick=async(event)=>{
      if(!event.isTrusted||addProject.disabled)return;
      if(!canChangeBinding()){projectInfo.textContent=dialogText[lang].busy;return;}
      const page=location.pathname;
      const original=getBinding();
      const name=prompt(dialogText[lang].name,'')?.trim();
      if(!name)return;
      const rootPath=prompt(dialogText[lang].path,'')?.trim();
      if(!rootPath)return;
      if(!rootPath.startsWith('/')){projectInfo.textContent=dialogText[lang].invalidPath;return;}
      if(!canChangeBinding()||location.pathname!==page)return;
      addProject.disabled=true;projectInfo.textContent=dialogText[lang].approve;
      try {
        const added=await controller.client.addProject(name,rootPath);
        if(await refreshProjects() && location.pathname===page && getBinding()===original &&
            canChangeBinding() && registeredProjects.some(p=>p.id===added.project.id)){
          setBinding(added.project.id);
          drawProjects();
          showMessage('selected');
        }
      }
      catch(e){changeError(e);}
      finally{addProject.disabled=false;}
    };
    renameProject.onclick=async(event)=>{
      if(!event.isTrusted||!canChangeBinding()||lastPage!==location.pathname||picker.value!==getBinding())return;
      const pid=getBinding(),p=registeredProjects.find(x=>x.id===pid);if(!p)return;
      const proposed=prompt(dialogText[lang].name,p.name);if(!proposed||!proposed.trim())return;
      try{await controller.client.renameProject(pid,proposed.trim());await refreshProjects();}
      catch(e){changeError(e);}
    };
    removeProject.onclick=async(event)=>{
      if(!event.isTrusted||!canChangeBinding()||lastPage!==location.pathname||picker.value!==getBinding())return;
      const page=location.pathname;
      const pid=getBinding(),p=registeredProjects.find(x=>x.id===pid);if(!p)return;
      if(!confirm(projectText[lang].revoke+'\n'+p.root))return;
      try{
        await controller.client.removeProject(pid);
        if(location.pathname===page&&getBinding()===pid&&canChangeBinding()){
          setBinding(null);
          showMessage('none');
        }
        await refreshProjects();
      }
      catch(e){changeError(e);}
    };
    refreshProjectsButton.onclick=refreshProjects;
    setInterval(()=>{
      if(lastPage!==location.pathname){
        lastPage=location.pathname;
        drawProjects();
        showMessage('changed');
      }
      controller.refreshExpiry?.();
    },1000);
    drawProjects();
    refreshProjects();
    // Existing controls remain functional; move only diagnostics to developer settings.
    const details=work.querySelector('details.diagnostics'); if(details) debug.append(details);
    function apply(){const t=languages[lang];panel.lang=lang;grip.setAttribute('aria-label',({en:'Resize WebCode',zh:'调整 WebCode 宽度',ja:'WebCode の幅を変更'})[lang]);tabs.forEach((b,i)=>b.textContent=t[i]); tokenLabel.textContent=t[4];setToken.textContent=dialogText[lang].set;connect.textContent=t[5];devText.textContent=t[6];themeLabel.textContent=t[7];langLabel.textContent=t[8];activity.textContent=t[9];permission.textContent=t[10];intro.textContent=t[12];if(initialConnection&&!connectionKey)connection.textContent=t[3];panel.dataset.theme=theme.value;const x=extra[lang];layoutLabel.textContent=x.layout;for(const o of layoutSelect.options)o.textContent=x[o.value];for(const o of theme.options)o.textContent=x[o.value];pin.setAttribute('aria-label',x.pin);launcher.setAttribute('aria-label',x.launch);close.setAttribute('aria-label',t[11]);external.textContent=x.external;layoutStatus.textContent=x[host.dataset.layout]||'';}
    language.onchange=()=>{lang=language.value;GM_setValue('wc.language',lang);apply();
      drawProjects();
      if(connectionKey)connection.textContent=projectText[lang][connectionKey] || dialogText[lang][connectionKey] || grantMessages[lang][connectionKey];
      controller.refreshLanguage?.();
    };theme.onchange=()=>{GM_setValue('wc.theme',theme.value);apply();};dev.onchange=()=>{GM_setValue('wc.developer',dev.checked);debug.hidden=!dev.checked;};
    const dialogText = {
      en:{set:'Set / update token',token:'Paste the local Bridge session token here (visible in this dialog). Never paste it into chat.',saved:'Token saved locally. Check connection.',busy:'Stop or complete the session and review pending results first.',name:'New project name',path:'Absolute project directory path',invalidPath:'Provide an absolute directory path.',approve:'Confirm project authorization in the Bridge terminal.'},
      zh:{set:'设置 / 更新 Token',token:'请在此粘贴本地 Bridge 的 Session Token（弹窗内明文可见），不要粘贴到聊天框。',saved:'Token 已在本地保存，请点击检查连接。',busy:'请先结束会话并处理待确认结果。',name:'新项目名称',path:'项目目录的绝对路径',invalidPath:'请输入绝对目录路径。',approve:'请在 Bridge 终端确认项目授权。'},
      ja:{set:'トークンを設定・更新',token:'ローカル Bridge のセッショントークンをここに貼り付けてください（ダイアログ内では平文表示）。チャットには貼り付けないでください。',saved:'トークンをローカルに保存しました。接続を確認してください。',busy:'セッションを終了し、未確認の結果を確認してください。',name:'新しいプロジェクト名',path:'プロジェクトの絶対ディレクトリパス',invalidPath:'絶対ディレクトリパスを入力してください。',approve:'Bridge の端末でプロジェクトの承認を確認してください。'}
    };
    setToken.onclick=event=>{
      if(!event.isTrusted||setToken.disabled||connect.disabled||addProject.disabled)return;
      if(!canChangeBinding()){connectionKey='busy';connection.textContent=dialogText[lang].busy;return;}
      const proposed=prompt(dialogText[lang].token,'');
      // Cancel or blank input preserves the saved credential.
      if(proposed===null||!proposed.trim())return;
      if(!canChangeBinding())return;
      GM_setValue('token',proposed.trim());
      registryRequest++;
      registeredProjects=[];
      drawProjects();
      versions.textContent=scriptVersion;
      connectionKey='saved';
      connection.textContent=dialogText[lang].saved;
      resetGrantHint();
    };
    connect.onclick=async()=>{
      if(!canChangeBinding()){connectionKey='busy';connection.textContent=dialogText[lang].busy;return;}
      const page=location.pathname;
      let pid,request;
      connect.disabled=true;
      try{
        if(!await refreshProjects()||page!==location.pathname)return;
        if(!picker.value){
          showMessage('select');
          select(0);
          return;
        }
        request=registryRequest;
        pid=boundProjectId();
        const h=await controller.client.health();
        if(page!==location.pathname||request!==registryRequest||pid!==getBinding())return;
        const issue=TurboController.grantIssue(h);
        showConnection(h);
        if(canChangeBinding())hint(()=>issue
          ? grantMessages[lang][issue]
          : ({zh:'Turbo 已授权，剩余次数 ',en:'Turbo steps remaining ',ja:'Turbo 残り回数 '})[lang]+h.turbo.remaining);
        intro.hidden=true;
        select(0);
      }catch(e){
        if(page===location.pathname&&request===registryRequest&&(!pid||pid===getBinding()))connectionError(e);
      }finally{connect.disabled=false;}
    };
    const external=make('p','',settings); external.className='external-note';
    const extra={en:{layout:'Panel mode',edge:'Auto-hide',pinned:'Pinned',pin:'Toggle pin',launch:'Open WebCode',auto:'Auto',docked:'Docked',floating:'Floating',drawer:'Drawer',blocked:'Docking unavailable',collapsed:'',light:'Light',dark:'Dark',notice:'Docking unavailable. Open floating panel instead?',external:'Use your native terminal alongside Chrome. Start the local Bridge as usual.'},zh:{layout:'面板模式',edge:'边缘自动隐藏',pinned:'固定浮动',pin:'切换固定',launch:'打开 WebCode',auto:'自动',docked:'停靠',floating:'浮动',drawer:'抽屉',blocked:'无法停靠',collapsed:'',light:'浅色',dark:'深色',notice:'无法安全停靠。是否改用浮动面板？',external:'请将原生终端与 Chrome 并排使用，照常启动本地 Bridge。'},ja:{layout:'パネルモード',edge:'自動非表示',pinned:'固定表示',pin:'固定切替',launch:'WebCode を開く',auto:'自動',docked:'ドッキング',floating:'フローティング',drawer:'ドロワー',blocked:'ドッキング不可',collapsed:'',light:'ライト',dark:'ダーク',notice:'ドッキングできません。フローティング表示に切り替えますか？',external:'Chrome と標準ターミナルを並べて、通常どおり Bridge を起動してください。'}};
    apply();select(0);document.body.append(host);layout.setOpen(layout.preference==='pinned');
}
