// Run with node --test tests/engine.cjs. No browser or dependencies required.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../engine.js');

function duel(options={}) {
  return new Arena({players:[{kind:'artio'},{kind:'agent'}],seed:42,...options});
}
function simulate(game,n,inputs=()=>[]) {
  const events=[];
  for(let i=0;i<n&&!game.done;i++) {
    game.step(inputs(i));
    for (const e of game.events) events.push({...e,frame:game.tick});
  }
  return events;
}
const count=(events,type)=>events.filter(e=>e.type===type).length;

test('tap, full hop, buffered double jump, no extra jumps',()=>{
  const tap=duel(), held=duel();
  simulate(tap,14,i=>[{jump:i===0}]);
  simulate(held,14,()=>[{jump:true}]);
  assert.ok(tap.players[0].y>-70 && held.players[0].y<-128);
  const p=held.players[0];
  held.freeze=3;
  const events=simulate(held,10,i=>[{jump:i===1||i===6}]);
  assert.equal(count(events,'jump'),1);
  assert.equal(p.airJump,false);
  simulate(held,65);
  assert.equal(p.ground,true);
  assert.equal(p.airJump,true);
});

test('grace jump and drop-through platforms',()=>{
  const game=duel(), [p,q]=game.players;
  p.x=-405; q.x=300; q.y=-128;
  simulate(game,4,()=>[{x:-1},{y:1}]);
  assert.ok(!p.ground && !q.ground);
  game.step([{jump:true}]);
  assert.ok(p.vy<0 && p.airJump);
  simulate(game,20);
  assert.ok(q.ground && q.y===0);
});

test('burst fires in pairs, cooldown applies, slash reflects both bullets',()=>{
  const burst=duel();
  burst.players[0].x=-390;
  burst.players[1].x=390;
  const shots=simulate(burst,47,()=>[{}, {attack:true}]).filter(e=>e.type==='shoot');
  assert.deepEqual(shots.map(e=>e.frame),[3,10,38,45]);
  const game=duel();
  const events=simulate(game,60,i=>[{attack:i===6},{attack:i===0}]);
  assert.equal(count(events,'parry'),2);
  assert.equal(game.players[0].damage,0);
  assert.equal(game.players[1].damage,20);
});

test('perfect dodge and independent trade resolution',()=>{
  const dodge=duel();
  dodge.players[0].x=80;
  const ev=simulate(dodge,20,i=>[{attack:i===0},{dodge:i===4}]);
  assert.equal(count(ev,'perfect'),1);
  assert.equal(dodge.players[1].damage,0);
  const trade=duel({players:[{kind:'artio'},{kind:'artio'}]});
  trade.players[0].x=-47; trade.players[1].x=47;
  simulate(trade,8,()=>[{attack:true},{attack:true}]);
  assert.deepEqual(trade.players.map(p=>p.damage),[13,13]);
});

test('both upward specials can recover from below the bridge',()=>{
  const game=duel();
  for(const p of game.players) {
    p.x=p.dir*-476; p.y=118; p.ground=false; p.airJump=false;
  }
  game.step([{special:true,y:-1},{special:true,y:-1}]);
  assert.deepEqual(game.players[0].hook,{x:-400,y:0});
  assert.equal(game.players[1].action,'boost');
  simulate(game,42,()=>[{x:1},{x:-1}]);
  for(const p of game.players) assert.ok(p.ground && p.recovery && p.airJump);
});

test('only knockback can send a player through the top blast zone',()=>{
  const game=duel();
  const [p,q]=game.players;
  Object.assign(p,{x:-300,y:-128});
  Object.assign(q,{x:300,y:-128});
  const events=simulate(game,105,i=>[0,1].map(()=>({
    jump:i!==21,special:i===42,y:i===42?-1:0
  })));
  assert.equal(count(events,'ko'),0);
  assert.equal(count(events,'jump'),4);
  Object.assign(q,{y:-478,ground:false,action:'hurt',stun:15,vy:-19});
  game.step();
  assert.equal(q.stocks,2);
});

test('the Pasila sign turns and can return shots to their owner',()=>{
  const flip=duel();
  Object.assign(flip.players[0],{x:-360,y:-128});
  simulate(flip,9,()=>[{attack:true}]);
  assert.equal(flip.signDir,-1);
  const game=duel();
  Object.assign(game.players[1],{x:-230,y:-128});
  const events=simulate(game,20,i=>[{}, {attack:i===0}]);
  assert.ok(count(events,'sign') && game.players[1].damage>0);
  assert.equal(game.players[1].dealt,0);
});

test('friendly fire disabled, unique spawns and optional per-fighter stock counts',()=>{
  const game=duel({players:Array.from({length:6},(_,id)=>({
    kind:'artio',team:id<4?0:1,stocks:id<4?3:6
  }))});
  assert.equal(new Set(game.players.map(p=>[p.x,p.y].join(','))).size,6);
  assert.equal(game.players[5].stocks,6);
  game.players[1].x=game.players[0].x+53; game.players[1].y=0;
  simulate(game,10,()=>[{attack:true}]);
  assert.equal(game.players[1].damage,0);
});

test('KO, respawn protection and simultaneous elimination',()=>{
  const game=duel({stocks:2});
  const [p,q]=game.players;
  Object.assign(p,{x:-650,lastHit:1,lastFrame:0});
  game.step();
  assert.ok(q.kos===1 && p.respawn>0 && p.stocks===1);
  simulate(game,90);
  assert.ok(p.invuln>0 && !p.respawn);
  const tie=duel({stocks:1});
  tie.players.forEach(p=>p.y=326);
  tie.step();
  assert.ok(tie.done && tie.winner===-1);
});

test('time expires once, preserving stocks and damage until the lava arrives',()=>{
  const game=duel({seconds:1}), [p,q]=game.players;
  Object.assign(p,{x:300,y:-128,stocks:1,damage:87});
  simulate(game,59);
  assert.equal(game.time,1);
  assert.equal(game.lavaY,Infinity);
  game.step();
  assert.equal(count(game.events,'overtime'),1);
  assert.equal(game.overtime,1);
  assert.equal(game.time,0);
  assert.ok(!game.done && p.damage===87 && p.stocks===1);
  const warning=simulate(game,299);
  assert.equal(count(warning,'overtime')+count(warning,'burn'),0);
  assert.ok(game.lavaY>0);
  game.step();
  assert.equal(game.lavaY,0);
  assert.equal(count(game.events,'burn'),1);
  assert.ok(p.ground && p.damage===87);
  assert.ok(!q.ground && q.damage===18 && q.vy<0);
  const first=q.vy;
  const next=simulate(game,75).find(e=>e.type==='burn');
  assert.ok(next.vy<first && next.y<0);
  assert.equal(game.time,0);
});

test('the fighter who gets to high ground wins an otherwise equal duel',()=>{
  const game=duel({stocks:1,seconds:0});
  Object.assign(game.players[1],{x:300,y:-128});
  const events=simulate(game,1200);
  assert.ok(game.done && game.winner===1);
  assert.equal(count(events,'ko'),1);
  assert.equal(events.find(e=>e.type==='ko').id,0);
  assert.equal(game.players[1].damage,0);
});

test('six fighters spawn on distinct platforms or floor positions in each arena',()=>{
  const players=Array.from({length:6},(_,id)=>({kind:'artio',team:Number(id>=4)}));
  for (const stage of Stages) {
    const game=duel({stage:stage.id,players});
    assert.equal(game.stage,stage);
    game.step();
    assert.equal(new Set(game.players.map(p=>[p.x,p.y].join(','))).size,6);
    assert.ok(game.players.every(p=>p.ground));
    const {x,y}=stage.sign;
    Object.assign(game.players[0],{x:x-60,y:y+41,dir:1});
    simulate(game,9,()=>[{attack:true}]);
    assert.equal(game.signDir,-1);
  }
});

test('travel beyond the original arena and recover from both new ledges',()=>{
  for (const stage of Stages.filter(s=>s.id!=='pasila')) {
    const game=duel({stage:stage.id});
    simulate(game,75,()=>[{x:-1},{x:1}]);
    const [p,q]=game.players, main=stage.decks[0];
    assert.ok(p.ground && q.ground && p.x<Arena.bounds.left && q.x>Arena.bounds.right);
    for (const f of [p,q]) {
      Object.assign(f,{x:f===p?main.l-76:main.r+76,y:118,ground:false,airJump:false});
    }
    game.step([{x:1,special:true,y:-1},{x:-1,special:true,y:-1}]);
    assert.deepEqual(p.hook,{x:main.l,y:0});
    simulate(game,42,()=>[{x:1},{x:-1}]);
    assert.ok(p.ground && q.ground && p.recovery && q.recovery);
  }
});

test('dropping through the fortress tower lands on the lower rampart',()=>{
  const game=duel({stage:'linna'}), p=game.players[0];
  const [upper,lower]=game.stage.decks.filter(d=>d.l<720 && d.r>720).sort((a,b)=>a.y-b.y);
  Object.assign(p,{x:720,y:upper.y});
  game.step([{y:1}]);
  assert.ok(!p.ground);
  simulate(game,40);
  assert.ok(p.ground && p.y===lower.y && p.y<0);
});

test('both CPU fighters can chase an opponent camping on any upper platform',()=>{
  for (const stage of Stages) for (const deck of stage.decks.slice(1)) {
    for (const kind of ['artio','agent']) {
      const game=duel({stage:stage.id,players:[{kind:'agent'},{kind,cpu:true}]});
      const [camper,bot]=game.players;
      Object.assign(camper,{x:(deck.l+deck.r)/2,y:deck.y});
      bot.x=-Math.sign(camper.x||-1)*(stage.decks[0].r-80);
      for (let i=0;i<1200 && !camper.damage;i++) game.step();
      assert.ok(camper.damage>0,stage.id+' '+kind+' chasing '+JSON.stringify(deck));
    }
  }
});

test('CPU fighters leave the floor for a safe landing before lava reaches it',()=>{
  for (const stage of Stages) for (const kind of ['artio','agent']) {
    const game=duel({stage:stage.id,seconds:0,players:[{kind:'agent'},{kind,cpu:true}]});
    const [main,,side]=stage.decks;
    game.tick=game.overtime=235;
    game.players[0].x=main.l+90;
    game.players[1].x=(side.l+side.r)/2;
    const events=simulate(game,75).filter(e=>e.id===1);
    assert.ok(events.some(e=>e.type==='land' && e.y===side.y));
    assert.equal(count(events,'burn'),0);
    assert.ok(game.lavaY<0);
  }
});

test('lava leaves dry respawn room but ends even high-stock idle co-op matches',()=>{
  const players=Array.from({length:6},(_,id)=>({
    kind:'agent',team:Number(id>=4),stocks:id<4?5:10
  }));
  for (const stage of Stages) {
    const game=duel({stage:stage.id,seconds:0,players});
    let respawns=0;
    for (let i=0;i<4500 && !game.done;i++) {
      const last=game.lavaY;
      game.step();
      assert.ok(game.lavaY<=last);
      for (const event of game.events) if (event.type==='respawn') {
        assert.ok(event.y<game.lavaY && event.y>stage.bounds.top);
        respawns++;
      }
    }
    assert.ok(respawns>0 && game.done && game.winner===1);
  }
});

test('seeded bot matches replay identically, including six participants',()=>{
  for (const n of [2,3,4,5,6]) {
    const players=Array.from({length:n},(_,id)=>({
      cpu:true,kind:id%2?'agent':'artio',team:n>4?Number(id>=n-2):id
    }));
    const first=duel({players,stocks:1});
    const second=duel({players,stocks:1});
    const events=simulate(first,15000);
    assert.deepEqual(simulate(second,15000),events);
    assert.ok(first.done && count(events,'ko')>0);
    for(const p of first.players) assert.ok(Number.isFinite(p.x+p.y+p.vx+p.vy+p.damage));
  }
});
