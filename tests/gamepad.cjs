'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../input.js'),'utf8');

function pad(index){
  return {index,axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
}
function harness(players=[{},{}],choice=0){
  const listeners={},ui={'#stick':{lastElementChild:{style:{}}},'#buttons':{},'#touch':{querySelectorAll:()=>[]}};
  const state={pads:[],paused:0,menu:[],picks:[]};
  const window={addEventListener:(name,fn)=>listeners[name]=fn};
  const document={querySelector:q=>ui[q]},navigator={getGamepads:()=>state.pads};
  vm.runInNewContext(source,{window,document,navigator,SFX:{unlock(){}}});
  const c=window.Controls,n=players.filter(p=>!p.cpu).length;
  const activate=(active,fresh=false)=>c.activate(active,true,n,c.padStart(n,choice),fresh);
  c.setup(()=>{state.paused++;activate(false)},key=>state.menu.push(key),
    commands=>{for(const cmd of commands)state.picks.push([cmd.port,cmd.key])});
  return Object.assign(state,{
    poll:c.poll,read:()=>c.read(players),begin:()=>activate(true,true),resume:()=>activate(true),
    navigator,unavailable:c.unavailable,
    disconnect:gamepad=>listeners.gamepaddisconnected({gamepad}),
    key:code=>listeners.keydown({code,preventDefault(){}}),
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
  const h=harness([{},{cpu:true},{},{}],2),a=pad(0),b=pad(1),c=pad(3);
  h.pads=[a,b,null,c];h.poll();h.begin();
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
