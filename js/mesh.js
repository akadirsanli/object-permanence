/* mesh.js - every shape in the game is generated here. No assets. */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});

  const lin = v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  OP.rgb = c => {
    if (Array.isArray(c)) return c;
    const n = parseInt(c.slice(1), 16);
    return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)];
  };

  /* ---------- small 4x4 matrix kit, column major ---------- */
  const M = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) {
      const o = new Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    scale: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    yaw(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; },
    pose(pos, yaw, flip) {
      const m = M.mul(M.move(pos[0], pos[1], pos[2]), flip ? M.scale(1, 1, -1) : M.id());
      return M.mul(m, M.yaw(flip ? Math.PI - yaw : yaw));
    },
    /* a unit capsule along +y, laid from a to b */
    limb(a, b, r) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), y = d.map(v => v / l);
      const h = Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let x = [y[1] * h[2] - y[2] * h[1], y[2] * h[0] - y[0] * h[2], y[0] * h[1] - y[1] * h[0]];
      const n = Math.hypot(...x); x = x.map(v => v / n);
      const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      return [x[0] * r, x[1] * r, x[2] * r, 0, d[0], d[1], d[2], 0, z[0] * r, z[1] * r, z[2] * r, 0, a[0], a[1], a[2], 1];
    },
    view(e, f, r, u) {
      return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0,
        -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]), -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]), f[0] * e[0] + f[1] * e[1] + f[2] * e[2], 1];
    },
    persp: (tx, ty, n, f) => [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0],
    ortho: (l, r, b, t, n, f) => [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1],
  };
  OP.M = M;

  /* Vertex: position 3, normal 3, colour 3, lightmap uv 2, face uv+size 4, material 1 */
  const FACES = [
    [0, 1, 2, 1], [0, -1, 2, 1], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1], // axis, sign, u axis, v axis
  ];
  OP.FACES = FACES;

  OP.pushBox = (out, mn, mx, col, mat, lm) => {
    FACES.forEach(([ax, sg, ua, va], i) => {
      const n = [0, 0, 0]; n[ax] = sg;
      const su = mx[ua] - mn[ua], sv = mx[va] - mn[va], rect = lm && lm[i];
      const corner = (a, b) => {
        const p = [0, 0, 0];
        p[ax] = sg > 0 ? mx[ax] : mn[ax]; p[ua] = a ? mx[ua] : mn[ua]; p[va] = b ? mx[va] : mn[va];
        out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2],
          rect ? rect[0] + a * rect[2] : -1, rect ? rect[1] + b * rect[3] : -1, a * su, b * sv, su, sv, mat);
      };
      corner(0, 0); corner(1, 0); corner(1, 1); corner(0, 0); corner(1, 1); corner(0, 1);
    });
  };

  class Mesh {
    constructor() { this.d = []; }
    vert(p, n, c, m) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], -1, -1, 5, 5, 10, 10, m || 0); }
    box(x, y, z, w, h, d, col, mat) { OP.pushBox(this.d, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], OP.rgb(col), mat || 0); return this; }
    /* surface of revolution; profile is a list of [radius, height] */
    lathe(prof, col, o) {
      o = o || {};
      const c = OP.rgb(col), n = o.n || 20, at = o.at || [0, 0, 0], sx = o.sx || 1, sz = o.sz || 1, lean = o.lean || 0;
      const P = (k, a) => { const r = prof[k][0], h = prof[k][1]; return [at[0] + Math.cos(a) * r * sx, at[1] + h, at[2] + Math.sin(a) * r * sz - lean * h * h]; };
      const N = (k, a) => {
        const p = prof[Math.max(0, k - 1)], q = prof[Math.min(prof.length - 1, k + 1)];
        const dr = q[0] - p[0], dh = q[1] - p[1], l = Math.hypot(dr, dh) || 1;
        const v = [Math.cos(a) * dh / l / sx, -dr / l, Math.sin(a) * dh / l / sz], m = Math.hypot(...v) || 1;
        return v.map(e => e / m);
      };
      for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) {
        const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI;
        for (const [kk, t] of [[k, a], [k, b], [k + 1, b], [k, a], [k + 1, b], [k + 1, a]]) this.vert(P(kk, t), N(kk, t), c, o.mat);
      }
      return this;
    }
    ball(x, y, z, r, col, o) {
      const prof = [], n = 12;
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; prof.push([Math.max(1e-4, Math.cos(a) * r), Math.sin(a) * r * ((o && o.sy) || 1)]); }
      return this.lathe(prof, col, Object.assign({ at: [x, y, z] }, o));
    }
    tube(a, b, r0, r1, col) {
      const m = M.limb(a, b, 1), t = new Mesh();
      t.lathe([[1e-4, 0], [r0, 0], [r0, 0.02], [r1, 0.98], [r1, 1], [1e-4, 1]], col, { n: 12 });
      const D = t.d;
      for (let i = 0; i < D.length; i += 16) {
        const p = [D[i], D[i + 1], D[i + 2]], n = [D[i + 3], D[i + 4], D[i + 5]];
        for (let k = 0; k < 3; k++) { D[i + k] = m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]; D[i + 3 + k] = m[k] * n[0] + m[4 + k] * n[1] + m[8 + k] * n[2]; }
      }
      for (let i = 0; i < D.length; i++) this.d.push(D[i]);
      return this;
    }
  }

  const capsule = r => { const p = []; for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / 5; p.push([Math.max(1e-4, Math.cos(a)), Math.sin(a) * r]); } for (let i = 0; i <= 5; i++) { const a = Math.PI / 2 * i / 5; p.push([Math.max(1e-4, Math.cos(a)), 1 + Math.sin(a) * r]); } return p; };

  const face = (m, y, z, r, skin) => {
    // eyes and a small smile; everything faces -z
    m.ball(-r * 0.36, y + r * 0.12, z - r * 0.9, r * 0.085, '#2b2230'); m.ball(r * 0.36, y + r * 0.12, z - r * 0.9, r * 0.085, '#2b2230');
    m.ball(0, y - r * 0.1, z - r * 1.0, r * 0.11, skin);
    for (let i = -4; i <= 4; i++) { const a = i / 4 * 0.62; m.ball(Math.sin(a) * r * 0.55, y - r * 0.12 - Math.cos(a) * r * 0.34, z - r * (0.86 - Math.abs(a) * 0.1), r * 0.04, '#8c3a45'); }
    m.ball(-r * 0.58, y - r * 0.2, z - r * 0.7, r * 0.17, '#f0a08c'); m.ball(r * 0.58, y - r * 0.2, z - r * 0.7, r * 0.17, '#f0a08c');
  };

  OP.PROPS = {
    crib(m) {
      const W = '#fff4e4', w = 1.5, d = 0.8;
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) { m.box(x, 0, z, 0.07, 1.05, 0.07, W); m.ball(x, 1.09, z, 0.055, '#ffc21a'); }
      for (const z of [-d / 2, d / 2]) { m.box(0, 0.9, z, w, 0.05, 0.04, W); m.box(0, 0.3, z, w, 0.05, 0.04, W); for (let i = 1; i < 10; i++) m.box(-w / 2 + w * i / 10, 0.33, z, 0.025, 0.6, 0.025, W); }
      for (const x of [-w / 2, w / 2]) { m.box(x, 0.9, 0, 0.04, 0.05, d, W); m.box(x, 0.3, 0, 0.04, 0.05, d, W); for (let i = 1; i < 6; i++) m.box(x, 0.33, -d / 2 + d * i / 6, 0.025, 0.6, 0.025, W); }
      m.box(0, 0.34, 0, w - 0.08, 0.13, d - 0.08, '#8fb7f0'); m.box(0.5, 0.47, 0, 0.34, 0.07, 0.5, '#ffffff');
    },
    chair(m) {
      const C = '#ffe9c9', K = '#c04a30';
      for (const x of [-0.2, 0.2]) { m.box(x, 0, -0.2, 0.045, 0.45, 0.045, C); m.box(x, 0, 0.2, 0.045, 0.98, 0.045, C); }
      m.box(0, 0.45, 0, 0.47, 0.05, 0.47, K);
      for (const y of [0.62, 0.76, 0.9]) m.box(0, y, 0.2, 0.4, 0.07, 0.03, C);
    },
    cake(m) {
      m.lathe([[1e-4, 0], [0.36, 0], [0.36, 0.02], [1e-4, 0.02]], '#ffffff', { n: 32 });
      m.lathe([[0.3, 0.02], [0.3, 0.17], [0.28, 0.19], [1e-4, 0.19]], '#ffd9e2', { n: 32 }); m.lathe([[0.305, 0.08], [0.31, 0.1], [0.305, 0.12]], '#c04a68', { n: 32 });
      const ring = (n, r) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832; const x = Math.cos(a) * r, z = Math.sin(a) * r; m.box(x, 0.19, z, 0.012, 0.09, 0.012, ['#3f8f7d', '#ffc21a', '#ffffff'][i % 3]); m.ball(x, 0.3, z, 0.011, '#ffcf70', { sy: 1.8, mat: 2, n: 6 }); } };
      ring(34, 0.25); ring(26, 0.18); ring(16, 0.11); ring(5, 0.04);
    },
    tripod(m) {
      const K = '#33264d', a = [0, 1.32, 0];
      for (let i = 0; i < 3; i++) { const t = i / 3 * 6.2832 + 0.5; m.tube([Math.cos(t) * 0.42, 0, Math.sin(t) * 0.42], a, 0.016, 0.022, '#b98a4a'); }
      m.box(0, 1.32, 0, 0.12, 0.05, 0.12, K); m.box(0, 1.37, 0.02, 0.26, 0.19, 0.16, K); m.tube([0, 1.465, -0.05], [0, 1.465, -0.17], 0.065, 0.075, '#ff6d8a'); m.box(0.06, 1.56, 0.02, 0.08, 0.04, 0.08, K);
    },
    tree(m) {
      m.tube([0, 0, 0], [0.1, 1.7, 0], 0.1, 0.07, '#8a5a3c');
      const P = '#f2557d';
      [[0.1, 2.2, 0, 0.85], [-0.5, 2.0, 0.3, 0.5], [0.7, 2.0, -0.2, 0.55], [0.2, 2.8, 0.2, 0.55], [0.1, 2.0, -0.6, 0.5]].forEach((b, i) => m.ball(b[0], b[1], b[2], b[3], i % 2 ? '#ff7f9d' : P, { n: 18 }));
    },
    elder(m) {
      const SK = '#e9b99a', HA = '#f4f1ee', CA = '#7a6bb0', TR = '#5b4a5e';
      m.tube([-0.1, 0.05, 0.02], [-0.09, 0.8, 0], 0.075, 0.095, TR); m.tube([0.1, 0.05, 0.02], [0.09, 0.8, 0], 0.075, 0.095, TR);
      m.ball(-0.1, 0.05, -0.05, 0.07, '#7a3b2e', { sz: 1.9 }); m.ball(0.1, 0.05, -0.05, 0.07, '#7a3b2e', { sz: 1.9 });
      m.lathe([[0.17, 0.62], [0.215, 0.66], [0.21, 0.9], [0.195, 1.1], [0.2, 1.24], [0.15, 1.33], [0.06, 1.38]], CA, { sz: 0.72, lean: 0.06, n: 24 });
      m.lathe([[0.065, 1.32], [0.06, 1.42]], SK, { lean: 0.065 });
      const y = 1.5, z = -0.16;
      m.ball(0, y, z, 0.115, SK, { sy: 1.12, n: 24 });
      m.ball(0, y + 0.035, z + 0.028, 0.122, HA, { sy: 1.05, n: 24 }); m.ball(0, y + 0.1, z + 0.12, 0.055, HA);
      face(m, y - 0.005, z, 0.115, SK);
      for (const s of [-1, 1]) { m.tube([s * 0.19, 1.26, -0.09], [s * 0.25, 1.0, -0.1], 0.055, 0.05, CA); m.tube([s * 0.25, 1.0, -0.1], [s * 0.24, 0.84, -0.3], 0.05, 0.042, CA); m.ball(s * 0.24, 0.83, -0.33, 0.045, SK); }
      m.tube([0.25, 0, -0.38], [0.24, 0.86, -0.34], 0.014, 0.016, '#7a4a2c'); m.tube([0.24, 0.86, -0.4], [0.24, 0.86, -0.26], 0.02, 0.02, '#7a4a2c');
    },
    child(m) {
      // a grown-up, sitting; the seat is at y = 0
      const SK = '#e9b99a', HA = '#5a3324', TO = '#f2557d', TR = '#3a56c8';
      for (const s of [-1, 1]) { m.tube([s * 0.1, 0.08, 0], [s * 0.11, 0.07, -0.42], 0.09, 0.075, TR); m.tube([s * 0.11, 0.07, -0.42], [s * 0.11, -0.42, -0.4], 0.075, 0.055, TR); m.ball(s * 0.11, 0.07, -0.42, 0.075, TR); m.ball(s * 0.11, -0.44, -0.46, 0.06, '#fff4e4', { sz: 1.8 }); }
      m.lathe([[0.16, 0.0], [0.19, 0.06], [0.175, 0.25], [0.2, 0.44], [0.16, 0.54], [0.06, 0.6]], TO, { sz: 0.7, n: 24 });
      m.lathe([[0.055, 0.56], [0.055, 0.68]], SK);
      m.ball(0, 0.77, -0.02, 0.12, SK, { sy: 1.12, n: 24 }); m.ball(0, 0.81, 0.012, 0.13, HA, { sy: 1.03, n: 24 }); m.ball(0, 0.7, 0.07, 0.11, HA, { sy: 1.3 });
      face(m, 0.765, -0.02, 0.12, SK);
    },
    limb(m) { m.lathe(capsule(0.12), '#f2557d', { n: 14 }); },
    hand(m) {
      const SK = '#e9b99a';
      m.ball(0, 0, 0, 0.055, SK, { sz: 0.45, sy: 1.1 });
      for (let i = 0; i < 4; i++) m.tube([-0.036 + i * 0.024, 0.03, 0], [-0.042 + i * 0.028, 0.115 - Math.abs(i - 1.4) * 0.012, 0], 0.012, 0.01, SK);
    },
  };

  OP.buildProp = type => { const m = new Mesh(); OP.PROPS[type](m); return new Float32Array(m.d); };

  /* Where the arms of the seated figure go. hide 1: hands over the face. */
  OP.armPose = (base, hide) => {
    const mix = (a, b) => a.map((v, i) => b[i] + (v - b[i]) * hide), out = [];
    for (const s of [-1, 1]) {
      const sh = [s * 0.2, 0.47, -0.01];
      const el = mix([s * 0.24, 0.42, -0.27], [s * 0.35, 0.28, -0.12]);
      const ha = mix([s * 0.055, 0.7, -0.19], [s * 0.42, 0.62, -0.26]);
      out.push({ type: 'limb', m: M.mul(base, M.limb(sh, el, 0.058)) }, { type: 'limb', m: M.mul(base, M.limb(el, ha, 0.047)) });
      const tilt = s * (hide * -0.18 + (1 - hide) * 0.35), c = Math.cos(tilt), q = Math.sin(tilt);
      out.push({ type: 'hand', m: M.mul(base, M.mul(M.move(ha[0], ha[1] + 0.04, ha[2]), [c, -q, 0, 0, q, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])) });
    }
    return out;
  };
})();
