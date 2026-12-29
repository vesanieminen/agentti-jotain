'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
require('../stages.js');
require('../climb.js');
require('../engine.js');

const source=fs.readFileSync(require.resolve('../solo.js'),'utf8');
function reload(storage){
  const localStorage={
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value)
  };
  return vm.runInNewContext(source+'\nSoloRun',{Arena,localStorage});
}
function start(Solo,stage='pasila',kind='artio',show=true){
  const g=new Arena({mode:3,stage,seed:Solo.best(stage)?.seed??42,players:[{kind}]});
  g.run=new Solo(g,show);
  return g;
}
function step(g,buttons={}){
  g.step([buttons]);
  g.run.track(g,buttons);
}
function play(g,input=()=>({})){
  for(let i=0;!g.done&&i<7200;i++)step(g,input(i));
  assert.ok(g.done);
}
const hop=t=>({jump:t===12});
const pose=p=>[p.x,p.y,p.dir,p.vx,p.vy,p.action,p.frame,p.ground,p.bestHeight,p.stocks];

test('solo has one human, no timer or opponent, and ends only at the lava',()=>{
  const Solo=reload(new Map()),g=start(Solo);
  assert.equal(g.players.length,1);
  assert.ok(g.solo && !g.players[0].cpu && !g.run.ghost);
  for(let i=0;i<200;i++)step(g);
  assert.ok(!g.done && g.lavaY>0 && !g.time);
  play(g);
  assert.ok(g.done && !g.players[0].stocks && g.players[0].fellAt===g.tick);
  assert.ok(!g.newRecord && !Solo.best('pasila'));
});

test('best inputs survive reload and exactly reproduce all four fighters on their routes',()=>{
  const store=new Map();
  for(const [i,stage] of Stages.entries()){
    const kind=['artio','agent','kipina','karhu'][i];
    const g=start(reload(store),stage.id,kind);
    const route=JSON.stringify(g.stage.decks),frames=[];
    const input=t=>({x:t<9?-1:t<17?1:0,y:t===54?-1:0,jump:t===4||t===22,
      attack:t===98,special:t===54,dodge:t===142});
    for(let i=0;!g.done&&i<3000;i++){
      step(g,input(i));frames.push(pose(g.players[0]));
    }
    assert.ok(g.newRecord && g.players[0].bestHeight>200);
    const next=start(reload(store),stage.id,kind);
    assert.equal(JSON.stringify(next.stage.decks),route);
    assert.equal(next.run.previous.kind,kind);
    assert.notEqual(next.run.replay.stage.decks,next.stage.decks);
    for(const [i,frame] of frames.entries()){
      step(next,input(i));
      assert.deepEqual(pose(next.run.ghost),frame);
    }
    assert.ok(next.done && !next.newRecord && !next.run.beatenAt);
  }
  assert.equal(store.size,4);
});

test('a racing ghost never moves live lava, consumes a spring or ends the attempt',()=>{
  const Solo=reload(new Map());
  play(start(Solo),hop);
  const a=start(Solo,'pasila','kipina'),b=start(Solo,'pasila','kipina',false);
  assert.ok(!b.run.ghost && a.run.ghost.kind==='artio');
  let spring=false;
  for(let i=0;i<5000&&!a.done;i++){
    const input=a.course.brain(a,a.players[0]);
    step(a,input);step(b,input);
    assert.deepEqual(pose(a.players[0]),pose(b.players[0]));
    assert.equal(a.lavaY,b.lavaY);
    assert.equal(a.done,b.done);
    if(a.events.some(e=>e.type==='spring'))spring=true;
  }
  assert.ok(spring && a.done && a.run.beatenAt && a.newRecord);
  assert.ok(a.tick>a.run.replay.tick && a.run.replay.done);
  assert.equal(Solo.best('pasila').kind,'kipina');
});

test('weaker or abandoned attempts leave the ghost alone, hidden runs can beat it',()=>{
  const store=new Map(),Solo=reload(store);
  play(start(Solo),hop);
  const old=Solo.best('pasila');
  const short=start(Solo);
  play(short);
  const abandoned=start(Solo);
  for(let i=0;i<60;i++)step(abandoned,{jump:i===2||i===20});
  assert.ok(abandoned.run.beatenAt && !abandoned.done);
  assert.equal(Solo.best('pasila'),old);
  const hidden=start(Solo,'pasila','karhu',false);
  play(hidden,i=>({jump:i===1||i===20}));
  assert.ok(!hidden.run.ghost && hidden.newRecord);
  assert.equal(reload(store).best('pasila').kind,'karhu');
  assert.equal(Solo.best('linna'),undefined);
});

test('unreadable saves and blocked storage fall back to a playable in-memory ghost',()=>{
  for(const store of [new Map([['vaista.solo.v1.pasila','bad data']]),null]){
    const Solo=reload(store),g=start(Solo);
    assert.equal(g.run.previous,undefined);
    play(g,hop);
    assert.equal(Boolean(g.run.sessionOnly),!store);
    assert.equal(start(Solo).run.ghost.kind,'artio');
  }
});

test('a rival overrides the hidden personal ghost without taking over the local record',()=>{
  const Solo=reload(new Map()),friend=reload(new Map());
  const old=start(Solo);
  play(old,i=>({jump:i===3||i===20}));
  const personal=Solo.best('pasila');
  const source=new Arena({mode:3,stage:'pasila',seed:123,players:[{kind:'agent'}]});
  source.run=new friend(source);
  play(source,hop);
  const target={...friend.best('pasila'),name:'Meri',stage:'pasila'};
  const race=()=>{
    const g=new Arena({mode:3,stage:target.stage,seed:target.seed,players:[{kind:'kipina'}]});
    g.run=new Solo(g,false,target);
    assert.equal(g.run.previous,target);
    assert.equal(g.run.ghost.kind,target.kind);
    assert.equal(g.run.replay.seed,g.seed);
    assert.notEqual(g.seed,personal.seed);
    return g;
  };
  const lost=race();
  play(lost);
  assert.equal(lost.run.beatenAt,0);
  assert.equal(Solo.best('pasila'),personal);
  const won=race();
  play(won,()=>won.course.brain(won,won.players[0]));
  assert.ok(won.run.beatenAt&&won.newRecord);
  assert.equal(Solo.best('pasila').kind,'kipina');
  assert.equal(Solo.best('pasila').seed,target.seed);
  assert.equal(won.run.ghost.bestHeight,target.peak);
  assert.equal(friend.best('pasila').kind,'agent');
});
