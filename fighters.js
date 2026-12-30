/* VÄISTÄ! — articulated pixel sprites. One sprite pixel is two world units.
   Parts are stamped into a little integer framebuffer, keeping diagonals crisp
   through rotation, movement and the camera's zoom. */
(() => {
  'use strict';
  const { sin, cos, abs, round, ceil, min, max, hypot, PI } = Math;
  const clamp = x => max(0, min(1, x));
  const mix = (a,b,t) => a+(b-a)*t;
  const base = {
    '#':'190f28', k:'2c1227', i:'150d20', z:'371632',
    m:'2a1c39', n:'352541', v:'473650', a:'6b5270', d:'837087',
    b:'464771', B:'38588d', c:'3f9ff8', C:'9ddfff', L:'dffbff',
    r:'74152a', t:'a42729', u:'d83c14', o:'fe6006', O:'ff8217', y:'ffb535',
    w:'b27573', W:'ead1be', h:'fff0d9', f:'ffffff',
    s:'d78070', e:'f2a379', p:'ffc595', P:'ffdeaf',
    R:'8b1733', T:'f6153b', F:'ff3341', Y:'ffe446',
    g:'5f4049', G:'906452', j:'4c303e', J:'c88d5a'
  };
  const SIZE=176, X=88, Y=118;
  const bitmap=new ImageData(SIZE,SIZE);
  const bytes=new Uint8ClampedArray(4), word=new Uint32Array(bytes.buffer);
  const ink=new Uint32Array(bitmap.data.buffer);
  // Duplicate fighters get a dyed uniform. A,D,E,H,K are cape shades,
  // separate from the permanent safety orange on the cone and blade.
  function uniform(dye={},suit={}) {
    const colors={
      ...base, A:base.r, D:base.t, E:base.u, H:base.o, K:base.O, ...dye, ...suit
    };
    for(const k in colors) {
      bytes.set(colors[k].match(/../g).map(x=>parseInt(x,16)).concat(255));
      colors[k]=word[0];
    }
    return colors;
  }
  const uniforms=[
    uniform(),
    uniform(
      {A:'11348b',D:'1250cb',E:'1286fe',H:'12cfff',K:'a0f4ff',R:'1c62ca',T:'09c6ff',F:'9af8ff'},
      {m:'162849',n:'1f3861',v:'295391',a:'4f85c0',b:'3894ed',B:'3fafed',c:'75ecff',C:'a8f9ff',G:'24beff'}
    ),
    uniform(
      {A:'0c514c',D:'098f69',E:'11be7c',H:'49f690',K:'d4ff84',R:'089066',T:'29f594',F:'bbff9d'},
      {m:'182934',n:'213d45',v:'306058',a:'568472',b:'33a579',B:'42b589',c:'62f49b',C:'ccffb9',G:'32eb90'}
    ),
    uniform(
      {A:'712461',D:'af216d',E:'eb3599',H:'ff6cb7',K:'ffd1ed',R:'b62d79',T:'ff59be',F:'ffc6f4'},
      {m:'331d42',n:'52285b',v:'733c76',a:'a75a95',b:'b9408d',B:'da56a5',c:'ff87db',C:'ffc2f1',G:'ff6bb3'}
    )
  ];
  let C=uniforms[0];
  function dot(x,y,c) {
    const xx=X+round(x);
    if(xx>=0 && xx<SIZE) ink[(Y+round(y))*SIZE+xx]=C[c];
  }
  function box(x,y,w,h,c) {
    const xx=X+round(x), yy=Y+round(y), col=C[c];
    for(let i=yy; i<yy+h; i++) {
      if(i<0||i>=SIZE) continue;
      const start=i*SIZE+max(0,xx), end=i*SIZE+min(SIZE,xx+w);
      for(let j=start; j<end; j++) ink[j]=col;
    }
  }
  // Stroke between the centers of round-cornered square nibs.
  function line(x,y,x1,y1,w,c) {
    const steps=ceil(max(abs(x1-x),abs(y1-y)))||1, h=w>>1;
    const dx=(x1-x)/steps, dy=(y1-y)/steps;
    for(let i=0;i<=steps;i++,x+=dx,y+=dy) {
      if(w===1) dot(x,y,c);
      else if(w<4) box(x-h,y-h,w,w,c);
      else {
        box(x-h,y-h+1,w,w-2,c);
        box(x-h+1,y-h,w-2,1,c);
        box(x-h+1,y-h+w-1,w-2,1,c);
      }
    }
  }
  function trace(c,p,w=1) {
    for(let i=2;i<p.length;i+=2) line(p[i-2],p[i-1],p[i],p[i+1],w,c);
  }
  const crossings=[];
  function shape(c,p,border) {
    let y0=p[1],y1=y0;
    for(let i=3;i<p.length;i+=2) {y0=min(y0,p[i]); y1=max(y1,p[i])}
    for(let y=ceil(y0);y<=y1;y++) {
      crossings.length=0;
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
        const a=p[i+1], b=p[j+1];
        if((a<=y)!==(b<=y)) crossings.push(p[i]+(y-a)*(p[j]-p[i])/(b-a));
      }
      crossings.sort((a,b)=>a-b);
      for(let i=1;i<crossings.length;i+=2) {
        const x=round(crossings[i-1]);
        box(x,y,round(crossings[i])-x+1,1,c);
      }
    }
    if(border){
      trace(border,p);
      line(p[0],p[1],p[p.length-2],p[p.length-1],1,border);
    }
  }
  const cone = [
    '........#####...............',
    '.......#toOOO#..............',
    '.......#uooyOO#.............',
    '......#tuoooyO#.............',
    '......#tuooohff#............',
    '......#rWhffffff#...........',
    '.....#wWhfffffff#...........',
    '.....#Whhffffffff#..........',
    '.....#WhfffooooyyO#.........',
    '....#twuuuuooooyyO#.........',
    '....#rtuuoooooooyyO#........',
    '....#tuuooooohffffff#.......',
    '...#rtuWhfffffffffff#.......',
    '...#wWhhfffffffffffff#......',
    '...#WhfffffooooooyyyOO#.....',
    '..#zWhttuuooOGGGGGGGGGG##...',
    '..#rtuoooGGGaaavvvvvvvvnn###',
    '.#ruOGGGavvvvnn###########z#',
    '##Ggvvvnn#######zmmvvmn####.',
    '#vvnm#######mmvvmm#vvvmm#...',
    '#m######mmvvvvm##se#mvvmm#..',
    '.####mmmvvmm##eppppp#mm##...',
    '...#zmbvmm##sep#pppp#pp#....',
    '...#mmmm##vm#pp#pppp#pP#....',
    '..#mm####zvm#pp#pppp#pP#....',
    '.###..#z##mv##ppppppPP#.....',
    '....#zm##z#####pppp###......',
    '...###..#z##..#####.........'
  ];
  const shades = [
    '........####...######.....',
    '......##nvba###bcCCcc##...',
    '....##nvvaaavv###nbBBcc#..',
    '...#nvvvnnnnaavvn##mmbCc#.',
    '..#nmm########vvvn##mmBc#.',
    '..#m##vvvvm########mmnBc#.',
    '.##vvaavv##ppppp##mmmbc#..',
    '.#bvvvmm#seeppppp#mm##c#..',
    '#cvmm##m#eppppppp##esp#...',
    '#cm##mm##ppppppppppppp#...',
    '.##mm#s########ppp########',
    '..#n#epe##iicci####iicc##.',
    '..#m#e###p#cccii##e#ccii#.',
    '..#m#p#C#e#ciii##ep#iii#..',
    '...##e###pe#####pppp###...',
    '....##ef#pppppppppppp#....',
    '.....##f#eppppppp##pP#....',
    '......#Wd##eppppppPP#.....',
    '.......##f##eepppp##......',
    '........#d##s#####........'
  ];
  // Rotate by reverse lookup to avoid one-pixel seams in the cone and hair.
  function stamp(art,x,y,ox,oy,a,replace) {
    const s=sin(a), c=cos(a), r=32;
    x=round(x); y=round(y);
    for(let j=-r;j<=r;j++){
      let u=ox-r*c+j*s, v=oy+r*s+j*c;
      for(let i=-r;i<=r;i++,u+=c,v-=s) {
        const row=art[round(v)];
        if(!row) continue;
        const col=row[round(u)];
        if(col && col!=='.') dot(i+x,j+y,replace?replace(col,round(u),round(v)):col);
      }
    }
  }
  function head(isCone,x,y,a,t,closed) {
    if(isCone){
      const blink=closed || (t+39)%157<5;
      stamp(cone,x,y,14,26,a,blink?(c,u,v)=>(u===15||u===20)&&v<24&&v>=22?'p':c:null);
      // Protect the single-pixel eyes when a rotated row rounds up or down.
      for(const u of [1,6]) {
        const eyeX=round(x)+u*cos(a)+2*sin(a), eyeY=round(y)+u*sin(a)-2*cos(a);
        if(blink) line(eyeX-1,eyeY,eyeX,eyeY,1,'#');
        else line(eyeX,eyeY,eyeX+2*sin(a),eyeY-2*cos(a),1,'#');
      }
    }else{
      const glint=(t+51)%180;
      stamp(shades,x,y,12,19,a,glint<10?(c,u,v)=>v>=11&&v<=13&&u+v-11===glint+10&&'ic#'.includes(c)?'L':c:null);
    }
  }

  // A leg is bent at the knee in the direction of travel.
  function leg(cone,x,y,footX,footY,bend,near) {
    const kx=round((x+footX)/2+bend), ky=round((y+footY-3)/2)-1;
    const front=near?'v':'n', side=near?'n':'m';
    const p=[x,y,kx,ky,footX,footY-3];
    trace('#',p,7);
    trace(side,p,5);
    line(x,y-1,kx,ky-1,3,front);
    line(kx+1,ky,footX+1,footY-4,2,front);
    if(near && !cone) {
      line(kx+2,ky,kx+1,ky-2,1,'b');
      dot(kx+2,ky-1,'c');
    }
    const bx=round(footX),by=round(footY);
    box(bx-3,by-5,6,5,'#');
    box(bx-2,by-3,7,3,'#');
    box(bx-3,by-2,9,2,'#');
    box(bx-2,by-3,5,2,cone?'j':'m');
    box(bx-2,by-4,4,1,cone?'v':'n');
    box(bx+1,by-3,3,1,near?'a':'v');
    box(bx+3,by-2,2,1,near?'v':'n');
    if(cone) {
      box(bx,by-5,2,2,'E');
      box(bx,by-5,2,1,'K');
    }else{
      dot(bx+3,by-3,'L');
      dot(bx+2,by-3,'C');
      if(near) dot(bx+1,by-4,'c');
    }
  }
  function sleeve(isCone,x,y,elbowX,elbowY,handX,handY,near){
    const p=[x,y,elbowX,elbowY,handX,handY];
    trace('#',p,6);
    trace(near?'v':'n',p,4);
    line(x,y-1,elbowX,elbowY-1,2,near?'a':'v');
    line(elbowX,elbowY+1,handX,handY+1,1,'m');
    const t=clamp(3.2/(hypot(handX-elbowX,handY-elbowY)||1));
    const mx=mix(handX,elbowX,t), my=mix(handY,elbowY,t);
    box(mx-1,my-2,3,3,isCone?'e':'W');
    box(mx-1,my-2,3,2,isCone?'p':'f');
    if(!isCone && near){
      line(x-1,y-2,elbowX-1,elbowY-2,1,'b');
      dot(x-2,y-2,'c');
    }
  }
  function hand(isCone,x,y) {
    line(x,y,x+1,y,5,'#');
    box(x-1,y-1,4,3,isCone?'v':'e');
    box(x,y-1,3,2,isCone?'a':'p');
    box(x+1,y-1,1,2,isCone?'v':'P');
    dot(x+2,y+1,'#');
  }
  function coat(cone,x,y,nx,ny,t,wave){
    const dark=cone?'j':'n';
    shape(dark,[nx-4,ny,nx+4,ny,nx+6,ny+3,x+5,y+1,x,y+2,x-7,y+1,nx-5,ny+3],'#');
    shape('v',[nx-3,ny+1,nx+1,ny+2,x+1,y-1,x-5,y-1]);
    if(cone){
      line(x-5,y-2,x+5,y-2,3,'#');
      box(x-4,y-2,9,1,'g');
      box(x,y-3,2,2,'H');
      box(x-7,y-3,5,5,'#');
      box(x-6,y-2,3,3,'G');
      box(x-6,y-2,3,1,'J');
      dot(x-5,y-1,'g');
      line(nx-2,ny+1,x+4,y-3,3,'#');
      line(nx-2,ny+1,x+4,y-3,1,'G');
      box(nx,ny+3,2,2,'h');
      line(nx-5,ny,nx+4,ny,4,'A');
      line(nx-4,ny-1,nx+4,ny,3,'H');
      dot(nx+4,ny-1,'K');
    }else{
      shape('m',[nx+2,ny,x+6,y-3,x+7,y+2,x+1,y-1],'#');
      shape('h',[nx-3,ny+1,nx+4,ny,nx+2,ny+6]);
      trace('b',[nx-3,ny+2,nx-2,ny+5,x-3,y]);
    }
  }
  function tie(nx,ny,t,wave) {
    const phase=t*.17;
    const end=nx-17-round(wave*5),tip=ny+7-5*wave+round(3*sin(phase-1.6));
    const mx=nx-11-wave*2,my=ny+6-4*wave+round(2*sin(phase+.5));
    const pts=[nx+1,ny+4,nx-5,ny+6-wave,mx,my,end,tip];
    trace('#',pts,5);
    trace('R',pts,3);
    const edge=pts.map((v,i)=>i%2===1?v-1:v);
    trace('T',edge,2);
    trace('F',edge);
    line(end+2,tip,end-2,tip+1,2,'T');
    dot(end-2,tip,'#');
    dot(end-2,tip+2,'#');
    line(nx-1,ny+1,nx+1,ny+3,2,'h');
    box(nx+1,ny+1,3,3,'T');
    box(nx+1,ny+1,2,1,'F');
    box(nx+2,ny+4,2,1,'R');
    dot(nx+4,ny+2,'h');
  }
  function cape(x,y,t,wave,fall) {
    const length=27+round(wave*9), phase=t*.163;
    const yAt=u=>y+2+u*(4-wave*5+fall*8)+u*sin(phase-u*8.6)*4+sin(phase*.47)*u*1.6;
    const strip=(a,b,c,edge,c0=0,c1=1) => {
      const p=[];
      for(let i=0;i<=10;i++) {
        const u=mix(c0,c1,i*.1);
        p.push(x-u*length,yAt(u)+a(u));
      }
      for(let i=10;i>=0;i--) {
        const u=mix(c0,c1,i*.1);
        p.push(x-u*length,yAt(u)+b(u));
      }
      shape(c,p,edge);
    };
    // Stagger the pointed corner, underside, and bright top fold.
    strip(u=>-u,u=>3+u*7+2*sin(13*u),'A','#',.05,.72);
    strip(u=>3,u=>4+u*7+3*sin(13*u),'D','#',.24,.63);
    strip(u=>2+2*u,u=>5+2*u+3*sin(10*u),'A','#',.2,.86);
    strip(u=>-2-2*u+max(0,u-.81)*20,u=>2+3*u+sin(u*11)*2-max(0,u-.85)*21,'A','#');
    strip(u=>-1-2*u+max(0,u-.81)*19,u=>2+u*2+sin(u*6)-max(0,u-.58)*7,'H',null,.06,.94);
    strip(u=>-1-u,u=>1+u,'E',null,.14,.53);
    strip(u=>-1-u,u=>1-u,'D',null,.4,.61);
    strip(u=>-1-u*2,u=>-u*2,'K',null,.7,.81);
  }
  // Pole runs from its butt to the blade collar. Its blade can roll around
  // the shaft independently so the cutting edge leads each stroke.
  function pole(x,y,tx,ty,angle,mirror=1,blade=true) {
    line(x,y,tx,ty,4,'#');
    line(x,y,tx,ty,2,'v');
    line(x,y,tx,ty,1,'g');
    for(const k of [.18,.27,.68,.78,.9]) {
      const px=mix(x,tx,k),py=mix(y,ty,k);
      line(px,py,mix(x,tx,k+.04),mix(y,ty,k+.04),2,'u');
      dot(px-1,py-1,'O');
    }
    if(!blade) return;
    const c=cos(angle),s=sin(angle);
    const bladePart=(col,border,pts)=>{
      for(let i=0;i<pts.length;i+=2){
        const u=pts[i]*mirror,v=pts[i+1];
        pts[i]=tx+u*c-v*s;
        pts[i+1]=ty+u*s+v*c;
      }
      shape(col,pts,border);
    };
    bladePart('o','#',[-1,-1,6,-1,12,1,16,5,18,10,19,15,18,21,17,15,15,11,11,8,7,6,0,6]);
    bladePart('t',null,[1,3,7,3,12,6,16,10,12,8,7,5,1,5]);
    bladePart('h',null,[5,0,8,1,3,5,1,5,1,4]);
    bladePart('f',null,[12,2,14,4,10,6,7,5]);
    bladePart('h',null,[16,8,17,10,16,11,14,9]);
    bladePart('W',null,[1,5,7,5,11,7,7,6]);
    bladePart('W',null,[16,11,18,13,18,17]);
    box(tx-2,ty-2,5,4,'#');
    box(tx-1,ty-1,3,2,'v');
    dot(tx-1,ty-1,'a');
  }

  function pistol(x,y,a,flash){
    const c=cos(a), s=sin(a);
    function rib(u,v,U,V,w,col){
      line(x+c*u-s*v,y+s*u+c*v,x+c*U-s*V,y+s*U+c*V,w,col);
    }
    rib(0,1,1,-2,4,'#');
    rib(0,-2,8,-2,5,'#');
    rib(0,-2,8,-2,3,'v');
    rib(1,-3,8,-3,1,'d');
    rib(4,-3,7,-3,1,'L');
    rib(1,-1,7,-1,1,'m');
    if(flash) {
      const j=x+14*c+2*s, k=y+14*s-2*c;
      const r=flash===1?1:.64;
      for(let m=0;m<2;m++){
        const p=[];
        for(let i=0;i<16;i++){
          const f=i*PI/8+a;
          const n=r*(i%2===0?(i===0?10:i%4===0?7:5):3)*(m?.64:1);
          p.push(j+n*cos(f),k+n*sin(f));
        }
        shape(m?'f':'y',p);
      }
    }
  }

  // Swept blade ribbons. Taper both ends, then add a bright inner edge and
  // broken sliver of after-light along the outside.
  function arc(x,y,rx,ry,start,end,width,col='o') {
    function strip(lo,hi,offset,thick,c) {
      const p=[],q=[],steps=26;
      for(let i=0;i<=steps;i++) {
        const u=mix(lo,hi,i/steps), a=mix(start,end,u);
        const w=sin(u*PI)*width;
        const outer=offset*w,inner=(offset-thick)*w;
        p.push(x+(rx+outer)*cos(a),y+(ry+outer)*sin(a));
        q.unshift(x+(rx+inner)*cos(a),y+(ry+inner)*sin(a));
      }
      shape(c,p.concat(q));
    }
    strip(0,1,0,1,col);
    strip(.01,.97,-.18,.42,col==='c'?'L':'h');
    strip(.08,.72,.26,.1,col);
  }
  function flashBits(t,x,y,flip=1) {
    for(let i=1;i<=13;i++) {
      const d=(i*17+t*3)%29;
      box(x+((i*31+t)%23-12),y+flip*(d-15),i%2+1,i%2+1,i%3?'O':'f');
    }
  }

  function glint(x,y,r) {
    if(r<=0) return;
    line(x-r,y,x+r,y,1,'L');
    line(x,y-r,x,y+r,1,'L');
    if(r>2) {
      line(x-1,y,x+1,y,3,'f');
      dot(x+r+2,y-2,'y');
    }
  }

  function sprite(p,time) {
    const isCone=p.kind==='artio', action=p.action, f=p.frame||0;
    const t=Math.floor(time)+(p.id||0)*17;
    const s=sin(t*.102), bob=round(.9*s);
    let x=-1,y=-11, nx=1,ny=-22+bob, tilt=-.03+s*.023;
    let rear=[-9,0,1],front=[8,0,1];
    let wave=0,fall=0;
    let gun=[11,-12+bob,.93,0], ear=true;
    let hand1=[7,-14+bob], hand2=[13,-23+bob];
    let elbow1=[-4,-14+bob], elbow2=[8,-16+bob];
    let shaft=[1,-3,22+bob,-45+bob,.02,1], behind=false;
    let effect=null;
    const setPole=(x,y,bx,by,angle,flip=1,blade=true,near=.24,far=.48)=>{
      shaft=[x,y,bx,by,angle,flip,blade];
      hand1=[mix(x,bx,near),mix(y,by,near)];
      hand2=[mix(x,bx,far),mix(y,by,far)];
      elbow1=[hand1[0]*.37-3,hand1[1]*.6-6];
      elbow2=[hand2[0]*.66+1,hand2[1]*.55-6];
    };
    // Hand-drawn key poses, with the run gait locked to the simulation clock.
    if(action==='victory') {
      // A flourish and a planted scythe, or a very serious tie adjustment.
      const k=f%132;
      const ease=u=>.5-.5*cos(PI*clamp(u));
      if(isCone) {
        const wind=ease(k/12)-ease((k-36)/11);
        const turn=ease((k-6)/37)*2*PI;
        const a=.38-.18*wind+turn;
        const cx=11-8*wind,cy=-23-7*wind;
        const dx=20*sin(a),dy=-20*cos(a);
        wave=.25+.45*wind;
        x=0; nx=-1;
        ny=-22+bob-round(2*wind);
        tilt=-.07-.1*wind;
        rear=[-8,0,1];front=[8,0,1];
        const high=clamp(sin(turn/2)*3);
        setPole(cx-dx,cy-dy,cx+dx,cy+dy,a-.38,1,true,.21,.53);
        behind=high>.1;
        hand1=[-6,-13];elbow1=[-11,-16];
        elbow2=[8,ny+6];
        if(high>.18) {
          arc(cx,cy,30,30,turn-1.6,turn-.29,3.8);
          arc(cx,cy,22,22,turn+1.6,turn+2.7,2.4);
        }
        if(k>48 && k<82) effect=()=>{
          const u=(k-48)/34;
          glint(22+u*14,-45+u*u*10,round(4*sin(u*PI)));
        };
      }else{
        const pull=ease(k/12)-ease((k-42)/12);
        const lift=ease((k-39)/18)-ease((k-99)/22);
        const snug=sin(clamp((k-11)/30)*PI);
        rear=[-8,0,1];front=[6,0,1];
        x=0;nx=1;ny=-23+bob;
        tilt=.13*pull-.11*lift;
        ear=false;
        gun=[10,-11,.97,0];
        hand1=[-7+9*pull+6*lift,-12-6*pull+4*snug-17*lift];
        elbow1=[-10+4*pull+3*lift,-15+2*pull-4*lift];
        elbow2=[8,-17];
        if(k>=61 && k<79) effect=()=>{
          const u=(k-61)/18;
          glint(nx+2+round(u*8),ny-7,round(4*sin(u*PI)));
        };
      }
    } else if(action==='run'){
      const phase=f*.44;
      const stride=cos(phase), up=sin(phase);
      const foot=side=>{
        const lift=max(0,up*side);
        return [round(13*stride*side-1-6*lift),-round(6*lift+.85*abs(stride)),1+round(4*lift)];
      };
      rear=foot(-1); front=foot(1);
      const j=round(abs(stride)*2);
      x=-1; y=-10-j; nx=6;ny=-19-j;tilt=.24+.035*up;
      wave=1;
      if(isCone){
        setPole(12,ny+6,-19,ny-11+j,.29,-1,true,.22,.46);
        behind=true;
      }else{
        ear=false; gun=[13+6*stride,ny+7-3*stride,.17-.27*stride,0];
        hand1=[-2-10*stride,ny+6-2*stride];
        elbow1=[-4-7*stride,ny+6];
        elbow2=[8+3*stride,ny+8];
      }
    } else if(action==='jump'||action==='fall'){
      const jumping=action==='jump';
      x=-2; y=-12; nx=1; ny=-23;
      const air=jumping?clamp(f/8):1-clamp(f/18);
      rear=[-10,-1-air*3,0]; front=[7,-3-air*6,2+round(air*3)];
      tilt=jumping?-.12:.12; wave=.5;fall=jumping?.5:-1;
      if(isCone) {
        setPole(-6,-9,24,-35-air*5,.7-air*.25,1,true,.34,.58);
      }else{
        ear=false;
        gun=[15,-19,jumping?-.16:.42,0];
        elbow2=[10,-16];
        hand1=[-13,-15];elbow1=[-8,-15];
      }
    } else if(action==='block'){
      rear=[-12,0,2];front=[9,0,3];x=-3;y=-8;nx=-1;ny=-18;tilt=.12;
      if(isCone){
        setPole(-12,-5,13,-27,.58,1,true,.47,.8);
        elbow1=[-8,-10];elbow2=[7,-12];
      }else{
        ear=false;gun=[11,-19,-1.22,0];elbow2=[8,-11];
        hand1=[8,-17];elbow1=[-3,-10];
      }
    } else if(action==='hurt') {
      const u=clamp(1-f/20);
      x=0;y=-11; nx=-5-2*u;ny=-20;tilt=-.4*u-.11;
      rear=[-6,-1,1];front=[8,-5,2];
      wave=.5;fall=-.25;
      if(isCone) setPole(-8,-15,29,-20,.32,1,true,.24,.43);
      else {
        ear=false;gun=[10,-20,-.61,0];elbow2=[4,-14];
        hand1=[-16,-11];elbow1=[-13,-15];
      }
    } else if(action==='dodge'||action==='smoke'){
      const slide=!isCone&&action==='dodge';
      const rise=clamp((f-(slide?11:12))/6);
      wave=1-rise*.63;
      if(slide) {
        x=0;y=-5-6*rise;nx=-6+7*rise;ny=-12-10*rise;tilt=-.18*(1-rise);
        rear=[-1-8*rise,0,5-4*rise];front=[15-7*rise,0,1];
        ear=false;gun=[8+3*rise,-15+3*rise,-.47+rise,0];elbow2=[4+3*rise,-12-4*rise];
        hand1=[-16+7*rise,-3-10*rise];elbow1=[-14+3*rise,-8-6*rise];
      }else{
        x=0;y=-7-4*rise;nx=8-7*rise;ny=-14-8*rise;tilt=.46*(1-rise);
        rear=[-15+6*rise,-1,1];front=[6+2*rise,0,3-rise];
        if(isCone){
          setPole(12,-7,-22,-22,.46,-1,true,.29,.45);
          behind=true;
        }else{
          ear=false;gun=[10,-7,.14,0];elbow2=[8,-5];
          hand1=[-14,-11];elbow1=[-6,-12];
        }
      }
    } else if(action==='shoot'){
      const age=f<9?f-2:f-9;
      const recoil=age>=0?clamp(1-age/5):0;
      const ready=min(.6+.2*f,clamp((23-f)/6));
      x=-1;y=-10;nx=1-recoil;ny=-21;tilt=0;
      rear=[-11,0,1];front=[9,0,1];
      wave=.68;
      ear=false;
      gun=[10+9*ready-recoil,-13-10*ready,1-ready,age===0?1:age===1?2:0];
      hand1=[gun[0]-3,gun[1]+1];
      elbow1=[7,-19];elbow2=[11,-21];
    } else if(action==='slash'){
      wave=1;
      if(f<5){
        x=-1-f*.75;y=-10;nx=-1-f*.75;ny=-22+f*.5;tilt=-.03-.025*f;
        rear=[-10,0,1];front=[9,0,2];
        setPole(10,-11,-11-2*f,-34-f*2,.24-.04*f,-1,true,.25,.49);
        behind=true;
      } else {
        const u=clamp((f-5)/8), recover=clamp((f-13)/12);
        x=0;y=-9;nx=6-5*recover;ny=-19-3*recover;tilt=.17*(1-recover);
        rear=[-13+4*recover,0,1];front=[10,0,2];
        const bx=mix(38,22,recover), by=mix(-18+13*u,-45,recover);
        setPole(1,-18+15*recover,bx,by,-1.05*(1-recover),1,f>14,.33,.53);
        if(f<=14) effect=()=>{
          arc(11,-22,41,21,-1.47+.5*u,1.41,9-3*u);
          flashBits(f,42,-25);
        };
      }
    } else if(action==='slam'){
      const u=clamp((f-18)/13);
      rear=[-12,0,1];front=[9,0,2];
      if(f<10) {
        nx=-4;ny=-22;tilt=-.14;
        setPole(9,-10,5,-51,-.47,1,true,.25,.55);
      }else{
        wave=1-u; y=-7-4*u;nx=6-5*u;ny=-16-6*u;tilt=.26*(1-u);
        setPole(1,-17+14*u,35-13*u,-3-42*u,-1.77*(1-u),1,f>17,.29,.51);
        if(f<=17) effect=()=>{
          arc(6,-6,36,49,-1.45+(f-10)*.13,.05,11);
          flashBits(f,34,-8,-1);
        };
      }
    } else if(action==='spin'){
      const a=(f-3)*PI*.21, reach=abs(cos(a))*27+6;
      wave=1; y=-9;ny=-20;nx=3*abs(cos(a));tilt=.08;
      rear=[-9,0,1];front=[9,0,1];
      setPole(-.3*reach,-14,reach,-19-.18*reach,-.72,1,f<3,.26,.63);
      behind=sin(a)<0;
      if(f>26) {
        const u=(f-26)/8;
        setPole(-5+u*6,-15+12*u,35-u*13,-14-31*u,-1.28*(1-u),1,true,.31,.52);
        behind=false;
      }
      if(f>=3 && f<=26){
        const offset=-18+sin(a)*2;
        arc(0,offset,47,10,PI+.05,2*PI,5);
        effect=()=>{
          arc(0,offset,47,10,.01,PI-.02,5);
          arc(0,offset-6,43,9,.22,2.4,3);
          flashBits(f,cos(a)*36,offset);
        };
      }
    } else if(action==='upper'||action==='hook'){
      wave=.3;rear=[-9,0,1];front=[7,-5,4];
      const u=clamp((f-12)/12);
      const wind=action==='upper'?clamp((4-f)*.45):0;
      x=0;y=-11+3*wind;nx=-1;ny=-23+5*wind;tilt=-.19+.23*wind;
      if(isCone){
        if(p.hook){
          const bx=(p.hook.x-p.x)*p.dir/2-5, by=(p.hook.y-p.y)/2-1;
          wave=.88;fall=1;
          rear=[-7,-1,1];front=[5,-6,4];
          const reach=hypot(bx,by+15);
          if(by<-13&&bx>7) {
            setPole(1,-15,bx,by,-.73,1,true,min(.33,9/reach),min(.68,16/reach));
            effect=()=>{
              glint(bx+5,by,max(2,7-f));
              for(let i=0;i<8;i++) {
                const d=(i*9+f*3)%23;
                box(-6-d*.77+i%4,d-4,2,2,i%3?'O':'f');
                dot(bx-d*.5,by-i,'y');
              }
            };
          }else setPole(1,-15,22,-49,-.7,1,true,.27,.54);
        }else{
          setPole(2,-13+10*u,23-u+wind*5,-53+8*u+32*wind,-.81+.81*u,1,true,.29,.53);
          if(f>=2 && f<14) effect=()=>{
            arc(-2,-24,36,38,-1.84,.77-f*.06,7);
          };
        }
      } else {
        ear=false;
        gun=null;
        hand2=[12,-43+28*u+28*wind];elbow2=[13,-30+12*u+17*wind];
        hand1=[-9,-11];elbow1=[-10,-15];
        if(f>=3&&f<11) effect=()=>arc(3,-23,18,32,-1.59,.67,4,'c');
      }
    } else if(action==='kick'||action==='combo'){
      const dive=action==='kick', finish=dive||f>=14;
      const u=dive?min(clamp(f/5),clamp((23-f)/9)):finish?min(clamp((f-14)*.5),clamp((29-f)/9)):1;
      ear=false;gun=null;wave=.8;
      if(finish){
        x=-1+4*u;y=-11-(dive?0:5*u);
        nx=1-7*u;ny=-21-(dive?0:3*u);tilt=-.18;
        rear=[-9,0,0];front=[7+18*u,-(dive?3:20)*u,1];
        hand1=[-11,ny+6];elbow1=[-12,ny+2];
        hand2=[6,ny+1];elbow2=[4,ny+6];
        if(u>.75)effect=()=>arc(12,-14,18,14,dive?-.3:-1.55,dive?1.77:.76,4,'c');
      }else{
        const age=f<7?f-3:f-9,jab=clamp(1-abs(age)*.22);
        x=0;y=-10;nx=3+2*jab;ny=-21;tilt=.1;
        rear=[-11,0,1];front=[9,0,3];
        hand1=[10+(f<7?0:14*jab),-22];
        hand2=[12+(f<7?12*jab:0),-24];
        elbow1=[4+(f<7?0:8*jab),-15-5*jab];
        elbow2=[9+(f<7?8*jab:0),-16-5*jab];
        if(age===0||age===1) effect=()=> {
          trace('L',[18,-27,25,-25,27,-22,25,-20]);
          line(10,-19,20,-19,1,'c');
        };
      }
    } else if(action==='boost'){
      x=-2;y=-12;nx=0;ny=-23;tilt=.14;
      rear=[-10,-5,0];front=[5,-8,4];
      wave=.5;fall=.8;ear=false;
      gun=[7,-10,1.75,f<3?1:f<6?2:0]; elbow2=[9,-15];
      hand1=[-13,-15];elbow1=[-8,-16];
      if(f<10) effect=()=>{
        shape('c',[3,1,9,1,6,22-f*2]);
        shape('L',[4,1,8,1,6,16-f]);
      };
    }

    if(action==='hammer'){
      ({x,y,nx,ny,tilt,front,rear,near:hand1,far:hand2,nearElbow:elbow1,farElbow:elbow2}=hammerPose(f));
      ear=false;gun=null;
    }
    if(isCone){
      cape(nx-1,ny,t,wave,fall);
      if(behind) pole(...shaft);
    }else{
      if(gun) hand2=gun.slice(0,2);
      if(ear) {
        hand1=[nx-9,ny-3]; elbow1=[nx-11,ny+4];
        elbow2=[nx+8,ny+4];
      }
    }
    leg(isCone,x-2,y,...rear,false);
    leg(isCone,x+2,y,...front,true);
    sleeve(isCone,nx+3,ny+3,...elbow2,...hand2,false);
    coat(isCone,x,y,nx,ny,t,wave);
    const striking=isCone && action==='slash' && f>=5;
    const tieInFront=ear||action==='shoot';
    if(!isCone&&!tieInFront) tie(nx,ny,t,wave);
    if(striking) head(true,nx-1,ny-2,-.01,0,false);
    else head(isCone,nx,ny-(action==='shoot'?2:0),tilt,t,action==='hurt');
    if(isCone && !behind && action!=='hammer') pole(...shaft);
    if(!isCone&&gun) pistol(...gun);
    hand(isCone,...hand2);
    sleeve(isCone,nx-3,ny+3,...elbow1,...hand1,true);
    hand(isCone,...hand1);
    if(!isCone&&ear) {
      line(hand1[0],hand1[1],hand1[0]+2,hand1[1]-3,3,'#');
      line(hand1[0],hand1[1],hand1[0]+2,hand1[1]-3,1,'p');
      dot(hand1[0],hand1[1]-1,'p');
    }
    if(isCone) {
      // The bright scarf crossing the front shoulder is above the sleeve.
      line(nx-6,ny+1,nx+2,ny+2,3,'A');
      line(nx-6,ny,nx+1,ny+1,2,'H');
      line(nx-6,ny,nx-2,ny,1,'K');
      dot(nx+3,ny+1,'K');
      dot(nx+1,ny+4,'f');
    }else if(tieInFront) tie(nx,ny,t,wave);
    if(effect) effect();
  }

  // High ponytail, headphones, electric skates. The five jacket shades use
  // separate dyes so an alternate still has the same hair and wheel lights.
  const teal = {1:'22204a',2:'10406a',3:'046b8e',4:'00afb3',5:'1de8dc',6:'b6ffff',
    c:'00dfe6',C:'a3ffff',m:'24213a',n:'36315a',v:'525381',a:'8186ad'};
  const fur = {1:'452239',2:'632e3a',3:'8e4333',4:'b95d38',5:'de8c51',6:'f7bd78',
    c:'43bcff',C:'95efff',m:'21213b',n:'2d3861',v:'3e5278',a:'7695ac'};
  const kits = {
    kipina:[
      uniform(teal,{A:'a24232',D:'e67a1f',E:'ffbd12',H:'ffe532',K:'fffbb8'}),
      uniform(teal,{A:'88144a',D:'ce246b',E:'fa397d',H:'ff799d',K:'ffced0'}),
      uniform(teal,{A:'412a92',D:'7130cf',E:'9350ff',H:'c892ff',K:'f3cdff'}),
      uniform(teal,{A:'20714c',D:'46b74b',E:'98e93d',H:'d3ff53',K:'feffb6'})
    ],
    karhu:[
      uniform(fur,{A:'580f2d',D:'871839',E:'cd263a',H:'f64535',K:'ff9263'}),
      uniform(fur,{A:'162b66',D:'264192',E:'2077dd',H:'28aff8',K:'aeecfe'}),
      uniform(fur,{A:'254252',D:'117670',E:'1db473',H:'4cdd84',K:'c1ff94'}),
      uniform(fur,{A:'4c265a',D:'7e368f',E:'b359bf',H:'f991e9',K:'ffdbff'})
    ]
  };
  const courier = [
    '..........#######.........',
    '.......###3455555##.......',
    '.....##345566554445##.....',
    '...##3455554433333455#....',
    '..#2344443222234444334#...',
    '.#234333223445556654445#..',
    '.#233222344555544444334#..',
    '#12222234544444334443324#.',
    '#12###34443333ee#3344322#.',
    '#2#KHK#33322#eppp#23432#..',
    '##HEEDH##222eepPpp#2332#..',
    '#HE##DEH##2eppPPppp##2#...',
    '#ED2c#DH#3#pppPPpppPp##...',
    '#EDc2#DE#3#p##pppppp###...',
    '.#ED#DEH#3#pp#pppppp#p#...',
    '.#DEEEH#24#pp#pppppp#p#...',
    '..##HH#123#seppppppppP#...',
    '...###1#23#eppppppppP#....',
    '......##12#sepppp##P#.....',
    '........###2##eeppp#......',
    '..............#####.......'
  ];
  // Tighter curl on the miniature version to keep the headphone silhouette
  // and a complete ponytail in the 32-pixel portrait frame.
  const curl = [
    '....#####......',
    '..##45554##....',
    '.#4566543HE#...',
    '.#554443HH32#..',
    '#443333EH3322#.',
    '#4332##E32222#.',
    '#432#..##12##..',
    '#32#.....##....',
    '#3#............',
    '##.............'
  ];
  const lumberjack = [
    '.........#####...............',
    '........#fhhWh#..............',
    '.......#hhWWWw#..............',
    '.......#WWWww#...............',
    '......##WWw#########.........',
    '.....#EHHHHKHHHEHKHE##.......',
    '....#EHEHEHEHEEHEHHEHE#......',
    '...#EEDEEEEDEEEEEEEEDEE#.....',
    '..#EEDDEDDDDDDDDDDDEDEE####..',
    '..######EHHHHHHKHHEEHHHE#44#.',
    '.#455544##HEEHEEHEEHHEEHE#43#',
    '#44####44#EDEEEDEEEDEEEE#143#',
    '#43#122#4#ADDDDDADDDAADD#243#',
    '#43#112#34#############4443#.',
    '#43#2234443344454554444434#..',
    '.#333344443555445444444432#..',
    '.#3233444444##44444445##43#..',
    '.#322334444445##4455##5543#..',
    '#3322233444455444555555543#..',
    '.#32222334455##55555555##3#..',
    '..#3332233455##56666665##4#..',
    '.#3222333444556P#######565#..',
    '..##2233344556Ph##bv###6PP#..',
    '...#2233344556PP######6PPp#..',
    '....##223334556PPPP#PPPpp#...',
    '......#22334456PPP###Ppp#....',
    '.......##22234566h666h6#.....',
    '.........###223345555##......',
    '............#########........'
  ];
  // Motion in the ponytail lags the head. A shock snaps the hair out
  // horizontally, and a hard fall pushes the ends upward.
  function pony(x,y,a,t,speed,fall){
    const px=x-8*cos(a)+17*sin(a),py=y-8*sin(a)-17*cos(a);
    const path=[];
    for(let i=0;i<9;i++){
      const u=i/8;
      path.push(px-(20+speed*8)*u-3*sin(PI*u),
        py-7*sin(PI*u)+u*u*(15-13*speed-15*fall)+u*(3.4*sin(.19*t-6*u)+1.2*sin(.11*t)));
    }
    const strand=(lo,hi,dy,w,color)=>{
      for(let i=lo;i<hi;i++){
        const j=i*2;
        line(path[j],path[j+1]+dy,path[j+2],path[j+3]+dy,max(1,w-max(0,i-3)*2),color);
      }
    };
    strand(0,8,2,10,'#');strand(0,8,0,10,'#');
    strand(0,8,1,9,'2');strand(0,7,0,8,'3');
    strand(1,7,-2,5,'4');strand(2,5,-3,2,'5');
    strand(2,3,-4,1,'6');strand(3,5,2,2,'2');
    strand(4,6,5,3,'#');strand(4,6,4,3,'4');
    line(px-5,py,px-2,py-6,5,'#');
    line(px-5,py,px-2,py-6,3,'E');
    line(px-3,py-5,px-2,py-6,2,'K');
  }
  function newHead(bear,x,y,a,t,closed){
    const blink=closed||(t+39)%157<5;
    if(blink){
      stamp(bear?lumberjack:courier,x,y,bear?14:12,bear?27:19,a,(col,u,v)=>{
        if(bear){
          if((u===13||u===14||u===23||u===24)&&v===19)return '5';
        }else if((u===13||u===20)&&v>=13&&v<=15)return v===14?'#':'p';
        return col;
      });
    }else stamp(bear?lumberjack:courier,x,y,bear?14:12,bear?27:19,a);
    // Keep eyes readable even when tilting the tiny face onto the grid.
    for(const u of bear?[-.5,9.5]:[1,8]){
      const v=bear?-7:-5;
      const xx=round(x)+u*cos(a)-v*sin(a),yy=round(y)+v*cos(a)+u*sin(a);
      if(blink)line(xx-1,yy,xx+1,yy,1,'#');
      else line(xx+sin(a),yy-cos(a),xx-sin(a),yy+cos(a),1,'#');
    }
  }
  const wheels=[
    '.#####.......',
    '#HHHHH#......',
    '#ED#DDH#.....',
    '#D##v##HH###.',
    '#mnvnnnvvva#.',
    '#34ccccccc##.',
    '############.',
    '.#54#..#54#..',
    '.#35#..#35#..',
    '..##....##...'
  ];
  const mitt=[
    '....########...',
    '...#hYYYYYYy#..',
    '..#hyyyyyJJJJ#.',
    '.#YYJGGGJJJyj#.',
    '#yJGj###JyhYJ#.',
    '#JGj#BcC#yyJG#.',
    '#GJG#cLC#JJGg#.',
    '#JyG#CcB#yJyJ#.',
    '#GJGj###GJyJG#.',
    '.#JyJGgGJJGG#..',
    '..#JyyyJGgg#...',
    '...#gggggg#....',
    '....######.....'
  ];
  function strideLeg(bear,x,y,foot,near){
    const [fx,fy,bend=2,a=0]=foot;
    const kx=round((x+fx)/2+bend),ky=round((y+fy)/2)-2;
    const joints=[x,y,kx,ky,fx,fy-5], width=bear?9:6;
    trace('#',joints,width);
    trace(near?'n':'m',joints,width-2);
    line(x-1,y-1,kx-1,ky-1,width-4,near?'v':'n');
    if(bear){
      line(kx+1,ky,kx+2,ky-2,2,'v');
      line(fx-2,fy-4,fx+3,fy-3,8,'#');
      line(fx-2,fy-4,fx+3,fy-3,6,'2');
      box(fx-4,fy-7,8,3,'3');
      box(fx-3,fy-7,6,1,'4');
      box(fx+1,fy-5,4,2,'4');
      for(let i=0;i<3;i++)box(fx+1+i*2,fy-4,1,2,near?'W':'G');
    }else{
      line(kx-1,ky,kx+2,ky,5,'#');
      box(kx,ky-2,3,3,near?'v':'n');
      box(kx,ky-2,2,1,'4');
      stamp(wheels,fx,fy-4,5,6,a,near?null:col=>({H:'E',E:'D',c:'3',5:'4'}[col]||col));
    }
  }
  function streetArm(bear,nx,ny,elbow,handPos,near){
    const [ex,ey]=elbow,[hx,hy]=handPos;
    const x=nx+(near?-1:1)*(bear?7:4),y=ny+3;
    const p=[x,y,ex,ey,hx,hy];
    const w=bear?9:7;
    trace('#',p,w);trace(near?'D':'A',p,w-2);
    line(x,y-1,ex,ey-1,w-4,near?'H':'E');
    line(ex,ey-1,hx,hy-1,w-4,near?'E':'D');
    if(bear){
      line(x-1,y-1,ex-1,ey-1,2,'D');
      line(mix(x,ex,.5)-2,mix(y,ey,.5),mix(x,ex,.5)+2,mix(y,ey,.5)-1,2,'A');
    }else{
      line(x-1,y-2,ex-1,ey-2,1,'K');
      line(ex,ey,ex+1,ey,3,'m');
      dot(ex,ey-1,'6');
    }
  }
  function fist(bear,pos){
    const [x,y,a=0]=pos;
    if(bear)stamp(mitt,x,y,7,6,a);
    else{
      line(x,y,x+1,y,6,'#');
      line(x,y,x+1,y,4,'n');
      box(x-1,y-2,3,2,'v');
      box(x-1,y-2,2,1,'5');
      box(x+1,y,2,1,'e');
    }
  }
  function streetCoat(bear,x,y,nx,ny){
    if(bear){
      shape('D',[nx-8,ny,nx+9,ny,x+11,y-3,x+9,y+1,x-10,y+1,nx-10,ny+3],'#');
      shape('H',[nx-8,ny,nx+8,ny+1,x+8,y-3,x-7,y-3]);
      for(let i=-1;i<=1;i++)line(nx+6*i,ny+1,x+6*i,y-3,2,'D');
      for(let i=3;i<y-ny-2;i+=4){
        const cx=mix(nx,x,i/(y-ny));
        box(cx-7,ny+i,16,2,'D');
        for(let j=-1;j<=1;j++)box(cx+j*6-1,ny+i,2,2,'A');
      }
      line(nx+2,ny,x+2,y,2,'A');
      for(let i=0;i<3;i++)dot(mix(nx,x,i*.3)+3,ny+2+i*3,'W');
      line(x-8,y-1,x+8,y-1,4,'#');
      box(x-7,y-2,15,2,'g');
      box(x+1,y-3,5,4,'y');box(x+2,y-2,3,2,'g');box(x+1,y-3,3,1,'h');
    }else{
      shape('E',[nx-5,ny-1,nx+5,ny-1,nx+6,ny+5,x+6,y,x-6,y,nx-6,ny+5],'#');
      shape('H',[nx-3,ny,nx+3,ny,x+3,y-3,x-4,y-2]);
      line(nx+2,ny,x+3,y,2,'n');
      line(x-5,y-1,x+5,y-1,3,'#');
      line(x-5,y-1,x+5,y-1,1,'3');
      line(nx+4,ny,x-4,y-4,3,'m');
      dot(nx+3,ny+1,'L');
      box(x-8,y-6,8,7,'#');box(x-7,y-5,6,5,'n');box(x-7,y-5,6,2,'3');
      box(x-4,y-4,2,2,'5');dot(x-4,y-4,'6');
      line(nx-4,ny,nx+4,ny,4,'A');
      line(nx-4,ny-1,nx+3,ny,3,'H');
    }
  }
  // Short, angular paths running between the skates and the leading spark.
  function voltage(x,y,bx,by,f){
    const dx=bx-x,dy=by-y,n=hypot(dx,dy)||1;
    const points=[x,y];
    for(let i=1;i<7;i++){
      const offset=sin(i*25.4+f*10)*1.8+(i%2?2:-2);
      points.push(x+dx*i/7-dy/n*offset,y+dy*i/7+dx/n*offset);
    }
    points.push(bx,by);
    trace('3',points,3);trace('5',points,2);trace('L',points);
  }
  function crystal(x,y,r,a=0){
    const c=cos(a),s=sin(a);
    const lx=x-r*c*.31,ly=y-r*s*.31,rx=x+r*c*.31,ry=y+r*s*.31;
    const tipX=x+r*s,tipY=y-r*c;
    shape('c',[x,y,lx,ly,tipX,tipY,rx,ry],'B');
    shape('C',[x,y,lx,ly,tipX,tipY]);
    line(lx,ly,tipX,tipY,1,'L');
  }
  function snow(x,y,r,t){
    for(let i=0;i<6;i++){
      const a=i*PI/3+t/16,dx=cos(a),dy=sin(a);
      const tx=x+dx*r,ty=y+dy*r;
      line(x,y,tx,ty,3,'c');
      line(x,y,tx,ty,1,'L');
      for(const side of [-1,1])line(x+r*.6*dx,y+r*.6*dy,
        x+r*(.9*dx+.23*dy*side),y+r*(.9*dy-.23*dx*side),1,'C');
    }
    glint(x,y,2);
  }
  function flurry(x,y,t,left=false){
    for(let i=0;i<12;i++){
      const d=(i*17+t*3)%23;
      const xx=x+d*(left?-1:1),yy=y+((i*5)%11-5)*(1+d*.14);
      box(xx,yy,1+i%2,1+i%2,i%3?'C':'f');
    }
  }
  // The courier tucks into a complete rotation during her up attack. Turn
  // only the body pixels so the luminous heel trail keeps a stable arc.
  const tuck=new Uint32Array(112*112);
  function somersault(angle,lift){
    const s=sin(angle),c=cos(angle),r=56;
    for(let j=-r;j<r;j++){
      const row=(Y+j-23)*SIZE+X-r;
      tuck.set(ink.subarray(row,row+2*r),(j+r)*2*r);
    }
    for(let j=-r;j<r;j++){
      let u=r-r*c+(j+lift)*s,v=r+r*s+(j+lift)*c;
      for(let i=-r;i<r;i++,u+=c,v-=s){
        ink[(Y+j-23)*SIZE+X+i]=round(u)<2*r&&round(u)>=0?tuck[round(v)*2*r+round(u)]:0;
      }
    }
  }
  function streetSprite(p,time){
    const bear=p.kind==='karhu',f=p.frame||0,t=time+(p.id||0)*17;
    const bob=round(sin(t*.117)),wave=sin(t*.18);
    let x=0,y=bear?-12:-13,nx=bear?0:2,ny=-24+bob,tilt=-.04+.03*wave;
    let rear=[-9,0,1],front=[9,0,1];
    let far=bear?[14,-17-bob]:[11,-16-bob],near=bear?[-13,-13+bob]:[-7,-11+bob];
    let farElbow=[8,-13],nearElbow=bear?[-11,-16]:[-10,-16];
    let speed=0,fall=0,effect=null;
    const action=p.action;
    const ease=q=>.5-.5*cos(PI*clamp(q));
    const hold=(start,hit,last,end)=>ease((f-start)/(hit-start))-ease((f-last)/(end-last));
    if(action==='run'){
      const phase=f*(bear?.348:.244),step=cos(phase),lift=sin(phase);
      const foot=dir=>{
        const push=max(0,dir*lift);
        return bear?[dir*step*12-push*4,-6*push,2+push*3]:
          [dir*step*13-6*push+2,-push*6,2+push*3,.58*push];
      };
      rear=foot(-1);front=foot(1);
      const bump=round(abs(step)*(bear?2:1));
      y=-10-bump;nx=bear?5:7;ny=(bear?-21:-19)-bump;
      tilt=.18+.035*step;speed=1;
      near=[-6-step*11,ny+6-4*step,.3*step];
      far=[10+step*8,ny+7-step*3,-.24*step];
      nearElbow=[-7-step*6,ny+7];farElbow=[9+step*4,ny+8];
      if(!bear){
        for(const [fx,fy] of [rear,front]){
          if(fy< -2)continue;
          line(fx-22,fy-2,fx-3,fy-2,1,'4');
          line(fx-15,fy-2,fx-9,fy-2,1,'6');
          dot(fx-22-(t%5),fy-4,'6');
        }
      }
    }else if(action==='jump'||action==='fall'){
      const up=action==='jump',u=up?ease(f/7):1-ease(f/12);
      x=-1;nx=up?2:4;ny=-24;tilt=up?-.14:.15;
      rear=[-12,-1-u*5,1,.48];front=[8,-3-u*6,4,-.23];
      near=[-15,-16+4*u,.38];far=bear?[20,-20-u*6,-.5*u]:[14,-22-u*6,-.5*u];
      nearElbow=[-9,-15];farElbow=[12,-17-u*3];
      speed=.45;fall=up?-.34:.9;
      if(!bear&&up&&f<10)voltage(-15,-4,-23+f,15+f,f);
    }else if(action==='hurt'){
      const kick=1-ease(f/18);
      x=-1;nx=-3-4*kick;ny=-21;tilt=-.17-.38*kick;
      rear=[-7,-3,1,.1];front=[11,-5,2,-.28];
      near=[-17,-14,.6];far=[9,-19,-.45];
      nearElbow=[-12,-16];farElbow=[6,-14];speed=.5;
    }else if(action==='dodge'){
      const u=hold(-1,4,10,17);
      x=0;y=-12+6*u;nx=2+(bear?7:-9)*u;ny=-23+10*u;
      tilt=(bear?.39:-.16)*u;
      front=[8+6*u,0,1,-.16*u];rear=[-10-4*u,0,3,.12*u];
      near=[-9-5*u,-11+6*u,.4*u];far=[11+6*u,-19+10*u,-.1];
      nearElbow=[-10,-15+6*u];farElbow=[8,-15+6*u];speed=1;
      if(u>.3){
        if(bear)flurry(-12,-6,f,true);
        else voltage(-8,-3,-35,-5,f);
      }
    }else if(action==='victory'){
      const k=f%126;
      const lift=ease((k-10)/14)-ease((k-86)/20);
      tilt=-.03-.19*lift;
      if(bear){
        near=[-11,-12-7*lift,.4*lift];nearElbow=[-11,-13];
        far=[14+5*lift,-18-12*lift,-.5*lift];farElbow=[10+6*lift,-15-4*lift];
        if(lift>.2)effect=()=>{
          snow(far[0]+3,far[1]-9-lift*(7+3*sin(.17*t)),lift*7,f);
          glint(-13,-12-7*lift,round(3*sin(k*.2)));
        };
      }else{
        front=[8,0,1];rear=[-9-8*lift,-13*lift,2,.75*lift];
        near=[-9-9*lift,-12-10*lift];nearElbow=[-11,-15-3*lift];
        far=[11+7*lift,-16-18*lift];farElbow=[10+6*lift,-16-9*lift];
        if(lift>.5)effect=()=>{
          for(let i=-1;i<=1;i+=2)line(far[0]+1,far[1]-1,far[0]+1+i*2,far[1]-5,2,'P');
          glint(far[0]+7,far[1]-6,round(4*sin(k*.2)));
          if(k%24<7)voltage(-15,-14,-32,-6,k);
        };
      }
    }else if(action==='spark'||action==='dive'){
      const dive=action==='dive',u=dive?hold(0,4,13,22):hold(0,3,8,18);
      x=3*u;y=-13+u*(dive?2:-3);nx=2-8*u;ny=-23+u*(dive?3:-2);tilt=-.3*u;
      front=[8+u*(dive?13:17),u*(dive?3:-17),2,-.2*u];
      rear=[-9-4*u,-u*(dive?7:0),1,.25*u];
      near=[-9-7*u,-13-7*u];nearElbow=[-11,-16];
      far=[10+u,-17-4*u];farElbow=[7,-15];speed=.5;
      if(u>.68)effect=()=>{
        arc(9,-15,28,21,dive?-.3:-1.45,dive?1.65:.65,5,'c');
        voltage(10,dive?-4:-16,32,dive?4:-22,f);
        glint(33,dive?3:-22,2+f%3);
      };
    }else if(action==='flip'){
      const u=hold(0,4,12,23);
      x=0;y=-13-3*u;nx=1;ny=-24;tilt=-.1;
      rear=[-9+5*u,-6*u,3];front=[8,(f<8?1:-1)*u,1,.47*u];
      near=[-11,-13];far=[10,-17];speed=0;
      if(f>=2&&f<17)effect=()=>{
        const a=-PI*2*(f-2)/15,lift=round(14*u);
        somersault(a,lift);
        if(f>=3&&f<=14){
          const end=clamp((f-3)/10)*-PI;
          arc(0,-27,31,38,end,end+1.6,6,'c');
          glint(31*cos(end),-27+38*sin(end),3);
        }
      };
    }else if(action==='flash'||action==='bolt'){
      const up=action==='bolt',u=hold(-1,up?2:3,13,24);
      nx=2+u*(up?-2:10);ny=-23+u*(up?-3:8);y=-12+u*3;
      tilt=(up?-.2:.42)*u;speed=1;fall=up?-.75:0;
      rear=[-9-8*u,-3*u,0,.7*u];front=[7,-5*u,5];
      near=[-10-6*u,-12+u*4];nearElbow=[-7,-14];
      far=[11+10*u,-17-u*(up?24:1)];farElbow=[11+4*u,-16-u*(up?14:0)];
      if(u>.6){
        const d=f%5;
        if(up){
          voltage(3,-21,-14+d*4,27,f);voltage(13,-36,11+d*2,14,f+3);
          arc(4,-22,27,40,-2.14,.3,5,'c');
        }else{
          voltage(12,-21,-55,-13,f);
          line(-57+d*5,-26,13,-24,2,'c');line(-47+d*4,-27,4,-25,1,'6');
          line(-44,-6,8,-8,2,'c');line(-30,-6,5,-8,1,'6');
          arc(3,-19,23,20,-1.7,1.77,6,'c');
        }
        effect=()=>{glint(far[0],far[1],3+f%3);voltage(-10,-5,up?5:-37,up?16:-7,f)};
      }
    }else if(action==='pulse'){
      const wind=hold(-1,4,5,8),u=hold(4,8,14,30);
      y=-13+5*wind;ny=-24+8*wind;nx=1+wind*3;tilt=.25*wind-.16*u;
      near=[-8-12*u+9*wind,-13-7*u];nearElbow=[-11,-15-4*u];
      far=[10+10*u,-16-4*u];farElbow=[12,-15-4*u];
      rear=[-11,0,3];front=[10,0,3];speed=u;
      if(f>=6&&f<=17){
        const r=18+39*ease((f-6)/6),d=clamp((18-f)/5);
        for(let i=0;i<6;i++){
          const a=i*PI/3+.21*f;
          const ry=sin(a)>0?r*.42:r*.75;
          arc(0,-21,r,ry,a,a+.86,6*d,'c');
          voltage(.51*r*cos(a+.3),-21+.5*ry*sin(a+.3),r*cos(a),-21+ry*sin(a),f);
        }
        effect=()=>arc(0,-18,r*.82,9,.03,3.1,3*d,'c');
      }
    }else if(action==='knuckle'||action==='heave'||action==='bound'){
      const upper=action!=='knuckle',bound=action==='bound';
      const hit=bound?2:upper?6:7,wind=bound?0:hold(-1,hit-3,hit-2,hit);
      const u=hold(hit-3,hit,14,bound?29:27);
      x=-3*wind+2*u;y=-12+3*wind;nx=-4*wind+(upper?-2:7)*u;
      ny=-24+5*wind+(upper?-1:3)*u;tilt=wind*.14+(upper?-.18:.16)*u;
      rear=[-10-4*u,-2*Number(bound),1];front=[10,bound?-7:0,3];
      near=[-11-3*wind,-14-6*wind+2*u,.25*u];nearElbow=[-11,-14];
      far=[13-7*wind+(upper?3:16)*u,-18+6*wind-(upper?26:3)*u,-.9*Number(upper)*u];
      farElbow=[10-5*wind+(upper?3:9)*u,-14+5*wind-(upper?16:6)*u];
      if(f>=hit-1&&f<=15){
        if(upper){
          arc(-1,-30,29,36,-1.92,.47,8,'c');
          flurry(10,-48,f);if(bound)crystal(-11,-1,18,3.5);
        }else{
          arc(21,-21,23,17,-1.47,1.44,6,'c');
          flurry(25,-21,f);trace('C',[6,-16,34,-16,41,-22]);
        }
        effect=()=>glint(far[0]+3,far[1]-3,5-f%4);
      }
    }else if(action==='stomp'){
      const wind=hold(0,5,7,10),u=hold(7,10,19,33);
      x=0;y=-12+6*u;nx=4*u;ny=-24+9*u;tilt=.35*u-.17*wind;
      front=[11,-9*wind,3];rear=[-11,0,3];
      near=[-13+6*u,-14-15*wind+9*u,.3];
      far=[14+3*u,-14-18*wind+9*u,-.35];
      nearElbow=[-12,-14];farElbow=[10,-14];
      if(f>=9&&f<24){
        const d=ease((f-9)/6);
        for(const side of [-1,1])for(let i=0;i<(p.ground?4:1);i++){
          const h=sin(PI*clamp((f-8-i)/(12-i*.2)))*(28-i*3);
          if(h>1)crystal(side*(10+11*d*i),0,h,.18*(i+1)*side);
        }
        effect=()=>{
          for(const side of [-1,1])flurry(side*(8+d*(p.ground?28:3)),-6,f,side<0);
        };
      }
    }else if(action==='clap'){
      const wind=hold(0,5,7,10),u=hold(7,10,17,34);
      nx=-3*wind+5*u;ny=-24+4*u;tilt=.21*u;
      near=[-13-7*wind+28*u,-14-8*wind-5*u,-.38*u];
      far=[13+6*wind+6*u,-17-7*wind-7*u,.4*u];
      nearElbow=[-10-4*wind+13*u,-14];farElbow=[9+6*u,-15];
      if(f>=9&&f<18)effect=()=>{
        arc(19,-22,12+f-9,15,-1.32,1.39,4,'c');
        glint(21,-24,17-f);flurry(21,-24,f);
      };
      else if(wind>.6)effect=()=>snow(near[0],near[1],5,f);
    }else if(action==='block'){
      // Plant both skates. Karhu raises the brass mitts like a boxer's guard.
      rear=[-13,0,2];front=[10,0,3];x=-3;y=-10;nx=bear?-3:1;ny=-20;tilt=.11;
      near=bear?[-2,-20,.32]:[9,-24];far=bear?[12,-22,-.27]:[14,-20];
      nearElbow=bear?[-10,-13]:[0,-14];farElbow=[9,-13];
    }else if(action==='guard'){
      const u=hold(-1,3,17,36);
      y=-12+4*u;ny=-24+5*u;nx=2*u;tilt=.08;
      near=[-12+8*u,-13-9*u,.35];far=[14-5*u,-16-6*u,-.35];
      if(f<18){
        for(const side of [-1,1])crystal(side*17,0,33*u,.24*side);
        arc(0,-12,28,38,PI-.29,2*PI+.29,4*u,'c');
        effect=()=>{
          snow(-4,-21,6*u,f);
          glint(14,-42,round(3+2*sin(.48*f)));
        };
      }else if(p.connected&&f<27){
        const r=28+(f-18)*5;
        for(let i=0;i<12;i++){
          const a=i*PI/6;
          crystal(r*sin(a),-18-r*cos(a),11,a);
        }
      }
    }
    if(action==='hammer'){
      ({x,y,nx,ny,tilt,front,rear,near,far,nearElbow,farElbow}=hammerPose(f));
    }
    if(!bear)pony(nx,ny,tilt,t,speed,fall);
    strideLeg(bear,x-3,y,rear,false);
    strideLeg(bear,x+3,y,front,true);
    streetArm(bear,nx,ny,farElbow,far,false);
    streetCoat(bear,x,y,nx,ny);
    newHead(bear,nx,ny,tilt,t,p.action==='hurt');
    fist(bear,far);
    streetArm(bear,nx,ny,nearElbow,near,true);
    fist(bear,near);
    if(effect)effect();
  }

  // Roni and Toni. Shared chestnut hair and sneakers, individual silhouettes,
  // haircuts and weapons. The solid black stripes remain on alternate shirts.
  const chestnut={1:'452033',2:'723336',3:'97422b',4:'bd602d',5:'e58939',6:'ffd381',
    m:'201a31',n:'302944',v:'46456a',a:'757baa',B:'252038'};
  const band={
    roni:[
      uniform(chestnut,{A:'075039',D:'05904a',E:'12ce4b',H:'52fa61',K:'c0ff8d',c:'2afb75',C:'c0ff86'}),
      uniform(chestnut,{A:'283f72',D:'2867bd',E:'29a3e6',H:'44d9ff',K:'b0fcff',c:'39e3fd',C:'c0ffff'}),
      uniform(chestnut,{A:'7c2d40',D:'d24632',E:'ff8328',H:'ffb637',K:'ffea91',c:'ffaf30',C:'ffef91'}),
      uniform(chestnut,{A:'551258',D:'a22092',E:'ef43b1',H:'ff64cc',K:'ffade4',c:'ff69bf',C:'ffd6e4'})
    ],
    toni:[
      uniform(chestnut,{A:'1d296d',D:'1647cb',E:'167bff',H:'3cb5ff',K:'8aefff',c:'35aeff',C:'9efbff'}),
      uniform(chestnut,{A:'651a34',D:'b22843',E:'fc3451',H:'ff7267',K:'ffb28e',c:'ff5866',C:'ffccb0'}),
      uniform(chestnut,{A:'3b226d',D:'6b28cd',E:'a258fe',H:'ca95ff',K:'f3ddff',c:'d384ff',C:'efd2ff'}),
      uniform(chestnut,{A:'664221',D:'cf820d',E:'ffe129',H:'fff567',K:'fff8d4',c:'ffdd42',C:'fffcdc'})
    ]
  };
  const specs=[
    '.....................##..',
    '................##..#5#..',
    '..........##...#55##45#..',
    '..........#4###4555544#..',
    '.........#444455556554#..',
    '........#4444456665544###',
    '......##445545554444344#.',
    '......#345644543332334#..',
    '.....#3355444332222234#..',
    '...##33444332211111233##.',
    '...#32332221111eee1122#..',
    '..#2322211223eeppppp##...',
    '..#222133332eepPPPPpp#...',
    '.#1221334322epPPPPPPpp#..',
    '.#122134321eeppppppppp#..',
    '.#12123222##############.',
    '.#11#####m#fLCLKL##fCLL#.',
    '..##spp#21#LCp#pL##Lp#p#.',
    '..#ePsep21#Cpp#pL##pp#p#.',
    '..#espep21#Cpp#pp#p#p#p#.',
    '...#spe1ee#spPppp#p#ppP#.',
    '....#yeeeep######pPe###..',
    '.....##seeppppppppppp#...',
    '.......#sepPp#pppppp##...',
    '........#seppp#ffff#p#...',
    '.........##sepp####p#....',
    '...........##sepppp#.....',
    '.............######......'
  ];
  const rocker=[
    '.........##...............',
    '...##.....##..##..........',
    '...#5##...#5##55#.........',
    '....#45###445355#.........',
    '....#355655544445#........',
    '....#3445554444455###.....',
    '..##44334433334454445##...',
    '.#45544333322233444443#...',
    '..#3455443222233323334##..',
    '####33443211111222223334#.',
    '.#343222112232211111122#..',
    '..#322113334432eepppe##...',
    '.#221234554332epPPPPpp#...',
    '.#11234433222epPPPPPPp#...',
    '.#11233111eeeeepppppppp#..',
    '.#11221eeep###pppppp##p#..',
    '..####21seppppppppppppp#..',
    '.#eppe#1seppp#ppppppp#p#..',
    '.#psepe1seppp#pPPPPpp#p#..',
    '.#pepee#seppp#pPPPPpp#p#..',
    '..#hse1#seeeppppppppeep#..',
    '...##1##sepppppppppppp#...',
    '.......#seppp#ppppppp##...',
    '........#seppp#fffff#p#...',
    '.........#seepp##ff#p#....',
    '..........##seepp##p#.....',
    '............########......'
  ];
  function brotherHead(blue,x,y,a,t){
    const blink=(t+39)%157<5;
    const shine=(t+33)%146;
    stamp(blue?rocker:specs,x,y,11,blue?25:26,a,(col,u,v)=>{
      if(blink&&v>=17&&v<=19&&(u===(blue?13:14)||u===21))return v===18?'#':'p';
      if(!blue&&shine<12&&u+v===shine+27&&v>=16&&v<=20&&u>10&&col!=='#')return 'f';
      return col;
    });
  }

  function sneaker(x,y,foot,near){
    const [fx,fy,bend=2]=foot,kx=(x+fx)/2+bend,ky=(y+fy-3)/2-1;
    const points=[x,y,kx,ky,fx,fy-4];
    trace('#',points,7);trace(near?'n':'m',points,5);
    line(x-1,y,kx-1,ky-1,2,near?'v':'n');
    line(kx+1,ky,fx+1,fy-4,2,near?'v':'n');
    line(kx-1,ky,kx+1,ky+1,1,near?'a':'v');
    box(fx-3,fy-6,6,6,'#');box(fx-3,fy-3,10,3,'#');
    box(fx-2,fy-4,8,3,'#');box(fx-2,fy-5,4,4,near?'E':'D');
    box(fx,fy-4,3,2,'m');box(fx+2,fy-3,3,2,near?'H':'E');
    box(fx-2,fy-2,8,1,near?'h':'W');
    dot(fx-1,fy-4,'K');dot(fx+2,fy-4,'W');dot(fx+1,fy-3,'f');
  }
  function stripes(blue,x,y,nx,ny){
    const w=blue?7:6;
    const h=max(3,round(y-ny));
    line(x-w+1,y,x+w-1,y,4,'#');
    line(x-w+1,y,x+w-1,y,2,'v');
    box(x+1,y-1,4,3,'#');box(x+2,y,2,1,'h');
    for(let i=0;i<h;i++){
      const left=round(mix(nx,x,i/h))-w;
      const stripe=(i+5)%6<3;
      box(left,ny+i,w*2+1,1,'#');
      box(left+1,ny+i,w*2-1,1,stripe?'D':'i');
      box(left+4,ny+i,w*2-5,1,stripe?'E':'m');
      box(left+w-1,ny+i,w+1,1,stripe?'H':'n');
      if(stripe&&i%6===1)box(left+w+1,ny+i,3,1,'K');
    }
    line(nx-4,ny,nx+4,ny,3,'#');
    line(nx-1,ny,nx+3,ny,2,'s');
    if(blue) {
      line(nx-4,ny+1,x+1,y-2,2,'#');
      line(nx-3,ny+1,x+1,y-3,1,'a');
      dot(nx-2,ny+3,'h');
    }
  }
  function brotherArm(nx,ny,elbow,handPos,near){
    const [ex,ey]=elbow,[hx,hy]=handPos;
    const x=nx+(near?-5:5),y=ny+2;
    const joints=[x,y,ex,ey,hx,hy];
    trace('#',joints,6);trace(near?'e':'s',joints,4);
    line(ex,ey-1,hx,hy-1,2,near?'P':'p');
    line(x,y,ex,ey,7,'#');line(x,y,ex,ey,5,near?'m':'i');
    line(x,y,ex,ey,3,near?'E':'D');
    line(x-1,y-1,ex-1,ey-1,1,near?'H':'E');
    line(x,y,x,y+1,5,near?'H':'E');
    line(x-1,y-1,x+1,y-1,1,near?'K':'H');
    const wx=mix(ex,hx,.65),wy=mix(ey,hy,.65);
    line(wx,wy,wx,wy,6,'#');
    box(wx-2,wy-2,4,4,'m');box(wx-2,wy-2,3,1,'a');
    dot(wx,wy,'K');
  }
  function grip([x,y],near){
    line(x,y,x+1,y,6,'#');
    line(x,y,x+1,y,4,'s');
    box(x-1,y-2,4,3,near?'p':'e');
    box(x-1,y-2,3,1,near?'P':'p');dot(x+1,y,'s');
  }

  const spool=[
    '...#####...',
    '..#KHHHE#..',
    '.#KHDAADE#.',
    '#KHD#ff#DE#',
    '#HE#ffKf#D#',
    '#HE#KccK#D#',
    '#EE#fKff#D#',
    '#DEDAff#DA#',
    '.#DEDDDD#..',
    '..#DAAAA#..',
    '...#####...'
  ];
  function yoyo([x,y],t){
    stamp(spool,x,y,5,5,0);
    const a=round(t*.32*4/PI)*PI/4;
    line(x-2*cos(a),y-2*sin(a),x+2*cos(a),y+2*sin(a),1,'A');
    dot(x,y,'Y');
  }
  // An angular solid-body guitar. Rotate the neck around the fret hand
  // so its strings and tuning pegs stay aligned during overhead swings.
  const guitar=[
    '............###......',
    '..........##KK#......',
    '........##KHEE#......',
    '......##KHHED#.......',
    '....##KHHEDD##.......',
    '..##KHHEEDDDHH##.....',
    '##KHHEED#AA##EEH##...',
    '#KHHEDDD#ff#EEEHHK###',
    '.#HEEDDD#hh#EEEEHHKK#',
    '..#EEDDD#ff#EEDDDDD#.',
    '...#EDDDAhh#EEDDAA#..',
    '..#EDDKDA##DEEDA##...',
    '.#EDDDAAAA#DEDA#.....',
    '#EDDAAAA###.#DA#.....',
    '#DAAA###.....#A#.....',
    '.####.........##.....'
  ];
  function axe([x,y,a],t){
    const c=cos(a),s=sin(a);
    const point=(u,v)=>[x+u*c-v*s,y+u*s+v*c];
    const rod=(u,v,w,h,size,col)=>line(...point(u,v),...point(w,h),size,col);
    stamp(guitar,x,y,11,8,a);
    rod(-3,0,30,0,5,'#');
    rod(-3,0,29,0,3,'n');
    rod(28,1,33,-1,6,'#');
    rod(27,1,33,-1,4,'D');
    rod(27,0,32,-2,2,'H');
    for(let j=0;j<3;j++){
      rod(28+j*2,-2-j*.6,28+j*2,-2-j*.6,2,'#');
      dot(...point(28+j*2,-3-j*.6),'h');
    }
    rod(-3,-1,29,-1,1,'P');
    rod(-3,1,28,1,1,'J');
    for(let i=9;i<=26;i+=3)rod(i,-1,i,1,1,'v');
    rod(-4,-2,-4,2,2,'K');
    dot(...point(-6,2),'y');
    dot(...point(-4,4),'f');
    if((t+23)%114<6)glint(...point(31,-2),2);
  }

  function brotherSprite(p,time){
    const blue=p.kind==='toni',f=p.frame||0,t=time+(p.id||0)*17;
    const ease=q=>.5-.5*cos(PI*clamp(q));
    const hold=(start,hit,last,end)=>ease((f-start)/(hit-start))-ease((f-last)/(end-last));
    const bob=round(sin(t*(blue?.136:.105))),rock=sin(.139*t);
    const action=p.action;
    let x=0,y=-13,nx=1,ny=(blue?-26:-25)+bob,tilt=-.04+rock*.03;
    let rear=[-9,0,1],front=[8,0,2];
    let near=[-8,-13+bob],far=[13,-20-bob],nearElbow=[-11,-17+bob],farElbow=[10,-14];
    let disk=[17+2*rock,-8+bob],slack=[14,-14];
    let guitarPose=[-8,-11+bob,-.24+rock*.035],strum=sin(t*.19),fret=17,pick=3;
    let effect=null;
    if(action==='run'){
      const phase=f*(blue?.38:.44),step=cos(phase),lift=sin(phase);
      const foot=dir=>{
        const push=max(0,dir*lift);
        return [dir*step*12-5*push,-8*push,2+push*4];
      };
      rear=foot(-1);front=foot(1);
      const bump=round(abs(step)*2);
      x=1;y=-11-bump;nx=blue?5:7;ny=-23-bump;tilt=.13+.05*step;
      near=[-6-step*10,ny+6-4*step];far=[11+step*8,ny+5-step*3];
      nearElbow=[-8-step*6,ny+7];farElbow=[9+step*4,ny+8];
      disk=[-21-2*step,-19+4*lift];slack=[-18,-13+3*step];
      guitarPose=[-6,-11-bump,-.22+.12*step];fret=21;
    }else if(action==='jump'||action==='fall'){
      const up=action==='jump',u=up?ease(f/7):1-ease(f/12);
      x=-1;nx=up?1:4;ny=-25;tilt=up?-.16:.18;
      rear=[-13,-1-5*u,1];front=[8,-3-6*u,5];
      near=[-15,-16+4*u];far=[16,-22-7*u];
      nearElbow=[-9,-15];farElbow=[12,-17-u*3];
      disk=[20+6*u,-37+32*u];slack=[25,-31+19*u];
      guitarPose=[-5,-13,-.09-.48*u];
    }else if(action==='hurt'){
      const kick=1-ease(f/18);
      x=-1;nx=-3-4*kick;ny=-22;tilt=-.17-.38*kick;
      rear=[-7,-3,1];front=[11,-5,2];
      near=[-17,-14];far=[9,-19];
      nearElbow=[-12,-16];farElbow=[6,-14];
      disk=[24,-20-9*kick];slack=[20,-19];
      guitarPose=[-1,-9,-.47-.43*kick];strum=-2;
    }else if(action==='dodge'){
      const u=hold(-1,4,10,17);
      y=-13+6*u;nx=2+7*u;ny=-25+10*u;tilt=.37*u;
      front=[8+6*u,0,1];rear=[-10-4*u,0,3];
      near=[-11,-10+4*u];far=[9+6*u,-19+8*u];
      nearElbow=[-10,-15+6*u];farElbow=[8,-15+6*u];
      disk=[-24,-10+2*rock];slack=[-17,-6];
      guitarPose=[-6,-10+3*u,-.37+.31*u];
    }else if(action==='victory'){
      const k=f%132,u=ease((k-5)/16)-ease((k-103)/20);
      if(blue){
        nx=1-3*u;ny-=round(abs(rock)*3*u);tilt-=u*(.24+.19*rock);
        guitarPose=[-6+3*u,-12+bob-3*u,-.37-u*(.42+.2*rock)];
        strum=2.2*sin(.57*t);fret=17+4*sin(t*.22);
        if(u>.3)effect=()=>{
          for(let i=0;i<3;i++){
            const phase=(k+18*i)%54;
            note(20+5*i+2*sin(phase*.21),-23-phase*.57,i%2);
          }
        };
      }else{
        const a=PI*2*clamp((k-18)/66)*2;
        far=[14,-21-7*u];farElbow=[10,-17-4*u];
        near=[-9+11*u,-13-5*u];
        disk=[17+6*u+10*u*sin(a),far[1]+13+7*u*(cos(a)-1)];
        slack=[mix(near[0],far[0],1-u),near[1]];
        tilt=.12*sin(a)*u;
        effect=()=>glint(disk[0]+4,disk[1]-3,round(3*sin(a)));
      }
    }
    if(action==='yoyo'||action==='walk'||action==='reel'){
      const low=action==='walk',pull=action==='reel';
      const hit=pull?7:low?5:4,last=pull?10:low?12:10;
      const wind=hold(-1,hit-2,hit-1,hit+1);
      const u=hold(hit-2,hit+1,last-1,pull?18:last+9);
      const pop=pull?hold(15,19,22,32):0;
      y=-13+3*wind+(low?6:1)*u;
      x=-2*wind+2*u;nx=1-7*wind+6*u-2*pop;
      ny=y-12+2*wind+u-2*pop;tilt=.25*u-.18*wind-.26*pop;
      rear=[-9-6*u,0,1];front=[9+2*wind,0,2+4*u];
      near=[-9+5*wind-5*u,-14-6*wind+4*u+2*pop];nearElbow=[-11,-17+3*u];
      far=[12-5*wind+11*u+4*pop,-20+9*wind+(low?12:-2)*u-16*pop];
      farElbow=[9-4*wind+7*u+3*pop,-13+4*wind+(low?7:-6)*u-11*pop];
      const dx=16-16*wind+u*(pull?52:low?33:36)+12*pop;
      const dy=-8-4*wind-(low?-2:14)*u-34*pop;
      disk=[dx,dy];slack=null;
      if(u>.3){
        const sign=f<last?1:-1;
        const tail=pull?min(27,sign>0?27:X-3-dx):18;
        for(let i=-1;i<=1;i+=2){
          const sy=dy+i*4;
          line(dx-sign*tail,sy+i*2,dx,sy,1,'c');
          line(dx-sign*tail*.6,sy,dx,sy,1,'C');
        }
        if(low){
          for(let i=0;i<6;i++){
            const k=(i*5+f*3)%23;
            box(dx-k,-2-k*.28+sin(i)*2,2,2,i%2?'Y':'c');
          }
        }
        const radius=pull?10:8;
        effect=()=>{
          arc(dx,dy,radius,radius,f*.61,f*.61+5,3,'c');
          glint(dx+5,dy-3,3+f%3);
        };
      }else if(pop>.2){
        arc(11,-24,24,28,.8,-1.47,6*pop,'c');
        effect=()=>glint(dx,dy+2,round(7*pop));
      }
    }else if(action==='orbit'){
      const u=hold(1,4,11,22),a=-PI*2*clamp((f-3)/10);
      x=-u;nx=2-6*u;ny=-25+u;tilt=-.25*u;
      rear=[-10,0,2];front=[9+2*u,0,1];
      near=[-8-7*u,-13-3*u];nearElbow=[-10,-15];
      far=[13+2*u,-20-17*u];farElbow=[10+2*u,-14-12*u];
      disk=[mix(17,3+27*cos(a),u),mix(-8,-55+9*sin(a),u)];slack=null;
      if(u>.35){
        arc(3,-55,28,10,a+4.8,a,6*u,'c');
        arc(3,-55,23,7,a+3.1,a+.2,2*u,'c');
        effect=()=>glint(disk[0]-3,disk[1]-3,4-f%3);
      }
    }else if(action==='zip'){
      const u=hold(-2,2,12,25);
      nx=-u;ny=-25;tilt=-.18*u;
      front=[8,-7*u,4];rear=[-9-4*u,-u,1];
      near=[-8-6*u,-13+4*u];nearElbow=[-10,-14];
      far=[13+2*u,-20-15*u];farElbow=[9+2*u,-14-12*u];
      disk=[17-6*u,-8-45*u];slack=null;
      if(f<14){
        const drift=f*.75;
        for(const i of [-1,1]){
          const x=i*14;
          trace('c',[x,-34+drift,x-i*2,-8+drift,x+i*4,4+drift],2);
          box(x,7+drift,2,4,'C');
        }
        arc(1,-23,18,33,.98,-1.82,5,'c');
        effect=()=>glint(disk[0]+3,disk[1],5-f%3);
      }
    }else if(action==='trick'){
      const u=hold(0,4,17,28),a=-(f-3)*PI/6;
      nx=2+3*u*cos(a);ny=-24+3*u;tilt=.15*sin(a);
      rear=[-9-3*u,0,2];front=[8+3*u,0,3];
      far=[13+5*cos(a)*u,-20+8*sin(a)*u];farElbow=[8,-16];
      near=[-8-7*cos(a)*u,-13-5*sin(a)*u];nearElbow=[-13,-15];
      disk=[mix(17,39*cos(a),u),mix(-8,-24+22*sin(a),u)];slack=null;
      if(u>.27){
        arc(0,-24,40,23,a+4.9,a+.05,6*u,'c');
        arc(0,-24,44,27,a+4,a+1,3*u,'c');
        effect=()=>{
          arc(0,-24,40,23,.18,2.88,5*u,'c');
          glint(disk[0],disk[1],4-f%3);
        };
      }
    }else if(action==='riff'||action==='shred'||action==='stage'){
      const rise=action==='stage',high=action!=='riff',hit=rise?1:5;
      const wind=rise?0:hold(-1,3,4,6);
      const u=hold(hit-2,hit+2,13,rise?29:25);
      const swing=ease((f-hit+2)/10);
      nx=1-5*wind+(high?-2:6)*u;ny=-25+4*wind+(high?-1:3)*u;
      x=-2*wind+2*u;y=-13+3*wind;tilt=high?-.2*u:.25*u;
      front=[9+3*u,rise?-6:0,3];rear=[-9-4*u,rise?-1:0,2];
      // Grip the neck with both hands, swinging the heavy body outwards.
      const start=-.39-.2*wind;
      const a=mix(start,high?mix(2.42,1.47,swing):mix(2.71,3.54,swing),u);
      const handX=mix(-8-3*wind+17*cos(start),high?18:19,u)+8*sin(u*PI);
      const handY=mix(-10+2*wind+17*sin(start),high?mix(-20,rise?-32:-39,swing):-22,u);
      guitarPose=[handX-17*cos(a),handY-17*sin(a),a];
      fret=18+3*u;pick=3+9*u;
      if(f>=hit-1&&f<16){
        if(high){
          arc(0,-30,32,rise?25:34,.5,-2.05,9*u,'c');
          arc(0,-30,27,rise?17:28,.36,-1.91,3*u,'c');
          if(rise){
            for(let i=-1;i<=1;i++){
              const sy=13+7*sin(f*.52+i);
              shape('c',[9*i-4,-6,9*i+3,-6,9*i+2,sy]);
              shape('C',[9*i-2,-6,9*i+2,-6,9*i+1,sy*.73]);
            }
          }
        }else{
          arc(6,-22,40,23,-1.37,1.04,9*u,'c');
          arc(6,-22,43,26,-1.25,1.27,3*u,'c');
        }
        effect=()=>glint(guitarPose[0]+5,guitarPose[1]-4,3+f%4);
      }
    }else if(action==='slide'){
      const u=hold(-1,3,12,23);
      nx=1-6*u;ny=-25+7*u;y=-13+6*u;tilt=-.31*u;
      front=[9+16*u,0,3];rear=[-9-6*u,0,3];
      guitarPose=[-6+3*u,-10+3*u,-.39+.32*u];
      strum=2.5*sin(t*.71);
      if(f>=3&&f<17){
        for(let i=0;i<9;i++){
          const dx=(3*f+7*i)%24;
          line(-9-dx,-3,-14-dx,-3-i%4,1,i%2?'c':'C');
        }
        effect=()=>arc(14,-7,22,12,-1.22,.72,5*u,'c');
      }
    }else if(action==='chord'){
      const wind=hold(0,7,9,12),u=hold(7,11,20,34);
      nx=1+3*wind-6*u;ny=-25+3*wind;tilt=.18*wind-.24*u;
      front=[9+5*u,0,1];rear=[-9-2*u,0,3];
      guitarPose=[-6+3*u,-10+3*wind-4*u,-.39-.32*wind+.15*u];
      strum=-2*wind+3*sin((f-8)*.69)*u;
      if(f>=9&&f<25){
        const radius=31+4.6*min(9,f-9),strength=hold(8,10,18,25);
        for(let i=0;i<3;i++){
          const r=radius-i*11;
          if(r>10){
            arc(0,-23,r,.8*r,-.52,.52,8*strength,'c');
            const a=(i-1)*.34;
            note(r*cos(a)-2,-23+.8*r*sin(a),i===1);
          }
        }
        effect=()=>{
          const path=[];
          for(let i=0;i<12;i++){
            const h=i%2?1:-1;
            path.push(9+(radius-14)*i/11,-20+strength*h*(1+abs(sin(t*.4+i))*i*.65));
          }
          trace('D',path,4);trace('C',path,2);
          glint(11,-20,3+f%4);
        };
      }else if(wind>.44)effect=()=>glint(-7,-12,round(6*wind));
    }else if(action==='block'){
      rear=[-12,0,2];front=[10,0,4];x=-3;y=-9;nx=-1;ny=-20;tilt=.14;
      if(blue){
        guitarPose=[6,-10,-1.23];fret=13;strum=0;
      }else{
        near=[8,-19];nearElbow=[-3,-11];
        far=[13,-20];farElbow=[9,-12];disk=[14,-12];slack=null;
      }
    }else if(action==='amp'){
      const wind=hold(0,6,7,10),u=hold(6,9,19,33);
      nx=1-3*wind+4*u;ny=-25-3*wind+6*u;y=-13+4*u;tilt=.23*u-.16*wind;
      front=[9+5*u,0,4];rear=[-9-5*u,0,3];
      guitarPose=[-6+23*wind+20*u,-11-30*wind+3*u,-.39+2*wind-.96*u];
      pick=3+7*u;fret=18-2*wind;
      if(f>=9&&f<24){
        const d=ease((f-9)/6);
        for(const side of [-1,1]){
          for(let i=0;i<9;i++){
            const x=side*(8+5*i)*d;
            const h=round((.44+.56*abs(sin(i+f*.42)))*sin(PI*clamp((f-8-.6*i)/11))*(25-i));
            if(h<2)continue;
            box(x-1,-h,3,h,'D');box(x-1,-h,3,h*.45,'c');box(x-1,-h,3,2,'C');
            box(x-1,-h-4,2,2,'C');
          }
        }
        effect=()=>{
          arc(0,-4,52*d,6,.05,PI-.05,4,'c');
          if(f<=16)glint(11,-6,16-f);
        };
      }
    }
    if(action==='hammer'){
      ({x,y,nx,ny,tilt,front,rear,near,far,nearElbow,farElbow}=hammerPose(f));
      guitarPose=null;disk=null;
    }
    // The string stays behind the shirt when the yo-yo trails the runner.
    const string=()=>{
      const path=slack?far.concat(slack,disk):far.concat(disk);
      trace('A',path,2);trace('C',path);
      yoyo(disk,t);
    };
    if(!blue&&disk&&disk[0]<0)string();
    sneaker(x-3,y,rear,false);
    sneaker(x+3,y,front,true);
    if(blue&&guitarPose){
      const [gx,gy,a]=guitarPose;
      far=[gx+fret*cos(a),gy+fret*sin(a)];
      near=[gx+pick*cos(a)-strum*1.6*sin(a),gy+pick*sin(a)+strum*1.6*cos(a)];
      farElbow=[(nx+far[0])/2+7,(ny+far[1])/2+5];
      nearElbow=[(nx+near[0])/2-7,max(ny+3,(ny+near[1])/2+4)];
    }
    brotherArm(nx,ny,farElbow,far,false);
    stripes(blue,x,y,nx,ny);
    brotherHead(blue,nx,ny,tilt,t);
    if(blue&&guitarPose)axe(guitarPose,t);
    if(!blue&&disk&&disk[0]>=0)string();
    grip(far,false);
    brotherArm(nx,ny,nearElbow,near,true);grip(near,true);
    if(effect)effect();
  }

  function note(x,y,high){
    const col=high?'C':'c';
    box(x-1,y,4,2,col);box(x,y-1,3,1,col);
    box(x+2,y-6,1,7,col);line(x+2,y-6,x+5,y-4,2,col);dot(x,y,'f');
  }

  // The actual hammer is rendered with the shared pickup overlay. All six
  // fighters grip its handle at the same pivot in local sprite space.
  function hammerPose(frame){
    const ease=q=>.5-.5*cos(PI*clamp(q));
    const wind=ease(frame/4)-ease((frame-4)/4);
    const u=ease((frame-5)/5)-ease((frame-15)/16);
    return {x:-2*wind+2*u,y:-12+3*u,nx:-5*wind+6*u,ny:-24-2*wind+6*u,
      tilt:-.18*wind+.27*u,rear:[-10-4*u,0,2],front:[9+4*u,0,2],
      far:[10,-20],near:[6,-17],farElbow:[10-4*wind,-16+4*u],
      nearElbow:[-6-4*wind+6*u,-13+3*u]};
  }

  // A short ring keeps only the last few frames, so reflections and ghost
  // trails reuse the previous draw without keeping an atlas of every pose.
  const cells=[], poses=new Map(), faces=new Map();
  let cursor=0;
  function paintCell(size) {
    const cell=document.createElement('canvas');
    cell.width=cell.height=size;
    return {image:cell,ctx:cell.getContext('2d',{willReadFrequently:true})};
  }

  function draw(ctx,p,tick=0) {
    const idle=p.action==='idle';
    // Hold breathing frames for three ticks. Attacks track every input frame.
    const time=idle?Math.floor(tick/3)*3:Math.floor(tick);
    const key=[p.kind,p.id||0,p.variant||0,p.action,idle?0:p.frame,time,
      p.hook?p.x:0,p.hook?p.y:0,p.ground?1:0,p.connected?1:0].join(':');
    let cell=poses.get(key);
    if(!cell) {
      cell=cells[cursor]||=paintCell(SIZE);
      cursor=(cursor+1)%40;
      if(cell.key) poses.delete(cell.key);
      ink.fill(0);
      const palette=band[p.kind]||kits[p.kind]||uniforms;
      C=palette[p.variant]||palette[0];
      if(band[p.kind])brotherSprite(p,time);
      else if(kits[p.kind]) streetSprite(p,time);
      else sprite(p,time);
      cell.ctx.putImageData(bitmap,0,0);
      cell.key=key;
      poses.set(key,cell);
    }
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    const spinning=p.action==='spin' && p.frame<26 && cos((p.frame-3)*PI*.21)<0;
    ctx.scale((p.dir||1)*(spinning?-2:2),2);
    ctx.drawImage(cell.image,-X,-Y);
    ctx.restore();
  }

  function portrait(ctx,kind,dir=1,tick=0,variant=0) {
    const isCone=kind==='artio';
    const blink=(Math.floor(tick)+39)%157<5;
    const shine=(Math.floor(tick)+51)%180;
    const key=kind+variant+':'+(isCone||kits[kind]||band[kind]?Number(blink):min(10,shine));
    let cell=faces.get(key);
    if(!cell) {
      cell=paintCell(32);
      ink.fill(0);
      const palette=band[kind]||kits[kind]||uniforms;
      C=palette[variant]||palette[0];
      if(band[kind])brotherHead(kind==='toni',-1,12,0,blink?119:0);
      else if(kits[kind]){
        if(kind==='kipina')stamp(curl,-15,-12,0,0,0);
        newHead(kind==='karhu',kind==='karhu'?0:2,kind==='karhu'?12:10,0,Math.floor(tick),false);
      }else head(isCone,0,isCone?12:9,0,Math.floor(tick),false);
      cell.ctx.putImageData(bitmap,16-X,16-Y,X-16,Y-16,32,32);
      faces.set(key,cell);
    }
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(16,16);
    ctx.scale(dir,1);
    ctx.drawImage(cell.image,-16,-16);
    ctx.restore();
  }
  globalThis.Fighters={load:()=>Promise.resolve(),draw,portrait};
})();
