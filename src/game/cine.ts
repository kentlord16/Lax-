// Where the camera goes when a play's being shown again: replays in the game, and the clips you send to your friends.
import { GOAL_X, HL, HW, PS } from '../sim/types';
import type { V3 } from './gl3';
import { front } from './maskoff';

/**
 * wing: up on the side of the floor. chase: over the shooter's shoulder, the net dead ahead. net: from behind the cage,
 * looking out at him. line: down on the goal line, beside the post. lens: on the floor by the far post, him flying at your
 * face. ball: riding the ball in. fence: a mate with a camcorder up against the glass. mask: down on the floor in front of a
 * goalie who's just lost his (the "ball" is the mask).
 */
export type Cam = 'wing' | 'chase' | 'net' | 'line' | 'lens' | 'ball' | 'fence' | 'mask';

/** What the lens sees: from where, at what, how wide top to bottom (radians), what's sharp and how soft the rest is. */
export interface View {
  e: V3;
  c: V3;
  f: number;
  at: V3;
  k: number;
}
interface Pt {
  x: number;
  y: number;
  /** He's on the floor. */
  low?: boolean;
  /** Which way he's looking, for a shot of his face. */
  face?: number;
  /** It isn't the ball any more: it's the goalie's mask, on its way up. */
  up?: boolean;
}

/** Smooth-damp toward a target (critically damped), carrying velocity in v between frames. */
export function damp(cur: V3, to: V3, v: V3, time: number, dt: number): V3 {
  const om = 2 / Math.max(0.0001, time);
  const x = om * Math.min(dt, 0.1);
  const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const out: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const ch = cur[i] - to[i];
    const tmp = (v[i] + om * ch) * Math.min(dt, 0.1);
    v[i] = (v[i] - om * tmp) * ex;
    out[i] = to[i] + (ch + tmp) * ex;
  }
  return out;
}

const deg = Math.PI / 180;
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** How much of the picture shows between the black bars. */
const BARS = 0.8;

/** The spots round the net worth setting up in: how far behind the goal line, how high, how far across from him. The keeper's
 *  always between you and the shooter from the first of them, until he moves; the others see over him or round him. */
const NETS: V3[] = [[10.4, 7.6, 2.4], [9.8, 13, 4.5], [8.6, 10.6, 11]];
const LOWS: V3[] = [[0.8, 1.6, 6.4], [-2.6, 1.7, 9.6], [3.4, 1.6, 9.2]];
/** How many there are to choose from. */
const seats = (cam: Cam) => (cam === 'net' || cam === 'lens' ? NETS.length : 1);

/**
 * `b` the ball, `m` the man it's about, `d` which end they're shooting at (1 or -1), `sd` which side of the floor he let
 * it go from (1 or -1), `tall` when the picture's upright, `st` which of the camera's seats it's in.
 */
function want(cam: Cam, b: Pt & { z: number }, m: Pt, d: number, sd: number, tall: boolean, t: number, st = 0): View {
  const gx = d * GOAL_X;
  const goal: V3 = [gx, 2.4, 0];
  // from the net out to him
  let ux = m.x - gx;
  let uy = m.y;
  const far = Math.hypot(ux, uy);
  if (far < 7 || ux * d > -3) {
    ux = -d;
    uy = 0;
  } else {
    ux /= far;
    uy /= far;
  }
  if (cam === 'chase') {
    const side = (tall ? 2.2 : 5) * sd;
    const back = tall ? 15.5 : 17;
    const e: V3 = [cl(m.x + ux * back - uy * side, -HL + 2, HL - 2), 10.4, cl(m.y + uy * back + ux * side, -HW + 2, HW - 2)];
    // (that was his mask: in on the two of them)
    if (b.up) return { e, c: [gx - d * 2.5, mix(4.4, b.z, 0.46), mix(0, b.y, 0.55)], f: (tall ? 38 : 25) * deg, at: [gx - d * 2, 6, b.y * 0.5], k: 6 };
    return { e, c: [mix(m.x, gx, 0.52), 2.2, mix(m.y, b.y * 0.2, 0.52)], f: (tall ? 58 : 40) * deg, at: [m.x, 4, m.y], k: 7 };
  }
  if (cam === 'net') {
    // across the cage from him, so it's coming at you and not past you
    const [bk, up, wd] = NETS[st];
    const e: V3 = [gx + d * bk, up + (tall ? 1.2 : 0), sd * -wd - m.y * 0.08];
    const c: V3 = [mix(gx - d * 5, m.x, 0.6), tall ? 3.4 : 3.6, mix(0, m.y, 0.6)];
    // the nearer he gets the higher he stands in it: what's in his stick stays under the top bar, and the crossbar over the other
    // one. once it's gone, down with it into the net
    const gone = (b.x - m.x) * d > 4;
    const tilt = (x: number, y: number, z: number) => Math.atan2(z - e[1], Math.hypot(x - e[0], y - e[2]));
    const top = tilt(m.x, m.y, gone ? 6.4 : 9.4) + 0.02;
    const low = Math.min(tilt(gx, 0, 4.6), top - 0.3);
    const f = cl(2 * Math.atan(Math.tan((top - low) / 2) / BARS), (tall ? 54 : 40) * deg, 58 * deg);
    const half = Math.atan(Math.tan(f / 2) * BARS);
    const up0 = Math.max(tilt(c[0], c[2], c[1]), top - half);
    c[1] = e[1] + Math.tan(gone ? Math.min(up0, tilt(gx, 0, 0.5) + half) : up0) * Math.hypot(c[0] - e[0], c[2] - e[2]);
    return { e, c, f, at: [m.x, 4, m.y], k: 9 };
  }
  if (cam === 'line') {
    // across the crease from him, so he flies at the lens: him one side of the picture, the cage the other
    const e: V3 = [gx - d * (tall ? 9.5 : 10), 3.1, sd * -(tall ? 21 : 18)];
    return { e, c: [gx - d * (tall ? 5.6 : 5), tall ? 4.4 : 3.8, 0], f: (tall ? 58 : 38) * deg, at: [mix(gx - d * 5, m.x, 0.5), 4, m.y * 0.5], k: 8 };
  }
  if (cam === 'lens') {
    const [bk, up, wd] = LOWS[st];
    const e: V3 = [gx + d * bk, up + (tall ? 0.3 : 0), sd * -(tall ? wd - 0.6 : wd)];
    const x = d * Math.max(m.x * d, GOAL_X - 26);
    // (and when he's come down he's lying at your feet, looking up to see if it's in)
    if (m.low) {
      const y = -sd * ((tall ? LOWS[0][2] - 0.6 : LOWS[0][2]) + 4.2);
      // (his face is a good yard nearer than the middle of him)
      const n: V3 = [mix(m.x, gx + d * 1.6, 0.36), 1.5, mix(m.y, y, 0.36)];
      return { e: [gx + d * 1.6, 1.3, y], c: n, f: (tall ? 56 : 40) * deg, at: n, k: 12 };
    }
    return { e, c: [mix(gx, x, 0.75), tall ? 4.9 : 4.4, m.y * 0.85 - sd * 0.5], f: (tall ? 62 : 44) * deg, at: [m.x, 4.6, m.y], k: 7 };
  }
  if (cam === 'ball') {
    // alongside it rather than right behind (that's where he's standing), and pulling up short of the crease
    const s = 2.6 * sd;
    const D = Math.max(15.5, Math.hypot(b.x - gx, b.y) + 8.5);
    const e: V3 = [gx + ux * D - uy * s, b.z * 0.4 + 4.6, uy * D + ux * s];
    return { e, c: [gx, 2.6, b.y * 0.25], f: (tall ? 62 : 46) * deg, at: goal, k: 5 };
  }
  if (cam === 'fence') {
    const e: V3 = [cl(m.x * 0.8 + d * 9, -HL + 6, HL - 5), 6.2, sd * (HW - 2.6)];
    const D = Math.hypot(e[0] - m.x, e[2] - m.y);
    // hands aren't tripods
    const j = 0.3 + D * 0.006;
    const c: V3 = [m.x + (Math.sin(t * 2.3) + Math.sin(t * 5.1 + 1) * 0.5) * j, 4 + (Math.sin(t * 2.9 + 2) + Math.sin(t * 6.7) * 0.4) * j, m.y + Math.sin(t * 1.9 + 4) * j];
    return { e, c, f: cl(2 * Math.atan((tall ? 8.4 : 6.4) / D), 13 * deg, 60 * deg), at: [m.x, 4, m.y], k: 16 };
  }
  if (cam === 'mask') {
    // down in front of him, a step round from where it's going to land: his face, and it going up and coming down past the
    // lens. (upright there's only room for the two of them one behind the other)
    const a = front(m.face ?? 0, d) + sd * (tall ? 0.32 : -0.23);
    const back = tall ? 17 : 15;
    const e: V3 = [m.x + Math.cos(a) * back, 2.4, m.y + Math.sin(a) * back];
    const at = (x: number, y: number, z: number): [number, number] => [Math.atan2(y - e[2], x - e[0]), Math.atan2(z - e[1], Math.hypot(x - e[0], y - e[2]))];
    const him = at(m.x, m.y, 6.3);
    const it = at(b.x, b.y, b.z);
    // (how far down it's come)
    const k = cl((8 - b.z) / 6, 0, 1);
    const w = him[0] + Math.atan2(Math.sin(it[0] - him[0]), Math.cos(it[0] - him[0])) * (tall ? 0.5 : 0.36);
    const u = mix(him[1], it[1], mix(0.4, 0.46, k));
    const c: V3 = [e[0] + Math.cos(w) * Math.cos(u) * 12, e[1] + Math.sin(u) * 12, e[2] + Math.sin(w) * Math.cos(u) * 12];
    return { e, c, f: (tall ? 60 : 44) * deg, at: k > 0.3 ? [b.x, b.z, b.y] : [m.x, 6, m.y], k: 7 };
  }
  const x = b.x * d;
  const e: V3 = [d * Math.min(HL - 22, x - 24), 12.5, -sd * Math.min(HW - 6, 27)];
  return { e, c: [b.x * 0.55 + m.x * 0.45 + d * 5, 2.9, b.y * 0.55 + m.y * 0.45], f: (tall ? 50 : 30) * deg, at: [m.x, 4, m.y], k: 20 };
}

/** One moment of a play, as far as a camera cares. */
interface Look {
  P: { x: number; y: number; gk?: boolean; st?: number; stT?: number }[];
  ball: Pt & { z: number };
}

/** How much of him, and of it going in, is behind somebody else from there. 0 is a clean look. */
export function mess(cam: Cam, f: Look[], rel: number, at: number, p: number, d: number, sd: number, tall: boolean, st = 0): number {
  let sum = 0;
  const from = f[rel].P[p];
  // a dive's not over till he's down: his face on the floor with the net behind it is half the picture
  const down = cam === 'lens' ? f.findIndex((q, i) => i > rel && q.P[p]?.st === PS.DOWN) : -1;
  for (const [i, w] of [[rel - 16, 0.6], [rel - 7, 1], [rel, 1.4], [at, 0.8], ...(down > 0 ? [[down + 3, 1.6]] : [])]) {
    const q = f[Math.max(0, Math.min(f.length - 1, i))];
    // (from the floor it's his face you're there for, not the net)
    const on = i === at && cam !== 'lens';
    const m = cam === 'chase' && i >= rel ? from : q.P[p];
    const { e } = want(cam, q.ball, down > 0 && i > down ? { x: m.x, y: m.y, low: true } : m, d, sd, tall, 0, st);
    // his chest; then the mouth of the cage
    const to = on ? { x: d * GOAL_X, y: 0, z: 3 } : { x: m.x, y: m.y, z: 4 };
    const room = Math.hypot(to.x - e[0], to.y - e[2]) || 1;
    const ux = (to.x - e[0]) / room;
    const uy = (to.y - e[2]) / room;
    q.P.forEach((o, id) => {
      if (id === p) return;
      const al = (o.x - e[0]) * ux + (o.y - e[2]) * uy;
      if (al < 0.5 || al > room - 1.2) return;
      const k = al / room;
      const off = Math.abs((o.y - e[2]) * ux - (o.x - e[0]) * uy);
      // the line of sight may go clean over his head
      const over = e[1] + (to.z - e[1]) * k - 6.4;
      if (over > 1.2) return;
      // the nearer the lens he is, the more of the picture he takes
      const wide = 1.5 + 1.6 * (1 - k);
      const hit = cl((wide + 1.1 - off) / 1.8, 0, 1) * cl(1 - over / 1.2, 0, 1) * (al < 9 ? 1.7 : 1);
      // (the keeper belongs in it; just not all over the man who's shooting)
      sum += hit * w * (o.gk ? (cam === 'lens' || cam === 'net' ? 0.9 : 0.3) : 1);
    });
  }
  return sum;
}

/** The camera with the best look at it, from either side. Each comes with a handicap: how much worse a look it's worth
 *  having anyway. */
export function bestCam(cams: [Cam, number][], f: Look[], rel: number, at: number, p: number, d: number, tall: boolean): { cam: Cam; sd: number; st: number } {
  const own = f[rel].P[p].y > 0 ? 1 : -1;
  let best = { cam: cams[0][0], sd: own, st: 0 };
  let low = Infinity;
  for (const [cam, edge] of cams)
    for (const sd of [own, -own])
      for (let st = 0; st < seats(cam); st++) {
        const v = mess(cam, f, rel, at, p, d, sd, tall, st) + edge + (sd === own ? 0 : 0.35) + st * 0.12;
        if (v < low) {
          low = v;
          best = { cam, sd, st };
        }
      }
  return best;
}

/** How quickly each catches up with what it's following. */
const LAG: Record<Cam, number> = { wing: 0.5, chase: 0.3, net: 0.28, line: 0.3, lens: 0.2, ball: 0.12, fence: 0.24, mask: 0.16 };

/** A camera operator: give them the play each frame and they give you the shot. */
export class Cine {
  private v: View | null = null;
  private eV: V3 = [0, 0, 0];
  private cV: V3 = [0, 0, 0];
  private aV: V3 = [0, 0, 0];

  /** Forget where we were: the next shot starts where it wants to be. */
  cut() {
    this.v = null;
  }

  /** `m` can carry how fast he's going (as the picture shows it): the camera leads him, so he doesn't outrun it. */
  go(cam: Cam, b: Pt & { z: number }, m: Pt & { vx?: number; vy?: number }, d: number, sd: number, tall: boolean, t: number, dt: number, st = 0): View {
    const L = LAG[cam] * 0.85;
    const w = want(cam, b, { x: m.x + (m.vx || 0) * L, y: m.y + (m.vy || 0) * L, low: m.low, face: m.face }, d, sd, tall, t, st);
    const o = this.v;
    if (!o) {
      this.eV = [0, 0, 0];
      this.cV = [0, 0, 0];
      this.aV = [0, 0, 0];
      return (this.v = w);
    }
    const lag = LAG[cam];
    return (this.v = {
      e: damp(o.e, w.e, this.eV, lag, dt),
      c: damp(o.c, w.c, this.cV, lag * 0.8, dt),
      at: damp(o.at, w.at, this.aV, lag, dt),
      f: o.f + (w.f - o.f) * Math.min(1, dt * 5),
      k: w.k,
    });
  }
}
