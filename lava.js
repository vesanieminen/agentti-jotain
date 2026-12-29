/* Overtime. Keep the surface anchored to world coordinates, even while the
   camera pans and zooms. The collision line runs through the bright foam. */
(() => {
  'use strict';
  const {sin, cos, floor, round, max, min, abs, PI} = Math;
  const W=512, H=152, pixel=2.5, width=W*pixel, margin=52;
  const pool = document.createElement('canvas');
  pool.width=W; pool.height=H;
  const ctx=pool.getContext('2d');
  const haze=ctx.createLinearGradient(0,margin-42,0,margin+2);
  haze.addColorStop(0,'#f3290e00');
  haze.addColorStop(.62,'#fe431838');
  haze.addColorStop(1,'#ff6508d8');
  const frame=ctx.createImageData(W,H);
  const molten=new Uint32Array(frame.data.buffer);
  const palette=['170d24','2a0a23','480921','65091d','840d1d','a41118',
    'c7170d','e52208','ff4007','ff6306','ff8c09','ffbd12','ffe448','fff89c','fffed8'];
  const colors=new Uint32Array(new Uint8Array(palette.flatMap(hex=>
    [parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4),16),255])).buffer);
  const surface=new Int16Array(W);
  let field, lastFrame=-1;

  // Layer seamless noise at four sizes. Two sliding samples of this field
  // make the glowing channels between crusts open and close independently.
  function turbulence(){
    const a=new Float32Array(W*128);
    let seed=719;
    const random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296-.5;
    };
    for(const n of [16,8,4,2]){
      const weight=n===16?4:n===8?2.8:n===4?1.6:.8;
      const cols=W/n, rows=128/n;
      const lattice=Float32Array.from({length:cols*rows},random);
      for(let y=0;y<128;y++){
        const i=floor(y/n)*cols, j=(i+cols)%lattice.length, fy=y%n/n;
        for(let x=0;x<W;x++){
          const l=floor(x/n), r=(l+1)%cols, fx=x%n/n;
          const top=lattice[i+l]*(1-fx)+lattice[i+r]*fx;
          const bottom=lattice[j+l]*(1-fx)+lattice[j+r]*fx;
          a[y*W+x]+=(top*(1-fy)+bottom*fy)*weight;
        }
      }
    }
    return a;
  }

  function paint(t,still){
    const id=still?-2:t;
    if(lastFrame===id)return;
    lastFrame=id;
    if(!field)field=turbulence();
    for(let x=0;x<W;x++){
      const a=x*2*PI/W;
      const crest=round(1.28*sin(a*8+t*.18)+.8*sin(a*17-t*.21)+.53*cos(a*41+t*.39));
      surface[x]=margin+crest;
    }
    const drift=floor(t/2);
    for(let y=margin-3;y<H;y++){
      const fade=min(1,(H-y-1)*.025);
      const u=((y+drift)&127)*W, v=((y+44)&127)*W;
      for(let x=0;x<W;x++){
        const i=y*W+x, depth=y-surface[x];
        if(depth<0){molten[i]=0;continue}
        const a=field[u+((x+t)&(W-1))], b=field[v+((x-drift)&(W-1))];
        const heat=a+.8*b;
        const vein=max(0,1-1.6*abs(a-.7*b))*2.4;
        const k=depth<2?14:12.9-depth*.56+heat;
        const strength=max(k,7.8-depth*.086+heat+vein)*fade;
        molten[i]=colors[min(14,max(0,floor(strength)))];
      }
    }
    ctx.putImageData(frame,0,0);
    ctx.globalCompositeOperation='destination-over';
    ctx.fillStyle=haze;
    ctx.fillRect(0,0,W,margin+4);
    ctx.globalCompositeOperation='source-over';
    if(!still)spray(ctx,t);
  }

  const spark=document.createElement('canvas');
  spark.width=spark.height=48;
  const s=spark.getContext('2d');
  const glow=s.createRadialGradient(24,24,0,24,24,24);
  glow.addColorStop(0,'#ffb634c0');glow.addColorStop(.31,'#ff3e1257');glow.addColorStop(1,'#ff301000');
  s.fillStyle=glow;s.fillRect(0,0,48,48);

  function geyser(c,x,y,age){
    if(age>23)return;
    const radius=round(2+min(age,11)*.39);
    c.globalCompositeOperation='lighter';
    c.drawImage(spark,x-21,y-20,42,36);
    c.globalCompositeOperation='source-over';
    if(age<12){
      // A bubble inflates, splits and bursts into ballistic globs.
      const rise=round(min(1,age/9)*radius);
      for(let a=-rise;a<0;a++){
        const w=round(Math.sqrt(radius*radius-a*a));
        c.fillStyle='#ff7221';
        c.fillRect(x-w,y+a,w*2+1,1);
        c.fillStyle=a<-2?'#ff9b0a':'#ffe848';
        c.fillRect(x-w+1,y+a,max(1,w*2-1),1);
        c.fillStyle='#fff9aa';c.fillRect(x-w,y+a,2,1);
        if(a<-2) c.fillRect(x-w+2,y+a,max(1,w-2),1);
      }
    }
    if(age>10){
      const t=age-11;
      // A curling jet follows the escaping gas.
      const height=round(max(0,(6-t)*2.1));
      for(let k=1;k<height;k++){
        const w=round((height-k)*.32);
        const shift=round(.18*k*sin(k*.38+t+x));
        c.fillStyle='#ff7221';c.fillRect(x+shift-w-1,y-k,w*2+3,1);
        c.fillStyle=k<height*.72?'#fffbd1':'#ffce17';
        c.fillRect(x+shift-w,y-k,w*2+1,1);
      }
      for(let j=-2;j<=2;j++){
        const dt=t+cos(j*2+x);
        if(dt<0)continue;
        const px=x+round(j*(1.4+dt*.49));
        const py=y+round((.25*dt-3.3+abs(j)*.47+.4*cos(x+j*5))*dt-5);
        const size=age<20&&abs(j)<2?2:1;
        if(py>=y)continue;
        c.fillStyle='#ff6610';c.fillRect(px-1,py-1,size+2,size+1);
        c.fillStyle='#fff78b';c.fillRect(px,py,size,size);
      }
    }
  }

  function spray(c,t){
    for(let i=0;i<14;i++){
      const x=round(13+(i+.5)*(W-26)/14+sin(i*17)*8);
      geyser(c,x,surface[x],(t+i*59)%(101+i%5));
      for(let j=0;j<4;j++){
        const life=(t*(.024+j*.004)+cos(i*13+j*3)+2)%1;
        const dx=x+round(13*cos(i+j)+4*sin(life*7+i));
        const dy=margin-round(life*(27+21*sin(i*7+j)));
        const size=life>.78?1:2;
        c.globalAlpha=min(1,(1-life)*3);
        c.drawImage(spark,dx-6,dy-6,13,13);
        c.fillStyle=life>.6?'#ff8b18':'#fff65d';
        c.fillRect(dx,dy,1,size);
      }
      c.globalAlpha=1;
    }
  }

  // Only the endless climb has fountains. Cache their animation in small
  // pixel sprites and anchor each burst to a vent, independent of the camera.
  const jets=[];
  function fountain(frame){
    if(jets[frame])return jets[frame];
    const sprite=document.createElement('canvas');
    sprite.width=96;sprite.height=64;
    const c=sprite.getContext('2d');
    c.translate(48,57);
    const age=frame*2;
    const colours=['#ff4516','#ffab09','#fff694','#fffef2'];
    function streak(x,y,w,h,colour){
      c.fillStyle=colour;c.fillRect(round(x-w/2),round(y-h/2),w,h);
    }
    function arc(start,origin,reach,rise,life,size){
      const f=(age-start)/life;
      if(f<0||f>1.15)return;
      const x=origin+reach*f, y=4*rise*f*(f-1);
      const radius=size*2.7;
      if(f<=1)c.drawImage(spark,x-radius,y-radius,2*radius,2*radius);
      // A continuous tongue stretches, then tears into individual drips.
      const trail=.09+.24*max(0,1-f*2.7)+.035*f;
      for(let layer=0;layer<3;layer++){
        for(let i=0;i<32;i++){
          const d=i/32, p=f-trail*d;
          if(p<0||p>1)continue;
          if(f>.32&&d>.48&&d<.67)continue;
          const w=round(size*(1-d*.84)*(1-p*.43))-layer*2;
          if(w<=0)continue;
          const px=origin+reach*p+sin(p*20+origin)*d;
          const py=4*rise*p*(p-1);
          streak(px,py,w,w+1,colours[layer]);
        }
      }
      if(f<.98&&size>=4)streak(x,y,1,2,colours[3]);
    }
    // A curling inner flame keeps the origin of each spray visible.
    const plume=sin(PI*min(1,max(0,(age-5)/27)))**2;
    const height=round(24*plume);
    if(height){
      c.drawImage(spark,-25,-33,50,48);
      for(let k=0;k<height;k++){
        const f=k/height;
        const x=sin(k*.31-age*.31)*f*4-f*f*4;
        const w=round(14*(1-f)**2*plume)+1;
        streak(x,-k,w+2,1,colours[0]);
        streak(x,-k,w,1,colours[1]);
        if(w>2)streak(x,-k,w-2,1,colours[2]);
        if(w>5)streak(x,-k,w-5,1,colours[3]);
      }
    }
    // A burst throws a fan of droplets, then smaller splashes on their return.
    arc(2, 1, 23,43,43,6);
    arc(0,-1,-31,22,32,4);
    arc(5,-2, -8,33,37,5);
    arc(7, 2, 36,15,28,3);
    arc(8, 0,  8,19,23,4);
    for(let i=0;i<18;i++){
      const drift=sin(i*16.1), life=20+i*1.52;
      const f=(age-i%9)/life;
      if(f<=0||f>=1)continue;
      const x=(6+drift*36)*f,y=4*(8+i*2.7)*f*(f-1);
      streak(x,y,1+i%2,1+round(abs(1-f*2)*2),colours[i%4]);
    }
    for(const [x,t] of [[-32,32],[24,45],[-10,42]]){
      const p=(age-t)/14;
      if(p<0||p>1)continue;
      c.globalAlpha=1-p;
      c.drawImage(spark,x-17,-14,34,25);
      for(let i=-2;i<=2;i++){
        const h=4*p*(1-p)*(8-abs(i)*2);
        streak(x+i*p*6,-h,2,3,colours[1+abs(i)]);
      }
    }
    return jets[frame]=sprite;
  }

  function climb(c,left,right,tick,heat){
    const spacing=194;
    for(let i=floor(left/spacing)-1;i<right/spacing+1;i++){
      // Every vent has its own cadence. Hotter runs add a smaller second
      // eruption between volleys, while the first is still raining down.
      const period=103+round(14*sin(23*i)), start=tick+round(1900+559*cos(13*i));
      for(let j=0;j<2;j++){
        const t=start+floor(j*period/2), age=t%period;
        if(age>=60||(j&&heat<.28))continue;
        const phase=81*i+52*j+floor(t/period)*5;
        const x=i*spacing+44+88*j+51*sin(phase);
        const size=(j ? .72 : 1)*(1.65+heat*.95+.3*cos(phase));
        c.save();c.translate(round(x),4);
        c.scale(sin(phase*3)>0?-size:size,size);
        c.globalAlpha=j?min(.9,(heat-.28)*1.5):1;
        c.drawImage(fountain(floor(age/2)),-48,-57);
        c.restore();
      }
      // Airborne flecks are much smaller than a hit spark. Their paths
      // lengthen as the pool heats, carrying more embers above the platforms.
      for(let j=0;j<9;j++){
        const seed=i*163+j*19;
        const p=(tick/(117+round(41*sin(seed)))+1+cos(seed*12))%1;
        const dx=round((i+.5)*spacing+85*sin(seed*3)+23*sin(p*9+seed));
        const dy=-round(p*(235+175*heat+84*cos(seed)));
        const tall=j%3===0;
        c.globalAlpha=min(1,(1-p)*3)*(.57+.36*heat);
        c.drawImage(spark,dx-13,dy-13,29,29);
        c.fillStyle=tall?'#ff7719':'#ffb217';
        c.fillRect(dx,dy,3,tall?6:3);
        if(tall){
          c.fillStyle='#fffdbe';
          c.fillRect(dx+1,dy,2,3);
        }
      }
      c.globalAlpha=1;
    }
  }

  // Refresh only the small repeating texture at 20 Hz. The camera and the
  // rising surface move at full game speed without any per-frame simulation.
  function draw(c,y,left,right,bottom,tick,still,heat){
    const climbing=Number.isFinite(heat)&&!still;
    if(!Number.isFinite(y)||y>bottom+(climbing?510:margin*pixel))return;
    paint(still?0:floor(tick/3),still);
    c.save();
    c.translate(0,y);
    c.imageSmoothingEnabled=false;
    const depth=(H-margin)*pixel;
    if(bottom-y>depth-2){
      c.fillStyle='#170d24';
      c.fillRect(left,depth-2,right-left,bottom-y-depth+4);
    }
    for(let x=floor(left/width)*width;x<right;x+=width)
      c.drawImage(pool,x,-margin*pixel,width,H*pixel);
    if(climbing)climb(c,left,right,tick,heat);
    c.restore();
  }

  // Prewarm the noise field outside combat when the browser has idle time.
  globalThis.requestIdleCallback?.(()=>{ if(!field)paint(0,true); });
  globalThis.Lava={draw};
})();
