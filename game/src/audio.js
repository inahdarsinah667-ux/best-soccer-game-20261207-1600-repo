// Sunday League Chaos — every sound is synthesised with WebAudio.
// No audio files, no network: a whistle, a boot on a ball, a crowd that
// roars when the ball crosses the line, and a click for the menus.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.cheerGain = null;
  }

  // Browsers only let audio start after a gesture; call this from the
  // first key or click so later sounds are allowed to play.
  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // A short burst of filtered white noise — the thump of a boot, a splash.
  noiseBurst({ at = 0, dur = 0.12, freq = 800, gain = 0.25, type = 'lowpass' } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.now() + at;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
  }

  // A sine that slides down in pitch — a kicked ball, a bouncing ball.
  thump({ at = 0, from = 160, to = 55, dur = 0.14, gain = 0.4 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.now() + at;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  kick(power = 1) {
    this.thump({ from: 150 + 60 * power, to: 50, dur: 0.12, gain: 0.3 + 0.25 * power });
    this.noiseBurst({ dur: 0.08, freq: 1400, gain: 0.18 });
  }

  bounce() {
    this.thump({ from: 110, to: 60, dur: 0.07, gain: 0.12 });
  }

  click() {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'square'; osc.frequency.value = 660;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.07);
  }

  // The referee's whistle: two peeps, with a little wobble.
  whistle(blasts = 2) {
    if (!this.ctx || this.muted) return;
    for (let b = 0; b < blasts; b++) {
      const t = this.now() + b * 0.32;
      const osc = this.ctx.createOscillator();
      osc.type = 'square'; osc.frequency.value = 2350;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 32;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 90;
      lfo.connect(lfoGain).connect(osc.frequency);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.3);
      lfo.start(t); lfo.stop(t + 0.3);
    }
  }

  // The crowd: looping filtered noise that swells, then fades. The roar
  // after a goal is longer and louder than the murmur after a save.
  cheer(big = true) {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    const dur = big ? 2.6 : 1.1;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.min(1, i / (len * 0.12)) * (1 - i / len);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(big ? 0.5 : 0.22, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
  }

  // A low, constant murmur under play, so the ground never feels empty.
  startMurmur() {
    if (!this.ctx || this.muted || this.cheerGain) return;
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 500; filter.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.value = 0.035;
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start();
    this.cheerGain = g;
  }
}
