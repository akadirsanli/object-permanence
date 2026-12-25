/* Plays the whole game in a real browser, through the real loop, menus and
   transitions: node test/play.js [firstChapter] [lastChapter] */
const { chromium } = require('playwright'), path = require('path');
const A = +(process.argv[2] || 0), Z = +(process.argv[3] || 9);
// l: look at, c: close, o: open, g: walk to, w: wait, s: strafe through short hops
const R = [
  [['l', 0, 1.6, -4], ['g', 0, 3.1], ['c'], ['g', 0, 6], ['o'], ['g', 7.5, 6], ['g', 7.5, -11.2], ['g', 2, -11.2], ['l', 2, 1.2, 0], ['c'], ['g', 2, -15], ['o'], ['g', 0, -24]],
  [['g', 3, 1], ['l', 3, 0, 5], ['c'], ['g', 3, -2.6], ['w', 1.4], ['o'], ['w', 1], ['g', 4, 1.2], ['l', 4, -5, 6], ['c'], ['g', 4, -3.5], ['w', 1.6], ['o'], ['w', 1], ['g', 4, -16]],
  [['g', 0, 3.8], ['l', 0, 0.6, -10], ['w', 1], ['c'], ['g', 0, -11.5], ['o'], ['g', 0, -12], ['g', 3.5, -12], ['g', 3.5, -19.8], ['l', -0.5, -1.2, -27], ['w', 1], ['c'], ['g', -1, -21.6], ['w', 1.5], ['g', -4, -23], ['g', -4, -28], ['g', 4, -28], ['g', 4, -37], ['o'], ['g', 1.5, -44.5]],
  [['g', 0, 5], ['l', 0, 1, -10], ['w', 1], ['c'], ['g', 1.8, -1], ['g', 1.8, -6], ['g', 0, -8], ['g', 0, -11.3], ['o'], ['g', 2, -10.9], ['g', 4.5, -10.9], ['g', 4.5, -20.6], ['l', 1, -1.5, -30], ['w', 1], ['c'], ['g', 0.4, -26], ['w', 1.2], ['g', 0, -27], ['g', 0, -43.2], ['o'], ['g', 0, -50.5]],
  [['g', 0, 0.5], ['l', 0, 0, -6], ['c'], ['g', 0, -3], ['o'], ['g', 0, -13.6], ['l', 0, 1.6, 0], ['c'], ['g', 0, -15], ['o'], ['g', 0, -19.65], ['l', 0, 1.6, 0], ['c'], ['g', 0, -21.4], ['o'], ['g', 0, -32], ['l', 0.2, -7, -32.8], ['c'], ['w', 4], ['o'], ['g', 0, -43]],
  [['g', 0, 0], ['l', -1, 0.8, -13], ['c'], ['g', -1, -4], ['g', -1.6, -12], ['o'], ['g', -1.6, -24]],
  [['g', 4, 6.5], ['l', 0, 0, -8], ['w', 0.3], ['c'], ['g', 0.2, 0.5], ['g', 0, -17.5], ['o'], ['g', -4.6, -27.4], ['l', -0.5, 0, -42], ['w', 0.3], ['c'], ['g', 1.9, -33.5], ['g', 2, -40], ['g', -2, -40], ['g', -2, -53], ['o'], ['g', -2, -60]],
  [['g', 0, 3.1], ['l', 0, 0, -6], ['w', 1], ['c'], ['g', 0, -10.4], ['o'], ['g', 0, -13.7], ['l', 0, 0, -22], ['w', 1], ['c'], ['g', 0, -29], ['o'], ['g', 0, -35.9], ['l', 0, 0.4, -46], ['w', 1], ['c'], ['g', 1.1, -42.5], ['g', 1.1, -45], ['g', 0, -47], ['g', 0, -52.2], ['o'], ['g', 0, -58.5]],
  [['l', 0, 1, -30], ['c'], ['g', 0, -70, 60]],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 200, height: 112 } }); let bad = 0;
  pg.on('console', m => { if (/error|warn/.test(m.type()) && !/GPU stall/.test(m.text())) { console.log('console:', m.text()); bad++; } }); pg.on('pageerror', e => { console.log('pageerror:', e.message); bad++; });
  await pg.goto('file://' + path.join(__dirname, '..') + '/index.html?manual&fixed&low'); await pg.waitForFunction(() => OP.game.chapter);
  await pg.evaluate(() => {
    const G = OP.game, frame = OP.gfx.frame.bind(OP.gfx), bake = OP.gfx.bakeStep.bind(OP.gfx); let n = 0;
    OP.gfx.frame = f => { if (n++ % 25 === 0) frame(f); }; OP.gfx.bakeStep = () => (OP.gfx.bake.n < 2 ? bake() : false);
    window.lines = []; new MutationObserver(() => { const t = document.getElementById('caption').textContent; if (t && lines[lines.length - 1] !== t) lines.push(t); }).observe(document.getElementById('caption'), { childList: true });
    const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }));
    window.bot = async (op) => {
      const s = G.sim, orig = s.step.bind(s), D = 0.04; let k = 0;
      const tick = async inp => { s.step = dt => orig(dt, inp || {}); G.step(D); delete s.step; if (k++ % 60 === 0) await 0; };
      if (op[0] === 'c') { key('keydown', 'Space'); await tick(); } else if (op[0] === 'o') { key('keyup', 'Space'); for (let i = 0; i < 90 && (s.closed || !s.grounded); i++) await tick(); }
      else if (op[0] === 'w') { for (let t = 0; t < op[1]; t += D) await tick(); }
      else if (op[0] === 'l') { const e = s.eye(), d = [op[1] - e[0], op[2] - e[1], op[3] - e[2]]; s.yaw = Math.atan2(d[0], -d[2]); s.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
      else for (let t = 0; t < (op[3] || 9) && G.sim === s && !s.done; t += D) { const dx = op[1] - s.pos[0], dz = op[2] - s.pos[2], d = Math.hypot(dx, dz); if (d < 0.1) break; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), q = Math.min(1, d / (4.2 * D)); await tick({ f: (n * dx - c * dz) / d * q, r: (c * dx + n * dz) / d * q }); }
      return s.pos.map(v => +v.toFixed(2)).join(' ');
    };
    window.until = async (f, max) => { for (let i = 0; i < max && !f(); i++) { G.step(0.04); if (i % 60 === 0) await 0; } return f(); };
  });
  if (A === 0) { await pg.click('#begin'); } else await pg.evaluate(a => OP.game.chapter(a), A);
  for (let i = A; i <= Math.min(Z, 8); i++) {
    await pg.evaluate(() => until(() => OP.game.state === 'play', 200)); let where;
    for (const op of R[i]) where = await pg.evaluate(o => bot(o), op);
    if (i < 8) await pg.evaluate(() => until(() => OP.game.state === 'card', 60));
    const r = await pg.evaluate(() => ({ st: OP.game.state, lv: OP.game.level.index, after: OP.game.after, saved: JSON.parse(localStorage['object-permanence']).at, lines: lines.splice(0) }));
    const ok = i < 8 ? r.st === 'card' && r.lv === i + 1 && r.saved === i + 1 : r.lv === 9 && r.after; if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'FAIL ') + (i + 1), where, r.st, '| ' + r.lines.join(' / '));
  }
  if (Z >= 9) {
    const r = await pg.evaluate(async () => { dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await until(() => OP.game.state === 'end', 700); return { st: OP.game.state, lines, stats: document.getElementById('stats').textContent }; });
    if (r.st !== 'end') bad++; console.log(r.st === 'end' ? 'ok    ending' : 'FAIL  ending', r.lines.join(' / '), '|', r.stats);
    await pg.setViewportSize({ width: 800, height: 450 }); await pg.click('#again', { timeout: 3000, force: true }); const t = await pg.evaluate(() => OP.game.state); if (t !== 'title') bad++; console.log('back to', t);
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'clean'); process.exit(bad ? 1 : 0);
})();
