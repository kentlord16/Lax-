// Asking somebody what they think of it: only when it's just gone well, and not often. Pure.

export interface RateSave {
  /** When they were last asked, and how many games they'd played. */
  at: number;
  g: number;
  n: number;
}

export interface Moment {
  won: boolean;
  /** Wins in a row, now. */
  streak: number;
  /** Something they'll remember: a cup, a promotion, a medal, a best ever. */
  big: boolean;
}

export const MIN_GAMES = 8;
const REST = 75 * 24 * 3600e3;

export function goodTime(m: Moment, games: number, last: RateSave | undefined, now: number): boolean {
  if (games < MIN_GAMES || !m.won || !(m.big || m.streak >= 3)) return false;
  return !last || (now - last.at > REST && games - last.g >= 20 && last.n < 4);
}
