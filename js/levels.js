/*
 * levels.js - ten places. Units are metres, y is up, the player starts by
 * looking towards -z. Towers reach far down and disappear into the haze.
 */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});
  const DEEP = -44;

  function builder() {
    const L = { boxes: [], decals: [], props: [], shy: [], illusions: [], script: [], killY: -30 };
    L.box = (x0, y0, z0, x1, y1, z1, col, o) => {
      const b = Object.assign({
        min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
        max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], col, kind: 'solid', mat: 0,
      }, o || {});
      L.boxes.push(b);
      return b;
    };
    L.glass = (x0, y0, z0, x1, y1, z1, o) => L.box(x0, y0, z0, x1, y1, z1, '#cfeee8', Object.assign({ kind: 'glass' }, o));
    L.far = (x0, y0, z0, x1, y1, z1, col) => L.box(x0, y0, z0, x1, y1, z1, col, { far: true });
    /* A free-standing yellow door. dir: the way you walk into it, -1 is -z. */
    L.door = (x, y, z, col) => {
      const c = col || '#ffc21a';
      L.box(x - 0.95, y, z - 0.18, x - 0.7, y + 2.65, z + 0.18, c);
      L.box(x + 0.7, y, z - 0.18, x + 0.95, y + 2.65, z + 0.18, c);
      L.box(x - 0.95, y + 2.65, z - 0.18, x + 0.95, y + 2.9, z + 0.18, c);
      L.box(x - 0.7, y, z - 0.05, x + 0.7, y + 2.65, z + 0.05, '#fff1c9', { kind: 'ghost', mat: 2 });
      L.exit = { pos: [x, y, z] };
    };
    L.text = (text, pos, nor, size, o) => L.decals.push(Object.assign({ text, pos, nor, size, paint: [0.35, 0.3, 0.4] }, o));
    L.say = (when, ...lines) => L.script.push({ when, lines });
    L.dark = (when, ...lines) => L.script.push({ when, lines, dark: true });
    /* A bridge of slabs that drops away when somebody comes near. */
    L.shyPath = (cells, col, zone, o) => {
      const boxes = cells.map(c => L.box(c[0], c[4] || 0, c[1], c[2], (c[4] || 0) - 0.22, c[3], col, { shy: true }));
      L.shy.push(Object.assign({ zone, boxes, mode: 'drop' }, o));
    };
    return L;
  }
  const always = () => true;
  const strip = (x0, x1, z0, z1, n) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push([x0, z0 + (z1 - z0) * i / n, x1, z0 + (z1 - z0) * (i + 1) / n]);
    return out;
  };

  /* Cut a solid into pieces and push every piece along the line of sight from
     one eye point. From that point nothing has changed. From anywhere else it
     is rubble. */
  function scatter(L, eye, look, radius, pieces, col, seed) {
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const index = L.illusions.length;
    const solid = [];
    for (const p of pieces) {
      const mn = [p[0], p[1], p[2]], mx = [p[3], p[4], p[5]];
      solid.push({ min: mn, max: mx, col, mat: 1 });
      const near = eye[2] - mx[2];
      const lo = p[6] ? p[6][0] : Math.max(0.3, (eye[2] - L.gap[0] + 0.6) / near), hi = p[6] ? p[6][1] : (eye[2] - L.gap[1] - 0.4) / (eye[2] - mn[2]);
      const k = lo + (Math.max(hi, lo) - lo) * rnd();
      const f = (v, a) => eye[a] + (v - eye[a]) * k;
      L.box(f(mn[0], 0), f(mn[1], 1), f(mn[2], 2), f(mx[0], 0), f(mx[1], 1), f(mx[2], 2), col, { shard: index, mat: 1 });
    }
    L.illusions.push({ eye, look, r: radius, solid });
  }

  const LEVELS = [];

  /* ------------------------------------------------------------------ I */
  LEVELS.push({
    name: 'Nine Months', numeral: 'I',
    epigraph: 'There is no door.',
    build() {
      const L = builder();
      L.sky = { top: '#2f7fc4', hor: '#ffd9c7', bot: '#f2a6a0', sun: '#fff0d8', power: 2.7, dir: [0.55, 0.75, 0.42] };
      L.music = { root: 220, scale: [0, 2, 4, 7, 9], mood: 0 };
      L.start = [0, 0, 1.6, 0, -0.06];
      const P = '#f2557d', Q = '#ff8f6b', W = '#fbe3d2', B = '#3a56c8';
      L.box(-9, DEEP, -14.5, 9, 0, 9, W);
      L.box(-3.9, 0, -3.9, -3.5, 3.5, 3.9, P); L.box(3.5, 0, -3.9, 3.9, 3.5, 3.9, P);
      L.box(-3.5, 0, -3.9, 3.5, 3.5, -3.5, P); L.box(-3.5, 0, 3.5, 3.5, 3.5, 3.9, P);
      L.box(-1.7, 0, -1.6, 1.7, 0.03, 1.4, B);
      // blocks a child might leave behind
      L.box(2.2, 0, -2.9, 2.8, 0.6, -2.3, '#ffc21a'); L.box(2.3, 0.6, -2.8, 2.7, 1.0, -2.4, B); L.box(1.6, 0, -3.1, 2.0, 0.4, -2.7, Q);
      L.props.push({ type: 'crib', pos: [-2.5, 0, -2.4], yaw: 0 });
      L.box(-9, 0, -14, 9, 5.4, -12, Q);
      L.box(-9, 5.4, -14, -6.5, 9, -12, P); L.box(5, 5.4, -14, 9, 7, -12, W);
      L.box(-6, 0, -9.6, -5.2, 6.4, -8.8, B); L.box(6.6, 0, 3, 7.4, 4.2, 3.8, '#ffc21a');
      L.box(-5, DEEP, -27, 5, 0, -14.5, W);
      L.box(-5, 0, -27, -4.6, 2.2, -14, P); L.box(4.6, 0, -27, 5, 1.1, -14, B);
      L.door(0, 0, -24);
      L.far(-46, DEEP, -70, -36, 14, -60, P); L.far(30, DEEP, -82, 46, 8, -66, Q); L.far(38, DEEP, 10, 50, 5, 22, W); L.far(-60, DEEP, 5, -48, 2, 20, B); L.far(-14, DEEP, -96, -8, 22, -90, W);
      L.text('no door', [0, 2.15, -3.495], [0, 0, 1], 0.95, { paint: [0.45, 0.2, 0.42] });
      L.text('behind you?', [0, 2.15, 3.495], [0, 0, -1], 0.62, { paint: [0.45, 0.2, 0.42] });
      const inside = s => Math.abs(s.pos[0]) < 3.6 && Math.abs(s.pos[2]) < 3.6;
      L.say(always, 'Good morning. It’s only me.', 'Shall we play the game? You remember the game.', '{eyes}');
      L.dark(s => s.closedTime > 0.6, 'When you can’t see a thing, it isn’t there.');
      L.dark(s => s.closedTime > 6 && inside(s), 'This wall stays, because you looked at it. What about the one behind you?');
      L.say(s => !inside(s) && s.pos[2] > -12, 'There. It went, the moment you stopped looking.');
      L.say(s => s.pos[2] < -6 && s.pos[2] > -12, 'That one is thicker. Keep them closed until you’re through.');
      L.say(s => s.pos[2] < -15, 'I’m over here. Can you hear me?');
      L.hint = s => inside(s) ? 'Stand with your back close to a wall. Close your eyes. Walk backwards.'
        : s.pos[2] > -14 ? 'Same trick, longer wall. Back up against it, close your eyes, and keep walking until they open.' : 'Walk into the yellow door.';
      return L;
    },
  });

  /* ----------------------------------------------------------------- II */
  LEVELS.push({
    name: 'Downstairs', numeral: 'II',
    epigraph: 'There used to be stairs.',
    build() {
      const L = builder();
      L.sky = { top: '#1c5f9e', hor: '#f6e3b0', bot: '#d9814a', sun: '#fff2cf', power: 2.8, dir: [-0.42, 0.8, 0.35] };
      L.music = { root: 196, scale: [0, 2, 4, 7, 9], mood: 1 };
      L.start = [2.5, 0, 4, -0.5, -0.25];
      const T = '#d9622b', O = '#f0a030', B = '#1f3f9c', W = '#f7e6c8';
      const storey = (y, c, wall) => {
        // two slabs with a slit of light between them
        L.box(-6, y - 0.3, -6, -0.15, y, 6, c); L.box(0.15, y - 0.3, -6, 6, y, 6, c);
        L.box(-0.15, y - 0.3, 3, 0.15, y, 6, c); L.box(-0.15, y - 0.3, -6, 0.15, y, -4.2, c);
        L.box(-6.4, y - 0.3, -6.4, -6, y + wall, 6.4, T); L.box(6, y - 0.3, -6.4, 6.4, y + wall, 6.4, O);
        L.box(-6, y - 0.3, 6, 6, y + wall, 6.4, T); L.box(-6, y - 0.3, -6.4, 6, y + 1.1, -6, B);
      };
      storey(0, W, 3); storey(-5, O, 2.2);
      for (const [x, z] of [[-7.4, -7.4], [6.4, -7.4], [-7.4, 6.4], [6.4, 6.4]]) L.box(x, DEEP, z, x + 1, 5, z + 1, B);
      L.box(2, -10.3, -6, 6, -10, -1.5, W);
      L.box(2, -10.3, -18, 6, -10, -6, W);
      L.box(3.4, DEEP, -15, 4.6, -10.3, -13.8, B); L.box(3.4, DEEP, -4.6, 4.6, -10.3, -3.4, B);
      L.box(5.6, -10, -18, 6, -8.2, -8, T);
      L.door(4, -10, -16);
      L.props.push({ type: 'chair', pos: [-3.6, 0, 2.4], yaw: 0.7 }, { type: 'chair', pos: [-4.2, -5, -3.4], yaw: 2.4 });
      L.box(-5.2, 0, -5.2, -4.2, 0.9, -4.2, T); L.box(-5, 0.9, -5, -4.4, 1.5, -4.4, O);
      L.far(-50, DEEP, -60, -38, 6, -48, T); L.far(34, DEEP, -70, 40, 18, -64, O); L.far(44, DEEP, -40, 58, -4, -26, B); L.far(-16, DEEP, -90, 4, -2, -80, T); L.far(-62, DEEP, 20, -50, 0, 34, O);
      L.text('up', [0, 1.6, -5.99], [0, 0, 1], 0.7, {}); L.decals.pop();
      L.text('downstairs', [2.6, 0.006, 0.2], [0, 1, 0], 1.05, { paint: [0.5, 0.42, 0.5], up: [0, 0, -1] });
      L.text('further', [-3, -4.994, 1], [0, 1, 0], 1.3, { paint: [0.6, 0.35, 0.4], up: [0, 0, -1] });
      L.killY = -34;
      L.say(always, 'I’m downstairs. I can hear you walking about up there.', 'There used to be stairs. Never mind.');
      L.dark(s => s.closedTime > 0.8, 'A floor is only a wall lying down.');
      L.dark(s => s.closedTime > 7 && s.pos[1] > -1, 'You keep the floor you saw, and the floor you can feel. Walk past both.');
      L.dark(s => !s.grounded && s.closedTime > 1.2, 'Now let go. They’ll open when there’s room.');
      L.say(s => s.pos[1] < -4 && s.pos[1] > -6 && s.grounded, 'You always did take the quick way.', 'One more. Look through the gap first. Not all of it goes down.');
      L.say(s => s.pos[1] < -9, 'There you are. Nearly.');
      L.hint = s => s.pos[1] > -4 ? 'Close your eyes and walk backwards, further than you can feel. When you fall, let go of the key.'
        : s.pos[1] > -9 ? 'The only floor below is under the right-hand far corner. Close your eyes a few steps away from it, facing away, and back into it.' : 'Walk into the yellow door.';
      return L;
    },
  });

  /* ---------------------------------------------------------------- III */
  LEVELS.push({
    name: 'Shy Things', numeral: 'III',
    epigraph: 'Some things only behave from a distance.',
    build() {
      const L = builder();
      L.sky = { top: '#5a4fb0', hor: '#ffc9d6', bot: '#b79be0', sun: '#ffe9d6', power: 2.6, dir: [0.7, 0.55, 0.3] };
      L.music = { root: 246.94, scale: [0, 2, 3, 7, 9], mood: 2 };
      L.start = [0, 0, 11, 0, -0.1];
      const V = '#8d6fd6', Y = '#ffcb2e', M = '#e65a9c', W = '#f3e6f5';
      L.box(-5, DEEP, 0, 5, 0, 14, W);
      L.box(-5, 0, 13.5, 5, 4, 14, V); L.box(-5, 0, 4, -4.6, 2.4, 13.5, M);
      const one = p => p[2] < 3.4 && p[2] > -10.4;
      L.shyPath(strip(-1, 1, -10, 0, 10).reverse(), Y, one);
      L.box(-5, DEEP, -24, 5, 0, -10, W);
      L.box(-5, 0, -10.5, -1, 5.6, -10, V); L.box(1, 0, -10.5, 5, 5.6, -10, V); L.box(-1, 2.6, -10.5, 1, 5.6, -10, V);
      const gate = L.box(-1, 0, -10.4, 1, 2.6, -10.1, M, { shy: true });
      L.shy.push({ zone: one, boxes: [gate], mode: 'gate', lift: 2.62, speed: 2.6 });
      // the lookout
      for (let i = 0; i < 10; i++) L.box(2, 0, -12.5 - i * 0.5, 5, (i + 1) * 0.4, -13 - i * 0.5, i % 2 ? '#a184e6' : V);
      L.box(2, 0, -20.2, 5, 4, -17.5, V);
      // the screen and the crooked path behind it
      L.box(-2.6, -2, -24.8, 5.6, 1.95, -24.5, M);
      const cells = strip(-5, -3, -24, -29, 5).map(c => [c[0], c[3], c[2], c[1]]);
      cells.push([-3, -29, -1, -27], [-1, -29, 1, -27], [1, -29, 3, -27], [3, -29, 5, -27]);
      cells.push(...strip(3, 5, -29, -36, 7).map(c => [c[0], c[3], c[2], c[1]]));
      L.shyPath(cells, Y, p => p[2] < -20.4 && p[2] > -36.2 && p[1] < 2);
      L.box(-5, DEEP, -48, 5, 0, -36, W);
      L.box(-5, 0, -48, 5, 3.4, -47.6, V); L.box(-5, 0, -47.6, -4.6, 1.2, -36, M);
      L.door(1.5, 0, -44.5, '#ff5aa0');
      L.far(-44, DEEP, -60, -32, 10, -48, V); L.far(26, DEEP, -84, 34, 20, -76, M); L.far(40, DEEP, -30, 54, 0, -16, W); L.far(-40, DEEP, 16, -30, 6, 26, Y); L.far(-12, DEEP, -100, 2, 6, -88, V);
      L.text('don’t stare', [0, 4.1, -9.995], [0, 0, 1], 0.95, { paint: [0.42, 0.36, 0.5] });
      L.say(always, 'Some things only behave when you keep your distance.');
      L.say(s => s.pos[2] < 3.2, 'See? Shy.');
      L.dark(s => s.closedTime > 0.8, 'Whatever you saw last stays the way it was.');
      L.dark(s => s.pos[2] < -1 && s.pos[2] > -10, 'Don’t open them yet.');
      L.say(s => s.pos[2] < -11, 'You see. It only needed you to stop checking.');
      L.say(s => s.pos[2] < -17 && s.pos[1] < 1 && s.pos[2] > -24, 'There’s another path past the pink wall, but you can’t see all of it from there.');
      L.say(s => s.pos[1] > 3.5, 'That’s better. Take all of it in. Then step off.');
      L.say(s => s.pos[2] < -36.5, 'Good. Come on, then.');
      L.hint = s => s.pos[2] > -10 ? 'Stand back until the bridge and the open gate are both in view. Close your eyes and walk straight through.'
        : s.pos[2] > -36 ? 'Climb the steps. From the edge, get the ground below, the whole crooked path and the far side into one view. Close your eyes, drop down and follow it.' : 'Walk into the door.';
      return L;
    },
  });

  /* ----------------------------------------------------------------- IV */
  LEVELS.push({
    name: 'Eclipse', numeral: 'IV',
    epigraph: 'Cover the moon with your thumb.',
    build() {
      const L = builder();
      L.sky = { top: '#0f6f8a', hor: '#ffcf8a', bot: '#e2603a', sun: '#ffe2b0', power: 2.9, dir: [0.35, 0.5, 0.75] };
      L.music = { root: 174.61, scale: [0, 2, 3, 7, 8], mood: 3 };
      L.start = [-2.5, 0, 11, 0.15, -0.08];
      const RD = '#c92f2a', OR = '#ff7a1f', W = '#fbeedd', K = '#263a52';
      L.box(-6, DEEP, 0, 6, 0, 14, W); L.box(-6, 0, 13.6, 6, 3, 14, RD); L.box(5.6, 0, 4, 6, 1.4, 13.6, OR);
      L.shyPath(strip(-3, 3, -10, 0, 10).reverse(), OR, p => p[2] < 2.4 && p[2] > -10.3);
      const hang = (x0, y0, z0, x1, y1, z1) => { L.box(x0, y0, z0, x1, y1, z1, K); const x = (x0 + x1) / 2, z = (z0 + z1) / 2; L.box(x - 0.02, y1, z - 0.02, x + 0.02, 40, z + 0.02, K, { far: true }); };
      hang(-0.9, 0.7, -4.2, 0.9, 4.6, -3.9);
      L.box(-6, 0, -10.5, 6, 6.4, -10, RD);
      L.box(-6, DEEP, -26, 6, 0, -10, W);
      // the lookout, much higher this time
      for (let i = 0; i < 14; i++) L.box(3, 0, -11.2 - i * 0.45, 6, (i + 1) * 0.4, -11.65 - i * 0.45, i % 2 ? '#d9443c' : RD);
      L.box(3, 0, -21, 6, 5.6, -17.5, RD);
      L.box(-6, 0, -20, -5.6, 2.6, -10.5, OR);
      const Z = p => p[2] < -21.2 && p[2] > -42.2 && p[1] < 3;
      L.shyPath(strip(-1, 1, -31, -26, 5).reverse().concat(strip(-1, 1, -42, -31.2, 10).reverse()), OR, Z);
      L.box(-3.2, -3, -31.2, 3.2, 1.1, -31, RD);
      hang(1.35, 3.3, -26.4, 2.95, 3.95, -26.1);
      L.box(-6, DEEP, -54, 6, 0, -42, W); L.box(-6, 0, -54, 6, 4, -53.6, RD);
      L.door(0, 0, -50.5);
      L.far(-48, DEEP, -50, -34, 12, -40, RD); L.far(32, DEEP, -90, 48, 14, -76, OR); L.far(-22, DEEP, -104, -14, 26, -96, K); L.far(46, DEEP, -8, 56, 3, 6, W); L.far(-54, DEEP, 12, -44, -3, 26, OR);
      L.text('moon', [0, 4.95, -9.995], [0, 0, 1], 1.5, { paint: [0.45, 0.25, 0.4] });
      L.text('thumb', [0, 3.3, -3.895], [0, 0, 1], 0.5, { paint: [3.5, 3.2, 2.6] });
      L.say(always, 'There’s a wall at the end of that one. A real one.', 'You can’t turn your back on it and see the bridge too. Can you?');
      L.dark(s => s.closedTime > 0.8, 'What is behind something was never seen.');
      L.dark(s => s.closedTime > 5 && s.pos[2] > -10, 'Cover the moon with your thumb. No moon.');
      L.say(s => s.pos[2] < -10.6, 'Clever. You hid the wall and kept the way.');
      L.say(s => s.pos[1] > 5, 'You want all of that bridge, and none of that little wall.', 'There’s your thumb.');
      L.say(s => s.pos[2] < -42.5, 'I couldn’t have done that. You showed me how, once.');
      L.hint = s => s.pos[2] > -10 ? 'Stand so the hanging slab covers the middle of the red wall, right down to the bridge. Close your eyes. Walk round the slab and through the hole it left.'
        : s.pos[2] > -42 ? 'From the edge of the high ledge, line the small hanging slab up exactly over the low wall on the bridge. Keep the ground below in view. Then drop down and walk the bridge without stopping.' : 'Walk into the yellow door.';
      return L;
    },
  });

  /* ------------------------------------------------------------------ V */
  LEVELS.push({
    name: 'Careful, Glass', numeral: 'V',
    epigraph: 'Nobody remembers a window.',
    build() {
      const L = builder();
      L.sky = { top: '#1390a6', hor: '#e8fff2', bot: '#5cc7b2', sun: '#fffbe8', power: 2.6, dir: [-0.6, 0.62, 0.45] };
      L.music = { root: 261.63, scale: [0, 2, 4, 6, 9], mood: 4 };
      L.start = [0, 0, 9, 0, -0.05];
      const T = '#12a594', W = '#f1fbf4', C = '#ff6f61', N = '#0f5e74';
      L.box(-5, DEEP, -10, 5, 0, 12, W); L.box(-5, 0, 11.6, 5, 3.6, 12, T);
      L.box(-5, 0, -0.3, -4.6, 4, 11.6, T); L.box(4.6, 0, -0.3, 5, 4, 11.6, C);
      L.glass(-4.6, 0, -0.2, 4.6, 3.8, -0.08); L.box(-4.6, 3.8, -0.3, 4.6, 4, 0, N);
      L.box(-1.6, 0, -0.24, -1.52, 3.8, -0.04, N); L.box(1.52, 0, -0.24, 1.6, 3.8, -0.04, N);
      L.glass(-1, -0.16, -26, 1, 0, -10);
      L.box(-3, -4, -14.6, 3, 3.6, -14, C); L.box(-3, -4, -20.7, 3, 3.6, -20, T);
      // a glass floor in a closed court
      const y = 0;
      L.box(-6, -0.4, -38, -2, y, -26, W); L.box(2, -0.4, -38, 6, y, -26, W); L.box(-2, -0.4, -30, 2, y, -26, W); L.box(-2, -0.4, -38, 2, y, -34, W);
      L.glass(-2, -0.16, -34, 2, 0, -30);
      L.box(-6.4, -0.4, -38.4, -6, 3.4, -26, T); L.box(6, -0.4, -38.4, 6.4, 3.4, -26, T); L.box(-6, -0.4, -38.4, 6, 3.4, -38, C);
      L.box(-4, DEEP, -46, 4, -7, -28, N);
      for (const [a, b] of [[-6.2, -28], [5.2, -28], [-6.2, -37], [5.2, -37]]) L.box(a, DEEP, b, a + 1, -0.4, b + 1, C);
      L.door(0, -7, -43);
      L.props.push({ type: 'chair', pos: [-3.2, 0, 7], yaw: 0.9 }, { type: 'chair', pos: [-3.4, 0, -4], yaw: -0.4 });
      L.far(-46, DEEP, -58, -36, 9, -46, T); L.far(30, DEEP, -86, 40, 16, -76, C); L.far(44, DEEP, -20, 58, -2, -8, N); L.far(-60, DEEP, 0, -48, 4, 12, W); L.far(-10, DEEP, -104, 6, 10, -92, T);
      L.text('mind the gap', [0, 2.2, -13.995], [0, 0, 1], 0.72, { paint: [0.45, 0.25, 0.35] });
      L.text('look down', [0, 0.006, -27.6], [0, 1, 0], 0.7, { paint: [0.2, 0.5, 0.55], up: [0, 0, -1] });
      L.killY = -32;
      L.say(always, 'Careful, there’s glass. You walked into it once, with a tray.');
      L.dark(s => s.closedTime > 0.7, 'Nobody remembers glass. Only what was behind it.');
      L.say(s => s.pos[2] < -1, 'It holds you up as well, mind. Until you forget it.');
      L.say(s => s.pos[2] < -11, 'Be quick here. Not a sleep. A blink.');
      L.say(s => s.pos[2] < -26.5 && s.pos[1] > -1, 'I’m underneath you now. Look.');
      L.say(s => s.pos[1] < -6.5 && s.pos[2] < -28, 'Straight through. Like it was never there.');
      L.hint = s => s.pos[2] > 0 ? 'Look through the glass at the floor behind it. Close your eyes. Walk forward.'
        : s.pos[2] > -26 ? 'With your eyes closed there is no glass bridge, so be quick. Back right up against the wall, close your eyes, step back through it, open.'
          : s.pos[1] > -2 ? 'Stand on the glass. Look down through it at the floor far below. Close your eyes.' : 'Walk into the yellow door.';
      return L;
    },
  });

  /* ----------------------------------------------------------------- VI */
  LEVELS.push({
    name: 'The Birthday Room', numeral: 'VI',
    epigraph: 'Come and see who’s here.',
    build() {
      const L = builder();
      L.sky = { top: '#3b78b8', hor: '#ffe6df', bot: '#e9a9b4', sun: '#fff1dc', power: 2.5, dir: [0.5, 0.8, 0.12] };
      L.music = { root: 220, scale: [0, 2, 3, 5, 9], mood: 5 };
      L.start = [1.2, 0, 3.4, -0.1, -0.05];
      const M = -4;
      L.mirrorZ = M;
      const RS = '#ea7f97', W = '#fff3ea', G = '#3f8f7d', B = '#c04a68';
      const both = (x0, y0, z0, x1, y1, z1, c, o) => { L.box(x0, y0, z0, x1, y1, z1, c, o); L.box(x0, y0, 2 * M - z0, x1, y1, 2 * M - z1, c, o); };
      both(-4.4, DEEP, M, 4.4, 0, 5.4, W, { mat: 3 });
      both(-4.4, 0, M, -4, 4, 5.4, RS); both(4, 0, M, 4.4, 4, 5.4, RS);
      // the wall with the mirror in it
      L.box(-4, 0, M - 0.15, -2.7, 4, M + 0.15, G); L.box(2.7, 0, M - 0.15, 4, 4, M + 0.15, G); L.box(-2.7, 3.2, M - 0.15, 2.7, 4, M + 0.15, G);
      L.glass(-2.7, 0, M - 0.03, 2.7, 3.2, M + 0.03, { mirror: true });
      // the back wall is whole here, and open over there
      L.box(-4, 0, 5, 4, 4, 5.4, RS);
      const zb = 2 * M - 5;
      L.box(-4, 0, zb, -2.4, 4, zb - 0.4, RS); L.box(-0.8, 0, zb, 4, 4, zb - 0.4, RS); L.box(-2.4, 2.6, zb, -0.8, 4, zb - 0.4, RS);
      both(-3.2, 0.72, 0.2, -1.7, 0.8, 2.4, B); both(-2.6, 0, 1.1, -2.3, 0.72, 1.5, B);
      const twin = (type, x, y, z, yaw) => L.props.push({ type, pos: [x, y, z], yaw }, { type, pos: [x, y, 2 * M - z], yaw: Math.PI - yaw, flip: true });
      twin('cake', -2.45, 0.8, 1.3, 0); twin('chair', -1.1, 0, 1.6, -1.4); twin('chair', -3.1, 0, 3.4, 0.5);
      L.box(-4, DEEP, -27, 2, 0, zb - 0.4, W);
      L.box(-4, 0, -27, -3.6, 1.4, zb - 0.4, G); L.box(1.6, 0, -27, 2, 3, zb - 0.4, B);
      L.door(-1.6, 0, -24);
      const say = 'happy birthday';
      L.text(say, [0, 3.0, 4.995], [0, 0, -1], 0.86, { paint: [0.45, 0.22, 0.32] });
      L.text(say, [0, 3.0, zb + 0.005], [0, 0, 1], 0.86, { paint: [0.45, 0.22, 0.32], flip: true });
      L.far(-44, DEEP, -60, -34, 10, -50, RS); L.far(28, DEEP, -80, 40, 16, -70, G); L.far(42, DEEP, -10, 54, 2, 4, W); L.far(-56, DEEP, 10, -46, 4, 22, B);
      L.say(always, 'We’ve all been waiting. Come and see who’s here.');
      L.say(s => s.pos[2] < 0.8 && s.pos[2] > M && Math.abs(s.yaw % 6.283) < 0.9, 'Don’t be frightened. That’s you.', 'That’s you, now.');
      L.dark(s => s.closedTime > 1, 'You were expecting somebody smaller.');
      L.say(s => s.t > 26 && s.pos[2] > M, 'There’s a door behind you. In there, I mean. Not in here.');
      L.say(s => s.pos[2] < M - 0.5, 'It’s all right. You can go past them.');
      L.say(s => s.pos[2] < zb - 0.6, 'You taught me this game, you know. Not the other way round.');
      L.hint = s => s.pos[2] > M ? 'A mirror is glass, and glass is never remembered. The room inside it is what you saw. Look into it, close your eyes and walk in.' : 'The door was in the reflection. You’re in the reflection.';
      return L;
    },
  });

  /* ---------------------------------------------------------------- VII */
  LEVELS.push({
    name: 'The Photograph', numeral: 'VII',
    epigraph: 'From anywhere else it’s only pieces.',
    build() {
      const L = builder();
      L.sky = { top: '#3a3f8f', hor: '#ffb27a', bot: '#c4567f', sun: '#ffd3a0', power: 2.7, dir: [-0.72, 0.36, 0.5] };
      L.music = { root: 207.65, scale: [0, 2, 4, 7, 11], mood: 6 };
      L.start = [-3, 0, 10, 0.2, -0.05];
      const W = '#ffe7cf', V = '#6a4aa8', P = '#ff6d8a', Y = '#ffd23e';
      L.box(-7, DEEP, 0, 7, 0, 12, W); L.box(-7, 0, 11.6, 7, 2.6, 12, V); L.box(-7, 0, 0, -6.6, 1.2, 11.6, P);
      L.gap = [0, -16];
      const bridge = (x0, x1, z0, z1, n) => {
        const out = [], mid = (x0 + x1) / 2;
        for (let i = 0; i < n; i++) {
          const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n;
          out.push([x0, -0.05, b, mid, 0, a], [mid, -0.05, b, x1, 0, a]);
        }
        return out;
      };
      const arch = (x, z) => [[x - 1.3, 0, z - 0.05, x - 1.05, 1.5, z], [x - 1.3, 1.5, z - 0.05, x - 1.05, 3, z], [x + 1.05, 0, z - 0.05, x + 1.3, 1.5, z], [x + 1.05, 1.5, z - 0.05, x + 1.3, 3, z], [x - 1.3, 3, z - 0.05, x, 3.25, z], [x, 3, z - 0.05, x + 1.3, 3.25, z]];
      scatter(L, [4, 1.6, 6.5], [0, 0.4, -9], 0.5, bridge(-1, 1, 0, -16, 8).concat(arch(0, -15.6)), Y, 77);
      L.text('here', [4, 0.006, 6.5], [0, 1, 0], 0.9, { paint: [0.3, 0.22, 0.4], up: [-0.4, 0, -1], feet: true });
      L.props.push({ type: 'tripod', pos: [4.7, 0, 7.3], yaw: -0.3 });
      L.box(-7, DEEP, -34, 7, 0, -16, W); L.box(6.6, 0, -34, 7, 2, -16, V); L.box(-7, 0, -24, -6.6, 3.2, -16, P);
      L.box(1.6, 0, -22.6, 3.4, 2.6, -21.8, V);
      L.gap = [-34, -52];
      const zig = [];
      const deck = (x0, z0, x1, z1) => zig.push([x0, -0.05, z1, x1, 0, z0]);
      deck(1, -34, 2, -36.5); deck(2, -34, 3, -36.5); deck(1, -36.5, 2, -39); deck(2, -36.5, 3, -39);
      deck(-0.5, -39, 1, -41); deck(1, -39, 3, -41); deck(-3, -39, -0.5, -41);
      deck(-3, -41, -2, -44); deck(-2, -41, -1, -44); deck(-3, -44, -2, -47); deck(-2, -44, -1, -47); deck(-3, -47, -2, -52); deck(-2, -47, -1, -52);
      scatter(L, [-4.6, 1.6, -27.4], [0, 0.2, -44], 0.55, zig.concat(arch(-2, -51.6)), P, 4242);
      L.box(-7, DEEP, -64, 7, 0, -52, W); L.box(-7, 0, -64, 7, 3, -63.6, V);
      L.door(-2, 0, -60);
      L.far(-46, DEEP, -64, -34, 12, -52, V); L.far(30, DEEP, -100, 42, 18, -88, P); L.far(44, DEEP, -24, 56, 0, -12, W); L.far(-58, DEEP, 4, -46, 5, 18, Y);
      L.say(always, 'I stood just there, and you stood over on the far side and said hurry up.');
      L.say(s => s.aligned === 0, 'Yes. There.');
      L.dark(s => s.closedTime > 0.7 && s.snap && s.snap.illusion < 0, 'From here it’s only pieces.');
      L.dark(s => s.snap && s.snap.illusion >= 0, 'From here, it’s us.');
      L.say(s => s.pos[2] < -16.5, 'There’s a second one. I don’t remember where I was standing.', 'We’ll have to look for it.');
      L.say(s => s.aligned === 1, 'Oh. It was here.');
      L.say(s => s.pos[2] < -52.5, 'It was a good day, that one. I’ll keep it for you.');
      L.hint = s => s.pos[2] > -16 ? 'Stand on the footprints and look out over the gap. When the pieces join up, close your eyes and walk across.'
        : s.pos[2] > -52 ? 'The pieces brighten as you get closer to the right place. Try the left side, not far from the edge.' : 'Walk into the yellow door.';
      return L;
    },
  });

  /* --------------------------------------------------------------- VIII */
  LEVELS.push({
    name: 'W dnesd y', numeral: 'VIII',
    epigraph: 'I told you this yest rday.',
    build() {
      const L = builder();
      L.sky = { top: '#9fb4c2', hor: '#f4f3ee', bot: '#cfd6d8', sun: '#fff8ea', power: 1.9, dir: [0.3, 0.7, 0.5] };
      L.music = { root: 185, scale: [0, 2, 3, 7, 10], mood: 7 };
      L.start = [0, 0, 8, 0, -0.12];
      L.erode = [2.4, 3.4];
      const W = '#eceae4', G = '#c9ccca', K = '#8d9699', Y = '#e9d9a0';
      L.box(-4, DEEP, 0, 4, 0, 11, W); L.box(-4, 0, 10.6, 4, 2.6, 11, G); L.box(-4, 0, 6, -3.6, 1.4, 10.6, K);
      const col = Y;
      L.shyPath(strip(-1, 1, -9, 0, 9).reverse(), col, p => p[2] < 2.8 && p[2] > -9.2);
      L.box(-3.4, DEEP, -17, 3.4, 0, -9, W); L.box(3, 0, -15, 3.4, 1.8, -10, G);
      L.shyPath(strip(-1, 1, -28, -17, 11).reverse(), col, p => p[2] < -14 && p[2] > -28.2);
      L.box(-4, DEEP, -39, 4, 0, -28, W); L.box(-4, 0, -39, -3.6, 2.4, -30, K);
      // last one: a bridge, a wall across it, and not much time
      L.shyPath(strip(-1.4, 1.4, -51, -39, 12).reverse(), col, p => p[2] < -36.2 && p[2] > -51.4);
      L.box(-4, 0, -51.4, 4, 4.4, -51, G);
      L.box(-0.7, 0.7, -44.2, 0.7, 4, -44, K); L.box(-0.02, 4, -44.12, 0.02, 40, -44.08, K, { far: true });
      L.box(-4, DEEP, -62, 4, 0, -51, W);
      L.door(0, 0, -58.5, '#f0dfa6');
      // things with parts missing
      const lost = [[-12, -6, -20], [11, 2, -30], [-10, 5, -44], [13, -8, -8], [9, 7, -52], [-14, -2, -58]];
      lost.forEach((p, n) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i * 7 + j * 5 + n * 3) % 4) L.far(p[0] + i * 1.3, p[1] + j * 1.3, p[2], p[0] + i * 1.3 + 1.2, p[1] + j * 1.3 + 1.2, p[2] - 1.2, n % 2 ? G : K); });
      L.text('w dn sd y', [0, 1.55, 10.595], [0, 0, -1], 0.9, { paint: [0.55, 0.56, 0.58] });
      L.text('tu sday', [0, 0.006, -12.6], [0, 1, 0], 1.1, { paint: [0.72, 0.73, 0.74], up: [0, 0, -1] });
      L.text('s nd  y', [0, 0.006, -33], [0, 1, 0], 1.3, { paint: [0.8, 0.8, 0.81], up: [0, 0, -1] });
      L.say(always, 'I told you this yest rday. That’s all right.', 'I’ll t ll you ag in.');
      L.dark(s => s.closedTime > 0.9, 'It doesn’t last as long as it used to.');
      L.dark(s => s.pos[2] < -2, 'Don’t hold it too tightly. Just get to the next thing.');
      L.say(s => s.pos[2] < -9.3, 'Rest h re a minute.');
      L.say(s => s.pos[2] < -28.3, 'Th re’s a wall on the next one. You know about walls.');
      L.say(s => s.pos[2] < -51.6, 'You did that. Even if it goes, you did th t.');
      L.hint = s => s.pos[2] > -28 ? 'What you saw crumbles after a few seconds. Get as close as you can while the bridge is still there, close your eyes, and go straight across.'
        : s.pos[2] > -51 ? 'Hide the wall behind the hanging slab, as you did before, then go at once. Pass the slab on one side and come back to the middle.' : 'Walk into the door.';
      return L;
    },
  });

  /* ----------------------------------------------------------------- IX */
  LEVELS.push({
    name: 'Object Permanence', numeral: 'IX',
    epigraph: 'There is no bridge this time.',
    build() {
      const L = builder();
      L.sky = { top: '#0a1230', hor: '#33407a', bot: '#0b1026', sun: '#a9bcff', power: 0.75, dir: [0.4, 0.6, -0.3], stars: 1 };
      L.music = { root: 220, scale: [0, 2, 4, 7, 9], mood: 8 };
      L.start = [0, 0, 5.5, 0, 0];
      L.erode = [3, 5];
      L.finale = { edge: [-2.9, 0.1, 2.9, 8], length: 54 };
      L.lamp = [0, 3.3, -36.4, 9];
      const S = '#5a69a8', W = '#8f9bd0', Y = '#ffc21a';
      L.box(-3, DEEP, 0, 3, 0, 8, S); L.box(-3, 0, 7.6, 3, 2.8, 8, W);
      // a lit porch, much too far away
      L.box(-3.4, DEEP, -40, 3.4, 0, -32, S); L.box(-3.4, 0, -40, 3.4, 4.2, -39.6, '#c98a4a');
      L.box(-3.4, 4.2, -40, 3.4, 4.5, -34, '#c98a4a'); L.box(-3.3, 0, -34.4, -3, 4.2, -34.1, Y); L.box(3, 0, -34.4, 3.3, 4.2, -34.1, Y);
      L.box(-0.25, 3.3, -37.2, 0.25, 3.7, -36.7, '#ffe0a0', { kind: 'ghost', mat: 2 });
      L.box(-1.2, 0.42, -38.2, 1.2, 0.5, -37.5, Y); L.box(-1.1, 0, -38, -0.9, 0.42, -37.7, Y); L.box(0.9, 0, -38, 1.1, 0.42, -37.7, Y);
      L.props.push({ type: 'child', pos: [0, 0.5, -37.75], yaw: Math.PI, hide: 1 });
      L.far(-30, DEEP, -64, -22, 2, -56, S); L.far(26, DEEP, -58, 34, 6, -50, S);
      L.killY = -26;
      L.say(always, 'There’s no bridge this time. No trick, either.', 'You can look for as long as you like. It won’t help.', 'Close your eyes, and come here.');
      L.hint = () => 'Close your eyes. Step off the edge. Keep walking.';
      L.walkLines = [
        'When I was nine months old, you put your hands over your face.',
        'And I thought you had gone. I really did.',
        'Then you took them away, and there you were.',
        'You did it again. And again. You never got bored of it.',
        'That’s how I learned it. A thing can be out of sight and still be there.',
        'You’ve put that down somewhere. It’s all right. I kept it for you.',
        'You don’t have to see me.',
        'I’m here.',
      ];
      return L;
    },
  });

  /* ------------------------------------------------------------- ending */
  LEVELS.push({
    name: 'Morning', numeral: '', ending: true,
    build() {
      const L = builder();
      L.sky = { top: '#5aa9e6', hor: '#fff4e0', bot: '#ffe3c2', sun: '#fff3d6', power: 2.7, dir: [-0.45, 0.62, 0.6] };
      L.music = { root: 220, scale: [0, 2, 4, 7, 9], mood: 9 };
      L.start = [0, 0, 0.6, 0, -0.17];
      const G = '#7fbf5a', W = '#fff1dc', P = '#f2557d', Y = '#ffc21a', B = '#3a56c8';
      L.box(-7, DEEP, -9, 7, 0, 5, G);
      L.box(-7, 0, -9, 7, 3.4, -8.6, B); L.box(-7, 0, -8.6, -6.6, 2.4, 5, Y); L.box(6.6, 0, -8.6, 7, 1.3, 5, P); L.box(-7, 0, 5, 7, 2, 5.4, W);
      L.box(-1.4, 0, -4.6, 1.4, 0.06, 5, W);
      L.box(-1.2, 0.42, -2.6, 1.2, 0.5, -1.9, Y); L.box(-1.1, 0, -2.4, -0.9, 0.42, -2.1, Y); L.box(0.9, 0, -2.4, 1.1, 0.42, -2.1, Y);
      L.props.push({ type: 'child', pos: [0, 0.5, -2.15], yaw: Math.PI, hide: 1, live: true });
      L.props.push({ type: 'tree', pos: [-4.2, 0, -5.4], yaw: 0 }, { type: 'tree', pos: [4.6, 0, -6.4], yaw: 1.3 });
      L.props.push({ type: 'crib', pos: [4.3, 0, -1.4], yaw: 1.2 });
      L.far(-46, DEEP, -70, -36, 14, -60, P); L.far(30, DEEP, -82, 46, 8, -66, Y); L.far(-14, DEEP, -96, -8, 22, -90, W);
      L.hint = () => 'You made it.';
      return L;
    },
  });

  OP.LEVELS = LEVELS;
  OP.loadLevel = i => { const L = LEVELS[i].build(); L.index = i; L.meta = LEVELS[i]; return L; };
})();
