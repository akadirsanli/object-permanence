/* Follows the hints to the letter. If a hint is wrong, this gets stuck.
   node test/hints.js */
'use strict';
require('../js/hints.js'); const { Bot, check } = require('./solve.js'), { HINTS, loadLevel } = globalThis.LT;
const near = (s, a) => Math.hypot(s.pos[0] - a[0], s.pos[2] - a[2]) < 0.6 && Math.abs(s.pos[1] - a[1]) < 0.6, name = l => 29 + l;
for (let l = 0; l < 7; l++) {
  const b = new Bot(l), s = b.s; check(`${name(l)} has a hint for every room`, HINTS[l].length === loadLevel(l).sections.length);
  HINTS[l].forEach((h, n) => {
    let bad = s.st.section === n ? '' : 'not in the room yet';
    h.steps.forEach((q, i) => {
      if (bad) return; const o = { low: q.low, jump: 1 }, pick = () => (q.print === 'last' ? s.photos.length - 1 : 0), fail = w => { bad = `step ${i + 1}: ${w} at ${s.pos.map(v => v.toFixed(1))}`; };
      if (q.at) { b.aim(0); const via = q.via === 'stairs' ? [[-10.2, -35], [-10.2, -40], [-5.6, -40], [-5.6, -43], [0, -45]] : q.via || []; if (q.via === 'stairs') { const m = s.mark(); b.go(...via[0]).go(...via[1]).go(-5.6, -40, { max: 3 }).go(-5.6, -43, { jump: 1, max: 3 }); if (s.pos[1] < 3.5) { s.recall(m); b.go(-5.6, -35).go(-5.6, -40).go(-10.2, -40, { max: 3 }).go(-10.2, -43, { jump: 1, max: 3 }); } b.go(0, -45); } else for (const v of via) b.go(v[0], v[1], o); b.go(q.at[0], q.at[2], Object.assign({ max: 24 }, o)); if (!s.done) b.settle(); if (!s.done && s.st.section === n) b.go(q.at[0], q.at[2], { low: q.low, max: 4 }); if (!s.done && !(n + 1 === s.st.section) && !near(s, q.at)) return fail('cannot get there'); }
      if (q.aim) b.aim(q.aim[0], q.aim[1]);
      if (q.beat) { const [p, t] = q.beat; b.wait(p ? (t - s.st.t % p + p) % p : Math.max(0, t - s.st.t)); }
      if (q.do === 'shoot') { const c = s.photos.length; b.shoot({ zoom: q.zoom, neg: q.neg, lens: q.lens, len: q.beat && q.beat[2] }); if (s.photos.length !== c + 1) fail('no picture'); }
      if (q.do === 'put' && !s.place(pick(), (q.turn || 0) * Math.PI / 2)) fail('cannot put it down');
      if (q.do === 'enter') { if (s.photos[pick()]) s.enter(pick()); else fail('no print'); }
    });
    if (!bad && !(s.st.section === n + 1 || s.done)) bad = 'the last step does not finish the room, at ' + s.pos.map(v => v.toFixed(1)); check(`${name(l)}${'abcd'[n]} ${bad || h.steps.length + ' steps'}`, !bad);
  });
}
process.exitCode = check.bad ? 1 : 0; console.log(check.bad ? 'hints are wrong' : 'every hint works');
