/* A very good bunny hopper. It must be able to get fast, and it must not be
   able to hop past a puzzle. node test/hop.js [seconds] [frames, as 0,1] */
'use strict';
require('../js/csg.js'); require('../js/sim.js'); require('../js/levels.js');
const { Sim, loadLevel, K } = globalThis.LT, TOP = +process.env.TOP || K.FAST, secs = +process.argv[2] || 3, only = process.argv[3] && process.argv[3].split(',').map(Number); let bad = 0, seed = 7;
const check = (n, ok) => { console.log((ok ? 'ok    ' : 'FAIL  ') + n); if (!ok) bad++; }, R = () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; }, len = s => Math.hypot(s.vel[0], s.vel[2]);
/* One tick of a good strafe: key to one side, view turning the same way. */
const strafe = (s, side, dt) => { s.yaw += side * 1.8 * dt; s.step(dt, { r: side, hop: true }); };
if (!only) for (const hz of [60, 144, 240]) {
  const floor = loadLevel(0); floor.black = [globalThis.LT.CSG.box(-500, -1, -500, 500, 0, 500, { mat: 0, col: [0, 0, 0] })]; floor.lit.now = []; floor.movers = []; floor.sections.length = 1; floor.exit = null; const s = new Sim(floor), dt = 1 / hz;
  for (let i = 0; i < hz; i++) s.step(dt, { f: 1 }); const run = len(s); let t = 0, side = 1, first = 0; for (; t < 8; t += dt) { if (s.grounded) side = -side; strafe(s, side, dt); if (!first && len(s) > K.FAST - 0.3) first = t; }
  check(`${hz} Hz: runs ${run.toFixed(1)}, hops ${len(s).toFixed(1)} m/s after ${first.toFixed(1)} s`, run < 5.6 && len(s) > 9.2 && len(s) < 9.6 && first > 1 && first < 6);
  for (let i = 0; i < hz * 4; i++) s.step(dt, { f: 1, hop: true }); check(`${hz} Hz: holding forward and jump keeps it`, len(s) > 9.2); for (let i = 0; i < hz; i++) s.step(dt, { f: 1 }); check(`${hz} Hz: the ground takes it back`, len(s) < 5.7);
}
for (let l = 0; l < 7; l++) if (!only || only.includes(l)) for (let n = 0; n < loadLevel(l).sections.length; n++) {
  const L = loadLevel(l), sec = L.sections[n], s = new Sim(L); if (sec.door) { s.pos = sec.door.slice(); s.pos[2] -= 1; s.st.section = n; } for (let i = 0; i < 120; i++) s.step(1 / 60, {}); s.check = s.mark(); const next = L.sections[n + 1], goal = next ? next.door : L.exit, spots = [s.mark()], end = Date.now() + secs * 1000; let tries = 0, won = null;
  // spread out over everything that can be reached, always at full speed
  while (Date.now() < end && !won) {
    const m = spots[Math.floor((R() < 0.5 ? 1 - R() * R() * 0.5 : R()) * spots.length * 0.9999)]; s.recall(m); s.done = false; s.events.length = 0; s.st.t = R() * 26; tries++; const a = R() < 0.6 ? Math.atan2(goal[0] - s.pos[0], -(goal[2] - s.pos[2])) + (R() - 0.5) * 1.6 : R() * 6.3; s.yaw = a;
    if (R() < 0.8) s.vel = [Math.sin(a) * TOP, 0, -Math.cos(a) * TOP]; const kind = R(), low = R() < 0.1, side = R() < 0.5 ? -1 : 1, off = Math.floor(R() * 25);
    for (let i = 0; i < 100; i++) { if (kind < 0.5) s.step(1 / 60, { f: 1, low, jump: i === off || (i > off && s.grounded) }); else if (i < off) s.step(1 / 60, { f: 1 }); else strafe(s, side, 1 / 60); if (s.events.some(e => e.name === 'fell')) break; if (s.st.section !== n || s.done) { won = []; for (let q = m; q; q = q.from) won.unshift(q.pos.map(v => v.toFixed(1)).join(' ')); won = won.slice(-7).join(' > '); break; } if (s.grounded && i % 5 === 0 && !spots.some(q => Math.hypot(q.pos[0] - s.pos[0], (q.pos[1] - s.pos[1]) * 2, q.pos[2] - s.pos[2]) < 0.7)) { const q = s.mark(); q.from = m; spots.push(q); } }
  }
  check(`${29 + l}${'abcd'[n]} not by hopping (${tries} tries, ${spots.length} spots)${won ? ' FROM ' + won : ''}`, !won);
}
console.log(bad ? bad + ' failed' : 'hopping is fast and fair'); process.exit(bad ? 1 : 0);
