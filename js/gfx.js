/* gfx.js - WebGL2 renderer. Everything is built from the solids; there are no
   models and no images. */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {}), G = LT.GLSL, C = LT.CSG;
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const look = (e, f, r, u) => new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -C.dot(r, e), -C.dot(u, e), C.dot(f, e), 1]);
  const proj = (tx, ty, n, f) => new Float32Array([1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
  const STRIDE = 15, NEAR = 0.06, FAR = 420;

  /* What a frame may cost. px: most pixels drawn, however large the screen. */
  const TIERS = [
    { name: 'Low', px: 0.55e6, samples: 1, steps: 10, ao: 4, lights: 8, shadow: 1024 },
    { name: 'Medium', px: 1.1e6, samples: 2, steps: 16, ao: 5, lights: 12, shadow: 2048 },
    { name: 'High', px: 2.1e6, samples: 4, steps: 26, ao: 8, lights: 18, shadow: 2048 }];

  class Buf { // growing vertex list
    constructor() { this.a = []; }
    v(p, n, u, v, c, m) { this.a.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, c[0], c[1], c[2], m[0], m[1], m[2], m[3]); }
    solid(s, lit) {
      const m = [s.mat, s.env || 0, lit ? 1 : 0, 0];
      for (const f of s.faces) { m[3] = f.cut; const p = f.pts; for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) this.v(q, f.n, q[3], q[4], s.col, m); }
      return this;
    }
    quad(o, x, y, n, c, m, uv) { const P = (a, b) => [o[0] + x[0] * a + y[0] * b, o[1] + x[1] * a + y[1] * b, o[2] + x[2] * a + y[2] * b]; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) this.v(P(a, b), n, uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * b, c, m); return this; }
    lathe(cx, cy, cz, prof, c, m, sx, sz) { const N = 20; for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < N; j++) { const A = j / N * 6.2831853, B = (j + 1) / N * 6.2831853, [r0, y0] = prof[i], [r1, y1] = prof[i + 1], k = (r0 - r1) / (y1 - y0 || 1e-4), P = (r, y, a) => [cx + Math.cos(a) * r * (sx || 1), cy + y, cz + Math.sin(a) * r * (sz || 1)], M = a => C.norm([Math.cos(a) / (sx || 1), k, Math.sin(a) / (sz || 1)]);
      for (const [r, y, a] of [[r0, y0, A], [r0, y0, B], [r1, y1, B], [r0, y0, A], [r1, y1, B], [r1, y1, A]]) this.v(P(r, y, a), M(a), 0, 0, c, m); } return this; }
  }

  class Gfx {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('This game needs WebGL 2.');
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This game needs floating point render targets.');
      this.canvas = canvas; this.scale = 1; this.most = gl.getParameter(gl.MAX_SAMPLES); this.pools = {}; this.skyAt = {}; this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.query = null; this.gpu = 0;
      const P = (v, f) => this.program(v, f); // all are started first, so the driver can build them side by side
      const p = { depth: P(G.SCENE_VS, G.DEPTH_FS), sky: P(G.QUAD, G.SKY_FS), scene: P(G.SCENE_VS, G.SCENE_FS), shadow: P(G.SHADOW_VS, G.SHADOW_FS), air: P(G.QUAD, G.AIR_FS), down: P(G.QUAD, G.DOWN_FS), up: P(G.QUAD, G.UP_FS), post: P(G.QUAD, G.POST_FS) }; this.p = {}; for (const k in p) this.p[k] = this.linked(p[k]);
      this.empty = gl.createVertexArray(); this.meshes = {}; this.time = 0;
      this.setTier(1);
      this.atlas = gl.createTexture(); this.paper = document.createElement('canvas'); this.paper.width = 2048; this.paper.height = 2048;
    }
    /* Everything of another size is let go before the new size is made. */
    setTier(i) {
      const gl = this.gl, T = TIERS[i]; if (this.tier === i) return; this.tier = i; this.steps = T.steps; this.ao = T.ao; this.lights = T.lights; this.px = T.px; this.samples = Math.min(T.samples, this.most); for (const k in this.pools) this.drop(k);
      if (this.shadow) { if (this.shadow.n === T.shadow) return; gl.deleteTexture(this.shadow.tex); gl.deleteFramebuffer(this.shadow.fb); }
      const t = this.shadow = { tex: gl.createTexture(), fb: gl.createFramebuffer(), n: T.shadow };
      gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, t.n, t.n);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.tex, 0); gl.drawBuffers([gl.NONE]);
    }
    program(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }
      gl.linkProgram(p); return p;
    }
    linked(p) {
      const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(o => gl.getShaderInfoLog(o)).join(' '));
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
      return { p, u };
    }
    use(P, vals) {
      const gl = this.gl; gl.useProgram(P.p); let unit = 0;
      for (const k in vals) { const u = P.u[k], v = vals[k]; if (!u) continue;
        switch (u.t) { case gl.FLOAT: gl.uniform1f(u.l, v); break; case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break; default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.l, unit++); } }
      return P;
    }
    mesh(buf, old) {
      const gl = this.gl, m = old || { vao: gl.createVertexArray(), vbo: gl.createBuffer() }; m.n = buf.a.length / STRIDE;
      gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buf.a), gl.STATIC_DRAW);
      let o = 0; [3, 3, 2, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, o); o += n * 4; });
      return m;
    }
    free(m) { if (m) { this.gl.deleteBuffer(m.vbo); this.gl.deleteVertexArray(m.vao); } }

    /* ---------- a level ---------- */
    level(sim) {
      for (const k in this.meshes) this.free(this.meshes[k]); this.meshes = {}; this.sim = sim; this.dead = sim.level.movers.map((m, i) => (m.gid = 'm' + i));
      sim.level.movers.forEach(m => { const b = new Buf(); m.solids.forEach(s => b.solid(s, !m.black)); this.meshes[m.gid] = this.mesh(b); });
      const L = sim.level, b = new Buf(); let seed = L.index * 97 + 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      let zmin = 0; for (const s of L.black) zmin = Math.min(zmin, s.min[2]);
      for (let i = 0; i < 70; i++) { // towers round the rooftops
        const a = R() * 6.283, d = 44 + R() * 95, x = Math.cos(a) * d, z = zmin * R() + Math.sin(a) * d * 0.9, w = 6 + R() * 12, l = 6 + R() * 12, h = -16 + R() * R() * 52 + (d - 44) * 0.12;
        if (x + w > -36 && x - w < 38 && z + l > zmin - 24 && z - l < 26) continue;
        const s = C.box(x - w / 2, -70, z - l / 2, x + w / 2, L.look.dawn ? h * 0.45 - 8 : h, z + l / 2, { mat: 3, col: LT.rgb('#0a0b11') }); for (const f of s.faces) for (const p of f.pts) { p[3] = R() > 2 ? 0 : (i % 13) / 13 + 0.01; p[4] = (i % 5) / 5; } b.solid(s);
      }
      this.meshes.far = this.mesh(b); this.signs(L);
    }
    signs(L) {
      const cv = this.paper, c = cv.getContext('2d', { willReadFrequently: true }), gl = this.gl, b = { now: new Buf(), then: new Buf() }; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, 2048, 2048); let y = 0; this.clock = null;
      for (const s of L.signs) {
        const h = 150; c.font = '92px Michroma, sans-serif'; const w = Math.min(2040, c.measureText(s.text).width + 110), slot = { s, x: 0, y, w, h }; this.sign(slot, s.text); if (s.clock) this.clock = slot;
        const H = s.size * 1.63, W = H * w / h, n = s.nor, x = C.cross([0, 1, 0], n), up = [0, 1, 0], o = [0, 1, 2].map(k => s.pos[k] + n[k] * 0.05 - x[k] * W / 2 - up[k] * H / 2), uv = [0, 1 - (y + h) / 2048, w / 2048, 1 - y / 2048];
        for (const e of s.era ? [s.era] : ['now', 'then']) { const q = b[e]; q.quad(o, x.map(v => v * W), up.map(v => v * H), n, s.col.map(v => v * s.power / 2.4), [4, e === 'then' ? 1 : 0, 0, 0], uv); const p0 = o.map((v, k) => v - n[k] * 0.055 - x[k] * 0.04 - up[k] * 0.04), X = x.map(v => v * (W + 0.08)), Y = up.map(v => v * (H + 0.08)); q.quad(p0.map((v, k) => v + n[k] * 0.03), X, Y, n, [0.012, 0.012, 0.014], [6, e === 'then' ? 1 : 0, 0, 0], [0, 0, 1, 1]); }
        y += h + 6;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const g = L.gateAt; if (g) for (const e of ['now', 'then']) if (e === 'now') { b[e].quad([g[0] - 1.1, g[1], g[2]], [2.2, 0, 0], [0, 3, 0], [0, 0, 1], [1, 1, 1], [5, 0, 0, 0], [0, 0, 1, 1]); }
      if (L.tripod) this.props(b.now, L);
      this.meshes.signnow = this.mesh(b.now); this.meshes.signthen = this.mesh(b.then);
    }
    sign(q, text) {
      const c = this.paper.getContext('2d'); c.save(); c.beginPath(); c.rect(q.x, q.y, q.w, q.h); c.clip(); c.fillStyle = '#000'; c.fillRect(q.x, q.y, q.w, q.h); c.font = '92px Michroma, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const mx = q.x + q.w / 2, my = q.y + q.h / 2 + 4;
      c.globalCompositeOperation = 'lighter'; c.fillStyle = '#0f0'; c.shadowColor = '#0f0'; c.shadowBlur = 34; c.globalAlpha = 0.75; c.fillText(text, mx, my, q.w - 60); c.shadowBlur = 0; c.globalAlpha = 1; c.fillStyle = '#f00'; c.fillText(text, mx, my, q.w - 60); c.restore();
    }
    tick(t) { // the countdown sign
      const q = this.clock; if (!q) return; const left = Math.max(0, q.s.clock - t), s = '00:' + String(Math.ceil(left)).padStart(2, '0'); if (s === q.now) return; q.now = s; this.sign(q, s);
      const gl = this.gl, d = this.paper.getContext('2d', { willReadFrequently: true }).getImageData(q.x, q.y, Math.ceil(q.w), q.h), row = d.width * 4, f = new Uint8Array(d.data.length); for (let y = 0; y < d.height; y++) f.set(d.data.subarray(y * row, y * row + row), (d.height - 1 - y) * row);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.texSubImage2D(gl.TEXTURE_2D, 0, q.x, 2048 - q.y - q.h, d.width, d.height, gl.RGBA, gl.UNSIGNED_BYTE, f); gl.generateMipmap(gl.TEXTURE_2D);
    }
    props(b, L) {
      const [x, y, z] = L.tripod, K = LT.rgb('#15161a'), m = [1, 0, 0, 0], leg = (ax, az) => { const s = C.box(-0.02, 0, -0.02, 0.02, 1.36, 0.02, { mat: 1, col: K }), top = [x, y + 1.36, z], bot = [x + ax, y, z + az], d = C.norm(top.map((v, i) => v - bot[i])), r = C.norm(C.cross(d, [0.3, 0, 1])), f = C.cross(r, d); b.solid(C.transform(s, bot, r, d, f)); };
      leg(0.42, 0.24); leg(-0.42, 0.24); leg(0, -0.46);
      b.solid(C.box(x - 0.13, y + 1.36, z - 0.09, x + 0.13, y + 1.58, z + 0.1, { mat: 1, col: K })); b.solid(C.box(x - 0.13, y + 1.5, z - 0.095, x + 0.13, y + 1.53, z + 0.105, { mat: 1, col: LT.rgb('#c9b48a') })); b.lathe(x, y + 1.46, z - 0.2, [[0.075, -0.001], [0.075, 0]], K, m);
      b.solid(C.box(x - 0.07, y + 1.39, z - 0.2, x + 0.07, y + 1.53, z - 0.08, { mat: 1, col: LT.rgb('#08080a') })); b.solid(C.box(x + 0.08, y + 1.59, z, x + 0.11, y + 1.61, z + 0.03, { mat: 2, col: LT.rgb('#ff3020') }));
      const [mx, my, mz] = L.mark, w = LT.rgb('#fff4e0'); for (const s of [-1, 1]) { const a = C.box(-0.45, 0, -0.05, 0.45, 0.012, 0.05, { mat: 2, col: w.map(v => v * 0.5) }), q = Math.SQRT1_2; b.solid(C.transform(a, [mx, my, mz], [q, 0, s * q], [0, 1, 0], [-s * q, 0, q])); }
    }
    figure() { // someone in a long coat
      const b = new Buf(), [x, y, z] = this.sim.level.mark, m = [1, 0, 0, 0], coat = LT.rgb('#1c2030'), skin = LT.rgb('#a8765a'), hair = LT.rgb('#0c0a0c'), red = LT.rgb('#d8352e');
      for (const s of [-1, 1]) { b.lathe(x + s * 0.1, y, z, [[0.075, 0], [0.07, 0.1], [0.065, 0.5], [0.085, 0.8]], LT.rgb('#0b0c12'), m); b.lathe(x + s * 0.235, y + 0.74, z + 0.01, [[0.0, 0], [0.042, 0.03], [0.055, 0.3], [0.072, 0.52], [0.066, 0.6], [0.04, 0.645], [0, 0.66]], coat, m); }
      b.lathe(x, y + 0.42, z, [[0.27, 0], [0.235, 0.35], [0.19, 0.62], [0.225, 0.9], [0.2, 1.0], [0.07, 1.09]], coat, m, 1, 0.68); b.lathe(x, y + 1.43, z, [[0.1, 0], [0.115, 0.05], [0.1, 0.11], [0.05, 0.13]], red, m);
      const ball = (cy, r, c, sx, sy, dz) => { const p = []; for (let i = 0; i <= 12; i++) { const a = -1.5708 + i / 12 * 3.14159; p.push([Math.cos(a) * r, Math.sin(a) * r * sy]); } b.lathe(x, y + cy, z + (dz || 0), p, c, m, sx, 1); };
      ball(1.63, 0.105, skin, 0.9, 1.2, 0.02); ball(1.665, 0.118, hair, 0.95, 1.1, -0.025); b.solid(C.box(x + 0.02, y + 1.02, z + 0.2, x + 0.2, y + 1.14, z + 0.28, { mat: 1, col: LT.rgb('#101014') }));
      return this.mesh(b);
    }

    /* ---------- render targets ---------- */
    drop(name) { const q = this.pools[name], gl = this.gl; if (!q) return; q.tex.forEach(t => gl.deleteTexture(t)); q.rb.forEach(t => gl.deleteRenderbuffer(t)); q.fb.forEach(t => gl.deleteFramebuffer(t)); delete this.pools[name]; }
    pool(name, w, h) {
      let q = this.pools[name]; if (q && q.w === w && q.h === h) return q; const gl = this.gl;
      this.drop(name);
      q = this.pools[name] = { w, h, tex: [], rb: [], fb: [] };
      const tex = (fmt, tw, th, lv, f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, lv, fmt, tw, th); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : f || gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f || gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); q.tex.push(t); return t; };
      const fb = (...a) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); a.forEach(([p, t]) => t instanceof WebGLRenderbuffer ? gl.framebufferRenderbuffer(gl.FRAMEBUFFER, p, gl.RENDERBUFFER, t) : gl.framebufferTexture2D(gl.FRAMEBUFFER, p, gl.TEXTURE_2D, t, 0)); const n = a.filter(e => e[0] !== gl.DEPTH_ATTACHMENT).map(e => e[0]); gl.drawBuffers(n); q.fb.push(f); return f; };
      const rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, fmt, w, h); q.rb.push(r); return r; };
      const A = gl.COLOR_ATTACHMENT0, B = gl.COLOR_ATTACHMENT1, D = gl.DEPTH_ATTACHMENT, F = gl.RGBA16F, Z = gl.DEPTH_COMPONENT24;
      q.col = tex(F, w, h, Math.max(1, Math.floor(Math.log2(Math.max(w, h))))); q.nor = tex(F, w, h, 1, gl.NEAREST); q.dep = tex(Z, w, h, 1, gl.NEAREST);
      const r0 = rb(F), r1 = rb(F), rz = rb(Z); q.ms = fb([A, r0], [B, r1], [D, rz]); q.ms0 = fb([A, r0], [D, rz]); q.ms1 = fb([A, r1]); q.r0 = fb([A, q.col], [D, q.dep]); q.r1 = fb([A, q.nor]);
      q.air = tex(F, w, h, 1); q.afb = fb([A, q.air]); q.bl = [];
      for (let i = 0, bw = w >> 1, bh = h >> 1; i < 6 && bw > 3 && bh > 3; i++, bw >>= 1, bh >>= 1) { const t = tex(gl.RGBA16F, bw, bh, 1); q.bl.push({ t, w: bw, h: bh, fb: fb([A, t]) }); }
      const l = tex(gl.RGBA8, w, h, 1); q.ldr = l; q.lfb = fb([A, l]);
      return q;
    }
    resize(cw, ch, dpr) { const s = Math.min(dpr, Math.sqrt(this.px / Math.max(1, cw * ch))) * this.scale, w = Math.max(16, Math.round(cw * s)), h = Math.max(16, Math.round(ch * s)); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
    static tan(aspect) { const V = aspect >= 1 ? 0.8 : Math.max(0.8, 0.7 / aspect); return [V * aspect, V]; }

    /* ---------- what to draw ---------- */
    lists(sim, o) {
      const L = sim.level, st = sim.st, era = o.era, bk = 'b' + era + st.section;
      if (!this.meshes[bk]) { const b = new Buf(); for (const s of L.black) if (sim.blackHere(s, era)) b.solid(era === 'then' ? Object.assign({}, s, { env: 1 }) : s); this.meshes[bk] = this.mesh(b); }
      const out = [{ m: this.meshes[bk] }, { m: this.meshes['sign' + era] }], Z = [0, 0, 0], hard = sim.hard(era);
      if (hard.length) { const cur = this.meshes.hard; if (!cur || cur.of !== hard) { const b = new Buf(); hard.forEach(s => b.solid(s)); this.meshes.hard = this.mesh(b, cur); this.meshes.hard.of = hard; } out.push({ m: this.meshes.hard }); }
      if (o.lit) { const b = new Buf(); o.lit.forEach(s => b.solid(s, true)); this.meshes.tmp = this.mesh(b, this.meshes.tmp); out.push({ m: this.meshes.tmp, lit: 1 }); }
      else {
        const k = 'l' + era, cur = this.meshes[k]; if (!cur || cur.of !== st.lit[era]) { const b = new Buf(); st.lit[era].forEach(s => b.solid(s, true)); this.meshes[k] = this.mesh(b, cur); this.meshes[k].of = st.lit[era]; }
        out.push({ m: this.meshes[k], lit: 1 });
      }
      for (const m of L.movers) if ((m.black || !o.lit) && !st.dead.has(m) && (!m.era || m.era === era)) out.push({ m: this.meshes[m.gid], off: LT.where(m, st.t), lit: 1 });
      if (o.extra && o.extra.length) { const b = new Buf(); o.extra.forEach(s => b.solid(s, true)); this.meshes.extra = this.mesh(b, this.meshes.extra); out.push({ m: this.meshes.extra, lit: 1 }); }
      if (o.figure) out.push({ m: o.figure }); out.push({ m: this.meshes.far, far: 1 }); out.forEach(e => { e.off = e.off || Z; });
      return out;
    }
    draw(P, list, shadow) { const gl = this.gl; for (const e of list) { if (!e.m.n || (shadow && e.far)) continue; if (e.lit) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(shadow ? 1.5 : -0.6, shadow ? 2 : -2); } gl.uniform3fv(P.u.uOff.l, e.off); gl.bindVertexArray(e.m.vao); gl.drawArrays(gl.TRIANGLES, 0, e.m.n); if (e.lit) gl.disable(gl.POLYGON_OFFSET_FILL); } }

    /* o: eye, yaw, pitch, tan, w, h, fb (null = screen), era, lit, mode, k, neg, ... */
    render(sim, o) {
      const gl = this.gl, L = sim.level, day = o.era === 'then' ? 1 : 0, look_ = day ? LT.THEN : L.look, q = this.pool(o.pool || 'main', o.w, o.h), c = k => (look_['_' + k] || (look_['_' + k] = LT.rgb(look_[k]))), b = LT.basis(o.yaw, o.pitch, o.roll || 0);
      const key = C.norm(look_.dir), VP = mul(proj(o.tan[0], o.tan[1], NEAR, FAR), look(o.eye, b.f, b.r, b.u)), list = this.lists(sim, o);
      let lights = (o.lights || sim.st.lights[o.era]).map(l => ({ l, d: Math.hypot(l.p[0] - o.eye[0], l.p[1] - o.eye[1], l.p[2] - o.eye[2]) })).sort((x, y) => x.d - y.d).slice(0, this.lights); const LP = new Float32Array(80), LC = new Float32Array(60);
      lights.forEach(({ l, d }, i) => { const f = LT.clamp((70 - d) / 20, 0, 1) * (day ? 0.25 : 1); LP.set([l.p[0], l.p[1], l.p[2], 1], i * 4); LC.set(l.c.map(v => v * f), i * 3); });
      const S = { uTop: c('top'), uHor: c('hor'), uGlow: c('glow'), uKey: c('key'), uKeyDir: key, uDay: day, uDawn: look_.dawn ? 1 : 0, uTime: this.time, uLP: LP, uLC: LC, uLN: lights.length };
      // the sky, a few times a second
      const sk = this.sky(o.era, L.index); if (this.time - sk.t > 0.25 || this.time < sk.t) { sk.t = this.time; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(this.empty); this.use(this.p.sky, S); gl.bindFramebuffer(gl.FRAMEBUFFER, sk.fb); gl.viewport(0, 0, 512, 256); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      // key light
      const t = this.shadow, up = Math.abs(key[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], r = C.norm(C.cross(key.map(v => -v), up)), u = C.cross(r, key.map(v => -v)), R = 46, snap = R * 2 / t.n, ce = o.eye.map((v, i) => v + b.f[i] * 26), sx = Math.round(C.dot(ce, r) / snap) * snap, sy = Math.round(C.dot(ce, u) / snap) * snap, sz = C.dot(ce, key), at = [0, 1, 2].map(i => r[i] * sx + u[i] * sy + key[i] * sz);
      const SV = look(at, key.map(v => -v), r, u), SP = new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / 110, 0, 0, 0, 0, 1]), SVP = mul(SP, SV);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.n, t.n); gl.clear(gl.DEPTH_BUFFER_BIT); this.use(this.p.shadow, { uVP: SVP }); this.draw(this.p.shadow, list, true);
      // surfaces
      const sc = o.scissor; gl.bindFramebuffer(gl.FRAMEBUFFER, q.ms); gl.viewport(0, 0, q.w, q.h); if (sc) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...sc); }
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      // depth first, so that every pixel is shaded once
      gl.colorMask(false, false, false, false); this.use(this.p.depth, { uVP: VP, uEye: o.eye }); this.draw(this.p.depth, list); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);
      this.use(this.p.scene, Object.assign({ uVP: VP, uEye: o.eye, uKeyPow: look_.keyPower, uRain: look_.rain, uAmb: look_.amb || 0.5, uSVP: SVP, uShadow: t.tex, uTexel: 1 / t.n, uAtlas: this.atlas }, S)); this.draw(this.p.scene, list); gl.depthFunc(gl.LESS);
      const blit = (s, d, bits) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, d); gl.blitFramebuffer(0, 0, q.w, q.h, 0, 0, q.w, q.h, bits, gl.NEAREST); };
      blit(q.ms0, q.r0, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); blit(q.ms1, q.r1, gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, q.col); gl.generateMipmap(gl.TEXTURE_2D);
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty); const quad = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      this.use(this.p.air, Object.assign({ uCol: q.col, uNor: q.nor, uDep: q.dep, uVP: VP, uEye: o.eye, uF: b.f, uR: b.r, uU: b.u, uTan: o.tan, uPx: [1 / q.w, 1 / q.h], uClip: [NEAR, FAR], uFog: look_.fog, uRain: look_.rain, uSteps: this.steps, uAo: this.ao, uSky: sk.tex, uDust: look_.dust || 0 }, S)); quad(q.afb, q.w, q.h);
      gl.disable(gl.SCISSOR_TEST);
      let src = q.air, sw = q.w, sh = q.h; q.bl.forEach((e, i) => { this.use(this.p.down, { uTex: src, uPx: [1 / sw, 1 / sh], uFirst: i ? 0 : 1 }); quad(e.fb, e.w, e.h); src = e.t; sw = e.w; sh = e.h; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = q.bl.length - 1; i > 0; i--) { const e = q.bl[i], d = q.bl[i - 1]; this.use(this.p.up, { uTex: e.t, uPx: [1 / e.w, 1 / e.h], uK: 0.85 }); quad(d.fb, d.w, d.h); } gl.disable(gl.BLEND);
      const [ow, oh] = o.out || [q.w, q.h]; if (sc) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...sc.map((v, i) => Math.round(v * (i % 2 ? oh / q.h : ow / q.w)))); }
      this.use(this.p.post, { uCol: q.air, uBloom: q.bl[0].t, uNor: q.nor, uFrame: o.frame || [1, 1], uRoll: o.frameRoll || 0, uPx: [1 / q.w, 1 / q.h], uTime: this.time, uMode: o.mode || 0, uK: o.k === undefined ? 1 : o.k, uNeg: o.neg ? 1 : 0, uExp: (look_.exp || 1.25) * (this.bright || 1), uMono: look_.mono || 0, uBulb: o.bulb || 0, uFade: o.fade || 0, uWarm: day }); quad(o.fb === undefined ? null : o.fb === 'ldr' ? q.lfb : o.fb, ow, oh); gl.disable(gl.SCISSOR_TEST);
      return q;
    }
    sky(era, i) {
      const k = era === 'then' ? 'then' : 'now', gl = this.gl; let s = this.skyAt[k];
      if (!s) { s = this.skyAt[k] = { tex: gl.createTexture(), fb: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 512, 256); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0); }
      if (s.level !== i) { s.level = i; s.t = -9; } return s;
    }
    /* How long the graphics card really took, where the browser will say. */
    timed(draw) {
      const gl = this.gl, T = this.timer; if (!T) return draw();
      if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(T.GPU_DISJOINT_EXT)) { this.gpu = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6; this.gpuN = (this.gpuN || 0) + 1; } gl.deleteQuery(this.query); this.query = null; }
      if (this.query) return draw(); const q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); try { draw(); } finally { gl.endQuery(T.TIME_ELAPSED_EXT); this.query = q; }
    }
    /* The picture itself, as a canvas. What isn't lit is thin, so the world
       shows through when you hold it up. */
    print(sim, ph, opt) {
      const n = 512, gl = this.gl, zm = ph.pose.zoom || 1, roll = ph.pose.roll || 0, b = LT.basis(ph.pose.yaw, ph.pose.pitch, roll), lit = ph.solids.map(s => C.transform(C.scale(s, [1 / zm, 1 / zm, 1]), ph.pose.e, b.r, b.u, b.f)), st = sim.st, keep = st.t, w = opt && opt.w || n; st.t = ph.t;
      const q = this.render(sim, Object.assign({ eye: ph.pose.e, yaw: ph.pose.yaw, pitch: ph.pose.pitch, roll, tan: [LT.K.T / zm, LT.K.T / zm], w, h: w, fb: 'ldr', pool: 'print', era: ph.era, lit, mode: 2, neg: ph.negative }, opt)); st.t = keep;
      const px = new Uint8Array(w * w * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, q.lfb); gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const cv = document.createElement('canvas'); cv.width = cv.height = w; const c = cv.getContext('2d'), im = c.createImageData(w, w); for (let y = 0; y < w; y++) im.data.set(px.subarray((w - 1 - y) * w * 4, (w - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = opt ? 255 : 150 + im.data[i] * 0.41; c.putImageData(im, 0, 0);
      return cv;
    }
  }
  LT.THEN = { top: '#4f86b8', hor: '#ffd9a6', glow: '#ffcf90', key: '#ffd49a', keyPower: 2.1, dir: [0.6, 0.55, 0.5], rain: 0, fog: 0.007, amb: 0.95, exp: 1.25, dust: 1 };
  LT.Gfx = Gfx; LT.TIERS = TIERS;
})();
