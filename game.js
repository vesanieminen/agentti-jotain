/* VÄISTÄ! — match flow, couch lobby and the two-language arcade UI. */
(() => {
  'use strict';
  const $=q=>document.querySelector(q);
  const ui=$('#ui'),wipe=$('#wipe');
  let phase='loading',parent='title',game=null,config,intro=0,outro=0,active=false,t=0,last=0,lag=0,focused=null;
  let isTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  let prefs={music:.55,sound:.8,lang:'en',shake:true,mute:false,pad:0,touch:'auto',still:matchMedia('(prefers-reduced-motion: reduce)').matches};
  const defaultLobby=climbing=>({mode:climbing?3:0,stocks:3,seconds:180,difficulty:1,
    players:[{kind:'artio',cpu:false},{kind:'agent',cpu:climbing}]});
  const setups={local:defaultLobby(false),lava:defaultLobby(true)};
  let lobby=setups.local;
  try{Object.assign(prefs,JSON.parse(localStorage.getItem('vaista.config.v1')||'{}'))}catch{}
  const say=(en,fi)=>prefs.lang==='fi'?fi:en;
  const arena=()=>Stages.find(s=>s.id===prefs.stage)||Stages[0];
  const lavaName=()=>say('Lava','Laava');
  const record=()=>prefs.records?.[arena().id]||0;
  const lavaRules=()=>say('Double jump and bounce off blue springs. One touch of lava and you’re out. Last survivor wins!',
    'Kaksoishyppy ja siniset jouset vievät ylös. Laava pudottaa pelistä. Viimeinen elossa voittaa!');
  const limit=()=>pick('time',lobby.seconds<60?lobby.seconds+' s':lobby.seconds/60+' min',say('Time','Aika'));
  const showTouch=()=>prefs.touch==='auto'?isTouch:prefs.touch==='on';
  const save=()=>{
    try{localStorage.setItem('vaista.config.v1',JSON.stringify(prefs))}catch{}
    SFX.set(prefs.mute?{music:0,sound:0}:prefs);
    document.documentElement.lang=prefs.lang;
  };
  const path={
    flame:'M12 1C13 7 6 8 6 13L4 10Q-1 22 12 23C23 23 24 11 17 6L16 11Q16 5 12 1ZM12 13Q19 21 12 21Q6 21 12 13Z',
    volume:'M2 9h4l6-5v16l-6-5H2zm12-2a6 6 0 0 1 0 10v-3a3 3 0 0 0 0-4zm3-4a10 10 0 0 1 0 18v-3a7 7 0 0 0 0-12z',
    mute:'M2 9h4l6-5v16l-6-5H2zm12 0 2-2 2.5 3 2.5-3 2 2-3 3 3 3-2 2-2.5-3-2.5 3-2-2 3-3z',
    settings:'M9 2h6l.6 3.1 2.2 1.3 3.1-1 2.5 4.5-2.5 2v2.2l2.2 2-2.8 4.2-3-1.1-2 1.2L15 23H9l-.6-2.7-2.2-1.2-3 1L.8 16l2.2-2v-2.3L.6 9.5l2.6-4.1 3.1 1L8.4 5ZM8 12.5a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    fullscreen:'M3 3h7v3H6v4H3zm11 0h7v7h-3V6h-4zM3 14h3v4h4v3H3zm15 0h3v7h-7v-3h4z',
    exit:'M3 7h4V3h3v7H3zm11-4h3v4h4v3h-7zM3 14h7v7H7v-4H3zm11 0h7v3h-4v4h-3z',
    install:'M10 1h4v10h4l-6 6-6-6h4zM2 14h3v5h14v-5h3v8H2z',
    rotate:'M4 5h4V2H4L1 5v4h3zm16 14h-4v3h4l3-3v-4h-3zM10 1L1 10l13 13 9-9zm0 4 9 9-5 5-9-9z',
    help:'M4 3h16v2h2v14h-2v2H4v-2H2V5h2zm5 3v2H7v2h3V8h4v2h-2v1h-2v3h3v-2h2v-1h2V8h-2V6zm1 10v2h3v-2z',
    quick:'M11 1h10l-7 9h7L5 24l4-10H3z',
    friends:'M2 7h2V5h5v2h2v5H9v2H4v-2H2zM0 22v-5h2v-2h9v2h2v5zm14 0v-6h-2v-1h9v2h2v5zm0-15h2V5h4v2h2v5h-2v2h-5v-2h-1z',
    back:'M11 2 1 12l10 10 3-3-5-5h14v-4H9l5-5z',
    next:'M5 2h6l10 10-10 10H5l10-10z',
    prev:'M19 2h-6L3 12l10 10h6L9 12z',
    plus:'M10 2h4v8h8v4h-8v8h-4v-8H2v-4h8z',
    pause:'M5 3h5v18H5zm9 0h5v18h-5z',
    play:'M5 2v20l16-10z',
    jump:'M12 1 1 12h7v7h8v-7h7zM8 21h8v2H8z',
    attack:'M20 2h3l-1 6-10 9-4-4zM4 11l9 9-2 2-3-3-4 4-3-3 4-4-3-3z',
    special:'M12 0l3 8 9 4-9 3-3 9-3-9-9-3 9-4z',
    dodge:'M0 4h6l8 8-8 8H0l8-8zm10 0h6l8 8-8 8h-6l8-8z'
  };
  const svg=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="'+path[name]+'"/></svg>';
  function button(action,label,cls='smallBtn',icon='',noText=false){
    return '<button type="button" class="'+cls+'" data-do="'+action+'" aria-label="'+label+'"'+(noText?' title="'+label+'"':'')+'>'+(icon?svg(icon):'')+(noText?'':'<span>'+label+'</span>')+'</button>';
  }
  const sq=(action,label,icon=action)=>button(action,label,'smallBtn square',icon,true);
  const major=(action,label,icon,alt=false)=>button(action,label,'major'+(alt?' alt':''),icon);
  const pick=(action,value,label='')=>'<button class="pick" data-do="'+action+'">'+(label?'<span>'+label+'</span>':'')+value+svg('next')+'</button>';
  const head=(label,help=false)=>'<div class="head">'+button('back',say('Back','Takaisin'),'smallBtn','back')+'<h1>'+label+'</h1>'+(help?button('help',say('Controls','Ohjaus'),'smallBtn','help'):'<div class="spacer"></div>')+'</div>';
  const layer=content=>'<section class="screen">'+content+'</section>';
  // Original block lettering. Reuse the silhouette for the extruded outline.
  const A='M0 70V15L15 0H63V70H40V53H23V70ZM23 34H40V18H23ZM5-21H27V-6H5ZM36-21H58V-6H36Z';
  const logo='<svg class="brand" role="img" aria-label="VÄISTÄ!" viewBox="0 0 480 136">'+
    '<defs><g id="letters" fill-rule="evenodd"><path d="M0 0H25L32 46L41 0H65L46 70H15Z"/>'+
    '<path transform="translate(66)" d="'+A+'"/><path d="M136 0H160V70H136Z"/>'+
    '<path transform="translate(167)" d="M0 16L16 0H62V18H25V26H58L64 32V54L48 70H0V52H39V44H6L0 38Z"/>'+
    '<path transform="translate(236)" d="M0 0H64V20H44V70H20V20H0Z"/>'+
    '<path transform="translate(302)" d="'+A+'"/>'+
    '<path fill="currentColor" transform="translate(374)" d="M0 0H29L25 46H4ZM2 51H26V70H2Z"/></g></defs>'+
    '<g transform="translate(53 34) skewX(-15)"><g stroke-linejoin="round" stroke="#08091d" fill="#08091d" color="#08091d">'+
    '<use href="#letters" transform="translate(0 11)" stroke-width="14"/><use href="#letters" stroke-width="13"/></g>'+
    '<use href="#letters" transform="translate(0 8)" fill="#cd3a0c" color="#cd3a0c" stroke="#100a20" stroke-width="3"/>'+
    '<use href="#letters" transform="translate(0 4)" fill="#ff9826" color="#ff9826" stroke="#100a20" stroke-width="3"/>'+
    '<use href="#letters" fill="#fff7e2" color="#ff7614"/>'+
    '</g></svg>';
  function title(){
    const full=Platform.fullscreen();
    const turn=Platform.showRotate?button('rotate',Platform.rotated()?say('Portrait','Pystytila'):say('Landscape','Vaakatila'),'turnBtn smallBtn','rotate'):'';
    const install=Platform.installable&&(isTouch||Platform.promptReady)?
      sq('install',say('Install game','Asenna peli')):'';
    return logo+'<div class="mainrow">'+
      major('quick',say('Quick fight','Pikapeli'),'quick')+
      button('lava',lavaName(),'major hot','flame')+
      major('local',say('Local play','Lähipeli'),'friends',true)+arenaButton()+'</div>'+
      button('help',say('How to play','Peliohjeet'),'helpBtn smallBtn','help')+
      turn+'<div class="topbar">'+install+sq('mute',prefs.mute?say('Sound on','Äänet päälle'):say('Mute','Mykistä'),prefs.mute?'mute':'volume')+
      sq('settings',say('Settings','Asetukset'))+
      (Platform.canExpand()&&(!Platform.installed||full)?sq('full',full?say('Exit fullscreen','Poistu koko näytöstä'):say('Fullscreen','Koko näyttö'),full?'exit':'fullscreen'):'')+'</div>';
  }
  function arenaButton(){
    return '<button class="arenaBtn" data-do="arenas"><img alt="" data-scene="'+arena().id+'">'+
      '<span><small>'+say('Arena','Kenttä')+'</small>'+arena().name+'</span>'+svg('next')+'</button>';
  }
  function arenas(){
    const climbing=parent==='local'&&lobby.mode===3;
    const cards=Stages.map((s,i)=>{
      const {l,r}=s.decks[0];
      const map=s.decks.map(d=>'<rect x="'+(d.l-l)*180/(r-l)+'" y="'+(58+d.y*.106)+
        '" width="'+(d.r-d.l)*180/(r-l)+'" height="'+(d.y?4:6)+'"/>').join('');
      return '<button class="arenaCard" data-do="stage'+i+'" aria-pressed="'+(s===arena())+'">'+
        '<img alt="" data-scene="'+s.id+'"><span>'+s.name+'</span>'+
        (climbing?'<b>'+svg('flame')+(prefs.records?.[s.id]||0)+' m</b>':
          '<svg aria-hidden="true" viewBox="-4 0 188 68">'+map+'</svg>')+'</button>';
    }).join('');
    return layer(head(say('Choose arena','Valitse kenttä'))+
      '<div class="arenaGrid">'+cards+'</div><div class="arenaRules">'+(climbing?'':limit())+
      '<span>'+svg('flame')+(climbing?say('Endless climb · Best height per arena','Loputon nousu · Kenttäennätykset'):
        say('Lava rises when time runs out.','Laava nousee ajan päätyttyä.'))+'</span></div>');
  }
  const modeName=()=>[say('Free-for-all','Kaikki vastaan kaikki'),say('Teams','Joukkueet'),say('Co-op','Yhteispeli'),lavaName()][lobby.mode];
  const cpuName=()=>[say('Easy','Helppo'),say('Normal','Normaali'),say('Hard','Vaikea')][lobby.difficulty];
  const humanCount=ps=>ps.filter(p=>!p.cpu).length;
  const pid=(p,ps)=>ps.slice(0,ps.indexOf(p)+1).filter(u=>!u.cpu).length;
  const padStart=n=>prefs.pad?Math.min(n,prefs.pad)-1:Controls.padCount()>=n||n===1?0:1;
  const variant=(p,ps)=>ps.slice(0,ps.indexOf(p)).filter(q=>q.kind===p.kind).length;
  function controlsFor(i,n){
    const labels=lobby.mode===3?['A D · ↑ '+say('Space','Väli'),'← → · ↑ M','1 3 · ↑ Z','Num 4 6 · ↑ 0']:
      ['WASD · F G H','← ↑ ↓ → · J K L','1 2 3 4 · X C V','Num 4–8 · 1 2 3'];
    const k=(i-padStart(n)+n)%n;
    let label=i===0&&showTouch()?say('Touch','Kosketus'):labels[i];
    if(k<Controls.padCount())label=say('Pad ','Ohjain ')+(k+1)+' / '+label;
    return label;
  }
  function choose(){
    const {players,mode,stocks}=lobby;
    const climb=mode===3;
    let content=head(climb?lavaName():say('Local play','Lähipeli'),true)+'<div class="rulebar">'+
      pick('mode',modeName(),say('Mode','Pelimuoto'))+
      (climb?'<div class="peak">'+svg('flame')+say('Best','Ennätys')+' '+record()+' m</div>':
        pick('stocks',stocks,say('Lives','Henget'))+limit())+
      pick('difficulty',cpuName(),'CPU')+'</div><div class="roster">';
    for(let i=0;i<4;i++){
      const p=players[i];
      if(!p){
        content+='<div class="slot empty">'+button('add',say('Add player','Lisää pelaaja'),'add','plus')+(mode===2?'':button('addcpu',say('+ CPU','+ CPU'),'pick'))+'</div>';
        continue;
      }
      const col=View.colors[i];
      const id=p.cpu?'CPU '+(i+1):'P'+pid(p,players);
      const label=mode===1?' · '+(i%2?'B':'A'):'';
      const source=p.cpu?'CPU':say('Player','Pelaaja');
      const badge='<div class="slotActions">'+(i>0&&mode!==2?pick('source'+i,source):'')+
        (i>0&&(mode===2||players.length>2)?button('remove'+i,say('Remove','Poista'),'remove','plus',true):'')+'</div>';
      content+='<div class="slot" style="--color:'+col+';--glow:'+col+'46"><div class="hbox"><div class="id">'+id+label+'</div>'+badge+'</div>'+
        '<canvas data-kind="'+p.kind+'" data-variant="'+variant(p,players)+'" data-dir="'+(i%2?-1:1)+'"></canvas>'+
        '<button class="name" data-do="kind'+i+'" aria-label="'+say('Change fighter','Vaihda hahmo')+' '+id+'">'+svg('prev')+View.names[p.kind]+svg('next')+'</button>'+
        '<div class="slotControls">'+(p.cpu?cpuName():controlsFor(pid(p,players)-1,humanCount(players)))+'</div></div>';
    }
    const padText=say('First pad','Ohjain 1');
    const desc=[
      say('Last fighter standing wins.','Viimeinen taistelija voittaa.'),
      say('Team A vs Team B. Friendly fire is off.','A vastaan B. Omiin ei voi osua.'),
      say('Team up against two CPU fighters.','Taistelkaa yhdessä kahta tietokonevastustajaa vastaan.'),
      lavaRules()
    ][mode];
    const note=showTouch()&&humanCount(players)>1?say('P1 uses touch. Connect gamepads or a keyboard for other players.','P1 pelaa kosketuksella. Muut käyttävät ohjaimia tai näppäimistöä.'):'';
    content+='</div><div class="subline">'+desc+(note?'<br>'+note:'')+'</div><div class="bottomrow">'+
      (Controls.padCount()&&humanCount(players)>1?pick('pad','P'+(padStart(humanCount(players))+1),padText):
        button('defaults',say('Reset','Palauta'),'smallBtn'))+
      arenaButton()+(climb?button('fight',say('Climb!','Kiipeä!'),'major hot','flame'):
        major('fight',say('Fight!','Aloita!'),'play'))+'</div>';
    return layer(content);
  }
  function help(){
    const tag=say('How to play','Peliohjeet');
    return layer(head(tag)+'<div class="help"><div class="guide"><h3>'+svg('quick')+say('Knock them out','Pudota vastustajasi')+'</h3>'+
      '<p>'+say('Hits raise damage %. The higher it gets, the farther you fly. Knock rivals out of the arena to take a life. Last fighter or team standing wins.','Osumat kasvattavat vahinkoprosenttia. Mitä suurempi luku, sitä kauemmas lennät. Pudota vastustajat kentältä. Viimeinen jäljelle jäänyt taistelija tai joukkue voittaa.')+'</p>'+
      '<p>'+say('<strong>Lava mode.</strong> Hold jump to climb, then jump again in midair. Blue springs launch you higher. Knock rivals down as the lava accelerates. One touch eliminates you. Last survivor wins. Simultaneous falls are settled by peak height.',
        '<strong>Laava.</strong> Pidä hyppyä pohjassa ja hyppää uudelleen ilmassa. Siniset jouset lennättävät korkealle. Pudota muut kiihtyvään laavaan. Yksi osuma pudottaa pelistä. Viimeinen elossa voittaa. Tasatilanteessa korkein hyppy ratkaisee.')+'</p>'+
      '<p>'+say('<strong>Overtime in other modes.</strong> Lava rises when time runs out. Each burn adds 18% damage and launches you higher.','<strong>Muiden pelimuotojen jatkoaika.</strong> Ajan päätyttyä laava nousee. Jokainen osuma laavaan lisää vahinkoa 18 % ja lennättää sinut korkeammalle.')+'</p>'+
      '<p>'+say('<strong>Jump twice.</strong> Tap for a short hop. Down drops through a platform. Dodge just before a hit to slow time. Strike the arrow sign to reverse its direction.','<strong>Hyppää kahdesti.</strong> Napauta hypätäksesi matalalle. Alas pudottaa tason läpi. Viime hetken väistö hidastaa aikaa. Iske nuolikylttiä kääntääksesi sen.')+'</p>'+
      '<div class="bindings">'+['','P1','P2','P3','P4',
        say('Move','Liiku'),'W A S D','← ↑ ↓ →','1 2 3 4','Num 4 8 5 6',
        say('Jump','Hyppy'),say('Space','Väli'),'M','Z','Num 0',
        say('Attack','Isku'),'F','J','X','Num 1',
        say('Special','Erikois'),'G','K','C','Num 2',
        say('Dodge','Väistö'),'H','L','V','Num 3'
      ].map((v,i)=>i%5===0?'<b>'+v+'</b>':'<span>'+v+'</span>').join('')+'</div>'+
      '<p>'+say('<strong>Gamepad</strong> · Stick or D-pad to move, A to jump, X to attack, B for special, shoulder to dodge. Esc or Start pauses.','<strong>Ohjain</strong> · Liiku tatilla tai ristiohjaimella. A hyppää, X lyö, B tekee erikoisliikkeen. Väistä olkapainikkeella. Esc tai Start keskeyttää.')+'</p>'+
      (showTouch()?'<p>'+say('Touch controls P1. Use gamepads or a keyboard for other players.','Kosketus ohjaa pelaajaa 1. Muut pelaavat ohjaimilla tai näppäimistöllä.')+'</p>':'')+
      '</div><div class="helpGrid">'+
      '<div class="guide"><h3>K. Artio</h3><p>'+say('Swing the scythe to reflect bullets. Special spins. Attack with ↑ for a launcher or ↓ for a slam.','Heijasta luodit viikatteella. Erikoisliike pyöräyttää. Iske ylös tai alas suuntanapilla.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('hooks the ledge from below.','tarttuu reunaan alhaalta.')+'</p></div>'+
      '<div class="guide" style="border-color:var(--ice)"><h3 style="color:var(--ice)">Agentti Jotain</h3><p>'+say('Fire two shots per burst. Special punches and kicks. ↑ + Attack uppercuts. ↓ + Special smoke dashes.','Ammu kaksi luotia. Erikoisliike lyö ja potkaisee. ↑ + isku lyö ylös. ↓ + erikois tekee savusyöksyn.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('fires down to boost you up.','ampuu alas ja nostaa sinua.')+'</p></div></div></div>');
  }
  function offlineStatus(){
    if(Platform.status==='ready')return say('Ready for offline play','Voit pelata ilman verkkoyhteyttä.');
    if(Platform.status==='loading')return say('Saving the game for offline play…','Tallennetaan peliä laitteelle…');
    return say('Offline storage unavailable','Tallennustila ei ole käytettävissä');
  }
  function install(){
    const instructions=Platform.ios?
      say('Open this game in Safari. Tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.','Avaa peli Safarissa. Napauta <strong>Jaa</strong>, valitse <strong>Lisää Koti-valikkoon</strong> ja napauta <strong>Lisää</strong>.'):
      say('Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. If neither appears, open this page in Chrome or Edge.','Valitse selaimen valikosta <strong>Asenna sovellus</strong> tai <strong>Lisää aloitusnäyttöön</strong>. Jos kumpaakaan ei näy, avaa peli Chromessa tai Edgessä.');
    return layer(head(say('Install game','Asenna peli'))+
      '<div class="guide installGuide"><img src="assets/icon-192.png" width="112" height="112" alt="">'+
      '<div><h3>VÄISTÄ!</h3><p class="offline" role="status">'+offlineStatus()+'</p>'+
      (Platform.promptReady?major('prompt',say('Install','Asenna'),'install'):'<p>'+instructions+'</p>')+
      '</div></div>');
  }
  function settings(){
    const yes=say('On','Päällä'),no=say('Off','Pois');
    const row=(s,a,v)=>'<div class="optionRow">'+s+pick(a,v)+'</div>';
    const range=(name,label)=>'<label>'+label+'<input type="range" min="0" max="100" step="5" data-slider="'+name+'" value="'+Math.round(prefs[name]*100)+'"></label>';
    return layer(head(say('Settings','Asetukset'))+'<div class="options">'+
      range('music',say('Music','Musiikki'))+range('sound',say('Sound effects','Äänitehosteet'))+
      row(say('Mute','Mykistys'),'mute',prefs.mute?yes:no)+
      row(say('Screen shake','Ruudun tärinä'),'shake',prefs.shake?yes:no)+
      row(say('Reduced motion','Vähemmän liikettä'),'still',prefs.still?yes:no)+
      row(say('Touch controls','Kosketusohjaus'),'touch',prefs.touch==='auto'?'Auto':prefs.touch==='on'?yes:no)+
      row(say('Language','Kieli'),'language',prefs.lang==='fi'?'Suomi':'English')+
      (Platform.installable?row('VÄISTÄ!','install',say('Install game','Asenna peli')):Platform.installed?'<div class="offline" role="status">'+offlineStatus()+'</div>':'')+'</div>');
  }
  function pause(){
    return layer((Platform.showRotate?button('rotate',Platform.rotated()?say('Portrait','Pystytila'):say('Landscape','Vaakatila'),'turnBtn smallBtn','rotate'):'')+
      '<div class="stack"><h1>'+say('Paused','Tauko')+'</h1>'+
      major('resume',say('Resume','Jatka'),'play')+major('help',say('Controls','Ohjaus'),'help',true)+
      major('settings',say('Settings','Asetukset'),'settings',true)+
      major('restart',say('Restart','Uudelleen'),'quick',true)+
      button('title',say('Main menu','Päävalikko'),'smallBtn','back')+'</div>');
  }
  function end(){
    const winner=game.players.filter(p=>p.team===game.winner);
    const heading=game.winner<0?say('Draw!','Tasapeli!'):config.mode===2?(game.winner===0?say('Victory!','Voitto!'):say('Defeat','Häviö')):
      config.mode===1?say('Team ','Joukkue ')+(game.winner===0?'A':'B')+say(' wins!',' voitti!'):
      (winner[0].cpu?'CPU '+(winner[0].id+1):'P'+pid(winner[0],game.players))+say(' wins!',' voitti!');
    return layer('<div class="stack"><h1>'+heading+'</h1>'+
      (winner.length?'<div class="winners">'+winner.map((p,i)=>'<canvas data-kind="'+p.kind+'" data-variant="'+p.variant+'" data-dir="'+(i%2?-1:1)+'"></canvas>').join('')+'</div>':'')+
      (game.lavaMode?raceResults():'<div class="stats">'+[...game.players].sort((a,b)=>Number(b.team===game.winner)-Number(a.team===game.winner)||b.kos-a.kos).map(p=>
        '<div style="--color:'+View.colors[p.id]+'"><b>'+(p.cpu?'CPU '+(p.id+1):'P'+pid(p,game.players))+' · '+View.names[p.kind]+'</b><span>'+p.kos+' KO</span><span>'+p.dealt+'% '+say('dealt','tehty')+'</span><span>◆ '+p.stocks+'</span></div>').join('')+'</div>')+
      '<div class="hbox">'+major('restart',say('Rematch','Uusinta'),'quick')+major('local',say('Local play','Lähipeli'),'friends',true)+'</div>'+
      button('title',say('Main menu','Päävalikko'),'smallBtn','back')+'</div>');
  }
  function raceResults(){
    const time=p=>p.fellAt??game.tick;
    const ranking=[...game.players].sort((a,b)=>Number(b.team===game.winner)-Number(a.team===game.winner)||
      time(b)-time(a)||b.bestHeight-a.bestHeight);
    const best=game.newRecord?say('New best!','Uusi ennätys!'):say('Best','Ennätys');
    return '<div class="peak">'+svg('flame')+arena().name+' · '+best+' '+record()+' m</div>'+
      '<div class="stats raceStats">'+ranking.map(p=>
        '<div style="--color:'+View.colors[p.id]+'"><b>'+p.label+' · '+View.names[p.kind]+'</b>'+
        '<span>'+say('Peak','Huippu')+' '+View.metres(p.bestHeight)+' m</span><span>'+
        (time(p)/60).toFixed(1)+' s</span></div>').join('')+'</div>';
  }
  function renderUI(){
    const keep=ui.querySelector('.screen')?.scrollTop||0;
    const wasFocused=focused?.dataset.do;
    focused=null;
    ui.classList.toggle('lavaSetup',phase==='local'&&lobby.mode===3);
    if(phase==='match'){
      ui.innerHTML=button('pause',say('Pause','Tauko'),'pauseBtn smallBtn square'+(showTouch()?' mobile'+(game.players.length>2?' multi':''):''),'pause',true);
      $('#buttons').innerHTML=['jump','attack','special','dodge'].map((name,i)=>
        '<div class="touchKey" data-action="'+name+'">'+svg(name)+say(name,['hyppy','isku','erikois','väistö'][i])+'</div>').join('');
    }else{
      ui.innerHTML=({title,local:choose,arenas,help,settings,install,pause,end})[phase]();
      for(const img of ui.querySelectorAll('[data-scene]')){
        img.src=assetURL(Stages.find(s=>s.id===img.dataset.scene).art);
      }
      const section=ui.querySelector('.screen');
      if(section)section.scrollTop=keep;
      if(wasFocused)focusUI(ui.querySelector('[data-do="'+wasFocused+'"]'));
    }
  }
  function focusUI(el){
    if(!el)return;
    focused?.classList.remove('pad-focus');focused=el;
    el.classList.add('pad-focus'); el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});
  }
  function menu(key){
    if(phase==='loading'||active)return;
    const list=[...ui.querySelectorAll('button,input')];
    const current=focused||list.find(b=>b===document.activeElement);
    const main=list.find(b=>b.getAttribute('aria-pressed')==='true'||b.classList.contains('major'))||list.find(b=>b.tagName==='INPUT')||list[0];
    if(!main)return;
    if(key==='ok'){
      const chosen=current||main;
      if(chosen.tagName!=='INPUT')chosen.click();
      return;
    }
    const el=current||main,right=key==='right',left=key==='left';
    if(el.tagName==='INPUT'&&(right||left)){
      el.value=Number(el.value)+(right?5:-5);el.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    const pos=a=>{
      const r=a.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
      return Platform.rotated()?[cy,-cx]:[cx,cy];
    };
    const [x,y]=pos(el);
    const score=b=>{
      const [x2,y2]=pos(b);
      const dir=right?x2-x:left?x-x2:key==='up'?y-y2:y2-y;
      if(dir<3)return Infinity;
      return dir+Math.abs(right||left?y2-y:x2-x)*2.1;
    };
    const hit=list.filter(b=>score(b)<Infinity).sort((a,b)=>score(a)-score(b))[0];
    if(!hit&&phase==='help')ui.firstElementChild.scrollBy({top:key==='down'?150:-150,behavior:'smooth'});
    focusUI(hit||el);SFX.play('move');
  }
  function setPhase(name,newMatch=false){
    if(name==='title'||name==='local'){
      if(game?.lavaMode)SFX.climb(false);
      game=null;outro=intro=0;t=0;View.reset();
    }
    active=name==='match';phase=name;focused=null;
    const n=game?humanCount(game.players):1;
    Controls.activate(active,showTouch(),n,padStart(n),newMatch);
    SFX.mode(name==='match'?'match':name==='end'?'end':game?'pause':'menu');
    ui.innerHTML='';renderUI();
    last=performance.now();lag=0;
  }
  function match(opts){
    config=opts;
    game=new Arena(opts);
    if(game.lavaMode)SFX.climb(true);
    game.players.forEach(p=>{
      p.startStocks=p.stocks;
      p.label=p.cpu?'CPU '+(p.id+1):'P'+pid(p,game.players);
      p.variant=variant(p,game.players);
    });
    t=0;intro=132;outro=0;View.reset();
    setPhase('match',true);SFX.play('count');
    wipe.classList.remove('run');void wipe.offsetWidth;wipe.classList.add('run');
  }
  function start(quick){
    const choices=quick?[{kind:'artio'},{kind:'agent',cpu:true}]:lobby.players;
    const mode=quick?0:lobby.mode;
    const players=choices.map((p,id)=>({...p,id,team:mode===2?0:mode===1?id%2:id}));
    const stocks=mode===3?1:quick?3:lobby.stocks;
    if(mode===2){
      const size=players.length;
      for(const kind of ['artio','agent']){
        players.push({id:players.length,kind,cpu:true,team:1,stocks:Math.max(1,Math.ceil(stocks*size/2))});
      }
    }
    match({players,mode,stocks,difficulty:lobby.difficulty,stage:arena().id,seconds:lobby.seconds});
  }
  let installFrom;
  function back(){
    if(phase==='match'&&!outro){SFX.play('pause');setPhase('pause')}
    else if(phase==='pause'){SFX.play('resume');setPhase('match')}
    else if(phase==='install'){SFX.play('back');setPhase(installFrom)}
    else if(phase==='help'||phase==='settings'||phase==='arenas'){SFX.play('back');setPhase(parent)}
    else if(phase==='local'||phase==='end'){SFX.play('back');setPhase('title')}
  }
  function cycle(value,list){return list[(list.indexOf(value)+1)%list.length]}
  function action(cmd){
    if(cmd==='back'||cmd==='pause'||cmd==='resume')return back();
    SFX.play(['quick','lava','fight','restart','local'].includes(cmd)?'confirm':'move');
    const ps=lobby.players,i=+cmd.slice(-1);
    const add=cpu=>{if(ps.length<4)ps.push({kind:ps.length%2?'agent':'artio',cpu})};
    if(cmd==='quick')return start(true);
    if(cmd==='lava'||(cmd==='local'&&phase==='title')){
      // Remember the two rosters separately between matches.
      setups[lobby.mode===3?'lava':'local']=lobby;
      lobby=setups[cmd];
      return setPhase('local');
    }
    if(cmd==='fight')return start(false);
    if(cmd==='restart')return match(config);
    if(cmd==='help'||cmd==='settings'||cmd==='arenas'){parent=phase;return setPhase(cmd)}
    if(cmd.startsWith('stage')){
      prefs.stage=Stages[i].id;save();View.reset();
      return setPhase(parent);
    }
    if(cmd==='title'||cmd==='local')return setPhase(cmd);
    if(cmd==='full')return Platform.toggleFullscreen();
    if(cmd==='rotate')return Platform.landscape();
    if(cmd==='install'){installFrom=phase;return setPhase('install')}
    if(cmd==='prompt')return Platform.install();
    if(cmd.startsWith('kind'))ps[i].kind=ps[i].kind==='artio'?'agent':'artio';
    if(cmd.startsWith('remove'))ps.splice(i,1);
    if(cmd.startsWith('source'))ps[i].cpu=!ps[i].cpu;
    switch(cmd){
      case 'defaults':lobby=defaultLobby(lobby.mode===3);prefs.pad=0;prefs.stage=Stages[0].id;break;
      case 'mode':
        // Cycling modes keeps the current party, including any joined pads.
        if(lobby.mode>=2){
          setups[lobby.mode===3?'lava':'local']={...lobby,players:ps.map(p=>({...p}))};
        }
        lobby.mode=(lobby.mode+1)%4;
        if(lobby.mode===2){lobby.players=ps.filter(p=>!p.cpu)}
        else if(ps.length===1)add(true);
        if(lobby.mode===1&&ps.length===2){add(true);add(true)}
        break;
      case 'stocks':lobby.stocks=cycle(lobby.stocks,[1,2,3,4,5]);break;
      case 'time':lobby.seconds=cycle(lobby.seconds,[30,60,120,180,300]);break;
      case 'difficulty':lobby.difficulty=(lobby.difficulty+1)%3;break;
      case 'add':add(false);break;
      case 'addcpu':add(true);break;
      case 'mute':case 'shake':case 'still':prefs[cmd]=!prefs[cmd];break;
      case 'pad':prefs.pad=(padStart(humanCount(ps))+1)%humanCount(ps)+1;break;
      case 'language':prefs.lang=prefs.lang==='en'?'fi':'en';break;
      case 'touch':prefs.touch=cycle(prefs.touch,['auto','on','off']);break;
    }
    save();renderUI();
  }
  ui.addEventListener('pointerover',e=>{
    if(e.pointerType==='mouse'&&e.target.closest('button')&&!e.target.closest('button').contains(e.relatedTarget)){
      SFX.play('move',0,.47);focused?.classList.remove('pad-focus');focused=null;
    }
  });
  ui.addEventListener('input',e=>{
    const k=e.target.dataset.slider;
    if(k){prefs[k]=e.target.value/100;prefs.mute=false;save()}
  });
  ui.addEventListener('change',()=>{SFX.play('confirm');renderUI()});
  ui.addEventListener('click',e=>{
    const cmd=e.target.closest('button')?.dataset.do;
    if(cmd)action(cmd);
  });
  function fit(){
    View.resize();
    Controls.resize();
    painted=-1;
  }
  addEventListener('vaista:app',()=>{
    if(phase==='install'&&Platform.installed)setPhase(installFrom);
    else if(phase==='title'||phase==='pause'||phase==='install')renderUI();
    const note=ui.querySelector('.offline');
    if(note)note.textContent=offlineStatus();
  });
  // A phone can change usable height without firing orientationchange, for
  // example when Safari retracts its tab bar. Keep the same match and inputs.
  new ResizeObserver(fit).observe($('#stage'));
  window.addEventListener('resize',fit);
  matchMedia('(orientation: portrait)').addEventListener('change',()=>{Controls.clear();fit()});
  window.addEventListener('blur',()=>{Controls.clear();if(active&&!outro)back()});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&active&&!outro)back();
    SFX.mode(document.hidden?'hidden':game?(active?'match':phase==='end'?'end':'pause'):'menu');
    last=performance.now();lag=0;
  });
  window.addEventListener('pointerdown',e=>{
    if(!isTouch&&e.pointerType==='touch'){isTouch=true;if(active&&showTouch())setPhase('match')}
  });
  function step(){
    if(active||!game)t++;
    if(!active)return;
    if(intro){
      if([96,60].includes(--intro))SFX.play('count');
      if(intro===24)SFX.play('go');
      if(intro>=24){Controls.read(game.players);return}
    }
    if(outro){
      View.tick(game,true);
      if(++outro>60){SFX.play('win');setPhase('end')}
      return;
    }
    const previous=game.time;
    game.step(Controls.read(game.players));View.tick(game);
    if(game.lavaMode){
      if(game.tick%6===0)SFX.tempo(game.heat);
      if(game.done){
        const height=Math.max(0,...game.players.filter(p=>!p.cpu).map(p=>View.metres(p.bestHeight)));
        game.newRecord=height>record();
        if(game.newRecord){
          prefs.records={...prefs.records,[arena().id]:height};
          save();
        }
      }
    }
    if(previous!==game.time&&game.time>0&&game.time<=180&&game.time%60===0)SFX.play('warning');
    if(game.done)outro=1;
  }
  let lastCount=0,painted=-1;
  function loop(now){
    const delta=Math.min(100,Math.max(0,now-last));last=now;
    Controls.poll();
    if(Controls.padCount()!==lastCount){
      lastCount=Controls.padCount();
      if(phase==='local')renderUI();
      else if(active){
        const n=humanCount(game.players);
        Controls.activate(true,showTouch(),n,padStart(n));
      }
    }
    lag+=delta;
    while(lag>=1000/60){lag-=1000/60;step()}
    if(active||phase==='title'||painted!==phase||!game&&t%3===0){
      View.draw(game,{t,stage:arena(),previewLava:phase==='local'&&lobby.mode===3,touch:showTouch(),still:prefs.still,
        shakeOn:prefs.shake,teamMode:config?.mode===1||config?.mode===2,intro,outro,ended:active&&outro,lang:prefs.lang});
      painted=phase;
    }
    if(phase==='local'||phase==='end'){
      const clock=prefs.still?0:Math.floor(now*.06);
      for(const preview of ui.querySelectorAll('canvas'))View.model(preview,preview.dataset.kind,+preview.dataset.dir,clock,phase==='end');
    }
    requestAnimationFrame(loop);
  }
  async function boot(){
    save();Controls.setup(back,menu);
    await Promise.all([View.load(),...['Road','Torque','Body'].map(f=>document.fonts.load('32px '+f))]);
    setPhase('title');$('#load').hidden=true;requestAnimationFrame(loop);
  }
  boot().catch(err=>{
    console.error(err);$('#load').innerHTML='<button onclick="location.reload()">Reload / Yritä uudelleen</button>';
  });
})();
