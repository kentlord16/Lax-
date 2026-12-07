// Everything that persists between sessions lives in one localStorage blob.
import { genAttrs, mulberry, starterCrew } from './data/teams';
import type { MatchResult } from './game/match';
import type { Attrs, PlayerDef, TeamDef } from './sim/types';

export interface Settings {
  sfx: number;
  music: number;
  voice: number;
  vibrate: boolean;
  lefty: boolean;
  autoSprint: boolean;
  zoom: number;
  replays: boolean;
  hints: boolean;
  gameMusic: boolean;
  fights: boolean;
  broadcast: boolean;
  server: string;
}

export interface Bounty {
  id: string;
  text: string;
  goal: number;
  prog: number;
  reward: number;
  done: boolean;
}

export interface Save {
  v: number;
  name: string;
  cash: number;
  crew: TeamDef;
  bench: PlayerDef[];
  circuit: number; // stages cleared
  stats: { games: number; wins: number; losses: number; goals: number; hits: number; streak: number; best: number; onW: number; onL: number };
  settings: Settings;
  bounties: { day: string; list: Bounty[] };
  online: { id: string; secret: string };
  last: { team: string; opp: string; arena: string; diff: number; qlen: number; street: boolean };
  seenIntro: boolean;
}

const KEY = 'concrete-lax-save-v1';

function rid(n: number) {
  const c = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  for (const b of a) s += c[b % c.length];
  return s;
}

function fresh(): Save {
  return {
    v: 1,
    name: '',
    cash: 150,
    crew: starterCrew((Math.random() * 1e9) | 0),
    bench: [],
    circuit: 0,
    stats: { games: 0, wins: 0, losses: 0, goals: 0, hits: 0, streak: 0, best: 0, onW: 0, onL: 0 },
    settings: { sfx: 0.9, music: 0.5, voice: 0.8, vibrate: true, lefty: false, autoSprint: true, zoom: 1, replays: true, hints: true, gameMusic: true, fights: true, broadcast: true, server: '' },
    bounties: { day: '', list: [] },
    online: { id: rid(12), secret: rid(24) },
    last: { team: 'mine', opp: 'rats', arena: 'lot', diff: 0, qlen: 120, street: false },
    seenIntro: false,
  };
}

export let save: Save = load();

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Save;
      const f = fresh();
      return { ...f, ...s, settings: { ...f.settings, ...s.settings }, stats: { ...f.stats, ...s.stats }, last: { ...f.last, ...s.last } };
    }
  } catch {
    /* corrupt save: start over */
  }
  return fresh();
}

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage full or blocked */
  }
}

export function resetSave() {
  save = fresh();
  persist();
}

// ---------------------------------------------------------------- economy

export const ATTR_KEYS: (keyof Attrs)[] = ['spd', 'sht', 'pow', 'stk', 'def', 'tgh', 'gk'];
export const ATTR_NAMES: Record<keyof Attrs, string> = { spd: 'SPEED', sht: 'SHOOTING', pow: 'SHOT POWER', stk: 'STICK SKILLS', def: 'CHECKING', tgh: 'TOUGHNESS', gk: 'GOALTENDING' };

export function upgradeCost(cur: number): number {
  return 10 + Math.max(0, cur - 60) * 2;
}

export function upgrade(p: PlayerDef, k: keyof Attrs): boolean {
  const c = upgradeCost(p.a[k]);
  if (p.a[k] >= 99 || save.cash < c) return false;
  save.cash -= c;
  p.a[k]++;
  persist();
  return true;
}

export const CREATE_COST = 200;

export function newCustomPlayer(pos: PlayerDef['pos']): PlayerDef {
  const r = mulberry((Math.random() * 1e9) | 0);
  const a = genAttrs(r, pos, 63, 'balanced');
  return {
    id: 'c-' + rid(6),
    name: 'New Guy',
    num: 1 + Math.floor(Math.random() * 98),
    pos,
    hand: 1,
    a,
    look: { skin: Math.floor(Math.random() * 6), build: 1, helmet: 0, gloves: 0, hair: 0 },
    custom: true,
  };
}

// ---------------------------------------------------------------- bounties

interface BountyDef {
  id: string;
  text: (n: number) => string;
  goals: number[];
  reward: number;
  val: (r: MatchResult) => number;
  sum: boolean; // accumulates across games, otherwise needs it in one game
}

const BOUNTY_POOL: BountyDef[] = [
  { id: 'goals', text: (n) => `Score ${n} goals`, goals: [12, 18, 25], reward: 120, val: (r) => r.score[0], sum: true },
  { id: 'hits', text: (n) => `Land ${n} hits`, goals: [15, 25], reward: 100, val: (r) => r.ts[0].hits, sum: true },
  { id: 'steals', text: (n) => `Force ${n} takeaways`, goals: [10, 16], reward: 100, val: (r) => r.ts[0].ta, sum: true },
  { id: 'draws', text: (n) => `Win ${n} face-offs`, goals: [8, 12], reward: 90, val: (r) => r.ts[0].fo, sum: true },
  { id: 'wins', text: (n) => `Win ${n} games`, goals: [2, 3], reward: 150, val: (r) => (r.winner === 0 ? 1 : 0), sum: true },
  { id: 'blow', text: (n) => `Win a game by ${n}+`, goals: [3, 5], reward: 130, val: (r) => (r.winner === 0 ? r.score[0] - r.score[1] : 0), sum: false },
  { id: 'big', text: (n) => `Score ${n}+ in one game`, goals: [8, 10], reward: 130, val: (r) => r.score[0], sum: false },
  { id: 'wall', text: (n) => `Hold them to ${n} or fewer and win`, goals: [4, 3], reward: 140, val: (r) => (r.winner === 0 ? 100 - r.score[1] : 0), sum: false },
  { id: 'hat', text: (n) => `Get a hat trick with one player (${n} goals)`, goals: [3], reward: 110, val: (r) => Math.max(...r.stats.slice(0, 6).map((s) => s.g)), sum: false },
  { id: 'saves', text: (n) => `Your goalie makes ${n} saves`, goals: [15, 25], reward: 90, val: (r) => r.ts[0].saves, sum: true },
];

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function refreshBounties() {
  const day = today();
  if (save.bounties.day === day && save.bounties.list.length) return;
  let seed = 0;
  for (const ch of day + save.online.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = mulberry(seed);
  const pool = BOUNTY_POOL.slice();
  const list: Bounty[] = [];
  for (let i = 0; i < 3; i++) {
    const d = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const goal = d.goals[Math.floor(r() * d.goals.length)];
    list.push({ id: d.id, text: d.text(goal), goal: d.id === 'wall' ? 100 - goal : goal, prog: 0, reward: d.reward, done: false });
  }
  save.bounties = { day, list };
  persist();
}

export interface Payout {
  lines: [string, number][];
  total: number;
  bounties: Bounty[];
}

/** Bank a finished game: cash, stats, bounties. */
export function settle(r: MatchResult, kind: 'quick' | 'circuit' | 'online', diff: number, firstClear = false, stage = 0): Payout {
  const won = r.winner === 0;
  const lines: [string, number][] = [];
  if (r.quit) return { lines: [], total: 0, bounties: [] };
  if (r.forfeit) {
    // no farming payouts or bounties off a walk-out
    const st0 = save.stats;
    st0.games++;
    if (won) st0.wins++;
    else {
      st0.losses++;
      st0.streak = 0;
    }
    if (kind === 'online') won ? st0.onW++ : st0.onL++;
    const amt = won ? 60 : 0;
    save.cash += amt;
    persist();
    return { lines: [[won ? 'OPPONENT WALKED OUT' : 'FORFEIT', amt]], total: amt, bounties: [] };
  }
  if (kind === 'online') lines.push([won ? 'ONLINE WIN' : 'ONLINE GAME', won ? 140 : 40]);
  else lines.push([won ? 'WIN' : 'TOUGH LOSS', won ? 60 + diff * 40 : 20]);
  if (r.score[0] > 0) lines.push([`${r.score[0]} GOALS`, r.score[0] * 5]);
  if (r.ts[0].hits >= 10) lines.push(['HEAVY HITTER', 20]);
  if (r.fw) lines.push([r.fw > 1 ? `WON ${r.fw} SCRAPS` : 'WON A SCRAP', r.fw * 25]);
  if (won && r.ot) lines.push(['SUDDEN DEATH WINNER', 30]);
  if (won && r.score[1] <= 3) lines.push(['LOCKDOWN', 30]);
  if (kind === 'circuit' && won && firstClear) lines.push(['CIRCUIT STAGE CLEARED', 150 + stage * 50]);
  const st = save.stats;
  st.games++;
  st.goals += r.score[0];
  st.hits += r.ts[0].hits;
  if (won) {
    st.wins++;
    st.streak++;
    st.best = Math.max(st.best, st.streak);
    if (kind === 'online') st.onW++;
    if (st.streak >= 3) lines.push([`${st.streak} WIN STREAK`, Math.min(100, st.streak * 10)]);
  } else {
    st.losses++;
    st.streak = 0;
    if (kind === 'online') st.onL++;
  }
  refreshBounties();
  const doneNow: Bounty[] = [];
  for (const b of save.bounties.list) {
    if (b.done) continue;
    const d = BOUNTY_POOL.find((x) => x.id === b.id);
    if (!d) continue;
    const v = d.val(r);
    b.prog = d.sum ? b.prog + v : Math.max(b.prog, v);
    if (b.prog >= b.goal) {
      b.done = true;
      b.prog = b.goal;
      doneNow.push(b);
      lines.push(['BOUNTY: ' + b.text.toUpperCase(), b.reward]);
    }
  }
  const total = lines.reduce((n, l) => n + l[1], 0);
  save.cash += total;
  persist();
  return { lines, total, bounties: doneNow };
}
