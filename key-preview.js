/* A compact physical map of the shared keyboard. The diagram and key
   capture use KeyboardEvent.code, so the two number blocks stay distinct. */
globalThis.KeyPreview=(()=>{
  'use strict';
  const letters=row=>[...row].map(c=>['Key'+c,c]);
  const numbers=(row,prefix)=>[...row].map(c=>[prefix+c,c]);
  // The main grid uses quarter-key units for staggered rows.
  const main=[
    ['Backquote','`'],...numbers('1234567890','Digit'),['Minus','-'],['Equal','='],['Backspace','Back',8],
    [null,'Tab',6],...letters('QWERTYUIOP'),['BracketLeft','['],['BracketRight',']'],['Backslash','\\',6],
    [null,'Caps',7],...letters('ASDFGHJKL'),['Semicolon',';'],['Quote',"'"],['Enter','Enter',9],
    ['ShiftLeft','⇧',5],['IntlBackslash','⟨'],...letters('ZXCVBNM'),['Comma',','],['Period','.'],['Slash','/'],['ShiftRight','Shift',11],
    [null,'Ctrl',5],[null,'◆',5],[null,'Alt',5],['Space','Space',25],[null,'Alt',5],[null,'◆',5],[null,'☰',5],[null,'Ctrl',5]
  ];
  const nav=[
    ['Insert','Ins'],['Home','Home'],['PageUp','Pg↑'],['Delete','Del'],['End','End'],['PageDown','Pg↓'],
    ['ArrowUp','↑'],['ArrowLeft','←'],['ArrowDown','↓'],['ArrowRight','→']
  ];
  const numPad=[
    [null,'Num'],['NumpadDivide','/'],['NumpadMultiply','*'],['NumpadSubtract','-'],
    ...numbers('789','Numpad'),['NumpadAdd','+',4,2],
    ...numbers('456','Numpad'),...numbers('123','Numpad'),['NumpadEnter','↵',4,2],
    ['Numpad0','0',8],['NumpadDecimal','.']
  ];
  function cap([code,text,width=4,height=1]){
    const size=width===4&&height===1?'':'style="--wide:'+width+';--tall:'+height+'"';
    if(!code)return '<span class="keyCap inert" aria-hidden="true" '+size+'>'+text+'</span>';
    return '<button type="button" class="keyCap" tabindex="-1" data-key="'+code+'" data-do="keycap-'+code+'" '+size+'>'+text+'</button>';
  }
  function html(){
    return '<div class="keyDeck"><div>'+main.map(cap).join('')+'</div><div class="keyNav">'+
      nav.slice(0,6).map(cap).join('')+'<i aria-hidden="true"></i>'+nav.slice(6).map(cap).join('')+
      '</div><div class="keyNum">'+numPad.map(cap).join('')+'</div></div>';
  }
  const labels={
    Backspace:['Backspace','Askelpalautin'],ShiftLeft:['Left Shift','Vasen Shift'],ShiftRight:['Right Shift','Oikea Shift'],
    Space:['Space','Väli'],ArrowUp:['Up arrow','Nuoli ylös'],ArrowLeft:['Left arrow','Nuoli vasemmalle'],
    ArrowRight:['Right arrow','Nuoli oikealle'],ArrowDown:['Down arrow','Nuoli alas']
  };
  function paint(container,layouts,player,listening,fi,actionName){
    const lang=fi?1:0,assigned=new Map();
    layouts.forEach((layout,i)=>{
      for(const [action,code] of Object.entries(layout))if(code)assigned.set(code,{i,action});
    });
    for(const key of container.querySelectorAll('button.keyCap')){
      const code=key.dataset.key,owner=assigned.get(code);
      const name=labels[code]?.[lang]||(code.startsWith('Numpad')?'Num '+(code==='NumpadEnter'?'Enter':key.textContent):
        code.startsWith('Page')?code.replace('Page','Page '):key.textContent);
      const title=owner?name+' · P'+(owner.i+1)+' · '+actionName(owner.action):name;
      if(code==='Space')key.textContent=name;
      key.title=title;key.setAttribute('aria-label',title);
      key.classList.toggle('mapped',!!owner);
      key.classList.toggle('mine',owner?.i===player);
      key.classList.toggle('listening',code===listening);
      key.style.setProperty('--owner',owner?View.colors[owner.i]:'');
    }
  }
  return {html,paint};
})();
