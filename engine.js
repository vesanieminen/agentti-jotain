/* VÄISTÄ! — fixed 60 Hz simulation. Pixel coordinates use the bridge deck as y=0.
   No renderer, clock or DOM dependencies. To replay a match, reuse its seed
   and feed the same sequence of held button states into Arena.step().
   Buttons are {x,y,jump,attack,special,dodge}, indexed by player id.
   Read events once after each call, including any hitstop frames. */
(() => {
  'use strict';
  const abs = Math.abs, sign = Math.sign;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const approach = (x, target, amount) => x + clamp(target - x, -amount, amount);
  const DEAD = {left:-640, right:640, top:-490, bottom:325};
  const SIDE = 128, EDGE = 400;
  const decks = [{l:-400,r:400,y:0}, {l:-373,r:-227,y:-SIDE}, {l:227,r:373,y:-SIDE}];
  const FREE = new Set(['idle','run','jump','fall']);
  const LENGTH = {dodge:17, smoke:20, slash:25, shoot:23, slam:32, kick:24,
    upper:25, spin:35, combo:29, hook:28, boost:25};
  const cooldowns = ['gun','evade','invuln','drop','boostCD','signCD','shield'];
  const keys = ['jump','dodge','attack','special'];
  const alive = p => p.stocks > 0 && !p.respawn;
  const width = p => p.kind === 'artio' ? 18 : 17;
  const height = p => p.kind === 'artio' ? 80 : 78; // cone tip is decorative

  // Active frames, strike box relative to feet, damage, initial launch speed,
  // scaling per 100% and launch angle in degrees. Each phase can hit once.
  const moves = {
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
    boost: [[1,8,-33,33,-12,73, 10,8,11,-77]]
  };
  const attackSounds = {slash:'slash',upper:'slash',kick:'combo',hook:'hook',boost:'boost',
    spin:'spin',combo:'combo',smoke:'smoke',dodge:'dodge'};

  function pose(p, action) {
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
      queued:{},held:{},control:{x:0,y:0},tagged:new Set(),ai:{plan:0,x:0,y:0}});
    for (const k of cooldowns) p[k] = 0;
    pose(p,'idle');
  }

  class Arena {
    constructor({players,stocks=3,seconds=180,difficulty=1,seed}={}) {
      this.seed = seed ?? Math.floor(Math.random() * 4294967296);
      this.rng = this.seed >>> 0;
      this.time = Math.round(seconds * 60);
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
      this.players = players.map((cfg,index)=>({
        id:cfg.id ?? index, kind:cfg.kind, team:cfg.team ?? index, cpu:!!cfg.cpu,
        stocks:cfg.stocks ?? stocks,kos:0, dealt:0
      }));
      // Start allies together, with up to four humans on one team.
      const teams = new Set(this.players.map(p=>p.team));
      const groups = [[],[]];
      this.players.forEach((p,i)=>{
        const side = teams.size===2 ? Number(p.team!==this.players[0].team) : i%2;
        groups[side].push(p);
      });
      groups.forEach((group,i)=>{
        const xs = group.length<3 ? [152,300] : [82,300,256,166];
        group.forEach((p,j)=>body(p,(i?1:-1)*xs[j],j===1?-SIDE:0));
      });
    }

    random() {
      this.rng = (Math.imul(this.rng,1664525) + 1013904223) >>> 0;
      return this.rng / 4294967296;
    }
    emit(type,p,extra) {
      this.events.push({type,id:p.id,x:p.x,y:p.y,dir:p.dir,...extra});
    }

    // Buffer edges, including taps during hitstop. The button pressed at the
    // same moment as a direction keeps that direction even if released early.
    sample(p,input) {
      const x = sign(input.x || 0), y = sign(input.y || 0);
      p.control = {x,y};
      for (const k of keys) {
        if (input[k] && !p.held[k]) p.queued[k] = {x,y,left:k==='jump'?8:6};
        p.held[k] = !!input[k];
      }
    }

    step(inputs=[]) {
      this.events = [];
      if (this.done) return;
      for (const p of this.players) {
        if (alive(p) && !p.cpu) this.sample(p,inputs[p.id]||{});
      }
      if (this.freeze>0) { this.freeze--; return; }
      if (this.slow>0 && this.slow-- % 2) return;
      this.tick++;
      this.time--;
      if (this.signTimer) this.signTimer--;
      for (const p of this.players) {
        if (!p.stocks) continue;
        if (p.respawn && !--p.respawn) {
          const x = (p.id%2 ? 1 : -1) * (70+Math.floor(p.id/2)*93);
          body(p,x,-222);
          p.ground=false; p.coyote=0;
          p.shield=110; p.invuln=110;
          this.emit('respawn',p);
        }
        if (p.cpu && alive(p)) this.sample(p,this.brain(p));
      }
      this.hits = new Map();
      for (const p of this.players) if (alive(p)) this.move(p);
      // Resolve all contacts using one common snapshot. Both players can
      // connect on the same tick, independent of order in the player list.
      for (const p of this.players) if (alive(p)) this.melee(p);
      this.shots = this.shots.filter(b=>this.bullet(b));
      for (const [q,h] of this.hits) this.hurt(q,h);
      for (const p of this.players) {
        if (alive(p) && (p.x<DEAD.left || p.x>DEAD.right || p.y<DEAD.top || p.y>DEAD.bottom))
          this.out(p);
      }
      const teams = new Set(this.players.filter(p=>p.stocks>0).map(p=>p.team));
      if (teams.size<=1 || !this.time) {
        this.done=true;
        const scores = [...teams].map(team=>{
          const ps=this.players.filter(p=>p.team===team);
          return {team,lives:ps.reduce((s,p)=>s+p.stocks,0),
            damage:ps.reduce((s,p)=>s+(p.stocks?p.damage:0),0)};
        }).sort((a,b)=>b.lives-a.lives || a.damage-b.damage);
        const [a,b]=scores;
        if (a && (!b || a.lives!==b.lives || a.damage!==b.damage)) this.winner=a.team;
      }
    }

    act(p) {
      const {x,y} = p.control;
      const agent = p.kind==='agent';
      const q = p.queued;
      if (q.dodge && !p.evade && (p.ground || p.airDodge)) {
        const d=q.dodge;
        delete q.dodge;
        if (d.x) p.dir=d.x;
        pose(p,'dodge');
        p.invuln=Math.max(p.invuln,10);
        p.evade=32;
        p.vx=p.dir*(agent?11:10);
        if (!p.ground) {
          p.airDodge=false;
          const mag=Math.hypot(d.x,d.y)||1;
          p.vx=(d.x||(!d.y?p.dir:0))*10/mag;
          p.vy=d.y*10/mag;
        }
        this.emit('dodge',p);
        return;
      }
      if (q.jump && (p.ground || p.coyote || p.airJump)) {
        const first=p.ground || p.coyote;
        delete q.jump;
        if (!first) p.airJump=false;
        p.ground=false; p.coyote=0;
        p.rising=true; p.vy=first?-16.6:-15.3;
        p.vx=x?approach(p.vx,x*7.5,2.4):p.vx;
        pose(p,'jump');
        this.emit('jump',p,{double:!first});
      }
      const s=q.special;
      const a=q.attack || (p.held.attack && !p.cpu ? {x,y} : null);
      let action='';
      if (s) {
        if (s.y<0) {
          if (!p.boostCD && (p.ground||p.recovery)) action=agent?'boost':'hook';
        } else if (s.y>0) {
          if (!agent) action='slam';
          else if (!p.evade && (p.ground||p.airDodge)) action='smoke';
        } else action=agent?'combo':'spin';
        if (action) delete q.special;
      }
      if (!action && a) {
        if (a.y<0) action='upper';
        else if (a.y>0) action=agent?'kick':'slam';
        else if (!agent || !p.gun) action=agent?'shoot':'slash';
        if (action) delete q.attack;
      }
      if (!action) return;
      if (p.shield) { p.invuln=0; p.shield=0; }
      p.dir=(s||a).x||x||p.dir;
      pose(p,action);
      if (action==='shoot') p.gun=35;
      if (action==='slash' || action==='combo') p.vx+=p.dir*2.7;
      if (action==='kick') p.vx=p.dir*7;
      if (action==='smoke') {
        p.vx=14*p.dir;
        p.vy=0; p.evade=40; p.invuln=13;
        if (!p.ground) p.airDodge=false;
      }
      if (action==='boost'||action==='hook') {
        p.ground=false; p.coyote=0; p.rising=false; p.recovery=false;
        p.boostCD=35;
        p.vx=3.5*p.dir; p.vy=agent?-17.8:-16.9;
        if (!agent && abs(p.x)>=386 && abs(p.x)<527 && p.y>28 && p.y<191) {
          p.hook = {x:sign(p.x)*EDGE,y:0};
          p.dir=-sign(p.x);
          p.invuln=Math.max(p.invuln,6);
        }
      }
      if (attackSounds[action]) this.emit(attackSounds[action],p);
    }

    move(p) {
      const agent=p.kind==='agent', {x,y}=p.control;
      for (const k of cooldowns) if (p[k]) p[k]--;
      if (p.stun) p.stun--;
      if (p.coyote && !p.ground) p.coyote--;
      p.frame++;
      if ((p.action==='hurt' && !p.stun) || p.frame>=LENGTH[p.action]) pose(p,'idle');
      // A directional strike on a suspended platform should land on it.
      // Only a down input without an action drops through.
      if (FREE.has(p.action) && p.ground && p.y===-SIDE && y>0 &&
          !p.queued.jump && !p.queued.attack && !p.queued.special && !p.held.attack) {
        p.drop=12; p.ground=false; p.coyote=0;
        p.y+=1; p.vy=2;
      }
      // Successful strikes may be jump- or dodge-cancelled during recovery.
      const cancel = (p.connected && p.frame>=LENGTH[p.action]-7 && (p.queued.jump || p.queued.dodge)) ||
         (p.action==='dodge' && this.tick-p.perfect<12 && p.frame>=8);
      if (FREE.has(p.action) || cancel) this.act(p);
      for (const k of keys) if (p.queued[k] && --p.queued[k].left===0) delete p.queued[k];

      const state=p.action, t=p.frame, free=FREE.has(state);
      if (free && x) p.dir=x;
      if (state==='shoot' && (t===2 || t===9)) {
        const b={owner:p.id,x:p.x+58*p.dir,y:p.y-51,dir:p.dir,vx:15*p.dir,vy:0,
          life:33,reflected:false,second:t===9,sign:false,returned:false};
        this.shots.push(b);
        p.vx-=p.dir*1.35;
        this.emit('shoot',p,{x:b.x,y:b.y,second:b.second});
      }
      if (state==='slam' && t===10) this.emit('slam',p);
      if (state==='combo' && (t===9 || t===16)) {
        this.emit('combo',p);
        p.vx+=p.dir*2.7;
      }

      if (p.stun) {
        // Directional influence. Reduce knockback by leaning back, or drift
        // out of a juggle without cancelling the momentum of a big launch.
        p.vx=p.vx*.985 + x*.145;
        p.vy+=.56 + y*.07;
      } else if (p.hook && abs(p.x)>EDGE-8 && p.y>-28) {
        p.vx=clamp((p.hook.x+p.dir*22-p.x)*.18,-15,15);
        p.vy=-clamp((p.y+45)*.15,10,18);
      } else if ((state==='dodge'||state==='smoke')&&t<11) {
        p.vx*=.974;
        if (!p.ground) p.vy*=.974;
      } else {
        if (p.hook) p.hook=null;
        if (p.rising && p.vy<-8 && !p.held.jump) p.vy=-8;
        if (p.vy>=-8) p.rising=false;
        const speed = (agent?8.2:7.55) * (free ? 1 : state==='spin' ? .72 : .48);
        let accel = p.ground ? (x?1.85:2.05) : (x ? .82 : .4);
        if (!free) accel*=.58;
        p.vx=approach(p.vx,x*speed,accel);
        p.vy+=.76;
        if (free && y>0 && !p.ground && p.vy>0) p.vy=Math.max(13,p.vy);
        if ((state==='kick' && t>=4 && t<14) || (state==='slam' && t>=7 && t<17))
          p.vy=Math.max(17,p.vy);
      }
      // Only a launch can knock a player out through the top. Ease out a
      // double jump chained into an upwards special near the upper boundary.
      if (!p.stun && p.vy<0) p.vy=Math.max(p.vy,-Math.max(0,p.y-DEAD.top-60)*.15);
      p.vy=Math.min(p.vy,20);
      const oldY=p.y, was=p.ground;
      p.x+=p.vx; p.y+=p.vy; p.ground=false;
      for (const floor of decks) {
        if (p.drop && floor.y<0) continue;
        if (p.x<floor.l-5 || p.x>floor.r+5 || oldY>floor.y || p.y<floor.y || p.vy<0) continue;
        p.y=floor.y; p.ground=true; p.coyote=6;
        p.airDodge=p.airJump=p.recovery=true;
        if (!was && p.vy>3) this.emit('land',p,{power:Math.min(1,p.vy/16)});
        if (!was && state==='slam' && t>7 && t<18) p.frame=10;
        p.vy=0;
        break;
      }
      if (free) {
        const next=p.ground?(abs(p.vx)>1?'run':'idle'):(p.vy<0?'jump':'fall');
        if (next!==p.action) pose(p,next);
      }
      if (p.stun && !p.signCD && abs(p.x+300)<46 && abs(p.y+126)<40) {
        p.vx=this.signDir*clamp(Math.hypot(p.vx,p.vy)*1.12,12,26);
        p.vy=-8; p.signCD=32;
        this.emit('sign',p,{dir:this.signDir,x:-300,y:-169});
      }
    }

    melee(p) {
      const ms=moves[p.action];
      if (!ms) return;
      const i=ms.findIndex(m=>p.frame>=m[0] && p.frame<=m[1]);
      if (i===-1) return;
      let [,,left,right,top,bottom,damage,base,growth,angle] = ms[i];
      if (p.action==='slam' && p.ground) { left=-91; right=110; }
      if (!this.signTimer && (-300-p.x)*p.dir>=left-29 && (-300-p.x)*p.dir<=right+29 &&
        p.y+top<=-148 && p.y+bottom>=-188) {
        this.signDir*=-1; this.signTimer=38;
        this.emit('sign',p,{dir:this.signDir,x:-300,y:-169,flip:true});
      }
      const launcher=p.action==='upper' && p.kind==='agent';
      if (launcher) { right=50; top=-112; }
      for (const q of this.players) {
        if (!alive(q) || p.team===q.team || p.tagged.has(i*8+q.id)) continue;
        const rel=(q.x-p.x)*p.dir;
        if (rel<left-width(q) || rel>right+width(q) || q.y<p.y+top || q.y-height(q)>p.y+bottom) continue;
        p.tagged.add(i*8+q.id);
        const dir=rel<0 && left<-10?-p.dir:p.dir;
        this.contact(q,{p,dir,damage,base,growth,angle,kind:p.action});
      }
    }

    bullet(b) {
      const p=this.players.find(q=>q.id===b.owner);
      if (--b.life<=0) return false;
      const prev=b.x;
      b.x+=b.vx;
      if (!b.sign && abs(b.x+300)<38 && abs(b.y+169)<26) {
        b.sign=true;
        b.returned=this.signDir!==b.dir;
        b.vx=this.signDir*18;
        b.dir=this.signDir;
        this.emit('sign',p,{x:b.x,y:b.y,dir:b.dir});
      }
      let hit, dist=Infinity;
      for (const q of this.players) {
        if ((q.team===p.team && !(b.returned && q===p)) || !alive(q) || q.y-height(q)>b.y || q.y<b.y) continue;
        const dx=(b.x-q.x)*q.dir;
        if ((q.action==='slash' && q.frame>=4 && q.frame<=14 && dx>=-6 && dx<=116 &&
            b.vx*q.dir<0) || (q.action==='spin' && q.frame>=4 && q.frame<=22 && abs(dx)<94)) {
          b.dir=-sign(b.vx); b.vx=b.dir*19;
          b.owner=q.id; b.reflected=true; b.life=31; b.returned=false;
          q.connected=true;
          this.emit('parry',q,{x:b.x,y:b.y,dir:b.dir});
          this.freeze=Math.max(this.freeze,3);
          return true;
        }
        // Spawn the projectile at the muzzle, but cover the point-blank
        // space between barrel and shoulder on the first frame as well.
        const tail=b.life===32?prev-sign(b.vx)*58:prev;
        if (Math.min(tail,b.x)>q.x+width(q) || Math.max(tail,b.x)<q.x-width(q)) continue;
        if (q.invuln) { this.evaded(q); continue; }
        if (abs(tail-q.x)<dist) { hit=q; dist=abs(tail-q.x); }
      }
      if (!hit) return true;
      const [damage,base,growth,angle]=b.reflected?[10,8,12,30]:b.second?[6,6,9.5,24]:[4,2,1,6];
      this.contact(hit,{p,dir:b.dir,damage,base,growth,angle,kind:'bullet'});
      return false;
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
      const prev=this.hits.get(q);
      if (!prev || prev.damage<h.damage) this.hits.set(q,h);
    }

    hurt(q,{p,dir,damage,base,growth,angle,kind}) {
      q.damage=Math.min(999,q.damage+damage);
      if (p!==q) { p.dealt+=damage; p.connected=true; }
      // Shorter trajectories at low damage keep combos in reach, then
      // progressively open up to full knockback as the stock wears on.
      const scaling = growth>1 ? .82+.18*Math.min(1,q.damage/90) : 1;
      const speed=(base+growth*q.damage*.01)*scaling*(q.kind==='artio' ? .975 : 1.01);
      const rad=angle*Math.PI/180;
      q.vx=dir*Math.cos(rad)*speed;
      q.vy=-Math.sin(rad)*speed;
      if (q.ground && q.vy>0) q.vy*=-1.05;
      q.stun=Math.round(8+speed*.79);
      if (p!==q) { q.lastHit=p.id; q.lastFrame=this.tick; }
      q.ground=false; q.coyote=0; q.rising=false;
      q.recovery=q.airDodge=true; q.boostCD=0;
      pose(q,'hurt');
      this.freeze=Math.max(this.freeze, Math.min(9,Math.ceil(damage*.23 + speed*.13)));
      this.emit('hit',q,{x:q.x-dir*12,y:q.y-42,attacker:p.id,dir,vx:q.vx,vy:q.vy,
        power:Math.min(1,speed/26),damage,kind});
    }

    out(p) {
      const attacker=this.tick-p.lastFrame<=280?p.lastHit:-1;
      const killer=this.players.find(q=>q.id===attacker);
      if (killer) killer.kos++;
      p.stocks--;
      p.respawn=p.stocks?76:0;
      this.emit('ko',p,{attacker,vx:p.vx,vy:p.vy,last:!p.stocks});
      p.damage=0;
      this.freeze=Math.max(this.freeze,6);
    }

    // Bots use delayed decisions with short commitments. Recovery and
    // survival override attack plans. Only react to visible threats.
    brain(p) {
      const u=p.ai, d=this.difficulty, agent=p.kind==='agent';
      const x=p.x, y=p.y, inward=-sign(x);
      const home={x:inward,y:0};
      if (p.stun) return home;
      if (this.tick < [40,20,6][d]) return {x:0,y:0};
      if (abs(x)>EDGE-8 || y>4) {
        u.plan=0;
        if (p.ground) return home;
        const far=abs(x)>EDGE+90;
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
      if (u.plan-->0) {
        return {x:u.x,y:u.y,jump:u.keepJump && p.vy<0};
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
      if (dy>70 && p.ground && y===-SIDE) go.y=1;
      if (ready && (danger||incoming) && this.random()<[.14,.42,.66][d]) {
        if (!agent && danger && gap>118 && this.random()<.78) go.attack=true;
        else if (!p.evade) go.dodge=true;
        else go.jump=true;
      } else if (ready && dy<-61) {
        if (gap<65 && dy>-128) { go.y=-1; go.attack=true; }
        else if (gap<210 && (p.ground||p.vy>1) && dy<-82) go.jump=true;
      } else if (ready && dy>55 && gap<68 && !p.ground) {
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
          else if (gap>115 && gap<300 && abs(x)<230 && r<.53) go.x=-toward;
        } else if (same && gap<115+10*d) {
          if (r<.18) go.special=true;
          else { go.attack=true; if (r<.36) go.y=1; }
        } else if (same && gap<260 && r<.24 && p.ground) go.jump=true;
        else if (gap>140 && r<.33 && !p.evade) go.dodge=true;
      } else if (ready && this.random()<.67) go.x=0;
      if (go.x===sign(x) && abs(x)>324 && (abs(q.x)>EDGE || q.y>3)) {
        if (!go.attack && !go.special) go.x=0;
        if (go.dodge) { go.x=inward; go.dodge=false; }
      }
      u.x=go.x; u.y=go.y; u.keepJump=!!go.jump || (p.rising && p.vy<0);
      if (go.attack || go.special) u.x=gap<80?0:go.x;
      if (agent && go.attack && !go.y && abs(x)<220 && gap<335) u.x=-toward;
      if (go.dodge || go.jump) u.plan=Math.min(7,u.plan);
      return go;
    }
  }

  Arena.bounds=DEAD;
  Arena.decks=decks;
  globalThis.Arena=Arena;
})();
