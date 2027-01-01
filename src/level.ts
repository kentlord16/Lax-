// PLAYERS WHO GET BETTER BY PLAYING. Every game each of your six earns experience for what he did; when he's got enough he
// goes up a level and you choose what he's been working on. Pure: the store keeps the numbers on the player himself.
import type { Attrs, PlayerDef } from './sim/types';

export const LV_MAX = 25;
/** Experience to get from this level to the next. */
export const needFor = (lv: number) => 90 + Math.min(lv, 15) * 26;

export interface Line {
  g: number;
  a: number;
  sh: number;
  hit: number;
  ta: number;
  lb: number;
  sv: number;
}

/** What a game was worth to him. Longer games have more in them, so there's a lid on it. */
export function xpFrom(l: Line, gk: boolean, won: boolean, star: boolean): number {
  const v = 12 + (won ? 10 : 0) + (star ? 15 : 0) + (gk ? l.sv * 3.2 : l.g * 9 + l.a * 7 + l.sh + l.hit * 1.6 + l.ta * 3 + l.lb * 1.2);
  return Math.round(Math.min(110, v));
}

export interface LevelUp {
  from: number;
  to: number;
}

/** Bank it. Returns the levels he went up, if any (each one waits in `up` until you've chosen). */
export function addXp(p: PlayerDef, v: number): LevelUp | null {
  const from = (p.lv ||= 1);
  if (from >= LV_MAX) return null;
  p.xp = (p.xp || 0) + v;
  while (p.lv < LV_MAX && p.xp >= needFor(p.lv)) {
    p.xp -= needFor(p.lv);
    p.lv++;
    p.up = (p.up || 0) + 1;
  }
  if (p.lv >= LV_MAX) p.xp = 0;
  return p.lv > from ? { from, to: p.lv } : null;
}

export interface Pick {
  name: string;
  d: string;
  add: Partial<Attrs>;
  /** One of the big ones, every fifth level. */
  big?: boolean;
}

const SKATER: Pick[] = [
  { name: 'QUICK FEET', d: 'Gets there first.', add: { spd: 2 } },
  { name: 'SHOOTING TIL DARK', d: 'Finds the corners.', add: { sht: 2 } },
  { name: 'WALL BALL', d: 'Cleaner hands, harder to strip.', add: { stk: 2 } },
  { name: 'HEAVY SHOT', d: 'Goalies feel it.', add: { pow: 2 } },
  { name: 'FILM STUDY', d: 'Sees the pass before it’s thrown.', add: { def: 2 } },
  { name: 'GYM RAT', d: 'Hits harder and stays up.', add: { tgh: 2 } },
  { name: 'SNIPER SCHOOL', d: 'Where it’s going and how hard.', add: { sht: 1, pow: 1 } },
  { name: 'TWO-WAY MAN', d: 'Runs back as hard as he runs up.', add: { spd: 1, def: 1 } },
  { name: 'STREET BALL', d: 'All hands and elbows.', add: { stk: 1, tgh: 1 } },
];
const BIG_SKATER: Pick[] = [
  { name: 'THE FULL SUMMER', d: 'Came back better at everything.', add: { spd: 1, sht: 1, pow: 1, stk: 1, def: 1, tgh: 1 }, big: true },
  { name: 'ANOTHER GEAR', d: 'Nobody’s catching him now.', add: { spd: 4 }, big: true },
  { name: 'PURE SCORER', d: 'Give him the ball.', add: { sht: 3, pow: 2 }, big: true },
  { name: 'BRICK WALL', d: 'Go around him. If you can.', add: { tgh: 3, def: 2 }, big: true },
  { name: 'BALL ON A STRING', d: 'Good luck getting it off him.', add: { stk: 4, spd: 1 }, big: true },
];
const GOALIE: Pick[] = [
  { name: 'TENNIS BALLS', d: 'Quicker hands.', add: { gk: 1 } },
  { name: 'BAREFOOT DRILLS', d: 'Across the crease faster.', add: { spd: 3 } },
  { name: 'OUTLET PASSES', d: 'Starts the break himself.', add: { stk: 3 } },
];
const BIG_GOALIE: Pick[] = [
  { name: 'BRICK BY BRICK', d: 'There’s nothing to shoot at.', add: { gk: 3 }, big: true },
  { name: 'CAT REFLEXES', d: 'Quick hands and quicker feet.', add: { gk: 2, spd: 3 }, big: true },
  { name: 'THIRD DEFENDER', d: 'Reads it, stops it, throws it.', add: { gk: 2, stk: 3 }, big: true },
];

/** What a man at this level could have been working on: three to choose from. The same three until you've chosen. */
export function choices(p: PlayerDef, gk: boolean): Pick[] {
  const at = (p.lv || 1) - (p.up || 0) + 1;
  let s = 17;
  for (const c of p.id + ':' + at) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const list = [...(at % 5 === 0 ? (gk ? BIG_GOALIE : BIG_SKATER) : gk ? GOALIE : SKATER)];
  const out: Pick[] = [];
  while (out.length < 3 && list.length) out.push(list.splice(Math.floor(r() * list.length), 1)[0]);
  return out;
}

/** He's been working on it. */
export function train(p: PlayerDef, c: Pick) {
  for (const [k, v] of Object.entries(c.add) as [keyof Attrs, number][]) p.a[k] = Math.min(99, p.a[k] + v);
  p.up = Math.max(0, (p.up || 0) - 1);
}

/** How far through his level he is, 0..1. */
export const progress = (p: PlayerDef) => ((p.lv || 1) >= LV_MAX ? 1 : (p.xp || 0) / needFor(p.lv || 1));
