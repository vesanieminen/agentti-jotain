/* VÄISTÄ! • Web Audio. Loops start on the first gesture. Render each short
   arcade cue once, then pitch and position the cached PCM for each voice. */
(() => {
  'use strict';
  const unit = n => Math.max(0, Math.min(1, Number(n) || 0));
  const levels = {music: .6, sound: .8};
  const cache = new Map(), recent = new Map();
  let ctx, bus, music, rain, effects, cutoff, duck, scene = 'menu', sleep;
  let ordinary, race, hotTrack, climbing=false, heat=0;

  // [music, low-pass cutoff, rain]. Keep the same playhead through menus.
  const scenes = {
    menu: [.56, 2700, .24],
    match: [.86, 18500, .095],
    pause: [.26, 710, .18],
    end: [.61, 5800, .16],
    hidden: [0, 710, 0]
  };

  function target(param, value, seconds) {
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, seconds);
  }
  function balance() {
    if (!ctx) return;
    const [score, hz, ambience] = scenes[scene];
    target(music.gain, levels.music * score, .045);
    target(cutoff.frequency, Math.min(hz, ctx.sampleRate * .47), .06);
    target(rain.gain, levels.sound * ambience * (climbing?.22:1), .08);
    target(effects.gain, levels.sound, .012);
    target(bus.gain, scene === 'hidden' ? 0 : .82, .008);
  }
  function set(options = {}) {
    for (const key of ['music','sound']) {
      if (options[key] != null) levels[key] = unit(options[key]);
    }
    balance();
  }
  function wake() {
    if (ctx.state !== 'running' && scene !== 'hidden') ctx.resume().catch(() => {});
  }
  function mode(name) {
    if (!Object.prototype.hasOwnProperty.call(scenes, name) || scene === name) return;
    scene = name;
    if (!ctx) return;
    balance();
    clearTimeout(sleep);
    if (scene === 'hidden') {
      sleep = setTimeout(() => ctx.suspend().catch(() => {}), 100);
    } else wake();
  }

  async function loop(file, duration, output, offset=0) {
    const path = 'assets/' + file + '.mp3';
    try {
      const response = await fetch(globalThis.assetURL ? globalThis.assetURL(path) : path);
      if (!response.ok) throw new Error(response.statusText);
      const data = await response.arrayBuffer();
      const buffer = await new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail));
      const source = ctx.createBufferSource(), start = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      // Most decoders remove both MP3 priming and padding via the LAME tag.
      // Account for engines that preserve the full frames.
      const extra = Math.max(0, buffer.duration - duration);
      source.loopStart = extra > .01 ? Math.min(extra, 1105 / (file === 'rain' ? 32000 : 48000)) : 0;
      source.loopEnd = Math.min(buffer.duration, source.loopStart + duration);
      start.gain.value = 0;
      start.connect(output);
      source.connect(start);
      source.start(0, source.loopStart + offset);
      target(start.gain, 1, .17);
      return source;
    } catch (error) {
      // A missing file or offline server must leave the other channels usable.
      console.warn('Audio unavailable:', path, error.message);
    }
  }

  // The climb cue is a 32-bar, 120 BPM loop. Fade the two soundtracks
  // independently of the music slider and keep both playheads continuous.
  const bpm = heat => 120 + 54*Math.sqrt(unit(heat));
  function tempo(next) {
    heat=unit(next);
    if(hotTrack)target(hotTrack.playbackRate,bpm(heat)/120,.18);
  }
  function crossfade(){
    const active=hotTrack&&climbing;
    target(ordinary.gain,active?0:1,.085);
    target(race.gain,active?1:0,.085);
    balance();
  }
  let starting=false;
  async function climb(active){
    climbing=active;
    heat=0;
    if(!ctx)return;
    if(active&&!hotTrack&&!starting){
      starting=true;
      // Enter at the first melodic phrase, even for very short rounds.
      hotTrack=await loop('tulikoe',64,race,16);
      starting=false;
    }
    tempo(heat);
    crossfade();
  }
  function unlock() {
    if (ctx) return wake();
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    try {
      ctx = new Context({latencyHint: 'interactive'});
    } catch { return; }
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 5;
    limiter.ratio.value = 14;
    limiter.attack.value = .002;
    limiter.release.value = .12;
    limiter.connect(ctx.destination);
    bus = ctx.createGain();
    bus.connect(limiter);
    effects = ctx.createGain();
    rain = ctx.createGain();
    music = ctx.createGain();
    ordinary = ctx.createGain();
    race = ctx.createGain();
    race.gain.value=0;
    ordinary.connect(music);
    race.connect(music);
    duck = ctx.createGain();
    cutoff = ctx.createBiquadFilter();
    cutoff.type = 'lowpass';
    cutoff.Q.value = -3;
    effects.connect(bus);
    rain.connect(bus);
    music.connect(cutoff);
    cutoff.connect(duck);
    duck.connect(bus);
    balance();
    wake();
    // Prime the device while still inside the touch/key event on mobile.
    const prime = ctx.createBufferSource();
    prime.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    prime.connect(bus);
    prime.start();
    loop('vaista', 80, ordinary);
    loop('rain', 13, rain);
    if(climbing)climb(true);
    const queue = [...names];
    const warm = () => {
      sound(queue.shift());
      if (queue.length) setTimeout(warm, 24);
    };
    setTimeout(warm, 40);
  }

  // Synthesis parameters use milliseconds and Hz. Short attacks and pitched
  // transients read on small speakers, with a second layer for low impacts.
  const rate = 24000;
  const aliases = {swing:'slash', punch:'combo', shot:'shoot', dash:'dodge',
    reflect:'parry', recover:'boost', pickup:'ready'};
  const names = new Set(('move confirm back pause resume ready count go win ' +
    'jump double land dodge perfect slash spin slam hook boost smoke combo ' +
    'shoot shot2 reload hit heavy launch parry sign ko respawn warning overtime burn spring melt climbMark record ' +
    'kipinaSelect kipinaJump spark flip dive flash bolt pulse ' +
    'roniSelect roniJump yoyo orbit walk reel zip trick ' +
    'toniSelect toniJump riff shred slide chord stage amp ' +
    'itemDrop collect superDrop charged superStart superFire superHit hammer hammerDown rocket block thunder ' +
    'guardUp guardHit guardBreak ' +
    'karhuSelect karhuJump knuckle heave stomp clap bound guard counter').split(' '));
  const stable = new Set('move confirm back pause resume ready count go win respawn record kipinaSelect karhuSelect roniSelect toniSelect charged superStart'.split(' '));
  const accents = {ko: .46, win: .62, launch: .18, go: .23, perfect: .17, parry: .095,
    overtime: .6, counter: .19, record: .24, superDrop:.18, charged:.23,
    superStart:.72, superFire:.68, superHit:.52, hammerDown:.11, guardBreak:.31};

  function sound(name) {
    if (cache.has(name)) return cache.get(name);
    const pcm = new Float32Array(rate);
    let used = 0, seed = 134237;
    // Band-pass filtered air or a gliding oscillator. Extra odd harmonics
    // give a rounded pulse-wave edge without folding a square wave.
    function layer(ms, length, gain, from, to = from, attack = 1, decay = 4, color = 0) {
      const n = Math.round(length * rate / 1000), start = Math.round(ms * rate / 1000);
      const a = Math.max(1, attack * rate / 1000);
      let phase = 0, low = 0, band = 0;
      const ratio = Math.pow(to / from, 1 / n);
      let hz = from;
      for (let i = 0; i < n; i++, hz *= ratio) {
        const env = Math.min(1, i / a, (n-i) / 80) * Math.exp(-decay * Math.max(0,i-a) / n);
        let value;
        if (color < 0) {
          // Topology-preserving state-variable filter, swept at audio rate.
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const g = Math.tan(Math.PI * hz / rate);
          const input = seed / 2147483648 - 1;
          const v = (band + g * (input - low)) / (1 + g * (g + .84));
          const u = low + g * v;
          band = 2 * v - band;
          low = 2 * u - low;
          value = v * Math.sqrt(3200 / hz);
        } else {
          const s = Math.sin(phase);
          value = s + color * s * (1 - s * s);
          phase += Math.PI * 2 * hz / rate;
        }
        pcm[start+i] += gain * value * env;
      }
      used = Math.max(used, start+n);
    }
    const air = (t,d,v,f,g=f,a=1,k=4) => layer(t,d,v,f,g,a,k,-1);
    const chip = (t,d,v,f,g=f,a=1,k=4) => layer(t,d,v,f,g,a,k,1.08);
    function ring(t,d,v,f) {
      layer(t,d,v,f);
      layer(t,d*.59,v*.50,f*1.52);
      layer(t,d*.40,v*.28,f*2.71);
    }
    function crack(t,v) {
      air(t,27,.87*v,4800,1600,.3);
      chip(t,23,.4*v,1020,230,.3);
    }
    function thump(t,v,d=130) {
      chip(t,d*.26,.48*v,285,87);
      layer(t+3,d,v,133,47,3);
    }
    function blade(t,v) {
      air(t,95,.29*v,470,2200,35,3.8);
      air(t+33,168,.62*v,2400,245,21,4.8);
      layer(t+33,178,.15*v,405,85,21,5);
      ring(t+49,184,.082*v,1490);
      layer(t+38,89,.061*v,2410,1160,14);
    }
    function impact(v) {
      crack(0,v);
      air(0,94,.85*v,1450,410,2,5);
      thump(4,.98*v,173);
      air(16,87,.48*v,2800,640,2);
      chip(12,65,.28*v,410,82);
    }
    // Kipinä's skates leave a pitch bend and a sputtering electrical tail.
    function arc(t,d,v,from,to) {
      chip(t,d,.22*v,from,to,2,2.8);
      layer(t+2,d,.12*v,from*2.08,to*1.94,1,4);
      air(t,d,.31*v,3600,1350,1,3);
      for (let i=0; i<6; i++) {
        const at=t+d*(i*i+2*i)/34;
        const level=v*(1-i*.11);
        air(at,15,.6*level,4950,1860,.25);
        chip(at,16,.21*level,2150-i*140,470,.4);
      }
    }
    // Karhu's gauntlets have a hollow metallic clunk. Short, inharmonic
    // shards carry the ice effects above even a deep bass impact.
    function brass(t,v) {
      thump(t,.54*v,179);
      air(t,81,.57*v,1240,260);
      layer(t,158,.19*v,373,340);
      layer(t+2,130,.13*v,896,883);
      layer(t,72,.084*v,1970,1910);
    }
    function shards(t,v) {
      for (let i=0; i<6; i++) {
        const at=t+i*(11+i*5), level=v*(1-i*.125);
        const hz=1320+(i*920)%1670;
        layer(at,162,.15*level,hz,hz*1.02);
        layer(at,86,.079*level,hz*1.71);
        air(at,43,.31*level,4900,1970,.5);
        layer(at,26,.12*level,hz*1.52,hz*.57,.4);
      }
    }
    // Roni's bearing whistles on the throw, then snaps back to his hand.
    function spool(t,d,v,hz){
      layer(t,d,.26*v,hz,hz*.29,8,2.4);
      air(t,d,.41*v,3950,560,12,2.8);
      chip(t+d*.8,d*.85,.17*v,hz*.28,hz*1.14,24,1.8);
      ring(t+d*1.56,90,.16*v,hz*1.6);
    }
    // A pick scrape and three slightly detuned strings on a crunchy amp.
    function strum(t,d,v,hz,bend=1){
      air(t,50,.44*v,4200,650);
      for(const [i,r] of [1,1.497,2.012].entries()){
        const f=hz*r;
        chip(t+9*i,d,v*.23,f*1.018,f*bend,3,2.5);
        chip(t+9*i,d*.8,v*.12,f*2.99,f*3*bend,2,3.8);
        layer(t+10*i,d*.57,v*.075,f*5,f*4.97*bend);
      }
    }
    switch (name) {
      case 'roniSelect':
        spool(0,141,1,710);crack(238,.53);ring(241,298,.22,1270);break;
      case 'roniJump':
        chip(0,118,.21,272,761,7,2.6);air(0,89,.29,820,3100);ring(89,90,.12,1340);break;
      case 'yoyo':spool(0,141,.91,780);break;
      case 'orbit':spool(0,187,.89,1060);air(44,131,.32,920,2900);break;
      case 'walk':spool(0,176,.85,536);air(57,169,.46,420,1470);break;
      case 'reel':spool(0,188,1,840);blade(204,.68);crack(318,.5);break;
      case 'zip':chip(0,219,.33,196,1318,26);spool(45,99,.81,1150);break;
      case 'trick':
        for(let i=0;i<3;i++)spool(i*97,81,.78,768+i*135);
        break;
      case 'toniSelect':strum(0,485,.91,123,.96);thump(17,.31);ring(41,294,.1,981);break;
      case 'toniJump':strum(0,141,.62,192,1.88);air(0,126,.23,1200,4800);break;
      case 'riff':strum(0,224,.8,138,.72);blade(0,.6);break;
      case 'shred':strum(0,274,.79,162,1.71);air(31,162,.38,612,2900);break;
      case 'slide':air(0,301,.51,2900,244,28);strum(22,213,.62,189,.41);break;
      case 'chord':strum(76,459,1,110);crack(84,.51);thump(91,.45,340);break;
      case 'stage':strum(0,328,.9,123,2.25);blade(18,.76);break;
      case 'amp':strum(0,199,.58,211,.43);brass(178,.64);strum(175,395,.95,84);break;
      case 'itemDrop':ring(0,227,.18,1174);ring(72,260,.18,880);air(0,159,.16,2800,470);break;
      case 'collect':chip(0,99,.23,540,1190);ring(68,279,.21,1350);break;
      case 'superDrop':
        ring(0,575,.27,792);shards(85,.75);layer(0,446,.21,104,550,48,3);break;
      case 'charged':
        chip(0,186,.25,210,1221,12);ring(132,457,.23,1100);shards(148,.72);break;
      case 'superStart':
        thump(0,.91,557);air(0,425,.61,3100,167,5);
        layer(46,642,.33,71,550,420,5);shards(218,.72);ring(153,625,.15,664);break;
      case 'superFire':
        crack(0,.68);air(0,631,.63,3220,268,16,3);layer(0,602,.42,127,45);
        chip(155,525,.24,69,758,429,3);air(224,474,.43,416,3302,379);break;
      case 'superHit':
        impact(1.05);brass(51,.83);air(50,630,.66,3300,114,10);
        layer(42,704,.61,92,32,12);shards(90,.92);break;
      case 'hammer':blade(0,1.24);chip(0,148,.22,296,51,28);break;
      case 'hammerDown':brass(0,.94);thump(6,.64,233);ring(3,239,.13,921);break;
      case 'rocket':crack(0,.58);air(0,320,.49,1680,207);chip(0,231,.18,264,872);break;
      case 'block':ring(0,275,.22,932);chip(2,118,.21,381,873);air(0,61,.38,3970,980);break;
      case 'guardUp':
        // A short intake followed by the elastic thrum of the barrier.
        air(0,124,.28,380,1770,16);layer(4,156,.22,158,492,9,3);
        layer(32,170,.11,836,716,4);break;
      case 'guardHit':
        crack(0,.41);thump(1,.32,116);
        chip(3,107,.26,542,131,3);ring(13,145,.17,806);break;
      case 'guardBreak':
        // The same thrum collapses, scattering bright glass fragments.
        impact(.72);layer(0,326,.33,492,52,3,3);
        shards(10,.94);shards(109,.62);air(29,409,.35,3080,171,29);break;
      case 'thunder':arc(0,123,1,1090,118);thump(29,.72,249);air(15,370,.53,810,124);break;
      case 'move':
        chip(0,46,.18,640,410);
        air(0,30,.19,2300);
        break;
      case 'confirm':
      case 'resume':
        chip(0,76,.21,586);
        ring(47,185,.21,879);
        air(0,45,.25,2800);
        break;
      case 'back':
      case 'pause':
        chip(0,70,.20,585,510);
        chip(45,115,.19,392,292);
        break;
      case 'ready':
        crack(0,.35);
        chip(0,104,.19,437,441);
        ring(45,200,.22,880);
        ring(96,260,.14,1174);
        break;
      case 'count':
        thump(0,.32);
        chip(0,153,.22,585,586,2,2);
        layer(0,176,.17,880,878,3,3);
        break;
      case 'go':
        thump(0,.56,270);
        air(0,330,.52,2400,430,4);
        chip(0,278,.23,582,590,2,2);
        ring(0,520,.23,1174);
        ring(92,430,.10,1174);
        break;
      case 'win':
        thump(0,.64,370);
        air(0,620,.43,3500,400,4);
        ring(2,740,.19,586);
        ring(4,640,.14,881);
        ring(49,740,.14,1174);
        air(140,650,.16,770,5700,104);
        ring(255,684,.11,1758);
        break;
      case 'jump':
      case 'double':
        thump(0,.20,74);
        air(0,105,.25,820,3100,6);
        chip(4,126,.13,name === 'double' ? 360 : 211,name === 'double' ? 1030 : 560,5,3);
        if (name === 'double') ring(50,121,.064,1350);
        break;
      case 'land':
        thump(0,.29,96);
        air(0,72,.25,1650,520);
        air(14,86,.23,3100,1280);
        break;
      case 'dodge':
        air(0,150,.36,460,3160,17);
        air(24,184,.35,2340,230,18);
        layer(6,123,.14,210,75,9);
        break;
      case 'perfect':
        air(0,285,.31,850,110,11,3);
        chip(0,275,.20,1220,189,4,4);
        ring(20,379,.18,1760);
        ring(126,241,.08,1760);
        break;
      case 'slash':
        blade(0,1.14);
        break;
      case 'spin':
        blade(0,.87);
        blade(159,1.12);
        ring(205,180,.076,1100);
        break;
      case 'slam':
        thump(0,.59,270);
        air(0,175,.52,1500,140);
        air(6,329,.21,3200,540);
        ring(9,240,.094,735);
        break;
      case 'hook':
        air(0,200,.37,590,2400,8);
        chip(2,160,.13,250,852,11,2);
        for (let i=0; i<5; i++) ring(18+i*24,76,.064,1280+i*166);
        break;
      case 'boost':
        crack(0,.64);
        thump(0,.47,195);
        air(2,248,.51,1800,275,2);
        layer(15,236,.17,177,850,17);
        break;
      case 'smoke':
        thump(0,.47,156);
        air(0,342,.48,720,3300,8);
        air(9,150,.31,4800,470,7);
        break;
      case 'combo':
        air(0,114,.47,1700,290,13);
        chip(1,92,.16,317,95,12);
        break;
      case 'kipinaSelect':
        arc(0,82,.69,257,1280);
        ring(62,223,.15,1150);
        arc(83,108,.4,1420,460);
        break;
      case 'kipinaJump':
        air(0,94,.27,580,2560,5);
        arc(2,106,.53,286,940);
        break;
      case 'spark':
        air(0,122,.35,620,3400,37);
        arc(39,112,.88,1310,151);
        thump(45,.23,80);
        break;
      case 'flip':
        air(0,149,.4,440,2650,40);
        arc(43,117,.73,174,1280);
        arc(139,79,.49,1210,372);
        break;
      case 'dive':
        arc(0,55,.6,388,1470);
        air(32,178,.48,2870,284,31);
        chip(46,156,.25,828,83,12,2.3);
        break;
      case 'flash':
        arc(0,53,.74,240,1360);
        air(18,226,.54,4120,360,34);
        chip(39,139,.24,515,74,7,2.5);
        arc(149,88,.43,1220,256);
        break;
      case 'bolt':
        thump(0,.35,130);
        air(0,235,.35,460,3150,10);
        arc(0,114,.79,178,933);
        arc(82,96,.68,1280,325);
        arc(165,113,.61,464,1870);
        break;
      case 'pulse':
        chip(0,108,.16,193,991,60,2);
        air(0,144,.29,320,3800,67);
        arc(105,195,.9,1360,135);
        thump(116,.49,256);
        arc(171,203,.58,890,164);
        break;
      case 'karhuSelect':
        brass(0,.39);
        brass(108,.48);
        shards(117,.53);
        break;
      case 'karhuJump':
        thump(0,.21,116);
        air(0,138,.21,375,1480,7);
        chip(1,138,.125,144,412,3,3);
        layer(15,107,.073,856,902);
        break;
      case 'knuckle':
        brass(0,.43);
        air(42,199,.58,940,207,66);
        chip(69,151,.23,311,71,35);
        air(96,103,.32,2140,650,13);
        break;
      case 'heave':
        brass(0,.46);
        air(33,195,.65,313,2270,52);
        chip(52,137,.17,119,441,30,3);
        shards(94,.45);
        break;
      case 'stomp':
        air(0,167,.41,2240,183,26);
        chip(17,148,.17,400,85,12,2.1);
        brass(147,.91);
        thump(163,.31,304);
        shards(151,.94);
        break;
      case 'clap':
        air(0,188,.42,280,2510,107);
        crack(163,.67);
        brass(167,.71);
        shards(171,1);
        air(172,318,.46,3250,512,32);
        break;
      case 'bound':
        brass(0,.84);
        air(4,233,.51,320,3180,36);
        chip(22,196,.23,105,535,9,2.7);
        shards(88,.53);
        break;
      case 'guard':
        air(0,226,.34,2110,334,14);
        layer(4,277,.13,314,381,9,1.8);
        layer(7,270,.1,391,379,11,2);
        shards(23,.69);
        break;
      case 'counter':
        crack(0,.74);
        brass(1,.83);
        shards(4,1.08);
        ring(14,330,.18,1110);
        air(35,292,.45,4600,550,9);
        break;
      case 'shoot':
      case 'shot2':
        crack(0,.85);
        air(0,96,.86,2450,670,.5,5);
        chip(0,57,.44,388,89,.5);
        layer(3,95,.32,157,78,2);
        chip(9,65,.14,1490,289,1);
        air(13,62,.48,4600,2500,.5,5);
        ring(28,78,.072,2140);
        air(27,156,.15,860,215);
        if (name === 'shot2') {
          ring(92,132,.053,2180);
          ring(148,115,.037,2390);
        }
        break;
      case 'reload':
        crack(0,.33);
        crack(83,.44);
        ring(85,77,.048,1830);
        break;
      case 'hit':
        impact(.60);
        break;
      case 'heavy':
      case 'launch':
        impact(.93);
        crack(29,.51);
        air(33,205,.57,890,154);
        layer(41,265,.39,98,42);
        if (name === 'launch') {
          air(68,431,.40,340,3300,48,5);
          chip(76,296,.125,270,1205,14);
        }
        break;
      case 'parry':
        crack(0,.73);
        ring(1,278,.29,1520);
        layer(9,101,.15,2420,470,1);
        ring(67,146,.069,1520);
        break;
      case 'sign':
        thump(0,.37);
        chip(0,186,.17,263,865,1,3);
        ring(1,186,.165,746);
        ring(47,275,.17,1120);
        break;
      case 'spring':
        thump(0,.37);
        chip(0,163,.22,148,1060,2,2);
        air(13,182,.24,380,2950,21);
        ring(111,245,.14,1520);
        break;
      case 'climbMark':
        chip(0,83,.145,822,886);
        ring(58,220,.13,1318);
        break;
      case 'record':
        thump(0,.3,156);
        chip(0,101,.15,310,1470,3,2);
        air(0,255,.25,420,3750,48);
        ring(79,448,.23,1174);
        ring(91,389,.145,1762);
        ring(149,290,.09,2350);
        break;
      case 'melt':
        impact(.72);
        air(13,665,.76,4100,204,21,4);
        thump(30,.58,456);
        chip(20,354,.23,628,70,7,2);
        for(let i=0;i<8;i++)air(68+i*44,33,.26,782+i*196,369,2,2);
        break;
      case 'warning':
        chip(0,106,.17,756,768,1,2);
        chip(118,102,.14,756,768,1,2);
        break;
      case 'overtime':
        // A short warning siren, then the low rumble of the first surge.
        chip(0,370,.24,310,625,27,1.8);
        chip(234,440,.17,320,687,33,1.9);
        air(0,950,.62,92,415,230,3);
        thump(288,.56,525);
        air(307,604,.38,1680,380,15,4);
        break;
      case 'burn':
        thump(0,.71,235);
        air(0,524,.78,870,4100,16,5.4);
        air(24,287,.57,258,1090,13,4);
        chip(13,183,.22,167,795,3,3);
        for(let i=0;i<6;i++)air(30+i*39,24,.29,2070+i*94,606,1,3);
        break;
      case 'ko':
        impact(.96);
        air(9,573,.65,1360,130,13,5);
        air(54,594,.30,3300,970,3);
        thump(54,.59,596);
        chip(66,470,.25,582,67,13,3);
        ring(74,703,.11,1174);
        break;
      case 'respawn':
        air(0,342,.22,310,3850,47);
        chip(4,244,.115,196,879,23);
        ring(116,364,.123,1174);
        break;
    }
    const buffer = ctx.createBuffer(1, used, rate);
    const samples = buffer.getChannelData(0);
    for (let i=0; i<used; i++) samples[i] = Math.tanh(pcm[i]) * .84;
    cache.set(name, buffer);
    return buffer;
  }

  function play(name, pan = 0, level = 1) {
    if (!ctx || !levels.sound || scene === 'hidden') return;
    name = aliases[name] || name;
    if (!names.has(name)) return;
    const now = ctx.currentTime;
    // Multiple fighters landing together should not sum into one loud spike.
    if (now - (recent.get(name) ?? -1) < .02) return;
    recent.set(name, now);
    const source = ctx.createBufferSource();
    source.buffer = sound(name);
    if (!stable.has(name)) source.playbackRate.value = .95 + Math.random() * .1;
    if (name === 'shot2') source.playbackRate.value *= .91;
    let out = effects;
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = Math.max(-1, Math.min(1,pan)) * .7;
      stereo.connect(out);
      out = stereo;
    }
    if (level !== 1) {
      const trim = ctx.createGain();
      trim.gain.value = unit(level);
      trim.connect(out);
      out = trim;
    }
    source.connect(out);
    source.start();
    if (accents[name]) {
      target(duck.gain, .42, .01);
      duck.gain.setTargetAtTime(1, now + accents[name], .115);
    }
  }

  globalThis.SFX = {unlock, set, play, mode, climb, tempo, bpm};
})();
