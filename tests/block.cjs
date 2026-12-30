'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../solo.js');

const hold={block:true};
const duel=(kind='artio',enemy='agent',options={})=>new Arena({
  seed:1,players:[{kind},{kind:enemy}],...options
});
function play(g,n,inputs=[]){
  const events=[];
  for(let i=0;i<n&&!g.done;i++){
    g.step(inputs);
    events.push(...g.events);
  }
  return events;
}

test('all fighters can brace on the first frame, stop movement and absorb melee hits behind them',()=>{
  for(const kind of ['artio','agent','kipina','karhu','roni','toni']){
    const g=duel(kind,'artio'),[p,q]=g.players;
    Object.assign(p,{x:0,dir:-1,vx:7});
    q.x=60;
    const events=play(g,14,[{...hold,x:1,attack:true,special:true},{attack:true}]);
    assert.equal(p.action,'block',kind);
    assert.ok(!p.damage&&!p.stun&&!p.vx&&!p.x&&p.guardHP<74);
    assert.deepEqual(events.filter(e=>e.id===0).map(e=>e.type),['guardUp','guardHit']);
    const impact=events.find(e=>e.type==='guardHit');
    assert.ok(impact.side===1&&impact.attacker===q.id);
    g.step();
    assert.equal(p.action,'idle');
    g.step([{attack:true}]);
    assert.notEqual(p.action,'idle');
  }
});

test('hold on a platform, then jump or dodge directly out of block, with no midair shield',()=>{
  const g=duel(),[p]=g.players;
  Object.assign(p,{x:300,y:-128});
  play(g,14,[{...hold,y:1}]);
  assert.ok(p.ground&&p.y===-128&&p.action==='block');
  g.step([{...hold,jump:true}]);
  assert.ok(!p.ground&&p.action==='jump'&&p.airJump);
  play(g,12,[hold]);
  assert.notEqual(p.action,'block');
  play(g,44,[hold]);
  assert.ok(p.ground&&p.action==='block');
  g.step([{...hold,dodge:true,x:-1}]);
  assert.ok(p.action==='dodge'&&p.invuln&&p.vx<0);
});

test('blocking never cancels attack startup or a launch, but can be held through recovery',()=>{
  const g=duel(),[p]=g.players;
  g.step([{attack:true}]);
  play(g,9,[hold]);
  assert.equal(p.action,'slash');
  play(g,16,[hold]);
  assert.equal(p.action,'block');
  const hit=duel('toni','artio'),[q,r]=hit.players;
  r.x=q.x+36;
  play(hit,7,[{},{attack:true}]);
  play(hit,9,[hold]);
  assert.ok(q.stun&&q.action==='hurt'&&q.guardHP===100);
});

test('holding spends guard energy, releasing recharges after a delay and hitstop freezes the meter',()=>{
  const g=duel(),[p]=g.players;
  play(g,60,[hold]);
  assert.equal(p.guardHP,70);
  g.freeze=7;
  play(g,7,[hold]);
  assert.equal(p.guardHP,70);
  play(g,23);
  assert.equal(p.guardHP,70);
  g.step();
  assert.equal(p.guardHP,70.5);
  play(g,100);
  assert.equal(p.guardHP,100);
});

test('sustained blocking breaks the shield and leaves the fighter stunned but vulnerable for 72 frames',()=>{
  const g=duel(),[p]=g.players;
  play(g,199,[hold]);
  assert.equal(p.guardHP,.5);
  g.step([hold]);
  assert.ok(!p.guardHP&&p.guardBreak===72&&p.stun===72&&!p.invuln);
  assert.equal(g.events.filter(e=>e.type==='guardBreak').length,1);
  const start=p.x;
  play(g,g.freeze+71,[{x:1,block:true,jump:true,attack:true,dodge:true}]);
  assert.ok(p.guardBreak===1&&p.stun===1&&p.action==='hurt'&&p.x===start&&p.ground);
  g.step();
  assert.ok(!p.guardBreak&&!p.stun&&p.guardHP>=40&&p.guardHP<41&&p.action==='idle');
});

test('a break from two simultaneous hits absorbs both, then the next hit interrupts the stun',()=>{
  const g=duel('roni','artio',{players:[{kind:'roni'},{kind:'artio'},{kind:'artio'}]});
  const [p,q,r]=g.players;
  Object.assign(p,{x:0,y:0,guardHP:25});
  Object.assign(q,{x:72,y:0,dir:-1});
  Object.assign(r,{x:-72,y:0,dir:1});
  const events=play(g,6,[hold,{attack:true},{attack:true}]);
  assert.equal(events.filter(e=>e.type==='guardHit').length,2);
  assert.equal(events.filter(e=>e.type==='guardBreak').length,1);
  assert.ok(!p.damage&&p.guardBreak&&p.guardHP===0);
  play(g,34,[hold,{attack:true}]);
  assert.ok(p.damage>0&&!p.guardBreak&&p.guardHP>=40&&p.action==='hurt');
});

test('held guard catches both bullets and saves the consumable Shield for unguarded hits',()=>{
  const g=duel(),[p,q]=g.players;
  g.collect(p,'shield');
  g.collect(q,'frost');
  const hits=play(g,34,[hold,{attack:true}]);
  assert.equal(hits.filter(e=>e.type==='guardHit').length,2);
  assert.ok(!p.damage&&!p.chill&&p.power.charges===3&&!g.shots.length);
  const second=play(g,39,[{},{attack:true}]);
  assert.equal(second.filter(e=>e.type==='block').length,2);
  assert.ok(!p.damage&&p.power.charges===1);
});

test('a guarded fighter cannot fire a Super, but an enemy Super still takes a life through block',()=>{
  const g=duel(),[p,q]=g.players;
  g.collect(p,'super');
  g.step([{...hold,special:true},hold]);
  assert.ok(!g.cinema&&p.power.kind==='super'&&q.action==='block');
  g.step([hold,hold]);
  g.step([{special:true},hold]);
  assert.ok(g.cinema?.target===q);
  play(g,g.cinema.duration);
  assert.ok(q.stocks===2&&q.respawn&&p.kos===1);
  play(g,88);
  assert.ok(q.guardHP===100&&!q.guardBreak&&!q.guardFlash);
});

test('block absorbs hammers and lightning, and suspends the holder’s automatic rockets',()=>{
  const g=duel('toni','kipina'),[p,q]=g.players;
  q.x=p.x+100;
  g.collect(q,'hammer');
  g.collect(p,'rocket');
  play(g,13,[hold,{attack:true}]);
  assert.ok(p.guardHP<52&&!p.damage&&!p.stun);
  g.collect(q,'storm');
  const events=play(g,32,[hold]);
  assert.ok(events.some(e=>e.type==='thunder'));
  assert.ok(!events.some(e=>e.type==='rocket'));
  assert.ok(p.guardHP<32&&!p.damage&&!p.stun);
  g.step();
  assert.ok(g.events.some(e=>e.type==='rocket'));
});

test('overtime burns and Lava Versus eliminations both bypass block',()=>{
  const g=duel('karhu','agent',{seconds:0}),[p]=g.players;
  play(g,290);
  const e=play(g,11,[hold]);
  assert.ok(e.some(a=>a.type==='burn'&&a.id===0));
  assert.ok(p.damage===18&&p.action==='hurt');
  const race=duel('karhu','agent',{mode:3});
  race.players[1].y=-108;
  race.lavaY=.8;
  race.step([hold]);
  assert.equal(race.players[0].action,'block');
  race.step([hold]);
  assert.ok(!race.players[0].stocks&&race.done&&race.winner===1);
});

test('the solo and weekly ghost input format ignores block without changing movement or attacks',()=>{
  const options={mode:3,seed:10,players:[{kind:'toni'}]};
  const live=new Arena(options),ghost=new Arena(options),recorder=new SoloRun(live,false);
  for(let i=0;i<140;i++){
    const input={block:true,x:i<10?1:0,attack:i===0,jump:i===32,special:i===80};
    live.step([input]);
    recorder.track(live,input);
    ghost.step([SoloRun.unpack(recorder.tape.charCodeAt(i))]);
    assert.deepEqual(live.players,ghost.players);
  }
});

test('bots can guard against approaching shots while dodge is cooling down',()=>{
  const g=duel('agent','agent',{players:[{kind:'agent'},{kind:'agent',cpu:true}],difficulty:2});
  const [p,q]=g.players;
  g.tick=120;
  q.evade=8;
  g.shots.push({owner:p.id,x:q.x-70,y:q.y-38,vx:15,vy:0,dir:1,life:27});
  const events=play(g,32);
  assert.ok(events.some(e=>e.type==='guardHit'&&e.id===q.id));
  assert.ok(!q.damage&&q.action!=='block');
});
