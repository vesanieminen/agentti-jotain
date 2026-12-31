/* VÄISTÄ! — match flow, couch lobby and the two-language arcade UI. */
(() => {
  'use strict';
  const $=q=>document.querySelector(q);
  const ui=$('#ui'),wipe=$('#wipe');
  let phase='loading',parent='title',game=null,config,intro=0,outro=0,active=false,t=0,last=0,lag=0,focused=null;
  let isTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  let prefs={music:.55,sound:.8,lang:'en',shake:true,mute:false,touch:'auto',still:matchMedia('(prefers-reduced-motion: reduce)').matches};
  const defaultLobby=climbing=>({mode:climbing?3:0,stocks:3,seconds:120,difficulty:1,
    players:[{kind:'artio',cpu:false},{kind:'agent',cpu:climbing}]});
  const setups={local:defaultLobby(false),lava:defaultLobby(true)};
  let lobby=setups.local;
  try{Object.assign(prefs,JSON.parse(localStorage.getItem('vaista.config.v1')||'{}'))}catch{}
  // An old couch setup must not redirect a new session's first controller to P2.
  delete prefs.pad;
  let padFrom='title',keyFrom='title',touchFrom='title';
  const roster=Object.keys(View.names);
  let slot=0;
  if(prefs.lavaSolo)setups.lava.players=[{kind:roster.includes(prefs.soloKind)?prefs.soloKind:'artio',cpu:false}];
  const solo=()=>lobby.mode===3&&lobby.players.length===1;
  const heightText=peak=>Number((peak/40).toFixed(1))+' m';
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
    touch:'M8 3h2V1h3v2h2v8h2V9h2v2h2v2h2v6h-2v3h-2v2H9v-2H7v-2H5v-2H3v-2H1v-3h2v-2h3v2h2zM2 4h3V2H2zM0 6h3v3H0zm17-4h3v2h-3zm2 4h3v3h-3z',
    stick:'M9 1h6v2h2v2h2v6h-2v2h-3v4h5v2h3v4H2v-4h3v-2h5v-4H7v-2H5V5h2V3h2z',
    undo:'M10 2L0 11l10 9v-6h5v1h2v2h1v5h5v-6h-1v-3h-2v-2h-2V9h-3V8h-5z',
    minus:'M2 10h20v4H2z',
    keyboard:'M2 4h20v2h2v12h-2v2H2v-2H0V6h2zM3 7v2h2V7zm4 0v2h2V7zm4 0v2h2V7zm4 0v2h2V7zm4 0v2h2V7zM3 11v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zM6 15v2h12v-2z',
    pad:'M4 4h16v2h2v4h1v5h1v5h-5v-2h-2v-2H7v2H5v2H0v-5h1v-5h1V6h2zM6 7h2v2h2v2H8v2H6v-2H4V9h2zM14 10h2v2h-2zM17 7h2v2h-2z',
    crown:'M1 4h3v3h3v3h2V7h1V4h1V2h2v2h1v3h1v3h2V7h3V4h3v6h-1v5h-1v2H3v-2H2v-5H1zm2 15h18v3H3z',
    lock:'M4 10h2V5h2V3h8v2h2v5h2v12H4zm5 0h6V6H9zm2 3v5h2v-5z',
    clock:'M6 2h12v2h2v2h2v12h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2zm2 3v2H5v10h3v2h8v-2h3V7h-3V5zm3 2h2v5h4v2h-6z',
    trophy:'M5 2h14v2h4v7h-2v2h-4v2h-3v4h4v3H6v-3h4v-4H7v-2H3v-2H1V4h4zm0 5H3v3h2zm14 0v3h2V7z',
    share:'M15 2h7v7h-7V8l-6 3v2l6 3v-1h7v7h-7v-3l-7-4H2V9h6l7-4z',
    copy:'M3 2h13v3H6v12H3zm5 5h13v15H8zm3 3v9h7v-9z',
    refresh:'M2 8h2V5h3V3h9v2h2l4-4v10H12l3-3V7H8v2H6v6h2v2h8v-2h2v-2h4v4h-2v2h-3v2H7v-2H4v-3H2z',
    trash:'M9 2h6v2h6v3H3V4h6zM5 9h14v13H5zm3 2v8h2v-8zm6 0v8h2v-8z',
    ghost:'M2 23V7h2V4h3V2h10v2h3v3h2v16h-4v-3h-4v3h-4v-3H6v3zM6 9v5h4V9zm8 0v5h4V9z',
    check:'M2 13l4-4 4 4L19 3l4 4-13 14z',
    grid:'M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z',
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
    block:'M12 1l10 4v7l-2 5-8 6-8-6-2-5V5zm0 3L5 7v5l2 4 5 4 5-4 2-4V7zm0 3v10l-3-2-2-4V8z',
    dodge:'M0 4h6l8 8-8 8H0l8-8zm10 0h6l8 8-8 8h-6l8-8z'
  };
  const svg=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="'+path[name]+'"/></svg>';
  function button(action,label,cls='smallBtn',icon='',noText=false){
    return '<button type="button" class="'+cls+'" data-do="'+action+'" aria-label="'+label+'"'+(noText?' title="'+label+'"':'')+'>'+(icon?svg(icon):'')+(noText?'':'<span>'+label+'</span>')+'</button>';
  }
  const sq=(action,label,icon=action)=>button(action,label,'smallBtn square',icon,true);
  const major=(action,label,icon,alt=false)=>button(action,label,'major'+(alt?' alt':''),icon);
  const pick=(action,value,label='')=>'<button class="pick" data-do="'+action+'">'+(label?'<span>'+label+'</span>':'')+value+svg('next')+'</button>';
  const padButton=()=>button('pads',say('Gamepads','Ohjaimet'),'smallBtn padLaunch','pad');
  const keyButton=()=>button('keys',say('Keyboard','Näppäimistö'),'smallBtn keyLaunch','keyboard');
  const inputTools=()=>'<div class="inputTools">'+((isTouch||showTouch())?
    button('touchLayout',say('Touch','Kosketus'),'smallBtn touchLaunch','touch'):'')+keyButton()+padButton()+'</div>';
  const head=(label,help=false)=>'<div class="head">'+button('back',say('Back','Takaisin'),'smallBtn','back')+'<h1>'+label+'</h1>'+(help?'<div class="headTools">'+
    sq('keys',say('Keyboard','Näppäimistö'),'keyboard')+padButton()+sq('help',say('Controls','Ohjaus'))+'</div>':'<div class="spacer"></div>')+'</div>';
  const layer=content=>'<section class="screen">'+content+'</section>';
  let rival=null,weekly=false,shownWeek=0;
  const soloWeek=()=>solo()&&weekly?Season.current():0;
  const online=LavaOnline({ui,say,button,svg,layer,setPhase,renderUI,goSolo,heightText});
  function goSolo(stage,run,week=0){
    if(lobby.mode!==3){setups.local=lobby;lobby=setups.lava}
    if(!solo())lobby.rivals=lobby.players.splice(1);
    weekly=!!week;rival=run;prefs.stage=stage.id;prefs.lavaSolo=true;prefs.lavaWeekly=weekly;
    prefs.soloKind=lobby.players[0].kind;
    save();setPhase('local');
  }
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
    return logo+inputTools()+'<div class="mainrow">'+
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
        (climbing?'<b>'+(solo()?svg(weekly?'crown':'ghost')+heightText(SoloRun.best(s.id,soloWeek())?.peak||0):
          svg('flame')+(prefs.records?.[s.id]||0)+' m')+'</b>':
          '<svg aria-hidden="true" viewBox="-4 0 188 68">'+map+'</svg>')+'</button>';
    }).join('');
    return layer(head(say('Choose arena','Valitse kenttä'))+
      '<div class="arenaGrid">'+cards+'</div><div class="arenaRules">'+(climbing?'':limit())+
      '<span>'+svg('flame')+(climbing?solo()?weekly?say('Weekly best per arena','Viikon kenttäennätykset'):say('Solo · Best height per arena','Yksinpeli · Kenttäennätykset'):
        say('Endless climb · Best height per arena','Loputon nousu · Kenttäennätykset'):
        say('Lava rises when time runs out.','Laava nousee ajan päätyttyä.'))+'</span></div>');
  }
  const modeName=()=>[say('Free-for-all','Kaikki vastaan kaikki'),say('Teams','Joukkueet'),say('Co-op','Yhteispeli'),lavaName()][lobby.mode];
  const cpuName=()=>[say('Easy','Helppo'),say('Normal','Normaali'),say('Hard','Vaikea')][lobby.difficulty];
  const humanCount=ps=>ps.filter(p=>!p.cpu).length;
  const pid=(p,ps)=>ps.slice(0,ps.indexOf(p)+1).filter(u=>!u.cpu).length;
  const padAccess=()=>'<a class="padAccess" href="https://vesanieminen.github.io/agentti-jotain/" target="_blank" rel="noopener">'+
    svg('pad')+say('Gamepad unavailable here. Open game in a new tab ↗','Ohjain ei ole käytössä täällä. Avaa peli uuteen välilehteen ↗')+'</a>';
  const setup=GamepadSetup({ui,say,button,svg,layer,padAccess,back,menu,focusUI});
  const keyboard=KeyboardSetup({ui,say,button,svg,layer,focusUI});
  const layout=TouchEditor({ui,say,button,svg});
  function padGuide(){
    return '<div class="padGuide">'+svg('pad')+'<b>'+svg('prev')+svg('next')+'</b><span>'+say('Fighter','Hahmo')+
      '</span><b>A</b><span>'+say('Roster','Hahmot')+'</span><b>↑ ↓</b><span>'+say('Menu','Valikko')+'</span><b>START</b><span>'+
      (lobby.mode===3?say('Climb','Kiipeä'):say('Fight','Aloita'))+'</span></div>';
  }
  function padStatus(){
    const status=ui.querySelector('.padLaunch');
    if(!status)return;
    const count=Controls.padCount();
    const text=status.querySelector('span');
    status.dataset.count=text.dataset.count=count||'';
    status.title=count+' '+say('connected','yhdistetty');
  }
  const variant=(p,ps)=>ps.slice(0,ps.indexOf(p)).filter(q=>q.kind===p.kind).length;
  function controlsFor(i){
    const index=Controls.seats()[i];
    if(index!=null)return '<span class="padTag">'+svg('pad')+say('Pad ','Ohjain ')+Controls.padNumber(index)+'</span> LB / RB';
    return i===0&&showTouch()?say('Touch','Kosketus'):'<span class="keyHint">'+keyboard.hint(i,lobby.mode===3)+'</span>';
  }
  function fighterCards(selected){
    const traits=[say('Scythe · Reflect','Viikate · Heijastus'),say('Pistol · Jet boost','Pistooli · Suihkuhyppy'),
      say('Skates · Bolt','Luistimet · Salama'),say('Frost · Counter','Jää · Vastaisku'),
      say('Yo-yo · Reel in','Jojo · Veto'),say('Guitar · Shockwave','Kitara · Paineaalto')];
    return '<div class="roster cast">'+roster.map((kind,i)=>{
      const color=['#ff8b23','#56baff','#4afad7','#ff6570','#9afb4f','#6c93ff'][i];
      const current=selected===kind;
      return '<button class="slot candidate" data-do="choose'+i+'" aria-pressed="'+current+'" style="--color:'+color+';--glow:'+color+'46">'+
        '<span class="castTag">'+(current?svg('check')+say('Selected','Valittu'):'0'+(i+1))+'</span>'+
        '<canvas data-kind="'+kind+'" data-variant="0" data-dir="'+(i<3?1:-1)+'"></canvas>'+
        '<span class="name">'+View.names[kind]+'</span><span class="slotControls"><span>'+
          traits[i].replace(' · ','</span><span>')+'</span></span></button>';
    }).join('')+'</div>';
  }
  function picker(){
    const p=lobby.players[slot];
    const name=p.cpu?'CPU '+(slot+1):'P'+pid(p,lobby.players);
    return layer(head(say('Choose fighter','Valitse hahmo'))+
      '<h3 class="who" style="color:'+View.colors[slot]+'">'+name+'</h3>'+fighterCards(p.kind)+
      '<div class="picks" aria-live="polite"></div>');
  }
  function lavaControls(){
    const single=solo(),on=prefs.ghost!==false;
    const tab=(cmd,text,active,icon)=>'<button class="raceTab" data-do="'+cmd+'" aria-pressed="'+active+'">'+svg(icon)+text+'</button>';
    return '<div class="raceTabs">'+tab('solo',say('Solo','Yksin'),single&&!weekly,'ghost')+
      tab('weekly',say('Weekly','Viikko'),single&&weekly,'crown')+
      tab('versus',say('Versus','Kisa'),!single,'friends')+'</div>'+
      (rival?button('leaveRace',say('Exit race','Lopeta kisa'),'smallBtn rivalExit','back'):
        single?'<button class="pick ghostSwitch" data-do="ghost" aria-pressed="'+on+'">'+say('Ghost','Haamu')+
        '<b>'+(on?say('On','Päällä'):say('Off','Pois'))+'</b></button>':pick('difficulty',cpuName(),'CPU'));
  }
  function soloLobby(content){
    shownWeek=soloWeek();
    const record=SoloRun.best(arena().id,shownWeek);
    const status=rival?
      '<strong class="rivalGoal">'+svg('ghost')+rival.name+' · '+say('Beat ','Ylitä ')+heightText(rival.peak)+'</strong>'+
      View.names[rival.kind]+' · '+(rival.tape.length/60).toFixed(1)+' s':
      record?
      '<strong>'+svg(weekly?'crown':'ghost')+(weekly?say('This week','Viikon paras'):say('Best','Ennätys'))+' '+heightText(record.peak)+' · '+View.names[record.kind]+'</strong>'+
      (prefs.ghost===false?say('Ghost hidden','Haamu piilotettu'):weekly?'':say('Race your best run','Kisaa ennätystäsi vastaan')):
      weekly?say('Same course for everyone. Post a top 3 score to win a crown.','Kaikille sama reitti. Julkaise tulos ja yllä kolmen parhaan joukkoon voittaaksesi kruunun.'):
      say('Climb as high as you can. Your best run becomes your ghost.','Kiipeä niin korkealle kuin pystyt. Ennätyksesi tallentuu haamuksi.');
    return layer(content+fighterCards(lobby.players[0].kind)+
      '<div class="subline soloStatus">'+status+
      (weekly||record&&!rival?'<div class="hbox">'+(record&&!rival?online.buttonShare():'')+
        (weekly?online.buttonRewards():'')+'</div>':'')+'</div>'+
      '<div class="bottomrow soloBottom">'+online.buttonBoard()+arenaButton()+
      (rival?button('fight',say('Race!','Kisaa!'),'major raceNow','ghost'):
        button('fight',say('Climb!','Kiipeä!'),'major hot','flame'))+'</div>');
  }
  function choose(){
    const {players,mode,stocks}=lobby;
    const climb=mode===3;
    let content=head(rival?say('Ghost challenge','Haamuhaaste'):weekly?say('Weekly Lava','Viikkolaava'):climb?lavaName():say('Local play','Lähipeli'),true)+'<div class="rulebar">'+
      pick('mode',modeName(),say('Mode','Pelimuoto'))+
      (climb?lavaControls():pick('stocks',stocks,say('Lives','Henget'))+limit()+pick('difficulty',cpuName(),'CPU'))+'</div>';
    if(solo())return soloLobby(content);
    content+='<div class="roster">';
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
        (i>0&&(climb||mode===2||players.length>2)?button('remove'+i,say('Remove','Poista'),'remove','plus',true):'')+'</div>';
      content+='<div class="slot" style="--color:'+col+';--glow:'+col+'46"><div class="hbox"><div class="id">'+id+label+'</div>'+badge+'</div>'+
        '<button class="model" data-do="cast'+i+'" aria-label="'+say('Choose fighter','Valitse hahmo')+' '+id+'">'+
        '<canvas data-kind="'+p.kind+'" data-variant="'+variant(p,players)+'" data-dir="'+(i%2?-1:1)+'"></canvas>'+svg('grid')+'</button>'+
        '<div class="name">'+button('prev'+i,say('Previous fighter','Edellinen hahmo')+' '+id,'step','prev',true)+
        button('kind'+i,View.names[p.kind],'cycle')+button('next'+i,say('Next fighter','Seuraava hahmo')+' '+id,'step','next',true)+'</div>'+
        '<div class="slotControls">'+(p.cpu?cpuName():controlsFor(pid(p,players)-1))+'</div></div>';
    }
    const desc=[
      say('Last fighter standing wins.','Viimeinen taistelija voittaa.'),
      say('Team A vs Team B. Friendly fire is off.','A vastaan B. Omiin ei voi osua.'),
      say('Team up against two CPU fighters.','Taistelkaa yhdessä kahta tietokonevastustajaa vastaan.'),
      lavaRules()
    ][mode];
    const note=Controls.unavailable()?padAccess():Controls.padCount()?padGuide():desc;
    const reset=say('Reset','Palauta');
    const resetButton=climb?sq('defaults',reset,'refresh'):button('defaults',reset,'smallBtn');
    content+='</div><div class="subline">'+note+'</div>'+
      (climb&&record()?'<div class="peak lobbyBest">'+svg('flame')+say('Best','Ennätys')+' '+record()+' m</div>':'')+'<div class="bottomrow">'+
      (climb?'<div class="lavaTools">'+resetButton+online.buttonBoard()+'</div>':resetButton)+
      arenaButton()+(climb?button('fight',say('Climb!','Kiipeä!'),'major hot','flame'):
        major('fight',say('Fight!','Aloita!'),'play'))+'</div>';
    return layer(content);
  }
  function itemGuide(){
    const info={
      super:say('Press Special without ↑ or ↓ to KO the nearest vulnerable rival. Two drops at most per match.',
        'Paina erikoisliikettä ilman suuntia ↑ ja ↓. Lähin suojaton vastustaja menettää hengen. Enintään kaksi per ottelu.'),
      hammer:say('Hold Attack to keep swinging.','Pidä isku pohjassa ja heiluta vasaraa.'),
      heart:say('Heal 45% and restore air moves.','Paranna 45 % ja palauta ilmaliikkeet.'),
      boots:say('Run faster and jump higher.','Juokse nopeammin ja hyppää korkeammalle.'),
      shield:say('Block three hits.','Torju kolme osumaa.'),
      rocket:say('Fire homing rockets automatically.','Ammu automaattisesti hakeutuvia raketteja.'),
      storm:say('Zap nearby rivals with lightning.','Iske salamalla lähellä oleviin vastustajiin.'),
      frost:say('Slow enemies with each hit.','Hidasta vihollista joka osumalla.'),
      magnet:say('Pull in rivals and reflect shots.','Vedä vastustajia lähelle ja heijasta ammukset.'),
      fury:say('Deal 50% more damage and launch rivals farther.','Tee 50 % enemmän vahinkoa ja lennätä vastustajia kauemmas.')
    };
    return '<div class="guide drops"><h3>'+svg('special')+say('Power-ups','Tehosteet')+'</h3><p>'+
      say('Grab a drop every 15–30 seconds in battles and Lava Versus. Each replaces your current item. Hearts heal you for free, and a Super stays until used or KO’d.',
        'Otteluissa ja Laava-kisassa ilmestyy tehoste 15–30 sekunnin välein. Uusi korvaa edellisen. Sydän vain parantaa, ja Super säilyy käyttöön tai putoamiseen asti.')+
      '</p><div class="itemList">'+Object.entries(info).map(([kind,description])=>{
        const time=Arena.items[kind]/60;
        return '<div><canvas width="63" height="63" data-item="'+kind+'"></canvas><div><strong style="color:'+PowerArt.color(kind)+'">'+
          say(...View.items[kind])+(time?' · '+time+' s':'')+'</strong><br>'+description+'</div></div>';
      }).join('')+'</div></div>';
  }
  function help(){
    const tag=say('How to play','Peliohjeet');
    return layer(head(tag)+'<div class="help"><div class="guide"><h3>'+svg('quick')+say('Knock them out','Pudota vastustajasi')+'</h3>'+
      '<p>'+say('<strong>Choose a fighter.</strong> Tap a portrait or use the arrows. Each pad changes its own fighter with left/right, LB/RB or X/Y. Press A to open the roster or confirm, Start to fight.',
        '<strong>Valitse hahmo.</strong> Napauta kuvaa tai käytä nuolia. Vaihda omaa hahmoasi ohjaimen sivusuunnilla tai painikkeilla LB/RB tai X/Y. A avaa hahmot tai vahvistaa valinnan. Start aloittaa ottelun.')+'</p>'+
      '<p>'+say('<strong>Block.</strong> Hold a trigger or the shield button on the ground. Release to recharge. Jump or dodge to escape. Hits shrink your shield faster. If it breaks, you’re stunned for 1.2 seconds. Supers and lava go through it.',
        '<strong>Torju.</strong> Pidä liipaisinta tai kilpipainiketta pohjassa maassa. Vapauta ladataksesi kilven. Voit hypätä tai väistää suojasta. Osumat kuluttavat kilpeä. Sen murtuessa tainnut 1,2 sekunniksi. Super ja laava läpäisevät kilven.')+'</p>'+
      '<p>'+say('Hits raise damage %. The higher it gets, the farther you fly. Knock rivals out of the arena to take a life. Last fighter or team standing wins.','Osumat kasvattavat vahinkoprosenttia. Mitä suurempi luku, sitä kauemmas lennät. Pudota vastustajat kentältä. Viimeinen jäljelle jäänyt taistelija tai joukkue voittaa.')+'</p>'+
      '<p>'+say('<strong>Lava mode.</strong> Hold jump to climb, then jump again in midair. Blue springs launch you higher. Knock rivals down as the lava accelerates. One touch eliminates you. Last survivor wins. Simultaneous falls are settled by peak height.',
        '<strong>Laava.</strong> Pidä hyppyä pohjassa ja hyppää uudelleen ilmassa. Siniset jouset lennättävät korkealle. Pudota muut kiihtyvään laavaan. Yksi osuma pudottaa pelistä. Viimeinen elossa voittaa. Tasatilanteessa korkein hyppy ratkaisee.')+'</p>'+
      '<p>'+say('<strong>Lava · Solo.</strong> Pick a fighter and climb alone. Each arena remembers your best solo climb here. Race the blue ghost on the same route. The gold line marks your record, and the gap compares your peak with the ghost at the same time. Turn Ghost off to hide the replay and keep recording.',
        '<strong>Laava · Yksin.</strong> Valitse hahmo ja kiipeä yksin. Jokaisen kentän paras nousu tallentuu tälle laitteelle. Kisaa sinistä haamua vastaan samalla reitillä. Kultaviiva näyttää ennätyksesi. Erotus vertaa sinun ja haamun korkeimpia kohtia samalla hetkellä. Voit piilottaa haamun menettämättä tallennusta.')+'</p>'+
      '<p>'+say('<strong>Weekly Lava.</strong> Everyone gets the same route in each arena. Use Post best before Monday 00:00 UTC. The top three in each arena earn a crown and trail. Open Rewards in this browser to collect and equip them for P1. Post separately on the all-time board.',
        '<strong>Viikkolaava.</strong> Reitti on kaikille sama. Julkaise viikon paras tulos ennen maanantaita klo 00.00 UTC. Joka kentän kolme parasta saavat kruunun ja vanan. Valitse Palkinnot tässä selaimessa ja ota palkinto käyttöön pelaajalle 1. Julkaise kaikkien aikojen tulos erikseen.')+'</p>'+
      '<p>'+say('<strong>Ghost races.</strong> Open Leaderboard to post a solo best or race a pink ghost on its route. Climb past the flag to win. Challenge makes a link to your best run without posting it.',
        '<strong>Haamukisat.</strong> Julkaise yksinpelin ennätys tulostaululla tai kisaa pinkkiä haamua vastaan sen reitillä. Voitat kiipeämällä lipun yli. Haasta-painike luo linkin ennätykseesi ilman julkaisua.')+'</p>'+
      '<p>'+say('<strong>Overtime in other modes.</strong> Lava rises when time runs out. Each burn adds 18% damage and launches you higher.','<strong>Muiden pelimuotojen jatkoaika.</strong> Ajan päätyttyä laava nousee. Jokainen osuma laavaan lisää vahinkoa 18 % ja lennättää sinut korkeammalle.')+'</p>'+
      '<p>'+say('<strong>Jump twice.</strong> Tap for a short hop. Down drops through a platform. Dodge just before a hit to slow time. Strike the arrow sign to reverse its direction.','<strong>Hyppää kahdesti.</strong> Napauta hypätäksesi matalalle. Alas pudottaa tason läpi. Viime hetken väistö hidastaa aikaa. Iske nuolikylttiä kääntääksesi sen.')+'</p>'+
      '<p>'+say('<strong>Keyboard.</strong> Select a player and an action, then press or tap a key. Each layout saves in this browser. Esc always pauses.',
        '<strong>Näppäimistö.</strong> Valitse pelaaja ja toiminto, sitten paina tai napauta näppäintä. Asetukset tallentuvat selaimeen. Esc keskeyttää pelin aina.')+'</p>'+
      keyButton()+keyboard.table()+
      '<p>'+say('<strong>Gamepad.</strong> Open <strong>Gamepads</strong> to test controls and assign P1–P4. In Auto, the first active pad gets P1. Press View/Select in the lobby to claim P1 again. By default, use the stick or D-pad to move, A or Y to jump, X to attack and B for Special. Hold LT/RT to block. Tap LB/RB to dodge. Esc or Start pauses.',
        '<strong>Ohjain.</strong> Testaa painikkeet ja valitse pelaaja (P1–P4) kohdasta <strong>Ohjaimet</strong>. Automaattitilassa ensimmäisenä käytetty ohjain saa paikan P1. Ota P1 takaisin painamalla aulassa View/Select. Oletuksena liikut tatilla tai ristiohjaimella. A tai Y hyppää, X lyö ja B tekee erikoisliikkeen. Torju pitämällä LT/RT pohjassa. Väistä painamalla LB/RB. Esc tai Start keskeyttää.')+'</p>'+
      '<p>'+say('<strong>Remap</strong> changes match controls for one pad. Select a binding and press the new button. Changes save automatically in this browser. Menu controls stay the same.',
        '<strong>Muokkaa</strong> vaihtaa yhden ohjaimen pelipainikkeita. Valitse toiminto ja paina uutta painiketta. Muutokset tallentuvat selaimeen automaattisesti. Valikkojen ohjaus ei muutu.')+'</p>'+
      (Controls.unavailable()?padAccess():'')+
      (showTouch()?'<p>'+say('Touch controls P1. Choose P2 under Gamepads for a friend on a controller. Open Touch to move and resize controls separately for portrait and landscape.','Kosketus ohjaa pelaajaa 1. Valitse kaverin ohjaimelle P2 kohdasta Ohjaimet. Kohdassa Kosketus voit siirtää ja muuttaa painikkeiden kokoa erikseen pysty- ja vaakatilassa.')+'</p>':'')+
      '</div>'+itemGuide()+'<div class="helpGrid">'+
      '<div class="guide" style="border-color:#9afb4f"><h3 style="color:#9afb4f">Roni</h3><p>'+say('Hit with the tip of your yo-yo for extra damage. Special reels in a rival. ↓ + Special spins the yo-yo to reflect shots.',
        'Osu jojon kärjellä kovempaa. Erikoisliike vetää vastustajan luoksesi. ↓ + erikois pyörittää jojoa ja heijastaa ammukset.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('slingshots you skyward.','linkoaa sinut taivaalle.')+'</p></div>'+
      '<div class="guide" style="border-color:#80a8ff"><h3 style="color:#80a8ff">Toni</h3><p>'+say('Bash with the guitar. ↓ + Attack slides under shots. Special blasts a power chord. ↓ + Special slams both sides.',
        'Lyö kitaralla. ↓ + isku liukuu luotien alta. Erikoisliike ampuu soinnun. ↓ + erikois iskee molemmille puolille.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('launches a guitar uppercut.','nostaa sinut kitarakoukulla.')+'</p></div>'+
      '<div class="guide"><h3>K. Artio</h3><p>'+say('Swing the scythe to reflect bullets. Special spins. Attack with ↑ for a launcher or ↓ for a slam.','Heijasta luodit viikatteella. Erikoisliike pyöräyttää. Iske ylös tai alas suuntanapilla.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('hooks the ledge from below.','tarttuu reunaan alhaalta.')+'</p></div>'+
      '<div class="guide" style="border-color:var(--ice)"><h3 style="color:var(--ice)">Agentti Jotain</h3><p>'+say('Fire two shots per burst. Special punches and kicks. ↑ + Attack uppercuts. ↓ + Special smoke dashes.','Ammu kaksi luotia. Erikoisliike lyö ja potkaisee. ↑ + isku lyö ylös. ↓ + erikois tekee savusyöksyn.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('fires down to boost you up.','ampuu alas ja nostaa sinua.')+'</p></div>'+
      '<div class="guide" style="border-color:#4afad7"><h3 style="color:#4afad7">Kipinä</h3><p>'+say('Kick on skates. ↑ + Attack flips upward. ↓ + Attack dives and rebounds on a hit. Special dashes under bullets. ↓ + Special clears shots with a pulse.',
        'Potkaise luistimilla. ↑ + isku tekee voltin. ↓ + isku syöksyy alas ja ponnahtaa osumasta. Erikoisliike syöksyy luotien ali. ↓ + erikois tuhoaa ammukset sähköpulssilla.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('zigzags up in a lightning bolt.','nousee ylös salaman tavoin.')+'</p></div>'+
      '<div class="guide" style="border-color:#ff6570"><h3 style="color:#ff6570">Karhu</h3><p>'+say('Swing a heavy gauntlet or launch with ↑ + Attack. ↓ + Attack stomps both sides on landing. Special fires ice. Time ↓ + Special to counter a hit or reflect a shot.',
        'Lyö teräsnyrkillä tai suuntaa isku ylös. ↓ + isku tömähtää maahan ja osuu molemmin puolin. Erikoisliike ampuu jäätä. Ajoita ↓ + erikois vastaiskuun tai heijasta ammus.')+'</p><p><strong>↑ + '+say('Special','Erikois')+'</strong> '+say('leaps with a frosty uppercut.','nostaa sinut jääkoukulla.')+'</p></div></div></div>');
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
      row(say('Touch layout','Kosketusasettelu'),'touchLayout',say('Edit','Muokkaa'))+
      row(say('Keyboard','Näppäimistö'),'keys',say('Set up','Määritä'))+
      row(say('Gamepads','Ohjaimet'),'pads',say('Set up','Määritä'))+
      row(say('Language','Kieli'),'language',prefs.lang==='fi'?'Suomi':'English')+
      (Platform.installable?row('VÄISTÄ!','install',say('Install game','Asenna peli')):Platform.installed?'<div class="offline" role="status">'+offlineStatus()+'</div>':'')+'</div>');
  }
  function pause(){
    return layer((Platform.showRotate?button('rotate',Platform.rotated()?say('Portrait','Pystytila'):say('Landscape','Vaakatila'),'turnBtn smallBtn','rotate'):'')+
      '<div class="stack"><h1>'+say('Paused','Tauko')+'</h1>'+
      major('resume',say('Resume','Jatka'),'play')+major('help',say('Controls','Ohjaus'),'help',true)+
      major('settings',say('Settings','Asetukset'),'settings',true)+
      major('restart',say('Restart','Uudelleen'),'quick',true)+
      button('title',say('Main menu','Päävalikko'),'smallBtn','back')+'</div>'+inputTools());
  }
  function end(){
    if(game.solo)return soloResults();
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
  function soloResults(){
    const p=game.players[0],best=SoloRun.best(game.stage.id,game.run.week);
    const goal=game.run.rival;
    const label=goal?(p.bestHeight>goal.peak?say('Ghost beaten!','Haamu voitettu!'):
      p.bestHeight===goal.peak?say('Tie!','Tasapeli!'):say('Ghost wins','Haamu voitti')):
      game.run.week?(game.run.weeklyRecord?say('Weekly best!','Viikon paras!'):say('Weekly Lava','Viikkolaava')):
      game.newRecord?say('New best!','Uusi ennätys!'):say('Solo climb','Yksinpeli');
    const note=game.run.sessionOnly?say('Storage unavailable · Ghost saved for this session','Tallennustila ei käytössä · Haamu säilyy tämän istunnon'):
      game.run.expired?say('Week closed','Viikko päättyi'):
      game.run.week&&best?say('Weekly best','Viikon paras')+' '+heightText(best.peak):
      game.newRecord?(goal?say('New best!','Uusi ennätys!'):say('Ghost saved','Haamu tallennettu')):best?say('Best','Ennätys')+' '+heightText(best.peak):say('Jump to set a record','Hyppää ja tee ennätys');
    return layer('<div class="stack soloResults"><h3>'+arena().name+' · '+label+'</h3>'+
      '<h1>'+heightText(p.bestHeight)+'</h1>'+
      (goal?'<b class="rivalGoal">'+svg('ghost')+goal.name+' · '+heightText(goal.peak)+'</b>':'')+
      '<div class="winners"><canvas data-kind="'+p.kind+'" data-variant="0" data-dir="1"></canvas></div>'+
      '<div class="resultNote">'+svg('ghost')+note+'<span>'+(game.tick/60).toFixed(1)+' s</span></div>'+
      '<div class="hbox">'+major('restart',say('Retry','Uudelleen'),'quick')+
      major('local',lavaName(),'flame',true)+'</div><div class="hbox resultActions">'+
      sq('title',say('Main menu','Päävalikko'),'back')+online.buttonBoard()+
      (best&&game.run.week&&!game.run.expired?sq('shareBest',say('Challenge','Haasta'),'share')+
        button('postWeekly',say('Post best','Julkaise'),'smallBtn postWeekly','crown'):
        best?online.buttonShare():'')+'</div></div>');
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
    ui.classList.toggle('lavaSetup',phase==='local'&&lobby.mode===3||phase==='online');
    ui.classList.toggle('padSetup',phase==='pads');
    ui.classList.toggle('keySetup',phase==='keys');
    if(phase==='match'||phase==='layout'){
      const edit=phase==='layout',mobile=edit||showTouch();
      ui.innerHTML=(edit?layout.panel():'')+button(edit?'touchPause':'pause',say('Pause','Tauko'),
        'pauseBtn smallBtn square'+(mobile?' mobile'+(game?.players.length>2?' multi':''):''),'pause',true);
      const actions=['jump','attack','special','dodge'];
      if(edit||!game.solo)actions.push('block');
      $('#buttons').innerHTML=actions.map((name,i)=>
        '<div class="touchKey" data-action="'+name+'">'+svg(name)+say(name,['hyppy','isku','erikois','väistö','torju'][i])+'</div>').join('');
      if(mobile)layout.mount(edit);
    }else{
      ui.innerHTML=({title,local:choose,picker,arenas,help,settings,install,pause,end,online:online.render,
        pads:()=>setup.render(game&&humanCount(game.players)),keys:keyboard.render})[phase]();
      if(phase==='keys')keyboard.paint();
      if(phase==='title'||phase==='local'||phase==='pause')padStatus();
      if(phase==='picker')showPicks();
      if(phase==='online')online.decorate();
      if(phase==='help')for(const icon of ui.querySelectorAll('[data-item]')){
        PowerArt.icon(icon.getContext('2d'),icon.dataset.item,31.5,31.5,63);
      }
      const worn=online.equipped();
      if(worn){
        const previews=phase==='picker'&&slot===0||phase==='local'&&solo()?'.candidate canvas':
          phase==='local'?'[data-do=cast0] canvas':phase==='end'&&game.solo?'.winners canvas':null;
        if(previews)for(const card of ui.querySelectorAll(previews))card.dataset.regalia=worn.stage+'-'+worn.place;
      }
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
    const list=[...ui.querySelectorAll('button:not(.keyCap):not(:disabled),input')];
    const current=focused?.isConnected?focused:list.find(b=>b===document.activeElement);
    const main=list.find(b=>b.classList.contains('major')||b.classList.contains('padBind'))||list.find(b=>b.getAttribute('aria-pressed')==='true')||list.find(b=>b.tagName==='INPUT')||list[0];
    if(!main)return;
    if(key==='ok'){
      const chosen=current||main;
      if(chosen.tagName!=='INPUT')chosen.click();
      else if(phase==='online')ui.querySelector('.major')?.click();
      return;
    }
    const el=current||main,right=key==='right',left=key==='left';
    if(el.type==='range'&&(right||left)){
      el.value=Number(el.value)+(right?5:-5);el.dispatchEvent(new Event('input',{bubbles:true}));
      if(phase==='layout')el.dispatchEvent(new Event('change'));
      return;
    }
    const pos=a=>{
      const r=a.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
      return Platform.rotated()?[cy,-cx]:[cx,cy];
    };
    const [x,y]=pos(el);
    // The top-right utility buttons can be closer horizontally than the
    // gamepad shortcut. Keep a direct route from the end of the play row.
    if(phase==='title'&&el.dataset.do==='arenas'){
      const pads=ui.querySelector('.padLaunch');
      if(pads&&key===(pos(pads)[1]<y?'up':'down')){
        focusUI(pads);SFX.play('move');return;
      }
    }
    const score=b=>{
      const [x2,y2]=pos(b);
      const dir=right?x2-x:left?x-x2:key==='up'?y-y2:y2-y;
      if(dir<3)return Infinity;
      let cross=Math.abs(right||left?y2-y:x2-x);
      if(el.classList.contains('padBind')&&b.classList.contains('padBind')){
        // A wide binding occupies both columns. Moving down from either
        // of the two jump buttons should land on the action just below.
        if(right||left){if(cross>3)return Infinity}
        else cross=Math.max(0,cross-b.offsetWidth/2);
      }
      return dir+cross*2.1;
    };
    const hit=list.filter(b=>score(b)<Infinity).sort((a,b)=>score(a)-score(b))[0];
    if(!hit&&phase==='help')ui.firstElementChild.scrollBy({top:key==='down'?150:-150,behavior:'smooth'});
    focusUI(hit||el);SFX.play('move');
  }
  function setPhase(name,newMatch=false){
    if(phase==='match'||phase==='layout')layout.leave();
    if(name==='title'){rival=null;weekly=false}
    if(name==='title'||name==='local'){
      if(game?.lavaMode)SFX.climb(false);
      game=null;outro=intro=0;t=0;View.reset();
    }
    active=name==='match';phase=name;focused=null;
    $('#stage').classList.toggle('cinematic',active&&!!game?.cinema);
    const n=game?humanCount(game.players):1;
    Controls.testing(name==='pads');
    Controls.activate(active,showTouch(),n,!!game&&!newMatch);
    SFX.mode(name==='match'?'match':name==='end'?'end':game?'pause':'menu');
    ui.innerHTML='';renderUI();
    last=performance.now();lag=0;
    if(name==='title')online.incoming();
  }
  function match(opts){
    config=opts;
    const single=opts.mode===3&&opts.players.length===1;
    // Pin solo retries to the recorded route. Versus still rolls a new one.
    let week=single&&opts.weekly?Season.current():0;
    if(week&&opts.rival&&opts.rival.seed!==Season.seed(opts.stage,week))week=0;
    const seed=single?(opts.rival?.seed??(week?Season.seed(opts.stage,week):SoloRun.best(opts.stage)?.seed)):undefined;
    game=new Arena({...opts,seed});
    game.regalia=online.equipped();
    if(game.solo)game.run=new SoloRun(game,prefs.ghost!==false,opts.rival,week);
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
    match({players,mode,stocks,difficulty:lobby.difficulty,stage:arena().id,seconds:lobby.seconds,weekly,rival:!quick&&solo()?rival:null});
  }
  let installFrom;
  function back(){
    if(phase==='layout'){SFX.play('back');if(!layout.back())setPhase(touchFrom);return}
    if(phase==='keys'){SFX.play('back');if(!keyboard.back())setPhase(keyFrom);return}
    if(phase==='pads'){SFX.play('back');if(!setup.back())setPhase(padFrom);return}
    if(phase==='online'){SFX.play('back');return online.back()}
    if(phase==='match'&&!outro){SFX.play('pause');setPhase('pause')}
    else if(phase==='pause'){SFX.play('resume');setPhase('match')}
    else if(phase==='install'){SFX.play('back');setPhase(installFrom)}
    else if(phase==='help'||phase==='settings'||phase==='arenas'){SFX.play('back');setPhase(parent)}
    else if(phase==='picker'){SFX.play('back');setPhase('local')}
    else if(phase==='local'||phase==='end'){SFX.play('back');setPhase('title')}
  }
  function cycle(value,list){return list[(list.indexOf(value)+1)%list.length]}
  function selectFighter(p,kind){
    p.kind=kind;
    SFX.play(({artio:'slash',agent:'reload',kipina:'kipinaSelect',karhu:'karhuSelect',roni:'roniSelect',toni:'toniSelect'})[kind],0,.78);
    if(solo())prefs.soloKind=kind;
  }
  function showPicks(){
    const picks=ui.querySelector('.picks');
    if(!picks)return;
    const ps=lobby.players;
    picks.innerHTML=Controls.padCount()?ps.map((p,i)=>p.cpu?'':
      '<span style="--color:'+View.colors[i]+'"><b>P'+pid(p,ps)+'</b>'+View.names[p.kind]+'</span>').join(''):'';
  }
  function cycleFighter(p,dir){
    selectFighter(p,roster[(roster.indexOf(p.kind)+dir+roster.length)%roster.length]);
  }
  function updatePicks(){
    // Keep the original buttons under the pointer. A simultaneous pad pick
    // should never cancel an in-progress mouse click or touch on another card.
    const ps=lobby.players;
    if(phase==='picker'||solo()){
      const selected=ps[phase==='picker'?slot:0].kind;
      ui.querySelectorAll('.candidate').forEach((el,i)=>{
        const current=selected===roster[i];
        el.setAttribute('aria-pressed',String(current));
        el.querySelector('.castTag').innerHTML=current?svg('check')+say('Selected','Valittu'):'0'+(i+1);
      });
      showPicks();
      return;
    }
    ps.forEach((p,i)=>{
      const img=ui.querySelector('[data-do=cast'+i+'] canvas');
      img.dataset.kind=p.kind;
      img.dataset.variant=variant(p,ps);
      const name=ui.querySelector('[data-do=kind'+i+']');
      name.setAttribute('aria-label',View.names[p.kind]);
      name.querySelector('span').textContent=View.names[p.kind];
      img.closest('.slot').querySelector('.slotControls').innerHTML=p.cpu?cpuName():controlsFor(pid(p,ps)-1);
    });
  }
  function addPlayer(cpu){
    const ps=lobby.players;
    if(ps.length<4)ps.push({kind:roster.find(kind=>!ps.some(p=>p.kind===kind)),cpu});
  }
  function padPicks(commands){
    if(phase!=='local'&&phase!=='picker')return false;
    const ps=lobby.players;
    const claim=commands.some(c=>c.key==='claim');
    const fight=commands.some(c=>c.key==='start'&&c.port<4);
    // Shoulder and face buttons always edit the owner's seat. Once the host
    // navigates into the rules with up/down, the D-pad can move focus there.
    const direct=commands.filter(({key,port})=>{
      if(key==='prev'||key==='next')return true;
      if(key==='ok')return !focused||port>0;
      return (key==='left'||key==='right')&&(!focused||port>0||phase==='picker');
    });
    if(!direct.length&&!fight&&!claim)return false;
    let joined=false,open=-1;
    if(!solo()&&phase==='local'){
      const joining=direct.concat(commands.filter(c=>c.key==='start'));
      const needed=Math.min(4,Math.max(0,...joining.map(cmd=>cmd.port+1)));
      // Fill empty seats or take a trailing CPU slot, preserving human order.
      while(humanCount(ps)<needed){
        const last=ps.findLastIndex(p=>!p.cpu);
        if(ps[last+1]?.cpu)ps[last+1].cpu=false;
        else if(ps.length<4)addPlayer(false);
        else if(ps.some(p=>p.cpu)){
          // A CPU between humans must not change who owns an existing pick.
          const [cpu]=ps.splice(ps.findLastIndex(p=>p.cpu),1);
          ps.push({...cpu,cpu:false});
        }
        else break;
        joined=true;
      }
    }
    const humans=ps.filter(p=>!p.cpu);
    for(const {port,key} of direct){
      if(port>=humans.length)continue;
      const p=humans[port];
      if(key==='ok'){
        if(phase==='picker'&&p===ps[slot])open=slot;
        else if(phase==='local'&&!joined)open=ps.indexOf(p);
      }else{
        cycleFighter(p,key==='prev'||key==='left'?-1:1);
        if(focused?.closest('.cast')){
          focused.classList.remove('pad-focus');focused.blur();focused=null;
        }
      }
    }
    if(claim||joined)SFX.play('ready');
    if(solo())save();
    if(fight)action('fight');
    else if(open>=0){
      if(phase==='picker')back();
      else if(solo())action('fight');
      else action('cast'+open);
    }else if(joined||claim)renderUI();
    else updatePicks();
    return true;
  }
  function action(cmd){
    if(cmd==='back'||cmd==='pause'||cmd==='resume')return back();
    if(phase==='layout')return layout.action(cmd);
    if(phase==='keys')return keyboard.action(cmd);
    if(phase==='pads')return setup.action(cmd);
    SFX.play(['quick','lava','fight','restart','local'].includes(cmd)?'confirm':'move');
    if(cmd==='pads'){padFrom=phase;return setPhase('pads')}
    if(cmd==='keys'){keyFrom=phase;return setPhase('keys')}
    if(cmd==='touchLayout'){touchFrom=phase;return setPhase('layout')}
    if(phase==='online')return online.action(cmd);
    if(['board','shareBest','postWeekly','rewards'].includes(cmd))return online.open(cmd,phase,arena(),phase==='end'?game.run.week:soloWeek());
    if(['leaveRace','mode','versus','defaults'].includes(cmd))rival=null;
    if(['mode','versus','defaults'].includes(cmd))weekly=false;
    const ps=lobby.players,i=+cmd.slice(-1);
    if(cmd==='quick')return start(true);
    if(cmd==='lava'||(cmd==='local'&&phase==='title')){
      // Remember the two rosters separately between matches.
      setups[lobby.mode===3?'lava':'local']=lobby;
      lobby=setups[cmd];
      weekly=solo()&&!!prefs.lavaWeekly;
      return setPhase('local');
    }
    if(cmd==='fight')return start(false);
    if(cmd==='restart')return match(config);
    if(cmd==='help'||cmd==='settings'||cmd==='arenas'){parent=phase;return setPhase(cmd)}
    if(cmd.startsWith('stage')){
      if(rival?.stage!==Stages[i].id)rival=null;
      prefs.stage=Stages[i].id;save();View.reset();
      return setPhase(parent);
    }
    if(cmd==='title'||cmd==='local')return setPhase(cmd);
    if(cmd==='full')return Platform.toggleFullscreen();
    if(cmd==='rotate')return Platform.landscape();
    if(cmd==='install'){installFrom=phase;return setPhase('install')}
    if(cmd==='prompt')return Platform.install();
    if(cmd.startsWith('cast')){slot=i;return setPhase('picker')}
    if(cmd.startsWith('choose')){
      selectFighter(ps[phase==='picker'?slot:0],roster[i]);
      if(phase==='picker'){save();return setPhase('local')}
    }
    if(/^(kind|prev|next)/.test(cmd)){
      cycleFighter(ps[i],cmd.startsWith('prev')?-1:1);
      updatePicks();
      return;
    }
    if(cmd.startsWith('remove'))ps.splice(i,1);
    if(cmd.startsWith('source'))ps[i].cpu=!ps[i].cpu;
    switch(cmd){
      case 'solo':case 'weekly':
        if(weekly!==(cmd==='weekly'))rival=null;
        weekly=cmd==='weekly';
        if(!solo())lobby.rivals=ps.splice(1);
        break;
      case 'versus':
        if(solo()){
          if(lobby.rivals?.length)ps.push(...lobby.rivals);
          else addPlayer(true);
        }
        break;
      case 'ghost':prefs.ghost=prefs.ghost===false;break;
      case 'defaults':lobby=defaultLobby(lobby.mode===3);prefs.stage=Stages[0].id;break;
      case 'mode':
        // Cycling modes keeps the current party, including any joined pads.
        if(lobby.mode>=2){
          setups[lobby.mode===3?'lava':'local']={...lobby,players:ps.map(p=>({...p}))};
        }
        lobby.mode=(lobby.mode+1)%4;
        if(lobby.mode===2){lobby.players=ps.filter(p=>!p.cpu)}
        else if(lobby.mode!==3&&ps.length===1)addPlayer(true);
        if(lobby.mode===1&&ps.length===2){addPlayer(true);addPlayer(true)}
        break;
      case 'stocks':lobby.stocks=cycle(lobby.stocks,[1,2,3,4,5]);break;
      case 'time':lobby.seconds=cycle(lobby.seconds,[30,60,120]);break;
      case 'difficulty':lobby.difficulty=(lobby.difficulty+1)%3;break;
      case 'add':addPlayer(false);break;
      case 'addcpu':addPlayer(true);break;
      case 'mute':case 'shake':case 'still':prefs[cmd]=!prefs[cmd];break;
      case 'language':prefs.lang=prefs.lang==='en'?'fi':'en';break;
      case 'touch':prefs.touch=cycle(prefs.touch,['auto','on','off']);break;
    }
    if(phase==='local'&&lobby.mode===3){
      prefs.lavaSolo=solo();
      prefs.lavaWeekly=weekly;
      if(solo())prefs.soloKind=lobby.players[0].kind;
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
  ui.addEventListener('change',e=>{if(e.target.dataset.slider){SFX.play('confirm');renderUI()}});
  ui.addEventListener('click',e=>{
    const cmd=e.target.closest('button')?.dataset.do;
    if(cmd)action(cmd);
  });
  function fit(){
    View.resize();
    Controls.resize();
    layout.fit();
    painted=-1;
  }
  addEventListener('vaista:app',()=>{
    if(phase==='install'&&Platform.installed)setPhase(installFrom);
    else if(phase==='layout')layout.fit();
    else if(phase==='title'||phase==='pause'||phase==='install')renderUI();
    const note=ui.querySelector('.offline');
    if(note)note.textContent=offlineStatus();
  });
  // A phone can change usable height without firing orientationchange, for
  // example when Safari retracts its tab bar. Keep the same match and inputs.
  new ResizeObserver(fit).observe($('#stage'));
  window.addEventListener('resize',fit);
  matchMedia('(orientation: portrait)').addEventListener('change',()=>{Controls.clear();fit()});
  window.addEventListener('blur',()=>{
    Controls.clear();if(active&&!outro)back();
    if(phase==='keys')for(const el of ui.querySelectorAll('.keyCap.held'))el.classList.remove('held');
  });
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
      if(++outro>60){
        if(!game.solo||game.newRecord||game.run.weeklyRecord||game.run.beatenAt)SFX.play('win');
        setPhase('end');
      }
      return;
    }
    const previous=game.time;
    const inputs=Controls.read(game.players);
    const cinema=game.cinema;
    game.step(inputs);
    if(game.cinema!==cinema)$('#stage').classList.toggle('cinematic',!!game.cinema);
    if(game.solo)game.run.track(game,inputs[0]);
    View.tick(game);
    if(game.lavaMode){
      if(game.tick%6===0)SFX.tempo(game.heat);
      if(game.done&&!game.solo){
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
  let lastCount=0,lastRevision=0,painted=-1;
  function loop(now){
    const delta=Math.min(100,Math.max(0,now-last));last=now;
    Controls.poll();
    if(phase==='pads')setup.tick(now);
    const count=Controls.unavailable()?-1:Controls.padCount();
    if(count!==lastCount||Controls.revision()!==lastRevision){
      const changed=count!==lastCount;
      lastCount=count;lastRevision=Controls.revision();
      if(phase==='title'||phase==='local'||phase==='pause')padStatus();
      if(phase==='local'&&changed&&!solo())renderUI();
      else if(phase==='local'||phase==='picker')updatePicks();
    }
    lag+=delta;
    while(lag>=1000/60){lag-=1000/60;step()}
    if(active||phase==='title'||painted!==phase||!game&&t%3===0){
      View.draw(game,{t,stage:arena(),previewLava:phase==='local'&&lobby.mode===3,touch:showTouch(),still:prefs.still,
        shakeOn:prefs.shake,teamMode:config?.mode===1||config?.mode===2,intro,outro,ended:active&&outro,lang:prefs.lang});
      painted=phase;
    }
    if(phase==='online')online.tick(prefs.still?0:Math.floor(now*.06));
    if(phase==='local'&&weekly&&solo()&&shownWeek!==Season.current()){
      if(rival&&rival.seed!==Season.seed(arena().id,Season.current()))weekly=false;
      renderUI();
    }
    if(phase==='local'||phase==='picker'||phase==='end'){
      const clock=prefs.still?0:Math.floor(now*.06);
      for(const preview of ui.querySelectorAll('canvas'))View.model(preview,preview.dataset.kind,+preview.dataset.dir,clock,phase==='end');
    }
    requestAnimationFrame(loop);
  }
  async function boot(){
    save();Controls.setup(back,menu,padPicks,(e,down)=>phase==='keys'&&keyboard.key(e,down));
    await Promise.all([View.load(),...['Road','Torque','Body'].map(f=>document.fonts.load('32px '+f))]);
    setPhase('title');
    // Keep an active attempt intact if a link targets this tab. The pending
    // challenge opens on return to the title screen.
    window.addEventListener('hashchange',()=>{if(!game||phase==='end')online.incoming()});
    $('#load').hidden=true;requestAnimationFrame(loop);
  }
  boot().catch(err=>{
    console.error(err);$('#load').innerHTML='<button onclick="location.reload()">Reload / Yritä uudelleen</button>';
  });
})();
