// PASS THE PHONE: two to six of you, one phone, and everybody gets exactly the same shots. Highest score takes the round and
// sets the mark in the next one (whoever goes last has seen it all coming, so that's for whoever came last), and the phone
// remembers the best anybody's ever done on it.
// Pure: whose go it is, who's in front, and what the last one owes. ui/round.ts is what you see.
import { mulberry } from './data/teams';

export type Game = 'barrage' | 'rapid';
export const LEAST = 2;
export const MOST = 6;
/** As long as a name gets. */
export const NAME_MAX = 10;

/** One of you: what they're called, and whose colours they're in ('mine' is your own crew). */
export interface Pal {
  n: string;
  t: string;
  /** What they've had explained to them already. */
  k?: Partial<Record<Game, string[]>>;
}
/** The best there's ever been on this phone. */
export interface HouseBest {
  n: string;
  p: number;
}
export type House = Partial<Record<Game, HouseBest>>;

/** What they're called till they say otherwise. */
export const NICKS = [
  'MOOSE', 'TURBO', 'BONES', 'PICKLES', 'DUTCH', 'WHEELS', 'BISCUIT', 'TANK', 'SPARKY', 'SOCKS', 'GOOSE', 'NUGGET',
  'LEFTY', 'BEANS', 'ROCKET', 'WAFFLES', 'SMOKEY', 'NOODLE', 'CHIEF', 'PEPPER', 'JONESY', 'TATER', 'MAVIS', 'BUCKETS',
];

/** Whose colours, in the order they're handed out: as unlike each other as the ten of them get. */
export const COLOURS = ['bulls', 'vipers', 'shift', 'rats', 'kings', 'ghosts', 'dogs', 'barn', 'wreck', 'synd'];

/** What being last costs you. Nothing that needs anything, and nothing anybody'd mind doing in front of their gran. */
export const OWES = [
  'ten star jumps, and everybody counts',
  'commentates the whole of the next go',
  'calls everybody CAPTAIN till the next round’s over',
  'does the winner’s celebration. With feeling',
  'fetches the snacks',
  'plays the next one stood on one leg',
  'does all the crowd noise for the next go',
  'tells a joke. If nobody laughs, tells another',
  'gives the winner their seat',
  'says one nice thing about everybody here',
  'talks like a referee till the next round’s over',
  'plays the next one with their thumbs swapped over',
  'five push-ups. Somebody else does the counting',
  'bows to the winner. Properly',
  'keeps a straight face for a whole minute',
  'does an impression of whoever came first',
  'gets everybody a drink',
  'sings the anthem of a country that doesn’t exist',
  'wears a sock on one hand till the next round’s over',
  'has to cheer for whoever’s up next, whatever happens',
  'gives the winner a nickname, and has to use it',
  'does their best goalie. Ten seconds, no net',
];

/** One of the lines on the board. */
export interface Row {
  who: number;
  /** Not been yet: null. */
  p: number | null;
  /** 1 for the best so far; the ones still to come have none. */
  place: number;
}

export class Round {
  readonly pals: Pal[];
  game: Game;
  seed: number;
  /** Who goes when. */
  order: number[];
  /** How many have been. */
  at = 0;
  pts: (number | null)[];
  /** Rounds won tonight, and which one this is. */
  wins: number[];
  n = 1;

  constructor(pals: Pal[], game: Game, seed: number) {
    this.pals = pals;
    this.game = game;
    this.seed = seed;
    this.order = pals.map((_, i) => i);
    this.pts = pals.map(() => null);
    this.wins = pals.map(() => 0);
  }

  /** Whose go it is, and who's after that (-1: nobody). */
  get up() {
    return this.order[this.at] ?? -1;
  }
  get after() {
    return this.order[this.at + 1] ?? -1;
  }
  get done() {
    return this.at >= this.order.length;
  }
  /** What there is to beat. */
  get lead(): { who: number; p: number } | null {
    const t = this.table()[0];
    return t && t.p !== null ? { who: t.who, p: t.p } : null;
  }

  /** The board: best first, then the ones still to come in the order they're going. You have to beat it, not match it, so level
   *  goes to whoever did it first. */
  table(): Row[] {
    const been = this.order.filter((i) => this.pts[i] !== null);
    // (sort keeps the order they went in when it's level)
    const l = been.sort((a, b) => this.pts[b]! - this.pts[a]!).map((who, i): Row => ({ who, p: this.pts[who], place: i + 1 }));
    return [...l, ...this.order.filter((i) => this.pts[i] === null).map((who): Row => ({ who, p: null, place: 0 }))];
  }

  /** He's had his go. Where that puts him, out of how many, and who he's gone past to be in front (-1: he hasn't, or there was nobody). */
  put(p: number): { who: number; place: number; of: number; past: number } {
    const who = this.up;
    const was = this.lead;
    this.pts[who] = p;
    this.at++;
    const place = this.table().find((r) => r.who === who)!.place;
    if (this.done) this.wins[this.table()[0].who]++;
    return { who, place, of: this.at, past: was && place === 1 ? was.who : -1 };
  }

  get winner() {
    return this.done ? this.table()[0].who : -1;
  }
  get last() {
    return this.done ? this.table()[this.order.length - 1].who : -1;
  }
  /** Who's had the most rounds tonight, if it's anybody on his own. */
  get king() {
    const m = Math.max(...this.wins);
    const l = this.wins.flatMap((w, i) => (w === m ? [i] : []));
    return m > 0 && l.length === 1 ? l[0] : -1;
  }

  /** And again: whoever won goes first, and whoever was last goes last, with everybody else's to learn from. */
  again(seed: number, game = this.game) {
    if (this.done) this.order = this.table().map((r) => r.who);
    this.pts = this.pals.map(() => null);
    this.at = 0;
    this.seed = seed;
    this.game = game;
    this.n++;
  }
}

/** What the last one owes: never the same one twice in a row. */
export function owes(seed: number, n: number): string {
  const r = mulberry((seed ^ 0x0e5) >>> 0);
  const l = OWES.map((q) => [r(), q] as const).sort((a, b) => a[0] - b[0]);
  return l[((n % l.length) + l.length) % l.length][1];
}

/** A name fit to go on the board. */
export const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim().toUpperCase();

/** Somebody else: a name nobody's got, in colours nobody's in. */
export function newPal(l: Pal[], r: () => number = Math.random): Pal {
  const names = NICKS.filter((n) => !l.some((p) => p.n === n));
  const t = COLOURS.find((c) => !l.some((p) => p.t === c)) ?? COLOURS[0];
  return { n: names[Math.floor(r() * names.length)] ?? `PLAYER ${l.length + 1}`, t };
}

/** The next colours along that nobody else has on (`mine` is only for one of you). */
export function nextColours(l: Pal[], i: number): string {
  const all = ['mine', ...COLOURS];
  const at = all.indexOf(l[i].t);
  for (let k = 1; k <= all.length; k++) {
    const t = all[(at + k) % all.length];
    if (!l.some((p, j) => j !== i && p.t === t)) return t;
  }
  return l[i].t;
}

/** Whoever's left over to shoot at you: nobody plays against their own colours. */
export function theirs(l: Pal[], seed: number): string {
  const free = COLOURS.filter((c) => !l.some((p) => p.t === c));
  return free[(seed >>> 4) % free.length];
}

/** A score onto the phone. True if it's the best there's been. */
export function bankHouse(h: House, game: Game, n: string, p: number): boolean {
  const was = h[game];
  if (!p || (was && was.p >= p)) return false;
  h[game] = { n, p };
  return true;
}
