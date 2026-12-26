/* Plays badly on purpose: random walking, shooting, placing, stepping in,
   undoing. Nothing may throw, turn into NaN, trap the player or grow without
   end. node test/fuzz.js [runs] [seed] */
'use strict';
require('../js/csg.js'); require('../js/sim.js'); require('../js/levels.js');
const { Sim, loadLevel } = globalThis.LT, runs = +process.argv[2] || 6; let seed = +process.argv[3] || 1, bad = 0, worst = 0, slow = 0, most = 0;
const R = () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; }, fail = (m, w) => { bad++; if (bad < 12) console.log('FAIL  ' + m + '  ' + w); };
for (let lv = 0; lv < 8; lv++) for (let run = 0; run < runs; run++) {
  const L = loadLevel(lv), n = L.sections.length, s = new Sim(L), tag = `frame ${29 + lv} run ${run}`;
  if (run % n) { const d = L.sections[run % n].door; s.pos = d.slice(); s.pos[2] += 1.0; s.st.section = run % n - 1; }
  let falls = 0; const dt = [1 / 60, 1 / 144, 1 / 30, 1 / 240][run % 4];
  try {
    for (let i = 0; i < 900; i++) {
      const a = R(); s.yaw += (R() - 0.5) * 1.6; s.pitch = (R() - 0.5) * (R() < 0.2 ? 3 : 0.7); s.zoom = R() < 0.3 ? 1 + Math.floor(R() * 13) / 4 : 1; s.roll = R() < 0.3 ? R() * 7 : 0;
      const t1 = process.hrtime.bigint(); if (a < 0.12) { s.press(R() < 0.5); const k = R() < 0.3 ? 40 : 1; for (let j = 0; j < k; j++) s.step(1 / 60, {}); s.release(R() < 0.4); } else if (a < 0.3 && s.photos.length) s.place(Math.floor(R() * s.photos.length), R() < 0.5 ? 0 : R() * 7); else if (a < 0.36 && s.photos.length) s.enter(Math.floor(R() * s.photos.length)); else if (a < 0.4) s.undo(); else if (a < 0.41) s.restart(); else if (a < 0.44) s.drop(0);
      slow = Math.max(slow, Number(process.hrtime.bigint() - t1) / 1e6); const inp = { f: R() < 0.8 ? 1 : -1, r: R() < 0.3 ? R() * 2 - 1 : 0, low: R() < 0.2 }, t0 = process.hrtime.bigint();
      for (let j = 0; j < 12; j++) { s.step(dt, Object.assign(inp, { jump: R() < 0.1 })); if (!s.pos.every(Number.isFinite) || !s.vel.every(Number.isFinite)) throw new Error('NaN'); }
      worst = Math.max(worst, Number(process.hrtime.bigint() - t0) / 12e6);
      const ev = s.events.splice(0).map(e => e.name); for (const e of ev) falls = e === 'fell' ? falls + 1 : e === 'land' ? 0 : falls; if (falls > 3) { fail('falls for ever', tag + ' ' + s.pos.map(v => v.toFixed(1))); falls = 0; s.restart(); }
      const lit = s.st.lit.now.length + s.st.lit.then.length; most = Math.max(most, lit); for (const q of s.st.lit[s.st.era]) if (!q.min.every(Number.isFinite) || q.faces.length < 4) throw new Error('broken solid');
      if (s.done) break;
    }
    s.restart(); for (let j = 0; j < 240; j++) s.step(1 / 60, {}); if (!s.grounded) fail('restart does not stand', tag + ' ' + s.pos.map(v => v.toFixed(1)));
    const p = s.pos.slice(); let far = 0; for (const y of [0, 1.6, 3.1, 4.7]) { s.pos = p.slice(); s.yaw = y; for (let j = 0; j < 30; j++) s.step(1 / 60, { f: 1 }); far = Math.max(far, Math.hypot(s.pos[0] - p[0], s.pos[2] - p[2])); } if (far < 0.8) fail('restart is stuck', tag);
  } catch (e) { fail(e.stack.split('\n').slice(0, 3).join(' '), tag); }
}
console.log(`worst step ${worst.toFixed(2)} ms, slowest picture ${slow.toFixed(0)} ms, most solids ${most}`); console.log(bad ? bad + ' problems' : 'nothing broke'); process.exit(bad ? 1 : 0);
