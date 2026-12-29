/* One held-button sample per simulation frame. Queue very short taps until
   the next sample so that a press between two animation frames still lands. */
(() => {
  'use strict';
  const bindings=[
    ['KeyA','KeyD','KeyW','KeyS','Space','KeyF','KeyG','KeyH'],
    ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyM','KeyJ','KeyK','KeyL'],
    ['Digit1','Digit3','Digit2','Digit4','KeyZ','KeyX','KeyC','KeyV'],
    ['Numpad4','Numpad6','Numpad8','Numpad5','Numpad0','Numpad1','Numpad2','Numpad3']
  ];
  const btnNames=['jump','attack','special','dodge'];
  const keys=new Set(),taps=new Set(),touchPads=new Map(),touchTaps=new Set();
  const stick=document.querySelector('#stick'),touch=document.querySelector('#touch');
  // Keep the stick and buttons usable at the edges without hiding a fighter.
  // Cache layout in stage coordinates so the match loop never forces reflow.
  let zones;
  function resize(){zones=null}
  function fadeNear(players,dx,dy,scale){
    if(touch.hidden)return;
    if(!zones)zones=[stick,...touch.querySelectorAll('.touchKey')].map(el=>{
      const parent=el.offsetParent, r=el.offsetWidth/2;
      return {el,r,x:parent.offsetLeft+el.offsetLeft+r,y:parent.offsetTop+el.offsetTop+r};
    });
    for(const z of zones){
      const overlap=players.some(p=>p.stocks&&!p.respawn&&
        Math.abs(dx+p.x*scale-z.x)<z.r+29*scale&&
        Math.abs(dy+(p.y-42)*scale-z.y)<z.r+42*scale);
      z.el.classList.toggle('overFighter',overlap);
    }
  }
  let sx=0,sy=0,finger,previous=[],pads=[],gameActive=false,mapping=[],onPause,onMenu;
  function clear(){
    taps.clear();keys.clear();touchPads.clear();touchTaps.clear();
    finger=null;sx=sy=0;
    stick.lastElementChild.style.transform='';
    touch.querySelectorAll('.on').forEach(n=>n.classList.remove('on'));
  }
  function setup(pause,menu){
    onPause=pause;onMenu=menu;
    window.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
      SFX.unlock();
      const key=e.code;
      if(key==='Escape'||(key==='KeyP'&&gameActive)){
        e.preventDefault();if(!e.repeat)onPause();return;
      }
      if(!gameActive){
        if(e.target.matches('input')&&key!=='Enter')return;
        if(e.repeat)return;
        if(key.startsWith('Arrow')) {e.preventDefault();onMenu(key.slice(5).toLowerCase());}
        if(key==='Enter'||key==='Space'||key==='NumpadEnter'){
          e.preventDefault();onMenu('ok');
        }
        return;
      }
      if(!bindings.some(b=>b.includes(key)))return;
      e.preventDefault();
      if(!e.repeat){keys.add(key);taps.add(key);}
    });
    window.addEventListener('keyup',e=>keys.delete(e.code));
    window.addEventListener('pointerdown',()=>SFX.unlock(),{capture:true,passive:true});
    window.addEventListener('gamepaddisconnected',()=>{if(gameActive)onPause()});
    const move=e=>{
      if(finger!==e.pointerId)return;
      const r=stick.getBoundingClientRect();
      let x=(e.clientX-r.left-r.width/2)/r.width*2,y=(e.clientY-r.top-r.height/2)/r.height*2;
      // A clockwise-turned stage has its local x axis pointing down-screen.
      if(Platform.rotated())[x,y]=[y,-x];
      const l=Math.max(1,Math.hypot(x,y));
      x/=l;y/=l;
      stick.lastElementChild.style.transform='translate('+x*60+'%,'+y*60+'%)';
      sx=Math.abs(x)>.246?Math.sign(x):0;
      sy=Math.abs(y)>.34&&Math.abs(y)>.58*Math.abs(x)?Math.sign(y):0;
    };
    stick.onpointerdown=e=>{
      if(finger!=null)return;
      e.preventDefault();stick.setPointerCapture(e.pointerId);finger=e.pointerId;move(e);
    };
    stick.onpointermove=move;
    stick.onpointerup=stick.onlostpointercapture=stick.onpointercancel=e=>{
      if(e.pointerId!==finger)return;
      sx=sy=0;finger=null;stick.lastElementChild.style.transform='';
    };
    touch.oncontextmenu=e=>e.preventDefault();
    const buttons=document.querySelector('#buttons');
    buttons.onpointerdown=e=>{
      const key=e.target.closest('.touchKey');
      if(!key)return;
      e.preventDefault();key.setPointerCapture(e.pointerId);
      touchPads.set(e.pointerId,key);touchTaps.add(key.dataset.action);key.classList.add('on');
    };
    buttons.onpointerup=buttons.onlostpointercapture=buttons.onpointercancel=e=>{
      const key=touchPads.get(e.pointerId);
      touchPads.delete(e.pointerId);
      if(key&&![...touchPads.values()].includes(key))key.classList.remove('on');
    };
  }
  function activate(active,showTouch,humans,firstPad,newMatch=false){
    clear();resize();gameActive=active;touch.hidden=!active||!showTouch;
    if(!active)return;
    const free=Array.from({length:humans},(_,i)=>(i+firstPad)%humans);
    if(newMatch)mapping=[];
    // Keep controller ports stable through a disconnect and a pause. Fill
    // vacant ports before reusing a disconnected controller's assignment.
    for(const pad of pads){
      if(mapping.includes(pad.index))continue;
      let target=free.find(i=>mapping[i]==null);
      if(target==null)target=free.find(i=>!pads.some(p=>p.index===mapping[i]));
      if(target!=null)mapping[target]=pad.index;
    }
  }
  const pressed=(p,n)=>!!p?.buttons[n]?.pressed;
  const axis=(p,n,back,fwd)=>pressed(p,back)?-1:pressed(p,fwd)?1:
    Math.abs(p?.axes?.[n]||0)>.38?Math.sign(p.axes[n]):0;
  function poll(){
    try{pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean)}catch{pads=[]}
    const wasPlaying=gameActive;
    const updated=pads.map((p,i)=>{
      const state={start:pressed(p,9),ok:pressed(p,0),cancel:pressed(p,1),
        left:axis(p,0,14,15)<0,right:axis(p,0,14,15)>0,up:axis(p,1,12,13)<0,down:axis(p,1,12,13)>0};
      const next=Object.keys(state).find(k=>state[k]&&!previous[i]?.[k]);
      if(!next)return state;
      SFX.unlock();
      if(next==='start'&&wasPlaying || next==='cancel'&&!wasPlaying)onPause();
      else if(!wasPlaying)onMenu(next==='start'?'ok':next);
      return state;
    });
    previous=updated;
  }
  function read(players){
    const held=k=>keys.has(k)||taps.has(k);
    let id=0;
    const input=players.map(p=>{
      if(p.cpu)return {};
      const n=id++,b=bindings[n],pad=pads.find(p=>p.index===mapping[n]);
      const tx=n===0?sx:0,ty=n===0?sy:0;
      const result={
        x:tx||Number(held(b[1]))-Number(held(b[0]))||axis(pad,0,14,15),
        y:ty||Number(held(b[3]))-Number(held(b[2]))||axis(pad,1,12,13)
      };
      const bits=[pressed(pad,0)||pressed(pad,3),pressed(pad,2),pressed(pad,1),[4,5,6,7].some(i=>pressed(pad,i))];
      btnNames.forEach((name,j)=>{
        result[name]=held(b[j+4])||bits[j]||(!n&&(touchTaps.has(name)||[...touchPads.values()].some(t=>t.dataset.action===name)));
      });
      // Up is also a jump shortcut when used alone. Dedicated jump buttons
      // let pad and touch players aim up independently.
      if(held(b[2])&&!result.special&&!result.attack&&!result.dodge)result.jump=true;
      return result;
    });
    taps.clear();touchTaps.clear();
    return input;
  }
  window.Controls={setup,activate,poll,read,clear,resize,fadeNear,padCount:()=>pads.length};
})();
