'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../sound.js');

function race(n=2,options={}) {
  const players=Array.from({length:n},(_,i)=>({kind:i%2?'agent':'artio'}));
  return new Arena({players,mode:3,seed:42,...options});
}

test('Lava starts on a shared base and a one-frame tap clears the first row',()=>{
  for (const n of [2,3,4]) {
    const game=race(n,{stocks:5});
    assert.ok(game.lavaMode && game.lavaY>0 && game.lavaSpeed>0);
    assert.equal(new Set(game.players.map(p=>p.x)).size,n);
    assert.ok(game.players.every(p=>p.stocks===1 && p.ground && p.y===0 && Math.abs(p.x)<=320));
    for (let i=0;i<42;i++) game.step(game.players.map(p=>({jump:!i || p.id===1})));
    const [tap,held]=game.players;
    assert.ok(game.players.every(p=>p.ground && p.y===game.stage.decks[1].y));
    assert.ok(tap.bestHeight>130 && held.bestHeight>tap.bestHeight);
    assert.equal(game.overtime,0);
  }
});

test('each venue generates reproducible, traversable routes independent of CPU decisions',()=>{
  const routes=new Set();
  for (const stage of Stages) {
    const original=JSON.stringify(stage);
    const one=race(2,{stage:stage.id}), two=race(4,{stage:stage.id});
    assert.equal(one.stage.id,stage.id);
    assert.notEqual(one.stage.decks,two.stage.decks);
    for (let i=0;i<500;i++) two.random();
    one.course.extend(one.stage,-120000);
    two.course.extend(two.stage,-120000);
    assert.deepEqual(one.stage.decks,two.stage.decks);
    assert.equal(JSON.stringify(stage),original);
    const rows=new Map();
    for (const deck of one.stage.decks) {
      if (!rows.has(deck.y)) rows.set(deck.y,[]);
      rows.get(deck.y).push(deck);
    }
    assert.ok(rows.size>800);
    let lower, count=0, mustSteer=false;
    for (const row of rows.values()) {
      if (lower) {
        const height=lower[0].y-row[0].y;
        assert.ok(height>90 && height<145);
        for (const [i,d] of row.entries()) {
          assert.ok(d.l>=-380 && d.r<=380 && d.r-d.l>=120);
          if (i) assert.ok(row[i-1].r<d.l);
          if (d.spring) count++;
        }
        // Even from either end of a deck the next row is within reach.
        for (const d of lower) for (const x of [d.l,d.r]) {
          assert.ok(row.some(f=>x>=f.l-185 && x<=f.r+185));
        }
        if (lower.every(d=>row.every(f=>d.r+10<f.l || f.r+10<d.l))) mustSteer=true;
      }
      lower=row;
    }
    assert.ok(count>rows.size/8 && count<rows.size/2);
    assert.ok(mustSteer);
    routes.add(JSON.stringify(one.stage.decks.slice(0,24)));
  }
  assert.equal(routes.size,Stages.length);
});

test('a spring resets air options and carries the fighter past multiple rows',()=>{
  const game=race(), p=game.players[0];
  const pad=game.stage.decks.find(d=>d.spring);
  Object.assign(p,{x:(pad.l+pad.r)/2,y:pad.y-6,vy:6,ground:false,airJump:false,airDodge:false,recovery:false});
  game.step();
  assert.equal(game.events.filter(e=>e.type==='spring').length,1);
  assert.equal(pad.springTick,game.tick);
  assert.ok(p.y===pad.y && p.vy< -25 && p.airJump && p.airDodge && p.recovery);
  for (let i=0;i<33;i++) game.step([{jump:i===0}]);
  assert.ok(p.y<pad.y-400 && p.airJump);
});

test('course walls contain launches and a fighter can climb far above the old blast zone',()=>{
  const game=race(), [p,q]=game.players;
  Object.assign(p,{x:-379,y:-1900,vx:-20,vy:-12,ground:false});
  Object.assign(q,{x:379,y:-1900,vx:20,vy:-12,ground:false});
  game.step();
  assert.ok(p.x===-380 && q.x===380 && !game.done);
  assert.ok(p.bestHeight>1900 && q.bestHeight>1900);
  assert.ok(game.stage.decks.at(-1).y<p.y-900);
});

test('Lava keeps attacks but limits horizontal launches at high damage',()=>{
  const game=race(), [p,q]=game.players;
  Object.assign(p,{x:-40});
  Object.assign(q,{x:40,damage:280});
  for (let i=0;i<10;i++) game.step([{attack:i===0}]);
  assert.ok(q.damage>280 && q.stun && q.vx>0 && Math.hypot(q.vx,q.vy)<=11.01);
});

test('lava contact bypasses shields and the last survivor wins, regardless of earlier peaks',()=>{
  const game=race(3), [a,b,c]=game.players;
  Object.assign(c,{invuln:50,shield:50,bestHeight:1000,y:141,lastHit:b.id,lastFrame:0});
  game.step();
  assert.deepEqual(game.events.filter(e=>e.type==='melt').map(e=>e.id),[c.id]);
  assert.ok(!game.done && !c.stocks && !c.respawn && c.fellAt===1 && b.kos===1);
  a.y=game.lavaY+10;
  while (game.freeze) game.step();
  game.step();
  assert.ok(game.done && game.winner===b.id && b.stocks===1);
});

test('simultaneous falls use peak height among the last survivors, with an exact draw allowed',()=>{
  for (const tied of [true,false]) {
    const game=race(3), [a,b,c]=game.players;
    Object.assign(c,{bestHeight:5000,y:141});
    game.step();
    while (game.freeze) game.step();
    a.bestHeight=400; b.bestHeight=tied?400:410;
    a.y=b.y=game.lavaY;
    game.step();
    assert.ok(game.done && a.fellAt===b.fellAt);
    assert.equal(game.winner,tied?-1:b.id);
  }
});

test('lava and music accelerate together, catch a fast leader and keep the course bounded',()=>{
  const game=race();
  assert.equal(SFX.bpm(game.heat),120);
  let extra=false;
  // Simulate two equally fast climbers for thousands of frames.
  for (let i=0;i<6000 && !game.done;i++) {
    for (const p of game.players) { p.y=-5*i; p.vy=0; }
    const {naturalSpeed,heat,lavaY}=game;
    game.step();
    assert.ok(game.naturalSpeed>naturalSpeed && game.lavaY<lavaY);
    assert.ok(game.heat>=heat && game.heat<=1);
    if (heat<1) assert.ok(SFX.bpm(game.heat)>SFX.bpm(heat));
    assert.ok(game.stage.decks.length<70);
    if (game.lavaSpeed>game.naturalSpeed+1) extra=true;
  }
  assert.ok(game.done && extra && game.heat===1 && game.tick>3000);
  assert.equal(SFX.bpm(game.heat),174);
});

test('CPU races climb, finish and replay deterministically across difficulty levels',()=>{
  function play(n,difficulty) {
    const players=Array.from({length:n},(_,i)=>({kind:i%2?'agent':'artio',cpu:true}));
    const game=race(n,{players,stage:Stages[difficulty+1].id,difficulty});
    const events=[];
    for (let i=0;i<7200 && !game.done;i++) {
      game.step();
      for (const e of game.events) events.push([game.tick,e.id,e.type,e.x,e.y]);
    }
    assert.ok(game.done && game.tick>240);
    assert.ok(game.players.every(p=>p.bestHeight>300));
    assert.ok(events.some(e=>e[2]==='spring') && events.some(e=>e[2]==='melt'));
    return [game.winner,game.tick,events];
  }
  for (const d of [0,1,2]) assert.deepEqual(play(d+2,d),play(d+2,d));
});
