/* game.js - input, story, and the loop that ties everything together. */
(function () {
  'use strict';
  const OP = globalThis.OP, { Sim, clamp } = OP, $ = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const KEY = 'object-permanence';
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = { unlocked: 0, at: 0, vol: 0.8, sens: 1, toggle: false, bob: !calmMotion, dark: 0, steps: 0 };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } };

  const canvas = $('view'), sound = new OP.Sound();
  sound.vol = save.vol;
  let gfx, sim, level, state = 'title', view, time = 0, last = 0;
  const G = OP.game = { lid: 1, lidTo: 0, mem: 0, fade: 0, steps: [], glow: [], since: 0 };

  /* ================= story ================= */
  const story = { said: new Set(), light: [], dark: [], now: null, until: 0 };
  const cap = $('caption');
  const isTouch = () => document.body.classList.contains('touch');
  const eyesLine = () => (isTouch() ? 'Hold the eye to close your eyes.' : save.toggle ? 'Press Space to close your eyes.' : 'Hold Space to close your eyes.');
  function resetStory() { story.said.clear(); story.light = []; story.dark = []; story.now = null; cap.className = ''; }
  function say(text, dark, cls) { (dark ? story.dark : story.light).push({ text: text === '{eyes}' ? eyesLine() : text, cls }); }
  function tell(dt) {
    if (sim && state === 'play') for (const e of level.script) {
      if (story.said.has(e) || (e.dark && !sim.closed) || (!e.dark && sim.closed) || !e.when(sim)) continue;
      story.said.add(e); e.lines.forEach(l => say(l, e.dark));
    }
    const closed = sim && sim.closed && !G.after;
    if (story.now) {
      story.until -= dt;
      if (story.now.dark !== closed && !story.now.stay) story.until = Math.min(story.until, story.now.dark ? 0 : 0.25);
      if (story.until <= 0) { cap.classList.remove('on'); story.now = null; story.gap = 0.35; }
      return;
    }
    if ((story.gap = (story.gap || 0) - dt) > 0) return;
    const q = closed ? story.dark : story.light;
    if (!q.length) return;
    const l = q.shift();
    story.now = { dark: closed }; story.until = 1.5 + l.text.length * 0.052;
    cap.textContent = l.text; cap.className = (closed ? 'dark ' : '') + (l.cls || '') + ' on';
  }
  function hint() {
    if (state !== 'play' || !level.hint) return;
    const t = level.hint(sim); (sim.closed ? story.dark : story.light).length = 0; if (story.now) story.until = 0;
    say(t, sim.closed); $('hint').hidden = true; G.since = 0;
  }

  /* ================= chapters ================= */
  function load(i, quiet) {
    level = OP.loadLevel(i);
    sim = new Sim(level, view);
    gfx.setLevel(level);
    G.steps = []; G.stride = 0; G.mem = 0; G.lines = 0; G.since = 0; G.after = false; G.booAt = 0; G.camY = sim.pos[1];
    resetStory(); $('prompt').hidden = true; $('hint').hidden = true;
    if (!quiet) sound.setMusic(level.music);
  }

  function chapter(i) {
    state = 'card'; load(i);
    G.lid = 1; G.fade = 0; G.cardT = 0;
    save.at = i; save.unlocked = Math.max(save.unlocked, Math.min(i, 8)); store();
    ui('card'); const m = level.meta;
    $('cardNum').textContent = m.numeral; $('cardName').textContent = m.name; $('cardLine').textContent = m.epigraph || '';
  }

  function toTitle() {
    state = 'title'; load(Math.min(save.at, 8), true); sound.music = null; if (sound.ok) sound.padG.gain.setTargetAtTime(0.0, sound.c.currentTime, 0.5);
    $('begin').textContent = save.at > 0 ? 'Go on' : 'Open your eyes'; $('toChapters').hidden = !save.unlocked;
    sim.view = view; if (level.index === 0) { sim.pos = [2.2, 0, 2.8]; sim.yaw = -0.5; sim.pitch = -0.08; } sim.close(); G.mem = 0; G.lid = 0; G.titleT = 0; ui('title');
  }

  /* ================= screens ================= */
  function ui(name) {
    $('title').hidden = name !== 'title'; $('card').hidden = name !== 'card'; $('panel').hidden = !/^p[A-Z]/.test(name); $('end').hidden = name !== 'end';
    const play = name === 'play';
    $('dot').hidden = !play; $('corner').hidden = !play; $('touch').hidden = !(play && isTouch());
    for (const p of ['pPause', 'pList', 'pSet']) $(p).hidden = p !== name;
    $('back').hidden = name === 'pPause';
  }
  let from = 'title';
  function pause() { if (state !== 'play') return; state = 'pause'; G.pausedAt = performance.now(); keys.clear(); ui('pPause'); document.exitPointerLock && document.pointerLockElement && document.exitPointerLock(); if (sound.ok) sound.master.gain.setTargetAtTime(save.vol * 0.25, sound.c.currentTime, 0.1); }
  function resume() { state = 'play'; ui('play'); sound.volume(save.vol); lock(); }
  function listChapters() {
    const ol = $('chapters'); ol.textContent = '';
    OP.LEVELS.forEach((m, i) => {
      if (m.ending) return; const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
      s.textContent = m.numeral; b.type = 'button'; b.append(s, i <= save.unlocked ? m.name : 'not yet'); b.disabled = i > save.unlocked;
      b.onclick = () => { sound.start(); sound.volume(save.vol); lock(); chapter(i); }; li.append(b); ol.append(li);
    });
  }
  const open = (p, f) => { from = f; if (p === 'pList') listChapters(); ui(p); if (f === 'title') $('panel').hidden = false; };
  $('begin').onclick = () => { sound.start(); sound.volume(save.vol); lock(); chapter(Math.min(save.at, 8)); };
  $('toChapters').onclick = () => open('pList', 'title'); $('toSettings').onclick = () => open('pSet', 'title');
  $('pChapters').onclick = () => open('pList', 'pPause'); $('pSettings').onclick = () => open('pSet', 'pPause');
  $('back').onclick = () => ui(from); $('resume').onclick = resume;
  $('restart').onclick = () => { sound.volume(save.vol); lock(); chapter(level.index); };
  $('toTitle').onclick = () => { sound.volume(save.vol); toTitle(); };
  $('again').onclick = () => { save.at = 0; save.dark = 0; save.steps = 0; store(); toTitle(); };
  $('menuBtn').onclick = pause; $('hint').onclick = hint;
  $('vol').value = save.vol; $('sens').value = save.sens; $('toggle').checked = save.toggle; $('bob').checked = save.bob;
  $('vol').oninput = e => { save.vol = +e.target.value; sound.volume(save.vol); store(); };
  $('sens').oninput = e => { save.sens = +e.target.value; store(); };
  $('toggle').onchange = e => { save.toggle = e.target.checked; store(); }; $('bob').onchange = e => { save.bob = e.target.checked; store(); };

  /* ================= input ================= */
  const keys = new Set(), stick = { id: null, x: 0, y: 0 }, looks = new Map();
  let locked = false, canLock = true, everLocked = false;
  // a browser may refuse for a moment after Esc; only give up if it never worked
  function lockFailed() { if (!everLocked) canLock = false; }
  function lock() {
    if (isTouch() || !canvas.requestPointerLock) return;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(lockFailed); } catch (e) { lockFailed(); }
  }
  document.addEventListener('pointerlockerror', lockFailed);
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; everLocked = everLocked || locked; if (was && !locked && state === 'play') pause(); });
  function look(dx, dy, k) { if (state !== 'play') return; sim.yaw += dx * k * save.sens; sim.pitch = clamp(sim.pitch - dy * k * save.sens, -1.5, 1.4); }

  /* down/up of whichever control closes the eyes */
  function eyes(down) {
    if (!sim || state !== 'play') return;
    if (G.after) { if (down === save.toggle) wakeUp(); return; }
    if (down) {
      if (sim.closed) { if (save.toggle) sim.open(); } else shut();
    } else if (!save.toggle && sim.closed) sim.open();
  }
  function shut() { sim.view = view; if (sim.close()) $('eye').classList.add('down'); }

  addEventListener('keydown', e => {
    if (/^(Space|Arrow)/.test(e.code) && state === 'play') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space') eyes(true);
    else if (e.code === 'KeyH') hint();
    else if (e.code === 'KeyR' && state === 'play') chapter(level.index);
    else if (e.code === 'Escape') { if (state === 'play') pause(); else if (state === 'pause' && performance.now() - G.pausedAt > 400) $('pPause').hidden ? ui('pPause') : resume(); else if (state === 'title') ui('title'); }
    keys.add(e.code);
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') eyes(false); });
  addEventListener('blur', () => { keys.clear(); if (state === 'play') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
  addEventListener('contextmenu', e => e.preventDefault());
  let drag = false;
  canvas.addEventListener('mousedown', e => { if (state !== 'play' || isTouch()) return; if (!locked && canLock) { lock(); return; } if (locked || e.button === 2) eyes(true); else drag = true; });
  addEventListener('mouseup', e => { if (drag && e.button === 0) drag = false; else if (!isTouch() && !keys.has('Space')) eyes(false); });
  addEventListener('mousemove', e => { if (locked) look(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), 0.0021); else if (drag) look(e.movementX, e.movementY, -0.0042); });

  // touch: left half walks, right half looks, holding the eye also looks
  addEventListener('touchstart', () => { if (!isTouch()) { document.body.classList.add('touch'); if (state === 'play') ui('play'); } }, { passive: true, capture: true });
  const put = () => { $('stick').firstElementChild.style.transform = `translate(${stick.x * 42}px,${stick.y * 42}px)`; };
  const onTouch = el => {
    el.addEventListener('touchstart', e => {
      if (state !== 'play') return; e.preventDefault();
      for (const t of e.changedTouches) {
        if (el !== canvas) { looks.set(t.identifier, { x: t.clientX, y: t.clientY, eye: true }); eyes(true); } else if (t.clientX < innerWidth * 0.45 && stick.id === null) Object.assign(stick, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 });
        else looks.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }, { passive: false });
    el.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === stick.id) { const dx = (t.clientX - stick.ox) / 46, dy = (t.clientY - stick.oy) / 46, l = Math.max(1, Math.hypot(dx, dy)); stick.x = dx / l; stick.y = dy / l; put(); }
        const o = looks.get(t.identifier); if (o) { look(t.clientX - o.x, t.clientY - o.y, 0.0052); o.x = t.clientX; o.y = t.clientY; }
      }
    }, { passive: false });
    const up = e => { for (const t of e.changedTouches) { if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; put(); } const o = looks.get(t.identifier); if (o) { looks.delete(t.identifier); if (o.eye) eyes(false); } } };
    el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
  };
  onTouch(canvas); onTouch($('eye'));

  const pad = { eye: false };
  function gamepad(dt, inp) {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!p) return;
    const dz = v => (Math.abs(v) < 0.16 ? 0 : v); inp.r += dz(p.axes[0]); inp.f -= dz(p.axes[1]); look(dz(p.axes[2] || 0), dz(p.axes[3] || 0), dt * 2.6);
    const e = [0, 4, 5, 6, 7].some(i => p.buttons[i] && p.buttons[i].pressed); if (e !== pad.eye) { pad.eye = e; eyes(e); }
  }
  function readInput(dt) {
    const k = (...c) => (c.some(x => keys.has(x)) ? 1 : 0), i = { f: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, r: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x };
    gamepad(dt, i); return i;
  }

  /* ================= things that happen ================= */
  function handle(e) {
    const n = e.name;
    if (n === 'close') { G.lidTo = 1; G.lid = 0; G.mem = 0; sound.play('close'); if (e.data >= 0) sound.play('align'); $('prompt').hidden = true; }
    else if (n === 'open') { G.lid = 1; G.lidTo = 0; G.steps = []; sound.play('open'); $('eye').classList.remove('down'); }
    else if (n === 'stuck') { sound.play('stuck'); if (!G.stuckOnce) { G.stuckOnce = true; say('Something is standing where you are. They’ll open when you’re clear of it.', true); } }
    else if (n === 'land' && e.data < -2) sound.play('land');
    else if (n === 'wake') { sound.play('wake'); G.lid = 1; G.lidTo = 0; G.steps = []; $('eye').classList.remove('down'); if (level.finale) say('Not yet. I’ve got you. Try again.'); else if (!G.woke) { G.woke = true; say('Back again. No harm done.'); } }
    else if (n === 'trust') { G.lines = 0; story.dark = []; }
    else if (n === 'exit') { state = 'leave'; G.leave = 0; sound.play('exit'); }
  }

  /* The dark walk is over: the garden is loaded while the eyes are shut. */
  function arrive() {
    const yaw = 0; load(9); G.after = true; G.lid = 1; state = 'play'; ui('play'); sim.yaw = yaw; G.mem = 0; $('eye').classList.add('down');
    $('prompt').textContent = isTouch() ? 'Open your eyes. Let go.' : 'Open your eyes.'; $('prompt').hidden = false;
    if (!keys.has('Space') && !save.toggle && !looks.size && !pad.eye) G.waitTap = true;
  }
  function wakeUp() { G.after = false; G.lid = 1; G.lidTo = 0; $('prompt').hidden = true; $('eye').classList.remove('down'); sound.play('open'); G.booAt = 2.4; }

  function finale(dt, moved) {
    if (!sim.trust || !sim.closed) return;
    for (const s of G.steps) s[3] += dt;
    G.stride += moved;
    if (G.stride > 0.72) { G.stride = 0; const n = (G.count = (G.count || 0) + 1), s = n % 2 ? 0.13 : -0.13; G.steps.push([sim.pos[0] + Math.cos(sim.yaw) * s, sim.pos[1], sim.pos[2] + Math.sin(sim.yaw) * s, 0]); if (G.steps.length > 32) G.steps.shift(); sound.play('glow', n - 1); }
    const L = level.walkLines, len = level.finale.length, at = (sim.darkWalk - 1.5) / (len - 7) * L.length;
    if (at > G.lines && G.lines < L.length) say(L[G.lines++], true);
    if (sim.darkWalk > len && !story.dark.length && !story.now) arrive();
  }

  function endCard() {
    state = 'end'; if (document.pointerLockElement) document.exitPointerLock();
    const s = Math.round(save.dark), m = Math.floor(s / 60), r = s % 60, plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    $('stats').textContent = `You kept your eyes closed for ${m ? plural(m, 'minute') + ' and ' : ''}${plural(r, 'second')}, and walked ${plural(Math.round(save.steps), 'metre')} to get here.`;
    ui('end'); save.unlocked = 8; save.at = 0; store();
  }

  /* ================= the loop ================= */
  const perf = { acc: 0, n: 0, cool: 0 };
  function adapt(dt) {
    if (query.has('fixed')) return; perf.acc += dt; perf.n++;
    if (perf.n < 30) return; const ms = perf.acc / perf.n * 1000; perf.acc = perf.n = 0; const baking = gfx.bake && gfx.bake.n < gfx.opt.samples;
    if (ms > 26) { if (baking && gfx.bakeTiles < 16) { gfx.wantTiles = gfx.bakeTiles * 2; } else if (gfx.scale > 0.5) { gfx.scale = Math.max(0.5, gfx.scale * 0.85); fit(); } }
  }
  function fit() { const w = innerWidth || 2, h = innerHeight || 2, d = Math.min(devicePixelRatio || 1, isTouch() ? 1.6 : 2); gfx.resize(w, h, Math.min(d, Math.sqrt(4.2e6 / (w * h)))); view = OP.Gfx.view(w / h); if (sim && !sim.closed) sim.view = view; }

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now; step(dt, now);
  }
  function step(dt) {
    time += dt; adapt(dt);
    const f = { time, view, sat: 1, dim: 1 };
    if (state === 'card') { for (let i = 0; i < (query.has('fixed') ? 1 : 2); i++) gfx.bakeStep(); G.cardT += dt; if (G.cardT > 3.4) { state = 'play'; ui('play'); G.lid = 1; G.lidTo = 0; if (!locked) lock(); } } else gfx.bakeStep();

    if (state === 'play' || state === 'leave') {
      const inp = state === 'play' && !G.after ? readInput(dt) : { f: 0, r: 0 };
      if (G.after) gamepad(dt, {});
      const x = sim.pos[0], z = sim.pos[2], n = Math.ceil(dt / 0.0167);
      if (!G.after) for (let i = 0; i < n; i++) sim.step(dt / n, inp);
      const moved = Math.hypot(sim.pos[0] - x, sim.pos[2] - z);
      if (sim.grounded && moved < 1) { save.steps += moved; G.walk = (G.walk || 0) + moved; if (Math.floor(G.walk / 0.78) !== Math.floor((G.walk - moved) / 0.78) && !sim.trust) sound.play('step', sim.closed); }
      G.pace = (G.pace || 0) + ((sim.grounded && moved > 0.002 ? 1 : 0) - (G.pace || 0)) * Math.min(1, dt * 8);
      finale(dt, moved);
      if (sim.closed) save.dark += dt;
      const ev = sim.events.splice(0); ev.forEach(handle);
      G.since += dt; if (G.since > 40 && !level.meta.ending) $('hint').hidden = false;
      if (level.index === 0 && !G.after && state === 'play') { const p = $('prompt'); if (sim.walked < 1 && sim.t > 1.5 && !isTouch()) { if (p.hidden) { p.innerHTML = '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, mouse to look'; p.hidden = false; } } else if (!sim.closed && sim.walked >= 1 && sim.walked < 1.4) p.hidden = true; }
      if (sim.aligned !== G.wasAligned) { if (sim.aligned >= 0) sound.play('align'); G.wasAligned = sim.aligned; $('dot').classList.toggle('on', sim.aligned >= 0); }
      G.glow = level.illusions.map(il => Math.pow(clamp(1 - (il.dist - il.r) / 5, 0, 1), 2));
      if (level.meta.ending && !G.after && G.booAt) {
        G.booT = (G.booT || 0) + dt; const kid = level.props.find(p => p.type === 'child'), k = clamp((G.booT - G.booAt) / 0.5, 0, 1); kid.hide = 1 - k * k * (3 - 2 * k);
        if (k > 0.2 && !G.booed) { G.booed = true; sound.play('boo'); say('Peekaboo.', false, 'boo'); say('There you are.'); say('There you always are.'); }
        if (G.booT > 14) G.fade = Math.min(1, G.fade + dt / 2.4); if (G.fade >= 1) endCard();
      } else G.booT = 0, G.booed = false;
    }
    if (state === 'leave') { G.leave += dt; G.fade = Math.min(1, G.leave / 0.9); if (G.leave > 1.1) { chapter(Math.min(level.index + 1, 8)); } }
    if (state === 'end') return;
    tell(dt);

    // eyelids
    const showing = sim.closed && G.lidTo === 1;
    if (showing) { G.lid += dt / 0.15; if (G.lid >= 1) { G.lid = 1; G.lidTo = 2; } } else if (G.lidTo === 0 && !G.after && state !== 'card') G.lid = Math.max(0, G.lid - dt / 0.32);
    const dark = sim.closed && G.lidTo !== 1;
    if (dark) G.mem = Math.min(1, G.mem + dt / 0.5);
    f.lid = state === 'card' || G.after ? 1 : dark ? 0 : G.lid;
    f.fade = Math.max(G.fade, state === 'card' || G.after ? 1 : 0); f.fadeCol = state === 'leave' || level.meta.ending && !G.after ? [1, 0.93, 0.8] : [0.004, 0.002, 0.008];

    const p = sim.pos; G.camY += (p[1] - G.camY) * (Math.abs(p[1] - G.camY) > 1.2 || !sim.grounded ? 1 : Math.min(1, dt * 14));
    const bob = save.bob ? Math.sin((G.walk || 0) * 4.03) * 0.022 * (G.pace || 0) : 0;
    f.eye = [p[0], G.camY + OP.K.EYE + bob, p[2]]; f.yaw = sim.yaw; f.pitch = sim.pitch; f.roll = 0; f.glow = G.glow; f.self = { pos: p, yaw: sim.yaw, bob }; f.steps = G.steps;
    if (state === 'title') { if (gfx.bake && gfx.bake.n !== G.baked && (gfx.bake.n % 12 === 0 || gfx.bake.n < 6)) { G.baked = gfx.bake.n; gfx.capStale = true; } // look around the memory of a room
      G.titleT += dt; const a = G.titleT * 0.16, e = sim.snap.eye; f.eye = [e[0] + Math.sin(a) * 1.7, e[1] + 0.9 + Math.sin(a * 0.7) * 0.5, e[2] + 1.2 - Math.cos(a) * 1.2]; f.yaw = sim.snap.yaw + Math.sin(a) * -0.3; f.pitch = -0.2; f.roll = Math.sin(a * 0.6) * 0.03;
    }
    if (dark) { f.snap = sim.snap; f.mem = G.mem; f.age = state === 'title' ? 0 : sim.t - sim.snap.t; if (level.finale && sim.trust) f.dim = Math.max(0, 1 - sim.darkWalk / 14); }
    gfx.frame(f);
    sound.update({ closed: dark || G.after, pos: f.eye, yaw: f.yaw, source: level.exit && level.exit.pos || (level.finale ? [0, 0, -37] : [0, 0, -2]), calm: sim.trust || state === 'title' || G.after, quiet: state !== 'play' || sim.trust || G.after });
  }

  async function boot() {
    try {
      const mobile = matchMedia('(pointer: coarse)').matches; if (mobile) document.body.classList.add('touch');
      gfx = new OP.Gfx(canvas, mobile ? { shadow: 2048, cap: 1536, atlas: 768, samples: 180 } : query.has('low') ? { shadow: 2048, cap: 1024, atlas: 384, samples: 24 } : {});
      OP.gfx = gfx;
    } catch (e) { console.error(e); $('fail').hidden = false; $('title').hidden = true; if (e.message !== 'webgl2') $('fail').textContent = 'The picture could not be drawn on this device. ' + e.message; return; }
    fit(); addEventListener('resize', fit);
    try { await Promise.race([Promise.all([document.fonts.load('40px "Averia Serif Libre"'), document.fonts.load('italic 40px "Averia Serif Libre"')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* fall back to Georgia */ }
    Object.assign(G, { chapter, step, handle, arrive, say, story, eyes });
    Object.defineProperties(G, { sim: { get: () => sim }, state: { get: () => state }, level: { get: () => level } });
    toTitle(); last = performance.now(); if (!query.has('manual')) requestAnimationFrame(tick);
  }
  boot();
  addEventListener('pointerdown', () => { if (G.waitTap && G.after) { G.waitTap = false; wakeUp(); } }); addEventListener('keydown', () => { if (G.waitTap && G.after) { G.waitTap = false; wakeUp(); } });
})();
