import type { Role, ServerMsg } from '@lr/shared';

/**
 * All sound is synthesised with the Web Audio API: a soft ambient pad, a
 * little wind, and pentatonic chimes. No audio files to load.
 */

type Fx = Extract<ServerMsg, { t: 'fx' }>;

// D major pentatonic, gentle and impossible to sound "wrong"
const SCALE = [293.66, 329.63, 369.99, 440, 493.88];
const note = (i: number) => SCALE[((i % 5) + 5) % 5]! * 2 ** Math.floor(i / 5);

class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private wet!: GainNode;
  private ambient: GainNode | null = null;
  private muted = false;

  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    // a cheap synthetic reverb for everything sparkly
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.8;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    verb.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    this.wet.connect(verb).connect(this.master);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.15);
  }

  /** Soft pad + wind. Fades in; call stopAmbient to fade out. */
  startAmbient() {
    const ctx = this.ctx;
    if (!ctx || this.ambient) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, ctx.currentTime, 2.5);
    out.connect(this.master);
    this.ambient = out;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(out);
    for (const [f, g] of [
      [146.83, 0.03],
      [220, 0.022],
      [277.18, 0.012],
      [369.99, 0.01],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + Math.random() * 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 3;
      lfo.connect(lfoGain).connect(o.detune);
      const gain = ctx.createGain();
      gain.gain.value = g;
      o.connect(gain).connect(lp);
      o.start();
      lfo.start();
    }
    // wind
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.012;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.07;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.008;
    windLfo.connect(windLfoGain).connect(windGain.gain);
    noise.connect(bp).connect(windGain).connect(out);
    noise.start();
    windLfo.start();
  }

  stopAmbient() {
    if (!this.ctx || !this.ambient) return;
    const a = this.ambient;
    a.gain.setTargetAtTime(0, this.ctx.currentTime, 0.8);
    this.ambient = null;
    setTimeout(() => a.disconnect(), 4000);
  }

  chime(freq: number, vol = 0.1, when = 0, decay = 1.8, type: OscillatorType = 'sine') {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.master);
    g.connect(this.wet);
    for (const [mult, amp] of [
      [1, 1],
      [2, 0.25],
      [3.01, 0.08],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = mult === 1 ? type : 'sine';
      o.frequency.value = freq * mult;
      const pg = ctx.createGain();
      pg.gain.value = amp;
      o.connect(pg).connect(g);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  private thud() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  /** a soft stony scrape for rocks sliding */
  private rumble() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t);
    this.chime(110, 0.04, 0.02, 0.5, 'sine');
  }

  private swell(from: number, to: number, dur: number, vol = 0.05) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
    o.connect(g);
    g.connect(this.wet);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.7);
  }

  meet() {
    this.unlock();
    this.startAmbient();
    this.chime(note(5), 0.09, 0.0, 2.4);
    this.chime(note(7), 0.08, 0.45, 2.6);
  }

  friendship() {
    [0, 2, 4, 7, 9].forEach((n, i) => this.chime(note(n + 5), 0.07, i * 0.12, 2.6));
  }

  fx(msg: Fx, me: Role) {
    const mine = msg.role === me;
    switch (msg.kind) {
      case 'plate':
        if (msg.on) this.chime(note(mine ? 2 : 4), 0.08, 0, 2.2, 'triangle');
        return;
      case 'bridges-lock':
        [0, 2, 4, 5].forEach((n, i) => this.chime(note(n + 3), 0.08, i * 0.14, 2.4));
        return;
      case 'toggle':
        this.chime(mine ? note(8) : note(6), 0.07, 0, 1.4, mine ? 'sine' : 'triangle');
        return;
      case 'press':
        this.chime(note(mine ? 9 : 7), 0.07, 0, 0.9, 'triangle');
        return;
      case 'latch':
        [0, 4, 7, 9].forEach((n) => this.chime(note(n + 5), 0.06, 0, 2.6));
        return;
      case 'push':
        this.rumble();
        return;
      case 'floor':
        if (msg.on) this.chime(note(3), 0.06, 0, 1.6, 'triangle');
        return;
      case 'beam-grow':
        return; // the beam component plays a rising note per segment
      case 'awaken':
        this.swell(220, 880, 2.2, 0.05);
        [0, 4, 7].forEach((n, i) => this.chime(note(n + 5), 0.06, 0.6 + i * 0.2, 3));
        return;
      case 'stone':
        if (msg.on) this.chime(note(mine ? 7 : 9), 0.07, 0, 2.0, 'triangle');
        return;
      case 'hold':
        if (msg.on) this.swell(294, 587, 1.4, 0.06);
        return;
      case 'complete': {
        const seq = [0, 2, 4, 5, 7, 9, 10, 12, 14];
        seq.forEach((n, i) => this.chime(note(n + 5), 0.075, i * 0.11, 3.2));
        [0, 4, 7].forEach((n) => this.chime(note(n), 0.05, 1.2, 5, 'triangle'));
        return;
      }
      case 'refused':
        this.thud();
        return;
    }
  }

  beamNote(step: number) {
    this.chime(note(step + 3), 0.05, 0, 1.6);
  }

  tap() {
    this.chime(note(10), 0.012, 0, 0.4);
  }
}

export const sound = new Sound();
