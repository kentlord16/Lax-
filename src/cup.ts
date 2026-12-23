// The Street Cup: eight crews, one bracket, three games to lift it. Knockout, so a game level at the horn
// goes straight to a shootout. Pure: the store keeps the bracket, the UI draws it.

export interface Tie {
  a: string;
  b: string;
  sa?: number;
  sb?: number;
  /** Shootout tally, if it was level at the horn. */
  so?: [number, number];
  w?: string;
}

export interface Cup {
  lvl: number;
  seed: number;
  /** Quarter-finals, semi-finals, final. Your tie is always the first one, you on side a. */
  rounds: Tie[][];
  round: number;
  /** The round you went out in. */
  out?: number;
  champ?: string;
}

export interface CupLevel {
  name: string;
  diff: number;
  /** What they really play at: three in a row's hard enough without the last word in computers. */
  hard: number;
  /** The seven crews you share the bracket with, weakest first. */
  pool: string[];
  /** What winning the quarter, the semi and the final pays. */
  prize: [number, number, number];
}

export const CUP_QLEN = 75;
export const CUP_LEVELS: CupLevel[] = [
  { name: 'ROOKIE CUP', diff: 0, hard: 0.15, pool: ['rats', 'dogs', 'wreck', 'ghosts', 'bulls', 'vipers', 'shift'], prize: [60, 120, 300] },
  { name: 'PRO CUP', diff: 1, hard: 0.85, pool: ['dogs', 'wreck', 'ghosts', 'bulls', 'vipers', 'shift', 'kings'], prize: [100, 180, 450] },
  { name: 'ALL-STAR CUP', diff: 2, hard: 1.4, pool: ['wreck', 'ghosts', 'bulls', 'vipers', 'shift', 'kings', 'barn'], prize: [150, 260, 650] },
  { name: 'LEGEND CUP', diff: 3, hard: 2.1, pool: ['ghosts', 'bulls', 'vipers', 'shift', 'kings', 'barn', 'synd'], prize: [220, 380, 1000] },
];

export const ROUND_NAMES = ['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];
export const ME = 'mine';

/** Whose colours are on it: whoever won the last one you played in, you if you've lifted it before anybody was counting, and
 *  until then the best crew in its draw. */
export const holderOf = (lvl: number, held: (string | null | undefined)[] | undefined, lifted: number) => held?.[lvl] || (lifted > 0 ? ME : CUP_LEVELS[lvl].pool[CUP_LEVELS[lvl].pool.length - 1]);

/** The ties you've won so far, first to last. */
export const myRun = (c: Cup) => c.rounds.map((r) => r[0]).filter((t) => t.a === ME && t.w === ME);

function rng(seed: number) {
  let r = seed >>> 0 || 1;
  return () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** A fresh bracket. You open against the weakest crew; the strongest sits in the other half. */
export function newCup(lvl: number, seed: number): Cup {
  const w = CUP_LEVELS[lvl].pool;
  const q: Tie[] = [
    { a: ME, b: w[0] },
    { a: w[3], b: w[4] },
    { a: w[1], b: w[6] },
    { a: w[2], b: w[5] },
  ];
  return { lvl, seed, rounds: [q], round: 0 };
}

/** The tie you play next, or null once you're out or it's over. */
export function myTie(c: Cup): Tie | null {
  if (c.out !== undefined || c.champ) return null;
  return c.rounds[c.round]?.[0] ?? null;
}

/** A computer-only tie, by strength with plenty of luck in it. */
export function simTie(t: Tie, ovr: (id: string) => number, rnd: () => number) {
  const pa = 1 / (1 + Math.pow(10, (ovr(t.b) - ovr(t.a)) / 10));
  const aWins = rnd() < pa;
  const lo = 2 + Math.floor(rnd() * 5);
  if (rnd() < 0.14) {
    t.sa = t.sb = lo + 1;
    const k = 2 + Math.floor(rnd() * 3);
    t.so = aWins ? [k, k - 1] : [k - 1, k];
  } else {
    const hi = lo + 1 + Math.floor(rnd() * 3);
    t.sa = aWins ? hi : lo;
    t.sb = aWins ? lo : hi;
  }
  t.w = aWins ? t.a : t.b;
}

/** Bank your game in the current round, play out the rest of it, and draw the next (or finish the cup). */
export function recordMine(c: Cup, sa: number, sb: number, won: boolean, so: [number, number] | undefined, ovr: (id: string) => number): Cup {
  const tie = myTie(c);
  if (!tie) return c;
  const rnd = rng(c.seed + c.round * 7919);
  tie.sa = sa;
  tie.sb = sb;
  tie.so = so;
  tie.w = won ? ME : tie.b;
  if (!won) c.out = c.round;
  // the rest of this round, then (if you're out) the rest of the cup
  for (;;) {
    const ties = c.rounds[c.round];
    for (const t of ties) if (!t.w) simTie(t, ovr, rnd);
    if (ties.length === 1) {
      c.champ = ties[0].w;
      return c;
    }
    const next: Tie[] = [];
    for (let i = 0; i < ties.length; i += 2) next.push({ a: ties[i].w!, b: ties[i + 1].w! });
    c.rounds.push(next);
    c.round++;
    if (c.out === undefined) return c;
  }
}
