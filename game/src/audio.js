// Synthesised sound for Mothlight Cove: no audio files, only WebAudio.
//
// Everything is built from two primitives — a pitched oscillator with an
// envelope, and filtered noise — so the cast whoosh, the splash, the reel
// clicks, the catch jingle and the lake ambience all cost zero bytes of
// assets. The context is created lazily on the first user gesture, as
// browsers require; until then every method is a polite no-op.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.ambientNodes = null;
    this.lastClick = 0;
    this.lastCreak = 0;
  }

  /** Create the context (call from a click/key handler). Safe to repeat. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.55 : 0;
    this.master.connect(this.ctx.destination);
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) {
      this.master.gain.linearRampToValueAtTime(
        on ? 0.55 : 0, this.ctx.currentTime + 0.15);
    }
  }

  /** One oscillator note with a soft attack/decay envelope. */
  tone({ freq = 440, end = null, dur = 0.2, type = 'sine', vol = 0.2, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** A burst of filtered noise: splashes, whooshes, rain. */
  noise({ dur = 0.3, vol = 0.2, freq = 1200, end = null, q = 0.8, delay = 0, type = 'bandpass' }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t0);
    if (end) filter.frequency.exponentialRampToValueAtTime(Math.max(40, end), t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.03, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  // ---- the game's vocabulary of sounds --------------------------------

  castWhoosh(power) {
    this.noise({ dur: 0.45, vol: 0.12 + power * 0.14, freq: 500, end: 2400, q: 1.6 });
  }

  splash(big = 1) {
    this.noise({ dur: 0.35 * big, vol: 0.22, freq: 1800, end: 500, q: 0.6 });
    this.tone({ freq: 320, end: 140, dur: 0.18, vol: 0.08, type: 'sine' });
  }

  plip() {
    this.tone({ freq: 880, end: 420, dur: 0.09, vol: 0.07 });
  }

  nibble() {
    this.tone({ freq: 660, end: 520, dur: 0.07, vol: 0.05 });
    this.noise({ dur: 0.08, vol: 0.04, freq: 2600, q: 2 });
  }

  bite() {
    this.tone({ freq: 520, end: 980, dur: 0.12, vol: 0.14, type: 'triangle' });
    this.splash(0.7);
  }

  hookSet(perfect) {
    this.noise({ dur: 0.2, vol: 0.16, freq: 900, end: 2600, q: 2 });
    if (perfect) {
      this.tone({ freq: 1175, dur: 0.16, vol: 0.1, type: 'triangle' });
      this.tone({ freq: 1568, dur: 0.22, vol: 0.09, type: 'triangle', delay: 0.07 });
    }
  }

  /** Reel ratchet; throttled so holding the button does not buzz. */
  reelClick(rate = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastClick < 0.055 / rate) return;
    this.lastClick = now;
    this.noise({ dur: 0.03, vol: 0.05, freq: 3400, q: 3 });
  }

  /** Rod creak when the tension meter is in the red. */
  creak() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCreak < 0.4) return;
    this.lastCreak = now;
    this.tone({ freq: 140 + Math.random() * 60, end: 90, dur: 0.22, vol: 0.05, type: 'sawtooth' });
  }

  lineSnap() {
    this.noise({ dur: 0.12, vol: 0.25, freq: 3000, end: 700, q: 1 });
    this.tone({ freq: 1400, end: 300, dur: 0.25, vol: 0.1, type: 'triangle' });
  }

  escape() {
    this.tone({ freq: 440, end: 220, dur: 0.4, vol: 0.1, type: 'triangle' });
    this.splash(0.8);
  }

  /** Catch jingle; rarer fish get a longer, brighter arpeggio. */
  catchJingle(rarity) {
    const base = [523, 659, 784, 1047, 1319, 1568];
    const notes = 3 + rarity;
    for (let i = 0; i < notes; i++) {
      this.tone({
        freq: base[Math.min(i, base.length - 1)],
        dur: 0.34, vol: 0.13, type: 'triangle', delay: i * 0.09,
      });
    }
    if (rarity >= 3) {
      this.noise({ dur: 0.7, vol: 0.05, freq: 5200, q: 2, delay: 0.2 });
    }
  }

  coin() {
    this.tone({ freq: 1320, dur: 0.09, vol: 0.1, type: 'square' });
    this.tone({ freq: 1760, dur: 0.22, vol: 0.09, type: 'square', delay: 0.07 });
  }

  buy() {
    this.coin();
    this.tone({ freq: 880, dur: 0.3, vol: 0.08, type: 'triangle', delay: 0.12 });
  }

  denied() {
    this.tone({ freq: 200, end: 150, dur: 0.18, vol: 0.1, type: 'square' });
  }

  questDone() {
    [784, 988, 1175].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.3, vol: 0.1, type: 'triangle', delay: i * 0.1 }));
  }

  uiClick() {
    this.tone({ freq: 740, end: 620, dur: 0.06, vol: 0.05, type: 'triangle' });
  }

  bird() {
    const f = 2200 + Math.random() * 900;
    this.tone({ freq: f, end: f * 1.25, dur: 0.09, vol: 0.025 });
    this.tone({ freq: f * 1.1, end: f * 0.85, dur: 0.12, vol: 0.02, delay: 0.13 });
  }

  /**
   * Looping lake ambience: slow filtered noise breathing like small waves
   * on the dock posts. Started once after the first gesture.
   */
  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    const len = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Pinkish noise: integrate white noise a little for a softer wash.
      const white = Math.random() * 2 - 1;
      last = last * 0.97 + white * 0.03;
      data[i] = last * 3.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
    this.ambientNodes = { src, lfo, gain };
  }
}
