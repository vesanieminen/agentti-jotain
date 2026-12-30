'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../season.js');
require('../solo.js');

const monday=Date.UTC(2026,11,28),next=Date.UTC(2027,0,4);
function begin(id,week,seed=Season.seed(id,week)){
  const g=new Arena({mode:3,stage:id,seed,players:[{kind:'artio'}]});
  g.run=new SoloRun(g,true,null,week);
  return g;
}
function finish(game,double=false){
  for(let i=0;!game.done&&i<3000;i++){
    const input={jump:i===5||double&&i===25};
    game.step([input]);
    game.run.track(game,input);
  }
  assert.ok(game.done);
  return game;
}

test('the weekly boundary is Monday UTC, including across years',()=>{
  assert.equal(Season.start(next-1),monday);
  assert.equal(Season.start(next),next);
  assert.equal(Season.start(next+Season.duration-1),next);
  assert.equal(Season.start(Date.parse('2027-01-04T01:59:59+02:00')),monday);
});
test('all arenas get distinct weekly routes that remain stable for retries',()=>{
  const seeds=new Set();
  for(const s of Stages){
    const a=begin(s.id,monday),b=begin(s.id,monday),c=begin(s.id,next);
    assert.deepEqual(a.stage.decks,b.stage.decks);
    assert.notDeepEqual(a.stage.decks,c.stage.decks);
    seeds.add(a.seed);seeds.add(c.seed);
  }
  assert.equal(seeds.size,8);
});
test('weekly bests and ghosts reset independently and also count toward the personal best',()=>{
  Season.sync(monday+3600000);
  const former=finish(begin('pasila',0,127),true);
  const g=begin('pasila',monday);
  assert.equal(g.run.previous,undefined);
  finish(g);
  assert.ok(!g.newRecord&&g.run.weeklyRecord);
  assert.equal(SoloRun.best('pasila').seed,former.seed);
  assert.equal(SoloRun.best('pasila',monday).seed,g.seed);
  const retry=begin('pasila',monday);
  assert.equal(retry.run.replay.seed,g.seed);
  assert.equal(retry.run.previous.peak,g.players[0].bestHeight);
  Season.sync(next+3600000);
  const newWeek=begin('pasila',next);
  assert.equal(newWeek.run.previous,undefined);
  assert.equal(SoloRun.best('pasila').seed,former.seed);
  const other=finish(begin('linna',next));
  assert.ok(other.newRecord&&other.run.weeklyRecord);
  assert.equal(SoloRun.best('linna').seed,SoloRun.best('linna',next).seed);
});
test('late finish in another tab cannot overwrite the new week',()=>{
  Season.sync(monday+3600000);
  const leftOpen=begin('satama',monday);
  Season.sync(next+3600000);
  const newWeek=finish(begin('satama',next));
  const result=finish(leftOpen,true);
  assert.ok(result.run.expired&&result.newRecord&&!result.run.weeklyRecord);
  assert.equal(SoloRun.best('satama',next).seed,newWeek.seed);
  assert.equal(SoloRun.best('satama').seed,leftOpen.seed);
});
