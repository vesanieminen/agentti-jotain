'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');

const duel=(kind,opponent='agent')=>new Arena({seed:42,players:[{kind},{kind:opponent}]});
function play(g,n,input=()=>[]){
  const events=[];
  for(let i=0;i<n&&!g.done;i++){
    g.step(input(i));
    events.push(...g.events);
  }
  return events;
}

test('the brothers have twelve distinct attacks, cues and active hitboxes',()=>{
  const moves={
    roni:['orbit','yoyo','walk','zip','reel','trick'],
    toni:['shred','riff','slide','stage','chord','amp']
  };
  for(const [kind,kit] of Object.entries(moves))for(const [i,name] of kit.entries()){
    const g=duel(kind),[p,q]=g.players;
    p.x=0; q.x=40;
    g.step([{y:i%3-1,[i<3?'attack':'special']:true}]);
    assert.equal(p.action,name);
    assert.ok(g.events.some(e=>e.id===0&&e.type===name));
    const hits=play(g,42).filter(e=>e.type==='hit').map(e=>e.kind);
    assert.deepEqual(hits,name==='reel'?['tether','reel']:[name]);
  }
});

test('the yo-yo tip outranks the string and reeling pulls toward the uppercut in either direction',()=>{
  function throwAt(x){
    const g=duel('roni'),[p,q]=g.players;
    p.x=0;q.x=x;
    play(g,16,i=>[{attack:i===0}]);
    return q.damage;
  }
  assert.ok(throwAt(100)>throwAt(45));
  assert.equal(throwAt(145),0);
  for(const dir of [-1,1]){
    const g=duel('roni'),[p,q]=g.players;
    p.x=0;q.x=dir*151;
    play(g,8,i=>[{x:dir,special:i===0}]);
    assert.ok(q.vx*dir<0 && q.x===dir*151);
    const hits=play(g,18,()=>[{x:dir}]).filter(e=>e.type==='hit');
    assert.equal(hits.length,1);
    assert.equal(hits[0].kind,'reel');
    assert.ok(Math.abs(q.x-p.x)<72 && q.vy<0 && q.vx*dir>0);
  }
});

test('interrupting the tether prevents its second hit',()=>{
  const g=new Arena({seed:42,players:[{kind:'roni'},{kind:'toni'},{kind:'artio'}]});
  g.players.forEach((p,i)=>Object.assign(p,{x:[0,145,-72][i],dir:1,y:0}));
  const events=play(g,42,i=>[{special:i===0},{},{attack:i===4}]);
  assert.deepEqual(events.filter(e=>e.type==='hit').map(e=>e.kind),['tether','slash']);
});

test('a timed yo-yo loop returns the entire pistol burst or an incoming ice wave',()=>{
  for(const enemy of ['agent','karhu']){
    const g=duel('roni',enemy);
    const gun=enemy==='agent';
    const events=play(g,60,i=>[{y:1,special:i===(gun?6:15)},{[gun?'attack':'special']:i===0}]);
    assert.equal(events.filter(e=>e.type==='parry').length,gun?2:1);
    assert.ok(!g.players[0].damage && g.players[1].damage>0);
  }
});

test('the knee slide ducks pistol fire on the ground, while a low shot still connects',()=>{
  const g=duel('toni');
  play(g,54,i=>[{y:1,attack:i===8},{attack:i===0}]);
  assert.ok(!g.players[0].damage && g.players[0].x>-60 && !g.shots.length);
  const low=duel('toni');
  play(low,5,i=>[{y:1,attack:i===0}]);
  const p=low.players[0];
  low.shots.push({owner:1,x:p.x+24,y:-24,vx:-15,dir:-1,life:5});
  low.step();
  assert.ok(p.damage>0);
});

test('the guitar cone reaches distant targets later, and the slam hits both sides but skips allies',()=>{
  for(const slam of [false,true]){
    const g=new Arena({seed:42,players:['toni','roni','kipina','artio'].map((kind,i)=>({kind,team:i%3}))});
    g.players.forEach((p,i)=>Object.assign(p,{x:(slam?[0,86,-86,30]:[0,48,150,30])[i],y:0}));
    const [toni,near,far,ally]=g.players;
    play(g,12,i=>[{special:i===0,y:slam?1:0}]);
    assert.ok(near.damage>0&&near.vx>0);
    if(slam)assert.ok(far.damage>0&&far.vx<0);
    else assert.equal(far.damage,0);
    play(g,20);
    assert.ok(far.damage>0 && !ally.damage && toni.dealt===near.damage+far.damage);
  }
});

test('both rising specials reach the platform from below the ledge and respect the air limit',()=>{
  for(const kind of ['roni','toni']){
    const g=duel(kind),p=g.players[0];
    Object.assign(p,{x:-476,y:118,ground:false,airJump:false});
    play(g,45,i=>[{x:1,y:-1,special:i===0}]);
    assert.ok(p.ground && p.airJump && p.recovery);
    Object.assign(p,{x:0,y:-166,ground:false});
    const events=play(g,44,i=>[{y:-1,special:i%2===0}]);
    assert.equal(events.filter(e=>e.type==='zip'||e.type==='stage').length,1);
    assert.ok(!p.ground && !p.recovery);
  }
});

test('both brothers can pursue campers and climb in CPU Lava races across all arenas',()=>{
  for(const {id:stage,decks} of Stages)for(const kind of ['roni','toni']){
    const players=[{kind:'agent'},{kind,cpu:true}];
    for(const deck of decks.slice(1)){
      const g=new Arena({players,seed:42,stage});
      const [camper,bot]=g.players;
      Object.assign(camper,{x:(deck.l+deck.r)/2,y:deck.y});
      bot.x=-Math.sign(camper.x||-1)*(decks[0].r-80);
      for(let i=0;!camper.damage&&i<1200;i++)g.step();
      assert.ok(camper.damage>0,kind+' on '+stage+' at '+deck.y);
    }
    const race=new Arena({players,seed:42,stage,mode:3});
    play(race,300);
    assert.ok(race.done&&race.winner===1&&race.players[1].bestHeight>300);
  }
});
