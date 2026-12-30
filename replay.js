/* Shareable solo climbs. Keep the v1 course, fighter and input mappings
   stable so an old challenge still identifies exactly the same run. */
(() => {
  'use strict';
  const stages=['pasila','linna','maki','satama'];
  const fighters=['artio','agent','kipina','karhu','roni','toni'];
  const version=1, header=12, maxSteps=12000, maxCode=24000;
  const validName=name=>typeof name==='string' && name.length<=14 &&
    name===name.trim() && /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]+$/.test(name) && /[^ _-]/.test(name);
  const uint32=n=>Number.isInteger(n) && n>=0 && n<=0xffffffff;

  function check({stage,kind,seed,tape,peak,name}){
    if(!stages.includes(stage) || !fighters.includes(kind) || !validName(name) ||
       !uint32(seed) || !uint32(peak) || !peak || typeof tape!=='string' ||
       tape.length>maxSteps || !/^[\x40-\xcf]+$/.test(tape))throw Error('Invalid run');
  }

  // Adler-32 catches accidental link corruption. Only replaying the inputs
  // establishes that the claimed height and finish are possible.
  function checksum(bytes){
    let a=1,b=0;
    for(const n of bytes){a=(a+n)%65521;b=(b+a)%65521}
    return b*65536+a;
  }

  function encode(stage,{kind,seed,tape,peak},name){
    check({stage,kind,seed,tape,peak,name});
    // Header, Latin-1 display name, compressed samples, checksum.
    const bytes=new Uint8Array(header+name.length+tape.length+4);
    const view=new DataView(bytes.buffer);
    bytes.set([version,stages.indexOf(stage),fighters.indexOf(kind),name.length]);
    view.setUint32(4,seed);
    view.setUint32(8,peak);
    let pos=header;
    for(const ch of name)bytes[pos++]=ch.charCodeAt(0);
    // Values 0–143 are literal input samples. Values 144–255 repeat the
    // previous sample 1–112 more times. Even noisy input never expands.
    for(let i=0;i<tape.length;){
      const sample=tape[i++];
      bytes[pos++]=sample.charCodeAt(0)-64;
      while(tape[i]===sample){
        const start=i;
        while(i-start<112 && tape[i]===sample)i++;
        bytes[pos++]=143+i-start;
      }
    }
    view.setUint32(pos,checksum(bytes.subarray(0,pos)));
    return btoa(String.fromCharCode(...bytes.subarray(0,pos+4)))
      .replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  function decode(code){
    if(typeof code!=='string' || code.length<24 || code.length>maxCode ||
       !/^[A-Za-z0-9_-]+$/.test(code))throw Error('Invalid challenge');
    const data=atob(code.replace(/-/g,'+').replace(/_/g,'/'));
    const bytes=Uint8Array.from(data,ch=>ch.charCodeAt(0));
    const view=new DataView(bytes.buffer);
    const end=bytes.length-4,first=header+bytes[3];
    if(bytes[0]!==version || first>=end || bytes[3]>14 ||
       view.getUint32(end)!==checksum(bytes.subarray(0,end)))throw Error('Invalid challenge');
    let tape='',last='';
    for(let i=first;i<end;i++){
      const n=bytes[i],count=n<144?1:n-143;
      if(n<144)last=String.fromCharCode(n+64);
      if(!last || tape.length+count>maxSteps)throw Error('Invalid input tape');
      tape+=last.repeat(count);
    }
    const run={stage:stages[bytes[1]],kind:fighters[bytes[2]],seed:view.getUint32(4),
      peak:view.getUint32(8),name:data.slice(header,first),tape};
    // Also rejects alternate run encodings and non-zero base64 padding bits.
    if(encode(run.stage,run,run.name)!==code)throw Error('Invalid challenge');
    return run;
  }

  function verify(run){
    check(run);
    const {stage,kind,seed,tape,peak}=run;
    const game=new Arena({players:[{kind}],stage,mode:3,seed});
    for(let i=0;i<tape.length;i++){
      if(game.done)throw Error('Extra input after finish');
      game.step([SoloRun.unpack(tape.charCodeAt(i))]);
    }
    if(!game.done || game.players[0].bestHeight!==peak)throw Error('Run does not match replay');
    return run;
  }
  globalThis.Replay={encode,decode,verify,validName};
})();
