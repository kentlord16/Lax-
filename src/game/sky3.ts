// The weather you can see move: snow on the floor and the tracks men run through it, lightning with the thunder behind
// it, and whatever the wind has picked up. (How a place is lit in it is in light.ts, what it does to play is in weather.ts.)
import { CREASE_R, GOAL_X, HW } from '../sim/types';
import type { GL3, V3 } from './gl3';
import type { Motes } from './motes3';

// how far from centre floor the snow map reaches, in feet (the shader has the same two numbers)
const FX = 104;
const FZ = 48;
const SLICE = 8; // rows filled back in a frame

const rng = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Where the snow's gone: a byte for every couple of inches of floor, 0 untouched to 255 down to the ground. */
export class Tracks {
  readonly w: number;
  readonly h: number;
  private d: Uint8Array;
  /** Swept off the lines and the creases: never fills back in further than this. */
  private swept: Uint8Array;
  private lo = 0;
  private hi = 0;
  private row = 0;
  private clock = 0;
  private seen: Float32Array;
  private over: Float32Array;
  private due = 0;
  private up = false;
  private last = new Map<number, [number, number]>();

  /** `fill`: how fast it covers over again, in bytes a second. */
  constructor(fine: boolean, private fill: number, seed = 5) {
    this.w = fine ? 1024 : 512;
    this.h = fine ? 512 : 256;
    this.d = new Uint8Array(this.w * this.h);
    this.swept = new Uint8Array(this.w * this.h);
    this.seen = new Float32Array(this.h);
    this.over = new Float32Array(this.h);
    this.sweep(rng(seed));
    this.d.set(this.swept);
    this.warm(rng(seed + 1));
  }

  /** Somebody's been round with a broom before the game: along the lines, round the creases, the middle. */
  private sweep(R: () => number) {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.scale(this.w / (FX * 2), this.h / (FZ * 2));
    g.translate(FX, FZ);
    g.lineCap = 'round';
    // a broom's width at a time, never quite straight, and missing a bit
    const stroke = (pts: [number, number][], w: number, a: number) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        g.strokeStyle = `rgba(255,255,255,${a * (0.7 + R() * 0.3)})`;
        g.lineWidth = w * (0.75 + R() * 0.5);
        g.beginPath();
        g.moveTo(pts[i][0] + (R() - 0.5) * 0.5, pts[i][1] + (R() - 0.5) * 0.5);
        g.lineTo(pts[i + 1][0] + (R() - 0.5) * 0.5, pts[i + 1][1] + (R() - 0.5) * 0.5);
        g.stroke();
      }
    };
    const down = (x: number, w: number, a: number) => stroke(Array.from({ length: 13 }, (_, i) => [x, -HW + (i * HW * 2) / 12] as [number, number]), w, a);
    const round = (x: number, r: number, w: number, a: number) => stroke(Array.from({ length: 25 }, (_, i) => [x + Math.cos((i * Math.PI) / 12) * r, Math.sin((i * Math.PI) / 12) * r] as [number, number]), w, a);
    down(0, 2.6, 0.75);
    down(-22.5, 1.7, 0.62);
    down(22.5, 1.7, 0.62);
    round(0, 11, 1.9, 0.68);
    for (const sd of [-1, 1]) {
      const x = sd * GOAL_X;
      down(x, 1.5, 0.55);
      round(x, CREASE_R, 2.4, 0.78);
      for (const r of [1.4, 3.6, 5.8, 7.8]) round(x, r, 2.6, 0.62);
    }
    const im = g.getImageData(0, 0, this.w, this.h).data;
    for (let i = 0; i < this.swept.length; i++) this.swept[i] = im[i * 4 + 3];
  }

  /** They've been out there warming up: it isn't a clean sheet when the ball drops. */
  private warm(R: () => number) {
    for (let i = 0; i < 46; i++) {
      let x = (R() - 0.5) * 180;
      let y = (R() - 0.5) * 76;
      let a = R() * 6.28;
      const k = 0.35 + R() * 0.55;
      const n = 20 + R() * 50;
      for (let j = 0; j < n; j++) {
        a += (R() - 0.5) * 0.5;
        const nx = x + Math.cos(a) * 1.5;
        const ny = y + Math.sin(a) * 1.5;
        if (Math.abs(nx) > 98 || Math.abs(ny) > 41) break;
        const sd = (j & 1 ? 1 : -1) * 0.42;
        this.stamp(nx - Math.sin(a) * sd, ny + Math.cos(a) * sd, 0.6, k);
        if (R() < 0.05) this.line(x, y, nx, ny, 0.8, k);
        x = nx;
        y = ny;
      }
    }
    this.lo = 0;
    this.hi = this.h;
  }

  /** Clear a patch `r` feet across the middle. */
  stamp(x: number, z: number, r: number, k = 1) {
    const { w, h, d } = this;
    const cx = ((x + FX) / (FX * 2)) * w;
    const cy = ((z + FZ) / (FZ * 2)) * h;
    const rx = (r / (FX * 2)) * w;
    const ry = (r / (FZ * 2)) * h;
    const x0 = Math.max(1, Math.floor(cx - rx));
    const x1 = Math.min(w - 2, Math.ceil(cx + rx));
    const y0 = Math.max(1, Math.floor(cy - ry));
    const y1 = Math.min(h - 2, Math.ceil(cy + ry));
    if (x1 < x0 || y1 < y0) return;
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const u = (i + 0.5 - cx) / rx;
        const v = (j + 0.5 - cy) / ry;
        const q = 1 - (u * u + v * v);
        if (q <= 0) continue;
        const o = j * w + i;
        d[o] = Math.min(255, d[o] + 118 * k * Math.min(1, q * 1.9));
      }
    if (this.hi <= this.lo) {
      this.lo = y0;
      this.hi = y1 + 1;
    } else {
      this.lo = Math.min(this.lo, y0);
      this.hi = Math.max(this.hi, y1 + 1);
    }
  }
  line(x0: number, z0: number, x1: number, z1: number, r: number, k = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 0.7)));
    for (let i = 1; i <= n; i++) this.stamp(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, r, k);
  }
  /** Something with a name (a foot, a man on his back, the ball) touching the floor at a spot, or not touching it any more. */
  drag(id: number, on: boolean, x: number, z: number, r: number, k = 1) {
    if (!on) {
      this.last.delete(id);
      return;
    }
    const p = this.last.get(id);
    const far = p ? Math.hypot(p[0] - x, p[1] - z) : 9;
    if (p && far < 5) {
      if (far < r * 0.45) return;
      this.line(p[0], p[1], x, z, r, k);
      p[0] = x;
      p[1] = z;
    } else {
      this.stamp(x, z, r, k);
      this.last.set(id, [x, z]);
    }
  }

  /** It keeps coming down. */
  tick(dt: number, gl: GL3) {
    this.clock += dt;
    const { w, h, d, swept } = this;
    for (let n = 0; n < SLICE; n++) {
      const j = this.row;
      this.row = (this.row + 1) % h;
      const f = this.over[j] + (this.clock - this.seen[j]) * this.fill;
      this.seen[j] = this.clock;
      const k = Math.floor(f);
      this.over[j] = f - k;
      if (k < 1) continue;
      for (let o = j * w, e = o + w; o < e; o++) if (d[o] > swept[o]) d[o] = Math.max(swept[o], d[o] - k);
      if (this.hi <= this.lo) {
        this.lo = j;
        this.hi = j + 1;
      } else {
        this.lo = Math.min(this.lo, j);
        this.hi = Math.max(this.hi, j + 1);
      }
    }
    this.due -= dt;
    if (this.up && (this.due > 0 || this.hi <= this.lo)) return;
    this.due = 0.09;
    if (!this.up) gl.setTrack(null);
    gl.setTrack(d, w, h, this.lo, this.hi);
    this.up = true;
    this.lo = this.hi = 0;
  }
}

/** Lightning. Two quick pulses and a slow fade, a bolt somewhere behind the skyline, and thunder when the sound gets here. */
export class Storm {
  /** How lit up everything is this instant, 0..1. */
  k = 0;
  /** Called when the thunder arrives: how far off it was, 0 right on top of you to 1 over the river. */
  boom: ((far: number) => void) | null = null;
  private wait = 3.5;
  private t = 9;
  private far = 0;
  private clap = -1;
  private bolts: V3[][] = [];

  constructor(private R = rng(Date.now() & 0xffff)) {}

  strike(far = 0.15 + this.R() * 0.85) {
    // (never more than a couple of flashes in any second)
    if (this.t < 2.5) return;
    this.t = 0;
    this.far = far;
    this.clap = 0.25 + far * 1.9;
    const { R } = this;
    const x = 430 + far * 420;
    const z = (R() - 0.5) * 760;
    const top: V3 = [x, 420, z + (R() - 0.5) * 160];
    const foot: V3 = [x, 20, z];
    const fork = (a: V3, b: V3, rough: number, n: number): V3[] => {
      let l = [a, b];
      for (let q = 0, s = rough; q < n; q++, s *= 0.52) l = l.flatMap((p, i) => (i + 1 < l.length ? [p, [p[0], (p[1] + l[i + 1][1]) / 2, (p[2] + l[i + 1][2]) / 2 + (R() - 0.5) * s] as V3] : [p]));
      return l;
    };
    const main = fork(top, foot, 130, 5);
    this.bolts = [main];
    for (let i = 0; i < 3; i++) {
      const p = main[5 + Math.floor(R() * 18)];
      this.bolts.push(fork(p, [p[0], p[1] - 60 - R() * 110, p[2] + (R() < 0.5 ? -1 : 1) * (50 + R() * 90)], 44, 3));
    }
  }

  update(dt: number) {
    this.wait -= dt;
    if (this.wait < 0) {
      this.strike();
      this.wait = 7 + this.R() * 11;
    }
    this.t += dt;
    const p = (a: number, d: number) => (this.t < a ? 0 : Math.exp(-(this.t - a) / d));
    this.k = this.t > 1.4 ? 0 : Math.max(p(0, 0.06), 0.75 * p(0.15, 0.2)) * (1 - this.far * 0.45);
    if (this.clap >= 0 && (this.clap -= dt) < 0) this.boom?.(this.far);
  }

  draw(M: Motes) {
    if (this.t > 0.42) return;
    const f = this.t < 0.09 ? 1 : this.t < 0.15 ? 0.2 : (0.42 - this.t) / 0.27;
    this.bolts.forEach((l, b) => {
      const w = (b ? 1.1 : 2.4) * (1 - this.far * 0.35);
      for (let i = 0; i + 1 < l.length; i++) {
        M.tail(l[i], l[i + 1], w * 5, w * 5, 0.7, 0.7, [0.5, 0.6, 1.6], [0.5, 0.6, 1.6], 0, 0.35 * f);
        M.tail(l[i], l[i + 1], w, w, 1, 1, [3, 3.4, 5], [3, 3.4, 5], 6, f);
      }
    });
  }
}

type Bit = { p: V3; v: V3; a: number; b: number; w: number; s: number; kind: number; c: V3; up: number };

/** Leaves, flyers and somebody's newspaper, going wherever the wind's going. */
export class Litter {
  private bits: Bit[] = [];
  private R = rng(71);

  constructor(n: number, cols: V3[], news: number) {
    const R = this.R;
    for (let i = 0; i < n; i++) {
      const paper = i < news;
      this.bits.push({
        p: [(R() - 0.5) * 150, R() * 3, (R() - 0.5) * 84], v: [0, 0, 0], a: R() * 6, b: R() * 6, w: 2 + R() * 5, s: paper ? 0.62 + R() * 0.3 : 0.17 + R() * 0.15, kind: paper ? 1 : 0,
        c: paper ? [0.72, 0.7, 0.62] : cols[Math.floor(R() * cols.length)], up: 0.5 + R(),
      });
    }
  }

  /** `wx, wz` which way it blows and `k` how hard, 0..1, round about where the camera's looking. */
  update(dt: number, wx: number, wz: number, k: number, at: [number, number]) {
    const R = this.R;
    for (const q of this.bits) {
      const { p, v } = q;
      const low = p[1] < 0.08;
      const pull = low ? Math.max(0, k - 0.3) * 1.6 : 1;
      const sp = 9 + 34 * k * (0.7 + q.up * 0.5);
      v[0] += (wx * sp - v[0]) * Math.min(1, dt * 2.2 * pull) - (low ? v[0] * Math.min(1, dt * 3 * (1 - Math.min(1, pull))) : 0);
      v[2] += (wz * sp - v[2]) * Math.min(1, dt * 2.2 * pull) - (low ? v[2] * Math.min(1, dt * 3 * (1 - Math.min(1, pull))) : 0);
      v[1] += (-7 + (low ? 0 : 8.5 * k * (0.6 + 0.6 * Math.sin(q.a * 0.7 + p[0] * 0.21)))) * dt;
      v[1] *= 1 - Math.min(1, dt * 1.1);
      if (low && k > 0.42 && R() < dt * 4 * q.up) v[1] = 4 + R() * 9 * k;
      p[0] += v[0] * dt;
      p[1] += v[1] * dt;
      p[2] += v[2] * dt;
      if (p[1] < 0.05) {
        p[1] = 0.05;
        v[1] = Math.max(0, v[1]);
      }
      if (p[1] > 22) v[1] -= 10 * dt;
      const go = Math.min(1, Math.hypot(v[0], v[1], v[2]) / 14);
      q.a += q.w * dt * go;
      q.b += q.w * 1.7 * dt * go;
      // out of the picture on one side, back in on the other
      if (p[0] - at[0] > 78) p[0] -= 156;
      if (p[0] - at[0] < -78) p[0] += 156;
      if (p[2] - at[1] > 46) p[2] -= 92;
      if (p[2] - at[1] < -46) p[2] += 92;
    }
  }

  draw(M: Motes, amb: V3) {
    for (const q of this.bits) {
      const flat = q.p[1] < 0.07 ? 1 : 0;
      const ca = Math.cos(q.a);
      const sa = Math.sin(q.a);
      const cb = flat ? 1 : Math.cos(q.b);
      const sb = flat ? 0 : Math.sin(q.b);
      const s = q.s;
      const lit = (n: number): V3 => {
        const l = 0.5 + 0.75 * Math.abs(n);
        return [q.c[0] * l * (0.35 + amb[0] * 0.6), q.c[1] * l * (0.35 + amb[1] * 0.6), q.c[2] * l * (0.35 + amb[2] * 0.6)];
      };
      if (!q.kind) {
        M.paper(q.p, [ca * s, 0, sa * s], [-sa * cb * s * 0.55, sb * s * 0.55, ca * cb * s * 0.55], lit(cb), 1);
        continue;
      }
      // a sheet of newspaper, folded down the middle and flapping
      const fl = flat ? 0.08 : 0.5 + 0.35 * Math.sin(q.b * 1.6);
      for (const sd of [-1, 1]) {
        const cf = Math.cos(fl);
        const sf = Math.sin(fl);
        const ax: V3 = [ca * cb * s * 0.5 * cf, sb * s * 0.5 * cf + sf * s * 0.5 * sd * (flat ? 0.4 : 1), sa * cb * s * 0.5 * cf];
        const ay: V3 = [-sa * s * 0.72, 0, ca * s * 0.72];
        const mid: V3 = [q.p[0] + ax[0] * sd, q.p[1] + ax[1] * sd + 0.02, q.p[2] + ax[2] * sd];
        M.paper(mid, ax, ay, lit(cb * cf + sd * 0.25 * sf), 1);
        // the columns
        for (let i = 0; i < 2; i++) {
          const o = -0.34 + i * 0.68;
          M.paper([mid[0] + ay[0] * o, mid[1] + 0.012, mid[2] + ay[2] * o], [ax[0] * 0.74, ax[1] * 0.74, ax[2] * 0.74], [ay[0] * 0.22, 0, ay[2] * 0.22], [0.16 * amb[0], 0.16 * amb[1], 0.17 * amb[2]], 0.5);
        }
      }
    }
  }
}
