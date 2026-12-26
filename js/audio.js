/*
 * audio.js - everything you hear is made here, note by note.
 *
 * A slowed, dusty beat: tape crackle, wide analogue brass, a distorted 808,
 * a cowbell line and a voice made of filters. Each frame opens with only the
 * pads. The drums come in when you put your first picture down, and from there
 * the track runs through its own arrangement: groove, groove with arpeggio, a
 * breakdown for brass and voice, a build, and a second drop with all of it.
 */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {});
  const hz = n => 440 * Math.pow(2, (n - 69) / 12), X = null;
  // per frame: tempo, four chords (midi), cowbell line (16 steps, two bars), bass pattern
  const SONGS = [
    { bpm: 122, ch: [[38, 57, 60, 64, 69], [34, 57, 62, 65, 69], [36, 55, 60, 64, 67], [33, 55, 61, 64, 67]], bell: [74, X, X, 74, X, 72, X, 69, X, X, 72, X, 74, X, 77, 76], bass: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0] },
    { bpm: 116, ch: [[33, 57, 60, 64, 71], [41, 57, 60, 65, 69], [38, 57, 60, 65, 69], [40, 56, 59, 64, 68]], bell: [69, X, 69, X, 72, X, X, 71, X, 69, X, X, 67, X, 68, X], bass: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0] },
    { bpm: 130, ch: [[40, 55, 59, 62, 66], [36, 55, 59, 64, 67], [33, 57, 60, 64, 67], [35, 54, 59, 63, 66]], bell: [76, 76, X, 74, X, 76, X, X, 79, X, 78, X, 76, X, 74, 71], bass: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1] },
    { bpm: 118, ch: [[37, 56, 59, 64, 68], [33, 57, 61, 64, 68], [42, 57, 61, 64, 69], [32, 56, 60, 63, 68]], bell: [73, X, X, 73, 76, X, 75, X, 73, X, X, 71, X, 72, X, X], bass: [1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0] },
    { bpm: 126, ch: [[36, 55, 60, 63, 70], [32, 56, 60, 63, 67], [41, 56, 60, 65, 68], [31, 55, 59, 62, 67]], bell: [72, X, 75, X, 74, X, X, 72, X, 70, X, 72, X, X, 67, X], bass: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0] },
    { bpm: 112, ch: [[35, 57, 62, 66, 73], [31, 55, 62, 66, 71], [38, 57, 62, 66, 69], [33, 57, 61, 64, 69]], bell: [78, X, X, 76, X, 74, X, X, 73, X, 74, X, 69, X, X, X], bass: [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
    { bpm: 134, ch: [[41, 56, 60, 63, 68], [37, 56, 61, 65, 68], [34, 58, 61, 65, 70], [36, 55, 60, 64, 67]], bell: [77, X, 77, 76, X, X, 72, X, 73, X, 72, X, 70, X, 68, 67], bass: [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1] },
    { bpm: 100, ch: [[38, 57, 62, 66, 69], [35, 57, 62, 66, 73], [31, 59, 62, 66, 69], [33, 57, 62, 64, 69]], bell: [81, X, X, X, 78, X, X, X, 76, X, X, 74, X, X, X, X], bass: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], soft: 1 },
  ];

  class Sound {
    constructor() { this.ok = false; this.vol = 0.8; this.songI = 0; this.full = 0; this.step = 0; this.bar = 0; this.loops = []; }
    start() {
      if (this.ok) { if (this.c.state !== 'running') this.c.resume(); return; }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
      const c = this.c = new AC(); this.ok = true;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.connect(c.destination);
      this.master = this.gain(this.vol, lim); this.tape = c.createBiquadFilter(); this.tape.type = 'lowpass'; this.tape.frequency.value = 15000; this.tape.connect(this.master);
      this.music = this.gain(0.0001, this.tape); this.duck = this.gain(1, this.music); this.fx = this.gain(0.9, this.master);
      const len = c.sampleRate * 3.4 | 0, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < len; i++) { const n = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8), a = 0.25 + 0.6 * i / len; lp = lp * a + n * (1 - a); d[i] = lp; } }
      const rv = c.createConvolver(); rv.buffer = ir; this.rev = this.gain(0.9); this.rev.connect(rv); rv.connect(this.tape);
      this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start(); // every pitch hangs on this
      const nb = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const cb = c.createBuffer(1, c.sampleRate * 5, c.sampleRate), cd = cb.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] = (Math.random() * 2 - 1) * 0.012; for (let k = 0; k < 90; k++) { const at = Math.random() * (cd.length - 60) | 0, a = Math.pow(Math.random(), 3) * 0.7; for (let i = 0; i < 40; i++) cd[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 6); }
      this.crackle = this.loop(cb, 0.10, 'highpass', 700, 0.5, this.tape); this.rainF = this.loop(nb, 0, 'bandpass', 2600, 0.35, this.master); this.airF = this.loop(nb, 0.05, 'lowpass', 240, 0.6, this.master);
      const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.4); } this.dist = c.createWaveShaper(); this.dist.curve = curve; const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 900; this.dist.connect(dl); dl.connect(this.gain(0.42, this.music)); // 808
      // echo that walks from ear to ear
      this.echo = this.gain(1); const dl1 = this.dA = c.createDelay(2), dl2 = this.dB = c.createDelay(2), pl = c.createStereoPanner(), pr = c.createStereoPanner(), ef = c.createBiquadFilter(); ef.type = 'bandpass'; ef.frequency.value = 1500; ef.Q.value = 0.4; pl.pan.value = -0.8; pr.pan.value = 0.8;
      this.echo.connect(ef); ef.connect(dl1); dl1.connect(pl); dl1.connect(dl2); dl2.connect(pr); dl2.connect(this.gain(0.46, dl1)); pl.connect(this.gain(0.5, this.duck)); pr.connect(this.gain(0.5, this.duck));
      this.pads = []; const pf = this.padF = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 700; pf.Q.value = 1.2; const pg = this.gain(0.5, this.duck); pf.connect(pg); pf.connect(this.gain(0.35, this.rev));
      const lfo = c.createOscillator(), lg = this.gain(260); lfo.frequency.value = 0.07; lfo.connect(lg); lg.connect(pf.frequency); lfo.start(); const wow = c.createOscillator(), wg = this.gain(7); wow.frequency.value = 0.6; wow.connect(wg); wow.start();
      for (let i = 0; i < 4; i++) for (const d of [-8, 9]) { const o = c.createOscillator(), g = this.gain(0.055, pf); o.type = 'sawtooth'; o.detune.value = d; this.bend.connect(o.detune); wg.connect(o.detune); o.connect(g); o.start(); this.pads.push(o); }
      this.next = c.currentTime + 0.1; this.chord(0, c.currentTime); this.scene(this.songI, this.rainOn, this.full); this.music.gain.setTargetAtTime(0.8, c.currentTime, 1.2);
    }
    gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    loop(buf, v, type, f, q, to) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = this.gain(v, to); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(); return { g, b, s }; }
    volume(v) { this.vol = v; if (this.ok) this.master.gain.setTargetAtTime(v, this.c.currentTime, 0.05); }
    hush(on) { if (this.ok) this.master.gain.setTargetAtTime(on ? this.vol * 0.25 : this.vol, this.c.currentTime, 0.15); }

    scene(i, rain, full) {
      this.songI = i; this.rainOn = rain; this.full = full || 0; if (!this.ok) return; const t = this.c.currentTime; this.step = 0; this.bar = 0; this.next = t + 0.15; const e = 60 / SONGS[i].bpm / 2 * 1.5; this.dA.delayTime.setValueAtTime(e, t); this.dB.delayTime.setValueAtTime(e, t); this.chord(0, t);
      this.rainF.g.gain.setTargetAtTime(rain ? 0.055 : 0, t, 0.8); this.crackle.g.gain.setTargetAtTime(SONGS[i].soft ? 0.05 : 0.10, t, 1);
    }
    chord(i, t) { const S = SONGS[this.songI], c = S.ch[i % 4]; this.pads.forEach((o, k) => o.frequency.setTargetAtTime(hz(c[1 + (k >> 1)]), t, 0.12)); this.padF.frequency.setTargetAtTime((this.full ? 1150 : 620) * (S.soft ? 1.5 : 1) + i * 90, t, 0.8); }

    /* The drop: the tape stops, a breath, and then all of it. */
    drop() {
      if (!this.ok || this.full) return; const t = this.c.currentTime, b = this.bend.offset; this.full = 1; if (SONGS[this.songI].soft) return;
      b.cancelScheduledValues(t); b.setValueAtTime(0, t); b.linearRampToValueAtTime(-1900, t + 0.75); b.setValueAtTime(0, t + 1.25); const g = this.music.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.8, t); g.linearRampToValueAtTime(0.0001, t + 0.8); g.setValueAtTime(0.9, t + 1.25);
      this.next = t + 1.25; this.step = 0; this.bar = 0; this.voice(hz(SONGS[this.songI].ch[0][3]), t + 0.55, 0.75, 0.16, 0); this.noise(t + 0.7, 0.55, 300, 6000, 0.16, 'bandpass', 1.4, this.tape); this.noise(t + 1.25, 2.2, 9000, 1500, 0.16, 'highpass', 0.5, this.rev);
    }
    /* With the camera at your eye the world sounds further off. */
    focus(on) { if (this.ok) this.tape.frequency.setTargetAtTime(on ? 2400 : 15000, this.c.currentTime, on ? 0.09 : 0.14); }
    /* Air in your ears, 0 to 1. */
    wind(k) { if (!this.ok || Math.abs(k - (this.windK || 0)) < 0.03) return; this.windK = k; const t = this.c.currentTime; this.airF.g.gain.setTargetAtTime(0.05 + k * k * 0.34, t, 0.12); this.airF.b.frequency.setTargetAtTime(240 + k * 900, t, 0.12); }
    slow(k) { if (!this.ok) return; const t = this.c.currentTime, b = this.bend.offset; b.cancelScheduledValues(t); b.setTargetAtTime(k ? -500 : 0, t, k ? 0.25 : 0.12); this.tape.frequency.setTargetAtTime(k ? 900 : 15000, t, k ? 0.2 : 0.15); }

    update() { // called every frame: books the next few steps
      if (!this.ok || this.c.state !== 'running') return; const c = this.c, S = SONGS[this.songI], d = 60 / S.bpm / 2 * 1; if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
      while (this.next < c.currentTime + 0.18) { this.seq(this.next, d); this.next += d; if (++this.step === 16) { this.step = 0; this.bar++; } }
    }
    /* Where we are in the track. a groove, b with the arpeggio, c breakdown,
       d build, e the second drop. */
    part() { const n = this.bar % 30; return n < 8 ? 'a' : n < 16 ? 'b' : n < 20 ? 'c' : n < 22 ? 'd' : 'e'; }
    seq(t, d) {
      const S = SONGS[this.songI], s = this.step, ci = this.bar % 4, ch = S.ch[ci], late = s % 2 ? d * 0.12 : 0, full = this.full && !S.soft, P = full ? this.part() : '', b = P === 'b', brk = P === 'c', build = P === 'd', top = P === 'e', drums = full && !brk && !build; if (s === 0) this.chord(ci, t);
      if (build && this.bar % 30 === 21 && s > 13) return; // hold your breath
      const melody = this.full || this.bar % 4 === 3 || S.soft; if (S.bell[s] !== X && melody && !(brk && s % 4) && (this.bar % 8 < 6 || s < 8)) { const n = S.bell[s] - (this.bar % 8 > 3 ? 12 : 0) * (s > 11 ? 1 : 0); this.bell(hz(n), t + late, S.soft ? 0.09 : brk ? 0.05 : this.full ? 0.13 : 0.045, S.soft || brk); if (top && s % 4 === 0) this.bell(hz(n + 12), t + late, 0.05); }
      if (s === 8 && this.bar % 2 === 1) this.voice(hz(ch[3]), t, d * 5, brk ? 0.15 : this.full || S.soft ? 0.12 : 0.06, this.bar % 4 === 3 ? 1 : 0);
      if (this.bar % 4 === 2 && s === 0) this.voice(hz(ch[4]), t, d * 3, 0.07, 1);
      if (top && this.bar % 2 === 0 && (s === 3 || s === 6 || s === 11)) this.voice(hz(ch[s === 6 ? 4 : 3]), t, d * 0.7, 0.10, s === 11 ? 1 : 0);
      if ((b || top) && (s % 2 === 0 || top)) this.pluck(hz(ch[1 + [0, 2, 1, 3, 2, 1, 3, 0][(s + this.bar) % 8]] + (s % 8 > 5 ? 24 : 12)), t + late, b ? 0.045 : 0.035, s % 4 < 2 ? -0.55 : 0.55);
      if (brk || top || (S.soft && this.bar % 4 > 1)) { if (s === 0) this.brass(hz(ch[4]), t, d * 9, brk ? 0.12 : 0.07); if (s === 10) this.brass(hz(ch[3] + (ci === 3 ? 0 : 12)), t, d * 6, brk ? 0.10 : 0.06); }
      if (brk && s === 0) this.sub(hz(ch[0]), t, d * 9);
      if (build) { const n = (this.bar % 30 - 20) * 16 + s; for (let k = 0; k < (n > 23 ? 4 : n > 15 ? 2 : 1); k++) if (n > 15 || n % 2 === 0) this.noise(t + k * d / (n > 23 ? 4 : n > 15 ? 2 : 1), 0.09, 1900 + n * 60, 1500, 0.05 + n * 0.007, 'bandpass', 0.7, this.music); if (n === 0) this.noise(t, d * 29, 250, 8500, 0.13, 'bandpass', 2.2, this.tape); if (s % 4 === 0) this.kick(t); }
      if (!drums) return;
      if (top && this.bar % 30 === 22 && s === 0) { this.noise(t, 2.4, 9000, 1500, 0.16, 'highpass', 0.5, this.rev); this.voice(hz(ch[3]), t, d * 7, 0.17, 0); }
      if (S.bass[s]) this.sub(hz(ch[0]), t + late, d * 3.2, b || top ? (s > 9 && this.bar % 2 ? hz(ch[0] + 12) : 0) : 0);
      if (s === 0 || s === 6 || (s === 10 && this.bar % 2) || (s === 13 && this.bar % 4 === 3) || (top && s === 3 && this.bar % 2 === 0)) this.kick(t + late);
      if (s === 4 || s === 12) this.snare(t); if ((b || top) && s === 15 && this.bar % 2) this.noise(t + late, 0.08, 1800, 1400, 0.12, 'bandpass', 0.7, this.music);
      if (this.bar % 8 === 7 && s > 11) this.tom(t, [180, 150, 122, 98][s - 12]);
      const roll = this.bar % 2 && s === 14 ? 3 : top && s === 7 ? 2 : 1; for (let k = 0; k < roll; k++) this.noise(t + late + k * d / roll, 0.05, 9000, 8000, s % 4 === 2 ? 0.10 : 0.055, 'highpass', 0.7, this.duck);
      if (s === 2 && this.bar % 2) this.noise(t, 0.26, 7600, 7000, 0.05, 'highpass', 0.7, this.duck);
      if ((b || top) && s % 4 === 2) this.noise(t, 0.16, 8200, 7600, 0.045, 'highpass', 0.7, this.duck);
    }

    env(g, t, a, v, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    osc(type, f, t, dur, to) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); this.bend.connect(o.detune); o.connect(to); o.start(t); o.stop(t + dur); return o; }
    noise(t, dur, f0, f1, v, type, q, to) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; f.type = type || 'lowpass'; f.Q.value = q || 0.7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); this.env(g, t, Math.min(0.01, dur * 0.2), v, dur); s.connect(f); f.connect(g); g.connect(to || this.fx); s.start(t, Math.random() * 2); s.stop(t + dur + 0.1); return g; }
    bell(f, t, v, soft) { const c = this.c, g = c.createGain(), b = c.createBiquadFilter(); b.type = soft ? 'lowpass' : 'bandpass'; b.frequency.value = f * (soft ? 3 : 1.9); b.Q.value = 0.8; this.env(g, t, 0.003, v * 2.2, soft ? 1.6 : 0.34); for (const [r, a] of [[1, 0.6], [1.483, 0.4]]) this.osc(soft ? 'triangle' : 'square', f * (soft && r > 1 ? 2 : r), t, soft ? 1.8 : 0.5, this.gain(a, b)); b.connect(g); g.connect(this.duck); g.connect(this.gain(soft ? 0.5 : 0.22, this.rev)); g.connect(this.gain(0.28, this.echo)); }
    sub(f, t, d, to) { const g = this.c.createGain(); this.env(g, t, 0.006, 0.85, d); const o = this.osc('sine', f * 1.5, t, d + 0.1, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); if (to) { o.frequency.setValueAtTime(f, t + d * 0.45); o.frequency.exponentialRampToValueAtTime(to, t + d * 0.7); } g.connect(this.dist); }
    tom(t, f) { const g = this.c.createGain(); this.env(g, t, 0.003, 0.4, 0.2); const o = this.osc('sine', f * 1.6, t, 0.3, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); g.connect(this.music); g.connect(this.gain(0.4, this.rev)); }
    pluck(f, t, v, pan) { const c = this.c, g = c.createGain(), b = c.createBiquadFilter(), p = c.createStereoPanner(); p.pan.value = pan; b.type = 'lowpass'; b.Q.value = 6; b.frequency.setValueAtTime(3800, t); b.frequency.exponentialRampToValueAtTime(500, t + 0.16); this.env(g, t, 0.004, v, 0.2); this.osc('sawtooth', f, t, 0.3, b); this.osc('square', f * 1.004, t, 0.3, b); b.connect(g); g.connect(p); p.connect(this.duck); g.connect(this.gain(0.6, this.echo)); }
    /* Slow brass: the filter opens after the note does, and the pitch slides
       in from wherever it was last. */
    brass(f, t, d, v) {
      const c = this.c, g = c.createGain(), b = c.createBiquadFilter(), was = this.lastB || f; this.lastB = f; b.type = 'lowpass'; b.Q.value = 2.4; b.frequency.setValueAtTime(320, t); b.frequency.linearRampToValueAtTime(2600, t + 0.35); b.frequency.exponentialRampToValueAtTime(700, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d * 1.25);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(13, t + d * 0.6); vib.connect(vg); vib.start(t); vib.stop(t + d * 1.3);
      for (const x of [-9, 0, 8]) { const o = this.osc('sawtooth', was, t, d * 1.3, b); o.detune.value = x; vg.connect(o.detune); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); } b.connect(g); g.connect(this.duck); g.connect(this.gain(0.7, this.rev)); g.connect(this.gain(0.3, this.echo));
    }
    kick(t) { const g = this.c.createGain(); this.env(g, t, 0.002, 0.9, 0.26); const o = this.osc('sine', 170, t, 0.35, g); o.frequency.exponentialRampToValueAtTime(44, t + 0.09); g.connect(this.music); this.noise(t, 0.02, 3000, 1500, 0.2, 'lowpass', 0.7, this.music); const d = this.duck.gain; d.setValueAtTime(0.32, t); d.linearRampToValueAtTime(1, t + 0.26); }
    snare(t) { this.noise(t, 0.17, 1900, 1300, 0.42, 'bandpass', 0.6, this.music); this.noise(t + 0.012, 0.13, 2600, 1800, 0.25, 'bandpass', 0.8, this.rev); const g = this.c.createGain(); this.env(g, t, 0.002, 0.22, 0.09); this.osc('triangle', 210, t, 0.15, g); g.connect(this.music); }
    /* A throat: a buzz through three moving formants. kind 0 "ah", 1 "oh". */
    voice(f, t, d, v, kind) {
      const c = this.c, out = c.createGain(), src = c.createGain(); src.gain.value = 1; this.env(out, t, 0.09, v, d); const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(26, t + 0.5); vib.connect(vg); vib.start(t); vib.stop(t + d + 0.3);
      for (const x of [-6, 7]) { const o = this.osc('sawtooth', f, t, d + 0.3, src); o.detune.value = x; vg.connect(o.detune); o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); }
      const br = c.createBufferSource(); br.buffer = this.nb; const bg = this.gain(0.10, src); br.connect(bg); br.start(t); br.stop(t + d + 0.2);
      (kind ? [[430, 1, 7], [780, 0.6, 9], [2500, 0.12, 10]] : [[760, 1, 7], [1180, 0.7, 9], [2750, 0.22, 11]]).forEach(([ff, a, q]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(ff * 0.82, t); b.frequency.linearRampToValueAtTime(ff, t + 0.14); src.connect(b); b.connect(this.gain(a * 2.4, out)); });
      out.connect(this.duck); out.connect(this.gain(0.9, this.rev));
    }

    /* moving things: one voice each, louder when near */
    attach(list) { if (!this.ok) return; this.loops.forEach(l => { l.g.gain.setTargetAtTime(0, this.c.currentTime, 0.1); l.s.stop(this.c.currentTime + 0.6); }); this.loops = list.map(m => { const P = { tram: ['bandpass', 420, 0.8], piston: ['bandpass', 190, 1.4], runner: ['bandpass', 900, 3], crane: ['bandpass', 320, 1.5], shutter: ['bandpass', 260, 1] }[m.sound] || ['bandpass', 400, 1]; const l = this.loop(this.nb, 0, P[0], P[1], P[2], this.fx); l.m = m; return l; }); }
    move(i, near, speed) { const l = this.loops[i]; if (l) l.g.gain.setTargetAtTime(Math.min(1, speed / 6) * 1.1 / (1 + near * near * 0.02), this.c.currentTime, 0.06); }

    play(n, x) {
      if (!this.ok) return; const t = this.c.currentTime, N = (...a) => this.noise(...a), tone = (f0, f1, at, d, v, type) => { const g = this.c.createGain(); this.env(g, at, 0.004, v, d); const o = this.osc(type || 'sine', f0, at, d + 0.1, g); o.frequency.exponentialRampToValueAtTime(f1, at + d); g.connect(this.fx); return g; };
      switch (n) {
        case 'raise': N(t, 0.09, 900, 2200, 0.12, 'bandpass', 1); break;
        case 'lower': N(t, 0.08, 1800, 600, 0.09, 'bandpass', 1); break;
        case 'open': N(t, 0.03, 5200, 3000, 0.6, 'bandpass', 1.2); tone(1400, 500, t, 0.03, 0.18, 'square'); break;
        case 'shut': N(t, 0.045, 3600, 1600, 0.6, 'bandpass', 1); tone(900, 240, t, 0.05, 0.2, 'square'); for (let i = 0; i < 9; i++) N(t + 0.12 + i * 0.022, 0.018, 2600, 2000, 0.13, 'bandpass', 3); N(t + 0.33, 0.04, 1500, 700, 0.22, 'bandpass', 1); break;
        case 'pick': N(t, 0.07, 3200, 1500, 0.12, 'bandpass', 0.8); break;
        case 'zoom': tone(300, 520, t, 0.07, 0.035, 'sawtooth'); N(t, 0.05, 3000, 4200, 0.05, 'bandpass', 3); break;
        case 'turn': N(t, 0.05, 2400, 3400, 0.12, 'bandpass', 1); break;
        case 'place': tone(120, 38, t, 0.5, 0.8); N(t, 0.4, 5000, 200, 0.35, 'lowpass', 0.8); N(t, 1.1, 400, 5000, 0.12, 'bandpass', 2, this.rev); tone(880, 884, t + 0.02, 0.9, 0.05); break;
        case 'enter': N(t, 0.9, 200, 5200, 0.4, 'bandpass', 1.4); N(t + 0.9, 0.7, 4000, 160, 0.3, 'lowpass', 0.7); tone(70, 420, t, 0.9, 0.18, 'sawtooth'); break;
        case 'undo': N(t, 0.3, 900, 4200, 0.14, 'bandpass', 2); break;
        case 'no': tone(150, 140, t, 0.09, 0.2, 'square'); tone(150, 130, t + 0.12, 0.14, 0.2, 'square'); break;
        case 'step': N(t, 0.055, 700 + Math.random() * 400, 260, 0.13, 'bandpass', 0.7); if (this.rainOn) N(t + 0.01, 0.09, 4200, 2200, 0.05, 'bandpass', 0.8); break;
        case 'jump': if (x) tone(170 + x * 190, 300 + x * 260, t, 0.09, 0.05 + x * 0.05, 'triangle'); N(t, 0.12, 500, 1400, 0.10, 'bandpass', 0.8); break;
        case 'land': tone(95, 45, t, 0.13, Math.min(0.5, 0.1 + Math.abs(x || 0) * 0.03)); N(t, 0.1, 1800, 400, 0.14, 'lowpass', 0.8); break;
        case 'fell': N(t, 0.6, 1800, 120, 0.25, 'lowpass', 0.8); break;
        case 'scan': tone(1250, 1250, t, 0.12, 0.08, 'square'); tone(1670, 1670, t + 0.14, 0.3, 0.08, 'square'); N(t, 0.8, 7000, 300, 0.2, 'bandpass', 1.2); break;
        case 'radio': N(t, 0.07, 1700, 2300, 0.14, 'bandpass', 3); N(t + 0.09, 0.05, 2400, 1900, 0.09, 'bandpass', 4); break;
        case 'beep': tone(x || 980, x || 980, t, 0.07, 0.16, 'square'); break;
        case 'exit': N(t, 1.4, 300, 7000, 0.3, 'bandpass', 0.8, this.rev); break;
        case 'flash': N(t, 0.04, 6000, 3000, 0.9, 'highpass', 0.6); tone(3200, 9000, t + 0.05, 1.8, 0.02); break;
      }
    }
    stopMusic(s) { if (this.ok) { this.music.gain.cancelScheduledValues(this.c.currentTime); this.music.gain.setTargetAtTime(0.0001, this.c.currentTime, s || 0.05); } }
    startMusic(s) { if (this.ok) { this.music.gain.cancelScheduledValues(this.c.currentTime); this.music.gain.setTargetAtTime(0.85, this.c.currentTime, s || 1); } }
  }
  LT.Sound = Sound; LT.SONGS = SONGS;
})();
