// KEEPING IT A GAME. The best one's the one you might lose. So there's a count of how far you've outgrown the level you play at: win
// comfortably and whoever's next turns up that bit sharper (half a level at the very most, so PRO's still PRO), and when that isn't
// enough either, the results screen says it's time you moved up. Losing has always been looked after: ease() in sim/sim.ts.

export const LEVELS = ['ROOKIE', 'PRO', 'ALL-STAR', 'LEGEND'];
/** In a line each. */
export const LEVEL_SAYS = ['They give you room.', 'A proper game.', 'They read your passes and finish their hits.', 'No soft touch. Ever.'];
/** Once each: what your first win on a level's worth. */
export const FIRST_PAY = [0, 100, 150, 250];

export interface Form {
  /** The level it's about. */
  d: number;
  /** 0..1: how far past it you are. */
  k: number;
  /** Told so already, at this level. */
  told?: boolean;
}

/** Won by that much (or lost): where that leaves you. */
export function formAfter(f: Form | undefined, d: number, margin: number): Form {
  const same = f && f.d === d ? f : { d, k: 0 };
  const by = margin >= 6 ? 0.5 : margin >= 3 ? 0.34 : margin > 0 ? 0.14 : margin > -3 ? -0.25 : -0.5;
  return { ...same, k: Math.max(0, Math.min(1, Math.round((same.k + by) * 100) / 100)) };
}

/** What they come at you with: the level you asked for, and up to half of the way to the next. */
export const levelFor = (f: Form | undefined, d: number) => (f && f.d === d ? d + 0.5 * f.k : d);

/** Time to move up? */
export const outgrown = (f: Form | undefined, d: number) => !!f && f.d === d && d < 3 && f.k >= 1;
