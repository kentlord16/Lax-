// All sound is synthesised with WebAudio so the game ships with zero audio
// files. Drop real recordings in public/audio and list them in
// public/audio/manifest.json to override any of these by name (see AUDIO.md).

import { thump } from './haptics';

type Opt = { vol?: number; rate?: number };

interface Manifest {
  sfx?: Record<string, string | string[]>;
  music?: Record<string, string | string[]>;
}

export class AudioSys {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  mus!: GainNode;
  crowdG!: GainNode;
  noise!: AudioBuffer;
  files = new Map<string, AudioBuffer[]>();
  musicFiles: Record<string, string[]> = {};
  musicEl: HTMLAudioElement | null = null;
  vol = { sfx: 0.9, music: 0.5, voice: 0.8, crowd: 0.7 };
  private crowdOn = false;
  private crowdBase = 0.2;
  private seqTimer = 0;
  private seqStep = 0;
  private seqNext = 0;
  private seqKind = '';
  private drive!: WaveShaperNode;
  private voice: SpeechSynthesisVoice | null = null;
  private lastSay = 0;
  private manifestLoaded = false;
  /** Set on the copy that's writing to a strip of tape: how far along it the next sound goes. */
  private at = -1;

  /** The desk everything runs through. */
  private wire(c: BaseAudioContext) {
    this.ctx = c as AudioContext;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(c.destination);
    this.sfx = c.createGain();
    this.mus = c.createGain();
    this.crowdG = c.createGain();
    this.crowdG.gain.value = 0;
    this.sfx.connect(this.master);
    this.mus.connect(this.master);
    this.crowdG.connect(this.master);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    this.drive = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = i / 128 - 1;
      curve[i] = Math.tanh(x * 3.2);
    }
    this.drive.curve = curve;
    this.drive.connect(this.mus);
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.wire(new AC());
      this.applyVol();
      this.loadManifest();
    }
    // (an iPhone has a third way of being off, for when somebody rings)
    if (this.ctx!.state !== 'running') void this.ctx!.resume().catch(() => {});
  }

  /** The time a sound starts from: now, or wherever we are on the tape. */
  private now() {
    return this.at >= 0 ? this.at : this.ctx!.currentTime;
  }

  /**
   * The same sounds onto a strip of tape instead of out of the speaker, for a clip: `cues` say what plays when,
   * `crowd` is how loud the place is ([seconds, 0..1], in order), `beat` where the music comes in (-1 never).
   */
  async bounce(len: number, cues: { t: number; n: string; vol?: number; rate?: number }[], crowd: [number, number][], beat = -1): Promise<AudioBuffer | null> {
    const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OC) return null;
    try {
      const c = new OC(2, Math.ceil(len * 48000), 48000);
      const a: AudioSys = Object.assign(Object.create(AudioSys.prototype), { files: this.files, musicFiles: {}, seqKind: 'game', crowdOn: false, crowdBase: 0.2 });
      a.wire(c);
      a.sfx.gain.value = 0.9;
      a.mus.gain.value = 0.3;
      for (const q of cues) {
        a.at = Math.max(0, q.t);
        a.play(q.n, { vol: q.vol, rate: q.rate });
      }
      if (beat >= 0) {
        const sl = 60 / 96 / 4;
        for (let i = 0, t = beat; t < len; t += i++ % 2 === 0 ? sl * 1.14 : sl * 0.86) {
          a.at = t;
          a.step(i % 64, 0, sl);
        }
      }
      a.at = 0;
      a.crowd(true, 1);
      const g = a.crowdG.gain;
      g.setValueAtTime(0.0001, 0);
      for (const [t, k] of crowd) g.linearRampToValueAtTime(0.02 + k * 0.2, t);
      // and out with the picture
      a.master.gain.setValueAtTime(1, Math.max(0, len - 0.5));
      a.master.gain.linearRampToValueAtTime(0.0001, len);
      return await c.startRendering();
    } catch {
      return null;
    }
  }

  /** Silence everything while an ad plays. */
  /** Nobody's looking: not a sound till they're back. */
  sleep(on: boolean) {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
    if (on) this.musicEl?.pause();
    else void this.musicEl?.play().catch(() => {});
  }

  hush(on: boolean) {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.04);
    if (this.musicEl) {
      if (on) this.musicEl.pause();
      else this.musicEl.play().catch(() => {});
    }
  }

  applyVol() {
    if (!this.ctx) return;
    this.sfx.gain.value = this.vol.sfx;
    this.mus.gain.value = this.vol.music * 0.55;
    if (this.musicEl) this.musicEl.volume = this.vol.music * 0.7;
  }

  private async loadManifest() {
    if (this.manifestLoaded || !this.ctx) return;
    this.manifestLoaded = true;
    try {
      const r = await fetch('./audio/manifest.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const m: Manifest = await r.json();
      for (const [name, f] of Object.entries(m.sfx || {})) {
        const list = Array.isArray(f) ? f : [f];
        const bufs: AudioBuffer[] = [];
        for (const file of list) {
          try {
            const ab = await (await fetch('./audio/' + file)).arrayBuffer();
            bufs.push(await this.ctx.decodeAudioData(ab));
          } catch {
            /* missing file: keep the synth */
          }
        }
        if (bufs.length) this.files.set(name, bufs);
      }
      for (const [name, f] of Object.entries(m.music || {})) this.musicFiles[name] = (Array.isArray(f) ? f : [f]).map((x) => './audio/' + x);
      if (this.seqKind && this.musicFiles[this.seqKind]) this.music(this.seqKind, true);
    } catch {
      /* no manifest: all synth */
    }
  }

  // ------------------------------------------------------------ primitives

  private env(g: GainNode, t: number, a: number, d: number, peak: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  /** Slower and deeper, or quicker and higher: what `rate` does to a sound that's made rather than played. */
  private pk = 1;

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, when = 0, dest?: AudioNode) {
    f0 *= this.pk;
    f1 *= this.pk;
    dur /= this.pk;
    const c = this.ctx!;
    const t = this.now() + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    this.env(g, t, 0.004, dur, vol);
    o.connect(g);
    g.connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private nz(ftype: BiquadFilterType, f0: number, f1: number, q: number, dur: number, vol: number, when = 0, attack = 0.003, dest?: AudioNode) {
    f0 *= this.pk;
    f1 *= this.pk;
    dur /= this.pk;
    const c = this.ctx!;
    const t = this.now() + when;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = ftype;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain();
    this.env(g, t, attack, dur, vol);
    s.connect(f);
    f.connect(g);
    g.connect(dest || this.sfx);
    s.start(t, Math.random());
    s.stop(t + attack + dur + 0.05);
  }

  /** Play a named effect. */
  play(name: string, o: Opt = {}) {
    const c = this.ctx;
    if (!c || (c.state !== 'running' && this.at < 0)) return;
    const v = o.vol ?? 1;
    const file = this.files.get(name);
    if (file) {
      const s = c.createBufferSource();
      s.buffer = file[Math.floor(Math.random() * file.length)];
      s.playbackRate.value = o.rate ?? 1;
      const g = c.createGain();
      g.gain.value = v;
      s.connect(g);
      g.connect(this.sfx);
      s.start(this.now());
      return;
    }
    this.pk = o.rate ?? 1;
    this.synth(name, v, c);
    this.pk = 1;
  }

  private synth(name: string, v: number, c: BaseAudioContext) {
    const j = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'click':
        this.tone('square', 660 * j, 440, 0.05, 0.12 * v);
        break;
      case 'back':
        this.tone('square', 330, 220, 0.07, 0.12 * v);
        break;
      case 'confirm':
        this.tone('square', 440, 440, 0.06, 0.12 * v);
        this.tone('square', 660, 660, 0.09, 0.12 * v, 0.07);
        this.nz('highpass', 4000, 4000, 1, 0.08, 0.1 * v, 0.07);
        break;
      case 'pass':
        this.nz('bandpass', 1800 * j, 3200, 1.2, 0.07, 0.22 * v);
        break;
      case 'catch':
        this.nz('highpass', 2500, 2500, 1, 0.03, 0.2 * v);
        this.tone('triangle', 520 * j, 300, 0.05, 0.16 * v);
        break;
      case 'scoop':
        this.nz('bandpass', 900 * j, 1900, 2, 0.08, 0.16 * v);
        break;
      case 'shot':
        this.nz('bandpass', 700, 3600, 0.9, 0.14, 0.42 * v);
        this.tone('sine', 150, 60, 0.1, 0.3 * v);
        break;
      case 'rip':
        this.nz('highpass', 3000, 6000, 1, 0.06, 0.4 * v);
        this.tone('sawtooth', 900, 200, 0.12, 0.14 * v);
        break;
      case 'check':
        this.nz('bandpass', 2400 * j, 1800, 5, 0.035, 0.5 * v);
        this.tone('square', 980 * j, 700, 0.025, 0.12 * v);
        this.nz('bandpass', 3100 * j, 2600, 6, 0.03, 0.35 * v, 0.03);
        break;
      case 'strip':
        this.play('check', { vol: v });
        this.tone('triangle', 1400, 1900, 0.12, 0.18 * v, 0.03);
        break;
      case 'hit':
        this.tone('sine', 120 * j, 45, 0.16, 0.6 * v);
        this.nz('lowpass', 900, 200, 0.7, 0.12, 0.4 * v);
        break;
      case 'bighit':
        this.tone('sine', 110, 30, 0.34, 1.0 * v);
        this.tone('square', 70, 35, 0.2, 0.25 * v);
        this.nz('lowpass', 2200, 150, 0.7, 0.3, 0.75 * v);
        this.nz('bandpass', 3200, 1200, 2, 0.09, 0.3 * v, 0.01);
        break;
      case 'boards':
        this.tone('sine', 85, 50, 0.3, 0.6 * v);
        this.nz('bandpass', 340 * j, 240, 3, 0.45, 0.5 * v);
        for (let i = 0; i < 5; i++) this.nz('bandpass', 2600 + i * 400, 2200, 9, 0.05, 0.16 * v, 0.03 + i * 0.045);
        break;
      case 'thud':
        this.tone('sine', 140 * j, 70, 0.08, 0.3 * v);
        this.nz('lowpass', 700, 300, 0.7, 0.06, 0.18 * v);
        break;
      case 'bounce':
        this.tone('sine', 300 * j, 160, 0.04, 0.12 * v);
        break;
      case 'post':
        this.tone('sine', 2140, 2140, 0.7, 0.4 * v);
        this.tone('sine', 3210, 3210, 0.5, 0.26 * v);
        this.tone('sine', 5350, 5350, 0.25, 0.12 * v);
        this.nz('highpass', 5000, 5000, 1, 0.03, 0.3 * v);
        break;
      case 'net':
        this.nz('lowpass', 2600, 500, 0.8, 0.3, 0.5 * v);
        break;
      case 'save':
        this.tone('sine', 190, 90, 0.09, 0.45 * v);
        this.nz('bandpass', 1300, 800, 1.5, 0.07, 0.4 * v);
        break;
      case 'dodge':
        this.nz('bandpass', 500, 2200, 0.8, 0.16, 0.2 * v, 0, 0.04);
        break;
      case 'whiff':
        this.nz('bandpass', 1500, 600, 1.1, 0.1, 0.12 * v, 0, 0.02);
        break;
      case 'ankles':
        this.nz('bandpass', 3000, 300, 3, 0.25, 0.35 * v);
        this.tone('sawtooth', 700, 120, 0.25, 0.1 * v);
        break;
      case 'whistle': {
        const cc = c;
        const t = this.now();
        const osc = cc.createOscillator();
        const lfo = cc.createOscillator();
        const lg = cc.createGain();
        const g = cc.createGain();
        osc.type = 'sine';
        osc.frequency.value = 2850;
        lfo.frequency.value = 42;
        lg.gain.value = 140;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.3 * v, t + 0.02);
        g.gain.setValueAtTime(0.3 * v, t + 0.34);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
        osc.connect(g);
        g.connect(this.sfx);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + 0.5);
        lfo.stop(t + 0.5);
        this.nz('bandpass', 2900, 2900, 3, 0.4, 0.08 * v);
        break;
      }
      case 'horn':
        for (const f of [116, 174, 233, 349]) {
          this.tone('sawtooth', f, f, 1.5, 0.2 * v);
          this.tone('square', f * 1.005, f * 1.005, 1.5, 0.07 * v);
        }
        break;
      case 'buzzer':
        this.tone('square', 233, 233, 0.75, 0.22 * v);
        this.tone('sawtooth', 236, 236, 0.75, 0.16 * v);
        break;
      case 'cheer':
        this.nz('bandpass', 900, 1500, 0.5, 2.2, 0.55 * v, 0, 0.25);
        this.nz('bandpass', 2400, 2000, 0.8, 1.8, 0.2 * v, 0.1, 0.3);
        break;
      case 'ooh':
        this.nz('bandpass', 600, 420, 1.2, 0.8, 0.35 * v, 0, 0.12);
        break;
      case 'boo':
        this.nz('bandpass', 300, 220, 2, 1.2, 0.3 * v, 0, 0.2);
        break;
      case 'grit':
        this.nz('bandpass', 300, 5000, 2, 0.5, 0.4 * v, 0, 0.4);
        for (const f of [82.4, 123.5, 164.8]) this.tone('sawtooth', f, f, 1.1, 0.3 * v, 0.45, this.drive);
        this.tone('sine', 60, 30, 0.5, 0.8 * v, 0.45);
        break;
      case 'ready':
        this.tone('square', 392, 392, 0.08, 0.14 * v);
        this.tone('square', 523, 523, 0.08, 0.14 * v, 0.09);
        this.tone('square', 784, 784, 0.16, 0.14 * v, 0.18);
        break;
      case 'tick':
        this.tone('triangle', 1760, 1760, 0.035, 0.16 * v);
        this.tone('sine', 2637, 2637, 0.05, 0.08 * v, 0.02);
        break;
      case 'cash':
        this.tone('triangle', 1318, 1318, 0.09, 0.2 * v);
        this.tone('triangle', 1760, 1760, 0.22, 0.2 * v, 0.08);
        break;
      case 'win':
        [392, 523, 659, 784].forEach((f, i) => this.tone('sawtooth', f, f, 0.3, 0.16 * v, i * 0.13, this.drive));
        break;
      case 'talk': {
        // one syllable of somebody mouthing off: a buzz with a shape round it
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = (420 + Math.random() * 1100) * this.pk;
        f.Q.value = 2.2;
        f.connect(this.sfx);
        this.tone('sawtooth', 158 * j, 122 * j, 0.075, 0.55 * v, 0, f);
        this.tone('square', 161 * j, 126 * j, 0.065, 0.2 * v, 0, f);
        break;
      }
      case 'thunder': {
        // the crack, if it was close, then the sky rolling over
        const near = Math.max(0, v - 0.45);
        if (near > 0) {
          this.nz('highpass', 1800, 700, 0.6, 0.16, 0.7 * near);
          this.nz('bandpass', 900 * j, 260, 0.8, 0.5, 0.8 * near, 0.03);
        }
        this.nz('lowpass', 420 * j, 60, 0.8, 1.5, 0.85 * v, 0.02, 0.05 + (1 - v) * 0.4);
        this.nz('lowpass', 170, 55, 1.2, 2.6, 0.7 * v, 0.55 + Math.random() * 0.3, 0.5);
        this.nz('lowpass', 240 * j, 70, 0.9, 1.6, 0.4 * v, 1.5 + Math.random() * 0.7, 0.35);
        break;
      }
      case 'lose':
        [330, 277, 233, 175].forEach((f, i) => this.tone('sawtooth', f, f, 0.35, 0.14 * v, i * 0.18, this.drive));
        break;
    }
  }

  // ------------------------------------------------------------ crowd bed

  crowd(on: boolean, base = 0.2) {
    const c = this.ctx;
    this.crowdBase = base;
    if (!c) return;
    if (on && !this.crowdOn) {
      this.crowdOn = true;
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f1 = c.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = 520;
      f1.Q.value = 0.5;
      const f2 = c.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = 1700;
      s.connect(f1);
      f1.connect(f2);
      f2.connect(this.crowdG);
      s.start();
      (this as any)._crowdSrc = s;
    } else if (!on && this.crowdOn) {
      this.crowdOn = false;
      try {
        (this as any)._crowdSrc.stop();
      } catch {
        /* already stopped */
      }
      this.crowdG.gain.value = 0;
    }
  }

  // ------------------------------------------------------------ the weather

  private outG: GainNode | null = null;
  private outSrc: AudioBufferSourceNode[] = [];
  private windG: GainNode | null = null;
  private windF: BiquadFilterNode | null = null;
  private windK = 0;
  /** What it's doing outside, under everything else: rain on the floor, and the wind (see `blow`). '' for a roof over it. */
  weather(sky: string) {
    for (const s of this.outSrc)
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    this.outSrc = [];
    this.outG?.disconnect();
    this.outG = this.windG = this.windF = null;
    const c = this.ctx;
    const wet = sky === 'rain' ? 0.8 : sky === 'storm' ? 1.15 : 0;
    this.windK = sky === 'wind' ? 1 : sky === 'storm' ? 0.75 : sky === 'snow' ? 0.5 : 0;
    if (!c || (!wet && !this.windK)) return;
    const out = (this.outG = c.createGain());
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + 1.2);
    out.connect(this.sfx);
    const bed = (type: BiquadFilterType, f: number, q: number, vol: number, rate: number) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.playbackRate.value = rate;
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = c.createGain();
      g.gain.value = vol;
      s.connect(b);
      b.connect(g);
      g.connect(out);
      s.start(0, Math.random() * 1.5);
      this.outSrc.push(s);
      return { b, g };
    };
    if (wet) {
      bed('highpass', 3200, 0.4, 0.03 * wet, 1);
      bed('bandpass', 1150, 0.5, 0.032 * wet, 0.83);
    }
    if (this.windK) {
      const w = bed('bandpass', 300, 1.7, 0, 0.61);
      this.windG = w.g;
      this.windF = w.b;
    }
  }
  /** How hard it's blowing right now, 0..1. */
  blow(k: number) {
    if (!this.ctx || !this.windG || !this.windF) return;
    const t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(0.32 * this.windK * k * k + 0.02 * this.windK, t, 0.3);
    this.windF.frequency.setTargetAtTime(210 + 420 * k, t, 0.35);
  }

  /** hype 0..1 from the match. */
  setHype(h: number) {
    if (!this.ctx || !this.crowdOn) return;
    const target = (this.crowdBase * 0.1 + h * 0.2) * this.vol.crowd * this.vol.sfx;
    this.crowdG.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  // ------------------------------------------------------------ music

  /** kind: 'menu' | 'game' | '' (stop). */
  music(kind: string, force = false) {
    if (kind === this.seqKind && !force) return;
    this.seqKind = kind;
    clearInterval(this.seqTimer);
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl = null;
    }
    if (!kind || !this.ctx) return;
    const files = this.musicFiles[kind];
    if (files && files.length) {
      const el = new Audio(files[Math.floor(Math.random() * files.length)]);
      el.loop = true;
      el.volume = this.vol.music * 0.7;
      el.play().catch(() => {});
      this.musicEl = el;
      return;
    }
    this.seqStep = 0;
    this.seqNext = this.ctx.currentTime + 0.08;
    this.seqTimer = window.setInterval(() => this.tick(), 40);
  }

  private tick() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const bpm = this.seqKind === 'game' ? 96 : 88;
    const sl = 60 / bpm / 4;
    while (this.seqNext < c.currentTime + 0.14) {
      this.step(this.seqStep, this.seqNext - c.currentTime, sl);
      // swing the off 16ths
      this.seqNext += this.seqStep % 2 === 0 ? sl * 1.14 : sl * 0.86;
      this.seqStep = (this.seqStep + 1) % 64;
    }
  }

  private step(i: number, when: number, sl: number) {
    const game = this.seqKind === 'game';
    const bar = Math.floor(i / 16);
    const s = i % 16;
    const m = this.mus;
    const w = Math.max(0, when);
    const kick = [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    const kick2 = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];
    const k = bar === 3 ? kick2 : kick;
    if (k[s]) {
      this.tone('sine', 150, 42, 0.22, 0.9, w, m);
      this.nz('lowpass', 1200, 200, 0.7, 0.03, 0.3, w, 0.002, m);
    }
    if (s === 4 || s === 12) {
      this.nz('bandpass', 1900, 1500, 0.9, 0.16, 0.6, w, 0.002, m);
      this.tone('triangle', 210, 150, 0.08, 0.35, w, m);
    }
    if (bar === 3 && s === 15) this.nz('bandpass', 1900, 1500, 0.9, 0.1, 0.35, w, 0.002, m);
    if (s % 2 === 0 || (s === 7 && bar % 2) || s === 15) this.nz('highpass', 7500, 7500, 1, s % 4 === 2 ? 0.07 : 0.025, s % 4 === 2 ? 0.16 : 0.1, w, 0.002, m);
    // bass: E minor-ish riff, grimy
    const riff = [41.2, 0, 0, 41.2, 0, 0, 49, 0, 41.2, 0, 0, 55, 0, 49, 0, 36.7];
    const riff2 = [41.2, 0, 0, 41.2, 0, 0, 61.7, 0, 55, 0, 0, 49, 0, 41.2, 36.7, 0];
    const f = (bar % 2 ? riff2 : riff)[s];
    if (f) {
      const c = this.ctx!;
      const t = this.now() + w;
      const o = c.createOscillator();
      const fl = c.createBiquadFilter();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f * 2;
      fl.type = 'lowpass';
      fl.Q.value = 6;
      fl.frequency.setValueAtTime(900, t);
      fl.frequency.exponentialRampToValueAtTime(140, t + sl * 1.8);
      this.env(g, t, 0.005, sl * 2, 0.5);
      o.connect(fl);
      fl.connect(g);
      g.connect(this.drive);
      o.start(t);
      o.stop(t + sl * 2.2);
    }
    // stabs for the menu only: keeps the in-game bed out of the way
    if (!game && (i === 0 || i === 22 || i === 32 || i === 54)) {
      const root = i < 32 ? 164.8 : 146.8;
      for (const mul of [1, 1.189, 1.498]) {
        this.tone('sawtooth', root * mul, root * mul, 0.32, 0.07, w, this.drive);
        this.tone('square', root * mul * 2.003, root * mul * 2.003, 0.22, 0.03, w, m);
      }
    }
    if (!game && bar === 1 && s === 10) this.nz('bandpass', 400, 4000, 4, 0.3, 0.12, w, 0.2, m);
  }

  // ------------------------------------------------------------ announcer

  /** Arcade announcer through the device's speech voice. */
  say(text: string, priority = false) {
    if (this.vol.voice <= 0 || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (!priority && now - this.lastSay < 2500) return;
    this.lastSay = now;
    try {
      const ss = window.speechSynthesis;
      if (priority) ss.cancel();
      else if (ss.speaking) return;
      if (!this.voice) {
        const vs = ss.getVoices();
        this.voice = vs.find((v) => /en[-_]US/i.test(v.lang) && /male|daniel|fred|alex|google us/i.test(v.name)) || vs.find((v) => /^en/i.test(v.lang)) || null;
      }
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = 1.12;
      u.pitch = 0.6;
      u.volume = Math.min(1, this.vol.voice);
      ss.speak(u);
    } catch {
      /* no speech on this device */
    }
  }

  buzz(ms: number | number[]) {
    thump(ms);
  }
}

export const audio = new AudioSys();
