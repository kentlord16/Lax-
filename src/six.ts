// SIX DOWN: six bottles stood along the crossbar, and six shots, laid out one by one by somebody who'd like every one of them
// to go in. In net there's either a friend (on the same phone, or on theirs, with the six on a link), or a keeper of ours, who
// has his habits and doesn't change them: the same shots always come out the same way, so he can be worked out. There's a new one
// every day, the same for everybody, and six goes at him.
// Pure: what the shots are and when they get there, what he does about them, what it was worth and what goes on a link.
// Barrage plays them (its `six`), game/sixview.ts and ui/six.ts are what it looks like.
import { Barrage, type Got, type Shot, STAND, meets, ringAt } from './barrage';
import { TEAMS, mulberry } from './data/teams';
import { THEIRS } from './data/masks';
import { daySeed } from './run';
import { DT, type S, type TeamDef } from './sim/types';

export const SIX = 6;
/** Goes at him before it's tomorrow. */
export const GOES = 6;
/** How far across the mouth of it a shot can go, and how low and high. */
export const WIDE = 2.7;
export const LOW = 0.5;
export const HIGH = 4.35;
/** This near one he's already had, and he's waiting for it. */
export const SAME = 1.55;

export type CardId = 'snap' | 'quick' | 'cross' | 'hop' | 'fake' | 'spin' | 'dive' | 'lob' | 'hot';
export interface Card {
  id: CardId;
  name: string;
  d: string;
  c: string;
}
/** The first you can have as many of as you like. One of each of the others. */
export const CARDS: Card[] = [
  { id: 'snap', name: 'SNAP SHOT', d: 'Straight in. As many of these as you like.', c: '#f2f3f6' },
  { id: 'quick', name: 'QUICK ONE', d: 'Right behind the last one, before there’s time to get set.', c: '#ffe14a' },
  { id: 'cross', name: 'ONE-TIMER', d: 'Across to somebody, and gone as it gets there.', c: '#38d6ff' },
  { id: 'hop', name: 'BOUNCER', d: 'Down at the floor, then up to where you put it.', c: '#ff9d2e' },
  { id: 'fake', name: 'FAKE', d: 'Looks like it’s going to the other side. It isn’t.', c: '#c65bff' },
  { id: 'spin', name: 'SPINNER', d: 'Looks wide of there, and bends in.', c: '#2bd6a0' },
  { id: 'dive', name: 'DIVER', d: 'Your man leaves his feet, and lets go right on top of the net.', c: '#ff5a48' },
  { id: 'lob', name: 'RAINBOW', d: 'Hangs up there, and drops in right behind your next one.', c: '#ff7ac2' },
  { id: 'hot', name: 'HOT ONE', d: 'Touch it and it’s in. Leave it alone and it’s nothing.', c: '#ff3a1e' },
];
export const cardOf = (k: CardId) => CARDS.find((c) => c.id === k)!;

/** One of the six: what it is, and where it goes (feet across, and up). */
export interface Aim {
  k: CardId;
  y: number;
  z: number;
}

const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const shuffled = <T>(l: readonly T[], r: () => number): T[] => {
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const r1 = (v: number) => Math.round(v * 10) / 10 + 0;
export const aimAt = (k: CardId, y: number, z: number): Aim => ({ k, y: r1(cl(y, -WIDE, WIDE)), z: r1(cl(z, LOW, HIGH)) });
/** Which of the ones before it he'd remember, if there's one: he won't be had twice in the same place. */
export const sameAs = (l: readonly (Aim | null)[], i: number) => l.findIndex((q, j) => j < i && !!q && !!l[i] && Math.hypot(q.y - l[i]!.y, q.z - l[i]!.z) < SAME);

// ------------------------------------------------------------ when they get there

/** How long its ring's up, how long it's in the air, and how long after the one before it gets there. */
const PACE: Record<CardId, [ring: number, fly: number, gap: number]> = {
  snap: [0.62, 0.42, 1.25],
  quick: [0.56, 0.36, 0.66],
  cross: [0.6, 0.4, 1.4],
  hop: [0.66, 0.56, 1.3],
  fake: [0.84, 0.38, 1.5],
  spin: [0.66, 0.6, 1.3],
  dive: [0.6, 0.17, 1.55],
  lob: [1.25, 1.1, 0.46],
  hot: [0.6, 0.42, 1.2],
};
/** Of a fake's ring, what's left of it once he's stopped pretending. */
const TRUE = 0.5;
const LEAD = 1.2;

/** The six as shots, in the order they get there. `pace`: how much of all that time there is (a person's a good deal quicker than ours). */
export function lay(l: readonly Aim[], seed = 1, pace = 1): Shot[] {
  const r = mulberry(seed >>> 0);
  const out: Shot[] = [];
  let t = LEAD;
  let lastBy = -1;
  // (each of them out of whose stick it comes is the same whatever's been swapped round it)
  const luck = l.map(() => [r(), r()]);
  // a rainbow's up there while the one after it's on its way (the last one of the six, while the one before it is)
  const order = l.map((_, i) => i);
  for (let i = 0; i < l.length - 1; i++) if (l[i].k === 'lob') (order[i] = i + 1), (order[i + 1] = i), i++;
  for (const i of order) {
    const q = l[i];
    const [ring, fly, gap] = PACE[q.k];
    const of = [6, 7, 8, 9, 10].filter((j) => j !== lastBy && (j < 10 || q.k === 'snap' || q.k === 'quick' || q.k === 'cross' || q.k === 'hop'));
    const by = (lastBy = of[Math.floor(luck[i][0] * of.length)]);
    t += (out.length ? gap : 0) * pace + (q.k === 'dive' && !out.length ? 0.4 : 0);
    const s: Shot = { id: i + 1, i, k: q.k === 'snap' || q.k === 'quick' || q.k === 'hot' ? 'set' : q.k, by, tell: t - ring * pace, rel: t - fly * Math.max(0.75, pace), at: t, y: q.y, z: q.z, from: null };
    if (q.k === 'hot') s.hot = true;
    else if (q.k === 'cross') {
      s.pass = s.rel - 0.5;
      const far = [6, 7, 8, 9].filter((j) => j !== by && Math.sign(STAND[j][1]) !== Math.sign(STAND[by][1]));
      s.via = far[Math.floor(luck[i][1] * far.length)];
    } else if (q.k === 'fake') {
      const sd = Math.sign(q.y || 1);
      s.lie = [cl(-q.y - (Math.abs(q.y) < 1.4 ? sd * 1.4 : 0), -WIDE, WIDE), cl(4.75 - q.z, 0.8, 4.1)];
      s.lieT = s.at - TRUE * pace;
      s.rel = Math.max(s.rel, s.lieT + 0.05);
    } else if (q.k === 'spin') s.bend = [cl(q.y - Math.sign(q.y || 1) * 3.4, -WIDE, WIDE), cl(q.z + (q.z > 2.4 ? -1 : 1), 0.8, 4.1)];
    else if (q.k === 'hop') s.bend = [q.y, 0.55];
    out.push(s);
  }
  return out;
}

// ------------------------------------------------------------ the keepers

/** What he's like: how soon he goes, how fast (feet a second) and how far off the middle of his stick he still gets to one. */
export interface Keeper {
  react: number;
  v: number;
  reach: number;
  /** Where he sets up. */
  y: number;
  z: number;
  /** How he is getting across, up and down. */
  across: number;
  up: number;
  down: number;
  /** Leans to where the last one went (1), or the other way (-1). */
  lean: number;
  /** Doesn't bother going back to the middle. */
  stays: boolean;
  /** Seconds he's behind with the first two, and with the last two. */
  cold: number;
  tired: number;
  /** And with each kind of shot: had by it every time (1), or knows exactly what it is (-1). */
  with: Partial<Record<CardId, 1 | -1>>;
}

/** Things they do. `say`: what goes in the book on him once you've found out. */
export interface Habit {
  id: string;
  say: string;
  /** What somebody might tell you about it beforehand. */
  word: string;
  do: (k: Keeper, r: () => number) => void;
}
const BACK: Habit[] = [
  { id: 'over', say: 'STANDS TOO FAR OVER', word: 'have a look at where he stands', do: (k, r) => (k.y = r() < 0.5 ? 1.15 : -1.15) },
  { id: 'high', say: 'HOLDS HIS STICK HIGH', word: 'he’s got his stick up round his ears', do: (k) => (k.z = 3.5) },
  { id: 'low', say: 'SITS DOWN ON IT', word: 'he’s half way to his knees before it’s left your stick', do: (k) => (k.z = 1.15) },
  { id: 'across', say: 'SLOW ACROSS', word: 'he’s no dancer', do: (k) => (k.across = 0.65) },
  { id: 'down', say: 'SLOW GETTING DOWN', word: 'his knees aren’t what they were', do: (k) => (k.down = 0.3) },
  { id: 'up', say: 'SLOW GETTING UP', word: 'he doesn’t like looking up', do: (k) => (k.up = 0.3) },
  { id: 'stays', say: 'STAYS WHERE HE LANDS', word: 'make him move, then make him move back', do: (k) => (k.stays = true) },
  { id: 'lean', say: 'LEANS WHERE THE LAST ONE WENT', word: 'he’s always thinking about the last one', do: (k) => (k.lean = 1) },
  { id: 'guess', say: 'GUESSES THE OTHER WAY', word: 'he thinks he knows what’s coming next', do: (k) => (k.lean = -1) },
  { id: 'cold', say: 'NEVER READY AT THE START', word: 'he takes a while to warm up', do: (k) => (k.cold = 0.15) },
  { id: 'tired', say: 'LEGS GO AT THE END', word: 'he’s had a long night', do: (k) => (k.tired = 0.15) },
];
/** Each kind of shot: what they say about somebody who's had by it, what they'd say beforehand, and about somebody who isn't. */
const FALLS: Record<Exclude<CardId, 'snap'>, [falls: string, word: string, reads: string]> = {
  quick: ['ADMIRES HIS OWN SAVES', 'he likes to enjoy a save', 'STRAIGHT BACK UP'],
  cross: ['WATCHES THE PASS', 'he’s a ball-watcher', 'READS THE PASS'],
  hop: ['STAYS DOWN FOR A BOUNCE', 'he can’t pick up a bounce', 'UP WITH THE BOUNCE'],
  fake: ['BITES ON FAKES', 'he’ll believe anything', 'NEVER BITES'],
  spin: ['CHASES A SPINNER', 'he goes where it looks like it’s going', 'READS THE SPIN'],
  dive: ['BACKS OFF FROM A DIVER', 'he doesn’t like company', 'STANDS UP TO A DIVER'],
  lob: ['LOOKS UP AT A RAINBOW', 'he loves a high one', 'NEVER LOOKS UP'],
  hot: ['CAN’T LEAVE A HOT ONE', 'he goes for everything', 'LEAVES THE HOT ONES'],
};
export const SPECIALS = Object.keys(FALLS) as Exclude<CardId, 'snap'>[];

/** Somebody to get past: which crew's goalie it is, what he's like, and what that's called. */
export interface Tonight {
  /** Which day it is since the first of them, from 1. */
  n: number;
  seed: number;
  crew: string;
  mask: number;
  /** 0 a sieve, 1, 2 a wall. */
  hard: number;
  k: Keeper;
  /** What's true of him, the ways past first. */
  book: { id: string; say: string; good: boolean }[];
  /** What they're saying about him. */
  word: string;
}
export const HARD = ['LEAKY', 'SOLID', 'A WALL'];
/** Monday's kind; it gets worse through the week, and Sunday's anybody's guess. */
const WEEK = [1, 0, 0, 1, 1, 2, 2];
const DAY0 = Date.UTC(2026, 11, 25);
/** '2026-12-26' (or without the noughts): which one that is. */
export function dayNo(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.max(1, Math.round((Date.UTC(y, m - 1, d) - DAY0) / 864e5));
}

/** How soon he goes, how many odd things there are about him, how many kinds of shot he's had by, and how many he isn't. */
export const LIKE = { v: 8, react: [0.505, 0.475, 0.445], odd: [2, 2, 2], falls: [4, 4, 4], reads: [1, 1, 2] };

/** A keeper out of a number. */
export function keeperOf(seed: number, hard = 1): Pick<Tonight, 'k' | 'book' | 'word'> {
  const r = mulberry(seed >>> 0);
  const k: Keeper = { react: LIKE.react[hard], v: LIKE.v, reach: 1.5, y: 0, z: 2.4, across: 1, up: 1, down: 1, lean: 0, stays: false, cold: 0, tired: 0, with: {} };
  const book: Tonight['book'] = [];
  const words: string[] = [];
  // one thing about how he stands or moves (two, if he's leaky), and never two that'd cancel out
  const odd: Record<string, string> = { high: 'low', low: 'high', lean: 'guess', guess: 'lean', stays: 'lean', down: 'low', up: 'high' };
  const l = shuffled(BACK, r);
  const got: Habit[] = [];
  for (const b of l) {
    if (got.length >= LIKE.odd[hard]) break;
    if (got.some((g) => odd[g.id] === b.id || odd[b.id] === g.id || (g.id === 'stays' && b.id === 'guess') || (b.id === 'stays' && g.id === 'guess'))) continue;
    got.push(b);
    b.do(k, r);
    book.push({ id: b.id, say: b.say, good: false });
    words.push(b.word);
  }
  // then what he makes of each of them: some he falls for, some he doesn't, and the rest it's up to you
  const c = shuffled(SPECIALS, r);
  const falls = LIKE.falls[hard];
  const reads = LIKE.reads[hard];
  c.slice(0, falls).forEach((id) => {
    k.with[id] = 1;
    book.push({ id, say: FALLS[id][0], good: false });
    words.push(FALLS[id][1]);
  });
  c.slice(falls, falls + reads).forEach((id) => {
    k.with[id] = -1;
    book.push({ id: 'no' + id, say: FALLS[id][2], good: true });
  });
  return { k, book, word: words[Math.floor(r() * words.length)] };
}

/** Round all ten crews' before anybody comes up again, in a different order every time. */
function whose(n: number): number {
  const N = TEAMS.length;
  const round = (b: number) => shuffled(TEAMS.map((_, i) => i), mulberry(((b + 1) * 7919) >>> 0));
  const b = Math.floor((n - 1) / N);
  const l = round(b);
  // (and not the same one two days on the trot)
  if (b && round(b - 1)[N - 1] === l[0]) [l[0], l[1]] = [l[1], l[0]];
  return l[(n - 1) % N];
}
/** Today's. */
export function tonights(day: string): Tonight {
  const n = dayNo(day);
  const seed = daySeed('six ' + n) || 1;
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const hard = wd ? WEEK[wd] : seed % 3;
  const t = TEAMS[whose(n)];
  return { n, seed, crew: t.id, mask: THEIRS[t.id] || 0, hard, ...keeperOf(seed, hard) };
}

/** NEXT MAN UP: whoever's stood behind him in the queue. The same ten in a different order every time, and they get no easier. */
export function inRow(seed: number, i: number): Tonight {
  const s = (Math.imul(seed ^ (i + 1), 2654435761) >>> 0) || 1;
  const hard = i < 2 ? 0 : i < 5 ? 1 : 2;
  const l = shuffled(TEAMS, mulberry((seed + Math.floor(i / TEAMS.length) * 131) >>> 0));
  const t = l[i % TEAMS.length];
  const q = keeperOf(s, hard);
  // (past the fifth of them they're all walls, and every one's a shade quicker than the last)
  q.k.react = Math.max(0.34, q.k.react - Math.max(0, i - 5) * 0.008);
  return { n: i + 1, seed: s, crew: t.id, mask: THEIRS[t.id] || 0, hard, ...q };
}

/** What became of one: in; stopped, but only just; or never any trouble. */
export type Mark = 'in' | 'near' | 'no';
export interface Tried {
  m: Mark;
  why: string;
  /** What that says about him: a line of his book. */
  tells?: string;
  /** Where his stick had got to when it arrived. */
  y: number;
  z: number;
}

/** Somebody in net that isn't you: moves along with the clock, and says what became of each one. */
export interface Stand {
  y: number;
  z: number;
  body: number;
  step(t: number, shots: readonly Shot[], kinds: readonly CardId[]): void;
  meet(q: Shot, k: CardId): Tried;
}

/** One of ours: his stick, and him behind it. */
export class Hands implements Stand {
  y: number;
  z: number;
  body: number;
  /** Where the ones he's had so far went. */
  private seen: [number, number][] = [];
  /** How far off each of them he was when he first saw it. */
  private off: number[] = [];
  /** The last one that came while he'd his eye on one hanging up there. */
  private missed = -1;
  constructor(readonly k: Keeper) {
    this.y = k.y;
    this.z = k.z;
    this.body = k.y * 0.5;
  }

  /** He's had one there. */
  private had = (q: Shot) => this.seen.some(([y, z]) => Math.hypot(y - q.y, z - q.z) < SAME);

  /** When he goes for this one: he's had by it, or he knows what it is, or it's down to how quick he is. */
  private from(q: Shot, k: CardId) {
    const { k: K } = this;
    const w = K.with[k] || 0;
    if (this.had(q)) return q.tell + 0.08;
    if (w === 1) return q.at - 0.05;
    if (w === -1) return q.tell + 0.06;
    return (q.lie ? q.lieT! - 0.1 : k === 'lob' ? q.at - 0.62 : q.tell) + K.react + (q.i! < 2 ? K.cold : q.i! > 3 ? K.tired : 0);
  }

  /** Where he wants it to be: null, and he's nothing to do. */
  private wants(t: number, shots: readonly Shot[], kinds: readonly CardId[]): { at: [number, number]; fast: number } | null {
    const { k: K } = this;
    const l = shots.filter((q) => !q.got && t >= Math.min(q.tell, q.pass ?? 9e9)).sort((a, b) => a.at - b.at);
    if (!l.length) return null;
    // the one that gets there first
    const q = l[0];
    const k = kinds[q.i!];
    const w = K.with[k] || 0;
    const rest = () => this.wants(t, shots.filter((o) => o !== q), kinds);
    // (unless there's one hanging up there and he can't take his eyes off it: under it he goes, till this one's on its way)
    const up = l.find((o) => kinds[o.i!] === 'lob');
    if (up && up !== q && K.with.lob === 1 && t < q.at - 0.16) {
      this.missed = q.i!;
      return { at: [up.y, up.z], fast: 1 };
    }
    if (q.hot) {
      // hands off, if he knows what's good for him; or he goes for it like any other
      if (w !== 1) return rest();
      return t < q.tell + K.react * 0.6 ? null : { at: [q.y, q.z], fast: 1.5 };
    }
    const from = this.from(q, k);
    if (t >= from) {
      const at: [number, number] = q.bend && w === 0 && !this.had(q) ? ringAt(q, t) : [q.y, q.z];
      return { at, fast: w === -1 || this.had(q) ? 2 : 1 };
    }
    // not yet. Here's what he's doing instead
    const i = q.i!;
    const late = t >= q.tell + K.react * 0.8;
    if (w === 1) {
      if (k === 'quick') return { at: [this.y, this.z], fast: 1 };
      if (k === 'cross' && t >= q.pass!) return { at: [K.y + Math.sign(STAND[q.via!][1]) * 0.4, K.z], fast: 1 };
      if (k === 'hop' && late) return { at: [q.y, 0.7], fast: 1 };
      if (k === 'fake' && late) return { at: q.lie!, fast: 1.2 };
      if (k === 'spin' && late) return { at: q.bend!, fast: 1 };
      if (k === 'dive' && t >= q.tell) return { at: [K.y - Math.sign(q.y) * 0.5, 1.6], fast: 1 };
    }
    if (q.lie && w === 0 && late && i >= 0) return { at: [K.y + (q.lie[0] - K.y) * 0.16, K.z], fast: 1 };
    return null;
  }

  step(t: number, shots: readonly Shot[], kinds: readonly CardId[]) {
    const { k: K } = this;
    for (const q of shots) if (this.off[q.i!] === undefined && t >= q.tell) this.off[q.i!] = Math.hypot(this.y - q.y, this.z - q.z);
    const w = this.wants(t, shots, kinds);
    const last = this.seen[this.seen.length - 1];
    let to: [number, number];
    let v = K.v;
    if (w) {
      to = w.at;
      v *= w.fast;
    } else if (K.stays) to = [this.y, this.z];
    else {
      to = [cl(K.y + (last ? Math.sign(last[0]) * K.lean * 1.3 : 0), -1.6, 1.6), K.z];
      v *= 1.1;
    }
    const go = (a: number, b: number, s: number) => a + cl(b - a, -s * DT, s * DT);
    const slow = w && w.fast < 2;
    this.y = go(this.y, to[0], v * (slow ? K.across : 1));
    this.z = go(this.z, to[1], v * (slow ? (to[1] > this.z ? K.up : K.down) : 1));
    this.body += cl((this.y * 0.5 - this.body) * (1 - Math.exp(-DT * 13)), -16 * DT, 16 * DT);
  }

  /** It's there: does he have it? And what there is to say about it. */
  meet(q: Shot, k: CardId): Tried {
    const { k: K } = this;
    const d = Math.hypot(this.y - q.y, this.z - q.z);
    const w = K.with[k] || 0;
    const had = this.had(q);
    const o = { y: this.y, z: this.z };
    const say = (m: Mark, why: string, tells?: string): Tried => {
      this.seen.push([q.y, q.z]);
      return { m, why, ...(tells ? { tells } : {}), ...o };
    };
    if (q.hot) {
      if (w === 1 && d < K.reach) return say('in', 'COULDN’T LEAVE IT ALONE', k);
      if (w === 0 && this.off[q.i!] < 1.5) return say('in', 'COULDN’T GET OUT OF THE WAY');
      return w === 1 ? say('near', 'WENT FOR IT, TOO FAR OFF', k) : say(w ? 'no' : 'near', 'LEFT IT ALONE', w ? 'nohot' : undefined);
    }
    const body = d > K.reach && meets(q, this.body);
    if (d > K.reach && !body) return say('in', ...this.why(q, k, w));
    if (had) return say('no', 'HE’D SEEN THAT ONE BEFORE');
    if (w === -1) return say('no', 'READ IT ALL THE WAY', 'no' + k);
    if (body) return say('near', 'OFF HIS SHOULDER');
    return d > 0.8 ? say('near', 'JUST GOT THERE') : say('no', w === 1 ? 'STRAIGHT AT HIM' : 'NO TROUBLE');
  }

  private why(q: Shot, k: CardId, w: number): [string, string?] {
    const { k: K } = this;
    const i = q.i!;
    if (w === 1) return [HAD[k], k];
    if (this.missed === i) return ['STILL LOOKING UP', 'lob'];
    if (K.cold && i < 2) return ['WASN’T READY', 'cold'];
    if (K.tired && i > 3) return ['HIS LEGS HAVE GONE', 'tired'];
    const n = this.seen.length;
    if (K.stays && n) return ['LEFT HIMSELF TOO FAR TO GO', 'stays'];
    if (K.lean && n) return K.lean > 0 ? ['STILL THINKING ABOUT THE LAST ONE', 'lean'] : ['GUESSED THE OTHER WAY', 'guess'];
    const dz = q.z - this.z;
    if (K.down < 1 && dz < -0.6) return ['TOO SLOW GETTING DOWN', 'down'];
    if (K.up < 1 && dz > 0.6) return ['TOO SLOW GETTING UP', 'up'];
    if (K.z > 3 && dz < 0) return ['STICK WAS UP IN THE AIR', 'high'];
    if (K.z < 1.5 && dz > 0) return ['HE WAS DOWN ALREADY', 'low'];
    if (K.y && Math.sign(q.y) !== Math.sign(K.y)) return ['STOOD TOO FAR OVER', 'over'];
    if (K.across < 1) return ['TOO SLOW ACROSS', 'across'];
    return [k === 'lob' ? 'TWO AT ONCE' : k === 'quick' ? 'TOO SOON FOR HIM' : 'PICKED HIS CORNER'];
  }
}
/** What there is to say when he's fallen for each of them. */
const HAD: Record<CardId, string> = {
  snap: '',
  quick: 'STILL ENJOYING THE LAST ONE',
  cross: 'STILL WATCHING THE PASS',
  hop: 'STAYED DOWN',
  fake: 'BIT ON IT',
  spin: 'WENT WHERE IT WASN’T',
  dive: 'BACKED OFF',
  lob: 'LOST IT UP THERE',
  hot: 'COULDN’T LEAVE IT ALONE',
};

/** Somebody's go at it played back: he gets to where he'd got to with each of them, when he did. */
export class Again implements Stand {
  y = 0;
  z = 2.3;
  body = 0;
  private from: [number, number] | null = null;
  constructor(readonly rec: readonly Tried[]) {}
  step(t: number, shots: readonly Shot[]) {
    const q = shots.filter((o) => !o.got).sort((a, b) => a.at - b.at)[0];
    const r = q && this.rec[q.i!];
    const u = q ? (t - (q.at - 0.36)) / 0.34 : -1;
    if (r && u > 0) {
      const [y, z] = (this.from ??= [this.y, this.z]);
      const e = cl(u) ** 2 * (3 - 2 * cl(u));
      this.y = y + (r.y - y) * e;
      this.z = z + (r.z - z) * e;
    } else {
      this.from = null;
      const k = 1 - Math.exp(-DT * 5);
      this.y -= this.y * k;
      this.z += (2.3 - this.z) * k;
    }
    this.body += cl((this.y * 0.5 - this.body) * (1 - Math.exp(-DT * 13)), -16 * DT, 16 * DT);
  }
  meet(q: Shot): Tried {
    this.from = null;
    return this.rec[q.i!];
  }
}

/** Six at him, start to finish. */
export function tryOn(l: readonly Aim[], k: Keeper, seed = 1): Tried[] {
  const shots = lay(l, seed);
  const kinds = l.map((q) => q.k);
  const H = new Hands(k);
  const out: Tried[] = [];
  const end = shots.reduce((m, q) => Math.max(m, q.at), 0) + 0.1;
  // (the very same steps SixNet takes, so what's worked out beforehand is what happens)
  for (let t = DT; t < end; t += DT) {
    H.step(t, shots, kinds);
    for (const q of shots)
      if (!q.got && t >= q.at) {
        out[q.i!] = H.meet(q, kinds[q.i!]);
        q.got = 'goal';
      }
  }
  return out;
}
export const downs = (l: readonly (Tried | undefined)[]) => l.filter((q) => q?.m === 'in').length;

// ------------------------------------------------------------ what's kept of it

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const put = (v: number, lo: number, step: number) => A64[cl(Math.round((v - lo) / step), 0, 63)];
const got = (c: string, lo: number, step: number) => Math.round((lo + A64.indexOf(c) * step) * 100) / 100;
/** Six of them in eighteen letters: what each is, how far across and how high. */
export const write = (l: readonly Aim[]) => l.map((q) => A64[CARDS.findIndex((c) => c.id === q.k)] + put(q.y, -WIDE, 0.1) + put(q.z, LOW, 0.1)).join('');
export function read(s: unknown): Aim[] | null {
  if (typeof s !== 'string' || !/^([A-I][A-Za-z0-9_-]{2}){6}$/.test(s)) return null;
  const l = Array.from({ length: SIX }, (_, i) => aimAt(CARDS[A64.indexOf(s[i * 3])].id, got(s[i * 3 + 1], -WIDE, 0.1), got(s[i * 3 + 2], LOW, 0.1)));
  // (one of each of them, bar the plain ones)
  const k = l.map((q) => q.k).filter((q) => q !== 'snap');
  return new Set(k).size === k.length ? l : null;
}
const MARK: Record<Mark, string> = { in: 'i', near: 'n', no: 'o' };
const MARKS: Record<string, Mark> = { i: 'in', n: 'near', o: 'no' };
/** What became of them, and where he'd got to with each. */
export const writeUp = (l: readonly (Tried | undefined)[]) => l.map((q) => (q ? MARK[q.m] + put(q.y, -4, 0.15) + put(q.z, 0, 0.1) : 'oaX')).join('');
export function readUp(s: unknown): Tried[] | null {
  if (typeof s !== 'string' || !/^([ino][A-Za-z0-9_-]{2}){6}$/.test(s)) return null;
  return Array.from({ length: SIX }, (_, i) => ({ m: MARKS[s[i * 3]], why: '', y: got(s[i * 3 + 1], -4, 0.15), z: got(s[i * 3 + 2], 0, 0.1) }));
}
/** Just how each of them went, one letter apiece. */
export const marks = (l: readonly (Tried | undefined)[]) => l.map((q) => (q ? MARK[q.m] : 'o')).join('');
export const markOf = (c: string): Mark => MARKS[c] || 'no';

/** Today's keeper, and how you've got on with them all. */
export interface SixSave {
  day: string;
  /** Every go at him so far: what they were, and what became of them. */
  goes: [string, string][];
  /** Which lines of his book you've found out. */
  told: string[];
  /** Days on the trot he's been had, the most there's been, and the last day of it. */
  st: number;
  best: number;
  last: number;
  /** How many of them you've had a go at, and how many goes it took with each you've got past. */
  n: number;
  in: number[];
  /** One after another: the one that's going, and the most there've been. */
  row?: Row;
  rowBest?: number;
}
/** NEXT MAN UP: every keeper you get by, there's another, and it's all out of the one lot of goes. */
export interface Row {
  seed: number;
  /** How many you've got by, and goes left. */
  had: number;
  left: number;
  /** And how it's going with this one. */
  goes: [string, string][];
  told: string[];
}
export const ROW_FROM = 8;
/** Goes you get back for each of them, and what he's worth. */
export const ROW_MORE = 4;
export const ROW_PAY = 25;
export const newRow = (seed: number): Row => ({ seed, had: 0, left: ROW_FROM, goes: [], told: [] });
export const noSix = (): SixSave => ({ day: '', goes: [], told: [], st: 0, best: 0, last: 0, n: 0, in: [0, 0, 0, 0, 0, 0] });
/** What it's worth to get all six by him, by how many goes that took; a bottle, if you never do; and a day on the trot. */
export const SOLVE_PAY = [200, 160, 130, 110, 90, 75];
export const DOWN_PAY = 10;
export const TROT_PAY = 10;
const ALL = 'iiiiii';
export const solved = (q: Pick<SixSave, 'goes'>) => q.goes.some((g) => g[1] === ALL);
export const spent = (q: Pick<SixSave, 'goes'>) => solved(q) || q.goes.length >= GOES;
export const bestOf = (q: Pick<SixSave, 'goes'>) => q.goes.reduce((m, g) => Math.max(m, [...g[1]].filter((c) => c === 'i').length), 0);
/** What each kind of shot's done against him: he falls for it, it's been in, it's been stopped, or he knows all about it. */
export function stamps(l: readonly Aim[][], r: readonly Tried[][]): Partial<Record<CardId, 'falls' | 'in' | 'out' | 'reads'>> {
  const out: Partial<Record<CardId, 'falls' | 'in' | 'out' | 'reads'>> = {};
  const rank = { falls: 3, reads: 3, in: 2, out: 1 };
  l.forEach((six, g) =>
    six.forEach((q, i) => {
      const t = r[g][i];
      if (q.k === 'snap' || !t) return;
      const v = t.tells === q.k ? 'falls' : t.tells === 'no' + q.k ? 'reads' : t.m === 'in' ? 'in' : 'out';
      const was = out[q.k];
      if (!was || rank[v] >= rank[was]) out[q.k] = v;
    }),
  );
  return out;
}

/** A go at today's onto the books. What it's found out about him, and what it's paid if that's the end of it. */
export function bankSix(q: SixSave, day: string, l: readonly Aim[], r: readonly Tried[]) {
  const n = dayNo(day);
  if (q.day !== day) Object.assign(q, { day, goes: [], told: [] });
  if (!q.goes.length) q.n++;
  q.goes.push([write(l), marks(r)]);
  const fresh = [...new Set(r.map((t) => t.tells).filter((t): t is string => !!t && !q.told.includes(t)))];
  q.told.push(...fresh);
  const lines: [string, number][] = [];
  const won = solved(q);
  const over = spent(q);
  if (won) {
    q.st = q.last === n - 1 ? q.st + 1 : 1;
    q.last = n;
    q.best = Math.max(q.best, q.st);
    q.in[q.goes.length - 1]++;
    lines.push([`ALL SIX IN ${q.goes.length}`, SOLVE_PAY[q.goes.length - 1]]);
    if (q.st > 1) lines.push([`${q.st} DAYS RUNNING`, TROT_PAY * Math.min(10, q.st)]);
  } else if (over) {
    q.st = 0;
    if (bestOf(q)) lines.push([`${bestOf(q)} DOWN`, DOWN_PAY * bestOf(q)]);
  }
  return { lines, fresh, won, over, down: downs(r), go: q.goes.length, best: false };
}
/** A go at whoever's up in the queue. By him, and it's the next one with a few more goes; out of them, and it's done. */
export function bankRow(q: SixSave, l: readonly Aim[], r: readonly Tried[]) {
  const R = q.row!;
  R.goes.push([write(l), marks(r)]);
  R.left--;
  const fresh = [...new Set(r.map((t) => t.tells).filter((t): t is string => !!t && !R.told.includes(t)))];
  R.told.push(...fresh);
  const down = downs(r);
  const won = down === SIX;
  const was = q.rowBest || 0;
  const lines: [string, number][] = [];
  if (won) {
    R.had++;
    R.left += ROW_MORE;
    q.rowBest = Math.max(was, R.had);
    lines.push([`${R.had} BEATEN`, ROW_PAY]);
  }
  return { lines, fresh, won, over: !won && R.left <= 0, down, go: R.goes.length, best: won && R.had > was && was > 0 };
}
/** He's done: on to the one behind him. */
export function nextUp(R: Row) {
  R.goes = [];
  R.told = [];
}
/** Days on the trot as they stand: they're gone if there was one missed. */
export const trot = (q: SixSave | undefined, day: string) => (q && q.last >= dayNo(day) - 1 ? q.st : 0);

/** What you send people: how it went, and nothing about how it was done. */
export const boast = (q: Pick<SixSave, 'goes'>, t: Pick<Tonight, 'n' | 'hard'>) =>
  [`SIX DOWN #${t.n} · ${HARD[t.hard]} · ${solved(q) ? q.goes.length : 'X'}/${GOES}`, ...q.goes.map((g) => [...g[1]].map((c) => ({ i: '🟩', n: '🟨', o: '⬛' })[c]).join(''))].join('\n');

/** One way past him, for somebody who never found one. The same every time it's asked. */
export function aWay(T: Pick<Tonight, 'k' | 'seed'>): Aim[] | null {
  const r = mulberry((T.seed ^ 0x6a7) >>> 0);
  const pick = <V>(l: readonly V[]) => l[Math.floor(r() * l.length)];
  const at: [number, number][] = [[-WIDE, HIGH], [WIDE, HIGH], [-WIDE, LOW], [WIDE, LOW], [-WIDE, 2.4], [WIDE, 2.4], [0, HIGH], [0, LOW]];
  const one = (l: readonly (Aim | null)[]) => {
    const k = pick(CARDS).id;
    const [y, z] = pick(at);
    return aimAt(k !== 'snap' && l.some((q) => q?.k === k) ? 'snap' : k, y + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6);
  };
  let l: Aim[] = [];
  while (l.length < SIX) l.push(one(l));
  let b = 0;
  for (let n = 0; n < 4000; n++) {
    const q: (Aim | null)[] = [...l];
    const j = Math.floor(r() * SIX);
    q[j] = null;
    q[j] = one(q);
    const s = downs(tryOn(q as Aim[], T.k, T.seed));
    if (s === SIX) return q as Aim[];
    if (s >= b || r() < 0.03) (l = q as Aim[]), (b = s);
  }
  return null;
}

// ------------------------------------------------------------ and on a floor

/** Seconds from the last of them to that being that. */
const TAIL = 1.1;

/** Barrage with somebody's six in it instead of waves, and a bottle for each of them. */
export class SixNet extends Barrage {
  /** Who it is in net: nobody, and it's you. */
  who: Stand | null = null;
  l: readonly Aim[] = [];
  /** What's become of each so far. */
  tried: (Tried | undefined)[] = [];
  /** How much time there is for everything. */
  pace = 1;
  idle = true;
  private kinds: CardId[] = [];
  queued: readonly Aim[] | null = null;
  private tail = -1;
  up = Array<boolean>(SIX).fill(true);

  constructor(seed: number, teams: [TeamDef, TeamDef], touch: boolean, who: Stand | null) {
    super(seed, teams, touch);
    this.who = who;
  }

  /** Whoever's in net stands there till there's something to stop. */
  stand(who: Stand | null) {
    this.who = who;
    this.up.fill(true);
    this.tried = [];
    this.idle = true;
    this.queued = null;
  }
  /** Off they go. */
  go(l: readonly Aim[], who: Stand | null) {
    this.stand(who);
    this.queued = l;
    this.pause = 0;
  }

  protected next() {
    const l = this.queued;
    if (!l) return;
    this.queued = null;
    this.idle = false;
    this.l = l;
    this.kinds = l.map((q) => q.k);
    this.t = 0;
    this.n = 1;
    this.total = l.length;
    this.done = this.row = this.best = this.saves = this.goals = this.score = 0;
    this.shots = lay(l, this.seed, this.pace);
    this.notes.push({ k: 'wave', n: 1, name: '', tip: '', hr: 0 });
  }
  protected goes(q: Shot) {
    return q.i!;
  }
  protected after() {}
  protected cleared() {
    this.tail = TAIL;
  }
  protected drive(aim: [number, number] | null) {
    const H = this.who;
    if (!H) return super.drive(aim);
    H.step(this.t, this.shots, this.kinds);
    this.y = H.y;
    this.z = H.z;
    this.body = H.body;
  }
  protected meet() {
    const H = this.who;
    if (!H) return super.meet();
    for (const q of this.shots) {
      if (q.got || this.t < q.at) continue;
      const r = H.meet(q, this.kinds[q.i!]);
      this.tried[q.i!] = r;
      if (r.m === 'in') this.beaten(q, !!q.hot);
      else this.saved(q, q.hot ? 'left' : /SHOULDER/.test(r.why) ? 'body' : r.m === 'no' ? 'catch' : 'block');
    }
  }
  protected saved(q: Shot, how: Got) {
    this.tried[q.i!] ??= { m: how === 'catch' || how === 'left' ? 'no' : 'near', why: '', y: this.y, z: this.z };
    super.saved(q, how);
  }
  protected beaten(q: Shot, boom: boolean) {
    this.tried[q.i!] ??= { m: 'in', why: '', y: this.y, z: this.z };
    super.beaten(q, boom);
  }
  step(s: S, aim: [number, number] | null) {
    const l = super.step(s, aim);
    if (this.tail > 0 && (this.tail -= DT) <= 0) {
      this.idle = true;
      l.push({ k: 'over' });
    }
    return l;
  }
}
