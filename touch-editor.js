/* The editor uses the same elements, dimensions and coordinate system as
   gameplay, including the clockwise fallback on portrait-locked phones. */
globalThis.TouchEditor=({ui,say,svg,button})=>{
  const stage=document.querySelector('#stage'),touch=document.querySelector('#touch');
  const bounds=document.querySelector('#touchBounds'),store=TouchLayout.createStore();
  const $=q=>ui.querySelector(q);
  const names={
    stick:['Joystick','Ohjaussauva'],jump:['Jump','Hyppy'],attack:['Attack','Isku'],
    special:['Special','Erikois'],dodge:['Dodge','Väistö'],block:['Block','Torju'],pause:['Pause','Tauko']
  };
  const title=name=>say(...names[name]);
  const history={portrait:[],landscape:[]};
  let editing=false,items={},profile,orientation,box,selected='stick',drag,dirty=false,saved=true,resetTimer;
  function panel(){
    const icon=(cmd,text,name)=>button(cmd,text,'layoutIcon',name,true);
    return '<div class="layoutGrid"></div><section class="layoutDock" aria-label="'+say('Touch layout','Kosketusasettelu')+'">'+
      '<div class="layoutTop"><div><h2>'+say('Touch layout','Kosketusasettelu')+'</h2>'+
      '<span class="layoutMode"></span></div>'+
      icon('touchUndo',say('Undo','Kumoa'),'undo')+icon('touchReset',say('Reset layout','Palauta asettelu'),'refresh')+
      button('back',say('Done','Valmis'),'layoutDone','check')+'</div>'+
      '<div class="layoutSize"><button data-do="touchNext" class="layoutPick"></button>'+
      icon('touchSmaller',say('Smaller','Pienennä'),'minus')+
      '<input type="range" min="65" max="175" step="5" aria-label="'+say('Control size','Painikkeen koko')+'">'+
      icon('touchLarger',say('Larger','Suurenna'),'plus')+'<output></output></div>'+
      '<div class="layoutFoot"><span></span><b role="status"></b></div></section>';
  }
  function clearReset(){
    clearTimeout(resetTimer);resetTimer=null;
  }
  function updatePanel(){
    const dock=$('.layoutDock'),land=orientation==='landscape';
    dock.dataset.orientation=orientation;
    const mode=land?say('Landscape','Vaakatila'):say('Portrait','Pystytila');
    const label=$('.layoutMode');
    if(label.textContent!==mode||!!label.firstElementChild!==Platform.showRotate){
      label.innerHTML=Platform.showRotate?button('touchTurn',mode,'layoutTurn','rotate'):mode;
      label.firstElementChild?.setAttribute('aria-label',land?
        say('Switch to portrait','Vaihda pystytilaan'):say('Switch to landscape','Vaihda vaakatilaan'));
    }
    const pick=$('.layoutPick');
    if(pick.dataset.control!==selected){
      pick.innerHTML=svg(selected)+'<span>'+title(selected)+'</span>'+svg('next');
      pick.dataset.control=selected;
    }
    const slider=$('.layoutSize input');
    slider.min=Math.max(65,Math.ceil(36/items[selected].base.size*20)*5);
    slider.value=Math.round((profile[selected]?.scale??1)*100);
    $('.layoutSize output').textContent=slider.value+'%';
    $('[data-do=touchSmaller]').disabled=slider.valueAsNumber<=+slider.min;
    $('[data-do=touchLarger]').disabled=slider.valueAsNumber>=+slider.max;
    $('[data-do=touchUndo]').disabled=!history[orientation].length;
    $('[data-do=touchReset]').classList.toggle('confirmReset',!!resetTimer);
    const foot=$('.layoutFoot'),status=foot.querySelector('b');
    foot.querySelector('span').textContent=resetTimer?
      say('Tap reset again to restore ','Vahvista palautus painamalla uudelleen · ')+mode:
      say('Drag to move · Select to resize','Siirrä vetämällä · Valitse ja säädä kokoa');
    status.textContent=resetTimer?'':!saved?say('Session only','Vain nyt'):dirty?say('Editing','Muokkaus'):
      Object.keys(profile).length?say('Saved','Tallennettu'):say('Default','Oletus');
    status.classList.toggle('warning',!saved);
    for(const [name,{el}] of Object.entries(items))el.classList.toggle('touchSelected',name===selected);
  }
  // Prefer a dock near the top center. Move it away from edited controls
  // on release, so the entire playfield stays available for placement.
  function dockPanel(){
    const dock=$('.layoutDock'),w=dock.offsetWidth,h=dock.offsetHeight;
    const dx=Math.max(0,box.w-w),dy=Math.max(0,box.h-h);
    let best=Infinity;
    for(const fy of [.16,.24,.08,0,.33,.46,.58,.72,.86,1]){
      for(const fx of [.5,.25,.75,0,1]){
        const left=box.x+fx*dx,top=box.y+fy*dy;
        let score=0;
        for(const [name,{pos}] of Object.entries(items)){
          const x=Math.max(left-pos.x,0,pos.x-left-w),y=Math.max(top-pos.y,0,pos.y-top-h);
          score+=Math.max(0,pos.size/2+9-Math.hypot(x,y))*(name===selected?8:1);
        }
        if(score<best){
          dock.style.left=left+'px';dock.style.top=top+'px';
          if(!score)return;
          best=score;
        }
      }
    }
  }
  function draw(name,p){
    const it=items[name],{el}=it;
    it.pos=p;
    el.classList.toggle('touchPlaced',!!profile[name]);
    if(!profile[name])return;
    el.style.setProperty('--tx',p.x-p.size/2-it.left+'px');
    el.style.setProperty('--ty',p.y-p.size/2-it.top+'px');
    el.style.setProperty('--td',p.size+'px');
  }
  function apply(){
    // Keep unmodified controls in their CSS positions. Fit custom controls
    // around them if, for example, the browser toolbar changes the viewport.
    const occupied=[];
    for(const [name,it] of Object.entries(items)){
      if(!profile[name]){draw(name,it.base);occupied.push(it.pos)}
    }
    for(const [name,it] of Object.entries(items)){
      if(!profile[name])continue;
      draw(name,TouchLayout.separate(box,TouchLayout.place(box,it.base,profile[name]),occupied));
      occupied.push(it.pos);
    }
    Controls.resize();
    if(editing){updatePanel();dockPanel()}
  }
  function fit(){
    if(touch.hidden||!Object.keys(items).length)return;
    // Finish a gesture with the old orientation's measurements first.
    if(editing){finish();clearReset()}
    box={x:bounds.offsetLeft,y:bounds.offsetTop,w:bounds.offsetWidth,h:bounds.offsetHeight};
    if(box.w<1||box.h<1)return;
    orientation=TouchLayout.mode(stage.clientWidth,stage.clientHeight);
    profile=store.read(orientation);
    // Read the responsive CSS defaults once, never during the match loop.
    for(const {el} of Object.values(items))el.classList.remove('touchPlaced');
    for(const it of Object.values(items)){
      const {el}=it,parent=el.offsetParent;
      it.left=parent.offsetLeft;it.top=parent.offsetTop;
      it.base={x:it.left+el.offsetLeft+el.offsetWidth/2,y:it.top+el.offsetTop+el.offsetHeight/2,
        size:Math.max(el.offsetWidth,el.offsetHeight)};
    }
    apply();
  }
  function mount(edit){
    editing=edit;
    stage.classList.toggle('touchEditing',edit);
    if(edit)touch.hidden=false;
    items={stick:{el:document.querySelector('#stick')}};
    for(const el of touch.querySelectorAll('.touchKey'))items[el.dataset.action]={el};
    items.pause={el:$('.pauseBtn')};
    for(const [name,{el}] of Object.entries(items)){
      el.classList.remove('overFighter','touchSelected');
      el.setAttribute('aria-label',title(name));
    }
    if(edit){
      const slider=$('.layoutSize input');
      slider.oninput=()=>scale(slider.valueAsNumber/100);
      slider.onchange=()=>{if(!drag)finish()};
    }
    fit();
  }
  function leave(){
    if(editing){finish();clearReset()}
    editing=false;items={};
    stage.classList.remove('touchEditing');
  }
  function commit(undo=false){
    if(!undo){
      const list=history[orientation];
      list.push(store.read(orientation));
      if(list.length>30)list.shift();
    }
    saved=store.save(orientation,profile);
    dirty=false;
  }
  function finish(){
    if(dirty){
      const current=items[selected];
      const others=Object.values(items).filter(it=>it!==current).map(it=>it.pos);
      const p=TouchLayout.separate(box,current.pos,others);
      if(drag||p!==current.pos){
        profile[selected]=TouchLayout.record(box,p.x,p.y,profile[selected].scale);
        draw(selected,p);
      }
      commit();updatePanel();dockPanel();
    }
    drag=null;
    stage.classList.remove('touchDragging');
  }
  function change(entry){
    profile[selected]=entry;
    dirty=true;
    draw(selected,TouchLayout.place(box,items[selected].base,entry));
  }
  function scale(value){
    if(drag)return;
    const {x,y}=items[selected].pos;
    clearReset();
    const anchor=profile[selected]??TouchLayout.record(box,x,y,1);
    change({...anchor,scale:value});updatePanel();
  }
  function action(cmd){
    if(drag)return;
    if(dirty)finish();
    const reset=!!resetTimer;
    clearReset();
    if(cmd==='touchTurn')return Platform.landscape();
    if(cmd==='touchPause'||cmd==='touchNext'){
      const controls=Object.keys(items);
      selected=cmd==='touchPause'?'pause':controls[(controls.indexOf(selected)+1)%controls.length];
      dockPanel();
    }else if(cmd==='touchSmaller'||cmd==='touchLarger'){
      const slider=$('.layoutSize input');
      if(cmd==='touchSmaller')slider.stepDown();else slider.stepUp();
      scale(slider.valueAsNumber/100);
      finish();
    }else if(cmd==='touchUndo'&&history[orientation].length){
      profile=history[orientation].pop();commit(true);apply();
    }else if(cmd==='touchReset'){
      if(reset){profile={};commit();apply()}
      else resetTimer=setTimeout(()=>{clearReset();updatePanel()},5000);
    }
    updatePanel();SFX.play('move');
  }
  function back(){
    if(!resetTimer)return false;
    clearReset();updatePanel();return true;
  }
  // Capture before the normal stick and action handlers, so editing can
  // never move a fighter or queue an attack when the match resumes.
  stage.addEventListener('pointerdown',e=>{
    if(!editing)return;
    const node=e.target.closest('#stick,.touchKey,.pauseBtn');
    if(!node)return;
    e.preventDefault();e.stopPropagation();
    if(drag)return;
    if(dirty)finish();
    clearReset();
    selected=node.id==='stick'?'stick':node.dataset.action||'pause';
    const pos=items[selected].pos,rect=stage.getBoundingClientRect();
    const p=TouchLayout.point(rect,e.clientX,e.clientY,Platform.rotated());
    drag={id:e.pointerId,rect,dx:pos.x-p.x,dy:pos.y-p.y,start:p};
    stage.setPointerCapture(e.pointerId);
    updatePanel();
  },true);
  stage.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const p=TouchLayout.point(drag.rect,e.clientX,e.clientY,Platform.rotated());
    if(!dirty&&Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<3)return;
    stage.classList.add('touchDragging');
    change(TouchLayout.record(box,p.x+drag.dx,p.y+drag.dy,profile[selected]?.scale??1));
  });
  const release=e=>{if(drag?.id===e.pointerId)finish()};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release);
  return {panel,mount,leave,fit,action,back};
};
