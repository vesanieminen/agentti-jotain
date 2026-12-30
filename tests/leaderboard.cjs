'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../season.js');
require('../solo.js');
require('../replay.js');

const migrations=['0000_lava','0001_weekly'].map(name=>
  fs.readFileSync(require.resolve('../server/drizzle/'+name+'.sql'),'utf8'));
const api=import('../server/worker.mjs').then(module=>module.default);
const key='0123456789abcdef'.repeat(2),rival='f'.repeat(32);
function board(t,afterAllTimeMigration){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const [i,migration] of migrations.entries()){
    for(const sql of migration.split('--> statement-breakpoint'))db.exec(sql);
    if(!i)afterAllTimeMigration?.(db);
  }
  const DB={
    prepare(sql){
      const stmt=db.prepare(sql);
      return {bind(...args){
        return {
          all:()=>({results:stmt.all(...args)}),
          first:()=>stmt.get(...args)
        };
      }};
    },
    batch(queries){
      db.exec('BEGIN');
      try{
        const results=queries.map(q=>q.all());
        db.exec('COMMIT');
        return results;
      }catch(e){db.exec('ROLLBACK');throw e}
    }
  };
  const send=async(path,body,method=body?'POST':'GET',headers={})=>{
    const response=await (await api).fetch(new Request('https://example.test/v1/'+path,{
      method,headers,body:typeof body==='string'?body:JSON.stringify(body)
    }),{DB});
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
    const result=response.status===204?{}:await response.json();
    return {status:response.status,...result};
  };
  send.db=db;
  return send;
}

function record(stage='pasila',seed=42,high=false,jumpAt=8){
  const game=new Arena({players:[{kind:'kipina'}],mode:3,stage,seed});
  const run=new SoloRun(game,false);
  for(let i=0;!game.done&&i<3000;i++){
    const input={jump:i===jumpAt||high&&i===25};
    game.step([input]);run.track(game,input);
  }
  assert.ok(game.done);
  return {stage,kind:'kipina',seed,peak:game.players[0].bestHeight,tape:run.tape};
}
const code=(run,name='Räikkönen')=>Replay.encode(run.stage,run,name);

test('all four leaderboards accept completed runs, expose only public fields and isolate arenas',async t=>{
  const send=board(t);
  let owner;
  for(const {id:arena} of Stages){
    assert.deepEqual(await send(arena),{status:200,rows:[]});
    const run=record(arena),entry=code(run);
    const {status,id,rank,rows}=await send(arena,{key,code:entry});
    assert.equal(status,200);
    assert.equal(rank,1);
    assert.match(id,/^[a-f0-9]{32}$/);
    assert.notEqual(id,key);
    owner??=id;assert.equal(id,owner);
    assert.deepEqual(rows,[{id,kind:run.kind,name:'Räikkönen',peak:run.peak,ticks:run.tape.length,code:entry}]);
    assert.deepEqual((await send(arena)).rows,rows);
  }
  assert.deepEqual((await send('pasila/remove',{key:rival})).rows.length,1);
  assert.deepEqual((await send('pasila/remove',{key})).rows,[]);
  assert.equal((await send('linna')).rows.length,1);
});

test('one best per device, deterministic ranking, retries, renames and replay ownership',async t=>{
  const send=board(t),low=code(record()),high=code(record('pasila',99,true));
  const first=await send('pasila',{code:low,key});
  assert.equal((await send('pasila',{code:low,key})).id,first.id);
  const stolen=await send('pasila',{code:code(record(),'Other'),key:rival});
  assert.equal(stolen.error,'duplicate');
  const winner=await send('pasila',{code:high,key:rival});
  assert.equal(winner.rank,1);
  assert.equal(winner.rows.length,2);
  assert.equal(winner.rows[1].id,first.id);
  const renamed=await send('pasila',{code:code(record(),'New name'),key});
  assert.equal(renamed.rank,2);
  assert.equal(renamed.rows[1].name,'New name');
  const lower=await send('pasila',{code:code(record('pasila',76)),key:rival});
  assert.equal(lower.error,'lower');
  assert.equal((await send('pasila')).rows[0].code,high);
  const better=await send('pasila',{code:code(record('pasila',27,true)),key});
  assert.equal(better.rows.length,2);
  assert.ok(better.rows.every(r=>r.peak>Replay.decode(low).peak));
  assert.equal((await send('pasila',{key},'DELETE')).rows[0].id,winner.id);
});

test('forged, malformed, oversized and misrouted submissions leave the board untouched',async t=>{
  const send=board(t),r=record();
  for(const data of [
    '{',' '.repeat(25000),{key,code:'invalid'},{key:'oops',code:code(r)},
    {key,code:code({...r,peak:r.peak+1})},{key,code:code({...r,tape:r.tape.slice(1)})},
    {key,code:code(record('maki'))}
  ])assert.equal((await send('pasila',data)).status,400);
  assert.equal((await send('pasila',undefined,'OPTIONS')).status,204);
  assert.equal((await send('unknown')).status,404);
  assert.equal((await send('pasila',undefined,'PUT')).status,405);
  assert.deepEqual((await send('pasila')).rows,[]);
});

test('public scores stop at 50 while a lower climb still gets its own rank',async t=>{
  const send=board(t),ids=[];
  for(let i=1;i<=50;i++){
    const body={key:i.toString(16).padStart(32,'0'),code:code(record('pasila',i,true))};
    const result=await send('pasila',body,'POST',{'Content-Type':'application/json'});
    assert.equal(result.status,200);
    ids.push(result.id);
  }
  const last=await send('pasila',{key,code:code(record())});
  assert.equal(last.rank,51);
  assert.equal(last.rows.length,50);
  assert.deepEqual(last.rows.map(row=>row.id),ids.sort());
  assert.deepEqual((await send('pasila')).rows,last.rows);
});

test('rate limit applies to writes, not to readers',async t=>{
  const send=board(t),headers={'CF-Connecting-IP':'192.0.2.1'};
  for(let i=0;i<24;i++)await send('maki',{},'POST',headers);
  assert.equal((await send('maki',{},'POST',headers)).status,429);
  assert.equal((await send('maki',undefined,'GET',headers)).status,200);
});

const monday=Date.UTC(2035,0,1),duration=7*86400000;
function at(t,time){
  const clock={time};
  t.mock.method(Date,'now',()=>clock.time);
  return clock;
}
function weeklyEntry(stage,key,week,high=false,jumpAt=8){
  return {key,week,code:code(record(stage,Season.seed(stage,week),high,jumpAt))};
}

test('migration preserves old all-time records and isolates each weekly arena',async t=>{
  const clock=at(t,monday+3456789);
  const old=record(),oldCode=code(old),legacyId='a'.repeat(32);
  const send=board(t,db=>{
    db.prepare('INSERT INTO lava_scores VALUES(?,?,?,?,?,?,?,?)')
      .run('pasila',legacyId,'Räikkönen',old.kind,old.peak,old.tape.length,oldCode,'legacy');
  });
  const legacy=await send('pasila');
  assert.equal(legacy.rows[0].code,oldCode);
  for(const {id:arena} of Stages){
    const path=arena+'/weekly';
    assert.deepEqual(await send(path),{status:200,week:monday,now:clock.time,rows:[]});
    const body=weeklyEntry(arena,key,monday);
    const first=await send(path,body);
    assert.equal(first.status,200);
    assert.equal(first.week,monday);
    assert.equal(first.rank,1);
    assert.equal(first.rows[0].code,body.code);
    assert.deepEqual((await send(path)).rows,first.rows);
    assert.deepEqual((await send('rewards',{key})).awards,[]);
    assert.equal((await send(path,{...body,key:rival})).error,'duplicate');
    const higher=await send(path,weeklyEntry(arena,key,monday,true));
    assert.equal(higher.rows.length,1);
    assert.equal((await send(path,body)).error,'lower');
    assert.equal((await send(path+'/remove',{key:rival,week:monday})).rows.length,1);
    assert.deepEqual(await send(path+'/remove',{key,week:monday}),
      {status:200,id:first.id,week:monday,rows:[]});
  }
  assert.deepEqual(await send('pasila'),legacy);
  assert.deepEqual((await send('maki')).rows,[]);
  clock.time+=duration;
  assert.deepEqual((await send('rewards',{key})).awards,[]);
});

test('rejects stale weeks, wrong routes, forged runs and unauthenticated reward lookups',async t=>{
  at(t,monday+duration);
  const week=monday+duration;
  const send=board(t),late=weeklyEntry('maki',key,monday);
  assert.equal((await send('maki/weekly',late)).error,'expired');
  assert.equal((await send('maki/weekly',{...late,week})).error,'invalid');
  assert.equal((await send('maki/weekly',weeklyEntry('satama',key,week))).error,'invalid');
  const run=record('maki',Season.seed('maki',week));
  assert.equal((await send('maki/weekly',{key,week,code:code({...run,peak:run.peak+1})})).error,'invalid');
  assert.equal((await send('maki/weekly',{key,code:code(run)})).error,'expired');
  assert.equal((await send('maki/weekly/remove',{key,week:monday})).error,'expired');
  assert.deepEqual((await send('maki/weekly')).rows,[]);
  assert.equal((await send('rewards')).status,405);
  assert.equal((await send('rewards',{key:'no'})).status,400);
  assert.equal((await send('rewards',{key},'DELETE')).status,405);
  assert.equal((await send('rewards/weekly',{key})).status,404);
  assert.equal((await send('rewards',undefined,'OPTIONS')).status,204);
});

test('Monday archives only the final podium per arena, resolves ties and deletes old replays',async t=>{
  const clock=at(t,monday+duration-1),send=board(t);
  const members=new Map();
  let final;
  for(let i=1;i<=5;i++){
    const player=i.toString(16).repeat(32);
    const entry=weeklyEntry('pasila',player,monday,i===5,2+i);
    final=await send('pasila/weekly',entry);
    assert.equal(final.status,200);
    members.set(final.id,player);
  }
  assert.equal(final.rows.length,5);
  assert.ok(final.rows[0].peak>final.rows[1].peak);
  const tied=final.rows.slice(1).map(r=>r.id);
  assert.deepEqual(tied,[...tied].sort());
  const first=members.get(final.rows[0].id);
  await send('linna/weekly',weeklyEntry('linna',first,monday));
  assert.deepEqual((await send('rewards',{key:first})).awards,[]);
  clock.time++;
  assert.deepEqual(await send('pasila/weekly'),{status:200,week:clock.time,now:clock.time,rows:[]});
  const read=(id)=>send('rewards',{key:members.get(id)});
  for(const [i,{id}] of final.rows.entries()){
    const awards=i<3?[{stage:'pasila',place:i+1,week:monday}]:[];
    if(!i)awards.unshift({stage:'linna',place:1,week:monday});
    const expected={status:200,id,awards};
    assert.deepEqual(await read(id),expected);
    assert.deepEqual(await read(id),expected);
  }
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_awards').get().n,4);
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_weekly').get().n,0);
  assert.equal((await send('pasila/weekly/remove',{key:first,week:monday})).error,'expired');
});

test('skipped weeks settle on entry, keep older cosmetics and return only the latest win per tier',async t=>{
  const clock=at(t,monday+duration*3),send=board(t),start=clock.time;
  await send('satama/weekly',weeklyEntry('satama',key,start));
  await send('satama/weekly',weeklyEntry('satama',rival,start,true));
  clock.time+=duration*4;
  const second=clock.time;
  await send('satama/weekly',weeklyEntry('satama',key,second));
  assert.deepEqual((await send('rewards',{key})).awards,[{stage:'satama',week:start,place:2}]);
  clock.time+=duration;
  const third=clock.time;
  await send('satama/weekly',weeklyEntry('satama',key,third));
  // Simulate a delayed transaction for an already-closed week.
  clock.time=second;
  assert.equal((await send('satama/weekly/remove',{key,week:second})).error,'expired');
  assert.equal((await send('satama/weekly',weeklyEntry('satama',rival,second,true))).error,'expired');
  clock.time=third;
  assert.equal((await send('satama/weekly')).rows.length,1);
  clock.time+=duration;
  const [a,b]=await Promise.all([send('rewards',{key}),send('rewards',{key:rival})]);
  assert.deepEqual(a.awards,[{stage:'satama',week:third,place:1},{stage:'satama',week:start,place:2}]);
  assert.deepEqual(b.awards,[{stage:'satama',week:start,place:1}]);
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_awards').get().n,4);
});

test('first reward sync initializes the season and a failed rollover can be retried safely',async t=>{
  const clock=at(t,monday+duration*10),send=board(t),week=clock.time;
  assert.deepEqual((await send('rewards',{key})).awards,[]);
  assert.equal(send.db.prepare('SELECT week FROM lava_season').get().week,week);
  const win=await send('linna/weekly',weeklyEntry('linna',key,week));
  assert.equal(win.rank,1);
  clock.time+=duration;
  // Simulate an interrupted transaction between the award and the reset.
  send.db.exec(`CREATE TRIGGER interrupt_close BEFORE DELETE ON lava_weekly
                BEGIN SELECT RAISE(ABORT, 'interrupted'); END`);
  assert.equal((await send('rewards',{key})).status,503);
  assert.equal(send.db.prepare('SELECT week FROM lava_season').get().week,week);
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_awards').get().n,0);
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_weekly').get().n,1);
  send.db.exec('DROP TRIGGER interrupt_close');
  assert.deepEqual((await send('rewards',{key})).awards,[{stage:'linna',week,place:1}]);
  assert.equal(send.db.prepare('SELECT week FROM lava_season').get().week,clock.time);
  assert.equal(send.db.prepare('SELECT count(*) AS n FROM lava_weekly').get().n,0);
});
