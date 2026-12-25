/* gfx.js - a small WebGL2 renderer built around one idea: what did you see? */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});
  const { M, SH, FACES, rgb } = OP;
  const NEAR = 0.05, FAR = 400, STRIDE = 64;

  class Gfx {
    constructor(canvas, opt) {
      this.canvas = canvas;
      this.opt = Object.assign({ atlas: 1024, shadow: 4096, cap: 2048, samples: 260 }, opt);
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('webgl2');
      this.hdr = !!gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('OES_texture_float_linear');
      this.scale = 1;
      this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
      const ms = gl.getInternalformatParameter(gl.RENDERBUFFER, this.fmt, gl.SAMPLES);
      this.msaa = ms && ms.length ? Math.min(4, ms[0]) : 0;
      this.p = {};
      for (const k in SH) if (Array.isArray(SH[k])) this.p[k] = this.program(k, SH[k]);
      this.empty = gl.createVertexArray();
      this.props = {};
      this.bakeTiles = 1;
      this.initShadow();
    }

    program(name, [vs, fs]) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(o));
        gl.attachShader(p, o);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size }; }
      return { p, u };
    }

    use(name, vals) {
      const gl = this.gl, pr = this.p[name];
      gl.useProgram(pr.p);
      this.cur = pr; this.unit = 0;
      if (vals) this.set(vals);
      return pr;
    }

    set(vals) {
      const gl = this.gl, u = this.cur.u;
      for (const k in vals) {
        const x = u[k], v = vals[k];
        if (!x || v === undefined) continue;
        switch (x.t) {
          case gl.FLOAT: gl.uniform1f(x.l, v); break;
          case gl.INT: gl.uniform1i(x.l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(x.l, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(x.l, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(x.l, v); break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(x.l, false, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(x.l, false, v); break;
          default: gl.activeTexture(gl.TEXTURE0 + this.unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(x.l, this.unit++);
        }
      }
    }

    texture(w, h, internal, format, type, filter, data) {
      const gl = this.gl, t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data || null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    colorTex(w, h) { const gl = this.gl; return this.texture(w, h, this.fmt, gl.RGBA, this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, gl.LINEAR); }
    target(w, h) { const gl = this.gl, tex = this.colorTex(w, h), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h }; }
    drop(t) { if (!t) return; const gl = this.gl; if (t.tex) gl.deleteTexture(t.tex); if (t.depth) gl.deleteTexture(t.depth); if (t.fb) gl.deleteFramebuffer(t.fb); if (t.rb) t.rb.forEach(r => gl.deleteRenderbuffer(r)); }

    initShadow() {
      const gl = this.gl, n = Math.min(this.opt.shadow, this.maxTex), s = this.shadow = { n };
      s.tex = this.texture(n, n, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      s.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.tex, 0); gl.drawBuffers([gl.NONE]);
    }

    resize(cssW, cssH, dpr) {
      const gl = this.gl, W = Math.max(2, Math.round(cssW * dpr)), H = Math.max(2, Math.round(cssH * dpr));
      const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
      if (this.main && this.main.w === w && this.main.h === h) return;
      this.drop(this.main); this.drop(this.ms); this.drop(this.b0); this.drop(this.b1); this.drop(this.cap);
      this.main = this.target(w, h);
      const ms = this.ms = { fb: gl.createFramebuffer(), rb: [gl.createRenderbuffer(), gl.createRenderbuffer()] };
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
      [[this.fmt, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => {
        gl.bindRenderbuffer(gl.RENDERBUFFER, ms.rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaa, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, ms.rb[i]);
      });
      const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
      this.b0 = this.target(bw, bh); this.b1 = this.target(bw, bh);
      const asp = w / h, m = Math.min(this.opt.cap, this.maxTex), cw = asp > 1 ? m : Math.round(m * asp), ch = asp > 1 ? Math.round(m / asp) : m;
      const c = this.cap = this.target(cw, ch);
      c.depth = this.texture(cw, ch, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, c.depth, 0);
      this.capStale = true;
    }

    static view(aspect) {
      let ty = Math.tan(35 * Math.PI / 180), tx = ty * aspect;
      if (tx > 1.5) { tx = 1.5; ty = tx / aspect; }
      if (tx < 0.72) { tx = 0.72; ty = Math.min(1.5, tx / aspect); tx = ty * aspect; }
      return { tanX: tx, tanY: ty };
    }

    mesh(data) {
      const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      [[3, 0], [3, 12], [3, 24], [2, 36], [4, 44], [1, 60]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE, o); });
      gl.bindVertexArray(null);
      return { vao, vbo, n: data.length / 16 };
    }
    prop(type) { return this.props[type] || (this.props[type] = this.mesh(OP.buildProp(type))); }

    /* ---------- a new place ---------- */
    setLevel(L) {
      const gl = this.gl;
      if (this.lv) for (const m of this.lv.meshes) { gl.deleteBuffer(m.vbo); gl.deleteVertexArray(m.vao); }
      const lv = this.lv = { L, meshes: [], movers: [], shards: [], solids: [], decals: [], t0: 0 };
      const add = d => { const m = this.mesh(d instanceof Float32Array ? d : new Float32Array(d)); lv.meshes.push(m); return m; };
      const stat = [], glass = [], mirror = [], baked = [];
      L.boxes.forEach((b, i) => {
        const c = rgb(b.col), mn = b.base ? b.base.min : b.min, mx = b.base ? b.base.max : b.max;
        if (b.kind === 'glass') { OP.pushBox(b.mirror ? mirror : glass, mn, mx, c, 0); return; }
        if (b.shy) { const d = []; OP.pushBox(d, mn, mx, c, b.mat || 0); lv.movers.push({ i, mesh: add(d), b }); return; }
        if (b.shard !== undefined) { const d = []; OP.pushBox(d, b.min, b.max, c, 1); lv.shards.push({ il: b.shard, mesh: add(d) }); return; }
        baked.push(b);
      });
      for (const il of L.illusions) { const d = []; for (const b of il.solid) OP.pushBox(d, b.min, b.max, rgb(b.col), 1); lv.solids.push(add(d)); }
      this.packLight(baked);
      baked.forEach(b => OP.pushBox(stat, b.min, b.max, rgb(b.col), b.mat || 0, b.rects));
      lv.stat = add(stat); lv.glass = glass.length ? add(glass) : null; lv.mirror = mirror.length ? add(mirror) : null;
      for (const d of L.decals) lv.decals.push(this.decal(d));

      const s = L.sky, sd = s.dir, l = Math.hypot(...sd), dir = sd.map(v => v / l);
      lv.sky = { uTop: rgb(s.top), uHor: rgb(s.hor), uBot: rgb(s.bot), uSunCol: rgb(s.sun).map(v => v * s.power), uSunDir: dir };
      lv.stars = s.stars ? 1 : 0;
      this.fitSun(L, dir);
      this.startBake(baked);
      this.capStale = true;
    }

    fitSun(L, dir) {
      const f = dir.map(v => -v), h = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
      let r = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]]; const n = Math.hypot(...r); r = r.map(v => v / n);
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      for (const b of L.boxes) {
        if (b.far) continue;
        for (let i = 0; i < 8; i++) { const p = [i & 1 ? b.max[0] : b.min[0], Math.max(-14, i & 2 ? b.max[1] : b.min[1]), i & 4 ? b.max[2] : b.min[2]]; [r, u, f].forEach((a, k) => { const v = dot(p, a); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
      }
      const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, 0, 0, 0, 1];
      this.lv.sunVP = M.mul(M.ortho(lo[0] - 0.5, hi[0] + 0.5, lo[1] - 0.5, hi[1] + 0.5, lo[2] - 30, hi[2] + 30), V);
    }

    /* Give every visible face its own rectangle in the light atlas. */
    packLight(boxes) {
      const N = this.opt.atlas;
      for (let dens = this.opt.atlas > 600 ? 5.5 : 3; ; dens *= 0.86) {
        const list = [];
        boxes.forEach(b => {
          b.rects = [];
          FACES.forEach(([ax, sg, ua, va], i) => {
            if (b.min[1] < -40 && ax === 1 && sg < 0) return;
            const k = b.far ? 0.12 : 1, q = (a) => { const len = b.max[a] - b.min[a], deep = a === 1 && len > 16 ? 0.4 : 1; return Math.max(1, Math.min(b.far ? 8 : 110, Math.round(len * dens * k * deep))); };
            list.push({ b, i, w: q(ua), h: q(va) });
          });
        });
        list.sort((a, b) => b.h - a.h);
        let x = 0, y = 0, row = 0, ok = true;
        for (const f of list) {
          const w = f.w + 2, h = f.h + 2;
          if (x + w > N) { x = 0; y += row; row = 0; }
          if (y + h > N) { ok = false; break; }
          f.x = x; f.y = y; x += w; row = Math.max(row, h);
        }
        if (!ok) continue;
        for (const f of list) f.b.rects[f.i] = [(f.x + 1) / N, (f.y + 1) / N, f.w / N, f.h / N];
        this.packed = { list, used: Math.min(N, y + row) };
        return;
      }
    }

    startBake(boxes) {
      const gl = this.gl, N = this.opt.atlas;
      this.drop(this.light); if (this.boxTex) gl.deleteTexture(this.boxTex); if (this.bakeMesh) { gl.deleteBuffer(this.bakeMesh.vbo); gl.deleteVertexArray(this.bakeMesh.vao); }
      this.light = null;
      if (!this.hdr) return;
      this.light = this.target(N, N); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, N, N); gl.clear(gl.COLOR_BUFFER_BIT);
      const n = boxes.length, d = new Float32Array(n * 12);
      boxes.forEach((b, i) => { d.set(b.min, i * 4); d.set(b.max, (n + i) * 4); d.set([...rgb(b.col), b.mat === 2 ? 1 : 0], (2 * n + i) * 4); });
      this.boxTex = this.texture(n, 3, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, d);
      const v = [];
      for (const f of this.packed.list) {
        const [ax, sg, ua, va] = FACES[f.i], b = f.b, nor = [0, 0, 0]; nor[ax] = sg;
        const du = (b.max[ua] - b.min[ua]) / f.w, dv = (b.max[va] - b.min[va]) / f.h;
        const c = (a, e) => { const p = [0, 0, 0]; p[ax] = sg > 0 ? b.max[ax] : b.min[ax]; p[ua] = a ? b.max[ua] + du : b.min[ua] - du; p[va] = e ? b.max[va] + dv : b.min[va] - dv; v.push((f.x + a * (f.w + 2)) / N, (f.y + e * (f.h + 2)) / N, ...p, ...nor, ...b.min, ...b.max); };
        c(0, 0); c(1, 0); c(1, 1); c(0, 0); c(1, 1); c(0, 1);
      }
      const vao = gl.createVertexArray(), vbo = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      [[2, 0], [3, 8], [3, 20], [3, 32], [3, 44]].forEach(([k, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 56, o); });
      this.bakeMesh = { vao, vbo, n: v.length / 14 };
      this.bake = { n: 0, tile: 0, boxes: n };
    }

    /* One more look around for every point (or for a band of them). */
    bakeStep() {
      const b = this.bake, gl = this.gl, N = this.opt.atlas;
      if (!b || !this.light || b.n >= this.opt.samples) return false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.light.fb); gl.viewport(0, 0, N, N);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST);
      const rows = Math.ceil(this.packed.used / this.bakeTiles); gl.scissor(0, b.tile * rows, N, rows);
      const a = 1 / (b.n + 1); gl.blendColor(a, a, a, a); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      this.use('bake', Object.assign({ uBoxes: this.boxTex, uN: b.boxes, uSample: b.n }, this.lv.sky));
      gl.bindVertexArray(this.bakeMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, this.bakeMesh.n);
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
      if (++b.tile >= this.bakeTiles) { b.tile = 0; b.n++; if (this.wantTiles) { this.bakeTiles = this.wantTiles; this.wantTiles = 0; } }
      return true;
    }

    decal(d) {
      const gl = this.gl, c = document.createElement('canvas'), x = c.getContext('2d'), px = 220, font = `400 ${px}px "Averia Serif Libre", Georgia, serif`;
      let w, h;
      if (d.feet) {
        c.width = c.height = 256; w = h = d.size; x.fillStyle = '#000';
        for (const s of [-1, 1]) { x.save(); x.translate(128 + s * 44, 128); x.rotate(s * 0.13); x.beginPath(); x.ellipse(0, -34, 28, 44, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, 52, 21, 25, 0, 0, 7); x.fill(); x.restore(); }
      } else {
        x.font = font; c.width = Math.ceil(x.measureText(d.text).width + 60); c.height = Math.ceil(px * 1.35);
        x.font = font; x.fillStyle = '#000'; x.textBaseline = 'middle'; x.fillText(d.text, 30, c.height * 0.52); h = d.size * 1.35; w = h * c.width / c.height;
      }
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const n = d.nor; let u = d.up || [0, 1, 0]; const ul = Math.hypot(...u); u = u.map(v => v / ul);
      const r = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], f = d.flip ? -1 : 1, v = [];
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { for (let k = 0; k < 3; k++) v.push(d.pos[k] + r[k] * (a - 0.5) * w * f + u[k] * (b - 0.5) * h); v.push(a, b); }
      const vao = gl.createVertexArray(), vbo = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      return { vao, vbo, tex: t, paint: d.paint };
    }

    draw(mesh, model) {
      const gl = this.gl, u = this.cur.u.uModel;
      if (u) gl.uniformMatrix4fv(u.l, false, model || M.id());
      gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
    }

    /* Everything solid. st: which version of the world to draw. */
    drawAll(st) {
      const lv = this.lv, L = lv.L, lit = this.cur.u.uHasLm, gl = this.gl;
      if (lit) gl.uniform1f(lit.l, this.light && this.bake.n > 0 ? 1 : 0);
      this.draw(lv.stat);
      if (lit) gl.uniform1f(lit.l, 0);
      for (const m of lv.movers) { const o = st.offs ? st.offs[m.i] : m.b; if (!o.gone) this.draw(m.mesh, M.move(o.off[0], o.off[1], o.off[2])); }
      if (!st.shadow) {
        for (const s of lv.shards) if (s.il !== st.illusion) { if (this.cur.u.uGlow) this.set({ uGlow: st.glow ? st.glow[s.il] || 0 : 0 }); this.draw(s.mesh); }
        if (st.illusion >= 0) this.draw(lv.solids[st.illusion]);
      }
      for (const p of L.props) {
        const base = M.pose(p.pos, p.yaw || 0, p.flip);
        this.draw(this.prop(p.type), base);
        if (p.type === 'child') for (const a of OP.armPose(base, p.hide)) this.draw(this.prop(a.type), a.m);
      }
      if (L.mirrorZ !== undefined && st.self && !(st.shadow)) {
        const s = st.self, z = 2 * L.mirrorZ - s.pos[2];
        if (Math.abs(s.pos[2] - L.mirrorZ) < 9.4) this.draw(this.prop('elder'), M.pose([s.pos[0], s.pos[1] + (s.bob || 0), z], Math.PI - s.yaw, true));
      }
    }

    drawShadow() {
      const gl = this.gl, s = this.shadow;
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, s.n, s.n); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      this.use('depth', { uVP: this.lv.sunVP }); this.drawAll({ shadow: true });
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    camera(eye, yaw, pitch, view, roll) {
      const b = OP.basis(yaw, pitch);
      if (roll) { const c = Math.cos(roll), s = Math.sin(roll), r = b.r.map((v, i) => v * c + b.u[i] * s), u = b.u.map((v, i) => v * c - b.r[i] * s); b.r = r; b.u = u; }
      return { eye, b, view, VP: M.mul(M.persp(view.tanX, view.tanY, NEAR, FAR), M.view(eye, b.f, b.r, b.u)), basis: [...b.r, ...b.u, ...b.f] };
    }

    /* The world with the eyes open. */
    drawOpen(cam, st, time) {
      const gl = this.gl, lv = this.lv;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      this.use('world', Object.assign({ uVP: cam.VP, uEye: cam.eye, uLight: this.light ? this.light.tex : this.b0.tex, uSunVP: lv.sunVP, uTexel: 1 / this.shadow.n, uTime: time, uGlow: 0, uLamp: lv.L.lamp || [0, 0, 0, 0], uLampCol: [1, 0.62, 0.28] }, lv.sky));
      this.set({ uShadow: this.shadow.tex });
      this.drawAll(st);
      gl.depthMask(false);
      this.use('sky', Object.assign({ uBasis: cam.basis, uTan: [cam.view.tanX, cam.view.tanY], uTime: time, uStars: lv.stars }, lv.sky));
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (lv.decals.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
        for (const d of lv.decals) { this.use('decal', { uVP: cam.VP, uTex: d.tex, uPaint: d.paint }); gl.bindVertexArray(d.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); }
        gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND);
      }
      if (lv.mirror) this.drawGlass(cam, lv.mirror, 1);
      gl.depthMask(true);
    }
    drawGlass(cam, mesh, mirror) {
      const gl = this.gl;
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.use('glass', Object.assign({ uVP: cam.VP, uEye: cam.eye, uMirror: mirror }, this.lv.sky)); this.draw(mesh);
      gl.disable(gl.BLEND);
    }

    /* The instant of closing: keep the picture and how far away everything was. */
    capture(snap, time, st) {
      const gl = this.gl, c = this.cap;
      if (this.capStale || this.lv.movers.length) { this.drawShadow(); }
      const cam = this.capCam = this.camera(snap.eye, snap.yaw, snap.pitch, { tanX: snap.tanX, tanY: snap.tanY });
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.viewport(0, 0, c.w, c.h);
      const mirror = this.lv.mirror; this.lv.mirror = null;
      this.drawOpen(cam, Object.assign({ illusion: snap.illusion, offs: snap.offs, self: { pos: snap.from, yaw: snap.yaw } }, st), time);
      this.lv.mirror = mirror; this.capStale = false; this.capOf = snap;
    }

    drawDark(cam, snap, f) {
      const gl = this.gl, lv = this.lv, c = this.cap, cc = this.capCam;
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      const mem = { uCap: c.tex, uCapD: c.depth, uCapVP: cc.VP, uCapEye: cc.eye, uCapPx: [1 / c.w, 1 / c.h], uCapTan: [cc.view.tanX, cc.view.tanY], uMem: f.mem, uTime: f.time, uAge: f.age, uDim: f.dim === undefined ? 1 : f.dim };
      this.use('void', Object.assign({ uBasis: cam.basis, uTan: [cam.view.tanX, cam.view.tanY], uCF: cc.b.f, uCR: cc.b.r, uCU: cc.b.u }, mem, lv.sky));
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      this.use('memory', Object.assign({ uVP: cam.VP, uEye: cam.eye, uFelt: snap.felt ? [...snap.felt, OP.K.FELT_RADIUS] : [0, 1e6, 0, 1], uErode: snap.erode || [0, 0] }, mem));
      this.drawAll({ illusion: snap.illusion, offs: snap.offs, self: { pos: snap.from, yaw: snap.yaw } });
      if (f.steps && f.steps.length) {
        const a = new Float32Array(128); f.steps.slice(-32).forEach((s, i) => a.set(s, i * 4));
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        this.use('steps', { uVP: cam.VP, uStep: a, uTime: f.time }); gl.bindVertexArray(this.empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(32, f.steps.length)); gl.disable(gl.BLEND);
      }
    }

    /* f: eye, yaw, pitch, roll, view, time, snap, mem, age, lid, fade, fadeCol, sat, glow, self, steps */
    frame(f) {
      const gl = this.gl, lv = this.lv, m = this.main, dark = !!f.snap;
      if (!dark && (lv.movers.length || !lv.shadowDone || lv.L.props.some(p => p.live))) { this.drawShadow(); lv.shadowDone = true; }
      const st = { illusion: -1, glow: f.glow, self: f.self };
      if (dark && (this.capOf !== f.snap || this.capStale)) { if (!lv.shadowDone) { this.drawShadow(); lv.shadowDone = true; } this.capture(f.snap, f.time, { glow: f.glow }); }
      const cam = this.camera(f.eye, f.yaw, f.pitch, f.view, f.roll);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fb); gl.viewport(0, 0, m.w, m.h);
      if (dark) this.drawDark(cam, f.snap, f); else { this.drawOpen(cam, st, f.time); if (lv.glass) this.drawGlass(cam, lv.glass, 0); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.use('motes', { uVP: cam.VP, uEye: cam.eye, uTime: f.time, uDark: dark ? 1 : 0, uPx: m.h / cam.view.tanY }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.POINTS, 0, 170);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.fb); gl.blitFramebuffer(0, 0, m.w, m.h, 0, 0, m.w, m.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const quad = (name, t, u) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height); this.use(name, u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      quad('bright', this.b0, { uTex: m.tex, uPx: [1 / m.w, 1 / m.h], uKnee: dark ? 0.12 : 1.5 });
      for (const k of [1, 2.4]) { quad('blur', this.b1, { uTex: this.b0.tex, uDir: [k / this.b0.w, 0] }); quad('blur', this.b0, { uTex: this.b1.tex, uDir: [0, k / this.b0.h] }); }
      const sun = Math.max(0, cam.b.f[0] * lv.sky.uSunDir[0] + cam.b.f[1] * lv.sky.uSunDir[1] + cam.b.f[2] * lv.sky.uSunDir[2]);
      quad('post', null, { uTex: m.tex, uBloom: this.b0.tex, uRes: [m.w, m.h], uLid: f.lid || 0, uDarkness: dark ? 1 : 0, uTime: f.time, uFade: f.fade || 0, uFadeCol: f.fadeCol || [0, 0, 0], uSat: f.sat === undefined ? 1 : f.sat, uLidCol: [0.1 + 0.3 * sun, 0.02 + 0.03 * sun, 0.025] });
    }
  }
  OP.Gfx = Gfx;
})();
