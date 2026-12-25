// HOW YOU'RE DOING: a grade for one man, going up and down with everything he does, on the ball and off it. It watches the
// sim's events and where everybody's standing. Pure.
import { AIM_REACH, BM, DT, GOAL_HALF, GOAL_X, PH, PS, type S } from './sim/types';
import { ballTeam, bestAim, dist, laneOpen, nearestOpp, shotProb } from './sim/util';

export const LETTERS = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
/** What each of them takes, out of a hundred. */
export const CUTS = [0, 14, 20, 26, 32, 39, 46, 53, 61, 69, 77, 86, 95];
const START = 43;
/** Which letter that is, as a place in LETTERS. */
export function gradeAt(v: number): number {
  let i = 0;
  while (i < CUTS.length - 1 && v >= CUTS[i + 1]) i++;
  return i;
}
export const letter = (v: number) => LETTERS[gradeAt(v)];
/** What a letter's worth in your pocket, and to the man himself. */
export const gradePay = (at: number) => [0, 0, 0, 0, 0, 0, 5, 10, 15, 20, 30, 45, 75][at] ?? 0;
export const gradeXp = (at: number) => Math.max(0, at - 4) * 3;

/** What counts, and for how much. A minute's worth of play at a time: longer games go slower. */
const RULES = {
  goal: ['GOAL', 12],
  assist: ['ASSIST', 9],
  steal: ['TOOK IT OFF HIM', 6],
  lift: ['LIFTED HIS STICK', 7],
  read: ['PICKED IT OFF', 6],
  block: ['BLOCKED IT', 6],
  flat: ['FLATTENED HIM', 4.5],
  hit: ['BIG HIT', 3],
  ankles: ['LEFT HIM THERE', 3.5],
  stop: ['STOPPED HIM', 3.5],
  cut: ['GOOD CUT', 3],
  pick: ['SET A PICK', 3],
  lb: ['LOOSE BALL', 2],
  fo: ['WON THE DRAW', 1.4],
  feed: ['NICE FEED', 2.5],
  look: ['GOOD LOOK', 2],
  open: ['GOT OPEN', 1.6],
  tight: ['ON YOUR MAN', 1.6],
  pass: ['', 0.4],
  beat: ['YOUR MAN SCORED', -9],
  pen: ['DAFT PENALTY', -7],
  cough: ['COUGHED IT UP', -5],
  away: ['THREW IT AWAY', -4],
  clock: ['CLOCK RAN OUT ON YOU', -4],
  shut: ['YOU WEREN’T OPEN', -3],
  force: ['FORCED IT', -3],
  left: ['LEFT STANDING', -3],
  lost: ['LOST YOUR MAN', -2.5],
  hog: ['HOLDING IT TOO LONG', -2],
  idle: ['STANDING ABOUT', -1.5],
  ga: ['', -2],
  drop: ['', -1],
  miss: ['', -0.6],
} as const;
export type Mark = keyof typeof RULES;
export const markText = (k: Mark) => RULES[k][0];
/** The same thing doesn't count again for this many seconds. */
const REST: Partial<Record<Mark, number>> = { open: 7, tight: 6, lost: 6, idle: 6, hog: 4, pick: 3, pass: 3, lb: 1.5, look: 1, miss: 2 };

export interface GradeNews {
  k: Mark;
  /** Points, as they landed. */
  n: number;
  /** Which letter it's at now, and whether that's gone up or down with this one. */
  at: number;
  turn: -1 | 0 | 1;
}

export class Grade {
  v = START;
  /** How many of each. */
  readonly did: Partial<Record<Mark, number>> = {};
  /** What each has been worth so far. */
  readonly sum: Partial<Record<Mark, number>> = {};
  private readonly k: number;
  private readonly rest: Partial<Record<Mark, number>> = {};
  private had = false;
  private held = 0;
  private still = 0;
  private free = 0;
  private near = 0;
  private far = 0;
  private asked = -9;
  private fed: { to: number; t: number } | null = null;
  private went = -9;
  /** His man's shot, on its way, and how close he was to him. */
  private his: { p: number; d: number } | null = null;
  private t = 0;
  private out: GradeNews[] = [];

  /** `me`: which of them it's for. `secs`: how long the game's meant to last. */
  constructor(
    readonly me: number,
    secs = 240,
  ) {
    this.k = Math.max(0.6, Math.min(1.9, 240 / secs));
  }

  get at() {
    return gradeAt(this.v);
  }
  /** How far through the letter it is, 0..1. */
  get part() {
    const i = this.at;
    const hi = CUTS[i + 1] ?? 100;
    return Math.max(0, Math.min(1, (this.v - CUTS[i]) / (hi - CUTS[i])));
  }

  private mark(k: Mark, by = 1) {
    if ((this.rest[k] ?? -9) > this.t) return;
    const pts = RULES[k][1] * by;
    this.rest[k] = this.t + (REST[k] ?? 0);
    const was = this.at;
    // the better it is the harder it's earned and the more there is to lose
    const n = pts > 0 ? pts * this.k * (1 - Math.max(0, (this.v - 40) / 60) * 0.88) : pts * this.k * (0.5 + this.v * 0.006);
    this.v = Math.max(0, Math.min(100, this.v + n));
    this.did[k] = (this.did[k] || 0) + 1;
    this.sum[k] = (this.sum[k] || 0) + n;
    this.out.push({ k, n, at: this.at, turn: Math.sign(this.at - was) as -1 | 0 | 1 });
  }

  /** After each tick of play. What it made of it, if anything. */
  see(s: S): GradeNews[] {
    this.out = [];
    if (s.ps || s.so) return this.out;
    const p = s.P[this.me];
    const b = s.ball;
    const team = p.team;
    const dir = team ? -1 : 1;
    const live = s.phase === PH.PLAY && p.st !== PS.BOX;
    this.t += DT;
    let let_go = false;
    for (const e of s.ev) {
      const mine = e.p === this.me;
      switch (e.k) {
        case 'shot': {
          const q = s.P[e.p!];
          const est = shotProb(s, q, 0.9, bestAim(s, q) * GOAL_HALF * AIM_REACH, !!e.s?.includes('qs'));
          if (mine) {
            let_go = true;
            if (est > 0.27 || e.s?.includes('air')) this.mark('look', e.s?.includes('snap') ? 2 : e.s?.includes('perfect') ? 1.5 : 1);
            else if (est < 0.1 && s.sc > 5) this.mark('force');
          } else if (q.team === team) {
            if (this.fed && this.fed.to === q.id && this.t - this.fed.t < 2.2 && est > 0.2) this.mark('feed');
          } else this.his = p.mark === q.id ? { p: q.id, d: dist(p, q) } : null;
          this.fed = null;
          break;
        }
        case 'goal':
          if (mine) this.mark('goal');
          else if (e.p2 === this.me) this.mark('assist');
          else if (e.t !== team) this.mark(this.his?.p === e.p ? 'beat' : 'ga', this.his?.p === e.p && this.his!.d < 6 ? 0.6 : 1);
          this.his = null;
          break;
        case 'save':
        case 'wide':
        case 'post':
          if (this.his && this.his.d < 7) this.mark('stop');
          this.his = null;
          break;
        case 'pass':
          if (mine) {
            let_go = true;
            this.fed = { to: e.p2!, t: this.t };
          }
          break;
        case 'lift':
          if (mine) this.mark('lift');
          break;
        case 'call':
          if (mine) this.asked = this.t;
          break;
        case 'catch':
          if (mine) {
            const f = dir * (dir * GOAL_X - p.x);
            if (this.went > this.t && f < 26 && Math.abs(p.y) < 14) this.mark('cut');
          } else if (this.fed && this.fed.to === e.p) this.mark('pass');
          break;
        case 'intercept':
          if (mine) this.mark('read');
          else if (b.from === this.me && this.fed) this.mark('away');
          else if (e.t !== team && this.t - this.asked < 2) this.mark('shut');
          this.asked = -9;
          break;
        case 'strip':
          if (mine) this.mark('steal');
          break;
        case 'hit':
          if (mine) this.mark((e.v || 0) > 0 ? 'flat' : 'hit');
          break;
        case 'block':
          if (mine) this.mark('block');
          break;
        case 'pickup':
          if (mine) this.mark('lb');
          break;
        case 'fo':
          if (mine) this.mark('fo');
          break;
        case 'pick':
          if (mine) this.mark('pick');
          break;
        case 'ankles':
          if (mine) this.mark('ankles');
          else if (e.p2 === this.me) this.mark('left');
          break;
        case 'penalty':
          if (mine) this.mark('pen');
          break;
        case 'bobble':
          if (mine) this.mark('drop');
          break;
        case 'whiff':
          if (mine) this.mark('miss');
          break;
        case 'whistle':
          if (this.had && (e.s === 'SHOT CLOCK' || e.s === '8 SECONDS')) this.mark('clock');
          let_go = true;
          break;
      }
    }
    const has = b.owner === this.me;
    if (this.had && !has && !let_go && b.mode === BM.LOOSE && s.phase === PH.PLAY) this.mark('cough');
    this.had = has;
    if (!live) {
      this.held = this.still = this.free = this.near = this.far = 0;
      return this.out;
    }
    if (p.cutOn) this.went = this.t + 1.2;
    const bt = ballTeam(s);
    this.held = has && dir * p.x > 5 ? this.held + DT : 0;
    if (this.held > 8) this.mark('hog');
    // off the ball: is he any use where he is?
    const off = bt === team && !has && b.owner >= 0 && dir * b.x > 5;
    const o = b.owner >= 0 ? s.P[b.owner] : null;
    this.free = off && dir * (dir * GOAL_X - p.x) < 44 && nearestOpp(s, p, team).d > 5.4 && laneOpen(s, o!.x, o!.y, p.x, p.y, team) > 3 ? this.free + DT : 0;
    if (this.free > 0.7) {
      this.mark('open');
      this.free = 0;
    }
    this.still = off && !p.set && p.st === PS.FREE && Math.hypot(p.vx, p.vy) < 2 ? this.still + DT : 0;
    if (this.still > 3.5) {
      this.mark('idle');
      this.still = 0;
    }
    // and on defence: has he got his man?
    const m = p.mark >= 0 ? s.P[p.mark] : null;
    const def = bt === 1 - team && m && m.st !== PS.BOX && dir * m.x < -8 && p.st !== PS.DOWN;
    const d = m ? dist(p, m) : 99;
    const helping = o && o.team !== team && dist(p, o) < 9;
    const gx = -dir * GOAL_X;
    this.near = def && d < 8.5 && Math.hypot(p.x - gx, p.y) < Math.hypot(m!.x - gx, m!.y) + 3 ? this.near + DT : Math.max(0, this.near - DT * 2);
    if (this.near > 3.5) {
      this.mark('tight');
      this.near = 0;
    }
    this.far = def && d > 17 && !helping ? this.far + DT : 0;
    if (this.far > 1.3) {
      this.mark('lost');
      this.far = 0;
    }
    return this.out;
  }

  /** The horn: a win's worth something to anybody who was in it. */
  close(won: boolean) {
    this.v = Math.max(0, Math.min(100, this.v + (won ? 3 : -2)));
    return this.at;
  }

  /** What did the most for him, and what cost him the most. */
  sheet(n = 3): { up: [Mark, number][]; down: [Mark, number][] } {
    const l = (Object.keys(this.sum) as Mark[]).filter((k) => RULES[k][0]).map((k) => [k, this.sum[k]!] as [Mark, number]);
    const got = (l2: [Mark, number][]) => l2.slice(0, n).map(([k]) => [k, this.did[k]!] as [Mark, number]);
    return { up: got(l.filter((q) => q[1] > 0).sort((a, b) => b[1] - a[1])), down: got(l.filter((q) => q[1] < 0).sort((a, b) => a[1] - b[1])) };
  }
}
