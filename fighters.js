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
    if(isCone && !behind) pole(...shaft);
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
      p.hook?p.x:0,p.hook?p.y:0].join(':');
    let cell=poses.get(key);
    if(!cell) {
      cell=cells[cursor]||=paintCell(SIZE);
      cursor=(cursor+1)%40;
      if(cell.key) poses.delete(cell.key);
      ink.fill(0);
      C=uniforms[p.variant]||uniforms[0];
      sprite(p,time);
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
    const key=kind+variant+':'+(isCone?Number(blink):min(10,shine));
    let cell=faces.get(key);
    if(!cell) {
      cell=paintCell(32);
      ink.fill(0);
      C=uniforms[variant]||uniforms[0];
      head(isCone,0,isCone?12:9,0,Math.floor(tick),false);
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
