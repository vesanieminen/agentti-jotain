/* VÄISTÄ! — live controller setup. Keep the tester separate from normal
   menu commands so that every button, including Back, can be inspected. */
globalThis.GamepadSetup=({ui,say,button,svg,layer,padAccess,back})=>{
  const $=q=>ui.querySelector(q);
  const label=i=>say('Pad ','Ohjain ')+Controls.padNumber(i);
  const names=['A','B','X','Y','LB','RB','LT','RT','Select','Start','L3','R3','↑','↓','←','→','Home'];
  const bindings=[[0,3],[2],[1],[4,5],[6,7],[9]];
  const choices=[0,1,2,3,-1];
  const seatName=n=>n===-1?say('Off','Pois'):'P'+(n+1);
  const color=n=>View.colors[n]||'#90bbff';
  const cmd=(i,n)=>'seat-'+i+'-'+(n<0?'off':n);
  const caption=(el,text)=>{if(el.textContent!==text)el.textContent=text};
  const down=(d,n)=>d?.buttons[n]>=.5;
  let previous,selected,editing,hold,revision,blocked,lastDraw,lastKeys,shown,cursor,playing;
  function render(humans){
    playing=humans;
    previous=new Map();
    shown=selected=editing=hold=lastDraw=null;
    revision=-1;
    return layer('<div class="head">'+button('back',say('Back','Takaisin'),'smallBtn','back')+
      '<h1>'+say('Gamepad setup','Ohjainasetukset')+'</h1>'+
      button('padAuto',say('Auto assign','Automaattinen'),'smallBtn','refresh')+'</div>'+
      '<div class="padDesk"><div class="padPanel padRoster"><div class="padBar"><h2>'+
      say('Controllers','Ohjaimet')+'</h2><span class="padCount" role="status"></span></div>'+
      '<div class="padRows"></div><p class="padHint"></p></div>'+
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
    return '<div class="padRow" data-device="'+d.index+'"><button class="padIdentify" data-do="test-'+d.index+'">'+
      svg('pad')+'<b>'+tag+'</b><span></span><i></i></button><div class="padSeats">'+choices.map(n=>
      '<button data-do="'+cmd(d.index,n)+'" aria-label="'+tag+' · '+seatName(n)+'" style="--seat:'+color(n)+'">'+
      seatName(n)+'</button>').join('')+'</div></div>';
  }
  function legend(){
    const actions=say(['Jump','Attack','Special','Dodge','Block','Pause'],
      ['Hyppy','Isku','Erikoisliike','Väistö','Torjunta','Tauko']);
    return '<div class="padLegend"><h3>'+say('Fight controls','Taisteluohjaus')+'</h3>'+
      bindings.map((keys,i)=>'<div><b>'+keys.map(n=>names[n]).join(' / ')+'</b>'+actions[i]+'</div>').join('')+'</div>';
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
        el.querySelector('span').textContent=d.id.replace(/\s*\((?:STANDARD GAMEPAD|Vendor:).*$/i,'')||
          say('Gamepad','Peliohjain');
      }
    }
    for(const d of devices){
      const el=list.querySelector('[data-device="'+d.index+'"]'),seat=seats.indexOf(d.index);
      el.style.setProperty('--pad',color(seat));
      const auto=d.manual===undefined;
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
    editing=hold=null;
    if(key==='padAuto'){
      Controls.autoAssign();
    }else{
      const [type,id,seat]=key.split('-');
      selected=Number(id);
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
    ui.querySelectorAll('.padLegend b').forEach((el,i)=>el.classList.toggle('on',bindings[i].some(n=>down(d,n))));
    const pressed=[];
    buttons.forEach((v,i)=>{
      if(v>.01)pressed.push((d.standard&&names[i]||'B'+i)+(v<1?' '+Math.round(v*100)+'%':''));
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
    const footer=editing!==null?say('← → Player   ·   A Assign   ·   Y Auto   ·   Start Test   ·   B Back',
      '← → Pelaaja   ·   A Valitse   ·   Y Auto   ·   Start Testi   ·   B Takaisin'):
      current?say('Press a button to identify a pad. Hold Start to assign with the gamepad.',
        'Tunnista ohjain painamalla painiketta. Valitse pelaaja pitämällä Start pohjassa.'):
      say('A / Y Jump   ·   X Attack   ·   B Special   ·   LB / RB Dodge   ·   LT / RT Block',
        'A / Y Hyppy   ·   X Isku   ·   B Erikoisliike   ·   LB / RB Väistö   ·   LT / RT Torjunta');
    caption($('.padFooter'),footer);
  }
  function tick(now){
    let devices=Controls.devices();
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
  return {render,action,tick};
};
