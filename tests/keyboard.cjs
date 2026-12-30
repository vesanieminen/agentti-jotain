'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../input.js'),'utf8');

function memoryStorage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}

function harness({players=[{},{}],localStorage=memoryStorage(),keyboard}={}){
  const listeners={},ui={'#stick':{lastElementChild:{style:{}}},'#buttons':{},'#touch':{querySelectorAll:()=>[]}};
  const window={localStorage,addEventListener:(name,fn)=>listeners[name]=fn};
  const document={querySelector:q=>ui[q]},navigator={getGamepads:()=>[]};
  vm.runInNewContext(source,{window,document,navigator,localStorage,SFX:{unlock(){}}});
  const c=window.Controls,humans=players.filter(p=>!p.cpu).length;
  const h={c,menu:[],paused:0,begin:()=>c.activate(true,false,humans),read:()=>c.read(players)};
  c.setup(()=>{h.paused++;c.activate(false,false,humans,true)},key=>h.menu.push(key),null,keyboard);
  h.down=(code,options={})=>{
    let prevented=false;
    listeners.keydown({code,target:{matches:()=>false},preventDefault(){prevented=true},...options});
    return prevented;
  };
  h.up=code=>listeners.keyup({code});
  h.tap=code=>{h.down(code);h.up(code)};
  return h;
}

const first={
  left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',jump:'Space',
  attack:'KeyF',special:'KeyG',dodge:'KeyH',block:'KeyR',pause:'KeyP'
};
function checkOwners(c){
  for(let player=0;player<4;player++){
    const layout=c.keyLayout(player);
    for(const action of Object.keys(first)){
      const code=layout[action];
      if(action==='pause'&&code===null)continue;
      assert.equal(typeof code,'string');
      assert.deepEqual(structuredClone(c.keyOwner(code)),{player,action},code);
    }
  }
}

test('four independent keyboard layouts expose snapshots and unique key owners',()=>{
  const {c}=harness(),original=c.keyLayout(0);
  assert.deepEqual({...original},first);
  for(const player of [1,2,3])assert.equal(c.keyLayout(player).pause,null);
  for(let i=0;i<4;i++)assert.equal(c.jumpWithUp(i),true);
  assert.equal(c.keyOwner('KeyQ'),null);
  assert.equal(c.rebindKey(0,'jump','KeyQ'),true);
  assert.deepEqual({...original},first);
  assert.equal(c.keyOwner('Space'),null);
  checkOwners(c);
});

test('physical key codes accept both Shift keys, punctuation, arrows, letters, digits and numpad',()=>{
  const {c}=harness();
  for(const code of ['KeyQ','Digit9','Numpad9','NumpadEnter','NumpadDecimal','NumpadAdd',
    'Comma','Period','Slash','Semicolon','Quote','BracketLeft','Backslash','Minus','Equal',
    'ShiftLeft','ShiftRight','ArrowDown','Enter','Space']){
    assert.equal(c.rebindKey(0,'attack',code,true),true,code);
    assert.equal(c.keyLayout(0).attack,code);
  }
  checkOwners(c);
});

test('reserved keys, unknown actions and invalid player numbers cannot change the layout',()=>{
  const {c}=harness();
  for(const code of ['Escape','Tab','ControlLeft','ControlRight','MetaLeft','MetaRight','F1','F12',
    'KeyAA','Digit15','Unknown','',null,7]){
    assert.equal(c.rebindKey(0,'attack',code,true),false,String(code));
  }
  for(const n of [-1,.5,4])assert.equal(c.rebindKey(n,'jump','KeyQ'),false);
  for(const action of ['run','constructor','__proto__'])assert.equal(c.rebindKey(0,action,'KeyQ'),false);
  assert.deepEqual({...c.keyLayout(0)},first);
  checkOwners(c);
});

test('same-player keys swap automatically, another player’s keys require an explicit swap',()=>{
  const {c}=harness();
  assert.equal(c.rebindKey(0,'left','KeyD'),true);
  assert.deepEqual({...c.keyLayout(0)},{...first,left:'KeyD',right:'KeyA'});
  assert.equal(c.rebindKey(0,'attack','KeyJ'),false);
  assert.equal(c.keyLayout(1).attack,'KeyJ');assert.equal(c.keyLayout(0).attack,'KeyF');
  assert.equal(c.rebindKey(0,'attack','KeyJ',true),true);
  assert.equal(c.keyLayout(1).attack,'KeyF');assert.equal(c.keyLayout(0).attack,'KeyJ');
  checkOwners(c);
});

test('an empty Pause slot cannot leave any player without a combat or movement key',()=>{
  const {c}=harness();
  assert.equal(c.rebindKey(1,'pause','KeyJ'),false);
  assert.equal(c.rebindKey(1,'pause','KeyA',true),false);
  assert.equal(c.keyLayout(1).pause,null);
  assert.equal(c.rebindKey(1,'pause','KeyQ'),true);
  assert.equal(c.rebindKey(1,'pause','KeyJ'),true);
  assert.equal(c.keyLayout(1).attack,'KeyQ');
  checkOwners(c);
});

test('reset restores the selected player’s defaults and swaps back only conflicting bindings',()=>{
  const {c}=harness();
  c.rebindKey(1,'block','ShiftLeft');c.setJumpWithUp(1,false);
  c.rebindKey(0,'attack','KeyJ',true);c.rebindKey(0,'left','KeyD');
  c.rebindKey(0,'special','KeyQ');c.rebindKey(2,'attack','KeyG');
  c.resetKeys(0);
  assert.deepEqual({...c.keyLayout(0)},first);
  assert.equal(c.keyLayout(1).attack,'KeyJ');assert.equal(c.keyLayout(2).attack,'KeyQ');
  assert.equal(c.keyLayout(1).block,'ShiftLeft');assert.equal(c.jumpWithUp(1),false);
  checkOwners(c);
});

test('quick taps last one sample, held keys last until release and CPU slots consume no layout',()=>{
  const h=harness({players:[{},{cpu:true},{},{},{cpu:true},{}]}),{c}=h;
  c.rebindKey(0,'attack','ShiftLeft');c.rebindKey(1,'left','KeyQ');
  c.rebindKey(2,'special','Digit9');c.rebindKey(3,'jump','Numpad9');
  h.begin();h.down('ShiftLeft',{shiftKey:true});h.tap('KeyQ');h.tap('Digit9');h.down('Numpad9');
  const [p1,cpu1,p2,p3,cpu2,p4]=h.read();
  assert.ok(p1.attack&&!p1.x&&p2.x===-1&&!p2.attack&&p3.special&&p4.jump);
  assert.ok(!Object.keys(cpu1).length&&!Object.keys(cpu2).length);
  const held=h.read();
  assert.ok(held[0].attack&&!held[2].x&&!held[3].special&&held[5].jump);
  h.up('ShiftLeft');h.up('Numpad9');h.tap('KeyF');
  assert.ok(h.read().every(i=>!i.attack&&!i.jump));
});

test('remapped directions respect per-player Up shortcuts and allow aiming without jumping',()=>{
  const h=harness(),{c}=h;
  c.rebindKey(0,'up','KeyQ');c.rebindKey(0,'right','KeyI');c.setJumpWithUp(0,false);
  h.begin();h.down('KeyQ');h.down('KeyI');h.down('ArrowUp');
  const [a,b]=h.read();
  assert.ok(a.x===1&&a.y===-1&&!a.jump&&b.y===-1&&b.jump);
  h.tap('Space');assert.ok(h.read()[0].jump);
  for(const action of ['attack','special','dodge','block']){
    h.tap(c.keyLayout(1)[action]);
    const [,p]=h.read();assert.ok(p[action]&&p.y===-1&&!p.jump);
  }
  h.up('KeyQ');h.up('KeyI');h.tap('KeyW');h.tap('KeyD');
  const [still]=h.read();assert.ok(!still.x&&!still.y&&!still.jump);
});

test('active players can use their own Pause keys and Escape remains available',()=>{
  const h=harness(),{c}=h;
  c.rebindKey(0,'pause','KeyF');c.rebindKey(1,'pause','KeyQ');c.rebindKey(2,'pause','KeyI');
  h.begin();h.tap('KeyI');h.tap('KeyP');assert.ok(h.read()[0].attack);assert.equal(h.paused,0);
  h.down('KeyF');h.down('KeyF',{repeat:true});h.up('KeyF');assert.equal(h.paused,1);
  h.begin();h.tap('KeyQ');assert.equal(h.paused,2);
  h.begin();h.tap('Escape');assert.equal(h.paused,3);
});

test('setup can capture navigation keys and releases without leaving the screen or leaking into play',()=>{
  const captured=[];
  const h=harness({keyboard:(event,down)=>{captured.push([event.code,down]);return true}});
  const keys=['Enter','Space','ArrowLeft','Escape'];
  for(const key of keys)h.tap(key);
  assert.deepEqual(captured,keys.flatMap(key=>[[key,true],[key,false]]));
  assert.deepEqual(h.menu,[]);assert.equal(h.paused,0);
  h.begin();h.tap('Space');assert.ok(h.read()[0].jump);assert.equal(captured.length,8);
});

test('match remaps preserve physical menu controls, text entry and browser shortcuts',()=>{
  const h=harness(),{c}=h;
  c.rebindKey(0,'pause','Enter');c.rebindKey(0,'jump','KeyQ');c.rebindKey(1,'attack','ArrowUp');
  for(const code of ['KeyQ','KeyJ','Enter','Space','NumpadEnter','ArrowUp','ArrowLeft'])h.tap(code);
  h.down('ArrowRight',{target:{matches:q=>q==='input'}});
  assert.deepEqual(h.menu,['ok','ok','ok','up','left']);assert.equal(h.paused,0);
  h.begin();
  for(const flag of ['ctrlKey','metaKey','altKey','isComposing']){
    assert.equal(h.down('KeyQ',{[flag]:true}),false);
  }
  assert.ok(!h.read()[0].jump);
  h.tap('ArrowUp');const [,p]=h.read();assert.ok(p.attack&&!p.y&&!p.jump);
  h.tap('Enter');assert.equal(h.paused,1);
});

test('bindings, pause and jump preferences survive reload, including a partial reset',()=>{
  const localStorage=memoryStorage(),load=()=>harness({localStorage}).c;
  const a=load();a.rebindKey(0,'jump','KeyQ');a.rebindKey(3,'pause','ShiftRight');a.setJumpWithUp(2,false);
  assert.ok(localStorage.getItem('vaista.keys.v1'));assert.equal(a.keyStorageOK(),true);
  const b=load();
  assert.equal(b.keyLayout(0).jump,'KeyQ');assert.equal(b.keyLayout(3).pause,'ShiftRight');
  assert.equal(b.jumpWithUp(2),false);b.resetKeys(3);
  const c=load();
  assert.equal(c.keyLayout(3).pause,null);assert.equal(c.keyLayout(0).jump,'KeyQ');
  assert.equal(c.jumpWithUp(2),false);checkOwners(c);
});

test('corrupt preferences recover defaults and blocked storage still permits session remaps',()=>{
  const localStorage=memoryStorage();localStorage.setItem('vaista.keys.v1','{broken');
  const initial=harness({localStorage}).c;
  assert.deepEqual({...initial.keyLayout(0)},first);
  initial.rebindKey(0,'attack','KeyQ');
  const saved=JSON.parse(localStorage.getItem('vaista.keys.v1'));
  saved.layouts[1].jump='KeyQ';
  localStorage.setItem('vaista.keys.v1',JSON.stringify(saved));
  const recovered=harness({localStorage}).c;
  assert.deepEqual({...recovered.keyLayout(0)},first);checkOwners(recovered);
  const blocked=()=>{throw new Error('Storage disabled')};
  const h=harness({localStorage:{getItem:blocked,setItem:blocked,removeItem:blocked}}),{c}=h;
  assert.equal(c.rebindKey(0,'attack','KeyQ'),true);c.setJumpWithUp(0,false);
  assert.equal(c.keyStorageOK(),false);
  h.begin();h.tap('KeyQ');h.tap('KeyW');
  const [p]=h.read();assert.ok(p.attack&&p.y===-1&&!p.jump);
  assert.equal(c.jumpWithUp(0),false);
});
