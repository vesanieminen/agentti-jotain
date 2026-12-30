/* Weekly podium crowns. The same small sprites are worn in the arena and
   displayed at native resolution in the collection. All coordinates in the
   templates are sprite pixels, independent of the simulation. */
(() => {
  'use strict';
  // Metal, polished edge, highlight, shadow and reflected shade.
  const metals=[
    null,
    ['#ffb008','#ffe055','#fffccb','#e8650f','#943337'],
    ['#a1bdff','#d7ecff','#ffffff','#5a7ed8','#384183'],
    ['#ee713f','#ffa860','#ffe6ab','#bc3930','#752442']
  ];
  // Bright enamel, cut face and deep facet for each arena.
  const jewels={
    pasila:['#aefffd','#2ae8ff','#146fcb'],linna:['#ffd4cb','#ff2849','#92133e'],
    maki:['#fff1ff','#ff67f1','#9d2ac2'],satama:['#c9ffec','#1affac','#147778']
  };
  const art={
    // The railway district towers and their glowing windows.
    pasila:[
      '...........I...........',
      '...........L...........',
      '..........FLM..........',
      '.....I....HXS....I.....',
      '.....L....LIS....L.....',
      '....FLM.FLHIML..FLM....',
      'HL..HXS.HILHXS..HXS..LH',
      '.LM.HIM.HILHIS..HIM.ML.',
      '..HLLMMLLMISHMMLLMMLH..'
    ],
    // Sea fortress merlons and a tiny red pennant.
    linna:[
      '..........FJIIX........',
      '..........HII..........',
      '..........L............',
      '........HL.L.LM........',
      '.HL.LM..HLLLLMS..HL.LM.',
      '.HLLLM..HLMDMMS..HLLLM.',
      '.HLMMS..HLMIMMS..HLMMS.',
      '..LXMSLLHLMDMMSLHLXMS..',
      '..HLMLLMLMSMSMLLMLMMS..'
    ],
    // Fairground star, with pink lights along the swept-up sides.
    maki:[
      '...........F...........',
      '..........FLM..........',
      '..........HLH..........',
      '.......FLLLLLMMH.......',
      '..J.....HLFFMLS.....J..',
      'HL.......HLLMS.......LH',
      '.LM.....HLMLHMS.....ML.',
      '..HLI...HS...MS...ILH..',
      '...HLMLLHIIJIIHLLMMS...'
    ],
    // Two curling breakers and a green navigation beacon.
    satama:[
      '...........J...........',
      '..........JLX..........',
      '..FLL......I......LLF..',
      '.HL..M....FHM....M..LH.',
      'HL.X.....HLMLS.....X.LM',
      'HLIM....HLIJMSM....MILM',
      '.HLILM..HIXIXIS..MLIMS.',
      '..HLILMLLMSHSMLLMLIMS..',
      '...HLLILMLFLHLMILMMS...'
    ]
  };
  const band=[
    '...HLLLLLLLJLMMMMMMS...',
    '...LSILMMMJIXMMSIMDS...',
    '...FHLMMMMMXMMMMSSDD...'
  ];
  const cache=new Map();
  const phase={pasila:0,linna:23,maki:46,satama:69};
  function sprite({stage,place}){
    const key=stage+place;
    if(cache.has(key))return cache.get(key);
    const [M,L,H,S,D]=metals[place],[J,I,X]=jewels[stage];
    const colors={F:'#ffffff',M,L,H,S,D,J,I,X};
    const image=document.createElement('canvas');
    image.width=30;image.height=15;
    const c=image.getContext('2d');
    const rows=[...art[stage],...band];
    // Single-pixel dark keyline keeps the little silhouettes visible over
    // both sunlit platforms and the dark night sky.
    for(const outline of [true,false]){
      rows.forEach((row,y)=>{
        for(let x=0;x<row.length;x++){
          const color=colors[row[x]];
          if(!color)continue;
          c.fillStyle=outline?'#100c2b':color;
          if(outline)c.fillRect(x+2,y,3,3);
          else c.fillRect(x+3,y+1,1,1);
        }
      });
    }
    cache.set(key,image);
    return image;
  }
  function shine(c,x,y,age,colors){
    if(age>=19)return;
    const length=age<4||age>14?0:age<8||age>11?1:2;
    c.fillStyle=colors[1];
    c.fillRect(x-length,y,length*2+1,1);
    c.fillRect(x,y-length,1,length*2+1);
    c.fillStyle='#fff';
    c.fillRect(x,y,1,1);
  }
  function draw(c,piece,t){
    const metal=metals[piece.place];
    c.imageSmoothingEnabled=false;
    c.drawImage(sprite(piece),0,0);
    shine(c,2,4,(t+9)%93,metal);
    shine(c,11,10,(t+71)%93,metal);
    shine(c,27,8,(t+46)%93,metal);
  }
  function preview(canvas,piece,t=0){
    if(canvas.width!==30||canvas.height!==15){canvas.width=30;canvas.height=15}
    const c=canvas.getContext('2d');
    c.clearRect(0,0,30,15);
    // Let each crest catch the light independently in the collection.
    draw(c,piece,t+phase[piece.stage]+(piece.place-1)*7);
  }
  function crown(c,piece,x,y,t,scale=1){
    const u=scale*1.78;
    c.save();
    c.translate(Math.round(x-14.5*u),Math.round(y-14*u-2*Math.sin(t*.078)));
    c.scale(u,u);
    draw(c,piece,t);
    c.restore();
  }
  // Alternate a bright metal spark with a jewel-coloured one at the feet.
  // Stored in the renderer's bounded particle pool, never in the replay.
  function trail(particles,piece,p,t){
    if(t%3||p.ground&&Math.abs(p.vx)<1)return;
    const side=t%2?1:-1,life=17+t%5;
    const color=t%2?metals[piece.place][1]:jewels[piece.stage][1];
    particles.push({x:p.x+side*(4+t%7),y:p.y-9,vx:.58*side,vy:-.8,gravity:.05,
      size:3,left:life,life,color,glint:true});
  }
  globalThis.Regalia={preview,crown,trail};
})();
