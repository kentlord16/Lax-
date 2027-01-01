// RAPID FIRE: sixty seconds, one chance after another. Put it away and there's another one; put a few away on the trot
// and they're all worth more. The same number always deals the same chances, so today's set is the same for everybody
// and a friend can have a go at yours.
// Pure: it lays the floor out, watches the sim and keeps the score. Match runs it, game/rapidhud.ts and ui/rapid.ts draw it.
import { mulberry } from './data/teams';
import { daySeed } from './run';
import { layOut } from './school';
import { clearOff } from './sim/spacing';
import { createState } from './sim/sim';
import { BM, DT, GOAL_H, GOAL_HALF, GOAL_X, type Intent, type P, PH, PS, type S, type TeamDef } from './sim/types';

/** Seconds on the clock, and what an advert buys at the end of it. */
export const TIME = 60;
export const MORE = 15;
/** Goals on the trot for ×1, ×2, ×3, ×4, ×5, and the seconds each step up puts back on the clock. */
export const STEPS = [0, 2, 4, 7, 11];
export const STEP_TIME = 3;
export const GOAL_PTS = 100;

export const MEDALS = [
  { id: 'bronze', name: 'BRONZE', at: 1000, pay: 60, c: '#d08a4e' },
  { id: 'silver', name: 'SILVER', at: 3500, pay: 120, c: '#cfd6e2' },
  { id: 'gold', name: 'GOLD', at: 8000, pay: 250, c: '#ffd23f' },
  { id: 'concrete', name: 'CONCRETE', at: 15000, pay: 600, c: '#7ef0ff' },
] as const;
/** What a go pays by the medal it was good for (none first), and what each one's worth on top once a day in TODAY'S SIXTY. */
export const GO_PAY = [5, 10, 20, 35, 60];
export const DAY_PAY = [15, 25, 40, 80];
/** Beat what a friend put up. */
export const DARE_PAY = 75;

export interface RapidSave {
  best: number;
  /** The best medal there's been: each pays once. */
  med: number;
  n: number;
  /** The most on the trot, and the best one goal. */
  row: number;
  top: number;
  /** Chances he's had explained. */
  known: string[];
  /** The most on the trot shooting around, with no clock on it. */
  free?: number;
  /** Today's: which day, the best of it, and the medals it's paid. */
  day?: string;
  dbest?: number;
  dmed?: number;
}
export const noRapid = (): RapidSave => ({ best: 0, med: 0, n: 0, row: 0, top: 0, known: [] });

/** Somebody's sixty: who, their set and what they put up. */
export interface RapidDare {
  id: string;
  n: string;
  s: number;
  p: number;
}

/** A go onto the books: what it pays, and what it was the first or the best of. */
export function bankRapid(q: RapidSave, r: { score: number; best: number; top: number; known: Iterable<string>; paid?: { m: number } | null }, day = '') {
  const lines: [string, number][] = [];
  const m = medalsFor(r.score);
  const was = q.best;
  // (a go that had fifteen seconds put on the end of it has been paid for once already)
  const pay0 = GO_PAY[m] - (r.paid ? GO_PAY[r.paid.m] : 0);
  if (pay0) lines.push([m ? MEDALS[m - 1].name : 'GAVE IT A SHOT', pay0]);
  const first = Math.max(0, m - q.med);
  if (first) lines.push([`FIRST ${MEDALS[m - 1].name}`, MEDALS.slice(q.med, m).reduce((n, x) => n + x.pay, 0)]);
  q.med = Math.max(q.med, m);
  if (!r.paid) q.n++;
  q.best = Math.max(was, r.score);
  q.row = Math.max(q.row, r.best);
  q.top = Math.max(q.top, r.top);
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
  return { lines, medal: m, first, was, dwas };
}

/** How many medals a score is good for. */
export const medalsFor = (sc: number) => MEDALS.filter((m) => sc >= m.at).length;

/** What each bit of flash adds, before the multiplier. */
export const EXTRA = { perfect: 25, corner: 25, snap: 25, qs: 50, air: 50, oop: 75, btb: 75, ankles: 50, reb: 25, quick: 25 } as const;
export type ExtraK = keyof typeof EXTRA;
export const EXTRA_NAME: Record<ExtraK, string> = {
  perfect: 'PERFECT',
  corner: 'TOP CORNER',
  snap: 'SNAP',
  qs: 'ONE-TIMER',
  air: 'IN MID-AIR',
  oop: 'ALLEY-OOP',
  btb: 'BEHIND THE BACK',
  ankles: 'ANKLES',
  reb: 'GARBAGE',
  quick: 'QUICK DRAW',
};

/** What just happened, for whoever's drawing it. */
export type Note =
  | { k: 'look'; name: string; tip: string; gold: boolean; hold: number }
  | { k: 'goal'; v: number; tags: [string, number][]; mult: number; gold: boolean; last: boolean }
  | { k: 'up'; mult: number }
  | { k: 'miss'; why: string; lost: number }
  | { k: 'tick'; v: number }
  | { k: 'last' }
  | { k: 'horn' };

type Job = (s: S, p: P, it: Intent, t: number) => boolean;

/** One go at laying out a chance. */
interface Lay {
  s: S;
  me: number;
  /** Your other four, and theirs. */
  m: number[];
  /** Which side it's on. */
  k: 1 | -1;
  /** How hard it's got, 0..1. */
  h: number;
  r: () => number;
  men: Record<number, [number, number, number]>;
  job: Record<number, Job>;
  /** Already moving: id → [vx, vy]. */
  go: Record<number, [number, number]>;
  ball: number;
  loose?: [number, number, number, number, number];
  /** He has his feet planted. */
  set?: number;
  /** Their goalie's on the floor, for this long. */
  down?: number;
}

export interface Look {
  id: string;
  name: string;
  tip: [string, string];
  /** Not till this many chances have gone by. */
  from: number;
  w: number;
  /** Seconds before it's gone. */
  len: number;
  lay(c: Lay): void;
}

const PI = Math.PI;
const D1 = 6;
const D2 = 7;
const D3 = 8;
const GK = 11;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const at = (x: number, y: number, tx = GOAL_X, ty = 0): [number, number, number] => [x, y, Math.atan2(ty - y, tx - x)];

const steer = (it: Intent, p: P, x: number, y: number, slow = 1.5) => {
  const d = Math.hypot(x - p.x, y - p.y);
  const m = d < 0.4 ? 0 : Math.min(1, d / slow) / (d || 1);
  it.mx = (x - p.x) * m;
  it.my = (y - p.y) * m;
  return d;
};
/** He has it, and he's giving it to you in a second. */
const feed =
  (to: number, when: number): Job =>
  (s, p, it, t) => {
    if (s.ball.owner !== p.id) return false;
    if (t >= when) {
      it.pass = true;
      it.passTo = to;
    }
    return true;
  };
/** Flat out for a spot, and then he's on his own. */
const dash =
  (x: number, y: number, till = 1.7): Job =>
  (_s, p, it, t) => {
    if (t > till || steer(it, p, x, y) < 2) return false;
    it.spr = true;
    return true;
  };
/** Straight at whoever has it. */
const hunt =
  (k: number, till = 9): Job =>
  (s, p, it, t) => {
    const b = s.ball;
    if (t > till || b.owner < 0 || b.owner > 5) return false;
    const c = s.P[b.owner];
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    const lead = Math.min(0.5, d / 40);
    steer(it, p, c.x + c.vx * lead, c.y + c.vy * lead);
    it.mx *= k;
    it.my *= k;
    it.spr = d > 6;
    // (once he's there he's the ordinary sort of trouble)
    return d > 5;
  };

export const LOOKS: Look[] = [
  {
    id: 'break',
    name: 'BREAKAWAY',
    tip: ['Go! Hold SHOOT, slide to a corner, let go in the green', 'Go! Hold K, steer to a corner, let go in the green'],
    from: 0,
    w: 3,
    len: 5.5,
    lay(c) {
      const y = c.k * mix(3, 15, c.r());
      c.men[c.me] = at(46, y);
      c.go[c.me] = [16, -y * 0.12];
      c.men[D1] = at(mix(33, 38, c.h), y + c.k * 5);
      c.go[D1] = [14, 0];
      c.job[D1] = hunt(mix(0.86, 1, c.h));
      if (c.h > 0.5) {
        c.men[D2] = at(40, y - c.k * 13);
        c.go[D2] = [13, 0];
        c.job[D2] = hunt(0.95);
      }
    },
  },
  {
    id: 'timer',
    name: 'ONE-TIMER',
    tip: ['It’s coming to you: hold SHOOT before it lands', 'It’s coming to you: hold K before it lands'],
    from: 0,
    w: 3,
    len: 4,
    lay(c) {
      const a = c.m[0];
      const x = mix(66, 72, c.r());
      c.men[a] = at(mix(58, 68, c.r()), -c.k * 27, x, c.k * 13);
      c.men[c.me] = at(x, c.k * mix(10, 16, c.r()));
      c.ball = a;
      c.job[a] = feed(c.me, 0.4);
      c.men[D1] = at(69, -c.k * 18, 60, -c.k * 27);
      if (c.h > 0.25) {
        c.men[D2] = at(mix(78, 74, c.h), c.k * mix(1, 4, c.h), x, c.k * 13);
        c.job[D2] = hunt(0.9);
      }
    },
  },
  {
    id: 'two',
    name: '2 ON 1',
    tip: ['One man to beat. PASS, then hold SHOOT, or keep it', 'One man to beat. Pass with J, then hold K, or keep it'],
    from: 0,
    w: 3,
    len: 6,
    lay(c) {
      const a = c.m[0];
      c.men[c.me] = at(45, -c.k * 13);
      c.go[c.me] = [13, 0];
      c.men[a] = at(49, c.k * 15);
      c.go[a] = [14, 0];
      c.job[a] = dash(77, c.k * 9);
      c.men[D1] = [mix(64, 60, c.h), -c.k * mix(1, 3, c.r()), PI];
      if (c.h > 0.6) {
        c.men[D2] = at(34, 0);
        c.go[D2] = [14, 0];
        c.job[D2] = hunt(1);
      }
    },
  },
  {
    id: 'one',
    name: '1 ON 1',
    tip: ['Beat your man: DODGE when he swings', 'Beat your man: press L when he swings'],
    from: 2,
    w: 2,
    len: 7,
    lay(c) {
      const y = c.k * mix(2, 12, c.r());
      c.men[c.me] = at(43, y);
      c.go[c.me] = [9, 0];
      c.men[D1] = [mix(59, 56, c.h), y * 0.8, PI];
    },
  },
  {
    id: 'reb',
    name: 'LOOSE BALL',
    tip: ['Get there first and stick it in', 'Get there first and stick it in'],
    from: 3,
    w: 2,
    len: 4.5,
    lay(c) {
      const y = c.k * mix(4, 10, c.r());
      c.men[c.me] = at(62, y + c.k * 5, 74, y);
      c.loose = [76, y, -5, c.k * 2, 5];
      c.men[D1] = at(mix(80, 76, c.h), y - c.k * mix(25, 17, c.h), 76, y);
      // (he's just stopped the last one with his face)
      c.men[GK] = [85, -c.k * 1.6, PI];
      c.down = mix(1.7, 1, c.h);
      if (c.h > 0.5) c.men[D2] = at(88, y + c.k * 19, 76, y);
    },
  },
  {
    id: 'back',
    name: 'BACK DOOR',
    tip: ['He’s behind the net. Hold SHOOT before it gets to you', 'He’s behind the net. Hold K before it gets to you'],
    from: 4,
    w: 2,
    len: 4,
    lay(c) {
      const a = c.m[0];
      c.men[a] = at(94, c.k * 11, 74, c.k * 2);
      c.men[c.me] = at(66, -c.k * mix(3, 9, c.r()));
      c.go[c.me] = [11, c.k * 3];
      c.ball = a;
      c.job[a] = feed(c.me, 0.45);
      c.men[D1] = at(87, c.k * 17, 94, c.k * 11);
      c.men[D2] = at(mix(62, 70, c.h), -c.k * mix(17, 13, c.h), 74, 0);
    },
  },
  {
    id: 'far',
    name: 'FROM DOWNTOWN',
    tip: ['You’ve got room. Get it off before they close you down', 'You’ve got room. Get it off before they close you down'],
    from: 5,
    w: 1.6,
    len: 4.5,
    lay(c) {
      const y = c.k * mix(0, 9, c.r());
      c.men[c.me] = at(59, y);
      c.men[D1] = [mix(81, 77, c.h), y * 0.5 + 12, PI];
      c.men[D2] = [mix(81, 77, c.h), y * 0.5 - 12, PI];
      c.job[D1] = hunt(mix(0.5, 0.75, c.h));
      c.job[D2] = hunt(mix(0.5, 0.75, c.h));
      c.men[c.m[0]] = at(70, y + c.k * 27);
    },
  },
  {
    id: 'pick',
    name: 'THE PICK',
    tip: ['Your teammate’s in his way. Run off his shoulder', 'Your teammate’s in his way. Run off his shoulder'],
    from: 6,
    w: 1.6,
    len: 6.5,
    lay(c) {
      const a = c.m[1];
      c.men[c.me] = at(47, -c.k * 12);
      c.men[D1] = at(52.5, -c.k * 10.4, 47, -c.k * 12);
      c.men[a] = [53, -c.k * 6.7, PI];
      c.set = a;
      c.job[a] = (s, p, it, t) => {
        if (s.P[c.me].x > p.x + 4 || t > 2.6) p.set = false;
        it.mx = it.my = 0;
        return p.set;
      };
      if (c.h > 0.35) c.men[D2] = [70, c.k * 6, PI];
    },
  },
  {
    id: 'three',
    name: '3 ON 2',
    tip: ['Move it till somebody’s free', 'Move it till somebody’s free'],
    from: 7,
    w: 2,
    len: 7,
    lay(c) {
      const [a, b] = c.m;
      c.men[c.me] = at(42, 0);
      c.go[c.me] = [12, 0];
      c.men[a] = at(47, -21);
      c.men[b] = at(47, 21);
      c.go[a] = c.go[b] = [13, 0];
      c.job[a] = dash(74, -13);
      c.job[b] = dash(74, 13);
      c.men[D1] = [61, -6, PI];
      c.men[D2] = [61, 6, PI];
      if (c.h > 0.7) {
        c.men[D3] = at(32, 0);
        c.go[D3] = [14, 0];
        c.job[D3] = hunt(1);
      }
    },
  },
  {
    id: 'oop',
    name: 'ALLEY-OOP',
    tip: ['PASS as he gets to the crease, then hold SHOOT', 'Press J as he gets to the crease, then hold K'],
    from: 9,
    w: 1.5,
    len: 5,
    lay(c) {
      const a = c.m[0];
      c.men[c.me] = at(57, -c.k * 19);
      c.men[a] = at(47, c.k * 13);
      c.go[a] = [16, -c.k * 3];
      // off to the front of the net, and round again if it never comes
      c.job[a] = (_s, p, it, t) => {
        if (t > 2.6) return false;
        if (Math.hypot(GOAL_X - p.x, p.y) > 12.5) steer(it, p, GOAL_X, 0);
        it.spr = true;
        return true;
      };
      c.men[D1] = at(mix(66, 63, c.h), -c.k * mix(12, 15, c.h), 57, -c.k * 19);
      if (c.h > 0.5) {
        c.men[D2] = at(40, c.k * 19);
        c.go[D2] = [13, 0];
      }
    },
  },
];

/** Today's own number: the same set of chances for everybody, all day. */
export const todaysSet = (day: string) => daySeed('rapid ' + day) || 1;

/** Everybody has the same legs in here: it's about your thumbs. */
const EVEN = { spd: 80, sht: 80, pow: 80, stk: 80, def: 78, tgh: 80, gk: 78 };
/** A beat to see what you've been given; longer while it's all new. */
const LOOK_AT = [0.62, 0.55, 0.5, 0.45, 0.4, 0.36];

export class Rapid {
  t = TIME;
  score = 0;
  goals = 0;
  shots = 0;
  /** How many on the trot now, and the most there have been. */
  row = 0;
  best = 0;
  /** Chances dealt. */
  n = 0;
  cuts = 0;
  over = false;
  /** It's gone, but he's still got it: whatever he does now counts double. */
  last = false;
  look: Look = LOOKS[0];
  gold = false;
  /** Seconds into this one. */
  lt = 0;
  /** Had the advert's worth. */
  more = false;
  /** What's been landed, how often. */
  got: Partial<Record<ExtraK, number>> = {};
  /** The best single goal. */
  top = 0;
  /** What it's been paid for already, if it's had more time put on it. */
  paid: { m: number; goals: number } | null = null;
  readonly seed: number;
  readonly notes: Note[] = [];
  private gap = 0;
  /** The clock's stopped (you scored). */
  private held = false;
  private r: () => number;
  private jobs: Record<number, Job> = {};
  private me: number;
  private teams: [TeamDef, TeamDef];
  private touch: boolean;
  /** Chances he's been told about already. */
  readonly known: Set<string>;
  private shot: { at: number; perfect: boolean; qs: boolean; snap: boolean; air: boolean; oop: boolean; btb: boolean } | null = null;
  private ank = false;
  private miss = '';
  private free = 0;
  private bag: Look[] = [];

  /** `open`: no clock and nothing to win, for shooting around while there's somebody to wait for. It gets harder with every one
   *  you bury and eases off when you miss. */
  constructor(seed: number, teams: [TeamDef, TeamDef], me: number, touch: boolean, known: Iterable<string> = [], readonly open = false) {
    this.known = new Set(known);
    this.seed = seed;
    this.teams = teams;
    this.me = me;
    this.touch = touch;
    this.r = mulberry(seed);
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
  /** Is there a chance on right now? */
  get live() {
    return this.gap <= 0 && !this.over;
  }
  get hard() {
    return Math.max(0, Math.min(1, this.open ? this.row / 14 : (this.n - 3) / 24));
  }
  /** Seconds before this one's gone. */
  get len() {
    return this.look.len * (this.open ? 1.5 : 1);
  }

  think(s: S, p: P, it: Intent): boolean {
    const j = this.jobs[p.id];
    if (!j) return false;
    if (j(s, p, it, this.lt)) return true;
    delete this.jobs[p.id];
    return false;
  }

  /** Straight in, with nothing left over from the last one. */
  start(s: S) {
    const f = createState(s.cfg, this.teams, this.seed | 0);
    Object.assign(s, { ts: f.ts, stats: f.stats, grit: f.grit, gritT: f.gritT, rage: f.rage });
    this.next(s);
  }

  /** Fifteen more seconds. */
  extend(s: S) {
    this.more = true;
    this.t = MORE;
    this.over = this.last = false;
    this.next(s);
  }

  /** The next one off the pile: everything they've let you have so far, shuffled, and never the same one twice running. */
  private draw(): Look {
    // an easy one to start on, always
    if (this.n === 1) return LOOKS[0];
    if (!this.bag.length) {
      const l = LOOKS.filter((q) => q.from < this.n).flatMap((q) => (this.r() < q.w % 1 ? 1 : 0) + Math.floor(q.w) > 1 ? [q, q] : [q]);
      for (let i = l.length - 1; i > 0; i--) {
        const j = Math.floor(this.r() * (i + 1));
        [l[i], l[j]] = [l[j], l[i]];
      }
      this.bag = l;
    }
    let i = this.bag.findIndex((q) => q.id !== this.look.id);
    if (i < 0) i = 0;
    return this.bag.splice(i, 1)[0];
  }

  private next(s: S) {
    this.n++;
    this.cuts++;
    this.look = this.draw();
    this.gold = !this.open && this.n % 6 === 0;
    this.lt = this.gap = this.free = 0;
    this.held = this.ank = false;
    this.shot = null;
    this.miss = '';
    this.jobs = {};
    const keep = { ts: s.ts, stats: s.stats, grit: s.grit, gritT: s.gritT, rage: s.rage, prev: s.prev, bufA: s.bufA, bufC: s.bufC };
    s.cfg.lvl = [2, mix(0.2, 2.2, this.hard)];
    s.cfg.shotBias = [mix(0.16, 0.06, this.hard), 0];
    // half a yard slower than you to start with
    s.cfg.spdMul = [1, mix(0.84, 1.02, this.hard)];
    Object.assign(s, createState(s.cfg, this.teams, (this.seed + this.n * 7919) | 0), keep);
    for (const p of s.P) {
      p.a = { ...EVEN, gk: mix(70, 84, this.hard) };
      p.tr = '';
    }
    const r = this.r;
    const m = [0, 1, 2, 3, 4].filter((i) => i !== this.me);
    const c: Lay = { s, me: this.me, m, k: r() < 0.5 ? 1 : -1, h: this.hard, r, men: { [GK]: [85, 0, PI] }, job: {}, go: {}, ball: this.me };
    this.look.lay(c);
    layOut(s, c.men, c.ball, this.me);
    for (const [id, [vx, vy]] of Object.entries(c.go)) {
      s.P[+id].vx = vx;
      s.P[+id].vy = vy;
    }
    this.jobs = c.job;
    for (const id of [D1, D2, D3]) if (c.men[id]) s.P[id].mark = -1;
    if (c.set !== undefined) s.P[c.set].set = true;
    if (c.down) {
      s.P[GK].st = PS.DOWN;
      s.P[GK].stT = c.down;
    }
    if (c.loose) {
      const b = s.ball;
      const [x, y, vx, vy, z] = c.loose;
      Object.assign(b, { owner: -1, mode: BM.LOOSE, x, y, z, vx, vy, vz: 2, lastTouch: GK });
      s.poss = -1;
    }
    clearOff(s.off[0]);
    clearOff(s.off[1]);
    // (nobody comes up to set a pick unless that's what it's about)
    s.off[0].pt = 99;
    s.gold = this.gold;
    const fresh = !this.known.has(this.look.id);
    this.known.add(this.look.id);
    this.notes.length = 0;
    this.notes.push({ k: 'look', name: this.look.name, tip: fresh ? this.look.tip[this.touch ? 0 : 1] : '', gold: this.gold, hold: LOOK_AT[Math.min(this.n - 1, LOOK_AT.length - 1)] + (fresh ? 0.75 : 0) });
  }

  private add(k: ExtraK, tags: [string, number][]) {
    tags.push([EXTRA_NAME[k], EXTRA[k]]);
    this.got[k] = (this.got[k] || 0) + 1;
    return EXTRA[k];
  }

  private scored(s: S) {
    const q = this.shot;
    const b = s.ball;
    const tags: [string, number][] = [];
    let v = GOAL_PTS;
    if (q) {
      if (q.oop) v += this.add('oop', tags);
      else if (q.air) v += this.add('air', tags);
      else if (q.qs) v += this.add('qs', tags);
      if (q.btb) v += this.add('btb', tags);
      if (q.snap) v += this.add('snap', tags);
      else if (q.perfect) v += this.add('perfect', tags);
      if (q.at < 1.35 && !q.qs) v += this.add('quick', tags);
    }
    if (this.ank) v += this.add('ankles', tags);
    if (this.miss || this.look.id === 'reb') v += this.add('reb', tags);
    if (Math.abs(b.ty) > GOAL_HALF * 0.52 && b.tz > GOAL_H * 0.55) v += this.add('corner', tags);
    // worth whatever you're on once this one's gone in
    const was = this.mult;
    this.row++;
    this.best = Math.max(this.best, this.row);
    const m = this.mult;
    v *= m * (this.gold ? 2 : 1) * (this.last ? 2 : 1);
    this.score += v;
    this.goals++;
    this.top = Math.max(this.top, v);
    this.notes.push({ k: 'goal', v, tags, mult: m, gold: this.gold, last: this.last });
    if (m > was) {
      if (!this.last && !this.open) this.t += STEP_TIME;
      this.notes.push({ k: 'up', mult: m });
    }
    this.gap = 1.02 - Math.min(0.2, this.goals * 0.012);
    this.held = true;
  }

  private gone(why: string) {
    const lost = this.mult;
    this.row = 0;
    this.gap = 0.62;
    this.held = false;
    this.notes.push({ k: 'miss', why, lost });
  }

  /** After every tick: what came of it. The notes are for this tick only. */
  see(s: S): Note[] {
    this.notes.length = 0;
    if (this.over) return this.notes;
    // its own clock and no other
    s.sc = 30;
    s.eight = 8;
    s.crossed = true;
    s.clock = s.cfg.qLen;
    s.rat[0] = s.rat[1] = 0;
    s.lp = [0, 0];
    const was = this.t;
    if (!this.held && !this.last && !this.open) this.t = Math.max(0, this.t - DT);
    if (!this.held && !this.last && this.t < 5 && Math.ceil(was) !== Math.ceil(this.t) && this.t > 0) this.notes.push({ k: 'tick', v: Math.ceil(this.t) });
    if (this.gap > 0) {
      this.gap -= DT;
      if (this.gap <= 0) {
        if (this.t <= 0) {
          this.over = true;
          this.notes.push({ k: 'horn' });
        } else this.next(s);
      }
      return this.notes;
    }
    this.lt += DT;
    const b = s.ball;
    for (const e of s.ev) {
      if (e.k === 'shot' && e.t === 0) {
        this.shots++;
        this.shot = {
          at: this.lt,
          perfect: !!e.s?.includes('perfect'),
          qs: !!e.s?.includes('qs'),
          snap: !!e.s?.includes(' snap'),
          air: !!e.s?.includes(' air'),
          oop: !!e.s?.includes(' air') && !!e.s?.includes('qs'),
          btb: !!e.s?.includes('btb'),
        };
        this.free = 0;
      }
      if (e.k === 'ankles' && s.P[e.p2 ?? -1]?.team !== 0) this.ank = true;
      if (e.k === 'save' && !this.miss) this.miss = 'DENIED';
      if (e.k === 'post' && !this.miss) this.miss = 'OFF THE PIPE';
      if (e.k === 'wide' && !this.miss) this.miss = 'WIDE';
      if (e.k === 'block' && !this.miss) this.miss = 'BLOCKED';
      if (e.k === 'strip' && s.P[e.p2 ?? -1]?.team === 0) this.miss = 'STRIPPED';
      if (e.k === 'hit' && s.P[e.p2 ?? -1]?.team === 0 && b.mode === BM.LOOSE) this.miss = 'FLATTENED';
      if (e.k === 'goal' && e.t === 0) {
        // (his second go at it: the shot that went in is the one that counts)
        this.scored(s);
        return this.notes;
      }
    }
    // still his to go and get, for a bit
    if (b.mode === BM.LOOSE) this.free += DT;
    else if (b.owner >= 0 && b.owner < 6) this.free = 0;
    const theirs = b.owner > 5;
    const flying = b.mode === BM.SHOT || s.P[this.me].st === PS.LEAP;
    const dead = b.mode === BM.DEAD || (s.phase !== PH.PLAY && s.phase !== PH.GOAL);
    if (theirs || dead || this.free > (this.shot ? 1.5 : 2.6) || b.x < 12) {
      this.gone(this.miss || (theirs ? 'PICKED OFF' : 'GONE'));
      return this.notes;
    }
    if (this.lt > this.len + (this.last ? 1 : 0) && !flying) {
      this.gone('TOO SLOW');
      return this.notes;
    }
    if (this.t <= 0 && !this.last) {
      // time's up, and he's still got it
      this.last = true;
      this.lt = Math.min(this.lt, this.look.len - 2);
      this.notes.push({ k: 'last' });
    }
    return this.notes;
  }
}
