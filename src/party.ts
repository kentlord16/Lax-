// BLOCK PARTY: every day two silly house rules get pulled out of a hat, one big and one small, on a floor somewhere in
// the city. Same rules for everybody all day, play as many as you like, gone at midnight. Pure: the store keeps score,
// the UI draws it.
import { TEAMS, teamOverall } from './data/teams';
import { daySeed, hash, rng } from './run';
import { Mods, foldMods } from './sim/mods';
import { cfgForDifficulty } from './sim/sim';
import type { Cfg, House } from './sim/types';

export interface Rule {
  id: string;
  name: string;
  /** What it does, in a line. */
  d: string;
  /** Shouted when the ball drops. */
  say: string;
  /** The tip while you wait: how to win with it. */
  tip: string;
  color: string;
  house: House;
  /** What it does to your crew and to theirs. */
  mods?: [Partial<Mods>, Partial<Mods>];
  three?: boolean;
  /** Rules it doesn't mix with. */
  not?: string[];
}

const both = (m: Partial<Mods>): [Partial<Mods>, Partial<Mods>] => [m, m];

/** The headliners: one a night, and it changes how you play. */
export const BIG: Rule[] = [
  { id: 'potato', name: 'HOT POTATO', d: 'The ball is on a six-second fuse. Every pass buys two more.', say: 'HOT POTATO! GET RID OF IT!', tip: 'Shoot with a second left and the goalie is holding it when it goes.', color: '#ff5a2a', house: { fuse: 6 }, not: ['butter'] },
  { id: 'moon', name: 'MOON BOOTS', d: 'Dive from way out. Nothing wants to come down.', say: 'MOON BOOTS! UP YOU GO!', tip: 'Tap SHOOT on the run, way further out than usual, then wait for the goalie.', color: '#8fd6ff', house: { moon: 1.8, grav: 0.5 } },
  { id: 'bump', name: 'BUMPER CARS', d: 'Every hit sends somebody flying.', say: 'BUMPER CARS! WATCH YOUR HEAD!', tip: 'Do not carry it through a crowd. Move it, then go and hit somebody.', color: '#ffb52e', house: { bump: true } },
  { id: 'oil', name: 'OIL SPILL', d: 'Somebody greased the floor. Good luck stopping.', say: 'OIL SPILL! HOLD ON TO SOMETHING!', tip: 'Turn early. Everything takes twice as long as you think.', color: '#b98cff', house: { grip: 0.27 }, not: ['coffee'] },
  { id: 'beach', name: 'BEACH BALL', d: 'It is huge, it bounces, and no goalie can hold on to it.', say: 'BEACH BALL! WHO BROUGHT THAT?', tip: 'Shoot, then crash the net. The rebound is always coming.', color: '#ff7ac8', house: { ball: 3.3, grav: 0.55 }, mods: both({ pow: -16 }), not: ['cannon'] },
  { id: 'giants', name: 'GIANTS', d: 'Your crew is enormous and slow. Theirs is tiny and quick.', say: 'GIANTS! STEP ON THEM!', tip: 'You will not catch them. Stand in the way instead.', color: '#7de36a', house: { size: [1.3, 0.76] }, mods: [{ spd: 0.92, hit: 40, reach: 1.1, pow: 8 }, { spd: 1.09, hit: -26, dodge: 0.6 }], not: ['coffee'] },
  { id: 'dark', name: 'LIGHTS OUT', d: 'Nobody paid the electric bill. All you get is a spotlight.', say: 'LIGHTS OUT! FOLLOW THE BALL!', tip: 'The light follows the ball. Everyone outside it is a rumor.', color: '#ffe27a', house: { dark: true } },
  { id: 'tiny', name: 'SHRUNK GOALIES', d: 'Both goalies went through the hot wash.', say: 'THE GOALIES SHRANK! LET IT FLY!', tip: 'Shoot from anywhere. So will they.', color: '#58e0c0', house: { keeper: 0.56 }, mods: both({ gk: -0.13 }) },
];

/** The side order: seasoning on top. */
export const SMALL: Rule[] = [
  { id: 'heads', name: 'BIG HEADS', d: 'Everyone showed up with an enormous head.', say: 'BIG HEADS!', tip: 'It does nothing at all. It is just better.', color: '#ffd23e', house: { head: 2.05 } },
  { id: 'blood', name: 'BAD BLOOD', d: 'Both crews are on GRIT all night.', say: 'BAD BLOOD!', tip: 'Nobody has to earn it tonight. Hit everything.', color: '#ff4b3e', house: { rage: true } },
  { id: 'gold', name: 'GOLD RUSH', d: 'Every goal counts two.', say: 'GOLD RUSH!', tip: 'Two goals down is one good minute.', color: '#ffc83a', house: { gold: true } },
  { id: 'pinball', name: 'PINBALL', d: 'Rubber boards. The ball never slows down.', say: 'PINBALL!', tip: 'Run into the boards on purpose. They throw you back faster.', color: '#6fd0ff', house: { rubber: true } },
  { id: 'coffee', name: 'ESPRESSO', d: 'Everybody has had four coffees. Nobody gets tired.', say: 'ESPRESSO!', tip: 'Never let go of sprint.', color: '#e0a060', house: {}, mods: both({ spd: 1.15, lungs: 0.12, charge: 1.35 }) },
  { id: 'trio', name: 'THREE ON THREE', d: 'Three runners each and all the room in the world.', say: 'THREE ON THREE!', tip: 'One pass and somebody is in alone.', color: '#9be15d', house: {}, three: true },
  { id: 'cannon', name: 'CANNONS', d: 'Shots leave the stick like they were fired out of it.', say: 'CANNONS!', tip: 'The green is wide open. Let it go from range.', color: '#ff8a4a', house: {}, mods: both({ pow: 24, green: 0.09, charge: 1.2 }) },
  { id: 'butter', name: 'BUTTERFINGERS', d: 'One good poke and it is gone.', say: 'BUTTERFINGERS!', tip: 'Tap CHECK the moment you are close enough.', color: '#ffe9a0', house: {}, mods: both({ strip: 0.34, reach: 0.7 }) },
];

export const ruleById = (id: string) => BIG.find((r) => r.id === id) || SMALL.find((r) => r.id === id);

export interface Night {
  day: string;
  big: Rule;
  small: Rule;
  /** Which floor (index into ARENAS): every one of them, whether you've earned it yet or not. */
  arena: number;
}

const DAY = 86400000;
/** Days since the epoch for a Y-M-D key (zeros or no zeros), whatever the time zone. */
export const dayNum = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY) || 0;
};

/** The order things come up in, `n` long, reshuffled every time round without the same one twice running. */
function turn(n: number, at: number, salt: number): number {
  const order = (block: number) => {
    const R = rng(hash(block + 9001, salt));
    const o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  };
  const b = Math.floor(at / n);
  const o = order(b);
  if (o[0] === order(b - 1)[n - 1]) [o[0], o[1]] = [o[1], o[0]];
  return o[at - b * n];
}

/** What's on tonight. */
export function nightFor(day: string, arenas = 6): Night {
  const n = dayNum(day);
  const big = BIG[turn(BIG.length, n, 11)];
  let k = turn(SMALL.length, n, 23);
  while (big.not?.includes(SMALL[k].id)) k = (k + 1) % SMALL.length;
  return { day, big, small: SMALL[k], arena: turn(arenas, n, 37) };
}

export interface PartySave {
  day: string;
  /** Today: won, lost, and the biggest win. */
  w: number;
  l: number;
  best: number;
  /** Tonight's games in order, for showing off: W and L. */
  log?: string;
  /** All time. */
  wins: number;
  nights: number;
}

/** Tonight's sheet, blank if it's a new day. */
export function partyTick(p: PartySave | undefined, day: string): PartySave {
  if (p && p.day === day) return p;
  return { day, w: 0, l: 0, best: 0, log: '', wins: p?.wins || 0, nights: p?.nights || 0 };
}

/** What tonight's wins are worth: some cash for turning up, then bags. */
export const TRACK: { n: number; cash?: number; bag?: number }[] = [
  { n: 1, cash: 75 },
  { n: 3, bag: 0 },
  { n: 5, cash: 150, bag: 1 },
];

/** Jersey designs you only get by partying: lifetime wins, and which cut. */
export const PARTY_CUTS: { n: number; cut: number }[] = [
  { n: 3, cut: 10 },
  { n: 8, cut: 8 },
  { n: 15, cut: 11 },
  { n: 25, cut: 9 },
];
export const nextCut = (wins: number) => PARTY_CUTS.find((c) => c.n > wins);

export interface Guest {
  game: number;
  team: string;
  diff: number;
}

/** Who's turned up for tonight's next game: crews about as good as yours (`ovr`), better ones as the wins add up, and never
 *  the same one twice in a row. */
export function guestFor(p: PartySave, games: number, ovr = 70): Guest {
  const n = p.w + p.l;
  const SPAN = 4;
  const order = TEAMS.map((t) => ({ id: t.id, o: teamOverall(t) })).sort((a, b) => a.o - b.o);
  // the first crew worth playing: whoever's just under you
  const home = order.filter((t) => t.o < ovr - 6).length;
  const pick = (k: number, w: number) => {
    const lo = Math.min(order.length - SPAN, home + Math.floor(w / 2));
    return Math.max(0, lo) + Math.floor(rng(hash(daySeed(p.day), 501 + k * 13))() * SPAN);
  };
  let i = pick(n, p.w);
  // (one game back tonight had at most this many wins; close enough to keep from drawing the same crew)
  const last = n ? [pick(n - 1, p.w), pick(n - 1, Math.max(0, p.w - 1))] : [];
  for (let k = 0; k < SPAN && last.includes(i); k++) i = (i + 1) % order.length;
  return { game: n + 1, team: order[i].id, diff: Math.min(3, (games < 8 ? 0 : 1) + Math.floor(p.w / 3)) };
}

/** Game clock in seconds, and the number that wins it. */
export const PARTY_CLOCK = 120;
export const partyFirst = (nt: Night) => (nt.small.house.gold ? 10 : 5);

export function cfgForParty(nt: Night, diff: number): Cfg {
  const c = cfgForDifficulty(diff, PARTY_CLOCK, true);
  c.first = partyFirst(nt);
  c.house = { ...nt.big.house, ...nt.small.house };
  c.three = !!nt.small.three;
  c.mods = [0, 1].map((t) => foldMods([nt.big.mods?.[t] ?? {}, nt.small.mods?.[t] ?? {}])) as [Mods, Mods];
  // it's a party: everything goes in a little easier, at both ends
  c.shotBias = [c.shotBias[0] + 0.2, c.shotBias[1] + 0.2];
  return c;
}

/** Milliseconds until the rules change. */
export function untilMidnight(now = new Date()): number {
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return m.getTime() - now.getTime();
}
