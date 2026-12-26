/* game.js - input, story, menus, and the loop that ties it together. */
(function () {
  'use strict';
  const LT = globalThis.LT, $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), manual = Q.has('manual');
  const KEY = 'latent', saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const S = Object.assign({ reached: 0, last: 0, vol: 0.8, sens: 1, gfx: 0, tier: 1, fps: 120, speed: true, alive: false, inv: false, bob: true, bright: 1, full: true, shots: 0, done: false }), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window */ } };
  for (const [k_, v] of Object.entries(saved || {})) if (typeof v === typeof S[k_] && (typeof v !== 'number' || Number.isFinite(v))) S[k_] = v; // an old or damaged save must not stop the game
  for (const k_ of ['reached', 'last']) S[k_] = LT.clamp(Math.round(S[k_]), 0, 7); S.vol = LT.clamp(S.vol, 0, 1); S.sens = LT.clamp(S.sens, 0.1, 5); S.gfx = LT.clamp(Math.round(S.gfx), 0, 3); S.tier = LT.clamp(Math.round(S.tier), 0, 2); if (![60, 120, 999].includes(S.fps)) S.fps = 120; S.bright = LT.clamp(S.bright, 0.3, 3);
  const audio = new LT.Sound(); audio.vol = S.vol;
  let fov = 0, tilt = 0, hopT = false, gfx, sim, mode = 'title', back = 'title', held = -1, ang = 0, spin = 0, spinT = 0, zoomNow = 1, low = false, raised = false, k = 0, lens = false, neg = false, bob = 0, bobK = 1, eyeY = 0, stepD = 0, noteT = 0, capQ = [], capT = 0, capOn = false, told = new Set(), fig = null, timer = 0, beepAt = 0, stuckT = 0, locked = false, everLocked = false, rmbAt = 0, lockAt = 0, cardT = 0, landK = 0, prints = new Map(), touching = false, endT = -1, endI = 0, lost = false, leaving = 0;
  const keys = new Set(), inp = { f: 0, r: 0, jump: false }, stick = { id: null, x: 0, y: 0, f: 0, r: 0 }, lookT = { id: null, x: 0, y: 0 }, pad = {};
  const finale = () => sim.level.meta.finale;

  /* ---------- pieces of screen ---------- */
  const show = (id, on) => { $(id).hidden = !on; };
  function layout() { const w = innerWidth, h = innerHeight, t = LT.Gfx.tan(w / h); document.documentElement.style.setProperty('--sq', (LT.K.T / t[1] * h).toFixed(2) + 'px'); if (gfx) gfx.resize(w, h, Math.min(devicePixelRatio || 1, 2)); }
  function note(t, s) { $('note').textContent = t; $('note').classList.add('on'); noteT = s || 4; }
  function say(lines) { capQ.push(...lines); }
  function captions(dt) {
    capT -= dt; if (capT > 0) return;
    if (capOn) { $('caption').classList.remove('on'); capOn = false; capT = 0.35; return; }
    const l = capQ.shift(); if (!l) return; $('caption').textContent = l; $('caption').classList.add('on'); capOn = true; capT = 1.6 + l.length * 0.052; audio.play('radio');
  }
  function tray() {
    if (prints.size > 40) { const use = new Set(sim.photos.map(p => p.id)); for (const s of sim.stack) for (const p of s.photos) use.add(p.id); for (const id of prints.keys()) if (!use.has(id)) prints.delete(id); }
    const T = $('tray'); T.textContent = '';
    sim.photos.forEach((p, i) => { const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'); b.type = 'button'; c.width = c.height = 148; const src = prints.get(p.id); if (src) { const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 148, 148); x.drawImage(src, 0, 0, 148, 148); } n.textContent = i + 1; b.append(c, n); b.setAttribute('aria-label', 'Print ' + (i + 1)); b.className = i === held ? 'on' : ''; b.addEventListener('click', e => { e.stopPropagation(); hold(held === i ? -1 : i); }); T.append(b); });
  }
  const mouse = () => (locked || everLocked || !touching);
  function helpKeys() {
    const c = sim.can, out = [], a = (k_, t) => out.push([k_, t]);
    if (held >= 0) { a('Click', 'put it down'); a('Q E', 'turn'); if (c.enter) a('F', 'step in'); a('X', 'throw away'); a('Right click', 'lower'); }
    else if (raised) { a('Click', c.bulb ? 'shoot, or hold to keep the shutter open' : 'shoot'); a('Wheel', 'zoom'); a('Q E', 'turn'); if (c.lens) a('T', lens ? (sim.st.era === 'now' ? '1989 lens on' : 'present lens on') : 'old lens'); if (c.negative) a('N', neg ? 'negative on' : 'negative'); a('Right click', 'lower'); }
    else if (sim.level.camera !== false) { if (sim.time < 14 && sim.level.index === 0) { a('W A S D', 'walk'); a('Space', 'jump'); } if (sim.level.index === 0 && (sim.time < 14 || sim.st.section === 1)) a('Ctrl or Shift', 'crouch'); a('Right click', 'camera'); if (sim.photos.length) a('1' + (sim.photos.length > 1 ? ' to ' + sim.photos.length : ''), 'hold a print up'); if (sim.stack.length) a('Z', 'undo'); }
    else if (nearCam() && !timer) a('F', 'set the timer'); else if (sim.time < 22) { a('Hold Space', 'keep jumping'); a('A or D', 'in the air, turn the same way to go faster'); }
    const s = out.map(e => e.join()).join(); if (s === helpKeys.s) return; helpKeys.s = s; const P = $('keys'); P.textContent = ''; for (const [x, t] of out) { const e = document.createElement('span'), q = document.createElement('kbd'); q.textContent = x; e.append(q, t); P.append(e); }
    const on = (id, v) => show(id, v), cam = sim.level.camera !== false; on('tFire', raised || held >= 0 || (nearCam() && !timer)); $('tFire').textContent = held >= 0 ? 'Put down' : cam ? 'Shoot' : 'Timer'; on('tCam', cam); $('tCam').textContent = raised || held >= 0 ? 'Lower' : 'Camera'; on('tTurn', held >= 0 || raised); on('tZoom', raised); on('tStep', held >= 0 && c.enter); on('tDrop', held >= 0); on('tLens', raised && c.lens); on('tNeg', raised && c.negative); on('tUndo', !!sim.stack.length); $('tLens').className = lens ? 'on' : ''; $('tNeg').className = neg ? 'on' : ''; $('tLens').textContent = sim.st.era === 'now' ? '1989' : 'Now';
  }

  /* ---------- hands ---------- */
  const busy = () => document.body.classList.toggle('busy', raised || held >= 0);
  const frameTurn = () => { $('frame').style.transform = sim.roll ? `rotate(${-sim.roll * 180 / Math.PI}deg)` : ''; };
  function raise(on) { if (sim.level.camera === false || raised === on) return; if (on) { sim.roll = 0; sim.setZoom(1); frameTurn(); } spin = 0; audio.focus(on); if (on) hold(-1); else if (sim.exposing) fireUp(); raised = on; busy(); show('frame', on); audio.play(on ? 'raise' : 'lower'); $('vfTop').textContent = 'LATENT 400  ' + sim.level.meta.frame; }
  function hold(i) {
    if (i >= sim.photos.length) return; if (i >= 0) { raise(false); const hx = $('heldC').getContext('2d'); hx.clearRect(0, 0, 512, 512); hx.drawImage(prints.get(sim.photos[i].id), 0, 0, 512, 512); if (i !== held) audio.play('pick'); const p = sim.photos[i]; $('heldT').textContent = (p.negative ? 'NEGATIVE' : p.era === 'then' ? '1989' : '') + (p.solids.length || p.negative ? '' : ' NOTHING IN IT'); }
    held = i; busy(); ang = 0; spin = 0; $('heldC').style.transform = ''; show('held', false); void $('held').offsetWidth; show('held', i >= 0); tray();
  }
  function ghost(cls) { const g = $('ghost'), x = $('ghostC').getContext('2d'); g.className = ''; x.clearRect(0, 0, 512, 512); x.drawImage($('heldC'), 0, 0); $('ghostC').style.transform = `rotate(${-ang}deg)`; show('ghost', true); void g.offsetWidth; g.className = cls; clearTimeout(ghost.t); ghost.t = setTimeout(() => show('ghost', false), 1100); }
  function blink(c) { const b = $('blink'); b.className = ''; void b.offsetWidth; b.className = c; }
  /* Turn whatever is in your hands, in degrees: the camera or the print. */
  function turn(d) {
    if (held >= 0) { ang += d; $('heldC').style.transform = `rotate(${-ang}deg)`; } else if (raised && !sim.exposing) { sim.roll += d * Math.PI / 180; frameTurn(); }
  }
  const angle = () => (held >= 0 ? ang : sim.roll * 180 / Math.PI);
  function spinOn(d) { if (held < 0 && !raised) return; spin = d; spinT = 0; }
  function spinOff(d) { if (spin !== d) return; if (spinT < 0.2) { turn(d * 15); audio.play('turn'); } else { const a = angle(), n = Math.round(a / 15) * 15; if (Math.abs(a - n) < 5) turn(n - a); } spin = 0; }
  function spinStep(dt) { if (!spin) return; if (held < 0 && !raised) { spin = 0; return; } spinT += dt; if (spinT > 0.2) { const was = Math.floor(angle() / 15); turn(spin * 95 * dt); if (Math.floor(angle() / 15) !== was) audio.play('turn'); } }
  function zoomBy(d) { if (!raised || sim.exposing) return; const z = sim.zoom; sim.setZoom(Math.round((z + d) * 4) / 4); if (sim.zoom !== z) audio.play('zoom'); }
  function fireDown() {
    if (mode !== 'play') return;
    if (held >= 0) { const g = () => ghost('put'), i = held; if (sim.place(i, ang * Math.PI / 180)) g(); return; }
    if (raised && !sim.exposing) { if (sim.press(lens)) { audio.play('open'); if (sim.can.bulb) audio.slow(true); else fireUp(); } return; }
    if (sim.level.camera === false) startTimer();
  }
  function fireUp() { if (!sim || !sim.exposing) return; const p = sim.release(neg); audio.play('shut'); if (sim.can.bulb) audio.slow(false); blink('shut'); if (p) { prints.set(p.id, gfx.print(sim, p)); if (p.len > 0.6 && p.trails.length) sim.long = true; S.shots++; keep(); raise(false); tray(); } }
  function stepIn() { if (held < 0 || !sim.can.enter) return; const i = held; ghost('in'); audio.play('enter'); sim.enter(i); }
  function lensKey() { if (raised && sim.can.lens && !sim.exposing) { lens = !lens; audio.play('turn'); } }
  function negKey() { if (raised && sim.can.negative && !sim.exposing) { neg = !neg; audio.play('turn'); } }
  function wheel(d) { if (raised) return zoomBy(-d * 0.25); if (held >= 0) { turn(-d * 15); audio.play('turn'); return; } cycle(d); }
  function cycle(d) { const n = sim.photos.length; if (!n) return; hold(((held + d + 1 + (n + 1)) % (n + 1)) - 1); }
  function undo() { hold(-1); raise(false); sim.undo(); }
  function restart() { hold(-1); raise(false); sim.restart(); }
  function nearCam() { const t = sim.level.tripod; return !!t && Math.hypot(sim.pos[0] - t[0], sim.pos[2] - t[2]) < 2.4 && Math.abs(sim.pos[1] - t[1]) < 1.5; }
  function startTimer() { if (timer || !nearCam()) return; timer = 10; beepAt = 10; note('Ten seconds. Stand on the mark.', 5); audio.play('pick'); }

  /* The first press is a nudge. The next ones go through the solution a step
     at a time, and a step ticks itself off when it is done. */
  const help = { id: -1, n: -1, on: 0, pin: 0, done: false }, room = () => LT.HINTS[sim.level.index][sim.st.section], words = t => t.replace(/\[([^|\]]+)\|([^\]]+)\]/g, (_, a, b) => (touching ? b : a));
  function helpAt() { const id = sim.level.index * 10 + sim.st.section; if (help.id !== id) { help.id = id; help.n = -1; help.on = help.pin = 0; help.done = false; $('hint').classList.remove('on'); } return room(); }
  function hint() {
    if (mode !== 'play') return; const h = helpAt(); if (help.on > 0 || help.done) { help.n = help.n + 1 >= h.steps.length ? 0 : help.n + 1; help.done = false; } if (help.n < 0) { if (help.seen === help.id && help.on <= 0) help.n = 0; help.seen = help.id; } stuckT = Math.min(stuckT, 0); showHint();
  }
  function showHint() {
    const h = room(), q = h.steps[help.n], last = help.n === h.steps.length - 1, H = touching ? 'Hint' : 'H'; $('hint').className = 'on' + (help.done ? ' done' : ''); $('hintN').textContent = q ? `Step ${help.n + 1} of ${h.steps.length}` : 'A nudge'; const T = $('hintT'); T.textContent = ''; for (const w of (q ? q.t : h.nudge).split(/(\[[^\]]+\])/)) { if (w[0] === '[') { const e = document.createElement('em'); e.textContent = words(w); T.append(e); } else T.append(w); }
    $('hintK').textContent = help.done ? (last ? 'Done.' : `Done. ${H} for the next step.`) : !q ? `${H} again to be shown how, step by step.` : last ? `${H} to go back to the first step.` : `Did that already? ${H} for the next step.`; help.on = help.done ? 6 : q ? 40 : 14; help.pin = q && !help.done ? 150 : 0;
  }
  function did(what) { const q = help.id === sim.level.index * 10 + sim.st.section && help.n >= 0 && !help.done && room().steps[help.n]; if (q && q.do === what) { help.done = true; showHint(); } }
  function helpStep(dt) {
    const h = helpAt(), q = h.steps[help.n]; if (help.on > 0 && (help.on -= dt) <= 0) $('hint').classList.remove('on'); if (help.pin > 0) help.pin -= dt;
    if (q && q.do === 'go' && !help.done && sim.grounded && Math.hypot(sim.pos[0] - q.at[0], sim.pos[2] - q.at[2]) < 1.2 && Math.abs(sim.pos[1] - q.at[1]) < 1.2) did('go');
    const l = sim.level.sections[sim.st.section].lost; if (l && !l.said && l.when(sim)) { l.said = true; note(words(l.text), 12); } else if (l && l.said && !l.when(sim)) l.said = false;
  }
  /* A mark on the spot to stand on. Once you're there, a mark on what to aim at. */
  function pins(e, yaw, pitch, tan) {
    const q = mode === 'play' && help.pin > 0 && help.id === sim.level.index * 10 + sim.st.section && room().steps[help.n], P = $('pin'); if (!q || !q.at) { P.hidden = true; return; }
    const there = Math.hypot(sim.pos[0] - q.at[0], sim.pos[2] - q.at[2]) < 0.9 && Math.abs(sim.pos[1] - q.at[1]) < 1.2; if (there && !q.aim) { P.hidden = true; return; }
    const b = LT.basis(yaw, pitch, 0); let v, text = q.do === 'go' ? 'Go here' : 'Stand here', now = false;
    if (there) {
      v = LT.basis(q.aim[0] * Math.PI / 180, q.aim[1] * Math.PI / 180, 0).f; text = 'Aim here';
      if (q.beat && raised) { const [p, t, len] = q.beat, x = sim.exposing, w = p ? (((t - sim.st.t) % p) + p) % p : Math.max(0, t - sim.st.t); if (x && len) { now = x.len >= len - 0.12; text = now ? 'Let go' : 'Hold'; } else { now = w < 0.12 || (p > 0 && w > p - 0.4) || (!p && w === 0); text = now ? 'Now' : 'In ' + Math.ceil(w); } }
    } else v = [q.at[0] - e[0], q.at[1] + 0.1 - e[1], q.at[2] - e[2]];
    const z = v[0] * b.f[0] + v[1] * b.f[1] + v[2] * b.f[2]; let x = (v[0] * b.r[0] + v[1] * b.r[1] + v[2] * b.r[2]) / tan[0], y = (v[0] * b.u[0] + v[1] * b.u[1] + v[2] * b.u[2]) / tan[1]; const m = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72, 1e-6), out = z <= 0.01 || m > z; if (out) { x /= m; y /= m; } else { x /= z; y /= z; }
    P.hidden = false; P.className = (there ? 'aim' : 'spot') + (out ? ' out' : '') + (now ? ' now' : ''); P.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - y) / 2 * innerHeight).toFixed(1)}px)`; const T = there ? text : `${text}, ${Math.max(1, Math.round(Math.hypot(v[0], v[1] + 1.5, v[2])))} m`; if ($('pinT').textContent !== T) $('pinT').textContent = T; if (out) $('pinA').style.transform = `rotate(${Math.atan2(x * innerWidth, y * innerHeight)}rad)`;
  }

  /* ---------- what the rules report ---------- */
  function events() {
    for (const { name, data } of sim.events.splice(0)) switch (name) {
      case 'jump': audio.play('jump', rush()); break; case 'land': audio.play('land', data); landK = Math.min(0.12, Math.abs(data) * 0.011); break; case 'fell': audio.play('fell'); blink('shut'); break;
      case 'full': note('Your pocket is full. Throw one away with X while you hold it up.'); audio.play('no'); break;
      case 'crowded': note('No room. You would be standing inside something.'); audio.play('no'); break; case 'nothing': audio.play('no'); break;
      case 'shot': did('shoot'); break;
      case 'place': did('put'); sim.placed = true; hold(-1); audio.play('place'); audio.drop(); break;
      case 'enter': did('enter'); sim.entered = true; lens = false; hold(-1); eyeY = sim.eye()[1]; break;
      case 'restart': if (help.n > 0) { help.n = 0; help.done = false; help.on = help.pin = 0; $('hint').classList.remove('on'); } note(touching ? 'Back to the start of this part. Undo takes that back.' : 'Back to the start of this part. Z takes that back.', 4); // falls through
      case 'undo': audio.play('undo'); blink('shut'); tray(); eyeY = sim.eye()[1]; break;
      case 'drop': hold(-1); audio.play('pick'); break;
      case 'scan': audio.play('scan'); hold(-1); raise(false); blink('white'); stuckT = 0; break;
      case 'exit': audio.play('exit'); leaving = 1; blink('white'); break;
    }
  }

  /* ---------- going from frame to frame ---------- */
  function load(i, quiet) {
    sim = new LT.Sim(LT.loadLevel(i)); prints.clear(); told.clear(); capQ = []; capT = 0.9; capOn = false; $('caption').classList.remove('on'); held = -1; raised = false; lens = neg = false; timer = 0; stuckT = 0; k = 0; leaving = 0; helpKeys.s = null; noteT = 0; $('note').classList.remove('on'); help.id = -1; helpAt(); show('held', false); show('frame', false); busy();
    gfx.level(sim); fig = null; eyeY = sim.eye()[1]; audio.scene(i, sim.level.look.rain, i === 7 ? 1 : 0); audio.attach(sim.level.movers.filter(m => m.sound)); tray();
    if (!quiet) { S.last = i; S.reached = Math.max(S.reached, i); keep(); }
  }
  function start(i) {
    if (!manual) { S.alive = true; keep(); } audio.start(); audio.startMusic(0.6); load(i); low = false; $('tLow').className = ''; const m = sim.level.meta; $('cardN').textContent = m.frame; $('cardT').textContent = m.name; show('cardT', !!m.name); $('card').className = ''; show('card', true); cardT = 1.9; setMode('play');
  }
  function setMode(m) {
    mode = m; for (const id of ['title', 'pause', 'frames', 'settings', 'end']) show(id, m === id); const play = m === 'play'; show('hud', play); show('dot', play); show('touch', play && touching); if (!play) { keys.clear(); hopT = false; spin = 0; inp.jump = false; $('pin').hidden = true; }
    if (play) { stick.id = lookT.id = null; stick.f = stick.r = 0; $('stick').style.display = 'none'; lock(); fullscreen(); } else if (document.pointerLockElement) document.exitPointerLock(); audio.hush(m === 'pause' || ((m === 'settings' || m === 'frames') && back === 'pause'));
    const f = { title: 'mGo', pause: 'pGo', frames: 'fBack', settings: 'sBack' }[m]; if (f && !touching) $(f).focus({ preventScroll: true });
    if (m === 'title') $('mGo').textContent = S.last > 0 && !S.done ? 'Go back in, frame ' + LT.LEVELS[S.last].frame : 'Go in';
    if (m === 'frames') strip();
  }
  function pause() { if (mode !== 'play' || cardT > 0) return; if (sim.exposing) fireUp(); setMode('pause'); }
  function resume() { setMode('play'); }
  function strip() { const T = $('strip'); T.textContent = ''; LT.LEVELS.forEach((l, i) => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), L = l.build().look, open = i <= S.reached; b.type = 'button'; b.disabled = !open; n.textContent = l.frame; s.textContent = open ? l.name || 'The last one' : ''; b.style.setProperty('--a', L.hor); b.style.setProperty('--b', L.top); b.append(n, s); b.addEventListener('click', () => start(i)); T.append(b); }); }
  /* In full screen the browser lets the game have Ctrl+W, so crouching and
     walking can't close the tab. Outside it, it asks first. */
  let fullAt = 0;
  function fullscreen() { if (!S.full || touching || manual || document.fullscreenElement || !document.documentElement.requestFullscreen) return; fullAt = performance.now(); try { const p = document.documentElement.requestFullscreen(); if (p && p.then) p.then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyT', 'KeyN', 'KeyZ', 'KeyX', 'KeyC', 'KeyH', 'ControlLeft', 'ControlRight']).catch(() => {}); if (mode === 'play') lock(); }).catch(() => {}); } catch (e) { /* not allowed here */ } }
  function lock() { if (touching || manual || locked) return; lockAt = performance.now(); try { const p = $('view').requestPointerLock && $('view').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* dragging works too */ } }

  /* ---------- the last picture ---------- */
  const LAST = [[2.5, 'That was the shutter. I heard it go. In here, on a sealed roll.'], [8, 'All right. It’s in the tray.'], [13.5, 'Give it a second.'], [18, 'There’s the roof. There’s the light coming up.'], [23.5, 'And there’s somebody standing in it.'], [29.5, 'There you are.'], [33.5, 'Hello, Ines.']];
  function ending() {
    const L = sim.level, [x, y, z] = L.tripod; fig = fig || gfx.figure(); S.done = true; S.last = 0; keep();
    const c = gfx.print(sim, { solids: [], pose: { e: [x, y + 1.46, z - 0.35], yaw: 0, pitch: -0.045 }, era: 'now', t: 0, negative: false }, { tan: [0.27, 0.27], w: 1024, lit: null, figure: fig, mode: 0, pool: 'last' }); $('endC').getContext('2d').drawImage(c, 0, 0);
    $('paper').className = ''; $('endCap').textContent = ''; show('endCard', false); audio.stopMusic(0.03); audio.play('flash'); blink('white'); setMode('end'); endT = 0; endI = 0;
  }
  function endStep(dt) {
    const was = endT; endT += dt; const at = t => was < t && endT >= t; if (at(8.5)) $('paper').className = 'dev'; if (at(17)) audio.startMusic(4);
    if (endI < LAST.length && endT >= LAST[endI][0]) { const [, l] = LAST[endI++]; $('endCap').textContent = l; $('endCap').classList.add('on'); audio.play('radio'); }
    if (endI > 0 && endI < LAST.length && endT > LAST[endI][0] - 0.6) $('endCap').classList.remove('on');
    if (at(41)) { $('endStat').textContent = S.shots === 1 ? 'You took one picture.' : `You took ${S.shots} pictures. This is the only one you’re in.`; show('endCard', true); if (!touching) $('eGo').focus(); }
  }

  /* ---------- input ---------- */
  function look(dx, dy, s) { if (sim.exposing) return; const q = 0.0022 * S.sens * (s || 1) * (raised ? 0.7 / sim.zoom : 1); sim.yaw += dx * q; sim.pitch = LT.clamp(sim.pitch - dy * q * (S.inv ? -1 : 1), -1.54, 1.54); }
  function bind() {
    addEventListener('resize', layout); const v = $('view');
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === v; if (on) everLocked = true; else if (locked && mode === 'play' && !manual && performance.now() - fullAt > 900) { locked = false; pause(); } locked = on; });
    addEventListener('mousemove', e => { if (mode !== 'play') return; if (locked || (e.buttons & 1 && !raised && held < 0) || (e.buttons === 0 && !everLocked && (raised || held >= 0) && !touching)) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) look(e.movementX, e.movementY); } });
    v.addEventListener('contextmenu', e => e.preventDefault()); $('frame').addEventListener('contextmenu', e => e.preventDefault());
    v.addEventListener('mousedown', e => {
      if (mode !== 'play' || touching) return; audio.start(); if (!locked && performance.now() - lockAt > 300) lock(); if (!locked && everLocked && e.button === 0) return;
      if (e.button === 0) fireDown(); else if (e.button === 2) { if (held >= 0) hold(-1); else { rmbAt = raised ? 0 : performance.now(); raise(!raised); } } else if (e.button === 1) { e.preventDefault(); turn(90); audio.play('turn'); }
    });
    addEventListener('mouseup', e => { if (mode !== 'play') return; if (e.button === 0) fireUp(); if (e.button === 2 && raised && rmbAt && performance.now() - rmbAt > 350) raise(false); });
    let wh = 0; addEventListener('wheel', e => { if (mode === 'play' && performance.now() - wh > 55) { wh = performance.now(); wheel(e.deltaY > 0 ? 1 : -1); } }, { passive: true });
    addEventListener('keydown', e => {
      const c = e.code; if (mode === 'play' && e.ctrlKey) e.preventDefault(); if (e.repeat || e.metaKey || e.altKey) return;
      if (mode !== 'play') { if (e.ctrlKey) return; if (c === 'Escape') { if (mode === 'pause') resume(); else if (mode === 'frames' || mode === 'settings') setMode(back); } return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); audio.start(); keys.add(c);
      const d = /^(?:Digit|Numpad)([1-5])$/.exec(c); if (d) { const i = d[1] - 1; hold(held === i ? -1 : i); return; }
      switch (c) { case 'Space': inp.jump = true; break; case 'KeyC': if (held >= 0) hold(-1); raise(!raised); break; case 'Enter': fireDown(); break; case 'KeyQ': spinOn(1); break; case 'KeyE': spinOn(-1); break; case 'Equal': case 'NumpadAdd': zoomBy(0.25); break; case 'Minus': case 'NumpadSubtract': zoomBy(-0.25); break; case 'KeyF': if (sim.level.camera === false) startTimer(); else stepIn(); break; case 'KeyX': if (held >= 0) { const i = held; sim.drop(i); } break; case 'KeyZ': undo(); break; case 'KeyR': restart(); break; case 'KeyH': hint(); break; case 'KeyT': lensKey(); break; case 'KeyN': negKey(); break; case 'Escape': case 'KeyP': pause(); break; }
    });
    addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Enter') fireUp(); if (e.code === 'KeyQ') spinOff(1); if (e.code === 'KeyE') spinOff(-1); });
    addEventListener('beforeunload', e => { if (mode === 'play' && !manual && !lost) { e.preventDefault(); e.returnValue = ''; } });
    addEventListener('blur', () => { keys.clear(); if (mode === 'play' && !manual) pause(); });
    document.addEventListener('visibilitychange', () => { if (audio.ok) document.hidden ? audio.c.suspend() : audio.c.resume(); });
    // touch
    const touchOn = () => { if (!touching) { touching = true; document.body.classList.add('touching'); if (mode === 'play') show('touch', true); } };
    addEventListener('touchstart', () => { touchOn(); audio.start(); }, { passive: true });
    v.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || mode !== 'play') return; touchOn(); e.preventDefault(); v.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * 0.42 && stick.id === null) { stick.id = e.pointerId; stick.x = e.clientX; stick.y = e.clientY; const s = $('stick'); s.style.display = 'block'; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.firstElementChild.style.transform = ''; } else if (lookT.id === null) { lookT.id = e.pointerId; lookT.x = e.clientX; lookT.y = e.clientY; } });
    v.addEventListener('pointermove', e => { if (e.pointerId === stick.id) { let x = (e.clientX - stick.x) / 50, y = (e.clientY - stick.y) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.r = x; stick.f = -y; $('stick').firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; } else if (e.pointerId === lookT.id) { look(e.clientX - lookT.x, e.clientY - lookT.y, 2.1); lookT.x = e.clientX; lookT.y = e.clientY; } });
    const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.f = stick.r = 0; $('stick').style.display = 'none'; } if (e.pointerId === lookT.id) lookT.id = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    const tb = (id, dn, u) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (mode === 'play') dn(); }); if (u) for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, u); };
    tb('tFire', fireDown, fireUp); tb('tJump', () => { inp.jump = true; hopT = true; }, () => { hopT = false; }); tb('tCam', () => { if (held >= 0) hold(-1); else raise(!raised); }); tb('tTurn', () => spinOn(1), () => spinOff(1)); tb('tZoom', () => { if (sim.zoom >= 4) sim.setZoom(1); else zoomBy(sim.zoom < 2 ? 0.5 : 1); }); tb('tLow', () => { low = !low; $('tLow').className = low ? 'on' : ''; }); tb('tStep', stepIn); tb('tDrop', () => { if (held >= 0) sim.drop(held); }); tb('tLens', lensKey); tb('tNeg', negKey); tb('tUndo', undo);
    // menus
    const on = (id, f) => $(id).addEventListener('click', f); on('mGo', () => start(S.done ? 0 : S.last)); on('mFrames', () => { back = 'title'; setMode('frames'); }); on('mSet', () => { back = 'title'; setMode('settings'); }); on('pGo', resume); on('pRe', () => { resume(); restart(); }); on('pFrames', () => { back = 'pause'; setMode('frames'); }); on('pSet', () => { back = 'pause'; setMode('settings'); }); on('pQuit', () => { load(S.last, true); setMode('title'); }); on('fBack', () => setMode(back)); on('sBack', () => setMode(back)); on('bHint', hint); on('bMenu', pause); on('eGo', () => { load(0, true); S.last = 0; keep(); setMode('title'); });
    const set = (id, k_, f) => { const e = $(id), box = e.type === 'checkbox'; if (box) e.checked = S[k_]; else e.value = S[k_]; e.addEventListener('input', () => { S[k_] = box ? e.checked : +e.value; keep(); if (f) f(); }); }; set('sVol', 'vol', () => audio.volume(S.vol)); set('sSens', 'sens'); for (const [id, k_, f] of [['sGfx', 'gfx', () => { ceiling = 2; quality(); }], ['sFps', 'fps']]) { $(id).value = S[k_]; $(id).addEventListener('change', () => { S[k_] = +$(id).value; if (f) f(); keep(); }); } set('sSpeed', 'speed'); set('sInv', 'inv'); set('sBob', 'bob'); set('sBright', 'bright', () => { gfx.bright = S.bright; }); set('sFull', 'full', () => { if (!S.full && document.fullscreenElement) document.exitFullscreen(); });
  }
  function gamepad(dt) {
    const g = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected && p.axes.length > 3); if (!g) return null; const b = i => !!(g.buttons[i] && g.buttons[i].pressed), hit = i => { const n = b(i), w = pad[i]; pad[i] = n; return n && !w; }, z = v => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    if (hit(9)) { if (mode === 'play') pause(); else if (mode === 'pause') resume(); } if (mode !== 'play') { if (mode === 'title' && hit(0)) $('mGo').click(); return null; }
    look(z(g.axes[2]) * dt * 1100, z(g.axes[3]) * dt * 800, 1); if (hit(0)) inp.jump = true; pad.hop = b(0); if (hit(6)) { if (held >= 0) hold(-1); else raise(!raised); } const f = b(7); if (f && !pad.f) fireDown(); if (!f && pad.f) fireUp(); pad.f = f; if (hit(5)) raised ? zoomBy(0.5) : cycle(1); if (hit(4)) raised ? zoomBy(-0.5) : cycle(-1); const tn = b(2); if (tn && !pad.t) spinOn(1); if (!tn && pad.t) spinOff(1); pad.t = tn; if (hit(10)) low = !low; if (hit(3)) { if (sim.level.camera === false) startTimer(); else stepIn(); } if (hit(1)) { if (held >= 0) sim.drop(held); else undo(); } if (hit(12)) lensKey(); if (hit(13)) negKey(); if (hit(8)) hint();
    return { f: -z(g.axes[1]), r: z(g.axes[0]) };
  }

  /* ---------- time ---------- */
  /* How far past running speed we are, 0 to 1. */
  const rush = () => LT.clamp((Math.hypot(sim.vel[0], sim.vel[2]) - LT.K.SPEED * 1.04) / (LT.K.FAST - LT.K.SPEED), 0, 1);
  function step(dt) {
    gfx.time += dt; const g = gamepad(dt), K = c => (keys.has(c) ? 1 : 0); audio.update();
    if (cardT > 0) { cardT -= dt; if (cardT <= 0) { $('card').className = 'go'; setTimeout(() => { if (cardT <= 0) show('card', false); }, 900); } return; }
    if (mode === 'end') { endStep(dt); return; }
    if (mode === 'title') { sim.st.t += dt; return; }
    if (mode !== 'play') return;
    if (leaving > 0) { leaving -= dt; if (leaving <= 0) start(Math.min(sim.level.index + 1, 7)); return; }
    inp.f = K('KeyW') + K('ArrowUp') - K('KeyS') - K('ArrowDown') + stick.f + (g ? g.f : 0); inp.r = K('KeyD') + K('ArrowRight') - K('KeyA') - K('ArrowLeft') + stick.r + (g ? g.r : 0);
    inp.hop = !!K('Space') || hopT || !!(g && pad.hop); inp.low = low || !!(K('ControlLeft') || K('ControlRight') || K('ShiftLeft') || K('ShiftRight')); spinStep(dt);
    const slow = raised || held >= 0 ? 0.62 : 1; inp.f = LT.clamp(inp.f, -1, 1) * slow; inp.r = LT.clamp(inp.r, -1, 1) * slow; const n = Math.max(1, Math.ceil(dt * 60 - 0.01)); let went = 0;
    for (let i = 0; i < n; i++) { went += sim.step(dt / n, inp); inp.jump = false; }
    events(); if (!sim || leaving > 0) return;
    const fast = raised || held >= 0 ? 0 : rush(); fov += (fast - fov) * Math.min(1, dt * 6); tilt += ((sim.grounded || raised || held >= 0 ? 0 : -inp.r * 0.022 * (S.bob ? 1 : 0)) - tilt) * Math.min(1, dt * 7); audio.wind(rush()); const sp = Math.hypot(sim.vel[0], sim.vel[2]), showS = S.speed && sp > 5.9 && !raised && held < 0; show('speed', showS); if (showS) { const T = sp.toFixed(1); if ($('speed').textContent !== T) $('speed').textContent = T; }
    if (sim.grounded) { stepD += went; bob += went * 2.1; if (stepD > 2.1) { stepD = 0; audio.play('step'); } }
    const still = raised || held >= 0 ? 0 : S.bob ? 1 : 0; bobK += (still * Math.min(1, went / dt / 5.5) - bobK) * Math.min(1, dt * 10); landK *= Math.exp(-dt * 9); zoomNow += ((raised ? sim.zoom : 1) - zoomNow) * Math.min(1, dt * 16); if (Math.abs(zoomNow - (raised ? sim.zoom : 1)) < 0.004) zoomNow = raised ? sim.zoom : 1; k += ((raised ? 1 : 0) - k) * Math.min(1, dt * 14); if (k < 0.01 && !raised) k = 0; const ey = sim.eye()[1]; eyeY = held >= 0 || raised ? eyeY + (ey - eyeY) * Math.min(1, dt * 30) : eyeY + (ey - eyeY) * Math.min(1, dt * (sim.grounded ? 16 : 60)); if (Math.abs(eyeY - ey) > 0.6) eyeY = ey + Math.sign(eyeY - ey) * 0.6;
    if (noteT > 0 && (noteT -= dt) <= 0) $('note').classList.remove('on'); captions(dt); helpKeys(); helpStep(dt); gfx.tick(sim.st.t);
    sim.level.script.forEach((l, i) => { if (!told.has(i) && l.when(sim)) { told.add(i); say(l.lines); } });
    stuckT += dt; if (stuckT > 100) { stuckT = -120; if (sim.level.camera !== false) note(touching ? 'There is a hint if you want one, top right.' : 'Press H if you want a hint.', 5); }
    audio.loops.forEach((l, i) => { const a = LT.where(l.m, sim.st.t), b = LT.where(l.m, sim.st.t - 0.03), s = l.m.solids[0], d = Math.hypot(...[0, 1, 2].map(q => (s.min[q] + s.max[q]) / 2 + a[q] - sim.eye()[q])), v = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.03; audio.move(i, sim.st.dead.has(l.m) || d > 90 ? 99 : d, v > 200 ? 0 : v); });
    if (raised) { $('vfLens').textContent = lens ? (sim.st.era === 'now' ? '1989' : '2049') : neg ? 'NEGATIVE' : ''; const x = sim.exposing; $('vfBulb').textContent = x && x.len > 0.12 ? x.len.toFixed(1) + ' s' : ''; $('vfZoom').textContent = sim.zoom > 1 ? sim.zoom.toFixed(2).replace(/\.?0+$/, '') + '\u00d7' : ''; }
    if (timer > 0) {
      timer -= dt; const gap = timer > 3 ? 1 : 0.25; if (beepAt - timer >= gap) { beepAt = timer; audio.play('beep', timer > 3 ? 980 : 1400); }
      if (timer <= 0) { timer = 0; const m = sim.level.mark, ok = Math.hypot(sim.pos[0] - m[0], sim.pos[2] - m[2]) < 1.5; if (ok) ending(); else { blink('white'); audio.play('shut'); say(['There’s nobody in that one. Try again.']); } }
    }
  }
  const LQ = 0.7; // the old lens draws the world a second time, so a little softer
  function draw() {
    const cv = gfx.canvas, w = cv.width, h = cv.height, wide = LT.Gfx.tan(w / h), tan = wide.map(v => v / zoomNow * (raised || held >= 0 ? 1 : 1 + fov * 0.16)), frame = wide.map(v => LT.K.T / v), st = sim.st; let e = sim.eye(), yaw = sim.yaw, pitch = sim.pitch, roll = 0;
    if (mode === 'title') { const t = gfx.time * 0.05; e = [e[0] + Math.sin(t) * 2, e[1] + 0.4 + Math.sin(t * 1.7) * 0.2, e[2] - 1.6 - Math.sin(t * 0.7)]; yaw = Math.sin(t * 0.8) * 0.25 + 0.12; pitch = 0.03; }
    else { e[1] = eyeY - landK + Math.sin(bob * 2) * 0.028 * bobK; e[0] += Math.cos(yaw) * Math.cos(bob) * 0.02 * bobK; e[2] += Math.sin(yaw) * Math.cos(bob) * 0.02 * bobK; roll = Math.cos(bob) * 0.0022 * bobK + tilt; }
    const o = { eye: e, yaw, pitch, roll, tan, w, h, era: st.era, mode: k > 0 ? 1 : 0, k, frame, frameRoll: sim.roll, neg: raised && neg, bulb: sim.exposing && sim.can.bulb ? 1 : 0, extra: raised && !lens ? sim.gathering() : null }; gfx.render(sim, o); pins(e, yaw, pitch, tan);
    if (raised && lens && k > 0.5) { const R = LT.K.T / wide[1] * h / 2 * (Math.abs(Math.cos(sim.roll)) + Math.abs(Math.sin(sim.roll))), x0 = Math.max(0, Math.round(w / 2 - R)), y0 = Math.max(0, Math.round(h / 2 - R)), x1 = Math.min(w, Math.round(w / 2 + R)), y1 = Math.min(h, Math.round(h / 2 + R)); gfx.render(sim, Object.assign({}, o, { era: sim.other(), mode: 3, extra: sim.gathering(), pool: 'lens', w: Math.round(w * LQ), h: Math.round(h * LQ), out: [w, h], scissor: [x0, y0, x1 - x0, y1 - y0].map(v => Math.round(v * LQ)) })); }
  }
  /* Automatic graphics: start in the middle, step down as soon as the card
     struggles, step up only where the browser tells how busy it is. */
  let ceiling = 2, acc = 0, accN = 0;
  function quality() { gfx.setTier(S.gfx ? S.gfx - 1 : S.tier); acc = accN = 0; layout(); }
  function govern(raw) {
    if (S.gfx || manual || raw > 0.4) return; const G_ = gfx.gpuN > 3 && gfx.gpu > 0 && gfx.gpu < 1000; acc += G_ ? gfx.gpu : raw * 1000; if (++accN < 50) return; const ms = acc / accN; acc = accN = 0;
    if (ms > (G_ ? 9 : 23) && S.tier > 0) { S.tier--; ceiling = S.tier; keep(); quality(); } else if (ms > (G_ ? 9 : 26) && gfx.scale > 0.6) { gfx.scale *= 0.85; layout(); } else if (G_ && ms < 2.6 && S.tier < ceiling) { S.tier++; keep(); quality(); }
  }
  let trips = 0, prev = 0; function loop(now) {
    requestAnimationFrame(loop); if (lost || now - prev < 1000 / (mode === 'play' || mode === 'end' ? S.fps : 30) - 2) return; const raw = (now - prev) / 1000, dt = Math.min(0.05, raw); prev = now; if (!(dt > 0)) return; try { step(dt); if (mode !== 'end') gfx.timed(draw); trips = 0; } catch (e) { console.error(e); if (++trips === 3 && mode === 'play') { try { load(sim.level.index); setMode('play'); note('Something went wrong, so this frame starts again.', 6); } catch (x) { console.error(x); } } if (trips > 60) { lost = true; $('failT').textContent = 'Something broke. Reload the page to carry on from this frame.'; show('fail', true); } }
    if (mode === 'play' && cardT <= 0) govern(raw);
  }

  function boot() {
    try { gfx = new LT.Gfx($('view')); } catch (e) { $('failT').textContent = e.message; show('fail', true); show('title', false); return; }
    gfx.bright = S.bright; if (S.alive && !manual) { S.tier = Math.max(0, S.tier - 1); ceiling = S.tier; if (S.gfx > 1) S.gfx--; } // last time ended without a goodbye: go easier on the card
    S.alive = false; keep(); if (Q.has('low')) { gfx.setTier(0); gfx.scale = 0.4; } else quality(); addEventListener('pagehide', () => { S.alive = false; keep(); });
    $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; S.tier = 0; if (S.gfx > 1) S.gfx = 1; keep(); $('pin').hidden = true; note('The graphics stopped. Starting them again…', 60); setTimeout(() => location.reload(), 5000); }); $('view').addEventListener('webglcontextrestored', () => location.reload());
    bind(); layout(); load(S.done ? 0 : S.last, true); setMode('title');
    const G = LT.game = { step, draw, start, load, hold, raise, turn, zoomBy, hint, fireDown, fireUp, stepIn, lensKey, negKey, setMode, startTimer, audio, S }; Object.defineProperties(G, { sim: { get: () => sim }, mode: { get: () => mode }, held: { get: () => held }, gfx: { get: () => gfx }, timer: { get: () => timer } });
    if (document.fonts && document.fonts.load) document.fonts.load('92px Michroma').then(() => gfx.signs(sim.level)).catch(() => {});
    if (!manual) requestAnimationFrame(t => { prev = t; loop(t); });
  }
  boot();
})();
