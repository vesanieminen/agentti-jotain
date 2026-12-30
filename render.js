/* Helsinki. The renderer never advances the simulation. All world locations
   use the middle of the bridge as their origin, with positive y down. */
(() => {
  'use strict';
  const canvas=document.querySelector('#world'), c=canvas.getContext('2d',{alpha:false});
  const {min,max,abs,round,cos,sin,PI,random,hypot}=Math;
  const clamp=(n,a,b)=>min(b,max(a,n)), mix=(a,b,t)=>a+(b-a)*t;
  const colors=['#ff8214','#21c2ff','#54f6a4','#ff64b5','#ffe063','#b49aff'];
  const names={artio:'K. ARTIO',agent:'AGENTTI JOTAIN',kipina:'KIPINÄ',karhu:'KARHU',roni:'RONI',toni:'TONI'};
  const items={
    super:['Super','Super'],hammer:['Hammer','Vasara'],boots:['Jet boots','Rakettisaappaat'],
    rocket:['Rockets','Raketit'],shield:['Shield','Kilpi'],storm:['Storm','Myrsky'],
    heart:['Heart','Sydän'],magnet:['Magnet','Magneetti'],frost:['Frost','Huurre'],fury:['Fury','Raivo']
  };
  let notice=null;
  const white='#fff8e4',dark='#0a0a23';
  const metres=h=>Math.floor(h/40);
  const raceColours={pasila:'#ffae46',linna:'#ffd77b',maki:'#ff83bc',satama:'#78f7ff'};
  let highMark=0,boost=[];
  let bridge,W,H,portrait,cam,safe,dpr,frame=0,shake=0,flare=0,zoom=0,particles=[],ghosts=[],bursts=[],pulses=[];
  const skies={};
  const demos=Stages.map(s=>({stage:{...s,decks:s.decks.filter(d=>d.y>=-165)},signDir:1}));
  async function load(){
    [bridge]=await Promise.all([loadImage('assets/bridge.png'),Fighters.load(),
      ...Stages.map(async s=>{skies[s.id]=await loadImage(s.art)})]);
    resize();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const density=min(2,devicePixelRatio||1,1920/max(w,h));
    W=canvas.width=max(1,round(w*density)); H=canvas.height=max(1,round(h*density));
    portrait=W<=H;
    // Insets belong to the game surface, which can be turned independently
    // of the physical screen. Store them once in canvas pixels.
    dpr=W/max(1,w);
    const style=getComputedStyle(canvas);
    const inset=edge=>(parseFloat(style.getPropertyValue('--safe-'+edge))||0)*dpr;
    safe={left:inset('l'),right:inset('r'),top:inset('t'),bottom:inset('b')};
    c.imageSmoothingEnabled=false;
    cam=null;
  }
  function reset(){
    highMark=0;boost=[];notice=null;
    particles=[]; ghosts=[]; bursts=[]; pulses=[]; cam=null; shake=zoom=flare=frame=0;
  }
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(round(x),round(y),round(w),round(h))};
  function path(points,col){
    c.fillStyle=col;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  function gradient(y,h,a,b){
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);g.addColorStop(1,b);rect(0,y,W,h,g);
  }
  function text(str,x,y,size,color=white,font='Torque',align='center',maxWidth=9999){
    c.fillStyle=color;c.font=size+'px '+font;c.textAlign=align;c.textBaseline='middle';
    c.fillText(str,x,y,maxWidth);
  }
  // Draw softly lit square sparks with a single cached texture.
  const light=document.createElement('canvas');light.width=light.height=96;
  const l=light.getContext('2d'),g=l.createRadialGradient(48,48,1,48,48,48);
  g.addColorStop(0,'#ffb34eaa');g.addColorStop(.24,'#ff71205a');g.addColorStop(1,'#ff631000');
  l.fillStyle=g;l.fillRect(0,0,96,96);
  function glow(x,y,r,alpha=1){
    c.save();c.globalAlpha*=alpha;c.globalCompositeOperation='lighter';c.drawImage(light,x-r,y-r,2*r,2*r);c.restore();
  }
  // Follow the live group, wherever it is on the map. A small dead zone on
  // the ground keeps short hops and direction changes from moving the shot.
  function follow(game,touch,layout,intro,still){
    if(game?.lavaMode)return climbCamera(game,touch,layout);
    const wide=touch&&!portrait,span=W-2*max(safe.left,safe.right);
    const unit=min(span/900,H/(wide&&game?565:504));
    if(!game)return {x:0,y:-69,scale:unit,base:H*(portrait?.54:.641)};
    const live=game.players.filter(p=>p.stocks&&!p.respawn);
    if(!live.length&&cam)return cam;
    const xs=live.map(p=>p.x),ys=live.map(p=>p.y);
    const left=live.length?min(...xs):0,right=live.length?max(...xs):0;
    const head=(live.length?min(...ys):0)-137,feet=live.length?max(...ys):0;
    const ceiling=layout.top?layout.bottom+5*dpr:safe.top+H*.09;
    const floor=portrait?H*.675:wide?H*.80-safe.bottom:H-layout.margin-63*layout.hu-safe.bottom;
    const height=floor-ceiling;
    const padX=108;
    const expanding=min(unit*1.065,span/(right-left+2*padX),height/(feet+24-head));
    let scale=expanding;
    const midX=(left+right)*.5;
    let x=clamp(midX,game.stage.bounds.left+110,game.stage.bounds.right-110);
    if(abs(midX)<76)x*=clamp((abs(midX)-28)/48,0,1);
    const rest=H*(portrait?.43:wide?.61:.646);
    // Keep the next landing visible as the fight climbs. Once lava covers
    // the bridge the lava surface becomes the lowest possible landing.
    const bottom=min(game.lavaY,0,feet+110);
    const aim=clamp(bottom,feet-60,feet+65);
    let base=clamp(rest-aim*scale,ceiling-head*scale,floor-feet*scale);
    // Open on a wide establishing shot. Finish the push-in before controls
    // unlock, so a player can read the entire layout before the first hit.
    if(intro>30&&!still&&game.stage.id!=='pasila'){
      const f=clamp((intro-30)/70,0,1),k=f*f*(3-2*f);
      const overview=min(scale,span/(game.stage.decks[0].r*2+166));
      scale=mix(scale,overview,k);
      x=mix(x,0,k);
      base=mix(base,portrait?H*.50:floor-30*overview,k);
    }
    const y=(H*.5-base)/scale;
    if(!cam)cam={x,y,scale,base};
    cam.scale=min(mix(cam.scale,scale,scale<cam.scale?.24:.088),expanding*1.025);
    // Clamp the smoothed camera as well as its target. A launcher or a
    // respawn can move much faster than the regular tracking speed.
    const half=span/(2*cam.scale)-69;
    cam.x=clamp(mix(cam.x,x,.128),right-half,left+half);
    cam.y=mix(cam.y,y,.115);
    cam.base=clamp(H*.5-cam.y*cam.scale,ceiling-head*cam.scale,floor-feet*cam.scale);
    cam.y=(H*.5-cam.base)/cam.scale;
    return cam;
  }
  // Keep the molten surface in frame. Only pull back if the highest climber
  // needs room for their next landing. The two sides of the course stay fixed.
  function climbCamera(game,touch,layout){
    const live=game.players.filter(p=>p.stocks);
    if(cam&&(game.done||!live.length))return cam;
    const peak=live.length?min(...live.map(p=>p.y)):game.lavaY;
    const span=W-2*max(safe.left,safe.right);
    const ceiling=layout.top?layout.bottom+6*dpr:safe.top+H*.09;
    const line=portrait?H*.675:touch?H*.86-safe.bottom:H*.872;
    const distance=game.lavaY-peak;
    const fit=min(span/(portrait?916:980),H/(touch?570:520));
    const target=min(fit,(line-ceiling)/(distance+210));
    const prev=cam?.scale||target;
    const scale=min(mix(prev,target,prev>target?.155:.036),(line-ceiling)/(distance+150));
    const base=line-game.lavaY*scale;
    return cam={x:0,y:(H*.5-base)/scale,scale,base};
  }
  function rails(game,top,bottom,scale){
    const light=raceColours[game.stage.id];
    const step=80,first=Math.floor(top/step)*step;
    c.save();
    for(const dir of [-1,1]){
      const x=dir*418;
      rect(x-7,top,14,bottom-top,'#080d26cb');
      rect(x-1,top,2,bottom-top,'#8596c478');
      for(let y=first;y<bottom;y+=step){
        const mark=y%400===0;
        if(y>game.lavaY)continue;
        rect(x-8,y-7,16,15,'#070c20');rect(x-6,y-5,12,10,'#34334b');
        rect(x-5,y-3,10,5,light);
        if(!mark||y>=0)continue;
        glow(x,y,27,.56);
        // Meter plates are part of the tower, sliding past as it scrolls.
        if(dir>0||W/scale<995)continue;
        const label=x-47;
        path([label-40,y-12,label+38,y-12,label+46,y,label+38,y+12,label-40,y+12],'#090c24e0');
        text(metres(-y)+' M',label,y,17,light,'Road','center',65);
      }
    }
    c.restore();
  }
  function landscape(id,x,y,t,title,still){
    const img=skies[id],ratio=img.width/img.height;
    const sw=max(W*1.16,min(H*(portrait?1.32:1.9),W*1.98)),sh=sw/ratio;
    const sx=(W-sw)/2-clamp(x/1000,-1,1)*(sw-W)*.47;
    const rise=clamp((-y-60)/660,0,1);
    const sy=portrait?H*(title?.302:.19)+rise*sh*.055:clamp(-sh*(.035-.035*rise),min(0,H-sh),0);
    const bg=id==='linna'?'#261c48':id==='maki'?'#101435':'#081733';
    rect(0,0,W,H,bg);
    c.imageSmoothingEnabled=true;
    c.drawImage(img,round(sx),round(sy),round(sw),round(sh));
    c.imageSmoothingEnabled=false;
    // Soft haze pushes the skyline behind playable silhouettes.
    rect(0,0,W,H,id==='linna'?'#1a0f3150':'#080f3034');
    if(sy>0)gradient(sy-1,sh*.20,bg,bg+'00');
    if(sy+sh<H+5)gradient(sy+sh*.79,sh*.22,bg+'00',bg);
    if(title){
      gradient(0,H*.32,'#05072770','#080a2900');
      gradient(H*.732,H*.273,'#07072800','#060620d9');
    }
    if(still)return;
    const px=max(1,round(sw/740));
    if(id==='satama'){
      // Two speeds of windblown snow in front of the harbour.
      for(let i=0;i<145;i++){
        const [rx,ry,z]=drops[i],speed=1.1+z*.96;
        const dx=(rx*W+t*speed*px*.4+sin(.029*t+i)*px*4)%W;
        const dy=(ry*H+t*speed*px*.47)%H;
        rect(dx,dy,px,px,z>.65?'#e4faffb8':'#d3efff68');
      }
    }else if(id==='maki'){
      for(let j=0;j<20;j++){
        const a=j*PI*.1;
        glow(sx+sw*(.685+.077*cos(a)),sy+sh*(.242+.137*sin(a)),sw*.013,.53+.4*sin(j*.94-t*.08));
      }
    }else{
      for(let i=0;i<38;i++){
        const [rx,ry,z]=drops[i],life=(t+z*90)%90;
        if(life>28)continue;
        c.globalAlpha=sin(life*PI/28)*.88;
        rect(sx+sw*rx,sy+sh*(.5+ry*.34),px*(1+life*.25),px,'#ffecac');
      }
      c.globalAlpha=1;
    }
  }
  function scenery(x,y,t,title,still){
    // Background subtly lags behind the action, keeping the skyline stable.
    const sw=max(W*1.048,min(H*(portrait?1.13:1.75),W*1.98)),sh=sw*941/1672;
    const sx=clamp((W-sw)/2-x*.075*sw/1000,W-sw,0);
    const sy=H*(portrait?(title?.305:.18):-.015)-(y+69)*.025*sh/500;
    rect(0,0,W,H,'#0c1335');
    c.imageSmoothingEnabled=true;
    c.drawImage(skies.pasila,round(sx),round(sy),round(sw),round(sh));
    c.imageSmoothingEnabled=false;
    if(sy>0)gradient(sy-1,sh*.16,'#0c1335','#0c133500');
    if(sy+sh<H+5) gradient(sy+sh*.79,sh*.214,'#0c133500','#0c1335');
    if(title){
      gradient(0,H*.32,'#05072770','#080a2900');
      gradient(H*.732,H*.273,'#07072800','#060620d9');
    }
    const tx=sx+sw*.158,ty=sy+.049*sh;
    if(sin(t*.058)>.4)glow(tx,ty,sw*.013,.85);
    for(let i=0;i<5;i++){
      const b=sin(t*.033+i*2.7);
      if(b>.5)glow(sx+sw*[.38,.503,.6,.77,.94][i],sy+sh*[.78,.74,.18,.27,.54][i],sw*.013,b*.55);
    }
    if(!still) rain(t,sw,false);
  }
  const drops=Array.from({length:650},()=>[random(),random(),random()]);
  function rain(t,w,front){
    const px=max(1,round(w/800)),h=H+50;
    c.fillStyle=front?'#bddfff63':'#b5d5ff3b';
    const end=front?650:565;
    for(let i=front?565:0;i<end;i++){
      const [rx,ry,z]=drops[i],v=(front?12:5.2)+z*5;
      const y=(ry*h+t*v*w/1080)%h-25;
      let x=(rx*W-t*v*.31*w/1080)%(W+24);
      if(x<0)x+=W+24;
      const len=front?4:2+(z>.6);
      for(let j=0;j<len;j++)c.fillRect(round(x-j*px),round(y+j*px*3),px,px*3);
    }
  }
  function drawStage(game,t,topY){
    for(const s of [-1,1]){
      const x=300*s;
      for(const dx of [-51,51]){
        rect(x+dx-2,topY,4,-128-topY,'#090d22');
        rect(x+dx+1,topY,1,-128-topY,'#433459');
        rect(x+dx-4,-139,8,7,'#100d25');
        rect(x+dx-2,-136,4,6,'#a94e12');
      }
      c.save();
      c.translate(x,-128);
      if(s===-1){
        c.scale(game?.signDir||1,1);
        c.drawImage(bridge,144,90,379,241,-76,-63,152,97);
        if(game?.signTimer>0){
          c.globalAlpha=game.signTimer/55;
          rect(-41,-54,74,34,'#ffa318');glow(-4,-39,77);c.globalAlpha=1;
        }
      } else c.drawImage(bridge,1444,70,402,260,-77,-67,154,101);
      glow(0,19,16,.47+sin(t*.13)*.11);
      c.restore();
    }
    c.drawImage(bridge,16,400,1958,360,-408,-28,816,147);
    for(const x of [-295,-126,-38,159,298])glow(x,36,26,.36+.2*cos(x+t*.06));
    for(let i=0;i<42;i++){
      const life=(t+i*23)%43;
      if(life<8){
        const x=((i*793+Math.floor((t+i*23)/43)*197)%734)-367;
        const y=(i*17)%22-14;
        c.globalAlpha=.6-life*.068;
        rect(x,y,life*1.25,1,'#d7f0ff');
        if(life<5)rect(x+3,y-life,1,2,'#d7f0ff');
      }
    }
    c.globalAlpha=1;
  }
  function rocket(s,t){
    c.save();c.translate(round(s.x),round(s.y));c.rotate(Math.atan2(s.vy,s.vx));
    rect(-32-t%7,-3,26,6,'#ff7919');rect(-19,-5,13,10,'#ffc429');
    rect(-17,-2,11,4,white);rect(-10,-8,6,16,'#eb3857');
    rect(-7,-6,16,12,dark);rect(-7,-4,16,8,s.reflected?'#48deff':'#fe4058');
    rect(-4,-4,8,3,white);rect(6,-3,7,6,'#ffcf6f');
    c.restore();
  }
  function projectile(x,y,dir,blue){
    c.save();c.translate(round(x),round(y));c.scale(dir,1);
    glow(-7,0,22,.55);
    rect(-33,-1,18,2,blue?'#8beeff88':'#ffaf2999');
    rect(-17,-2,18,4,blue?'#69bfff':'#ff9810');
    rect(-15,-1,16,2,blue?'#ecffff':'#ffffbf');
    c.restore();
  }
  function iceShard(s,t){
    c.save();c.translate(round(s.x),round(s.y));c.scale(s.dir,1);
    const blue=s.reflected?'#ee72ff':'#41dfff';
    for(let i=0;i<8;i++){
      const d=(t*4+i*17)%64;
      rect(-13-d,round(10*sin(i*31+d*.093)),max(2,12-d*.16),3,i%3?blue:'#efffff');
    }
    // Stepped edges and a bright ridge keep the crystal readable in flight.
    for(let i=-5;i<=5;i++){
      const w=24-abs(i)*4;
      rect(-w-3,i*3-2,2*w+6,4,'#0c2147');
      rect(-w,i*3-1,w*2,3,i<0?blue:'#426cf5');
      if(i<0)rect(-w,i*3-1,5,3,'#edffff');
    }
    path([-19,0,-6,-10,23,0,-6,9],blue);
    path([-19,0,-6,-10,23,0,-5,-3],white);
    rect(-7,-3,19,4,'#eeffff');
    c.restore();
  }
  function star(x,y,r,color,rot=0){
    c.save();c.translate(round(x),round(y));c.rotate(rot);
    for(let j=0;j<2;j++){
      const k=r*(j?.83:1);
      path([-k,0,-.17*k,-.08*k,0,-k,.09*k,-.14*k,k,0,.14*k,.08*k,0,k,-.09*k,.15*k],j?'#fffde4':color);
      c.rotate(PI/4);
    }
    const s=round(r*.14);rect(-s,-s,2*s,2*s,'#fff');c.restore();
  }
  function rainShadow(p){
    c.save();c.globalAlpha=.65;
    rect(-28,0,55,4,'#0a0a21');rect(-19,-1,38,7,'#0a0a21');c.restore();
  }
  function fighter(p,t,ghost=false){
    c.save();c.translate(round(p.x),round(p.y));
    if(p.ground&&!ghost)rainShadow(p);
    if(p.invuln && !ghost)c.globalAlpha=p.shield?(.61+.32*sin(t*.4)):.65;
    if(p.action==='hurt'&&p.frame<3&&!p.guardBreak&&!ghost){
      c.globalCompositeOperation='lighter';
    }
    Fighters.draw(c,p,t);
    c.restore();
  }
  // The lens shrinks as the guard drains. The rim cracks at half charge
  // and again at a quarter, so pressure is visible without relying on hue.
  const guardColors=['#60fff5','#ffcb45','#ff586e'];
  const guardStage=hp=>hp>50?0:hp>25?1:2;
  const guardRadius=hp=>43+hp*.14;
  const guardLenses=[];
  function guardLens(stage){
    if(guardLenses[stage])return guardLenses[stage];
    const tile=guardLenses[stage]=document.createElement('canvas');
    tile.width=tile.height=60;
    const ctx=tile.getContext('2d'),rim=guardColors[stage];
    const deep=['#1677ff','#ed6c20','#ec1954'][stage];
    // Opaque edge and two specular crescents, clear across the face.
    for(let i=0;i<60;i++)for(let j=0;j<60;j++){
      const x=i-29.5,y=j-29.5,r=hypot(x,y);
      if(r>30)continue;
      const gleam=x+y<-32||x+y>37;
      ctx.fillStyle=r>29?dark:r>27?gleam?white:rim:r>25?deep+'ce':
        r>23&&gleam?rim+'a9':r>20?deep+'37':rim+'0b';
      ctx.fillRect(i,j,1,1);
    }
    ctx.fillStyle='#edffff';ctx.fillRect(15,11,5,2);ctx.fillRect(13,13,5,2);
    ctx.fillRect(12,15,3,2);ctx.fillRect(10,19,2,2);
    // Two branched fractures start at opposite edges of the lens.
    for(let i=0;i<stage;i++){
      if(i){ctx.translate(60,60);ctx.rotate(PI)}
      for(const d of [0,1]){
        ctx.fillStyle=d?white:dark;
        for(const [x,y] of [[55,17],[54,19],[52,21],[50,22],[49,23],[50,25],
            [50,27],[48,28],[46,29],[44,31],[51,27],[53,29],[54,30]]){
          ctx.fillRect(x,y-d,2,2);
        }
      }
    }
    return tile;
  }
  function drawGuard(p,t,still){
    const stage=guardStage(p.guardHP),rim=guardColors[stage];
    const flash=still?0:p.guardFlash/8;
    const r=round(guardRadius(p.guardHP)+flash*3),ry=min(r,52);
    c.save();c.translate(round(p.x),round(p.y)-46);c.scale(p.dir,1);
    // A flat floor reflection anchors the bubble on narrow decks.
    const base=round(r*.56);
    rect(-base,45,2*base,3,rim);rect(-14,45,28,2,white);
    c.drawImage(guardLens(stage),-r,-ry,2*r,2*ry);
    if(flash){
      c.globalAlpha=flash*.7;c.globalCompositeOperation='lighter';
      c.drawImage(guardLens(stage),-r,-ry,2*r,2*ry);
      c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
    if(!still){
      const a=t*.053+p.id;
      const x=cos(a)*r*.93,y=sin(a)*ry*.93;
      rect(x-6,y-1,12,3,white);rect(x-1,y-6,3,12,white);
    }
    c.restore();
  }
  function dizzy(p,t){
    for(let i=0;i<3;i++){
      const a=i*PI*2/3+t*.15;
      const x=p.x+cos(a)*31,y=p.y-(p.kind==='agent'?85:92)+sin(a)*6;
      rect(x-9,y-4,18,8,dark);rect(x-5,y-8,10,16,dark);
      rect(x-7,y-2,14,4,'#ffb61d');rect(x-3,y-6,6,12,'#ffdf3c');rect(x-2,y-2,4,4,white);
    }
  }
  // Alternate the title bouts during idle play. Dissolve the fighters in
  // small squares at the handoff so the stage never flashes or cuts away.
  function attract(t){
    const phase=t%930,second=phase>=310;
    const beat=phase%310;
    const fade=t<15?1:min(1,beat/15,(310-beat)/15);
    c.save();c.globalAlpha=fade;
    if(phase>=620){
      const reel=Math.floor((beat-18)/5),chord=Math.floor((beat-100)/5);
      fighter({x:-126,y:0,dir:1,kind:'roni',action:reel>=0&&reel<33?'reel':'idle',ground:true,frame:max(0,reel)},beat*.6);
      fighter({x:128,y:0,dir:-1,kind:'toni',action:chord>=0&&chord<35?'chord':'idle',ground:true,frame:max(0,chord)},beat*.6);
    }else if(second)iceDemo(beat);
    else parryDemo(beat);
    c.restore();
    if(fade<1)for(let i=0;i<60;i++){
      const x=(i%2?143:-131)+cos(i*33)*(20+45*fade);
      rect(x,-i*7%102-24*fade,5,5,i%3?'#5cfcff':'#fff6b8');
    }
  }
  function iceDemo(t){
    // Kipinä's pulse shatters a brass-gauntlet ice projectile.
    const clap=Math.floor((t-40)/5),pulse=Math.floor((t-123)/5);
    const attacking=pulse>=0&&pulse<32,casting=clap>=0&&clap<36;
    fighter({x:-130,y:0,dir:1,kind:'kipina',action:attacking?'pulse':'idle',ground:true,frame:attacking?pulse:0},t*.55);
    fighter({x:132,y:0,dir:-1,kind:'karhu',action:casting?'clap':'idle',ground:true,frame:casting?clap:0},t*.6);
    if(t>=90&&t<165)iceShard({x:78-(t-90)*1.32,y:-48,dir:-1},t);
    if(t>=165&&t<214){
      const progress=(t-165)/49;
      if(progress<.52)star(-21,-48,32*(1-progress*1.9),'#5cecff',.4);
      for(let i=0;i<33;i++){
        const d=(4+i%8*2)*(1+progress*6);
        const size=round((1-progress)*(3+i%4));
        rect(-21+cos(i*8)*d,-48+sin(i*8)*d+32*progress*progress,size,size,frost[i%4]);
      }
    }
  }
  function parryDemo(t){
    const moment=t%310;
    const f=moment<82?7+Math.floor(moment/30):moment<119?10+Math.floor((moment-82)/2):moment<265?27:Math.floor((moment-265)/6);
    const slash=f<25;
    const agent=moment<82?9:moment<118?10+Math.floor((moment-82)/2):moment<248?24:Math.floor((moment-248)/7);
    const coneX=-131,agentX=143;
    fighter({x:coneX,y:0,dir:1,kind:'artio',action:slash?'slash':'idle',ground:true,frame:slash?f:0},t*.52);
    fighter({x:agentX,y:0,dir:-1,kind:'agent',action:agent<23?'shoot':'idle',ground:true,frame:agent<23?agent:0},t*.61);
    const hit=coneX+103;
    if(moment<82){
      const n=moment/82;
      glow(hit,-51,49,.55);
      star(hit,-51,27+cos(t*.16)*4,'#ffb11a',-.18);
      projectile(52-n*61,-51,-1,false);
      for(let i=1;i<=21;i++){
        const a=i*13.9+.3,r=(12+i%7*3)*(1+n);
        const j=round(2+(i%3)*.65);
        rect(hit+cos(a)*r,-51+sin(a)*r+n*5,j,j,i%3?'#ffc132':'#fffde1');
      }
      rect(104-n*9,-71-n*12,6,3,'#ffb411');
    }else if(moment<102){
      const n=(moment-82);
      projectile(hit+9*n,-51,1,true);
      if(n>3)projectile(hit+9*(n-3),-51,1,true);
    }else if(moment>=262){
      projectile(84-(moment-262)*2.3,-51,-1,false);
    }
  }
  function scatter(x,y,count,palette,force,gravity=.23,axis=0,lifetime=20){
    for(let i=0;i<count;i++){
      const a=random()*PI*2,s=force*(.28+random()*.72),life=lifetime*(.32+.68*random());
      particles.push({x,y,vx:cos(a)*s+axis,vy:sin(a)*s-force*.18,gravity,color:palette[i%palette.length],
        size:round(1.5+random()*3),left:life,life});
    }
  }
  const embers=['#ffb119','#ff6b20','#ffed95','#fffce4'],water=['#acdcff','#6898ff','#fff'];
  const voltage=['#6efffa','#04c1c6','#ffff75','#fff'],frost=['#79d7ff','#b4fcff','#789aff','#fff'];
  function event(e,game){
    const {x,y,type,id,power=0,dir}=e,p=game.players[id],color=colors[id];
    let sound=type;
    switch(type){
      case 'itemDrop':
      case 'collect': {
        const hue=PowerArt.color(e.kind),taken=type==='collect';
        scatter(x,y-42,taken?32:17,[hue,hue,white],taken?7:4,.13,0,26);
        bursts.push({x,y:y-34,left:12,color:hue,ring:true});
        if(e.kind==='super')sound=taken?'charged':'superDrop';
        notice={kind:e.kind,p,until:game.clock+(taken?142:88)};
        break;
      }
      case 'superFire':
        SFX.play(({artio:'spin',agent:'shoot',kipina:'bolt',karhu:'counter',roni:'trick',toni:'chord'})[p.kind]);
        break;
      case 'block':
        scatter(x,y-44,19,frost,7,.13,0,18);
        bursts.push({x,y:y-44,left:12,color:'#95fff6',ring:true});break;
      case 'guardHit':
        bursts.push({x:x+e.side*guardRadius(p.guardHP),y:y-46,left:10,guardHit:true,
          color:guardColors[guardStage(p.guardHP)],angle:dir*.17});
        break;
      case 'guardBreak':
        bursts.push({x,y:y-44,left:21,shatter:true});shake=max(shake,6);break;
      case 'thunder':
        bursts.push({x,y:y-51,tx:e.toX,ty:e.toY,left:14,arc:true});
        scatter(e.toX,e.toY,22,voltage,6,.12);break;
      case 'hammerDown':
        scatter(x+dir*94,y-10,32,['#ff82a4','#ffcb28',white],7,.32,dir*2,22);
        bursts.push({x:x+dir*89,y:y-12,left:12,color:'#ffb534',ring:true});
        shake=3;break;
      case 'zip':case 'walk':case 'trick':
        scatter(x,y-6,13,['#adff50','#4df38f',white],4,.13,-dir*2);break;
      case 'slide':case 'stage':case 'amp':
        scatter(x,y-7,18,['#4782ff','#98cfff',white],6,.12,-dir*2);break;
      case 'ko': {
        const b=game.stage.bounds;
        const posX=clamp(x,b.left+110,b.right-110),posY=clamp(y,b.top+138,b.bottom-125);
        bursts.push({x:posX,y:posY,angle:Math.atan2(y-posY,x-posX),color,ko:true,left:32});
        scatter(posX,posY,85,[color,white,white,color],18,.12,0,47);
        shake=14;flare=.25;zoom=.046;break;
      }
      case 'overtime':shake=5;break;
      case 'bolt':case 'flash':case 'dive':case 'flip':
        scatter(x,y-8,16,voltage,5,.12,-dir*2);break;
      case 'guard':case 'heave':case 'bound':
        scatter(x,y-10,13,frost,5,.14);break;
      case 'counter':
        shake=max(shake,7);
        scatter(x,y-41,34,frost,10,.2);
        bursts.push({x,y:y-42,radius:60,color:'#40ceff',angle:.4,left:12});
        break;
      case 'spring':
        boost[id]=27;shake=max(shake,3.8);
        bursts.push({x,y,left:12,color:'#8dfcff',ring:true});
        scatter(x,y-5,31,['#15c3ff','#79fff7','#fff'],7,.16,0,24);
        break;
      case 'melt':
        shake=max(shake,10);flare=.15;zoom=.023;
        bursts.push({x,y:y-18,left:12,color:'#ff4f09',angle:.22,radius:86});
        scatter(x,y-38,50,[color,white,'#ffb008','#ff4026'],10,.32,0,37);
        for(let i=0;i<32;i++){
          const life=24+random()*14;
          particles.push({x,y,vx:(random()-.5)*17,vy:-5-random()*10,gravity:.54,
            color:embers[i%4],size:round(3+random()*7),life,left:life});
        }
        break;
      case 'burn':
        shake=max(shake,7);zoom=.026;flare=.09;
        pulses[id]=13;
        scatter(x,y-8,43,['#ff360b','#ffea58','#ff9025','#fff5a2'],11,.28,e.vx*.12,32);
        bursts.push({x,y:y-12,left:12,color:'#ff5d10',angle:.16,radius:54});
        break;
      case 'hit':
        sound=power>.78?'launch':power>.45?'heavy':'hit';
        shake=max(shake,2+power*7);zoom=.024*power;
        pulses[id]=13;
        if(power>.72)flare=.105;
        scatter(x,y,12+power*18,embers,4+power*7,.16,e.vx*.12);
        bursts.push({x,y,left:12,color:power>.76?'#ff3e42':'#ff9627',angle:random(),radius:22+power*36});
        break;
      case 'shoot':scatter(x-dir*15,y-4,2,['#ffb011','#fde089'],3,.34,-dir*2,22);break;
      case 'boost':scatter(x,y,22,embers,6);break;
      case 'jump':
        if(e.double){sound='double';bursts.push({x,y,left:12,color:'#92dfff',ring:true});}
        else if(p.kind!=='agent'&&p.kind!=='artio')sound=p.kind+'Jump';
        scatter(x,y,10,p.kind==='kipina'?voltage:p.kind==='karhu'?frost:water,e.double?3:4,.13,0,12);break;
      case 'land':scatter(x,y,8+power*8,water,3+power*2,.24,0,11);break;
      case 'respawn':scatter(x,y-38,28,[color,white],5,.03,0,25);break;
      case 'dodge':case 'smoke':
        scatter(x,y-12,20,['#8fb0e8','#839cee','#ecfdff'],4,.08,-dir*4,15);break;
      case 'slam':scatter(x+dir*56,y,40,embers,8);shake=5;break;
      case 'perfect':case 'sign':case 'parry':
        scatter(x,y,28,type==='perfect'?water:embers,8,.12,dir);
        bursts.push({x,y,left:12,color:type==='perfect'?colors[1]:'#ffd33f',angle:-.16,radius:45});
        shake=4;break;
    }
    const pan=type==='overtime'||!cam?0:clamp((x-cam.x)*cam.scale*2/W,-1,1);
    SFX.play(e.second?'shot2':sound,pan,type==='land'?.4+.6*power:1);
  }
  function tick(game,tail=false){
    frame++;
    shake*=.77;zoom*=.81;flare*=.65;
    particles=particles.filter(a=>{
      a.x+=a.vx;a.y+=a.vy;a.vx*=.949;a.vy+=a.gravity;
      return --a.left>0;
    });
    if(particles.length>390)particles.splice(0,particles.length-390);
    ghosts=ghosts.filter(a=>--a.left>0);bursts=bursts.filter(a=>--a.left>0);
    pulses=pulses.map(a=>max(0,a-1));
    if(tail)return;
    for(const e of game.events) event(e,game);
    if(game.freeze||game.cinema)return;
    if(game.lavaMode){
      const mark=Math.floor(max(...game.players.filter(p=>!p.cpu).map(p=>p.bestHeight),0)/400);
      if(game.run?.beatenAt===game.tick){
        const p=game.players[0];
        SFX.play('record');highMark=mark;
        scatter(p.x,p.y,38,['#ffe34a','#ff9d24','#fff'],8,.13,0,32);
      }else if(mark>highMark){highMark=mark;SFX.play('climbMark',0,.76)}
    }
    for(const p of game.players){
      if(p.respawn||!p.stocks)continue;
      if(p.chill&&frame%3===0)scatter(p.x,p.y-22,2,frost,2,.08,0,21);
      if(game.regalia&&p.id===0&&!p.cpu)Regalia.trail(particles,game.regalia,p,frame);
      if(boost[p.id]>0){
        boost[p.id]--;
        if(p.vy<0){
          if(frame%3===0)ghosts.push({p:{...p},left:7,tick:game.tick});
          scatter(p.x,p.y,3,['#3de5ff','#a1fff6','#fff'],3,.12,0,17);
        }
      }
      if(p.kind==='kipina'){
        if((p.action==='flash'||p.action==='bolt')&&p.frame<15)
          scatter(p.x,p.y-22,4,voltage,3,.04,0,15);
        if(p.action==='run'&&p.ground&&!(frame%3))scatter(p.x,p.y-3,2,voltage,2,.06,-p.dir*2,10);
        if(p.action==='pulse'&&p.frame===7)scatter(p.x,p.y-53,45,voltage,14,.08,0,23);
      }
      if(p.kind==='karhu'){
        if(p.action==='clap'&&p.frame===10)scatter(p.x+p.dir*39,p.y-48,23,frost,6,.24,p.dir*4);
        if(p.action==='stomp'&&p.ground&&p.frame===9)scatter(p.x,p.y-10,38,frost,10,.3);
        if(p.action==='bound'&&p.frame<15)scatter(p.x,p.y-8,3,frost,4,.32);
      }
      if(['dodge','smoke','hook','boost','flash','bolt','bound'].includes(p.action)&&frame%2===0)
        ghosts.push({p:{...p},left:9,tick:game.tick});
      if(p.action==='hurt'&&hypot(p.vx,p.vy)>9){
        scatter(p.x,p.y-41,3,[colors[p.id],white,'#c8dcff'],3,.04,0,17);
      }
      if(p.action==='run'&&p.ground&&!(frame%5))scatter(p.x,p.y,3,water,2,.19,-p.dir*2,9);
    }
  }
  function effects(still){
    for(const a of particles){
      if(still&&a.glint)continue;
      const s=a.size*min(1,a.left*.18);
      c.globalAlpha=min(1,a.left*.18);
      if(a.glint&&a.left>7&&a.left<15){
        rect(a.x-s,a.y,3*s,s,a.color);
        rect(a.x,a.y-s,s,3*s,a.color);
        rect(a.x,a.y,s,s,white);
      }else rect(a.x,a.y,s,s,a.color);
    }
    c.globalAlpha=1;
    for(const b of bursts){
      if(b.guardHit){
        star(b.x,b.y,still?13:3+b.left*3,b.color,b.angle);
      }else if(b.shatter){
        if(still)continue;
        const k=1-b.left/21;
        for(let i=0;i<20;i++){
          const a=i*2.4,r=43+k*(36+14*(i%6)),size=round(3*(1-k));
          const x=b.x+cos(a)*r,y=b.y+sin(a)*r+55*k*(k-.8);
          if(i%2)rect(x,y,2*size,2*size,white);
          else{
            c.save();c.translate(x,y);c.rotate(a+5*k);
            path([-size*4,-size,0,-2*size,5*size,size,-size,2*size],i%4?'#ff466e':'#ffb941');
            path([-size*4,-size,0,-2*size,5*size,size],white);c.restore();
          }
        }
      }else if(b.arc){
        c.save();c.globalAlpha=min(1,b.left/6);
        const n=Math.ceil(hypot(b.x-b.tx,b.y-b.ty)/5);
        for(let i=0;i<=n;i++){
          const a=i/max(1,n),x=mix(b.x,b.tx,a);
          const y=mix(b.y,b.ty,a)+sin(PI*a)*sin(i*.44+b.left*.3)*14;
          rect(x-6,y-6,12,12,'#7761ff');rect(x-3,y-3,7,7,'#fff6aa');
        }
        c.restore();
      }else if(b.ko){
        c.save();c.translate(b.x,b.y);c.rotate(b.angle);
        const k=b.left/32;
        c.globalAlpha=min(1,k*2);
        for(let i=0;i<14;i++){
          const length=140+(i*47%232);
          const y=(i-7)*9*k;
          const x=(i*73%140)-230*k;
          rect(x,y,length,5+k*8,i%3?b.color:white);
        }
        star(-85*k,0,96*k,white);c.restore();
      }else if(b.ring){
        c.globalAlpha=b.left/12;
        for(let i=0;i<32;i++){
          rect(b.x+(39-b.left*2)*cos(i*.196),b.y+6*sin(i*.196),5,3,b.color);
        }
        c.globalAlpha=1;
      }else{
        const r=b.radius*min(1,b.left/9);
        glow(b.x,b.y,r*1.6,.68);
        star(b.x,b.y,r,b.color,b.angle);
      }
    }
  }
  const tagScale=u=>clamp(.68*dpr/u,1,3.8);
  const tagY=p=>round(p.y)-(p.kind==='agent'?98:109);
  const tagWidth=p=>p.label.length>3?23:15;
  function nameTag(p,teamMode,u,center,y){
    const tag=p.label;
    const col=teamMode?colors[p.team===0?0:1]:colors[p.id];
    const scale=tagScale(u),width=tagWidth(p);
    const tip=clamp((p.x-center)/scale,5-width,width-5);
    c.save();c.translate(round(center),round(y));c.scale(scale,scale);
    path([-width,-20,width+4,-20,width,-5,tip+4,-5,tip,0,tip-5,-5,-width-3,-5],col);
    text(tag,0,-12,13,dark,'Torque');
    if(p.gun>0)rect(-width,-4,(1-p.gun/36)*2*width,2,white);
    c.restore();
  }
  const phantom=document.createElement('canvas');
  phantom.width=phantom.height=320;
  const echo=phantom.getContext('2d');
  const rivalColour='#ff95e3',winColour='#ffe379';
  function finishFlag(x,y,col){
    rect(x,y,2,17,col);
    for(let row=0;row<3;row++)for(let colIndex=row%2;colIndex<4;colIndex+=2)
      rect(x+2+4*colIndex,y+4*row,4,4,col);
  }
  function raceGhost(game,u,dy,layout,lang,still){
    const run=game.run;
    if(!run?.previous)return;
    const {ghost,previous,rival}=run, goal=-previous.peak;
    const goalColour=rival&&!run.beatenAt?rivalColour:winColour;
    const tint=rival?rivalColour:'#80ffff',scale=tagScale(u);
    if(goal<game.lavaY && goal*u+dy>-30){
      for(let x=-416;x<410;x+=24)rect(x,goal-1,14,3,rival?goalColour+'cd':'#ffec8899');
      c.save();c.translate(412,goal);c.scale(scale,scale);
      const end=rival?-88:-65;
      path([0,-14,end,-14,end-9,0,end,13,0,13],'#221330');
      if(rival)finishFlag(-86,-8,goalColour);
      rect(-3,-14,5,27,goalColour);
      text((previous.peak/40).toFixed(1)+' m',-35,0,16,goalColour,'Torque','center',55);
      c.restore();
    }
    if(!ghost?.stocks||game.done)return;
    const p=game.players[0],x=round(ghost.x),y=round(ghost.y);
    const ceiling=((layout.top?layout.bottom+7*dpr:H*.1)-dy)/u;
    const side=y>ceiling&&y-117<ceiling+13*scale;
    if(y>=game.lavaY+106)return;
    const name=rival?rival.name:(lang==='fi'?'HAAMU':'GHOST');
    let half=35;
    if(rival){
      c.font='15px Torque';
      half=clamp(Math.ceil(c.measureText(name).width/2)+8,29,66);
    }
    const together=abs(p.x-x)<(half+(game.regalia?26:21))*scale&&abs(p.y-y)<65;
    if(y>ceiling){
      echo.clearRect(0,0,320,320);
      echo.save();echo.translate(160,205);
      Fighters.draw(echo,ghost,run.replay.tick);
      echo.restore();
      echo.save();echo.globalCompositeOperation='source-atop';
      echo.fillStyle=rival?'#ef43ef9e':'#41efff96';echo.fillRect(0,0,320,320);
      echo.fillStyle=rival?'#ffdeff99':'#d3ffff99';
      for(let i=0;i<320;i+=6)echo.fillRect(0,i,320,2);
      echo.restore();
      c.save();
      c.globalAlpha=together?.36:.74;
      c.drawImage(phantom,x-160,y-205);
      if(!still)for(let i=0;i<10;i++){
        const age=(game.tick+i*7)%29;
        const trail=sin(age*.1+i*3)*25;
        c.globalAlpha=.76-age*.025;
        rect(x+trail,y-26-age*2,3,5,tint);
      }
      c.restore();
    }
    // At the start, or when following an identical line, keep both labels
    // readable even if the player is covering the whole ghost sprite.
    // At the top edge slide the label to the side of the visible sprite.
    // Only show the upward pointer once it is truly offscreen.
    const offset=side?(x>195?-1:1)*(45+(half+7)*scale):0;
    const tx=together?p.x+(p.x>0?-1:1)*(half+26)*scale:x+offset;
    const edge=(W/2-max(safe.left,safe.right))/u-(half+5)*scale;
    const ty=together?tagY(p)-12*scale:y-(side?58:117);
    c.save();c.translate(rival?clamp(tx,-edge,edge):tx,max(ceiling+13*scale,ty));c.scale(scale,scale);
    path([-half,-11,half+1,-11,half-4,9,-half-3,9],rival?'#2a0f36':'#072442');
    rect(2-half,8,2*half-6,2,tint);
    if(y<=ceiling)path([-6,-12,0,-18,6,-12],tint);
    text(name,-1,0,15,tint,'Torque','center',half*2-10);
    c.restore();
  }
  function drawFighters(game,u,teamMode,intro,still,ceiling){
    // Several fighters can share a landing. Keep humans in front and spread
    // just the overlapping labels without moving anyone's collision box.
    const live=game.players.filter(p=>p.stocks&&!p.respawn);
    for(let i=live.length-1;i>=0;i--)if(live[i].cpu)fighter(live[i],game.tick);
    for(let i=live.length-1;i>=0;i--)if(!live[i].cpu)fighter(live[i],game.tick);
    for(const p of live){
      // The passive shield ring resumes once the active barrier drops.
      if(p.action!=='block'||p.power?.kind!=='shield')PowerArt.wear(c,p,game.clock,still);
      if(p.action==='block')drawGuard(p,game.tick,still);
      if(p.guardBreak)dizzy(p,still?0:game.tick);
    }
    const all=game.lavaMode||game.players.length>2||intro>0||game.players[0].kind===game.players[1]?.kind;
    const scale=tagScale(u),limit=W/(2*u)-30*scale;
    // In a solo climb the crown doubles as the player marker. In a party
    // the P1 label sits just above it and still participates in separation.
    const wearer=game.regalia&&live.find(p=>p.id===0&&!p.cpu);
    const size=min(1.42,scale);
    if(wearer){
      const y=tagY(wearer);
      Regalia.crown(c,game.regalia,wearer.x,y,still?0:game.tick,size);
      if(game.solo&&wearer.gun>0){
        rect(wearer.x-15*size,y+size,30*size,4*size,dark);
        rect(wearer.x-15*size,y+2*size,(1-wearer.gun/36)*30*size,2*size,white);
      }
    }
    const tags=live.filter(p=>(all||p.shield)&&!(game.solo&&p===wearer))
      .map(p=>{
        let x=p.x,y=tagY(p);
        const w=(tagWidth(p)+3)*scale;
        if(p===wearer){
          // On low landscape screens tuck the label beside the crown
          // instead of letting it disappear behind the score display.
          if(y-27*size-20*scale<ceiling)x+=(p.x<cam.x?1:-1)*(26*size+w);
          else y-=27*size;
        }
        return {p,x,y,w};
      }).sort((a,b)=>a.x-b.x);
    for(let pass=0;pass<6;pass++){
      let moved=false;
      for(let i=0;i<tags.length;i++)for(let j=i+1;j<tags.length;j++){
        const a=tags[i],b=tags[j],overlap=a.w+b.w+a.x-b.x;
        if(overlap<.5||abs(a.y-b.y)>21*scale)continue;
        a.x=max(cam.x-limit,a.x-overlap/2);
        b.x=min(cam.x+limit,b.x+overlap/2);
        moved=true;
      }
      if(!moved)break;
    }
    for(const {p,x,y} of tags)nameTag(p,teamMode,u,x,y);
  }
  function hudLayout(n,touch,rival){
    const compact=n>2||portrait,top=touch||portrait;
    const u=portrait?W/650:min(W/900,H/490);
    const cols=portrait&&n>=4?Math.ceil(n/2):n;
    const margin=12*u,left=margin+safe.left,right=margin+safe.right;
    const span=W-left-right;
    const hudWidth=compact?min(span/cols-5*u,(rival?265:188)*u):min(246*u,span*.31);
    const hu=hudWidth/240;
    const safeTop=top?max(.022*H,9*u)+safe.top:0;
    const line=portrait?max(52*u,42*dpr):0;
    const lowTimer=touch&&!portrait&&n>2;
    const bottom=safeTop+line+60*hu+(n>cols?68*hu:0);
    return {u,top,cols,margin,left,span,hudWidth,hu,safeTop,line,lowTimer,bottom};
  }
  function rivalScore(game,lang){
    const {rival,ghost,beatenAt}=game.run;
    const accent=beatenAt?winColour:rivalColour;
    const celebrate=beatenAt&&game.tick-beatenAt<105;
    const heading=celebrate?(lang==='fi'?'HAASTE VOITETTU!':'GHOST BEATEN!'):rival.name;
    // Compare peaks at the same instant, then show the final winning margin.
    const target=beatenAt||!ghost?rival.peak:ghost.bestHeight;
    const gap=(game.players[0].bestHeight-target)/40;
    const pace=(gap>0?'+':'')+gap.toFixed(gap&&abs(gap)<.1?2:1)+' m';
    path([0,24,16,0,232,0,240,8,240,26,220,60,8,60,0,52],accent);
    path([3,24,237,24,218,57,9,57,3,51],dark);
    finishFlag(20,4,dark);
    text(heading,46,13,21,dark,'Torque','left',181);
    text(pace,49,41,20,gap>0?'#64ffa9':gap<0?'#ff8b74':white,'Torque','center',77);
    rect(93,30,2,21,accent);
    text((rival.peak/40).toFixed(1)+' m',157,41,26,white,'Road','center',112);
  }
  function soloScore(game,t,layout,lang){
    const {top,margin,left,span,hudWidth,hu,safeTop,line}=layout;
    const y=top?safeTop+line:H-safe.bottom-margin-60*hu;
    const p=game.players[0],best=game.run?.previous,ghost=game.run?.ghost;
    const ahead=game.run?.beatenAt,fi=lang==='fi';
    const diff=ghost?(p.bestHeight-ghost.bestHeight)/40:0;
    const pace=(diff>0?'+':'')+diff.toFixed(1)+' m';
    for(let i=0;i<2;i++){
      const color=i?(ahead?'#ffe16a':'#6ff6ff'):colors[0];
      c.save();c.translate(round(left+i*(span-hudWidth)),round(y));c.scale(hu,hu);
      if(i&&game.run?.rival){
        rivalScore(game,lang);
        c.restore();
        continue;
      }
      path([0,24,16,0,48,0,56,8,232,8,240,16,240,26,220,60,8,60,0,52],color);
      path([3,25,18,3,46,3,54,11,230,11,237,17,237,25,218,57,9,57,3,51],dark);
      const label=i?(ahead?(fi?'ENNÄTYS!':'NEW BEST!'):(fi?'ENNÄTYS':'BEST')):(fi?'HUIPPU':'PEAK');
      const detail=i?(ahead||!ghost?'':pace):(game.tick/60).toFixed(1)+' s';
      if(!i){
        c.save();c.translate(-4,-7);c.scale(2.15,2.15);Fighters.portrait(c,p.kind,1,t,p.variant);c.restore();
      }
      text(label,i?18:62,detail?25:34,21,color,'Torque','left',i?78:50);
      if(detail)text(detail,i?18:62,45,17,i&&diff<0?'#ff8b74':white,'Torque','left',i?72:50);
      const peak=i?best?.peak:p.bestHeight;
      const height=i&&ahead?'+'+((p.bestHeight-peak)/40).toFixed(1):peak==null?null:(peak/40).toFixed(1);
      text(height==null?'—':height+' m',i?160:166,34,30,white,'Road','center',i?118:107);
      c.restore();
    }
  }
  // Mounted on the plate's upper edge, separate from the pickup timer.
  // The red bar counts down the stun in place of the depleted guard.
  function guardMeter(p){
    const broken=p.guardBreak>0;
    const hp=broken?p.guardBreak/72:p.guardHP/100;
    const hue=guardColors[guardStage(p.guardHP)];
    path([50,1,55,-4,184,-4,175,10,57,10],dark);
    path([57,-2,63,-3,69,-2,69,4,63,9,57,4],hue);
    if(broken)path([64,-4,66,-4,64,1,66,2,61,9,62,4,60,3],dark);
    else path([59,0,63,-1,63,6,59,3],white);
    for(let i=0;i<5;i++){
      const x=73+i*20,w=18*clamp(hp*5-i,0,1);
      rect(x,0,18,6,'#323258');rect(x,0,w,6,hue);
      rect(x,0,w,2,'#ffffff82');
    }
  }
  function hud(game,t,layout,teamMode,lang){
    const roster=game.players,n=roster.length;
    const {u,top,cols,margin,left,span,hudWidth,hu,safeTop,line,lowTimer}=layout;
    if(game.solo)soloScore(game,t,layout,lang);
    else for(const p of roster){
      const flip=p.id>=n/2 && n===2,accent=colors[p.id];
      const factor=pulses[p.id]/13||0;
      const x=left+(p.id%cols)*(span-hudWidth)/(cols-1);
      const y=top?safeTop+line+Math.floor(p.id/cols)*68*hu:H-safe.bottom-margin-60*hu;
      c.save();c.translate(round(x),round(y));c.scale(hu,hu);
      if(!p.stocks)c.globalAlpha=.46;
      c.save();
      if(flip){c.translate(240,0);c.scale(-1,1)}
      path([0,24,16,0,48,0,56,8,232,8,240,16,240,26,220,60,8,60,0,52],accent);
      path([3,25,18,3,46,3,54,11,230,11,237,17,237,25,218,57,9,57,3,51],dark);
      if(!p.power||!p.stocks){
        c.save();c.translate(-4,-7);c.scale(2.15,2.15);Fighters.portrait(c,p.kind,1,t,p.variant);c.restore();
      }
      if(p.stocks&&!p.respawn&&(p.action==='block'||p.guardHP<100))guardMeter(p);
      c.restore();
      if(p.power&&p.stocks){
        const {kind,duration,left,charges}=p.power,mid=flip?209:31;
        const hue=PowerArt.color(kind);
        PowerArt.icon(c,kind,mid,29,42,game.clock);
        rect(mid-20,51,40,4,'#323258');
        rect(mid-20,51,40*(duration?left/duration:1),4,hue);
        if(kind==='shield')for(let j=0;j<charges;j++)rect(mid-12+j*10,44,6,5,white);
      }
      const multi=n>2||game.lavaMode;
      const name=multi?p.label+(teamMode?' / '+(p.team===0?'A':'B'):''):names[p.kind];
      text(name,flip?177:62,26,multi?23:20,white,'Torque',flip?'right':'left',multi?62:73);
      if(game.lavaMode){
        const mark=metres(p.bestHeight)+' m';
        text(p.stocks?Math.round(p.damage)+'%':'KO',flip?177:62,45,17,accent,'Torque',flip?'right':'left',62);
        text(mark,flip?62:178,34,32,white,'Road','center',87);
        c.restore();continue;
      }
      const maxStocks=p.startStocks||3;
      for(let j=0;j<maxStocks;j++){
        const step=min(16,71/maxStocks),dx=(flip?172:68)+(flip?-1:1)*j*step;
        const r=min(6,step*.43);
        path([dx,45-r,dx+r,45,dx,45+r,dx-r,45],j<p.stocks?accent:'#313252');
      }
      const dmg=p.damage;
      const col=dmg>=100?'#ff5257':dmg>=60?'#ffbd38':white;
      const value=p.stocks?Math.round(dmg)+'%':'KO';
      const size=value.length>=4?34:39;
      const bump=1+factor*.16;
      text(value,flip?62:178,35,size*bump,factor>.7?white:col,'Road','center',multi?93:74);
      c.restore();
    }
    const timer=Math.ceil(game.time/60),time=('0'+Math.floor(timer/60)).slice(-2)+':'+('0'+timer%60).slice(-2);
    const lava=game.overtime>0||game.lavaMode;
    const tu=u*(portrait?1.48:1);
    const timerY=lowTimer?H-max(.017*H,safe.bottom+3*dpr)-max(34*dpr,30*tu)/2-15*tu:(safeTop||safe.top+7*tu);
    c.save();c.translate(W/2,timerY);c.scale(tu,tu);
    path([-66,26,-48,0,63,0,66,5,50,30,-61,30],lava?'#510f22':dark);
    path([-66,24,-50,0,-46,0,-63,26],colors[0]);
    path([66,6,50,30,46,30,63,4],colors[0]);
    if(game.lavaMode){
      text(round(SFX.bpm(game.heat)),-13,15,20,'#fff09d','Road');
      text('BPM',25,15,14,white);
      for(let i=0;i<10;i++)rect(-46+i*9,28,8,4,i<=game.heat*9?'#ff8b17':'#78252a');
    }else if(lava){
      text(lang==='fi'?'LAAVA':'LAVA',1,15,21,'#ffdb68','Road');
    }else text(time,0,15,22,timer<=15?'#ff625e':white,'Road');
    c.restore();
    const ready=roster.find(p=>p.stocks&&p.power?.kind==='super'&&!p.cpu);
    if(!game.done&&(ready||notice&&notice.until>game.clock)){
      const {p,kind}=ready?{p:ready,kind:'super'}:notice;
      const fi=lang==='fi',col=PowerArt.color(kind);
      const hint=ready?(fi?'PAINA ERIKOIS':'PRESS SPECIAL'):
        p&&kind==='hammer'?(fi?'PIDÄ ISKU':'HOLD ATTACK'):
        p&&kind==='heart'?(fi?'PARANNUS':'HEAL'):
        p&&Arena.items[kind]?Arena.items[kind]/60+' s':'';
      const label=(p?p.label+'  ·  ':'')+items[kind][+fi].toUpperCase()+(hint?'  ·  '+hint:'');
      const s=portrait?tu*1.14:u*1.12;
      const y=max(timerY*(lowTimer?0:1)+(lowTimer?0:34*tu),top?layout.bottom+3*u:0);
      c.save();c.translate(round(W/2),round(y));c.scale(s,s);
      if(!ready)c.globalAlpha=min(1,(notice.until-game.clock)/14);
      c.font='18px Torque';
      const d=min(147,c.measureText(label).width/2+23);
      path([-d-5,24,-d,0,d+5,0,d,24],dark);
      rect(-d-4,23,2*d+4,2,col);
      PowerArt.icon(c,kind,12-d,12,22);
      text(label,12,13,18,col,'Torque','center',2*d-36);
      c.restore();
    }
  }
  function shout(s,y,u,colour=white){
    c.save();c.translate(W*.5,y);c.scale(u,u);
    c.font='80px Road';const d=min(332,c.measureText(s).width/2);
    path([-d-27,24,-d-17,-14,d+32,-26,d+19,16],'#070720c9');
    text(s,1,7,80,dark,'Road','center',660);text(s,0,0,80,colour,'Road','center',660);
    c.restore();
  }
  function introControls(game,fi){
    const humans=game.players.filter(p=>!p.cpu).length;
    const solo=humans===1;
    if(game.lavaMode&&!solo)return '';
    // Seats count human players only. A pad reserved for a later player
    // shouldn't replace keyboard instructions in a one-player match.
    const seats=Controls.seats().slice(0,humans);
    const first=seats.findIndex(index=>index!=null);
    function buttons(index){
      const layout=Controls.layout(index);
      const keys=action=>layout[action].map(n=>Controls.buttonName(index,n).toUpperCase()).join('/');
      const jump=keys('jump');
      return [jump==='A/Y'?'A':jump,keys('attack'),keys('special'),keys('dodge'),keys('block')];
    }
    const pad=first>=0&&buttons(seats[first]);
    if(!pad&&!solo)return '';
    const keyboard=!pad&&Controls.keyLayout(0);
    const key=action=>Controls.keyName(keyboard[action],fi).toUpperCase();
    if(game.lavaMode){
      const jump=pad?pad[0]:key('jump');
      return jump+(fi?'   HYPPÄÄ KAHDESTI     •     SININEN TASO   SUPERHYPPY':'   DOUBLE JUMP     •     BLUE SPRINGS   SUPER JUMP');
    }
    const labels=fi?['HYPPY','ISKU','ERIKOIS','VÄISTÖ','TORJUNTA']:['JUMP','ATTACK','SPECIAL','DODGE','BLOCK'];
    if(!pad){
      const move=key('left')+' '+key('right')+(fi?'  LIIKU':'   MOVE');
      const actions=['jump','attack','special','dodge','block'];
      return [move,...actions.map((a,i)=>key(a)+(fi?'  ':'   ')+labels[i])].join('     ');
    }
    const targeted=first>0||seats.slice(1).some(i=>i!=null&&buttons(i).some((key,j)=>key!==pad[j]));
    return (targeted?'P'+(first+1)+'  ·  ':'')+pad.map((key,i)=>key+'  '+labels[i]).join('     ');
  }
  function draw(game,opts){
    const {touch=false,still=false,teamMode=false,shakeOn=true,intro=0,ended=0,lang='en',t}=opts;
    // Only the opening and closing shutters expose the arena.
    if(game?.cinema&&game.cinema.frame>=7&&game.cinema.frame<=117){
      PowerArt.cinema(c,game,W,H,lang,still,safe);
      return;
    }
    const title=!game;
    const layout=game&&hudLayout(game.solo?2:game.players.length,touch,game.run?.rival);
    const stage=game?.stage||opts.stage;
    const {x,y,scale,base}=follow(game,touch,layout,intro,still);
    const vibration=shakeOn&&!still?shake:0;
    const u=scale*(1+(!still&&shakeOn?zoom:0));
    const dx=W/2-x*u+(random()-.5)*vibration*u,dy=base+y*(scale-u)+(random()-.5)*vibration*u;
    if(stage.id==='pasila')scenery(x,max(-900,y),t,title,still);
    else landscape(stage.id,x,y,t,title,still);
    if(game?.lavaMode){
      rect(0,0,W,H,'#130d2d49');
      gradient(H*.42,H*.58,'#af0f1800','#fa431076');
    }
    c.save();
    c.translate(round(dx),round(dy));c.scale(u,u);
    if(game?.lavaMode){
      rails(game,-dy/u-4,(H-dy)/u+4,u);
      PlatformArt.draw(c,game,still?0:t,-dy/u-5);
      if(game.solo)raceGhost(game,u,dy,layout,lang,still);
    }else if(stage.id==='pasila')drawStage(game,t,-dy/u-5);
    else PlatformArt.draw(c,game||demos[Stages.indexOf(stage)],still?0:t,-dy/u-5);
    if(game?.overtime||game?.lavaMode)Lava.draw(c,game.lavaY,-dx/u,(W-dx)/u,(H-dy)/u,game.tick,still,game.lavaMode?game.heat:undefined);
    if(opts.previewLava)Lava.draw(c,(H*.88-dy)/u,-dx/u,(W-dx)/u,(H-dy)/u,t,still,.5);
    if(title)attract(still?0:t);
    else{
      if(game.drop)PowerArt.drop(c,game.drop,game.clock,still);
      if(!still)for(const a of ghosts){
        c.globalAlpha=.28*a.left/9;fighter(a.p,a.tick,true);
      }
      c.globalAlpha=1;
      const ceiling=(layout.top?layout.bottom+4*dpr:safe.top+H*.09);
      drawFighters(game,u,teamMode,intro,still,(ceiling-dy)/u);
      for(const s of game.shots){
        if(s.rocket)rocket(s,still?0:t);
        else if(s.ice)iceShard(s,still?0:t);
        else projectile(s.x,s.y,s.dir,s.reflected);
      }
      effects(still);
    }
    c.restore();
    if(!still&&stage.id==='pasila')rain(t,max(W,H*.93),true);
    if(game){
      if(touch)Controls.fadeNear(game.players,dx/dpr,dy/dpr,u/dpr);
      if(flare>.009&&!still&&shakeOn){c.globalAlpha=flare;rect(0,0,W,H,'white');c.globalAlpha=1}
      hud(game,t,layout,teamMode,lang);
      if(intro>0){
        const controls=!touch&&introControls(game,lang==='fi');
        if(controls){
          c.save();
          const scale=min(W/770,H/445);
          c.translate(W/2,H*.735);c.scale(scale,scale);
          c.globalAlpha=min(1,intro/13);
          // Give longer key names room without shrinking the default hint.
          c.font='16px Torque';
          const half=clamp(c.measureText(controls).width/2+21,250,340);
          path([-half,14,9-half,-14,half,-14,half-9,14],dark);
          text(controls,0,1,16,white,'Torque','center',2*half-42);
          c.restore();
        }
        const k=intro<=24?intro/24:((intro-24)%36)/36;
        const label=intro>24?Math.ceil((intro-24)/36):game.lavaMode?(lang==='fi'?'KIIPEÄ!':'CLIMB!'):(lang==='fi'?'TAISTELE!':'FIGHT!');
        shout(label,H*(portrait?.33:.38),min(W/850,H/530)*(1+.12*k),intro>24?white:'#ff991c');
      }else if(ended)shout(game.solo?(game.players[0].bestHeight/40).toFixed(1)+' m':'KO!',H*.4,min(W/850,H/510),'#ffbc32');
      else if(game.overtime>0&&game.overtime<112){
        const bannerY=max(H*.215,layout.bottom+34*layout.u);
        c.save();c.globalAlpha=min(1,(112-game.overtime)/22);
        shout(lang==='fi'?'LAAVA NOUSEE!':'LAVA RISING!',bannerY,min(W/865,H/760)*.78,'#ffb634');
        c.restore();
      }
      if(game.cinema)PowerArt.cinema(c,game,W,H,lang,still,safe);
    }
  }
  function model(canvas,kind,dir,t,win=false){
    const ctx=canvas.getContext('2d');
    const w=round(200*canvas.clientWidth/max(1,canvas.clientHeight));
    if(canvas.width!==w||canvas.height!==200){canvas.width=w;canvas.height=200;}
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,200);
    const item=canvas.dataset.regalia;
    const scale=min(w/148,item?1.26:1.42);
    ctx.translate(w/2-(kind==='artio'?12:0)*dir,item?181:175);ctx.scale(scale,scale);
    Fighters.draw(ctx,{kind,variant:Number(canvas.dataset.variant)||0,frame:Math.floor(t),dir,action:win?'victory':'idle',ground:true},t);
    if(item){
      const [stage,place]=item.split('-');
      const y=kind==='agent'?-92:kind==='karhu'?-109:-104;
      Regalia.crown(ctx,{stage,place:+place},0,y,t);
    }
  }
  window.View={load,draw,tick,reset,resize,model,names,colors,metres,items};
})();
