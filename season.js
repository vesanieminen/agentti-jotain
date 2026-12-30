// The game and score service use the same Monday UTC boundary and course.
// Each arena gets a fresh seed even when the previous week's best is higher.
(() => {
  'use strict';
  const duration=7*86400000,epoch=Date.UTC(1970,0,5);
  const start=(time=Date.now())=>epoch+Math.floor((time-epoch)/duration)*duration;
  const offsets={pasila:0,linna:1,maki:2,satama:3};
  function seed(stage,week){
    const round=(week-epoch)/duration;
    return Math.imul(round*4+offsets[stage]+1,0x9e3779b1)>>>0;
  }
  // Use UTC offline and correct a mis-set device clock on a weekly fetch.
  let offset=0;
  const now=()=>Date.now()+offset;
  function sync(serverTime){
    if(Number.isSafeInteger(serverTime))offset=serverTime-Date.now();
  }
  globalThis.Season={start,seed,duration,now,sync,current:()=>start(now())};
})();
