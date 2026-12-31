'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context={};
vm.runInNewContext(fs.readFileSync(require.resolve('../touch-layout.js'),'utf8'),context);
const {mode,point,record,place,separate,createStore}=context.TouchLayout;
const key='vaista.touch.v1';
const box={x:44,y:12,w:720,h:320},base={x:130,y:258,size:80};

function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}

test('touch layout follows the dimensions of the playable stage',()=>{
  assert.equal(mode(390,844),'portrait');
  assert.equal(mode(844,390),'landscape');
  assert.equal(mode(400,400),'portrait');
});

test('pointer positions account for stage offsets and locked-screen landscape rotation',()=>{
  const rect={left:20,top:45,width:390,height:844,right:410,bottom:889};
  assert.deepEqual({...point(rect,130,245,false)},{x:110,y:200});
  assert.deepEqual({...point(rect,130,245,true)},{x:200,y:280});
  // A rightward drag on the turned stage goes down the physical screen.
  assert.deepEqual({...point(rect,130,345,true)},{x:300,y:280});
  assert.deepEqual({...point(rect,410,45,true)},{x:0,y:0});
  assert.deepEqual({...point(rect,20,889,true)},{x:844,y:390});
});

test('normalized centers and sizes round-trip across changes to usable screen space',()=>{
  assert.deepEqual({...place(box,base)},base);
  const entry=record(box,224,252,1.25);
  assert.deepEqual({...entry},{x:.25,y:.75,scale:1.25});
  assert.deepEqual({...place(box,base,entry)},{x:224,y:252,size:100});
  const larger={x:20,y:10,w:1000,h:480};
  assert.deepEqual({...place(larger,{...base,size:96},entry)},{x:270,y:370,size:120});
  assert.deepEqual({...entry},{x:.25,y:.75,scale:1.25});
});

test('dragging outside the stage or resizing past the limits keeps the whole control reachable',()=>{
  const small=record(box,-500,800,.15),large=record(box,3000,-50,4);
  assert.deepEqual({...small},{x:0,y:1,scale:.65});
  assert.deepEqual({...large},{x:1,y:0,scale:1.75});
  assert.deepEqual({...place(box,{...base,size:44},small)},{x:62,y:314,size:36});
  assert.deepEqual({...place(box,base,large)},{x:694,y:82,size:140});
});

test('tiny screens and notches constrain all edges, even when the joystick is larger than the stage',()=>{
  for(const [w,h] of [[288,522],[755,320],[320,120],[30,80],[80,25]]){
    const bounds={x:17,y:33,w,h};
    for(const x of [0,.5,1])for(const y of [0,.5,1])for(const scale of [.65,1,1.75]){
      const p=place(bounds,{...base,size:180},{x,y,scale});
      const r=p.size/2;
      assert.ok(p.size>=Math.min(36,w,h));
      assert.ok(p.x-r>=bounds.x&&p.x+r<=bounds.x+w);
      assert.ok(p.y-r>=bounds.y&&p.y+r<=bounds.y+h);
    }
  }
});

test('dropping on another control keeps both centers reachable, even at a corner',()=>{
  const stick={x:134,y:242,size:180};
  const jump={x:134,y:242,size:60};
  const pause={x:242,y:242,size:36};
  const adjusted=separate(box,jump,[stick,pause]);
  assert.ok(Math.hypot(adjusted.x-stick.x,adjusted.y-stick.y)>100);
  assert.ok(Math.hypot(adjusted.x-pause.x,adjusted.y-pause.y)>36);
  assert.deepEqual({...place(box,adjusted)},{...adjusted});
  assert.equal(adjusted.size,jump.size);
  assert.equal(separate(box,adjusted,[stick,pause]),adjusted);
  assert.equal(separate(box,jump,[]),jump);
});

test('portrait and landscape keep all seven overrides independently through reload and reset',()=>{
  const memory=storage(),store=createStore(memory);
  const controls=['stick','jump','attack','special','dodge','block','pause'];
  const portrait=Object.fromEntries(controls.map((name,i)=>[name,{x:(i+1)/8,y:.7,scale:1+i/10}]));
  const landscape={stick:{x:.16,y:.64,scale:.8},jump:{x:.9,y:.8,scale:1.35}};
  assert.deepEqual(structuredClone(store.read('portrait')),{});
  assert.equal(store.save('portrait',portrait),true);
  assert.deepEqual(structuredClone(store.read('landscape')),{});
  assert.equal(store.save('landscape',landscape),true);
  assert.ok(memory.getItem(key));
  const reload=createStore(memory);
  assert.deepEqual(structuredClone(reload.read('landscape')),landscape);
  assert.deepEqual(structuredClone(reload.read('portrait')),portrait);
  assert.equal(reload.save('landscape',{}),true);
  const reset=createStore(memory);
  assert.deepEqual(structuredClone(reset.read('landscape')),{});
  assert.deepEqual(structuredClone(reset.read('portrait')),portrait);
});

test('editing a snapshot or input object does not mutate the saved controls',()=>{
  const store=createStore(storage()),profile={jump:{x:.4,y:.3,scale:1.1}};
  store.save('portrait',profile);
  profile.jump.x=.9;
  const draft=store.read('portrait');
  draft.jump.scale=1.7;
  draft.stick={x:.5,y:.6,scale:1};
  assert.deepEqual(structuredClone(store.read('portrait')),{jump:{x:.4,y:.3,scale:1.1}});
});

test('only known controls with complete normalized numbers survive storage',()=>{
  const memory=storage(),store=createStore(memory),good={x:.3,y:.5,scale:1};
  store.save('landscape',{
    stick:good,unknown:good,attack:{...good,x:NaN},jump:{...good,y:Infinity},
    block:{x:.5,scale:1},special:{...good,scale:'1'},dodge:{...good,y:-3},pause:{...good,scale:6}
  });
  assert.deepEqual(structuredClone(store.read('landscape')),{stick:good});
  assert.deepEqual(structuredClone(createStore(memory).read('landscape')),{stick:good});
});

test('missing or malformed saved data falls back to default positions without blocking future saves',()=>{
  const memory=storage(),profile={attack:{x:.7,y:.5,scale:.85}};
  for(const data of ['{','null','false','[]','{"portrait":null,"landscape":{"stick":{},"jump":{"x":1,"y":0,"scale":null}}}']){
    memory.setItem(key,data);
    const store=createStore(memory);
    assert.deepEqual(structuredClone(store.read('landscape')),{});
    assert.deepEqual(structuredClone(store.read('portrait')),{});
    assert.equal(store.save('portrait',profile),true);
    assert.deepEqual(structuredClone(createStore(memory).read('portrait')),profile);
  }
});

test('blocked storage keeps edits and resets usable in memory',()=>{
  const blocked=()=>{throw new Error('Storage disabled')};
  const store=createStore({getItem:blocked,setItem:blocked,removeItem:blocked});
  const profile={block:{x:.72,y:.9,scale:1.4}};
  assert.equal(store.save('portrait',profile),false);
  assert.deepEqual(structuredClone(store.read('portrait')),profile);
  assert.deepEqual(structuredClone(store.read('landscape')),{});
  assert.equal(store.save('portrait',{}),false);
  assert.deepEqual(structuredClone(store.read('portrait')),{});
});
