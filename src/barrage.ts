// BARRAGE: you're in net. One shot after another and one thumb to stop them with, three bottles on top of the cage, and
// every one that gets by you knocks a bottle off. It gets later as it goes on, and they get better at it. The same number
// always brings the same shots, so today's are the same for everybody and a friend can have a go at yours.
// Pure: it says who shoots, where and when, moves the goalie and his stick, and keeps the score. Match runs it,
// game/barragehud.ts and ui/barrage.ts draw it.
import { capOf, mulberry } from './data/teams';
import { DAWN, daySeed } from './run';
import { LEAP_T } from './sim/air';
import { createState } from './sim/sim';
import { BM, DT, GOAL_H, GOAL_HALF, PH, PS, type S, type TeamDef } from './sim/types';

/** The goalie, and how far up the floor from him his stick meets one. */
export const ME = 5;
export const PLANE = -86.4;
/** His stick when nobody's asking for it to be anywhere: across, and up. */
export const REST: [number, number] = [0, 2.3];
export const BOTTLES = 3;
/** Saves on the trot for ×1, ×2, ×3, ×4, ×5. */
export const STEPS = [0, 4, 9, 16, 25];
/** On the button: it stays in his stick. Near enough: it comes back off him. */
export const CATCH_R = 0.85;
export const BLOCK_R = 1.65;
/** Not this near a hot one. */
export const HOT_R = 1.25;
/** Feet a second his stick goes, and how much of the way there the rest of him follows. */
const SPEED = 34;
const FOLLOW = 0.5;
/** Fingertips: this long after it should have been past him. */
const LATE = 0.034;
/** Wasn't anywhere near it this long before it got there. */
const ROBBED = 0.15;

export const MEDALS = [
  { id: 'bronze', name: 'BRONZE', at: 2500, pay: 60, c: '#d08a4e' },
  { id: 'silver', name: 'SILVER', at: 10000, pay: 120, c: '#cfd6e2' },
  { id: 'gold', name: 'GOLD', at: 30000, pay: 250, c: '#ffd23f' },
  { id: 'concrete', name: 'CONCRETE', at: 70000, pay: 600, c: '#7ef0ff' },
] as const;
export const medalsFor = (sc: number) => MEDALS.filter((m) => sc >= m.at).length;
/** What a go pays by the medal it was good for (none first), and what each one's worth on top once a day in today's. */
export const GO_PAY = [5, 10, 20, 35, 60];
export const DAY_PAY = [15, 25, 40, 80];
/** Beat what a friend put up. */
export const DARE_PAY = 75;
/** What the man in net gets out of it, all told: he's been working. */
export const practice = (saves: number, m: number) => Math.min(45, Math.round(saves * 0.5 + m * 6));

export interface BarrageSave {
  best: number;
  /** The best medal there's been: each pays once. */
  med: number;
  n: number;
  /** The most on the trot, and the furthest into the night. */
  row: number;
  wave: number;
  /** What he's had explained. */
  known: string[];
  /** Today's: which day, the best of it, and the medals it's paid. */
  day?: string;
  dbest?: number;
  dmed?: number;
}
export const noBarrage = (): BarrageSave => ({ best: 0, med: 0, n: 0, row: 0, wave: 0, known: [] });

/** Somebody's go: who, their set and what they put up. */
export interface BarrageDare {
  id: string;
  n: string;
  s: number;
  p: number;
}

/** A go onto the books: what it pays, and what it was the first or the best of. */
export function bankBarrage(q: BarrageSave, r: { score: number; best: number; n: number; known: Iterable<string>; paid?: { m: number } | null }, day = '') {
  const lines: [string, number][] = [];
  const m = medalsFor(r.score);
  const was = q.best;
  const waveWas = q.wave;
  // (a go that had a bottle put back at the end of it has been paid for once already)
  const pay0 = GO_PAY[m] - (r.paid ? GO_PAY[r.paid.m] : 0);
  if (pay0) lines.push([m ? MEDALS[m - 1].name : 'GAVE IT A SHOT', pay0]);
  const first = Math.max(0, m - q.med);
  if (first) lines.push([`FIRST ${MEDALS[m - 1].name}`, MEDALS.slice(q.med, m).reduce((n, x) => n + x.pay, 0)]);
  q.med = Math.max(q.med, m);
  if (!r.paid) q.n++;
  q.best = Math.max(was, r.score);
  q.row = Math.max(q.row, r.best);
  q.wave = Math.max(q.wave, r.n);
  q.known = [...new Set([...q.known, ...r.known])];
  let dwas = 0;
  if (day) {
    if (q.day !== day) {
      q.day = day;
      q.dbest = q.dmed = 0;
    }
    dwas = q.dbest || 0;
    const from = q.dmed || 0;
    let pay = 0;
    for (let i = from; i < m; i++) pay += DAY_PAY[i];
    if (pay) lines.push([`TODAY’S ${MEDALS[m - 1].name}`, pay]);
    q.dmed = Math.max(from, m);
    q.dbest = Math.max(dwas, r.score);
  }
  return { lines, medal: m, first, was, waveWas, dwas };
}

/** Today's own number: the same shots for everybody, all day. */
export const todaysBarrage = (day: string) => daySeed('barrage ' + day) || 1;

// ------------------------------------------------------------ what they throw at you

export type Kind = 'set' | 'cross' | 'hop' | 'fake' | 'dive' | 'lob' | 'spin' | 'close' | 'reb';
type Item = Kind | 'pair' | 'hot' | 'hotpair';

export interface Shot {
  id: number;
  /** Which of somebody's six it is (SIX DOWN). */
  i?: number;
  k: Kind;
  /** Who lets it go. */
  by: number;
  /** On the run's own clock: when its ring comes up, when it's let go, and when it's here. */
  tell: number;
  rel: number;
  at: number;
  /** Where it crosses. */
  y: number;
  z: number;
  /** Where it left from, once it has. */
  from: [number, number, number] | null;
  /** What he shows you first, and when he stops pretending. */
  lie?: [number, number];
  lieT?: number;
  /** Bends: where it looked to be going. */
  bend?: [number, number];
  /** Who it comes across from, and when. */
  via?: number;
  pass?: number;
  gold?: boolean;
  /** Lit: leave it alone. */
  hot?: boolean;
  /** Their captain, and the last of the lot: counts double. */
  last?: boolean;
  /** One of two at once: which. */
  two?: 1 | 2;
  /** Comes back out to somebody if it's only blocked. */
  spill?: boolean;
  /** What came of it. */
  got?: Got;
}
export type Got = 'catch' | 'block' | 'body' | 'tips' | 'goal' | 'left' | 'boom';

/** What just happened, for whoever's drawing it. */
export type Note =
  | { k: 'wave'; n: number; name: string; tip: string; hr: number }
  | { k: 'ring' | 'pass' | 'wind' | 'shoot' | 'lie' | 'leap'; q: Shot }
  | { k: 'save'; q: Shot; how: Got; v: number; tags: [string, number][]; mult: number; robbed: boolean }
  | { k: 'goal' | 'boom'; q: Shot; left: number; lost: number; which: number }
  | { k: 'up'; mult: number }
  | { k: 'bottle'; which: number }
  | { k: 'clean'; v: number; n: number }
  | { k: 'over' };

export interface Wave {
  id: string;
  name: string;
  tip: [string, string];
  l: Item[];
}

export const WAVES: Wave[] = [
  { id: 'warm', name: 'WARM-UPS', tip: ['Drag anywhere. Be on the ring when it closes', 'WASD or the mouse. Be on the ring when it closes'], l: ['set', 'set', 'set', 'set', 'set', 'close'] },
  { id: 'cross', name: 'ONE-TIMERS', tip: ['Watch the pass. It’s gone the second it gets there', ''], l: ['cross', 'set', 'cross', 'cross', 'set', 'cross', 'close'] },
  { id: 'hop', name: 'KEEP IT LOW', tip: ['Off the floor and up. Get down to them', ''], l: ['hop', 'hop', 'set', 'hop', 'cross', 'hop', 'lob', 'close'] },
  { id: 'fake', name: 'DON’T BITE', tip: ['The first ring’s a lie. Go with the second', ''], l: ['fake', 'set', 'fake', 'cross', 'fake', 'hop', 'fake', 'close'] },
  { id: 'pair', name: 'TWO AT ONCE', tip: ['Number one first. Then get across', ''], l: ['pair', 'set', 'pair', 'hop', 'pair', 'cross', 'close'] },
  { id: 'dive', name: 'OFF THEIR FEET', tip: ['By the time they let go they’re on top of you', ''], l: ['dive', 'cross', 'dive', 'pair', 'dive', 'fake', 'dive', 'close'] },
  { id: 'hot', name: 'HOT ONES', tip: ['Red’s lit. Hands off, let it go in', ''], l: ['hot', 'set', 'hot', 'cross', 'hotpair', 'hop', 'hotpair', 'dive', 'close'] },
  { id: 'spin', name: 'DIRTY SPIN', tip: ['It bends on the way. Stay with the ring', ''], l: ['spin', 'spin', 'fake', 'spin', 'pair', 'hot', 'spin', 'spin', 'close'] },
  { id: 'all', name: 'THE BARRAGE', tip: ['Everything they’ve got, all at once', ''], l: ['set', 'cross', 'hop', 'set', 'pair', 'dive', 'cross', 'hotpair', 'spin', 'set', 'pair', 'fake', 'cross', 'close'] },
];
/** Past the last of them, till you drop. */
const LATER = ['STILL HERE?', 'NOW THEY’RE MAD', 'NO MERCY', 'BRICK WALL', 'UNREAL'];
const BAG: [Item, number][] = [['set', 3], ['cross', 3], ['hop', 2], ['fake', 2], ['pair', 2.4], ['dive', 1.6], ['hot', 0.7], ['hotpair', 1], ['spin', 1.8], ['lob', 0.6]];

/** How long he's got to see it coming, and how soon the next one is behind it. */
const TELL = [1.12, 0.94, 0.84, 0.8, 0.74, 0.69, 0.68, 0.66, 0.56];
const GAP = [1.2, 1.04, 0.94, 0.98, 0.92, 0.88, 0.88, 0.86, 0.64];
export const tellAt = (n: number) => (n <= TELL.length ? TELL[n - 1] : Math.max(0.36, 0.55 - (n - TELL.length) * 0.018));
export const gapAt = (n: number) => (n <= GAP.length ? GAP[n - 1] : Math.max(0.46, 0.64 - (n - GAP.length) * 0.018));
/** What time of night it is by then. */
export const hourAt = (n: number) => Math.min(DAWN, n - 1);

/** Where they aim: across, up, how often, and whether it's a kind one. */
const SPOTS: [number, number, number, boolean][] = [
  [-2.45, 4.05, 3, false],
  [2.45, 4.05, 3, false],
  [-2.55, 2.45, 2, true],
  [2.55, 2.45, 2, true],
  [-2.45, 0.85, 3, false],
  [2.45, 0.85, 3, false],
  [0, 4.2, 1, true],
  [0.1, 0.6, 1, true],
  [0.7, 2.9, 0.7, true],
];
/** Where they stand: two up top, one either side, and one parked by the crease. */
export const STAND: Record<number, [number, number]> = { 6: [-50, 10.5], 7: [-51.5, -11.5], 8: [-62, 21], 9: [-63, -21], 10: [-75, 13.5] };
/** Your own lot, well out of it. */
const MATES: [number, number][] = [[-19, -38], [-27, 38.5], [-13, 36], [-33, -38], [-6, 3]];
const SHOOTERS = [6, 7, 8, 9, 10];

const PI = Math.PI;
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** The shots in one wave, on a clock of its own that starts at 0. `cap`: which of them is their captain. */
export function waveOf(n: number, seed: number, cap = 6): Shot[] {
  const r = mulberry(((seed >>> 0) ^ Math.imul(n, 0x9e3779b1)) >>> 0);
  const pick = <T>(l: [T, number][]): T => {
    let k = r() * l.reduce((s, q) => s + q[1], 0);
    for (const [v, w] of l) if ((k -= w) <= 0) return v;
    return l[0][0];
  };
  const tell = tellAt(n);
  const gap = gapAt(n);
  let l: Item[];
  if (n <= WAVES.length) l = WAVES[n - 1].l;
  else {
    l = Array.from({ length: Math.min(18, 12 + Math.floor((n - WAVES.length) / 2)) }, () => pick(BAG));
    l.push('close');
  }
  const out: Shot[] = [];
  let lastBy = -1;
  // when each of them's got his feet back under him
  const busy: Record<number, number> = {};
  let was: [number, number] = [...REST];
  const spot = (side = 0, high = 0, apart = false): [number, number] => {
    const near = n < 3;
    const l = SPOTS.filter((q) => (!side || Math.sign(q[0]) === side || (Math.abs(q[0]) < 1 && !high)) && (!near || q[3] || out.length > 2) && (!high || Math.sign(q[1] - 2.4) === high || q[1] === 2.45));
    for (let i = 0; ; i++) {
      const [y, z] = pick(l.map((q): [[number, number], number] => [[q[0], q[1]], q[2]]));
      const at: [number, number] = [y + (r() - 0.5) * 0.6, cl(z + (r() - 0.5) * 0.6, 0.45, 4.4)];
      if (i > 6 || Math.hypot(at[0] - was[0], at[1] - was[1]) > 2 || (!apart && r() < 0.12)) return (was = at);
    }
  };
  const man = (of: number[], from: number, not = -1) => {
    const free = of.filter((i) => i !== not && !(busy[i] > from));
    const l = free.filter((i) => i !== lastBy);
    return (lastBy = (l.length ? l : free.length ? free : of)[Math.floor(r() * (l.length || free.length || of.length))]);
  };
  // how long it's in the air: from out there, and from on top of him
  const air = (by: number) => (by === 10 ? 0.2 : by > 7 ? 0.34 : 0.44) * (n < 3 ? 1.12 : 1);
  const push = (q: Partial<Shot> & Pick<Shot, 'k' | 'by' | 'at' | 'y' | 'z'>, fly: number, t = tell): Shot => {
    const s: Shot = { id: 0, from: null, rel: q.at - fly, tell: q.at - t, ...q };
    out.push(s);
    busy[q.by] = q.at + (q.k === 'dive' ? 1.7 : 0.35);
    return s;
  };
  let t = tell;
  l.forEach((it, i) => {
    if (i) t += gap * (it === 'close' ? 1.75 : it === 'pair' || it === 'hotpair' ? 1.1 : 1);
    const k: Kind = it === 'pair' || it === 'hotpair' || it === 'hot' ? 'set' : it;
    if (it === 'pair' || it === 'hotpair') {
      // one either side, near enough together
      const sd = r() < 0.5 ? 1 : -1;
      const a = man([6, 7, 8, 9], t - tell);
      const [y, z] = spot(sd);
      const apart = Math.max(0.34, 0.56 - (n - 5) * 0.03);
      const q = push({ k: 'set', by: a, at: t, y, z, two: 1 }, air(a));
      const b = man([6, 7, 8, 9], t - tell, a);
      const [y2, z2] = spot(-sd, 0, true);
      const o = push({ k: r() < 0.3 && it === 'pair' ? 'hop' : 'set', by: b, at: t + (it === 'pair' ? apart : 0.12), y: y2, z: z2, two: 2 }, air(b));
      if (it === 'hotpair') {
        const h = r() < 0.5 ? q : o;
        h.hot = true;
        // (well clear of anywhere he'd be stood anyway)
        const c = h === q ? o : q;
        const up = r() < 0.6;
        const mid = Math.abs(c.y) < 1.5;
        h.y = (mid ? Math.sign(h.y || sd) : -Math.sign(c.y)) * (2.35 + r() * 0.35);
        h.z = (mid ? c.z < 2.4 : up) ? 3.7 + r() * 0.6 : 0.8 + r() * 0.5;
        q.two = o.two = undefined;
      }
      t = o.at;
      return;
    }
    // (their captain has the last one, so he sits out the one before it)
    const kept = l[i + 1] === 'close' ? cap : -1;
    const by = it === 'close' ? cap : man(n < 2 || it === 'dive' || it === 'lob' || it === 'spin' ? [6, 7, 8, 9] : SHOOTERS, t - tell - (it === 'dive' ? 0.5 : 0), kept);
    if (it === 'close') lastBy = cap;
    const [y, z] = it === 'hop' ? spot(0, -1) : it === 'lob' ? spot(0, 1) : spot();
    const q = push({ k, by, at: t, y, z }, it === 'lob' ? 0.95 : it === 'dive' ? 0.17 : it === 'close' ? 0.3 : it === 'spin' ? 0.62 : air(by), it === 'lob' ? Math.max(1.05, tell) : tell);
    if (it === 'hot') {
      q.hot = true;
      q.y = (r() < 0.5 ? 1 : -1) * (2.35 + r() * 0.35);
      q.z = r() < 0.6 ? 3.7 + r() * 0.6 : 0.8 + r() * 0.5;
      was = [...REST];
    }
    if (it === 'cross') {
      // over from somebody on the other side of the floor
      q.pass = q.rel - 0.5;
      const far = SHOOTERS.filter((i) => i !== by && i !== 10 && i !== kept && Math.sign(STAND[i][1]) !== Math.sign(STAND[by][1]));
      const up = far.filter((i) => !(busy[i] > q.pass! - 0.2));
      q.via = (up.length ? up : far)[Math.floor(r() * (up.length || far.length))];
      busy[q.via] = Math.max(busy[q.via] || 0, q.pass + 0.5);
    } else if (it === 'fake' || (it === 'close' && n > 3)) {
      q.lie = [-Math.sign(y || 1) * (1.9 + r() * 0.7), z > 2.4 ? 0.8 + r() * 0.8 : 3.6 + r() * 0.7];
      // (as long as it takes to be sold on it, and then not a lot of time to put it right)
      q.lieT = q.at - Math.max(0.34, tell * 0.78);
      q.tell = q.lieT - Math.max(0.3, tell * 0.5);
      q.rel = Math.max(q.rel, q.lieT + 0.1);
    } else if (it === 'spin') q.bend = [cl(y - Math.sign(y || 1) * (2.6 + r() * 1.4), -2.7, 2.7), cl(z + (r() - 0.5) * 2.4, 0.6, 4.3)];
    if (it === 'close') q.last = true;
    q.spill = n > 2 && !q.hot && !q.last && it !== 'dive' && r() < 0.42;
  });
  // one of them's gold
  if (n > 1) {
    const l = out.filter((q, i) => i > out.length * 0.35 && !q.hot && !q.last && !q.two && q.k !== 'fake');
    const q = l[Math.floor(r() * l.length)];
    if (q) {
      q.gold = true;
      q.spill = false;
    }
  }
  return out;
}

/** Where it's going as far as anybody can tell at `t`: that's where its ring is. */
export function ringAt(q: Shot, t: number): [number, number] {
  if (q.lie && t < q.lieT!) return q.lie;
  if (q.bend) {
    const u = cl((t - q.rel) / Math.max(0.05, q.at - 0.08 - q.rel));
    const e = u * u * (3 - 2 * u);
    return [q.bend[0] + (q.y - q.bend[0]) * e, q.bend[1] + (q.z - q.bend[1]) * e];
  }
  return [q.y, q.z];
}

/** A shot on its way: where it is. */
export function flight(q: Shot, t: number): [number, number, number] {
  const [x0, y0, z0] = q.from!;
  const u = cl((t - q.rel) / (q.at - q.rel));
  const [y, z] = ringAt(q, t);
  const X = x0 + (PLANE - x0) * u;
  const Y = y0 + (y - y0) * u;
  if (q.k === 'hop') {
    const h = 0.74;
    if (u < h) return [X, Y, 0.35 + (z0 - 0.35) * (1 - (u / h) ** 1.2)];
    const k = (u - h) / (1 - h);
    return [X, Y, 0.35 + (z - 0.35) * k * (1.6 - 0.6 * k)];
  }
  return [X, Y, z0 + (z - z0) * u + 4 * (q.k === 'lob' ? 7 : 0.3) * u * (1 - u)];
}

/** It's gone and hit him. */
export const meets = (q: Shot, body: number) => Math.abs(q.y - body) < 1.05 && q.z > 1.5 && q.z < 4.6;

// ------------------------------------------------------------ the run

interface Man {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  st: number;
  stT: number;
  charge: number;
  /** Has one in his stick. */
  ball: boolean;
  run: number;
}

/** One that's been dealt with, one way or the other, and is still bouncing about. */
export interface Loose {
  k: 'in' | 'out' | 'flip';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  len: number;
  gold?: boolean;
  hot?: boolean;
}

/** Seconds of getting set before the first of a wave, and between one lot and the next. */
const LEAD = 1.5;
const REST_T = 2.3;
/** He's wound up this long before it goes. */
const WIND = 0.5;

export class Barrage {
  readonly seed: number;
  t = 0;
  score = 0;
  saves = 0;
  goals = 0;
  robbed = 0;
  /** How many on the trot now, and the most there have been. */
  row = 0;
  best = 0;
  /** Which wave, how many there are in it, and how many of them have been. */
  n = 0;
  total = 0;
  done = 0;
  /** Bottles still up, left to right. */
  up = [true, true, true];
  over = false;
  /** Had the advert's worth. */
  more = false;
  /** His very first go: the first couple hang there in front of him till he's got to them. `waiting`: one's doing it now. */
  learn = false;
  waiting = false;
  paid: { m: number; saves: number; xp: number } | null = null;
  /** The best single save. */
  top = 0;
  shots: Shot[] = [];
  loose: Loose[] = [];
  men: Man[] = [];
  readonly notes: Note[] = [];
  readonly known: Set<string>;
  /** His stick, and him. */
  y = REST[0];
  z = REST[1];
  body = 0;
  /** Holding on to one: seconds left of it. */
  held = 0;
  heldGold = false;
  /** Whoever's driving. */
  asked = false;
  /** Nothing's coming, and nothing's about to. What he's looking at while it isn't. */
  idle = false;
  watch: [number, number, number] = [-50, 0, 5];
  /** Seconds since a save, a goal. */
  since = 9;
  sinceGoal = 9;
  private seq = 0;
  private hist: [number, number][] = [];
  /** How far the ones still to come have to be put back. */
  private late = 0;
  protected pause = 0;
  private clean = true;
  private twos = 0;
  private lit = false;
  private r: () => number;
  protected teams: [TeamDef, TeamDef];
  private touch: boolean;
  private cap: number;

  constructor(seed: number, teams: [TeamDef, TeamDef], touch: boolean, known: Iterable<string> = []) {
    this.seed = seed;
    this.teams = teams;
    this.touch = touch;
    this.known = new Set(known);
    this.cap = 6 + capOf(teams[1]);
    this.r = mulberry((seed ^ 0x51ab) >>> 0);
  }

  get mult() {
    let m = 1;
    for (let i = 1; i < STEPS.length; i++) if (this.row >= STEPS[i]) m = i + 1;
    return m;
  }
  /** How far along to the next step up, 0..1. */
  get near() {
    const m = this.mult;
    return m >= STEPS.length ? 1 : (this.row - STEPS[m - 1]) / (STEPS[m] - STEPS[m - 1]);
  }
  get bottles() {
    return this.up.filter(Boolean).length;
  }
  /** Between waves: seconds till they start again, 0 while they're at it. */
  get rest() {
    return this.pause;
  }

  /** The floor laid out for it. */
  start(s: S) {
    const f = createState(s.cfg, this.teams, this.seed | 0);
    const keep = s.cfg;
    Object.assign(s, f, { cfg: keep });
    this.men = SHOOTERS.map((id) => ({ id, x: STAND[id][0], y: STAND[id][1], vx: 0, vy: 0, face: 0, st: PS.FREE, stT: 0, charge: 0, ball: true, run: 0 }));
    this.next();
    this.dress(s);
  }

  /** One more bottle, and carry on from the next one. */
  extend(s: S) {
    this.more = true;
    this.over = false;
    this.up[1] = true;
    this.sinceGoal = this.since = 9;
    this.loose.length = 0;
    this.shots = this.shots.filter((q) => !q.got && q.rel > this.t);
    this.late = 0;
    // (time to get his bearings)
    const first = this.shots.reduce((m, q) => Math.min(m, q.tell), 1e9);
    const by = this.t + 1.4 - first;
    if (this.shots.length && by > 0) for (const q of this.shots) this.shift(q, by);
    this.notes.length = 0;
    this.notes.push({ k: 'bottle', which: 1 });
    this.dress(s);
  }

  private shift(q: Shot, by: number) {
    q.tell += by;
    q.rel += by;
    q.at += by;
    if (q.lieT !== undefined) q.lieT += by;
    if (q.pass !== undefined) q.pass += by;
  }

  protected next() {
    this.n++;
    this.clean = true;
    const n = this.n;
    const w = WAVES[n - 1];
    const id = w?.id ?? '';
    const lead = this.t + LEAD + (n === 1 ? 0.5 : 0);
    const l = waveOf(n, this.seed, this.cap);
    this.total = l.length;
    this.done = 0;
    for (const q of l) {
      q.id = ++this.seq;
      this.shift(q, lead);
      this.shots.push(q);
    }
    const tip = w && !this.known.has(id) ? w.tip[this.touch ? 0 : 1] || w.tip[0] : '';
    if (id) this.known.add(id);
    this.notes.push({ k: 'wave', n, name: w?.name ?? LATER[n - WAVES.length - 1] ?? `WAVE ${n}`, tip, hr: hourAt(n) });
  }

  /** The ones there's a ring up for, soonest first. */
  get rings() {
    return this.shots.filter((q) => !q.got && this.t >= q.tell).sort((a, b) => a.at - b.at);
  }

  private worth(q: Shot, how: Got, robbed: boolean): [number, [string, number][]] {
    const tags: [string, number][] = [];
    let v = how === 'catch' ? 100 : how === 'body' ? 40 : how === 'left' ? 50 : 60;
    const add = (n: string, p: number) => {
      tags.push([n, p]);
      v += p;
    };
    if (how === 'left') return [v, tags];
    if (robbed) add('ROBBED!', 75);
    if (how === 'tips') add('FINGERTIPS', 25);
    if (q.k === 'reb') add('SECOND SAVE', 50);
    if (q.k === 'dive') add('POINT BLANK', 25);
    if (q.lie) add('DIDN’T BITE', 25);
    if (q.two === 2 && this.twos) add('BOTH OF THEM', 100);
    if (q.z > 3.6 && how === 'catch') add('TOP SHELF', 25);
    return [v, tags];
  }

  protected saved(q: Shot, how: Got) {
    const far = this.hist[Math.max(0, this.hist.length - Math.round(ROBBED / DT))] ?? [this.y, this.z];
    const robbed = how !== 'left' && how !== 'body' && Math.hypot(far[0] - q.y, far[1] - q.z) > 2.5;
    const [v0, tags] = this.worth(q, how, robbed);
    const was = this.mult;
    q.got = how;
    if (q.k !== 'reb') this.done++;
    this.row++;
    this.best = Math.max(this.best, this.row);
    const mult = this.mult;
    const v = v0 * mult * (q.gold ? 2 : 1) * (q.last ? 2 : 1);
    this.score += v;
    this.top = Math.max(this.top, v);
    if (how !== 'left') {
      this.saves++;
      this.since = 0;
      if (robbed) this.robbed++;
    }
    if (q.two) this.twos = q.two === 1 ? 1 : 0;
    this.notes.push({ k: 'save', q, how, v, tags, mult, robbed });
    if (mult > was) this.notes.push({ k: 'up', mult });
    if (how === 'left') this.drop(q, 'in');
    else if (how === 'catch') {
      this.held = 0.24;
      this.heldGold = !!q.gold;
      if (q.gold) this.refill();
    } else if (q.spill && how !== 'tips') this.spill(q);
    else this.drop(q, 'out', how === 'body');
  }

  /** Puts one back up. */
  private refill() {
    const i = this.up[1] ? this.up.indexOf(false) : 1;
    if (i < 0) return;
    this.up[i] = true;
    this.notes.push({ k: 'bottle', which: i });
  }

  /** Only blocked, and straight back out to one of theirs: he has to stop it all over again. */
  private spill(q: Shot) {
    const sd = q.y >= 0 ? 1 : -1;
    const free = this.men.filter((m) => m.id !== q.by && !this.shots.some((o) => !o.got && (o.by === m.id || o.via === m.id) && o.at < this.t + 1.6));
    const m = free.sort((a, b) => Math.hypot(a.x + 76, a.y - sd * 9) - Math.hypot(b.x + 76, b.y - sd * 9))[0];
    if (!m) return this.drop(q, 'out');
    const T = 0.4;
    const [x, y] = [m.x - 2, m.y];
    this.loose.push({ k: 'out', x: PLANE, y: q.y, z: q.z, vx: (x - PLANE) / T, vy: (y - q.y) / T, vz: (3.6 - q.z) / T + 16 * T, t: 0, len: T });
    const r = this.r;
    const at = this.t + 0.98;
    const o: Shot = { id: ++this.seq, k: 'reb', by: m.id, tell: this.t + 0.16, rel: at - 0.2, at, y: -sd * (1.2 + r() * 1.5), z: r() < 0.5 ? 0.7 + r() * 0.8 : 3.2 + r() * 1.1, from: null };
    this.shots.push(o);
    // everybody else holds on till that's been seen to
    const nx = this.shots.filter((p) => p !== o && !p.got && p.rel > this.t && p.k !== 'reb').reduce((v, p) => Math.min(v, p.at), 1e9);
    this.late = Math.max(this.late, at + 0.62 - nx);
  }

  private drop(q: Shot, k: Loose['k'], soft = false) {
    const r = this.r;
    const side = q.y - this.body;
    if (k === 'in') {
      // on into the back of it, wherever it was headed
      const [x0, y0] = q.from ?? [-50, 0];
      const m = (q.y - y0) / Math.max(4, PLANE - x0 > 0 ? PLANE - x0 : x0 - PLANE);
      const y = cl(q.y + m * 4, -GOAL_HALF + 0.35, GOAL_HALF - 0.35);
      const v = 58;
      const T = 4.4 / v;
      this.loose.push({ k, x: PLANE, y: q.y, z: q.z, vx: -v, vy: (y - q.y) / T, vz: (Math.min(q.z, GOAL_H - 0.7) - q.z) / T, t: 0, len: 1.1, gold: q.gold, hot: q.hot });
    } else {
      const out = soft ? 7 + r() * 5 : 17 + r() * 15;
      this.loose.push({ k, x: PLANE + 0.4, y: q.y, z: q.z, vx: out, vy: side * (soft ? 2 : 7) + (r() - 0.5) * 14, vz: (soft ? 2 : 6) + r() * 8, t: 0, len: 1.25, gold: q.gold });
    }
  }

  /** Which of the bottles goes: whichever's nearest. */
  protected goes(q: Shot) {
    const at = [-1.1, 0, 1.1];
    let which = -1;
    for (let i = 0; i < 3; i++) if (this.up[i] && (which < 0 || Math.abs(at[i] - q.y) < Math.abs(at[which] - q.y))) which = i;
    return which;
  }
  /** And then what. */
  protected after() {
    if (!this.bottles) {
      this.over = true;
      this.notes.push({ k: 'over' });
      return;
    }
    // a breath, before the ones that haven't been let go yet
    const nx = this.shots.filter((p) => !p.got && p.rel > this.t).reduce((v, p) => Math.min(v, p.at), 1e9);
    this.late = Math.max(this.late, this.t + 1.15 - nx);
  }
  /** That's all of them been. */
  protected cleared() {
    if (!this.clean || this.over) return;
    // nothing got by him: a bottle back, or what it'd be worth
    const v = this.bottles < BOTTLES ? 0 : 150 + this.n * 50;
    this.score += v;
    this.notes.push({ k: 'clean', v, n: this.n });
    if (!v) this.refill();
  }

  protected beaten(q: Shot, boom: boolean) {
    q.got = boom ? 'boom' : 'goal';
    if (q.k !== 'reb') this.done++;
    const lost = this.mult;
    this.row = 0;
    this.goals++;
    this.clean = false;
    this.twos = 0;
    this.sinceGoal = 0;
    const which = this.goes(q);
    if (which >= 0) this.up[which] = false;
    this.notes.push({ k: boom ? 'boom' : 'goal', q, left: this.bottles, lost, which });
    if (!boom) this.drop(q, 'in');
    this.after();
  }

  /** Where the thumb would have it, and a hand getting there. */
  protected drive(aim: [number, number] | null) {
    this.asked = !!aim;
    let [ty, tz] = aim ?? REST;
    ty = cl(ty, -3.5, 3.5);
    tz = cl(tz, 0.3, 4.9);
    if (aim) {
      // near enough's a bit nearer than that, at the last
      const q = this.shots.filter((o) => !o.got && !o.hot && o.at - this.t < 0.2 && o.at > this.t - LATE).sort((a, b) => a.at - b.at)[0];
      if (q) {
        const [y, z] = ringAt(q, this.t);
        const d = Math.hypot(y - ty, z - tz);
        const k = d < 2.3 ? Math.max(0.12, 0.56 - this.n * 0.05) * (1 - d / 3.4) : 0;
        ty += (y - ty) * k;
        tz += (z - tz) * k;
      }
    }
    const dy = ty - this.y;
    const dz = tz - this.z;
    const d = Math.hypot(dy, dz);
    if (d > 1e-4) {
      const step = Math.min((aim ? SPEED : 16) * DT, d * (1 - Math.exp(-DT * 28)));
      this.y += (dy / d) * step;
      this.z += (dz / d) * step;
    }
    const by = this.y * FOLLOW - this.body;
    this.body += cl(by * (1 - Math.exp(-DT * 13)), -16 * DT, 16 * DT);
    this.hist.push([this.y, this.z]);
    if (this.hist.length > 14) this.hist.shift();
  }

  /** What they're up to: standing about, winding up, running in, leaving their feet. */
  private others() {
    const t = this.t;
    for (const m of this.men) {
      const mine = this.shots.filter((q) => !q.got && ((q.by === m.id && !q.from) || (q.via === m.id && t < q.pass!))).sort((a, b) => (a.via === m.id ? a.pass! : a.rel) - (b.via === m.id ? b.pass! : b.rel));
      const q = mine[0];
      const own = q && q.by === m.id;
      const i = m.id;
      let [x, y] = STAND[i];
      let top = 9;
      if (m.st === PS.LEAP) {
        m.stT -= DT;
        m.x += m.vx * DT;
        m.y += m.vy * DT;
        if (m.stT <= 0) {
          m.st = PS.DOWN;
          m.stT = 0.95;
        }
      } else if (m.st === PS.DOWN) {
        m.stT -= DT;
        m.vx *= 1 - DT * 5;
        m.vy *= 1 - DT * 5;
        m.x += m.vx * DT;
        m.y += m.vy * DT;
        if (m.stT <= 0) {
          m.st = PS.FREE;
          m.vx = m.vy = 0;
        }
      } else {
        // shifting his feet
        x += Math.sin(t * 0.7 + i * 2.1) * 1.3;
        y += Math.sin(t * 0.53 + i * 1.3) * 1.8;
        if (own && q.k === 'dive') {
          const sd = Math.sign(STAND[i][1]);
          if (q.rel - t < 1.15) {
            [x, y] = [-69.5, sd * 9.5];
            top = 26;
          }
          if (q.rel - t < 0.34) {
            const a = Math.atan2(sd * 3.6 - m.y, -80.5 - m.x);
            m.st = PS.LEAP;
            m.stT = LEAP_T;
            m.vx = Math.cos(a) * 15.5;
            m.vy = Math.sin(a) * 15.5;
            this.notes.push({ k: 'leap', q });
          }
        } else if (own && q.k === 'close' && q.rel - t < 1.75) {
          // in on his own, round the outside and across the front
          const sd = Math.sign(STAND[i][1]);
          const u = 1.75 - (q.rel - t);
          [x, y] = u < 0.62 ? [-54, sd * 9] : [-69, -sd * 4.5];
          top = 23;
        } else if (own && q.rel - t < WIND + 0.2) {
          // feet planted
          x = m.x;
          y = m.y;
        } else if (Math.hypot(x - m.x, y - m.y) > 6) top = 17;
        if (m.st !== PS.LEAP) {
          const dx = x - m.x;
          const dy = y - m.y;
          const d = Math.hypot(dx, dy) || 1;
          const v = Math.min(top, d * 3.2);
          const k = Math.min(1, DT * 9);
          m.vx += ((dx / d) * v - m.vx) * k;
          m.vy += ((dy / d) * v - m.vy) * k;
          m.x += m.vx * DT;
          m.y += m.vy * DT;
          m.run += Math.hypot(m.vx, m.vy) * DT;
        }
      }
      if (m.st === PS.FREE) {
        const want = Math.atan2(-m.y, -88 - m.x);
        m.face += Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face)) * Math.min(1, DT * 12);
      } else m.face = Math.atan2(m.vy, m.vx || -1);
      const left = own && q.k !== 'cross' ? q.rel - t : 9;
      m.charge = left < WIND && m.st === PS.FREE ? cl(1 - left / WIND, 0.02, 1) : 0;
      // the one it's coming across to hasn't got one yet
      m.ball = !(own && q.k === 'cross') && !(own && q.k === 'reb' && t < q.tell + 0.24) && !this.shots.some((o) => (o.from && o.by === i && t - o.rel < 0.35) || (o.via === i && t >= o.pass! && t - o.pass! < 0.5));
    }
  }

  /** Whoever's about to let one go, or give it away. */
  private happens() {
    const t = this.t;
    const was = t - DT;
    for (const q of this.shots) {
      if (q.got) continue;
      if (was < q.tell && t >= q.tell) this.notes.push({ k: 'ring', q });
      if (q.pass !== undefined && was < q.pass && t >= q.pass) this.notes.push({ k: 'pass', q });
      if (q.lieT !== undefined && was < q.lieT && t >= q.lieT) this.notes.push({ k: 'lie', q });
      if (q.k !== 'cross' && was < q.rel - WIND && t >= q.rel - WIND) this.notes.push({ k: 'wind', q });
      if (!q.from && t >= q.rel) {
        const m = this.men[q.by - 6];
        const h = this.teams[1].roster[q.by - 6].hand < 0 ? -1 : 1;
        const up = m.st === PS.LEAP ? 6.4 : q.k === 'hop' ? 3.4 : 5.2;
        q.from = [m.x + Math.cos(m.face) * 1.6 - Math.sin(m.face) * h * 1.1, m.y + Math.sin(m.face) * 1.6 + Math.cos(m.face) * h * 1.1, up];
        this.notes.push({ k: 'shoot', q });
      }
    }
  }

  /** Is it stopped? */
  protected meet() {
    const t = this.t;
    for (const q of this.shots) {
      if (q.got || t < q.at) continue;
      const d = Math.hypot(this.y - q.y, this.z - q.z);
      const on = t - q.at < DT * 0.99;
      if (q.hot) {
        if (d < HOT_R) this.beaten(q, true);
        else if (t > q.at + LATE) this.saved(q, 'left');
      } else if (d <= CATCH_R && on) this.saved(q, 'catch');
      else if (d <= BLOCK_R && on) this.saved(q, 'block');
      else if (meets(q, this.body) && on) this.saved(q, 'body');
      else if (d <= BLOCK_R) this.saved(q, 'tips');
      else if (t > q.at + LATE) this.beaten(q, false);
      if (this.over) return;
    }
  }

  private bits() {
    for (const b of this.loose) {
      b.t += DT;
      b.vz -= 32 * DT;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      b.z += b.vz * DT;
      if (b.k === 'in') {
        if (b.x < -91) {
          b.x = -91;
          b.vx = 2.5;
          b.vy *= 0.15;
          b.vz *= 0.2;
        }
        b.y = cl(b.y, -GOAL_HALF + 0.2, GOAL_HALF - 0.2);
      }
      if (b.z < 0.3) {
        b.z = 0.3;
        if (b.vz < 0) b.vz *= -0.5;
        b.vx *= 0.9;
        b.vy *= 0.9;
      }
    }
    this.loose = this.loose.filter((b) => b.t < b.len);
    if (this.held > 0) {
      this.held -= DT;
      if (this.held <= 0) {
        // out to one of his own
        const [x, y] = MATES[Math.floor(this.r() * MATES.length)];
        const T = 1.05;
        this.loose.push({ k: 'flip', x: PLANE + 1, y: this.y, z: Math.max(2, this.z), vx: (x - PLANE - 1) / T, vy: (y - this.y) / T, vz: (5 - this.z) / T + 16 * T, t: 0, len: T, gold: this.heldGold });
      }
    }
  }

  /** One tick, with wherever the thumb would have his stick (null: nowhere). What came of it is in the notes. */
  step(s: S, aim: [number, number] | null): Note[] {
    this.notes.length = 0;
    const q0 = this.learn ? this.rings[0] : undefined;
    if (this.learn && this.done > 1) this.learn = false;
    this.waiting = !!q0 && q0.at - this.t < 0.34 && Math.hypot(this.y - q0.y, this.z - q0.z) > 1.3;
    if (this.waiting) {
      this.drive(aim);
      this.dress(s);
      return this.notes;
    }
    this.t += DT;
    this.since += DT;
    this.sinceGoal += DT;
    if (this.late > 0) {
      const by = Math.min(this.late, DT * 5);
      this.late -= by;
      for (const q of this.shots) if (!q.got && !q.from && !(q.pass !== undefined && this.t >= q.pass) && q.k !== 'reb') this.shift(q, by);
    }
    this.drive(this.over ? null : aim);
    if (!this.over) {
      this.happens();
      this.others();
      this.meet();
    }
    this.bits();
    if (this.shots.length) {
      if (this.shots.every((q) => q.got)) {
        this.shots = [];
        this.pause = REST_T;
        this.cleared();
      } else if (this.shots.length > 8) this.shots = this.shots.filter((q) => !q.got || this.t - q.at < 1);
    } else if (!this.over && (this.pause -= DT) <= 0) {
      this.pause = 0;
      this.next();
    }
    this.dress(s);
    return this.notes;
  }

  /** Everybody where he is, for the camera. */
  private dress(s: S) {
    s.tick++;
    s.phase = PH.PLAY;
    s.sc = 30;
    s.eight = 8;
    s.crossed = true;
    s.poss = 1;
    s.ev.length = 0;
    // (nobody has the ball there is only ever one of; it's just what everybody's got his eye on)
    const q = this.shots.filter((o) => !o.got).sort((a, b) => a.at - b.at)[0];
    const m = q && this.men[(q.via !== undefined && this.t < q.pass! ? q.via : q.by) - 6];
    const [x, y, z] = q?.from ? flight(q, this.t) : m ? [m.x, m.y, 5] : this.watch;
    Object.assign(s.ball, { owner: -1, mode: BM.DEAD, x, y, z, vx: 0, vy: 0, vz: 0 });
    const big = this.since < 0.9 && this.lit;
    for (const p of s.P) {
      p.stam = 1;
      p.charge = p.aiCharge = 0;
      if (p.id === ME) {
        p.vx = 0;
        p.vy = (this.body - p.y) / DT;
        p.x = PLANE - 0.9;
        p.y = this.body;
        p.face = 0;
        p.st = PS.FREE;
      } else if (p.team === 0) {
        [p.x, p.y] = MATES[p.id];
        p.vx = p.vy = 0;
        p.face = Math.atan2(-p.y, -80 - p.x);
        p.st = big ? PS.CELEB : PS.FREE;
      } else if (p.id === 11) {
        p.x = 85;
        p.y = 0;
        p.vx = p.vy = 0;
        p.face = PI;
      } else {
        const m = this.men[p.id - 6];
        Object.assign(p, { x: m.x, y: m.y, vx: m.vx, vy: m.vy, face: m.face, st: m.st, stT: m.stT, charge: m.charge, run: m.run });
      }
    }
    for (const n of this.notes) if (n.k === 'save') this.lit = n.robbed || !!n.q.last || n.mult > 3;
  }
}
