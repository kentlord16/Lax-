// PASS THE PHONE: two to six of you, one phone, and everybody gets exactly the same shots. Highest score takes the round and
// sets the mark in the next one (whoever goes last has seen it all coming, so that's for whoever came last), and the phone
// remembers the best anybody's ever done on it.
// SIX DOWN goes round another way: you lay six shots out for whoever's next, they get in net and stop what they can, and then they
// lay six out for the one after. Everybody's shot once and been in net once by the time it's back where it started.
// Pure: whose go it is, who's in front, and what the last one owes. ui/round.ts and ui/roundsix.ts are what you see.
import { mulberry } from './data/teams';
import { SIX } from './six';

export type Game = 'barrage' | 'rapid' | 'six';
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
  'ten jumping jacks, and everybody counts',
  'does play-by-play for the whole next turn',
  'calls everybody CAPTAIN till the next round’s over',
  'does the winner’s celebration. With feeling',
  'fetches the snacks',
  'plays the next one standing on one leg',
  'does all the crowd noise for the next turn',
  'tells a joke. If nobody laughs, tells another',
  'gives the winner their seat',
  'says one nice thing about everybody here',
  'talks like a referee till the next round’s over',
  'plays the next one with their hands crossed',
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
  /** SIX DOWN: how many they've put past the next one, and how many of the last one's they stopped. (Not been yet: null.) */
  put?: number | null;
  kept?: number | null;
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
  /** SIX DOWN: what's in each half of everybody's score, and how good the stops were, for when it's level. */
  gone: (number | null)[];
  kept: (number | null)[];
  sharp: number[];
  /** Every six each of them's had tonight, and how each of those went: there's no keeping a weak spot quiet for long. */
  had: [string, string][][];

  constructor(pals: Pal[], game: Game, seed: number) {
    this.pals = pals;
    this.game = game;
    this.seed = seed;
    this.order = pals.map((_, i) => i);
    this.pts = pals.map(() => null);
    this.wins = pals.map(() => 0);
    this.gone = pals.map(() => null);
    this.kept = pals.map(() => null);
    this.sharp = pals.map(() => 0);
    this.had = pals.map(() => []);
  }

  /** How many times the phone's handed to somebody. (SIX DOWN's last six are for whoever laid the first.) */
  private get legs() {
    return this.order.length + (this.game === 'six' ? 1 : 0);
  }
  private who = (at: number) => (at < 0 || at >= this.legs ? -1 : this.order[at % this.order.length]);
  /** Whose go it is, and who's after that (-1: nobody). */
  get up() {
    return this.who(this.at);
  }
  get after() {
    return this.who(this.at + 1);
  }
  /** SIX DOWN: whose six it is they're about to have. */
  get by() {
    return this.who(this.at - 1);
  }
  get done() {
    return this.at >= this.legs;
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
    const row = (who: number, place: number): Row => ({ who, p: this.pts[who], place, ...(this.game === 'six' ? { put: this.gone[who], kept: this.kept[who] } : {}) });
    // (sort keeps the order they went in when it's level. In SIX DOWN it's the better stops that settle it)
    const l = been.sort((a, b) => this.pts[b]! - this.pts[a]! || this.sharp[b] - this.sharp[a]).map((who, i) => row(who, i + 1));
    return [...l, ...this.order.filter((i) => this.pts[i] === null).map((who) => row(who, 0))];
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

  /** SIX DOWN: whoever's up has had the last one's six. The ones they stopped are theirs, and the rest are whoever's they were. */
  faced(stops: number, sharp = 0): { who: number; by: number; stops: number; goals: number } {
    const { up: who, by } = this;
    const goals = SIX - stops;
    this.kept[who] = stops;
    this.sharp[who] = sharp;
    this.gone[by] = goals;
    for (const i of [who, by]) this.pts[i] = (this.gone[i] || 0) + (this.kept[i] || 0);
    // (it's back where it started: there's nobody left to lay any out for)
    if (this.after < 0) {
      this.at++;
      this.wins[this.table()[0].who]++;
    }
    return { who, by, stops, goals };
  }
  /** And they've laid six out for the next one, so it's over to them. */
  laid() {
    this.at++;
  }
  /** Level at the top, and it took the better stops to settle it. */
  get tight() {
    const [a, b] = this.table();
    return this.done && this.game === 'six' && a.p === b.p;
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
    this.gone = this.pals.map(() => null);
    this.kept = this.pals.map(() => null);
    this.sharp = this.pals.map(() => 0);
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
