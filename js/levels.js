/*
 * levels.js - eight frames of one roll of film. Metres, y up, start looking
 * towards -z. Every section is its own puzzle; a scanner between sections
 * fogs whatever film is in your pocket.
 */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {}), C = LT.CSG;
  const lin = v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const rgb = LT.rgb = c => { if (Array.isArray(c)) return c; const n = parseInt(c.slice(1), 16); return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; };
  // materials: 0 wet black structure, 1 painted, 2 glowing
  const DEEP = -60;
  LT.STONE = rgb('#525a6c');

  function level(z0) {
    const L = { black: [], lit: { now: [], then: [] }, lights: { now: [], then: [] }, movers: [], signs: [], script: [], sections: [{ at: () => false, hint: '' }], killY: -26, z: z0 || 0 };
    L.oz = 0; L.from = z => { const w = z + L.oz; return s => s.pos[2] < w; };
    L.b = (x0, y0, z0, x1, y1, z1, o) => { const s = C.box(x0, y0, z0 + L.oz, x1, y1, z1 + L.oz, { mat: 0, col: LT.STONE }); Object.assign(s, o); L.black.push(s); return s; };
    L.pad = (x0, x1, z0, z1, y) => L.b(x0, DEEP, z0, x1, y || 0, z1);
    L.lit_ = (era, x0, y0, z0, x1, y1, z1, col, mat) => { const s = C.box(x0, y0, z0 + L.oz, x1, y1, z1 + L.oz, { mat: mat === undefined ? 1 : mat, col: rgb(col), env: era === 'then' ? 1 : 0, sec: L.sections.length - 1 }); if (era === 'both') { L.lit.now.push(s); L.lit.then.push(Object.assign({}, s, { env: 1 })); } else L.lit[era].push(s); return s; };
    L.p = (x0, y0, z0, x1, y1, z1, col, mat) => L.lit_('now', x0, y0, z0, x1, y1, z1, col, mat);
    L.light = (x, y, z, col, power, o) => { const l = Object.assign({ p: [x, y, z + L.oz], c: rgb(col).map(v => v * power) }, o); (o && o.era ? [o.era] : ['now', 'then']).forEach(e => L.lights[e].push(l)); };
    L.move = (solids, keys, period, o) => { const m = Object.assign({ solids: solids.map(s => C.shift(s, [0, 0, L.oz])), keys, period, sec: L.sections.length - 1 }, o); L.movers.push(m); return m; };
    L.sign = (text, x, y, z, nor, size, col, o) => L.signs.push(Object.assign({ text, pos: [x, y, z + L.oz], nor, size, col: rgb(col), power: 2.4 }, o));
    L.say = (when, ...lines) => L.script.push({ when, lines });
    L.stairs = (add, x0, x1, z0, n, run, rise, y0) => { for (let i = 0; i < n; i++) add(x0, y0 || 0, z0 - run * i, x1, (y0 || 0) + rise * (i + 1), z0 - run * (i + 1)); };
    /* A wall with a doorway. Passing it fogs the film and shuts the way back. */
    L.scanner = (z, y, hint, o) => {
      o = o || {}; const x = o.x || 0, i = L.sections.length, h = y + 3.1, W = o.w || 30, A = '#38e8ff';
      L.b(x - W, DEEP, z - 0.8, x - 1.4, y + 13, z); L.b(x + 1.4, DEEP, z - 0.8, x + W, y + 13, z); L.b(x - 1.4, h, z - 0.8, x + 1.4, y + 13, z); L.b(x - 1.4, DEEP, z - 0.8, x + 1.4, y, z);
      L.b(x - 1.4, y, z - 0.75, x + 1.4, h, z - 0.55, { seal: i - 1 }); L.b(x - 1.4, y, z - 0.75, x + 1.4, h, z - 0.55, { era: 'then' });
      for (const s of [-1, 1]) L.b(x + s * 1.32, y, z - 0.5, x + s * 1.4, h, z - 0.3, { mat: 2, col: rgb(A), thin: 1 });
      L.b(x - 1.4, h - 0.08, z - 0.5, x + 1.4, h, z - 0.3, { mat: 2, col: rgb(A), thin: 1 });
      L.light(x, y + 2.4, z + 0.8, A, 5); L.light(x, y + 2.4, z - 1.8, A, 4);
      L.sign('FILM IS NOT SAFE HERE', x, h + 0.42, z + 0.02, [0, 0, 1], 0.26, A, { power: 1.6 });
      const w = z + L.oz; L.sections.push({ at: p => p[2] < w - 1.25 && p[1] > y - 1 && Math.abs(p[0] - x) < 3, hint });
    };
    L.gate = (x, y, z) => { L.gateAt = L.exit = [x, y, z + L.oz]; L.light(x, y + 1.6, z + 1.4, '#fff2df', 9); };
    return L;
  }
  /* neon tubes along an edge, part of the structure */
  const tube = (L, x0, y0, z0, x1, y1, z1, col, o) => L.b(x0, y0, z0, x1, y1, z1, Object.assign({ mat: 2, col: rgb(col), thin: 1 }, o));
  const LEVELS = [];

  /* =============================================================== 29 */
  LEVELS.push({ frame: 29, name: 'Still Life', build() {
    const L = level(); L.look = { top: '#2b4a8c', hor: '#f08aa8', glow: '#ff5a94', key: '#ffc0a8', keyPower: 1.5, dir: [0.5, 0.55, 0.45], rain: 1, fog: 0.007, amb: 1.0, exp: 1.28 };
    L.start = [0, 0, -1.4, 0, 0]; const R = '#ff3b30', Y = '#ffc400', M = '#ff2e88', A = '#38e8ff';
    L.pad(-6, 18, -10, 0); L.b(-6, 0, -0.4, 18, 5, 0); L.b(-6.4, DEEP, -10, -6, 2.4, 0);
    L.pad(12, 16, -24, -20.4); L.pad(-6, 6, -30, -20);
    L.p(12.4, -0.28, -20.38, 14.6, 0, -10.02, R); for (const x of [12.45, 14.5]) L.p(x, 0, -20.38, x + 0.05, 0.06, -10.02, '#ffffff', 2);
    L.light(13.5, 3.4, -13, '#ff8a70', 9); L.b(13.3, 6.2, -24, 13.7, 6.6, -20, { mat: 0 });
    L.sign('NO WAY ACROSS', 14, 3.2, -23.9, [0, 0, 1], 0.42, M); L.b(12, 0, -24.4, 16, 5.2, -24);
    tube(L, -6, -0.12, -10.02, 18, -0.04, -9.98, M); tube(L, -6, -0.12, -20.02, 6, -0.04, -19.98, A);
    L.light(-3, 3.5, -8, M, 8); L.light(4, 3, -22, A, 7); L.light(5, 4, -2, '#ffd0a0', 5);
    L.sections[0].hint = ['There is a bridge out there. It is only in the wrong place.', 'Stand behind the footbridge on the right, raise the camera and take its picture. Then come back to this gap, hold the picture up and put it down.'];
    L.scanner(-30, 0, ['Those stairs are the right shape and the wrong size. A close-up is bigger than the thing.', 'Crouch to get in. Stand about three metres in front of the model, look at it level, zoom in to about 3x with the wheel and take its picture. Then stand back from the ledge, look straight ahead and put the picture down.']);
    L.pad(-9, 7, -46, -30.8); L.b(-9.5, DEEP, -46, -9, 5, -30.8); L.b(7, DEEP, -60, 7.6, 10, -30.8);
    L.b(-9, 0, -34.6, -1.1, 3.4, -33.8); L.b(1.1, 0, -34.6, 7, 3.4, -33.8); L.b(-1.1, 1.3, -34.6, 1.1, 3.4, -33.8); tube(L, -1.1, 1.3, -33.8, 1.1, 1.36, -33.74, A); L.sign('MIND YOUR HEAD', 0, 2.1, -33.78, [0, 0, 1], 0.34, A);
    L.b(3.1, 0, -42.7, 5.3, 1.06, -38.3); tube(L, 3.1, 1.0, -38.3, 5.3, 1.05, -38.26, Y);
    for (let i = 0; i < 8; i++) L.p(3.84, 1.06, -38.5 - i * 0.5, 4.56, 1.06 + 0.156 * (i + 1), -39 - i * 0.5, i % 2 ? '#ffd23a' : Y);
    L.sign('MODEL, 1:3', 4.2, 0.62, -38.24, [0, 0, 1], 0.26, Y); L.light(4.2, 4.2, -39, '#ffe08a', 9);
    L.pad(-9, 7, -60, -46, 4.2); tube(L, -9, 4.1, -45.99, 7, 4.18, -45.94, M); L.light(-4, 2.6, -42, M, 8); L.light(-3, 7, -53, A, 9); L.light(0, 2.6, -32.4, '#ffd0a0', 5);
    L.sign('REAL IS A PREMIUM FEATURE', 6.98, 5.6, -38, [-1, 0, 0], 0.66, A); L.sign('EVERY IMAGE IS AN OPINION', 0, 7.4, -29.98, [0, 0, 1], 0.8, '#ff9a3c');
    L.b(-9, 4.2, -60.6, 7, 12, -60); L.gate(0, 4.2, -57.5);
    L.say(() => true, 'Developer, this is the darkroom. You’re inside the roll.', 'Thirty-six frames. The first twenty-eight are fogged. You’re standing in twenty-nine.', 'Everything out there is a photograph. So you can photograph it.');
    L.say(s => s.photos.length, 'Good. That isn’t a picture of a thing. That’s the thing.');
    L.say(s => s.placed, 'Film doesn’t copy the world. It cuts a piece out and remembers where you stood.');
    L.say(L.from(-31.3), 'Scanner. Anything in your pocket is fogged now. Work with what’s here.');
    L.say(L.from(-35), 'An architect’s model. Lovely work. Useless, at that size.');
    L.say(s => s.pos[1] > 3.5, 'She used to say a camera is a door with a delay on it.', 'Ines Vale. It’s her roll. Nobody has seen her since she shot it.');
    return L; } });

  /* =============================================================== 30 */
  LEVELS.push({ frame: 30, name: 'Quarter Turn', build() {
    const L = level(); L.look = { top: '#7a5a52', hor: '#ffb45e', glow: '#ff9a3c', key: '#ffdca0', keyPower: 2.4, dir: [-0.55, 0.6, 0.4], rain: 0, fog: 0.009, dust: 1, amb: 1.0, exp: 1.14 };
    L.can = {}; L.start = [0, 0, -1.4, 0, 0]; const T = '#12c4b0', W = '#fff0d8', O = '#ff7a1a', A = '#ffd9a0';
    L.pad(-14, 8, -10, 0); L.pad(-14, -10, -15.4, -10); L.b(-14, 0, -0.4, 8, 5, 0); L.b(-14.5, DEEP, -15.4, -14, 1, 0); L.pad(-8, 8, -29, -19);
    L.p(17, -9, -5.2, 19.2, 12, -4.8, T); for (const y of [-4, 0, 4, 8]) L.p(16.98, y, -5.22, 19.22, y + 0.14, -4.78, W, 2); L.light(15, 3, -2.4, '#7fffe8', 12); L.light(15, 7, -8, '#7fffe8', 7);
    tube(L, -10, -0.12, -10.02, 8, -0.04, -9.98, O); tube(L, -8, -0.12, -19.02, 8, -0.04, -18.98, O);
    L.light(-4, 3.4, -7, O, 9); L.light(-12, 2.6, -13, A, 5); L.light(4, 3.4, -21, A, 8);
    L.sections[0].hint = ['A wall is a floor that somebody hung wrong.', 'Photograph the tall blade on the right from its thin side. Go out on the short pier at the left, look along the gap, turn the picture a quarter turn and lower it until the blade lies level with the floor.'];
    L.scanner(-29, 0, ['Those stairs were built on their side. Tilt your head.', 'Photograph the stairs from the left, then turn the picture a quarter turn, so they stand up against the high wall.']);
    L.pad(-24, 8, -41, -29.8); L.pad(-24, 8, -54, -41, 4); L.b(8, DEEP, -54, 8.6, 10, -29.8); L.b(-24.6, DEEP, -54, -24, 10, -29.8);
    // cut a shaft in the upper floor for the sideways stairs
    L.black.splice(L.black.findIndex(b => b.max[1] === 4 && b.min[0] === -24), 1); L.pad(-12, 8, -54, -41, 4);
    { const cx = -17.6, cy = 2; for (let i = 0; i < 10; i++) { const a = i * 0.5 - 2.5, h = (i + 1) * 0.4; L.p(cx - (h - 2), cy + a, -50, cx + 2, cy + a + 0.5, -48, i % 2 ? T : '#0fb0a0'); } }
    L.light(-17, 5, -45, '#7fffe8', 11); tube(L, -24, -0.12, -41.02, -12, -0.04, -40.98, O); tube(L, -12, 3.9, -40.99, 8, 3.98, -40.94, O);
    L.light(0, 2.4, -36, O, 8); L.light(-14, 2.6, -33, A, 6); L.light(0, 7, -48, A, 8);
    L.sign('GRAVITY IS A HABIT', -4, 6.3, -29.82, [0, 0, -1], 0.7, O); L.sign('THIS WAY UP', 0, 2.2, -40.98, [0, 0, 1], 0.5, W);
    L.scanner(-54, 4, ['Everything in a picture gets put down. Even when there is nothing in it.', 'Take a picture of the empty sky. Then put that nothing where the wall is.'], { w: 34 });
    L.b(-3.2, DEEP, -72, 3.2, 4, -54.8); L.b(-3.8, DEEP, -72, -3.2, 5.1, -54.8); L.b(3.2, DEEP, -72, 3.8, 5.1, -54.8);
    L.b(-3.8, 11, -72, 3.8, 11.6, -63); L.b(-3.8, 5.1, -72, -3.2, 11, -63); L.b(3.2, 5.1, -72, 3.8, 11, -63);
    L.p(-3.2, 4, -65.2, 3.2, 11, -64, '#e0341f'); for (let y = 4.6; y < 11; y += 1.1) L.p(-3.2, y, -63.99, 3.2, y + 0.08, -63.96, '#ffd0a0', 2);
    L.light(0, 7, -61, '#ff9a70', 10); L.light(0, 8.5, -69, A, 6); 
    L.scanner(-72, 4, ['Putting nothing down takes away everything behind it as well. Crouch and look under the wall.', 'There is a bridge behind the wall, on the right. Take a picture of the sky, walk up close to the wall, turn well to the left so the picture misses the bridge, and put it down there.'], { w: 34 });
    L.b(-4, DEEP, -83, 4, 4, -72.8); L.b(-4.6, DEEP, -83, -4, 11, -72.8); L.b(4, DEEP, -83, 4.6, 11, -72.8); L.b(-4.6, 11, -83, 4.6, 11.6, -77.5);
    L.p(-4, 4.35, -81, 4, 11, -80, '#0fa394'); for (let y = 5; y < 11; y += 1.2) L.p(-4, y, -79.99, 4, y + 0.08, -79.96, '#c8fff6', 2);
    L.p(1.5, 3.72, -94.2, 3.7, 4, -82.8, '#ff8a1a'); for (const x of [1.5, 3.62]) L.p(x, 4, -94.2, x + 0.08, 4.07, -82.8, W, 2); L.pad(-4, 5, -103, -94, 4); L.b(-4, 4, -103.6, 5, 11, -103); L.gate(0, 4, -100);
    L.light(-2, 7.5, -76, '#7fffe8', 9); L.light(2.6, 7, -88, O, 10); L.light(0, 7, -97, A, 8); L.sign('CAREFUL WHAT YOU LEAVE OUT', 0, 9.2, -72.82, [0, 0, -1], 0.5, O);
    L.say(() => true, 'Thirty. Try to remember a print has no top until you give it one.', 'Turn it in your hand.');
    L.say(L.from(-30.8), 'She built things sideways on purpose. She said it kept people honest.');
    L.say(L.from(-55.8), 'There’s no way round that. And nothing here to photograph.', 'Nothing. Hm.');
    L.say(L.from(-65.4), 'You photographed nothing, and it worked. I’ll have to write that down.');
    L.say(L.from(-73.8), 'Same trick, I’d think. But mind what else is in the shot.');
    return L; } });

  /* =============================================================== 31 */
  LEVELS.push({ frame: 31, name: 'The Decisive Moment', build() {
    const L = level(); L.look = { top: '#2f7f86', hor: '#c8e88a', glow: '#c8ff3d', key: '#e8ffd0', keyPower: 1.6, dir: [0.35, 0.65, 0.6], rain: 0.7, fog: 0.007, amb: 0.9, exp: 1.19 };
    L.can = {}; L.start = [0, 0, -1.4, 0, 0]; const Y = '#d8ff2e', B = '#2f7bff', W = '#f4fff0', M = '#ff2e88';
    L.pad(-8, 14, -10, 0); L.b(-8, 0, -0.4, 14, 5, 0); L.b(10, -0.25, -16.6, 14, 0, -10); L.pad(-8, 4, -38, -28); L.b(14, DEEP, -10, 14.5, 1, 0);
    const car = []; const cc = (x0, y0, z0, x1, y1, z1, c, m) => car.push(C.box(x0, y0, z0, x1, y1, z1, { mat: m || 1, col: rgb(c), env: 0 }));
    cc(-5.5, -3.2, -1.2, 5.5, -0.4, 1.2, B); cc(-5.2, -1.7, -1.24, 5.2, -0.9, 1.24, '#ffe9a8', 2); cc(-5.5, -2.5, -1.23, 5.5, -2.35, 1.23, Y, 2);
    L.move(car, [[0, 72, 0, -15], [1, 72, 0, -15], [13, -72, 0, -15], [13.001, 72, 0, -15]], 13, { sound: 'tram' });
    L.b(-60, -3.9, -15.9, 60, -3.4, -15.5); L.b(-60, -3.9, -14.5, 60, -3.4, -14.1); for (const x of [-20, 22]) L.b(x - 0.4, DEEP, -15.6, x + 0.4, -3.9, -14.4);
    for (const s of [-1, 1]) { const a = s < 0 ? -44 : 30; L.b(a, DEEP, -13.4, a + 14, 16, -4); L.b(a, DEEP, -27, a + 14, 16, -16.6); L.b(a, 0.6, -16.6, a + 14, 16, -13.4); }
    tube(L, -8, -0.12, -10.02, 10, -0.04, -9.98, Y); tube(L, -8, -0.12, -28.02, 4, -0.04, -27.98, Y);
    L.light(-3, 3.4, -7, Y, 6); L.light(12, 3, -13, M, 7); L.light(0, 3.4, -31, '#7dffd0', 9); L.light(6, 1.5, -15, W, 5);
    L.sections[0].hint = ['The gap is longer than the tram. But you can stand on a picture, and there is more than one tram in a day.', 'Stand over the rails on the right and look along the track. Photograph the tram just after it passes under you, twice. Put one picture over the gap, walk out to its end, and put the other one down from there.'];
    L.oz = -8; L.scanner(-30, 0, ['They line up. Not for long.', 'Every eight seconds the four pistons make stairs for a moment. Stand back, photograph that moment, then put them against the high wall.'], { w: 30 });
    L.pad(-20, 6, -43, -30.8); L.pad(-8, 6, -58, -43, 4.4); L.b(6, DEEP, -58, 6.6, 10, -30.8); L.b(-20.5, DEEP, -43, -20, 1, -30.8);
    const H = [[[0, 3.6], [1.6, 0.3], [3, 3.2], [4.4, 0.4], [6, 1.1], [6.45, 1.1], [7.2, 4.4], [8, 3.6]], [[0, 0.4], [1.2, 4.2], [2.6, 0.6], [4, 4.6], [6, 2.2], [6.45, 2.2], [7.3, 0.2], [8, 0.4]], [[0, 4.6], [1.4, 1], [2.8, 4.4], [4.6, 0.5], [6, 3.3], [6.45, 3.3], [7.1, 0.8], [8, 4.6]], [[0, 0.8], [1.8, 3.4], [3.3, 0.2], [4.7, 2.2], [6, 4.4], [6.45, 4.4], [7.2, 1.6], [8, 0.8]]];
    H.forEach((k, i) => { const z = -48 - i * 1.3, c = i % 2 ? '#e24a8a' : M; L.move([C.box(-15.2, -7, z - 1.3, -12.8, 0, z, { mat: 1, col: rgb(c), env: 0 }), C.box(-15.24, -0.12, z - 1.29, -12.76, -0.02, z - 0.01, { mat: 2, col: rgb(W), env: 0 })], k.map(([t, y]) => [t, 0, y, 0]), 8, { sound: i ? null : 'piston' }); });
    L.light(-14, 6.4, -46.4, '#ff9ac4', 12); tube(L, -20, -0.12, -43.02, -8, -0.04, -42.98, M); tube(L, -8, 4.3, -42.99, 6, 4.38, -42.94, Y);
    L.light(-1, 2.6, -39, Y, 6); L.light(-14, 3, -36, M, 6); L.light(0, 7.4, -50, '#7dffd0', 8);
    L.sign('BLINK AND IT DIDN’T HAPPEN', 0, 7.6, -29.98, [0, 0, 1], 0.74, Y); L.sign('WAIT FOR IT', -1, 2.6, -42.98, [0, 0, 1], 0.6, W);
    L.b(-8, 4.4, -58.6, 6, 12, -58); L.gate(-1, 4.4, -55.4);
    L.say(() => true, 'Thirty-one. Things move in this one. She shot it at a five-hundredth of a second.', 'A moving thing has no place. It has a lot of places, one after another.');
    L.say(s => s.placed, 'And now it has one.', 'It’s shorter than I remember.');
    L.say(L.from(-31.8), 'There’s a word for what you’re waiting for. She called it the only honest second.');
    L.say(L.from(-44), 'Odd. The log has the tank sealed since Tuesday.', 'Don’t mind me. Carry on.');
    return L; } });

  /* =============================================================== 32 */
  LEVELS.push({ frame: 32, name: 'Round Trip', build() {
    const L = level(); L.look = { top: '#6a2f52', hor: '#ff7a5a', glow: '#ff3a4c', key: '#ffb08a', keyPower: 1.7, dir: [0.35, 0.6, 0.55], rain: 0.7, fog: 0.008, amb: 1.0, exp: 1.23 };
    L.can = { enter: true }; L.start = [0, 0, 1.2, 0, 0]; const R = '#ff2a3c', W = '#ffe9e0', C1 = '#2ee6d6', O = '#ff9a3c'; L.killY = -40;
    // a floor with a cave under it
    L.b(-7, -0.6, -10, 7, 0, 3); L.b(-7, 0, 2.6, 7, 5, 3); L.b(-8, -13, 3, 8, 0, 3.5); L.b(-8, DEEP, -19, 8, -12, 3.5); for (const x of [-8, 7]) L.b(x, -13, -19, x + 1, 1, 3);
    L.pad(-7, 7, -30, -19); L.p(-1.1, -12, -9, 1.1, -11.74, 1.6, C1); L.p(-1.12, -11.95, -9.02, 1.12, -11.85, 1.62, W, 2); L.light(0, -8.6, -4, '#8ffff0', 9); L.light(0, -7, -15, R, 7);
    tube(L, -7, -0.12, -10.02, 7, -0.04, -9.98, R); tube(L, -7, -0.12, -19.02, 7, -0.04, -18.98, R);
    L.light(-3, 3.4, -5, R, 8); L.light(4, 3, -22, W, 7); L.light(4, 3.5, 0, O, 5);
    L.sign('ONE WAY', 0, -10, -18.98, [0, 0, 1], 0.8, R); L.sign('RETURN TICKETS SOLD ABOVE', 0, 7, -29.98, [0, 0, 1], 0.6, O);
    L.sections[0].hint = ['You can bring things back from where you have been.', 'Before you drop down, take a picture up here, of anything. Down below, photograph the plank under the floor you came from. Then hold up the first picture and step into it. The plank comes back with you.'];
    L.scanner(-30, 0, ['The bridge is late and the door is early. Only you can be both.', 'Take a picture as soon as you arrive. Wait for the crane to bring the bridge and photograph it. Then step into your first picture, before the shutter falls, and use a bridge that hasn’t arrived yet.']);
    L.pad(-8, 20, -44, -30.8); L.b(20, DEEP, -44, 20.5, 1.1, -30.8); L.b(-8.5, DEEP, -44, -8, 5, -30.8); L.pad(-8, 6, -60, -53.4);
    L.move([C.box(14.9, -0.28, -54.4, 17.1, 0, -44.1, { mat: 1, col: rgb(O), env: 0 }), ...[14.92, 17].map(x => C.box(x, 0.02, -49.35, x + 0.08, 90, -49.27, { mat: 1, col: rgb('#8a5a30'), env: 0 }))], [[0, 0, 88, 0], [20, 0, 88, 0], [23.5, 0, 0, 0]], 0, { sound: 'crane' });
    L.b(-30, DEEP, -60.8, -1.4, 13, -60); L.b(1.4, DEEP, -60.8, 30, 13, -60); L.b(-1.4, 3.1, -60.8, 1.4, 13, -60);
    L.move([C.box(-1.4, 0, -60.6, 1.4, 3.1, -60.3, { mat: 0, col: LT.STONE }), C.box(-1.4, 0.1, -60.28, 1.4, 0.35, -60.25, { mat: 2, col: rgb(R) })], [[0, 0, 3.12, 0], [15, 0, 3.12, 0], [15.5, 0, 0, 0]], 0, { black: true, sound: 'shutter' });
    L.sign('00:15', 0, 5.2, -59.98, [0, 0, 1], 2.2, R, { clock: 15 }); L.pad(-6, 6, -72, -60.8); L.b(-6.5, DEEP, -72, -6, 6, -60.8); L.b(6, DEEP, -72, 6.5, 6, -60.8); L.b(-6, 0, -72.6, 6, 8, -72);
    tube(L, -8, -0.12, -44.02, 20, -0.04, -43.98, O); tube(L, -8, -0.12, -53.42, 6, -0.04, -53.38, O);
    L.light(0, 3, -40, R, 7); L.light(16, 3.4, -45, '#ffc890', 10); L.light(-3, 3, -56.5, W, 7); L.light(0, 3, -66, W, 7); L.gate(0, 0, -69.5);
    L.say(() => true, 'Thirty-two. You can go into a print as well as put it down.', 'Put it down, and the place comes to you. Step in, and you go to when it was taken.', 'Take one up here before you jump. You’ll want somewhere to come back to.');
    L.say(s => s.pos[1] < -10, 'Now you’re down there. What would you like to have had, a minute ago?');
    L.say(s => s.entered, 'Welcome back. For me you never left.');
    L.say(L.from(-31.8), 'That shutter comes down in fifteen seconds and it never opens again.', 'The bridge gets here in twenty-three.');
    L.say(L.from(-61.5), 'Developer, a question. What time did you go in?', 'It’s only that I have nobody signed out for this job.');
    return L; } });

  /* =============================================================== 33 */
  LEVELS.push({ frame: 33, name: 'Long Exposure', build() {
    const L = level(); L.look = { top: '#1f4fb8', hor: '#7fc0ff', glow: '#5d8dff', key: '#d0e4ff', keyPower: 1.6, dir: [-0.4, 0.7, 0.45], rain: 1, fog: 0.007, amb: 0.95, exp: 1.19 };
    L.can = { enter: true, bulb: true }; L.start = [0, 0, -1.4, 0, 0]; const W = '#f2f6ff', B = '#3d6bff', O = '#ff7a1a', M = '#ff3df0';
    const runner = (z, col) => [C.box(-1.1, -0.3, -0.7, 1.1, 0, 0.7, { mat: 1, col: rgb(col), env: 0 }), C.box(-1.13, -0.2, -0.73, 1.13, -0.08, 0.73, { mat: 2, col: rgb(W), env: 0 })];
    L.pad(-6, 18, -10, 0); L.b(-6, 0, -0.4, 18, 5, 0); L.b(-6.5, DEEP, -10, -6, 1, 0); L.pad(-6, 6, -30, -20.4);
    L.move(runner(0, O), [[0, 13.5, 0, -11], [1.1, 13.5, 0, -20.4], [1.5, 13.5, 0, -20.4], [2.6, 13.5, 0, -11], [3, 13.5, 0, -11]], 3, { sound: 'runner' }); L.light(13.5, 3.6, -14, '#ffc090', 9);
    L.b(13.35, -1.2, -22, 13.65, -0.8, -10); tube(L, -6, -0.12, -10.02, 18, -0.04, -9.98, B); tube(L, -6, -0.12, -20.42, 6, -0.04, -20.38, B);
    L.light(-2, 3.4, -7, B, 10); L.light(4, 3, -23, M, 7); L.sign('HOLD STILL', 13.5, 4, -23.9, [0, 0, 1], 0.6, W); L.b(11, 2, -24.4, 16, 6, -24);
    L.sections[0].hint = ['A picture can last longer than an instant.', 'Hold the shutter open instead of tapping it. Whatever moves while it is open becomes solid everywhere it went. Expose the orange runner for one whole crossing.'];
    L.scanner(-30, 0, ['Decide when to start. Then decide when to stop.', 'The runner climbs, then drops straight down in front. Open the shutter at the bottom of the climb and close it at the top, or you will catch the drop as a wall.']);
    L.pad(-18, 6, -46, -30.8); L.pad(-6, 6, -60, -46, 5); L.b(6, DEEP, -60, 6.6, 12, -30.8); L.b(-18.5, DEEP, -46, -18, 1, -30.8);
    L.move(runner(0, M), [[0, -12, 0, -52], [0.7, -12, 0, -52], [2.3, -12, 5.05, -60], [2.9, -12, 5.05, -60], [3.4, -12, 7.5, -51], [3.9, -12, -2, -51], [4.4, -12, 7.5, -51], [4.9, -12, 0, -52]], 4.9, { sound: 'runner' });
    L.light(-12, 6, -50, '#ffb0fa', 11); tube(L, -18, -0.12, -46.02, -6, -0.04, -45.98, M); tube(L, -6, 4.9, -45.99, 6, 4.98, -45.94, B);
    L.light(-1, 2.6, -42, B, 9); L.light(-12, 3, -36, M, 6); L.light(0, 8, -53, W, 7);
    L.sign('TIME IS A MATERIAL', 0, 7.6, -29.98, [0, 0, 1], 0.86, M); L.sign('LET GO', 0, 2.6, -45.98, [0, 0, 1], 0.8, W);
    L.b(-6, 5, -60.6, 6, 12, -60); L.gate(0, 5, -57.4);
    L.say(() => true, 'Thirty-three. She left the shutter open on this one.', 'Hold it down. Whatever moves will be everywhere it went, all at once.');
    L.say(s => s.long, 'There. That’s not a blur. That’s a second, seen from outside.');
    L.say(L.from(-31.8), 'Careful when you stop. An exposure keeps the mistakes as well.');
    L.say(L.from(-47), 'I’ve just been down to the tank. The seal isn’t broken. The light’s off. There’s nobody in there.', '…', 'Who am I talking to?');
    return L; } });

  /* =============================================================== 34 */
  LEVELS.push({ frame: 34, name: 'Then', build() {
    const L = level(); L.look = { top: '#4a34a0', hor: '#f08af0', glow: '#ff5df0', key: '#ffd0f8', keyPower: 1.5, dir: [0.6, 0.5, 0.5], rain: 0.8, fog: 0.007, amb: 0.95, exp: 1.19 };
    L.can = { enter: true, bulb: true, lens: true }; L.start = [0, 0, -1.4, 0, 0]; const G = '#ffb640', W = '#fff4dc', P = '#ff3df0', K = '#7a6a86';
    L.pad(-7, 7, -10, 0); L.b(-7, 0, -0.4, 7, 5, 0); for (const x of [-7.5, 7]) L.b(x, DEEP, -10, x + 0.5, 1, 0); L.pad(-7, 7, -32, -21);
    L.lit_('then', -1.5, -0.3, -21.02, 1.5, 0, -9.98, G); for (const x of [-1.5, 1.42]) { L.lit_('then', x, 0, -21, x + 0.08, 0.95, -10, W); }
    for (const [x, y, z, a] of [[-1.5, -0.3, -10.7, 1.1], [0.2, -0.34, -10.4, 0.8], [-0.6, -0.4, -21, 1.3], [0.7, -0.3, -20.6, 0.6]]) L.p(x, y, z, x + a, y + 0.24, z + 0.55, K);
    tube(L, -7, -0.12, -10.02, 7, -0.04, -9.98, P, { era: 'now' }); tube(L, -7, -0.12, -21.02, 7, -0.04, -20.98, P, { era: 'now' });
    L.light(-3, 3.4, -6, P, 8, { era: 'now' }); L.light(3, 3, -24, '#7d6bff', 9, { era: 'now' });
    L.sections[0].hint = ['The bridge used to be here.', 'Raise the camera and press T for the old lens. It shows this place in 1989, when the bridge was still up. Photograph it, and put it down here.'];
    L.scanner(-32, 0, ['If the bridge can’t come to you, go to the bridge.', 'The bridge back then is stone. Film can’t hold it, but you can walk on it. Photograph 1989, step in, and cross. From the far side use the lens again, which now shows the present, and step back.']);
    L.pad(-7, 7, -43, -32.8); L.b(-7.5, DEEP, -43, -7, 2, -32.8); L.b(7, DEEP, -43, 7.5, 2, -32.8); L.pad(-7, 7, -66, -56);
    L.b(-1.6, -0.7, -56, 1.6, 0, -43, { era: 'then' }); for (const x of [-1.6, 1.5]) L.b(x, 0, -56, x + 0.1, 1, -43, { era: 'then' }); for (const z of [-46, -53]) L.b(-0.6, DEEP, z - 0.6, 0.6, -0.7, z + 0.6, { era: 'then' });
    for (const z of [-46, -53]) L.b(-0.6, DEEP, z - 0.6, 0.6, z === -46 ? -7 : -11, z + 0.6, { era: 'now' });
    L.lit_('both', 3.6, 0, -38.4, 5.4, 1.5, -36.8, '#d8452e'); L.lit_('both', -5.4, 0, -64, -4, 1.2, -62.4, '#2e9ad8');
    tube(L, -7, -0.12, -43.02, 7, -0.04, -42.98, P, { era: 'now' }); tube(L, -7, -0.12, -56.02, 7, -0.04, -55.98, P, { era: 'now' });
    L.light(-3, 3, -39, P, 8, { era: 'now' }); L.light(3, 3, -60, '#7d6bff', 9, { era: 'now' });
    L.sign('BRIDGE CLOSED SINCE 2031', 0, 6.6, -31.98, [0, 0, 1], 0.62, P, { era: 'now' }); L.sign('EVERYTHING IS TEMPORARY', 0, 6.6, -65.98, [0, 0, 1], 0.72, '#7d6bff', { era: 'now' }); L.sign('OPENING SUMMER 1989', 0, 6.6, -31.98, [0, 0, 1], 0.62, '#c2331f', { era: 'then', power: 0.9 });
    L.scanner(-66, 0, ['It is stone now. It wasn’t always.', 'Use the old lens: in 1989 the wall is still wet, and film can touch it. Step in, photograph the sky, and put that nothing where the wall is. Then take a new picture of the present and step back. A picture from before you did it still has the wall in it.']);
    L.pad(-7, 7, -78, -66.8); for (const x of [-7.6, 7]) L.b(x, DEEP, -94, x + 0.6, 9, -66.8); L.pad(-7, 7, -94, -78); L.black[L.black.length - 1].era = 'now'; L.b(-7, 0, -94.6, 7, 9, -94); L.b(-7, DEEP, -78.4, 7, -0.5, -78, { era: 'then' });
    L.lit_('then', -7, 0, -78, 7, 7.6, -76.6, '#e0573a').id = 'old';
    L.sign('WET CEMENT, KEEP OFF', -6.98, 3, -72, [1, 0, 0], 0.5, '#c2331f', { era: 'then', power: 0.9 }); L.sign('STANDING SINCE 1989', -6.98, 3, -72, [1, 0, 0], 0.5, P, { era: 'now' });
    L.light(-3, 3.4, -71, P, 9, { era: 'now' }); L.light(3, 5, -74, '#7d6bff', 8, { era: 'now' }); L.light(0, 4, -86, '#ffd9ff', 9, { era: 'now' }); L.gate(0, 0, -91);
    L.say(() => true, 'Thirty-four. She had an old lens. Fungus in it, focus ring gone. It only ever sees one afternoon.', 'I shouldn’t be telling you this. I don’t know who you are.');
    L.say(s => s.photos.some(p => p.era === 'then'), 'That’s the summer of eighty-nine. She was nine. Her father ran the footbridge.');
    L.say(s => s.st.era === 'then', 'Your signal’s gone warm. Where are you?', 'It hadn’t started raining yet, in those days.');
    L.say(s => s.pos[2] < -57 && s.st.era === 'now', 'You came back. People don’t, usually.');
    L.say(s => s.st.section > 1, 'That wall’s been there sixty years. You’d have to get to it young.');
    L.say(L.from(-79), 'There was a wall there. I’m looking at a photograph of it.', '…No. I’m not.');
    return L; } });

  /* =============================================================== 35 */
  LEVELS.push({ frame: 35, name: 'Negative', build() {
    const L = level(); L.look = { top: '#8f979f', hor: '#f0f2f4', glow: '#ffffff', key: '#ffffff', keyPower: 1.6, dir: [0.5, 0.6, 0.55], rain: 0.6, fog: 0.007, mono: 1, amb: 0.8, exp: 1.01 };
    L.can = { enter: true, bulb: true, lens: false, negative: true }; L.start = [0, 0, -1.4, 0, 0]; const W = '#f4f4f0', R = '#e0141e';
    L.pad(-9, 18, -10, 0); L.pad(-9, 9, -10.7, -10); L.b(-9, 0, -0.4, 18, 5, 0); L.b(-9.5, DEEP, -10, -9, 2, 0); L.pad(-9, 9, -36, -25);
    L.p(-9, -1.2, -24.99, 9, 10, -10.7, R);
    L.p(13.62, 0.82, -27, 14.38, 1.56, -10.01, W); L.b(13.5, 0, -27, 14.5, 0.8, -10.01); L.light(14, 5, -9, '#ffffff', 12); L.light(-2, 5, -6, '#ffffff', 12); L.light(3, 3, -28, W, 8); L.pad(12.4, 15.6, -27, -10);
    L.sections[0].hint = ['A negative takes away what a photograph would have given.', 'Put the camera on negative with N. Look along the white beam from behind it, zoom in to about 2x, and shoot. Put that picture into the red block from close up, and crouch through the hole.'];
    L.scanner(-36, 0, ['A tunnel goes where you look.', 'Photograph the white beam in negative, then look up a little before you put it down, so the tunnel climbs. It should start low, near your feet.']);
    L.pad(-9, 12, -48, -36.8); L.pad(12, 18, -45.5, -36.8); L.b(18, DEEP, -64, 18.5, 2, -36.8); L.b(-9.5, DEEP, -64, -9, 14, -36.8); L.pad(-9, 9, -74, -62, 5.5); L.b(9, DEEP, -74, 9.6, 14, -48);
    L.p(-9, -3, -61.99, 9, 13, -48.01, R); L.p(12.9, -1.6, -67, 15.1, 1.1, -46.5, W); L.pad(12.4, 15.6, -67, -45.5, -1.62);
    L.light(14, 5, -46, '#ffffff', 11); L.light(-2, 5, -43, '#ffffff', 11); L.light(0, 9, -67, W, 9);
    L.sign('WHAT IS MISSING IS ALSO EVIDENCE', 0, 8, -35.98, [0, 0, 1], 0.62, W); L.b(-9, 5.5, -74.6, 9, 13, -74); L.gate(0, 5.5, -71);
    L.say(() => true, 'Thirty-five. It’s all reversed. What was there is what’s gone.', 'I looked you up. There’s no developer by any name on this shift. There’s only the roll.');
    L.say(s => s.placed, 'She photographed everything she was afraid of losing.');
    L.say(L.from(-37.8), 'So I went back to the first line of her notebook.', '“If I leave something of myself on the film, somebody will have to come and look.”');
    L.say(s => s.pos[2] < -62.5, 'There’s one frame left. It isn’t in the notebook at all.');
    return L; } });

  /* =============================================================== 36 */
  LEVELS.push({ frame: 36, name: '', finale: true, build() {
    const L = level(); L.look = { top: '#20305e', hor: '#ff9d5c', glow: '#ffd9a0', key: '#ffcf9a', keyPower: 2.4, dir: [0.12, 0.2, -0.97], rain: 0, fog: 0.005, dawn: 1, amb: 0.8, exp: 1.14 };
    L.can = {}; L.camera = false; L.start = [0, 0, -1.4, 0, 0.02]; const G = '#ffc27a', R = '#ff5a3c';
    L.pad(-5, 5, -12, 0); L.b(-5, 0, -0.4, 5, 3.4, 0); L.pad(-3, 4, -23, -15.2, 0.6); L.pad(1, 7, -34, -26.2, 1.4); L.pad(-6, 0, -44, -36.4, 2.2); L.pad(-8, 8, -70, -46.6, 2.2);
    for (const [x, y, z] of [[-3.6, 0, -8], [2.2, 0.6, -21], [5, 1.4, -32], [-4.6, 2.2, -42]]) { L.p(x, y, z, x + 1.1, y + 0.9, z + 1.1, '#d8452e'); }
    L.b(-8, 2.2, -70.3, 8, 3, -70); L.b(-8.3, DEEP, -70, -8, 3, -46.6); L.b(8, DEEP, -70, 8.3, 3, -46.6); L.b(4.6, 2.2, -56, 7.4, 5, -52); L.b(-7.6, 2.2, -66, -5.6, 3.4, -58);
    L.light(0, 3, -4, G, 4); L.mark = [0, 2.2, -64]; L.tripod = [0, 2.2, -56]; L.sections[0].hint = 'Jump across the roofs. At the camera on the last roof, press F, then go and stand on the mark in front of it.';
    L.say(() => true, 'Thirty-six. The last one.', 'It’s morning in there, isn’t it. I can see it coming through the back of the tank.');
    L.say(L.from(-25), 'I’ve worked it out, I think. Nobody sent you in.', 'You’ve been on the roll the whole time.');
    L.say(L.from(-45), 'She set the timer, and ran round, and stood there.', 'And the film kept her, and nobody ever developed it.');
    L.say(L.from(-52), 'It’s still set up. The camera. Go on.');
    return L; } });

  LT.LEVELS = LEVELS;
  LT.loadLevel = i => { const L = LEVELS[i].build(); L.index = i; L.meta = LEVELS[i]; return L; };
})();
