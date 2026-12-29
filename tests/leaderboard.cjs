'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
require('../stages.js');
require('../climb.js');
require('../engine.js');
require('../solo.js');
require('../replay.js');

const migration=fs.readFileSync(require.resolve('../server/drizzle/0000_lava.sql'),'utf8');
const api=import('../server/worker.mjs').then(module=>module.default);
const key='0123456789abcdef'.repeat(2),rival='f'.repeat(32);
function board(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const sql of migration.split('--> statement-breakpoint'))db.exec(sql);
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
  return async(path,body,method=body?'POST':'GET',headers={})=>{
    const response=await (await api).fetch(new Request('https://example.test/v1/'+path,{
      method,headers,body:typeof body==='string'?body:JSON.stringify(body)
    }),{DB});
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
    const result=response.status===204?{}:await response.json();
    return {status:response.status,...result};
  };
}

function record(stage='pasila',seed=42,high=false){
  const game=new Arena({players:[{kind:'kipina'}],mode:3,stage,seed});
  const run=new SoloRun(game,false);
  for(let i=0;!game.done&&i<3000;i++){
    const input={jump:i===8||high&&i===25};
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
