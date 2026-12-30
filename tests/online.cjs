'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../season.js');
require('../solo.js');
require('../replay.js');

function record(stage,seed,name){
  const game=new Arena({players:[{kind:'karhu'}],stage,mode:3,seed});
  const run=new SoloRun(game,false);
  for(let i=0;!game.done&&i<1000;i++){
    const input={jump:i===5};
    game.step([input]);run.track(game,input);
  }
  assert.ok(game.done);
  return Replay.encode(stage,{kind:'karhu',seed,tape:run.tape,peak:game.players[0].bestHeight},name);
}
const code=record('linna',3487,'Rölli');
const id='c'.repeat(32);
const source=fs.readFileSync(require.resolve('../online.js'),'utf8');
function client(fetch,storage=new Map()){
  const output={addEventListener(){}},name={value:'Rölli',addEventListener(){}};
  const location={pathname:'/',search:'',hash:'#race='+code};
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  const history={replaceState(){location.hash=''}};
  const context={location,history,localStorage,Stages,Season,SoloRun,Replay,fetch,AbortController,setTimeout,clearTimeout,View:{names:{karhu:'Karhu'}}};
  const open=vm.runInNewContext(source+'\nLavaOnline',context);
  const state={location,output,storage};
  const session=open({
    ui:{querySelector:q=>q==='#playerName'?name:q==='#raceURL'?output:null,querySelectorAll:()=>[]},
    say:en=>en,button:cmd=>cmd,svg:icon=>icon,layer:text=>text,heightText:peak=>String(peak),
    setPhase:next=>state.phase=next,renderUI:()=>{},goSolo:(stage,run,week)=>state.target={stage,run,week}
  });
  return {state,session};
}
test('challenge links snapshot a local best and work offline without an upload or device key',()=>{
  let requests=0;
  const {state,session}=client(()=>{requests++});
  session.open('shareBest','local',Stages[1]);
  session.decorate();
  const url=new URL(state.output.value);
  assert.equal(url.hash,'#race='+code);
  assert.equal(url.origin,'https://vesanieminen.github.io');
  session.back();
  assert.equal(state.phase,'local');
  session.incoming();
  assert.equal(state.target.stage.id,'linna');
  assert.deepEqual(state.target.run,Replay.decode(code));
  assert.equal(state.location.hash,'');
  assert.equal(state.storage.size,0);
  assert.equal(requests,0);
});
test('a tampered challenge cannot start a race and Back returns to the title',()=>{
  const {session,state}=client();
  state.location.hash+='_';
  session.incoming();
  assert.match(session.render(),/incomplete/);
  assert.equal(state.target,undefined);
  session.back();
  assert.equal(state.phase,'title');
});
test('an earlier arena response cannot overwrite a later choice',async()=>{
  let finish;
  const delayed=new Promise(resolve=>finish=resolve);
  const {session,state}=client((url,opts)=>{
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.body,undefined);
    assert.equal(opts.method,'GET');
    return url.endsWith('/pasila')?delayed:Response.json({rows:[{code,id}]});
  });
  const first=session.open('board','local',Stages[0]);
  await session.action('tab1');
  finish(Response.json({rows:[]}));
  await first;
  assert.match(session.render(),/Rölli/);
  await session.action('race0');
  assert.equal(state.target.stage.id,'linna');
  assert.equal(state.target.run.seed,3487);
  assert.equal(state.storage.size,0);
});

test('weekly races use the shared route, and switching to all-time clears the week',async()=>{
  const week=Season.current();
  const entry=record('maki',Season.seed('maki',week),'Sisu');
  const {session,state}=client(url=>url.endsWith('maki/weekly')?
    Response.json({week,now:Date.now(),rows:[{code:entry,id}]}):Response.json({rows:[]}));
  await session.open('board','local',Stages[2],week);
  assert.match(session.render(),/Sisu/);
  await session.action('race0');
  assert.equal(state.target.week,week);
  assert.equal(state.target.run.seed,Season.seed('maki',week));
  await session.open('board','local',Stages[2],week);
  await session.action('lifetime');
  assert.doesNotMatch(session.render(),/Sisu/);
  await session.action('playSolo');
  assert.equal(state.target.week,0);
});
test('only awarded crowns can be equipped, persist offline and can be taken off',async()=>{
  const key='e'.repeat(32),award={stage:'maki',place:2,week:Season.current()-Season.duration};
  const store=new Map([['vaista.online.key',key],['vaista.online.id',id]]);
  const {session}=client((url,options)=>{
    assert.ok(url.endsWith('/v1/rewards'));
    assert.deepEqual(JSON.parse(options.body),{key});
    return Response.json({id,awards:[award]});
  },store);
  await session.open('rewards','local',Stages[2]);
  assert.match(session.render(),/1 \/ 12/);
  await session.action('wear-maki-1');
  assert.equal(session.equipped(),null);
  await session.action('wear-maki-2');
  assert.equal(session.equipped().place,2);
  const offline=client(()=>{throw Error('offline')},store).session;
  await offline.open('rewards','local',Stages[2]);
  assert.match(offline.render(),/Offline/);
  assert.equal(offline.equipped().stage,'maki');
  await offline.action('wear-maki-2');
  assert.equal(offline.equipped(),null);
});
