// BARRAGE seen from in behind the cage: where the lens goes, how to get from a spot in the mouth of the net to a spot on
// the glass and back, and everything out there that isn't somebody. Barrage says what's happening; this says what it
// looks like, and scene3d.ts draws it.
import { Barrage, PLANE, REST, type Shot, flight } from '../barrage';
import { SNOW_BALL } from '../data/gear';
import { DT, GOAL_H, GOAL_X } from '../sim/types';
import type { Fx } from './fx';
import { GLOW, Geo, LIT, RGBA, UNLIT, V3, rgba } from './gl3';
import { Motes, glow } from './motes3';
import { bomb } from './partyfx';

const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Seen from out front: where on the glass the top of a bottle and the foot of the net go, and how far off the middle it all is. */
export interface Room {
  top: number;
  foot: number;
  x: number;
}
/** How high the tops of them are. */
const TOPS = GOAL_H + 1.3;

/** Where the lens is, how wide, and the sums both ways. Everything that has to agree about where the net is asks this. */
export class NetView {
  e: V3 = [0, 0, 0];
  c: V3 = [0, 0, 0];
  lens = 0.66;
  /** Which way it's looking: up the floor from in behind him, or back down it at him. */
  readonly way: 1 | -1;
  private f = 1;
  private s = 0;
  private k = 1;
  constructor(
    readonly W: number,
    readonly H: number,
    /** Feet to one side, and leaning in. */
    readonly sway = 0,
    push = 0,
    readonly room: Room | null = null,
  ) {
    this.way = room ? -1 : 1;
    if (room) {
      // a long lens from the top of the box, so what's as wide as his stick at one post is as wide as it at the other
      const [x, h] = [-57, 4.6];
      const D = x + GOAL_X;
      const foot = Math.atan2(h, D);
      const top = Math.atan2(h - TOPS, D);
      let th = 0;
      for (let i = 0; i < 8; i++) {
        this.f = (room.foot - room.top) / (Math.tan(foot - th) - Math.tan(top - th));
        th = foot - Math.atan((room.foot - H / 2) / this.f);
      }
      this.f *= 1 + push;
      this.lens = 2 * Math.atan(H / 2 / this.f);
      this.s = Math.sin(th);
      this.k = Math.cos(th);
      this.e = [x, h, sway];
      this.c = [x - 25, h - 25 * Math.tan(th), sway];
      return;
    }
    const asp = W / H;
    // the posts want about a third of the width; anything squarer than a phone gets a wider lens to keep the shooters in it
    const lens = Math.max(0.66, 2 * Math.atan(0.6 / asp));
    const f0 = H / 2 / Math.tan(lens / 2);
    const [x, h] = [-99.4, 7.2];
    // the foot of the net sits just inside the bottom of the picture (a good bit off it on a tablet)
    const yb = H * (0.9 + 0.065 * cl((asp - 1.4) / 0.4));
    const th = Math.atan2(h, -GOAL_X - x) - Math.atan((yb - H / 2) / f0);
    this.f = f0 * (1 + push);
    this.lens = 2 * Math.atan(H / 2 / this.f);
    this.s = Math.sin(th);
    this.k = Math.cos(th);
    this.e = [x, h, sway];
    this.c = [x + 25, h - 25 * Math.tan(th), sway];
  }
  /** A place out there to where it is on the glass, and how many of the glass's dots make a foot there. */
  toGlass(y: number, z: number, x = PLANE): [number, number, number] {
    const dx = (x - this.e[0]) * this.way;
    const dz = z - this.e[1];
    const d = Math.max(0.5, dx * this.k - dz * this.s);
    const u = dx * this.s + dz * this.k;
    return [this.W / 2 + (this.room?.x || 0) + (this.f * (y - this.sway) * this.way) / d, this.H / 2 - (this.f * u) / d, this.f / d];
  }
  /** A place on the glass to where that is in the mouth of the net. */
  toMouth(px: number, py: number): [number, number] {
    const dx = (PLANE - this.e[0]) * this.way;
    const a = (this.H / 2 - py) / this.f;
    const dz = (dx * (a * this.k - this.s)) / (this.k + a * this.s);
    const d = dx * this.k - dz * this.s;
    return [this.sway + ((px - this.W / 2 - (this.room?.x || 0)) * d * this.way) / this.f, this.e[1] + dz];
  }
}

/** One in the air, or that's been dealt with and is still going. */
export interface Flyer {
  at: V3;
  gold?: boolean;
  hot?: boolean;
  /** Where it's just been, newest first. */
  tail: V3[];
}
interface Bottle {
  /** How far up on the bar it is: comes down onto it, 0 gone. */
  on: number;
  /** Seconds since it landed, and since it was last rattled. */
  land: number;
  wob: number;
}
interface Tumble {
  p: V3;
  v: V3;
  /** Turned over, and round. */
  a: number;
  b: number;
  va: number;
  vb: number;
  t: number;
}

/** Along the bar, left to right: three of them in the middle, or six from post to post. */
const BAR = [-1.1, 0, 1.1];
const BAR6 = [-2.75, -1.65, -0.55, 0.55, 1.65, 2.75];
const BAR_TOP = GOAL_H + 0.1;
/** How tall one of them stands. */
export const TALL = 1.12;

export class NetFront {
  view: NetView;
  /** Who's got one in his stick (theirs, by number). */
  readonly armed: boolean[] = [];
  /** The goalie's stick: where the head of it is, across and up; and what's in it: 0 nothing, 1 a ball, 2 a gold one. */
  y = REST[0];
  z = REST[1];
  body = 0;
  held = 0;
  readonly fly: Flyer[] = [];
  readonly bottles: Bottle[] = [];
  readonly gone: Tumble[] = [];
  /** Where each man's ball was the instant he let it go, so it leaves from his stick and not from somewhere near it. */
  private off = new Map<number, V3>();
  private was: [number, number, number] = [REST[0], REST[1], 0];
  private lean = 0;
  private push = 0;
  /** Shifting about while he's nothing to do: how much, and how long for. */
  private fidget = 0;
  private T = 0;
  /** Where along the bar each of them stands. */
  readonly bar: readonly number[];
  /** Where it's going when you're looking at it from out front, and where it's got to. */
  private room: Room | null;

  constructor(
    readonly R: Barrage,
    private fx: Fx,
    /** You're the one that's shooting. */
    public face: Room | null = null,
  ) {
    this.room = face && { ...face };
    this.view = new NetView(844, 390, 0, 0, this.room);
    const n = R.up.length;
    this.bar = n > 3 ? BAR6.map((y) => y * this.view.way) : BAR;
    for (let i = 0; i < n; i++) this.bottles.push({ on: R.up[i] ? 1 : 0, land: 9, wob: 9 });
  }

  /** Remember where he was before the next tick moves him. */
  mark() {
    this.was = [this.R.y, this.R.z, this.R.body];
  }

  /** One of them's gone: over the back of the net and past your ear. */
  knock(i: number) {
    const b = this.bottles[i];
    if (!b || !b.on) return;
    b.on = 0;
    const r = Math.random;
    const sd = Math.sign(this.bar[i]) || (r() < 0.5 ? -1 : 1);
    this.gone.push({ p: [-GOAL_X, BAR_TOP + 0.5, this.bar[i]], v: [this.face ? -6 - r() * 4 : -15 - r() * 3, (this.face ? 13 : 10) + r() * 2, sd * (1.6 + r())], a: 0, b: 0, va: (15 + r() * 7) * this.view.way, vb: (r() - 0.5) * 16, t: 0 });
    for (const q of this.bottles) q.wob = Math.min(q.wob, r() * 0.06);
  }
  /** Straight there, wherever it is you're looking from. */
  now() {
    if (this.face) this.room = { ...this.face };
  }
  /** And one of them's back. */
  stand(i: number) {
    const b = this.bottles[i];
    if (!b) return;
    b.on = 1;
    b.land = 0;
  }
  /** Something hit the frame. */
  rattle() {
    for (const q of this.bottles) q.wob = Math.min(q.wob, Math.random() * 0.05);
  }

  /** Everything where it is `u` of the way from the last tick to this one. `pocket`: where the head of a man's stick is. */
  sync(W: number, H: number, dt: number, u: number, pocket: (id: number) => V3 | undefined) {
    const { R } = this;
    const t = R.t - (1 - u) * DT;
    const [y0, z0, b0] = this.was;
    this.y = y0 + (R.y - y0) * u;
    this.z = z0 + (R.z - z0) * u;
    this.body = b0 + (R.body - b0) * u;
    // (he can't keep still, but it's not him going anywhere)
    this.T += dt;
    this.fidget += ((R.idle ? 1 : 0) - this.fidget) * (1 - Math.exp(-dt * (R.idle ? 2.2 : 12)));
    if (this.fidget > 0.002) {
      const [a, f] = [this.T, this.fidget];
      this.y += (Math.sin(a * 1.15) * 0.34 + Math.sin(a * 2.7) * 0.1) * f;
      this.z += (Math.sin(a * 2.3) * 0.13 - 0.12) * f;
      this.body += Math.sin(a * 1.15 - 0.3) * 0.2 * f;
    }
    this.held = R.held > 0 ? (R.heldGold ? 2 : 1) : 0;
    // the picture goes with him a touch, and leans in as they come thick and fast
    this.lean += (this.body * 0.22 - this.lean) * (1 - Math.exp(-dt * 7));
    const hot = R.over || this.face ? 0 : (R.mult - 1) * 0.008;
    this.push += (hot + this.fx.zoomKick * 0.045 - this.push) * (1 - Math.exp(-dt * 9));
    const [to, at] = [this.face, this.room];
    if (to && at) {
      const e = 1 - Math.exp(-dt * 7);
      at.top += (to.top - at.top) * e;
      at.foot += (to.foot - at.foot) * e;
      at.x += (to.x - at.x) * e;
    }
    this.view = new NetView(W, H, at ? 0 : this.lean, this.push, at && { ...at });
    for (const m of R.men) this.armed[m.id] = m.ball;

    this.fly.length = 0;
    for (const q of R.shots) {
      if (q.got) continue;
      if (q.from) {
        let o = this.off.get(q.id);
        if (!o) {
          const p = pocket(q.by);
          const near = p && Math.hypot(p[0] - q.from[0], p[2] - q.from[1]) < 6;
          o = near ? [p![0] - q.from[0], p![1] - q.from[2], p![2] - q.from[1]] : [0, 0, 0];
          this.off.set(q.id, o);
        }
        const at = (e: number): V3 => {
          const [x, y, z] = flight(q, e);
          const k = (1 - cl((e - q.rel) / Math.max(0.05, q.at - q.rel) / 0.7)) ** 2;
          return [x + o![0] * k, z + o![1] * k, y + o![2] * k];
        };
        const tail: V3[] = [];
        const gap = Math.min(0.02, (q.at - q.rel) / 14);
        for (let i = 1; i < 9 && t - i * gap > q.rel; i++) tail.push(at(t - i * gap));
        this.fly.push({ at: at(Math.max(q.rel, t)), gold: q.gold, hot: q.hot, tail });
      } else if (q.via !== undefined && t >= q.pass!) this.fly.push(this.over(q, t, pocket));
    }
    for (const b of R.loose) {
      const e = (1 - u) * DT;
      const at: V3 = [b.x - b.vx * e, Math.max(0.3, b.z - b.vz * e), b.y - b.vy * e];
      const fast = Math.hypot(b.vx, b.vy) > 30;
      this.fly.push({ at, gold: b.gold, hot: b.hot, tail: fast ? [1, 2, 3, 4].map((i): V3 => [at[0] - b.vx * 0.012 * i, at[1] - b.vz * 0.012 * i, at[2] - b.vy * 0.012 * i]) : [] });
    }
    if (this.off.size > 24) for (const k of [...this.off.keys()].slice(0, 12)) this.off.delete(k);

    for (const b of this.bottles) {
      b.land += dt;
      b.wob += dt;
    }
    for (const g of this.gone) {
      g.t += dt;
      g.v[1] -= 32 * dt;
      for (let i = 0; i < 3; i++) g.p[i] += g.v[i] * dt;
      g.a += g.va * dt;
      g.b += g.vb * dt;
      // it's not had its top on very tight
      if (g.t < 0.7)
        for (let i = 0; i < 3; i++)
          this.fx.add({ x: g.p[0], y: g.p[2], z: g.p[1] + 0.3, vx: g.v[0] * 0.7 + (Math.random() - 0.5) * 12, vy: g.v[2] * 0.7 + (Math.random() - 0.5) * 12, vz: g.v[1] * 0.6 + Math.random() * 7, life: 0.35 + Math.random() * 0.3, size: 0.1 + Math.random() * 0.1, color: '#cfeaff', kind: 9, grav: 32 });
    }
    while (this.gone.length && this.gone[0].t > 1.1) this.gone.shift();
  }

  /** Across from one of them to another. */
  private over(q: Shot, t: number, pocket: (id: number) => V3 | undefined): Flyer {
    const u = cl((t - q.pass!) / Math.max(0.05, q.rel - q.pass!));
    const m = (id: number): V3 => {
      const e = this.R.men[id - 6];
      return pocket(id) ?? [e.x, 5, e.y];
    };
    let a = this.off.get(-q.id);
    if (!a) this.off.set(-q.id, (a = [...m(q.via!)] as V3));
    const b = m(q.by);
    const at = (e: number): V3 => {
      const k = cl(e);
      return [a![0] + (b[0] - a![0]) * k, a![1] + (b[1] - a![1]) * k + 7 * k * (1 - k), a![2] + (b[2] - a![2]) * k];
    };
    const tail: V3[] = [];
    for (let i = 1; i < 6 && u - i * 0.045 > 0; i++) tail.push(at(u - i * 0.045));
    return { at: at(u), gold: q.gold, tail };
  }

  /** The balls, into whatever's being drawn. `plain` is what colour an ordinary one is on this floor. */
  balls(g: Geo, t: number, plain: string) {
    for (const q of this.fly) {
      const d = Math.hypot(q.at[0] - this.view.e[0], q.at[2] - this.view.e[2]);
      const r = cl(0.22 + d * 0.0052, 0.27, 0.52);
      if (q.hot) {
        const top = bomb(g, q.at, r * 1.25, t, 0.12, d < 26 ? 2 : 1);
        if (Math.random() < 0.8) this.fx.add({ x: top[0], y: top[2], z: top[1], vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 9, vz: 2 + Math.random() * 7, life: 0.16 + Math.random() * 0.2, size: 0.13, color: Math.random() < 0.5 ? '#ffe27a' : '#ff9a2a', kind: 1, grav: 28 });
      } else g.ball(q.at, r, rgba(q.gold ? '#ffd23f' : plain), 14, 9, q.gold || plain === SNOW_BALL || d >= 40 ? UNLIT : LIT);
    }
  }

  /** One of the bottles as a frame: where its foot is, and which way its three edges run. */
  *stood(): Generator<[V3, V3, V3, V3]> {
    for (let i = 0; i < this.bottles.length; i++) {
      const b = this.bottles[i];
      if (!b.on) continue;
      // drops onto the bar, squashes, and rocks itself still
      const e = b.land;
      const up = e < 0.16 ? (1 - e / 0.16) ** 2 * 2.4 : 0;
      const sq = e < 0.16 ? 1.12 : 1 - 0.3 * Math.exp(-(e - 0.16) * 11) * Math.cos((e - 0.16) * 34);
      const w = Math.min(b.wob, Math.max(0, e - 0.16));
      const a = 0.26 * Math.exp(-w * 4.4) * Math.sin(w * 27 + i);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = TALL;
      const f = k / Math.sqrt(sq);
      yield [[-GOAL_X, BAR_TOP + up, this.bar[i]], [f, 0, 0], [0, k * sq * c, k * sq * s], [0, -f * s, f * c]];
    }
    for (const q of this.gone) {
      const [ca, sa] = [Math.cos(q.a), Math.sin(q.a)];
      const [cb, sb] = [Math.cos(q.b), Math.sin(q.b)];
      const k = TALL;
      // end over end toward you, and rolling as it comes
      const X: V3 = [ca * k, sa * k, 0];
      const Y: V3 = [-sa * cb * k, ca * cb * k, sb * k];
      const Z: V3 = [sa * sb * k, -ca * sb * k, cb * k];
      yield [[q.p[0] - Y[0] * 0.5, q.p[1] - Y[1] * 0.5, q.p[2] - Y[2] * 0.5], X, Y, Z];
    }
  }

  /** What they leave behind them in the air. */
  trails(M: Motes, t: number, c1: string) {
    const far = (p: V3) => Math.hypot(p[0] - this.view.e[0], p[1] - this.view.e[1], p[2] - this.view.e[2]);
    for (const q of this.fly) {
      const c: V3 = q.hot ? [3.2, 0.6, 0.06] : q.gold ? [3, 1.9, 0.3] : glow(c1, 2.4);
      const d = far(q.at);
      const w = cl(d * 0.024, 0.32, 1);
      if (q.tail.length) M.glow(q.at, w * (q.hot ? 3.4 : 2.4), q.hot ? [2.4, 0.6, 0.1] : q.gold ? [2, 1.4, 0.3] : [1.1, 1.15, 1.3], q.hot ? 0.75 : 0.5);
      const n = q.tail.length;
      let a = q.at;
      for (let i = 0; i < n; i++) {
        const b = q.tail[i];
        const [u0, u1] = [1 - (i + 1) / n, 1 - i / n];
        M.tail(b, a, w * (0.25 + 0.6 * u0), w * (0.25 + 0.6 * u1), u0, u1, c, c, 5, q.hot ? 0.95 : 0.8);
        if (q.hot && i % 2 === 0) M.fire(b, w * (0.8 + (1 - u0) * 0.9), 0.2 + (1 - u0) * 0.6, 0.95, (i * 0.21 + t) % 1, 0.8);
        a = b;
      }
    }
  }
}

/** Plain bottles, for when there's no model to stand up there. */
export function plainBottle(g: Geo, o: V3, X: V3, Y: V3, c1: RGBA) {
  const at = (k: number): V3 => [o[0] + Y[0] * k, o[1] + Y[1] * k, o[2] + Y[2] * k];
  const r = 0.166 * Math.hypot(...X);
  g.tube(at(0), at(0.7), null, r, r, r, r, rgba('#eef2f5'), 10, true, LIT);
  g.tube(at(0.7), at(0.84), null, r * 0.85, r * 0.85, r * 0.6, r * 0.6, c1, 10, true, LIT);
  g.tube(at(0.84), at(1), null, r * 0.34, r * 0.34, r * 0.34, r * 0.34, c1, 8, true, GLOW);
}
