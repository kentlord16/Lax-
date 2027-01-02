// WINNER STAYS: hold the floor. Short pick-up games against tougher and tougher crews; after every win you draft one
// of three perks, and the first loss ends the run. Beat a king and it's an hour later, all the way to sunrise. Pure: the
// store keeps the run, the UI draws it.
import { TEAMS } from './data/teams';
import { ruleById } from './party';
import { Mods, foldMods } from './sim/mods';
import { cfgForDifficulty } from './sim/sim';
import type { Cfg } from './sim/types';

/** 3 is a MIX: made of two of the others. */
export type Rar = 0 | 1 | 2 | 3;
export const RAR_NAME = ['STREET', 'RARE', 'LEGENDARY', 'MIX'];

export interface Perk {
  id: string;
  name: string;
  /** What it does, in a line. */
  d: string;
  rar: Rar;
  /** How many you can stack. */
  max: number;
  /** Best run (games won in a row) that adds it to the draft. 0: there from the start. */
  need: number;
  m?: Partial<Mods>;
  /** Computer crews can have it too. */
  cpu?: boolean;
  /** The two it's made of. */
  mix?: [string, string];
}

export const PERKS: Perk[] = [
  // ---- street: straight upgrades, stack them
  { id: 'legs', name: 'FRESH LEGS', d: 'Everyone runs 4% faster.', rar: 0, max: 3, need: 0, m: { spd: 1.04 }, cpu: true },
  { id: 'quick', name: 'QUICK RELEASE', d: 'Shots wind up 20% faster.', rar: 0, max: 3, need: 0, m: { charge: 1.2 }, cpu: true },
  { id: 'heater', name: 'HEATER', d: 'Harder shots, and more of them go in.', rar: 0, max: 3, need: 0, m: { pow: 7, acc: 0.03 }, cpu: true },
  { id: 'dialed', name: 'DIALED IN', d: 'The green on your release gets wider.', rar: 0, max: 3, need: 0, m: { green: 0.045 } },
  { id: 'heavy', name: 'HEAVY HANDS', d: 'Your hits put more of them down.', rar: 0, max: 3, need: 0, m: { hit: 13 }, cpu: true },
  { id: 'fingers', name: 'LIGHT FINGERS', d: 'Stick checks reach further and strip more.', rar: 0, max: 3, need: 0, m: { strip: 0.07, reach: 0.35 }, cpu: true },
  { id: 'pads', name: 'BIG PADS', d: 'Your goalie stops more of everything.', rar: 0, max: 3, need: 0, m: { gk: 0.04 }, cpu: true },
  { id: 'ropes', name: 'ROPES', d: 'Passes get there faster and truer.', rar: 0, max: 2, need: 0, m: { pass: 1.16, aim: 0.6 }, cpu: true },
  { id: 'scrappy', name: 'SCRAPPY', d: 'Scoop loose balls from further out.', rar: 0, max: 2, need: 0, m: { scoop: 0.8 }, cpu: true },
  { id: 'shifty', name: 'SHIFTY', d: 'Dodge again 35% sooner.', rar: 0, max: 2, need: 2, m: { dodge: 0.65 } },
  { id: 'lungs', name: 'IRON LUNGS', d: 'Sprint nearly twice as long.', rar: 0, max: 2, need: 2, m: { lungs: 0.55 } },
  { id: 'badblood', name: 'BAD BLOOD', d: 'GRIT fills 35% faster.', rar: 0, max: 2, need: 3, m: { grit: 1.35 }, cpu: true },
  // ---- rare: one each, and they change how you play
  { id: 'hotstart', name: 'HOT START', d: 'Every game starts with a full GRIT meter.', rar: 1, max: 1, need: 0, m: { hot: 1 }, cpu: true },
  { id: 'snowball', name: 'SNOWBALL', d: 'Each goal makes your crew 3% faster till the horn.', rar: 1, max: 1, need: 0, m: { snow: 0.03 }, cpu: true },
  { id: 'finders', name: 'FINDERS KEEPERS', d: 'Flatten the man with the ball and you come up with it.', rar: 1, max: 1, need: 0, m: { finders: 1 } },
  { id: 'boil', name: 'QUICK TO BOIL', d: 'One goal gives a man the HOT HAND.', rar: 1, max: 1, need: 0, m: { boil: 1 }, cpu: true },
  { id: 'magnet', name: 'MAGNET', d: 'Loose balls roll your way.', rar: 1, max: 1, need: 3, m: { magnet: 34 } },
  { id: 'ankletax', name: 'ANKLE TAX', d: 'Leave a man on his ankles for a third of a GRIT bar.', rar: 1, max: 1, need: 4, m: { ankles: 0.34 } },
  { id: 'wallrat', name: 'WALL RAT', d: 'WALL SPIN off the boards for a two-second burst.', rar: 1, max: 1, need: 5, m: { wall: 2 } },
  { id: 'lastcall', name: 'LAST CALL', d: 'Final 20 seconds: every shot you let go is green.', rar: 1, max: 1, need: 5, m: { buzzer: 1 } },
  { id: 'fuse', name: 'LONG FUSE', d: 'GRIT burns six seconds longer.', rar: 1, max: 1, need: 6, m: { fuse: 6 } },
  { id: 'ghost', name: 'GHOST STEP', d: 'For a second after a dodge, nothing touches you.', rar: 1, max: 1, need: 7, m: { ghost: 0.95 } },
  { id: 'headstart', name: 'HEAD START', d: 'Every game starts 1–0 to you.', rar: 1, max: 1, need: 8, m: { lead: 1 } },
  // ---- legendary: what a run gets built around
  { id: 'downtown', name: 'DOWNTOWN', d: 'Goals from deep count two, and more of them drop.', rar: 2, max: 1, need: 0, m: { deep: 1 } },
  { id: 'bricked', name: 'BRICKED UP', d: 'Your goalie steals the first two sure goals every game.', rar: 2, max: 1, need: 0, m: { free: 2 } },
  { id: 'bully', name: 'WRECKING CREW', d: 'Every clean hit puts him on the floor.', rar: 2, max: 1, need: 4, m: { bully: 1 }, cpu: true },
  { id: 'firstblood', name: 'FIRST BLOOD', d: 'Your first goal every game counts two.', rar: 2, max: 1, need: 6, m: { first: 1 } },
  { id: 'encore', name: 'ENCORE', d: 'Every goal fills half your GRIT meter.', rar: 2, max: 1, need: 8, m: { encore: 0.5 } },
  { id: 'penny', name: 'LUCKY PENNY', d: 'Lose once and keep the floor.', rar: 2, max: 1, need: 10 },
];

/** Carry two that go together and the next draft has a third in it, made of both. (You keep the two.) Every perk there is goes
 *  with something: the first eight need nothing opening up, so they're there to be found from anybody's first run. */
const mx = (id: string, name: string, a: string, b: string, d: string, m: Partial<Mods> | undefined, cpu = false): Perk => ({
  id, name, d, rar: 3, max: 1, need: Math.max(...[a, b].map((q) => PERKS.find((p) => p.id === q)!.need)), m, cpu, mix: [a, b],
});
export const MIXES: Perk[] = [
  // ---- side A
  mx('whiteout', 'WHITEOUT', 'snowball', 'legs', 'Every goal slows them down 6% as well, till the horn.', { chill: 0.06 }, true),
  mx('dominoes', 'DOMINOES', 'heavy', 'finders', 'Flatten a man and he takes the next one down with him.', { domino: 1, hit: 10 }, true),
  mx('outlet', 'THE OUTLET', 'pads', 'ropes', 'Your goalie stops one: eight fast seconds, all green.', { outlet: 8 }),
  mx('givego', 'GIVE AND GO', 'quick', 'ropes', 'Goals straight off the pass count two.', { dish: 1 }),
  mx('meltdown', 'MELTDOWN', 'heater', 'boil', 'Wind it right up: if the goalie stops it, he goes down with it.', { melt: 1 }),
  mx('longdist', 'LONG DISTANCE', 'dialed', 'downtown', 'Goals from deep count three, and more of them drop.', { deep: 1 }),
  mx('pickpocket', 'PICKPOCKET', 'fingers', 'scrappy', 'Strip a man, keep the ball, and you’re gone.', { pocket: 2.5, strip: 0.06 }, true),
  mx('novacancy', 'NO VACANCY', 'bricked', 'pads', 'Every goal he steals half fills your GRIT.', { vac: 0.5 }),
  // ---- side B: for longer runs
  mx('secondwind', 'SECOND WIND', 'lungs', 'legs', 'Sprint forever, and run faster with the ball than without it.', { lungs: 0, carry: 1 }),
  mx('redmist', 'RED MIST', 'badblood', 'hotstart', 'Your GRIT burns until somebody scores.', { mist: 1 }, true),
  mx('smoked', 'SMOKED', 'shifty', 'ankletax', 'Dodge past a man and he sits down.', { smoke: 1 }),
  mx('lucky', 'LUCKY BOUNCE', 'wallrat', 'magnet', 'Anything off the boards comes straight to you.', { carom: 1 }),
  mx('overtime', 'OVERTIME PAY', 'lastcall', 'fuse', 'LAST CALL comes ten seconds sooner, and goals in it count two.', { late: 1 }),
  mx('hitrun', 'HIT AND RUN', 'ghost', 'bully', 'Flatten a man: nobody can touch any of you for three seconds.', { run: 3 }),
  mx('back2back', 'BACK TO BACK', 'firstblood', 'encore', 'Score again within 20 seconds and it counts two.', { b2b: 20 }),
  mx('badpenny', 'BAD PENNY', 'penny', 'headstart', 'Spend the penny. Three wins later, it turns up again.', undefined),
];
/** A side of the tape. */
export const SIDE = 8;
/** How many wins it takes to turn up again. */
export const PENNY_BACK = 3;

export const perkById = (id: string) => PERKS.find((p) => p.id === id) || MIXES.find((p) => p.id === id);
/** What this one goes into. */
export const mixesOf = (id: string) => MIXES.filter((m) => m.mix!.includes(id));
/** The other half. */
export const otherHalf = (m: Perk, id: string) => m.mix![m.mix![0] === id ? 1 : 0];
/** What taking this would let you make next, with what you've already got. */
export const wouldMix = (perks: Record<string, number>, id: string) => (perks[id] ? undefined : mixesOf(id).find((m) => !perks[m.id] && perks[otherHalf(m, id)]));
/** The ones you've got both halves of and haven't made. */
export const mixReady = (perks: Record<string, number>) => MIXES.filter((m) => !perks[m.id] && m.mix!.every((id) => perks[id]));

/** What a set of perks adds up to on the floor (`x`: and whatever the house has to say about it). */
export function modsFor(perks: Record<string, number>, x?: Partial<Mods>): Mods {
  const l: Partial<Mods>[] = x ? [x] : [];
  for (const id in perks) {
    const p = perkById(id);
    if (p?.m) for (let i = 0; i < perks[id]; i++) l.push(p.m);
  }
  return foldMods(l);
}

/** A house rule on tonight's game. */
export type Twist = '' | 'three' | 'gold' | 'race' | 'long' | 'heat' | 'rough';
export const TWISTS: Record<Exclude<Twist, ''>, { name: string; d: string }> = {
  three: { name: '3 ON 3', d: 'Three runners a side and gold balls.' },
  gold: { name: 'GOLDEN OPENER', d: 'The first goal counts two, whoever gets it.' },
  race: { name: 'RACE TO THREE', d: 'First to three takes it.' },
  long: { name: 'THE LONG ONE', d: 'First to seven, more clock.' },
  heat: { name: 'BAD NIGHT', d: 'Both crews start with full GRIT.' },
  rough: { name: 'NO MERCY', d: 'Every clean hit is a big one. Both ways.' },
};

// ---------------------------------------------------------------- the night

export interface Hour {
  /** What the clock says, and what they call the rule that comes in with it. */
  at: string;
  name: string;
  d: string;
  /** Shouted when it gets there. */
  say: string;
  /** The colour of the light by then. */
  c: string;
  /** What's lying about for the first to get here: a kind and an id out of data/gear.ts, and some cash. */
  gear?: string;
  cash: number;
}
/** It's SUNDOWN when a run starts, and every king you beat makes it an hour later. Each hour's rule goes on top of the ones before
 *  it, and any hour you've got to is one you can start from. */
export const HOURS: Hour[] = [
  { at: 'SUNDOWN', name: 'PICK-UP RULES', d: 'First to five. Win and stay on.', say: '', c: '#ff9a3c', cash: 0 },
  { at: '10 PM', name: 'THE SERIOUS ONES', d: 'The kids have gone home. Every crew’s better from here on.', say: 'Ten o’clock! The kids have gone home!', c: '#ff4f86', gear: 'head:glow', cash: 50 },
  { at: 'MIDNIGHT', name: 'EVERYBODY CARRIES', d: 'Every crew shows up with one more perk.', say: 'Midnight! Everybody’s carrying something!', c: '#a873ff', gear: 'ball:moon', cash: 75 },
  { at: '1 AM', name: 'THEIR RULES', d: 'Every crew but the king brings a house rule.', say: 'One in the morning! Their floor, their rules!', c: '#5f8cff', gear: 'trail:neon', cash: 100 },
  { at: '2 AM', name: 'HEAVY CROWNS', d: 'Every king’s got a mix of his own.', say: 'Two in the morning! The crowns get heavy!', c: '#2fc4ff', gear: 'top:18', cash: 125 },
  { at: '3 AM', name: 'FOUL WEATHER', d: 'Everybody’s outside, and it never lets up.', say: 'Three in the morning, and look at the weather!', c: '#46dcc8', gear: 'top:19', cash: 150 },
  { at: '4 AM', name: 'NOBODY LIES DOWN', d: 'Go two up and the other crew’s GRIT is full. Both ways.', say: 'Four in the morning! Nobody lies down!', c: '#9be15d', gear: 'top:20', cash: 200 },
  { at: '5 AM', name: 'TWO KINGS', d: 'The king’s brother is at the door. Beat him first.', say: 'Five in the morning! And there’s two of them!', c: '#ff8fc8', gear: 'blast:stars', cash: 250 },
  { at: 'SUNRISE', name: 'LAST ONES STANDING', d: 'No pennies, no way back. Beat this king and you held it all night.', say: 'The sun’s coming up! Last ones standing!', c: '#ffd23a', gear: 'trail:dawn', cash: 300 },
];
/** The last of them. */
export const DAWN = HOURS.length - 1;
/** And what's waiting on the other side of it. */
export const MORNING = { gear: 'top:21', cash: 1000 };
/** Games between kings. */
export const ROUND = 5;
/** What time it is by game `g` (the first is 1), and right now. */
export const hourAt = (r: Pick<Run, 'hr'>, g: number) => Math.min(DAWN, (r.hr || 0) + Math.floor((g - 1) / ROUND));
export const hourOf = (r: Pick<Run, 'hr' | 'n'>) => hourAt(r, r.n + 1);
/** Walk on late and everybody's already got something: how many you get to pick before the first game. */
export const AHEAD = [0, 1, 2, 2, 3, 3, 4, 4, 5];
/** The latest it's ever been. (Runs from before there were hours all started at sundown.) */
export const reached = (R: Pick<RunSave, 'late' | 'best'>) => Math.max(R.late || 0, Math.min(DAWN, Math.floor(R.best / ROUND)));
/** How good a run you're good for, as the draft sees it: an hour's as good as the five games it takes. */
export const deepest = (R: Pick<RunSave, 'late' | 'best'>) => Math.max(R.best, reached(R) * ROUND);
/** How far through the night game `g` is: HOURS, and a fifth of the way to the next one for every game since the king. */
export const lightAt = (r: Pick<Run, 'hr'>, g: number) => hourAt(r, g) + ((g - 1) % ROUND) / ROUND;
/** What a clock says at each of the HOURS and in the morning, in minutes past noon. */
const WHEN = [540, 600, 720, 780, 840, 900, 960, 1020, 1080, 1140];
/** The same for any time in between. */
export const minuteOf = (hr: number) => {
  const h = Math.min(DAWN, Math.floor(hr + 1e-6));
  return Math.round(WHEN[h] + (WHEN[h + 1] - WHEN[h]) * Math.min(1, hr - h));
};
/** Minutes past noon, the way a clock puts it. */
export const clockOf = (min: number): [string, string] => [`${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')}`, min >= 720 ? 'AM' : 'PM'];
/** Is this one a king? From 5 AM his brother's on before him. */
export const kingAt = (r: Pick<Run, 'hr'>, g: number) => g % ROUND === 0 || (g % ROUND === ROUND - 1 && hourAt(r, g) >= 7);

export interface Run {
  seed: number;
  /** What time it was when it started (HOURS), and picks still to make before the first game. */
  hr?: number;
  ahead?: number;
  /** The sun's up: they held it all night. */
  dawn?: boolean;
  /** How far they'd ever got (`deepest`) when this one started, and an hour they've just seen for the first time. */
  was?: number;
  late?: number;
  /** Set for the DAILY RUN: everyone gets the same crews and the same drafts that day. */
  day?: string;
  /** Games won. */
  n: number;
  perks: Record<string, number>;
  /** Perks in the order they were taken. */
  order: string[];
  /** Redraws left, and how many this draft has had. */
  redraws: number;
  spun: number;
  /** The draft waiting to be made after a win. */
  draft?: boolean;
  /** A second chance has been used. */
  back?: boolean;
  /** Lost, and the run hasn't been closed out yet. */
  down?: boolean;
  /** BAD PENNY: wins since it was spent. */
  owed?: number;
  gf: number;
  ga: number;
  cash: number;
  /** Final scores, for the share card. */
  log: [number, number][];
}

export interface RunSave {
  cur?: Run;
  best: number;
  /** The latest it's ever been, the hour they last started at, the best from each hour, and how many mornings they've seen. */
  late?: number;
  hr?: number;
  bests?: number[];
  nights?: number;
  runs: number;
  /** Total games won across every run. */
  wins: number;
  /** THE MIXTAPE: every mix ever made, in the order they were found. */
  tape?: string[];
  /** Today's (or the last) daily. */
  daily?: { day: string; n: number; done: boolean };
  dailyBest?: number;
}

export const newRunSave = (): RunSave => ({ best: 0, runs: 0, wins: 0 });

export function hash(...n: number[]) {
  let h = 2166136261;
  for (const v of n) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed everyone shares on a given day ('2026-12-22'). */
export function daySeed(day: string) {
  let h = 7;
  for (const c of day) h = hash(h, c.charCodeAt(0));
  return h;
}

export function newRun(seed: number, day?: string, hr = 0): Run {
  const ahead = AHEAD[hr];
  return { seed: seed >>> 0, day, n: 0, perks: {}, order: [], redraws: 1, spun: 0, gf: 0, ga: 0, cash: 0, log: [], ...(hr ? { hr, ahead, draft: true } : {}) };
}

export interface Foe {
  /** Game number, from 1. */
  game: number;
  team: string;
  arena: number;
  /** How good they are: the nearest of the four there's a name for, and exactly. */
  diff: number;
  lv: number;
  /** What time it is (HOURS), and how far on from that by now. */
  hour: number;
  late: number;
  /** Every fifth crew is a king: tougher, with better perks, and beating him pays. (`second`: his brother, the game before.) */
  king: boolean;
  second?: boolean;
  perks: Record<string, number>;
  twist: Twist;
  /** Whoever's floor it is, it's their rules: one of BLOCK PARTY's (its id). */
  house?: string;
  /** Not a dry night left. */
  foul?: boolean;
  /** The king at sunrise: up on the roof, and it's stopped raining. */
  last?: boolean;
  /** First to. */
  first: number;
  clock: number;
  /** Past the top difficulty they just keep getting better: added to shots, hits and legs. */
  extra: number;
  /** What the weather's drawn from, 0..1. */
  sky: number;
}

/** How good they are game by game: up through each round to the king, and a breather after him. (10 PM's half a level is on top.) */
const LV = [0, 0, 1, 1, 1, 0.9, 1, 1.25, 1.5, 1.75, 1.6, 1.75, 2, 2.1, 2.4, 2.2, 2.3, 2.4, 2.5, 2.75];
const lvOf = (e: number) => (e <= LV.length ? LV[e - 1] : 2.6 + (e - LV.length) * 0.04 + (e % ROUND === 0 ? 0.2 : 0));
/** Start later and the crews that are out have been at it a while: this many games further on for every hour. */
const LATE_G = 0.45;
const ARENAS_N = 6;
/** The four with no roof on. */
const OUT = [0, 1, 2, 4];
const TW: Twist[] = ['three', 'gold', 'race', 'long', 'heat', 'rough'];
/** The house rules that go with everything else in a run. */
export const HOUSE = ['moon', 'bump', 'oil', 'beach', 'giants', 'dark', 'tiny', 'potato', 'pinball', 'coffee', 'cannon', 'butter', 'heads'];
/** From 1 AM there's something on every night: out of a hat, and nothing twice till it's all been. */
function rulesOf(r: Run, g: number): string {
  const all = [...HOUSE, ...TW] as string[];
  const R = rng(hash(r.seed, 97));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all[g % all.length];
}

/** Who's got next. The same run always meets the same crews. */
export function foeFor(r: Run): Foe {
  const g = r.n + 1;
  const R = rng(hash(r.seed, g, 11));
  const H = hourAt(r, g);
  const king = kingAt(r, g);
  const second = king && g % ROUND !== 0;
  const last = H === DAWN && king && !second;
  const e = g + Math.round((r.hr || 0) * LATE_G);
  // up the ladder of crews, with a little shuffle; kings come from the top end
  const base = king ? Math.min(9, 4 + e / 2.5) : Math.min(9, (e - 1) * 0.75);
  let i = Math.round(base + (R() - 0.5) * 2.4);
  i = Math.max(0, Math.min(TEAMS.length - 1, i));
  // never the same crew twice running
  const prev = g > 1 ? foeTeamIndex(r, g - 1) : -1;
  if (i === prev) i = i > 0 ? i - 1 : 1;
  const pool = PERKS.filter((p) => p.cpu);
  const perks: Record<string, number> = {};
  let k = (e < 3 ? 0 : Math.floor((e - 1) / 3) + (king ? 1 : 0)) + (H >= 2 ? 1 : 0);
  k = Math.min(k, 9);
  for (let t = 0; k > 0 && t < 80; t++) {
    const p = pool[Math.floor(R() * pool.length)];
    if (p.rar === 2 && !(king && e >= 10)) continue;
    if (p.rar === 1 && e < 5) continue;
    if ((perks[p.id] || 0) >= p.max) continue;
    perks[p.id] = (perks[p.id] || 0) + 1;
    k--;
  }
  // from 2 AM he's got one of his own
  if (king && H >= 4) {
    const m = MIXES.filter((p) => p.cpu);
    perks[m[hash(r.seed, g, 41) % m.length].id] = 1;
  }
  const rule = king ? '' : H >= 3 ? rulesOf(r, g) : g > 2 && R() < 0.42 ? TW[Math.floor(R() * TW.length)] : '';
  const twist = (TW as string[]).includes(rule) ? (rule as Twist) : '';
  const lv = lvOf(e) + (H >= 1 ? 0.5 : 0);
  return {
    game: g,
    team: TEAMS[i].id,
    arena: last ? 4 : king ? -1 : H >= 5 ? OUT[hash(r.seed, g, 5) % OUT.length] : hash(r.seed, g, 5) % ARENAS_N,
    diff: Math.max(0, Math.min(3, Math.round(lv))),
    lv,
    hour: H,
    late: lightAt(r, g),
    king,
    ...(second ? { second } : {}),
    perks,
    twist,
    ...(rule && !twist ? { house: rule } : {}),
    ...(last ? { last } : H >= 5 ? { foul: true } : {}),
    first: twist === 'race' ? 3 : twist === 'long' ? 7 : 5,
    clock: twist === 'race' ? 60 : twist === 'long' ? 110 : 80,
    extra: Math.max(0, lv - 3) * 0.1,
    sky: (hash(r.seed, g, 23) >>> 0) / 4294967296,
  };
}

/** The game itself: pick-up rules, both sides' perks and tonight's house rule. */
export function cfgForRun(r: Run, f: Foe): Cfg {
  const c = cfgForDifficulty(Math.min(3, f.lv), f.clock, true);
  // (a run's about how hard you can press your luck: nobody gets a hand up in one)
  c.heart = false;
  c.first = f.first;
  const house = f.house ? ruleById(f.house) : undefined;
  const [mine, them] = [r.perks, f.perks].map((p, t) => modsFor(p, house?.mods?.[t]));
  if (house) c.house = { ...house.house };
  if (f.hour >= 6) mine.rise = them.rise = 1;
  if (f.twist === 'three') c.three = true;
  if (f.twist === 'gold') c.goldStart = true;
  if (f.twist === 'heat') mine.hot = them.hot = 1;
  if (f.twist === 'rough') mine.bully = them.bully = 1;
  if (f.extra) {
    c.shotBias = [c.shotBias[0], c.shotBias[1] + f.extra];
    c.checkBias = [c.checkBias[0], c.checkBias[1] + f.extra];
    c.spdMul = [1, c.spdMul[1] + f.extra * 0.6];
  }
  c.mods = [mine, them];
  return c;
}

function foeTeamIndex(r: Run, g: number): number {
  const id = foeFor({ ...r, n: g - 1 }).team;
  return TEAMS.findIndex((t) => t.id === id);
}

/** Perks a player with this best run can be offered. */
export const pool = (best: number) => PERKS.filter((p) => p.need <= best);

/** Three to choose from. A king's floor always offers a legendary; the odds of rares climb as the run goes on. Carry two that go
 *  together and the one in the middle is what they make. */
export function draftFor(r: Run, best: number): Perk[] {
  const R = rng(hash(r.seed, r.n, 77 + (r.ahead || 0) * 997, r.spun * 131));
  // (a penny's no good to anybody at sunrise)
  const open = (r.day ? PERKS : pool(best)).filter((p) => (r.perks[p.id] || 0) < p.max && !(p.id === 'penny' && hourOf(r) === DAWN));
  const king = r.n > 0 && kingAt(r, r.n);
  const out: Perk[] = [];
  // one of them by weight
  const pick = (c: Perk[], w: (p: Perk) => number) => {
    let t = R() * c.reduce((a, p) => a + w(p), 0);
    let j = 0;
    while (j < c.length - 1 && (t -= w(c[j])) > 0) j++;
    return c[j];
  };
  for (let i = 0; i < 3 && out.length < open.length; i++) {
    const x = R();
    const leg = 0.04 + r.n * 0.006;
    const want: Rar = king && i === 0 ? 2 : x < leg ? 2 : x < leg + 0.24 + r.n * 0.02 ? 1 : 0;
    // that rarity if there's one left, or the nearest thing to it
    let c: Perk[] = [];
    for (const rr of want === 2 ? [2, 1, 0] : want === 1 ? [1, 0, 2] : [0, 1, 2]) {
      c = open.filter((p) => p.rar === rr && !out.includes(p));
      if (c.length) break;
    }
    if (!c.length) break;
    // a perk you already have comes up a bit more, so stacks happen; so does the other half of a mix
    out.push(pick(c, (p) => (r.perks[p.id] ? 1.7 : wouldMix(r.perks, p.id) ? 2.4 : 1)));
  }
  const m = mixReady(r.perks)[0];
  if (m) out.splice(1, out.length > 2 ? 1 : 0, m);
  else if (out.length > 2 && !out.some((p) => wouldMix(r.perks, p.id)) && R() < 0.55) {
    // something to go after: more often than not there's the other half of what you've got in there
    const c = open.filter((p) => wouldMix(r.perks, p.id) && !out.includes(p));
    if (c.length) out[2] = pick(c, (p) => [4, 2, 0.6, 0][p.rar]);
  }
  return out;
}

export function takePerk(r: Run, id: string) {
  r.perks[id] = (r.perks[id] || 0) + 1;
  r.order.push(id);
  // (walk on late and there's more than one to pick before you start)
  if (r.ahead) r.ahead--;
  r.draft = !!r.ahead;
  r.spun = 0;
}

export function redraw(r: Run, free = false): boolean {
  if (!free) {
    if (r.redraws <= 0) return false;
    r.redraws--;
  }
  r.spun++;
  return true;
}

/** What winning game `g` pays. Kings pay triple (his brother double), and the later it is the more it's worth. */
export const winPay = (r: Pick<Run, 'hr'>, g: number) => Math.round(((15 + g * 5) * (g % ROUND === 0 ? 3 : kingAt(r, g) ? 2 : 1) * (1 + 0.25 * hourAt(r, g))) / 5) * 5;

/** Bank a finished game. 'on': keep going, 'saved': a LUCKY PENNY took the loss, 'down': that's the run unless they buy back in,
 *  'dawn': that was the king at sunrise, and there's nobody left to play. */
export function bankGame(r: Run, us: number, them: number): 'on' | 'saved' | 'down' | 'dawn' {
  const last = hourOf(r) === DAWN;
  r.gf += us;
  r.ga += them;
  r.log.push([us, them]);
  if (us > them) {
    r.n++;
    if (last && r.n % ROUND === 0) {
      r.dawn = true;
      r.draft = false;
      return 'dawn';
    }
    r.draft = true;
    if (r.n % ROUND === 0) r.redraws++;
    if (r.perks.badpenny && !r.perks.penny && (r.owed = (r.owed || 0) + 1) >= PENNY_BACK) {
      r.perks.penny = 1;
      r.owed = 0;
    }
    return 'on';
  }
  if (r.perks.penny && !last) {
    delete r.perks.penny;
    r.owed = 0;
    return 'saved';
  }
  r.down = true;
  return 'down';
}

/** Perks a new best just opened up. */
export const newlyOpen = (was: number, now: number) => PERKS.filter((p) => p.need > was && p.need <= now);
/** Can they still talk their way back into this one? */
export const canBack = (r: Run) => !r.back && hourOf(r) < DAWN;

/** The next perk a longer run would open. */
export const nextOpen = (best: number) => PERKS.filter((p) => p.need > best).sort((a, b) => a.need - b.need)[0];

/** The line of squares for the group chat: a crown for each king, a block for each win, a red one where it ended (or the sun). */
export function runSquares(r: Run): string {
  let g = 0;
  return (
    r.log
      .map(([a, b]) => {
        if (a <= b) return '🟥';
        g++;
        return kingAt(r, g) ? '👑' : a - b >= 3 ? '🟩' : '🟨';
      })
      .join('') + (r.dawn ? '🌅' : '')
  );
}
