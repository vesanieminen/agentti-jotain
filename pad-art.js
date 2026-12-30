/* VÄISTÄ! controller tester. Standard Gamepad API button numbers.
   All contours and lettering share a native 252 × 120 pixel grid. */
(() => {
  'use strict';
  const W=252,H=120,ink='#060920',deep='#101432',navy='#242c50',
    slate='#485379',edge='#7a8ab0',mist='#b2c5e0',ice='#d6e5f3',
    paper='#fff6df',white='#fffff6';
  const {min,max,round}=Math;
  const box=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  // Reuse pixel contours so moving the sticks doesn't rebuild each ring.
  const discs=[];
  function disc(c,x,y,r,col){
    let shape=discs[r];
    if(!shape){
      shape=discs[r]=new Path2D();
      for(let i=-r;i<=r;i++){
        const n=Math.floor(Math.sqrt((r+.5)**2-i*i));
        shape.rect(-n,i,n*2+1,1);
      }
    }
    c.fillStyle=col;
    c.translate(x,y);c.fill(shape);c.translate(-x,-y);
  }
  function bezel(c,x,y,w,h,r,col){
    c.fillStyle=col;
    c.fillRect(x,y+r,w,h-2*r);
    for(let i=0;i<r;i++){
      const k=r-i;
      c.fillRect(x+k,y+i,w-k*2,1);
      c.fillRect(x+k,y+h-i-1,w-k*2,1);
    }
  }
  // 7×9 glyphs for the four face buttons, 5×7 for paired labels.
  const glyphs={
    A:[28,62,99,99,127,127,99,99,99], B:[126,127,99,99,126,99,99,127,126],
    X:[99,99,54,62,28,62,54,99,99], Y:[99,99,99,54,62,28,28,28,28],
    L:[24,24,24,24,24,24,31], R:[30,27,27,30,28,30,27],
    T:[31,31,4,4,4,4,4], b:[30,27,27,30,27,27,30], 3:[30,3,3,14,3,3,30]
  };
  function label(c,str,x,y,col){
    const w=str.length===1?7:5;
    x-=Math.floor((str.length*(w+1)-1)/2);
    for(const ch of str){
      glyphs[ch].forEach((bits,j)=>{
        for(let i=0;i<w;i++)if(bits&(1<<(w-i-1)))box(c,x+i,y+j-(w+1)/2,1,1,col);
      });
      x+=6;
    }
  }

  // Draw one side from the outside edge in. Stepped corners keep the curved
  // grips crisp when a phone scales the whole drawing by a fractional amount.
  function half(c,accent){
    function rows(data,col){
      for(const [x,y,end,h] of data)box(c,x,y,end-x,h,col);
    }
    function contour(x,y,col){
      c.save();c.translate(x,y);
      rows([[34,23,71,1],[30,24,77,2],[26,26,126,2],[22,28,126,3],
        [19,31,126,3],[16,34,126,4],[14,38,126,5],[12,43,126,6],
        [10,49,126,8],[8,57,126,9],[6,66,126,10],[4,76,126,11],
        [3,87,126,7],[3,94,58,4],[4,98,54,4],[5,102,51,3],
        [7,105,47,3],[10,108,44,2],[14,110,40,2],[19,112,35,1]],col);
      c.restore();
    }
    c.save();c.beginPath();c.rect(0,0,W/2,H);c.clip();
    // Shell depth, cool reflected light under the two handles, ivory fascia.
    contour(-3,6,ink);contour(-3,3,ink);contour(-2,0,ink);contour(0,-2,ink);
    box(c,110,24,16,76,ink);
    contour(0,4,slate);contour(1,2,edge);contour(1,0,ice);
    contour(2,-1,white);
    rows([[39,27,126,63],[29,29,44,62],[24,32,31,64],[20,37,29,64],
      [18,43,26,62],[16,50,21,56],[14,58,22,44],[12,67,22,31],
      [10,78,16,19],[15,95,42,8],[20,103,37,3],[33,90,54,4],
      [33,94,50,3],[33,97,46,3]],paper);
    // Moulded grips with a pair of small team-coloured inlays.
    rows([[10,81,15,12],[12,92,19,6],[15,98,24,4],[21,102,39,4],
      [32,99,44,4],[38,95,48,4],[44,91,52,4],[51,88,58,3]],mist);
    rows([[12,89,16,4],[16,92,20,4],[20,95,24,4],[24,98,28,4],
      [20,85,24,4],[24,88,28,4],[28,91,32,4],[32,94,36,4]],accent);
    // Recessed bridge linking the two stick wells.
    rows([[81,31,126,2],[76,33,126,3],[73,36,126,3],[70,39,126,4],
      [67,43,126,44],[72,87,126,4],[78,91,126,3],[88,94,126,2]],mist);
    rows([[82,33,126,2],[78,35,126,2],[75,37,126,3],[72,40,126,3],
      [69,43,126,43],[76,86,126,4],[82,90,126,3]],ink);
    rows([[82,35,126,3],[79,38,126,3],[76,41,126,3],[73,44,126,4],
      [71,48,126,37],[82,85,126,5]],navy);
    rows([[83,36,126,2],[80,38,85,2],[78,40,82,2],[76,42,79,2]],slate);
    box(c,104,27,22,3,slate);box(c,106,26,20,3,navy);
    box(c,109,27,17,2,accent);
    for(let i=0;i<3;i++){
      box(c,114+i*5,79,2,6,slate);
      box(c,114+i*5,78,2,6,deep);
    }
    c.restore();
  }

  function shoulder(c,x,left,b,accent){
    const t=b[left?6:7],down=b[left?4:5]>=.5;
    bezel(c,x-20,0,41,20,5,ink);
    bezel(c,x-18,2,37,16,4,edge);
    bezel(c,x-17,3,35,14,3,navy);
    bezel(c,x-15,4,31,11,2,deep);
    label(c,left?'LT':'RT',x,9,white);
    if(t>0){
      const amount=max(1,round(35*t));
      c.save();c.beginPath();c.rect(x-17,3,amount,12);c.clip();
      bezel(c,x-17,3,35,14,3,accent);
      box(c,x-14,3,29,2,white);
      label(c,left?'LT':'RT',x,9,ink);
      c.restore();
    }
    bezel(c,x-27,14,55,14,4,ink);
    bezel(c,x-25,16,51,10,3,down?white:edge);
    bezel(c,x-24,17,49,9,2,down?accent:navy);
    label(c,left?'Lb':'Rb',x,21,down?ink:white);
  }

  function dpad(c,x,y,b,accent){
    c.save();c.translate(x,y);
    disc(c,0,1,28,white);disc(c,0,0,28,mist);disc(c,0,-1,26,edge);disc(c,0,0,25,ice);
    bezel(c,-9,-22,19,45,2,ink);bezel(c,-22,-9,45,19,2,ink);
    box(c,-10,-10,21,21,ink);
    box(c,-7,-7,15,15,navy);
    for(const i of [12,15,13,14]){
      const down=b[i]>=.5;
      if(down)bezel(c,-9,-22,19,18,2,white);
      bezel(c,-7,-20,15,17,1,down?accent:slate);
      box(c,-6,-18,13,15,down?accent:navy);
      box(c,-6,-4,13,3,down?accent:navy);
      for(let k=0;k<5;k++)box(c,-k,-16+k,2*k+1,1,down?ink:ice);
      c.rotate(Math.PI/2);
    }
    disc(c,0,0,6,deep);disc(c,0,1,5,navy);disc(c,0,0,3,slate);
    c.restore();
  }

  function face(c,x,y,b){
    disc(c,x,y+1,30,white);disc(c,x,y,30,edge);disc(c,x,y,29,ink);
    disc(c,x,y,27,navy);disc(c,x,y+1,26,deep);
    const buttons=[
      [0,17,'A','#61f596'],[17,0,'B','#ff5979'],[-17,0,'X','#4ebeff'],[0,-17,'Y','#ffcf4c']
    ];
    buttons.forEach(([dx,dy,ch,hue],i)=>{
      const u=x+dx,v=y+dy,down=b[i]>=.5;
      disc(c,u,v+1,11,down?white:ink);
      disc(c,u,v,10,hue);
      disc(c,u,v,9,down?hue:navy);
      disc(c,u,v-1,8,down?white:deep);
      if(!down)box(c,u-3,v-8,6,1,slate);
      label(c,ch,u,v,down?ink:hue);
    });
  }

  function stick(c,x,y,left,b,a,accent){
    const down=b[left?10:11]>=.5;
    const dx=a[left?0:2],dy=a[left?1:3],d=Math.hypot(dx,dy);
    const r=9/max(1,d);
    const u=x+round(r*dx),v=y+round(r*dy);
    disc(c,x,y+2,22,ink);disc(c,x,y,22,ice);
    disc(c,x,y,21,down?white:d>.1?accent:slate);disc(c,x,y,19,ink);
    disc(c,x,y,16,deep);disc(c,x,y,9,navy);
    disc(c,u,v+2,13,ink);
    disc(c,u,v,13,down?white:edge);disc(c,u,v,12,down?accent:slate);
    disc(c,u,v,10,down?accent:navy);
    disc(c,u,v,9,down?accent:deep);
    label(c,left?'L3':'R3',u,v,down?ink:mist);
  }

  function centre(c,b,accent){
    const face=i=>b[i]>=.5?ink:paper;
    for(const i of [8,9]){
      const x=i===8?97:155,down=b[i]>=.5;
      bezel(c,x-12,42,25,15,5,down?white:ink);
      bezel(c,x-10,44,21,11,3,down?accent:slate);
      if(i===8){
        box(c,x-5,46,8,6,face(i));box(c,x-4,47,6,4,slate);
        box(c,x-2,48,8,6,face(i));
      }else for(let j=0;j<3;j++)box(c,x-5,46+j*3,11,1,face(i));
    }
    const home=b[16]>=.5;
    disc(c,126,50,12,home?white:ink);disc(c,126,50,10,home?accent:slate);
    disc(c,126,50,9,home?accent:deep);
    // Bolt mark.
    for(let j=0;j<7;j++){
      box(c,127-j,43+j,5,1,face(16));box(c,127-j,50+j,5,1,face(16));
    }
    box(c,121,49,11,2,face(16));
    for(let i=0;i<3;i++)box(c,119+i*6,68,3,3,accent);
  }

  function draw(canvas,buttons=[],axes=[],accent='#ff8214'){
    const b=Array.from({length:17},(_,i)=>min(1,max(0,buttons[i]||0)));
    const a=Array.from({length:4},(_,i)=>min(1,max(-1,axes[i]||0)));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const c=canvas.getContext('2d');
    c.clearRect(0,0,W,H);
    half(c,accent);
    c.save();c.translate(W,0);c.scale(-1,1);half(c,accent);c.restore();
    shoulder(c,49,true,b,accent);shoulder(c,203,false,b,accent);
    dpad(c,47,61,b,accent);face(c,205,61,b);
    centre(c,b,accent);
    stick(c,91,83,true,b,a,accent);stick(c,161,83,false,b,a,accent);
  }
  globalThis.PadArt={draw};
})();
