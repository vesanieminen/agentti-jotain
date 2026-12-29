/* Prepend stages.js, climb.js, engine.js, solo.js and replay.js when deploying.
   Only submitted personal bests are public. The device key is never stored. */
const gameURL='https://vesanieminen.github.io/agentti-jotain/';
const topSQL=`SELECT id, name, kind, peak, ticks, code FROM lava_scores
              WHERE stage=? ORDER BY peak DESC, ticks, id LIMIT 50`;
const saveSQL=`INSERT INTO lava_scores (stage,id,name,kind,peak,ticks,code,proof)
  SELECT ?,?,?,?,?,?,?,?
  WHERE NOT EXISTS (SELECT 1 FROM lava_scores WHERE stage=? AND proof=? AND id<>?)
  ON CONFLICT(stage,id) DO UPDATE SET
    name=excluded.name, kind=excluded.kind, peak=excluded.peak,
    ticks=excluded.ticks, code=excluded.code, proof=excluded.proof
  WHERE excluded.peak>lava_scores.peak OR
    (excluded.peak=lava_scores.peak AND
      (excluded.ticks<lava_scores.ticks OR excluded.proof=lava_scores.proof))`;
const rankSQL=`SELECT me.proof, 1 + (
    SELECT COUNT(*) FROM lava_scores s WHERE s.stage=me.stage AND
    (s.peak>me.peak OR (s.peak=me.peak AND
       (s.ticks<me.ticks OR (s.ticks=me.ticks AND s.id<me.id))))
  ) AS rank FROM lava_scores me WHERE me.stage=? AND me.id=?`;

function reply(body,status=200,extra={}){
  return new Response(body===null?null:JSON.stringify(body),{status,headers:{
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type','X-Content-Type-Options':'nosniff',...extra
  }});
}
const invalid=()=>reply({error:'invalid'},400);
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
  const match=/^\/v1\/([a-z]+)(\/remove)?$/.exec(pathname);
  if(!match||!Stages.some(s=>s.id===match[1]))return reply({error:'missing'},404);
  const stage=match[1],method=request.method;
  if(method==='OPTIONS')return reply(null,204);
  const board=db.prepare(topSQL).bind(stage);
  if(method==='GET'&&!match[2])return reply({rows:(await board.all()).results});
  if(method!=='POST'&&method!=='DELETE')return reply({error:'method'},405);
  const ip=request.headers.get('CF-Connecting-IP');
  if(ip&&throttled(ip))return reply({error:'rate'},429,{'Retry-After':'60'});
  let data;
  try{data=await bodyOf(request)}catch{return invalid()}
  if(typeof data?.key!=='string'||!/^[0-9a-f]{32}$/.test(data.key))return invalid();
  const id=(await digest('vaista-device-v1:'+data.key)).slice(0,32);
  if(!ip&&throttled(id))return reply({error:'rate'},429,{'Retry-After':'60'});
  if(match[2]||method==='DELETE'){
    const [,scores]=await db.batch([
      db.prepare('DELETE FROM lava_scores WHERE stage=? AND id=?').bind(stage,id),board
    ]);
    return reply({rows:scores.results,id});
  }

  let run;
  try{
    run=Replay.decode(data.code);
    if(run.stage!==stage)return invalid();
    Replay.verify(run);
  }catch{return invalid()}
  const {kind,peak,seed,tape,name}=run;
  const proof=await digest(JSON.stringify([stage,kind,seed,tape]));
  // The conditional upsert and both reads share a transaction. Renaming a
  // public replay cannot take it over, even with simultaneous submissions.
  const [,mine,scores]=await db.batch([
    db.prepare(saveSQL).bind(stage,id,name,kind,peak,tape.length,data.code,proof,stage,proof,id),
    db.prepare(rankSQL).bind(stage,id),board
  ]);
  const row=mine.results[0];
  if(row?.proof!==proof){
    const copy=await db.prepare('SELECT id FROM lava_scores WHERE stage=? AND proof=?').bind(stage,proof).first();
    return reply({error:copy?'duplicate':'lower'},409);
  }
  return reply({rows:scores.results,rank:row.rank,id});
}

export default {
  async fetch(request,env){
    try{return await handle(request,env.DB)}
    catch{return reply({error:'unavailable'},503)}
  }
};
