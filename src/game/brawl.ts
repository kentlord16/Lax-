// The scrap as it looks: two men squared up on the real floor, both crews stood round them and the crowd on its feet.
// fight.ts says what's happening (who's winding up, who's been caught); this turns it into how they stand, where the
// gloves go, what gets knocked off and where the camera is. scene3d.ts draws the men from the stances here.
import { TOP } from '../data/looks';
import { HL, HW, Look, PS } from '../sim/types';
import type { Fight } from './fight';
import type { Fx } from './fx';
import type { V3 } from './gl3';
import type { RP } from './render';

/** How one of them is stood, in his own feet: x forward, y up, z to his right. */
export interface Boxer {
  L: V3;
  R: V3;
  /** How far each elbow is stuck out: 0 tucked in, 1 level with the shoulder. */
  eL: number;
  eR: number;
  crouch: number;
  /** Chest forward of his hips, and over to his right. */
  lean: number;
  side: number;
  /** Shoulders turned (right one forward), head down, head turned, head tipped over. */
  tw: number;
  nod: number;
  hy: number;
  tip: number;
  /** Stepped in (or knocked back), feet. */
  step: number;
  /** Going over backwards: 1 is flat out. */
  fall: number;
  open: number;
  blink: number;
  mad: number;
}
/** Something knocked off a head, on its way to the floor. */
export interface Loose {
  who: number;
  look: Look;
  p: V3;
  v: V3;
  /** Tumble so far, and the way he was facing. */
  a: number;
  face: number;
}

const SOFT = ['eL', 'eR', 'crouch', 'lean', 'side', 'tw', 'nod', 'hy', 'tip', 'step', 'open', 'blink', 'mad'] as const;
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const ease = (k: number) => k * k * (3 - 2 * k);
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Gloves up, left foot forward. */
const guard = (t: number, gas: number): Boxer => {
  const b = Math.sin(t * 5.6);
  const drop = (1 - gas) * 0.5;
  return { L: [1.32, 5.52 + b * 0.06 - drop, -0.4], R: [0.98, 5.4 - b * 0.05 - drop, 0.4], eL: 0.12, eR: 0.16, crouch: 0.3 + b * 0.035, lean: 0.24, side: Math.sin(t * 1.7) * 0.12, tw: -0.42, nod: 0.14, hy: 0, tip: 0, step: 0, fall: 0, open: gas < 0.3 ? 0.45 : 0.08, blink: 0, mad: 1 };
};

/** How far apart they stand, in their own feet, and how far off your man's shoulder the camera is. */
const APART = 3.55;
const OVER = 5.1;

export class Brawl {
  men: [Boxer, Boxer] = [guard(0, 1), guard(1, 1)];
  loose: Loose[] = [];
  /** Where they're stood, and which way yours is facing. */
  x: number;
  y: number;
  a: number;
  e: V3 = [0, 8, 0];
  c: V3 = [0, 6, 0];
  private t = 0;
  private kick = 0;
  private koT = -1;
  private landed = false;
  private cheer = [0, 0];
  private S: [number, number];
  /** Where a punch was aimed when it left. */
  private aim: [V3, V3] = [[3, 6, 0], [3, 6, 0]];

  constructor(
    private f: Fight,
    private fx: Fx,
    readonly ids: [number, number],
    looks: [Look, Look],
    at: { x: number; y: number },
  ) {
    const sd = at.y < 0 ? -1 : 1;
    this.x = cl(at.x, -HL + 38, HL - 38);
    this.y = sd * (HW - 19);
    this.a = sd * 1.18;
    this.S = [1.2 * looks[0].build, 1.2 * looks[1].build];
    this.looks = looks;
    fx.clear();
    fx.hype = 1;
    // lids off first: you look a man in the eye
    for (const i of [0, 1]) if (looks[i].top === TOP.LID) this.knockOff(i, i ? -1 : 1);
  }
  /** What each is wearing now: a hat comes off with the first good one. */
  looks: [Look, Look];

  man(id: number): Boxer | null {
    return id === this.ids[0] ? this.men[0] : id === this.ids[1] ? this.men[1] : null;
  }
  look(id: number): Look | null {
    return id === this.ids[0] ? this.looks[0] : id === this.ids[1] ? this.looks[1] : null;
  }

  private at(i: number): { x: number; y: number; face: number } {
    const s = this.men[i].step - APART / 2;
    const k = (i ? -s : s) * this.S[i];
    return { x: this.x + Math.cos(this.a) * k, y: this.y + Math.sin(this.a) * k, face: this.a + (i ? Math.PI : 0) };
  }
  /** The middle of his head, in the world. */
  head(i: number): [number, number, number] {
    const m = this.men[i];
    const o = this.at(i);
    const f = Math.min(1, m.fall);
    const x = m.lean + 0.3 + m.nod * 0.4 - f * 5.6;
    const z = m.side + m.tip * 0.3;
    const S = this.S[i];
    return [o.x + (Math.cos(o.face) * x - Math.sin(o.face) * z) * S, o.y + (Math.sin(o.face) * x + Math.cos(o.face) * z) * S, (6.2 - m.crouch * 1.1 - f * 5) * S];
  }
  /** One of his gloves, in the world: -1 his left, 1 his right. */
  glove(i: number, sd: number): [number, number, number] {
    const m = this.men[i];
    const h = sd < 0 ? m.L : m.R;
    const o = this.at(i);
    const S = this.S[i];
    return [o.x + (Math.cos(o.face) * h[0] - Math.sin(o.face) * h[2]) * S, o.y + (Math.sin(o.face) * h[0] + Math.cos(o.face) * h[2]) * S, h[1] * S];
  }

  private knockOff(i: number, dir: number) {
    const l = this.looks[i];
    const [x, y, z] = this.head(i);
    if (l.top !== TOP.BARE && l.top !== TOP.BAND) {
      const o = this.at(i);
      this.loose.push({ who: this.ids[i], look: { ...l, hair: 0, beard: 0, eyes: 0 }, p: [x, y, z], v: [-Math.cos(o.face) * 7 - Math.sin(o.face) * dir * 6, -Math.sin(o.face) * 7 + Math.cos(o.face) * dir * 6, 13], a: 0, face: o.face });
      this.looks[i] = { ...l, top: TOP.BARE, eyes: 0 };
    } else if (l.eyes) this.looks[i] = { ...l, eyes: 0 };
  }

  /** `dt` is the fight's own time (it slows for a big one), `real` the clock on the wall. */
  tick(dt: number, real: number) {
    const f = this.f;
    this.t += dt;
    const t = this.t;
    for (const e of f.ev) {
      const i = e.k === 'took' ? 0 : 1;
      const [x, y, z] = this.head(i);
      const col = this.f.kits[1 - i].c1;
      if (e.k === 'land' || e.k === 'took') {
        if (e.blocked) this.fx.sparks(x, y, z - 0.6, 5, '#cfd3da', 9);
        else {
          this.fx.sparks(x, y, z, e.heavy ? 22 : 9, '#ffffff', e.heavy ? 24 : 13);
          if (e.heavy) {
            this.fx.sparks(x, y, z, 12, col, 20);
            this.fx.wave(x, y, 7, '#ffffff', 0.7, 0.25);
            this.knockOff(i, e.side);
          }
          this.kick = Math.max(this.kick, e.heavy ? 1 : 0.35);
          this.fx.shake = Math.max(this.fx.shake, e.heavy ? 0.75 : i ? 0.22 : 0.42);
        }
        this.cheer[1 - i] = Math.max(this.cheer[1 - i], e.blocked ? 0 : e.heavy ? 1.2 : 0.35);
      }
      if (e.k === 'ko') {
        this.koT = 0;
        this.cheer[f.winner] = 9;
        this.knockOff(1 - f.winner, e.side);
      }
      if (e.k === 'bell') this.cheer[f.winner] = 9;
    }
    f.ev.length = 0;
    for (const i of [0, 1]) this.cheer[i] = Math.max(0, this.cheer[i] - dt);
    this.kick = Math.max(0, this.kick - real * 5);
    if (this.koT >= 0) this.koT += dt;

    this.pose(0, dt);
    this.pose(1, dt);

    for (const q of this.loose) {
      if (q.p[2] <= 0.7 && Math.abs(q.v[2]) < 3) continue;
      q.v[2] -= 34 * dt;
      for (const k of [0, 1, 2]) q.p[k] += q.v[k] * dt;
      q.a += dt * 9;
      if (q.p[2] < 0.7) {
        q.p[2] = 0.7;
        q.v = [q.v[0] * 0.5, q.v[1] * 0.5, -q.v[2] * 0.35];
      }
    }
    this.camera(real);
  }

  /** Where he'd stand if he could get there this instant, then as far towards it as he gets. */
  private pose(i: number, dt: number) {
    const f = this.f;
    const mine = i === 0;
    const m = this.men[i];
    const gas = mine ? f.st / 100 : 0.4 + 0.6 * (f.fhp / 100);
    const T = guard(this.t + i * 1.3, gas);
    let rate = 13;
    // each glove: how far it's gone at the other man, and how far out it swings on the way
    let pL = 0;
    let pR = 0;
    let bulge = 0;
    const out = f.outro > 0;
    const hit = mine ? f.hurt / 0.45 : f.fhurt / 0.32;
    /** Winding up with the left (-1) or the right (1), `k` of the way back. */
    const wind = (sd: number, k: number, big: number) => {
      const back: V3 = [0.42 - 0.95 * big, 5.55 + 0.4 * big, sd * (1.05 + 0.5 * big)];
      if (sd < 0) (T.L = mix(T.L, back, k)), (T.eL = 0.3 + 0.7 * k);
      else (T.R = mix(T.R, back, k)), (T.eR = 0.3 + 0.7 * k);
      T.tw = mix([T.tw, 0, 0], [-sd * (0.55 + 0.5 * big), 0, 0], k)[0];
      T.crouch += 0.1 * k;
      T.lean -= 0.14 * k * big;
    };
    /** The swing itself: `g` of the way through. Out fast, a beat on his jaw, then back. */
    const swing = (sd: number, g: number, big: number, fast: number) => {
      const p = g < fast ? 1 - (1 - g / fast) ** 2 : g < fast + 0.22 ? 1 : 1 - ease((g - fast - 0.22) / (0.78 - fast));
      if (sd < 0) pL = p;
      else pR = p;
      bulge = (0.2 + 0.65 * big) * Math.sin(Math.min(1, g / fast) * Math.PI) * (g < fast ? 1 : 0);
      T.tw = sd * (0.25 + 0.5 * big) * p + T.tw * (1 - p);
      T.step = (0.3 + 0.5 * big) * p;
      T.lean = 0.24 + 0.34 * p * (0.5 + 0.5 * big);
      T.crouch += 0.05;
      T.open = 0.35 + 0.4 * big;
      if (sd < 0) T.eL = big * 0.9;
      else T.eR = big * 0.9;
      rate = 34;
    };

    if (this.koT >= 0 && f.winner !== i) {
      // caught flush: straight up on his toes, then over he goes
      const g = this.koT;
      T.L = [-0.1, 5.4 + cl(g * 4) * 1.2, -1.75];
      T.R = [0.2, 5.8 + cl(g * 4) * 1.1, 1.6];
      T.eL = T.eR = 1;
      T.crouch = 0.05;
      T.lean = -0.35;
      T.nod = -0.75;
      T.tw = 0.2;
      T.tip = 0.35;
      T.step = -0.5;
      T.open = 0.95;
      T.blink = 1;
      T.mad = -0.4;
      rate = 22;
      const q = cl((g - 0.14) / 0.6);
      m.fall = q * q;
      if (q >= 1 && !this.landed) {
        this.landed = true;
        const [x, y] = this.head(i);
        const o = this.at(i);
        this.fx.thud((x + o.x) / 2, (y + o.y) / 2, 26, '#c9c2b4');
        this.fx.wave((x + o.x) / 2, (y + o.y) / 2, 14, '#ffffff', 0.6, 0.4);
        this.fx.shake = 1;
        f.thud();
      }
      if (this.landed) m.fall = 1 - 0.07 * Math.abs(Math.sin((g - 0.74) * 13)) * Math.max(0, 1 - (g - 0.74) * 3.2);
    } else if (out && f.winner === i) {
      // arms up, telling everybody about it
      const b = Math.abs(Math.sin(this.t * 7));
      T.L = [0.35, 7.1 + b * 0.35, -1.05];
      T.R = [0.35, 7.25 + b * 0.35, 1.05];
      T.eL = T.eR = 0.9;
      T.crouch = 0.04 + b * 0.1;
      T.lean = -0.05;
      T.nod = -0.25;
      T.tw = 0;
      T.open = 0.9;
      T.mad = 0.5;
      rate = 10;
    } else if (out) {
      // on points: hands down, not happy
      T.L = [0.35, 3.3, -0.85];
      T.R = [0.3, 3.25, 0.85];
      T.crouch = 0.08;
      T.lean = 0.12;
      T.nod = 0.6;
      T.tw = 0;
      T.mad = 0.3;
      rate = 6;
    } else if (mine) {
      if (f.block) cover(T);
      const l = f.lean;
      T.side += l * 0.95;
      T.tip = l * 0.5;
      T.crouch += Math.abs(l) * 0.22;
      T.L = [T.L[0], T.L[1] - Math.abs(l) * 0.2, T.L[2] + l * 0.75];
      T.R = [T.R[0], T.R[1] - Math.abs(l) * 0.2, T.R[2] + l * 0.75];
      if (f.wind > 0) {
        wind(1, cl((1 - f.wind / 0.33) * 1.6), 1);
        rate = 20;
      } else if (f.hook > 0) swing(1, 1 - f.hook / 0.36, 1, 0.2);
      else if (f.jab > 0) swing(f.jabHand, 1 - f.jab / 0.2, 0, 0.35);
    } else {
      const g = 1 - f.ft / Math.max(0.01, f.ft0);
      // (his left is on the right of the picture)
      const sd = -f.fside;
      if (f.fmode === 'guard') cover(T);
      else if (f.fmode === 'tell') {
        wind(sd, cl(g * 2.2), f.fheavy ? 1 : 0.45);
        T.step = -0.12;
        T.open = 0.3;
        rate = 16;
      } else if (f.fmode === 'punch') swing(sd, g * 0.8, f.fheavy ? 1 : 0.45, 0.28);
      else if (f.fmode === 'stun') {
        // legs gone, hands gone
        T.L = [0.75, 4.1 + Math.sin(this.t * 6) * 0.3, -0.95];
        T.R = [0.55, 3.8 + Math.sin(this.t * 5 + 1) * 0.3, 1.0];
        T.crouch = 0.34 + 0.12 * Math.sin(this.t * 7);
        T.side = 0.42 * Math.sin(this.t * 5.2);
        T.tip = 0.55 * Math.sin(this.t * 5.2 + 0.6);
        T.nod = 0.35 + 0.2 * Math.sin(this.t * 4);
        T.lean = 0.05 + 0.2 * Math.sin(this.t * 3.4);
        T.tw = 0.2 * Math.sin(this.t * 4);
        T.open = 0.6;
        T.blink = 0.42;
        T.mad = -0.6;
        rate = 9;
      }
    }
    if (hit > 0 && this.koT < 0) {
      const k = cl(hit);
      const w = mine ? f.fside : -f.jabHand;
      T.nod = -0.7 * k;
      T.hy = w * 0.75 * k;
      T.tip = w * 0.5 * k;
      T.lean -= 0.5 * k;
      T.step -= 0.45 * k;
      T.open = 0.85;
      T.blink = k > 0.4 ? 1 : 0;
      rate = Math.max(rate, 26);
    }

    const k = 1 - Math.exp(-dt * rate);
    for (const q of SOFT) m[q] += (T[q] - m[q]) * k;
    this.rest[i][0] = mix(this.rest[i][0], T.L, k);
    this.rest[i][1] = mix(this.rest[i][1], T.R, k);
    // a glove on its way goes for where his head was when it left, not where it's got to since
    if (pL > 0 || pR > 0) {
      if (!this.going[i]) {
        this.going[i] = true;
        const you = this.men[1 - i];
        const straight = !mine;
        this.aim[i] = [APART - 0.62 + you.lean * 0.3, 6.15 - you.crouch * 1.1, straight ? 0 : -you.side];
      }
    } else this.going[i] = false;
    const reach = this.aim[i];
    const to: V3 = [reach[0] - m.step + Math.max(0, -this.men[1 - i].step), reach[1], reach[2]];
    const go = (from: V3, p: number, sd: number): V3 => {
      const q = mix(from, to, p);
      return p > 0 ? [q[0] - bulge * 0.2, q[1] + bulge * 0.12, q[2] + sd * bulge] : q;
    };
    m.L = go(this.rest[i][0], pL, -1);
    m.R = go(this.rest[i][1], pR, 1);
  }
  private rest: [[V3, V3], [V3, V3]] = [[[1.3, 5.5, -0.4], [1, 5.4, 0.4]], [[1.3, 5.5, -0.4], [1, 5.4, 0.4]]];
  private going = [false, false];

  private camera(dt: number) {
    const f = this.f;
    const F = [Math.cos(this.a), Math.sin(this.a)];
    const Rt = [-F[1], F[0]];
    const put = (fw: number, rt: number, up: number): V3 => [this.x + F[0] * fw + Rt[0] * rt, up, this.y + F[1] * fw + Rt[1] * rt];
    const S = this.S[1];
    let e: V3;
    let c: V3;
    let rate = 7;
    if (this.koT >= 0 || f.outro > 0) {
      // down low and side on for the fall, then up and round to whoever's left standing
      const k = ease(cl((f.outro0 - f.outro - (f.ko ? 0.86 : 0.1)) / 0.75));
      const w = f.winner === 0 ? 1 : -1;
      // (across the front of him, so it's his face you get and the other fellow's boots)
      const end = f.ko ? put(w * 9.6, 7.2, 2.6) : put(w * 5, 12.4, 3.8);
      const at = f.ko ? put(w * -1.6, 0.1, 6.1) : put(w * -0.8, 0, 5.9);
      e = mix(f.ko ? put(w * -0.8, 15.5, 2.8) : put(w * 1.5, 14.5, 4.2), end, k);
      c = mix(put(w * (f.ko ? 1.6 : 0), 0, 5.3), at, k);
      if (!this.wide) rate = 1e3;
      else rate = 9;
      this.wide = true;
    } else {
      e = put(-(APART / 2) * S - 5.3 + this.kick * 0.9, OVER + f.lean * 0.45, 8.5);
      c = put(APART * 0.5 * S + 1, -0.55 + f.lean * 0.15 - this.men[1].side * 0.1, 6.45);
      if (f.intro > 0) {
        // round from the side as they square up
        const k = ease(cl(f.intro / f.intro0));
        const a = this.a - Math.PI * 0.62 * k;
        const d = 11 + 3 * k;
        const q: V3 = [this.x - Math.cos(a) * d + Rt[0] * OVER * (1 - k), 8.5 - 4.9 * k, this.y - Math.sin(a) * d + Rt[1] * OVER * (1 - k)];
        e = mix(e, q, Math.min(1, k * 1.6));
        c = mix(c, put(0, 0, 5.1), Math.min(1, k * 1.6));
        if (!this.set) rate = 1e3;
      }
      this.set = true;
    }
    const k = 1 - Math.exp(-dt * rate);
    this.e = mix(this.e, e, k);
    this.c = mix(this.c, c, k);
  }
  private wide = false;
  private set = false;

  /** Everybody, stood where they'd be: the two of them in the middle, the rest in a ring behind the other man. */
  crowd(P: RP[]): RP[] {
    let n = 0;
    return P.map((p) => {
      const i = this.ids.indexOf(p.id);
      const q: RP = { ...p, vx: 0, vy: 0, run: 0, charge: 0, st: PS.FREE, stT: 0, stam: 1 };
      if (i >= 0) return Object.assign(q, this.at(i));
      if (p.gk) return q;
      const k = n++;
      // (nobody stands dead behind him: his face wants room round it)
      const a = this.a + (k - 3.5) * 0.36 + (k < 4 ? -0.16 : 0.16);
      const d = 13.5 + ((k * 5) % 3) * 1.6;
      q.x = this.x + Math.cos(a) * d;
      q.y = this.y + Math.sin(a) * d;
      q.face = a + Math.PI;
      if (this.cheer[p.team] > 0) q.st = PS.CELEB;
      return q;
    });
  }
}

/** Both gloves in front of his face. */
function cover(T: Boxer) {
  T.L = [0.92, 5.85, -0.27];
  T.R = [0.9, 5.82, 0.27];
  T.eL = T.eR = 0;
  T.crouch = 0.44;
  T.nod = 0.42;
  T.lean = 0.12;
  T.tw = -0.12;
}
