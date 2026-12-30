/* Prepend stages.js, climb.js, engine.js, season.js, solo.js and replay.js when deploying.
   Only submitted personal bests are public. The device key is never stored. */
const gameURL='https://vesanieminen.github.io/agentti-jotain/';
// Use identical ranking, ownership and replay rules for both boards. Only
// these two fixed table names and the fixed week predicate enter the SQL.
const order='peak DESC, ticks, id';
const activeWeek='(SELECT week FROM lava_season)';
function queries(table,guard=''){
  return {
    top:`SELECT id, name, kind, peak, ticks, code FROM ${table}
         WHERE stage=? ${guard} ORDER BY ${order} LIMIT 50`,
    remove:`DELETE FROM ${table} WHERE stage=? AND id=? ${guard}`,
    copy:`SELECT id FROM ${table} WHERE stage=? AND proof=? ${guard}`,
    save:`INSERT INTO ${table} (stage,id,name,kind,peak,ticks,code,proof)
      SELECT ?,?,?,?,?,?,?,?
      WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE stage=? AND proof=? AND id<>?) ${guard}
      ON CONFLICT(stage,id) DO UPDATE SET
        name=excluded.name, kind=excluded.kind, peak=excluded.peak,
        ticks=excluded.ticks, code=excluded.code, proof=excluded.proof
      WHERE excluded.peak>${table}.peak OR
        (excluded.peak=${table}.peak AND
          (excluded.ticks<${table}.ticks OR excluded.proof=${table}.proof))`,
    rank:`SELECT me.proof, 1 + (
        SELECT COUNT(*) FROM ${table} s WHERE s.stage=me.stage AND
        (s.peak>me.peak OR (s.peak=me.peak AND
           (s.ticks<me.ticks OR (s.ticks=me.ticks AND s.id<me.id))))
      ) AS rank FROM ${table} me WHERE me.stage=? AND me.id=?`
  };
}
const lifetime=queries('lava_scores'),weekly=queries('lava_weekly',`AND ${activeWeek}=?`);

// No scheduled job is required. Only one week can contain entries at once.
// The next weekly write or reward lookup closes the previous week for every
// arena atomically. Retain the podium without names or old replay data.
const winners=`INSERT INTO lava_awards (week,stage,place,id)
  SELECT ${activeWeek}, stage, place, id FROM (
    SELECT stage, id, row_number() OVER (PARTITION BY stage ORDER BY ${order}) AS place
    FROM lava_weekly WHERE ${activeWeek} < ?
  ) WHERE place<=3`;
const rewards=`SELECT stage, place, max(week) AS week FROM lava_awards
               WHERE id=? GROUP BY stage, place ORDER BY week DESC, stage, place`;

async function transact(db,week,queries){
  if(week===undefined)return db.batch(queries);
  // A slow request for last week cannot rewind the season or write to the
  // new board. Recheck the clock after reading and verifying the replay.
  if(week!==Season.start())return null;
  // Weekly writes are all guarded by the active week, so this first batch
  // has no side effects on a mismatch. Avoid scanning every score per call.
  const current=db.prepare('SELECT week FROM lava_season WHERE singleton=?').bind(1);
  const [state,...results]=await db.batch([current,...queries]);
  const active=state.results[0]?.week;
  if(active===week)return results;
  if(active>week||week!==Season.start())return null;

  // First request after launch or rollover. Concurrent closers serialize in
  // D1 and each operation rechecks the persisted week inside the batch.
  const [,,,,updated,...fresh]=await db.batch([
    db.prepare('INSERT OR IGNORE INTO lava_season (singleton,week) VALUES (1,?)').bind(week),
    db.prepare(winners).bind(week),
    db.prepare(`DELETE FROM lava_weekly WHERE ${activeWeek} < ?`).bind(week),
    db.prepare('UPDATE lava_season SET week=? WHERE week<?').bind(week,week),
    current,...queries
  ]);
  return updated.results[0]?.week===week?fresh:null;
}

function reply(body,status=200,extra={}){
  return new Response(body===null?null:JSON.stringify(body),{status,headers:{
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type','X-Content-Type-Options':'nosniff',...extra
  }});
}
const invalid=()=>reply({error:'invalid'},400);
const expired=()=>reply({error:'expired'},409);
async function digest(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}

// Best-effort burst limit per isolate. Nothing about the caller's network
// address is persisted. Keep the table bounded even under a burst of writes.
const bursts=new Map();
let windowStart=0;
function throttled(address){
  const now=Date.now();
  if(now-windowStart>=60000){windowStart=now;bursts.clear()}
  if(!bursts.has(address)&&bursts.size>=4096)return true;
  const count=(bursts.get(address)||0)+1;
  bursts.set(address,count);
  return count>24;
}

async function bodyOf(request){
  const limit=24576;
  if(!request.body||Number(request.headers.get('Content-Length'))>limit)return null;
  const reader=request.body.getReader(),decoder=new TextDecoder();
  let total=0,result='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>limit){await reader.cancel();return null}
    result+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(result+decoder.decode());
}

async function handle(request,db){
  const {pathname}=new URL(request.url);
  if(pathname==='/')return Response.redirect(gameURL,302);
  const match=/^\/v1\/([a-z]+)(\/weekly)?(\/remove)?$/.exec(pathname);
  const wallet=pathname==='/v1/rewards';
  if(!wallet&&(!match||!Stages.some(s=>s.id===match[1])))return reply({error:'missing'},404);
  const stage=match[1],method=request.method;
  if(method==='OPTIONS')return reply(null,204);
  const now=match[2]||wallet?Date.now():undefined;
  const week=match[2]||wallet?Season.start(now):undefined;
  const sql=match[2]?weekly:lifetime,scope=match[2]?[week]:[];
  const board=wallet?null:db.prepare(sql.top).bind(stage,...scope);
  if(method==='GET'&&!match[3]&&!wallet)return reply({week,now,rows:(await board.all()).results});
  if(method!=='POST'&&(wallet||method!=='DELETE'))return reply({error:'method'},405);
  const ip=request.headers.get('CF-Connecting-IP');
  if(ip&&throttled(ip))return reply({error:'rate'},429,{'Retry-After':'60'});
  let data;
  try{data=await bodyOf(request)}catch{return invalid()}
  if(typeof data?.key!=='string'||!/^[0-9a-f]{32}$/.test(data.key))return invalid();
  const id=(await digest('vaista-device-v1:'+data.key)).slice(0,32);
  if(!ip&&throttled(id))return reply({error:'rate'},429,{'Retry-After':'60'});
  if(wallet){
    const result=await transact(db,week,[db.prepare(rewards).bind(id)]);
    return result?reply({id,awards:result[0].results}):expired();
  }
  if(match[2]&&data.week!==week)return expired();
  if(match[3]||method==='DELETE'){
    const result=await transact(db,week,[
      db.prepare(sql.remove).bind(stage,id,...scope),board
    ]);
    return result?reply({week,rows:result[1].results,id}):expired();
  }

  let run;
  try{
    run=Replay.decode(data.code);
    if(run.stage!==stage||match[2]&&run.seed!==Season.seed(stage,week))return invalid();
    Replay.verify(run);
  }catch{return invalid()}
  const {kind,peak,seed,tape,name}=run;
  const proof=await digest(JSON.stringify([stage,kind,seed,tape]));
  // The conditional upsert and both reads share a transaction. Renaming a
  // public replay cannot take it over, even with simultaneous submissions.
  const result=await transact(db,week,[
    db.prepare(sql.save).bind(stage,id,name,kind,peak,tape.length,data.code,proof,stage,proof,id,...scope),
    db.prepare(sql.rank).bind(stage,id),board
  ]);
  if(!result)return expired();
  const [,mine,scores]=result,row=mine.results[0];
  if(row?.proof!==proof){
    const copy=await db.prepare(sql.copy).bind(stage,proof,...scope).first();
    return reply({error:copy?'duplicate':'lower'},409);
  }
  return reply({week,rows:scores.results,rank:row.rank,id});
}

export default {
  async fetch(request,env){
    try{return await handle(request,env.DB)}
    catch{return reply({error:'unavailable'},503)}
  }
};
