// GEAR BAGS. Your first, fourth and eighth win of the day each leave one (so do some BLOCK PARTY nights). Give it three
// taps: any of them can turn it into a better bag. What's inside is something to wear, a head start for one of your
// players, or cash. They're only ever earned, never sold. Pure: the store keeps the bags and hands out what's in them.
import type { Gear, Rar } from './data/gear';
import { GEAR } from './data/gear';

/** The wins of the day that leave a bag. */
export const BAG_WINS = [1, 4, 8];
export const TAPS = 3;
export const BAG_NAMES = ['STREET BAG', 'PRO BAG', 'ELITE BAG', 'LEGEND BAG'];
/** How often a plain bag ends up as each kind, out of a hundred. */
export const ODDS = [38, 34, 21, 7];
/** The three sorts there are to earn: a plain one, one that's elite before it's touched (and may be better), and the gold one itself. */
export const kindTier = (kind = 0): Rar => ([0, 2, 3] as const)[kind] ?? 0;
export const kindName = (kind = 0) => ['GEAR BAG', 'ELITE BAG', 'LEGEND BAG'][kind] ?? 'GEAR BAG';
/** How often an elite one turns out to be a legend, out of a hundred. */
const BETTER = 26;
/** After this many plain-looking bags in a row, the next is at least elite. */
export const DRY = 4;

export type BagItem = { k: 'gear'; g: Gear } | { k: 'cash'; v: number } | { k: 'xp'; v: number; slot: number };

export interface Bag {
  /** What it looks like on the floor, and what it turns into. */
  from: Rar;
  tier: Rar;
  /** Which taps change it. */
  ups: boolean[];
  item: BagItem;
  /** There's always a bit of cash in the side pocket. */
  cash: number;
}

export interface DayWins {
  d: string;
  n: number;
}

/** Count a win: is there a bag for it? */
export function countWin(w: DayWins | undefined, day: string): { w: DayWins; bag: boolean } {
  const n = (w?.d === day ? w.n : 0) + 1;
  return { w: { d: day, n }, bag: BAG_WINS.includes(n) };
}
/** Wins to go until today's next bag; 0 if there are none left. */
export function toNextBag(w: DayWins | undefined, day: string): number {
  const n = w?.d === day ? w.n : 0;
  return (BAG_WINS.find((k) => k > n) ?? n) - n;
}

const CASH: [number, number][] = [[30, 60], [60, 110], [120, 200], [300, 500]];
const JUST_CASH: [number, number][] = [[90, 140], [180, 260], [380, 520], [900, 1200]];
const round5 = (v: number) => Math.round(v / 5) * 5;
const between = (r: () => number, [a, b]: [number, number]) => round5(a + r() * (b - a));

/** What this one's going to be. `kind`: see `kindTier`; `dry` is how many have gone by without anything better than a pro. */
export function rollBag(r: () => number, kind: number, own: (g: Gear) => boolean, dry = 0): Bag {
  const from = kindTier(kind);
  let tier: Rar;
  if (kind) tier = from === 3 || r() * 100 < BETTER ? 3 : 2;
  else {
    let q = r() * 100;
    let t = 0;
    while (t < 3 && q >= ODDS[t]) q -= ODDS[t++];
    if (dry >= DRY) t = Math.max(2, t);
    tier = t as Rar;
  }
  // which of the three taps do it
  const ups = [false, false, false];
  for (let left = tier - from; left > 0; ) {
    const i = Math.floor(r() * TAPS);
    if (!ups[i]) {
      ups[i] = true;
      left--;
    }
  }
  return { from, tier, ups, item: fill(r, tier, own), cash: between(r, CASH[tier]) };
}

function fill(r: () => number, tier: Rar, own: (g: Gear) => boolean): BagItem {
  const left = GEAR.filter((g) => g.from === 'bag' && !own(g));
  const pick = (rar: number) => {
    const l = left.filter((g) => g.r === rar);
    return l.length ? l[Math.floor(r() * l.length)] : null;
  };
  // a street bag is mostly a leg up for somebody in the crew
  if (tier === 0 || (tier === 1 && r() < 0.25)) return r() < 0.72 ? { k: 'xp', v: between(r, tier ? [120, 170] : [60, 110]), slot: Math.floor(r() * 6) } : { k: 'cash', v: between(r, JUST_CASH[tier]) };
  // nothing left on that rail: one down, then one up, then money
  const g = pick(tier) || pick(tier - 1) || (tier < 3 ? pick(tier + 1) : null) || pick(1);
  return g ? { k: 'gear', g } : { k: 'cash', v: between(r, JUST_CASH[tier]) };
}
