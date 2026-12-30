/* Lava leaderboards, podium rewards and direct challenges. The device key
   goes only to the score service. Challenge fragments contain a replay alone. */
(() => {
  'use strict';
  const api='https://vaista-lava.vaadin-4025.chatgpt.site/v1/';
  const link='https://vesanieminen.github.io/agentti-jotain/#race=';
  const get=k=>{try{return localStorage.getItem('vaista.online.'+k)}catch{return null}};
  function put(k,v){
    try{localStorage.setItem('vaista.online.'+k,v);return get(k)===v}catch{return false}
  }
  const hex=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
  function device(){
    const saved=get('key');
    if(hex(saved))return saved;
    const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    if(!put('key',key))throw Error('storage');
    return key;
  }
  async function send(path,data){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
    try{
      const response=await fetch(api+path,{
        method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,
        credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,redirect:'error'
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      return result;
    }finally{clearTimeout(timer)}
  }
  async function request(stage,data,remove=false,weekly=false){
    const result=await send(stage+(weekly?'/weekly':'')+(remove?'/remove':''),data);
    if(weekly&&(!Number.isSafeInteger(result.week)||Season.start(result.week)!==result.week))throw Error('bad');
    if(!Array.isArray(result.rows)||result.rows.length>50||data&&!hex(result.id))throw Error('bad');
    // Treat even the server's display fields as untrusted. Use the checked
    // name, height, fighter and duration from the replay itself for the UI.
    const rows=result.rows.map(({code,id})=>{
      const run=Replay.decode(code);
      if(!hex(id)||run.stage!==stage||weekly&&run.seed!==Season.seed(stage,result.week))throw Error('bad');
      return {...run,id};
    });
    return {id:result.id,rank:Number(result.rank),rows,week:result.week,now:result.now};
  }

  globalThis.LavaOnline=({ui,say,button,svg,layer,setPhase,renderUI,goSolo,heightText})=>{
    let from,stage,screen,returnToBoard,rows,busy,notice,entry,sharingOther,scroll=0;
    let week=0,awards=[],worn=get('worn'),syncing=false,syncError=false,rewardNote='';
    const best=()=>SoloRun.best(stage.id,week);
    const awardId=a=>a.stage+'-'+a.place;
    const validAward=a=>a&&Stages.some(s=>s.id===a.stage)&&[1,2,3].includes(a.place)&&
      Number.isSafeInteger(a.week)&&a.week===Season.start(a.week);
    try{awards=JSON.parse(get('awards')||'[]').filter(validAward)}catch{}
    const equipped=()=>awards.find(a=>awardId(a)===worn)||null;
    const rewardsName=()=>say('Rewards','Palkinnot');
    const settled=()=>Stages.some(s=>{
      const last=Number(get(s.id+'.weekly'));
      return last>0&&last<Season.current()&&last>=Number(get('checked')||0);
    });
    const buttonRewards=()=>button('rewards',rewardsName(),'smallBtn rewardBtn'+(settled()?' ready':''),'crown');
    const weeklyName=()=>say('Weekly','Viikko');
    const allTime=()=>say('All-time','Kaikkien aikojen');
    const postedKey=()=>stage.id+(week?'.weekly':'');
    const postedValue=()=>week?String(week):'posted';
    const label=()=>say('Leaderboard','Tulostaulu');
    const challenge=()=>say('Challenge','Haasta');
    const post=()=>say('Post best','Julkaise ennätys');
    const buttonBoard=()=>button('board',label(),'smallBtn trophyBtn','trophy');
    const buttonShare=()=>button('shareBest',challenge(),'smallBtn linkBtn','share');
    const recordTime=run=>(run.tape.length/60).toFixed(1)+' s';
    const portrait=run=>'<canvas width="32" height="32" data-face="'+run.kind+'"></canvas>';
    const heading=(title,extra='')=>'<div class="head onlineHead">'+button('back',say('Back','Takaisin'),'smallBtn','back')+
      '<h1>'+title+'</h1>'+(extra||'<div class="spacer"></div>')+'</div>';
    const issue=reason=>({
      expired:say('This week has ended. Climb the new route to enter.','Viikko päättyi. Osallistu kiipeämällä uusi reitti.'),
      invalid:say('This replay could not be verified.','Haamun tietoja ei voitu vahvistaa.'),
      lower:say('Your posted score is already better.','Julkaistu tuloksesi on jo parempi.'),
      duplicate:say('Another player already posted this replay.','Toinen pelaaja on jo julkaissut tämän haamun.'),
      storage:say('Enable local storage to manage your score.','Salli paikallinen tallennus, jotta voit hallita tulostasi.'),
      rate:say('Too many attempts. Try again in a minute.','Liian monta yritystä. Yritä minuutin kuluttua.')
    })[reason]||say('Can’t reach the leaderboard. Check your connection.','Tulostaulua ei tavoitettu. Tarkista yhteys.');

    function row(run,i){
      const mine=run.id===get('id');
      return '<div class="scoreRow'+(mine?' mine':'')+'"><b class="place">'+(i+1)+'</b>'+portrait(run)+
        '<div class="racer"><b>'+run.name+'</b><small>'+View.names[run.kind]+(mine?' · '+say('You','Sinä'):'')+'</small></div>'+
        '<div class="scorePeak">'+heightText(run.peak)+'<small>'+recordTime(run)+'</small></div>'+
        button('race'+i,say('Race','Kisaa'),'smallBtn raceBtn','ghost')+
        button('send'+i,say('Share','Jaa')+' · '+run.name,'smallBtn square linkBtn','share',true)+'</div>';
    }
    function countdown(){
      const total=Math.max(0,Math.ceil((week+Season.duration-Season.now())/1000));
      const d=Math.floor(total/86400),h=Math.floor(total/3600)%24,m=Math.floor(total/60)%60;
      return d?d+say('d ',' pv ')+h+say('h',' t'):h?h+say('h ',' t ')+m+' min':m+' min '+total%60+' s';
    }
    function intervals(){
      const tab=(cmd,text,on)=>'<button data-do="'+cmd+'" class="raceTab" aria-pressed="'+on+'">'+text+'</button>';
      return '<div class="seasonMenu"><div class="raceTabs">'+tab('weekly',weeklyName(),!!week)+
        tab('lifetime',allTime(),!week)+'</div>'+
        (week?'<div class="timeLeft">'+svg('clock')+'<span>'+say('Ends in','Jäljellä')+'</span><b data-countdown>'+countdown()+'</b></div>':'')+
        buttonRewards()+'</div>';
    }
    function board(){
      const own=best(),published=get(postedKey())===postedValue()||rows?.some(run=>run.id===get('id'));
      const tabs=Stages.map((s,i)=>'<button data-do="tab'+i+'" class="scoreTab" aria-pressed="'+(s===stage)+'">'+
        '<img data-scene="'+s.id+'" alt=""><span>'+s.name+'</span></button>').join('');
      let message;
      if(rows===null)message=say('Loading scores…','Haetaan tuloksia…');
      else if(!rows)message=issue();
      else message=week?say('New week, new course. Set the first score!','Uusi viikko, uusi reitti. Tee ensimmäinen tulos!'):
        say('No scores yet. Be the first to post a climb!','Ei vielä tuloksia. Julkaise ensimmäinen nousu!');
      const list=rows?.length?rows.map(row).join(''):
        '<div class="emptyScores">'+svg(rows===undefined?'ghost':'trophy')+'<b>'+message+'</b>'+
        (rows===undefined?button('refresh',say('Retry','Yritä uudelleen'),'smallBtn','refresh'):'')+'</div>';
      const climb=button('playSolo',week?say('Climb','Kiipeä'):say('Solo climb','Yksinpeli'),own?'smallBtn':'major hot','flame');
      const status=week?say('Top 3 win crowns','Kruunut kolmelle parhaalle'):say('Race a ghost','Kisaa haamua vastaan');
      return layer(heading(label(),button('refresh',say('Refresh','Päivitä'),'smallBtn','refresh'))+
        '<div class="leaderboard"><div class="scoreTabs">'+tabs+'</div>'+intervals()+
        '<div class="boardLabel"><b>'+svg('trophy')+say('Lava','Laava')+' · '+stage.name+' · Top 50</b>'+
        '<span role="status">'+(notice||status)+'</span></div>'+
        '<div class="scores" aria-live="polite">'+list+'</div>'+
        '<div class="ownScore'+(week?' weeklyScore':'')+'"><div class="racer"><small>'+
        (week?say('Weekly best','Viikon paras'):say('Your best','Ennätyksesi'))+'</small>'+
        '<b>'+(own?heightText(own.peak):'—')+'</b></div>'+
        (published?button('removeScore',say('Remove score','Poista tulos'),'smallBtn square','trash',true):'')+
        (own?(week?climb+button('shareBest',challenge(),'smallBtn iconShare linkBtn','share',true):buttonShare())+
          button('post',post(),'smallBtn trophyBtn','trophy'):climb)+'</div></div>');
    }
    function detail(){
      if(screen==='invalid')return layer(heading(challenge())+'<div class="scoreCard">'+svg('ghost')+
        '<p>'+say('This challenge link is incomplete or out of date. Ask for a new link.','Haastelinkki on puutteellinen tai vanhentunut. Pyydä uusi linkki.')+'</p>'+
        button('back',say('Back','Takaisin'),'smallBtn','back')+'</div>');
      const share=screen==='share',remove=screen==='remove';
      const name=get('name');
      const title=share?say('Challenge a friend','Haasta kaveri'):remove?say('Remove score','Poista tulos'):
        week?say('Post weekly best','Julkaise viikon paras'):post();
      const info=share?say('Anyone with this link can race the ghost. Sharing won’t post a score.',
        'Linkin saaja voi kisata haamua vastaan. Jakaminen ei julkaise tulosta.'):
        remove?say('Remove your ghost and score from this board? Other boards, your local best and shared links stay intact.',
          'Poistetaanko tulos ja haamu tältä listalta? Muut listat, oma ennätys ja jaetut linkit säilyvät.'):
        week?say('Your name, score and replay will be public this week. Return here after Monday 00:00 UTC to collect podium rewards.',
          'Nimi, tulos ja haamu näkyvät kaikille tämän viikon. Nouda palkinnot tällä selaimella maanantaina klo 00.00 UTC alkaen.'):
          say('Your name, score and replay will be public on the all-time board. Use this browser to update or remove your entry.',
          'Nimi, tulos ja haamu näkyvät kaikkien aikojen listalla. Päivitä tai poista tulos tällä selaimella.');
      return layer(heading(title)+'<div class="scoreCard"><div class="runBadge">'+
        (remove?svg('trophy'):portrait(entry))+'<div>'+stage.name+(remove?' · '+(week?weeklyName():allTime()):' · '+heightText(entry.peak)+
        '<small>'+(sharingOther?entry.name+' · ':'')+View.names[entry.kind]+' · '+recordTime(entry)+'</small>')+'</div></div>'+
        '<p>'+info+'</p>'+
        (remove||sharingOther?'':'<label>'+say('Player name','Pelaajanimi')+
          '<input id="playerName" maxlength="14" autocomplete="off" spellcheck="false" value="'+
          (Replay.validName(name)?name:share?say('Player','Pelaaja'):'')+'" placeholder="'+say('Choose a nickname','Valitse nimimerkki')+'"></label>')+
        (share?'<input id="raceURL" aria-label="'+say('Challenge link','Haastelinkki')+'" readonly>':'')+
        '<div class="hbox">'+(share?button('copy',say('Copy link','Kopioi linkki'),'major','copy')+
          (navigator.share?button('sendLink',say('Share','Jaa'),'major alt','share'):''):
          button('confirm',remove?say('Remove','Poista'):say('Post score','Julkaise'),'major',remove?'trash':'trophy'))+
        '</div><p role="status"></p></div>');
    }
    // Earned crowns stay wearable offline. Only the server knows the final
    // top three, so a live rank or an edited device clock never grants one.
    const metals=()=>[say('Gold','Kulta'),say('Silver','Hopea'),say('Bronze','Pronssi')];
    function rewards(){
      const labels=metals();
      const columns=labels.map((metal,i)=>'<div class="metal m'+(i+1)+'">'+svg('trophy')+' '+metal+'</div>').join('');
      const grid=Stages.map(s=>{
        const row='<div class="venue"><img alt="" data-scene="'+s.id+'"><span>'+s.name+'</span></div>';
        return row+labels.map((label,i)=>{
          const place=i+1,key=s.id+'-'+place,won=awards.find(a=>awardId(a)===key);
          const active=!!won&&worn===key;
          const caption=active?say('Equipped','Käytössä'):won?say('Equip','Valitse'):say('Locked','Lukittu');
          return '<button data-do="wear-'+key+'" class="prize m'+place+(won?' earned':'')+
            '" aria-pressed="'+active+'" aria-label="'+s.name+' · '+label+' · '+caption+'">'+
            '<canvas data-prize="'+s.id+'" data-place="'+place+'"></canvas>'+
            '<span>'+(active?svg('check'):won?'':svg('lock'))+caption+'</span></button>';
        }).join('');
      }).join('');
      const status=rewardNote||(syncing?say('Checking results…','Haetaan tuloksia…'):
        syncError?say('Offline · Showing saved rewards','Ei yhteyttä · Tallennetut palkinnot'):
        equipped()?say('Tap your crown to take it off.','Poista kruunu napauttamalla sitä.'):
        awards.length?say('Choose a crown and trail for P1.','Valitse P1:n kruunu ja vana.'):
          say('Return here after the reset to collect your rewards.','Nouda palkinnot täältä viikon vaihduttua.'));
      return layer(heading(say('Podium rewards','Viikkopalkinnot'),button('sync',say('Refresh','Päivitä'),'smallBtn','refresh'))+
        '<div class="vault"><div class="vaultIntro">'+svg('crown')+
        '<p>'+say('Finish in the weekly top 3 to keep a crown and trail.','Sijoitu viikon kolmen parhaan joukkoon ja saat kruunun ja vanan.')+
        '<strong>'+say('Awards every Monday at 00:00 UTC','Palkinnot maanantaisin klo 00.00 UTC')+'</strong></p></div>'+
        '<div class="prizes"><div class="tally">'+awards.length+' / 12</div>'+columns+grid+'</div>'+
        '<p role="status">'+status+'</p></div>');
    }
    function drawPrizes(t){
      for(const canvas of ui.querySelectorAll('canvas[data-prize]')){
        if(canvas.dataset.frame===String(t))continue;
        canvas.dataset.frame=t;
        Regalia.preview(canvas,{stage:canvas.dataset.prize,place:Number(canvas.dataset.place)},t);
      }
    }
    function collection(){
      rewardNote='';
      show('rewards');
      return syncAwards();
    }
    async function syncAwards(){
      const key=get('key');
      if(syncing||!hex(key))return;
      syncing=true;syncError=false;rewardNote='';renderUI();
      try{
        const result=await send('rewards',{key});
        if(!hex(result.id)||get('key')!==key||!Array.isArray(result.awards)||
           result.awards.length>12||!result.awards.every(validAward))throw Error('bad');
        const count=result.awards.filter(a=>!awards.some(old=>awardId(old)===awardId(a))).length;
        awards=result.awards;
        put('id',result.id);
        put('awards',JSON.stringify(awards));
        put('checked',String(Season.current()));
        if(count)rewardNote=say('New crowns unlocked','Uusia kruunuja avattu')+' · '+count;
      }catch{syncError=true}
      finally{
        syncing=false;
        if(screen==='rewards')renderUI();
      }
    }
    function wear(key){
      const [id,place]=key.split('-'),arena=Stages.find(s=>s.id===id);
      const prize=awards.find(a=>awardId(a)===key);
      if(!prize){
        rewardNote=arena.name+' · '+say('Finish the week in place #','Päätä viikko sijalla ')+place;
      }else{
        worn=worn===key?'':key;
        put('worn',worn);
        rewardNote=worn?arena.name+' · '+metals()[place-1]+' · '+say('Equipped for P1','P1 käyttää nyt'):
          say('Crown and trail removed','Kruunu ja vana poistettu');
      }
      renderUI();
    }
    function message(text){
      const status=ui.querySelector('.scoreCard [role=status]');
      if(status)status.textContent=text;
    }
    function updateLink(){
      const output=ui.querySelector('#raceURL');
      if(!output)return;
      const name=sharingOther?entry.name:ui.querySelector('#playerName').value.trim();
      try{output.value=link+Replay.encode(stage.id,entry,name)}
      catch{output.value=''}
      message('');
    }
    function decorate(){
      if(screen==='rewards'){drawPrizes(0);return}
      for(const face of ui.querySelectorAll('[data-face]'))Fighters.portrait(face.getContext('2d'),face.dataset.face);
      const scores=ui.querySelector('.scores');
      if(scores)scores.scrollTop=scroll;
      const input=ui.querySelector('#playerName');
      if(input){
        input.addEventListener('focus',()=>input.select());
        input.addEventListener('input',updateLink);
      }
      ui.querySelector('#raceURL')?.addEventListener('click',e=>e.target.select());
      updateLink();
    }
    function open(cmd,origin,arena,round=0){
      from=origin;stage=arena;week=round;returnToBoard=false;scroll=0;notice='';busy=false;
      if(cmd==='board')return load();
      if(cmd==='rewards')return collection();
      if(!best())return load();
      if(cmd==='postWeekly'){
        if(week!==Season.current())return load();
        return show('post',best());
      }
      show('share',best());
    }
    function show(view,run,other=false){
      if(screen==='board'&&ui.querySelector('.scores')){
        returnToBoard=true;
        scroll=ui.querySelector('.scores').scrollTop;
      }
      screen=view;entry=run;sharingOther=other;setPhase('online');
    }
    let pending;
    async function load(){
      const token=pending={};
      if(week)week=Season.current();
      screen='board';rows=null;scroll=0;notice='';setPhase('online');
      try{
        const result=await request(stage.id,null,false,!!week);
        if(pending!==token)return;
        rows=result.rows;
        if(week){
          Season.sync(result.now);
          week=result.week;
        }
      }catch{if(pending===token)rows=undefined}
      if(pending===token&&screen==='board')renderUI();
    }
    function back(){
      if(busy)return;
      if(screen!=='board'&&returnToBoard){screen='board';setPhase('online');return}
      pending=null;screen=null;setPhase(from);
    }
    function accept(run){
      pending=null;screen=null;
      goSolo(stage,run,week);
    }
    let consumed='';
    function incoming(){
      if(busy||!location.hash.startsWith('#race=')||consumed===location.hash)return;
      const code=location.hash.slice(6);
      try{history.replaceState(null,'',location.pathname+location.search)}catch{consumed=location.hash}
      try{
        const run=Replay.verify(Replay.decode(code));
        stage=Stages.find(s=>s.id===run.stage);
        const current=Season.current();
        week=run.seed===Season.seed(stage.id,current)?current:0;
        accept(run);
      }catch{
        from='title';returnToBoard=false;busy=false;show('invalid');
      }
    }
    async function submit(name){
      const remove=screen==='remove';
      busy=true;
      const confirm=ui.querySelector('[data-do=confirm]');
      confirm.disabled=true;
      message(say('Connecting…','Yhdistetään…'));
      try{
        const data={key:device()};
        if(week)data.week=week;
        if(!remove)data.code=Replay.encode(stage.id,entry,name);
        const result=await request(stage.id,data,remove,!!week);
        put('id',result.id);
        put(postedKey(),remove?'':postedValue());
        if(!remove)put('name',name);
        pending=null;rows=result.rows;scroll=0;
        notice=remove?say('Score removed','Tulos poistettu'):say('Your rank','Sijasi')+' #'+result.rank;
        screen='board';returnToBoard=true;setPhase('online');
        ui.querySelector('.mine')?.scrollIntoView({block:'nearest'});
      }catch(e){message(issue(e.message));confirm.disabled=false}
      finally{busy=false;incoming()}
    }
    async function action(cmd){
      if(busy)return;
      if(screen==='board'&&week&&week!==Season.current())return load();
      if(cmd==='rewards')return collection();
      if(cmd==='sync')return syncAwards();
      if(cmd.startsWith('wear-'))return wear(cmd.slice(5));
      if(cmd==='weekly'||cmd==='lifetime'){
        week=cmd==='weekly'?Season.current():0;
        return load();
      }
      if(cmd==='refresh')return load();
      if(cmd.startsWith('tab')){stage=Stages[Number(cmd.slice(3))];return load()}
      if(cmd==='playSolo')return accept(null);
      if(cmd.startsWith('race')){
        try{return accept(Replay.verify(rows[Number(cmd.slice(4))]))}
        catch{notice=issue('invalid');renderUI();return}
      }
      if(cmd==='post')return show('post',best());
      if(cmd==='removeScore')return show('remove');
      if(cmd==='shareBest')return show('share',best());
      if(/^send\d+$/.test(cmd))return show('share',rows[Number(cmd.slice(4))],true);
      const name=ui.querySelector('#playerName')?.value.trim();
      if(!sharingOther&&screen!=='remove'&&!Replay.validName(name)){
        message(say('Use 1–14 letters or numbers. Spaces, - and _ are allowed.','Käytä 1–14 kirjainta tai numeroa. Myös välilyönti, - ja _ käyvät.'));
        return;
      }
      if(cmd==='confirm')return submit(name);
      const output=ui.querySelector('#raceURL');
      if(!output?.value)return message(issue('invalid'));
      if(!sharingOther)put('name',name);
      try{
        if(cmd==='sendLink'){
          await navigator.share({title:'VÄISTÄ!',text:'VÄISTÄ! · '+stage.name+' · '+heightText(entry.peak),url:output.value});
        }else{
          await navigator.clipboard.writeText(output.value);
          if(output.isConnected)message(say('Link copied!','Linkki kopioitu!'));
        }
      }catch(e){
        if(e.name==='AbortError'||!output.isConnected)return;
        output.focus();output.select();
        message(say('Copy the selected link.','Kopioi valittu linkki.'));
      }
    }
    let lastSecond=-1;
    function tick(t){
      if(screen==='rewards')return drawPrizes(t);
      if(screen!=='board'||!week)return;
      const second=Math.floor(Season.now()/1000);
      if(lastSecond===second)return;
      lastSecond=second;
      if(week!==Season.current()&&rows!==null){load();return}
      const el=ui.querySelector('[data-countdown]');
      if(el)el.textContent=countdown();
    }
    return {open,back,action,decorate,incoming,buttonBoard,buttonShare,buttonRewards,equipped,tick,
      render:()=>screen==='board'?board():screen==='rewards'?rewards():detail()};
  };
})();
