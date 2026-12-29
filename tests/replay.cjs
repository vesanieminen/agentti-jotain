'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {deflateSync}=require('node:zlib');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../solo.js');
require('../replay.js');

function record(stage='pasila',kind='artio',seed=0,name='Åsa',climb=false){
  const game=new Arena({players:[{kind}],mode:3,stage,seed,difficulty:2});
  const rec=new SoloRun(game,false);
  for(let i=0;!game.done&&i<7200;i++){
    const sample=climb?game.course.brain(game,game.players[0]):{
      x:i<9?-1:i<17?1:0,y:i===54?-1:0,jump:i===4||i===22,
      attack:i===98,special:i===54,dodge:i===142
    };
    game.step([sample]);
    rec.track(game,sample);
  }
  assert.ok(game.done);
  return {stage,kind,seed,name,peak:game.players[0].bestHeight,tape:rec.tape};
}
const encode=run=>Replay.encode(run.stage,run,run.name);

test('v1 challenges preserve every input, arena, fighter and unsigned seed',()=>{
  for(const [i,{id}] of Stages.entries()){
    const run=record(id,['artio','agent','kipina','karhu'][i],
      [0,42,3,0xffffffff][i],['Åsa','Émile','Kipinä','Karhu'][i]);
    const code=encode(run);
    assert.match(code,/^[A-Za-z0-9_-]+$/);
    if(i===0)assert.equal(code,'AQAAAwAAAAAAAAGlxXNhA5IMA5IFlgSTDQStJQS5FgS5TAT___-gj5MLDA');
    const decoded=Replay.decode(code);
    assert.deepEqual(decoded,run);
    assert.equal(Replay.verify(decoded),decoded);
  }
});

test('a long climb through generated platforms fits in a short link',()=>{
  const run=record('pasila','kipina',42,'Tuli-Timo 2',true);
  assert.ok(run.tape.length>3000 && run.peak>10000);
  const code=encode(run);
  assert.ok(code.length<1024);
  assert.deepEqual(Replay.verify(Replay.decode(code)),run);
});

test('the recorder accepts long holds and every input value up to the sample limit',()=>{
  const run=record();
  for(const tape of ['D'.repeat(12000),
      Array.from({length:12000},(_,i)=>String.fromCharCode(64+i%144)).join('')]){
    const code=encode({...run,tape});
    assert.ok(code.length<24000);
    assert.equal(Replay.decode(code).tape,tape);
    assert.throws(()=>encode({...run,tape:tape+'D'}));
  }
});

test('verification rejects false heights, incomplete runs and samples after elimination',()=>{
  const run=record();
  for(const patch of [{peak:run.peak+1},{peak:run.peak-1},
      {tape:run.tape.slice(0,-1)},{tape:run.tape+'D'}]){
    const decoded=Replay.decode(encode({...run,...patch}));
    assert.throws(()=>Replay.verify(decoded));
  }
});

test('display names are bounded, readable and safe as plain text',()=>{
  for(const name of ['K','ÄÖÅ é-Å_9','Agentti Jotain','7'])assert.ok(Replay.validName(name));
  for(const name of [null,1,{},'', '  ','_-',' A','A ','A\n','<img>','/link','A'.repeat(15),'A×B','A÷B']){
    assert.equal(Replay.validName(name),false);
  }
});

test('invalid fields and altered, truncated or oversized challenge codes fail closed',()=>{
  const run=record(),code=encode(run);
  for(const patch of [{name:'<b>'},{stage:'moon'},{kind:'other'},{seed:-1},{seed:2**32},
      {peak:0},{peak:NaN},{peak:2.5},{tape:''},{tape:'?'},{tape:'\xd0'}]){
    assert.throws(()=>encode({...run,...patch}));
    assert.throws(()=>Replay.verify({...run,...patch}));
  }
  for(const bad of [null,42,'',code.slice(0,-1),code+'=',code+'a','A'.repeat(24001),
      code.replace('xXNh','xXNi'),code.slice(0,-1)+'B']){
    assert.throws(()=>Replay.decode(bad));
  }
});

test('a valid checksum cannot hide malformed, noncanonical or oversized input streams',()=>{
  const run=record();
  const header=Buffer.from(encode(run),'base64url').subarray(0,12+run.name.length);
  function packet(samples){
    const bytes=Buffer.concat([header,Buffer.from(samples)]);
    // zlib appends the Adler-32 checksum of the uncompressed data.
    return Buffer.concat([bytes,deflateSync(bytes).subarray(-4)]).toString('base64url');
  }
  assert.equal(Replay.decode(packet([4,144])).tape,'DD');
  for(const samples of [[],[144],[4,4],[4,...Array(108).fill(255)]]){
    assert.throws(()=>Replay.decode(packet(samples)));
  }
});
