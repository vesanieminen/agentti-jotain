'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../solo.js');
require('../replay.js');

const duel=(options={})=>new Arena({seed:42,players:[{kind:'roni'},{kind:'toni'}],...options});
const gunner=()=>duel({players:[{kind:'roni'},{kind:'agent'}]});
function play(g,n,inputs=[]){
  const events=[];
  for(let i=0;i<n&&!g.done;i++){
    g.step(inputs);
    events.push(...g.events);
  }
  return events;
}

test('drops arrive every 15–30 seconds on dry platforms, usually with one super and never over two',()=>{
  const counts=[0,0,0],repeated=new Set(),delays=new Set();
  for(let seed=0;seed<512;seed++){
    const g=duel({seed,stage:Stages[seed%Stages.length].id});
    const tally={};
    let supers=0,previous='';
    // Sample the scheduler well beyond regulation without advancing lava
    // or letting players move during the wait between drops.
    for(let i=0;i<24;i++){
      const delay=g.nextDrop-g.clock;
      assert.ok(Number.isInteger(delay)&&delay>=15*60&&delay<=30*60);
      delays.add(delay);
      g.clock=g.nextDrop-1;
      g.step();
      const {kind,x,y}=g.drop;
      assert.ok(g.events.some(e=>e.type==='itemDrop'&&e.kind===kind));
      assert.ok(g.stage.decks.some(d=>d.y===y&&x>=d.l&&x<=d.r&&!d.spring));
      assert.notEqual(kind,previous);
      previous=kind;
      tally[kind]=(tally[kind]||0)+1;
      if(kind==='super'){
        assert.ok(tally[kind]<=2);
        if(g.clock<=120*60)supers++;
      }else if(tally[kind]>2)repeated.add(kind);
    }
    counts[supers]++;
  }
  assert.ok(delays.size>500);
  assert.ok(counts[0]>0 && counts[1]>256 && counts[2]>0 && counts[2]<52);
  assert.deepEqual(repeated,new Set(['hammer','boots','shield','heart','rocket','storm','frost','magnet','fury']));
});

test('the bot random stream cannot reroll an item or its arrival time',()=>{
  const a=duel(),b=duel();
  for(let i=0;i<10;i++){
    for(let j=0;j<=i;j++)b.random();
    assert.equal(a.nextDrop,b.nextDrop);
    a.clock=b.clock=a.nextDrop-1;
    a.step();b.step();
    assert.deepEqual(a.drop,b.drop);
  }
});

test('only the nearest eligible player collects after the reveal, abandoned items expire or melt',()=>{
  const g=duel(),[a,b]=g.players;
  a.x=-34;b.x=6;
  g.drop={kind:'hammer',x:0,y:0,age:0};
  play(g,14);
  assert.ok(g.drop&&!a.power&&!b.power);
  g.step();
  assert.ok(!g.drop&&!a.power&&b.power.kind==='hammer');
  assert.ok(g.events.some(e=>e.type==='collect'&&e.id===b.id&&e.kind==='hammer'));
  b.shield=10;
  g.drop={kind:'boots',x:0,y:0,age:14};
  g.step();
  assert.equal(a.power.kind,'boots');
  g.drop={kind:'heart',x:280,y:-128,age:780};
  g.step();
  assert.equal(g.drop,null);
  const race=duel({mode:3});
  race.nextDrop=1;
  race.step();
  const {x,y}=race.drop;
  assert.ok(y<race.lavaY && race.stage.decks.some(d=>d.y===y&&d.l<x&&x<d.r&&!d.spring));
  race.drop.y=race.lavaY+60;
  race.step();
  assert.equal(race.drop,null);
});

test('every timed pickup lasts its advertised duration and then releases its slot',()=>{
  for(const [kind,seconds] of Object.entries({
    hammer:12,boots:12,shield:9,rocket:10,storm:8,frost:10,magnet:12,fury:11
  })){
    const g=duel(),[p,q]=g.players;
    q.invuln=800;
    g.drop={kind,x:p.x,y:p.y,age:14};
    g.step();
    assert.equal(p.power.duration,seconds*60,kind);
    play(g,seconds*60-1);
    assert.equal(p.power.left,1,kind);
    g.step();
    assert.equal(p.power,null,kind);
  }
});

test('hammer replaces primary attacks, launches once per swing and restores normal controls',()=>{
  const g=duel(),[p,q]=g.players;
  q.x=p.x+105;
  g.collect(p,'hammer');
  g.step([{attack:true,y:1}]);
  assert.equal(p.action,'hammer');
  const events=play(g,42);
  assert.ok(events.some(e=>e.type==='hammerDown'));
  assert.deepEqual(events.filter(e=>e.type==='hit').map(e=>[e.kind,e.damage]),[['hammer',24]]);
  assert.ok(q.x>100);
  play(g,720-g.clock);
  g.step([{attack:true}]);
  assert.equal(p.action,'yoyo');
});

test('boots improve both horizontal movement and jump height',()=>{
  const fast=duel(),base=duel();
  fast.collect(fast.players[0],'boots');
  for(const g of [fast,base])play(g,16,[{x:1,jump:true}]);
  assert.ok(fast.players[0].x>base.players[0].x+15);
  assert.ok(fast.players[0].y<base.players[0].y-15);
});

test('shield blocks exactly three hits from incoming pistol bursts',()=>{
  const g=gunner(),p=g.players[0];
  g.collect(p,'shield');
  const events=play(g,68,[{},{attack:true}]);
  assert.deepEqual(events.filter(e=>e.id===0&&['block','hit'].includes(e.type)).map(e=>e.type),
    ['block','block','block','hit']);
  assert.ok(!p.power&&p.damage>0);
});

test('heart heals without going below zero, restores air options and preserves a charged super',()=>{
  const g=duel(),p=g.players[0];
  g.collect(p,'super');
  Object.assign(p,{damage:52,ground:false,y:-80,airJump:false,airDodge:false,recovery:false});
  g.drop={kind:'hammer',x:p.x,y:p.y,age:14};
  g.step();
  assert.equal(g.drop.kind,'hammer');
  g.drop.kind='heart';
  g.step();
  assert.ok(!g.drop&&p.damage===7&&p.airJump&&p.airDodge&&p.recovery&&p.invuln);
  assert.equal(p.power.kind,'super');
  g.collect(p,'heart');
  assert.equal(p.damage,0);
});

test('rockets home upwards onto a platform and lightning repeats within range',()=>{
  const g=duel(),[p,q]=g.players;
  p.x=0;q.x=300;q.y=-128;
  g.collect(p,'rocket');
  play(g,22);
  assert.ok(g.shots[0].rocket&&g.shots[0].vy<0);
  assert.ok(play(g,30).some(e=>e.type==='hit'&&e.id===q.id&&e.kind==='rocket'&&e.damage===12));
  const storm=duel(),[source,target]=storm.players;
  source.x=-320;target.x=320;
  storm.collect(source,'storm');
  play(storm,40);
  assert.equal(target.damage,0);
  target.x=-20;
  const events=play(storm,140);
  assert.equal(events.filter(e=>e.type==='thunder').length,2);
  assert.equal(target.damage,20);
});

test('magnet draws a grounded opponent closer and reflects incoming bullets',()=>{
  const g=duel(),[p,q]=g.players;
  p.x=0;q.x=160;
  g.collect(p,'magnet');
  play(g,20);
  assert.ok(q.x<150);
  const gun=gunner();
  gun.collect(gun.players[0],'magnet');
  gun.step([{}, {attack:true}]);
  const events=play(gun,60);
  assert.equal(events.filter(e=>e.type==='parry').length,2);
  assert.ok(!gun.players[0].damage&&gun.players[1].damage>0);
});

test('frost slows a struck player temporarily and fury raises the same attack’s damage',()=>{
  function strike(kind){
    const g=duel(),[p,q]=g.players;
    q.x=p.x+48;
    if(kind)g.collect(p,kind);
    g.step([{attack:true}]);
    play(g,30);
    return g;
  }
  const normal=strike(),ice=strike('frost'),fury=strike('fury');
  assert.equal(fury.players[1].damage,Math.ceil(normal.players[1].damage*1.5));
  const q=ice.players[1];
  assert.ok(q.chill>0);
  for(const g of [normal,ice])play(g,12,[{},{x:1}]);
  assert.ok(q.vx<normal.players[1].vx);
  play(ice,120);
  assert.equal(q.chill,0);
});

test('supers skip allies and protected opponents, pause combat and take exactly one stock at 0%',()=>{
  const g=duel({players:[
    {kind:'roni',team:0},{kind:'toni',team:0},{team:1},{team:1}
  ]});
  const [hero,ally,shielded,victim]=g.players;
  g.players.forEach((p,i)=>Object.assign(p,{x:[0,12,30,-190][i],y:0}));
  shielded.shield=shielded.invuln=40;
  g.collect(victim,'hammer');
  g.drop={kind:'super',x:0,y:0,age:14};
  g.step();
  assert.equal(hero.power.kind,'super');
  g.step([{special:true}]);
  assert.equal(hero.power,null);
  assert.ok(g.cinema.hero===hero&&g.cinema.target===victim&&hero.dir===-1);
  assert.ok(g.events.some(e=>e.type==='superStart'&&e.id===hero.id&&e.victim===victim.id));
  const tick=g.tick;
  const events=play(g,g.cinema.duration-1,[{x:1},{attack:true},{jump:true},{dodge:true}]);
  assert.deepEqual(events.map(e=>e.type),['superFire','superHit']);
  assert.ok(g.tick===tick&&hero.x===0&&ally.action==='idle'&&victim.stocks===3);
  g.step();
  assert.equal(g.cinema,null);
  assert.ok(g.events.some(e=>e.type==='ko'&&e.attacker===hero.id&&e.id===victim.id&&!e.last));
  assert.deepEqual(g.players.map(p=>p.stocks),[3,3,3,2]);
  assert.ok(hero.kos===1&&!g.done&&!victim.power&&victim.respawn>0);
  play(g,90);
  assert.ok(!victim.respawn&&victim.shield&&victim.invuln&&!victim.power);
});

test('directional specials and a lack of targets preserve the charge, stock loss clears it',()=>{
  const g=duel(),[hero,enemy]=g.players;
  g.collect(hero,'super');
  g.step([{special:true,y:-1}]);
  assert.ok(!g.cinema&&hero.action==='zip'&&hero.power.kind==='super');
  play(g,800);
  enemy.invuln=20;
  g.step([{special:true}]);
  assert.ok(!g.cinema&&hero.power.kind==='super');
  hero.x=g.stage.bounds.left-50;
  g.step();
  assert.ok(hero.stocks===2&&!hero.power);
});

test('a super finishes a last stock and awards the winner in a normal duel or Lava Versus',()=>{
  for(const mode of [0,3]){
    const g=duel({mode,stocks:1}),[victim,hero]=g.players;
    g.collect(hero,'super');
    g.step([{}, {special:true}]);
    assert.ok(g.cinema&&!g.done);
    const events=play(g,g.cinema.duration);
    assert.ok(events.some(e=>e.type==='ko'&&e.attacker===hero.id&&e.last));
    assert.ok(g.done&&g.winner===hero.team&&hero.kos===1);
    assert.ok(!victim.stocks&&!victim.respawn);
    if(mode===3)assert.equal(victim.fellAt,g.tick);
  }
});

test('a CPU seeks a nearby super and fires it without player input',()=>{
  const g=duel({difficulty:2,players:[{kind:'roni',cpu:true},{kind:'toni'}]});
  const [cpu,target]=g.players;
  g.drop={kind:'super',x:cpu.x+100,y:0,age:30};
  const events=play(g,270);
  assert.ok(events.some(e=>e.type==='collect'&&e.id===cpu.id&&e.kind==='super'));
  assert.ok(events.some(e=>e.type==='superStart'&&e.id===cpu.id&&e.victim===target.id));
  assert.equal(cpu.kos,1);
});

test('regulation ends at two minutes even through hitstop, slowdown and an active super',()=>{
  const g=duel({seconds:999});
  assert.equal(g.time,7200);
  assert.equal(duel().time,7200);
  g.freeze=120;
  g.slow=15;
  let last=0;
  for(let i=0;i<7139;i++){
    g.step();
    if(g.events.some(e=>e.type==='itemDrop')){
      assert.ok(g.clock-last>=900&&g.clock-last<=1800);
      last=g.clock;
    }
  }
  assert.ok(g.clock-last<1800);
  g.collect(g.players[0],'super');
  g.step([{special:true}]);
  play(g,59);
  assert.ok(g.cinema&&g.time===1&&g.overtime===0&&g.lavaY===Infinity);
  g.step();
  assert.ok(g.cinema&&g.clock===7200&&g.tick<7200&&!g.time&&g.overtime===1);
  assert.ok(g.events.some(e=>e.type==='overtime'));
  const y=g.lavaY;
  const tail=play(g,90);
  assert.ok(!g.cinema&&g.lavaY<y&&!tail.some(e=>e.type==='overtime'));
  assert.equal(g.players[1].stocks,2);
  const short=duel({seconds:1});
  short.freeze=70;
  play(short,60);
  assert.ok(short.overtime===1&&short.freeze===10);
});

test('both brothers can record, share and race a full-length solo ghost without item drops',()=>{
  for(const [kind,stage] of [['roni','maki'],['toni','satama']]){
    const options={players:[{kind}],mode:3,stage,seed:42,difficulty:2};
    const g=new Arena(options),rec=new SoloRun(g,false),p=g.players[0];
    const frames=[];
    for(let i=0;!g.done&&i<7200;i++){
      const buttons=g.course.brain(g,p);
      g.step([buttons]);
      rec.track(g,buttons);
      frames.push([p.x,p.y,p.action,p.frame]);
      assert.ok(!g.drop&&!p.power&&!g.events.some(e=>e.type==='itemDrop'));
    }
    assert.ok(g.done&&g.newRecord&&g.clock>1800&&g.dropIndex===0);
    const best=SoloRun.best(stage);
    assert.equal(best.kind,kind);
    const rival=Replay.verify(Replay.decode(Replay.encode(stage,best,'Veikko')));
    assert.deepEqual(rival,{...best,stage,name:'Veikko'});
    const race=new Arena(options),run=new SoloRun(race,false,rival);
    for(const [i,frame] of frames.entries()){
      const buttons=SoloRun.unpack(best.tape.charCodeAt(i));
      race.step([buttons]);
      run.track(race,buttons);
      const ghost=run.ghost;
      assert.deepEqual([ghost.x,ghost.y,ghost.action,ghost.frame],frame);
    }
    assert.ok(race.done&&run.replay.done&&!run.replay.dropIndex&&!run.beatenAt);
    assert.equal(run.ghost.bestHeight,best.peak);
  }
});
