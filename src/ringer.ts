// THE RINGER. Crews come up a man short and ring you: one night in their colours, only ever your own man, and three things
// their captain wants off you. Do them and he trusts you more, and the more people trust you the better the crews that ring.
// Pure: who's calling, what for, what it's worth, and who's in the six.
import { RINGERS } from './data/ringers';
import { TEAMS, mulberry, overall } from './data/teams';
import { LETTERS, type Mark } from './grade';
import type { MatchResult } from './game/match';
import type { PlayerDef, TeamDef } from './sim/types';
import { mouthOf } from './talk';

/** Seconds a quarter on one of these: they're a man short, not a season. */
export const RING_Q = 60;

/** Something a captain might ask for: goals, assists, points, hits, takeaways, loose balls, the draws, their man kept off the
 *  sheet, or a goal for himself. */
export type AskId = 'goal' | 'dish' | 'pts' | 'hit' | 'rob' | 'lb' | 'draw' | 'shut' | 'star';

/** What it's counted from: you, everybody, both sides, and what's been marked down for you. */
export interface AskView {
  me: number;
  /** Their captain (the crew you're with) and the other lot's, as places in `stats`. */
  cap: number;
  foe: number;
  stats: MatchResult['stats'];
  fo: [number, number];
  did?: Partial<Record<Mark, number>>;
}
export interface Ask {
  text: (n: number, who: string) => string;
  /** Short, for the glass: "GOALS 1/2". */
  tag: string;
  n: (v: AskView) => number;
  /** How many, by how hard the game is. */
  need: [number, number, number, number];
  /** It's kept to rather than got to: only settled at the end. */
  hold?: boolean;
}
export const ASKS: Record<AskId, Ask> = {
  goal: { text: (n) => (n > 1 ? `SCORE ${['', '', 'TWO', 'THREE', 'FOUR'][n]}` : 'SCORE ONE'), tag: 'GOALS', n: (v) => v.stats[v.me].g, need: [2, 1, 1, 1] },
  dish: { text: (n) => (n > 1 ? `SET UP ${['', '', 'TWO', 'THREE'][n]}` : 'SET ONE UP'), tag: 'ASSISTS', n: (v) => v.stats[v.me].a, need: [2, 1, 1, 1] },
  pts: { text: (n) => `${n} POINTS, GOALS OR ASSISTS`, tag: 'POINTS', n: (v) => v.stats[v.me].g + v.stats[v.me].a, need: [3, 2, 2, 2] },
  hit: { text: (n) => `LAND ${n} HITS`, tag: 'HITS', n: (v) => v.stats[v.me].hit, need: [3, 3, 3, 3] },
  rob: { text: (n) => `TAKE IT OFF THEM ${n} TIMES`, tag: 'TAKEAWAYS', n: (v) => v.stats[v.me].ta, need: [4, 3, 2, 2] },
  lb: { text: (n) => `${n} LOOSE BALLS`, tag: 'LOOSE BALLS', n: (v) => v.stats[v.me].lb, need: [4, 3, 3, 3] },
  draw: { text: () => 'WIN MOST OF THE DRAWS', tag: 'DRAWS UP', n: (v) => v.fo[0] - v.fo[1], need: [1, 1, 1, 1], hold: true },
  shut: { text: (_, who) => `KEEP ${who} OFF THE SHEET`, tag: 'HIS GOALS', n: (v) => v.stats[v.foe].g, need: [0, 0, 0, 0], hold: true },
  star: { text: (n, who) => `GET ${who} ${n > 1 ? 'TWO' : 'A GOAL'}`, tag: 'HIS GOALS', n: (v) => v.stats[v.cap].g, need: [2, 1, 1, 1] },
};

export interface Call {
  /** Which one this is, ever: it's what everything else about it is rolled from. */
  n: number;
  crew: string;
  foe: string;
  arena: number;
  diff: number;
  ask: AskId;
  need: number;
  /** The letter he wants to see, as a place in LETTERS. */
  want: number;
  /** For all three; each one's worth a third. */
  pay: number;
}

export interface RingSave {
  /** How far each crew's got with trusting you, and which steps of that they've made good on. */
  trust: Record<string, number>;
  got: Record<string, number>;
  /** Whoever's on the phone. */
  calls: Call[];
  n: number;
  /** The day it was last played, and how many times: the first few count double. */
  d?: string;
  t: number;
  /** All of them, ever: nights, wins, and nights that got all three. */
  gp: number;
  w: number;
  clean: number;
  /** The last day each of their captains turned out for you. */
  owed?: Record<string, string>;
  /** The last day you let all three of them ring out for nothing. */
  off?: string;
}
export const newRing = (): RingSave => ({ trust: {}, got: {}, calls: [], n: 0, t: 0, gp: 0, w: 0, clean: 0 });

export const ON_HOLD = 3;
/** Fresh legs: this many a day count double. */
export const FRESH = 3;
/** What it takes to be trusted, a step at a time, and what they call you once you are. */
export const STEPS = [3, 8, 15, 25];
export const RANKS = ['STRANGER', 'KNOWN FACE', 'REGULAR', 'ONE OF THEM', 'FAMILY'];
/** Which step that is, 0..4. */
export const stepAt = (pts: number) => STEPS.filter((s) => pts >= s).length;
/** How far through it, 0..1 (1 once there's nowhere further to go). */
export function stepPart(pts: number): number {
  const i = stepAt(pts);
  if (i >= STEPS.length) return 1;
  const lo = STEPS[i - 1] ?? 0;
  return (pts - lo) / (STEPS[i] - lo);
}

/** Word gets about: everybody's trust put together is who else has heard of you. */
export const word = (R: RingSave) => Object.values(R.trust).reduce((n, v) => n + v, 0);
const HEARD = [0, 0, 0, 5, 10, 17, 26, 37, 50, 66];
/** How many of the ten have your number. */
export const heard = (w: number) => HEARD.filter((x) => w >= x).length;
/** The next crew to hear about you, and how much more word it takes. */
export function nextCrew(w: number): { id: string; left: number } | null {
  const i = heard(w);
  return i < HEARD.length ? { id: TEAMS[i].id, left: HEARD[i] - w } : null;
}

const hash = (s: string) => {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
};
const WANT = [7, 7, 7, 8, 8, 8, 9, 9, 9, 10];
const DIFF = [0, 0, 1, 1, 1, 1, 1, 2, 2, 2];

/** Call number `n`, from somebody who isn't on the phone already. */
export function ringUp(R: RingSave, n: number, seed: string, floors = 6): Call {
  const r = mulberry(hash(seed + ':' + n));
  const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const known = heard(word(R));
  const busy = new Set(R.calls.map((c) => c.crew));
  const free = TEAMS.slice(0, known).filter((t) => !busy.has(t.id));
  // whoever's only just heard of you is keen; after that it's whoever's nearest to making you one of theirs
  const heat = (t: TeamDef) => {
    const p = R.trust[t.id] || 0;
    return (p ? 1 + stepPart(p) : TEAMS.indexOf(t) === known - 1 ? 4 : 1.6) * (stepAt(p) >= STEPS.length ? 0.5 : 1);
  };
  let k = r() * free.reduce((a, t) => a + heat(t), 0);
  const crew = free.find((t) => (k -= heat(t)) <= 0) || free[free.length - 1];
  const i = TEAMS.indexOf(crew);
  // somebody about as good as they are
  const near = TEAMS.filter((t, j) => j !== i && Math.abs(j - i) <= 3 && j <= known + 1);
  const foe = pick(near);
  const lvl = stepAt(R.trust[crew.id] || 0);
  const diff = Math.min(3, DIFF[i] + (lvl >= 3 ? 1 : 0));
  const ask = pick(Object.keys(RINGERS[crew.id].ask) as AskId[]);
  return { n, crew: crew.id, foe: foe.id, arena: Math.floor(r() * floors), diff, ask, need: ASKS[ask].need[diff], want: Math.min(LETTERS.length - 2, WANT[i] + (lvl >= 4 ? 1 : 0)), pay: 60 + i * 15 + lvl * 15 };
}
/** Three on the phone at all times. True if anybody new's rung. */
export function fillCalls(R: RingSave, seed: string): boolean {
  let any = false;
  while (R.calls.length < ON_HOLD) {
    R.calls.push(ringUp(R, R.n++, seed));
    any = true;
  }
  return any;
}
/** How many of today's still count double. */
export const freshLeft = (R: RingSave | undefined, day: string) => (R?.d === day ? Math.max(0, FRESH - R.t) : FRESH);

// ---------------------------------------------------------------- who's in the six

/** Their crew with you in it: in for whichever runner they'll miss the least, in their kit, with your own name and number. */
export function ringTeam(crew: TeamDef, me: PlayerDef): { t: TeamDef; slot: number } {
  const star = mouthOf(crew);
  let slot = -1;
  for (let k = 0; k < 5; k++) if (k !== star && (slot < 0 || overall(crew.roster[k]) < overall(crew.roster[slot]))) slot = k;
  const roster = crew.roster.map((p, k) => (k === slot ? me : p.num === me.num ? { ...p, num: (p.num % 98) + 1 } : p));
  return { t: { ...crew, roster, cap: crew.roster[star].id }, slot };
}
/** The other way about: one of their captains in your six for a night, for whoever's weakest (never you). */
export function guestTeam(mine: TeamDef, him: PlayerDef, me: number): { t: TeamDef; slot: number } {
  let slot = -1;
  for (let k = 0; k < 5; k++) if (k !== me && (slot < 0 || overall(mine.roster[k]) < overall(mine.roster[slot]))) slot = k;
  const num = mine.roster.some((p, k) => k !== slot && p.num === him.num) ? (him.num % 98) + 1 : him.num;
  return { t: { ...mine, cap: mine.roster[me].id, roster: mine.roster.map((p, k) => (k === slot ? { ...him, num } : p)) }, slot };
}

// ---------------------------------------------------------------- how it went

export const viewOf = (r: Pick<MatchResult, 'stats' | 'ts'>, me: number, crew: TeamDef, foe: TeamDef, did?: AskView['did']): AskView => ({ me, cap: mouthOf(crew), foe: 6 + mouthOf(foe), stats: r.stats, fo: [r.ts[0].fo, r.ts[1].fo], did });
export const askMet = (a: AskId, need: number, v: AskView) => (a === 'shut' ? ASKS.shut.n(v) <= need : ASKS[a].n(v) >= need);

/** The three of them: the letter, the job, the win. */
export function stars(c: Call, at: number, job: boolean, won: boolean): [boolean, boolean, boolean] {
  return [at >= c.want, job, won];
}
/** What he makes of it. */
export type Mood = 'rave' | 'fine' | 'meh' | 'bad';
export const moodAt = (c: Call, at: number): Mood => (at >= Math.max(10, c.want + 1) ? 'rave' : at >= c.want ? 'fine' : at >= 5 ? 'meh' : 'bad');

export interface RingGain {
  call: Call;
  stars: [boolean, boolean, boolean];
  at: number;
  mood: Mood;
  /** Trust, before and after, and whether tonight counted double. */
  was: number;
  now: number;
  dbl: boolean;
  /** Steps it went past (1..4). */
  up: number[];
  /** Crews who've now heard of you. */
  new: string[];
}
/** Put it in the book. A dreadful night costs you a bit of it, though never a step you've already made. */
export function bankCall(R: RingSave, c: Call, day: string, at: number, job: boolean, won: boolean): RingGain {
  const s = stars(c, at, job, won);
  const n = s.filter(Boolean).length;
  const dbl = freshLeft(R, day) > 0;
  if (R.d !== day) {
    R.d = day;
    R.t = 0;
  }
  R.t++;
  R.gp++;
  if (won) R.w++;
  if (n === 3) R.clean++;
  const was = R.trust[c.crew] || 0;
  const w0 = heard(word(R));
  const mood = moodAt(c, at);
  const floor = STEPS[stepAt(was) - 1] ?? 0;
  const now = n ? was + n * (dbl ? 2 : 1) : mood === 'bad' ? Math.max(floor, was - 1) : was;
  R.trust[c.crew] = now;
  R.calls = R.calls.filter((q) => q.n !== c.n);
  const up: number[] = [];
  for (let k = (R.got[c.crew] || 0) + 1; k <= stepAt(now); k++) up.push(k);
  if (up.length) R.got[c.crew] = up[up.length - 1];
  return { call: c, stars: s, at, mood, was, now, dbl, up, new: TEAMS.slice(w0, heard(word(R))).map((t) => t.id) };
}

/** What each step's worth: money, something of theirs to wear, an elite bag and a favour owed, and a lot more money. */
export const stepCash = (i: number, step: number) => [0, 60 + i * 15, 0, 100 + i * 20, 300 + i * 50][step];
/** Their captain'll turn out for you once you're one of theirs: once a day. */
export const owes = (R: RingSave | undefined, crew: string) => !!R && stepAt(R.trust[crew] || 0) >= 3;
export const owesNow = (R: RingSave | undefined, crew: string, day: string) => owes(R, crew) && R!.owed?.[crew] !== day;

// ---------------------------------------------------------------- what he says

const turn = (l: string[], i: number) => l[((i % l.length) + l.length) % l.length];
export const openLine = (c: Call) => turn(RINGERS[c.crew].open, c.n + c.arena);
export const askLine = (c: Call, foe: string) => (RINGERS[c.crew].ask[c.ask] || '').replace('{foe}', foe);
export const moodLine = (c: Call, m: Mood) => turn(RINGERS[c.crew][m], c.n);
export const upLine = (crew: string, step: number) => RINGERS[crew].up[step - 1];
