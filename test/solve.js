/* Plays every chapter with scripted input, using the same rules as the game.
   node test/solve.js */
'use strict';
require('../js/world.js'); require('../js/levels.js');
const { Sim, loadLevel } = globalThis.OP;
const DT = 1 / 60;
let failed = 0;

class Bot {
  constructor(i) { this.s = new Sim(loadLevel(i)); }
  log(...a) { if (process.env.V) console.log('   ', ...a, this.s.pos.map(v => v.toFixed(2)).join(' '), this.s.closed ? 'closed' : 'open'); }
  look(x, y, z) { const e = this.s.eye(), d = [x - e[0], y - e[1], z - e[2]]; this.s.yaw = Math.atan2(d[0], -d[2]); this.s.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); return this; }
  wait(t) { for (let i = 0; i < t / DT; i++) this.s.step(DT, {}); return this; }
  close() { this.s.close(); this.log('close'); return this; }
  open() { this.s.open(); this.log('open'); return this; }
  // walk to a point whatever the view direction is
  go(x, z, max = 12) {
    const s = this.s;
    for (let t = 0; t < max && !s.done; t += DT) {
      const dx = x - s.pos[0], dz = z - s.pos[2], d = Math.hypot(dx, dz);
      if (d < 0.08) break;
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), k = Math.min(1, d / (4.2 * DT));
      s.step(DT, { f: (n * dx - c * dz) / d * k, r: (c * dx + n * dz) / d * k });
    }
    this.log('go', x, z); return this;
  }
  settle() { for (let i = 0; i < 400 && (this.s.closed ? this.s.wantOpen : !this.s.grounded); i++) this.s.step(DT, {}); this.log('settle'); return this; }
}
globalThis.Bot = Bot;

function check(name, ok) { console.log((ok ? 'ok    ' : 'FAIL  ') + name); if (!ok) failed++; }
const at = (b, z0, z1, y) => !b.s.closed && b.s.pos[2] <= z0 && b.s.pos[2] >= z1 && (y === undefined || Math.abs(b.s.pos[1] - y) < 0.1);
module.exports = { Bot, check, at };
if (require.main !== module) return;

{ // I
  let b = new Bot(0); b.look(0, 1.6, -4).go(0, 3.1); b.close().go(0, 6, 3).open().settle();
  check('I    back out through an unseen wall', at(b, 6.2, 4));
  b = new Bot(0); b.look(0, 1.6, -4).close().go(0, -8, 4); check('I    the wall you look at stays', b.s.pos[2] > -3.5);
  b = new Bot(0); b.s.pos = [2, 0, -11.2]; b.look(2, 1.2, 0); b.close().go(2, -15, 6).open().settle();
  check('I    back through the thick block', at(b, -14, -16, 0)); b.look(0, 1.6, -24).go(0, -24); check('I    exit', b.s.done);
}
{ // II
  let b = new Bot(1); b.look(0, 0, -2).close().go(3.5, 5.3, 1).go(3.5, 5.3); b = new Bot(1); b.s.pos = [3, 0, 1]; b.look(3, 0, 5); b.close().go(3, -3, 1.6).wait(1.4).open().settle();
  check('II   fall through an unseen floor', at(b, 0, -5, -5));
  b.go(4, 1.2); b.look(4, -5, 6).close().go(4, -3.5).wait(1.6).open().settle(); check('II   fall into the corner', at(b, -1.5, -6, -10));
  b.look(4, -9, -16).go(4, -16); check('II   exit', b.s.done);
}
{ // III
  let b = new Bot(2); b.go(0, 2.5).wait(2); check('III  bridge is shy', b.s.level.shy[0].boxes.every(x => x.gone));
  b = new Bot(2); b.go(0, 3.8).look(0, 0.6, -10).wait(1).close().go(0, -11.5).open().settle(); check('III  walk the remembered bridge', at(b, -10.5, -14, 0));
  b.go(0, -12).go(3.5, -12).go(3.5, -19.8); check('III  climb', at(b, -19, -20.2, 4));
  b.look(-0.5, -1.2, -27).wait(1).close().go(-1, -21.6, 4); b.wait(1.5).go(-4, -23).go(-4, -28).go(4, -28).go(4, -37).open().settle();
  check('III  the crooked path from above', at(b, -36, -38, 0)); b.go(1.5, -44.5); check('III  exit', b.s.done);
  b = new Bot(2); b.s.pos = [-1, 0, -18]; b.look(0, 0, -28).wait(1).close().go(-4, -23).go(-4, -28).go(4, -28).go(4, -37); check('III  not possible from the ground', b.s.pos[2] > -36 || b.s.pos[1] < -1);
}
{ // IV
  let b = new Bot(3); b.go(0, 5).look(0, 1, -10).wait(1).close().go(1.8, -1).go(1.8, -6).go(0, -8).go(0, -11.3).open().settle(); check('IV   through the shadow', at(b, -10.5, -13, 0));
  b = new Bot(3); b.go(-5, 5).look(-3, 1, -10).wait(1).close().go(-2, -1).go(-2, -11.3); check('IV   the wall holds elsewhere', b.s.pos[2] > -10);
  b.s.close(); b = new Bot(3); let wins = 0, tries = 0;
  for (let x = 3.4; x <= 5.7; x += 0.25) for (let z = -20.8; z <= -18.4; z += 0.3) {
    const c = new Bot(3); c.s.pos = [x, 5.6, z]; c.look(1, -1.5, -30).wait(0.5).close();
    c.go(0.4, -26, 4).wait(1.2).go(0, -27).go(0, -43.2, 6).open().settle(); tries++;
    const ok = at(c, -42, -45, 0); wins += ok; if (process.env.M) process.stdout.write(ok ? '#' : '.'); if (process.env.M && z > -18.7) console.log(' x', x);
  }
  console.log('      IV high ledge: ' + wins + '/' + tries + ' standing points work'); check('IV   thumb over the low wall', wins > 8);
  b = new Bot(3); b.s.pos = [0, 0, -20.8]; b.look(0, 0, -34).wait(1).close().go(0, -43, 8); check('IV   not possible from the ground', b.s.pos[2] > -42 || b.s.pos[1] < -1);
}
{ // V
  let b = new Bot(4); b.go(0, 0.5, 4); check('V    glass blocks open eyes', b.s.pos[2] > 0); b.look(0, 0, -6).close().go(0, -3).open().settle(); check('V    glass is not remembered', at(b, -2, -4, 0));
  b.go(0, -13.6, 5); check('V    glass bridge holds', at(b, -13, -14, 0));
  b.look(0, 1.6, 0).close().go(0, -15, 0.45).open().settle(); check('V    a blink through the first wall', at(b, -14.6, -16, 0));
  b.go(0, -19.65).look(0, 1.6, 0).close().go(0, -21.3, 0.5).open().settle(); check('V    a blink through the second', at(b, -20.7, -22, 0));
  b.look(0, 0, -32).go(0, -32); b.look(0.2, -7, -32.8).close().wait(4).open().settle(); check('V    down through the glass floor', at(b, -30, -34, -7)); b.look(0, -6, -43).go(0, -43); check('V    exit', b.s.done);
}
{ // VI
  const b = new Bot(5); b.go(0, 0).look(-1, 0.8, -13); b.close().go(-1, -4).go(-1.6, -12, 4).open().settle(); check('VI   into the mirror', at(b, -6, -13, 0)); b.go(-1.6, -24); check('VI   exit', b.s.done);
}
{ // VII
  let b = new Bot(6); b.go(4, 6.5).look(0, 0, -8).wait(0.2); check('VII  aligned', b.s.aligned === 0); b.close().go(0.2, 0.5).go(0, -17.5).open().settle(); check('VII  the bridge made of pieces', at(b, -16, -19, 0));
  b.go(-4.6, -27.4).look(-0.5, 0, -42).wait(0.2); check('VII  aligned again', b.s.aligned === 1); b.close().go(1.9, -33.5).go(2, -40).go(-2, -40).go(-2, -53).open().settle(); check('VII  second picture', at(b, -52, -54, 0)); b.go(-2, -60); check('VII  exit', b.s.done);
  b = new Bot(6); b.go(0, 6.5).look(0, 0, -8).close().go(0, -17.5, 7); check('VII  not possible from elsewhere', b.s.pos[2] > -16 || b.s.pos[1] < -1 || !b.s.closed);
}
{ // VIII
  const b = new Bot(7); b.go(0, 3.1).look(0, 0, -6).wait(1).close().go(0, -10.4).open().settle(); check('VIII first crossing', at(b, -9, -12, 0));
  b.go(0, -13.7).look(0, 0, -22).wait(1).close().go(0, -29).open().settle(); check('VIII second crossing', at(b, -28, -30, 0));
  b.go(0, -35.9).look(0, 0.4, -46).wait(1).close().go(1.1, -42.5).go(1.1, -45).go(0, -47).go(0, -52.2).open().settle(); check('VIII third crossing', at(b, -51.4, -54, 0)); b.go(0, -58.5); check('VIII exit', b.s.done);
}
{ // IX
  let b = new Bot(8); b.go(0, -3, 4).wait(1); b = new Bot(8); b.close().go(0, -30, 20); check('IX   the dark holds you', b.s.trust && b.s.pos[1] === 0 && b.s.darkWalk > 27);
  b = new Bot(8); b.close().go(12, 5.5, 20); check('IX   whichever way you go', b.s.trust && b.s.pos[1] === 0);
}
console.log(failed ? failed + ' failed' : 'all chapters can be finished'); process.exit(failed ? 1 : 0);
