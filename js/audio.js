/* audio.js - all sound is synthesised. The lullaby always comes from the door. */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});
  // the tune, in scale steps; null is a rest
  const TUNE = [4, null, 2, 4, null, 2, 4, 5, 4, 3, 2, null, 1, null, 0, null, 3, null, 1, 3, null, 1, 3, 4, 3, 2, 1, null, 0, null, null, null];

  class Sound {
    constructor() { this.ok = false; this.vol = 0.8; }
    start() {
      if (this.ok) { this.c.resume(); return; }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
      const c = this.c = new AC(); this.ok = true;
      const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
      this.master = this.gain(this.vol, comp);
      this.outside = c.createBiquadFilter(); this.outside.type = 'lowpass'; this.outside.frequency.value = 9000; this.outside.connect(this.master);
      const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      const rv = c.createConvolver(); rv.buffer = ir; this.rev = this.gain(0.5, null); this.rev.connect(rv); rv.connect(this.master);
      const nb = this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      // wind
      const w = c.createBufferSource(); w.buffer = nb; w.loop = true; const wf = this.windF = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.6; this.wind = this.gain(0.035, this.outside); w.connect(wf); wf.connect(this.wind); w.start();
      // pad
      this.padG = this.gain(0, this.outside); this.padG.connect(this.rev); this.pad = [];
      for (let i = 0; i < 4; i++) for (const det of [-5, 6]) { const o = c.createOscillator(), g = this.gain(0.05, this.padG); o.type = 'triangle'; o.detune.value = det; o.frequency.value = 110; o.connect(g); o.start(); this.pad.push(o); }
      // the hum behind the eyelids
      this.inner = this.gain(0, this.master); for (const f of [54, 54.4, 81]) { const o = c.createOscillator(); o.frequency.value = f; const g = this.gain(f > 60 ? 0.05 : 0.13, this.inner); o.connect(g); o.start(); }
      // where the music box stands
      this.pan = c.createPanner(); this.pan.panningModel = 'HRTF'; this.pan.distanceModel = 'inverse'; this.pan.refDistance = 7; this.pan.rolloffFactor = 0.8; this.box = this.gain(0.5, this.pan); this.pan.connect(this.master); this.pan.connect(this.rev);
      this.next = c.currentTime + 1; this.i = 0; this.chord = 0; this.beat = 0;
      if (this.music) this.setMusic(this.music);
    }
    gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    volume(v) { this.vol = v; if (this.ok) this.master.gain.setTargetAtTime(v, this.c.currentTime, 0.05); }
    setMusic(m) { this.music = m; if (!this.ok) return; this.padChord(0); this.padG.gain.setTargetAtTime(0.5, this.c.currentTime, 2); }
    note(step, oct) { const s = this.music.scale, n = s.length, k = ((step % n) + n) % n; return this.music.root * Math.pow(2, (s[k] + 12 * (Math.floor(step / n) + (oct || 0))) / 12); }
    padChord(i) { const C = [[0, 2, 4, 7], [-1, 1, 3, 5], [-2, 0, 3, 5], [-3, 0, 2, 4]][i % 4], t = this.c.currentTime; this.pad.forEach((o, k) => o.frequency.setTargetAtTime(this.note(C[k >> 1], -1), t, 1.4)); }

    ping(f, t, v, to, dur) {
      const c = this.c; dur = dur || 2.2;
      [[1, 1], [2.756, 0.28], [5.404, 0.1]].forEach(([r, a]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + dur / r); o.connect(g); g.connect(to); o.start(t); o.stop(t + dur / r + 0.05); });
    }
    noise(t, dur, f0, f1, v, type, q) {
      const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = type || 'lowpass'; f.Q.value = q || 0.7;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    }
    thump(t, f, v) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.14); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.24); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.3); }

    play(name, x) {
      if (!this.ok) return; const t = this.c.currentTime;
      if (name === 'close') { this.noise(t, 0.28, 1400, 160, 0.16); this.thump(t + 0.05, 90, 0.2); }
      else if (name === 'open') { this.noise(t, 0.35, 200, 3200, 0.1); }
      else if (name === 'stuck') { this.thump(t, 120, 0.4); this.thump(t + 0.1, 80, 0.3); }
      else if (name === 'step') { if (x) this.ping(this.note(4 + Math.floor(Math.random() * 5), 1), t, 0.012, this.rev, 0.5); this.noise(t, 0.07, x ? 500 : 900, 200, x ? 0.05 : 0.11); }
      else if (name === 'land') { this.thump(t, 100, 0.3); this.noise(t, 0.12, 700, 150, 0.15); }
      else if (name === 'align') [0, 2, 4, 7].forEach((n, i) => this.ping(this.note(n, 1), t + i * 0.07, 0.07, this.rev, 3));
      else if (name === 'exit') { [0, 2, 4, 5, 7, 9].forEach((n, i) => this.ping(this.note(n, 1), t + i * 0.09, 0.09, this.rev, 3.4)); this.noise(t, 1.4, 300, 5000, 0.05); }
      else if (name === 'wake') { this.noise(t, 0.7, 3000, 200, 0.14); this.thump(t, 70, 0.4); }
      else if (name === 'glow') { this.ping(this.note([0, 2, 4, 5, 4, 7, 5, 4, 2, 4, 1, 2, 0][x % 13], 0), t, 0.2, this.rev, 3); this.ping(this.note([0, 2, 4, 5, 4, 7, 5, 4, 2, 4, 1, 2, 0][x % 13], 1), t, 0.06, this.master, 2); }
      else if (name === 'boo') { [0, 4, 7, 9, 12, 14].forEach((n, i) => { this.ping(this.note(n % 5 + 5 * Math.floor(n / 5), 0), t + i * 0.12, 0.13, this.rev, 4); }); }
    }

    /* s: closed, pos, yaw, source, calm */
    update(s) {
      if (!this.ok) return; const c = this.c, t = c.currentTime, L = c.listener;
      this.outside.frequency.setTargetAtTime(s.closed ? 260 : 9000, t, s.closed ? 0.06 : 0.12); this.inner.gain.setTargetAtTime(s.closed ? 0.9 : 0, t, 0.15);
      this.windF.frequency.setTargetAtTime(380 + 160 * Math.sin(t * 0.3) + 60 * Math.sin(t * 0.83), t, 0.4);
      const f = [Math.sin(s.yaw), 0, -Math.cos(s.yaw)];
      if (L.positionX) { L.positionX.value = s.pos[0]; L.positionY.value = s.pos[1]; L.positionZ.value = s.pos[2]; L.forwardX.value = f[0]; L.forwardY.value = 0; L.forwardZ.value = f[2]; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; } else { L.setPosition(...s.pos); L.setOrientation(...f, 0, 1, 0); }
      if (s.source && this.pan.positionX) { this.pan.positionX.value = s.source[0]; this.pan.positionY.value = s.source[1] + 1.3; this.pan.positionZ.value = s.source[2]; } else if (s.source) this.pan.setPosition(...s.source);
      if (s.closed && !s.calm && t > this.beat) { this.thump(t, 58, 0.34); this.thump(t + 0.24, 50, 0.22); this.beat = t + 1.05; }
      if (!this.music || s.quiet) { this.next = Math.max(this.next, t + 0.6); return; }
      while (this.next < t + 0.15) {
        const n = TUNE[this.i % TUNE.length], bar = Math.floor(this.i / 8);
        // in the eighth chapter some of the notes are missing too
        const lost = this.music.mood === 7 && (this.i * 7 + bar * 3) % 5 < 2;
        if (n !== null && !lost) this.ping(this.note(n, 1), this.next, s.closed ? 0.16 : 0.1, this.box);
        if (this.i % 16 === 0) this.padChord(this.chord++);
        this.next += (this.music.mood === 7 ? 0.42 : 0.34) * (1 + (Math.random() - 0.5) * 0.03); this.i++;
        if (this.i % TUNE.length === 0) this.next += 2.5;
      }
    }
  }
  OP.Sound = Sound;
})();
