/* Lava race. Platform layout has its own random stream. Changing how many
   opponents think or fight never changes the route for a given arena and seed. */
(() => {
  'use strict';
  const {min,max,abs,round,sign}=Math;
  const clamp=(n,lo,hi)=>min(hi,max(lo,n));
  const starts=[[],[0],[-260,260],[-260,0,260],[-280,-90,90,280]];
  const salt={pasila:0x91cf47,linna:0x12d55d,maki:0x64ed48,satama:0xcc2565};
  const cadence={pasila:10,linna:8,maki:9,satama:11};

  class LavaRun {
    constructor(game,body) {
      this.rng=(game.seed^salt[game.stage.id])>>>0;
      this.nextSpring=4;
      this.row=0;
      this.top=0;
      this.surge=0;
      this.lost=[];
      game.time=0;
      game.solo=game.players.length===1;
      game.lavaY=140;
      game.lavaSpeed=game.naturalSpeed=.48;
      game.heat=0;
      game.stage={...game.stage,sign:null,decks:[{l:-400,r:400,y:0}],
        bounds:{left:-380,right:380,top:-Infinity,bottom:140}};
      game.players.forEach((p,i)=>{
        body(p,starts[game.players.length][i],0);
        p.stocks=1; p.team=p.id; p.bestHeight=0;
      });
      this.extend(game.stage,0);
    }

    roll(n) {
      this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;
      return Math.floor(this.rng/4294967296*n);
    }

    // Each venue starts with a forgiving landing for every spawn. Beyond
    // that, rows are [center, half-width] pairs, all within a full jump.
    layout(id,level) {
      if (this.row===1) return [[-272,102],[0,122],[272,102]];
      // Periodically bring the two routes together, then split them again.
      // No lane lets a stationary player climb forever by tapping jump.
      const period=cadence[id], turn=this.row%period;
      if (turn===period-3) return [[-115,77],[115,77]];
      if (turn===period-2) return [[-290,80],[290,80]];
      if (id==='linna') {
        // Twin ramparts, then a broad central keep flanked by narrow towers.
        const x=184+this.roll(38), w=114-level;
        if (this.row%2===0) return [[-x,w],[x,w]];
        return [[-287,80-level],[this.roll(41)-20,133-level],[287,80-level]];
      }
      if (id==='satama') {
        // Alternating long quays and shorter cargo lifts.
        const dir=this.row%2===0?1:-1;
        const long=[dir*(213+this.roll(31)),135-level];
        const short=[-dir*(123+this.roll(50)),91-level];
        return dir===1?[short,long]:[long,short];
      }
      // Linnanmäki's track sweeps from side to side and has more springs.
      // Pasila mixes offset pairs and triple platforms.
      const coaster=id==='maki';
      const three=coaster?this.row%3===0:this.row>2 && this.roll(5)<2;
      const mid=coaster?[-52,-23,34,52,23,-34][this.row%6]:this.roll(81)-40;
      const outer=256+this.roll(27);
      const centers=three?[-outer,mid,outer]:[mid-160-this.roll(39),mid+160+this.roll(39)];
      return centers.map(x=>[x,(three?85:98)+this.roll(14)-level]);
    }

    extend(stage,highest) {
      while (this.top>highest-1200) {
        this.row++;
        const level=min(16,this.row-1);
        this.top-=this.row===1?108:102+level+this.roll(22);
        const sections=this.layout(stage.id,level);
        let spring=-1;
        if (this.row===this.nextSpring) {
          spring=this.roll(sections.length);
          this.nextSpring+=stage.id==='maki'?3+this.roll(3):4+this.roll(4);
        }
        sections.forEach(([x,half],i)=>{
          const deck={l:x-half,r:x+half,y:this.top};
          if (i===spring) deck.spring=true;
          stage.decks.push(deck);
        });
      }
    }

    advance(game) {
      const {tick,stage}=game;
      let highest=0;
      for (const p of game.players) if (p.stocks) highest=min(highest,p.y);
      // The base pace keeps accelerating. A smooth temporary boost limits
      // separation after a spring launch without immediately drowning a rival.
      game.naturalSpeed=.48+tick*.001+tick*tick*.00000006;
      game.heat=clamp((game.naturalSpeed-.48)/3.5,0,1);
      const excess=max(0,game.lavaY-highest-525);
      this.surge+=(excess*.023-this.surge)*.075;
      game.lavaSpeed=game.naturalSpeed+this.surge;
      game.lavaY-=game.lavaSpeed;
      this.extend(stage,highest);
      const decks=stage.decks;
      while (decks[1] && decks[1].y>game.lavaY+150) decks.splice(1,1);
      this.lost.length=0;
      // The line reaches standing fighters before they can take another step.
      for (const p of game.players) if (p.stocks && p.y>=game.lavaY) this.melt(game,p);
    }

    melt(game,p) {
      const attacker=game.tick-p.lastFrame<=150?p.lastHit:-1;
      const killer=game.players.find(q=>q.id===attacker);
      if (killer) killer.kos++;
      p.stocks=0; p.y=game.lavaY; p.fellAt=game.tick;
      this.lost.push(p);
      game.emit('melt',p,{attacker,last:true});
      game.freeze=max(game.freeze,5);
    }

    resolve(game) {
      const survivors=[];
      for (const p of game.players) if (p.stocks) {
        p.bestHeight=max(p.bestHeight,round(-p.y));
        if (p.y>=game.lavaY) this.melt(game,p);
        else survivors.push(p);
      }
      if (game.solo) {
        game.done=!survivors.length;
        return;
      }
      if (survivors.length>1) return;
      game.done=true;
      if (survivors.length) game.winner=survivors[0].team;
      else {
        // Only entrants still alive at the beginning of this tick can win.
        const peak=max(...this.lost.map(p=>p.bestHeight));
        const tied=this.lost.filter(p=>p.bestHeight===peak);
        if (tied.length===1) game.winner=tied[0].team;
      }
    }

    // Aim a few steps inside the edge. For airborne recovery, estimate the
    // apex from gravity and choose the highest landing within steering range.
    target(game,p,rise,air=false,aim=p.x) {
      let chosen, best=Infinity;
      for (const deck of game.stage.decks) {
        const up=p.y-deck.y;
        if ((!air && up<=0) || up>rise || deck.y>=game.lavaY-12) continue;
        const x=clamp(aim,deck.l+40,deck.r-40);
        const cost=abs(x-p.x)*.55+abs(x-aim)*.6+abs(rise-up)*1.3-(deck.spring?55:0);
        if (cost<best) { best=cost; chosen={x,y:deck.y}; }
      }
      return chosen;
    }

    brain(game,p) {
      const a=p.ai,d=game.difficulty;
      const margin=game.lavaY-p.y;
      if (p.stun) { a.target=null; a.ready=false; return {x:-sign(p.vx)}; }
      if (p.ground && !a.ready) {
        a.ready=true;
        const start=game.tick===1;
        a.pause=(start?[70,48,28]:[33,18,6])[d]+Math.floor(game.random()*[26,20,10][d]);
        a.reaction=[18,9,3][d];
        const skip=!start && game.random()<[.03,.12,.38][d];
        const aim=!start && game.random()<.5 ? p.x-clamp(p.x,-152,152) : p.x;
        a.target=this.target(game,p,skip?293:156,false,aim);
        if (game.tick>max(120,a.cooldown||0) && margin>85+game.lavaSpeed*35 &&
            game.random()<[.12,.25,.38][d]) {
          const enemy=game.players.find(q=>q!==p && q.stocks && abs(q.y-p.y)<42 &&
            abs(q.x-p.x)<(p.kind==='agent'?240:98));
          if (enemy) {
            a.cooldown=game.tick+120;
            a.pause=max(a.pause,21);
            return {x:sign(enemy.x-p.x),attack:true};
          }
        }
      }
      if (p.ground && a.pause>0) {
        a.pause--;
        a.reaction--;
        if (a.reaction>=0 || margin>game.lavaSpeed*10+12) return {};
      }
      if (!p.ground) {
        a.ready=false;
        if (!a.target || a.target.y>=game.lavaY || a.target.y-p.y>165) {
          const v=min(0,p.vy);
          a.target=this.target(game,p,max(0,v*v/1.52+v/2-5),true);
        }
      }
      const dx=a.target?a.target.x-p.x:0;
      const correction=dx-(p.ground?0:p.vx*abs(p.vx)*.43);
      const go={x:abs(correction)>7?sign(correction):0};
      if (p.ground && abs(dx)>160 && margin>game.lavaSpeed*12+20) return go;
      if (p.vy<0) { go.jump=p.rising; return go; }
      if (a.target && p.y<a.target.y && (abs(dx)<28 || p.y+p.vy*7<a.target.y)) return go;
      if (p.airJump || p.coyote) go.jump=!p.held.jump;
      else if (p.recovery && !p.boostCD) { go.special=!p.held.special; go.y=-1; }
      else if (p.airDodge && !p.evade) { go.dodge=true; go.y=-1; }
      return go;
    }
  }
  globalThis.LavaRun=LavaRun;
})();
