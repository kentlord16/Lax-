// Signature traits: one per player at most. Each bends a single rule a little,
// so a crew's best players feel different to play with and against.
import { BM, PS } from './types';
import type { P, PlayerDef, S } from './types';

export type Trait = 'sniper' | 'cannon' | 'enforcer' | 'burner' | 'playmaker' | 'pest' | 'wall' | 'clutch';

export interface TraitInfo {
  name: string;
  desc: string;
  color: string;
  /** Goalie only, or skaters only. */
  gk: boolean;
}

export const TRAITS: Record<Trait, TraitInfo> = {
  sniper: { name: 'DEAD EYE', desc: 'A wider sweet spot on the release, and it finds the corners.', color: '#2bd65b', gk: false },
  cannon: { name: 'HEAVY SHOT', desc: 'Shots come off harder and punch through blockers.', color: '#ff8a1f', gk: false },
  enforcer: { name: 'WRECKING BALL', desc: 'His hits land harder, and yours bounce off him.', color: '#ff3b3b', gk: false },
  burner: { name: 'AFTERBURNER', desc: 'Faster flat out, and the legs last longer.', color: '#3fd0ff', gk: false },
  playmaker: { name: 'DIME', desc: 'Passes get there faster and truer. One-timers off them go in more.', color: '#ffd23f', gk: false },
  pest: { name: 'PICKPOCKET', desc: 'Stick checks strip it more often and reset quicker.', color: '#c77dff', gk: false },
  clutch: { name: 'ICE VEINS', desc: 'Shoots better in the fourth or overtime when it is close.', color: '#9fe7ff', gk: false },
  wall: { name: 'BRICK WALL', desc: 'Takes a little off every shot he faces.', color: '#e8e8e8', gk: true },
};

export const TRAIT_KEYS = Object.keys(TRAITS) as Trait[];

export function isTrait(v: unknown): v is Trait {
  return typeof v === 'string' && (TRAIT_KEYS as string[]).includes(v);
}

/** Traits a player in this position can learn. */
export function traitsFor(pos: PlayerDef['pos']): Trait[] {
  return TRAIT_KEYS.filter((k) => TRAITS[k].gk === (pos === 'G'));
}

/** The trait that suits a player's ratings best (used to hand out traits to CPU crews). */
export function bestTrait(p: PlayerDef, not: Trait[] = []): Trait {
  if (p.pos === 'G') return 'wall';
  const a = p.a;
  const pick: [Trait, number][] = [
    ['sniper', a.sht],
    ['cannon', a.pow - 1],
    ['enforcer', a.tgh - (p.pos === 'D' ? 0 : 3)],
    ['burner', a.spd - 1],
    ['playmaker', a.stk - (p.pos === 'T' ? 0 : 2)],
    ['pest', a.def - 2],
  ];
  pick.sort((x, y) => y[1] - x[1]);
  return (pick.find((x) => !not.includes(x[0])) ?? pick[0])[0];
}

/** Perfect-release window on the shot charge. */
export function perfectWin(p: { tr?: Trait | ''; gw?: number }): [number, number] {
  const w = p.gw || 0;
  return p.tr === 'sniper' ? [0.74 - w, 1.06 + w * 0.6] : [0.8 - w, 1.0 + w * 0.6];
}

export function isPerfect(p: { tr?: Trait | ''; gw?: number }, charge: number): boolean {
  const [lo, hi] = perfectWin(p);
  return charge >= lo && charge <= hi;
}

/** ICE VEINS is on: fourth quarter or overtime, within a goal. */
export function clutchOn(s: S): boolean {
  return s.q >= 4 && Math.abs(s.score[0] - s.score[1]) <= 1;
}

/** Is this player's trait doing something right now? Drives the coloured ring under him. */
export function traitLive(s: S, p: P): boolean {
  const b = s.ball;
  switch (p.tr) {
    case 'clutch':
      return clutchOn(s) && (b.owner === p.id || p.charge > 0);
    case 'burner':
      return Math.hypot(p.vx, p.vy) > 21;
    case 'sniper':
    case 'cannon':
      return p.charge > 0.3;
    case 'enforcer':
      return p.st === PS.HIT;
    case 'pest':
      return p.st === PS.CHECK;
    case 'playmaker':
      return b.owner === p.id || (b.mode === BM.PASS && b.from === p.id);
    case 'wall':
      // a shot coming at his net
      return b.mode === BM.SHOT && Math.sign(b.vx) === Math.sign(p.x);
    default:
      return false;
  }
}
