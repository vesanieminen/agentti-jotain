/* VÄISTÄ! — live controller setup. Keep the tester separate from normal
   menu commands so that every button, including Back, can be inspected. */
globalThis.GamepadSetup=({ui,say,button,svg,layer,padAccess,back,menu,focusUI})=>{
  const $=q=>ui.querySelector(q);
  const label=i=>say('Pad ','Ohjain ')+Controls.padNumber(i);
  const fight=['jump','attack','special','dodge','block','pause'];
  const directions=['left','up','down','right'];
  function actionNames(){
    const labels=say(['Jump','Attack','Special','Dodge','Block','Pause','Left','Up','Down','Right'],
      ['Hyppy','Isku','Erikoisliike','Väistö','Torjunta','Tauko','Vasen','Ylös','Alas','Oikea']);
    return Object.fromEntries([...fight,...directions].map((k,i)=>[k,labels[i]]));
  }
  const deviceName=d=>d.id.replace(/\s*\((?:STANDARD GAMEPAD|Vendor:).*$/i,'')||say('Gamepad','Peliohjain');
  const choices=[0,1,2,3,-1];
  const seatName=n=>n===-1?say('Off','Pois'):'P'+(n+1);
  const color=n=>View.colors[n]||'#90bbff';
  const cmd=(i,n)=>'seat-'+i+'-'+(n<0?'off':n);
  const caption=(el,text)=>{if(el.textContent!==text)el.textContent=text};
  const down=(d,n)=>d?.buttons[n]>=.5;
  let previous,selected,editing,hold,revision,blocked,lastDraw,lastKeys,shown,cursor,playing;
  let editor;
  const heading=()=>button('back',say('Back','Takaisin'),'smallBtn','back')+
    '<h1>'+say('Gamepad setup','Ohjainasetukset')+'</h1>'+
    button('padAuto',say('Auto assign','Automaattinen'),'smallBtn','refresh');
  const roster=()=>'<div class="padBar"><h2>'+say('Controllers','Ohjaimet')+
    '</h2><span class="padCount" role="status"></span></div><div class="padRows"></div><p class="padHint"></p>';
  function render(humans){
    playing=humans;
    editor=null;
    previous=new Map();
    shown=selected=editing=hold=lastDraw=null;
    revision=-1;
    return layer('<div class="head">'+heading()+'</div>'+
      '<div class="padDesk"><div class="padPanel padRoster">'+roster()+'</div>'+
      '<div class="padPanel padTest"><div class="padBar"><h2>'+say('Input test','Painiketesti')+
      '</h2><span class="padTarget"></span></div><div class="padPlot"><canvas width="252" height="120" '+
      'aria-label="'+say('Live gamepad','Ohjaimen tila')+'"></canvas></div>'+
      '<div class="padKeys"></div><div class="padNumbers">'+
      ['L','R','LT','RT'].map(k=>'<div><b>'+k+'</b><span></span></div>').join('')+
      '</div></div></div><p class="padFooter"></p>');
  }
  function empty(){
    if(blocked)return '<div class="padEmpty">'+svg('lock')+padAccess()+'</div>';
    return '<div class="padEmpty">'+svg('pad')+'<h3>'+say('Press any button','Paina mitä tahansa painiketta')+
      '</h3><p>'+say('Connect a gamepad via USB or Bluetooth, then press a button while this window is active.',
        'Yhdistä ohjain USB-kaapelilla tai Bluetoothilla ja paina painiketta tässä ikkunassa.')+'</p></div>';
  }
  function row(d){
    const tag=label(d.index);
    const remap=say('Remap','Muokkaa');
    return '<div class="padRow" data-device="'+d.index+'"><div class="padLine"><button class="padIdentify" data-do="test-'+d.index+'">'+
      svg('pad')+'<b>'+tag+'</b><span></span><i></i></button>'+
      '<button class="padEdit" data-do="remap-'+d.index+'" aria-label="'+remap+' · '+tag+'">'+
      svg('settings')+remap+'</button></div><div class="padSeats">'+choices.map(n=>
      '<button data-do="'+cmd(d.index,n)+'" aria-label="'+tag+' · '+seatName(n)+'" style="--seat:'+color(n)+'">'+
      seatName(n)+'</button>').join('')+'</div></div>';
  }
  function legend(){
    const actions=actionNames();
    return '<div class="padLegend"><h3>'+say('Fight controls','Taisteluohjaus')+'</h3>'+
      fight.map(k=>'<div><b></b>'+actions[k]+'</div>').join('')+'</div>';
  }
  function refresh(devices){
    const list=$('.padRows'),seats=Controls.seats();
    revision=Controls.revision();
    blocked=Controls.unavailable();
    caption($('.padCount'),devices.length+say(' connected',' yhdistetty'));
    $('.padDesk').classList.toggle('hasPads',!!devices.length);
    // Keep active focus and touch targets intact across assignments.
    const changed=devices.length!==previous.size||devices.some(d=>previous.get(d.index)?.id!==d.id);
    if(!devices.length)list.innerHTML=empty();
    else if(changed||!list.querySelector('.padRow')){
      list.innerHTML=devices.map(row).join('')+(devices.length<=2?legend():'');
      lastDraw=null;
      for(const d of devices){
        const el=list.querySelector('[data-device="'+d.index+'"] .padIdentify');
        el.title=d.id;
        el.querySelector('span').textContent=deviceName(d);
      }
    }
    for(const d of devices){
      const el=list.querySelector('[data-device="'+d.index+'"]'),seat=seats.indexOf(d.index);
      el.style.setProperty('--pad',color(seat));
      const auto=d.manual===undefined;
      el.classList.toggle('custom',d.custom);
      caption(el.querySelector('i'),auto?'Auto':seatName(seat));
      for(const [i,b] of el.querySelectorAll('.padSeats button').entries()){
        b.setAttribute('aria-pressed',String(seat===choices[i]&&!(auto&&seat<0)));
      }
    }
    const players=playing===1?'P1':'P1–P'+playing;
    caption($('.padHint'),playing?say('Players in this match','Tämän ottelun pelaajat')+' · '+players:
      devices.length?say('Choose P1–P4 to assign or swap pads. Solo uses P1.','Valitse P1–P4 tai vaihda paikkoja. Yksinpeli käyttää P1:tä.'):
        say('In Auto, the first pad you use gets P1.','Automaattitilassa ensimmäinen ohjain saa paikan P1.'));
  }
  function action(key){
    if(editor)return editAction(key);
    editing=hold=null;
    if(key==='padAuto'){
      Controls.autoAssign();
    }else{
      const [type,id,seat]=key.split('-');
      selected=Number(id);
      if(type==='remap')return openEditor(Controls.devices().find(d=>d.index===selected));
      if(type==='seat')Controls.assign(selected,seat==='off'?-1:Number(seat));
    }
    SFX.play(key.startsWith('test-')?'move':'ready');
  }
  // A short Start press is just a test. Holding Start deliberately switches
  // this pad to player selection. Require release before Start can switch back.
  function navigate(d,old,now){
    const press=n=>down(d,n)&&!down(old,n);
    if(editing===null){
      if(!down(d,9))hold=null;
      else if(press(9))hold=now;
      else if(hold!==null&&now-hold>=850){
        editing=d.manual===-1?4:Math.max(0,Controls.seats().indexOf(d.index));
        hold=null;SFX.play('move');
      }
      return;
    }
    if(press(1)){back();return true}
    if(press(2)){openEditor(d,true);return true}
    if(press(9)){editing=null;SFX.play('move')}
    else if(press(0)){Controls.assign(d.index,choices[editing]);SFX.play('ready')}
    else if(press(3)){Controls.autoAssign();editing=null;SFX.play('ready')}
    else{
      const left=press(14)||press(4)||d.axes[0]<-.55&&!(old?.axes[0]<-.55);
      const right=press(15)||press(5)||d.axes[0]>.55&&!(old?.axes[0]>.55);
      if(left||right){
        editing=(editing+(left?-1:1)+choices.length)%choices.length;
        SFX.play('move');
      }
    }
  }
  function test(d){
    const seat=Controls.seats().indexOf(selected);
    const accent=d?color(seat):'#4acbff',buttons=d?.buttons||[],axes=d?.axes||[];
    const signature=[selected,accent,buttons,axes].join('|');
    if(signature===lastDraw)return;
    lastDraw=signature;
    $('.padTest').style.setProperty('--pad',accent);
    PadArt.draw($('.padTest canvas'),buttons,axes,accent);
    const layout=Controls.layout(selected);
    ui.querySelectorAll('.padLegend b').forEach((el,i)=>{
      const buttons=layout[fight[i]];
      caption(el,buttons.map(n=>Controls.buttonName(selected,n)).join(' / '));
      el.classList.toggle('on',buttons.some(n=>down(d,n)));
    });
    if(editor)for(const b of ui.querySelectorAll('.padBind'))b.classList.toggle('on',down(d,+b.dataset.number));
    const pressed=[];
    buttons.forEach((v,i)=>{
      if(v>.01)pressed.push(Controls.buttonName(selected,i)+(v<1?' '+Math.round(v*100)+'%':''));
    });
    if(pressed.length)lastKeys=pressed.join(' · ');
    axes.forEach((v,i)=>{if(i>=4&&Math.abs(v)>.05)pressed.push('AX'+i+' '+v.toFixed(2))});
    const keys=$('.padKeys');
    keys.classList.toggle('reading',pressed.length>0);
    const idle=lastKeys?say('Last','Viimeisin')+' · '+lastKeys:say('Press a button','Paina painiketta');
    caption(keys,pressed.length?pressed.join(' · '):d?idle:say('Waiting for input','Odotetaan ohjainta'));
    const number=n=>axes[n]===undefined?'—':(axes[n]>=0?'+':'')+axes[n].toFixed(2);
    const values=[number(0)+' '+number(1),number(2)+' '+number(3),...[6,7].map(n=>buttons[n]===undefined?'—':Math.round(buttons[n]*100)+'%')];
    $('.padNumbers').querySelectorAll('span').forEach((el,i)=>caption(el,values[i]));
  }
  function highlight(current){
    const seat=Controls.seats().indexOf(selected);
    const info=current?label(selected)+(seat>=0?' · '+seatName(seat):current.manual===-1?' · '+seatName(-1):' · Auto'):'';
    caption($('.padTarget'),info);
    for(const el of ui.querySelectorAll('.padRow')){
      const active=+el.dataset.device===selected;
      el.classList.toggle('testing',active);
      if(active&&shown!==selected)el.scrollIntoView({block:'nearest'});
      const button=el.querySelector('.padIdentify');
      button.setAttribute('aria-pressed',String(active));
      el.querySelectorAll('.padSeats button').forEach((b,i)=>b.classList.toggle('aim',active&&editing===i));
    }
    shown=selected;cursor=editing;
    const footer=editing!==null?say('← → Player   ·   A Assign   ·   X Remap   ·   Y Auto   ·   Start Test   ·   B Back',
      '← → Pelaaja   ·   A Valitse   ·   X Muokkaa   ·   Y Auto   ·   Start Testi   ·   B Takaisin'):
      current?say('Press a button to identify a pad. Hold Start to assign or remap.',
        'Tunnista ohjain painamalla painiketta. Pidä Start pohjassa muokataksesi asetuksia.'):
      say('A / Y Jump   ·   X Attack   ·   B Special   ·   LB / RB Dodge   ·   LT / RT Block',
        'A / Y Hyppy   ·   X Isku   ·   B Erikoisliike   ·   LB / RB Väistö   ·   LT / RT Torjunta');
    caption($('.padFooter'),footer);
  }
  // Only the chosen controller can navigate the editor or supply a binding.
  function openEditor(d,fromPad=false){
    if(!d)return;
    selected=d.index;
    editing=hold=lastDraw=null;
    lastKeys='';
    const labels=actionNames(),map=Controls.layout(selected);
    editor={id:d.id,labels,listen:null,reset:false};
    const keys=k=>map[k].map((n,i)=>'<button class="padBind" data-do="bind-'+k+'-'+i+'"></button>').join('');
    $('.padDesk').classList.add('remapping');
    $('.head').innerHTML=button('back',say('Done','Valmis'),'smallBtn','back')+
      '<h1>'+say('Remap buttons','Painikeasetukset')+'</h1>'+
      button('resetPad',say('Reset pad','Palauta'),'smallBtn','refresh');
    $('.padRoster').innerHTML='<div class="padBar"><h2></h2><span class="layoutStatus" role="status"></span></div>'+
      '<div class="bindList">'+fight.map(k=>'<div class="bindRow">'+svg(k)+'<span>'+labels[k]+'</span>'+keys(k)+'</div>').join('')+
      '<div class="bindDirs">'+directions.map(k=>'<div><span>'+labels[k]+'</span>'+keys(k)+'</div>').join('')+
      '</div></div><p class="padHint" role="status"></p>';
    $('.padRoster h2').textContent=deviceName(d);
    $('.padRoster h2').title=d.id;
    editorMessage();
    if(fromPad)focusUI($('.padBind'));
    SFX.play('move');
  }
  function closeEditor(){
    editor=null;
    revision=-1;shown=lastDraw=null;
    $('.padDesk').classList.remove('remapping');
    $('.head').innerHTML=heading();
    $('.padRoster').innerHTML=roster();
  }
  function editorBack(){
    if(!editor)return false;
    if(editor.listen||editor.reset)editorMessage();
    else closeEditor();
    return true;
  }
  function editorMessage(message=''){
    editor.listen=null;editor.reset=false;
    const map=Controls.layout(selected),saved=Controls.layoutsSaved();
    const custom=Controls.devices().find(d=>d.index===selected)?.custom;
    const status=$('.layoutStatus');
    status.classList.toggle('unsaved',!saved);
    caption(status,!saved?say('Session only','Vain nyt'):message?say('Saved','Tallennettu'):
      custom?say('Custom','Oma'):say('Default','Oletus'));
    for(const b of ui.querySelectorAll('.padBind')){
      const [,action,i]=b.dataset.do.split('-'),n=map[action][i],name=Controls.buttonName(selected,n);
      b.classList.remove('listening');
      b.dataset.number=n;
      b.setAttribute('aria-label',editor.labels[action]+(map[action].length>1?' '+(+i+1):'')+' · '+name);
      caption(b,name);
    }
    $('.padRoster').classList.remove('listening');
    caption($('.padHint'),message||say('Select a button, then press its replacement.','Valitse painike ja paina sitten uutta painiketta.'));
    caption($('.padFooter'),say('A Change · B Done · Used buttons swap. Menu controls stay the same.',
      'A Muokkaa · B Valmis · Varatut painikkeet vaihtavat paikkaa. Valikkojen ohjaus ei muutu.'));
  }
  function editAction(key){
    const d=Controls.devices().find(p=>p.index===selected&&p.id===editor.id);
    if(!d)return closeEditor();
    if(key==='resetPad'){
      if(editor.reset){
        Controls.resetLayout(selected);lastDraw=null;
        editorMessage(say('Default buttons restored.','Oletuspainikkeet palautettu.'));
        SFX.play('ready');
      }else{
        editorMessage(say('Select reset again to restore this pad.','Palauta tämän ohjaimen asetukset painamalla uudelleen.'));
        editor.reset=true;editor.until=performance.now()+5000;
        SFX.play('move');
      }
      return;
    }
    if(!key.startsWith('bind-'))return;
    if(editor.listen?.key===key){editorMessage();return}
    editorMessage();
    const [,action,i]=key.split('-');
    editor.listen={key,action,slot:+i};
    editor.until=performance.now()+10000;
    $('.padRoster').classList.add('listening');
    const b=$('[data-do="'+key+'"]');
    b.classList.add('listening');caption(b,'•••');
    caption($('.padFooter'),say('Press the new button on '+label(selected)+'. Esc or tap again to cancel.',
      'Paina uutta painiketta ohjaimella '+Controls.padNumber(selected)+'. Peru Escillä tai napauttamalla uudelleen.'));
    SFX.play('move');
  }
  function capture(n){
    const {action,slot}=editor.listen,map=Controls.layout(selected),labels=editor.labels;
    const occupied=Object.keys(map).find(k=>map[k].includes(n));
    if(!Controls.rebind(selected,action,slot,n))return;
    const updated=Controls.layout(selected);
    const display=k=>labels[k]+' · '+updated[k].map(b=>Controls.buttonName(selected,b)).join(' / ');
    editorMessage(display(action)+(occupied&&occupied!==action?'   ↔   '+display(occupied):''));
    lastDraw=null;
    SFX.play('ready');
  }
  function editTick(d,old,now){
    // Capture only a fresh edge from this pad. A used to choose the field
    // must be released before it can become that field's new button.
    const press=n=>down(d,n)&&!down(old,n);
    const seat=Controls.seats().indexOf(selected);
    caption($('.padTarget'),label(selected)+(seat>=0?' · '+seatName(seat):''));
    test(d);
    if((editor.listen||editor.reset)&&now>=editor.until){editorMessage();return}
    if(editor.listen){
      caption($('.padHint'),editor.labels[editor.listen.action]+' · '+say('Press a button','Paina painiketta')+
        '  ('+Math.ceil((editor.until-now)/1000)+' s)');
      const n=d.buttons.findIndex((v,i)=>press(i));
      if(n!==-1)capture(n);
      return;
    }
    if(press(1))return back();
    if(press(0))return menu('ok');
    const tilt=(axis,dir)=>dir*d.axes[axis]>.55&&!(dir*old?.axes[axis]>.55);
    if(press(12)||tilt(1,-1))menu('up');
    else if(press(13)||tilt(1,1))menu('down');
    else if(press(14)||tilt(0,-1))menu('left');
    else if(press(15)||tilt(0,1))menu('right');
  }
  function tick(now){
    let devices=Controls.devices();
    if(editor){
      const d=devices.find(d=>d.index===selected&&d.id===editor.id);
      if(!d)closeEditor();
      else{
        editTick(d,previous.get(selected),now);
        previous=new Map(devices.map(d=>[d.index,d]));
        return;
      }
    }
    if(!devices.some(d=>d.index===selected&&previous.get(d.index)?.id===d.id)){
      selected=devices[0]?.index;
      editing=hold=null;
    }
    if(editing===null)for(const d of devices){
      const old=previous.get(d.index);
      const active=d.buttons.some((v,i)=>v>.15&&!(old?.buttons[i]>.15))||
        d.axes.slice(0,4).some((v,i)=>Math.abs(v)>.4&&!(Math.abs(old?.axes[i])>.4));
      if(active&&selected!==d.index){selected=d.index;hold=null}
    }
    let current=devices.find(d=>d.index===selected);
    if(current&&navigate(current,previous.get(selected),now))return;
    const changed=revision!==Controls.revision()||blocked!==Controls.unavailable();
    if(changed){
      // A gamepad assignment may have changed manual choices during this frame.
      devices=Controls.devices();
      current=devices.find(d=>d.index===selected);
      refresh(devices);
    }
    if(shown!==selected||previous.get(selected)?.id!==current?.id){lastKeys='';lastDraw=null}
    if(changed||shown!==selected||cursor!==editing)highlight(current);
    test(current);
    previous=new Map(devices.map(d=>[d.index,d]));
  }
  return {render,action,tick,back:editorBack};
};
