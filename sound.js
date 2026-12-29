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
    'shoot shot2 reload hit heavy launch parry sign ko respawn warning overtime burn spring melt climbMark').split(' '));
  const stable = new Set('move confirm back pause resume ready count go win respawn'.split(' '));
  const accents = {ko: .46, win: .62, launch: .18, go: .23, perfect: .17, parry: .095, overtime: .6};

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
    switch (name) {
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
