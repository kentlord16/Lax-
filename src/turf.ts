// THE MAP. Ten blocks, one for each crew on the Street Circuit, with three stars in every one: beat them, beat them
// properly, and do the one thing that crew can't stand. A block you run pays you a cut every day, more with more stars,
// and every night one of the crews you've beaten turns up wanting theirs back. Losing that costs nothing: it stays yours
// and they'll be there until midnight. Pure: the store keeps it.
import { kindName } from './bag';
import type { Feats } from './trophies';

/** The floor each crew plays on, and how hard they are at home. */
export const STAGE_ARENA = ['lot', 'lot', 'docks', 'frost', 'docks', 'frost', 'subway', 'roof', 'barn', 'roof'];
export const STAGE_DIFF = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3];
/** What they actually play like. The crews get better on their own as you go, so this climbs gently: a scripted player
 *  growing at a normal rate wins 100, 100, 100, 75, 75, 73, 65, 45, 38 and 35 in a hundred. */
export const STAGE_HARD = [0, 0.3, 0.65, 0.95, 1.1, 1.25, 1.35, 1.4, 1.45, 1.6];
export const BLOCKS = STAGE_ARENA.length;
/** Quarters, in seconds: a block takes about as long as a bus ride, a crew at the door asking for theirs back less. */
export const BLOCK_QLEN = 60;
export const RAID_QLEN = 45;
/** Winning by this many is beating them properly. */
export const BY = [3, 3, 3, 3, 3, 2, 2, 2, 2, 2];

/** What a game came to, or has come to so far. */
export interface Tally {
  score: [number, number];
  won: boolean;
  hits: number;
  ta: number;
  /** Most goals by one of yours. */
  top: number;
  x: Feats;
}

export interface Job {
  /** On the card, and short enough for the scoreboard. */
  text: string;
  tag: string;
  need: number;
  n: (t: Tally) => number;
  /** Yours until you lose it: only settled at the horn. */
  hold?: boolean;
}

/** The third star: done win or lose, whatever that crew would hate most. */
export const JOBS: Job[] = [
  { text: 'SCORE 6 GOALS', tag: 'GOALS', need: 6, n: (t) => t.score[0] },
  { text: 'SCORE ONE IN MID-AIR', tag: 'IN MID-AIR', need: 1, n: (t) => t.x.airg || 0 },
  { text: 'LAND 10 HITS', tag: 'HITS', need: 10, n: (t) => t.hits },
  { text: 'HOLD THEM TO 2 GOALS', tag: 'LET IN', need: 2, n: (t) => t.score[1], hold: true },
  { text: 'FILL YOUR GRIT TWICE', tag: 'GRIT', need: 2, n: (t) => t.x.grit },
  { text: 'READ TWO OF THEIR SHOTS', tag: 'SHOTS READ', need: 2, n: (t) => t.x.read || 0 },
  { text: 'TAKE IT OFF THEM 9 TIMES', tag: 'TAKEAWAYS', need: 9, n: (t) => t.ta },
  { text: 'SCORE ONE BEHIND THE BACK', tag: 'BEHIND THE BACK', need: 1, n: (t) => t.x.btbg },
  { text: 'HAT TRICK FOR ONE MAN', tag: 'BY ONE MAN', need: 3, n: (t) => t.top },
  { text: 'NEVER FALL BEHIND', tag: 'BEHIND', need: 0, n: (t) => t.x.down, hold: true },
];

/** What the three stars are for on this block. */
export const starText = (i: number): string[] => ['BEAT THEM', `BEAT THEM BY ${BY[i]}`, JOBS[i].text];

export function jobDone(i: number, t: Tally, over: boolean): boolean {
  const j = JOBS[i];
  return j.hold ? over && j.n(t) <= j.need : j.n(t) >= j.need;
}

/** The stars a finished game was worth, as bits: 1 beat them, 2 by plenty, 4 the job. */
export function starsWon(i: number, t: Tally): number {
  return (t.won ? 1 : 0) | (t.won && t.score[0] - t.score[1] >= BY[i] ? 2 : 0) | (jobDone(i, t, true) ? 4 : 0);
}
export const count = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);

export interface Raid {
  d: string;
  /** The block they want. */
  i: number;
  won?: boolean;
}
export interface TurfSave {
  /** Stars won on each block, as bits. */
  s: number[];
  /** How far along the star track has been paid. */
  got: number;
  /** The day the blocks last paid up. */
  paid?: string;
  raid?: Raid;
  /** Turf wars won, ever. */
  held: number;
}
export const noTurf = (): TurfSave => ({ s: [], got: 0, held: 0 });

/** A block's stars. (One that was taken before there were any has its first.) */
export const starsOf = (t: TurfSave | undefined, i: number, circuit: number) => (t?.s[i] || 0) | (i < circuit ? 1 : 0);
export function allStars(t: TurfSave | undefined, circuit: number): number {
  let n = 0;
  for (let i = 0; i < BLOCKS; i++) n += count(starsOf(t, i, circuit));
  return n;
}

// ---------------------------------------------------------------- the star track

export interface Mile {
  n: number;
  /** 0 a plain bag, 1 an elite one. */
  bag?: number;
  cash?: number;
}
export const MILES: Mile[] = [
  { n: 3, cash: 100 },
  { n: 6, bag: 0 },
  { n: 10, bag: 1 },
  { n: 15, bag: 0, cash: 250 },
  { n: 20, bag: 1, cash: 250 },
  { n: 25, bag: 0, cash: 500 },
  { n: 30, bag: 1, cash: 1500 },
];
export const mileText = (m: Mile) => [m.bag === undefined ? '' : kindName(m.bag), m.cash ? `$${m.cash}` : ''].filter(Boolean).join(' + ');

// ---------------------------------------------------------------- the cut

const dayNo = (d: string) => {
  const [y, m, k] = d.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, k) / 864e5);
};
/** They hold on to it for you this long. */
export const HOLD_DAYS = 3;
/** What one block's worth a day. */
export const cutOf = (i: number, stars: number) => 6 + 2 * i + 4 * stars;
export const dailyCut = (t: TurfSave | undefined, circuit: number) => {
  let n = 0;
  for (let i = 0; i < Math.min(BLOCKS, circuit); i++) n += cutOf(i, count(starsOf(t, i, circuit)));
  return n;
};
/** What's waiting to be picked up. (The first block you take pays the same night, so you know that it does.) */
export function takings(t: TurfSave | undefined, circuit: number, day: string): { days: number; cash: number } {
  if (circuit <= 0) return { days: 0, cash: 0 };
  const days = t?.paid ? Math.max(0, Math.min(HOLD_DAYS, dayNo(day) - dayNo(t.paid))) : 1;
  return { days, cash: days * dailyCut(t, circuit) };
}

// ---------------------------------------------------------------- turf wars

/** Whose block they're after tonight: nobody's until you run two, then somebody every night, never the same twice running. */
export function raidFor(day: string, id: string, circuit: number): number {
  const n = Math.min(BLOCKS, circuit);
  if (n < 2) return -1;
  const roll = (k: number) => {
    let s = 2166136261;
    for (const c of `${k}:${id}`) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
    s ^= s >>> 15;
    s = Math.imul(s, 0x5bd1e995) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) % n;
  };
  const d = dayNo(day);
  const i = roll(d);
  return i === roll(d - 1) ? (i + 1) % n : i;
}
/** They bring everybody: a step harder than they are at home. */
export const raidDiff = (i: number) => Math.min(3, STAGE_DIFF[i] + 1);
export const hardOf = (i: number, war: boolean) => Math.min(3, STAGE_HARD[i] + (war ? 0.35 : 0));
export const raidPay = (i: number) => 80 + 15 * i;
/** Every third one you win leaves a bag behind, every ninth an elite one. */
export const heldBag = (held: number): number | undefined => (held > 0 && held % 9 === 0 ? 1 : held > 0 && held % 3 === 0 ? 0 : undefined);
export const toHeldBag = (held: number) => 3 - (held % 3);
