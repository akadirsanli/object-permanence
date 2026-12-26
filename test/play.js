/* Plays the real page in a browser: real camera, real prints, menus, touch.
   node test/play.js [part] [folder for screenshots] */
'use strict';
const { chromium } = require('playwright'), path = require('path'), url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const part = process.argv[2] || 'all', dir = process.argv[3], bad = []; let page;
const check = (n, ok) => { console.log((ok ? 'ok    ' : 'FAIL  ') + n); if (!ok) bad.push(n); };
const snap = async n => { if (dir) await page.screenshot({ path: `${dir}/${n}.png` }); };
const run = t => page.evaluate(t => { for (let i = 0; i < t * 60; i++) LT.game.step(1 / 60); LT.game.draw(); }, t);
const at = (p, t) => page.evaluate(([p, t]) => { const s = LT.game.sim; s.pos = p.slice(0, 3); s.yaw = (p[3] || 0) * Math.PI / 180; s.pitch = (p[4] || 0) * Math.PI / 180; s.vel = [0, 0, 0]; if (t !== undefined) s.st.t = t; for (let i = 0; i < 20; i++) LT.game.step(1 / 60); if (t !== undefined) s.st.t = t; LT.game.draw(); }, [p, t]);
const go = i => page.evaluate(i => { LT.game.start(i); for (let k = 0; k < 130; k++) LT.game.step(1 / 60); }, i);
const get = f => page.evaluate(f);
const key = k => page.keyboard.press(k);
const walk = (z, x) => page.evaluate(([z, x]) => { const s = LT.game.sim, i = s.st.section; for (let n = 0; n < 900; n++) { const dx = (x || 0) - s.pos[0], dz = z - s.pos[2], d = Math.hypot(dx, dz); if (d < 0.2 || s.done || s.st.section > i) break; s.yaw = Math.atan2(dx, -dz); s.pitch = 0; const p = s.pos.slice(); s.step(1 / 60, { f: 1, jump: s.stuckN > 4 }); s.stuckN = Math.hypot(s.pos[0] - p[0], s.pos[2] - p[2]) < 0.01 ? (s.stuckN || 0) + 1 : 0; } LT.game.step(1 / 60); return s.pos; }, [z, x]);

const parts = {
  async a() {
    await snap('title'); await page.click('#mGo'); await run(2.2); check('the game starts', await get(() => LT.game.mode === 'play' && LT.game.sim.level.index === 0));
    await run(1.5); await page.keyboard.down('w'); await run(0.6); await page.keyboard.up('w'); check('walking', await get(() => LT.game.sim.pos[2] < -2)); await key('Space'); await run(0.2); check('jumping', await get(() => LT.game.sim.pos[1] > 0.4)); await run(1);
    await at([13.5, 0, -5]); await key('c'); await run(0.5); await snap('finder'); check('finder', await page.isVisible('#frame')); await key('Enter'); check('the print has a picture on it', await get(() => { const d = document.querySelector('#tray canvas').getContext('2d').getImageData(0, 0, 148, 148).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 60) n++; return n > 200; })); check('one print', await get(() => LT.game.sim.photos.length === 1) && await page.locator('#tray button').count() === 1);
    await at([0, 0, -5]); await key('1'); await run(0.4); await snap('held'); await key('Enter'); await run(0.6); await snap('placed'); const p = await walk(-22); check('across the bridge', Math.abs(p[2] + 22) < 0.5 && Math.abs(p[1]) < 0.2);
    await key('z'); check('undo', await get(() => LT.game.sim.photos.length === 1 && Math.abs(LT.game.sim.pos[2] + 5) < 0.1)); await key('1'); await key('Enter'); await walk(-33); check('scanner', await get(() => LT.game.sim.st.section === 1));
    await page.keyboard.down('Control'); await page.keyboard.down('w'); await run(0.4); check('Ctrl and W crouch and walk', await get(() => LT.game.sim.low && LT.game.sim.pos[2] < -31.5)); await run(2.6); await snap('crawl'); await page.keyboard.up('w'); await page.keyboard.up('Control'); await run(0.4); check('through the low door, and up again', await get(() => !LT.game.sim.low && LT.game.sim.pos[2] < -35));
    await at([4.2, 0, -35.2]); await key('c'); for (let i = 0; i < 8; i++) await key('='); await run(0.6); await snap('zoomed'); check('zoom', await get(() => LT.game.sim.zoom === 3)); await page.keyboard.down('q'); await run(0.6); await page.keyboard.up('q'); check('the camera turns', await get(() => LT.game.sim.roll > 0.4)); await run(0.2); await snap('rolled'); await get(() => LT.game.turn(-LT.game.sim.roll * 180 / Math.PI)); await key('Enter');
    await at([-3, 0, -38.4]); await key('1'); await run(0.4); await snap('bigger-held'); await key('q'); check('a print turns', await get(() => /rotate\(-15deg\)/.test(document.getElementById('heldC').style.transform))); await key('e'); await key('Enter'); await run(0.8); await snap('bigger'); await walk(-48, -3); await walk(-58); await run(1.2); check('next frame', await get(() => LT.game.sim.level.index === 1)); await run(2.2);
    await page.evaluate(() => LT.game.setMode('pause')); await page.waitForTimeout(100); await snap('pause'); await page.click('#pFrames'); await snap('frames'); check('two frames open', await page.locator('#strip button:enabled').count() === 2); await page.click('#fBack'); await page.click('#pSet'); await snap('settings'); await key('Escape'); await key('Escape'); check('back in', await get(() => LT.game.mode === 'play'));
  },
  async b() {
    await go(1); await at([6, 0, -6.8, 90]); await key('c'); await run(0.4); await snap('blade'); await key('Enter'); await at([-12, 0, -14.4, 90]); await key('1'); await get(() => LT.game.turn(-90)); await run(0.4); await snap('turned'); await key('Enter'); await run(0.6); await snap('blade-bridge');
    await go(2); await at([12, 0, -15, -90], 6.5); await key('c'); await run(0.2); await snap('tram'); await key('Enter'); await at([0, 0, -2.6]); await key('1'); await key('Enter'); await run(0.8); await snap('tram-bridge');
    await go(3); await at([0, 0, -5]); await key('c'); await key('Enter'); await at([0, -12, -14.6, 180]); await key('c'); await key('Enter'); await run(0.3); check('two prints', await get(() => LT.game.sim.photos.length === 2)); await key('1'); await run(0.3); await snap('stepin'); await key('f'); await run(0.3); check('stepped back up', await get(() => LT.game.sim.pos[1] > -0.1 && LT.game.sim.photos.length === 2));
    await go(4); await at([13.5, 0, -5], 2.7); await key('c'); await page.keyboard.down('Enter'); await run(0.9); await snap('bulb'); await run(0.25); await page.keyboard.up('Enter'); await run(0.3); check('long exposure', await get(() => LT.game.sim.long && LT.game.sim.photos[0].solids.length > 2)); await at([0, 0, -5]); await key('1'); await key('Enter'); await run(0.8); await snap('bulb-bridge');
  },
  async c() {
    await go(5); await at([0, 0, -5]); await key('c'); await key('t'); await run(0.5); await snap('lens'); await key('Enter'); check('a print of 1989', await get(() => LT.game.sim.photos[0].era === 'then')); await key('1'); await key('Enter'); await run(0.8); await snap('then-bridge'); await walk(-23); await walk(-34); await at([0, 0, -40]); await key('c'); await key('Enter'); await key('1'); await key('f'); await run(1); await snap('in-1989'); check('in 1989', await get(() => LT.game.sim.st.era === 'then'));
    await go(5); await page.evaluate(() => { LT.game.sim.st.section = 2; }); await at([0, 0, -70]); await key('c'); await key('t'); await run(0.3); await snap('wet-wall'); await key('Enter'); await key('1'); await key('f'); await run(1.2); await at([0, 0, -70, 0, 80]); await key('c'); await key('Enter'); await at([0, 0, -70]); await key('2'); await key('Enter'); await run(0.4); await key('c'); await key('t'); await key('Enter'); await key('2'); await key('f'); await run(1.2); await snap('hole-now'); check('a hole made in 1989', await get(() => LT.game.sim.st.era === 'now' && LT.game.sim.hard('now').length > 1));
    await go(6); await at([14, 0, -5]); await key('c'); await key('n'); for (let i = 0; i < 4; i++) await key('='); await run(0.5); await snap('negative'); await key('Enter'); await at([0, 0, -5]); await key('1'); await run(0.4); await snap('negative-held'); await key('Enter'); await run(0.8); await snap('tunnel'); check('tunnel', await get(() => { const s = LT.game.sim; for (let i = 0; i < 700 && s.pos[2] > -26; i++) s.step(1 / 60, { f: 1, low: true }); return s.pos[2] < -25.9; }));
    await go(7); await run(2); await snap('dawn'); await at([0, 2.2, -54.6]); await run(0.1); await key('f'); check('timer', await get(() => LT.game.timer > 9)); await at([4, 2.2, -50]); await run(10); check('nobody in it', await get(() => LT.game.mode === 'play')); await at([0, 2.2, -54.6]); await key('f'); await at([0, 2.2, -64]); await run(10.2); check('ending', await get(() => LT.game.mode === 'end'));
    await run(30); await page.addStyleTag({ content: '#paper canvas,#paper{transition:none!important}' }); await page.waitForTimeout(700); await snap('end'); check('the last picture is there', await get(() => document.getElementById('endC').getContext('2d').getImageData(512, 512, 1, 1).data[3] > 0)); await run(12); await page.waitForTimeout(1800); await snap('endcard'); await page.click('#eGo'); check('back to the title', await get(() => LT.game.mode === 'title'));
  },
};
(async () => {
  const list = part === 'all' ? ['a', 'b', 'c'] : [part];
  for (const p of list) {
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] }); page = await b.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => bad.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels|AudioContext|fallback|swiftshader/i.test(m.text()))) bad.push(m.text().slice(0, 300)); });
    await page.goto(url + '?manual' + (dir ? '' : '&low')); await page.waitForTimeout(300); await parts[p](); await b.close();
  }
  console.log(bad.length ? bad : 'clean'); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
