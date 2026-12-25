// The scrap: a short boxing bout over your man's shoulder. Jab, haymaker, block, and lean away from his.
// The sim is frozen while this runs and only hears who won. brawl.ts stands the two of them on the floor in 3D; where
// there's no 3D, draw() at the bottom does the whole thing flat, from inside your own cage.
import type { Input, PlayerDef } from '../sim/types';
import { edges } from '../fit';
import { FONT, FONT2, Kit, SKIN, lum, shade } from './render';

export interface FightOpts {
  mine: PlayerDef;
  theirs: PlayerDef;
  kits: [Kit, Kit]; // [mine, theirs]
  lvl: number; // 0..3 how good the other guy is
  floor: string;
  sfx: (name: string, vol?: number) => void;
  buzz: (ms: number | number[]) => void;
  say: (t: string) => void;
  /** Pictures of the pair of them for the top corners. */
  faces?: [CanvasImageSource, CanvasImageSource];
}

/** What just happened, for brawl.ts to show. */
export interface FightEv {
  k: 'land' | 'took' | 'slip' | 'ko' | 'bell';
  heavy?: boolean;
  blocked?: boolean;
  /** Which way his head goes: the glove it came from. */
  side: number;
}
/** Where things are on the glass, and how many pixels a foot is there. */
export interface Marks {
  foe: number[];
  glove: number[];
}

type FoeMode = 'idle' | 'guard' | 'tell' | 'punch' | 'stun' | 'ko';

interface Pop {
  txt: string;
  x: number;
  y: number;
  life: number;
  col: string;
}

const TELL = [0.66, 0.54, 0.44, 0.36];
const GAP = [1.25, 1.0, 0.8, 0.62];
const STUN = [1.15, 0.95, 0.8, 0.65];
const REACT = [0.06, 0.16, 0.27, 0.38];
const FOE_DMG = [0.7, 0.85, 1, 1.12];
const LAND = ['POP!', 'CRACK!', 'TAGGED!', 'BOOM!'];
const R = Math.random;

export class Fight {
  done = false;
  winner = -1; // 0 = you
  ko = false;
  ev: FightEv[] = [];
  readonly intro0 = 1.7;
  intro = 1.7;
  /** Showing how it ended, and how long that takes. */
  outro = 0;
  outro0 = 1;
  hp = 100;
  /** Gas in the tank. */
  st = 100;
  jab = 0;
  jabHand = -1;
  wind = 0; // haymaker wind-up left
  hook = 0; // haymaker follow-through
  hurt = 0;
  block = false;
  lean = 0;
  fhp = 100;
  fmode: FoeMode = 'idle';
  /** What's left of what he's doing, and how long it was to begin with. */
  ft = 1.2;
  ft0 = 1.2;
  /** Which side of the picture his swing comes from. */
  fside = 1;
  fheavy = false;
  fhurt = 0;
  /** Fight time that went by last update: it all but stops for a big one, and crawls for a slip and for the last. */
  dt = 0;
  private stopIn = 0;
  private stop = 0;
  private slow = 0;
  private slowK = 1;
  private combo = 0;
  private comboT = 0;
  /** The bars catch up with the damage a beat late. */
  private lag: [number, number] = [100, 100];
  private o: FightOpts;
  private t = 0;
  private clock = 30;
  private cd = 0;
  private prev = { a: false, b: false };
  private armed = false;
  private fdmg: number;
  private mdmg: number;
  private shake = 0;
  private inn = edges();
  private pops: Pop[] = [];
  private endTxt = '';

  constructor(o: FightOpts) {
    this.o = o;
    this.mdmg = 0.75 + o.mine.a.tgh / 220;
    this.fdmg = (0.75 + o.theirs.a.tgh / 220) * (FOE_DMG[o.lvl] ?? 1);
    o.sfx('whistle', 0.5);
    o.sfx('ooh', 1);
  }

  get kits() {
    return this.o.kits;
  }
  /** He's hit the floor. */
  thud() {
    this.o.sfx('thud', 1);
    this.o.sfx('boards', 0.7);
    this.o.buzz([70, 40, 90]);
  }
  /** Time to swing. */
  get open() {
    return this.fmode === 'stun' && this.outro <= 0;
  }

  private pop(txt: string, x: number, y: number, col = '#ffe14a') {
    // (one at a time in any one place, or nobody can read either)
    this.pops = this.pops.filter((p) => Math.abs(p.y - y) > 0.2 || Math.abs(p.x - x) > 0.3);
    this.pops.push({ txt, x, y, life: 0.8, col });
  }

  private land(d: number, heavy: boolean) {
    const o = this.o;
    if (this.fmode === 'ko') return;
    const blocked = this.fmode === 'guard';
    this.ev.push({ k: 'land', heavy, blocked, side: heavy ? 1 : this.jabHand });
    if (!blocked) {
      this.combo++;
      this.comboT = 1.15;
      d *= 1 + Math.min(0.3, 0.05 * (this.combo - 1));
      if (this.combo > 2) this.pop(`${this.combo} IN A ROW`, 0.17, 0.02, '#ff9a2a');
      if (heavy) (this.stopIn = 0.055), (this.stopFor = 0.1);
    }
    if (blocked) {
      d *= heavy ? 0.5 : 0.15;
      o.sfx('check', 0.8);
      this.pop('BLOCKED', 0, -0.1, '#cfd3da');
      if (heavy) {
        this.fmode = 'idle';
        this.ft = 0.5;
      }
    } else {
      if (this.fmode === 'stun') d *= 1.6;
      if (this.fmode === 'tell' && heavy) {
        this.fmode = 'stun';
        this.ft = 0.55;
        this.pop('BEAT HIM TO IT!', 0, -0.32);
      }
      o.sfx(heavy ? 'bighit' : 'hit', heavy ? 0.9 : 0.8);
      o.buzz(heavy ? 60 : 20);
      this.fhurt = heavy ? 0.32 : 0.16;
      if (heavy || R() < 0.35) this.pop(heavy ? LAND[2 + Math.floor(R() * 2)] : LAND[Math.floor(R() * 2)], (R() - 0.5) * 0.3, -0.2);
      if (this.fmode === 'idle' && R() < REACT[o.lvl]) {
        this.fmode = 'guard';
        this.ft = 0.6 + R() * 0.5;
      }
    }
    this.fhp -= d;
    if (this.fhp <= 0) this.end(0, true);
  }

  private end(w: number, ko: boolean) {
    if (this.outro > 0) return;
    this.winner = w;
    this.ko = ko;
    this.outro = this.outro0 = ko ? 2.7 : 2.4;
    this.ev.push({ k: ko ? 'ko' : 'bell', side: w === 0 ? (this.wind > 0 || this.hook > 0 ? 1 : this.jabHand) : this.fside });
    if (ko) {
      this.stopIn = 0.055;
      this.stopFor = 0.16;
      this.slow = 1.25;
      this.slowK = 0.36;
      this.o.buzz([120, 40, 60]);
    }
    this.fmode = w === 0 && ko ? 'ko' : this.fmode === 'tell' ? 'idle' : this.fmode;
    this.endTxt = ko ? (w === 0 ? 'DROPPED HIM!' : 'YOU GOT DROPPED') : w === 0 ? 'YOU TAKE THE DECISION' : 'HE TAKES THE DECISION';
    this.o.sfx(w === 0 ? 'cheer' : 'boo', 1);
    if (ko) this.o.sfx('bighit', 1);
    this.o.sfx('whistle', 0.7);
    this.o.say(ko ? (w === 0 ? 'Down he goes!' : 'Oh, he got dropped!') : 'The crews pull them apart.');
  }

  private stopFor = 0;
  update(real: number, inp: Input) {
    const o = this.o;
    let k = 1;
    if (this.stopIn > 0) {
      this.stopIn -= real;
      if (this.stopIn <= 0) this.stop = this.stopFor;
    } else if (this.stop > 0) {
      this.stop -= real;
      k = 0.05;
    }
    if (this.slow > 0) {
      this.slow -= real;
      k = Math.min(k, this.slowK);
    }
    const dt = (this.dt = real * k);
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    this.lag[0] += (Math.max(this.lag[0] - real * 45, this.hp) - this.lag[0]) * (this.hurt > 0 ? 0 : 1);
    this.lag[1] += (Math.max(this.lag[1] - real * 45, this.fhp) - this.lag[1]) * (this.fhurt > 0 ? 0 : 1);
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.hurt = Math.max(0, this.hurt - dt);
    this.fhurt = Math.max(0, this.fhurt - dt);
    this.jab = Math.max(0, this.jab - dt);
    this.hook = Math.max(0, this.hook - dt);
    for (const p of this.pops) p.life -= dt;
    this.pops = this.pops.filter((p) => p.life > 0);
    const tl = Math.max(-1, Math.min(1, inp.mx * 1.4));
    this.lean += (tl - this.lean) * Math.min(1, dt * 14);
    if (this.intro > 0) {
      this.intro -= dt;
      return;
    }
    if (this.outro > 0) {
      this.outro -= dt;
      // (seen it: a tap gets you back to the game)
      if (!inp.a && !inp.b) this.armed = true;
      else if (this.outro < this.outro0 - 1.6 && this.armed) this.outro = 0;
      if (inp.a || inp.b) this.armed = false;
      if (this.outro <= 0) this.done = true;
      return;
    }
    // don't let a button still held from the floor throw the first punch
    if (!inp.a && !inp.b) this.armed = true;
    const aP = this.armed && inp.a && !this.prev.a;
    const bP = this.armed && inp.b && !this.prev.b;
    this.prev.a = inp.a;
    this.prev.b = inp.b;
    this.clock -= dt;
    this.cd -= dt;
    this.block = inp.c && this.wind <= 0;
    this.st = Math.min(100, this.st + dt * (this.block ? 7 : 17));
    const tired = this.st < 14 ? 0.6 : 1;
    if (this.wind > 0) {
      this.wind -= dt;
      if (this.wind <= 0) {
        this.hook = 0.36;
        this.land(17 * this.mdmg * tired, true);
      }
    } else if (!this.block && this.cd <= 0) {
      if (bP && this.st >= 20) {
        this.st -= 20;
        this.wind = 0.33;
        this.cd = 0.8;
        o.sfx('whiff', 0.5);
      } else if (aP && this.st >= 7) {
        this.st -= 7;
        this.cd = 0.26;
        this.jab = 0.2;
        this.jabHand = -this.jabHand;
        this.land(5.5 * this.mdmg * tired, false);
      }
    }
    if (this.outro > 0) return;
    // the other guy
    this.ft -= dt;
    const was = this.fmode;
    const left = this.ft;
    this.think();
    if (this.fmode !== was || this.ft > left + 0.01) this.ft0 = this.ft;
    if (this.clock <= 0 && this.outro <= 0) this.end(this.hp >= this.fhp ? 0 : 1, false);
  }

  private think() {
    const o = this.o;
    if (this.ft <= 0) {
      const lv = o.lvl;
      switch (this.fmode) {
        case 'idle':
          if (R() < 0.22 + lv * 0.04) {
            this.fmode = 'guard';
            this.ft = 0.5 + R() * 0.6;
          } else {
            this.fmode = 'tell';
            this.fside = R() < 0.5 ? -1 : 1;
            this.fheavy = R() < 0.3;
            this.ft = TELL[lv] + (this.fheavy ? 0.16 : 0) + R() * 0.08;
          }
          break;
        case 'guard':
        case 'stun':
          this.fmode = 'idle';
          this.ft = 0.15 + R() * GAP[lv] * 0.6;
          break;
        case 'tell': {
          this.fmode = 'punch';
          this.ft = 0.3;
          const slipped = Math.abs(this.lean) > 0.5 && Math.sign(this.lean) === -this.fside;
          let d = (this.fheavy ? 19 : 11) * this.fdmg;
          if (slipped) {
            this.fmode = 'stun';
            this.ft = STUN[lv];
            this.slow = 0.42;
            this.slowK = 0.3;
            this.ev.push({ k: 'slip', side: this.fside });
            o.sfx('whiff', 0.9);
            o.buzz(30);
            this.pop('SLIPPED IT! HE\'S OPEN', 0, -0.34, '#2bd65b');
          } else if (this.block) {
            d *= 0.2;
            this.st = Math.max(0, this.st - (this.fheavy ? 18 : 10));
            this.hp -= d;
            o.sfx('check', 0.9);
            this.shake = 0.3;
            this.ev.push({ k: 'took', blocked: true, side: this.fside });
          } else {
            this.combo = 0;
            this.ev.push({ k: 'took', heavy: this.fheavy, side: this.fside });
            if (this.fheavy) (this.stopIn = 0.05), (this.stopFor = 0.09);
            this.hp -= d;
            this.hurt = this.fheavy ? 0.45 : 0.28;
            this.shake = this.fheavy ? 1 : 0.6;
            this.wind = 0;
            o.sfx(this.fheavy ? 'bighit' : 'hit', 1);
            o.buzz(this.fheavy ? [80, 30, 50] : 50);
          }
          if (this.hp <= 0) this.end(1, true);
          break;
        }
        case 'punch':
          this.fmode = 'idle';
          this.ft = GAP[lv] * (0.6 + R() * 0.7);
          break;
      }
    }
  }

  // ------------------------------------------------------------------ draw

  private glove(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, cuff: string, rot = 0, glow = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    if (glow > 0) {
      g.fillStyle = `rgba(255,225,74,${0.35 * glow})`;
      g.beginPath();
      g.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = Math.max(2, r * 0.09);
    g.strokeStyle = '#0c0d10';
    // cuff
    g.fillStyle = cuff;
    g.beginPath();
    g.roundRect(-r * 0.62, r * 0.45, r * 1.24, r * 0.95, r * 0.15);
    g.fill();
    g.stroke();
    // fist
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(-r * 0.85, -r * 0.8, r * 1.7, r * 1.45, r * 0.42);
    g.fill();
    g.stroke();
    // padded finger rolls
    g.strokeStyle = shade(col, -0.35);
    g.lineWidth = Math.max(1.5, r * 0.06);
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(i * r * 0.42 + r * 0.21, -r * 0.72);
      g.lineTo(i * r * 0.42 + r * 0.21, -r * 0.05);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-r * 0.8, -r * 0.05);
    g.lineTo(r * 0.8, -r * 0.05);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.roundRect(-r * 0.7, -r * 0.7, r * 1.4, r * 0.28, r * 0.14);
    g.fill();
    g.restore();
  }

  /** Over the 3D picture: who's winning, where the next one's coming from, and what just landed. */
  hud(g: CanvasRenderingContext2D, W: number, H: number, at: Marks) {
    const o = this.o;
    const u = Math.min(W / 844, H / 390);
    const t = this.t;
    const pulse = 0.5 + 0.5 * Math.sin(t * 26);
    const vg = g.createRadialGradient(W * 0.53, H * 0.46, H * 0.36, W * 0.53, H * 0.46, W * 0.62);
    vg.addColorStop(0, 'rgba(6,7,12,0)');
    vg.addColorStop(1, 'rgba(6,7,12,0.72)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    if (this.hurt > 0) {
      const r = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.6);
      r.addColorStop(0, 'rgba(255,40,30,0)');
      r.addColorStop(1, `rgba(255,40,30,${Math.min(0.45, this.hurt * 1.4)})`);
      g.fillStyle = r;
      g.fillRect(0, 0, W, H);
    }
    g.lineJoin = 'round';

    const [hx, hy, hs] = at.foe;
    const live = this.outro <= 0 && this.intro <= 0;
    if (live && this.fmode === 'stun' && hs > 0) {
      // seeing stars
      for (let i = 0; i < 5; i++) {
        const a = t * 5.5 + (i * Math.PI * 2) / 5;
        const z = 0.75 + 0.35 * Math.sin(a);
        star(g, hx + Math.cos(a) * hs * 1.25, hy - hs * 1.15 + Math.sin(a) * hs * 0.28, hs * 0.2 * z, i % 2 ? '#fff' : '#ffe14a', t * 4 + i);
      }
    }
    if (live && this.fmode === 'tell') {
      // the fist that's coming, and the way out of the road of it
      const k = 1 - this.ft / this.ft0;
      const col = this.fheavy ? '#ff4a3a' : '#ffe14a';
      const [gx, gy, gs] = at.glove;
      if (gs > 0) {
        g.lineWidth = (3 + 2 * pulse) * u;
        g.strokeStyle = col;
        g.globalAlpha = 0.95;
        g.beginPath();
        g.arc(gx, gy, gs * (1.5 - 0.6 * k), 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 0.2 + 0.18 * pulse;
        g.fillStyle = col;
        g.fill();
        g.globalAlpha = 1;
      }
      if (o.lvl < 3) {
        const sd = -this.fside;
        const x0 = W * 0.5 + sd * W * 0.27;
        const ok = Math.abs(this.lean) > 0.5 && Math.sign(this.lean) === sd;
        for (let i = 0; i < 3; i++) {
          g.globalAlpha = ok ? 1 : 0.25 + 0.75 * Math.max(0, Math.sin(t * 13 - i * 0.9));
          g.fillStyle = ok ? '#2bd65b' : '#fff';
          const x = x0 + sd * i * 17 * u;
          const y = H * 0.4;
          g.beginPath();
          g.moveTo(x, y - 15 * u);
          g.lineTo(x + sd * 9 * u, y - 15 * u);
          g.lineTo(x + sd * 22 * u, y);
          g.lineTo(x + sd * 9 * u, y + 15 * u);
          g.lineTo(x, y + 15 * u);
          g.lineTo(x + sd * 13 * u, y);
          g.closePath();
          g.fill();
        }
        g.globalAlpha = 1;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `${Math.round(15 * u)}px ${FONT}`;
        g.lineWidth = 4 * u;
        g.strokeStyle = '#0c0d10';
        g.strokeText('LEAN', x0 + sd * 24 * u, H * 0.4 + 28 * u);
        g.fillStyle = ok ? '#2bd65b' : '#fff';
        g.fillText('LEAN', x0 + sd * 24 * u, H * 0.4 + 28 * u);
      }
    }

    // ---- who's winning
    const slant = (x: number, y: number, w: number, h: number, k: number) => {
      g.beginPath();
      g.moveTo(x + h * k, y);
      g.lineTo(x + w + h * k, y);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
    };
    const hpCol = (f: number) => (f > 0.5 ? '#2bd65b' : f > 0.25 ? '#ffe14a' : pulse > 0.5 ? '#ff4a3a' : '#ff8a6a');
    // (once it's settled the picture's all yours)
    const bars = this.outro > 0 ? Math.max(0, Math.min(1, 1.6 - (this.outro0 - this.outro) * 2)) : 1;
    g.save();
    g.globalAlpha = bars;
    // (leaving the corners to the camera in the glass, and one of them to the pause button)
    const bw = Math.min(262 * u, W * 0.31, W / 2 - Math.max(this.inn.l, this.inn.r) - 139 * u);
    const y0 = 9 * u;
    const F = 47 * u;
    const mid = W / 2;
    for (const i of [0, 1]) {
      const sd = i ? 1 : -1;
      const p = i ? o.theirs : o.mine;
      const kit = o.kits[i];
      const v = Math.max(0, i ? this.fhp : this.hp) / 100;
      const l = Math.max(0, this.lag[i]) / 100;
      const x0 = i ? mid + 34 * u : mid - 34 * u - bw;
      const k = -0.22 * sd;
      // his face at the outside end
      const fx = i ? x0 + bw + 4 * u : x0 - F - 4 * u;
      slant(fx, y0, F, F, 0);
      g.fillStyle = shade(kit.c1, -0.35);
      g.fill();
      if (o.faces) g.drawImage(o.faces[i], fx, y0, F, F);
      g.lineWidth = 2 * u;
      g.strokeStyle = (i ? this.fhurt : this.hurt) > 0 ? '#ff4a3a' : kit.c1;
      g.stroke();
      g.textAlign = i ? 'left' : 'right';
      g.textBaseline = 'top';
      g.font = `${Math.round(13.5 * u)}px ${FONT}`;
      const tx = i ? x0 + 6 * u : x0 + bw - 6 * u;
      const nm = `${i ? '' : 'YOU · '}#${p.num} ${p.name.toUpperCase()}`;
      g.lineWidth = 3 * u;
      g.strokeStyle = 'rgba(12,13,16,0.85)';
      g.strokeText(nm, tx, y0);
      g.fillStyle = '#fff';
      g.fillText(nm, tx, y0);
      const by = y0 + 18 * u;
      const bh = 15 * u;
      slant(x0 - 2 * u, by - 2 * u, bw + 4 * u, bh + 4 * u, k);
      g.fillStyle = 'rgba(12,13,16,0.88)';
      g.fill();
      const part = (f: number, col: string) => {
        if (f <= 0) return;
        const w = bw * f;
        slant(i ? x0 : x0 + bw - w, by, w, bh, k);
        g.fillStyle = col;
        g.fill();
      };
      part(l, '#fff');
      part(v, hpCol(v));
      if (!i) {
        const gw = bw * 0.62;
        const gy = by + bh + 5 * u;
        slant(x0 + bw - gw - 1 * u, gy - 1 * u, gw + 2 * u, 8 * u, k);
        g.fillStyle = 'rgba(12,13,16,0.88)';
        g.fill();
        const w = (gw * this.st) / 100;
        slant(x0 + bw - w, gy, w, 6 * u, k);
        g.fillStyle = this.st < 20 ? '#ff7a1a' : '#58b7ff';
        g.fill();
      }
    }
    g.fillStyle = '#0c0d10';
    slant(mid - 25 * u, y0 + 4 * u, 50 * u, 32 * u, 0);
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${Math.round(25 * u)}px ${FONT}`;
    g.fillStyle = this.clock < 8 ? '#ff4a3a' : '#fff';
    g.fillText(String(Math.max(0, Math.ceil(this.clock))), mid, y0 + 21 * u);
    g.restore();

    // ---- what just landed
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of this.pops) {
      const k = p.life / 0.8;
      const s = 1 + Math.max(0, k - 0.82) * 4;
      g.save();
      g.globalAlpha = Math.min(1, k * 2.5);
      g.translate(W * 0.53 + p.x * W, Math.max(H * 0.27, H * (0.5 + p.y)) - (1 - k) * 22 * u);
      g.rotate(-0.05);
      g.scale(s, s);
      g.font = `${Math.round(28 * u)}px ${FONT2}`;
      g.lineWidth = 6 * u;
      g.strokeStyle = '#0c0d10';
      g.strokeText(p.txt, 0, 0);
      g.fillStyle = p.col;
      g.fillText(p.txt, 0, 0);
      g.restore();
    }

    const slam = (txt: string, sub: string, col: string, k: number, y: number) => {
      const s = 1 + Math.max(0, 1 - k * 7) * 1.1;
      g.save();
      g.translate(mid, H * y);
      g.globalAlpha = Math.min(1, k * 9);
      g.save();
      g.scale(s, s);
      g.rotate(-0.035);
      g.font = `italic ${Math.round(66 * u)}px ${FONT}`;
      g.lineWidth = 12 * u;
      g.strokeStyle = '#0c0d10';
      g.strokeText(txt, 0, 0);
      g.fillStyle = col;
      g.fillText(txt, 0, 0);
      g.restore();
      if (sub && k > 0.16) {
        g.font = `${Math.round(16 * u)}px ${FONT}`;
        const w = g.measureText(sub).width + 26 * u;
        g.fillStyle = 'rgba(12,13,16,0.86)';
        g.fillRect(-w / 2, 37 * u, w, 25 * u);
        g.fillStyle = '#fff';
        g.fillText(sub, 0, 50 * u);
      }
      g.restore();
    };
    if (this.intro > 0) {
      const k = this.intro0 - this.intro;
      if (k < 1.15) slam('SQUARE UP!', 'LEAN AWAY FROM THE GLOWING FIST, THEN HIT HIM', '#ffe14a', k, 0.33);
      else slam('SCRAP!', '', '#ff4a3a', k - 1.15, 0.36);
    } else if (this.outro > 0) {
      const k = this.outro0 - this.outro - (this.ko ? 0.8 : 0);
      if (k > 0) slam(this.endTxt, this.winner === 0 ? 'YOUR BENCH IS FIRED UP · GRIT METER FULL' : 'THEIR BENCH IS FIRED UP', this.winner === 0 ? '#2bd65b' : '#ff4a3a', k, 0.74);
    }
  }

  /** The whole thing drawn flat, for a device with no 3D. */
  draw(g: CanvasRenderingContext2D, W: number, H: number) {
    const o = this.o;
    const u = Math.min(W / 844, H / 390);
    const [km, kf] = o.kits;
    const t = this.t;
    const sh = this.shake * 9 * u;
    const ox = (R() - 0.5) * sh;
    const oy = (R() - 0.5) * sh;
    g.save();
    g.translate(ox, oy);
    // ---- the room
    const par = -this.lean * 26 * u;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#07080b');
    bg.addColorStop(0.55, '#1a1c22');
    bg.addColorStop(0.56, shade(o.floor, -0.35));
    bg.addColorStop(1, shade(o.floor, -0.6));
    g.fillStyle = bg;
    g.fillRect(-20, -20, W + 40, H + 40);
    // crowd on the glass
    for (let i = 0; i < 26; i++) {
      const x = ((i * 53 + 17) % 26) * (W / 25) + par * 0.4;
      const b = Math.sin(t * (3 + (i % 5)) + i) * 3 * u;
      const y = H * 0.4 + ((i * 7) % 5) * 7 * u + b;
      g.fillStyle = i % 3 === 0 ? '#2a2d35' : i % 3 === 1 ? '#22252c' : '#31343d';
      g.beginPath();
      g.arc(x, y, 13 * u, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - 15 * u, y + 9 * u, 30 * u, 50 * u);
      if (i % 4 === 0) g.fillRect(x + 12 * u, y - 26 * u + b, 6 * u, 34 * u);
    }
    // boards
    g.fillStyle = '#d9dbe0';
    g.fillRect(-20, H * 0.53, W + 40, 16 * u);
    g.fillStyle = '#ffe14a';
    g.fillRect(-20, H * 0.53 + 16 * u, W + 40, 4 * u);
    const spot = g.createRadialGradient(W / 2, H * 0.45, 20 * u, W / 2, H * 0.45, W * 0.6);
    spot.addColorStop(0, 'rgba(255,240,200,0.16)');
    spot.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = spot;
    g.fillRect(-20, -20, W + 40, H + 40);

    // ---- him
    const m = this.fmode;
    const hurtK = this.fhurt > 0 ? this.fhurt / 0.3 : 0;
    const koK = m === 'ko' ? Math.min(1, (this.outro0 - this.outro) / 0.7) : 0;
    const bob = Math.sin(t * 5.2) * 5 * u;
    const sway = Math.sin(t * 1.7) * 16 * u + (m === 'stun' ? Math.sin(t * 9) * 10 * u : 0);
    const cx = W / 2 + sway + par + (R() - 0.5) * hurtK * 14 * u;
    const cy = H * 0.5 + bob + hurtK * 8 * u + koK * H * 0.5;
    const lean = m === 'punch' ? 0.08 * this.fside : m === 'stun' ? Math.sin(t * 6) * 0.12 : 0;
    g.save();
    g.translate(cx, cy);
    g.rotate(lean + koK * 0.5);
    const sc = (m === 'punch' ? 1.1 : 1) * u;
    g.scale(sc, sc);
    g.lineWidth = 4;
    g.strokeStyle = '#0c0d10';
    // torso
    g.fillStyle = kf.c1;
    g.beginPath();
    g.moveTo(-150, 30);
    g.quadraticCurveTo(-160, -8, -95, -22);
    g.lineTo(95, -22);
    g.quadraticCurveTo(160, -8, 150, 30);
    g.lineTo(172, 260);
    g.lineTo(-172, 260);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = kf.c2;
    g.fillRect(-160, 34, 320, 12);
    g.fillStyle = lum(kf.c1) > 0.6 ? '#16171b' : '#fff';
    g.font = `92px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(o.theirs.num), 0, 112);
    // neck + helmet
    g.fillStyle = SKIN[o.theirs.look.skin] || SKIN[2];
    g.fillRect(-22, -40, 44, 26);
    const hc = lum(kf.c2) < 0.2 ? '#2a2d35' : kf.c2;
    g.fillStyle = hc;
    g.beginPath();
    g.ellipse(0, -84, 58, 64, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = kf.c1;
    g.fillRect(-8, -148, 16, 40);
    // face opening and cage
    g.fillStyle = '#101116';
    g.beginPath();
    g.roundRect(-40, -104, 80, 62, 14);
    g.fill();
    g.fillStyle = SKIN[o.theirs.look.skin] || SKIN[2];
    g.beginPath();
    g.roundRect(-32, -98, 64, 50, 12);
    g.fill();
    // eyes: mean, or spinning
    g.fillStyle = '#101116';
    if (m === 'stun' || m === 'ko') {
      g.lineWidth = 3;
      for (const sx of [-15, 15]) {
        g.beginPath();
        g.moveTo(sx - 6, -86);
        g.lineTo(sx + 6, -74);
        g.moveTo(sx + 6, -86);
        g.lineTo(sx - 6, -74);
        g.stroke();
      }
    } else {
      g.fillRect(-24, -84, 16, 6);
      g.fillRect(8, -84, 16, 6);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-28, -94);
      g.lineTo(-8, -88);
      g.moveTo(28, -94);
      g.lineTo(8, -88);
      g.stroke();
    }
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-10, -60);
    g.lineTo(10, -60);
    g.stroke();
    g.strokeStyle = '#c9ccd3';
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(-40, -98 + i * 17);
      g.quadraticCurveTo(0, -92 + i * 17, 40, -98 + i * 17);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, -104);
    g.lineTo(0, -42);
    g.stroke();
    if (hurtK > 0) {
      g.fillStyle = `rgba(255,255,255,${0.5 * hurtK})`;
      g.beginPath();
      g.ellipse(0, -84, 58, 64, 0, 0, Math.PI * 2);
      g.fill();
    }
    // his gloves
    const gc = kf.c3 && lum(kf.c3) > 0.08 ? kf.c3 : shade(kf.c1, -0.25);
    const tk = m === 'tell' ? 1 : 0;
    for (const sd of [-1, 1]) {
      let x = sd * 96;
      let y = 6 + Math.sin(t * 5.2 + sd) * 6;
      let r = 40;
      let glow = 0;
      if (m === 'guard') {
        x = sd * 34;
        y = -70;
        r = 44;
      } else if (m === 'stun' || m === 'ko') {
        x = sd * 118;
        y = 120;
      } else if (m === 'tell' && sd === this.fside) {
        x = sd * 150;
        y = -52 - (this.fheavy ? 26 : 0);
        r = this.fheavy ? 40 : 34;
        glow = 0.6 + 0.4 * Math.sin(t * 30);
      } else if (m === 'punch' && sd === this.fside) {
        x = sd * 30;
        y = 10;
        r = 150;
      } else if (tk) {
        x = sd * 60;
        y = -30;
      }
      this.glove(g, x, y, r, gc, kf.c2, sd * -0.18, glow);
    }
    g.restore();
    if (m === 'stun') {
      g.font = `${Math.round(22 * u)}px ${FONT}`;
      g.fillStyle = '#ffe14a';
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        g.fillText('✶', cx + Math.cos(a) * 60 * u, cy - 160 * u + Math.sin(a) * 12 * u);
      }
    }

    // ---- you
    const mc = km.c3 && lum(km.c3) > 0.08 ? km.c3 : shade(km.c1, -0.2);
    const lx = this.lean * 60 * u;
    const breathe = Math.sin(t * 3.1) * 5 * u;
    const GR = 78 * u;
    for (const sd of [-1, 1]) {
      let x = W / 2 + sd * W * 0.2 + lx;
      let y = H + 6 * u + breathe * sd;
      let r = GR;
      let rot = sd * 0.22;
      if (this.block) {
        x = W / 2 + sd * 62 * u + lx * 0.3;
        y = H * 0.62;
        r = GR * 1.05;
        rot = sd * 0.08;
      }
      if (this.jab > 0 && sd === this.jabHand) {
        const k = Math.sin((1 - this.jab / 0.2) * Math.PI);
        x += (cx + sd * 14 * u - x) * k;
        y += (cy - 70 * u - y) * k;
        r = GR * (1 - 0.45 * k);
        rot *= 1 - k;
      }
      if (sd === 1) {
        if (this.wind > 0) {
          const k = 1 - this.wind / 0.33;
          x += k * W * 0.14;
          y += k * 30 * u;
          rot += k * 0.5;
        } else if (this.hook > 0) {
          const k = Math.sin((1 - this.hook / 0.36) * Math.PI * 0.9 + 0.3);
          x += (cx - x) * k;
          y += (cy - 80 * u - y) * k;
          r = GR * (1 - 0.3 * k);
          rot = -0.6 * k;
        }
      }
      this.glove(g, x, y, r, mc, km.c2, rot);
    }

    // ---- inside your helmet: cage bars and padding at the edge of sight
    const hb = this.hurt > 0 ? (R() - 0.5) * 10 * u : 0;
    g.strokeStyle = 'rgba(8,9,12,0.78)';
    g.lineCap = 'round';
    g.lineWidth = 9 * u;
    for (const fy of [0.17, 0.82]) {
      g.beginPath();
      g.moveTo(-20, H * fy + 14 * u + hb);
      g.quadraticCurveTo(W / 2, H * fy - 16 * u + hb, W + 20, H * fy + 14 * u + hb);
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 2 * u;
    for (const fy of [0.17, 0.82]) {
      g.beginPath();
      g.moveTo(-20, H * fy + 11 * u + hb);
      g.quadraticCurveTo(W / 2, H * fy - 19 * u + hb, W + 20, H * fy + 11 * u + hb);
      g.stroke();
    }
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = vg;
    g.fillRect(-20, -20, W + 40, H + 40);
    if (this.hurt > 0) {
      g.fillStyle = `rgba(255,40,30,${Math.min(0.5, this.hurt * 1.3)})`;
      g.fillRect(-20, -20, W + 40, H + 40);
    }
    g.restore();

    // ---- pops
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of this.pops) {
      const k = p.life / 0.8;
      g.globalAlpha = Math.min(1, k * 2);
      g.font = `${Math.round((26 + (1 - k) * 8) * u)}px ${FONT2}`;
      g.lineWidth = 5 * u;
      g.strokeStyle = '#0c0d10';
      const x = W / 2 + p.x * W;
      const y = H * (0.5 + p.y) - (1 - k) * 24 * u;
      g.strokeText(p.txt, x, y);
      g.fillStyle = p.col;
      g.fillText(p.txt, x, y);
    }
    g.globalAlpha = 1;

    // ---- HUD
    const bw = Math.min(280 * u, W * 0.34);
    const by = 14 * u;
    const bar = (x: number, frac: number, col: string, name: string, right: boolean) => {
      g.fillStyle = 'rgba(12,13,16,0.8)';
      g.fillRect(x - 3 * u, by - 3 * u, bw + 6 * u, 20 * u);
      g.fillStyle = '#3a1512';
      g.fillRect(x, by, bw, 14 * u);
      g.fillStyle = col;
      const w = bw * Math.max(0, frac);
      g.fillRect(right ? x + bw - w : x, by, w, 14 * u);
      g.font = `${Math.round(13 * u)}px ${FONT}`;
      g.textAlign = right ? 'right' : 'left';
      g.textBaseline = 'top';
      g.fillStyle = '#fff';
      g.fillText(name, right ? x + bw : x, by + 21 * u);
    };
    const hpCol = (f: number) => (f > 0.5 ? '#2bd65b' : f > 0.25 ? '#ffe14a' : '#ff4a3a');
    const padL = Math.max(16 * u, W * 0.07);
    bar(padL, this.hp / 100, hpCol(this.hp / 100), `YOU · #${o.mine.num} ${o.mine.name.toUpperCase()}`, false);
    bar(W - padL - bw, this.fhp / 100, hpCol(this.fhp / 100), `#${o.theirs.num} ${o.theirs.name.toUpperCase()}`, true);
    // gas tank
    g.fillStyle = 'rgba(12,13,16,0.8)';
    g.fillRect(padL, by + 38 * u, bw * 0.6, 6 * u);
    g.fillStyle = this.st < 20 ? '#ff7a1a' : '#58b7ff';
    g.fillRect(padL, by + 38 * u, bw * 0.6 * (this.st / 100), 6 * u);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.font = `${Math.round(24 * u)}px ${FONT}`;
    g.fillStyle = this.clock < 8 ? '#ff4a3a' : '#fff';
    g.fillText(String(Math.max(0, Math.ceil(this.clock))), W / 2, by - 2 * u);

    // ---- title cards
    const card = (txt: string, sub: string, col: string) => {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, H * 0.3, W, H * 0.34);
      g.textBaseline = 'middle';
      g.font = `italic ${Math.round(58 * u)}px ${FONT}`;
      g.lineWidth = 8 * u;
      g.strokeStyle = '#0c0d10';
      g.strokeText(txt, W / 2, H * 0.44);
      g.fillStyle = col;
      g.fillText(txt, W / 2, H * 0.44);
      g.font = `${Math.round(16 * u)}px ${FONT}`;
      g.fillStyle = '#fff';
      g.fillText(sub, W / 2, H * 0.57);
    };
    if (this.intro > 0) card(this.intro > 0.5 ? 'SQUARE UP!' : 'SCRAP!', 'JAB FAST · HAYMAKER HURTS · LEAN AWAY FROM HIS WIND-UP TO SLIP IT · BLOCK THE REST', '#ffe14a');
    else if (this.outro > 0) card(this.endTxt, this.winner === 0 ? 'YOUR BENCH IS FIRED UP · GRIT METER FULL' : 'THEIR BENCH IS FIRED UP', this.winner === 0 ? '#2bd65b' : '#ff4a3a');
  }
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = a + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d);
  }
  g.closePath();
  g.fillStyle = col;
  g.fill();
  g.lineWidth = Math.max(1, r * 0.16);
  g.strokeStyle = '#0c0d10';
  g.stroke();
}
