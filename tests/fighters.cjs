'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../stages.js');
require('../climb.js');
require('../engine.js');

function duel(first,second,options={}) {
  return new Arena({players:[{kind:first},{kind:second}],seed:42,...options});
}
function play(g,frames,controls=()=>[]) {
  const events=[];
  for(let i=0;i<frames&&!g.done;i++) {
    g.step(controls(i));
    events.push(...g.events);
  }
  return events;
}

test('all twelve directional moves have distinct actions and cues',()=>{
  const kits={
    kipina:['flip','spark','dive','bolt','flash','pulse'],
    karhu:['heave','knuckle','stomp','bound','clap','guard']
  };
  for(const [kind,moves] of Object.entries(kits)) {
    for(const [i,name] of moves.entries()) {
      const g=duel(kind,'agent');
      g.step([{y:i%3-1,[i<3?'attack':'special']:true}]);
      assert.equal(g.players[0].action,name);
      assert.ok(g.events.some(e=>e.type===name && e.id===0));
    }
  }
});

test('Kipinä accelerates to a higher top speed and Karhu resists knockback',()=>{
  const g=duel('kipina','karhu');
  play(g,10,()=>[{x:1},{x:1}]);
  assert.ok(g.players[0].vx>g.players[1].vx);
  function launch(kind) {
    const round=duel('artio',kind), [p,q]=round.players;
    p.x=0; q.x=65;
    play(round,6,()=>[{attack:true}]);
    assert.ok(q.damage>0);
    return Math.hypot(q.vx,q.vy);
  }
  assert.ok(launch('kipina')>launch('karhu'));
});

test('dive rebounds only on contact and pulse clears a full two-shot burst',()=>{
  const dive=duel('kipina','karhu'),[p,q]=dive.players;
  Object.assign(p,{x:-100,y:-135,ground:false});
  q.x=-12;
  play(dive,9,i=>[{y:1,attack:i===0}]);
  assert.ok(p.connected && p.vy<0 && !p.ground && q.damage>0);
  const miss=duel('kipina','agent');
  Object.assign(miss.players[0],{x:-100,y:-135,ground:false});
  play(miss,9,i=>[{y:1,attack:i===0}]);
  assert.ok(miss.players[0].vy>0 && !miss.players[0].connected);
  const pulse=duel('agent','kipina');
  const events=play(pulse,42,i=>[{attack:i===0},{special:i===3,y:1}]);
  assert.equal(events.filter(e=>e.type==='parry').length,2);
  assert.ok(pulse.players.every(f=>!f.damage) && !pulse.shots.length);
});

test('Flash evades pistol fire, bridges a gap and consumes the airborne dodge',()=>{
  const g=duel('kipina','agent'),[p,q]=g.players;
  p.x=-120; q.x=120;
  play(g,26,i=>[{special:i===0},{attack:i===0}]);
  assert.ok(p.x>28 && p.damage===0);
  const air=duel('kipina','karhu'),skater=air.players[0];
  Object.assign(skater,{ground:false,y:-370,coyote:0});
  const events=play(air,32,i=>[{special:i===0 || i===29,dodge:i===28}]);
  assert.ok(!skater.airDodge && skater.recovery && !skater.ground);
  assert.equal(events.filter(e=>e.type==='flash').length,1);
  assert.ok(!events.some(e=>e.type==='dodge'));
});

test('Karhu can counter a melee hit, but a mistimed guard is vulnerable',()=>{
  for(const start of [0,5]) {
    const g=duel('artio','karhu'),[p,q]=g.players;
    p.x=0; q.x=65;
    const events=play(g,14,i=>[{attack:i===0},{special:i===start,y:1}]);
    assert.equal(events.some(e=>e.type==='counter'),start===0);
    assert.equal(p.damage>0,start===0);
    assert.equal(q.damage>0,start===5);
  }
});

test('Clap launches a finite ice wave which can be countered or reflected',()=>{
  const miss=duel('karhu','kipina');
  miss.players[0].x=-300; miss.players[1].x=300;
  play(miss,11,i=>[{special:i===0}]);
  assert.ok(miss.shots[0].ice && miss.shots[0].radius>0);
  play(miss,30);
  assert.ok(!miss.shots.length && !miss.players[1].damage);
  for(const defender of ['karhu','artio','agent']) {
    const g=duel('karhu',defender);
    const events=play(g,62,i=>[{special:i===0},{
      special:defender==='karhu'&&i===21, y:defender==='karhu'?1:0,
      attack:defender==='artio'&&i===18
    }]);
    const reflected=defender!=='agent';
    assert.equal(events.some(e=>e.type==='counter'||e.type==='parry'),reflected);
    assert.equal(g.players[0].damage>0,reflected);
    assert.equal(g.players[1].damage>0,!reflected);
  }
});

test('grounded Stomp hits both sides without hurting teammates',()=>{
  const g=new Arena({players:['karhu','kipina','agent','artio'].map((kind,id)=>({kind,team:id%3}))});
  g.players.forEach((p,i)=>Object.assign(p,{x:[0,90,-90,35][i],y:0}));
  play(g,15,i=>[{attack:i===0,y:1}]);
  const [p,right,left,ally]=g.players;
  assert.ok(left.damage>0 && right.damage>0 && left.vx<0 && right.vx>0);
  assert.ok(!ally.damage && p.dealt===left.damage+right.damage);
});

test('Bolt and Bound recover from below the ledge and only recharge after landing',()=>{
  const g=duel('kipina','karhu');
  for(const p of g.players)Object.assign(p,{x:p.dir*-476,y:118,ground:false,airJump:false});
  const events=play(g,42,i=>[1,-1].map(x=>({x,special:i===0,y:-1})));
  assert.ok(events.some(e=>e.type==='bolt') && events.some(e=>e.type==='bound'));
  assert.ok(g.players.every(p=>p.ground && p.recovery));
  const rising=duel('kipina','karhu');
  for(const p of rising.players)Object.assign(p,{ground:false,y:-164});
  const repeats=play(rising,43,i=>[1,-1].map(()=>({special:i%2===0,y:-1})));
  assert.equal(repeats.filter(e=>e.type==='bolt'||e.type==='bound').length,2);
  assert.ok(rising.players.every(p=>!p.recovery && !p.ground));
});

test('new CPU fighters can chase every high platform and compete in Lava',()=>{
  for(const stage of Stages) for(const kind of ['kipina','karhu']) {
    const players=[{kind:'agent'},{kind,cpu:true}];
    for(const deck of stage.decks.slice(1)) {
      const g=new Arena({stage:stage.id,seed:42,players});
      const [camper,bot]=g.players;
      Object.assign(camper,{x:(deck.l+deck.r)/2,y:deck.y});
      bot.x=-Math.sign(camper.x||-1)*(stage.decks[0].r-80);
      for(let i=0;i<1200&&!camper.damage;i++)g.step();
      assert.ok(camper.damage>0,kind+' in '+stage.id+' on '+JSON.stringify(deck));
    }
    const race=new Arena({stage:stage.id,seed:42,mode:3,players});
    play(race,300);
    assert.ok(race.done && race.winner===1 && race.players[1].bestHeight>300);
  }
});

// Capture the pixels uploaded by the real sprite renderer, including portrait
// crops. This keeps the test runnable under Node without native canvas modules.
function pixelRenderer(){
  const source=require('node:fs').readFileSync(require.resolve('../fighters.js'),'utf8');
  class ImageData{
    constructor(width,height){
      this.width=width;
      this.data=new Uint8ClampedArray(width*height*4);
    }
  }
  const document={createElement(){
    return {getContext(){return this;},putImageData(image,dx,dy){
      this.pixels=Buffer.alloc(this.width*this.height*4);
      for(let y=0;y<this.height;y++){
        const start=((y-dy)*image.width-dx)*4;
        this.pixels.set(image.data.subarray(start,start+this.width*4),y*this.width*4);
      }
    }};
  }};
  const fighters=require('node:vm').runInNewContext(source+'\nFighters',{document,ImageData});
  const sink={save(){},restore(){},translate(){},scale(){},drawImage(canvas){this.pixels=canvas.pixels;}};
  return {
    portrait(kind,tick=0){fighters.portrait(sink,kind,1,tick);return sink.pixels;},
    frame(kind,action='idle',frame=0,variant=0){
      fighters.draw(sink,{kind,action,frame,variant,dir:1,ground:true},0);
      return sink.pixels;
    }
  };
}

test('brothers have their own blinking portraits, four shirt colors and twelve attack poses',()=>{
  const {portrait,frame}=pixelRenderer();
  const unique=[];
  for(const [kind,moves] of Object.entries({
    roni:{yoyo:6,orbit:7,walk:8,zip:5,reel:10,trick:9},
    toni:{riff:7,shred:11,slide:8,stage:5,chord:18,amp:14}
  })){
    const face=portrait(kind);
    assert.ok(face.some(Boolean)&&!face.equals(portrait(kind,119)));
    assert.ok(!face.equals(portrait('agent')));
    for(let i=0;i<4;i++)unique.push(frame(kind,'idle',0,i));
    for(const [move,active] of Object.entries(moves))unique.push(frame(kind,move,active));
  }
  assert.ok(!portrait('roni').equals(portrait('toni')));
  for(const [i,pixels] of unique.entries()){
    assert.ok(pixels.some(Boolean));
    assert.ok(!unique.slice(0,i).some(other=>other.equals(pixels)));
    const width=Math.sqrt(pixels.length/4);
    for(let row=0;row<width;row++){
      const left=row*width*4+3,right=left+(width-1)*4;
      assert.equal(pixels[left]+pixels[right],0,'horizontal effects fit inside the sprite');
    }
  }
});

test('each fighter takes a hammer stance, winds up and swings',()=>{
  const {frame}=pixelRenderer();
  for(const kind of ['artio','agent','kipina','karhu','roni','toni']){
    const wind=frame(kind,'hammer',4),hit=frame(kind,'hammer',11);
    assert.ok(wind.some(Boolean)&&hit.some(Boolean));
    assert.ok(!wind.equals(frame(kind))&&!wind.equals(hit),kind);
  }
});
