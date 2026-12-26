// What gets knocked loose. Flatten somebody, strip him or leave him sitting down and one of the month's own things comes out
// of him; put one in their net and a few more come out of that. They bounce, they lie there a while, and whoever runs over one
// has it: a bit of GRIT for his side on the spot, and Street Pass XP afterwards for the ones that are yours. The sim doesn't
// know about any of it: this is played out on top, one step of the game at a time.
import { LOOT_MINE, LOOT_PULL, LOOT_R, LOOT_T, LOOT_THEIRS } from '../season';
import { CORNER, CREASE_R, DT, GOAL_X, HL, HW, PH, PS, type S } from '../sim/types';

export interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Which way it's facing, and how fast that's changing. */
  f: number;
  w: number;
  /** How long it's been lying about, in seconds of play. */
  t: number;
  /** Who's got it, and how long he's had it: it goes up to him, and then it's gone. */
  who: number;
  up: number;
}

const G = 74;
/** From the floor to his chest. */
export const LOOT_UP = 0.24;
/** Never more than this many about at once: the oldest goes. */
const MOST = 12;
/** What the floor's got to be clear of: the boards by this much, and the crease, where nobody but the goalie goes. */
const EDGE = 1.7;
const CLEAR = CREASE_R + 1.4;

export class Loot {
  list: Drop[] = [];
  /** How many your side's got to. */
  n = 0;
  /** How many there've been. */
  seen = 0;

  constructor(private R: () => number = Math.random) {}

  /** `n` of them out of somebody at (x, y); `dx`, `dy` is the way he was sent, if he was. */
  spill(x: number, y: number, n: number, dx = 0, dy = 0) {
    const { R } = this;
    const on = Math.hypot(dx, dy);
    const a0 = on > 0.01 ? Math.atan2(dy, dx) : R() * 6.283;
    for (let i = 0; i < n; i++) {
      // on past him, one either side
      const a = a0 + (on > 0.01 ? (i - (n - 1) / 2) * 0.9 + (R() - 0.5) * 0.7 : (i * 6.283) / n + (R() - 0.5));
      const v = 9 + R() * 8;
      this.put(x, y, 3.4, Math.cos(a) * v, Math.sin(a) * v, 21 + R() * 6);
    }
  }

  /** And out of a net: `sd` is which end. */
  burst(sd: number, n: number) {
    const { R } = this;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.7 + (R() - 0.5) * 0.5;
      const v = 25 + R() * 12;
      this.put(sd * (GOAL_X - 1.5), (R() - 0.5) * 4, 2.6, -sd * Math.cos(a) * v, Math.sin(a) * v, 22 + R() * 7);
    }
  }

  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    if (this.list.length >= MOST) this.list.shift();
    this.seen++;
    this.list.push({ x, y, z, vx, vy, vz, f: this.R() * 6.283, w: (this.R() < 0.5 ? -1 : 1) * (6 + this.R() * 5), t: 0, who: -1, up: 0 });
  }

  /** One step of the game. Whoever's just got to one, and which. */
  step(s: S): { p: number; d: Drop }[] {
    const out: { p: number; d: Drop }[] = [];
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      if (d.who >= 0) {
        d.up += DT;
        if (d.up > LOOT_UP) this.list.splice(i, 1);
        continue;
      }
      this.move(d);
      if (s.phase !== PH.PLAY) continue;
      d.t += DT;
      if (d.t > LOOT_T) {
        this.list.splice(i, 1);
        continue;
      }
      // (it's got to come out of him before it can go into anybody else)
      if (d.t < 0.45 || d.z > 4) continue;
      let who = -1;
      let near = 1e9;
      for (const p of s.P) {
        if (p.gk || p.st === PS.DOWN || p.st === PS.BOX) continue;
        if (p.team === 1 && d.t < LOOT_THEIRS) continue;
        const r = Math.hypot(p.x - d.x, p.y - d.y) / (p.id === s.ctrl[0] ? LOOT_MINE : LOOT_R);
        if (r < 1 && r < near) {
          near = r;
          who = p.id;
        }
      }
      if (who >= 0) this.take(d, who, out);
      else {
        // (the one you're running only has to go near it)
        const c = s.P[s.ctrl[0]];
        const r = c && c.st !== PS.DOWN && c.st !== PS.BOX ? Math.hypot(c.x - d.x, c.y - d.y) : 1e9;
        if (r < LOOT_PULL && r > 0.1 && Math.hypot(c.x - GOAL_X, c.y) > CLEAR) {
          const v = (26 * (1 - (r - LOOT_MINE) / (LOOT_PULL - LOOT_MINE)) + 4) * DT;
          d.x += ((c.x - d.x) / r) * v;
          d.y += ((c.y - d.y) / r) * v;
        }
      }
    }
    return out;
  }

  /** It's over, and you've won: what's still on the floor is yours. */
  sweep(s: S): { p: number; d: Drop }[] {
    const out: { p: number; d: Drop }[] = [];
    for (const d of this.list) {
      if (d.who >= 0) continue;
      let who = -1;
      let near = 1e9;
      for (const p of s.P) {
        const r = Math.hypot(p.x - d.x, p.y - d.y);
        if (p.team === 0 && !p.gk && p.st !== PS.BOX && r < near) {
          near = r;
          who = p.id;
        }
      }
      if (who >= 0) this.take(d, who, out);
    }
    return out;
  }

  private take(d: Drop, who: number, out: { p: number; d: Drop }[]) {
    d.who = who;
    if (who < 6) this.n++;
    out.push({ p: who, d });
  }

  private move(d: Drop) {
    d.f += d.w * DT;
    d.vz -= G * DT;
    d.z += d.vz * DT;
    d.x += d.vx * DT;
    d.y += d.vy * DT;
    if (d.z <= 0) {
      d.z = 0;
      const hard = d.vz < -9;
      d.vz = hard ? -d.vz * 0.44 : 0;
      const k = hard ? 0.62 : Math.exp(-5 * DT);
      d.vx *= k;
      d.vy *= k;
      // it settles to a slow turn, so it's plain that it's there to be had
      d.w += (Math.sign(d.w) * 1.7 - d.w) * (hard ? 0.4 : 0.08);
    }
    // off the boards, round the corners as well
    const [bx, by] = [HL - EDGE, HW - EDGE];
    const [cx, cy] = [HL - CORNER, HW - CORNER];
    const [ax, ay] = [Math.abs(d.x), Math.abs(d.y)];
    if (ax > cx && ay > cy) {
      const [qx, qy] = [ax - cx, ay - cy];
      const r = Math.hypot(qx, qy);
      if (r > CORNER - EDGE) this.off(d, (Math.sign(d.x) * qx) / r, (Math.sign(d.y) * qy) / r, r - (CORNER - EDGE));
    } else if (ax > bx) this.off(d, Math.sign(d.x), 0, ax - bx);
    else if (ay > by) this.off(d, 0, Math.sign(d.y), ay - by);
    // and out of the crease
    const sd = Math.sign(d.x) || 1;
    const [gx, gy] = [d.x - sd * GOAL_X, d.y];
    const r = Math.hypot(gx, gy);
    if (r < CLEAR && d.z < 2 && d.vz <= 0) {
      const k = r > 0.1 ? 1 / r : 0;
      const [nx, ny] = k ? [gx * k, gy * k] : [-sd, 0];
      const push = Math.min(CLEAR - r, 30 * DT);
      d.x += nx * push;
      d.y += ny * push;
    }
  }

  /** Into something with this way out of it, by `over`. */
  private off(d: Drop, nx: number, ny: number, over: number) {
    d.x -= nx * over;
    d.y -= ny * over;
    const v = d.vx * nx + d.vy * ny;
    if (v <= 0) return;
    d.vx -= nx * v * 1.5;
    d.vy -= ny * v * 1.5;
  }
}
