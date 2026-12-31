/* Stage-space centers are stored relative to the safe area. Sizes are
   multipliers of the responsive controls, not device-specific pixel sizes. */
globalThis.TouchLayout=(()=>{
  'use strict';
  const names=['stick','jump','attack','special','dodge','block','pause'];
  const mode=(width,height)=>width>height?'landscape':'portrait';
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  function point(rect,clientX,clientY,turned){
    return turned?{x:clientY-rect.top,y:rect.right-clientX}:{x:clientX-rect.left,y:clientY-rect.top};
  }
  function record(box,x,y,scale){
    return {x:clamp((x-box.x)/box.w,0,1),y:clamp((y-box.y)/box.h,0,1),scale:clamp(scale,.65,1.75)};
  }
  function place(box,base,entry){
    const size=clamp(base.size*(entry?.scale??1),36,Math.min(box.w,box.h)),r=size/2;
    const x=entry?box.x+entry.x*box.w:base.x,y=entry?box.y+entry.y*box.h:base.y;
    return {x:clamp(x,box.x+r,box.x+box.w-r),y:clamp(y,box.y+r,box.y+box.h-r),size};
  }
  // Edges may overlap, but keep a tappable area around every center. Only
  // look for a nearby free spot on drop or reflow, never while dragging.
  function separate(box,pos,others){
    const r=pos.size/2;
    const clear=(x,y)=>others.every(p=>Math.hypot(x-p.x,y-p.y)>=
      Math.max(p.size,pos.size)/2+Math.min(p.size,pos.size)*.22);
    if(clear(pos.x,pos.y))return pos;
    const limit=Math.hypot(box.w,box.h);
    for(let d=4;d<=limit;d+=4){
      for(let i=0;i<32;i++){
        const angle=i*Math.PI/16;
        const x=pos.x+d*Math.cos(angle),y=pos.y+d*Math.sin(angle);
        if(x-r<box.x||x+r>box.x+box.w||y-r<box.y||y+r>box.y+box.h)continue;
        if(clear(x,y))return {x,y,size:pos.size};
      }
    }
    return pos;
  }
  function snapshot(profile){
    const copy={};
    for(const name of names){
      const {x,y,scale}=profile?.[name]||{};
      if([x,y,scale].every(Number.isFinite)&&x>=0&&x<=1&&y>=0&&y<=1&&scale>=.65&&scale<=1.75){
        copy[name]={x,y,scale};
      }
    }
    return copy;
  }
  function createStore(storage){
    const key='vaista.touch.v1';
    let data;
    try{
      storage??=globalThis.localStorage;
      data=JSON.parse(storage.getItem(key));
    }catch{} // The editor also works when storage is disabled.
    const profiles={portrait:snapshot(data?.portrait),landscape:snapshot(data?.landscape)};
    function save(orientation,profile){
      if(!Object.hasOwn(profiles,orientation))return false;
      profiles[orientation]=snapshot(profile);
      try{storage.setItem(key,JSON.stringify(profiles));return true}
      catch{return false}
    }
    return {save,read:orientation=>snapshot(profiles[orientation])};
  }
  return {mode,point,record,place,separate,createStore};
})();
