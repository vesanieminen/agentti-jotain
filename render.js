/* Pasila. The renderer never advances the simulation. All world locations
   use the middle of the bridge as their origin, with positive y down. */
(() => {
  'use strict';
  const canvas=document.querySelector('#world'), c=canvas.getContext('2d',{alpha:false});
  const {min,max,abs,round,cos,sin,PI,random,hypot}=Math;
  const clamp=(n,a,b)=>min(b,max(a,n)), mix=(a,b,t)=>a+(b-a)*t;
  const colors=['#ff8214','#21c2ff','#54f6a4','#ff64b5','#ffe063','#b49aff'];
  const names={artio:'K. ARTIO',agent:'AGENTTI JOTAIN'};
  const white='#fff8e4',dark='#0a0a23';
  let sky,bridge,W,H,portrait,cam,safe,dpr,frame=0,shake=0,flare=0,zoom=0,particles=[],ghosts=[],bursts=[],pulses=[];
  async function load(){
    [sky,bridge]=await Promise.all([loadImage('assets/pasila.png'),loadImage('assets/bridge.png'),Fighters.load()]);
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
  function follow(game,title,touch,layout){
    const live=game?.players.filter(p=>p.stocks && !p.respawn)||[];
    const wide=touch&&!portrait;
    const available=wide?W-2*max(safe.left,safe.right):W;
    const unit=min(available/900,H/(wide&&!title?565:504));
    let x=0,y=-69,scale=unit,base=H*(portrait?(title?.54:.423):title?.641:touch?.59:.621);
    let ceiling=0,above=0;
    if(!title && live.length){
      const xs=live.map(p=>p.x),ys=live.map(p=>p.y);
      const left=min(...xs,-218),right=max(...xs,218),top=min(...ys,-145),bottom=max(...ys,0);
      x=(left+right)*.5;
      above=wide?min(...ys,-128)-134:top-126;
      const below=bottom+(portrait?90:touch?185:114);
      const midpoint=(above+below)/2;
      ceiling=wide?layout.bottom+3*dpr:H*(portrait?.13:.09);
      const floor=wide?H*.79-safe.bottom:H*(portrait?.69:.86);
      const fitY=wide?(floor-ceiling)/(bottom-above):(portrait?min(H*.64,W*.89):H*.915)/(below-above);
      scale=min(unit*1.065,available/(right-left+192),fitY);
      const yMax=floor-bottom*scale;
      const yMin=ceiling-above*scale;
      base=wide||yMax>=yMin?clamp(base,yMin,yMax):H*(portrait?.39:.49)-midpoint*scale;
      y=midpoint;
    }
    if(!cam)cam={x,y,scale,base};
    const speed=scale<cam.scale?.22:.06;
    cam.x=mix(cam.x,x,.13);cam.y=mix(cam.y,y,.08);cam.base=mix(cam.base,base,.135);
    cam.scale=mix(cam.scale,scale,speed);
    if(wide&&live.length){
      // A fast launch can outrun the camera easing. Keep the highest fighter
      // clear of the HUD while zooming out, even for four-player co-op.
      cam.scale=min(cam.scale,scale*1.07);
      cam.base=max(cam.base,ceiling-above*cam.scale);
    }
    return cam;
  }
  function scenery(x,y,t,title,still){
    // Background subtly lags behind the action, keeping the skyline stable.
    const sw=max(W*1.048,min(H*(portrait?1.13:1.75),W*1.98)),sh=sw*941/1672;
    const sx=(W-sw)/2-x*.075*sw/1000;
    const sy=H*(portrait?(title?.305:.18):-.015)-(y+69)*.025*sh/500;
    rect(0,0,W,H,'#0c1335');
    c.imageSmoothingEnabled=true;
    c.drawImage(sky,round(sx),round(sy),round(sw),round(sh));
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
  function projectile(x,y,dir,blue){
    c.save();c.translate(round(x),round(y));c.scale(dir,1);
    glow(-7,0,22,.55);
    rect(-33,-1,18,2,blue?'#8beeff88':'#ffaf2999');
    rect(-17,-2,18,4,blue?'#69bfff':'#ff9810');
    rect(-15,-1,16,2,blue?'#ecffff':'#ffffbf');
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
    if(p.action==='hurt'&&p.frame<3&&!ghost){
      c.globalCompositeOperation='lighter';
    }
    Fighters.draw(c,p,t);
    c.restore();
  }
  // A short, silent demonstration of the two-shot parry, slowed on contact.
  function attract(t){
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
  function event(e,game){
    const {x,y,type,id,power=0,dir}=e,p=game.players[id],color=colors[id];
    let sound=type;
    switch(type){
      case 'ko': {
        const posX=clamp(x,-500,500),posY=clamp(y,-350,200);
        bursts.push({x:posX,y:posY,angle:Math.atan2(y+42,x),color,ko:true,left:32});
        scatter(posX,posY,85,[color,white,white,color],18,.12,0,47);
        shake=14;flare=.25;zoom=.046;break;
      }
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
        scatter(x,y,10,water,e.double?3:4,.13,0,12);break;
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
    SFX.play(e.second?'shot2':sound,clamp(x/580,-1,1),type==='land'?.4+.6*power:1);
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
    if(game.freeze)return;
    for(const p of game.players){
      if(p.respawn||!p.stocks)continue;
      if((p.action==='dodge'||p.action==='smoke'||p.action==='hook'||p.action==='boost')&&frame%2===0)
        ghosts.push({p:{...p},left:9,tick:game.tick});
      if(p.action==='hurt'&&hypot(p.vx,p.vy)>9){
        scatter(p.x,p.y-41,3,[colors[p.id],white,'#c8dcff'],3,.04,0,17);
      }
      if(p.action==='run'&&p.ground&&!(frame%5))scatter(p.x,p.y,3,water,2,.19,-p.dir*2,9);
    }
  }
  function effects(){
    for(const a of particles){
      const s=a.size*min(1,a.left*.18);
      c.globalAlpha=min(1,a.left*.18);
      rect(a.x,a.y,s,s,a.color);
    }
    c.globalAlpha=1;
    for(const b of bursts){
      if(b.ko){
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
  function nameTag(p,game,t,teamMode){
    const tag=p.label;
    const col=teamMode?colors[p.team===0?0:1]:colors[p.id];
    const y=round(p.y)-(p.kind==='artio'?109:98);
    const x=round(p.x),width=tag.length>3?23:15;
    path([x-width,y-20,x+width+4,y-20,x+width,y-5,x+4,y-5,x,y,x-5,y-5,x-width-3,y-5],col);
    text(tag,x,y-12,13,dark,'Torque');
    if(p.gun>0)rect(x-width,y-4,(1-p.gun/36)*2*width,2,white);
  }
  function hudLayout(n,touch){
    const compact=n>2||portrait,top=touch||portrait;
    const u=portrait?W/650:min(W/900,H/490);
    const cols=portrait&&n>=4?Math.ceil(n/2):n;
    const margin=12*u,left=margin+safe.left,right=margin+safe.right;
    const span=W-left-right;
    const hudWidth=compact?min(span/cols-5*u,188*u):min(246*u,span*.31);
    const hu=hudWidth/240;
    const safeTop=top?max(.022*H,9*u)+safe.top:0;
    const line=portrait?max(52*u,42*dpr):0;
    const lowTimer=touch&&!portrait&&n>2;
    const bottom=safeTop+line+60*hu;
    return {u,top,cols,margin,left,span,hudWidth,hu,safeTop,line,lowTimer,bottom};
  }
  function hud(game,t,layout,teamMode){
    const roster=game.players,n=roster.length;
    const {u,top,cols,margin,left,span,hudWidth,hu,safeTop,line,lowTimer}=layout;
    for(const p of roster){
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
      c.save();c.translate(-4,-7);c.scale(2.15,2.15);Fighters.portrait(c,p.kind,1,t,p.variant);c.restore();
      c.restore();
      const multi=n>2;
      const name=multi?p.label+(teamMode?' / '+(p.team===0?'A':'B'):''):names[p.kind];
      text(name,flip?177:62,26,multi?23:20,white,'Torque',flip?'right':'left',multi?62:73);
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
    const tu=u*(portrait?1.48:1);
    const timerY=lowTimer?H-max(.017*H,safe.bottom+3*dpr)-max(34*dpr,30*tu)/2-15*tu:(safeTop||safe.top+7*tu);
    c.save();c.translate(W/2,timerY);c.scale(tu,tu);
    path([-66,26,-48,0,63,0,66,5,50,30,-61,30],dark);
    path([-66,24,-50,0,-46,0,-63,26],colors[0]);
    path([66,6,50,30,46,30,63,4],colors[0]);
    text(time,0,15,22,timer<=15?'#ff625e':white,'Road');
    c.restore();
  }
  function shout(s,y,u,colour=white){
    c.save();c.translate(W*.5,y);c.scale(u,u);
    c.font='80px Road';const d=min(332,c.measureText(s).width/2);
    path([-d-27,24,-d-17,-14,d+32,-26,d+19,16],'#070720c9');
    text(s,1,7,80,dark,'Road','center',660);text(s,0,0,80,colour,'Road','center',660);
    c.restore();
  }
  function draw(game,opts){
    const {touch=false,still=false,teamMode=false,shakeOn=true,intro=0,ended=0,lang='en',t}=opts;
    const title=!game;
    const layout=game&&hudLayout(game.players.length,touch);
    const {x,y,scale,base}=follow(game,title,touch,layout);
    const vibration=shakeOn&&!still?shake:0;
    const u=scale*(1+(!still&&shakeOn?zoom:0));
    const dx=W/2-x*u+(random()-.5)*vibration*u,dy=base+(random()-.5)*vibration*u;
    scenery(x,y,t,title,still);
    c.save();
    c.translate(round(dx),round(dy));c.scale(u,u);
    drawStage(game,t,-dy/u-5);
    if(title)attract(still?0:t);
    else{
      if(!still)for(const a of ghosts){
        c.globalAlpha=.28*a.left/9;fighter(a.p,a.tick,true);
      }
      c.globalAlpha=1;
      for(const p of game.players){
        if(p.respawn||!p.stocks)continue;
        fighter(p,game.tick);
        if(game.players.length>2||p.shield||intro>0||game.players[0].kind===game.players[1].kind)
          nameTag(p,game,game.tick,teamMode);
      }
      for(const s of game.shots)projectile(s.x,s.y,s.dir,s.reflected);
      effects();
    }
    c.restore();
    if(!still)rain(t,max(W,H*.93),true);
    if(game){
      if(touch)Controls.fadeNear(game.players,dx/dpr,dy/dpr,u/dpr);
      if(flare>.009&&!still&&shakeOn){c.globalAlpha=flare;rect(0,0,W,H,'white');c.globalAlpha=1}
      hud(game,t,layout,teamMode);
      if(intro>0){
        if(!touch&&game.players[1]?.cpu&&game.players.length===2&&!Controls.padCount()){
          c.save();
          const scale=min(W/770,H/445);
          c.translate(W/2,H*.735);c.scale(scale,scale);
          c.globalAlpha=min(1,intro/13);
          path([-222,14,-213,-14,222,-14,213,14],dark);
          const controls=lang==='fi'?'A D  LIIKU      VÄLI  HYPPY      F  ISKU      G  ERIKOIS      H  VÄISTÖ':
            'A D   MOVE      SPACE   JUMP      F   ATTACK      G   SPECIAL      H   DODGE';
          text(controls,0,1,16,white,'Torque','center',405);
          c.restore();
        }
        const k=intro<=24?intro/24:((intro-24)%36)/36;
        const label=intro>24?Math.ceil((intro-24)/36):(lang==='fi'?'TAISTELE!':'FIGHT!');
        shout(label,H*(portrait?.33:.38),min(W/850,H/530)*(1+.12*k),intro>24?white:'#ff991c');
      }else if(ended) shout(game.time<=0?(lang==='fi'?'AIKA!':'TIME!'):'KO!',H*.4,min(W/850,H/510),'#ffbc32');
    }
  }
  function model(canvas,kind,dir,t,win=false){
    const ctx=canvas.getContext('2d');
    const w=round(200*canvas.clientWidth/max(1,canvas.clientHeight));
    if(canvas.width!==w||canvas.height!==200){canvas.width=w;canvas.height=200;}
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,200);
    ctx.translate(w/2-(kind==='artio'?12:0)*dir,175);ctx.scale(min(w/148,1.42),min(w/148,1.42));
    Fighters.draw(ctx,{kind,variant:Number(canvas.dataset.variant)||0,frame:Math.floor(t),dir,action:win?'victory':'idle',ground:true},t);
  }
  window.View={load,draw,tick,reset,resize,model,names,colors};
})();
