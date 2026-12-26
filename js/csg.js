/*
 * csg.js - convex solids that can be cut by a camera's view and moved.
 *
 * A solid is a list of faces. Each face carries its plane (n, d; inside is
 * n.x <= d) and its corners [x, y, z, u, v]. Cutting a convex solid with a
 * plane leaves a convex solid, so a photograph is just a lot of cutting.
 */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {});
  const EPS = 1e-5;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function finish(s) {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const f of s.faces) for (const p of f.pts) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
    s.min = mn; s.max = mx;
    return s;
  }
  const like = (s, faces) => finish({ faces, col: s.col, mat: s.mat, env: s.env, id: s.id, sec: s.sec });
  const planeUV = (n, p) => { const a = Math.abs(n[0]), b = Math.abs(n[1]), c = Math.abs(n[2]); return a > b && a > c ? [p[2], p[1]] : b > c ? [p[0], p[2]] : [p[0], p[1]]; };

  function box(x0, y0, z0, x1, y1, z1, o) {
    const mn = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], mx = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], faces = [];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const n = [0, 0, 0], u = (a + 1) % 3, v = (a + 2) % 3; n[a] = s;
      const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const p = [0, 0, 0]; p[a] = s > 0 ? mx[a] : mn[a]; p[u] = i ? mx[u] : mn[u]; p[v] = j ? mx[v] : mn[v]; return p.concat(planeUV(n, p)); });
      faces.push({ n, d: s > 0 ? mx[a] : -mn[a], pts, cut: 0 });
    }
    return finish(Object.assign({ faces, col: [0.5, 0.5, 0.5], mat: 1, env: 0 }, o));
  }

  /* Keep the part of s with n.x <= d. Returns s itself, a new solid, or null. */
  function clip(s, n, d, cut) {
    let lo = 1e9, hi = -1e9;
    for (let c = 0; c < 8; c++) { const v = (c & 1 ? s.max[0] : s.min[0]) * n[0] + (c & 2 ? s.max[1] : s.min[1]) * n[1] + (c & 4 ? s.max[2] : s.min[2]) * n[2] - d; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi <= EPS) return s;
    if (lo >= -EPS) return null;
    lo = 1e9; hi = -1e9;
    for (const f of s.faces) for (const p of f.pts) { const v = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi <= EPS) return s;
    if (lo >= -EPS) return null;
    const faces = [], rim = [];
    for (const f of s.faces) {
      const out = [], m = f.pts.length;
      for (let i = 0; i < m; i++) {
        const a = f.pts[i], b = f.pts[(i + 1) % m], da = dot(a, n) - d, db = dot(b, n) - d;
        if (da <= EPS) out.push(a);
        if (Math.abs(da) <= EPS) rim.push(a);
        if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) { const t = da / (da - db), p = a.map((v, k) => v + (b[k] - v) * t); out.push(p); rim.push(p); }
      }
      if (out.length > 2) faces.push({ n: f.n, d: f.d, pts: out, cut: f.cut });
    }
    const uniq = [];
    for (const p of rim) if (!uniq.some(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-4)) uniq.push(p);
    if (uniq.length > 2) {
      const c = [0, 1, 2].map(k => uniq.reduce((a, p) => a + p[k], 0) / uniq.length), x = norm(Math.abs(n[1]) > 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0])), y = cross(n, x);
      const ang = p => { const v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return Math.atan2(dot(v, y), dot(v, x)); };
      uniq.sort((a, b) => ang(a) - ang(b));
      faces.push({ n: n.slice(), d, pts: uniq.map(p => [p[0], p[1], p[2], dot(p, x), dot(p, y)]), cut: cut === undefined ? 1 : cut });
    }
    if (faces.length < 4) return null;
    return like(s, faces);
  }

  /* s cut by a convex volume: what is inside, and the pieces left outside. */
  function split(s, planes) {
    const outside = []; let rest = s;
    for (const [n, d] of planes) {
      const inside = clip(rest, n, d);
      if (inside === rest) continue;
      const out = clip(rest, [-n[0], -n[1], -n[2]], -d);
      if (!inside) return { inside: null, outside: [s] };
      if (out) outside.push(out);
      rest = inside;
    }
    return { inside: rest, outside };
  }

  /* p -> o + x*p0 + y*p1 + z*p2 */
  function transform(s, o, x, y, z) {
    const dir = v => [x[0] * v[0] + y[0] * v[1] + z[0] * v[2], x[1] * v[0] + y[1] * v[1] + z[1] * v[2], x[2] * v[0] + y[2] * v[1] + z[2] * v[2]];
    return like(s, s.faces.map(f => { const n = dir(f.n); return { n, d: f.d + dot(n, o), cut: f.cut, pts: f.pts.map(p => { const q = dir(p); return [q[0] + o[0], q[1] + o[1], q[2] + o[2], p[3], p[4]]; }) }; }));
  }
  /* Stretch along the axes. Planes stay planes, so a solid stays a solid. */
  function scale(s, k) { return like(s, s.faces.map(f => { const n = norm([f.n[0] / k[0], f.n[1] / k[1], f.n[2] / k[2]]), pts = f.pts.map(p => [p[0] * k[0], p[1] * k[1], p[2] * k[2], p[3], p[4]]); return { n, d: dot(n, pts[0]), cut: f.cut, pts }; })); }
  const shift = (s, o) => (o[0] || o[1] || o[2] ? transform(s, o, [1, 0, 0], [0, 1, 0], [0, 0, 1]) : s);

  function fromPlanes(planes, o) {
    let s = box(-400, -400, -400, 400, 400, 400, o);
    for (const [n, d] of planes) { s = clip(s, n, d, 0); if (!s) return null; }
    s.faces = s.faces.filter(f => Math.abs(f.d) < 399.9 || f.n.every(v => v !== 1 && v !== -1));
    return finish(s);
  }

  /* Everything a solid touches while it travels from a to b: motion made
     solid. Exact for boxes that move inside a coordinate plane. */
  function sweep(s, a, b) {
    const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], base = shift(s, a);
    if (Math.hypot(...v) < 1e-4) return base;
    const pts = []; for (const f of base.faces) for (const p of f.pts) pts.push(p, [p[0] + v[0], p[1] + v[1], p[2] + v[2]]);
    const reach = n => pts.reduce((m, p) => Math.max(m, dot(n, p)), -1e9), planes = base.faces.map(f => [f.n, reach(f.n)]);
    for (const e of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const c = cross(v, e); if (Math.hypot(...c) < 1e-4) continue; const n = norm(c), m = n.map(q => -q); planes.push([n, reach(n)], [m, reach(m)]); }
    return fromPlanes(planes, { col: s.col, mat: s.mat, env: s.env, id: s.id });
  }

  LT.CSG = { box, clip, split, transform, scale, shift, sweep, fromPlanes, dot, cross, norm };
})();
