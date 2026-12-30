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
  let sx=0,sy=0,finger,gameActive=false,onPause,onMenu;
  let pads=[],mapping=[],order=[],states=new Map();
  function clear(){
    taps.clear();keys.clear();touchPads.clear();touchTaps.clear();
    for(const state of states.values())state.taps.clear();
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
    window.addEventListener('gamepaddisconnected',e=>{
      if(gameActive&&(!e.gamepad||mapping.includes(e.gamepad.index)))onPause();
    });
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
  // The lobby preference is one-based. Auto and unavailable choices start
  // with P1, even when there are fewer controllers than humans.
  function padStart(humans,choice){
    return Number.isInteger(choice)&&choice>0&&choice<=humans?choice-1:0;
  }
  function activate(active,showTouch,humans,firstPad=0,newMatch=false){
    clear();resize();gameActive=active;touch.hidden=!active||!showTouch;
    if(!active)return;
    order=Array.from({length:humans},(_,i)=>(i+firstPad)%humans);
    if(newMatch)mapping=[];
    assignPads();
  }
  function assignPads(){
    // Keep connected pads with their players. A replacement can use P1's
    // vacant spot even if its browser index changed on reconnect.
    const connected=new Set(pads.map(p=>p.index));
    for(const pad of pads){
      if(mapping.includes(pad.index))continue;
      const target=order.find(i=>!connected.has(mapping[i]));
      if(target!=null)mapping[target]=pad.index;
    }
  }
  const pressed=(p,n)=>!!p.buttons[n]?.pressed;
  const axis=(p,n,back,fwd)=>pressed(p,back)?-1:pressed(p,fwd)?1:
    Math.abs(p?.axes?.[n]||0)>.38?Math.sign(p.axes[n]):0;
  function poll(){
    const wasPlaying=gameActive;
    try{pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p&&p.connected!==false)}catch{pads=[]}
    if(!pads.length&&!states.size)return;
    if(gameActive&&(pads.length!==states.size||pads.some(p=>!states.has(p.index)))){
      if(mapping.some(i=>states.has(i)&&!pads.some(p=>p.index===i)))onPause();
      if(gameActive)assignPads();
    }
    // Use browser indices rather than positions in the compacted list. A
    // controller can disappear while another is holding a menu button.
    const updated=new Map();
    let next;
    for(const p of pads){
      const old=states.get(p.index),x=axis(p,0,14,15),y=axis(p,1,12,13);
      const menu={start:pressed(p,9),ok:pressed(p,0),cancel:pressed(p,1),
        left:x<0,right:x>0,up:y<0,down:y>0};
      if(gameActive){
        if(menu.start&&!old?.menu.start)next='start';
      }else if(!next)next=Object.keys(menu).find(k=>menu[k]&&!old?.menu[k]);
      // Suppress A/B held across a menu selection until their next press.
      const blockA=menu.ok&&(!gameActive||old?.blockA);
      const blockB=menu.cancel&&(!gameActive||old?.blockB);
      const held=[menu.ok&&!blockA||pressed(p,3),pressed(p,2),
        menu.cancel&&!blockB,[4,5,6,7].some(i=>pressed(p,i))];
      const taps=old?.taps||new Set();
      if(gameActive)held.forEach((down,j)=>{if(down&&!old?.held[j])taps.add(j)});
      updated.set(p.index,{menu,blockA,blockB,x,y,held,taps});
    }
    states=updated;
    if(!next||wasPlaying!==gameActive)return;
    SFX.unlock();
    if(gameActive||next==='cancel')onPause();
    else onMenu(next==='start'?'ok':next);
  }
  function read(players){
    const held=k=>keys.has(k)||taps.has(k);
    let id=0;
    const input=players.map(p=>{
      if(p.cpu)return {};
      const n=id++,b=bindings[n],pad=states.get(mapping[n]);
      const tx=n===0?sx:0,ty=n===0?sy:0;
      const result={
        x:tx||Number(held(b[1]))-Number(held(b[0]))||pad?.x||0,
        y:ty||Number(held(b[3]))-Number(held(b[2]))||pad?.y||0
      };
      btnNames.forEach((name,j)=>{
        result[name]=held(b[j+4])||pad?.held[j]||pad?.taps.has(j)||
          (!n&&(touchTaps.has(name)||[...touchPads.values()].some(t=>t.dataset.action===name)));
      });
      // Up is also a jump shortcut when used alone. Dedicated jump buttons
      // let pad and touch players aim up independently.
      if(held(b[2])&&!result.special&&!result.attack&&!result.dodge)result.jump=true;
      return result;
    });
    taps.clear();touchTaps.clear();
    for(const state of states.values())state.taps.clear();
    return input;
  }
  window.Controls={setup,activate,poll,read,clear,resize,fadeNear,padStart,padCount:()=>pads.length};
})();
