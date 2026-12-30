/* VÄISTÄ! — shared keyboard editor. A key belongs to one human player at
   a time. Show both sides of any change that would affect another player. */
globalThis.KeyboardSetup=({ui,say,button,svg,layer,focusUI})=>{
  const $=q=>ui.querySelector(q);
  const players=[0,1,2,3],playerName=i=>'P'+(i+1);
  const groups=[['left','up','down','right','jump'],['attack','special','dodge','block','pause']];
  const labels={
    left:['Left','Vasen'],up:['Up','Ylös'],down:['Down','Alas'],right:['Right','Oikea'],
    jump:['Jump','Hyppy'],attack:['Attack','Isku'],special:['Special','Erikois'],
    dodge:['Dodge','Väistö'],block:['Block','Torjunta'],pause:['Pause','Tauko']
  };
  const title=k=>say(...labels[k]);
  const keyName=code=>Controls.keyName(code,say(false,true));
  const shortName=code=>code==='Backspace'?'Bksp':keyName(code);
  const ownerName=(p,k)=>playerName(p)+' · '+title(k);
  let player=0,listening=null,confirm=null;
  function render(){
    listening=confirm=null;
    return layer('<div class="head">'+button('back',say('Done','Valmis'),'smallBtn','back')+
      '<h1>'+say('Keyboard setup','Näppäimistö')+'</h1>'+
      button('keyReset',say('Reset','Palauta'),'smallBtn','refresh')+'</div>'+
      '<div class="keySheet"><div class="keyTabs">'+players.map(i=>
        '<button data-do="keyPlayer-'+i+'" style="--seat:'+View.colors[i]+'">'+svg('friends')+playerName(i)+'</button>'
      ).join('')+'</div><div class="keyPrefs"><button data-do="keyJumpUp" aria-pressed="false">'+
      '<i>'+svg('check')+'</i>'+say('Jump with Up','Hyppy myös ylös-näppäimellä')+'</button>'+
      '<span class="keySave"></span></div><div class="keyActions">'+groups.map(group=>
        '<div class="keyGroup">'+group.map(k=>'<button class="keyBind" data-do="keyBind-'+k+'">'+
          svg(({left:'prev',up:'prev',down:'next',right:'next'})[k]||k)+'<span>'+title(k)+'</span><kbd></kbd></button>'
        ).join('')+'</div>').join('')+'</div>'+
      '<div class="keyPrompt" role="status"></div><div class="keyBoard">'+KeyPreview.html()+'</div></div>'+
      '<p class="keyFoot">'+say('Esc cancels an edit or pauses a match. Menu controls stay the same.',
        'Esc peruu muutoksen tai keskeyttää pelin. Valikkojen ohjaus ei muutu.')+'</p>');
  }
  function paint(message='',saved=false){
    const layouts=players.map(Controls.keyLayout),map=layouts[player],defaults=Controls.defaultKeys(player);
    const jump=Controls.jumpWithUp(player),storage=Controls.keyStorageOK();
    const custom=!jump||Object.keys(map).some(k=>map[k]!==defaults[k]);
    $('.keySheet').style.setProperty('--seat',View.colors[player]);
    $('.keySheet').classList.toggle('capturing',!!listening&&!confirm);
    for(const i of players)$('[data-do="keyPlayer-'+i+'"]').setAttribute('aria-pressed',String(i===player));
    $('[data-do=keyJumpUp]').setAttribute('aria-pressed',String(jump));
    const reset=$('[data-do=keyReset]'),resetName=say('Reset ','Palauta ')+playerName(player);
    reset.setAttribute('aria-label',resetName);reset.querySelector('span').textContent=resetName;
    const status=$('.keySave');
    status.classList.toggle('unsaved',!storage);
    status.textContent=!storage?say('Session only','Vain nyt'):saved?say('Saved','Tallennettu'):
      custom?say('Custom','Oma'):say('Default','Oletus');
    for(const k of groups.flat()){
      const b=$('[data-do="keyBind-'+k+'"]'),value=keyName(map[k]);
      b.classList.toggle('listening',listening===k);
      b.setAttribute('aria-label',ownerName(player,k)+' · '+value);
      b.setAttribute('aria-pressed',String(listening===k));
      const cap=b.querySelector('kbd');
      cap.textContent=listening===k&&!confirm?'•••':shortName(map[k]);
      cap.classList.toggle('arrowKey',!!map[k]?.startsWith('Arrow'));
    }
    KeyPreview.paint($('.keyBoard'),layouts,player,map[listening]||null,say(false,true),title);
    const prompt=$('.keyPrompt');
    prompt.textContent=message||(listening?
      ownerName(player,listening)+' · '+say('Press a key or tap one below.','Paina näppäintä tai napauta sitä alta.'):
      say('Select an action, then press or tap its new key.','Valitse toiminto ja paina tai napauta uutta näppäintä.'));
    if(confirm){
      prompt.insertAdjacentHTML('beforeend','<div>'+button('keyConfirm',confirm.reset?say('Reset','Palauta'):say('Swap','Vaihda'),'keyYes')+
        button('keyCancel',say('Cancel','Peru'),'keyNo')+'</div>');
      focusUI($('[data-do=keyConfirm]'));
    }
  }
  function saved(message){
    listening=confirm=null;
    paint(message,true);SFX.play('ready');
  }
  function bind(code,swap=false){
    const k=listening,owner=Controls.keyOwner(code),old=Controls.keyLayout(player)[k];
    if(!Controls.validKey(code)){
      paint(say('This key is reserved. Choose another key.','Varattu näppäin. Valitse toinen.'));return;
    }
    if(owner&&!old){
      paint(say('Choose an unused key for Pause.','Valitse tauolle vapaa näppäin.'));return;
    }
    if(owner&&owner.player!==player&&!swap){
      confirm={code};
      paint(ownerName(owner.player,owner.action)+' · '+keyName(code)+'  ↔  '+ownerName(player,k)+' · '+keyName(old));
      return;
    }
    if(!Controls.rebindKey(player,k,code,swap))return;
    const other=owner&&code!==old?'   /   '+ownerName(owner.player,owner.action)+' · '+keyName(old):'';
    saved(ownerName(player,k)+' · '+keyName(code)+other);
  }
  function reset(){
    listening=null;confirm={reset:true};
    const affected=new Set();
    for(const code of Object.values(Controls.defaultKeys(player))){
      const other=Controls.keyOwner(code);
      if(other&&other.player!==player)affected.add(playerName(other.player));
    }
    const names=[...affected].join(', ');
    paint(say('Restore defaults for ','Palautetaanko oletukset pelaajalle ')+playerName(player)+'?'+
      (names?say(' Also swaps keys with ',' Näppäimiä vaihtuu myös pelaajilla ')+names+'.':''));
  }
  function back(){
    if(!listening&&!confirm)return false;
    const field=listening?'keyBind-'+listening:'keyReset';
    listening=confirm=null;
    paint();focusUI($('[data-do="'+field+'"]'));return true;
  }
  function action(cmd){
    if(cmd==='keyCancel'){back();return}
    if(confirm){
      if(cmd!=='keyConfirm'){back();return}
      if(confirm.reset){
        Controls.resetKeys(player);
        saved(playerName(player)+' · '+say('Default keys restored.','Oletusnäppäimet palautettu.'));
        focusUI($('[data-do=keyReset]'));
      }else{
        const k=listening;
        bind(confirm.code,true);
        focusUI($('[data-do="keyBind-'+k+'"]'));
      }
      return;
    }
    const [type,value]=cmd.split('-');
    if(type==='keycap'){
      if(listening)return bind(value);
      const owner=Controls.keyOwner(value);
      if(!owner){paint(keyName(value)+' · '+say('Free key. Select an action first.','Vapaa näppäin. Valitse ensin toiminto.'));return}
      player=owner.player;listening=owner.action;
    }else if(type==='keyPlayer'){
      player=Number(value);listening=null;
    }else if(type==='keyBind'){
      listening=listening===value?null:value;
    }else if(type==='keyReset')return reset();
    else if(type==='keyJumpUp'){
      const enable=!Controls.jumpWithUp(player);
      Controls.setJumpWithUp(player,enable);
      return saved(playerName(player)+' · '+(enable?say('Up also jumps.','Ylös myös hyppää.'):
        say('Up only aims. Use the Jump key to jump.','Ylös vain tähtää. Hyppää hyppynäppäimellä.')));
    }
    paint();SFX.play('move');
  }
  function key(e,down){
    const code=e.code;
    if(Controls.validKey(code))$('[data-key="'+code+'"]')?.classList.toggle('held',down);
    if(!down||code==='Escape')return false;
    if(e.repeat)return true;
    if(confirm){
      if(code==='ArrowLeft'||code==='ArrowRight'||code==='Tab'){
        const cancel=code==='ArrowRight'||code==='Tab'&&document.activeElement?.dataset.do==='keyConfirm';
        focusUI($(cancel?'[data-do=keyCancel]':'[data-do=keyConfirm]'));
      }else if(['Enter','NumpadEnter','Space'].includes(code)){
        action(document.activeElement?.dataset.do==='keyCancel'?'keyCancel':'keyConfirm');
      }
      return true;
    }
    if(!listening)return false;
    bind(code);
    return true;
  }
  function table(){
    const maps=players.map(Controls.keyLayout);
    return '<div class="bindings"><b></b>'+players.map(p=>'<b>'+playerName(p)+'</b>').join('')+
      groups.flat().map(k=>'<b>'+title(k)+'</b>'+maps.map(m=>'<span>'+shortName(m[k])+'</span>').join('')).join('')+'</div>';
  }
  function hint(i,lava){
    const map=Controls.keyLayout(i);
    const move=lava?['left','right']:['left','up','down','right'];
    const fight=lava?['jump']:['jump','attack','special','dodge','block'];
    const numpad=move.concat(fight).every(k=>map[k].startsWith('Numpad'));
    const keys=actions=>actions.map(k=>shortName(map[k]).replace('Num ',numpad?'':'N').replace(' Shift','⇧')).join(' ');
    return (numpad?'Num ':'')+keys(move)+' · '+(lava?svg('jump'):'')+keys(fight);
  }
  return {render,paint,action,back,key,table,hint};
};
