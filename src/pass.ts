// The Street Pass: a free track that runs a calendar month. Every finished game pays XP; every 100 XP
// is a tier, and each tier pays something (cash, a shot trail, a stick head, a goal celly). Three of them
// are the month's own: a ball, a trail and, at the very end, a hat (season.ts). Past the last tier, every
// 150 XP pays $100. Pure: the store banks it, the UI shows it.
import type { Rar } from './data/gear';
import { AT, LOOT_MAX, LOOT_XP, monthOf } from './season';

export type Reward = { k: 'cash'; v: number } | { k: 'trail' | 'head' | 'celly' | 'ball' | 'top'; id: string };

export const PASS_TIERS = 30;
export const TIER_XP = 100;
export const BONUS_XP = 150;
export const BONUS_CASH = 100;
/** Something you've already got turns into a bag: the better the thing, the better the bag (its kind, see bag.ts). */
export const bagFor = (r: Rar) => (r > 2 ? 2 : r > 1 ? 1 : 0);

const c = (v: number): Reward => ({ k: 'cash', v });
const t = (id: string): Reward => ({ k: 'trail', id });
const hd = (id: string): Reward => ({ k: 'head', id });
const ce = (id: string): Reward => ({ k: 'celly', id });

/** What every month has in common; null is where its own things go. */
const TRACK: (Reward | null)[] = [
  c(50), t('ember'), c(75), hd('onyx'), ce('heli'),
  null, t('frost'), hd('ice'), c(100), ce('spin'),
  t('venom'), c(125), hd('neon'), ce('slide'), null,
  t('smoke'), hd('blood'), c(150), ce('shush'), t('royal'),
  c(175), hd('camo'), ce('bow'), c(200), t('gold'),
  hd('gold'), t('prism'), ce('axe'), c(300), null,
];

/** The track in month `m` ('2026-12'): tier n (1-based) pays number n - 1. */
export function rewardsFor(m: string): Reward[] {
  const M = monthOf(m);
  const own: Record<number, Reward> = { [AT.ball]: { k: 'ball', id: M.ball }, [AT.trail]: t(M.trail), [AT.hat]: { k: 'top', id: M.hat } };
  return TRACK.map((r, i) => r || own[i + 1]);
}
/** The tier something's at in month `m`; 0 if that month hasn't got it. */
export const tierWith = (k: string, id: string, m: string) => rewardsFor(m).findIndex((r) => r.k === k && 'id' in r && r.id === id) + 1;

export function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Whole days left in the month `now` is in (the last day counts as one). */
export function daysLeft(now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86400000));
}

/** Tiers reached with this much XP (0..PASS_TIERS). */
export const tierOf = (xp: number) => Math.min(PASS_TIERS, Math.floor(xp / TIER_XP));

/** Bonus payouts banked past the last tier. */
export const bonusOf = (xp: number) => Math.max(0, Math.floor((xp - PASS_TIERS * TIER_XP) / BONUS_XP));

/** Progress toward the next tier (or the next bonus), 0..1. */
export function tierProgress(xp: number) {
  const end = PASS_TIERS * TIER_XP;
  if (xp < end) return (xp % TIER_XP) / TIER_XP;
  return ((xp - end) % BONUS_XP) / BONUS_XP;
}

export interface XpIn {
  won: boolean;
  /** Quarter length in seconds (a shootout passes 30). */
  qLen: number;
  goals: number;
  online?: boolean;
  bounties?: number;
  trophies?: number;
  /** First finished game of the day. */
  first?: boolean;
  /** Double XP from a watched ad. */
  boost?: boolean;
  /** Clutch Moments and other short runs: a flat amount instead. */
  flat?: number;
  /** What got knocked loose and picked up: how many, and what this month calls them. */
  loot?: { n: number; name: string };
}

/** The XP lines for a finished game. Longer games pay more, so short modes can't be farmed. */
export function xpFor(x: XpIn): [string, number][] {
  const L: [string, number][] = [];
  if (x.flat !== undefined) L.push(['PLAYED', x.flat]);
  else {
    L.push(['PLAYED', Math.round(20 + 25 * Math.min(1.5, x.qLen / 90))]);
    if (x.won) L.push(['WIN', 25]);
    if (x.goals > 0) L.push(['GOALS', Math.min(24, x.goals * 4)]);
    if (x.online) L.push(['ONLINE', 10]);
  }
  if (x.loot && x.loot.n > 0) L.push([`${x.loot.n} ${x.loot.name}`, Math.min(LOOT_MAX, x.loot.n) * LOOT_XP]);
  if (x.first) L.push(['FIRST GAME TODAY', 30]);
  if (x.bounties) L.push(['BOUNTIES', 20 * x.bounties]);
  if (x.trophies) L.push(['TROPHIES', 15 * x.trophies]);
  if (x.boost) {
    const sum = L.reduce((n, l) => n + l[1], 0);
    L.push(['2X BOOST', sum]);
  }
  return L;
}

/** Everything a move from `from` to `to` XP unlocks in month `m`, in order: tier rewards, then bonus cash. */
export function crossed(from: number, to: number, m: string): { tier: number; r: Reward }[] {
  const out: { tier: number; r: Reward }[] = [];
  const R = rewardsFor(m);
  for (let n = tierOf(from) + 1; n <= tierOf(to); n++) out.push({ tier: n, r: R[n - 1] });
  for (let n = bonusOf(from) + 1; n <= bonusOf(to); n++) out.push({ tier: PASS_TIERS + n, r: c(BONUS_CASH) });
  return out;
}
