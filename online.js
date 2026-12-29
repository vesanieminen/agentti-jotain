/* Lava leaderboards and direct challenges. Only an explicit Post or Remove
   sends the browser's entry key. Challenge fragments contain a replay alone. */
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
  async function request(stage,data,remove=false){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
    try{
      const response=await fetch(api+stage+(remove?'/remove':''),{
        method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,
        credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,redirect:'error'
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      if(!Array.isArray(result.rows)||result.rows.length>50||data&&!hex(result.id))throw Error('bad');
      // Treat even the server's display fields as untrusted. Use the checked
      // name, height, fighter and duration from the replay itself for the UI.
      const rows=result.rows.map(({code,id})=>{
        const run=Replay.decode(code);
        if(!hex(id)||run.stage!==stage)throw Error('bad');
        return {...run,id};
      });
      return {id:result.id,rank:Number(result.rank),rows};
    }finally{clearTimeout(timer)}
  }

  globalThis.LavaOnline=({ui,say,button,svg,layer,setPhase,renderUI,goSolo,heightText})=>{
    let from,stage,screen,returnToBoard,rows,busy,notice,entry,sharingOther,scroll=0;
    const best=()=>SoloRun.best(stage.id);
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
    function board(){
      const own=best(),published=get(stage.id)==='posted'||rows?.some(run=>run.id===get('id'));
      const tabs=Stages.map((s,i)=>'<button data-do="tab'+i+'" class="scoreTab" aria-pressed="'+(s===stage)+'">'+
        '<img data-scene="'+s.id+'" alt=""><span>'+s.name+'</span></button>').join('');
      let message;
      if(rows===null)message=say('Loading scores…','Haetaan tuloksia…');
      else if(!rows)message=issue();
      else message=say('No scores yet. Be the first to post a climb!','Ei vielä tuloksia. Julkaise ensimmäinen nousu!');
      const list=rows?.length?rows.map(row).join(''):
        '<div class="emptyScores">'+svg(rows===undefined?'ghost':'trophy')+'<b>'+message+'</b>'+
        (rows===undefined?button('refresh',say('Retry','Yritä uudelleen'),'smallBtn','refresh'):'')+'</div>';
      return layer(heading(label(),button('refresh',say('Refresh','Päivitä'),'smallBtn','refresh'))+
        '<div class="leaderboard"><div class="scoreTabs">'+tabs+'</div>'+
        '<div class="boardLabel"><b>'+svg('trophy')+say('Lava','Laava')+' · '+stage.name+' · Top 50</b>'+
        '<span role="status">'+(notice||say('Race a ghost','Kisaa haamua vastaan'))+'</span></div>'+
        '<div class="scores" aria-live="polite">'+list+'</div>'+
        '<div class="ownScore"><div class="racer"><small>'+say('Your best','Ennätyksesi')+'</small>'+
        '<b>'+(own?heightText(own.peak):'—')+'</b></div>'+
        (published?button('removeScore',say('Remove score','Poista tulos'),'smallBtn square','trash',true):'')+
        (own?buttonShare()+button('post',post(),'smallBtn trophyBtn','trophy'):
          button('playSolo',say('Solo climb','Yksinpeli'),'major hot','flame'))+'</div></div>');
    }
    function detail(){
      if(screen==='invalid')return layer(heading(challenge())+'<div class="scoreCard">'+svg('ghost')+
        '<p>'+say('This challenge link is incomplete or out of date. Ask for a new link.','Haastelinkki on puutteellinen tai vanhentunut. Pyydä uusi linkki.')+'</p>'+
        button('back',say('Back','Takaisin'),'smallBtn','back')+'</div>');
      const share=screen==='share',remove=screen==='remove';
      const name=get('name');
      const title=share?say('Challenge a friend','Haasta kaveri'):remove?say('Remove score','Poista tulos'):post();
      const info=share?say('Anyone with this link can race the ghost. Sharing won’t post a score.',
        'Linkin saaja voi kisata haamua vastaan. Jakaminen ei julkaise tulosta.'):
        remove?say('Remove your public ghost and score from this arena? Your local best and shared links stay intact.',
          'Poistetaanko tämän kentän julkinen tulos ja haamu? Oma ennätys ja jaetut linkit säilyvät.'):
        say('Your name, score and replay will be public. Use this browser to update or remove your entry.',
          'Nimi, tulos ja haamu näkyvät kaikille. Päivitä tai poista tulos tällä selaimella.');
      return layer(heading(title)+'<div class="scoreCard"><div class="runBadge">'+
        (remove?svg('trophy'):portrait(entry))+'<div>'+stage.name+(remove?'':' · '+heightText(entry.peak)+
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
    function open(cmd,origin,arena){
      from=origin;stage=arena;returnToBoard=false;scroll=0;notice='';busy=false;
      if(cmd==='board')return load();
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
      screen='board';rows=null;scroll=0;notice='';setPhase('online');
      try{
        const result=await request(stage.id);
        if(pending===token)rows=result.rows;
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
      goSolo(stage,run);
    }
    let consumed='';
    function incoming(){
      if(busy||!location.hash.startsWith('#race=')||consumed===location.hash)return;
      const code=location.hash.slice(6);
      try{history.replaceState(null,'',location.pathname+location.search)}catch{consumed=location.hash}
      try{
        const run=Replay.verify(Replay.decode(code));
        stage=Stages.find(s=>s.id===run.stage);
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
        if(!remove)data.code=Replay.encode(stage.id,entry,name);
        const result=await request(stage.id,data,remove);
        put('id',result.id);
        put(stage.id,remove?'':'posted');
        if(!remove)put('name',name);
        pending=null;rows=result.rows;scroll=0;
        notice=remove?say('Score removed','Tulos poistettu'):say('Your rank','Sijasi')+' #'+result.rank;
        screen='board';setPhase('online');
        ui.querySelector('.mine')?.scrollIntoView({block:'nearest'});
      }catch(e){message(issue(e.message));confirm.disabled=false}
      finally{busy=false;incoming()}
    }
    async function action(cmd){
      if(busy)return;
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
    return {open,back,action,decorate,incoming,buttonBoard,buttonShare,render:()=>screen==='board'?board():detail()};
  };
})();
