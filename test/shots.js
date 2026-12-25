/* Renders chosen moments with a real browser: node test/shots.js outDir [name...] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2] || 'shots', only = process.argv.slice(3);
const S = {
  title: { title: 1 },
  one: { l: 0, at: [0, 0, 1.6, 0, -0.06] }, oneDark: { l: 0, dark: { pos: [0.6, 0, 3.0, -0.25, -0.15] } },
  oneSame: { l: 0, dark: { pos: [0, 0, 1.6, 0, -0.06] } },
  oneOut: { l: 0, at: [6.5, 0, 6, -0.75, -0.05] },
  two: { l: 1, at: [3.5, 0, 4.6, -0.75, -0.35] }, twoLow: { l: 1, at: [4.5, -5, 4.5, -0.7, -0.35] },
  three: { l: 2, at: [0, 0, 6, 0, -0.1] }, threeHigh: { l: 2, at: [3.5, 4, -19.8, -0.45, -0.55] }, threeDark: { l: 2, dark: { pos: [3.5, 4, -19.8, -0.45, -0.55] }, move: [-3.5, 3, -21.5, 0.5, -0.4] },
  four: { l: 3, at: [-1.5, 0, 6, 0.1, -0.05] }, fourDark: { l: 3, dark: { pos: [0, 0, 5, 0, -0.1] }, move: [2.6, 0, -2.5, -0.3, -0.05] }, fourHigh: { l: 3, at: [4.6, 5.6, -20.6, -0.35, -0.55] },
  five: { l: 4, at: [1.5, 0, 7, -0.1, -0.08] }, fiveB: { l: 4, at: [0, 0, -9.4, 0, -0.35] }, fiveC: { l: 4, at: [0, 0, -29.5, 0, -0.8] },
  six: { l: 5, at: [1.2, 0, 3.4, -0.12, -0.05] }, sixNear: { l: 5, at: [0.5, 0, -2, 0, 0] }, sixDark: { l: 5, dark: { pos: [0.6, 0, 0, -0.05, -0.05] }, move: [-0.9, 0, -3.2, 0.5, 0] },
  seven: { l: 6, at: [-3, 0, 9, 0.3, -0.05] }, sevenIn: { l: 6, at: [4, 0, 6.5, -0.32, -0.1] }, sevenDark: { l: 6, dark: { pos: [4, 0, 6.5, -0.32, -0.1] }, move: [-1.5, 0, 4, 0.2, -0.2] },
  eight: { l: 7, at: [0, 0, 6, 0, -0.1] }, eightDark: { l: 7, dark: { pos: [0, 0, 3.2, 0, -0.15] }, age: 3.6, move: [0, 0, -4, 0, -0.25] },
  nine: { l: 8, at: [0, 0, 2, 0, 0] }, nineDark: { l: 8, finale: 1 }, end: { l: 9, at: [0, 0, 0.4, 0, -0.17] }, endOpen: { l: 9, at: [0, 0, -0.4, 0, -0.17], hide: 0 },
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: +(process.env.W || 1120), height: +(process.env.H || 630) } });
  pg.on('console', m => m.type() === 'error' && console.log('console:', m.text())); pg.on('pageerror', e => console.log('pageerror:', e.message));
  await pg.goto('file://' + root + '/index.html?manual&fixed' + (process.env.FULL ? '' : '&low')); await pg.waitForFunction(() => OP.game.chapter, null, { timeout: 60000 }); if (process.env.FULL) await pg.evaluate(n => { OP.gfx.opt.samples = n; }, +process.env.FULL);
  for (const [name, s] of Object.entries(S)) {
    if (only.length && !only.includes(name)) continue;
    const t = Date.now();
    await pg.evaluate(async s => {
      const G = OP.game, run = (n, dt) => { for (let i = 0; i < n; i++) G.step(dt || 0.05); };
      if (s.title) { run(20); return; }
      G.chapter(s.l); const n = OP.gfx.opt.samples; for (let i = 0; i < n; i++) { OP.gfx.bakeStep(); if (i % 4 === 0) OP.gfx.gl.finish(); }
      G.cardT = 9; G.step(0.01); const put = p => { const q = G.sim; q.pos = p.slice(0, 3); q.yaw = p[3]; q.pitch = p[4]; q.grounded = true; q.vy = 0; G.camY = p[1]; };
      if (s.at) put(s.at); if (s.hide !== undefined) { OP.gfx.lv.L.props.find(p => p.type === 'child').hide = s.hide; }
      if (s.dark) { put(s.dark.pos); G.sim.updateMovers(0); G.sim.close(); run(1, 0.01); G.sim.events.length = 0; run(16); if (s.age) G.sim.t = G.sim.snap.t + s.age; if (s.move) { put(s.move); G.sim.step = () => {}; } }
      if (s.finale) { put([0, 0, 1.5, 0, -0.25]); G.sim.close(); for (let i = 0; i < 160; i++) { G.sim.step(0.05, { f: 1, r: 0 }); } G.sim.events.length = 0; G.lidTo = 2; for (let i = 0; i < 12; i++) G.steps.push([i % 2 ? 0.13 : -0.13, 0, G.sim.pos[2] - 3.2 + 0.72 * (12 - i) - 2.2, (12 - i) * 0.4]); G.sim.step = () => {}; run(4, 0.02); return; }
      run(9);
    }, s);
    await pg.screenshot({ path: path.join(out, name + '.png') }); console.log(name, Date.now() - t, 'ms');
  }
  await b.close();
})();
