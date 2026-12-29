/* Painted in world pixels. Stamp each deck once, then animate just the small
   lights, pennants, and direction board over that image. No gameplay RNG. */
(() => {
  'use strict';
  const {round, floor, ceil, max, min, abs, sin, cos, PI} = Math;
  const ink='#100e24', gold='#ffbd48', snow='#dcffff';
  const stages=new WeakMap(), lights=new Map();
  function surface(width,height) {
    const canvas=document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    return canvas.getContext('2d');
  }
  function halo(color) {
    if(!lights.has(color)){
      const c=surface(64,64), g=c.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,color+'c0');g.addColorStop(.3,color+'54');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.fillRect(0,0,64,64);
      lights.set(color,c.canvas);
    }
    return lights.get(color);
  }

  // Paint through a native-width pixel buffer. This avoids thousands of
  // canvas state changes on first entering an arena, especially on phones.
  const colors=new Map(), bytes=new Uint8ClampedArray(4), word=new Uint32Array(bytes.buffer);
  function paint(stage,d,index,race=false) {
    const main=index===0, w=d.r-d.l, top=race&&!main?20:106;
    const c=surface(w+40,top+(main?198:76));
    const stride=w+40, bitmap=c.createImageData(stride,c.canvas.height);
    const pixels=new Uint32Array(bitmap.data.buffer);
    let offsetX=0,offsetY=0,flip=1;
    const lamps=[],flags=[],ropes=[];
    let seed=(index+1)*12403;
    function rnd(n){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return floor(n*seed/4294967296);
    }
    const pick=arr=>arr[rnd(arr.length)];
    function box(x,y,a,b,color) {
      let pixel=colors.get(color);
      if(pixel===undefined){
        bytes.set([parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16),255]);
        colors.set(color,pixel=word[0]);
      }
      const width=round(a),height=round(b);
      const left=20+offsetX+flip*round(x)-(flip<0?width:0);
      let i=left+(top+offsetY+round(y))*stride;
      for(let j=0;j<height;j++,i+=stride)pixels.fill(pixel,i,i+width);
    }
    function bar(x,y,a,b,fill,high,low) {
      box(x,y,a,b,fill); box(x,y,a,2,high); box(x,y+b-2,a,2,low);
    }
    function beam(x,y,bx,by,n,color) {
      const steps=ceil(max(abs(bx-x),abs(by-y))/2);
      for(let j=0;j<=steps;j++) box(x+(bx-x)*j/steps-n/2,y+(by-y)*j/steps-n/2,n,n,color);
    }
    const lamp=(x,y,r,color,cycle=0)=>lamps.push({x:x+d.l,y:y+d.y,r,img:halo(color),cycle});
    function stud(x,y,color) {
      box(x-2,y-2,5,5,ink); box(x-1,y-2,3,3,color); box(x-1,y-2,2,1,'#fffae7');
    }
    function pennant(x,y,h,type) {
      box(x-3,y-h,6,h,ink); box(x-1,y-h,2,h,'#97525d');
      box(x-1,y-h,1,h,'#ffa847'); box(x-4,y-h-5,8,7,ink);
      box(x-2,y-h-6,4,5,gold);box(x-2,y-h-6,2,2,'#fffada');
      flags.push({x:x+d.l,y:y-h+d.y+3,type});
    }
    // A wide, foreshortened fighting surface. Thin lines of reflected light
    // connect the silhouettes on the runway to the lamps on the front face.
    function floorTiles(colors, highlights,glints) {
      const depth=main?28:10, y=main?-20:-7, flecks=highlights.concat(colors);
      box(-3,y-2,w+6,depth+6,ink);
      box(0,y,w,depth,'#281432');
      for(let j=0;j<depth;j+=5){
        for(let x=0;x<w;){
          const n=min(w-x,19+rnd(47));
          box(x,y+j,n-1,4,pick(colors));
          box(x,y+j,2+rnd(n/2),1,pick(highlights));
          x+=n;
        }
      }
      for(let i=0;i<w/3;i++){
        const x=rnd(w-9);
        box(x,y+rnd(depth),2+rnd(8),1,pick(flecks));
      }
      for(const x of glints)for(let i=0;i<depth;i++){
        box(x+rnd(18)-11,y+i,5+rnd(12),1,pick(highlights));
      }
      box(0,y,w,1,highlights[0]);
    }

    // SUOMENLINNA • sunlit granite cut into blocks, iron cannon on a carriage,
    // a row of stone arches with warm recessed lanterns and ivy at the joints.
    function stone(x,y,width,height,lit) {
      const shades=lit?['#a25554','#80444a','#9a4f49','#bc6b52']:['#442a41','#36233b','#532e40','#45253d'];
      const light=lit?'#fbad68':'#774152';
      const dark=lit?'#633344':'#291a32';
      const a=width-2,b=height-2;
      if(a<3)return;
      box(x,y,a,b,pick(shades));
      box(x,y,2,b-2,light);box(x+1,y,a-2,2,light);box(x+2,y+b-2,a-2,2,dark);
      for(let i=0;i<a/4;i++){
        box(x+rnd(a-3),y+1+rnd(b-2),2+rnd(3),1+rnd(2),pick(shades));
      }
      box(x+rnd(a-2),y,2,2,dark);
    }
    function ivy(x,y,n) {
      const green=['#153531','#1c5641','#2c7150','#659548'];
      for(let j=0;j<n;j++){
        const u=x+rnd(13)-6,v=y+j*4;
        box(u,v,8,6,'#151c2d');box(u+2,v+2,4,6,'#151c2d');
        box(u+1,v,6,4,green[1+rnd(2)]);box(u+3,v+4,3,2,green[0]);
        box(u+2,v,4,2,pick(green));
      }
    }
    function moss(x,y,n) {
      for(let j=0;j<n;j+=2){
        const h=3+rnd(4);
        box(x+j,y,2,h+2,'#142d29');box(x+j,y,2,h,'#396239');
        box(x+j,y-rnd(3),2,3,pick(['#6e9a29','#acb846','#dac454']));
      }
      ivy(x+n/3,y+3,2+rnd(6));
      ivy(x+n*.75,y+2,1+rnd(3));
    }
    function cannon(x,dir) {
      offsetX=round(x);offsetY=-21;flip=dir;
      box(-26,-13,46,16,ink);bar(-24,-11,42,11,'#82363d','#cd6445','#562539');
      for(const x of [-18,13]){
        box(x-7,-9,14,12,ink);box(x-5,-11,10,14,ink);
        box(x-5,-8,10,8,'#683639');box(x-3,-8,6,2,'#ff9558');
        stud(x,-4,'#a04935');
      }
      beam(-15,-20,32,-35,17,ink);beam(-15,-20,32,-35,12,'#363348');
      beam(-15,-23,32,-38,4,'#626179');beam(-13,-25,32,-40,2,'#f2a761');
      beam(-17,-17,32,-32,4,'#231830');
      for(const x of [-14,3,28]){
        const v=-20-round((x+15)*.32);
        beam(x-2,v-8,x+3,v+7,5,ink);beam(x-2,v-7,x+2,v+5,3,'#90534d');
        box(x-4,v-8,4,3,'#ffb85b');
      }
      box(-10,-19,16,10,ink);box(-8,-17,12,7,'#a04d49');stud(-3,-14,gold);
      offsetX=offsetY=0;flip=1;
    }
    function lantern(x,y) {
      box(x-8,y-10,16,19,ink);box(x-11,y-9,22,4,'#241324');
      bar(x-6,y-5,12,11,'#ff7816','#ffe061','#ab320d');
      box(x-3,y-4,6,8,'#fff6b8');box(x-6,y-9,12,1,'#df7435');
      box(x-5,y+7,10,4,ink);lamp(x,y,42,'#ff6812');
    }
    function fortress() {
      if(main){
        const count=round(w/196), span=(w-60)/count;
        // Voids between piers are open to the sea beneath the fortress.
        box(0,8,w,50,ink);
        for(let i=0;i<count;i++){
          const x=30+(i+.5)*span, r=span/2-27;
          for(let a=-ceil(r);a<=r;a+=2){
            const dy=round(64*(1-Math.sqrt(max(0,1-a*a/r/r))));
            box(x+a,45,2,10+dy,'#271732');
            box(x+a,55+dy,2,9,'#171329');
          }
          for(let s=-1;s<=1;s+=2)for(let j=0;j<9;j++){
            const angle=j*PI/18;
            const x1=x+s*cos(angle)*r, y1=113-sin(angle)*64;
            const x2=x+s*cos(angle+PI/18)*r,y2=113-sin(angle+PI/18)*64;
            beam(x1,y1,x2,y2,12,ink);
            beam(x1,y1-2,x2,y2-2,8,j%2?'#492739':'#663544');
            beam(x1,y1-6,x2,y2-6,2,'#c76d4b');
          }
          box(x-8,31,16,27,ink);stone(x-7,33,16,25,true);
        }
        for(let i=0;i<=count;i++){
          const x=30+span*i;
          box(x-31,22,62,121,ink);
          for(let j=0;j<7;j++){
            const y=30+j*16,k=j%2?34:22;
            stone(x-28,y,k,16,false);stone(x-28+k,y,58-k,16,false);
          }
          bar(x-33,103,66,8,'#4e2a41','#9c544e',ink);
          bar(x-31,113,62,7,'#332039','#653248',ink);
          for(let j=0;j<3;j++){
            const l=x-30+20*j,h=10+rnd(26);
            box(l,141,20,h,ink);stone(l+1,141,19,h,false);
            if(j===1||rnd(2))ivy(l+4,139,3+rnd(8));
          }
          box(x-19,32,38,53,ink);stone(x-17,34,36,51,false);
          lantern(x,54);
          ivy(x-27,51,5+rnd(13));ivy(x+25,78,3+rnd(12));
        }
        for(const s of [-1,1]){
          const x=s<0?0:w;
          cannon(x-s*94,s);
          pennant(x-s*23,-17,76,0);
        }
      } else {
        box(0,3,w,18,ink);box(12,21,w-24,8,ink);
        for(let x=12;x<w-12;x+=29)stone(x,16,min(w-12-x,29),13,false);
        for(const x of [19,w-19]){
          box(x-8,20,16,16,ink);stone(x-6,20,14,16,false);
          ivy(x,29,3+rnd(6));
        }
        if(d.y<=-340)pennant(22,-6,57,0);
      }
      floorTiles(['#643543','#834444','#583145','#a65946'],['#ffb365','#e28057','#c56e56'],[33,w-38]);
      const y=main?7:2;
      box(-2,y,w+4,main?26:16,ink);
      if(main)bar(-1,y+17,w+2,7,'#593246','#b86549','#2e1932');
      for(let x=0;x<w;){
        const n=min(w-x,25+rnd(22));
        stone(x,y+1,n,main?17:15,true);
        x+=n;
      }
      box(0,y,w,2,'#fff199');
      for(let x=8;x<w-17;x+=46+rnd(82))moss(x,y+1,min(11+rnd(39),w-x));
      if(!main)lantern(w/2,23);
    }

    // LINNANMÄKI • lacquered steel roller-coaster beams, brass stars, and
    // alternating bulbs that chase each other around the lips of the decks.
    function truss(x1,y1,x2,y2,n) {
      beam(x1,y1,x2,y2,n+4,ink);beam(x1,y1,x2,y2,n,'#482453');
      beam(x1,y1-1,x2,y2-1,round(n*.55),'#792852');
      const shift=abs(y2-y1)>abs(x2-x1)?-n/2:0;
      beam(x1+shift,y1-1,x2+shift,y2-1,2,'#de4475');
    }
    function star(x,y) {
      const rows=[1,3,3,5,5,19,17,13,11,11,11,11,13,13,5];
      box(x-12,y-8,24,16,ink);box(x-9,y-11,18,22,ink);
      for(let j=0;j<rows.length;j++){
        const w=rows[j],top=y+j-8;
        if(j>10) {
          const n=15-j;
          box(x-7,top,n*2,1,'#ff9945');box(x+7-n*2,top,n*2,1,'#f7752d');
        } else {
          box(x-floor(w/2),top,w,1,j<6?'#fff16c':gold);
          box(x-floor(w/2),top,ceil(w/2),1,j<7?'#fffed9':'#ffce57');
        }
      }
      lamp(x,y,24,'#ff912a');
    }
    function fairground(){
      const number=round(w/169);
      if(main){
        for(let i=0;i<number;i++){
          const a=20+i*(w-40)/number,b=20+(i+1)*(w-40)/number,mid=(a+b)/2;
          for(let j=0;j<8;j++)beam(a+j*19,28,mid,94,4,'#291433');
          truss(a,27,b,118,10);truss(b,27,a,118,10);
          truss(a,27,a,135,13);truss(b,27,b,135,13);
          box(mid-7,65,14,14,ink);box(mid-6,66,12,10,'#602752');stud(mid,71,'#e45672');
          truss(a,119,b,119,6);
        }
        // Variegated triangular pennants strung between the ride supports.
        const span=2*(w-40)/number;
        for(let i=0;i<number-1;i+=2){
          const x=20+(w-40)*i/number;
          for(let j=0;j<14;j++){
            const l=x+j*span/14,r=l+span/14;
            const y=43+34*sin(PI*j/14);
            beam(l,y,r,43+34*sin(PI*(j+1)/14),2,ink);
            const color=['#dd2e63','#dfa048','#24a9b5','#845cdf'][j%4];
            for(let k=0;k<8;k++)box(l+4+k,y+2*k+1,15-k*2,2,k<2?'#8f4581':color);
          }
        }
        for(let j=0;j<=number;j++){
          const x=20+(w-40)*j/number;
          bar(x-12,121,24,12,'#63214a','#fe5878',ink);
          stud(x,127,gold);lamp(x,126,17,'#ff5777');
        }
        for(const x of [19,w-19])pennant(x,-19,63,1);
      }else{
        const span=w/max(2,round(w/55));
        for(let x=0;x<w-1;x+=span){
          truss(x+5,9,x+span/2,28,5);truss(x+span/2,28,x+span-5,9,5);
          stud(x+span/2,28,gold);
        }
        bar(17,21,w-34,6,'#4e285b','#5decff',ink);
        if(d.y<=-270&&abs(d.l+d.r)>200)pennant(12,-5,51,1);
      }
      const segments=main?number:1, span=(w-18)/segments;
      const studs=Array.from({length:segments+1},(_,i)=>9+span*i);
      floorTiles(['#392155','#412e72','#321c46','#582357'],['#ff72bc','#6572d8','#a44290'],studs);
      const y=main?7:2,h=main?27:16;
      box(-3,y-2,w+6,h+5,ink);
      bar(0,y,w,h,'#702152','#fa588c','#5a1945');
      bar(1,y+3,w-2,h-5,'#4c123c','#ac2464','#c63359');
      bar(0,y-1,w,3,'#ff4083','#ffe8d9','#ff4083');
      for(let i=0;i<segments;i++){
        const x=studs[i];
        const steps=main?8:max(4,round(span/17)),delta=span/steps;
        for(let j=1;j<steps;j++){
          const u=round(x+delta*j),v=y+round(h/2)+1;
          const pink=(i+j)%2===1;
          const r=main?6:5;
          box(u-r,v-r+1,r*2,r*2-2,ink);box(u-r+1,v-r,r*2-2,r*2,ink);
          const bulb=pink?'#ff3e86':'#ffc442';
          box(u-r+2,v-r+3,r*2-4,r*2-6,bulb);
          box(u-r+3,v-r+2,r*2-6,r*2-4,bulb);
          box(u-2,v-2,4,3,pink?'#ffe9ed':'#ffffde');
          lamp(u,v,main?21:15,bulb,1+(i+j)%4);
        }
      }
      bar(0,y+h-1,w,3,'#10a7ed','#84ffff','#302774');
      for(const x of studs)star(x,y+h/2);
    }

    // VUOSAARI • weathered cargo boxes, frozen steel and crane cables.
    function container(x,y,n,p,index) {
      box(x,y,n,102,ink);
      bar(x+3,y+3,n-6,94,p[1],p[2],p[0]);
      const ribs=floor(n/14);
      for(let i=1;i<ribs;i++){
        const a=x+round(i*n/ribs);
        box(a-3,y+10,7,78,p[0]);box(a-4,y+12,1,77,p[2]);
      }
      for(const i of [x+3,x+n-10]){
        bar(i,y+2,7,97,p[2],p[3],p[0]);box(i+3,y+3,4,93,p[0]);
        for(const j of [y+8,y+91])stud(i+3,j,p[3]);
      }
      // A stencilled anchor and shipping labels on the corrugated face.
      const m=x+n*.5;
      offsetX=round(m);offsetY=y+46;
      const color=p[3];
      if(index%2){
        // A little icebreaker above two waves, kept distinct from the
        // glowing chevrons that signal the interactive direction board.
        box(-9,-12,14,9,color);box(-5,-17,4,5,color);
        box(-6,-9,4,3,p[1]);box(0,-9,3,3,p[1]);
        for(let j=0;j<4;j++)box(-19+2*j,-2+2*j,40-4*j,2,color);
        for(let i=0;i<3;i++){
          const u=-18+i*12;
          beam(u,10,u+6,13,3,color);beam(u+6,13,u+12,10,3,color);
        }
      } else {
        box(-6,-18,12,12,color);box(-3,-15,6,6,p[1]);
        box(-2,-6,4,21,color);box(-10,-5,20,3,color);
        for(const s of [-1,1]){
          beam(0,16,s*13,10,4,color);beam(s*13,10,s*15,4,4,color);
          box(s*14-4,3,8,2,color);
        }
      }
      offsetX=offsetY=0;
      box(x+15,y+20,26,6,p[3]);box(x+15,y+29,20,3,p[3]);
      for(let j=0;j<4;j++)box(x+n-19-j*5,y+77,3,5,p[3]);
      for(let i=0;i<77;i++){
        box(x+8+rnd(n-20),y+9+rnd(78),2+rnd(4),1+rnd(3),pick([p[1],p[2],p[0]]));
      }
      box(x,y,n,7,ink);
    }
    function beacon(x,y) {
      box(x-8,y-19,16,18,ink);box(x-6,y-22,12,3,ink);
      box(x-5,y-20,10,12,'#ed352a');box(x-3,y-19,4,9,'#ffdd84');
      bar(x-10,y-8,20,8,'#2d4566','#718ead',ink);
      lamp(x,y-15,32,'#ff3623',5);
    }
    function port() {
      if(main){
        const boxes=[
          ['#112444','#204362','#3f6981','#aceaeb'],
          ['#531e36','#903638','#c65d4e','#ffcc7f'],
          ['#14303e','#146164','#358387','#9ad2c6'],
          ['#1d2242','#3b3e67','#656a8c','#afcaeb']
        ];
        const count=round(w/182),span=(w-12)/count;
        for(let i=0;i<count;i++){
          const x=6+round(i*span);
          container(x,26,ceil(span),boxes[i%4],i);
          bar(x,126,ceil(span),14,'#1c2a43','#49658a',ink);
          const m=round(x+span*.5);
          box(m-20,129,40,16,ink);bar(m-16,131,32,9,'#984637','#ffc447','#511f28');
          box(m-8,132,16,6,'#ffe692');lamp(m,136,35,'#ff741b');
          for(const j of [x+22,x+round(span)-22]){
            box(j-6,124,12,23,ink);bar(j-4,125,8,18,'#2d4062','#91b8be',ink);
            stud(j,131,'#90adbb');
          }
        }
        for(const s of [-1,1]){
          const x=s===-1?30:w-30;
          for(let j=0;j<4;j++)bar(x-s*j*42,-45,6,28,'#28516a','#82bdba',ink);
          for(const y of [-44,-33])bar(min(x,x-s*126),y,132,5,'#d68215','#ffe79c',ink);
          beacon(x+12*s,-19);
        }
      } else {
        for(const x of [18,w-19]){
          if(d.y<=-245){
            ropes.push(d.l+x);
            box(x-6,-20,12,16,ink);bar(x-4,-19,8,13,'#875027','#ffba2d','#663225');
            stud(x,-15,gold);
          }
          box(x-8,7,16,22,ink);bar(x-6,10,12,16,'#304361','#658095',ink);
          stud(x,21,'#89b1bb');
        }
        bar(15,13,w-30,10,'#1a2e47','#487891',ink);
      }
      floorTiles(['#426a83','#315777','#2e4a68','#477594'],['#9ce7f1','#6593a3','#7fb7d2'],[30,w-31]);
      const y=main?6:2,h=main?23:14;
      box(-3,y-3,w+6,h+6,ink);
      bar(0,y,w,h,'#24324e','#92cff1','#0f1729');
      bar(0,y+3,w,h-4,'#1d253d','#405575','#455875');
      const count=main?round(w/135):1;
      for(let j=0;j<count;j++){
        const x=round(w*j/count),m=round(w*(j+.5)/count);
        for(let k=0;k<3;k++){
          for(let a=0;a<h-7;a++){
            const u=x+6+(h-7-a)+13*k;
            box(u,y+a+4,7,1,a<7?'#ffcd48':'#e68916');
          }
        }
        for(let a=0;a<40;a++)box(x+6+rnd(46),y+4+rnd(h-8),2,1,'#141e38');
        const v=round(y+h/2)+1;
        const u=main?x+93:m;
        box(u-21,v-5,42,10,ink);box(u-18,v-3,36,6,'#279fc9');
        box(u-17,v-2,34,4,snow);lamp(u,v,34,'#10d9ff');
        for(const l of [u-11,u+11])box(l,v-3,2,6,'#1f4675');
      }
      if(!main){
        for(let i=1;i<=3;i++)for(let a=0;a<7;a++)
          box(w-i*13-13-a,y+4+a,7,1,'#ffbd42');
      }
      for(const x of [3,w-4]){
        box(x-6,y-5,12,h+10,ink);
        bar(x-4,y-4,8,h+8,'#a66225','#ffce46','#794120');
        stud(x,y+1,snow);stud(x,y+h-1,snow);
      }
      // Accumulated snow with crisp cool undersides and hanging ice.
      for(let j=0;j<w-1;j+=3){
        const h=3+round((1+sin(j*.17))*2)+rnd(3);
        box(j,y-h,3,h+4,'#4f9cbc');box(j,y-h,3,h+1,'#a0e9fa');
        box(j,y-h,3,max(1,h-2),snow);
      }
      for(let j=7;j<w-10;j+=20+rnd(80)){
        const len=2+rnd(6);
        for(let n=0;n<len;n++){
          box(j+n,y+3+n*3,max(1,8-n*2),3,'#438bb0');
          box(j+n,y+3+n*3,max(1,6-n*2),3,'#b3f2ff');
        }
      }
    }

    // PASILA • loose construction gantries with wet steel, painted safety
    // stripes and work lights. The race has no overhead suspension cables.
    function gantry(){
      const count=main?5:1, span=(w-20)/count;
      const lights=Array.from({length:count},(_,i)=>10+(i+.5)*span);
      const y=main?8:2, h=main?15:11, line=y+h+7;
      for(let j=0;j<count;j++){
        const a=10+span*j,b=a+span,m=(a+b)*.5;
        const inset=main?0:17, low=main?94:27, n=main?9:5;
        for(const x of [a,b]){
          const u=main?m:x+Math.sign(m-x)*inset;
          beam(x,line-4,u,low,n+5,ink);
          beam(x,line-4,u,low,n,'#693038');
          beam(x,line-6,u,low-2,2,'#ac593a');
          if(!main)continue;
          box(x-8,line,16,low-line+7,ink);
          box(x-5,line,10,low-line+4,'#432339');
          box(x-4,line,2,low-line+4,'#8f4a44');
          stud(x,low-2,'#ba6850');
        }
        if(main){
          box(m-9,line,18,low-line+12,ink);
          box(m-6,line,12,low-line+8,'#74333b');
          box(m-6,line,2,low-line+8,'#e38941');
          stud(m,low,'#c6794f');
        }
        bar(a+inset,low-3,b-a-2*inset,7,'#3f243a','#955149',ink);
      }
      floorTiles(['#221936','#1e213d','#292649','#37324f'],['#ebb885','#836894','#ff9054'],lights);
      box(-2,y-1,w+4,h+12,ink);
      bar(0,y,w,h,'#e6cad5','#fffce8','#8e5c70');
      for(let j=0;j<h-1;j++){
        for(let x=0;x<w;x+=32){
          const l=max(x,x+h-2-j);
          if(l<w)box(l,y+j,min(16,w-l),1,j<2?'#ff8b29':j<h-4?'#d6490e':'#983013');
        }
      }
      bar(1,y+h,w-2,9,'#292037','#493247','#190f24');
      for(let x=0;x<w-3;x+=2)if(!rnd(4))box(x,y+1+rnd(h-3),3,1,pick(['#97606a','#fc8852','#ede1df']));
      for(let x=24;x<w-10;x+=69)stud(x,y+h+4,'#6e5368');
      for(const x of lights){
        box(x-16,line-7,32,14,ink);
        bar(x-13,line-5,26,10,'#ffb024','#ffc349','#c45316');
        box(x-10,line-3,20,6,'#fff4b1');
        for(const k of [-8,6])box(x+k,line-5,2,10,'#a33919');
        lamp(x,line,main?42:31,'#ff750e');
      }
      for(const x of [3,w-3]){
        box(x-6,y-6,12,h+19,ink);
        bar(x-4,y-4,8,h+14,'#bb5d13','#ffce46','#794120');
        stud(x,y,'#b67c5c');stud(x,y+h+5,'#c48333');
      }
    }

    // The full mint strip launches a fighter. Put machinery underneath
    // the collision plane so the glowing surface matches the actual landing.
    function spring(){
      const blue='#12defb',steel='#425184';
      const n=max(2,round(w/58));
      for(let i=0;i<n;i++){
        const x=round((i+.5)*w/n);
        box(x-10,11,20,22,ink);box(x-5,12,10,19,steel);
        box(x-3,12,2,19,'#95c4ef');
        for(let j=0;j<3;j++){
          const y=14+j*6;
          beam(x-10,y+3,x+10,y,6,ink);
          beam(x-10,y+3,x+10,y,3,'#1278ae');
          beam(x-10,y+2,x+10,y-1,2,blue);
        }
      }
      box(9,31,w-18,9,ink);bar(12,31,w-24,7,steel,'#8997ed','#203164');
      box(17,34,w-34,2,'#18254e');box(w/2-13,34,26,2,blue);
      box(-3,-8,w+6,21,ink);
      bar(0,-6,w,12,'#08619d','#45ffed','#084b94');
      for(let x=4;x<w-11;x+=10){
        for(let j=0;j<4;j++)box(x+j*2,-4+j,5,1,'#23b7d5');
      }
      bar(1,0,w-2,6,'#19f9f2','#f4ffff','#14aad7');
      bar(1,6,w-2,5,'#252e67','#7376ba','#0b1c48');
      for(const x of [8,w-8]){
        box(x-10,-9,20,25,ink);
        bar(x-7,-7,14,20,'#34528a','#8db1ed','#20295b');
        bar(x-7,-5,14,8,blue,snow,'#1569a7');
        stud(x,8,'#86cce7');
        lamp(x,1,25,'#24e0ff');
      }
    }

    if(d.spring)spring();
    else if(stage.id==='pasila')gantry();
    else if(stage.id==='linna')fortress();
    else if(stage.id==='maki')fairground();
    else port();
    c.putImageData(bitmap,0,0);
    c.globalCompositeOperation='lighter';c.globalAlpha=.35;
    for(const a of lamps)if(a.cycle&&a.cycle!==5){
      c.drawImage(a.img,a.x-d.l+20-a.r,a.y-d.y+top-a.r,a.r*2,a.r*2);
    }
    return {image:c.canvas, x:d.l-20, y:d.y-top,lamps,flags,ropes};
  }

  function flag(c,p,t){
    const type=p.type;
    const wave=sin(t*.084+p.x);
    c.save();c.translate(p.x,p.y);
    // A Finnish ensign over the archipelago and red-gold ride pennants.
    for(let i=0;i<20;i++){
      const y=round((sin(t*.084+p.x-i*.4)-wave)*2.1);
      const h=type?28-i:24;
      const shade=sin(t*.084+p.x-i*.4)>.42;
      const white=shade?'#b4b2da':'#f9eaeb',blue=shade?'#232964':'#1553a8';
      c.fillStyle=ink;c.fillRect(i*2,y-2,3,2);c.fillRect(i*2,y+h,3,2);
      c.fillStyle=type?(shade?'#c01844':'#f32f5b'):(i>=5&&i<=8?blue:white);
      c.fillRect(i*2,y,3,h);
      c.fillStyle=type?gold:blue;
      if(type){c.fillRect(i*2,y,3,2);c.fillRect(i*2,y+h-2,2,2)}
      else c.fillRect(i*2,y+9,3,6);
    }
    c.restore();
  }

  function board(c,game,t){
    const {x,y}=game.stage.sign;
    c.save();c.translate(x,y);c.scale(game.signDir||1,1);
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    for(const x of [-28,23]){
      box(x,17,6,22,ink);box(x+1,19,2,20,'#644754');
    }
    box(-41,-20,82,40,ink);box(-39,-22,78,44,ink);
    box(-39,-19,78,38,'#69394c');box(-38,-19,76,1,'#ffb04e');
    box(-37,-17,74,34,'#130d1c');
    for(let j=0;j<8;j++)box(-36,-15+4*j,72,1,'#37172b');
    for(let j=0;j<3;j++){
      const x=-29+21*j;
      const pulse=sin(t*.17-j*1.6);
      for(let i=-5;i<=5;i++){
        const u=x+10-abs(i)*2;
        box(u,i*2-1,6,2,pulse>.5?'#ffcd55':'#f55a0c');
        box(u+1,i*2-1,3,2,pulse>.5?'#fffbd9':'#ffb93d');
      }
    }
    c.globalCompositeOperation='lighter';
    c.globalAlpha=.35+min(1,(game.signTimer||0)/44);
    c.drawImage(halo('#ff6b0f'),-64,-31,128,62);
    c.restore();
  }

  // Both layers of the up marker are stamped once. Keeping the dark rim
  // opaque makes the arrows readable against the water, skies, and lava.
  let chevron;
  function booster(c,w,t,age){
    if(!chevron){
      const ctx=surface(42,26);
      for(const [color,pad] of [[ink,3],['#02c5fa',1],['#eefffc',0]]){
        ctx.fillStyle=color;
        for(let i=-8;i<=8;i++){
          ctx.fillRect(20+i*2-pad,4+abs(i)-pad,2+2*pad,7+2*pad);
        }
      }
      chevron=ctx.canvas;
    }
    const mid=round(w/2),pulse=sin(.125*t);
    const light=halo('#17edff');
    const y=-52-round(2*pulse);
    c.drawImage(chevron,mid-21,y);
    c.drawImage(chevron,mid-21,y+13);
    c.save();
    c.globalCompositeOperation='lighter';
    c.globalAlpha=.56+.2*pulse;
    c.drawImage(light,mid-45,y-12,90,67);
    c.drawImage(light,-10,-20,w+20,42);
    if(age<16){
      c.globalAlpha=1-age/16;
      c.fillStyle='#92ffff';c.fillRect(0,-5,w,13);
      c.drawImage(light,mid-w*.8,-36,w*1.6,80);
    }
    c.globalAlpha=.82;
    for(let i=0;i<8;i++){
      const q=(t+i*7)%46, x=(i%2?1:-1)*round((.19+.23*((i*5)%8)/7)*w);
      const size=q>33?2:4;
      c.fillStyle=i%3?'#00ffeb':'#cbffff';
      c.fillRect(mid+x,-7-round(q*.8),size,size);
      if(q<18)c.fillRect(mid+x+1,-5-round(q*.8),2,5);
    }
    c.restore();
  }

  function drawTile(c,d,t,topY,l,r){
    for(const x of d.ropes){
      if(topY>=d.y+89)continue;
      c.fillStyle=ink;c.fillRect(x-2,topY,4,d.y+89-topY);
      c.fillStyle='#618290';c.fillRect(x-1,topY,1,d.y+89-topY);
    }
    c.drawImage(d.image,d.x,d.y);
    for(const p of d.flags)flag(c,p,t);
    c.save();c.globalCompositeOperation='lighter';
    for(const a of d.lamps){
      if(a.x+a.r<l||a.x-a.r>r)continue;
      const cycle=a.cycle;
      const pulse=cycle?sin(t*.15-cycle*PI/2):0;
      if(cycle>0&&cycle<5&&pulse<=.2)continue;
      c.globalAlpha=cycle===5?(.5+.5*sin(t*.126)):
        cycle ? .7*pulse : .8+.14*sin(t*.11+a.x);
      c.drawImage(a.img,a.x-a.r,a.y-a.r,a.r*2,a.r*2);
    }
    c.restore();
  }

  // Cache a small set of widths for the endless course. Positions and
  // altitude stay out of the key, so a long climb cannot grow the cache.
  // Normalizing the height also keeps cable anchors out of the race.
  const tiles=new Map();
  let theme;
  function climb(c,game,t,topY,bottom,l,r) {
    const stage=game.stage;
    if(theme!==stage.id){
      tiles.clear();theme=stage.id;
    }
    for(const d of stage.decks){
      const main=d.y===0;
      if(d.y>bottom+(main?106:55)||d.y+(main?198:76)<topY||d.r+20<l||d.l-20>r)continue;
      const width=d.r-d.l, w=8*round(width/8);
      const key=d.spring?-w:w;
      let tile=tiles.get(key);
      if(!tile){
        tile=paint(stage,{l:0,r:w,y:0,spring:d.spring},main?0:w,true);
        tiles.set(key,tile);
      }
      c.save();c.translate(d.l,d.y);
      // Fit the painted face to the exact world-space collision bounds.
      c.scale(width/w,1);
      // The spring is mounted 40px below the surface. Keep that foot fixed
      // while the coil compresses and recoils after an actual launch.
      const age=t&&d.springTick!=null?game.tick-d.springTick:Infinity;
      if(age<18){
        const recoil=round(8*cos(age*.67)*(1-age/18));
        c.translate(0,recoil);c.scale(1,1-recoil/40);
      }
      drawTile(c,tile,t,topY-d.y,-Infinity,Infinity);
      if(d.spring&&d.y<(game.lavaY??Infinity))booster(c,w,t,age);
      c.restore();
    }
  }

  function draw(c,game,t,topY){
    const stage=game.stage, transform=c.getTransform();
    const l=-transform.e/transform.a,r=(c.canvas.width-transform.e)/transform.a;
    const bottom=(c.canvas.height-transform.f)/transform.d;
    c.save();c.imageSmoothingEnabled=false;
    if(game.lavaMode){
      climb(c,game,t,topY,bottom,l,r);
    }else{
      if(!stages.has(stage))stages.set(stage,stage.decks.map((d,i)=>paint(stage,d,i)));
      for(const d of stages.get(stage)){
        if(d.x>r||d.x+d.image.width<l||d.y>bottom||d.y+d.image.height<topY)continue;
        drawTile(c,d,t,topY,l,r);
      }
      board(c,game,t);
    }
    c.restore();
  }
  globalThis.PlatformArt={draw};
})();
