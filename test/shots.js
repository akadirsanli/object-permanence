/* Pictures for the README: node test/shots.js */
const { chromium } = require('playwright'), path = require('path'), root = path.resolve(__dirname, '..');
const LIST = [
  ['held', 0, [0, 0, -5], async p => { await p.at([13.5, 0, -5]); await p.key('c'); await p.key('Enter'); await p.at([0, 0, -5]); await p.key('1'); }],
  ['moment', 2, 0, async p => { await p.at([12, 0, -15, -90], 6.35); await p.key('c'); await p.run(0.12); }],
  ['then', 5, 0, async p => { await p.at([0, 0, -5]); await p.key('c'); await p.key('t'); }],
  ['exposure', 4, 0, async p => { await p.section(1, [-12, 0, -45.4], 0.62); await p.key('c'); await p.page.keyboard.down('Enter'); await p.run(1.75); }],
];
(async () => {
  await Promise.all(LIST.map(async ([name, lv, , f]) => {
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] }), page = await b.newPage({ viewport: { width: 1000, height: 562 }, deviceScaleFactor: 2 });
    await page.goto('file://' + root + '/index.html?manual'); await page.waitForTimeout(300);
    const run = t => page.evaluate(t => { for (let i = 0; i < t * 60; i++) LT.game.step(1 / 60); LT.game.draw(); }, t), at = (q, t) => page.evaluate(([q, t]) => { const s = LT.game.sim; s.pos = q.slice(0, 3); s.yaw = (q[3] || 0) * Math.PI / 180; if (t !== undefined) s.st.t = t; LT.game.step(1 / 60); }, [q, t]);
    const p = { page, run, at, key: k => page.keyboard.press(k), section: async (n, q, t) => { await page.evaluate(n => { LT.game.sim.st.section = n; }, n); await at(q, t); } };
    await page.evaluate(i => { LT.game.start(i); for (let k = 0; k < 125; k++) LT.game.step(1 / 60); }, lv); await page.waitForTimeout(1000); await f(p); await run(name === 'held' || name === 'then' ? 0.5 : 0.02); await page.waitForTimeout(350); await page.screenshot({ path: `${root}/docs/${name}.jpg`, type: 'jpeg', quality: 84 }); await b.close();
  }));
})();
