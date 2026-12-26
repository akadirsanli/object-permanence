/* A monkey at the real keyboard and mouse, in the real loop: any page error
   or broken state fails. node test/monkey.js [frames, as 0,1] [seconds] */
'use strict';
const { chromium } = require('playwright'), path = require('path'), url = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?low&manual';
const list = (process.argv[2] || '0,1,2,3,4,5,6,7').split(',').map(Number), secs = +process.argv[3] || 10, bad = [];
(async () => {
  const br = await chromium.launch(), page = await br.newPage({ viewport: { width: 320, height: 200 } }); page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text()); }); page.on('dialog', d => d.accept().catch(() => {}));
  // a damaged save must not matter
  await page.addInitScript(() => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('latent', '{"last":99,"reached":-3,"vol":"loud","sens":null}'); } }); await page.goto(url); if (await page.evaluate(() => LT.game.mode) !== 'title') bad.push('no title with a damaged save');
  let n = 0;
  for (const l of list) {
    // through the page's own listeners, drawing only now and then: many moves, few pixels
    const r = await page.evaluate(async ([l, secs, seed]) => {
      const R = () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; }, G = LT.game, V = document.getElementById('view'), C = ['KeyW', 'KeyW', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'KeyC', 'KeyQ', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'KeyF', 'KeyX', 'KeyZ', 'KeyT', 'KeyN', 'KeyH', 'KeyH', 'KeyR', 'Enter', 'Equal', 'Minus', 'ControlLeft', 'ShiftLeft', 'Escape', 'KeyP', 'ArrowUp', 'Tab'], out = [], down = new Set(), end = performance.now() + secs * 1000; let n = 0, shots = 0, puts = 0; Math.random();
      const key = (c, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code: c, ctrlKey: down.has('ControlLeft'), cancelable: true })), mouse = (t, o) => V.dispatchEvent(new MouseEvent(t, Object.assign({ bubbles: true, cancelable: true }, o)));
      G.start(l); for (let i = 0; i < 130; i++) G.step(1 / 60);
      while (performance.now() < end && out.length < 3) {
        const a = R(), c = C[Math.floor(R() * C.length)], p = G.sim.photos.length; n++;
        try {
          if (a < 0.35) { if (down.has(c)) { down.delete(c); key(c, 1); } else { down.add(c); key(c); } } else if (a < 0.62) { key(c); if (R() < 0.3) G.step(0.05); key(c, 1); } else if (a < 0.72) { G.sim.yaw += (R() - 0.5) * 2; G.sim.pitch = (R() - 0.5); } else if (a < 0.9) { const b = [0, 0, 0, 2, 1][Math.floor(R() * 5)]; mouse('mousedown', { button: b }); for (let i = R() * 30; i > 0; i--) G.step(1 / 60); mouse('mouseup', { button: b }); } else if (a < 0.95) dispatchEvent(new WheelEvent('wheel', { deltaY: R() < 0.5 ? 100 : -100 })); else if (a < 0.955) dispatchEvent(new Event('blur')); else if (a < 0.96) G.setMode(['frames', 'settings', 'pause'][Math.floor(R() * 3)]);
          if (G.sim.photos.length > p) shots++; if (G.sim.placed) { puts++; G.sim.placed = false; }
          if (G.mode !== 'play' && G.mode !== 'end') G.setMode('play'); for (let i = 0; i < 6; i++) G.step(1 / 60); if (n % 60 === 0) { G.draw(); await new Promise(r => setTimeout(r)); }
          const s = G.sim; if (!s.pos.concat(s.vel, s.yaw, s.pitch, s.roll, s.zoom).every(Number.isFinite)) out.push('not a number'); if (G.held >= s.photos.length) out.push('holds a print that is gone'); if (s.level.index !== l || G.mode === 'end') { G.start(l); for (let i = 0; i < 130; i++) G.step(1 / 60); }
        } catch (e) { out.push(e.stack.split('\n').slice(0, 3).join(' ')); }
      }
      for (const c of down) key(c, 1); G.setMode('play'); return { n, out, shots, puts };
    }, [l, secs, 5 + l * 31 + (+process.argv[4] || 0)]); n += r.n; bad.push(...r.out); console.log(`  frame ${29 + l}: ${r.n} moves, ${r.shots} pictures, ${r.puts} put down`);
  }
  // the graphics card goes away: the page must come back by itself
  if (list.includes(0)) { await page.evaluate(() => { window.old = 1; const g = document.getElementById('view').getContext('webgl2'); g.getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForTimeout(7500); const back = await page.evaluate(() => !window.old && LT.game && LT.game.mode === 'title'); console.log('back after a lost graphics context:', back); if (!back) bad.push('did not come back'); }
  await br.close(); console.log(`frames ${list.map(l => l + 29)}: ${n} moves,`, bad.length ? [...new Set(bad)].slice(0, 6) : 'clean'); process.exit(bad.length ? 1 : 0);
})();
