/*
 * sim.js - the rules. No rendering, no DOM.
 *
 * The world has two kinds of matter. Stone does not take light: film cannot
 * hold it and nothing cuts it. LIT things can be photographed.
 *
 * A photograph is a piece of the lit world, kept relative to the camera, plus
 * the whole state of things at that instant. Put it down, and the place comes
 * to you. Step into it, and you go to its moment.
 */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {}), C = LT.CSG, { dot } = C;
  const T = 0.62;                       // half width of the picture at distance 1
  const NEAR = 0.15, FAR = 70, POCKET = 5;
  const HX = 0.3, HY = 0.875, EYE = 1.6, LOW_HY = 0.55, LOW_EYE = 0.95, ZOOM = 4, STEP = 0.45, SPEED = 5.5, FAST = 9.5, AIR = 20, AIRCAP = 1, JUMP = 7.4, G = 20, WALKABLE = 0.62;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function basis(yaw, pitch, roll) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = C.cross(r, f);
    if (!roll) return { f, r, u };
    const c = Math.cos(roll), s = Math.sin(roll);
    return { f, r: r.map((v, i) => v * c + u[i] * s), u: u.map((v, i) => v * c - r[i] * s) };
  }
  /* The picture's view: four sides, a near and a far plane. */
  function viewPlanes(e, b, zoom) {
    const W = T / (zoom || 1);
    const mk = n => { n = C.norm(n); return [n, dot(n, e)]; }, mix = (a, k) => a.map((v, i) => v * k - b.f[i] * W);
    const back = b.f.map(v => -v);
    return [mk(mix(b.r, 1)), mk(mix(b.r, -1)), mk(mix(b.u, 1)), mk(mix(b.u, -1)), [back, dot(back, e) - NEAR], [b.f.slice(), dot(b.f, e) + FAR]];
  }

  /* ---------- things that move: keyframes [time, x, y, z] ---------- */
  function where(m, t) {
    const k = m.keys, P = m.period; let q = P ? ((t % P) + P) % P : t;
    if (q <= k[0][0]) return [k[0][1], k[0][2], k[0][3]];
    for (let i = 1; i < k.length; i++) if (q <= k[i][0]) { const a = k[i - 1], b = k[i], s = (q - a[0]) / (b[0] - a[0] || 1); return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s]; }
    const l = k[k.length - 1]; return [l[1], l[2], l[3]];
  }
  /* The solid trail left while the shutter is open. */
  function trail(m, t0, t1) {
    const out = []; let marks = [t0, t1];
    for (const k of m.keys) if (m.period) { for (let c = Math.floor(t0 / m.period); c <= Math.ceil(t1 / m.period); c++) { const t = k[0] + c * m.period; if (t > t0 && t < t1) marks.push(t - 1e-6, t + 1e-6); } } else if (k[0] > t0 && k[0] < t1) marks.push(k[0]);
    marks.sort((a, b) => a - b); const seen = new Set();
    for (let i = 1; i < marks.length; i++) {
      const a = where(m, marks[i - 1] + 1e-7), b = where(m, marks[i]), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (l > 60) continue; // a jump cut, not a movement
      const key = [...a, ...b].map(v => v.toFixed(1)).join(), yek = [...b, ...a].map(v => v.toFixed(1)).join(); if (seen.has(key) || seen.has(yek)) continue; seen.add(key);
      for (const s of m.solids) { const w = C.sweep(s, a, b); if (w) out.push(w); }
    }
    if (!out.length) { const p = where(m, t0); for (const s of m.solids) out.push(C.shift(s, p)); }
    return out;
  }

  class Sim {
    constructor(level) {
      this.level = level;
      this.can = Object.assign({ enter: false, bulb: false, lens: false, negative: false }, level.can);
      this.events = []; this.photos = []; this.stack = []; this.serial = 0;
      const s = level.start;
      this.pos = [s[0], s[1], s[2]]; this.yaw = s[3] || 0; this.pitch = s[4] || 0; this.vel = [0, 0, 0]; this.low = false; this.hy = HY; this.roll = 0; this.zoom = 1;
      this.st = { lit: { now: level.lit.now.slice(), then: level.lit.then.slice() }, lights: { now: level.lights.now.slice(), then: level.lights.then.slice() }, dead: new Set(), era: 'now', t: 0, section: 0 };
      this.grounded = false; this.coyote = 0; this.want = 0; this.time = 0; this.exposing = null; this.done = false; this.shots = 0;
      this.safe = this.pos.slice(); this.version = 1; this.check = this.mark();
    }
    emit(name, data) { this.events.push({ name, data }); }
    eye() { return [this.pos[0], this.pos[1] + (this.low ? LOW_EYE : EYE), this.pos[2]]; }
    setZoom(z) { this.zoom = clamp(z, 1, ZOOM); }
    other() { return this.st.era === 'now' ? 'then' : 'now'; }
    copy(st) { return { lit: { now: st.lit.now, then: st.lit.then }, lights: { now: st.lights.now, then: st.lights.then }, dead: new Set(st.dead), era: st.era, t: st.t, section: st.section }; }
    mark() { return { st: this.copy(this.st), pos: this.pos.slice(), yaw: this.yaw, pitch: this.pitch, low: this.low, safe: this.safe.slice() }; }
    recall(m, keep) { const sec = this.st.section; this.st = this.copy(m.st); if (keep) this.st.section = sec; this.pos = m.pos.slice(); this.yaw = m.yaw; this.pitch = m.pitch; this.low = m.low; this.hy = m.low ? LOW_HY : HY; this.vel = [0, 0, 0]; this.want = 0; this.safe = m.safe.slice(); this.grounded = true; this.version++; }

    /* ---------- what is solid right now ---------- */
    blackHere(b, era) { return (!b.era || b.era === (era || this.st.era)) && (b.seal === undefined || this.st.section > b.seal) && (b.until === undefined || this.st.section <= b.until); }
    /* What was put down in 1989 is still here. It has only gone hard. */
    hard(era) {
      if (era !== 'now') return []; const then = this.st.lit.then; if (this.hardOf === then) return this.hardL;
      this.hardOf = then; return (this.hardL = then.filter(s => s.id === 'old').map(s => Object.assign({}, s, { mat: 0, col: LT.STONE || [0.02, 0.02, 0.03], env: 0 })));
    }
    solids() {
      const out = [], L = this.level, st = this.st;
      for (const b of L.black) if (this.blackHere(b)) out.push({ b, o: null });
      for (const b of this.hard(st.era)) out.push({ b, o: null });
      for (const b of st.lit[st.era]) out.push({ b, o: null });
      for (const m of L.movers) if (!st.dead.has(m) && (!m.era || m.era === st.era)) { const o = where(m, st.t); for (const b of m.solids) out.push({ b, o, m }); }
      return out;
    }

    /* Sweep the player's box from a to b (Quake style: move the planes out by
       the box, then trace a point). */
    trace(a, b, list) {
      const res = { f: 1, n: null, m: null, stuck: false };
      const hy = this.hy, c0 = [a[0], a[1] + hy, a[2]], c1 = [b[0], b[1] + hy, b[2]], h = [HX, hy, HX];
      const lo = [0, 1, 2].map(k => Math.min(c0[k], c1[k]) - h[k] - 0.05), hi = [0, 1, 2].map(k => Math.max(c0[k], c1[k]) + h[k] + 0.05);
      for (const s of list) {
        const br = s.b, o = s.o;
        const ox = o ? o[0] : 0, oy = o ? o[1] : 0, oz = o ? o[2] : 0;
        if (br.min[0] + ox > hi[0] || br.max[0] + ox < lo[0] || br.min[1] + oy > hi[1] || br.max[1] + oy < lo[1] || br.min[2] + oz > hi[2] || br.max[2] + oz < lo[2]) continue;
        let enter = -1e9, leave = 1, nor = null, outs = false, miss = false;
        const plane = (nx, ny, nz, d) => {
          const e = d + Math.abs(nx) * h[0] + Math.abs(ny) * h[1] + Math.abs(nz) * h[2] + nx * ox + ny * oy + nz * oz;
          const d0 = nx * c0[0] + ny * c0[1] + nz * c0[2] - e, d1 = nx * c1[0] + ny * c1[1] + nz * c1[2] - e;
          if (d0 > -0.002) { outs = true; if (d1 >= d0 - 1e-9) { miss = true; return; } } else if (d1 <= 0) return;
          if (d0 > d1) { const f = (d0 - 0.001) / (d0 - d1); if (f > enter) { enter = f; nor = [nx, ny, nz]; } } else { const f = (d0 + 0.001) / (d0 - d1); if (f < leave) leave = f; }
        };
        for (const f of br.faces) { plane(f.n[0], f.n[1], f.n[2], f.d); if (miss) break; }
        if (!miss) for (let k = 0; k < 3 && !miss; k++) { plane(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0, br.max[k]); if (!miss) plane(k === 0 ? -1 : 0, k === 1 ? -1 : 0, k === 2 ? -1 : 0, -br.min[k]); }
        if (miss) continue;
        if (!outs) { res.stuck = s; continue; } // already inside: never a cage
        if (nor && enter < leave && enter < res.f) { res.f = Math.max(0, enter); res.n = nor; res.m = s.m || null; res.s = s; }
      }
      return res;
    }
    blocked(p, list) { return this.trace(p, p, list || this.solids()).stuck; }

    /* ---------- walking ---------- */
    slide(p, v, dt, list) {
      let left = dt; p = p.slice(); v = v.slice(); let hit = false; const planes = [];
      for (let i = 0; i < 4 && left > 1e-5; i++) {
        const q = [p[0] + v[0] * left, p[1] + v[1] * left, p[2] + v[2] * left], tr = this.trace(p, q, list);
        for (let k = 0; k < 3; k++) p[k] += (q[k] - p[k]) * tr.f;
        if (tr.f >= 1) break;
        hit = true; left *= 1 - tr.f; planes.push(tr.n);
        for (const n of planes) { const into = dot(v, n); if (into < 0) for (let k = 0; k < 3; k++) v[k] -= n[k] * into; }
        if (planes.length > 1 && planes.some(n => dot(v, n) < -1e-3)) { const c = C.norm(C.cross(planes[0], planes[1])), s = dot(c, v); v = c.map(e => e * s); }
      }
      return { p, v, hit };
    }

    /* On the ground: quick to start, quick to stop. In the air: the rule from
       Quake and Counter-Strike. A push counts only along its own direction, so
       a sideways key and a turn of the view the same way bend the jump and add
       speed. Jump again as you land and the ground never gets to slow you. */
    drive(dt, wx, wz, ahead, leap) {
      const v = this.vel, was = Math.hypot(v[0], v[2]), w = Math.hypot(wx, wz), lean = k => { v[0] += (wx - v[0]) * k; v[2] += (wz - v[2]) * k; };
      if (this.grounded && !leap) { lean(1 - Math.exp(-dt * (was > SPEED * 1.05 ? 7 : 14))); return; }
      if (w < 0.01) return; // let go and you keep flying
      if (was < SPEED * 1.02 && (ahead || was < 2.5)) { lean(1 - Math.exp(-dt * 5)); return; }
      const x = wx / w, z = wz / w, add = Math.min(AIRCAP - (v[0] * x + v[2] * z), AIR * dt); if (add <= 0) return;
      v[0] += x * add; v[2] += z * add; const now = Math.hypot(v[0], v[2]), top = Math.max(FAST, was); if (now > top) { v[0] *= top / now; v[2] *= top / now; }
    }

    walk(dt, inp) {
      const list = this.solids(); let f = clamp(inp.f || 0, -1, 1), r = clamp(inp.r || 0, -1, 1); const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
      if (inp.low && !this.low) { this.low = true; this.hy = LOW_HY; } else if (!inp.low && this.low) { this.hy = HY; if (this.blocked(this.pos, list)) this.hy = LOW_HY; else this.low = false; }
      if (this.low && this.grounded) { f *= 0.5; r *= 0.5; }
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), wx = (sy * f + cy * r) * SPEED, wz = (-cy * f + sy * r) * SPEED;
      if (inp.jump) this.want = 0.14; else if (inp.hop && this.grounded) this.want = Math.max(this.want, dt * 2); this.want -= dt; this.coyote = this.grounded ? 0.1 : this.coyote - dt;
      const leap = this.want > 0 && this.coyote > 0; this.drive(dt, wx, wz, Math.abs(f) > 0.3, leap);
      let jumped = false;
      if (leap) { this.vel[1] = JUMP; this.want = 0; this.coyote = 0; this.grounded = false; jumped = true; this.emit('jump'); }
      // carried by whatever we stand on
      if (this.grounded && this.ride) { const a = where(this.ride, this.st.t - dt), b = where(this.ride, this.st.t), q = [0, 1, 2].map(i => this.pos[i] + b[i] - a[i]); if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1 && !this.st.dead.has(this.ride)) { const tr = this.trace(this.pos, q, list.filter(s => s.m !== this.ride)); this.pos = this.pos.map((v, i) => v + (q[i] - v) * tr.f); } }
      const was = this.grounded, start = this.pos.slice();
      if (!was || jumped) this.vel[1] = Math.max(-30, this.vel[1] - G * dt);
      const flat = [this.vel[0], was && !jumped ? 0 : this.vel[1], this.vel[2]];
      let a = this.slide(this.pos, flat, dt, list);
      if ((was || this.vel[1] <= 0.5) && !jumped && a.hit) for (const H of [STEP, STEP * 0.5, STEP * 0.2]) { // the same thing, a little higher
        const up = this.trace(this.pos, [this.pos[0], this.pos[1] + H, this.pos[2]], list), q = [this.pos[0], this.pos[1] + H * up.f, this.pos[2]];
        const b = this.slide(q, [flat[0], 0, flat[2]], dt, list), dn = this.trace(b.p, [b.p[0], b.p[1] - H * up.f - 0.02, b.p[2]], list);
        if (dn.f < 1 && dn.n[1] > WALKABLE) { const y = b.p[1] - (H * up.f + 0.02) * dn.f, da = Math.hypot(a.p[0] - start[0], a.p[2] - start[2]), db = Math.hypot(b.p[0] - start[0], b.p[2] - start[2]); if (db > da + 1e-4) { a = { p: [b.p[0], y, b.p[2]], v: [b.v[0], was ? 0 : this.vel[1], b.v[2]], hit: true }; break; } }
      }
      this.pos = a.p;
      if (was && !jumped) { this.vel[0] = a.v[0]; this.vel[2] = a.v[2]; } else this.vel = a.v;
      // ground
      const reach = was && !jumped ? 0.42 : 0.03, dn = this.vel[1] > 0.1 ? { f: 1 } : this.trace(this.pos, [this.pos[0], this.pos[1] - reach, this.pos[2]], list);
      if (dn.f < 1 && dn.n[1] > WALKABLE) { this.pos[1] -= reach * dn.f; if (!was) this.emit('land', this.vel[1]); this.grounded = true; this.vel[1] = 0; this.ride = dn.m; this.floor = dn.s; } else { this.grounded = false; this.ride = null; if (was && !jumped) this.vel[1] = 0; }
      if (this.grounded && !this.ride && this.floor && !this.floor.b.cutaway && this.floor.b.mat === 0) { const b = this.floor.b, m = 0.4; if (this.pos[0] - m > b.min[0] && this.pos[0] + m < b.max[0] && this.pos[2] - m > b.min[2] && this.pos[2] + m < b.max[2]) this.safe = this.pos.slice(); }
      return Math.hypot(this.pos[0] - start[0], this.pos[2] - start[2]);
    }

    step(dt, inp) {
      if (this.done) return 0;
      this.time += dt; this.st.t += dt;
      let moved = 0;
      if (this.exposing) { this.exposing.len += dt; } else moved = this.walk(dt, inp || {});
      const L = this.level, p = this.pos;
      if (p[1] < L.killY) { this.pos = this.safe.slice(); this.vel = [0, 0, 0]; this.want = this.coyote = 0; this.emit('fell'); }
      const next = L.sections[this.st.section + 1];
      if (next && this.st.era === 'now' && next.at(p)) { this.st.section++; this.st.t = 0; this.safe = next.door.slice(); this.photos = []; this.stack = []; this.version++; this.check = this.mark(); this.emit('scan', this.st.section); }
      const x = L.exit; if (x && this.st.era === 'now' && Math.abs(p[0] - x[0]) < 1.1 && Math.abs(p[2] - x[2]) < 0.6 && Math.abs(p[1] - x[1]) < 1.5) { this.done = true; this.emit('exit'); }
      return moved;
    }

    /* ---------- the camera ---------- */
    /* Can any part of s be seen past the black structure? */
    visible(s, e, era, planes) {
      const hard = this.hard(era), W = this.walls, walls = W && W.k === era + this.st.section && W.h === hard ? W.l : (this.walls = { k: era + this.st.section, h: hard, l: this.level.black.filter(b => this.blackHere(b, era)).concat(hard) }).l;
      const c = [0, 1, 2].map(k => (s.min[k] + s.max[k]) / 2), pts = [c];
      for (const f of s.faces) { const m = [0, 1, 2].map(k => f.pts.reduce((a, p) => a + p[k], 0) / f.pts.length); pts.push(m); for (const p of f.pts) pts.push([0, 1, 2].map(k => p[k] + (m[k] - p[k]) * 0.04), [0, 1, 2].map(k => (p[k] + m[k]) / 2)); }
      return pts.some(p => {
        if (planes && planes.some(([n, d]) => dot(n, p) > d + 1e-3)) return false;
        const d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
        return !walls.some(w => { let t0 = 0, t1 = 0.995; for (const f of w.faces) { const a = f.d - dot(f.n, e), b = dot(f.n, d); if (Math.abs(b) < 1e-9) { if (a < 0) return false; } else { const t = a / b; if (b < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; } if (t0 >= t1) return false; } return t1 - t0 > 1e-4; });
      });
    }

    press(lens) { // the shutter opens
      if (this.exposing || this.done) return false;
      if (this.photos.length >= POCKET) { this.emit('full'); return false; }
      this.exposing = { t: this.st.t, len: 0, lens: !!(lens && this.can.lens) };
      return true;
    }
    release(negative) {
      const x = this.exposing; if (!x) return null; this.exposing = null;
      const era = x.lens ? this.other() : this.st.era, len = this.can.bulb ? x.len : 0;
      const e = this.eye(), zoom = this.zoom, b = basis(this.yaw, this.pitch, this.roll), planes = viewPlanes(e, b, zoom), st = this.st;
      // A close-up makes things wider and taller, never nearer. World to camera space: rows of the basis
      const X = [b.r[0], b.u[0], b.f[0]], Y = [b.r[1], b.u[1], b.f[1]], Z = [b.r[2], b.u[2], b.f[2]], o = [-dot(b.r, e), -dot(b.u, e), -dot(b.f, e)];
      const here = s => s.sec === undefined || s.sec === st.section, take = [], keep = s => { if (!here(s)) return; const c = C.split(s, planes).inside; if (c && this.visible(c, e, era)) take.push(C.scale(C.transform(c, o, X, Y, Z), [zoom, zoom, 1])); };
      st.lit[era].forEach(keep);
      const trails = [];
      for (const m of this.level.movers) if (!m.black && here(m) && !st.dead.has(m) && (!m.era || m.era === era)) for (const s of trail(m, len > 0.12 ? x.t : st.t, st.t)) { trails.push(s); keep(s); }
      const lights = st.lights[era].filter(l => planes.every(([n, d]) => dot(n, l.p) <= d) && l.lit).map(l => Object.assign({}, l, { p: [(dot(b.r, l.p) + o[0]) * zoom, (dot(b.u, l.p) + o[1]) * zoom, dot(b.f, l.p) + o[2]] }));
      const m = this.mark(); m.st.era = era;
      const ph = { id: ++this.serial, solids: take, lights, negative: !!(negative && this.can.negative), era, state: m, pose: { e, yaw: this.yaw, pitch: this.pitch, roll: this.roll, zoom }, len, trails, t: st.t };
      this.photos.push(ph); this.shots++; this.emit('shot', ph);
      return ph;
    }

    /* What the open shutter has gathered so far, for the viewfinder. */
    gathering() { const x = this.exposing; if (!x || !this.can.bulb || x.len < 0.12) return null; const era = x.lens ? this.other() : this.st.era, out = []; for (const m of this.level.movers) if (!m.black && !this.st.dead.has(m) && (!m.era || m.era === era)) out.push(...trail(m, x.t, this.st.t)); return out; }

    save() { this.stack.push({ m: this.mark(), photos: this.photos.slice() }); if (this.stack.length > 40) this.stack.shift(); }
    undo() { const s = this.stack.pop(); if (!s) { this.emit('nothing'); return false; } this.recall(s.m); this.photos = s.photos; this.emit('undo'); return true; }
    /* Undo works after this too: R sits next to the keys you walk with. */
    restart() { this.exposing = null; this.save(); this.recall(this.check); this.photos = []; this.emit('restart'); }
    drop(i) { if (!this.photos[i]) return; this.save(); this.photos = this.photos.slice(); const p = this.photos.splice(i, 1)[0]; if (p) this.emit('drop', p); }

    /* Put the picture down, turned by an angle: this part of the world
       becomes that one. */
    place(i, roll) {
      const ph = this.photos[i]; if (!ph) return false;
      const st = this.st, era = st.era, e = this.eye(), b = basis(this.yaw, this.pitch, roll || 0), planes = viewPlanes(e, b);
      const add = ph.solids.map(s => Object.assign(C.transform(s, e, b.r, b.u, b.f), { id: era === 'then' ? 'old' : undefined, sec: st.section })), here = s => s.sec === undefined || s.sec === st.section, next = [];
      if (ph.negative) {
        const cutters = add.map(s => s.faces.map(f => [f.n, f.d]));
        let work = st.lit[era];
        for (const c of cutters) { const out = []; for (const s of work) { if (!here(s)) { out.push(s); continue; } const r = C.split(s, c); if (r.inside) out.push(...r.outside); else out.push(s); } work = out; }
        next.push(...work);
      } else {
        for (const s of st.lit[era]) { if (!here(s)) { next.push(s); continue; } const r = C.split(s, planes); if (r.inside && this.visible(r.inside, e, era)) next.push(...r.outside); else next.push(s); }
        const list = add.map(s => ({ b: s, o: null })); if (this.blocked(this.pos, list)) { this.emit('crowded'); return false; }
        next.push(...add);
      }
      this.save();
      const lit = { now: st.lit.now, then: st.lit.then }; lit[era] = next.filter(s => Math.max(s.max[0] - s.min[0], s.max[1] - s.min[1], s.max[2] - s.min[2]) > 0.02); st.lit = lit;
      if (!ph.negative) {
        const inside = p => planes.every(([n, d]) => dot(n, p) <= d);
        st.dead = new Set(st.dead);
        for (const m of this.level.movers) { if (m.black || !here(m) || st.dead.has(m) || (m.era && m.era !== era)) continue; const s = C.shift(m.solids[0], where(m, st.t)); if (inside([0, 1, 2].map(k => (s.min[k] + s.max[k]) / 2)) && this.visible(s, e, era)) st.dead.add(m); }
        const ls = st.lights[era].filter(l => !(l.lit && inside(l.p))).concat(ph.lights.map(l => Object.assign({}, l, { p: [0, 1, 2].map(k => e[k] + b.r[k] * l.p[0] + b.u[k] * l.p[1] + b.f[k] * l.p[2]) })));
        st.lights = { now: st.lights.now, then: st.lights.then }; st.lights[era] = ls;
      }
      this.photos.splice(i, 1); this.version++; this.ride = null;
      this.emit('place', { photo: ph, planes, e, yaw: this.yaw, pitch: this.pitch }); return true;
    }

    /* Step into the picture: this moment becomes that one. What is in the
       pocket stays in the pocket. */
    enter(i) {
      const ph = this.photos[i]; if (!ph || !this.can.enter) return false;
      this.save(); this.recall(ph.state); this.emit('enter', ph); return true;
    }
  }

  LT.Sim = Sim; Object.assign(LT, { basis, where, clamp, K: { T, NEAR, FAR, POCKET, EYE, HX, HY, SPEED, FAST, ZOOM } });
})();
