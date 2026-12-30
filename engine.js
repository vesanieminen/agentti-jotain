/* VÄISTÄ! — fixed 60 Hz simulation. Pixel coordinates use the bridge deck as y=0.
   No renderer, clock or DOM dependencies. To replay a match, reuse its seed
   and feed the same sequence of held button states into Arena.step().
   Buttons are {x,y,jump,attack,special,dodge,block}, indexed by player id.
   Read events once after each call, including any hitstop frames. */
(() => {
  'use strict';
  const abs = Math.abs, sign = Math.sign;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const approach = (x, target, amount) => x + clamp(target - x, -amount, amount);
  const classic = Stages.find(stage=>stage.id==='pasila');
  const FREE = new Set(['idle','run','jump','fall']);
  const LENGTH = {hammer:32,dodge:17, smoke:20, slash:25, shoot:23, slam:32, kick:24,
    upper:25, spin:35, combo:29, hook:28, boost:25,
    spark:18, flip:24, dive:22, flash:24, bolt:26, pulse:32,
    yoyo:22, orbit:24, walk:25, reel:33, zip:26, trick:30,
    riff:24, shred:26, slide:24, chord:35, stage:29, amp:34,
    knuckle:27, heave:28, stomp:34, clap:36, bound:29, guard:38};
  const cooldowns = ['gun','evade','invuln','drop','boostCD','signCD','shield','guardFlash','guardRest'];
  const keys = ['jump','dodge','attack','special'];
  const alive = p => p.stocks > 0 && !p.respawn;
  // Up, neutral, down. Keep the primary jump arc consistent so every
  // character can reach every shared platform, including in Lava.
  const kits = {
    artio:{width:18,height:80,speed:7.55,launch:.975,lift:16.9,
      attack:['upper','slash','slam'],special:['hook','spin','slam']},
    agent:{width:17,height:78,speed:8.2,launch:1.01,lift:17.8,
      attack:['upper','shoot','kick'],special:['boost','combo','smoke']},
    kipina:{width:17,height:76,speed:9.25,launch:1.075,lift:18.6,
      attack:['flip','spark','dive'],special:['bolt','flash','pulse']},
    roni:{width:17,height:78,speed:8.55,launch:1.018,lift:18.25,
      attack:['orbit','yoyo','walk'],special:['zip','reel','trick']},
    toni:{width:20,height:80,speed:7.25,launch:.95,lift:17.65,
      attack:['shred','riff','slide'],special:['stage','chord','amp']},
    karhu:{width:24,height:85,speed:6.65,launch:.91,lift:17.5,
      attack:['heave','knuckle','stomp'],special:['bound','clap','guard']}
  };
  const width = p => kits[p.kind].width;
  const height = p => kits[p.kind].height;
  const guarding = p => p.action==='guard' && p.frame>=2 && p.frame<=17;

  // Active frames, strike box relative to feet, damage, initial launch speed,
  // scaling per 100% and launch angle in degrees. Each phase can hit once.
  const moves = {
    hammer:[[7,15,-24,131,-111,8,24,16,19,37]],
    slash: [[5,12, 4,105,-81,-13, 13,8,14,34]],
    upper: [[4,11,-22,62,-129,-34, 12,9,15,73]],
    slam:  [[10,17,-24,84,-58,10, 16,10,16,31]],
    kick:  [[5,14, 3,54,-48,8, 12,8,14,30]],
    spin:  [[4,11,-96,96,-75,-12, 6,3,1,12],
            [15,23,-96,96,-75,-12, 10,8,13,38]],
    combo: [[3,5, -4,54,-73,-20, 3,1.8,0,8],
            [9,11,-4,54,-73,-20, 3,1.8,0,8],
            [16,20,-8,66,-75,-14, 10,9,15,34]],
    hook:  [[2,13,-30,65,-125,-15, 9,7,10,67]],
    boost: [[1,8,-33,33,-12,73, 10,8,11,-77]],
    spark: [[3,8,-5,74,-68,-16, 9,7,12,30]],
    flip:  [[4,12,-55,55,-132,-36, 11,8,14,76]],
    dive:  [[4,13,0,55,-41,20, 10,8,13,-59]],
    flash: [[3,12,-31,48,-73,-12, 11,8,13,32]],
    bolt:  [[1,13,-37,43,-108,-16, 8,7,11,70]],
    pulse: [[7,14,-114,114,-122,10, 12,9,13,38]],
    yoyo:  [[4,10,0,114,-64,-27, 9,7,11,30]],
    orbit: [[4,11,-55,65,-136,-44, 10,8,14,77]],
    walk:  [[5,12,0,108,-34,6, 10,9,13,26]],
    reel:  [[7,10,0,148,-65,-29, 3,3,0,0],
            [19,22,-12,75,-98,-16, 12,9,15,62]],
    zip:   [[1,12,-33,48,-115,-12, 8,7,10,70]],
    trick: [[4,17,-88,88,-105,3, 11,8,13,45]],
    riff:  [[5,12,-8,92,-80,-16, 13,8,14,36]],
    shred: [[5,13,-38,64,-132,-34, 12,9,15,74]],
    slide: [[3,12,0,64,-43,3, 9,7,11,29]],
    chord: [[10,18,0,76,-66,-34, 14,10,13,30]],
    stage: [[1,13,-35,65,-112,-6, 10,8,11,68]],
    amp:   [[9,16,-110,110,-55,5, 16,10,16,52]],
    knuckle:[[7,13,-5,92,-80,-23, 16,9,15,32]],
    heave: [[6,14,-24,68,-135,-31, 14,10,15,74]],
    stomp: [[9,17,-34,44,-49,19, 17,10,16,-66]],
    bound: [[1,13,-40,65,-128,-18, 12,8,12,68]]
  };
  const attackSounds = {upper:'slash',kick:'combo'};

  function pose(p, action) {
    // Both recovering naturally and taking a hit end the break stun. Leave
    // enough energy to defend again, without rewarding a deliberate break.
    if (p.guardBreak) { p.guardBreak=0; p.guardHP=40; }
    p.action = action;
    p.frame = 0;
    p.hook = null;
    p.connected = false;
    p.tagged.clear();
  }
  function body(p, x, y) {
    Object.assign(p,{x,y,dir:x>0?-1:1, vx:0,vy:0,ground:true,
      coyote:6,airJump:true,airDodge:true,recovery:true,rising:false,
      damage:0,stun:0,respawn:0,lastHit:-1,lastFrame:-1000,
      guardHP:100,guardBreak:0,
      power:null,chill:0,queued:{},held:{},control:{x:0,y:0},tagged:new Set(),ai:{plan:0,x:0,y:0}});
    for (const k of cooldowns) p[k] = 0;
    pose(p,'idle');
  }

  // Durations are in simulation frames. Hearts apply once and a super stays
  // charged until fired or lost with its owner's stock.
  const items={hammer:720,boots:720,shield:540,heart:0,rocket:600,storm:480,frost:600,magnet:720,fury:660};
  const kinds=Object.keys(items);
  class Arena {
    constructor({players,stocks=3,seconds=120,difficulty=1,seed,stage='pasila',mode=0}={}) {
      this.stage = Stages.find(s=>s.id===stage) || classic;
      this.lavaMode = mode===3;
      this.seed = seed ?? Math.floor(Math.random() * 4294967296);
      this.rng = this.seed >>> 0;
      this.time = clamp(Math.round(seconds * 60),0,120*60);
      this.overtime = 0;
      this.lavaY = Infinity;
      this.tick = 0;
      this.freeze = 0;
      this.slow = 0;
      this.difficulty = clamp(difficulty,0,2);
      this.done = false;
      this.winner = -1;
      this.signDir = 1;
      this.signTimer = 0;
      this.shots = [];
      this.events = [];
      this.clock=0;
      this.cinema=null;
      this.drop=null;
      this.superCount=0;
      // Separate random stream so player inputs and bot decisions cannot
      // reroll a drop. Solo records and ghosts have no pickups.
      this.dropSeed=(Math.imul(this.seed^0xda97149b,0x9e3779b1)>>>0);
      this.nextDrop=this.dropDelay();
      this.dropIndex=0;
      // Roughly three full fights in four have a super. About one in
      // twenty gets a second, always separated by an ordinary pickup.
      this.firstSuper=this.dropRoll()<.76 ? 1+Math.floor(this.dropRoll()*4) : Infinity;
      this.lastSuper=this.dropRoll()<.075 ? this.firstSuper+2 : Infinity;
      this.players = players.map((cfg,index)=>({
        id:cfg.id ?? index, kind:cfg.kind ?? 'artio', team:cfg.team ?? index, cpu:!!cfg.cpu,
        stocks:cfg.stocks ?? stocks,kos:0, dealt:0
      }));
      if (this.lavaMode) {
        this.course=new LavaRun(this,body);
        return;
      }
      // Start allies together, with up to four humans on one team.
      const teams = new Set(this.players.map(p=>p.team));
      const groups = [[],[]];
      this.players.forEach((p,i)=>{
        const side = teams.size===2 ? Number(p.team!==this.players[0].team) : i%2;
        groups[side].push(p);
      });
      groups.forEach((group,i)=>{
        group.forEach((p,j)=>{
          const {x,y}=this.stage.spawns[i][j];
          body(p,x,y);
        });
      });
    }

    random() {
      this.rng = (Math.imul(this.rng,1664525) + 1013904223) >>> 0;
      return this.rng / 4294967296;
    }
    dropRoll(){
      this.dropSeed=(Math.imul(this.dropSeed,1664525)+1013904223)>>>0;
      return this.dropSeed/4294967296;
    }
    dropDelay(){return 900+Math.floor(this.dropRoll()*901)}

    spawnDrop(){
      const live=this.players.filter(alive);
      const x=live.reduce((sum,p)=>sum+p.x,0)/Math.max(1,live.length);
      const y=this.lavaMode?Math.min(...live.map(p=>p.y))-140:
        live.reduce((sum,p)=>sum+p.y,0)/Math.max(1,live.length);
      // Choose a reachable landing close to the action, with room to see
      // the pickup before touching it. Avoid springs and submerged decks.
      const dry=this.stage.decks.filter(d=>d.y<this.lavaY-30&&!d.spring);
      if(!dry.length||!live.length)return;
      let point,score=Infinity;
      for(const d of dry){
        const margin=Math.min(48,(d.r-d.l)*.3);
        const px=clamp(x+(this.dropRoll()-.5)*470,d.l+margin,d.r-margin);
        const overlap=live.some(p=>abs(px-p.x)<72&&abs(d.y-p.y)<100);
        const cost=abs(px-x)*.55+abs(d.y-y)+(overlap?200:0)+this.dropRoll()*220;
        if(cost<score){score=cost;point={x:Math.round(px),y:d.y}}
      }
      this.dropIndex++;
      let kind;
      if(this.superCount<2&&(this.dropIndex===this.firstSuper||this.dropIndex===this.lastSuper)){
        kind='super';this.superCount++;
      }else{
        const choices=kinds.filter(k=>k!==this.previousDrop);
        kind=choices[Math.floor(this.dropRoll()*choices.length)];
      }
      this.previousDrop=kind;
      this.drop={kind,...point,age:0};
      this.events.push({type:'itemDrop',kind,...point});
    }

    collect(p,kind){
      this.drop=null;
      if(kind==='heart'){
        p.damage=Math.max(0,p.damage-45);
        p.airJump=p.recovery=p.airDodge=true;
        p.invuln=Math.max(45,p.invuln);
      }else{
        const duration=items[kind]||0;
        p.power={kind,duration,left:duration,charges:3,since:this.clock,next:this.clock+22};
      }
      this.emit('collect',p,{kind});
    }

    pickups(){
      if(this.clock>=this.nextDrop){
        this.spawnDrop();
        this.nextDrop=this.clock+this.dropDelay();
      }
      for(const p of this.players){
        if(p.chill)p.chill--;
        if(p.power&&(!alive(p)||p.power.duration&&--p.power.left<=0))p.power=null;
      }
      const d=this.drop;
      if(!d)return;
      if(++d.age>780||d.y-28>=this.lavaY){this.drop=null;return}
      if(d.age<15||this.cinema)return;
      let winner,dist=Infinity;
      for(const p of this.players){
        if(!alive(p)||p.shield||p.power?.kind==='super'&&d.kind!=='heart')continue;
        const gap=Math.hypot(d.x-p.x,d.y-46-(p.y-height(p)/2));
        if(gap<dist&&gap<54){winner=p;dist=gap}
      }
      if(winner)this.collect(winner,d.kind);
    }

    nearestEnemy(p){
      let choice,dist=Infinity;
      for(const q of this.players){
        if(!alive(q)||q.team===p.team||q.shield||q.invuln)continue;
        const gap=Math.hypot(q.x-p.x,q.y-p.y);
        if(gap<dist){dist=gap;choice=q}
      }
      return choice;
    }

    useSuper(){
      for(const p of this.players){
        if(!alive(p)||p.power?.kind!=='super'||p.stun||p.ground&&p.held.block)continue;
        if(!FREE.has(p.action)&&p.action!=='block')continue;
        const request=p.queued.special;
        if(p.cpu?this.clock-p.power.since<45:!request||request.y!==0)continue;
        const target=this.nearestEnemy(p);
        if(!target)continue;
        p.power=null;
        p.dir=sign(target.x-p.x)||p.dir;
        this.cinema={hero:p,target,frame:0,duration:126};
        for(const q of this.players)q.queued={};
        this.emit('superStart',p,{victim:target.id});
        return true;
      }
      return false;
    }

    cutscene(){
      const shot=this.cinema,{hero,target,duration}=shot;
      const f=++shot.frame;
      if(f===44)this.emit('superFire',hero);
      if(f===88)this.emit('superHit',target);
      if(f<duration)return;
      this.cinema=null;
      target.lastHit=hero.id;target.lastFrame=this.tick;
      target.vx=hero.dir*36;target.vy=-15;
      this.out(target);
      if(this.lavaMode){
        target.fellAt=this.tick;
        this.course.resolve(this);
      }else this.checkWinner();
    }

    powerAttack(p){
      const item=p.power;
      if(!item||p.stun||p.action==='block')return;
      if(item.kind==='magnet'){
        for(const q of this.players){
          if(!alive(q)||p.team===q.team||q.invuln||q.stun||q.action==='block'||abs(q.y-p.y)>90)continue;
          const dx=p.x-q.x;
          // Overcome idle ground friction, but let rivals run against the pull.
          const tug=q.ground&&q.control.x!==-sign(dx)?2.7:1.55;
          if(abs(dx)>48&&abs(dx)<275)q.vx=approach(q.vx,sign(dx)*6,tug);
        }
      }
      if((item.kind!=='rocket'&&item.kind!=='storm')||this.clock<item.next)return;
      const q=this.nearestEnemy(p);
      if(!q)return;
      const dir=sign(q.x-p.x)||p.dir;
      if(item.kind==='rocket'){
        this.shots.push({owner:p.id,origin:p.x,x:p.x+22*dir,y:p.y-47,dir,
          vx:11*dir,vy:0,radius:10,life:74,rocket:true,reflected:false});
        this.emit('rocket',p,{dir});
        item.next=this.clock+125;
      }else if(Math.hypot(q.x-p.x,q.y-p.y)<465){
        this.emit('thunder',p,{toX:q.x,toY:q.y-38});
        this.contact(q,{p,dir,damage:10,base:7,growth:8,angle:64,kind:'thunder'});
        item.next=this.clock+126;
      }
    }
    emit(type,p,extra) {
      this.events.push({type,id:p.id,x:p.x,y:p.y,dir:p.dir,...extra});
    }

    spawnCenter() {
      // Take one snapshot for simultaneous respawns. Rejoin the survivors
      // even if everyone has crossed to one end of a large map.
      const live=this.players.filter(alive), main=this.stage.decks[0];
      const average=key=>live.reduce((sum,q)=>sum+q[key],0)/Math.max(1,live.length);
      const margin=150+Math.floor((this.players.length-1)/2)*93;
      return {x:clamp(average('x'),main.l+margin,main.r-margin), y:average('y')};
    }

    respawn(p,center) {
      const offset=(p.id%2 ? 1 : -1)*(70+Math.floor(p.id/2)*93);
      const y=Math.min(-222,center.y-140,this.lavaY-220);
      body(p,center.x+offset,Math.max(this.stage.bounds.top+90,y));
      p.ground=false; p.coyote=0;
      p.shield=110; p.invuln=110;
      this.emit('respawn',p);
    }

    burn(p) {
      // No attack credit goes to the lava. A recent attacker can still
      // earn the KO for knocking someone in. Give the victim air options
      // on the way back down so they can steer onto a remaining platform.
      const damage=18;
      p.damage=Math.min(999,p.damage+damage);
      const speed=14+p.damage*.12+Math.min(5,this.overtime/180);
      p.y=this.lavaY;
      p.vx*=.55;
      p.vy=-speed;
      p.stun=Math.round(8+speed*.79);
      p.ground=p.rising=false;
      p.coyote=p.boostCD=p.shield=p.invuln=0;
      p.airJump=p.airDodge=p.recovery=true;
      pose(p,'hurt');
      this.freeze=Math.max(this.freeze,4);
      this.emit('burn',p,{vx:p.vx,vy:p.vy,damage,power:Math.min(1,speed/26)});
    }

    // Buffer edges, including taps during hitstop. The button pressed at the
    // same moment as a direction keeps that direction even if released early.
    sample(p,input) {
      const x = sign(input.x || 0), y = sign(input.y || 0);
      p.control = {x,y};
      // Solo courses have no opponents. Keep their four-button tapes exact.
      p.held.block=!this.solo && !!input.block;
      for (const k of keys) {
        if (input[k] && !p.held[k]) p.queued[k] = {x,y,left:k==='jump'?8:6};
        p.held[k] = !!input[k];
      }
    }

    step(inputs=[]) {
      this.events = [];
      if (this.done) return;
      const bounds=this.stage.bounds;
      // Count all unpaused frames, including hitstop and super cutscenes.
      if(this.time>0)this.time--;
      if (!this.lavaMode && !this.time) {
        this.overtime++;
        // Five seconds to clear the main deck. Keep a last pocket of air
        // for respawns, shallow enough for even a fresh stock to get KO'd.
        this.lavaY=Math.max(bounds.top+240,180-(this.overtime-1)*.6);
        if (this.overtime===1) this.events.push({type:'overtime',x:0,y:this.lavaY});
      }
      this.clock++;
      if(!this.solo)this.pickups();
      if(this.cinema)return this.cutscene();
      for (const p of this.players) {
        if (alive(p) && !p.cpu) this.sample(p,inputs[p.id]||{});
      }
      if (this.freeze>0) { this.freeze--; return; }
      if (this.slow>0 && this.slow-- % 2) return;
      this.tick++;
      if (this.lavaMode) this.course.advance(this);
      if (this.signTimer) this.signTimer--;
      let center;
      for (const p of this.players) {
        if (!p.stocks) continue;
        if (p.respawn===1) this.respawn(p,center??=this.spawnCenter());
        else if (p.respawn) p.respawn--;
      }
      for (const p of this.players) {
        if (p.cpu && alive(p)) this.sample(p,this.lavaMode?this.course.brain(this,p):this.brain(p));
      }
      if(!this.solo&&this.useSuper())return;
      this.hits = new Map();
      for (const p of this.players) if (alive(p)) this.move(p);
      for (const p of this.players) if (alive(p)&&p.power) this.powerAttack(p);
      // Resolve all contacts using one common snapshot. Both players can
      // connect on the same tick, independent of order in the player list.
      for (const p of this.players) if (alive(p)) this.melee(p);
      this.shots = this.shots.filter(b=>this.bullet(b));
      // Every contact in the same frame hits the same shield, even when
      // the first would have broken it. No fighter gets ordering priority.
      for (const p of this.players) if (p.action==='block' && !p.guardHP) {
        pose(p,'hurt');
        p.queued={};
        p.stun=p.guardBreak=72;
        p.guardFlash=0;
        p.vx=p.vy=0;
        this.freeze=Math.max(this.freeze,5);
        this.emit('guardBreak',p);
      }
      for (const [q,h] of this.hits) this.hurt(q,h);
      if (this.lavaMode) return this.course.resolve(this);
      for (const p of this.players) {
        if (!alive(p)) continue;
        if (p.x<bounds.left || p.x>bounds.right || p.y<bounds.top || p.y>bounds.bottom)
          this.out(p);
        else if (p.y>=this.lavaY) this.burn(p);
      }
      this.checkWinner();
    }

    checkWinner(){
      const teams = new Set(this.players.filter(p=>p.stocks>0).map(p=>p.team));
      if (teams.size<=1) {
        this.done=true;
        if (teams.size===1) this.winner=[...teams][0];
      }
    }

    act(p) {
      const {x,y} = p.control;
      const kit=kits[p.kind];
      const q = p.queued;
      if (q.dodge && !p.evade && (p.ground || p.airDodge)) {
        const d=q.dodge;
        delete q.dodge;
        if (d.x) p.dir=d.x;
        pose(p,'dodge');
        p.invuln=Math.max(p.invuln,10);
        p.evade=32;
        p.vx=p.dir*(p.kind==='agent'?11:10);
        if (!p.ground) {
          p.airDodge=false;
          const mag=Math.hypot(d.x,d.y)||1;
          p.vx=(d.x||(!d.y?p.dir:0))*10/mag;
          p.vy=d.y*10/mag;
        }
        this.emit('dodge',p);
        return;
      }
      if (q.jump && (p.ground || p.coyote || p.airJump) && (!this.lavaMode || p.vy>=-15.3)) {
        const first=p.ground || p.coyote;
        delete q.jump;
        if (!first) p.airJump=false;
        p.ground=false; p.coyote=0;
        p.rising=true; p.vy=first?-16.6:-15.3;
        if(p.power?.kind==='boots')p.vy*=1.13;
        p.vx=x?approach(p.vx,x*7.5,2.4):p.vx;
        pose(p,'jump');
        this.emit('jump',p,{double:!first});
      }
      if (p.held.block && p.ground) {
        if (p.action!=='block') {
          pose(p,'block');
          p.vx=0;
          this.emit('guardUp',p);
        }
        delete q.attack;
        delete q.special;
        return;
      }
      const s=q.special;
      const a=q.attack || (p.held.attack && !p.cpu ? {x,y} : null);
      let action=s && kit.special[s.y+1];
      if (action && s.y<0 && (p.boostCD || !(p.ground||p.recovery))) action='';
      if ((action==='smoke'||action==='flash') && (p.evade || !(p.ground||p.airDodge))) action='';
      if (action) delete q.special;
      if (!action && a) {
        action=p.power?.kind==='hammer'?'hammer':kit.attack[a.y+1];
        if (action==='shoot' && p.gun) action='';
        if (action) delete q.attack;
      }
      if (!action) return;
      if (p.shield) { p.invuln=0; p.shield=0; }
      p.dir=(s||a).x||x||p.dir;
      pose(p,action);
      if (action==='shoot') p.gun=35;
      if (action==='slash' || action==='combo') p.vx+=p.dir*2.7;
      if (action==='kick') p.vx=p.dir*7;
      if (action==='spark') p.vx=p.dir*6;
      if (action==='riff') p.vx+=p.dir*4;
      if (action==='reel'||action==='amp') p.vx*=.2;
      if (action==='guard' || action==='pulse') p.vx*=.25;
      if (action==='flash') {
        // A horizontal burst uses the same air option as a dodge.
        p.evade=28;
        if (!p.ground) p.airDodge=false;
      }
      if (action==='smoke') {
        p.vx=14*p.dir;
        p.vy=0; p.evade=40; p.invuln=13;
        if (!p.ground) p.airDodge=false;
      }
      if (action===kit.special[0]) {
        p.ground=false; p.coyote=0; p.rising=false; p.recovery=false;
        p.boostCD=35;
        p.vx=3.5*p.dir; p.vy=-kit.lift;
        const main=this.stage.decks[0];
        const edge=p.x<0 ? main.l : main.r;
        const over=(p.x-edge)*sign(edge);
        if (action==='hook' && over>=-14 && over<127 && p.y>28 && p.y<191 && this.lavaY>0) {
          p.hook = {x:edge,y:0};
          p.dir=-sign(p.x);
          p.invuln=Math.max(p.invuln,6);
        }
      }
      if (action!=='shoot' && action!=='slam') this.emit(attackSounds[action]||action,p);
    }

    move(p) {
      const {x,y}=p.control;
      for (const k of cooldowns) if (p[k]) p[k]--;
      if (p.stun) p.stun--;
      if (p.coyote && !p.ground) p.coyote--;
      p.frame++;
      if ((p.action==='hurt' && !p.stun) || p.frame>=LENGTH[p.action]) pose(p,'idle');
      if (p.guardBreak) p.guardBreak=p.stun;
      if (p.action==='block' && (!p.held.block || !p.ground)) pose(p,'idle');
      // A directional strike on a suspended platform should land on it.
      // Only a down input without an action drops through.
      if (FREE.has(p.action) && p.ground && p.y<0 && !p.drop && y>0 &&
          !p.queued.jump && !p.queued.attack && !p.queued.special && !p.held.attack && !p.held.block) {
        p.drop=12; p.ground=false; p.coyote=0;
        p.y+=1; p.vy=2;
      }
      // Successful strikes may be jump- or dodge-cancelled during recovery.
      const cancel = (p.connected && p.frame>=(p.action==='guard'?22:LENGTH[p.action]-7) && (p.queued.jump || p.queued.dodge)) ||
         (p.action==='dodge' && this.tick-p.perfect<12 && p.frame>=8);
      if (FREE.has(p.action) || p.action==='block' || cancel) this.act(p);
      for (const k of keys) if (p.queued[k] && --p.queued[k].left===0) delete p.queued[k];

      const state=p.action, t=p.frame, free=FREE.has(state);
      if (free && x) p.dir=x;
      if (state==='shoot' && (t===2 || t===9)) {
        const b={owner:p.id,origin:p.x,x:p.x+58*p.dir,y:p.y-51,dir:p.dir,vx:15*p.dir,vy:0,
          life:33,reflected:false,second:t===9,sign:false,returned:false};
        this.shots.push(b);
        p.vx-=p.dir*1.35;
        this.emit('shoot',p,{x:b.x,y:b.y,second:b.second});
      }
      if (state==='slam' && t===10) this.emit('slam',p);
      if (state==='hammer' && t===10) this.emit('hammerDown',p);
      if (state==='knuckle' && t===6) p.vx=p.dir*5.2;
      if (state==='clap' && t===10) {
        this.shots.push({owner:p.id,origin:p.x,x:p.x+42*p.dir,y:p.y-48,dir:p.dir,vx:12*p.dir,vy:0,
          life:26,ice:true,radius:18,reflected:false,sign:false,returned:false});
        p.vx=-3*p.dir;
      }
      if (state==='combo' && (t===9 || t===16)) {
        this.emit('combo',p);
        p.vx+=p.dir*2.7;
      }

      if (state==='block') {
        p.guardHP=Math.max(0,p.guardHP-.5);
        p.guardRest=24;
      } else if (!p.guardBreak && !p.guardRest && p.guardHP<100) {
        p.guardHP+=.5;
      }

      if (state==='block' || p.guardBreak) {
        // Braced feet ignore steering, including down through a platform.
        p.vx=0; p.vy+=.76;
      } else if (p.stun) {
        // Directional influence. Reduce knockback by leaning back, or drift
        // out of a juggle without cancelling the momentum of a big launch.
        p.vx=p.vx*.985 + x*.145;
        p.vy+=.56 + y*.07;
      } else if (p.hook && (p.x-p.hook.x)*p.dir<8 && p.y>-28) {
        p.vx=clamp((p.hook.x+p.dir*22-p.x)*.18,-15,15);
        p.vy=-clamp((p.y+45)*.15,10,18);
      } else if ((state==='dodge'||state==='smoke')&&t<11) {
        p.vx*=.974;
        if (!p.ground) p.vy*=.974;
      } else {
        if (p.hook) p.hook=null;
        // Even a quick tap clears one row in the climbing course.
        if (p.rising && p.vy<-8 && !p.held.jump) p.vy=this.lavaMode?Math.max(-14.9,p.vy):-8;
        if (p.vy>=-8) p.rising=false;
        const speed = kits[p.kind].speed * (free ? 1 : state==='spin' ? .72 : .48) *
          (p.power?.kind==='boots'?1.43:1)*(p.chill ? .54 : 1);
        let accel = p.ground ? (x?1.85:2.05) : (x ? .82 : .4);
        if (this.lavaMode && !p.ground) accel=x?1.15:.72;
        if(p.power?.kind==='boots')accel*=1.42;
        if (!free) accel*=.58;
        p.vx=approach(p.vx,x*speed,accel);
        p.vy+=.76;
        if (free && y>0 && !p.ground && p.vy>0) p.vy=Math.max(13,p.vy);
        if ((state==='kick' && t>=4 && t<14) || (state==='slam' && t>=7 && t<17))
          p.vy=Math.max(17,p.vy);
        if (state==='flash' && t>=3 && t<=13) {
          p.vx=t===13?3*p.dir:15*p.dir;
          p.vy=0;
        }
        if (state==='bolt' && t<14) p.vx=p.dir*(t<5?9:t<10?-9:6);
        if (state==='zip' && t<8) p.vx=p.dir*6.5;
        if (state==='reel' && p.ground && t<20) p.vx*=.22;
        if (state==='slide' && t>=3 && t<=12) p.vx=p.dir*(p.connected?3:10);
        if (state==='amp' && t>=5 && t<=16) {
          p.vx*=.55;
          if (!p.ground) p.vy=18;
        }
        if (state==='dive' && !p.connected && t>=3 && t<=13) {
          p.vx=8*p.dir; p.vy=15;
        }
        if (state==='stomp' && t>=6 && t<=17) {
          p.vx*=.68; p.vy=20;
        }
      }
      // Only a launch can knock a player out through the top. Ease out a
      // double jump chained into an upwards special near the upper boundary.
      if (!p.stun && p.vy<0) p.vy=Math.max(p.vy,-Math.max(0,p.y-this.stage.bounds.top-60)*.15);
      p.vy=Math.min(p.vy,20);
      const oldY=p.y, was=p.ground;
      p.x+=p.vx; p.y+=p.vy; p.ground=false;
      if (this.lavaMode) {
        const {left,right}=this.stage.bounds;
        if (p.x<left || p.x>right) { p.x=clamp(p.x,left,right); p.vx=0; }
      }
      for (const floor of this.stage.decks) {
        if (p.x<floor.l-5 || p.x>floor.r+5 || oldY>floor.y || p.y<floor.y || p.vy<0) continue;
        p.y=floor.y; p.ground=true; p.coyote=6;
        p.airDodge=p.airJump=p.recovery=true;
        if (floor.spring && this.lavaMode && floor.y<this.lavaY) {
          floor.springTick=this.tick;
          p.ground=p.rising=false; p.coyote=p.stun=p.boostCD=0;
          p.vy=-26.4; delete p.queued.jump;
          pose(p,'jump');
          this.emit('spring',p,{vy:p.vy});
          break;
        }
        if (!was && p.vy>3) this.emit('land',p,{power:Math.min(1,p.vy/16)});
        if (!was && state==='slam' && t>7 && t<18) p.frame=10;
        p.vy=0;
        break;
      }
      if (free) {
        const next=p.ground?(abs(p.vx)>1?'run':'idle'):(p.vy<0?'jump':'fall');
        if (next!==p.action) pose(p,next);
      }
      const board=this.stage.sign;
      if (board && p.stun && !p.guardBreak && !p.signCD && board.y<this.lavaY && abs(p.x-board.x)<46 && abs(p.y-board.y-43)<40) {
        p.vx=this.signDir*clamp(Math.hypot(p.vx,p.vy)*1.12,12,26);
        p.vy=-8; p.signCD=32;
        this.emit('sign',p,{dir:this.signDir,x:board.x,y:board.y});
      }
    }

    melee(p) {
      const ms=moves[p.action];
      if (!ms) return;
      const i=ms.findIndex(m=>p.frame>=m[0] && p.frame<=m[1]);
      if (i===-1) return;
      let [,,left,right,top,bottom,damage,base,growth,angle] = ms[i];
      if (p.action==='slam' && p.ground) { left=-91; right=110; }
      if (p.action==='stomp' && p.ground) { left=-115; right=115; angle=44; }
      if (p.action==='chord') {
        // The sound wave grows outwards from the strings over nine frames.
        const spread=p.frame-10;
        right+=9*spread; top-=3*spread; bottom+=3*spread;
      }
      const board=this.stage.sign;
      if (board && !this.signTimer && board.y<this.lavaY && (board.x-p.x)*p.dir>=left-29 &&
          (board.x-p.x)*p.dir<=right+29 && p.y+top<=board.y+21 && p.y+bottom>=board.y-19) {
        this.signDir*=-1; this.signTimer=38;
        this.emit('sign',p,{dir:this.signDir,x:board.x,y:board.y,flip:true});
      }
      const launcher=p.action==='upper' && p.kind==='agent';
      if (launcher) { right=50; top=-112; }
      for (const q of this.players) {
        if (!alive(q) || p.team===q.team || p.tagged.has(i*8+q.id)) continue;
        const rel=(q.x-p.x)*p.dir;
        if (rel<left-width(q) || rel>right+width(q) || q.y<p.y+top || q.y-height(q)>p.y+bottom) continue;
        p.tagged.add(i*8+q.id);
        const dir=rel<0 && left<-10?-p.dir:p.dir;
        // The yo-yo itself hits harder than the string at close range.
        const tip=p.action==='yoyo' && rel>=72;
        const kind=p.action==='reel' && i===0?'tether':p.action;
        this.contact(q,{p,dir,damage:tip?12:damage,base:tip?8:base,growth:tip?15:growth,angle,kind});
      }
    }

    bullet(b) {
      const p=this.players.find(q=>q.id===b.owner);
      if (--b.life<=0 || b.y>=this.lavaY) return false;
      const radius=b.radius||0;
      const prev=b.x;
      if(b.rocket){
        const target=this.nearestEnemy(p);
        if(target&&b.dir*(target.x-b.x)>0){
          const desired=clamp((target.y-42-b.y)*abs(b.vx)/Math.max(abs(target.x-b.x),1),-8,8);
          b.vy=approach(b.vy,desired,.95);
        }
        b.y+=b.vy;
      }
      b.x+=b.vx;
      const board=this.stage.sign;
      if (board && !b.sign && abs(b.x-board.x)<38 && abs(b.y-board.y)<26) {
        b.sign=true;
        b.returned=this.signDir!==b.dir;
        b.vx=this.signDir*18;
        b.dir=this.signDir;
        this.emit('sign',p,{x:b.x,y:b.y,dir:b.dir});
      }
      // Include the gap between the muzzle and shoulder at point blank.
      const tail=b.origin??prev;
      b.origin=null;
      let hit, dist=Infinity;
      for (const q of this.players) {
        if ((q.team===p.team && !(b.returned && q===p)) || !alive(q) ||
            q.y-height(q)>b.y+radius || q.y<b.y-radius) continue;
        const dx=(b.x-q.x)*q.dir;
        if(q.power?.kind==='magnet'&&abs(dx)<104&&b.vx*(q.x-b.x)>0){
          this.reflect(b,q);
          this.emit('parry',q,{x:b.x,y:b.y,dir:b.dir});
          return true;
        }
        // Flash slides under pistol fire but a full ice wave catches it.
        if (!b.ice && q.action==='flash' && q.frame>=3 && q.frame<=12) continue;
        if (!b.ice && q.action==='slide' && q.ground && q.frame>=3 && q.frame<=12 && b.y<q.y-36) continue;
        if (q.action==='pulse' && q.frame>=7 && q.frame<=14 && abs(dx)<114+radius) {
          this.emit('parry',q,{x:b.x,y:b.y,dir:-b.dir});
          return false;
        }
        if ((q.action==='slash' && q.frame>=4 && q.frame<=14 && dx>=-6 && dx<=116 &&
            b.vx*q.dir<0) || (q.action==='spin' && q.frame>=4 && q.frame<=22 && abs(dx)<94) ||
            (q.action==='trick' && q.frame>=4 && q.frame<=17 && abs(dx)<88)) {
          this.reflect(b,q);
          this.emit('parry',q,{x:b.x,y:b.y,dir:b.dir});
          return true;
        }
        if (Math.min(tail,b.x)>q.x+width(q)+radius || Math.max(tail,b.x)<q.x-width(q)-radius) continue;
        if (q.invuln) { this.evaded(q); continue; }
        if (abs(tail-q.x)<dist) { hit=q; dist=abs(tail-q.x); }
      }
      if (!hit) return true;
      if (guarding(hit)) {
        this.counter(hit);
        this.reflect(b,hit);
        return true;
      }
      const [damage,base,growth,angle]=b.rocket?[12,9,10,37]:b.ice?[12,8,11,33]:
        b.reflected?[10,8,12,30]:b.second?[6,6,9.5,24]:[4,2,1,6];
      this.contact(hit,{p,dir:b.dir,damage,base,growth,angle,kind:b.rocket?'rocket':b.ice?'ice':'bullet'});
      return false;
    }

    reflect(b,q) {
      b.dir=-sign(b.vx); b.vx=b.dir*19;
      b.owner=q.id; b.reflected=true; b.life=31; b.returned=false;
      q.connected=true;
      this.freeze=Math.max(this.freeze,3);
    }

    counter(q) {
      q.frame=18;
      q.connected=true;
      q.invuln=9;
      this.freeze=Math.max(this.freeze,3);
      this.emit('counter',q);
    }

    evaded(q) {
      if (q.action!=='dodge' || q.frame>4 || q.perfect===this.tick || q.shield) return;
      q.perfect=this.tick;
      q.frame=5;
      q.evade=18;
      this.slow=9;
      this.emit('perfect',q,{y:q.y-41});
    }

    contact(q,h) {
      if (q.invuln) { this.evaded(q); return; }
      // A held guard takes pressure before spending a Shield pickup charge.
      // Only a successful hit can inflict frost, pulls or other move effects.
      if (q.action==='block') {
        const damage=h.p.power?.kind==='fury'?Math.ceil(h.damage*1.5):h.damage;
        q.guardHP=Math.max(0,q.guardHP-2*damage);
        q.guardFlash=8;
        this.freeze=Math.max(this.freeze,2);
        this.emit('guardHit',q,{attacker:h.p.id,side:-h.dir});
        return;
      }
      if(q.power?.kind==='shield'){
        this.emit('block',q);
        if(--q.power.charges===0)q.power=null;
        return;
      }
      if (guarding(q)) {
        this.counter(q);
        this.contact(h.p,{p:q,dir:sign(h.p.x-q.x)||q.dir,damage:14,
          base:9,growth:15,angle:41,kind:'counter'});
        return;
      }
      const prev=this.hits.get(q);
      if (!prev || prev.damage<h.damage) this.hits.set(q,h);
    }

    hurt(q,{p,dir,damage,base,growth,angle,kind}) {
      if(p.power?.kind==='fury'){damage=Math.ceil(damage*1.5);base*=1.12}
      if(p.power?.kind==='frost')q.chill=114;
      q.damage=Math.min(999,q.damage+damage);
      if (p!==q) { p.dealt+=damage; p.connected=true; }
      // A landed dive rebounds. Trading hits never cancels a launch.
      if (kind==='dive' && !this.hits.has(p)) {
        p.vy=-11.2; p.vx*=.5;
        p.ground=p.rising=false; p.coyote=0;
      }
      // Shorter trajectories at low damage keep combos in reach, then
      // progressively open up to full knockback as the stock wears on.
      const scaling = growth>1 ? .82+.18*Math.min(1,q.damage/90) : 1;
      const launch=(base+growth*q.damage*.01)*scaling*kits[q.kind].launch;
      const speed=this.lavaMode ? Math.min(11,launch*.72) : launch;
      const rad=angle*Math.PI/180;
      q.vx=dir*Math.cos(rad)*speed;
      q.vy=-Math.sin(rad)*speed;
      if (q.ground && q.vy>0) q.vy*=-1.05;
      q.stun=Math.round(this.lavaMode ? 4+speed*.66 : 8+speed*.79);
      if (kind==='tether') {
        // Pull toward the follow-up without snapping the victim onto Roni.
        // The second hit still needs to connect, so a trade can interrupt it.
        q.vx=(p.x+dir*42-q.x)*.09;
        q.vy=-3; q.stun=13;
      }
      if (p!==q) { q.lastHit=p.id; q.lastFrame=this.tick; }
      q.ground=false; q.coyote=0; q.rising=false;
      q.recovery=q.airDodge=true; q.boostCD=0;
      pose(q,'hurt');
      this.freeze=Math.max(this.freeze, Math.min(this.lavaMode?3:9,Math.ceil(damage*.23 + speed*.13)));
      this.emit('hit',q,{x:q.x-dir*12,y:q.y-42,attacker:p.id,dir,vx:q.vx,vy:q.vy,
        power:Math.min(1,speed/26),damage,kind});
    }

    out(p) {
      const attacker=this.tick-p.lastFrame<=280?p.lastHit:-1;
      const killer=this.players.find(q=>q.id===attacker);
      if (killer) killer.kos++;
      p.power=null;p.chill=0;
      p.stocks--;
      p.respawn=p.stocks?76:0;
      this.emit('ko',p,{attacker,vx:p.vx,vy:p.vy,last:!p.stocks});
      p.damage=0;
      this.freeze=Math.max(this.freeze,6);
    }

    // Find a dry landing. When chasing an enemy above us, an intermediate
    // platform can be a better route than jumping directly underneath them.
    landing(p,enemy) {
      let target, best=Infinity;
      for (const deck of this.stage.decks) {
        if (deck.y+55>=this.lavaY) continue;
        const rise=p.y-deck.y;
        if (enemy && (rise<=0 || rise>295)) continue;
        const x=clamp(enemy?enemy.x:p.x,deck.l+40,deck.r-40);
        const gap=abs(x-p.x);
        const cost=enemy ? gap*.6+abs(x-enemy.x)+1.5*abs(deck.y-enemy.y)+2*Math.max(0,gap-180)
          : gap+abs(rise);
        if (cost<best) { target={x,y:deck.y}; best=cost; }
      }
      return target;
    }

    climb(p,target) {
      const dx=target?target.x-p.x:0;
      // Begin braking before reaching a narrow platform.
      const correction=dx-(p.ground?0:p.vx*abs(p.vx)*.6);
      const go={x:abs(correction)>8?sign(correction):0,y:0};
      if (p.ground && abs(dx)>165 && this.lavaY-p.y>22) return go;
      if (p.vy<0) { go.jump=p.rising; return go; }
      if (target && p.y<target.y && (abs(dx)<25 || p.y+p.vy*7<target.y)) return go;
      if (p.airJump || p.coyote) go.jump=!p.held.jump;
      else if (p.recovery && !p.boostCD) { go.special=!p.held.special; go.y=-1; }
      else if (p.airDodge && !p.evade) { go.dodge=true; go.y=-1; }
      return go;
    }

    // Bots use delayed decisions with short commitments. Recovery and
    // survival override attack plans. Only react to visible threats.
    brain(p) {
      const u=p.ai, d=this.difficulty, agent=p.kind==='agent';
      const skater=p.kind==='kipina', bear=p.kind==='karhu';
      const roni=p.kind==='roni', toni=p.kind==='toni';
      const x=p.x, y=p.y, inward=-sign(x);
      const home={x:inward,y:0};
      const main=this.stage.decks[0];
      const room=Math.min(x-main.l,main.r-x);
      if (p.stun) { u.goal=null; return home; }
      if (this.tick < [40,20,6][d]) return {x:0,y:0};
      if (p.ground) u.escaping=false;
      if (y+48+Math.max(p.vy,0)*5>=this.lavaY) u.escaping=true;
      if (u.escaping) {
        u.plan=0; u.goal=null;
        return this.climb(p,this.landing(p));
      }
      if (room<8 || y>4) {
        u.plan=0; u.goal=null;
        if (p.ground) return home;
        const far=room< -90;
        if (p.vy>0 && (y>-27 || far)) {
          if (p.airJump || p.coyote) {
            home.jump=true;
            if (p.held.jump) home.jump=false;
          } else if (p.recovery && !p.boostCD && (!far || y>24)) {
            home.special=!p.held.special; home.y=-1;
          } else if (p.airDodge && y<-8 && far) {
            home.dodge=true;
          }
        } else if (p.vy<0 && p.rising) home.jump=true;
        return home;
      }
      const drop=this.drop;
      if(drop&&!p.power&&this.lavaY>0&&drop.age>30-d*8&&abs(drop.x-x)<475&&abs(drop.y-y)<152){
        if(drop.y<y-54)return this.climb(p,drop);
        return {x:sign(drop.x-x),y:p.ground&&drop.y>y+40?1:0};
      }
      if (u.goal) {
        if (this.tick<u.until && (!p.ground || p.y>u.goal.y)) return this.climb(p,u.goal);
        u.goal=null;
      }
      if (u.plan-->0) {
        return {x:u.x,y:u.y,jump:u.keepJump && p.vy<0,block:u.block};
      }
      let q, dist=Infinity;
      for (const t of this.players) {
        if (!alive(t) || p.team===t.team) continue;
        const score=abs(t.x-x)+abs(t.y-y)*1.3+(t.shield?230:0)+this.random()*42;
        if (score<dist) { q=t; dist=score; }
      }
      if (!q) return {x:abs(x)>120?inward:0,y:0};
      u.plan=Math.floor([13,7,3][d]+this.random()*[11,7,4][d]);
      const dx=q.x-x, dy=q.y-y, gap=abs(dx), toward=sign(dx)||p.dir;
      const go={x:toward,y:0};
      const ready=FREE.has(p.action), near=gap<100, same=abs(dy)<58;
      const danger=this.shots.some(b=>{
        const src=this.players.find(t=>t.id===b.owner);
        return src.team!==p.team && abs(b.y-y+43)<37 && b.vx*(x-b.x)>0 && abs(b.x-x)<215;
      });
      const incoming=q.frame<6 && moves[q.action] && near && same;
      const ahead=toward>0?main.r-x:x-main.l;
      if (dy>70 && p.ground && y<0 && q.y<this.lavaY-48) go.y=1;
      if (ready && p.ground && dy<-168 && gap<405 && !danger) {
        u.goal=this.landing(p,q);
        if (u.goal) {
          u.until=this.tick+90; u.plan=0;
          return this.climb(p,u.goal);
        }
      }
      if (ready && (danger||incoming) && this.random()<[.14,.42,.66][d]) {
        if (p.ground && p.guardHP>=50 && (p.evade || this.random()<.36)) {
          go.block=true; go.x=go.y=0;
          u.plan=danger?19:12;
        }
        else if (bear && this.random()<.71) { go.special=true; go.y=1; }
        else if (roni && danger) { go.special=true; go.y=1; }
        else if (toni && danger && p.ground && ahead>165 && q.kind==='agent') { go.attack=true; go.y=1; }
        else if (skater && danger && !p.evade && ahead>200 && q.kind==='agent') go.special=true;
        else if (skater && danger && this.random()<.54) { go.special=true; go.y=1; }
        else if (p.kind==='artio' && danger && gap>118 && this.random()<.78) go.attack=true;
        else if (!p.evade) go.dodge=true;
        else go.jump=true;
      } else if (ready && dy<-61) {
        if (gap<65 && dy>=(agent?-112:-129)) { go.y=-1; go.attack=true; }
        else if (gap<210 && (p.ground||p.vy>1) && dy<-82) go.jump=true;
      } else if (ready && dy>55 && gap<68 && !p.ground && (!skater||ahead>110)) {
        go.y=1; go.attack=true;
      } else if (ready && this.random()>[.26,.09,.015][d]) {
        const r=this.random();
        if (agent) {
          if (same && gap<63) {
            if (r<.28) { go.y=-1; go.attack=true; }
            else if (r<.88) go.special=true;
            else { go.special=true; go.y=1; }
          } else if (same && gap<460 && !p.gun) go.attack=true;
          else if (gap<190 && r<.19) go.jump=true;
          else if (gap>115 && gap<300 && room>170 && r<.53) go.x=-toward;
        } else if (skater) {
          if (same && gap<95) {
            if (r<.31) { go.special=true; go.y=1; }
            else { go.attack=true; if (r<.49) go.y=-1; }
          } else if (same && gap<220 && ahead>200 && !p.evade && (p.ground||p.airDodge)) {
            go.special=true;
          } else if (gap<240 && p.ground && r<.19) go.jump=true;
        } else if (roni) {
          if (same && gap<92 && r<.38) { go.special=true; go.y=1; }
          else if (same && gap<128 && r<.8) {
            go.attack=true;
            if (gap<62 && r<.49) go.y=-1;
            else if (r<.55) go.y=1;
          } else if (same && gap<171) go.special=true;
          else if (gap<280 && p.ground && r<.65) go.jump=true;
        } else if (toni) {
          if (same && gap<103) {
            if (r<.26) { go.special=true; go.y=1; }
            else { go.attack=true; if (r<.48 && gap<70) go.y=-1; }
          } else if (same && gap<170 && r<.7) go.special=true;
          else if (same && gap<235 && ahead>165 && p.ground) { go.attack=true; go.y=1; }
          else if (gap<300 && p.ground && r<.24) go.jump=true;
        } else if (bear) {
          if (same && gap<108) {
            go.attack=true;
            if (r<.24) go.y=1;
            else if (r<.46) go.y=-1;
          } else if (same && gap<345 && r<.75) go.special=true;
          else if (gap>190 && !p.evade && r<.31) go.dodge=true;
        } else if (same && gap<115+10*d) {
          if (r<.18) go.special=true;
          else { go.attack=true; if (r<.36) go.y=1; }
        } else if (same && gap<260 && r<.24 && p.ground) go.jump=true;
        else if (gap>140 && r<.33 && !p.evade) go.dodge=true;
      } else if (ready && this.random()<.67) go.x=0;
      if (go.x===sign(x) && room<76 && (q.x<main.l || q.x>main.r || q.y>3)) {
        if (!go.attack && !go.special) go.x=0;
        if (go.dodge) { go.x=inward; go.dodge=false; }
      }
      if (p.rising && p.vy<0) go.jump=true;
      u.x=go.x; u.y=go.y; u.keepJump=!!go.jump; u.block=!!go.block;
      if (go.attack || go.special) u.x=gap<80?0:go.x;
      if (agent && go.attack && !go.y && room>180 && gap<335) u.x=-toward;
      if (go.dodge || go.jump) u.plan=Math.min(7,u.plan);
      return go;
    }
  }

  Arena.bounds=classic.bounds;
  Arena.decks=classic.decks;
  Arena.items=items;
  globalThis.Arena=Arena;
})();
