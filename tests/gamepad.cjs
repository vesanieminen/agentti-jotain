'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../input.js'),'utf8');

function pad(index,id){
  return {index,id,axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
}
function memoryStorage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
function harness(players=[{},{}],localStorage){
  const listeners={},ui={'#stick':{lastElementChild:{style:{}}},'#buttons':{},'#touch':{querySelectorAll:()=>[]}};
  const state={pads:[],paused:0,menu:[],picks:[]};
  const window={localStorage,addEventListener:(name,fn)=>listeners[name]=fn};
  const document={querySelector:q=>ui[q]},navigator={getGamepads:()=>state.pads};
  vm.runInNewContext(source,{window,document,navigator,localStorage,SFX:{unlock(){}}});
  const c=window.Controls,n=players.filter(p=>!p.cpu).length;
  const activate=(active,fresh=false)=>c.activate(active,true,n,!fresh);
  c.setup(()=>{state.paused++;activate(false)},key=>state.menu.push(key),
    commands=>{for(const cmd of commands)state.picks.push([cmd.port,cmd.key])});
  return Object.assign(state,{
    poll:c.poll,read:()=>c.read(players),begin:()=>activate(true,true),resume:()=>activate(true),
    navigator,unavailable:c.unavailable,devices:c.devices,testing:c.testing,
    seats:()=>[...c.seats()],assign:c.assign,autoAssign:c.autoAssign,
    layout:c.layout,rebind:c.rebind,resetLayout:c.resetLayout,
    disconnect:gamepad=>listeners.gamepaddisconnected({gamepad}),
    key:code=>listeners.keydown({code,target:{matches:()=>false},preventDefault(){}}),
    touch:action=>ui['#buttons'].onpointerdown({target:{closest:()=>({
      setPointerCapture(){},classList:{add(){}},dataset:{action}
    })},pointerId:1,preventDefault(){}})
  });
}

test('one pad controls P1 for one to four humans and skips CPU slots',()=>{
  for(let n=1;n<=4;n++){
    const players=Array.from({length:n},()=>({}));
    if(n===2)players.splice(1,0,{cpu:true});
    const h=harness(players),p=pad(2);
    h.pads=[null,null,p];h.poll();h.begin();
    p.axes=[-.8,.75];p.buttons[0].pressed=true;h.poll();
    const [first,...rest]=h.read();
    assert.ok(first.x===-1&&first.y===1&&first.jump);
    assert.ok(rest.every(s=>!s.x&&!s.y&&!s.jump));
  }
});

test('manual pad order wraps across humans while touch stays on P1 and keyboard on each player',()=>{
  const h=harness([{},{cpu:true},{},{}]),a=pad(0),b=pad(1),c=pad(3);
  h.pads=[a,b,null,c];h.poll();
  h.assign(0,1);h.assign(1,2);h.assign(3,0);h.begin();
  a.buttons[2].pressed=b.buttons[1].pressed=c.buttons[5].pressed=true;
  h.touch('jump');h.key('ArrowRight');h.poll();
  const [p1,cpu,p2,p3]=h.read();
  assert.ok(p1.jump&&p1.dodge&&!p1.attack);
  assert.equal(Object.keys(cpu).length,0);
  assert.ok(p2.attack&&p2.x===1&&!p2.jump);
  assert.ok(p3.special&&!p3.dodge);
});

test('late controller detection and replacement on a new port retain P1 and keyboard inputs',()=>{
  const h=harness(),a=pad(3),b=pad(1);
  h.begin();h.key('ArrowLeft');
  a.buttons[3].pressed=true;h.pads=[null,null,null,a];h.poll();
  const first=h.read();
  assert.ok(first[0].jump&&first[1].x===-1);
  h.disconnect(a);h.pads=[];h.poll();
  assert.equal(h.paused,1);
  h.pads=[null,b];h.poll();h.resume();
  b.buttons[15].pressed=true;h.poll();
  const [p1,p2]=h.read();
  assert.equal(p1.x,1);assert.equal(p2.x,0);
});

test('replacement with unchanged controller count preserves P2 and pauses only on an assigned loss',()=>{
  const h=harness(),a=pad(0),b=pad(2),c=pad(3);
  // Establish P1 and P2 before disconnecting. An idle device cannot claim P1.
  a.buttons[2].pressed=b.buttons[2].pressed=true;
  h.pads=[a,null,b,c];h.poll();
  a.buttons[2].pressed=b.buttons[2].pressed=false;
  h.poll();h.begin();
  h.disconnect(c);h.pads=[a,null,b];h.poll();
  assert.equal(h.paused,0);
  b.buttons[0].pressed=true;h.poll();
  h.pads=[null,null,b,c];h.poll();
  assert.equal(h.paused,1);assert.equal(h.menu.length,0);
  h.poll();assert.equal(h.menu.length,0);
  h.resume();c.buttons[2].pressed=true;b.buttons[14].pressed=true;h.poll();
  const [p1,p2]=h.read();
  assert.ok(p1.attack&&!p1.x&&!p2.attack&&p2.x===-1);
});

test('menu buttons dispatch once, stay out of gameplay and allow the next tap between simulation steps',()=>{
  const h=harness(),a=pad(0),b=pad(1);
  a.buttons[0].pressed=b.buttons[0].pressed=true;
  h.pads=[a,b];h.poll();h.poll();
  assert.deepEqual(h.menu,['ok']);
  h.begin();h.poll();assert.ok(h.read().every(i=>!i.jump));
  a.buttons[0].pressed=false;h.poll();
  a.buttons[0].pressed=true;h.poll();
  a.buttons[0].pressed=false;h.poll();
  assert.ok(h.read()[0].jump);
  assert.equal(h.read()[0].jump,false);
  a.buttons[9].pressed=true;h.poll();h.poll();
  assert.equal(h.paused,1);
  a.buttons[1].pressed=true;h.poll();
  assert.equal(h.paused,2);
  h.resume();h.poll();
  assert.equal(h.read()[0].special,false);
});

test('a silent low-index device cannot take P1 from the pad that selects or starts playing',()=>{
  for(const players of [[{}],[{},{cpu:true}],[{},{}]])for(const inLobby of [true,false]){
    const h=harness(players),real=pad(3);
    h.pads=[pad(0),null,null,real];
    h.poll();
    if(inLobby){
      real.buttons[0].value=1;h.poll();
      assert.deepEqual(h.picks,[[0,'ok']]);
      real.buttons[0].value=0;h.poll();
    }
    h.begin();real.buttons[2]=1;real.axes[0]=1;h.poll();
    const [p1,other]=h.read();
    assert.ok(p1.x===1&&p1.attack&&!other?.attack&&!other?.x);
    h.pads[0].buttons[3].pressed=true;h.poll();
    const [same,second]=h.read();
    assert.ok(same.attack&&!same.jump);
    if(players.length>1&&!players[1].cpu)assert.ok(second.jump);
  }
});

test('each controller sends its own selection in the same frame and keeps that seat in battle',()=>{
  const h=harness([{}, {cpu:true}, {}, {}, {}]),a=pad(1),b=pad(3),c=pad(4),d=pad(5);
  h.pads=[null,a,null,b,c,d];
  b.buttons[14].pressed=true;h.poll();
  b.buttons[14].pressed=false;h.poll();
  a.buttons[4].pressed=b.buttons[5].pressed=c.buttons[2].pressed=d.buttons[3].pressed=true;
  h.poll();h.poll();
  assert.deepEqual(h.picks,[[0,'left'],[1,'prev'],[0,'next'],[2,'prev'],[3,'next']]);
  h.begin();h.poll();
  assert.ok(h.read().every(i=>!i.attack&&!i.jump&&!i.dodge));
  for(const p of [a,b,c,d])p.buttons.forEach(btn=>btn.pressed=false);
  h.poll();
  a.buttons[1].pressed=b.buttons[0].pressed=c.buttons[7].pressed=d.buttons[4].pressed=true;h.poll();
  const [p1,cpu,p2,p3,p4]=h.read();
  assert.ok(p1.jump&&p2.special&&p3.block&&p4.dodge);
  assert.equal(Object.keys(cpu).length,0);
});

test('View reclaims P1 after another pad, with no transfer of held menu actions',()=>{
  const h=harness(),a=pad(0),b=pad(1);
  h.pads=[a,b];a.buttons[14].pressed=true;h.poll();a.buttons[14].pressed=false;
  b.buttons[8].pressed=true;h.poll();h.begin();b.buttons[6].value=.8;h.poll();
  const [p1,p2]=h.read();
  assert.deepEqual(h.picks,[[0,'left'],[0,'claim']]);
  assert.ok(p1.block&&!p1.dodge&&!p2.block);
});

test('both triggers hold block separately from bumper dodge, with keyboard and touch equivalents',()=>{
  for(const trigger of [6,7]){
    const h=harness([{}, {}, {}, {}]),p=pad(0);h.pads=[p];h.begin();
    h.key('KeyU');h.key('KeyB');h.key('NumpadDecimal');
    p.buttons[trigger].pressed=true;h.poll();
    assert.ok(h.read().every(i=>i.block&&!i.dodge));
    h.poll();assert.ok(h.read()[0].block);
    p.buttons[trigger].pressed=false;h.poll();assert.ok(!h.read()[0].block);
    h.touch('block');assert.ok(h.read()[0].block);
  }
  const h=harness();h.begin();h.key('KeyR');assert.ok(h.read()[0].block);
});

test('blocked browser access is distinguishable from no controller connected',()=>{
  const h=harness();
  h.poll();assert.equal(h.unavailable(),false);
  h.navigator.getGamepads=()=>{throw new Error('Blocked by permissions policy')};
  h.poll();assert.equal(h.unavailable(),true);
});

test('setup lists idle devices and samples analog, digital and extra inputs on sparse ports',()=>{
  const h=harness(),a=pad(0,'Arcade stick'),b=pad(3,'Twin sticks');
  a.axes=[2,-2,NaN];a.buttons=[1,0,.25,NaN,-.3,1.1];
  h.pads=[a,null,{...pad(2),connected:false},b];h.testing(true);h.poll();
  assert.deepEqual(Array.from(h.devices(),d=>[d.index,d.id]),[[0,a.id],[3,b.id]]);
  assert.deepEqual([...h.devices()[0].buttons],[1,0,.25,0,0,1]);
  assert.deepEqual([...h.devices()[0].axes],[1,-1,0]);
  b.axes=[-.4,.1,1,-1,.29];
  b.buttons[0].pressed=true;b.buttons[6].value=.37;b.buttons.push({value:.72});
  h.poll();
  const input=h.devices()[1];
  assert.deepEqual([...input.axes],b.axes);
  assert.equal(input.buttons[0],1);assert.equal(input.buttons[6],.37);
  assert.equal(input.buttons[17],.72);
  b.buttons[0].pressed=false;b.axes[2]=0;h.poll();
  assert.equal(h.devices()[1].buttons[0],0);assert.equal(h.devices()[1].axes[2],0);
  h.pads=[];h.poll();assert.equal(h.devices().length,0);
});

test('testing every button leaves menus, assignments and the next match untouched',()=>{
  const h=harness(),a=pad(0,'First'),b=pad(1,'Second');
  h.pads=[a,b];h.poll();h.assign(1,0);h.testing(true);
  const before=h.seats();
  for(let i=0;i<17;i++){
    a.buttons[i].pressed=true;h.poll();
    assert.equal(h.devices()[0].buttons[i],1);
    a.buttons[i].pressed=false;h.poll();
  }
  for(const button of b.buttons)button.pressed=true;
  h.poll();h.testing(false);h.poll();
  assert.deepEqual(h.seats(),before);
  assert.deepEqual(h.picks,[]);assert.deepEqual(h.menu,[]);assert.equal(h.paused,0);
  h.begin();h.poll();
  const [p1]=h.read();
  assert.ok(!p1.x&&!p1.y&&!p1.attack&&!p1.special&&!p1.jump&&!p1.dodge&&!p1.block);
  assert.equal(h.paused,0);
  for(const button of b.buttons)button.pressed=false;
  h.poll();b.buttons[2].pressed=true;h.poll();assert.ok(h.read()[0].attack);
});

test('keyboard navigation and escape still work while testing a held gamepad',()=>{
  const h=harness(),p=pad(0);
  h.pads=[p];h.testing(true);p.buttons[9].pressed=true;h.poll();
  h.key('ArrowRight');h.key('Enter');h.key('Escape');
  assert.deepEqual(h.menu,['right','ok']);assert.equal(h.paused,1);
});

test('explicit P1 through P4 assignments drive the same humans in fighter selection and battle',()=>{
  const h=harness([{}, {cpu:true}, {}, {}, {cpu:true}, {}]);
  const a=pad(0,'Twin'),b=pad(1,'Twin'),c=pad(3,'Arcade'),d=pad(5,'USB');
  h.pads=[a,b,null,c,null,d];h.poll();
  h.assign(0,3);h.assign(1,1);h.assign(3,0);h.assign(5,2);
  assert.deepEqual(h.seats(),[3,1,5,0]);
  a.buttons[4].pressed=b.buttons[5].pressed=c.buttons[14].pressed=d.buttons[15].pressed=true;
  h.poll();
  assert.deepEqual(h.picks,[[3,'prev'],[1,'next'],[0,'left'],[2,'right']]);
  for(const p of [a,b,c,d])p.buttons.forEach(btn=>btn.pressed=false);
  h.poll();h.begin();
  a.buttons[2].pressed=b.buttons[7].pressed=c.buttons[1].pressed=d.buttons[0].pressed=true;
  h.poll();
  const [p1,cpu1,p2,p3,cpu2,p4]=h.read();
  assert.ok(p1.special&&p2.block&&p3.jump&&p4.attack);
  assert.ok(!Object.keys(cpu1).length&&!Object.keys(cpu2).length);
});

test('occupied seats swap and an unseated replacement disables the displaced pad',()=>{
  const h=harness(),a=pad(0,'First'),b=pad(2,'Second'),c=pad(3,'Third');
  h.pads=[a,null,b,c];h.poll();
  h.assign(0,0);h.assign(2,1);h.assign(0,1);
  assert.deepEqual(h.seats(),[2,0,null,null]);
  h.assign(3,0);assert.deepEqual(h.seats(),[3,0,null,null]);
  b.buttons[0].pressed=true;h.poll();assert.deepEqual(h.picks,[]);
  h.assign(0,-1);h.begin();
  b.buttons[2].pressed=a.buttons[9].pressed=a.buttons[1].pressed=true;
  c.buttons[3].pressed=true;h.poll();
  assert.equal(h.paused,0);assert.deepEqual(h.seats(),[3,null,null,null]);
  const [p1,p2]=h.read();
  assert.ok(p1.jump&&!p1.attack&&!p1.special&&!p2.attack&&!p2.special);
});

test('reassigning during a pause takes effect on resume without moving keyboard or touch',()=>{
  const h=harness(),a=pad(0,'Twin'),b=pad(1,'Twin');
  h.pads=[a,b];h.poll();h.assign(0,0);h.assign(1,1);h.begin();
  b.buttons[9].pressed=true;h.poll();assert.equal(h.paused,1);
  b.buttons[9].pressed=false;h.testing(true);h.poll();
  h.assign(1,0);h.testing(false);h.resume();
  h.touch('jump');h.key('ArrowRight');
  a.buttons[2].pressed=b.buttons[7].pressed=true;h.poll();
  const [p1,p2]=h.read();
  assert.ok(p1.jump&&p1.block&&!p1.attack&&!p1.x);
  assert.ok(p2.attack&&p2.x===1&&!p2.block&&!p2.jump);
});

test('automatic routing restores activity order and ignores missing or invalid assignments',()=>{
  const h=harness([{}]),a=pad(0,'Arcade'),b=pad(2,'Gamepad');
  h.pads=[a,null,b];b.buttons[2].pressed=true;h.poll();
  a.buttons[0].pressed=true;h.poll();h.assign(0,0);
  assert.deepEqual(h.seats(),[0,2,null,null]);
  h.assign(1,0);h.assign(2,4);h.assign(0,-2);h.assign(2,.5);
  assert.deepEqual(h.seats(),[0,2,null,null]);
  h.autoAssign();assert.deepEqual(h.seats(),[2,0,null,null]);
  h.begin();h.disconnect(a);h.pads[0]=null;h.poll();
  assert.equal(h.paused,0);assert.deepEqual(h.seats(),[2,null,null,null]);
  b.axes[0]=1;h.poll();assert.equal(h.read()[0].x,1);
});

test('replacing a controller on the same browser index cannot inherit another model’s seat',()=>{
  const h=harness(),a=pad(1,'Arcade'),b=pad(3,'Remote');
  h.pads=[null,a,null,b];h.poll();h.assign(1,1);h.assign(3,0);h.begin();
  h.pads[1]=pad(1,'Virtual');h.poll();
  assert.equal(h.paused,1);
  assert.deepEqual(h.seats(),[3,null,null,null]);
  assert.equal(h.devices()[0].id,'Virtual');
  h.pads[1]=null;h.poll();
  h.pads[1]=a;h.poll();h.resume();a.buttons[2].pressed=true;h.poll();
  const [p1,p2]=h.read();assert.ok(!p1.attack&&p2.attack);
});

test('saved seats and Off survive a reload only for the matching controller ID and index',()=>{
  const storage=memoryStorage();
  const first=harness(undefined,storage);
  first.pads=[pad(0,'Twin'),pad(1,'Twin'),pad(2,'Virtual')];first.poll();
  first.assign(1,0);first.assign(0,1);first.assign(2,-1);
  assert.ok(storage.getItem('vaista.pads.v1'));
  const second=harness(undefined,storage);
  second.pads=[pad(0,'Twin'),pad(1,'Twin'),pad(2,'Virtual')];second.poll();
  second.pads[2].buttons[2].pressed=true;second.poll();
  assert.deepEqual(second.seats(),[1,0,null,null]);
  const other=harness(undefined,storage);
  other.pads=[pad(0,'New controller'),null,null,pad(3,'Twin')];other.poll();
  assert.deepEqual(other.seats(),[null,null,null,null]);
  second.autoAssign();
  const fresh=harness(undefined,storage);
  fresh.pads=[pad(0,'Twin'),pad(1,'Twin'),pad(2,'Virtual')];fresh.poll();
  fresh.pads[2].buttons[0].pressed=true;fresh.poll();
  fresh.pads[1].buttons[0].pressed=true;fresh.poll();
  assert.deepEqual(fresh.seats(),[2,1,null,null]);
});

test('blocked storage or corrupt preferences still allow session assignments and reset',()=>{
  const blocked=()=>{throw new Error('Storage disabled')};
  for(const storage of [{getItem:blocked,setItem:blocked,removeItem:blocked},{getItem:()=>'{broken'}]){
    const h=harness(undefined,storage),p=pad(0,'Gamepad');
    h.pads=[p];p.buttons[0].pressed=true;h.poll();
    h.assign(0,1);assert.deepEqual(h.seats(),[null,0,null,null]);
    h.autoAssign();assert.deepEqual(h.seats(),[0,null,null,null]);
  }
});

test('Auto fills gaps in the lobby and on new matches but keeps seats stable across pause',()=>{
  const h=harness([{}]),a=pad(0),b=pad(1);
  a.buttons[0].pressed=b.buttons[0].pressed=true;
  h.pads=[a,b];h.poll();
  h.pads=[null,b];h.poll();
  assert.deepEqual(h.seats(),[1,null,null,null]);
  h.pads=[a,b];h.poll();h.begin();
  h.disconnect(b);h.pads=[a];h.poll();
  assert.deepEqual(h.seats(),[null,0,null,null]);
  h.resume();assert.deepEqual(h.seats(),[null,0,null,null]);
  h.begin();assert.deepEqual(h.seats(),[0,null,null,null]);
  a.buttons[2].pressed=true;h.poll();assert.ok(h.read()[0].attack);
});

test('Select never steals a manual assignment or confirms a failed claim',()=>{
  const h=harness(),a=pad(0),b=pad(1);
  h.pads=[a,b];h.poll();h.assign(1,0);h.assign(0,1);
  a.buttons[8].pressed=true;h.poll();
  assert.deepEqual(h.picks,[]);assert.deepEqual(h.seats(),[1,0,null,null]);
});

const defaultLayout={
  jump:[0,3],attack:[2],special:[1],dodge:[4,5],block:[6,7],pause:[9],
  up:[12],down:[13],left:[14],right:[15]
};

test('layouts are snapshots and rebinding requires a connected pad, real slot and available button',()=>{
  const h=harness(),p=pad(0,'Arcade');
  p.buttons.length=8;h.pads=[p];h.poll();
  const original=h.layout(0);
  assert.deepEqual(structuredClone(original),defaultLayout);
  for(const args of [[1,'attack',0,1],[0,'missing',0,1],[0,'constructor',0,1],
    [0,'attack',1,1],[0,'jump',2,1],[0,'jump',-1,1],[0,'jump',.5,1],
    [0,'jump',0,-1],[0,'jump',0,1.5],[0,'jump',0,8]]){
    h.rebind(...args);
    assert.deepEqual(structuredClone(h.layout(0)),defaultLayout);
  }
  h.rebind(0,'jump',1,2);
  assert.deepEqual(structuredClone(original),defaultLayout);
  assert.deepEqual(structuredClone(h.layout(0)),{...defaultLayout,jump:[0,2],attack:[3]});
});

test('swapped secondary bindings follow each controller through manual seating and Auto',()=>{
  const h=harness(),a=pad(0,'Twin'),b=pad(2,'Twin');
  h.pads=[a,null,b];h.poll();h.assign(2,0);h.assign(0,1);
  h.rebind(0,'jump',1,7);h.rebind(2,'attack',0,5);
  assert.deepEqual(structuredClone(h.layout(0)),{...defaultLayout,jump:[0,7],block:[6,3]});
  assert.deepEqual(structuredClone(h.layout(2)),{...defaultLayout,attack:[5],dodge:[4,2]});
  h.begin();a.buttons[7].value=.85;b.buttons[5].pressed=true;h.poll();
  const [first,second]=h.read();
  assert.ok(first.attack&&!first.dodge&&second.jump&&!second.block);
  a.buttons[7].value=0;b.buttons[5].pressed=false;h.poll();
  h.autoAssign();assert.deepEqual(h.seats(),[0,2,null,null]);
  a.buttons[3].pressed=b.buttons[2].pressed=true;h.poll();
  const [p1,p2]=h.read();
  assert.ok(p1.block&&!p1.jump&&p2.dodge&&!p2.attack);
  a.buttons[3].pressed=b.buttons[2].pressed=false;
  a.buttons[0].pressed=b.buttons[4].pressed=true;h.poll();
  const [primary,other]=h.read();
  assert.ok(primary.jump&&!primary.block&&other.dodge&&!other.attack);
});

test('custom pause swaps with attack only in battle, without replaying Start on entry or resume',()=>{
  const h=harness(),p=pad(0);
  h.pads=[p];h.poll();h.rebind(0,'pause',0,2);
  p.buttons[2].pressed=true;h.poll();p.buttons[2].pressed=false;h.poll();
  p.buttons[9].pressed=true;h.poll();
  assert.deepEqual(h.picks,[[0,'prev'],[0,'start']]);assert.equal(h.paused,0);
  h.begin();h.poll();assert.ok(!h.read()[0].attack);
  p.buttons[9].pressed=false;h.poll();p.buttons[9].pressed=true;h.poll();
  assert.ok(h.read()[0].attack);assert.equal(h.paused,0);
  p.buttons[9].pressed=false;h.poll();p.buttons[2].pressed=true;h.poll();h.poll();
  assert.equal(h.paused,1);
  p.buttons[2].pressed=false;h.poll();p.buttons[9].pressed=true;h.poll();
  h.resume();h.poll();
  assert.ok(!h.read()[0].attack);assert.equal(h.paused,1);
});

test('swapping Pause with D-pad Up cannot navigate the pause menu or move on resume',()=>{
  const h=harness(),p=pad(0);
  h.pads=[p];h.poll();h.rebind(0,'pause',0,12);h.begin();
  p.buttons[12].pressed=true;h.poll();h.poll();
  assert.equal(h.paused,1);assert.deepEqual(h.menu,[]);
  p.buttons[12].pressed=false;h.poll();
  p.buttons[9].pressed=true;h.poll();assert.deepEqual(h.menu,['ok']);
  h.resume();h.poll();assert.equal(h.read()[0].y,0);
  p.buttons[9].pressed=false;h.poll();
  p.buttons[9].pressed=true;h.poll();assert.equal(h.read()[0].y,-1);
  assert.equal(h.paused,1);
});

test('direction swaps affect D-pad and face buttons in gameplay but preserve stick and menu controls',()=>{
  const h=harness(),p=pad(0);
  h.pads=[p];h.poll();h.rebind(0,'left',0,0);h.rebind(0,'up',0,13);
  for(const button of [0,14,12,13]){
    p.buttons[button].pressed=true;h.poll();p.buttons[button].pressed=false;h.poll();
  }
  assert.deepEqual(h.picks,[[0,'ok'],[0,'left'],[0,'up'],[0,'down']]);
  h.begin();p.buttons[0].pressed=p.buttons[13].pressed=true;h.poll();
  const [a]=h.read();assert.ok(a.x===-1&&a.y===-1&&!a.jump);
  p.buttons[0].pressed=p.buttons[13].pressed=false;
  p.buttons[14].pressed=p.buttons[12].pressed=true;h.poll();
  const [b]=h.read();assert.ok(!b.x&&b.y===1&&b.jump);
  p.buttons[14].pressed=p.buttons[12].pressed=false;p.axes=[.86,-.8];h.poll();
  const [c]=h.read();assert.ok(c.x===1&&c.y===-1&&!c.jump);
});

test('a remapped direction or pause can be the first button used to join an Auto match',()=>{
  for(const action of ['right','pause']){
    const h=harness([{}]),p=pad(2,'Arcade');
    h.pads=[pad(0),null,p];h.poll();h.rebind(2,action,0,10);
    h.begin();p.buttons[10].pressed=true;h.poll();
    assert.deepEqual(h.seats(),[2,null,null,null]);
    if(action==='pause')assert.equal(h.paused,1);
    else assert.equal(h.read()[0].x,1);
  }
});

test('testing an extra button shows the raw press and suppresses a held remap until release',()=>{
  const h=harness(),p=pad(1,'Extended pad');
  p.buttons.push({pressed:false});h.pads=[null,p];h.poll();h.assign(1,0);h.begin();
  p.buttons[9].pressed=true;h.poll();assert.equal(h.paused,1);
  p.buttons[9].pressed=false;h.testing(true);h.poll();
  p.buttons[17].pressed=true;h.poll();h.rebind(1,'special',0,17);h.poll();
  const [raw]=h.devices();
  assert.equal(raw.buttons[17],1);assert.equal(raw.buttons[1],0);
  h.testing(false);h.resume();h.poll();
  assert.ok(!h.read()[0].special);assert.equal(h.paused,1);
  p.buttons[17].pressed=false;h.poll();p.buttons[17].pressed=true;h.poll();
  assert.ok(h.read()[0].special);
});

test('bindings persist by controller ID and index, and reset removes only that controller’s layout',()=>{
  const storage=memoryStorage();
  function load(){
    const h=harness(undefined,storage);
    h.pads=[pad(0,'Twin'),pad(1,'Twin')];h.poll();return h;
  }
  const first=load();
  first.rebind(0,'special',0,10);first.rebind(1,'attack',0,11);
  assert.ok(storage.getItem('vaista.bindings.v1'));
  const second=load();
  assert.deepEqual(structuredClone(second.layout(0)),{...defaultLayout,special:[10]});
  assert.deepEqual(structuredClone(second.layout(1)),{...defaultLayout,attack:[11]});
  second.resetLayout(0);
  const third=load();
  assert.deepEqual(structuredClone(third.layout(0)),defaultLayout);
  assert.deepEqual(structuredClone(third.layout(1)),{...defaultLayout,attack:[11]});
  third.pads=[null,pad(1,'Other'),pad(2,'Twin')];third.poll();
  for(const index of [1,2])assert.deepEqual(structuredClone(third.layout(index)),defaultLayout);
});

test('rebinding and restoring defaults still work when storage is corrupt or unavailable',()=>{
  const blocked=()=>{throw new Error('Storage disabled')};
  for(const storage of [{getItem:blocked,setItem:blocked,removeItem:blocked},{getItem:()=>'{broken'}]){
    const h=harness(undefined,storage),p=pad(0);
    h.pads=[p];h.poll();h.rebind(0,'attack',0,10);h.begin();
    p.buttons[10].pressed=true;h.poll();assert.ok(h.read()[0].attack);
    p.buttons[10].pressed=false;h.poll();h.resetLayout(0);
    assert.deepEqual(structuredClone(h.layout(0)),defaultLayout);
    p.buttons[2].pressed=true;h.poll();assert.ok(h.read()[0].attack);
  }
});
