// The months' small stuff: petals, leaves, hearts, little lights. What shape each of them is (the outlines themselves are
// in motes3.ts), how it moves when there's nothing but air under it, and how it comes off a shot or out of a net.
import { type Bit, type Month, type MonthId, monthOf, monthWith } from '../season';
import type { Trail } from '../data/gear';
import type { Fx } from './fx';
import type { Motes } from './motes3';

type V3 = [number, number, number];

/** Its outline's number in motes3.ts. 0: it hasn't got one, it's a light. */
export const SHAPE: Record<Bit, number> = { flake: 1, heart: 2, clover: 3, bubble: 4, petal: 5, sheet: 6, plane: 7, bat: 8, coin: 9, star: 10, drop: 11, sprinkle: 12, leaf: 13, ember: 0, fly: 0, bulb: 0 };

/** What colours it comes in, month by month. */
export const BIT_COLS: Record<MonthId, string[]> = {
  jan: ['#ffffff', '#dff4ff', '#b8e4ff'],
  feb: ['#ff3f7f', '#ff86b0', '#ffd3e2', '#d8134f'],
  mar: ['#2fd05a', '#7dea7a', '#ffd23f', '#1a9a48'],
  apr: ['#ffffff'],
  may: ['#ffb3d6', '#ff8ac0', '#ffe3ef', '#fff6d8'],
  jun: ['#fbfaf2', '#f4f0e0', '#ffffff'],
  jul: ['#ffd27a', '#ff9a3a', '#ff5a2a'],
  aug: ['#d8ff5a', '#ffe85a'],
  sep: ['#ffffff', '#fff3c4', '#cfe4ff', '#ffe9e2'],
  oct: ['#2a1838', '#3a1c52', '#1c141f'],
  nov: ['#e0641e', '#ffb02a', '#b8331a', '#d8922a', '#8c4a20'],
  dec: ['#ffffff', '#f2f8ff', '#dcecff'],
};

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const R = Math.random;
const mod = (v: number, n: number) => ((v % n) + n) % n;

/** How it goes: feet a second down (or up) and along, how far from side to side, how big (half across), how many. */
const WAY: Record<Bit, { fall: number; go: number; sway: number; r: number; n: number; lo: number; hi: number }> = {
  flake: { fall: 3.1, go: 1.2, sway: 1.5, r: 0.42, n: 46, lo: 0, hi: 27 },
  heart: { fall: 2.5, go: 0.8, sway: 2.2, r: 0.46, n: 34, lo: 0, hi: 27 },
  clover: { fall: 2.9, go: 1, sway: 1.6, r: 0.46, n: 32, lo: 0, hi: 27 },
  bubble: { fall: -1.7, go: 1.1, sway: 1.5, r: 0.6, n: 26, lo: 0.6, hi: 24 },
  petal: { fall: 2.1, go: 2.6, sway: 2.6, r: 0.36, n: 54, lo: 0, hi: 27 },
  sheet: { fall: 3.4, go: 0.9, sway: 4.2, r: 0.82, n: 15, lo: 0, hi: 30 },
  leaf: { fall: 3, go: 2.8, sway: 2.8, r: 0.52, n: 40, lo: 0, hi: 27 },
  ember: { fall: -3.2, go: 2.4, sway: 1.2, r: 0.3, n: 44, lo: 0, hi: 30 },
  fly: { fall: 0, go: 0.3, sway: 5, r: 0.36, n: 34, lo: 1.5, hi: 17 },
  plane: { fall: 0, go: 15, sway: 5, r: 1.15, n: 8, lo: 9, hi: 25 },
  bat: { fall: 0, go: 19, sway: 7, r: 1.3, n: 11, lo: 11, hi: 26 },
  star: { fall: 2.8, go: 1, sway: 1.4, r: 0.42, n: 32, lo: 0, hi: 27 },
  coin: { fall: 7, go: 0, sway: 0.2, r: 0.4, n: 20, lo: 0, hi: 27 },
  drop: { fall: 9, go: 0, sway: 0, r: 0.3, n: 26, lo: 0, hi: 27 },
  sprinkle: { fall: 4, go: 0.6, sway: 1, r: 0.34, n: 36, lo: 0, hi: 27 },
  bulb: { fall: 1, go: 0.5, sway: 1.4, r: 0.4, n: 24, lo: 0, hi: 27 },
};

/** How it catches the light as it turns over. */
const gleam = (up: number) => 0.5 + up * 0.62 + Math.pow(up, 14) * 0.9;

/**
 * What's in the air this month. Nothing's kept from one frame to the next: each of them has a home in a box that goes
 * wherever you're looking, and where it's got to is a matter of what time it is.
 */
export class Drift {
  private cols: V3[];
  constructor(
    readonly bit: Bit,
    cols: string[],
    glow: (c: string) => V3,
    private k = 1,
  ) {
    this.cols = cols.map(glow);
  }

  draw(M: Motes, t: number, look: V3, eye: V3, amb: V3, wind: V3, out: number) {
    const W = WAY[this.bit];
    const sh = SHAPE[this.bit];
    const n = Math.round(W.n * this.k);
    // the box: a bit nearer than what you're looking at, so there's some of it on this side
    const cx = look[0] + (eye[0] - look[0]) * 0.22;
    const cz = look[2] + (eye[2] - look[2]) * 0.22;
    const X = 124;
    const Z = 92;
    const H = W.hi - W.lo;
    const lit: V3 = [0.42 + amb[0] * 0.6, 0.42 + amb[1] * 0.6, 0.42 + amb[2] * 0.6];
    for (let i = 0; i < n; i++) {
      const h1 = hash(i * 3.7 + 1.3);
      const h2 = hash(i * 5.3 + 7.9);
      const h3 = hash(i * 9.1 + 3.1);
      const h4 = hash(i * 2.3 + 5.7);
      const v = 0.75 + 0.5 * h4;
      const w = t * (0.6 + 0.5 * h3) + h1 * 40;
      const dir = this.bit === 'bat' || this.bit === 'plane' ? (h2 < 0.5 ? -1 : 1) : 1;
      // (a wind takes everything with it)
      const gx = (W.go * v * dir + wind[0] * wind[2] * 16) * t + Math.sin(w) * W.sway;
      const gz = (W.go * 0.35 * v + wind[1] * wind[2] * 16) * t + Math.cos(w * 0.83 + h2 * 9) * W.sway * 0.7;
      const x = cx - X / 2 + mod(h1 * X + gx - cx + X / 2, X);
      const z = cz - Z / 2 + mod(h2 * Z + gz - cz + Z / 2, Z);
      let y = W.fall ? W.lo + mod(h3 * H - W.fall * v * t + Math.sin(w * 2.1) * W.sway * 0.12, H) : W.lo + H * (0.5 + 0.5 * Math.sin(w * 0.31 + h3 * 20) * (0.4 + 0.6 * h4));
      if (this.bit === 'plane') y = W.lo + H * h3 + Math.sin(w * 1.3) * 2.4;
      const p: V3 = [x, y, z];
      const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      // gone by the edges of the box, by the top and the bottom of it, and before it's in your face
      const ex = 1 - Math.abs(x - cx) / (X / 2);
      const ez = 1 - Math.abs(z - cz) / (Z / 2);
      const a = Math.min(1, ex * 7, ez * 7, (W.hi - y) / 3, W.fall > 0 ? (y - W.lo) / 0.7 : W.fall < 0 ? (y - W.lo) / 1.2 : 1) * Math.max(0, Math.min(1, (d - 13) / 20));
      if (a < 0.02) continue;
      const c = this.cols[i % this.cols.length];
      const r = W.r * (0.75 + 0.5 * h2);
      if (this.bit === 'ember') M.glow(p, r * (0.8 + 0.4 * Math.sin(w * 9)), [c[0] * 5, c[1] * 5, c[2] * 5], a * (0.5 + 0.5 * Math.sin(w * 13 + i)) * out);
      else if (this.bit === 'fly') M.glow(p, r * 1.7, [c[0] * 3.6, c[1] * 3.6, c[2] * 3.6], a * Math.max(0, Math.sin(w * 2.6 + i * 2)) ** 2 * (0.25 + 0.75 * out));
      else if (this.bit === 'bulb') M.glow(p, r, [c[0] * 4, c[1] * 4, c[2] * 4], a);
      else if (this.bit === 'bubble') M.cut(p, r * (1 + 0.05 * Math.sin(w * 7)), sh, [lit[0] * 1.5, lit[1] * 1.5, lit[2] * 1.5], a, 0.2 * Math.sin(w), 1 + 0.06 * Math.sin(w * 7 + 1.6));
      else if (this.bit === 'bat') {
        const f = Math.sin(w * 15 + i);
        M.cut([x, y + f * 0.3, z], r, sh, [c[0] * lit[0], c[1] * lit[1], c[2] * lit[2]], a * 0.95, Math.sin(w * 1.9) * 0.3, 0.68 + 0.36 * f);
      } else if (this.bit === 'plane') {
        // along the way it's going, one wing up
        const yw = Math.atan2(0.35 + Math.cos(w * 0.83) * 0.35, dir + Math.cos(w) * 0.3);
        const fw: V3 = [Math.cos(yw) * r, Math.cos(w * 1.3) * 0.18 * r, Math.sin(yw) * r];
        const b = Math.sin(w) * 0.55;
        const sd: V3 = [-Math.sin(yw) * r * 0.62 * Math.cos(b), Math.sin(b) * r * 0.62, Math.cos(yw) * r * 0.62 * Math.cos(b)];
        M.paper(p, sd, fw, [c[0] * lit[0] * 1.1, c[1] * lit[1] * 1.1, c[2] * lit[2] * 1.1], a, sh);
      } else if (this.bit === 'flake') M.cut(p, r, sh, [c[0] * lit[0] * 1.15, c[1] * lit[1] * 1.15, c[2] * lit[2] * 1.15], a * 0.9, w * 0.5 * (h1 < 0.5 ? -1 : 1), 0.75 + 0.25 * Math.sin(w * 1.7));
      else tumble(M, p, r, sh, c, lit, a, w * 1.7, w * (this.bit === 'sheet' ? 0.9 : 1.3) + h4 * 6);
    }
  }
}

/** Turning over and over as it comes down. */
export function tumble(M: Motes, p: V3, r: number, sh: number, c: V3, lit: V3, a: number, yaw: number, roll: number) {
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const cb = Math.cos(roll);
  const sb = Math.sin(roll);
  const g = gleam(Math.abs(cb));
  M.paper(p, [ca * r, 0, sa * r], [-sa * cb * r, sb * r, ca * cb * r], [c[0] * g * lit[0], c[1] * g * lit[1], c[2] * g * lit[2]], a, sh);
}

/** One of them let go of at x, y, z. */
export function letGo(fx: Fx, bit: Bit, col: string, x: number, y: number, z: number, vx: number, vy: number, vz: number, k = 1) {
  const sh = SHAPE[bit];
  if (!sh) return fx.add({ x, y, z, vx, vy, vz, life: (bit === 'ember' ? 0.35 : 0.8) + R() * 0.5, size: (bit === 'ember' ? 0.42 : 0.7) * k, color: col, kind: bit === 'ember' && R() < 0.6 ? 1 : 4, grav: bit === 'ember' ? 12 : 3 });
  const up = bit === 'bubble' || bit === 'bat';
  fx.add({ x, y, z, vx, vy, vz: up ? Math.abs(vz) * 0.5 + 1.5 : vz, life: (up ? 1 : 0.85) + R() * 0.7, size: (bit === 'bat' || bit === 'plane' ? 1.05 : bit === 'bubble' ? 0.8 : 0.72) * k * (0.75 + R() * 0.5), color: col, kind: 3, grav: up ? -5 : bit === 'drop' ? 34 : bit === 'coin' ? 40 : 9, sh });
}

/** What comes off a shot: a frame's worth, from a ball going `v` at x, y, z. */
export function shed(fx: Fx, T: Trail, x: number, y: number, z: number, vx: number, vy: number, vz: number, dt: number) {
  if (!T.bit || !T.bits) return;
  for (let n = dt * (T.bit === 'ember' ? 150 : 78); n > 0; n--) {
    if (n < 1 && R() > n) break;
    const u = R() * dt;
    const k = 0.05 + R() * 0.12;
    letGo(fx, T.bit, T.bits[Math.floor(R() * T.bits.length)], x - vx * u + (R() - 0.5) * 0.7, y - vy * u + (R() - 0.5) * 0.7, Math.max(0.2, z - vz * u + (R() - 0.5) * 0.7), vx * k + (R() - 0.5) * 9, vy * k + (R() - 0.5) * 9, vz * k * 0.5 + (R() - 0.3) * 8);
  }
}

/** A heap of the month's own, thrown up at x, y: a goal, or something worth it. `ix` leans it that way. */
export function shower(fx: Fx, m: Month, x: number, y: number, n = 40, ix = 0) {
  const cols = BIT_COLS[m.id];
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2;
    const v = 6 + R() * 22;
    letGo(fx, m.air, cols[i % cols.length], x, y, 1.5 + R() * 4, Math.cos(a) * v + ix * 10, Math.sin(a) * v, 12 + R() * 22, 1.15);
  }
}

/** The month a trail belongs to, or the one it is now. */
export const monthFor = (T?: Trail) => (T && monthWith('trail', T.id)) || monthOf();
