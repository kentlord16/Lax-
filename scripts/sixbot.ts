// Somebody working out SIX DOWN's keepers: npx vite-node scripts/sixbot.ts [days] [first day of 2027 to start at]
// How many goes it takes somebody who only goes by what's stamped on the cards, and somebody who also thinks about where he was;
// and whether there's a way past every one of them at all.
import { type Aim, LIKE, CARDS, type CardId, GOES, HARD, HIGH, LOW, SAME, SPECIALS, type Tonight, type Tried, WIDE, aimAt, downs, tonights, tryOn } from '../src/six';

export const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Anywhere a person would think of putting one: the corners, the sides, and over and under him. */
const SPOTS: [number, number][] = [[-WIDE, HIGH], [WIDE, HIGH], [-WIDE, LOW], [WIDE, LOW], [-WIDE, 2.4], [WIDE, 2.4], [0, HIGH], [0, LOW]];
const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < SAME;

export type Mind = 'casual' | 'thinks';
/** Goes till they're all down (`max` + 1: never got there). */
export function crack(T: Tonight, mind: Mind, r: () => number, max = GOES): { n: number; best: number; log: string[] } {
  const pick = <V>(l: V[]) => l[Math.floor(r() * l.length)];
  const mix = <V>(l: readonly V[]) => l.map((v) => [r(), v] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const jog = (v: number) => v + (r() - 0.5) * 0.5;
  /** The stamp on a card: it worked, it got stopped, or he knew all about it. */
  const card: Partial<Record<CardId, 1 | 0.5 | 0>> = {};
  /** A plain one there: how often it's been in, and how often not. */
  const spot = SPOTS.map(() => [0, 0]);
  let l: (Aim | null)[] = Array(6).fill(null);
  let was: Tried[] = [];
  let best = 0;
  const stuck: number[] = [];
  const log: string[] = [];
  const place = (k: CardId, i: number): [number, number] => {
    // (nobody puts two in the same place: it says so)
    let c = SPOTS.map((_, j) => j).filter((j) => !l.some((q) => q && near([q.y, q.z], SPOTS[j])));
    if (!c.length) c = SPOTS.map((_, j) => j);
    if (k === 'hop') c = c.filter((j) => SPOTS[j][1] > 2).length ? c.filter((j) => SPOTS[j][1] > 2) : c;
    if (mind === 'thinks') {
      if (k === 'hot') {
        // where he is: and he's been seen to be there
        const w = was[i];
        return w ? [w.y, w.z] : [0, 2.4];
      }
      // the best there's been, or somewhere that hasn't been tried; and if it follows another, well away from it
      const p = i ? l[i - 1] : null;
      const s = (j: number) => (spot[j][0] + 0.5) / (spot[j][0] + spot[j][1] + 1) + (p && (k === 'quick' || k === 'lob') ? Math.hypot(p.y - SPOTS[j][0], p.z - SPOTS[j][1]) * 0.08 : 0) - (j > 5 ? 0.2 : 0) + r() * 0.15;
      return SPOTS[c.sort((a, b) => s(b) - s(a))[0]];
    }
    return SPOTS[pick(c)];
  };
  for (let g = 1; g <= max; g++) {
    const old = l;
    l = old.map((q, i) => (q && was[i]?.m === 'in' ? q : null));
    for (const i of g === 1 ? [0, 1, 2, 3, 4, 5] : mix([0, 1, 2, 3, 4, 5])) {
      if (l[i]) continue;
      const free = SPECIALS.filter((k) => !l.some((q) => q?.k === k) && card[k] !== 0);
      const sure = free.filter((k) => card[k] === 1);
      const fresh = free.filter((k) => card[k] === undefined);
      const k: CardId = sure.length ? pick(sure) : fresh.length && r() < 0.8 ? pick(fresh) : r() < 0.35 && free.length ? pick(free) : 'snap';
      const [y, z] = place(k, i);
      l[i] = aimAt(k, jog(y), jog(z));
    }
    // (stuck on the last one or two: something he'll fall for anywhere can go where this one won't, and this one gets the good corner)
    if (mind === 'thinks' && g > 2)
      for (let i = 0; i < 6; i++) {
        if (was[i].m === 'in' || (stuck[i] = (stuck[i] || 0) + 1) < 2 || card[l[i]!.k] === 1) continue;
        const j = mix([0, 1, 2, 3, 4, 5]).find((j) => j !== i && was[j].tells === l[j]!.k && l[j]!.k !== 'hot' && Math.hypot(l[j]!.y, l[j]!.z - 2.4) > Math.hypot(l[i]!.y, l[i]!.z - 2.4) - 0.2);
        if (j === undefined) continue;
        const [a, b] = [l[i]!, l[j]!];
        l[i] = { ...a, y: b.y, z: b.z };
        l[j] = { ...b, y: a.y, z: a.z };
      }
    was = tryOn(l as Aim[], T.k, T.seed);
    (l as Aim[]).forEach((q, i) => {
      const { m, tells } = was[i];
      if (q.k !== 'snap') card[q.k] = m === 'in' ? 1 : tells === 'no' + q.k ? 0 : Math.max(0.5, card[q.k] || 0) as 1 | 0.5;
      if (q.k === 'snap' || card[q.k] === 0.5) SPOTS.forEach((s, j) => near([q.y, q.z], s) && spot[j][m === 'in' ? 0 : 1]++);
    });
    const n = downs(was);
    best = Math.max(best, n);
    log.push(`${n}  ` + (l as Aim[]).map((q, i) => `${{ in: 'O', near: '-', no: '.' }[was[i].m]}${q.k}(${q.y},${q.z})`).join(' '));
    if (n === 6) return { n: g, best, log };
  }
  return { n: max + 1, best, log };
}

/** Is there a way past him? How many tries at random changes it takes to find one. */
export function wayPast(T: Tonight, r: () => number, max = 4000): number {
  const pick = <V>(l: readonly V[]) => l[Math.floor(r() * l.length)];
  const one = (l: (Aim | null)[]) => {
    const k = pick(CARDS).id;
    const [y, z] = pick(SPOTS);
    return aimAt(k !== 'snap' && l.some((q) => q?.k === k) ? 'snap' : k, y + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6);
  };
  let l: Aim[] = [];
  for (let i = 0; i < 6; i++) l.push(one(l));
  let b = 0;
  for (let n = 1; n <= max; n++) {
    const q = [...l] as (Aim | null)[];
    const j = Math.floor(r() * 6);
    q[j] = null;
    q[j] = one(q);
    const s = downs(tryOn(q as Aim[], T.k, T.seed));
    if (s === 6) return n;
    if (s >= b || r() < 0.03) (l = q as Aim[]), (b = s);
  }
  return 0;
}
export const dayOf = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);

if (!process.env.LIB && process.argv[1]?.includes("vite-node")) {
  const N = +(process.argv[2] || 140);
  const D0 = +(process.argv[3] || 0);
  // (somebody else to try: LIKE='{"react":[0.3,0.28,0.25]}')
  if (process.env.LIKE) Object.assign(LIKE, JSON.parse(process.env.LIKE));
  for (const mind of ['casual', 'thinks'] as Mind[]) {
    const by: number[][] = [0, 1, 2].map(() => Array(GOES + 2).fill(0));
    const best = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const T = tonights(dayOf(D0 + i));
      for (let s = 0; s < 8; s++) {
        const q = crack(T, mind, rng(i * 977 + s * 31 + 5));
        by[T.hard][q.n]++;
        best[T.hard] += q.best;
      }
    }
    console.log(`${mind}:`);
    by.forEach((b, h) => {
      const n = b.reduce((a, v) => a + v, 0) || 1;
      const ok = n - b[GOES + 1];
      const mean = b.slice(0, GOES + 1).reduce((a, v, k) => a + v * k, 0) / Math.max(1, ok);
      console.log(`  ${HARD[h].padEnd(7)} ${b.slice(1).map((v, k) => `${k + 1 > GOES ? 'X' : k + 1}:${String(Math.round((v / n) * 100)).padStart(3)}%`).join(' ')}   got there ${Math.round((ok / n) * 100)}%, in ${mean.toFixed(1)}; best on average ${(best[h] / n).toFixed(1)}`);
    });
  }
  const no: string[] = [];
  let sum = 0;
  const M = Math.min(N, +(process.env.WAYS || 40));
  for (let i = 0; i < M; i++) {
    const n = wayPast(tonights(dayOf(D0 + i)), rng(i + 9), 2000);
    if (!n) no.push(dayOf(D0 + i));
    sum += n;
  }
  if (M) console.log(`a way past: ${M - no.length} of ${M}, found after ${Math.round(sum / Math.max(1, M - no.length))} tries`, no.join(' '));
}
