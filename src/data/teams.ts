// Fictional crews and the player generator. Everything here is made up.
import { bestTrait, type Trait } from '../sim/traits';
import type { Attrs, Look, PlayerDef, TeamDef } from '../sim/types';
import { HAIR, rollLook, TOP, type Style as Dress } from './looks';
import { THEIRS } from './masks';

const FIRST = [
  'Dez', 'Marcus', 'Tyler', 'Jax', 'Cody', 'Owen', 'Remy', 'Kai', 'Luca', 'Nash', 'Theo', 'Bo', 'Rhys', 'Cole', 'Mateo',
  'Zeke', 'Finn', 'Andre', 'Wes', 'Jonah', 'Silas', 'Trey', 'Brock', 'Eli', 'Dante', 'Hank', 'Miles', 'Rocco', 'Shay',
  'Tobias', 'Quinn', 'Levi', 'Gus', 'Ravi', 'Kenji', 'Emeka', 'Paulo', 'Sasha', 'Niko', 'Declan', 'Jules', 'Amir',
];
const LAST = [
  'Okafor', 'Brandt', 'Halloran', 'Whitecloud', 'Voss', 'Delgado', 'Kowalski', 'Thibault', 'Marsh', 'Ferrante', 'Oduya',
  'Lindqvist', 'Tanaka', 'Boudreau', 'Greaves', 'Maddox', 'Sinclair', 'Rourke', 'Petrov', 'Hale', 'Castillo', 'Dunmore',
  'Achebe', 'Wolfe', 'Jernigan', 'Sato', 'McCready', 'Vance', 'Holloway', 'Baptiste', 'Kessler', 'Montour', 'Reyes',
  'Dvorak', 'Ashby', 'Fontaine', 'Mwangi', 'Strand', 'Calloway', 'Pruitt', 'Nakai', 'Lombardi', 'Stone', 'Byrne',
];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Somebody nobody's met yet. */
export const rollName = () => `${FIRST[Math.floor(Math.random() * FIRST.length)]} ${LAST[Math.floor(Math.random() * LAST.length)]}`;

const cl = (v: number) => Math.max(40, Math.min(99, Math.round(v)));

export type Style = 'balanced' | 'bruiser' | 'speed' | 'sniper';

export function genAttrs(r: () => number, pos: PlayerDef['pos'], base: number, style: Style): Attrs {
  const j = () => (r() - 0.5) * 8;
  const a: Attrs = { spd: base + j(), sht: base + j(), pow: base + j(), stk: base + j(), def: base + j(), tgh: base + j(), gk: 40 };
  if (pos === 'F') {
    a.sht += 8;
    a.pow += 4;
    a.stk += 5;
    a.def -= 8;
    a.tgh -= 3;
    a.spd += 1;
  } else if (pos === 'T') {
    a.spd += 8;
    a.stk += 4;
    a.def += 1;
    a.pow -= 3;
  } else if (pos === 'D') {
    a.def += 9;
    a.tgh += 8;
    a.sht -= 10;
    a.stk -= 2;
  } else {
    a.gk = base + 4 + j() * 0.5;
    a.spd -= 10;
    a.sht -= 20;
    a.pow -= 10;
    a.def -= 5;
  }
  if (pos !== 'G') {
    if (style === 'bruiser') {
      a.tgh += 7;
      a.pow += 3;
      a.spd -= 4;
    } else if (style === 'speed') {
      a.spd += 6;
      a.stk += 2;
      a.tgh -= 5;
    } else if (style === 'sniper') {
      a.sht += 6;
      a.stk += 2;
      a.def -= 4;
    }
  }
  (Object.keys(a) as (keyof Attrs)[]).forEach((k) => (a[k] = cl(a[k])));
  return a;
}

export function overall(p: PlayerDef): number {
  const a = p.a;
  if (p.pos === 'G') return Math.round(a.gk);
  if (p.pos === 'F') return Math.round(a.sht * 0.28 + a.pow * 0.14 + a.stk * 0.22 + a.spd * 0.18 + a.tgh * 0.1 + a.def * 0.08);
  if (p.pos === 'D') return Math.round(a.def * 0.3 + a.tgh * 0.26 + a.spd * 0.18 + a.stk * 0.12 + a.sht * 0.06 + a.pow * 0.08);
  return Math.round(a.spd * 0.24 + a.stk * 0.22 + a.sht * 0.16 + a.def * 0.16 + a.tgh * 0.12 + a.pow * 0.1);
}

export function teamOverall(t: TeamDef): number {
  return Math.round(t.roster.reduce((n, p) => n + overall(p), 0) / t.roster.length);
}

/** Who wears the armband: whoever's been given it, or the best runner they've got. */
export function capOf(t: TeamDef): number {
  const i = t.cap ? t.roster.findIndex((p) => p.id === t.cap) : -1;
  if (i >= 0 && i < 5) return i;
  let best = 0;
  for (let k = 1; k < 5; k++) if (overall(t.roster[k]) > overall(t.roster[best])) best = k;
  return best;
}

/** The three ways to come into this game: what he's good at, and the one thing he's known for from day one. */
export interface PlayStyle {
  id: string;
  name: string;
  d: string;
  pos: PlayerDef['pos'];
  trait: Trait;
  a: Attrs;
}
export const STYLES: PlayStyle[] = [
  { id: 'gun', name: 'SHARPSHOOTER', d: 'Give him an inch. It’s in.', pos: 'F', trait: 'sniper', a: { spd: 67, sht: 77, pow: 74, stk: 71, def: 55, tgh: 58, gk: 40 } },
  { id: 'jet', name: 'SHOWMAN', d: 'Ankles, dimes and gone.', pos: 'T', trait: 'burner', a: { spd: 79, sht: 66, pow: 60, stk: 77, def: 63, tgh: 58, gk: 40 } },
  { id: 'tank', name: 'BRUISER', d: 'Goes through people. Then scores.', pos: 'F', trait: 'enforcer', a: { spd: 66, sht: 67, pow: 78, stk: 67, def: 68, tgh: 80, gk: 40 } },
];
/** This is how he plays now. */
export function playStyle(p: PlayerDef, s: PlayStyle) {
  p.a = { ...s.a };
  p.pos = s.pos;
  p.trait = s.trait;
}

const POS: PlayerDef['pos'][] = ['T', 'F', 'F', 'F', 'D', 'G'];

export function genPlayer(r: () => number, pos: PlayerDef['pos'], base: number, style: Style, id: string, used: Set<number>): PlayerDef {
  let num = 1 + Math.floor(r() * 98);
  while (used.has(num)) num = 1 + Math.floor(r() * 98);
  used.add(num);
  // no two of a crew share a name; stepping on keeps the dice rolls the same
  const pick = (from: string[], tag: number) => {
    let i = Math.floor(r() * from.length);
    for (let k = 0; k < from.length && used.has(tag + i); k++) i = (i + 1) % from.length;
    used.add(tag + i);
    return from[i];
  };
  const name = `${pick(FIRST, 2000)} ${pick(LAST, 1000)}`;
  return {
    id,
    name,
    num,
    pos,
    hand: r() < 0.5 ? 1 : -1,
    a: genAttrs(r, pos, base, style),
    look: face({ skin: Math.floor(r() * 6), build: 0.94 + r() * 0.16 + (pos === 'D' ? 0.05 : 0), helmet: 0, gloves: Math.floor(r() * 3) }, Math.floor(r() * 4) + num * 4),
  };
}

/** Everything above his neck comes off its own dice, so the rolls that make him as a player never move. */
const face = (l: Pick<Look, 'skin' | 'build' | 'helmet' | 'gloves'>, seed: number, st?: Dress) => rollLook(mulberry(seed * 7919 + 17), l, st);

/** How each crew turns up, and what its best man looks like. */
const DRESS: Record<string, Dress & { star: Partial<Look> }> = {
  rats: { top: { CAP: 4, BARE: 2, BEANIE: 1, LID: 2 }, star: { top: TOP.CAP, hair: HAIR.BUZZ, beard: 1, face: 1, paint: 1 } },
  dogs: { top: { BAND: 4, BARE: 3, LID: 2 }, star: { top: TOP.BAND, hair: HAIR.LOCKS, beard: 2, face: 0 } },
  wreck: { top: { LID: 4, BEANIE: 3, BARE: 2 }, beard: 1.8, star: { top: TOP.BARE, hair: HAIR.BALD, beard: 3, face: 2, build: 1.15 } },
  ghosts: { top: { BEANIE: 2, BARE: 3, LID: 2 }, mask: 0.55, star: { top: TOP.BARE, hair: HAIR.FLOW, dye: 3, eyes: 2, beard: 0, face: 1 } },
  bulls: { top: { BARE: 4, BAND: 2, LID: 3 }, paint: [1, 0.6], beard: 1.4, star: { top: TOP.BARE, hair: HAIR.HAWK, dye: 2, beard: 4, face: 2, paint: 1 } },
  vipers: { top: { BARE: 4, CAP: 2, LID: 3 }, shades: 0.45, paint: [2, 0.3], star: { top: TOP.BARE, hair: HAIR.BUN, eyes: 1, beard: 2, face: 1 } },
  shift: { top: { BEANIE: 5, RAG: 2, LID: 3 }, paint: [3, 0.25], star: { top: TOP.BEANIE, hair: HAIR.ROWS, beard: 1, face: 0, paint: 3 } },
  kings: { top: { BAND: 2, BARE: 3, RAG: 2 }, shades: 0.3, star: { top: TOP.CROWN, hair: HAIR.ROWS, eyes: 1, beard: 2, face: 0 } },
  barn: { top: { BUCKET: 3, CAP: 3, LID: 3, BARE: 1 }, beard: 2.2, star: { top: TOP.CAP, hair: HAIR.FLOW, dye: 3, beard: 3, face: 2 } },
  synd: { top: { RAG: 3, BARE: 2, LID: 3 }, shades: 0.4, paint: [4, 0.2], star: { top: TOP.BARE, hair: HAIR.BALD, eyes: 1, beard: 3, face: 0 } },
};

interface Seed {
  id: string;
  name: string;
  abbr: string;
  hood: string;
  c1: string;
  c2: string;
  c3: string;
  base: number;
  style: Style;
  blurb: string;
  star?: [string, number]; // name, slot
  cut: number; // jersey design
  lid: number; // helmet design
}

const SEEDS: Seed[] = [
  { id: 'rats', name: 'Alley Rats', abbr: 'RAT', hood: 'Iron Alley', c1: '#6b7078', c2: '#b7f03c', c3: '#15171a', base: 62, style: 'balanced', blurb: 'Scrappy kids who learned the game off a brick wall.', star: ['Gus "Scraps" Pruitt', 1], cut: 10, lid: 3 },
  { id: 'dogs', name: 'Stray Dogs', abbr: 'DOG', hood: 'Southside', c1: '#c22a2a', c2: '#f2ead8', c3: '#1b1b1b', base: 65, style: 'speed', blurb: 'They run all night and bite when cornered.', star: ['Trey "Leash" Vance', 0], cut: 1, lid: 0 },
  { id: 'wreck', name: 'Wreckers', abbr: 'WRK', hood: 'Dockside', c1: '#e8731a', c2: '#17181c', c3: '#f4d35e', base: 68, style: 'bruiser', blurb: 'Longshoremen by day. They hit like cargo.', star: ['Brock "Crane" Kowalski', 4], cut: 2, lid: 1 },
  { id: 'ghosts', name: 'Ghosts', abbr: 'GHO', hood: 'Northgate', c1: '#e9eef2', c2: '#1aa6a6', c3: '#0d2b33', base: 71, style: 'speed', blurb: "You won't see them until the net moves.", star: ['Kai "Vapor" Nakai', 1], cut: 7, lid: 4 },
  { id: 'bulls', name: 'Boiler Bulls', abbr: 'BUL', hood: 'The Boiler Room', c1: '#7a1e2c', c2: '#e9d8a6', c3: '#111111', base: 74, style: 'bruiser', blurb: 'Hot, loud and built like furnaces.', star: ['Hank "Furnace" Maddox', 3], cut: 6, lid: 0 },
  { id: 'vipers', name: 'Vipers', abbr: 'VIP', hood: 'Canal Street', c1: '#1f7a3a', c2: '#0e0f10', c3: '#d9f24a', base: 77, style: 'sniper', blurb: 'One look at the corner and it is already in.', star: ['Luca "Fang" Ferrante', 2], cut: 9, lid: 1 },
  { id: 'shift', name: 'Midnight Shift', abbr: 'MID', hood: 'Railyard', c1: '#1c2a52', c2: '#c0c7d1', c3: '#f25c05', base: 80, style: 'balanced', blurb: 'Clock in at twelve. Nobody clocks out early.', star: ['Andre "Third Rail" Baptiste', 0], cut: 5, lid: 0 },
  { id: 'kings', name: 'Rooftop Kings', abbr: 'RTK', hood: 'Uptown', c1: '#5a2a8c', c2: '#f2c230', c3: '#120a1c', base: 83, style: 'sniper', blurb: 'Flash, gold chains and a ridiculous amount of skill.', star: ['Dante "Skyline" Reyes', 1], cut: 11, lid: 4 },
  { id: 'barn', name: 'Old Barn Originals', abbr: 'OGS', hood: 'The Old Barn', c1: '#5b3a1e', c2: '#efe3c8', c3: '#b3261e', base: 86, style: 'bruiser', blurb: 'They invented half the dirty tricks you know.', star: ['Silas "Pops" Whitecloud', 0], cut: 3, lid: 2 },
  { id: 'synd', name: 'The Syndicate', abbr: 'SYN', hood: 'Everywhere', c1: '#121214', c2: '#d41f3a', c3: '#e8e8e8', base: 90, style: 'balanced', blurb: 'Undefeated. Unbothered. Until now.', star: ['Zeke "The Ledger" Stone', 1], cut: 4, lid: 1 },
];

function buildTeam(sd: Seed, i: number): TeamDef {
  const r = mulberry(1000 + i * 7919);
  // (nobody else answers to the star's name)
  const names = sd.star?.[0].split(' ') ?? [];
  const used = new Set([2000 + FIRST.indexOf(names[0]), 1000 + LAST.indexOf(names[names.length - 1])]);
  const roster = POS.map((pos, k) => genPlayer(r, pos, sd.base, sd.style, `${sd.id}-${k}`, used));
  if (sd.star) {
    const p = roster[sd.star[1]];
    p.name = sd.star[0];
    (Object.keys(p.a) as (keyof Attrs)[]).forEach((k) => {
      if (k !== 'gk') p.a[k] = cl(p.a[k] + 6);
    });
  }
  giveTraits(roster, sd);
  const dress = DRESS[sd.id];
  roster.forEach((p, k) => {
    p.look = face(p.look, p.num + 100 * (i + 1) + k, dress);
    // the ones who hit are tall and thick, the ones who fly are neither
    if (p.pos !== 'G') p.look.build = Math.max(0.9, Math.min(1.18, 1 + (p.a.tgh - p.a.spd) * 0.0045 + (p.look.build - 1.03) * 0.7));
    if (sd.star?.[1] === k) p.look = { ...p.look, eyes: 0, paint: 0, dye: 0, ...dress.star };
  });
  return { id: sd.id, name: sd.name, abbr: sd.abbr, hood: sd.hood, c1: sd.c1, c2: sd.c2, c3: sd.c3, roster, blurb: sd.blurb, cut: sd.cut, lid: sd.lid, mask: THEIRS[sd.id] };
}

const STYLE_TRAIT: Record<Style, Trait | null> = { sniper: 'sniper', bruiser: 'enforcer', speed: 'burner', balanced: null };

/** The star carries the crew's signature; better crews have a second skater with one, the best a goalie too. No dice, so rosters never shift. */
function giveTraits(roster: PlayerDef[], sd: Seed) {
  const star = sd.star ? roster[sd.star[1]] : null;
  if (star) star.trait = STYLE_TRAIT[sd.style] ?? bestTrait(star);
  if (sd.base >= 71) {
    const next = roster.filter((p) => p !== star && p.pos !== 'G').sort((a, b) => overall(b) - overall(a))[0];
    if (next) next.trait = bestTrait(next, star?.trait ? [star.trait] : []);
  }
  if (sd.base >= 80) roster[5].trait = 'wall';
}

export const TEAMS: TeamDef[] = SEEDS.map(buildTeam);

export function teamById(id: string): TeamDef | undefined {
  return TEAMS.find((t) => t.id === id);
}

/** The starting roster for a new player's own crew. */
export function starterCrew(seed: number): TeamDef {
  const r = mulberry(seed);
  const used = new Set<number>();
  const roster = POS.map((pos, k) => genPlayer(r, pos, 64, 'balanced', `my-${k}`, used));
  // five different heads to pick each other out by
  roster.forEach((p, k) => Object.assign(p.look, { top: [TOP.BAND, TOP.CAP, TOP.BARE, TOP.BARE, TOP.LID, TOP.LID][k], eyes: 0, dye: 0, face: (seed + k) % 3 }));
  return { id: 'mine', name: 'Concrete Crew', abbr: 'YOU', hood: 'Your block', c1: '#1f6feb', c2: '#f5f5f5', c3: '#0b0d12', roster, blurb: 'Your crew. Build it up.' };
}

/** No two shirts in a crew the same. Whoever's in `keep` holds on to his number (first come, first served); anybody else who
 *  turns up wearing it takes the next one going. */
export function ownNumbers(roster: PlayerDef[], keep: number[]) {
  const worn = new Set(roster.map((p) => p.num));
  const seen = new Set<number>();
  for (const i of new Set([...keep, ...roster.map((_, k) => k)])) {
    const p = roster[i];
    if (!p) continue;
    if (seen.has(p.num)) {
      while (worn.has(p.num)) p.num = (p.num % 98) + 1;
      worn.add(p.num);
    }
    seen.add(p.num);
  }
}

/** Short display name: nickname if there is one, otherwise the last name. */
export function shortName(n: string): string {
  const m = n.match(/"([^"]+)"/);
  if (m) return m[1];
  const parts = n.trim().split(/\s+/);
  return parts[parts.length - 1];
}

export { mulberry };
