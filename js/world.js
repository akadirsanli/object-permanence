/*
 * world.js - the rules of the game, with no rendering and no DOM.
 *
 * Eyes open:   an ordinary world made of axis-aligned boxes.
 * Eyes closed: only the surfaces that were visible at the instant the eyes
 *              closed exist, as infinitely thin films. Anything out of frame,
 *              facing away, or hidden behind something else is not there.
 *              Glass is never remembered, because nobody ever sees glass.
 */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});

  const R = 0.3;            // player radius
  const HEIGHT = 1.75;
  const EYE = 1.6;
  const STEP = 0.45;        // highest ledge that can simply be walked onto
  const MANTLE = 0.8;       // more forgiving ledge while drifting in the dark
  const SPEED = 4.2;
  const G_OPEN = 14;
  const G_DARK = 2.4;       // falling is slow in the dark
  const V_OPEN = 22;
  const V_DARK = 5;
  const FELT_RADIUS = 2.3;  // the ground under your feet is felt, not seen
  const DARK_FALL = 16;
  const CELL = 0.5;         // forgetting happens in cells of this size

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* Same integer hash as in the shaders, so sight and touch agree. */
  function cellHash(x, y, z) {
    const f = v => Math.floor((v + 0.13) / CELL) | 0;
    let h = Math.imul(f(x), 374761393) ^ Math.imul(f(y), 668265263) ^ Math.imul(f(z), 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0 & 0xffff) / 65535;
  }

  /* First-hit test of the segment eye -> p against a box, returns entry t or 2. */
  function segBox(e, dx, dy, dz, b) {
    let t0 = -1e9, t1 = 1e9, a, c, s;
    const mn = b.min, mx = b.max;
    if (Math.abs(dx) < 1e-9) { if (e[0] <= mn[0] || e[0] >= mx[0]) return 2; }
    else { s = 1 / dx; a = (mn[0] - e[0]) * s; c = (mx[0] - e[0]) * s; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
    if (Math.abs(dy) < 1e-9) { if (e[1] <= mn[1] || e[1] >= mx[1]) return 2; }
    else { s = 1 / dy; a = (mn[1] - e[1]) * s; c = (mx[1] - e[1]) * s; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
    if (Math.abs(dz) < 1e-9) { if (e[2] <= mn[2] || e[2] >= mx[2]) return 2; }
    else { s = 1 / dz; a = (mn[2] - e[2]) * s; c = (mx[2] - e[2]) * s; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
    if (t1 <= t0 || t0 <= 0) return 2;
    return t0;
  }

  function basis(yaw, pitch) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { f, r, u };
  }

  class Sim {
    constructor(level, view) {
      this.level = level;
      this.view = view || { tanX: Math.tan(35 * Math.PI / 180) * 16 / 9, tanY: Math.tan(35 * Math.PI / 180) };
      const s = level.start;
      this.pos = [s[0], s[1], s[2]];
      this.yaw = s[3] || 0;
      this.pitch = s[4] || 0;
      this.vy = 0;
      this.grounded = true;
      this.closed = false;
      this.wantOpen = false;
      this.snap = null;
      this.t = 0;
      this.closedTime = 0;
      this.walked = 0;
      this.darkWalk = 0;
      this.safe = this.pos.slice();
      this.safeYaw = this.yaw;
      this.done = false;
      this.events = [];
      this.aligned = -1;
      // live state of anything that moves
      for (const b of level.boxes) { b.off = [0, 0, 0]; b.gone = false; b.s = 0; b.base = b.base || { min: b.min.slice(), max: b.max.slice() }; b.min = b.base.min.slice(); b.max = b.base.max.slice(); }
      this.updateMovers(0);
    }

    emit(name, data) { this.events.push({ name, data }); }
    eye() { return [this.pos[0], this.pos[1] + EYE, this.pos[2]]; }

    /* ---------- moving things ---------- */
    updateMovers(dt) {
      for (const g of this.level.shy || []) {
        const near = g.zone(this.pos);
        const n = g.boxes.length;
        g.k = g.k === undefined ? 0 : g.k;
        const speed = g.speed || 1.6;
        g.k = clamp(g.k + (near ? 1 : -1) * dt * speed, 0, 1);
        g.moving = g.k > 0 && g.k < 1;
        g.boxes.forEach((b, i) => {
          const lag = n > 1 ? (i / (n - 1)) * 0.5 : 0;
          let s = clamp((g.k - lag) / (1 - (n > 1 ? 0.5 : 0)), 0, 1);
          b.s = s;
          s = s * s * (3 - 2 * s);
          if (g.mode === 'gate') b.off = [0, (1 - s) * g.lift, 0];
          else { b.off = [0, -s * s * 16, 0]; b.gone = s > 0.97; }
          for (let a = 0; a < 3; a++) { b.min[a] = b.base.min[a] + b.off[a]; b.max[a] = b.base.max[a] + b.off[a]; }
        });
      }
    }

    /* ---------- the moment the eyes close ---------- */
    alignment() {
      const list = this.level.illusions || [];
      const e = this.eye();
      let best = -1;
      list.forEach((il, i) => {
        const d = Math.hypot(e[0] - il.eye[0], e[1] - il.eye[1], e[2] - il.eye[2]);
        il.dist = d;
        if (d < il.r) {
          const b = basis(this.yaw, this.pitch), v = [il.look[0] - e[0], il.look[1] - e[1], il.look[2] - e[2]];
          const z = v[0] * b.f[0] + v[1] * b.f[1] + v[2] * b.f[2];
          if (z > 0.6 * Math.hypot(v[0], v[1], v[2])) best = i;
        }
      });
      return best;
    }

    close() {
      if (this.closed || this.done) return false;
      const { f, r, u } = basis(this.yaw, this.pitch);
      const il = this.alignment();
      const boxes = [];
      for (const b of this.level.boxes) {
        if (b.kind === 'glass' || b.gone || b.far) continue;
        if (b.shard !== undefined && b.shard === il) continue;
        boxes.push({ min: b.min.slice(), max: b.max.slice(), ghost: b.kind === 'ghost' });
      }
      if (il >= 0) for (const b of this.level.illusions[il].solid) boxes.push({ min: b.min.slice(), max: b.max.slice() });
      if (this.level.mirrorZ !== undefined) {
        const z = 2 * this.level.mirrorZ - this.pos[2], x = this.pos[0], y = this.pos[1];
        boxes.push({ min: [x - 0.2, y, z - 0.15], max: [x + 0.2, y + 1.62, z + 0.15], ghost: true });
      }
      // glass under the feet cannot be felt either
      let felt = null;
      if (this.grounded) {
        const g = this.groundOpen(this.pos[1] + 0.05, this.pos[1] - 0.1);
        if (g && g.box.kind !== 'glass') felt = [this.pos[0], this.pos[1], this.pos[2]];
      }
      this.snap = {
        eye: this.eye(), f, r, u, tanX: this.view.tanX, tanY: this.view.tanY,
        yaw: this.yaw, pitch: this.pitch, t: this.t, boxes, felt, illusion: il,
        offs: this.level.boxes.map(b => ({ off: b.off.slice(), gone: b.gone })),
        from: this.pos.slice(), mirrorX: this.pos.slice(), mirrorYaw: this.yaw,
        erode: this.level.erode || null,
      };
      this.closed = true;
      this.wantOpen = false;
      this.trust = false;
      this.darkWalk = 0;
      this.emit('close', il);
      return true;
    }

    /* Ask to open. If something real occupies this spot, the eyes stay shut
       until the way is clear. */
    open() { if (this.closed) { this.wantOpen = true; this.tryOpen(true); } }

    tryOpen(first) {
      const fit = this.fit(this.pos);
      if (fit) {
        this.pos = fit;
        this.closed = false;
        this.wantOpen = false;
        this.snap = null;
        if (this.vy < -6) this.vy = -6;
        this.emit('open');
      } else if (first) this.emit('stuck');
    }

    /* ---------- was this point of this surface seen? ---------- */
    seen(px, py, pz, nx, ny, nz) {
      const s = this.snap, e = s.eye;
      const dx = px - e[0], dy = py - e[1], dz = pz - e[2];
      if (nx * dx + ny * dy + nz * dz >= -1e-6) return false;
      const z = dx * s.f[0] + dy * s.f[1] + dz * s.f[2];
      if (z < 0.02) return false;
      if (Math.abs(dx * s.r[0] + dy * s.r[1] + dz * s.r[2]) > z * s.tanX) return false;
      if (Math.abs(dx * s.u[0] + dy * s.u[1] + dz * s.u[2]) > z * s.tanY) return false;
      if (s.erode) {
        const age = this.t - s.t;
        if (age > s.erode[0] + s.erode[1] * cellHash(px, py, pz)) return false;
      }
      for (const b of s.boxes) if (segBox(e, dx, dy, dz, b) < 0.9995) return false;
      return true;
    }

    felt(x, y, z) {
      const d = this.snap.felt;
      return !!d && Math.abs(y - d[1]) < 0.12 && Math.hypot(x - d[0], z - d[2]) < FELT_RADIUS;
    }

    /* ---------- standing ---------- */
    groundOpen(top, bottom) {
      let best = null;
      const p = this.pos, r = R * 0.75;
      for (const b of this.level.boxes) {
        if (b.kind === 'ghost' || b.gone || b.far) continue;
        const y = b.max[1];
        if (y > top || y < bottom || (best && y <= best.y)) continue;
        if (p[0] + r <= b.min[0] || p[0] - r >= b.max[0] || p[2] + r <= b.min[2] || p[2] - r >= b.max[2]) continue;
        best = { y, box: b };
      }
      return best;
    }

    groundDark(top, bottom) {
      const p = this.pos, r = 0.2;
      let best = null;
      if (this.trust) return p[1] <= 0.3 ? { y: 0 } : null;
      const pts = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]];
      for (const b of this.snap.boxes) {
        if (b.ghost) continue;
        const y = b.max[1];
        if (y > top || y < bottom || (best && y <= best.y)) continue;
        if (p[0] + r <= b.min[0] || p[0] - r >= b.max[0] || p[2] + r <= b.min[2] || p[2] - r >= b.max[2]) continue;
        let n = 0, centre = false;
        for (let i = 0; i < 5; i++) {
          const x = p[0] + pts[i][0], z = p[2] + pts[i][1];
          if (x < b.min[0] || x > b.max[0] || z < b.min[2] || z > b.max[2]) continue;
          if (this.felt(x, y, z) || this.seen(x, y, z, 0, 1, 0)) { n++; if (!i) centre = true; }
        }
        if (centre || n >= 2) best = { y };
      }
      return best;
    }

    /* ---------- walking ---------- */
    moveOpen(ax, d) {
      const o = ax === 0 ? 2 : 0, p = this.pos, s = Math.sign(d);
      let to = p[ax] + d;
      for (const b of this.level.boxes) {
        if (b.kind === 'ghost' || b.gone || b.far) continue;
        if (b.max[1] <= p[1] + STEP || b.min[1] >= p[1] + HEIGHT) continue;
        if (p[o] + R <= b.min[o] || p[o] - R >= b.max[o]) continue;
        const plane = s > 0 ? b.min[ax] : b.max[ax];
        const was = p[ax] + s * R, now = to + s * R;
        if ((was - plane) * s <= 1e-4 && (now - plane) * s > 0) to = plane - s * (R + 1e-3);
      }
      p[ax] = to;
    }

    moveDark(ax, d) {
      const o = ax === 0 ? 2 : 0, p = this.pos, s = Math.sign(d);
      let to = p[ax] + d;
      if (this.trust) { p[ax] = to; return; }
      for (const b of this.snap.boxes) {
        if (b.ghost) continue;
        const zlo = Math.max(p[o] - R * 0.7, b.min[o]), zhi = Math.min(p[o] + R * 0.7, b.max[o]);
        const ylo = Math.max(p[1] + STEP, b.min[1]), yhi = Math.min(p[1] + 1.6, b.max[1]);
        if (zhi <= zlo || yhi <= ylo) continue;
        for (let side = -1; side <= 1; side += 2) {
          const plane = side < 0 ? b.min[ax] : b.max[ax];
          const was = p[ax] + s * R, now = to + s * R;
          const edge = (was - plane) * s <= 1e-4 && (now - plane) * s > 0;
          const mid = (p[ax] - plane) * s <= 0 && (to - plane) * s > 0;
          if (!edge && !mid) continue;
          let n = 0;
          for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
            const c = zlo + (zhi - zlo) * (0.08 + 0.42 * i), y = ylo + (yhi - ylo) * (0.05 + 0.3 * j);
            if (ax === 0 ? this.seen(plane, y, c, side, 0, 0) : this.seen(c, y, plane, 0, 0, side)) n++;
          }
          if (n >= 3) to = edge ? plane - s * (R + 1e-3) : p[ax];
        }
      }
      p[ax] = to;
    }

    overlaps(p) {
      const r = R - 0.05;
      for (const b of this.level.boxes) {
        if (b.kind === 'ghost' || b.gone || b.far) continue;
        if (p[0] + r > b.min[0] && p[0] - r < b.max[0] && p[2] + r > b.min[2] && p[2] - r < b.max[2] &&
          p[1] + HEIGHT - 0.05 > b.min[1] && p[1] + 1e-3 < b.max[1]) return b;
      }
      return null;
    }

    /* Nearest free place to stand: here, slightly higher, or slightly aside. */
    fit(p) {
      if (!this.overlaps(p)) return p.slice();
      const ups = [p[1]];
      for (const b of this.level.boxes) {
        if (b.kind === 'ghost' || b.gone || b.far) continue;
        const y = b.max[1];
        if (y > p[1] && y - p[1] <= MANTLE + 0.1) ups.push(y);
      }
      ups.sort((a, b) => a - b);
      const side = [[0, 0]];
      for (let i = 0; i < 8; i++) side.push([Math.cos(i * Math.PI / 4) * 0.35, Math.sin(i * Math.PI / 4) * 0.35]);
      for (const y of ups) for (const s of side) {
        const q = [p[0] + s[0], y, p[2] + s[1]];
        if (!this.overlaps(q)) return q;
      }
      return null;
    }

    /* ---------- one tick ---------- */
    step(dt, input) {
      if (this.done) return;
      this.t += dt;
      const lv = this.level, p = this.pos;
      this.updateMovers(dt);
      this.aligned = this.closed ? -1 : this.alignment();

      let f = clamp(input.f || 0, -1, 1), r = clamp(input.r || 0, -1, 1);
      const len = Math.hypot(f, r);
      if (len > 1) { f /= len; r /= len; }
      let sp = SPEED;
      if (this.closed && this.trust) sp = 1.8;
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const dx = (sy * f + cy * r) * sp * dt, dz = (-cy * f + sy * r) * sp * dt;
      const ox = p[0], oz = p[2];

      if (this.closed) {
        this.closedTime += dt;
        if (lv.finale && !this.trust && this.finaleReady(dx, dz)) { this.trust = true; this.emit('trust'); }
        if (dx) this.moveDark(0, dx);
        if (dz) this.moveDark(2, dz);
      } else {
        if (dx) this.moveOpen(0, dx);
        if (dz) this.moveOpen(2, dz);
      }
      const moved = Math.hypot(p[0] - ox, p[2] - oz);
      if (this.grounded) this.walked += moved;
      if (this.closed) this.darkWalk += moved;

      // vertical
      const was = this.grounded;
      this.vy -= (this.closed ? G_DARK : G_OPEN) * dt;
      this.vy = Math.max(this.vy, this.closed ? -V_DARK : -V_OPEN);
      const next = p[1] + this.vy * dt;
      const up = this.closed && !was ? MANTLE : STEP;
      const reach = was && this.vy > -1 ? STEP : 0.001;
      const lo = Math.min(next, p[1] - reach) - 1e-4;
      const g = this.closed ? this.groundDark(p[1] + up, lo) : this.groundOpen(p[1] + STEP, lo);
      if (g) {
        if (!was) this.emit('land', this.vy);
        p[1] = g.y; this.vy = 0; this.grounded = true;
      } else {
        if (was) { this.emit('fall'); this.vy = Math.min(this.vy, 0); }
        p[1] = next; this.grounded = false;
      }

      if (this.closed && this.wantOpen) this.tryOpen(false);

      if (!this.closed && this.grounded && g && g.box && !g.box.shy && g.box.kind !== 'glass') {
        const b = g.box, m = 0.45;
        if (p[0] - m > b.min[0] && p[0] + m < b.max[0] && p[2] - m > b.min[2] && p[2] + m < b.max[2]) {
          this.safe = p.slice(); this.safeYaw = this.yaw;
        }
      }
      if (this.closed && !this.trust && p[1] < this.snap.from[1] - DARK_FALL) {
        const s = this.snap;
        this.pos = this.fit(s.from) || this.safe.slice();
        this.yaw = s.yaw; this.pitch = s.pitch; this.vy = 0;
        this.closed = false; this.wantOpen = false; this.snap = null; this.grounded = true;
        this.emit('wake', 'dark');
      } else if (!this.closed && p[1] < lv.killY) {
        this.pos = this.safe.slice(); this.vy = 0; this.grounded = true;
        this.emit('wake', 'light');
      }

      const x = lv.exit;
      if (x && Math.abs(this.pos[0] - x.pos[0]) < 0.8 && Math.abs(this.pos[2] - x.pos[2]) < 0.5 && Math.abs(this.pos[1] - x.pos[1]) < 1.2) {
        this.done = true;
        this.emit('exit');
      }
    }

    /* The last chapter: once you step off the edge with your eyes closed,
       the rule you learned stops being true. */
    finaleReady(dx, dz) {
      const b = this.level.finale.edge, x = this.pos[0] + dx * 2, z = this.pos[2] + dz * 2;
      return x < b[0] || x > b[2] || z < b[1] || z > b[3];
    }
  }

  Object.assign(OP, { Sim, basis, cellHash, segBox, clamp, K: { R, HEIGHT, EYE, STEP, SPEED, FELT_RADIUS, CELL } });
})();
