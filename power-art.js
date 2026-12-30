/* Pickup sprites, their worn effects, and the six character finishers.
   All cues are functions of simulation time so hitstop and pause freeze them. */
(() => {
  'use strict';
  const {min,max,round,floor,sin,cos,PI}=Math, tau=2*PI;
  const ink='#0b0922',white='#fffee8';
  const clamp=x=>max(0,min(1,x)), mix=(a,b,k)=>a+(b-a)*k;
  const step=(t,start,end)=>clamp((t-start)/(end-start));
  const ease=f=>1-(1-f)**3;
  const tint={super:'#ffdb40',hammer:'#ffac43',boots:'#69fba7',shield:'#43defd',
    heart:'#ff6686',rocket:'#ff7b32',storm:'#ffe74a',frost:'#76c4ff',magnet:'#ff77dc',fury:'#ff5651'};
  const color=kind=>tint[kind]||white;
  function box(c,x,y,w,h,fill){
    c.fillStyle=fill;c.fillRect(round(x),round(y),round(w),round(h));
  }
  function poly(c,fill,...xy){
    c.fillStyle=fill;c.beginPath();c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.closePath();c.fill();
  }
  function line(c,x,y,u,v,size,fill){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=fill;c.lineWidth=size;c.stroke();
  }
  function arc(c,x,y,r,w,fill,a=0,b=tau){
    c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=fill;c.lineWidth=w;c.stroke();
  }
  function glint(c,x,y,r,col){
    box(c,x-r,y-1,r*2+1,3,col);box(c,x-1,y-r,3,r*2+1,col);
    box(c,x-1,y-1,3,3,white);
  }
  function aura(c,x,y,r,col){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,col+'cf');glow.addColorStop(.38,col+'61');glow.addColorStop(1,col+'00');
    box(c,x-r,y-r,2*r,2*r,glow);
  }

  // A 21-pixel octagonal housing with a distinct collectible in each one.
  const pixels={
    super:[
      '.......w.......',
      '......wyw......',
      '......wyg......',
      '.....wyyyg.....',
      '.....wyyyg.....',
      'wwwwwyyyyyggggg',
      '.wwyyyyyyyyygg.',
      '..wyywwyyyggg..',
      '...wyyyyyggg...',
      '...wyyyyyygg...',
      '...wygyyyggg...',
      '..wygghyhgygg..',
      '..wygh...hgyg..',
      '..gh.......hg..'
    ],
    hammer:[
      '....ww.wwww....',
      '...wbcwwcccw...',
      '..wbcwcccbbyy..',
      '.wbcwccbbygyyw.',
      'wbcwccbbgyyycw.',
      'bcwwcbbgyyycwb.',
      '.bbcbbgyyycwbb.',
      '..bbbygyycwbby.',
      '...byyggcwbbcy.',
      '....yhggwbbyy..',
      '...yhgg.bbyy...',
      '..yhgg...yy....',
      '.yhgg..........',
      'wygg...........',
      'ggg............'
    ],
    boots:[
      '.......wwwwww..',
      '.......wccccc..',
      'wwww..weeeee...',
      '......wewwwe...',
      '..cc..weeeee...',
      '.....wewwwe....',
      'cccccweeeee....',
      '.....weeeedg...',
      '.eee.weeeeggww.',
      '.....weeedgcccw',
      '....weeeeddddew',
      '....wwwwwwwwwww',
      '....bbbbbbbbbb.'
    ],
    shield:[
      '......www......',
      '....wwcccww....',
      '..wwcccccccww..',
      'wwcccccbbccccww',
      'wcccbbbwbbbcccw',
      'wcbbccwwcccbbcw',
      'wcbccwwcccccbbw',
      'wcbcccwcccbbbkw',
      '.cbbccwccbbbkw.',
      '.cbbbbccbbbbbw.',
      '..cbbbbbbbbkw..',
      '...cbbbbbccw...',
      '....cbbbccw....',
      '.....ccbww.....',
      '.......w.......'
    ],
    heart:[
      '..wwww...wwww..',
      '.wppppw.wppppw.',
      'wpwwpppwppppppw',
      'wpwwppppppppppw',
      'wpppppppppppprr',
      'wppppppppppprrr',
      '.wppppppppprrr.',
      '..wppppppprrr..',
      '...wppppprrr...',
      '....wppprrr....',
      '.....wprrr.....',
      '......wrr......',
      '.......r.......'
    ],
    rocket:[
      '...........wwww',
      '.........wwpppr',
      '........wwppppr',
      '.......wwwppprr',
      '......wwwwwrrrb',
      '..pppwwwbbwccc.',
      '.pppwwwbbbwcc..',
      'pppwwwcbwwbc...',
      'ppgwccccbbc....',
      '...gccbbbrp....',
      '.gy.ggbrpp.....',
      'ywygg..pp......',
      'ywgy..pr.......',
      'yyg...p........',
      'y..............'
    ],
    storm:[
      '.......wwwwww..',
      '......wwyyyyg..',
      '.....wwyyyyg...',
      '.....wyyyyg....',
      '....wyyyyg.....',
      '...wyyyywwwwww.',
      '..wyyyyyyyyyg..',
      '.wyyyyyyyyyg...',
      '.gggggyyyyg....',
      '.....wyyyg.....',
      '....wyyyg......',
      '....wyyg.......',
      '...wyg.........',
      '..yg...........',
      '.g.............'
    ],
    frost:[
      '.......w.......',
      '.....wcwcc.....',
      '...w..cwc..w...',
      '..www..w..ccc..',
      '...ww..w..cc...',
      '....cwcwwcc....',
      '.cc..cwccw..cc.',
      'wwwwwwcwcwwwwww',
      '.cc..wccwc..cc.',
      '....ccwwcwc....',
      '...cc..w..ww...',
      '..ccc..w..www..',
      '...w..cwc..w...',
      '.....ccwcc.....',
      '.......w.......'
    ],
    magnet:[
      '...wwww.wwww...',
      '...wccc.wccc...',
      '...wccc.wccc...',
      '...pprr.ccbb...',
      '...wppr.ccbb...',
      '...wppr.ccbb...',
      '.y.wppr.ccbb.y.',
      'yy.wppr.ccbb.yy',
      '.g.wppprccbb.g.',
      '....wpprrbb....',
      '....wwppbbb....',
      '.....wwppb.....',
      '......wrr......'
    ],
    fury:[
      '........g......',
      '.......wyg.....',
      '......wyyy.....',
      '......yyggg....',
      '...g.wyyggg..g.',
      '..wg.wygggg.gg.',
      '..wywyygyggggg.',
      '.wyyyygywggggrr',
      '.wyygggywwgggrr',
      '.gygggyywwygggr',
      '.ggggyywwwygggr',
      '..rgwywwwwyygr.',
      '...rgyywwyygr..',
      '....rrgyygrr...',
      '......rrrr.....'
    ]
  };
  const swatch={w:white,c:'#7aedff',b:'#5475c8',k:'#2a377a',y:'#ffde39',g:'#fe841b',
    h:'#c45129',e:'#4af797',d:'#007b69',p:'#ff4766',r:'#bd214a'};
  const coins={};
  function stamp(kind){
    const cell=document.createElement('canvas');cell.width=cell.height=21;
    const c=cell.getContext('2d'),hue=color(kind),rows=pixels[kind];
    for(let i=0;i<3;i++){
      const fill=[ink,hue,kind==='super'?'#68266b':'#151630'][i];
      box(c,4,i,13,21-2*i,fill);box(c,i,4,21-2*i,13,fill);
      box(c,i+2,i+1,17-2*i,19-2*i,fill);box(c,i+1,i+2,19-2*i,17-2*i,fill);
    }
    box(c,4,1,7,1,white);box(c,1,5,1,4,white);
    box(c,3,3,15,7,hue+'22');
    rows.forEach((v,j)=>[...v].forEach((a,i)=>{
      if(swatch[a])box(c,i+3,j+round((21-rows.length)/2),1,1,swatch[a]);
    }));
    return cell;
  }
  function icon(c,kind,x,y,size,tick=0){
    if(!pixels[kind]||size<=0)return;
    const tile=coins[kind]||=stamp(kind);
    c.save();c.imageSmoothingEnabled=false;
    c.translate(x,y);c.scale(size/21,size/21);
    c.drawImage(tile,-10.5,-10.5);
    if(tick>0&&tick%90<12)glint(c,6,-6,round(sin(tick%90*PI/12)*3),white);
    c.restore();
  }
  function drop(c,item,tick,still){
    const {x,y,kind,age}=item,rare=kind==='super',hue=color(kind),t=still?0:tick;
    const flicker=!still&&age>685&&age%14<6;
    const lift=round(4*sin(t*.097));
    c.save();c.translate(x,y);c.globalAlpha*=flicker?.62:1;
    // The light column and contact ellipse make the landing unambiguous.
    const beam=c.createLinearGradient(0,0,0,-52);
    beam.addColorStop(0,hue+'09');beam.addColorStop(1,hue+'68');
    poly(c,beam,-10,0,10,0,25,-52,-25,-52);
    box(c,-20,-2,40,4,hue);box(c,-10,-3,20,3,white);
    c.translate(0,-49+lift);
    const size=(rare?61:50)*(still?1:.45+.55*ease(clamp((age??20)/12)));
    aura(c,0,0,size*1.35,hue);
    if(rare){
      for(const d of [-1,1]){
        for(let i=0;i<3;i++){
          const a=round(3*sin(t*.13)),yy=i*8-14;
          poly(c,i===0?white:hue,d*26,yy-a,d*(55-6*i),yy-8+a,d*(48-5*i),yy+1+a,d*26,yy+7-a);
        }
      }
    }
    icon(c,kind,0,0,size,t);
    for(let i=0;i<(rare?5:3);i++){
      const a=i*1.99+t*.036;
      glint(c,cos(a)*size*.7,sin(a)*size*.68,2+round(sin(a*4)),i%2?hue:white);
    }
    c.restore();
  }

  // The head follows the same hand pivot on every fighter. Positive angles
  // are clockwise from straight up. At frame 7 the blow reaches the enemy.
  function hammer(c,p,t,still){
    const active=p.action==='hammer',f=p.frame;
    const winding=step(f,0,4),blow=step(f,4,10),returning=step(f,15,28);
    let angle=.2;
    if(active)angle-=winding*.88-2.37*ease(blow)+1.49*returning;
    c.save();
    if(active)c.translate(19,-39);
    else{
      c.translate(-25,-14);
      c.scale(.69,.69);
      angle=-.64+.07*sin(t*.15);
    }
    if(active&&f>=6&&f<=15){
      const start=max(-2.12,angle-3.54+(f>10?(f-10)*.28:0)),end=angle-PI/2;
      if(start<end){
        arc(c,0,0,74,30,'#ff63049c',start,end);
        arc(c,0,0,79,9,'#ffbe25',start,end);
        arc(c,0,0,86,4,white,start,end);
      }
    }
    if(active&&p.ground&&!still&&f>=9&&f<=16){
      for(let i=0;i<8;i++){
        const x=75+(i-3.5)*(5+f-9),y=36-sin(PI*(f-9)/8)*(7+i*13%20);
        box(c,x,y,4,4,i%2?white:'#ffb426');
      }
    }
    c.rotate(angle);
    const panel=(x,y,w,h,fill)=>box(c,2*x,2*y,2*w,2*h,fill);
    panel(-3,-34,6,42,ink);panel(-2,-34,4,41,'#9b4628');panel(-2,-34,2,39,'#f29629');
    for(let i=0;i<3;i++)panel(-2,4*i-7,4,2,'#633437');
    panel(-3,5,6,2,'#ffdb3b');
    if(active){
      panel(-4,-3,8,7,ink);panel(-3,-2,6,4,'#47436c');panel(-3,-2,5,1,'#8894b9');
      panel(-4,-1,3,3,'#31385c');
    }
    panel(-11,-45,22,18,ink);panel(-10,-44,20,16,'#3e4572');
    panel(-10,-44,20,3,'#9bd4ff');panel(-10,-41,20,3,'#6276a5');
    panel(-10,-30,20,2,'#203050');
    for(const d of [-1,1]){
      const x=d<0?-15:8;
      panel(x,-47,7,22,ink);panel(x+1,-46,5,20,'#ff891f');
      panel(x+1,-46,5,7,'#ffca37');panel(x+1,-46,5,2,white);
      panel(x+1,-31,5,3,'#c4491e');panel(x+1,-28,5,2,'#ffbc22');
      panel(x+1,-41,1,9,'#fff269');
    }
    poly(c,'#fda31c',0,-84,11,-72,0,-60,-11,-72);
    poly(c,white,0,-79,6,-72,0,-65,-6,-72);
    if(!still&&t%36<14)glint(c,22,-89,7*sin(t%36*PI/14),'#fff3aa');
    c.restore();
  }
  function wear(c,p,tick,still){
    const kind=p.power?.kind,t=still?0:tick,hue=color(kind);
    if(!kind&&p.action!=='hammer')return;
    c.save();c.translate(round(p.x),round(p.y));c.scale(p.dir||1,1);
    if(kind==='hammer'||p.action==='hammer')hammer(c,p,t,still);
    else if(kind==='shield'){
      arc(c,0,-46,55,2,hue+'ad');
      for(let i=0;i<3;i++){
        const a=t*.045+i*tau/3;
        arc(c,0,-46,56,4,hue,a,a+.83);
        arc(c,0,-46,54,2,white,a,a+.42);
      }
    }else if(kind==='boots'){
      for(let i=0;i<3;i++)box(c,-25-i*4,-5-6*i,-12-(i*11+t*2)%28,3,i===1?white:hue);
    }else if(kind==='rocket'){
      c.translate(-37,-47+round(4*sin(t*.14)));
      box(c,-3,5,6,10+t%7,hue);box(c,-2,7,4,6,white);
      box(c,-8,2,16,6,'#eb3857');box(c,-6,-10,12,16,ink);
      box(c,-4,-10,8,15,'#fe4058');box(c,-4,-5,3,8,white);
      box(c,-3,-14,6,7,'#ffcf6f');
    }else if(kind==='storm'||kind==='fury'){
      for(const d of [-1,1]){
        c.save();c.translate(d*37,-41+round(6*sin(t*.12+d)));
        if(kind==='storm'){
          const x=round(4*cos(floor(t*.12)+d));
          poly(c,hue,x+4,-13,-7,3,1,2,-4,14,9,-3,-1,-2);
          box(c,x-3,-1,5,3,white);
        }else{
          const tip=17+round(6*sin(t*.34+d));
          box(c,-8,-6,16,13,hue);box(c,-6,-12,10,12,hue);box(c,-2,-tip,5,tip,hue);
          box(c,-6,-4,12,9,'#ff9810');box(c,-2,-10,5,13,'#ffcc2a');box(c,-2,-2,5,7,white);
        }
        c.restore();
      }
    }else if(kind==='magnet'){
      for(let i=0;i<2;i++){
        const x=(i?1:-1)*(51-t%22);
        box(c,x-6,-30,12,4,hue);if(i)box(c,x-2,-34,4,12,white);
      }
    }else if(kind==='super'||kind==='frost'){
      const gold=kind==='super';
      for(let i=0;i<(gold?8:4);i++){
        const a=(i*17+t)%55;
        const x=(i%2?1:-1)*(30+8*sin(a*.12+i)),y=-a*(gold?1.8:1.35);
        glint(c,x,y,2+round(2*sin(a*.16)),hue);
      }
      if(gold){
        for(let i=0;i<3;i++){
          const a=t*.075+i*tau/3;
          if(sin(a)>0)glint(c,cos(a)*44,-15-6*sin(a),5,'#ffb320');
        }
      }
    }
    c.restore();
  }
  // Each attack has three beats: a comic-book cut-in, an arena-wide shot
  // with the opponent in view, then a short hit hold and a launch.
  const attacks={
    artio:{hot:'#ff6411',light:'#ffcf39',shade:'#881c0e',title:['ROAD|REAPER','TIE|POIKKI'],pose:'slam'},
    agent:{hot:'#f32248',light:'#ffbd83',shade:'#74134c',title:['DOUBLE|TAP','TUPLA-|OSUMA'],pose:'shoot'},
    kipina:{hot:'#06cabc',light:'#faff50',shade:'#1d3395',title:['LIGHTNING|LAP','SALAMA-|KIERROS'],pose:'spark'},
    karhu:{hot:'#447dff',light:'#70eeff',shade:'#2d1f87',title:['POLAR|CRUSH','JÄÄ-|VYÖRY'],pose:'stomp'},
    roni:{hot:'#15ed87',light:'#e6ff5e',shade:'#02585e',title:['ORBITAL|YO-YO','JOJO-|MYRSKY'],pose:'reel'},
    toni:{hot:'#3669ff',light:'#70e9ff',shade:'#531399',title:['FINAL|CHORD','VIIMEINEN|SOINTU'],pose:'chord'}
  };
  function actor(c,p,action,f,x,y,s,dir,t,alpha=1){
    c.save();
    c.globalAlpha*=alpha;c.translate(round(x),round(y));c.scale(s,s);
    Fighters.draw(c,{kind:p.kind,variant:p.variant,id:p.id,action,frame:floor(f),dir,ground:true},floor(t));
    c.restore();
  }

  // Speed lines and flying chips use index-based offsets, avoiding any RNG
  // consumption when the frame is painted twice or drawn in slow motion.
  function backdrop(c,w,h,palette,t,close){
    const {hot,light,shade}=palette;
    const bg=c.createLinearGradient(0,-h/2,0,h/2);
    bg.addColorStop(0,ink);bg.addColorStop(.4,shade);bg.addColorStop(.78,hot);bg.addColorStop(1,ink);
    box(c,-w,-h,2*w,2*h,bg);
    const focus=close?-w*.22:w*.22,length=w+h;
    for(let i=0;i<32;i++){
      const a=i/32*tau+t*.003;
      const x=length*cos(a),y=length*sin(a);
      poly(c,i%3===0?white+'16':ink+'32',focus,0,x+focus,y,x+focus-y*.089,y+x*.089);
    }
    for(let i=0;i<52;i++){
      const x=(t*(2+i%8)+79*i)%(w+210)-w*.5-210;
      const y=(i*41)%(h+40)-h*.5-20;
      const l=15+i*29%171;
      poly(c,[light+'70',hot+'75',ink+'78',white+'4a'][i%4],x,y,x+l,y-l*.06,x,y+1+i%4);
    }
    // Printed halftone fields break up the darker corners of the panel.
    c.fillStyle=ink+'5b';
    for(let i=0;i<10;i++)for(let j=0;j<w/7;j++){
      const side=j%2?1:-1;
      c.fillRect(round(7*j-w/2),round(side*(h*.39-i*5)),i<4?3:2,2);
    }
  }
  // Edge masks sit in front of the skyline, behind the actors and weapons.
  function panelEdges(c,w,h,{hot,light}){
    const slant=min(19,w*.046,h*.08);
    for(const dir of [-1,1]){
      c.save();c.scale(dir,dir);
      const y=h*.385;
      poly(c,ink,-w,y+slant,w,y-slant,w,h,-w,h);
      line(c,-w,y+slant,w,y-slant,2,hot);
      line(c,-w,y+slant+4,w,y-slant+4,1,light);
      c.restore();
    }
  }

  function intro(c,hero,palette,w,h,t,tall){
    const k=step(t,3,14),a=ease(k);
    const zoom=1.14-.2*a+.003*t;
    const s=(tall?min(w/124,h/243):min(w/174,h/125))*zoom;
    const x=(tall?0:-w*.235)-((hero.kind==='artio'||hero.kind==='agent')?7:0)*s-w*.18*(1-a);
    const y=tall?-h*.01:h*.38;
    const r=57*s;
    aura(c,x,y-r,r*1.72,palette.light);
    for(let i=0;i<3;i++){
      const start=i*tau/3-.055*t,rad=r*(.78+.1*i);
      arc(c,x,y-r,rad,1+i,palette.light,start,start+1.6);
      arc(c,x,y-r,rad-4,1,white,start,start+.38);
    }
    const agent=hero.kind==='agent',frame=agent?min(8,floor(t*.3)):t+8;
    actor(c,hero,agent?'shoot':'victory',frame,x,y,s,1,t);
    if(agent&&t>11)glint(c,x+12*s,y-69*s,max(1,6*sin(step(t,11,30)*PI)),white);
    for(let i=0;i<18;i++){
      const u=(t*2+i*19)%120,sx=(i*97)%round(w)-w*.5;
      box(c,sx,h*.44-u*1.69,2+i%3,2+i%3,i%4?palette.light:white);
    }
  }
  function city(c,floorY,palette,t,w,h){
    const {light,hot}=palette;
    const edge=Math.ceil(w/2)+37,bottom=h/2-floorY;
    for(let layer=0;layer<2;layer++){
      const shift=round(t*(layer+.5));
      for(let i=floor(shift/26);i<(2*edge+shift)/26;i++){
        const x=i*26-edge-shift;
        const height=11+(i*29+layer*31)%(layer?37:66);
        const y=floorY-height;
        box(c,x,y,27,height+1,layer?ink:ink+'88');
        box(c,x+9,y-4,12,4,ink);box(c,x+13,y-12,1,11,ink);
        box(c,x+13,y-12,1,1,light);
        for(let k=0;k<6;k++){
          box(c,x+3+5*(k%4),y+5+k*3,3,1,(k+i)%3?hot:light);
        }
      }
    }
    box(c,-edge,floorY,2*edge,bottom,ink);
    box(c,-edge,floorY,2*edge,2,light);
    box(c,-edge,floorY+3,2*edge,2,hot);
    for(let i=-floor(edge/34);i<=edge/34;i++){
      line(c,i*34,floorY+6,i*(34+bottom*.54),floorY+bottom,1,palette.shade);
    }
    for(let d=14;d<bottom;d*=1.83)box(c,-edge,floorY+d,2*edge,1,palette.shade);
  }

  // Stage-space unit is relative to the attacker's feet. The target is 248
  // units away, so the move silhouettes and timing survive any aspect ratio.
  function scythe(c,p,t){
    const u=step(t,59,88)**1.5,radius=94+u*137;
    const sweep=t<82?.8*step(t,48,82):.8-.5*step(t,82,89);
    c.save();c.translate(16,-38);c.rotate(sweep-.65);c.scale(1,.63);
    for(let i=0;i<4;i++){
      const r=radius-i*14;
      arc(c,0,0,r,13,[white,p.light,p.hot,p.shade][i],-1.42+i*.08,1.19-i*.08);
    }
    glint(c,radius,0,13,p.light);c.restore();
    if(t>=75){
      const f=step(t,75,90);
      line(c,62,18,62+217*f,18-190*f,15,p.hot);
      line(c,62,18,62+217*f,18-190*f,6,p.light);
      line(c,62,18,62+217*f,18-190*f,2,white);
    }
  }
  function scope(c,p,t){
    const lock=1-ease(step(t,46,74));
    c.save();c.translate(248,-48);c.rotate(lock*1.3);
    const r=43+lock*50;
    arc(c,0,0,r+5,4,ink);arc(c,0,0,r+5,2,p.hot);
    for(let i=0;i<4;i++){
      c.rotate(PI/2);box(c,-2,r-9,4,23,white);
      arc(c,0,0,r,2,white,.21,1.35);
    }
    c.restore();
    for(let i=0;i<2;i++){
      const start=i?74:58,age=t-start;
      if(age<0||age>23)continue;
      const x=56+min(1.45,age/14)*192;
      const y=-46+(i?1:-1)*15*sin(age*PI/14);
      line(c,53,-46,x,y,11,p.hot);line(c,53,-46,x,y,2,white);
      box(c,x-13,y-5,25,10,p.light);box(c,x-7,y-3,22,6,white);
      glint(c,x+13,y,6,white);
      if(age<6)glint(c,56,-47,19-2*age,p.light);
      if(!i&&age>=13)glint(c,248,-46,24-(age-13)*2,p.light);
    }
  }
  function voltage(c,p,t){
    const end=step(t,52,87)*248;
    for(let branch=0;branch<3;branch++){
      let x=-71,y=-42+branch*18;
      for(let i=0;i<11;i++){
        const nx=mix(-71,end,(i+1)/11);
        const ny=-42+sin((i*69+floor(t/4)*34+branch*42)*.12)*(i===10?0:34);
        line(c,x,y,nx,ny,8,p.hot);
        line(c,x,y,nx,ny,branch===0?3:2,branch===1?p.light:white);
        x=nx;y=ny;
      }
    }
    glint(c,end,-42,16,p.light);
  }
  function ice(c,p,t){
    for(let i=0;i<7;i++){
      const u=ease(step(t,54+5*i,63+5*i));
      const x=26+34*i,y=-(72+13*i)*u,peak=x+24;
      poly(c,p.shade,x-24,0,x-3,y*.63,peak,y,x+25,y*.41,x+20,0);
      poly(c,p.hot,x-17,0,x,y*.58,peak,y,x+5,y*.27,x+8,0);
      poly(c,p.light,x-17,0,x,y*.58,peak,y,x+9,y*.54);
      poly(c,white,x,y*.58,peak,y,x+3,y*.52);
      if(y<-20)glint(c,peak,y,4+i%4,white);
    }
  }
  function yoYo(c,p,t){
    const u=step(t,52,88),x=54+194*u,y=-44-53*sin(3*PI*u),r=15+23*u;
    line(c,21,-40,x,y,7,p.shade);
    line(c,21,-40,x,y,2,p.light);
    for(let i=0;i<2;i++){
      c.save();c.translate(x,y);c.rotate(t*.14+i*1.48);c.scale(1,.38);
      arc(c,0,0,r*1.85,4,white);c.restore();
    }
    for(const [m,col] of [[1,p.shade],[.85,p.light],[.72,p.hot],[.56,ink],[.35,p.hot],[.16,white]]){
      arc(c,x,y,r*m/2,r*m,col);
    }
    for(let i=0;i<4;i++){
      const a=t*.3+i*PI/2;
      arc(c,x,y,r*.54,3,white,a,a+.53);
    }
  }
  function chord(c,p,t){
    const u=step(t,51,88),x=28+225*u;
    poly(c,p.hot+'8c',13,-34,x,-48-94*u,x,-48+94*u);
    for(let j=0;j<4;j++){
      const r=x-47*j;
      if(r<=26)continue;
      c.save();c.translate(r-28,-45);c.scale(1,1+u*1.79);
      arc(c,0,0,28,7,p.hot,-1.34,1.34);
      arc(c,0,0,32,3,p.light,-1.34,1.34);
      arc(c,0,0,34,1,white,-1.34,1.34);
      c.restore();
    }
    for(let i=0;i<13;i++){
      const a=i*13+t,xx=(i*47+t*4)%233;
      if(xx>=x)continue;
      const y=-50+sin(a*.14)*(12+xx*.36);
      box(c,xx,y,11,7,p.light);box(c,xx+7,y-16,4,18,white);box(c,xx+9,y-16,8,4,white);
    }
  }
  const attackFX={artio:scythe,agent:scope,kipina:voltage,karhu:ice,roni:yoYo,toni:chord};
  function impact(c,p,t){
    const d=t-88,fade=1-step(d,7,30);
    c.save();c.translate(248,-48);c.globalAlpha*=fade;
    const gain=ease(step(d,0,7));
    for(let i=0;i<36;i++){
      const a=(i*.61803%1)*tau,x=cos(a),y=sin(a);
      const offset=step(d,3,35)*(77+i*37%120),r=36+gain*(50+(i*17)%90)+offset;
      poly(c,[p.hot,p.light,white][i%3],x*offset,y*offset,x*r+y*4,y*r-x*4,x*r-y*3,y*r+x*3);
      box(c,x*(r+3),y*(r+3),5,5,i%2?p.light:white);
    }
    for(let i=0;i<3;i++){
      const r=max(0,(d-i*3)*6);
      if(r>0)arc(c,0,0,r,max(1,8-i*3),[p.hot,p.light,white][i]);
    }
    c.restore();
  }
  function actionShot(c,hero,target,p,t,w,h,tall,still){
    const s=min(w/(tall?404:451),h/211);
    const base=round(tall?h*.125:h*.224);
    const hit=step(t,88,97),away=step(t,96,115);
    const scale=s*(still?1:1+.16*(1-hit)*step(t,85,89)+.075*step(t,44,86));
    const exitX=min(326,124+(w/2-16)/scale),exitY=max(tall?-222:-148,-(base+h*.36)/scale);
    city(c,base,p,still?0:t,w,h);
    panelEdges(c,w,h,p);
    c.save();c.translate(-124*scale,base);c.scale(scale,scale);
    aura(c,0,-42,92,p.hot);
    if(t<88)aura(c,248,-40,68,p.light);
    else if(!still)impact(c,p,t);
    if(t<94)attackFX[hero.kind](c,p,t);
    if(t<115){
      const hurt=t>=88,x=mix(248,exitX,away),y=away*exitY;
      if(away&&!still){
        line(c,248,-46,x,y,16,p.hot);
        line(c,248,-46,x,y,7,white);
        glint(c,x,y,10,p.light);
      }
      actor(c,target,hurt?'hurt':'idle',hurt?t-88:t,x,y,1-.94*away,-1,t);
    }
    const rush=ease(step(t,51,85)),kick=hero.kind==='kipina';
    const dx=kick?rush*154:hero.kind==='artio'?32*rush:0;
    let f={artio:step(t,53,67)*10,agent:t<74?(t-53)/2:(t-74)/2+9,
      kipina:rush*7,karhu:step(t,43,58)*14,roni:step(t,47,63)*8,toni:step(t,46,65)*16}[hero.kind];
    if(kick&&t<88&&!still){
      for(let i=1;i<=3;i++)actor(c,hero,'flash',9,dx-i*43,0,1,1,t,.57-i*.14);
    }
    const pose=t>98?'victory':kick&&t<76?'flash':p.pose;
    if(t>98)f=t-86;
    actor(c,hero,pose,max(0,f),dx,0,1,1,t);
    if(t>=88&&t<98)glint(c,248,-48,42*(1-hit),p.light);
    if(t>=112)glint(c,exitX,exitY,14*step(t,112,117)*(1-step(t,117,124)),white);
    c.restore();
  }

  function lettering(c,word,x,y,size,limit,col,shadow){
    c.save();c.translate(x,y);c.font=size+'px Torque';
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    c.scale(min(1,limit/max(1,c.measureText(word).width)),1);
    c.lineWidth=.11*size;c.strokeStyle=ink;c.strokeText(word,0,size*.06);
    c.strokeText(word,0,0);
    c.fillStyle=shadow;c.fillText(word,0,size*.065);
    c.fillStyle=col;c.fillText(word,0,0);c.restore();
  }
  function banner(c,hero,target,p,w,h,t,tall,lang){
    const name=View.names[hero.kind],title=p.title[lang==='fi'?1:0].split('|');
    const who=(hero.label||'P'+(hero.id+1))+'   /   '+name;
    if(t<44){
      const x=tall?0:w*.196,y=tall?h*.182:0;
      const size=tall?min(w*.251,h*.192):min(w*.158,h*.32);
      const width=w*(tall?.84:.485);
      c.save();c.translate(x+w*.33*(1-ease(step(t,5,15))),y);c.rotate(-.07);
      c.translate(0,size*.055);
      poly(c,ink,-width*.48,-size*.93,width*.46,-size*1.12,width*.40,-size*.73,-width*.51,-size*.67);
      c.font=size*.24+'px Torque';c.textAlign='center';c.textBaseline='middle';c.fillStyle=p.light;
      c.fillText(who,-width*.035,-size*.895,width*.79);
      lettering(c,title[0],0,-size*.302,size*.84,width,white,p.hot);
      lettering(c,title[1],0,size*.445,size*1.08,width,p.light,p.hot);
      c.restore();
    }else{
      const launch=t>=95;
      const text=launch?(target.label||'P'+(target.id+1))+'   K.O.!':title.join(' ').replace('- ','');
      const sz=tall?min(37,w*.122):min(34,h*.138);
      const y=tall?-.25*h:-.31*h;
      lettering(c,text,0,y,sz*(launch?1.27:1),w*.8,launch?p.light:white,p.hot);
    }
  }
  let screen;
  function cinema(c,game,W,H,lang,still,safe={}){
    const {hero,target,frame}=game.cinema,p=attacks[hero.kind];
    const {left=0,right=0,top=0,bottom=0}=safe;
    const aw=W-left-right,ah=H-top-bottom;
    if(!p||aw<1||ah<1)return;
    const tall=aw<ah*1.18;
    const unit=tall?min(aw/266,ah/372):min(aw/418,ah/216);
    const w=aw/unit,h=ah/unit;
    const t=still?(frame<44?28:frame<88?77:106):frame;
    const width=Math.ceil(W/unit),height=Math.ceil(H/unit);
    // Keep silhouettes and trails on a common pixel grid. Only lettering is
    // composited at screen resolution, matching the game's menus and HUD.
    screen||=document.createElement('canvas');
    if(screen.width!==width||screen.height!==height){screen.width=width;screen.height=height}
    const pixels=screen.getContext('2d',{alpha:false});
    pixels.setTransform(1,0,0,1,round(left/unit+w/2),round(top/unit+h/2));
    backdrop(pixels,w,h,p,t,t<44);
    if(t<44){
      panelEdges(pixels,w,h,p);
      intro(pixels,hero,p,w,h,t,tall);
    }
    else actionShot(pixels,hero,target,p,t,w,h,tall,still);
    c.save();c.imageSmoothingEnabled=false;
    const fade=min(step(frame,0,7),1-step(frame,117,126));
    if(still)c.globalAlpha*=fade;
    else if(fade<1){
      // Two offset shutters expose a diagonal band before the full frame.
      c.beginPath();c.moveTo(0,H*(.58-fade*.6));c.lineTo(W,H*(.42-fade*.6));
      c.lineTo(W,H*(.42+fade*.6));c.lineTo(0,H*(.58+fade*.6));c.closePath();c.clip();
    }
    c.drawImage(screen,0,0,W,H);
    c.translate(left+aw/2,top+ah/2);c.scale(unit,unit);
    banner(c,hero,target,p,w,h,t,tall,lang);
    if(!still&&t>=40&&t<=48){
      const x=mix(-w,w,step(t,40,48)),span=w*.53;
      poly(c,ink,x-span,-h,x+span,-h,x+span-w*.4,h,x-span-w*.4,h);
      line(c,x+span,-h,x+span-w*.4,h,5,p.light);
    }
    c.restore();
  }
  globalThis.PowerArt={icon,color,drop,wear,cinema};
})();
