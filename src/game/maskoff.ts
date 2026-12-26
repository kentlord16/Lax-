// MASK OFF: put enough past a goalie before his lot answer and the last one takes his mask with it. How many it's been, what
// they've done to it so far, and where it goes when it goes.
import type { V3 } from './gl3';

/** How many in a row it takes. */
export const STRAIGHT = 4;

/** How it left: where from, how fast, which way he was facing and which hand of his it went off to (1: his left). Everything
 *  after that follows from it, so a replay can ask for any moment of it. */
export interface Flight {
  p: V3;
  v: V3;
  face: number;
  sd: 1 | -1;
}
/** Where it's put till the end of the night: `at` stands for "a while ago". */
export const PARKED = 90;

const G = 32;
/** Its middle off the floor when it's sat there. */
const REST = 0.78;
/** Bounces it's got in it, and what each one leaves it with. */
const HOPS = 4;
const UP = 0.46;
const ON = 0.62;

export interface Loose {
  p: V3;
  /** Which way it faces, how far it's tipped back (all the way over and over, to start with) and how far it's fallen to a side. */
  face: number;
  tip: number;
  roll: number;
}

/** When it lands, each time, and how hard. */
export function thumps(f: Flight): [number, number][] {
  const out: [number, number][] = [];
  let z = f.p[2];
  let vz = f.v[2];
  let t = 0;
  for (let i = 0; i < HOPS; i++) {
    const d = (vz + Math.sqrt(vz * vz + 2 * G * Math.max(0, z - REST))) / G;
    t += d;
    const hit = G * d - vz;
    out.push([t, hit]);
    z = REST;
    vz = hit * UP;
  }
  return out;
}

export function looseAt(f: Flight, t: number): Loose {
  const T = thumps(f);
  const end = T[HOPS - 1][0];
  let [x, y, z] = f.p;
  let [vx, vy, vz] = f.v;
  let left = Math.min(t, end);
  let was = 0;
  for (const [at, hit] of T) {
    const d = Math.min(left, at - was);
    x += vx * d;
    y += vy * d;
    z = Math.max(REST, z + vz * d - (G * d * d) / 2);
    left -= at - was;
    was = at;
    if (left <= 0) break;
    vx *= ON;
    vy *= ON;
    vz = hit * UP;
    z = REST;
  }
  // over and over, slower each time it touches down, and it ends up on its chin looking back at him
  const k = Math.min(1, t / end);
  const e = 1 - Math.pow(1 - k, 1.7);
  return { p: [x, y, z], face: f.face + f.sd * 2.5 * e, tip: -Math.PI * 2 * 3 * e - 0.34 * e, roll: f.sd * (0.42 * e + 0.5 * Math.sin(k * 9) * (1 - k)) };
}

/** Which way he's looking, near enough: never so far round that a lens in front of him would be in his net. */
export function front(face: number, d: number): number {
  const out = d > 0 ? Math.PI : 0;
  const q = Math.atan2(Math.sin(face - out), Math.cos(face - out));
  return out + Math.max(-1, Math.min(1, q));
}
/** Off it comes: up, out in front of him and off to a side. `g` is him, `d` which end he's at (1 or -1), `by` which side of
 *  the floor the man who did it is. */
export function launch(g: { x: number; y: number; face: number }, d: number, by: number, z = 6.7): Flight {
  const sd = by > g.y ? -1 : 1;
  const a = front(g.face, d);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  // (whichever of his hands that turns out to be)
  const w = c * sd > 0 ? 1 : -1;
  return { p: [g.x + c * 0.5, g.y + s * 0.5, z], v: [c * 4.4 - s * 3.4 * w, s * 4.4 + c * 3.4 * w, 16.5], face: g.face, sd: w };
}

/** Where he's looking `t` after it went, when he'd have been facing `was`: out at whoever did it, not at the ball in his net. */
export function facing(f: Flight, d: number, t: number, was: number): number {
  const k = Math.max(0, Math.min(1, t / 0.16)) * Math.max(0, Math.min(1, (3.5 - t) / 0.5));
  const to = front(f.face, d);
  return was + Math.atan2(Math.sin(to - was), Math.cos(to - was)) * k * k * (3 - 2 * k);
}

/** What a goal did: nothing much, cracked it, took it off him, or gave him the time to tape it up. */
export type Dent = '' | 'crack' | 'off' | 'tape';

/** This game's count, and what he's looking like. */
export class MaskOff {
  /** Past him without an answer, and the most it's been tonight. */
  run = 0;
  best = 0;
  /** Cracks in it, and how many of those have got tape over them. */
  cracks = 0;
  tape = 0;
  fly: Flight | null = null;
  /** The sim's clock when it went, and whether somebody's picked it up and put it on his net. */
  at = 0;
  put = false;
  /** Bounces heard so far. */
  heard = 0;

  constructor(
    /** Which mask it is, whether you've already got one, and what it'd take before he gave it up ('' if you're there). */
    readonly i: number,
    readonly own: boolean,
    readonly need = '',
  ) {}

  /** Is it there to be won? */
  get live() {
    return !this.own && !this.need;
  }

  /** `t` scored. */
  goal(t: number): Dent {
    if (this.fly) return '';
    if (t) {
      const was = this.run;
      this.run = 0;
      this.tape = this.cracks;
      return was > 1 ? 'tape' : '';
    }
    this.best = Math.max(this.best, ++this.run);
    if (this.run < 2) return '';
    this.cracks++;
    return this.run < STRAIGHT ? 'crack' : 'off';
  }
}
