/* One held-button sample per simulation frame. Queue very short taps until
   the next sample so that a press between two animation frames still lands. */
(() => {
  'use strict';
  const btnNames=['jump','attack','special','dodge','block'];
  const keyActions=['left','right','up','down',...btnNames,'pause'];
  const keyDefaults=[
    ['KeyA','KeyD','KeyW','KeyS','Space','KeyF','KeyG','KeyH','KeyR','KeyP'],
    ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyM','KeyJ','KeyK','KeyL','KeyU',null],
    ['Digit1','Digit3','Digit2','Digit4','KeyZ','KeyX','KeyC','KeyV','KeyB',null],
    ['Numpad4','Numpad6','Numpad8','Numpad5','Numpad0','Numpad1','Numpad2','Numpad3','NumpadDecimal',null]
  ].map(row=>Object.fromEntries(keyActions.map((action,i)=>[action,row[i]])));
  const keyLabels={
    ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:'Space',Enter:'Enter',
    ShiftLeft:'L Shift',ShiftRight:'R Shift',Backspace:'Backspace',Delete:'Del',Insert:'Ins',
    Home:'Home',End:'End',PageUp:'PgUp',PageDown:'PgDn',
    Minus:'-',Equal:'=',Backquote:'`',BracketLeft:'[',BracketRight:']',Backslash:'\\',
    Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',IntlBackslash:'⟨',IntlYen:'¥',IntlRo:'Ro',
    NumpadAdd:'Num +',NumpadSubtract:'Num -',NumpadMultiply:'Num *',NumpadDivide:'Num /',
    NumpadDecimal:'Num .',NumpadEnter:'Num ↵',NumpadEqual:'Num =',NumpadComma:'Num ,'
  };
  for(let i=0;i<26;i++){
    const letter=String.fromCharCode(65+i);
    keyLabels['Key'+letter]=letter;
  }
  for(let i=0;i<10;i++){keyLabels['Digit'+i]=String(i);keyLabels['Numpad'+i]='Num '+i}
  const validKey=code=>typeof code==='string'&&Object.hasOwn(keyLabels,code);
  const keyName=(code,fi=false)=>fi&&code==='Space'?'Väli':validKey(code)?keyLabels[code]:'—';
  const keyData='vaista.keys.v1';
  const bindings=keyDefaults.map(row=>({...row})),upJump=keyDefaults.map(()=>true);
  let keySaved=true;
  // Store every player's layout in one write so a cross-player swap cannot
  // leave the same physical key assigned to two different fighters.
  try{
    const saved=JSON.parse(localStorage.getItem(keyData)||'null'),seen=new Set();
    const valid=saved?.layouts?.length===4&&bindings.every((_,i)=>keyActions.every(action=>{
      const code=saved.layouts[i]?.[action];
      if(action==='pause'&&i>0&&code===null)return true;
      if(!validKey(code)||seen.has(code))return false;
      seen.add(code);return true;
    }));
    if(valid)bindings.forEach((row,i)=>{
      for(const action of keyActions)row[action]=saved.layouts[i][action];
      upJump[i]=saved.upJump?.[i]!==false;
    });
  }catch{} // Malformed saves or unavailable storage leave defaults intact.
  function saveKeys(){
    try{
      localStorage.setItem(keyData,JSON.stringify({layouts:bindings,upJump}));
      keySaved=true;
    }catch{keySaved=false}
  }
  const validPlayer=p=>Number.isInteger(p)&&p>=0&&p<bindings.length;
  function keyOwner(code){
    if(!validKey(code))return null;
    for(let player=0;player<bindings.length;player++){
      const action=keyActions.find(k=>bindings[player][k]===code);
      if(action)return {player,action};
    }
    return null;
  }
  function changeKey(player,action,code,allowSwap){
    const previous=bindings[player][action],other=keyOwner(code);
    if(other){
      if((other.player!==player&&!allowSwap)||!previous)return false;
      bindings[other.player][other.action]=previous;
    }
    bindings[player][action]=code;
    return true;
  }
  function rebindKey(player,action,code,allowSwap=false){
    if(!validPlayer(player)||!keyActions.includes(action)||!validKey(code))return false;
    if(!changeKey(player,action,code,allowSwap))return false;
    saveKeys();return true;
  }
  function resetKeys(player){
    if(!validPlayer(player))return false;
    // Restore in order, giving displaced actions the keys that were freed.
    for(const action of keyActions)changeKey(player,action,keyDefaults[player][action],true);
    upJump[player]=true;
    saveKeys();return true;
  }
  function setJumpWithUp(player,on){
    if(!validPlayer(player)||typeof on!=='boolean')return false;
    upJump[player]=on;
    saveKeys();return true;
  }
  const keys=new Set(),taps=new Set(),touchPads=new Map(),touchTaps=new Set();
  const stick=document.querySelector('#stick'),touch=document.querySelector('#touch');
  // Keep the stick and buttons usable at the edges without hiding a fighter.
  // Cache layout in stage coordinates so the match loop never forces reflow.
  let zones;
  function resize(){zones=null}
  function fadeNear(players,dx,dy,scale){
    if(touch.hidden||!gameActive)return;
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
  const slots=[0,1,2,3],storageKey='vaista.pads.v1';
  let claimed=[],mapping=slots.map(()=>null),states=new Map(),onPicks,unavailable=false;
  let testingPads=false,revision=0,humansPlaying=0,inMatch=false;
  // The index distinguishes identical controllers. An unrelated device
  // reusing a browser slot must not inherit the previous owner's settings.
  const manual=new Map();
  const validSeat=n=>Number.isInteger(n)&&n>=-1&&n<slots.length;
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
    if(Array.isArray(saved))for(const item of saved){
      if(item&&Number.isInteger(item.index)&&item.index>=0&&typeof item.id==='string'&&validSeat(item.player)){
        manual.set(item.index,item);
      }
    }
  }catch{} // Session-only controls are also available without browser storage.
  function remember(){
    try{localStorage.setItem(storageKey,JSON.stringify([...manual.values()]))}catch{}
  }
  function preference(index){
    const pin=manual.get(index);
    return pin&&pin.id===states.get(index)?.id?pin.player:undefined;
  }
  // Match layouts belong to controllers, independent of player assignment.
  // The browser exposes an ID and a connection index, but no serial number.
  const layoutKey='vaista.bindings.v1',layouts=new Map();
  const defaults={jump:[0,3],attack:[2],special:[1],dodge:[4,5],block:[6,7],pause:[9],
    up:[12],down:[13],left:[14],right:[15]};
  const actions=Object.keys(defaults);
  const names=['A','B','X','Y','LB','RB','LT','RT','Select','Start','L3','R3','↑','↓','←','→','Home'];
  const identity=(index,id)=>JSON.stringify([index,id]);
  let layoutsSaved=true;
  function validLayout(map){
    const seen=new Set();
    return actions.every(action=>Array.isArray(map?.[action])&&map[action].length===defaults[action].length&&
      map[action].every(n=>{
        if(!Number.isInteger(n)||n<0||n>255||seen.has(n))return false;
        seen.add(n);return true;
      }));
  }
  try{
    const saved=JSON.parse(localStorage.getItem(layoutKey)||'[]');
    if(Array.isArray(saved))for(const item of saved){
      if(Number.isInteger(item?.index)&&item.index>=0&&typeof item.id==='string'&&validLayout(item.layout)){
        layouts.set(identity(item.index,item.id),item);
      }
    }
  }catch{} // Remapping still works in memory when storage is disabled.
  function layout(index){
    const map=states.get(index)?.layout||defaults;
    return Object.fromEntries(actions.map(k=>[k,map[k].slice()]));
  }
  function saveLayout(index,map){
    const state=states.get(index);
    if(!state)return false;
    const id=state.id,key=identity(index,id);
    const custom=actions.some(k=>map[k].some((n,i)=>n!==defaults[k][i]));
    if(custom)layouts.set(key,{index,id,layout:map});
    else layouts.delete(key);
    state.layout=custom?map:defaults;
    try{
      localStorage.setItem(layoutKey,JSON.stringify([...layouts.values()]));
      layoutsSaved=true;
    }catch{layoutsSaved=false}
    revision++;
    return true;
  }
  function rebind(index,action,slot,button){
    const state=states.get(index);
    if(!state||!Object.hasOwn(defaults,action)||!Number.isInteger(slot)||slot<0||slot>=defaults[action].length||
      !Number.isInteger(button)||button<0||button>255||state.device.buttons?.[button]==null)return false;
    const map=layout(index),was=map[action][slot];
    // Swapping leaves both actions playable and prevents accidental combos.
    for(const k of actions){
      const pos=map[k].indexOf(button);
      if(pos!==-1)map[k][pos]=was;
    }
    map[action][slot]=button;
    return saveLayout(index,map);
  }
  const buttonName=(index,n)=>states.get(index)?.device.mapping==='standard'&&names[n]||'B'+n;
  const isPlaying=index=>mapping.slice(0,humansPlaying).includes(index);
  function clear(){
    taps.clear();keys.clear();touchPads.clear();touchTaps.clear();
    for(const state of states.values())state.taps.clear();
    finger=null;sx=sy=0;
    stick.lastElementChild.style.transform='';
    touch.querySelectorAll('.on').forEach(n=>n.classList.remove('on'));
  }
  function setup(pause,menu,picks,keyboard){
    onPause=pause;onMenu=menu;onPicks=picks;
    window.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
      SFX.unlock();
      const key=e.code;
      if(!gameActive&&keyboard?.(e,true)){e.preventDefault();return}
      if(key==='Escape'||gameActive&&bindings.some((b,i)=>i<humansPlaying&&key===b.pause)){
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
      if(!keyOwner(key))return;
      e.preventDefault();
      if(!e.repeat){keys.add(key);taps.add(key);}
    });
    window.addEventListener('keyup',e=>{
      keys.delete(e.code);
      if(!gameActive)keyboard?.(e,false);
    });
    window.addEventListener('pointerdown',()=>SFX.unlock(),{capture:true,passive:true});
    window.addEventListener('gamepaddisconnected',e=>{
      if(gameActive&&(!e.gamepad||isPlaying(e.gamepad.index)))onPause();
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
  function activate(active,showTouch,humans,continuing=false){
    clear();resize();gameActive=active;touch.hidden=!active||!showTouch;
    // Keep an unplugged player's seat open through pause and settings.
    // Compact Auto seats again when returning to the lobby or starting fresh.
    if(!continuing&&(active||inMatch))assignPads(true);
    inMatch=active||continuing;
    if(active)humansPlaying=humans;
  }
  function assignPads(reset=!inMatch){
    // Both the roster and the match read this one table, indexed by human
    // player number. Preserve automatic seats across hot-plug and pause.
    const next=slots.map(()=>null);
    for(const index of states.keys()){
      const seat=preference(index);
      if(seat>=0)next[seat]=index;
    }
    if(!reset)for(const seat of slots){
      const index=mapping[seat];
      if(next[seat]==null&&claimed.includes(index)&&preference(index)===undefined)next[seat]=index;
    }
    for(const index of claimed){
      if(preference(index)!==undefined||next.includes(index))continue;
      const target=slots.find(i=>next[i]==null);
      if(target!=null)next[target]=index;
    }
    mapping=next;
    revision++;
  }
  function assign(index,player){
    if(!states.has(index)||!validSeat(player))return false;
    const old=mapping.indexOf(index),other=mapping[player];
    // Swap an occupied seat. A pad with no previous seat displaces the
    // occupant to Off instead of making both pads drive one fighter.
    for(const [key,pin] of manual){
      if((player>=0&&pin.player===player)||(old>=0&&pin.player===old))manual.delete(key);
    }
    if(other!=null&&other!==index)manual.set(other,{index:other,id:states.get(other).id,player:old});
    manual.set(index,{index,id:states.get(index).id,player});
    remember();assignPads();
    return true;
  }
  function autoAssign(){
    manual.clear();remember();assignPads(true);
  }
  function devices(){
    // Read raw values for the tester, before movement dead zones or digital
    // trigger thresholds. Avoid building these arrays during gameplay.
    return Array.from(states,([index,{device:p,id,layout}])=>({
      index,id,standard:p.mapping==='standard',manual:preference(index),custom:layout!==defaults,
      buttons:Array.from(p.buttons||[],b=>{
        const v=Number(b?.value??b)||0;
        return Math.max(0,Math.min(1,v||Number(!!b?.pressed)));
      }),
      axes:Array.from(p.axes||[],v=>Math.max(-1,Math.min(1,Number(v)||0)))
    }));
  }
  const pressed=(p,n)=>{
    const b=p.buttons?.[n];
    return !!b?.pressed||(b?.value??b)>=.5;
  };
  function axis(p,n,back,fwd,blocked){
    if(!blocked?.includes(back)&&pressed(p,back))return -1;
    if(!blocked?.includes(fwd)&&pressed(p,fwd))return 1;
    const stick=p.axes?.[n]||0;
    if(Math.abs(stick)>.38)return Math.sign(stick);
    // Some unmapped USB controllers expose the D-pad as a second pair of axes.
    const hat=p.mapping!=='standard'&&p.axes?.[6+n];
    return Math.abs(hat)>.75&&Math.abs(hat)<=1?Math.sign(hat):0;
  }
  let denied=false;
  function connectedPads(){
    if(denied)return [];
    const get=navigator.getGamepads||navigator.webkitGetGamepads;
    try{
      unavailable=!get;
      return Array.from(get?.call(navigator)||[]).filter(p=>p&&p.connected!==false);
    }catch(error){
      // Some cross-origin players expose the API but deny permission.
      // Avoid raising a new permissions-policy violation every frame.
      denied=error.name==='SecurityError';
      unavailable=true;
      return [];
    }
  }
  function poll(){
    const wasPlaying=gameActive;
    const devices=connectedPads();
    if(!devices.length&&!states.size)return;
    const same=p=>states.get(p.index)?.id===String(p.id||'');
    const changed=devices.length!==states.size||devices.some(p=>!same(p));
    if(changed){
      const retained=devices.filter(same).map(p=>p.index);
      if(gameActive&&mapping.slice(0,humansPlaying).some(i=>i!=null&&!retained.includes(i)))onPause();
      claimed=claimed.filter(i=>retained.includes(i));
    }
    let reroute=changed,reclaim=false;
    const updated=new Map(),commands=[];
    for(const p of devices){
      const old=same(p)?states.get(p.index):null,id=String(p.id||'');
      const layout=old?.layout||layouts.get(identity(p.index,id))?.layout||defaults;
      // Menu navigation always uses the physical buttons, including inside
      // setup. Only the match interprets the player's customized directions.
      const mx=axis(p,0,14,15),my=axis(p,1,12,13);
      const menu={claim:pressed(p,8),start:pressed(p,9),ok:pressed(p,0),cancel:pressed(p,1),
        prev:pressed(p,4)||pressed(p,2),next:pressed(p,5)||pressed(p,3),
        left:mx<0,right:mx>0,up:my<0,down:my>0};
      const raw=btnNames.map(action=>layout[action].some(n=>pressed(p,n)));
      const pause=pressed(p,layout.pause[0]);
      const state={device:p,id,layout,menu,pause,taps:old?.taps||new Set()};
      updated.set(p.index,state);
      // Start, View, B and every other input are safe to test. Wait for
      // release when leaving the tester so nothing spills into the game.
      if(testingPads||old?.testing){
        state.testing=Object.values(menu).some(Boolean)||Array.from(p.buttons||[]).some((_,n)=>pressed(p,n));
      }
      if(testingPads||state.testing){
        state.x=state.y=0;state.held=btnNames.map(()=>false);
        state.suppressed=raw;state.taps.clear();
        continue;
      }
      let x=mx,y=my;
      if(layout!==defaults){
        // Don't turn the button used to start/resume into a held direction.
        state.blocked=gameActive?old?.blocked?.filter(n=>pressed(p,n)):
          [layout.left[0],layout.right[0],layout.up[0],layout.down[0]].filter(n=>pressed(p,n));
        if(gameActive){
          x=axis(p,0,layout.left[0],layout.right[0],state.blocked);
          y=axis(p,1,layout.up[0],layout.down[0],state.blocked);
        }
      }
      let key=Object.keys(menu).find(k=>menu[k]&&!old?.menu[k]);
      if(key==='claim'&&devices.some(d=>{
        const pin=manual.get(d.index);
        return pin&&pin.id===String(d.id||'')&&pin.player>=0;
      }))key=null;
      if(key||raw.some(Boolean)||pause||gameActive&&(x||y)){
        if(!gameActive&&key==='claim'){
          claimed=[p.index,...claimed.filter(i=>i!==p.index)];
          reclaim=true;
        }else if(!claimed.includes(p.index)){
          claimed.push(p.index);reroute=true;
        }
      }
      if(gameActive){
        if(pause&&!old?.pause)commands.push({index:p.index,key:'start'});
      }else if(key)commands.push({index:p.index,key});
      // A held picker, join or resume button must not attack on the first frame.
      const suppressed=raw.map((down,j)=>down&&(!gameActive||old?.suppressed[j]));
      const held=raw.map((down,j)=>down&&!suppressed[j]);
      if(gameActive)held.forEach((down,j)=>{if(down&&!old?.held[j])state.taps.add(j)});
      Object.assign(state,{suppressed,x,y,held});
    }
    // The browser's index is a connection identifier, not a player number.
    // Use one activity order for lobby hints, simultaneous picks and matches.
    states=updated;
    if(reroute||reclaim)assignPads(reclaim||!inMatch);
    if(testingPads||!commands.length||wasPlaying!==gameActive)return;
    for(const cmd of commands)cmd.port=mapping.indexOf(cmd.index);
    const allowed=commands.filter(c=>c.port>=0&&(!gameActive||c.port<humansPlaying));
    if(!allowed.length)return;
    SFX.unlock();
    if(gameActive)return onPause();
    if(onPicks?.(allowed))return;
    // Ordinary menus share focus. Only a single event can change screens.
    const key=allowed.find(c=>!['prev','next','claim'].includes(c.key))?.key;
    if(key==='cancel')onPause();
    else if(key)onMenu(key==='start'?'ok':key);
  }
  function read(players){
    const held=k=>keys.has(k)||taps.has(k);
    let id=0;
    const input=players.map(p=>{
      if(p.cpu)return {};
      const n=id++,b=bindings[n],pad=states.get(mapping[n]);
      const tx=n===0?sx:0,ty=n===0?sy:0;
      const result={
        x:tx||Number(held(b.right))-Number(held(b.left))||pad?.x||0,
        y:ty||Number(held(b.down))-Number(held(b.up))||pad?.y||0
      };
      btnNames.forEach((name,j)=>{
        result[name]=held(b[name])||pad?.held[j]||pad?.taps.has(j)||
          (!n&&(touchTaps.has(name)||[...touchPads.values()].some(t=>t.dataset.action===name)));
      });
      // Up is also a jump shortcut when used alone. Dedicated jump buttons
      // let pad and touch players aim up independently.
      if(upJump[n]&&held(b.up)&&!result.special&&!result.attack&&!result.dodge&&!result.block)result.jump=true;
      return result;
    });
    taps.clear();touchTaps.clear();
    for(const state of states.values())state.taps.clear();
    return input;
  }
  window.Controls={setup,activate,poll,read,clear,resize,fadeNear,
    keyLayout:player=>({...bindings[player]}),defaultKeys:player=>({...keyDefaults[player]}),
    keyName,keyOwner,validKey,rebindKey,resetKeys,keyStorageOK:()=>keySaved,
    jumpWithUp:player=>upJump[player],setJumpWithUp,
    layout,buttonName,rebind,resetLayout:index=>saveLayout(index,defaults),layoutsSaved:()=>layoutsSaved,
    testing:on=>{testingPads=on},devices,assign,autoAssign,seats:()=>mapping.slice(),
    revision:()=>revision,padNumber:index=>[...states.keys()].indexOf(index)+1,
    padCount:()=>states.size,joined:()=>mapping.filter(i=>i!=null).length,unavailable:()=>unavailable};
})();
