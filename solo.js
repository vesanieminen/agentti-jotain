/* Personal-best replays. The only state shared with the live climb is the
   course seed. Each ghost gets its own lava, inputs, springs and physics. */
(() => {
  'use strict';
  const keys=['jump','attack','special','dodge'];
  // Nine possible directions and four buttons fit in one character. Keep a
  // sample for every step, even when hitstop queues an input for later.
  function pack(input){
    let actions=0;
    for(let i=0;i<keys.length;i++)if(input[keys[i]])actions|=1<<i;
    return String.fromCharCode(64+actions*9+4+Math.sign(input.x||0)+3*Math.sign(input.y||0));
  }
  function unpack(code){
    const n=code-64,mask=Math.floor(n/9);
    const input={x:n%3-1,y:Math.floor(n/3)%3-1};
    for(let i=0;i<keys.length;i++)input[keys[i]]=!!(mask&(1<<i));
    return input;
  }

  // Increment the replay version if solo physics or route generation changes.
  const key=id=>'vaista.solo.v1.'+id;
  const memory=new Map();
  const valid=run=>run && Number.isSafeInteger(run.peak) && run.peak>0 &&
    Number.isSafeInteger(run.seed) && ['artio','agent','kipina','karhu'].includes(run.kind) &&
    typeof run.tape==='string' && /^[\x40-\xcf]+$/.test(run.tape);
  class SoloRun {
    static unpack(code){return unpack(code)}
    static best(id){
      let run=memory.get(id);
      try{
        const saved=JSON.parse(localStorage.getItem(key(id)));
        if(valid(saved)&&(!run||saved.peak>run.peak)){
          memory.set(id,saved);
          run=saved;
        }
      }catch{} // A blocked or full store still supports in-session races.
      return run;
    }

    constructor(game,showGhost=true,rival=null){
      this.id=game.stage.id;
      this.rival=rival;
      this.previous=rival||SoloRun.best(this.id);
      this.tape='';
      this.beatenAt=0;
      const best=this.previous;
      if(best&&(showGhost||rival)){
        this.replay=new Arena({players:[{kind:best.kind}],stage:this.id,mode:3,seed:best.seed});
        this.ghost=this.replay.players[0];
      }
    }

    track(game,input){
      if(this.finished)return;
      const p=game.players[0];
      if(this.replay&&!this.replay.done){
        const code=this.previous.tape.charCodeAt(this.tape.length);
        if(Number.isFinite(code))this.replay.step([unpack(code)]);
        else this.ghost=null;
      }
      this.tape+=pack(input);
      if(this.previous&&!this.beatenAt&&p.bestHeight>this.previous.peak)this.beatenAt=game.tick;
      if(!game.done)return;
      this.finished=true;
      // Re-read in case a second tab set a higher score during this run.
      game.newRecord=p.bestHeight>(SoloRun.best(this.id)?.peak||0);
      if(!game.newRecord)return;
      const run={kind:p.kind,seed:game.seed,peak:p.bestHeight,tape:this.tape};
      memory.set(this.id,run);
      try{localStorage.setItem(key(this.id),JSON.stringify(run))}
      catch{this.sessionOnly=true}
    }
  }
  globalThis.SoloRun=SoloRun;
})();
