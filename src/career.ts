// WHAT A MAN HAS DONE. Everybody in your crew keeps his own numbers from his first game on, and the one who's you gets paid
// when the goals pile up. Pure: the numbers live on the player himself, so they go wherever he goes.
import type { PlayerDef } from './sim/types';

export interface Career {
  gp: number;
  w: number;
  g: number;
  a: number;
  hit: number;
  ta: number;
  /** Hat tricks, and the most he's had in one game. */
  hat: number;
  bg: number;
  /** His last few games: goals and assists, and whether it was won. */
  last: [number, number, number][];
  /** Nights he's been graded on (JUST YOU): how many, all of it added up, and the best. */
  gr?: { n: number; v: number; best: number };
}

export const noCareer = (): Career => ({ gp: 0, w: 0, g: 0, a: 0, hit: 0, ta: 0, hat: 0, bg: 0, last: [] });
export const careerOf = (p: PlayerDef): Career => p.car || noCareer();

export interface Night {
  g: number;
  a: number;
  hit: number;
  ta: number;
}

/** Another one in the book. */
export function addNight(p: PlayerDef, n: Night, won: boolean): Career {
  const c = (p.car = { ...careerOf(p) });
  c.gp++;
  if (won) c.w++;
  c.g += n.g;
  c.a += n.a;
  c.hit += n.hit;
  c.ta += n.ta;
  if (n.g >= 3) c.hat++;
  c.bg = Math.max(c.bg, n.g);
  c.last = [...c.last, [n.g, n.a, won ? 1 : 0] as [number, number, number]].slice(-5);
  return c;
}

/** And what he got for it, out of a hundred. True if he's never done better. */
export function addGrade(p: PlayerDef, v: number): boolean {
  const c = (p.car = { ...careerOf(p) });
  const g = c.gr || { n: 0, v: 0, best: 0 };
  c.gr = { n: g.n + 1, v: Math.round((g.v + v) * 10) / 10, best: Math.max(g.best, Math.round(v)) };
  return g.n > 0 && Math.round(v) > g.best;
}
/** What he usually gets (0..100), once there's enough to go on. */
export const usual = (c: Career) => (c.gr?.n ? c.gr.v / c.gr.n : null);

export interface Mark {
  /** Career goals. */
  g: number;
  name: string;
  cash: number;
  /** A gear bag with it: 0 plain, 1 gold. */
  bag?: number;
}
const MARKS: Mark[] = [
  { g: 1, name: 'FIRST ONE', cash: 30 },
  { g: 5, name: 'GETTING NOTICED', cash: 50 },
  { g: 10, name: 'DOUBLE FIGURES', cash: 60, bag: 0 },
  { g: 25, name: 'TWENTY-FIVE', cash: 120, bag: 0 },
  { g: 50, name: 'FIFTY CLUB', cash: 200, bag: 1 },
  { g: 75, name: 'SEVENTY-FIVE', cash: 220, bag: 0 },
  { g: 100, name: 'THE CENTURY', cash: 400, bag: 1 },
  { g: 150, name: 'ONE FIFTY', cash: 350, bag: 0 },
  { g: 200, name: 'TWO HUNDRED', cash: 500, bag: 1 },
  { g: 300, name: 'THREE HUNDRED', cash: 600, bag: 1 },
  { g: 400, name: 'FOUR HUNDRED', cash: 700, bag: 1 },
  { g: 500, name: 'FIVE HUNDRED CLUB', cash: 1000, bag: 1 },
];
/** The nth mark: past five hundred they come every two hundred and fifty, for as long as he keeps scoring. */
export const markAt = (i: number): Mark => MARKS[i] ?? { g: 500 + (i - MARKS.length + 1) * 250, name: `${500 + (i - MARKS.length + 1) * 250} GOALS`, cash: 1000, bag: 1 };
/** The next one he's got to get to. */
export function nextMark(g: number): Mark {
  let i = 0;
  while (markAt(i).g <= g) i++;
  return markAt(i);
}
/** The last one he's passed, if he's passed any. */
export function lastMark(g: number): Mark | null {
  let i = 0;
  while (markAt(i).g <= g) i++;
  return i ? markAt(i - 1) : null;
}
/** Whatever he went past getting from `was` to `now`. */
export function marksPassed(was: number, now: number): Mark[] {
  const out: Mark[] = [];
  for (let i = 0; markAt(i).g <= now; i++) if (markAt(i).g > was) out.push(markAt(i));
  return out;
}
/** What to shout when this one goes in: '' for an ordinary goal. */
export function goalCall(n: number): string {
  if (n === 1) return 'YOUR FIRST GOAL';
  const m = MARKS.find((q) => q.g === n);
  return m || (n > 500 && n % 250 === 0) ? `CAREER GOAL ${n}` : '';
}
