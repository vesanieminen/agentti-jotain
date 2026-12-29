/* Arena layouts in world pixels. A single jump clears about 173px, so each
   upper route can be traversed without spending a fighter's recovery move. */
(() => {
  const deck = (l, r, y = 0) => ({l, r, y});
  const pair = (center, width, y) => [-1, 1].map(side =>
    deck(side*center-width/2, side*center+width/2, y));
  function arena(id, name, edge, platforms, board, start) {
    const decks = [deck(-edge,edge), ...platforms];
    const peak = Math.min(...decks.map(d=>d.y));
    const bounds = {left:-edge-240,right:edge+240,top:peak-362,bottom:325};
    const sign = {x:board,y:decks.find(d=>d.y<0 && (d.l+d.r)/2===board).y-41};
    const spawns = [-1,1].map(side=>start.map(([x,y=0])=>({x:x*side,y})));
    const art = "assets/" + id + (id === "pasila" ? ".png" : ".webp");
    return {id,name,art,decks,bounds,sign,spawns};
  }
  // Backgrounds double as selection artwork, including in the offline edition.
  globalThis.Stages = [
    arena('pasila','Pasila',400,pair(300,146,-128),-300,
      [[152],[300,-128],[262],[74]]),
    // Twin ramparts with two high towers and a lower central landing.
    arena('linna','Suomenlinna',880,[
      ...pair(292,206,-136), ...pair(725,234,-122),
      ...pair(495,212,-272), deck(-125,125,-257),
      ...pair(718,204,-403)
    ],-292,[[161],[292,-136],[382],[68]]),
    // Follow the roller coaster up to the summit above the midway.
    arena('maki','Linnanmäki',934,[
      ...pair(740,262,-137), ...pair(236,166,-131),
      ...pair(488,198,-246), ...pair(254,165,-364),
      deck(-112,112,-480)
    ],-236,[[132],[236,-131],[344],[48]]),
    // Offset stacks and long gantries crossing between the two quays.
    arena('satama','Vuosaari',992,[
      ...pair(376,262,-132), deck(-935,-695,-155),deck(655,910,-122),
      deck(-714,-478,-289),deck(-202,128,-267),deck(468,730,-246),
      deck(-430,-212,-408),deck(194,445,-384),deck(769,969,-381)
    ],-376,[[185],[376,-132],[305],[88]])
  ];
})();
