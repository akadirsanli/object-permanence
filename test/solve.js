/* Solves every section with scripted input against the real rules.
   node test/solve.js */
'use strict';
require('../js/csg.js'); require('../js/sim.js'); require('../js/levels.js');
const { Sim, loadLevel } = globalThis.LT, DT = 1 / (+process.env.HZ || 60); let bad = 0;
class Bot {
  constructor(i, pos) { this.s = new Sim(loadLevel(i)); if (pos) { this.s.pos = pos.slice(0, 3); this.settle(); } }
  log(...a) { if (process.env.V) console.log('   ', ...a, '|', this.s.pos.map(v => v.toFixed(2)).join(' '), 's' + this.s.st.section, this.s.st.era, 't' + this.s.st.t.toFixed(1), 'lit' + this.s.st.lit[this.s.st.era].length); return this; }
  section(n, x, y, z) { const s = this.s; s.st.section = n; s.st.t = 0; s.pos = [x, y, z]; s.photos = []; this.settle(); return this; }
  aim(yaw, pitch) { this.s.yaw = yaw * Math.PI / 180; this.s.pitch = (pitch || 0) * Math.PI / 180; return this; }
  wait(t) { for (let i = 0; i < t / DT; i++) this.s.step(DT, {}); return this; }
  until(t) { while (this.s.st.t < t) this.s.step(DT, {}); return this; }
  shoot(o) { o = o || {}; this.s.zoom = o.zoom || 1; this.s.roll = (o.roll || 0) * Math.PI / 180; this.s.press(o.lens); this.wait(o.len || 0.02); const p = this.s.release(o.neg); this.log('shot', p && p.solids.length); return this; }
  put(turns, i) { const ok = this.s.place(i || 0, (turns || 0) * Math.PI / 2); this.log('place', ok); return this; }
  enter(i) { this.s.enter(i || 0); return this.log('enter'); }
  go(x, z, o) {
    const s = this.s; o = o || {}; let stuck = 0;
    for (let t = 0; t < (o.max || 14) && !s.done; t += DT) {
      const dx = x - s.pos[0], dz = z - s.pos[2], d = Math.hypot(dx, dz); if (d < 0.12) break;
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), k = Math.min(1, d / 0.6), was = s.pos.slice();
      s.step(DT, { low: o.low, f: (n * dx - c * dz) / d * k, r: (c * dx + n * dz) / d * k, jump: (o.jump && stuck > 4) || (o.leap && s.grounded && o.leap(s.pos)) });
      stuck = Math.hypot(s.pos[0] - was[0], s.pos[2] - was[2]) < 0.01 ? stuck + 1 : 0;
    }
    return this.log('go', x, z);
  }
  settle() { for (let i = 0; i < 300; i++) { this.s.step(DT, {}); if (this.s.grounded) break; } return this; }
}
const check = (n, ok) => { console.log((ok ? 'ok    ' : 'FAIL  ') + n); if (!ok) { bad++; check.bad = bad; } };
const near = (b, x, z, y) => Math.hypot(b.s.pos[0] - x, b.s.pos[2] - z) < 0.6 && (y === undefined || Math.abs(b.s.pos[1] - y) < 0.3);
module.exports = { Bot, check, near }; if (require.main !== module) return;

{ let b = new Bot(0); b.go(13.5, -5).shoot().go(0, -5).put().go(0, -22); check('29a bridge', near(b, 0, -22, 0)); b.go(0, -33); check('29a scanner', b.s.st.section === 1 && !b.s.photos.length);
  b.go(0, -36, { max: 2 }); check('29b too low to walk in', b.s.pos[2] > -33.8); b.go(0, -36, { low: 1 }); check('29b crawled in', near(b, 0, -36, 0));
  b.go(4.2, -35.2).shoot({ zoom: 3 }).go(-3, -38.4).put().go(-3, -47, { jump: 1 }); check('29b the model, larger', near(b, -3, -47, 4.2)); b.go(0, -57.5); check('29  gate', b.s.done);
  b = new Bot(0).section(1, 0, 0, -36); b.go(4.2, -35.2).shoot().go(-3, -38.4).put().go(-3, -47, { jump: 1, max: 6 }); check('29b not without a close-up', b.s.pos[1] < 4);
  b = new Bot(0); b.go(0, -22, { leap: p => p[2] < -9.6 }); check('29a not by jumping', b.s.pos[2] > -12); }
{ const b = new Bot(1); b.go(6, -6.8).aim(90).shoot().go(-12, -7).go(-12, -14.4).aim(90); let ok = false;
  for (const t of [1, 3]) { b.put(t).go(-12, -8).go(-0.1, -8.6).go(-0.1, -20.5, { jump: 1, max: 5 }); if (near(b, -0.1, -20.5, 0)) { ok = true; break; } b.s.undo(); } check('30a blade as a bridge', ok);
  b.go(0, -31.5); check('30a scanner', b.s.st.section === 1); b.aim(0).go(-17.6, -40.2).shoot(); ok = false;
  for (const t of [1, 3]) { b.go(-8, -31.2).put(t); const s = b.s, y = [-10.2, -5.6]; for (const [a, z] of [y, y.slice().reverse()]) { b.go(a, -35).go(a, -40).go(z, -40, { max: 3 }).go(z, -43, { jump: 1, max: 3 }); if (near(b, z, -43, 4)) { ok = true; break; } } if (ok) break; s.undo(); }
  check('30b stairs stood up', ok); b.go(0, -45).go(0, -57); check('30b scanner', b.s.st.section === 2);
  b.go(0, -57.4).aim(0, 80).shoot().aim(0, 0).go(0, -61); check('30c the picture is empty', b.s.photos[0].solids.length === 0); b.put().go(0, -74.5); check('30c nothing, placed', b.s.st.section === 3);
  b.shoot({}); b.s.photos.pop(); b.aim(0, 80).shoot().aim(0).put(); check('30d straight ahead takes the bridge too', !b.s.st.lit.now.some(q => q.min[2] < -90 && q.min[2] > -96)); b.s.undo(); b.go(0.4, -78.4).aim(-50).put().go(-2, -79.3).go(-2, -82).go(2.6, -82, { jump: 1 }).go(2.6, -95).go(0, -100); check('30d and past it', b.s.done); }
{ const b = new Bot(2); b.go(12, -9).go(12, -15).aim(-90, 0); b.until(6.8).shoot().until(19.8).shoot(); b.log(b.s.photos.map(p => p.solids.map(s => s.min[2].toFixed(1) + '..' + s.max[2].toFixed(1)).join(' ')).join(' | '));
  b.go(12, -6).aim(0).go(0, -6).aim(0).put(); b.go(0, -40, { max: 6 }); check('31a one tram is too short', b.s.pos[2] > -28); b.s.undo(); b.go(0, -6).aim(0).put(); b.go(0, -16.6).aim(0).put().go(0, -30, { jump: 1 }); check('31a two of the same tram', near(b, 0, -30, 0)); b.go(0, -41); check('31a scanner', b.s.st.section === 1);
  b.go(-14, -50.4).aim(0).until(14.2).shoot(); b.go(0, -39.9).put(); b.go(0, -53, { jump: 1 }); check('31b pistons as stairs', near(b, 0, -53, 4.4)); b.go(-1, -63.4); check('31  gate', b.s.done); }
{ const b = new Bot(3); b.go(0, -5).shoot().go(0, -13).settle(); b.wait(1.5); check('32a fell in', b.s.pos[1] < -11); b.go(0, -14.6).aim(180).shoot().enter(0); check('32a back on top', near(b, 0, -5, 0) && b.s.photos.length === 2);
  b.go(0, -4.6).put(0, 1).go(0, -21); check('32a plank from below', near(b, 0, -21, 0)); b.go(0, -33); check('32b start', b.s.st.section === 1);
  b.go(0, -39).shoot(); const t = b.s.st.t; b.go(16, -39).until(24).shoot(); b.enter(0); check('32b back before the shutter', Math.abs(b.s.st.t - t) < 0.1); b.put(0, 1).go(0, -55).go(0, -62); check('32b through in time', near(b, 0, -62, 0)); b.go(0, -69.5); check('32  gate', b.s.done); }
{ const b = new Bot(4); b.go(13.5, -5).aim(0); b.wait((3 - b.s.st.t % 3) + 0.02).shoot({ len: 1.12 }); b.go(0, -5).put().go(0, -22); check('33a a second made solid', near(b, 0, -22, 0)); b.go(0, -33); check('33b start', b.s.st.section === 1);
  b.go(-12, -45.4).aim(0); b.wait(4.9 - (b.s.st.t % 4.9) + 0.6).shoot({ len: 1.8 }); b.go(0, -31.9).put().go(0, -48, { jump: 1 }); check('33b the climb without the drop', near(b, 0, -48, 5)); b.go(0, -57.4); check('33  gate', b.s.done); }
{ const b = new Bot(5); b.go(0, -5).shoot({ lens: 1 }).put().go(0, -23); check('34a bridge from 1989', near(b, 0, -23, 0)); b.go(0, -35); check('34b start', b.s.st.section === 1);
  b.go(0, -40).shoot({ lens: 1 }).enter(0); check('34b in 1989', b.s.st.era === 'then'); b.go(0, -58); check('34b crossed', near(b, 0, -58, 0)); b.shoot({ lens: 1 }).enter(1); check('34b and back', b.s.st.era === 'now' && near(b, 0, -58, 0)); b.go(0, -68.5); check('34c start', b.s.st.section === 2);
  b.shoot({ lens: 1 }).enter(0); check('34c in 1989', b.s.st.era === 'then'); b.shoot({ lens: 1 }).aim(0, 80).shoot().aim(0).put(0, 2).go(0, -70); b.enter(1); b.go(0, -80, { max: 5 }); check('34c the old picture still has the wall', b.s.pos[2] > -76.8); b.s.undo(); b.shoot({ lens: 1 }).enter(b.s.photos.length - 1).go(0, -91); check('34  gate, sixty years later', b.s.done); }
{ const b = new Bot(6); b.go(14, -5).shoot({ neg: 1 }).shoot({ neg: 1, zoom: 2 }).go(0, -5).put().go(0, -27, { low: 1, max: 6 }); check('35a too small without a close-up', b.s.pos[2] > -12); b.s.undo(); b.go(0, -5).aim(0).put(0, 1).go(0, -27, { max: 4 }); check('35a too low to walk', b.s.pos[2] > -12); b.go(0, -27, { low: 1, max: 20 }); check('35a crawled through', near(b, 0, -27, 0)); b.go(0, -39); check('35b start', b.s.st.section === 1);
  b.go(14, -43.6).shoot({ neg: 1 }); let ok = false; for (const [z, p] of [[-43.6, 21], [-43.6, 18], [-43.6, 24], [-43, 21]]) { b.aim(0).go(0, z).aim(0, p).put().go(0, -64, { jump: 1, max: 9 }); if (near(b, 0, -64, 5.5)) { ok = true; b.log('pitch', p); break; } b.s.undo(); } check('35b climbing tunnel', ok); b.go(0, -71); check('35  gate', b.s.done); }
{ const b = new Bot(7), J = e => ({ leap: p => p[2] < e }); b.go(0.4, -11.4).go(0.4, -17, J(-11.6)).go(2, -22.4).go(3, -28, J(-22.6)).go(1.8, -33.4).go(-1.2, -38, J(-33.6)).go(-1.4, -43.4).go(-1, -48, J(-43.6)); const X = [-3, -5.4, -5.4, -2.6, 0.8, 3.8, 3.8, 1.4]; b.go(-2.4, -48.5); X.forEach((x, i) => { const y = X[i + 1] === undefined ? x : X[i + 1], m = (x + y) / 2; b.go(m, -51.2 - 8.9 * i).go(y, -57.4 - 8.9 * i, J(-51.8 - 8.9 * i)).settle(); }); b.go(0, -125.2); check('36  over the roofs, at a walk', near(b, 0, -125.2, 2.2)); }
console.log(bad ? bad + ' failed' : 'every frame can be solved'); process.exit(bad ? 1 : 0);
