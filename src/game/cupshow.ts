// The Street Cup, off the floor and on it: what each of the four is made of, and how they're stood out for you to look at.
// Only where they are and how lit; scene3d.ts draws them, ui/cup.ts runs the screen.
import type { Fx } from './fx';
import { GLOSS, LIT, PLATE, RGBA, rgba } from './gl3';
import { SkinMesh, loadModels } from './models';

/** A plated trash can on a lump of kerb. The can, what's bolted to it, and the light that comes off it. */
export const CUP_LOOK = [
  { can: '#b9c2cb', fit: '#eef3f7', glow: '#a9d0f5' },
  { can: '#d9804a', fit: '#ffcfa8', glow: '#ff8a48' },
  { can: '#ffcf45', fit: '#fff0b4', glow: '#ffc832' },
  { can: '#4a4d5c', fit: '#ffd257', glow: '#b45cff' },
];

/** What the model's parts are made of: the can, its fittings, dark, white, the holder's shield, concrete. */
export const CUP_MAT = [PLATE, PLATE, LIT, LIT, GLOSS, LIT, LIT];

/** Its colours with this crew's shield on it, or a blank one if nobody's earned it. */
export function cupCols(lvl: number, holder: string | null): RGBA[] {
  const L = CUP_LOOK[lvl] ?? CUP_LOOK[2];
  return [L.can, L.fit, '#17181c', holder ? '#f6f3ea' : '#6d7078', holder ?? '#34363d', '#8d8983', '#ffffff'].map((c) => rgba(c));
}

// ---------------------------------------------------------------- the league belt

/** What each division's belt is made of: the plates, the fittings on them, the strap, and the light that comes off it. */
export const BELT_LOOK = [
  { can: '#7f8b98', fit: '#e4ebf2', strap: '#1b1c21', glow: '#a9d0f5' },
  { can: '#d9804a', fit: '#eef2f6', strap: '#231913', glow: '#ff8a48' },
  { can: '#d3dce6', fit: '#ffcf45', strap: '#15161a', glow: '#ffe9a0' },
  { can: '#ffcf45', fit: '#f4f7fa', strap: '#101115', glow: '#ffc832' },
  { can: '#3a3c48', fit: '#ffd257', strap: '#ece8dc', glow: '#ff5fb0' },
];
export const BELT_MAT = [PLATE, PLATE, LIT, LIT, GLOSS, LIT, LIT];
export function beltCols(lvl: number, holder: string): RGBA[] {
  const L = BELT_LOOK[lvl] ?? BELT_LOOK[0];
  return [L.can, L.fit, L.strap, '#f6f3ea', holder, '#34363d', '#ffffff'].map((c) => rgba(c));
}
/** What's being lifted: one of the cups, or a belt. */
export const prizeLook = (lvl: number, belt?: boolean) => (belt ? BELT_LOOK[lvl] : CUP_LOOK[lvl]) ?? CUP_LOOK[2];

let strap: Promise<Record<string, SkinMesh> | null> | null = null;
let straps: Record<string, SkinMesh> | null = null;
/** The belt, buckled round a man (prop_belt) and pulled tight between his hands (prop_beltup). In a file of its own
 *  (tools/blender/belt.py): only fetched once there's somebody to put it on. */
export const getBelt = () => (strap ??= loadModels('models/belt.bin').then((m) => (straps = m?.m.prop_belt && m.m.prop_beltup ? m.m : null)));
export const peekBelt = () => straps;
/** How big it is over his head, and how far apart that puts his fists. */
export const BELT_K = 1.2;
export const BELT_GRIP = 2.6 * BELT_K;

export const SPOOL_COLS = ['#8f959c', '#8f959c', '#15161a', '#ecebe4', '#8f959c', '#9a7146', '#ffffff'].map((c) => rgba(c));

export interface StoodCup {
  lvl: number;
  x: number;
  y: number;
  /** Which way it's facing. */
  a: number;
  holder: string | null;
  /** How much of the light it's got: 0 in the dark .. 1 picked. */
  on: number;
}

/** How big they're stood: the reel, and the cup on top of it. */
export const REEL_K = 1.12;
export const CUP_K = 1.72;
export const REEL_TOP = 2.05 * REEL_K;

/** 'shelf' is all four in a row; 'side' is the one you're playing for, next to your man; 'lift' is in somebody's hands. */
export type CupMode = 'shelf' | 'side' | 'lift';
/** What a menu asks for: which cup, whose colours are on them, and whether it's over his head already. */
export interface CupSet {
  mode: CupMode;
  lvl: number;
  holders: (string | null)[];
  up?: boolean;
  /** It's a belt they're lifting, and `lvl` is the division. */
  belt?: boolean;
}

export class CupShow {
  cups: StoodCup[] = [];
  sel = 0;
  t = 0;
  /** White hot for a moment when it's picked. */
  heat = 0;

  constructor(
    private fx: Fx,
    public mode: CupMode,
    lvl: number,
    holders: (string | null)[],
  ) {
    this.sel = lvl;
    if (mode === 'shelf') this.cups = [0, 1, 2, 3].map((l) => ({ lvl: l, x: 0, y: 8.7 - l * 5.8, a: 0, holder: holders[l] ?? null, on: l === lvl ? 1 : 0 }));
    else if (mode === 'side') this.cups = [{ lvl, x: 0.4, y: -5, a: 0, holder: holders[lvl] ?? null, on: 1 }];
  }

  pick(l: number) {
    if (this.mode !== 'shelf' || l === this.sel) return;
    this.sel = l;
    this.heat = 1;
    const c = this.cups[l];
    const L = CUP_LOOK[l];
    this.fx.sparks(c.x, c.y, REEL_TOP + 1.8, 16 + l * 6, L.glow, 16);
    this.fx.wave(c.x, c.y, 7 + l, L.glow, 1.1, 0.45);
    this.fx.kick(0.16);
  }

  tick(dt: number) {
    this.t += dt;
    this.heat = Math.max(0, this.heat - dt * 2.2);
    for (const c of this.cups) {
      const on = this.mode !== 'shelf' || c.lvl === this.sel;
      c.on += ((on ? 1 : 0) - c.on) * Math.min(1, dt * 7);
      // the picked one turns to show itself off; the rest wait facing front
      if (on) c.a += dt * (0.55 + this.heat * 5);
      else c.a += Math.atan2(Math.sin(-c.a), Math.cos(-c.a)) * Math.min(1, dt * 4);
    }
    // dust hanging in the light over it
    const c = this.cups.find((q) => q.on > 0.5);
    if (c && Math.random() < dt * 9) {
      const a = Math.random() * 6.283;
      this.fx.add({ x: c.x + Math.cos(a) * 1.9, y: c.y + Math.sin(a) * 1.9, z: REEL_TOP + Math.random() * 4.5, vx: 0, vy: 0, vz: 0.4 + Math.random() * 0.9, life: 1.2 + Math.random(), size: 0.07 + Math.random() * 0.06, color: CUP_LOOK[c.lvl].glow, kind: 4, grav: 0 });
    }
  }
}
