// TODAY'S THREE: a sixty (rapid.ts), a barrage (barrage.ts) and a keeper (six.ts), new every day and the same for everybody.
// All three of them is a stamp on the card, and seven stamps is a legend bag. The card can wait: miss a day, or a month, and it's
// right where it was left. Pure: store.ts knows what's been played and pays up, ui/today.ts is the page.
export type ThreeId = 'rapid' | 'barrage' | 'six';
export const THREE: readonly ThreeId[] = ['rapid', 'barrage', 'six'];
export const STAMPS = 7;
export const STAMP_PAY = 100;
export const STAMP_XP = 25;

export interface StampCard {
  /** The last day there was one. */
  day: string;
  /** How many there've ever been. */
  n: number;
}

export interface Three {
  done: Record<ThreeId, boolean>;
  /** How many of them that is, and the ones that aren't. */
  n: number;
  left: ThreeId[];
  /** Today's stamp's been had, or it's there for the taking. */
  stamped: boolean;
  ready: boolean;
  /** On the card as it is (seven's a full one: it's a new card from the next). */
  card: number;
}

/** On the card, when there've been this many. */
export const onCard = (n: number) => (n > 0 ? ((n - 1) % STAMPS) + 1 : 0);

export function threeNow(done: Record<ThreeId, boolean>, c: StampCard | undefined, day: string): Three {
  const left = THREE.filter((k) => !done[k]);
  const stamped = c?.day === day;
  return { done, n: THREE.length - left.length, left, stamped, ready: !left.length && !stamped, card: onCard(c?.n || 0) };
}

/** Today's, on it goes: which one of the seven it is, and whether that's the lot. Nothing if it's been done. */
export function stampIt(c: StampCard | undefined, day: string): { c: StampCard; at: number; full: boolean } | null {
  if (c?.day === day) return null;
  const n = (c?.n || 0) + 1;
  const at = onCard(n);
  return { c: { day, n }, at, full: at === STAMPS };
}

/** Whatever was in a save, as a card. */
export function tidyCard(c: unknown): StampCard | undefined {
  const q = c as StampCard | undefined;
  return q && typeof q.day === 'string' && Number.isFinite(q.n) && q.n > 0 ? { day: q.day.slice(0, 12), n: Math.floor(q.n) } : undefined;
}
