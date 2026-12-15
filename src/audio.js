/* Procedural Web Audio: crypt drone + arpeggio music and dynamic stereo SFX. No audio files. */
window.OB = window.OB || {};
(function (OB) {
  const A = (OB.Audio = { ctx: null, on: true, master: null, mus: null, sfxg: null, playing: false, step: 0, next: 0, timer: 0, lastHit: 0, coinN: 0, coinT: 0 });
  const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const PROG = [45, 41, 43, 40]; // A2 F2 G2 E2 root drone, minor crypt feel
  A.init = () => {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.on ? 0.8 : 0; A.master.connect(A.ctx.destination);
      A.mus = A.ctx.createGain(); A.mus.gain.value = 0.22; A.mus.connect(A.master);
      A.sfxg = A.ctx.createGain(); A.sfxg.gain.value = 0.55; A.sfxg.connect(A.master);
      if (A.ctx.state === 'suspended') A.ctx.resume();
      A.startMusic();
    } catch (e) { A.ctx = null; }
  };
  A.setOn = (v) => { A.on = !!v; if (A.master) A.master.gain.setTargetAtTime(A.on ? 0.8 : 0, A.ctx.currentTime, 0.05); };
  const pan = (p) => {
    if (A.ctx.createStereoPanner) { const s = A.ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p || 0)); s.connect(A.sfxg); return s; }
    return A.sfxg;
  };
  const tone = (dest, type, f, t0, dur, vol, f2) => {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
  };
  const noise = (dest, t0, dur, vol, hp) => {
    const n = Math.floor(A.ctx.sampleRate * dur), b = A.ctx.createBuffer(1, n, A.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), f = A.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 800; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(dest); s.start(t0);
  };
  /* music scheduler: slow drone + minor arpeggio, loops forever */
  A.startMusic = () => {
    if (A.playing || !A.ctx) return;
    A.playing = true; A.next = A.ctx.currentTime + 0.1; A.step = 0;
    const sched = () => {
      if (!A.ctx) return;
      while (A.next < A.ctx.currentTime + 0.4) {
        const s = A.step, bar = Math.floor(s / 16) % 4, root = PROG[bar], t = A.next;
        if (s % 16 === 0) { tone(A.mus, 'sawtooth', NOTE(root), t, 2.6, 0.16); tone(A.mus, 'triangle', NOTE(root - 12), t, 2.8, 0.22); }
        const scale = [0, 3, 7, 10, 12, 10, 7, 3];
        if (s % 2 === 0) { const nn = root + 24 + scale[(s / 2) % 8]; const p = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null; if (p) { p.pan.value = Math.sin(s * 0.7) * 0.6; p.connect(A.mus); } tone(p || A.mus, 'square', NOTE(nn), t, 0.22, 0.05); }
        if (s % 16 === 8) noise(A.mus, t, 0.08, 0.05, 6000);
        A.next += 0.2; A.step++;
      }
    };
    A.timer = setInterval(sched, 120); sched();
  };
  /* SFX */
  A.hit = (combo, crit, p) => {
    if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; if (t - A.lastHit < 0.035) return; A.lastHit = t;
    const f = 180 * Math.pow(2, (Math.min(combo || 0, 24) % 12) / 12 + (Math.random() - 0.5) * 0.08) * (crit ? 1.6 : 1);
    const d = pan(p); tone(d, crit ? 'sawtooth' : 'square', f, t, 0.09, crit ? 0.22 : 0.12, f * 0.55); noise(d, t, 0.04, 0.06, 2500);
  };
  A.coin = () => {
    if (!A.ctx || !A.on) return; const t = A.ctx.currentTime;
    if (t - A.coinT > 0.35) A.coinN = 0; A.coinT = t; A.coinN = Math.min(A.coinN + 1, 14);
    const f = 880 * Math.pow(2, A.coinN / 12 * 1.0), d = pan((Math.random() - 0.5) * 0.4);
    tone(d, 'triangle', f, t, 0.12, 0.12); tone(d, 'sine', f * 2.01, t + 0.02, 0.2, 0.07);
  };
  A.burst = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; tone(pan(-0.5), 'sawtooth', 300, t, 0.5, 0.25, 40); tone(pan(0.5), 'square', 600, t, 0.4, 0.15, 60); noise(A.sfxg, t, 0.5, 0.2, 300); };
  A.circle = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; tone(pan(0), 'triangle', 220, t, 0.6, 0.22, 880); noise(A.sfxg, t, 0.35, 0.12, 1200); };
  A.levelup = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; [0, 4, 7, 12].forEach((n, i) => tone(pan(i % 2 ? 0.4 : -0.4), 'square', NOTE(72 + n), t + i * 0.08, 0.2, 0.14)); };
  A.pick = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; tone(pan(0), 'triangle', NOTE(76), t, 0.12, 0.16); tone(pan(0), 'triangle', NOTE(83), t + 0.07, 0.2, 0.16); };
  A.drop = (r) => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; const n = [0, 4, 7, 11, 14].slice(0, 2 + (r || 0)); n.forEach((x, i) => tone(pan(0.3 * (i % 2 ? 1 : -1)), 'square', NOTE(79 + x), t + i * 0.07, 0.25, 0.13)); };
  A.hurt = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; tone(pan(0), 'sawtooth', 110, t, 0.18, 0.2, 50); };
  A.ui = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; tone(pan(0), 'square', 520, t, 0.05, 0.08); };
  A.boom = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; noise(A.sfxg, t, 0.4, 0.3, 120); tone(pan(0), 'sine', 90, t, 0.4, 0.3, 30); };
  A.lose = () => { if (!A.ctx || !A.on) return; const t = A.ctx.currentTime; [0, -3, -7, -12].forEach((n, i) => tone(pan(0), 'sawtooth', NOTE(60 + n), t + i * 0.18, 0.4, 0.14)); };
})(window.OB);
