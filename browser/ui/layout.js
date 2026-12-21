// Edge workspace: no changes to the host page layout.
class WebCodeLayout {
  constructor(host,panel,grip,onMode){
    Object.assign(this,{host,panel,grip,onMode,open:false,over:false,dragging:false,showTimer:null,hideTimer:null});
    this.width=Math.max(280,Math.min(600,Number(GM_getValue('wc.width',340))||340));
    this.preference=GM_getValue('wc.edgeMode','edge')==='pinned'?'pinned':'edge';
    window.addEventListener('resize',()=>this.apply());
    host.addEventListener('pointerenter',()=>{this.over=true;clearTimeout(this.hideTimer);});
    host.addEventListener('pointerleave',()=>{this.over=false;this.cancelShow();this.scheduleHide();});
    host.addEventListener('focusout',()=>this.scheduleHide());
    // Hide the edge overlay when typing in the page so its send button stays visible.
    window.addEventListener('focusin',event=>{
      const target=event.target;
      if(!event.isTrusted||target===host||this.preference!=='edge'||this.dragging)return;
      if(target.isContentEditable||target.tagName==='TEXTAREA'){
        this.over=false;
        this.setOpen(false);
      }
    },true);
    window.addEventListener('blur',()=>{this.over=false;this.cancelShow();this.scheduleHide();});
    grip.addEventListener('pointerdown',e=>{if(e.button===0){e.preventDefault();this.dragging=true;grip.setPointerCapture(e.pointerId);}});
    grip.addEventListener('pointermove',e=>{if(grip.hasPointerCapture(e.pointerId))this.resize(innerWidth-e.clientX);});
    grip.addEventListener('lostpointercapture',()=>{this.dragging=false;this.scheduleHide();});
    grip.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();this.resize(this.width+(e.key==='ArrowLeft'?20:-20));}});
    host.addEventListener('keydown',e=>{if(e.key==='Escape'&&this.preference==='edge'){e.stopPropagation();this.setOpen(false);}});
  }
  cancelShow(){clearTimeout(this.showTimer);}
  hover(){if(this.open||this.preference!=='edge')return;this.cancelShow();this.showTimer=setTimeout(()=>{if(this.over)this.setOpen(true);},250);}
  scheduleHide(){clearTimeout(this.hideTimer);if(this.preference!=='edge'||!this.open)return;this.hideTimer=setTimeout(()=>{if(!this.over&&!this.dragging&&document.activeElement!==this.host)this.setOpen(false);},600);}
  resize(w){this.width=Math.round(Math.max(280,Math.min(600,w)));GM_setValue('wc.width',this.width);this.apply();}
  setOpen(v){this.cancelShow();clearTimeout(this.hideTimer);this.open=v;this.apply();}
  setPreference(v){if(!['edge','pinned'].includes(v))return;this.preference=v;GM_setValue('wc.edgeMode',v);this.apply();this.scheduleHide();}
  apply(){const w=Math.max(1,Math.min(this.width,innerWidth-12));this.host.style.setProperty('--wc-width',w+'px');this.host.dataset.layout=this.open?this.preference:'collapsed';this.panel.inert=!this.open;this.panel.setAttribute('aria-hidden',String(!this.open));this.grip.setAttribute('aria-valuenow',String(w));this.onMode(this.host.dataset.layout);}
}
