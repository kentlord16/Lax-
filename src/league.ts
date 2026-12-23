// Ranks, the weekly league, side-bet odds and the daily streak. Pure functions:
// the save (store.ts) and the screens call in here, and the tests poke at it directly.
import { TEAMS, mulberry, teamById, teamOverall } from './data/teams';

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------- REP ranks

export interface Tier {
  name: string;
  min: number;
  col: string;
  /** Cash for reaching it the first time. */
  bonus: number;
}

export const TIERS: Tier[] = [
  { name: 'ROOKIE', min: 0, col: '#9aa0a8', bonus: 0 },
  { name: 'STREET', min: 300, col: '#d08a4a', bonus: 100 },
  { name: 'BLOCK', min: 750, col: '#cfd6de', bonus: 200 },
  { name: 'CITY', min: 1350, col: '#ffd34a', bonus: 350 },
  { name: 'ALL-CITY', min: 2100, col: '#3cf0ff', bonus: 500 },
  { name: 'LEGEND', min: 3000, col: '#ff3fa4', bonus: 1000 },
];
const ROMAN = ['III', 'II', 'I'];

export interface Rank {
  /** Tier index. */
  t: number;
  tier: Tier;
  /** Step inside the tier: 0 = III, 1 = II, 2 = I (legends: 3). */
  step: number;
  label: string;
  lo: number;
  hi: number;
  /** Progress from lo to hi, 0..1. */
  frac: number;
}

/** Where a REP total sits: tier, step within it (III, II, I) and how far to the next step. */
export function rankOf(rep: number): Rank {
  rep = Math.max(0, rep);
  let t = 0;
  while (t + 1 < TIERS.length && rep >= TIERS[t + 1].min) t++;
  const tier = TIERS[t];
  if (t === TIERS.length - 1) {
    // legends keep counting in 500s so there is always a next mark
    const lo = tier.min + Math.floor((rep - tier.min) / 500) * 500;
    return { t, tier, step: 3, label: 'LEGEND', lo, hi: lo + 500, frac: (rep - lo) / 500 };
  }
  const w = (TIERS[t + 1].min - tier.min) / 3;
  const step = Math.min(2, Math.floor((rep - tier.min) / w));
  const lo = Math.round(tier.min + step * w);
  const hi = Math.round(tier.min + (step + 1) * w);
  return { t, tier, step, label: `${tier.name} ${ROMAN[step]}`, lo, hi, frac: (rep - lo) / (hi - lo) };
}

export type Kind = 'quick' | 'circuit' | 'online' | 'league';

export interface RepGame {
  won: boolean;
  kind: Kind;
  diff: number;
  margin: number;
  /** Wins in a row before this game. */
  streak: number;
  qLen: number;
  forfeit?: boolean;
}

/** REP won or lost for one game. Losses can drop a step but never out of a tier already reached. */
export function repDelta(rep: number, g: RepGame): number {
  const t = rankOf(rep).t;
  const floor = TIERS[t].min;
  if (g.won) {
    if (g.forfeit) return 10;
    let d = 24 + g.diff * 8 + Math.min(12, g.margin * 2) + Math.min(12, g.streak * 3);
    if (g.kind === 'online') d *= 1.4;
    else if (g.kind === 'league') d *= 1.2;
    // beating the computer on an easy setting stops paying once you've climbed
    if (g.kind !== 'online' && g.diff < Math.min(3, Math.floor(t * 0.75))) d *= 0.5;
    // (a shootout's over in two minutes, a quick game in five)
    if (g.qLen < 60) d *= 0.7;
    else if (g.qLen < 90) d *= 0.85;
    return Math.round(d);
  }
  const loss = (g.kind === 'online' ? 10 : 8) + t * 5;
  return Math.max(floor, rep - loss) - rep;
}

// ---------------------------------------------------------------- weekly league

export const DIVS = ['DIVISION 5', 'DIVISION 4', 'DIVISION 3', 'DIVISION 2', 'DIVISION 1'];
/** Computer difficulty in each division. */
export const DIV_DIFF = [0, 1, 1, 2, 3];
/** And what that really plays like: the crews up there are better to begin with. */
export const DIV_HARD = [0.2, 0.7, 1.1, 1.6, 2.3];
export const LEAGUE_QLEN = 90;
const PRIZES = [600, 400, 250, 150, 75, 75, 0, 0];
/** Top two go up, bottom two go down. */
export const UP = 2;
export const DOWN = 6;

export const prizeFor = (div: number, place: number) => Math.round((PRIZES[place] * (1 + div * 0.35)) / 5) * 5;
/** First league game of each day pays a little extra. */
export const MATCHDAY = 50;

export interface LeagueGame {
  /** Home and away: indices into League.ids. */
  a: number;
  b: number;
  s?: [number, number];
  ot?: boolean;
}

export interface SeasonEnd {
  week: string;
  div: number;
  place: number;
  prize: number;
  /** +1 promoted, -1 relegated. */
  move: number;
  w: number;
  l: number;
}

export interface League {
  week: string;
  div: number;
  /** Eight crews; ids[0] is yours. */
  ids: string[];
  /** Seven rounds of four games, everyone plays everyone once. */
  rounds: LeagueGame[][];
  /** Your games played; rounds go in order. */
  played: number;
  /** Day of your last league game, for the matchday bonus. */
  day: string;
  /** Seasons finished. */
  n: number;
  /** Last season's summary, waiting to be shown. */
  done?: SeasonEnd;
  /** Best finish ever: place (0 = champion) and division. */
  best?: { place: number; div: number };
  /** Titles won, counted per division. */
  cups?: number[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Seasons run Monday to Sunday, local time. The key is that Monday's date. */
export function weekKey(d = new Date()): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(m.getDate())}`;
}

/** Days until the season locks, counting today (Monday 7 … Sunday 1). */
export function daysLeft(d = new Date()): number {
  return 7 - ((d.getDay() + 6) % 7);
}

export function newLeague(week: string, div: number, salt: string, prev?: League): League {
  const r = mulberry(hash(`${week}:${div}:${salt}`));
  // seven crews from a window of the city that slides up with the division
  const pool = TEAMS.slice().sort((x, y) => teamOverall(x) - teamOverall(y));
  const lo = Math.max(0, Math.min(div, pool.length - 7));
  const pick = pool.slice(lo, lo + 7).map((t) => t.id);
  for (let i = pick.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pick[i], pick[j]] = [pick[j], pick[i]];
  }
  const ids = ['mine', ...pick];
  // circle method: hold slot 0, turn the rest
  const ring = [0, 1, 2, 3, 4, 5, 6, 7];
  const rounds: LeagueGame[][] = [];
  for (let k = 0; k < 7; k++) {
    const g: LeagueGame[] = [];
    for (let i = 0; i < 4; i++) {
      const a = ring[i];
      const b = ring[7 - i];
      g.push((k + i) % 2 ? { a: b, b: a } : { a, b });
    }
    rounds.push(g);
    ring.splice(1, 0, ring.pop()!);
  }
  return { week, div, ids, rounds, played: 0, day: '', n: prev?.n ?? 0, best: prev?.best, cups: prev?.cups };
}

/** Your game in round k. */
export function myGame(L: League, k = L.played): LeagueGame | null {
  return L.rounds[k]?.find((g) => g.a === 0 || g.b === 0) || null;
}

/** Strength used to settle games you are not in. Higher divisions run sharper crews. */
export function leagueOvr(L: League, i: number, crewOvr: number): number {
  if (i === 0) return crewOvr;
  const t = teamById(L.ids[i]);
  return (t ? teamOverall(t) : 70) + L.div * 1.5;
}

function pois(r: () => number, lam: number): number {
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L && k < 40);
  return k - 1;
}

/** A believable box-lacrosse score between two crews; ties go to sudden death. */
export function simScore(r: () => number, oa: number, ob: number): { s: [number, number]; ot: boolean } {
  const d = (oa - ob) * 0.035;
  let a = pois(r, 6.5 * Math.exp(d));
  let b = pois(r, 6.5 * Math.exp(-d));
  let ot = false;
  if (a === b) {
    ot = true;
    if (r() < 1 / (1 + Math.exp(-(oa - ob) * 0.08))) a++;
    else b++;
  }
  return { s: [a, b], ot };
}

/** Your game in the current round is final: write it in and settle the rest of the round. */
export function recordRound(L: League, mine: number, theirs: number, ot: boolean, crewOvr: number, salt: string) {
  const k = L.played;
  if (k >= L.rounds.length) return;
  const r = mulberry(hash(`${L.week}:r${k}:${salt}`));
  for (const g of L.rounds[k]) {
    if (g.a === 0 || g.b === 0) {
      g.s = g.a === 0 ? [mine, theirs] : [theirs, mine];
      g.ot = ot;
    } else {
      const x = simScore(r, leagueOvr(L, g.a, crewOvr), leagueOvr(L, g.b, crewOvr));
      g.s = x.s;
      g.ot = x.ot;
    }
  }
  L.played++;
}

export interface Row {
  i: number;
  id: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  gf: number;
  ga: number;
}

/** Two points a win, one for a sudden-death loss. Ties on points go to goal difference, then goals. */
export function standings(L: League): Row[] {
  const rows: Row[] = L.ids.map((id, i) => ({ i, id, gp: 0, w: 0, l: 0, otl: 0, pts: 0, gf: 0, ga: 0 }));
  for (const rd of L.rounds)
    for (const g of rd) {
      if (!g.s) continue;
      const A = rows[g.a];
      const B = rows[g.b];
      const [sa, sb] = g.s;
      A.gp++;
      B.gp++;
      A.gf += sa;
      A.ga += sb;
      B.gf += sb;
      B.ga += sa;
      const [W, Lo] = sa > sb ? [A, B] : [B, A];
      W.w++;
      W.pts += 2;
      if (g.ot) {
        Lo.otl++;
        Lo.pts++;
      } else Lo.l++;
    }
  return rows.sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.i - y.i);
}

/** Close the season: games you never played are settled without you (your crew a step slower), then the table is final. */
export function finishSeason(L: League, crewOvr: number, salt: string): SeasonEnd {
  while (L.played < L.rounds.length) {
    const g = myGame(L)!;
    const r = mulberry(hash(`${L.week}:auto${L.played}:${salt}`));
    const opp = g.a === 0 ? g.b : g.a;
    const x = simScore(r, crewOvr - 4, leagueOvr(L, opp, crewOvr));
    recordRound(L, x.s[0], x.s[1], x.ot, crewOvr, salt);
  }
  const rows = standings(L);
  const place = rows.findIndex((x) => x.i === 0);
  const me = rows[place];
  const move = place < UP && L.div < DIVS.length - 1 ? 1 : place >= DOWN && L.div > 0 ? -1 : 0;
  return { week: L.week, div: L.div, place, prize: prizeFor(L.div, place), move, w: me.w, l: me.l + me.otl };
}

/** The league for this week: a fresh one the first time, and last week's closed out on the first visit after Monday. */
export function rollLeague(L: League | undefined, crewOvr: number, salt: string, now = new Date()): { L: League; end?: SeasonEnd } {
  const week = weekKey(now);
  if (!L) return { L: newLeague(week, 0, salt) };
  if (L.week === week) return { L };
  const end = finishSeason(L, crewOvr, salt);
  const best = !L.best || end.div > L.best.div || (end.div === L.best.div && end.place < L.best.place) ? { place: end.place, div: end.div } : L.best;
  const cups = DIVS.map((_, i) => L.cups?.[i] || 0);
  if (end.place === 0) cups[end.div]++;
  const next = newLeague(week, Math.max(0, Math.min(DIVS.length - 1, L.div + end.move)), salt, { ...L, best, cups });
  next.n = L.n + 1;
  next.done = end;
  return { L: next, end };
}

/** Every title you've won, any division. */
export const titles = (L?: League) => (L?.cups || []).reduce((n, c) => n + c, 0);

export const ordinal = (n: number) => {
  const s = ['TH', 'ST', 'ND', 'RD'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// ---------------------------------------------------------------- side bets

export const BETS = [0, 25, 50, 100, 250];

/** What a winning bet pays on top of the stake: more against tougher settings and better crews. */
export function betOdds(diff: number, mine: number, theirs: number): number {
  const m = 0.5 + diff * 0.3 + (theirs - mine) * 0.04;
  return Math.round(Math.max(0.3, Math.min(2.5, m)) * 10) / 10;
}

// ---------------------------------------------------------------- daily streak

export const DAILY = [50, 75, 100, 125, 150, 200, 300];

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Coming back on a new day: the streak grows if the last visit was yesterday, else starts over. Null if already counted today. */
export function dailyStep(last: string, streak: number, now = new Date()): { streak: number; reward: number } | null {
  const today = dayKey(now);
  if (last === today) return null;
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const s = last === dayKey(y) ? streak + 1 : 1;
  return { streak: s, reward: DAILY[Math.min(s, DAILY.length) - 1] };
}
