import { PS, PStat, S } from './types';

/** What gets a man noticed over a quarter: goals first, then whatever else he's been up to. */
const COUNTS: [keyof PStat, number][] = [
  ['g', 10],
  ['a', 6],
  ['sv', 2.2],
  ['ta', 2.5],
  ['hit', 1.6],
  ['lb', 0.3],
];

/** What he's done since the last horn. */
const since = (s: S, id: number, k: keyof PStat) => s.stats[id][k] - (s.was[id]?.[k] ?? 0);

/** Who had the best of the quarter just gone, or -1 if nobody did a thing. With one crew somebody's own it's his man, unless
 *  one of theirs was a good deal better (and you'd have noticed: a goal, or a goalie who's had plenty to do). */
export function manOfIt(s: S): number {
  let best = 1.2;
  let man = -1;
  for (const p of s.P) {
    if (p.st === PS.BOX) continue;
    let v = 0;
    for (const [k, w] of COUNTS) if (k !== 'sv' || p.gk) v += since(s, p.id, k) * w;
    if (s.cfg.human[p.team] && !s.cfg.human[1 - p.team]) v = v ? v * 1.4 + (v < 8 ? 4 : 0) : 0;
    if (v > best) {
      best = v;
      man = p.id;
    }
  }
  return man;
}

/** Who the winners pile on at the end: whoever scored last if that was one of theirs, or else their best man of the night (and
 *  if nobody's done a thing, the one somebody's got hold of). */
export function heroOf(s: S, w: number): number {
  const ls = s.P[s.lastScorer];
  if (ls && ls.team === w && !ls.gk && ls.st !== PS.BOX) return ls.id;
  let best = -1;
  let man = -1;
  for (const p of s.P) {
    if (p.team !== w || p.gk || p.st === PS.BOX) continue;
    let v = p.id === s.ctrl[w] ? 0.2 : 0;
    for (const [k, n] of COUNTS) if (k !== 'sv') v += s.stats[p.id][k] * n;
    if (v > best) {
      best = v;
      man = p.id;
    }
  }
  return man;
}

/** The two things to say about it, as 'g 2,a 1'. */
export function deeds(s: S, id: number): string {
  const out: string[] = [];
  for (const [k] of COUNTS) {
    const n = since(s, id, k);
    if (n > 0 && k !== 'lb' && (k !== 'sv' || s.P[id].gk)) out.push(`${k} ${n}`);
  }
  return out.slice(0, 2).join(',');
}

const WORDS: Record<string, [string, string]> = {
  g: ['GOAL', 'GOALS'],
  a: ['ASSIST', 'ASSISTS'],
  sv: ['SAVE', 'SAVES'],
  ta: ['TAKEAWAY', 'TAKEAWAYS'],
  hit: ['HIT', 'HITS'],
};

/** The same, in words. */
export const inWords = (d: string) =>
  d
    .split(',')
    .filter(Boolean)
    .map((x) => {
      const [k, n] = x.split(' ');
      return `${n} ${WORDS[k]?.[+n === 1 ? 0 : 1] ?? ''}`;
    })
    .join('  ·  ');
