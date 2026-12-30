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
  const state={pads:[],paused:0,menu:[]};
  const window={addEventListener:(name,fn)=>listeners[name]=fn};
  const document={querySelector:q=>ui[q]},navigator={getGamepads:()=>state.pads};
  vm.runInNewContext(source,{window,document,navigator,SFX:{unlock(){}}});
  const c=window.Controls,n=players.filter(p=>!p.cpu).length;
  const activate=(active,fresh=false)=>c.activate(active,true,n,c.padStart(n,choice),fresh);
  c.setup(()=>{state.paused++;activate(false)},key=>state.menu.push(key));
  return Object.assign(state,{
    poll:c.poll,read:()=>c.read(players),begin:()=>activate(true,true),resume:()=>activate(true),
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
  a.buttons[2].pressed=b.buttons[1].pressed=c.buttons[6].pressed=true;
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
  h.pads=[a,null,b,c];h.poll();h.begin();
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
