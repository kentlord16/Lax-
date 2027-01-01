// Everything that persists between sessions lives in one localStorage blob.
import { CELLYS, cellyById } from './data/cellys';
import { Bag, DayWins, countWin, rollBag, toNextBag } from './bag';
import { GEAR, Gear, GearKind, gearOf, ringTop } from './data/gear';
import { Mark, Night, addGrade, addNight, careerOf, marksPassed, usual } from './career';
import { LETTERS, gradeAt, gradePay, gradeXp } from './grade';
import { type Call, RANKS, RING_Q, type RingGain, type RingSave, askMet, bankCall, fillCalls, guestTeam, newRing, owesNow, stepCash, viewOf } from './ringer';
import { mouthOf } from './talk';
import { Pick, addXp, train, xpFrom } from './level';
import { LOOK_PAY, type Modes, type OpenId, isOpen, openUp, unseen } from './opens';
import { type Place, placeOf } from './links';
import { Reward, bagFor, crossed, monthKey, xpFor } from './pass';
import { monthOf } from './season';
import { CHAPTERS, Moment, Verdict, clutchPay } from './clutch';
import { CUP_LEVELS, Cup, ME, ROUND_NAMES, holderOf, myTie, newCup, recordMine } from './cup';
import { DAWN, Foe, HOURS, MIXES, MORNING, Perk, Run, RunSave, SIDE, bankGame, canBack, daySeed, deepest, hourOf, newRun, newRunSave, newlyOpen, reached, winPay } from './run';
import { DROP_SKIPS, DropItem, DropSave, dropTick, dropWait, rollDrop } from './drop';
import { PARTY_CUTS, PartySave, TRACK, partyTick } from './party';
import { faceId, fixLook, putOn, rollLook } from './data/looks';
import { TEAMS, capOf, genAttrs, mulberry, ownNumbers, starterCrew, teamOverall } from './data/teams';
import type { Pad } from './game/input';
import { holdOn, keep, kept } from './keep';
import { type Opened, whole } from './backup';
import type { RateSave } from './rate';
import type { MatchResult } from './game/match';
import { MOVES } from './moves';
import { DARE_PAY, Rapid, RapidDare, RapidSave, STEPS, bankRapid, noRapid } from './rapid';
import { Barrage, BarrageDare, BarrageSave, DARE_PAY as KEPT_PAY, STEPS as KEPT, bankBarrage, noBarrage, practice } from './barrage';
import { type Aim, SOLVE_PAY, type SixSave, type Tried, bankRow, bankSix, noSix, solved, spent } from './six';
import { STAMP_PAY, STAMP_XP, type StampCard, type Three, stampIt, threeNow, tidyCard } from './three';
import { TROPHIES, Trophy, newTrophies, noFeats } from './trophies';
import { MILES, Mile, Raid, Tally, TurfSave, allStars, count, dailyCut, heldBag, noTurf, raidFor, raidPay, starsOf, starsWon, takings } from './turf';
import { BELT_PAY, CHAMP_BONUS, Kind, League, MATCHDAY, SeasonEnd, TIERS, Tier, dailyStep, dayKey, myGame, myPlayoff, poPay, rankOf, recordPlayoff, recordRound, repDelta, rollLeague, standings } from './league';
import { type Duel, type Who } from './duel';
import { site } from './shell';
import type { House, Pal, Round } from './round';
import { STAKE, THEIRS, WALL } from './data/masks';
import { FIRST_PAY, type Form, LEVELS, formAfter } from './flow';
import { ROUGH, SKIES, SKY_IDS, type Sky, skyPay } from './weather';
import type { Trait } from './sim/traits';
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
  /** Their captain gives you some lip while you play. */
  chirp: boolean;
  broadcast: boolean;
  gfx: 'auto' | 'high' | 'smooth';
  server: string;
  crowd: number;
  /** How much the camera kicks: 1 all of it, 0 none. */
  shake: number;
  flash: boolean;
  /** Half the frames, for the battery. */
  saver: boolean;
  /** The buttons: how big, how solid, and where they've been put. */
  pad?: Pad;
  /** A shout when there's something waiting (not there until they've been asked). */
  nudge?: boolean;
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
  /** Crews you've taken a block off and haven't had your man from yet. */
  pick?: string[];
  stats: { games: number; wins: number; losses: number; goals: number; hits: number; streak: number; best: number; onW: number; onL: number };
  settings: Settings;
  bounties: { day: string; list: Bounty[] };
  online: { id: string; secret: string };
  last: { team: string; opp: string; arena: string; diff: number; qlen: number; street: boolean; three?: boolean; so?: boolean };
  /** Moved to the shorter quick game. */
  q60?: boolean;
  seenIntro: boolean;
  /** Ladder points, every game counts. */
  rep: number;
  /** Highest REP reached: tier bonuses pay once. */
  repPeak: number;
  league?: League;
  daily: { day: string; streak: number; best: number };
  /** Head-to-head records: computer crews by team id, online players as 'p:' + their id. */
  /** Your record against each of them; `k` times met in any mode, `m` your margin last time, `r` how many on the trot (yours +, theirs −). */
  rivals: Record<string, { n: string; w: number; l: number; k?: number; m?: number; r?: number }>;
  /** A side bet riding on the game in progress; gone if the game never finishes. */
  escrow: number;
  /** Online id from a friend's shared link, added on the next trip online. */
  invitedBy?: string;
  /** Asked once whether to put the game on the home screen. */
  askedInstall?: boolean;
  /** Friend challenges already beaten (each pays once). */
  chBeat?: string[];
  /** The kinds of weather you've won in. */
  skies?: Sky[];
  /** Goal celebration the scorer pulls out, and the ones bought. */
  celly?: string;
  cellys?: string[];
  /** Trophy case: id -> when it was won. */
  trophies?: Record<string, number>;
  /** Losses in a row against the computer: it goes a little easier until you get one back. */
  skid?: number;
  /** The other way about: how far you've outgrown the level you play your quick games at (flow.ts). */
  form?: Form;
  /** The hardest level you've beaten somebody on. */
  beat?: number;
  /** Best ever in one game: goals, one player's goals, hits, saves, winning margin. */
  pb?: Record<PbKey, number>;
  /** A win streak a loss just broke (n games), saveable until another game is played (g = games then). */
  broke?: { n: number; g: number };
  /** This month's Street Pass: XP, games left on a 2X boost, the day the boost was last taken, last day played, and how many
   *  of the month's own things you've picked up off the floor. */
  pass?: { m: string; xp: number; boost?: number; boostDay?: string; day?: string; n?: number };
  /** The last month you were told about ('2026-12'). */
  mon?: string;
  /** Shot trails and stick heads owned, and the ones in use. */
  trails?: string[];
  trail?: string;
  heads?: string[];
  head?: string;
  /** Clutch Moments: best stars per moment. */
  clutch?: Record<string, number>;
  /** RAPID FIRE: the best of it. */
  rapid?: RapidSave;
  /** BARRAGE: the same, in net. */
  barrage?: BarrageSave;
  six?: SixSave;
  /** Today's three: the card with the stamps on it. */
  three?: StampCard;
  /** The Playbook: every move you've pulled off in there, and when. And the last one the coach sent you off to look at. */
  moves?: Record<string, number>;
  note?: string;
  /** The Street Cup in progress (or just finished), and cups won at each level. */
  cup?: Cup;
  cups?: number[];
  /** Who holds each of them: 'mine', or the crew that won the last one you were in. */
  held?: (string | null)[];
  /** WINNER STAYS: the run in progress, the best one, and today's daily. */
  run?: RunSave;
  /** THE DROP: the free-crate clock. */
  drop?: DropSave;
  /** BLOCK PARTY: tonight's sheet and the lifetime count. */
  party?: PartySave;
  /** The map: stars on every block, when they last paid up, and tonight's turf war. */
  turf?: TurfSave;
  /** Gear bags waiting to be opened (0 plain, 1 elite, 2 a legend), how many since a good one, today's wins toward the next, and how
   *  many you've opened. */
  bags?: number[];
  dry?: number;
  wd?: DayWins;
  opened?: number;
  /** Your colours have been looked at (till then the way in says so). */
  hued?: boolean;
  /** The day an extra bag was last watched for. */
  bagAd?: string;
  /** The rest of the locker: jersey designs, helmet paint, balls and goal blasts earned, and the ones in use (jersey and
   *  helmet are on the crew itself). `seen` is everything you've had a look at, so new things can say so. */
  cuts?: number[];
  lids?: number[];
  /** PASS THE PHONE: who was in last time, and the best anybody's ever done on this phone. */
  pals?: Pal[];
  house?: House;
  /** SIX DOWN with friends, by message: everybody you're at it with, and the last six sent to nobody in particular. */
  duels?: Duel[];
  duelOut?: { raw: string; at: number };
  /** Goalie masks (data/masks), and how many you've knocked off people. */
  masks?: number[];
  offs?: number;
  balls?: string[];
  ball?: string;
  blasts?: string[];
  blast?: string;
  /** Hats and face paint found, for anybody in the crew to wear. */
  tops?: number[];
  faces?: string[];
  /** You've said which of them is you (it's his armband: `crew.cap`). False: you've yet to be asked. */
  made?: boolean;
  fresh?: string[];
  /** When they were last asked to rate it. */
  rate?: RateSave;
  /** The last WHAT'S NEW they've had. */
  news?: number;
  /** Which ways to play have opened up so far (nothing here: all of them). */
  modes?: Modes;
  /** JUST YOU: only ever run your own man, and how many games that's been so far. */
  one?: boolean;
  ones?: number;
  /** THE RINGER: who's ringing, and how far they trust you. And whose captain is turning out for you next game. */
  ring?: RingSave;
  guest?: string;
}

const KEY = 'concrete-lax-save-v1';
/** The one before, when it's been swapped or wiped. */
const OLD = KEY + '-old';
/** They've asked their phone to go easy on the movement. */
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    settings: { sfx: 0.9, music: 0.5, voice: 0.8, vibrate: true, lefty: false, autoSprint: true, zoom: 1, replays: true, hints: true, gameMusic: true, fights: true, chirp: true, broadcast: true, gfx: 'auto', server: '', crowd: 0.7, shake: calm() ? 0.4 : 1, flash: true, saver: false },
    bounties: { day: '', list: [] },
    online: { id: rid(12), secret: rid(24) },
    last: { team: 'mine', opp: 'rats', arena: 'lot', diff: 0, qlen: 60, street: false },
    seenIntro: false,
    rep: 0,
    repPeak: 0,
    daily: { day: '', streak: 0, best: 0 },
    rivals: {},
    escrow: 0,
    modes: { g: 0, on: {} },
  };
}

/** There was nothing here when we looked. */
let empty = true;
export let save: Save = load();

/** One from any build before this, with everything that's come along since. */
function dress(s: Save): Save {
  const f = fresh();
  // quick games got shorter: anybody still on the old default moves with it, once
  if (!s.q60) {
    s.q60 = true;
    if (s.last?.qlen === 120) s.last.qlen = 60;
  }
  // (bare heads came later: men from before that get a haircut to go with what they had)
  for (const p of [...(s.crew?.roster || []), ...(s.bench || [])]) p.look = fixLook(p.look, p.num);
  return { ...f, ...s, settings: { ...f.settings, ...s.settings }, stats: { ...f.stats, ...s.stats }, last: { ...f.last, ...s.last }, daily: { ...f.daily, ...s.daily }, rivals: { ...s.rivals }, modes: s.modes, three: tidyCard(s.three) };
}

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = dress(JSON.parse(raw) as Save);
      empty = false;
      return s;
    }
  } catch {
    /* corrupt save: start over */
  }
  return fresh();
}

export function persist() {
  // (your number's yours, whoever's just turned up with the same one on)
  ownNumbers(save.crew.roster, [capOf(save.crew)]);
  const json = JSON.stringify(save);
  empty = false;
  try {
    localStorage.setItem(KEY, json);
  } catch {
    /* storage full or blocked */
  }
  keep(json);
}

/** Nothing in the usual place: see whether the other copy's still there. True if it was, and it's on. */
export async function rescue(ms = 900): Promise<boolean> {
  if (!empty) return false;
  const raw = await Promise.race([kept(), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
  if (!raw || !empty) return false;
  try {
    const s = JSON.parse(raw);
    if (!whole(s)) return false;
    save = dress(s);
    persist();
    return true;
  } catch {
    return false;
  }
}

const setOld = () => {
  try {
    localStorage.setItem(OLD, JSON.stringify(save));
  } catch {
    /* no room for it */
  }
};
/** The one that was here before the last swap or wipe. */
export function oldSave(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(OLD) || 'null');
    return whole(s) ? s : null;
  } catch {
    return null;
  }
}
/** This one instead. What was here is put to one side in case that was a mistake; the settings stay as they are on this phone. */
export function swapSave(s: NonNullable<Opened['save']>) {
  const here = save.settings;
  setOld();
  save = dress(s as Save);
  save.settings = here;
  persist();
}

export function resetSave() {
  setOld();
  const here = save.settings;
  save = fresh();
  save.settings = here;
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

/** Most traits one crew can carry (a poached star can push you over; you just can't learn more). */
export const TRAIT_MAX = 3;

/** What it costs to teach (or retrain) this player a trait. */
export function traitCost(crew: TeamDef, p: PlayerDef): number {
  const others = crew.roster.filter((q) => q !== p && q.trait).length;
  return 300 + others * 200;
}

/** Room on the crew for this player to learn one. */
export function traitRoom(crew: TeamDef, p: PlayerDef): boolean {
  return !!p.trait || crew.roster.filter((q) => q.trait).length < TRAIT_MAX;
}

export function learnTrait(crew: TeamDef, p: PlayerDef, t: Trait): boolean {
  const c = traitCost(crew, p);
  if (save.cash < c || !traitRoom(crew, p) || p.trait === t) return false;
  save.cash -= c;
  p.trait = t;
  persist();
  return true;
}

/** Buy a goal celebration (or put on one already owned). */
export function buyCelly(id: string): boolean {
  const c = CELLYS.find((x) => x.id === id);
  if (!c) return false;
  const own = (save.cellys ??= []);
  if (c.cost > 0 && !own.includes(id)) {
    if (save.cash < c.cost) return false;
    save.cash -= c.cost;
    own.push(id);
  }
  save.celly = id;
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
    look: rollLook(Math.random, { skin: Math.floor(Math.random() * 6), build: 1, helmet: 0, gloves: 0 }, { top: { BARE: 4, CAP: 2, BAND: 1, LID: 2 }, shades: 0, mask: 0 }),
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
  /** What a go at RAPID FIRE's worth towards it (then nothing else counts). */
  rf?: (r: Rapid) => number;
  /** The same for BARRAGE. */
  bg?: (r: Barrage) => number;
}

/** (Each on one line of the smallest phone's home page: 28 letters at the most.) */
const BOUNTY_POOL: BountyDef[] = [
  { id: 'goals', text: (n) => `Score ${n} goals`, goals: [10, 15, 20], reward: 120, val: (r) => r.score[0], sum: true },
  { id: 'hits', text: (n) => `Land ${n} hits`, goals: [15, 22], reward: 100, val: (r) => r.ts[0].hits, sum: true },
  { id: 'steals', text: (n) => `Force ${n} takeaways`, goals: [10, 16], reward: 100, val: (r) => r.ts[0].ta, sum: true },
  { id: 'draws', text: (n) => `Win ${n} face-offs`, goals: [8, 12], reward: 90, val: (r) => r.ts[0].fo, sum: true },
  { id: 'wins', text: (n) => `Win ${n} games`, goals: [2, 3], reward: 150, val: (r) => (r.winner === 0 ? 1 : 0), sum: true },
  { id: 'blow', text: (n) => `Win a game by ${n}+`, goals: [3, 5], reward: 130, val: (r) => (r.winner === 0 ? r.score[0] - r.score[1] : 0), sum: false },
  { id: 'big', text: (n) => `Score ${n}+ in one game`, goals: [6, 8], reward: 130, val: (r) => r.score[0], sum: false },
  { id: 'wall', text: (n) => `Win and give up ${n} or fewer`, goals: [3, 2], reward: 140, val: (r) => (r.winner === 0 ? 100 - r.score[1] : 0), sum: false },
  { id: 'hat', text: (n) => `Hat trick: ${n} by one player`, goals: [3], reward: 110, val: (r) => Math.max(...r.stats.slice(0, 6).map((s) => s.g)), sum: false },
  { id: 'saves', text: (n) => `Your goalie makes ${n} saves`, goals: [12, 20], reward: 90, val: (r) => r.ts[0].saves, sum: true },
  { id: 'air', text: (n) => `Score ${n} goals in mid-air`, goals: [2, 4], reward: 140, val: (r) => r.x?.airg || 0, sum: true },
  { id: 'rob', text: (n) => `Read ${n} shooters in net`, goals: [4, 7], reward: 110, val: (r) => r.x?.read || 0, sum: true },
  { id: 'mask', text: () => 'Win a mask: 4 goals in a row', goals: [1], reward: 150, val: (r) => (r.mask?.off ? 1 : 0), sum: true },
  { id: 'rfs', text: (n) => `Put up ${n.toLocaleString('en-US')} in Rapid Fire`, goals: [2000, 4000], reward: 120, val: () => 0, sum: false, rf: (q) => q.score },
  { id: 'rfg', text: (n) => `Bury ${n} in Rapid Fire`, goals: [20, 35], reward: 110, val: () => 0, sum: true, rf: (q) => q.goals - (q.paid?.goals || 0) },
  { id: 'bgs', text: (n) => `Put up ${n.toLocaleString('en-US')} in Barrage`, goals: [4000, 12000], reward: 120, val: () => 0, sum: false, bg: (q) => q.score },
  { id: 'bgv', text: (n) => `Stop ${n} shots in Barrage`, goals: [30, 60], reward: 110, val: () => 0, sum: true, bg: (q) => q.saves - (q.paid?.saves || 0) },
];

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** They've gone in for a look at something that's just opened: that's worth a bit, once. */
export function lookedIn(id: OpenId): number {
  if (!unseen(save.modes, id)) return 0;
  save.modes!.on[id] = 1;
  save.cash += LOOK_PAY;
  persist();
  return LOOK_PAY;
}
export function openNow(id: OpenId) {
  if (!save.modes) return;
  openUp(save.modes, id, save.stats.games);
  persist();
}

/** Move today's bounties along by whatever `v` says each of them earned (nothing, if it's not that sort): the ones that finishes. */
function bump(v: (d: BountyDef) => number | undefined): Bounty[] {
  const out: Bounty[] = [];
  for (const b of save.bounties.list) {
    const d = BOUNTY_POOL.find((x) => x.id === b.id);
    const n = !b.done && d ? v(d) : undefined;
    if (n === undefined) continue;
    b.prog = d!.sum ? b.prog + n : Math.max(b.prog, n);
    if (b.prog < b.goal) continue;
    b.done = true;
    b.prog = b.goal;
    out.push(b);
  }
  return out;
}

export function refreshBounties() {
  const day = today();
  if (save.bounties.day === day && save.bounties.list.length) return;
  let seed = 0;
  for (const ch of day + save.online.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = mulberry(seed);
  // (nothing that can't be done yet)
  const pool = BOUNTY_POOL.filter((d) => (!d.rf || isOpen(save.modes, 'rapid')) && (!d.bg || isOpen(save.modes, 'barrage')));
  const list: Bounty[] = [];
  for (let i = 0; i < 3; i++) {
    const d = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const goal = d.goals[Math.floor(r() * d.goals.length)];
    list.push({ id: d.id, text: d.text(goal), goal: d.id === 'wall' ? 100 - goal : goal, prog: 0, reward: d.reward, done: false });
  }
  save.bounties = { day, list };
  persist();
}

export interface RepChange {
  from: number;
  to: number;
  /** Tier reached for the first time, if any. */
  tierUp?: Tier;
}

export interface Pb {
  k: PbKey;
  now: number;
  was: number;
}

export interface Payout {
  lines: [string, number][];
  total: number;
  bounties: Bounty[];
  rep?: RepChange;
  trophies?: Trophy[];
  pass?: PassGain;
  /** Personal bests beaten. */
  pbs?: Pb[];
  /** BLOCK PARTY: what it did for tonight. */
  night?: PartyGain;
  /** THE CIRCUIT: what it did for the block. */
  turf?: TurfGain;
  /** A win: was there a gear bag for it, and how many more until the next (0: that's all for today). */
  bag?: { got: boolean; left: number; n: number };
  /** What each of your six earned, and who went up a level. */
  xp?: { slot: number; v: number; up: boolean }[];
  /** Your own night, and what it did for your career. */
  me?: MyNight;
  /** First win in this kind of weather: it can be called up in Play Now from here on. */
  sky?: Sky;
  /** A league game: what it did to the week. */
  league?: LeagueGain;
  /** MASK OFF: theirs, and now it's yours. */
  mask?: Gear;
}

export interface LeagueGain {
  /** It was a playoff. */
  po?: 'semi' | 'final';
  /** The belt: taken off somebody, held on to, or gone. */
  belt?: 'won' | 'kept' | 'lost';
  /** That was the seventh: where you finished (0 is the top). */
  seed?: number;
}

export interface PassGain {
  m: string;
  from: number;
  to: number;
  lines: [string, number][];
  /** Tiers unlocked this game: what's in it, and what it paid in cash or as a bag (its kind) if you'd already got one. */
  got: { tier: number; r: Reward; cash: number; bag?: number }[];
}

export interface SettleX {
  /** Cash riding on it (already held in escrow) and what a win pays on top. Online: winner takes both stakes. */
  bet?: number;
  odds?: number;
  /** Who it was against, for the head-to-head book. */
  opp?: { key: string; name: string };
  qLen?: number;
  /** WINNER STAYS: which game of the run this was. */
  run?: number;
  three?: boolean;
  /** A shootout: a couple of minutes of penalty shots, so it pays like one. */
  so?: boolean;
  /** Beat a friend's challenge link in this game. */
  chWon?: boolean;
  /** This win cleared the last stage of the circuit. */
  circuitDone?: boolean;
  /** Pass XP for a short run (a Clutch Moment) instead of the game formula. */
  flatXp?: number;
  /** A Street Cup tie: bank it in the bracket. */
  cup?: boolean;
  /** BLOCK PARTY: tonight's sheet, tonight's track. */
  party?: boolean;
  /** A turf war: they came to you. */
  raid?: boolean;
  /** What it was doing outside. */
  sky?: Sky;
  /** They asked for it: no extra for that. */
  skyAsked?: boolean;
  /** It was somebody else's crew they ran: nothing in anybody's book. */
  other?: boolean;
  /** One of theirs stood in for one of yours: whose place it was. */
  guest?: number;
}

/** Won in the rough stuff: extra on whatever's first on the sheet, unless they asked for it. Gives back one they'd not won in. */
function skyLines(lines: [string, number][], won: boolean, sky?: Sky, asked?: boolean): Sky | undefined {
  const rough = won && sky && SKIES[sky].pay > 0 ? sky : undefined;
  if (rough && !asked) lines.push([SKIES[rough].won, skyPay(lines[0][1], rough)]);
  const fresh = rough && !(save.skies || []).includes(rough) ? rough : undefined;
  if (fresh) (save.skies ||= []).push(fresh);
  return fresh;
}

/** Into the trophy case: whatever this game earned that isn't there yet, paid as payout lines. */
function trophyLines(lines: [string, number][], r: MatchResult, kind: Kind, diff: number, x: SettleX): Trophy[] {
  const st = save.stats;
  const got = newTrophies(
    {
      won: r.winner === 0,
      score: r.score,
      ot: r.ot,
      hits: r.ts[0].hits,
      topScorer: Math.max(0, ...r.stats.slice(0, 6).map((p) => p.g)),
      fw: r.fw || 0,
      diff,
      online: kind === 'online',
      three: !!x.three,
      chWon: !!x.chWon,
      circuitDone: !!x.circuitDone,
      soWin: !!r.so,
      f: r.x || noFeats(),
      career: { games: st.games, goals: st.goals, best: st.best, onW: st.onW, stars: starTotal(), held: save.turf?.held || 0 },
    },
    save.trophies || {},
  );
  if (!got.length) return got;
  save.trophies = { ...save.trophies };
  for (const t of got) {
    save.trophies[t.id] = Date.now();
    lines.push(['TROPHY: ' + t.name, t.cash]);
  }
  return got;
}

/** Stickers just earned that nobody's been shown yet: ui/stickers slaps them on. */
export const unstuck: Trophy[] = [];
/** One that's earned somewhere other than on a results sheet: it pays, once, and waits to be shown. */
export function award(id: string): Trophy | null {
  if (save.trophies?.[id]) return null;
  const t = TROPHIES.find((q) => q.id === id)!;
  save.trophies = { ...save.trophies, [id]: Date.now() };
  save.cash += t.cash;
  unstuck.push(t);
  persist();
  return t;
}

/** What a move pays the first time you pull it off in the Playbook. */
export const MOVE_PAY = 40;

/** A move pulled off in there: the first time pays, and the last one of them all is a sticker. */
export function nailMove(id: string): { cash: number; all: Trophy | null } {
  if (save.moves?.[id]) return { cash: 0, all: null };
  save.moves = { ...save.moves, [id]: Date.now() };
  let cash = MOVE_PAY;
  let all: Trophy | null = null;
  if (!save.trophies?.book && MOVES.every((m) => save.moves![m.id])) {
    all = TROPHIES.find((t) => t.id === 'book')!;
    save.trophies = { ...save.trophies, book: Date.now() };
    cash += all.cash;
  }
  save.cash += cash;
  persist();
  return { cash, all };
}

export const movesDone = () => MOVES.filter((m) => save.moves?.[m.id]).length;

/** How many of the trophies are in the case. */
export function trophyCount() {
  return TROPHIES.filter((t) => save.trophies?.[t.id]).length;
}

/** Hold a stake for the game about to start. */
export function placeBet(amt: number): number {
  const a = Math.max(0, Math.min(Math.floor(amt), save.cash));
  save.cash -= a;
  save.escrow = a;
  persist();
  return a;
}

/** A game left unfinished (quit, restart, closed app) loses what was riding on it. */
export function dropEscrow(): number {
  const a = save.escrow;
  save.escrow = 0;
  persist();
  return a;
}

function rivalry(x: SettleX, won: boolean, m = 0) {
  if (!x.opp) return;
  const rv = met(x.opp.key, x.opp.name, won, m);
  if (won) rv.w++;
  else rv.l++;
}
/** They'll remember this. (A run's games don't go on the record between you, but nobody forgets them either.) */
function met(k: string, n: string, won: boolean, m: number) {
  const rv = save.rivals[k] || (save.rivals[k] = { n, w: 0, l: 0 });
  rv.n = n;
  rv.k = (rv.k ?? rv.w + rv.l) + 1;
  rv.m = m;
  rv.r = won ? Math.max(0, rv.r || 0) + 1 : Math.min(0, rv.r || 0) - 1;
  return rv;
}

/** A room code from a shared ?join= link: the title screen sends you straight into that room. */
export let joinCode = '';
export function takeJoinCode() {
  const c = joinCode;
  joinCode = '';
  return c;
}

/**
 * "Beat my score": the same crew to face, floor, level, length and rules. You bring your own crew and try to
 * win by more than they did.
 */
export interface Challenge {
  id: string;
  n: string; // who sent it
  o: string; // opponent crew id
  a: string; // arena id
  d: number;
  q: number;
  r: number; // 0 league rules, 1 street, 2 three on three
  w?: Sky; // what it was doing outside
  m: number; // their margin
  g: number;
  ga: number;
}

export let challenge: Challenge | null = null;
/** Somebody's sixty seconds, off a link. */
export let rapidDare: RapidDare | null = null;
/** And somebody's night in net. */
export let barrageDare: BarrageDare | null = null;
export function takeBarrageDare() {
  const c = barrageDare;
  barrageDare = null;
  return c;
}
export function takeRapidDare() {
  const c = rapidDare;
  rapidDare = null;
  return c;
}

export function takeChallenge() {
  const c = challenge;
  challenge = null;
  return c;
}

/** Six from a friend, off a link: as it came, readable or not (somebody's waiting to be told, if it isn't). */
export let sixIn = '';
export function takeSixIn() {
  const c = sixIn;
  sixIn = '';
  return c;
}

/** One that came with a piece missing: a messenger's cut it short, and somebody's waiting on the other end of it. */
let cutShort = false;
export function takeCutShort() {
  const c = cutShort;
  cutShort = false;
  return c;
}

/** What beating a friend's challenge pays, the first time. */
export const chPrize = (c: Challenge) => 50 + 25 * c.d;

const wrap = (c: object) => btoa(unescape(encodeURIComponent(JSON.stringify(c)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unwrap = (raw: string) => JSON.parse(decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/')))));
const cleanName = (n: unknown) => (typeof n === 'string' ? n : '').replace(/[^A-Za-z0-9 .'_-]/g, '').trim().slice(0, 16).toUpperCase() || 'A FRIEND';
const linkTo = (q: string) => site() + q + (save.name ? `&f=${save.online.id}` : '');

/** Straight to a way to play. */
export const placeLink = (p: Place) => {
  const u = linkTo(`?go=${p}`);
  return u;
};
export function challengeLink(c: Challenge) {
  return linkTo(`?ch=${wrap(c)}`);
}
/** The same sixty seconds for somebody else, with what there is to beat. */
export function rapidLink(c: RapidDare) {
  return linkTo(`?rf=${wrap(c)}`);
}
/** The same shots for somebody else to stop. */
export function barrageLink(c: BarrageDare) {
  return linkTo(`?bg=${wrap(c)}`);
}
/** Six for somebody to stop, and how you got on with theirs. */
export const duelLink = (raw: string) => linkTo(`?six=${raw}`);
/** Whose phone it is, as far as a link's concerned. */
export const myTag = () => save.online.id.slice(0, 4);
/** You, as you go along with one. */
export const asWho = (): Who => {
  const { name, c1, c2, c3, mask, cut, lid } = save.crew;
  return { n: save.name, w: name, c: [c1, c2, c3], m: mask || 0, cut: cut || 0, lid: lid || 0 };
};

/** Either of those, off a link: who, which set, and what they put up. */
export function parseRapid(raw: string): RapidDare | null {
  try {
    const j = unwrap(raw);
    const ok = (v: unknown, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= hi;
    if (typeof j.id !== 'string' || !/^[a-z0-9]{4,16}$/.test(j.id) || !ok(j.s, 4294967295) || !ok(j.p, 1000000)) return null;
    return { id: j.id, n: cleanName(j.n), s: j.s, p: j.p };
  } catch {
    return null;
  }
}

export function newChallengeId() {
  return rid(8);
}

function parseChallenge(raw: string): Challenge | null {
  try {
    const j = unwrap(raw);
    const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : lo);
    const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : '');
    const c: Challenge = {
      id: str(j.id, /^[a-z0-9]{4,16}$/),
      n: cleanName(j.n),
      o: str(j.o, /^[a-z0-9_-]{1,24}$/),
      a: str(j.a, /^[a-z0-9_-]{1,24}$/),
      d: num(j.d, 0, 3),
      q: num(j.q, 60, 300),
      r: num(j.r, 0, 2),
      m: num(j.m, -40, 40),
      g: num(j.g, 0, 60),
      ga: num(j.ga, 0, 60),
    };
    if (SKY_IDS.includes(j.w)) c.w = j.w;
    return c.id && c.o && c.a ? c : null;
  } catch {
    return null;
  }
}

/** Where a link wants to take you (?go=party). It's kept till you're somewhere you can be taken from. */
export let goTo: Place | '' = '';
export function takeGo() {
  const g = goTo;
  goTo = '';
  return g;
}

/** Everything a link can have in it: a room, a challenge, somebody's sixty seconds, a way to play, and who sent it (?f=<their
 *  online id>: they're a friend next time you go online). True if there was something to go to. */
export function takeLink(q: URLSearchParams): boolean {
  const j = q.get('join') || '';
  const ch = q.get('ch');
  const rf = q.get('rf');
  const bg = q.get('bg');
  const six = q.get('six');
  const f = q.get('f') || '';
  const go = placeOf(q.get('go'));
  const c = ch ? parseChallenge(ch) : null;
  const r = rf ? parseRapid(rf) : null;
  const k = bg ? parseRapid(bg) : null;
  const room = /^[A-Za-z0-9]{4}$/.test(j);
  if (room) joinCode = j.toUpperCase();
  cutShort = (!!ch && !c) || (!!rf && !r) || (!!bg && !k) || (!!j && !room);
  if (c) challenge = c;
  if (r) rapidDare = r;
  if (k) barrageDare = k;
  if (six) sixIn = six;
  if (go) goTo = go;
  if (/^[A-Za-z0-9_-]{8,40}$/.test(f) && f !== save.online.id) {
    save.invitedBy = f;
    persist();
  }
  return !!(joinCode || c || r || k || six || go || cutShort);
}

/** The address the page was opened with, and then it's a plain one again: loading it twice shouldn't do it twice. */
export function takeLinkParam() {
  const q = new URLSearchParams(location.search);
  takeLink(q);
  const ours = ['join', 'ch', 'rf', 'bg', 'six', 'f', 'go'].filter((k) => q.has(k));
  if (!ours.length) return;
  ours.forEach((k) => q.delete(k));
  const rest = q.toString();
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
}

/** The link to send people: opening it puts you on their friends list. Only once you exist online. */
export function shareUrl() {
  return site() + (save.name ? `?f=${save.online.id}` : '');
}

/** Beat a crew that has your number: the deeper the hole, the bigger the bonus. */
export function paybackFor(key: string): number {
  const rv = save.rivals[key];
  return rv && rv.l > rv.w ? 25 + 10 * Math.min(5, rv.l - rv.w) : 0;
}

/** The street crew with the best record against you, if one is ahead. */
export function nemesis() {
  let out: { key: string; n: string; w: number; l: number } | null = null;
  for (const [key, rv] of Object.entries(save.rivals)) {
    if (key.startsWith('p:') || rv.l <= rv.w || rv.l < 2) continue;
    if (!out || rv.l - rv.w > out.l - out.w || (rv.l - rv.w === out.l - out.w && rv.l > out.l)) out = { key, ...rv };
  }
  return out;
}

/** Ladder points for the game, plus the first-time bonus when a new tier is reached. */
function climb(lines: [string, number][], r: MatchResult, kind: Kind, diff: number, streakBefore: number, x: SettleX): RepChange {
  const won = r.winner === 0;
  const from = save.rep;
  const d = repDelta(from, { won, kind, diff, margin: Math.abs(r.score[0] - r.score[1]), streak: streakBefore, qLen: x.qLen ?? 120, forfeit: !!r.forfeit });
  save.rep = Math.max(0, from + d);
  const was = rankOf(save.repPeak).t;
  const now = rankOf(save.rep).t;
  let tierUp: Tier | undefined;
  if (now > was) {
    tierUp = TIERS[now];
    for (let t = was + 1; t <= now; t++) lines.push([`REACHED ${TIERS[t].name}`, TIERS[t].bonus]);
  }
  save.repPeak = Math.max(save.repPeak, save.rep);
  return { from, to: save.rep, tierUp };
}

function betLines(lines: [string, number][], won: boolean, kind: Kind, x: SettleX) {
  const stake = save.escrow;
  save.escrow = 0;
  if (!stake) return;
  // the stake comes back off the books first; the line then says what it did
  save.cash += stake;
  if (kind === 'online') lines.push(won ? ['TOOK THE POT', stake] : ['LOST THE POT', -stake]);
  else if (won) lines.push([`SIDE BET WON ×${x.odds ?? 1}`, Math.round(stake * (x.odds ?? 1))]);
  else lines.push(['SIDE BET LOST', -stake]);
}

/** A league game: write the score into this week's table, or its playoffs, and settle whatever else was on that night. */
function leagueLines(lines: [string, number][], r: MatchResult): LeagueGain | undefined {
  const L = save.league;
  if (!L) return;
  const won = r.winner === 0;
  const had = L.belt === 'mine';
  const ovr = teamOverall(save.crew);
  const g: LeagueGain = {};
  const p = myPlayoff(L);
  if (p) {
    g.po = p.final ? 'final' : 'semi';
    recordPlayoff(L, r.score[0], r.score[1], !!r.ot, ovr, save.online.id);
    if (won) lines.push([!p.final ? 'WON THE SEMI' : had ? 'KEPT THE BELT' : 'TOOK THE BELT', poPay(L.div, p.final)]);
    if (won && p.final) {
      g.belt = had ? 'kept' : 'won';
      (save.bags ||= []).push(2);
      award('belt');
    } else if (had && !won) g.belt = 'lost';
  } else {
    const m = myGame(L);
    recordRound(L, r.score[0], r.score[1], !!r.ot, ovr, save.online.id);
    if (won && m && L.ids[m.a || m.b] === L.belt) lines.push(['BEAT THE CHAMPS', CHAMP_BONUS]);
    if (won && had) lines.push(['CHAMPS’ PAY', BELT_PAY]);
    if (L.po) g.seed = standings(L).findIndex((x) => x.i === 0);
  }
  const day = dayKey();
  if (L.day !== day) {
    L.day = day;
    lines.push(['GAME DAY BONUS', MATCHDAY]);
  }
  return g;
}

/** The hardest level they've won a quick game on. (Somebody who was here before anybody was counting: whatever they last played at.) */
export const levelBeat = () => save.beat ?? (save.stats.wins > 5 ? save.last.diff : 0);

/** Bank a finished game: cash, stats, bounties, ladder, league, bets and rivalries. */
export function settle(r: MatchResult, kind: Kind, diff: number, firstClear = false, stage = 0, x: SettleX = {}): Payout {
  const won = r.winner === 0;
  const lines: [string, number][] = [];
  if (r.quit) {
    dropEscrow();
    return { lines: [], total: 0, bounties: [] };
  }
  const streakBefore = save.stats.streak;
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
    lines.push([won ? 'OPPONENT WALKED OUT' : 'FORFEIT', won ? 60 : 0]);
    betLines(lines, won, kind, x);
    rivalry(x, won);
    const rep = climb(lines, r, kind, diff, streakBefore, x);
    const amt = lines.reduce((n, l) => n + l[1], 0);
    save.cash += amt;
    persist();
    return { lines, total: amt, bounties: [], rep };
  }
  if (kind === 'online') lines.push([won ? 'ONLINE WIN' : 'ONLINE GAME', won ? 140 : 40]);
  else if (kind === 'league') {
    const po = save.league && myPlayoff(save.league);
    lines.push([won ? (po ? 'PLAYOFF WIN' : 'LEAGUE WIN') : po ? 'PLAYOFF GAME' : r.ot ? 'SUDDEN DEATH POINT' : 'LEAGUE GAME', won ? 70 + diff * 40 : 25]);
  }
  else if (x.run) lines.push([won ? (x.run % 5 === 0 ? 'BEAT THE KING' : `WIN #${x.run}`) : 'TOUGH LOSS', won ? winPay(save.run?.cur ?? {}, x.run) : 10]);
  else if (x.so) lines.push([won ? 'SHOOTOUT WIN' : 'SHOOTOUT', won ? 30 + diff * 15 : 10]);
  else if (x.party) lines.push([won ? 'BLOCK PARTY WIN' : 'BLOCK PARTY', won ? 45 + diff * 25 : 15]);
  else lines.push([won ? 'WIN' : 'TOUGH LOSS', won ? 60 + diff * 40 : 20]);
  const newSky = skyLines(lines, won, x.sky, x.skyAsked);
  const league = kind === 'league' ? leagueLines(lines, r) : undefined;
  if (x.cup) cupLines(lines, r);
  const night = x.party ? partyLines(lines, r) : undefined;
  if (r.score[0] > 0 && !x.so && !x.run && !x.party) lines.push([`${r.score[0]} GOAL${r.score[0] > 1 ? 'S' : ''}`, r.score[0] * 5]);
  if (r.ts[0].hits >= 10 && !x.party) lines.push(['HEAVY HITTER', 20]);
  if (r.dares) lines.push([r.dares.n > 1 ? `${r.dares.n} DARES` : 'A DARE', r.dares.cash]);
  if (r.fw) lines.push([r.fw > 1 ? `WON ${r.fw} SCRAPS` : 'WON A SCRAP', r.fw * 25]);
  const mask = maskLines(lines, r);
  if (won && r.ot) lines.push(['SUDDEN DEATH WINNER', 30]);
  if (won && r.score[1] <= (x.run || x.party ? 0 : (x.qLen ?? 60) > 75 ? 3 : 2) && !x.so) lines.push([x.run ? 'SHUTOUT' : 'LOCKDOWN', 30]);
  if (kind === 'circuit' && won && firstClear) lines.push(['TOOK THE BLOCK', 150 + stage * 50]);
  const block = kind === 'circuit' ? turfLines(lines, r, stage, !!x.raid) : undefined;
  const st = save.stats;
  st.games++;
  st.goals += r.score[0];
  st.hits += r.ts[0].hits;
  if (won) {
    st.wins++;
    st.streak++;
    st.best = Math.max(st.best, st.streak);
    if (kind === 'online') st.onW++;
    if (st.streak >= 3 && !x.run) lines.push([`${st.streak} WIN STREAK`, Math.min(100, st.streak * 10)]);
  } else {
    st.losses++;
    if (st.streak >= 3) save.broke = { n: st.streak, g: st.games };
    st.streak = 0;
    if (kind === 'online') st.onL++;
  }
  if (kind !== 'online' && !x.party) save.skid = won ? 0 : (save.skid || 0) + 1;
  if (kind === 'quick' && !x.run && !x.party && !x.so && !x.cup) {
    save.form = formAfter(save.form, diff, r.score[0] - r.score[1]);
    if (won) {
      const was = levelBeat();
      if (diff > was) lines.push([`FIRST WIN ON ${LEVELS[diff]}`, FIRST_PAY[diff]]);
      save.beat = Math.max(was, diff);
    }
  }
  // runs are first to five, shootouts are pocket games and a party's a party: none is a fair fight for a full game's marks
  const pbs = x.so || x.run || x.party ? [] : records(r);
  refreshBounties();
  const doneNow = bump((d) => (d.rf || d.bg ? undefined : d.val(r)));
  for (const b of doneNow) lines.push(['BOUNTY: ' + b.text.toUpperCase(), b.reward]);
  if (won && x.opp) {
    const pb = paybackFor(x.opp.key);
    if (pb) lines.push(['PAYBACK', pb]);
  }
  const trophies = x.so || x.party ? [] : trophyLines(lines, r, kind, diff, x);
  const pass = passXp({ won, qLen: x.qLen ?? 120, goals: r.score[0], online: kind === 'online', bounties: doneNow.length, trophies: trophies.length, flat: x.flatXp, loot: r.loot });
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  if (r.grade && gradePay(r.grade.at)) lines.push([`GRADE ${LETTERS[r.grade.at]}`, gradePay(r.grade.at)]);
  const six = [0, 1, 2, 3, 4, 5].map((i) => (i === x.guest ? -1 : i));
  const me = x.so || x.other ? undefined : careers(lines, r, won, six);
  betLines(lines, won, kind, x);
  rivalry(x, won, r.score[0] - r.score[1]);
  const rep = climb(lines, r, kind, diff, streakBefore, x);
  const total = lines.reduce((n, l) => n + l[1], 0);
  save.cash += total;
  const bag = won ? bagWin() : undefined;
  const xp = x.so || x.other ? undefined : crewXp(r, won, six);
  if (newSky && ROUGH.every((k) => save.skies!.includes(k))) award('sky');
  persist();
  // (there's something worth keeping in there now)
  holdOn();
  return { lines, total, bounties: doneNow, rep, trophies, pass, pbs, night, bag, xp, turf: block, me, sky: newSky, league, mask };
}

// ---------------------------------------------------------------- the ringer

/** Who's on the phone: three of them, always. */
export function ringState(): RingSave {
  const R = (save.ring ??= newRing());
  if (fillCalls(R, save.online.id)) persist();
  return R;
}
/** A night for somebody else's crew: what their captain makes of it, and your own man's book. Nothing of your crew's moves. */
export function settleRing(r: MatchResult, c: Call, slot: number, crew: TeamDef, foe: TeamDef, sky?: Sky): Payout & { ring: RingGain; hat?: Gear } {
  const won = r.winner === 0;
  const lines: [string, number][] = [];
  const i = TEAMS.findIndex((t) => t.id === c.crew);
  const g = bankCall(ringState(), c, today(), r.grade?.at ?? 0, askMet(c.ask, c.need, viewOf(r, slot, crew, foe)), won);
  const n = g.stars.filter(Boolean).length;
  lines.push([n === 3 ? 'ALL THREE' : n ? `${n} OUT OF 3` : 'FOR SHOWING UP', n ? Math.round((c.pay * n) / 3) : 10]);
  const newSky = skyLines(lines, won, sky);
  if (r.grade && gradePay(r.grade.at)) lines.push([`GRADE ${LETTERS[r.grade.at]}`, gradePay(r.grade.at)]);
  const mine = r.stats[slot];
  if (mine.g + mine.a) lines.push([`${mine.g + mine.a} POINT${mine.g + mine.a > 1 ? 'S' : ''}`, (mine.g + mine.a) * 8]);
  if (r.dares) lines.push([r.dares.n > 1 ? `${r.dares.n} DARES` : 'A DARE', r.dares.cash]);
  if (r.fw) lines.push([r.fw > 1 ? `WON ${r.fw} SCRAPS` : 'WON A SCRAP', r.fw * 25]);
  const mask = maskLines(lines, r);
  // what being trusted that much more is worth
  let hat: Gear | undefined;
  for (const k of g.up) {
    const cash = stepCash(i, k);
    if (cash) lines.push([`${TEAMS[i].name.toUpperCase()}: ${RANKS[k]}`, cash]);
    if (k === 3) (save.bags ||= []).push(1);
    const q = k === 2 ? gearOf('top', String(ringTop(c.crew))) : undefined;
    if (q && !owns(q)) {
      (save.tops ||= []).push(+q.id);
      (save.fresh ||= []).push('top:' + q.id);
      hat = q;
    }
  }
  const st = save.stats;
  st.games++;
  st.goals += mine.g;
  st.hits += mine.hit;
  refreshBounties();
  const doneNow = bump((d) => (d.rf || d.bg ? undefined : d.val(r)));
  for (const b of doneNow) lines.push(['BOUNTY: ' + b.text.toUpperCase(), b.reward]);
  const trophies = trophyLines(lines, r, 'quick', c.diff, {});
  const pass = passXp({ won, qLen: RING_Q, goals: mine.g, online: false, bounties: doneNow.length, trophies: trophies.length, loot: r.loot });
  for (const q of pass.got) if (q.cash) lines.push([`STREET PASS TIER ${q.tier}`, q.cash]);
  const six = [0, 1, 2, 3, 4, 5].map((k) => (k === myMan() ? slot : -1));
  const me = careers(lines, r, won, six);
  const total = lines.reduce((a, l) => a + l[1], 0);
  save.cash += total;
  const bag = won ? bagWin() : undefined;
  const xp = crewXp(r, won, six);
  if (newSky && ROUGH.every((k) => save.skies!.includes(k))) award('sky');
  if (n === 3) award('ringer');
  if (g.up.includes(4)) award('fam');
  if (hat && TEAMS.every((t) => save.tops?.includes(ringTop(t.id)))) award('hats');
  persist();
  holdOn();
  return { lines, total, bounties: doneNow, trophies, pass, pbs: [], bag, xp, me, sky: newSky, ring: g, hat, mask };
}
/** Their captain owes you one: he's in your six next time you play, for whoever's weakest. One a day from each of them. */
export function callIn(crew: string): boolean {
  if (!owesNow(save.ring, crew, today())) return false;
  save.guest = crew;
  persist();
  return true;
}
/** Never mind. */
export function callOff() {
  save.guest = undefined;
  persist();
}
/** Not tonight, any of you: three others on the phone. Once a day for nothing. */
export function hangUpAll(free: boolean) {
  const R = ringState();
  if (free) R.off = today();
  R.calls = [];
  fillCalls(R, save.online.id);
  persist();
}
/** Your six, with whoever's helping out tonight in it. `slot`: whose place he's in. */
export function sixTonight(): { t: TeamDef; slot: number } {
  const g = save.guest && TEAMS.find((t) => t.id === save.guest);
  if (!g || myMan() > 4) return { t: save.crew, slot: -1 };
  return guestTeam(save.crew, g.roster[mouthOf(g)], myMan());
}
/** He's been. */
export function guestGone() {
  if (!save.guest) return;
  if (save.ring) (save.ring.owed ||= {})[save.guest] = today();
  save.guest = undefined;
  persist();
}

// ---------------------------------------------------------------- the map

const turf = (): TurfSave => (save.turf ??= noTurf());
/** The stars on a block, as bits. */
export const blockStars = (i: number) => starsOf(save.turf, i, save.circuit);
export const starTotal = () => allStars(save.turf, save.circuit);
/** The next thing the star track pays, if there's anything left on it. */
export const nextMile = (): Mile | undefined => MILES[save.turf?.got || 0];
/** What your blocks owe you today, and what they're good for every day. */
export const cutWaiting = () => takings(save.turf, save.circuit, today());
export const cutADay = () => dailyCut(save.turf, save.circuit);
export function takeCut(): number {
  const { cash } = cutWaiting();
  if (!cash) return 0;
  turf().paid = today();
  save.cash += cash;
  persist();
  return cash;
}
/** Tonight's turf war (settled on the first time anybody asks). Null until you run enough to be worth it. */
export function raid(): Raid | null {
  const d = today();
  const t = save.turf;
  if (t?.raid?.d === d) return t.raid;
  const i = raidFor(d, save.online.id, save.circuit);
  if (i < 0) return null;
  turf().raid = { d, i };
  persist();
  return save.turf!.raid!;
}
/** One that's still to be won. */
export const raidOn = (): Raid | null => {
  const w = raid();
  return w && !w.won ? w : null;
};

/** What a game did for its block: the stars before and after, the track it reached, and whether it held somebody off. */
export interface TurfGain {
  i: number;
  was: number;
  now: number;
  total: number;
  miles: Mile[];
  /** Turf wars won, counting this one. */
  held?: number;
  bag?: number;
}
const STAR_CASH = 40;

/** Whatever the star track owes: the bags go in the pile, the cash is up to whoever asked. */
function milesDue(): Mile[] {
  const T = turf();
  const out: Mile[] = [];
  const n = starTotal();
  while (T.got < MILES.length && MILES[T.got].n <= n) {
    const m = MILES[T.got++];
    out.push(m);
    if (m.bag !== undefined) (save.bags ||= []).push(m.bag);
  }
  return out;
}
/** Settle up without a game. */
export function payStars(): Mile[] {
  if (!save.circuit) return [];
  const m = milesDue();
  if (m.length) {
    for (const q of m) save.cash += q.cash || 0;
    persist();
  }
  return m;
}

export const tally = (r: MatchResult): Tally => ({ score: r.score, won: r.winner === 0, hits: r.ts[0].hits, ta: r.ts[0].ta, top: Math.max(0, ...r.stats.slice(0, 6).map((p) => p.g)), x: r.x || noFeats() });

function turfLines(lines: [string, number][], r: MatchResult, i: number, war: boolean): TurfGain {
  const T = turf();
  const was = blockStars(i);
  const now = was | starsWon(i, tally(r));
  for (let k = 0; k <= i; k++) T.s[k] ??= 0;
  T.s[i] = now;
  // (the first is the block itself, which pays for itself)
  const n = count(now) - count(was) - (now & 1 & ~was);
  if (n) lines.push([n > 1 ? `${n} NEW STARS` : 'NEW STAR', n * STAR_CASH]);
  const g: TurfGain = { i, was, now, total: starTotal(), miles: milesDue() };
  for (const m of g.miles) if (m.cash) lines.push([`${m.n} STARS ON THE MAP`, m.cash]);
  if (war && r.winner === 0 && T.raid && !T.raid.won) {
    T.raid.won = true;
    g.held = ++T.held;
    lines.push(['HELD YOUR BLOCK', raidPay(i)]);
    g.bag = heldBag(T.held);
    if (g.bag !== undefined) (save.bags ||= []).push(g.bag);
  }
  return g;
}

// ---------------------------------------------------------------- block party

/** Tonight's sheet. */
export const partyState = (): PartySave => (save.party = partyTick(save.party, today()));

/** What a party game did to tonight's sheet: how many wins now, the best margin, and what it opened. */
export interface PartyGain {
  w: number;
  best: number;
  newBest: boolean;
  /** The step of the track it reached, and the jersey design it earned. */
  step?: (typeof TRACK)[number];
  cut?: number;
}

function partyLines(lines: [string, number][], r: MatchResult): PartyGain {
  const p = partyState();
  const won = r.winner === 0;
  const m = r.score[0] - r.score[1];
  if (!p.w && !p.l) p.nights++;
  p.log = ((p.log || '') + (won ? 'W' : 'L')).slice(-14);
  const g: PartyGain = { w: p.w, best: p.best, newBest: false };
  if (!won) {
    p.l++;
    return g;
  }
  p.w++;
  p.wins++;
  g.w = p.w;
  g.newBest = m > p.best && p.w > 1;
  g.best = p.best = Math.max(p.best, m);
  const st = TRACK.find((q) => q.n === p.w);
  if (st) {
    g.step = st;
    if (st.cash) lines.push([st.n === 1 ? 'FIRST PARTY WIN TONIGHT' : `${st.n} PARTY WINS TONIGHT`, st.cash]);
    if (st.bag !== undefined) (save.bags ||= []).push(st.bag);
  }
  const c = PARTY_CUTS.find((q) => q.n === p.wins);
  if (c && !(save.cuts ||= []).includes(c.cut)) {
    save.cuts.push(c.cut);
    (save.fresh ||= []).push('cut:' + c.cut);
    g.cut = c.cut;
  }
  return g;
}

// ---------------------------------------------------------------- gear bags and the locker

/** A win of any kind: the 1st, 4th and 8th of the day leave a bag. */
function bagWin() {
  const c = countWin(save.wd, today());
  save.wd = c.w;
  if (c.bag) (save.bags ||= []).push(0);
  return { got: c.bag, left: toNextBag(save.wd, today()), n: c.w.n };
}
export const bagsWaiting = () => save.bags?.length || 0;
export const winsToBag = () => toNextBag(save.wd, today());

const shelf = (k: GearKind): (string | number)[] => (k === 'cut' ? (save.cuts ||= []) : k === 'top' ? (save.tops ||= []) : k === 'face' ? (save.faces ||= []) : k === 'lid' ? (save.lids ||= []) : k === 'mask' ? (save.masks ||= []) : k === 'head' ? (save.heads ||= []) : k === 'ball' ? (save.balls ||= []) : k === 'trail' ? (save.trails ||= []) : (save.blasts ||= []));
const key = (g: Gear) => (g.k === 'cut' || g.k === 'lid' || g.k === 'mask' || g.k === 'top' ? +g.id : g.id);

/** Your man: the one with the armband on, or your best runner until you've made him. */
export const myMan = () => capOf(save.crew);
const KING = TEAMS.findIndex((t) => t.id === 'kings');

export function owns(g: Gear): boolean {
  return g.from === 'free' || (g.from === 'king' && save.circuit > KING) || (g.k !== 'top' && g.k !== 'face' && wearing(g.k) === g.id) || shelf(g.k).includes(key(g));
}
/** What's on: jersey and helmet designs belong to the crew, the rest to you. */
export function wearing(k: GearKind): string {
  if (k === 'cut') return String(save.crew.cut ?? 0);
  if (k === 'lid') return String(save.crew.lid ?? 0);
  if (k === 'mask') return String(save.crew.mask ?? 0);
  if (k === 'top') return String(save.crew.roster[myMan()].look.top);
  if (k === 'face') return faceId(save.crew.roster[myMan()].look);
  return (k === 'head' ? save.head : k === 'ball' ? save.ball : k === 'trail' ? save.trail : save.blast) || 'std';
}
/** All of it, for dressing somebody. */
export const kit = () => ({ roster: save.crew.roster, cut: save.crew.cut ?? 0, lid: save.crew.lid ?? 0, mask: save.crew.mask ?? 0, head: save.head, ball: save.ball, trail: save.trail });
export function wearGear(g: Gear) {
  if (g.k === 'cut') save.crew.cut = +g.id;
  else if (g.k === 'lid') save.crew.lid = +g.id;
  else if (g.k === 'mask') save.crew.mask = +g.id;
  else if (g.k === 'top' || g.k === 'face') {
    const p = save.crew.roster[myMan()];
    p.look = putOn(p.look, g.k, g.id);
  }
  else if (g.k === 'head') save.head = g.id;
  else if (g.k === 'ball') save.ball = g.id;
  else if (g.k === 'trail') save.trail = g.id;
  else save.blast = g.id;
  seeGear(g);
}
/** Something new on the rail says so until you've looked at it. */
export const isFresh = (g: Gear) => !!save.fresh?.includes(g.k + ':' + g.id);
export const anyFresh = () => (save.fresh?.length || 0) > 0;
export function seeGear(g: Gear) {
  if (save.fresh) save.fresh = save.fresh.filter((x) => x !== g.k + ':' + g.id);
  persist();
}
export const gearCount = () => [GEAR.filter(owns).length, GEAR.length] as const;

/** Open the next bag: what's in it is yours from here on, whatever happens on screen. */
export function openBag(): Bag | null {
  const kind = save.bags?.shift();
  if (kind === undefined) return null;
  // (the first one ever always has something to wear in it)
  let b = rollBag(Math.random, kind, owns, save.dry);
  for (let i = 0; !save.opened && b.item.k !== 'gear' && i < 40; i++) b = rollBag(Math.random, kind, owns, save.dry);
  save.opened = (save.opened || 0) + 1;
  save.dry = b.tier >= 2 ? 0 : (save.dry || 0) + 1;
  save.cash += b.cash;
  if (b.item.k === 'cash') save.cash += b.item.v;
  else if (b.item.k === 'gear') {
    shelf(b.item.g.k).push(key(b.item.g));
    (save.fresh ||= []).push(b.item.g.k + ':' + b.item.g.id);
  } else addXp(save.crew.roster[b.item.slot], b.item.v);
  persist();
  return b;
}
/** One more bag a day for watching an ad. */
export const bagAdReady = () => save.bagAd !== today();
export function bagFromAd() {
  save.bagAd = today();
  (save.bags ||= []).push(0);
  persist();
}

/** A game's worth of experience for each of your six. */
/** What your man did tonight, his goals before and after it, and any marks he went past. */
export interface MyNight {
  slot: number;
  night: Night;
  was: number;
  now: number;
  marks: Mark[];
  /** JUST YOU: what he got (as a letter), what he usually gets, and whether he's never had better. */
  grade?: { at: number; usual: number; best: boolean };
}
/** Everybody's numbers go up; the ones that matter to you pay. `six`: whose line on the sheet is whose (-1: he sat it out). */
function careers(lines: [string, number][], r: MatchResult, won: boolean, six: number[]): MyNight {
  const slot = myMan();
  const was = careerOf(save.crew.roster[slot]).g;
  save.crew.roster.forEach((p, i) => i < 5 && six[i] >= 0 && addNight(p, r.stats[six[i]] ?? { g: 0, a: 0, hit: 0, ta: 0 }, won));
  const now = careerOf(save.crew.roster[slot]).g;
  const marks = marksPassed(was, now);
  for (const m of marks) {
    lines.push([`CAREER: ${m.name}`, m.cash]);
    if (m.bag !== undefined) (save.bags ||= []).push(m.bag);
  }
  let grade: MyNight['grade'];
  if (r.grade) {
    save.ones = (save.ones || 0) + 1;
    const him = save.crew.roster[slot];
    const usually = usual(careerOf(him));
    grade = { at: r.grade.at, best: addGrade(him, r.grade.v), usual: usually === null ? -1 : gradeAt(usually) };
    if (LETTERS[r.grade.at][0] === 'A' && LETTERS[r.grade.at] !== 'A-') award('marks');
  }
  const s = r.stats[six[slot]];
  return { grade, slot, night: { g: s?.g ?? 0, a: s?.a ?? 0, hit: s?.hit ?? 0, ta: s?.ta ?? 0 }, was, now, marks };
}
function crewXp(r: MatchResult, won: boolean, six: number[]) {
  const of = (i: number, star = false) => (six[i] < 0 ? 0 : xpFrom(r.stats[six[i]] ?? { g: 0, a: 0, sh: 0, hit: 0, ta: 0, lb: 0, sv: 0 }, i === 5, won, star));
  const v = save.crew.roster.map((_, i) => of(i));
  const top = v.slice(0, 5).indexOf(Math.max(...v.slice(0, 5)));
  v[top] = of(top, true);
  if (r.grade) v[myMan()] += gradeXp(r.grade.at);
  return save.crew.roster.map((p, slot) => ({ slot, v: v[slot], up: !!addXp(p, v[slot]) })).filter((q) => six[q.slot] >= 0);
}
/** Who's got a level-up to choose. */
export const levelUps = () => save.crew.roster.map((p, i) => ({ p, i })).filter((q) => q.p.up);
export function takeLevel(p: PlayerDef, c: Pick) {
  train(p, c);
  persist();
}

// ---------------------------------------------------------------- winner stays

export function runState(): RunSave {
  const R = (save.run ||= newRunSave());
  if (R.late === undefined) {
    // (from before there were hours: whoever's been that far has been there, and it's all still lying about)
    R.late = reached(R);
    for (let h = 1; h <= R.late; h++) leftBy(HOURS[h].gear!);
  }
  return R;
}

/** Start a run: a fresh one from any hour you've got to, or today's daily (one go a day, the same for everyone). */
export function runStart(daily = false, hr = 0): Run {
  const R = runState();
  const day = today();
  if (daily) {
    R.daily = { day, n: 0, done: false };
    R.cur = newRun(daySeed(day), day);
  } else R.cur = newRun((Math.random() * 2 ** 31) | 0, undefined, (R.hr = Math.max(0, Math.min(reached(R), hr))));
  R.cur.was = deepest(R);
  persist();
  return R.cur;
}

/** Something somebody's left behind them ('trail:neon'): yours now, unless you had it. */
function leftBy(what: string): Gear | undefined {
  const [k, id] = what.split(':');
  const g = gearOf(k as GearKind, id);
  if (!g || owns(g)) return;
  shelf(g.k).push(key(g));
  (save.fresh ||= []).push(what);
  return g;
}

/** MASK OFF: what their goalie's got on, whether you've already got one, and what it'd take before he gave it up. */
export function maskStake(t: TeamDef, diff: number): { i: number; own: boolean; need?: string } | undefined {
  const g = t.mask ? gearOf('mask', String(t.mask)) : undefined;
  if (!g || g.from !== 'off') return;
  const lv = STAKE[t.id] ?? 0;
  return { i: t.mask!, own: owns(g), need: diff < lv ? LEVELS[lv] : undefined };
}
/** It came off him: yours, or something for your trouble. */
function maskLines(lines: [string, number][], r: MatchResult): Gear | undefined {
  if (!r.mask?.off) return;
  save.offs = (save.offs || 0) + 1;
  award('maskoff');
  const g = r.mask.got ? leftBy(`mask:${r.mask.i}`) : undefined;
  if (Object.values(THEIRS).every((i) => (save.masks || []).includes(i))) award('heads');
  if (!g) lines.push(['MASK OFF', 25]);
  return g;
}
/** The ones that go with the medals you've got in BARRAGE. */
export const wallMasks = () => WALL.slice(0, save.barrage?.med || 0).map((i) => leftBy(`mask:${i}`)).filter((g): g is Gear => !!g);

/** It's an hour later. */
export interface Late {
  /** Which (HOURS), or one past the last of them: morning. */
  hour: number;
  /** Never been here before: what was lying about, and what it's worth. */
  first: boolean;
  gear?: Gear;
  cash: number;
}
function anHourOn(R: RunSave, hour: number): Late {
  const dawn = hour > DAWN;
  const first = dawn ? !R.nights : hour > reached(R);
  if (dawn) R.nights = (R.nights || 0) + 1;
  else R.late = Math.max(R.late || 0, hour);
  if (!first) return { hour, first, cash: 0 };
  const X = dawn ? MORNING : HOURS[hour];
  save.cash += X.cash;
  return { hour, first, gear: leftBy(X.gear!), cash: X.cash };
}

export const dailyOpen = () => runState().daily?.day !== today();

/** Bank a run game: the money, the count, and what it means for the run. */
export function runGame(r: MatchResult, foe: Foe, sky?: Sky) {
  const R = runState();
  const cur = R.cur!;
  const pay = settle(r, 'quick', foe.diff, false, 0, { run: foe.game, qLen: 40, sky });
  cur.cash += pay.total;
  if (!r.quit) met(foe.team, TEAMS.find((t) => t.id === foe.team)?.name || '', r.winner === 0, r.score[0] - r.score[1]);
  // walking off mid-game is a loss
  const at = hourOf(cur);
  const res = bankGame(cur, r.winner === 0 && !r.quit ? Math.max(r.score[0], r.score[1] + 1) : Math.min(r.score[0], r.score[1]), r.winner === 0 && !r.quit ? r.score[1] : Math.max(r.score[1], r.score[0] + 1));
  let late: Late | undefined;
  if (res === 'on' || res === 'dawn') {
    R.wins++;
    if (cur.n >= 5) award('run5');
    if (cur.n >= 10) award('run10');
    if (cur.day && R.daily?.day === cur.day) {
      R.daily.n = cur.n;
      R.dailyBest = Math.max(R.dailyBest || 0, cur.n);
    }
    const now = res === 'dawn' ? DAWN + 1 : hourOf(cur);
    if (now > at) {
      late = anHourOn(R, now);
      cur.cash += late.cash;
      cur.late = late.first ? now : undefined;
    }
  }
  persist();
  return { res, pay, late };
}

/** What a mix nobody's heard before is worth. */
export const TRACK_PAY = 75;
/** A mix made. The first time, it goes on THE MIXTAPE, and pays. */
export function tapeMix(id: string): number {
  const R = runState();
  const T = (R.tape ||= []);
  if (T.includes(id)) return 0;
  T.push(id);
  save.cash += TRACK_PAY;
  if (MIXES.slice(0, SIDE).every((m) => T.includes(m.id))) award('sidea');
  persist();
  return TRACK_PAY;
}

/** Buy back into a run that just ended (once a run). */
export function runBack(cost = 0): boolean {
  const cur = save.run?.cur;
  if (!cur || !cur.down || !canBack(cur) || save.cash < cost) return false;
  save.cash -= cost;
  cur.back = true;
  cur.down = false;
  persist();
  return true;
}
/** What it costs: more, the deeper you are. */
export const backCost = (r: Run) => 40 + r.n * 20 + (r.hr || 0) * 15;

/** Close the book on a run: the new best, and the perks it opened up. */
export function runClose(): { run: Run; was: number; opened: Perk[] } | null {
  const R = runState();
  const run = R.cur;
  if (!run) return null;
  const was = R.best;
  const deep = run.was ?? was;
  R.best = Math.max(R.best, run.n);
  const hr = run.hr || 0;
  (R.bests ||= [])[hr] = Math.max(R.bests[hr] || 0, run.n);
  R.runs++;
  if (run.day && R.daily) R.daily.done = true;
  delete R.cur;
  persist();
  return { run, was, opened: newlyOpen(deep, deepest(R)) };
}

// ---------------------------------------------------------------- league, daily

/** This week's league, rolled over (and last season paid out) if a new week has started. */
export function currentLeague(): League {
  const { L, end } = rollLeague(save.league, teamOverall(save.crew), save.online.id);
  if (end) save.cash += end.prize;
  if (L !== save.league) {
    save.league = L;
    persist();
    // (they won it without you: it still counts)
    if (end?.run === 3) award('belt');
  }
  return L;
}

/** Last season's summary, once: the caller shows it. */
export function takeSeasonEnd(): SeasonEnd | undefined {
  const L = save.league;
  if (!L?.done) return undefined;
  const e = L.done;
  delete L.done;
  persist();
  return e;
}

// ---------------------------------------------------------------- street pass

/** This month's pass (a new month starts it over). */
export function passState() {
  const m = monthKey();
  if (!save.pass || save.pass.m !== m) save.pass = { m, xp: 0 };
  return save.pass;
}

/** Unlock a tier: something to wear goes in the locker (or, if you'd got one, a bag on the pile); cash is up to whoever asked.
 *  A celly you've already got pays what it costs. */
function grant(r: Reward): { cash: number; bag?: number } {
  if (r.k === 'cash') return { cash: r.v };
  if (r.k === 'celly') {
    const own = (save.cellys ||= []);
    if (own.includes(r.id)) return { cash: cellyById(r.id).cost };
    own.push(r.id);
    return { cash: 0 };
  }
  if (leftBy(`${r.k}:${r.id}`)) return { cash: 0 };
  const bag = bagFor(gearOf(r.k, r.id)?.r ?? 0);
  (save.bags ||= []).push(bag);
  return { cash: 0, bag };
}

function passXp(x: { won: boolean; qLen: number; goals: number; online: boolean; bounties: number; trophies: number; flat?: number; loot?: number }): PassGain {
  const P = passState();
  const day = today();
  const first = P.day !== day;
  P.day = day;
  const boost = (P.boost || 0) > 0;
  if (boost) P.boost = (P.boost || 1) - 1;
  const what = monthOf(P.m).loot;
  const n = x.loot || 0;
  if (n) P.n = (P.n || 0) + n;
  const lines = xpFor({ ...x, first, boost, loot: { n, name: what[n === 1 ? 0 : 1] } });
  const from = P.xp;
  P.xp += lines.reduce((k, l) => k + l[1], 0);
  const got = crossed(from, P.xp, P.m).map(({ tier, r }) => ({ tier, r, ...grant(r) }));
  return { m: P.m, from, to: P.xp, lines, got };
}

/** Pass XP from outside a game (a crate): banks it, unlocks tiers, returns what happened. */
function passFlat(v: number, label: string): PassGain {
  const P = passState();
  const from = P.xp;
  P.xp += v;
  const got = crossed(from, P.xp, P.m).map(({ tier, r }) => ({ tier, r, ...grant(r) }));
  for (const g of got) save.cash += g.cash;
  return { m: P.m, from, to: P.xp, lines: [[label, v]], got };
}

// ---------------------------------------------------------------- the drop

export function dropState() {
  save.drop = dropTick(save.drop, Date.now());
  return { n: save.drop.n, wait: dropWait(save.drop, Date.now()), skips: skipsLeft() };
}

function skipsLeft() {
  const sk = save.drop?.sk;
  return sk && sk.d === today() ? Math.max(0, DROP_SKIPS - sk.n) : DROP_SKIPS;
}

/** Crack a crate: one that's waiting, or (early, after an ad) the one still charging. */
export function openDrop(early = false): { items: DropItem[]; pass?: PassGain } | null {
  const d = (save.drop = dropTick(save.drop, Date.now()));
  if (early) {
    if (!skipsLeft()) return null;
    const sk = d.sk && d.sk.d === today() ? d.sk : { d: today(), n: 0 };
    d.sk = { d: sk.d, n: sk.n + 1 };
    // the crate on charge comes out now; the next one starts from scratch
    d.t = Date.now();
  } else {
    if (d.n <= 0) return null;
    if (d.n >= 2) d.t = Date.now();
    d.n--;
  }
  const items = rollDrop(Math.random);
  let pass: PassGain | undefined;
  for (const it of items) {
    if (it.k === 'cash') save.cash += it.v;
    else pass = passFlat(it.v, 'THE DROP');
  }
  persist();
  return { items, pass };
}

// ---------------------------------------------------------------- street cup

const crewOvr = (id: string) => (id === ME ? teamOverall(save.crew) : teamOverall(TEAMS.find((t) => t.id === id) ?? save.crew));

export const cupHolder = (lvl: number) => holderOf(lvl, save.held, save.cups?.[lvl] || 0);

export function cupEnter(lvl: number) {
  save.cup = newCup(lvl, (Math.random() * 1e9) | 0);
  persist();
}

export function cupDrop() {
  delete save.cup;
  persist();
}

/** Your cup game into the bracket; a round won pays, the final pays most. */
function cupLines(lines: [string, number][], r: MatchResult) {
  const c = save.cup;
  if (!c || !myTie(c)) return;
  const round = c.round;
  const won = r.winner === 0;
  recordMine(c, r.score[0], r.score[1], won, r.so, crewOvr);
  const L = CUP_LEVELS[c.lvl];
  if (c.champ) (save.held ||= [null, null, null, null])[c.lvl] = c.champ;
  if (won) lines.push([round === 2 ? `${L.name}: CHAMPIONS` : `CUP ${ROUND_NAMES[round]} WON`, L.prize[round]]);
  if (c.champ === ME) {
    award('cup');
    const t = (save.cups ||= [0, 0, 0, 0]);
    t[c.lvl] = (t[c.lvl] || 0) + 1;
  }
}

// ---------------------------------------------------------------- rapid fire

/** Bank a go: the score, its medals, today's if it was today's, and a friend's if it was theirs and you beat it. */
export function settleRapid(R: Rapid, kind: 'free' | 'day' | 'dare', dare?: RapidDare) {
  const q = (save.rapid ||= noRapid());
  const day = today();
  const b = bankRapid(q, R, kind === 'day' ? day : '');
  const lines = b.lines;
  const beat = !!dare && R.score > dare.p;
  if (beat && !(save.chBeat || []).includes(dare!.id)) {
    (save.chBeat ||= []).push(dare!.id);
    lines.push([`BEAT ${dare!.n}`, DARE_PAY]);
  }
  refreshBounties();
  const bounties = bump((d) => d.rf?.(R));
  for (const x of bounties) lines.push(['BOUNTY: ' + x.text.toUpperCase(), x.reward]);
  const pass = passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: bounties.length, trophies: 0, flat: (R.paid ? 0 : 10) + (b.medal - (R.paid?.m || 0)) * 5 + stampOn(lines) });
  R.paid = { m: b.medal, goals: R.goals };
  if (b.medal >= 3) award('rfgold');
  if (R.best >= STEPS[4]) award('rfrow');
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  const total = lines.reduce((n, l) => n + l[1], 0);
  save.cash += total;
  persist();
  return { ...b, total, pass, beat, bounties };
}
/** Today's sixty: what you've put up, and the medal it's good for. */
export function rapidToday(): { best: number; med: number; played: boolean } {
  const q = save.rapid;
  return q?.day === today() ? { best: q.dbest || 0, med: q.dmed || 0, played: true } : { best: 0, med: 0, played: false };
}

// ---------------------------------------------------------------- pass the phone

/** Everybody's had their go: a bit for whoever's phone it is, for each of the others. */
export function settleRound(N: Round) {
  const l = N.pals.length;
  const pass = passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: 0, trophies: 0, flat: (l - 1) * 8 });
  const cash = (l - 1) * 10 + pass.got.reduce((n, g) => n + (g.cash || 0), 0);
  if (l >= 4) award('round4');
  // (there's no mark to set in SIX DOWN)
  if (l >= 3 && N.game !== 'six' && N.winner === N.order[0]) award('stone');
  save.cash += cash;
  persist();
  return { cash, xp: pass.to - pass.from };
}

// ---------------------------------------------------------------- barrage

/** Bank a night in net: the score, its medals, today's if it was today's, a friend's if it was theirs and you beat it, and what
 *  your goalie's got out of it. */
export function settleBarrage(R: Barrage, kind: 'free' | 'day' | 'dare', dare?: BarrageDare) {
  const q = (save.barrage ||= noBarrage());
  const b = bankBarrage(q, R, kind === 'day' ? today() : '');
  const lines = b.lines;
  const beat = !!dare && R.score > dare.p;
  if (beat && !(save.chBeat || []).includes(dare!.id)) {
    (save.chBeat ||= []).push(dare!.id);
    lines.push([`BEAT ${dare!.n}`, KEPT_PAY]);
  }
  refreshBounties();
  const bounties = bump((d) => d.bg?.(R));
  for (const x of bounties) lines.push(['BOUNTY: ' + x.text.toUpperCase(), x.reward]);
  const pass = passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: bounties.length, trophies: 0, flat: (R.paid ? 0 : 10) + (b.medal - (R.paid?.m || 0)) * 5 + stampOn(lines) });
  const all = practice(R.saves, b.medal);
  const xp = all - (R.paid?.xp || 0);
  const up = addXp(save.crew.roster[5], xp);
  R.paid = { m: b.medal, saves: R.saves, xp: all };
  if (R.best >= KEPT[4]) award('bgwall');
  if (R.n >= 9) award('bgdawn');
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  const total = lines.reduce((n, l) => n + l[1], 0);
  save.cash += total;
  const masks = wallMasks();
  persist();
  return { ...b, total, pass, beat, bounties, xp, up, masks };
}
/** Today's: what you've put up, and the medal it's good for. */
export function barrageToday(): { best: number; med: number; played: boolean } {
  const q = save.barrage;
  return q?.day === today() ? { best: q.dbest || 0, med: q.dmed || 0, played: true } : { best: 0, med: 0, played: false };
}

// ---------------------------------------------------------------- six down

/** A go at today's keeper (or at whoever's up in the queue): banked as it leaves, whatever happens to the phone before it lands. */
export function settleSix(l: readonly Aim[], r: readonly Tried[], row = false) {
  const q = (save.six ||= noSix());
  const b = row ? bankRow(q, l, r) : bankSix(q, today(), l, r);
  const lines = b.lines;
  if (!row && b.won) {
    award('six');
    if (b.go === 1) award('sixone');
  }
  if (q.st >= 7) award('sixweek');
  if ((q.rowBest || 0) >= 10) award('sixten');
  const first = !row && b.go === 1;
  const pass = passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: 0, trophies: 0, flat: (first ? 10 : 0) + (b.won ? (row ? 6 : 15) : 0) + stampOn(lines) });
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  const total = lines.reduce((n, v) => n + v[1], 0);
  save.cash += total;
  persist();
  return { ...b, total, pass };
}
/** With a friend: each one you stop, a round, and the lot of it. */
export const DUEL_PAY = { stop: 10, round: 40, match: 100 };
export function settleDuel(x: { stops?: number; round?: boolean; match?: boolean }) {
  const lines: [string, number][] = [];
  if (x.stops) lines.push([`${x.stops} STOPPED`, DUEL_PAY.stop * x.stops]);
  if (x.round) lines.push(['YOUR ROUND', DUEL_PAY.round]);
  if (x.match) lines.push(['AND THE MATCH', DUEL_PAY.match]);
  const pass = passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: 0, trophies: 0, flat: (x.stops === undefined ? 0 : 10) + (x.round ? 5 : 0) });
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  const total = lines.reduce((n, v) => n + v[1], 0);
  save.cash += total;
  persist();
  return { lines, total, xp: pass.to - pass.from };
}
/** Whoever's waiting on you, if somebody is. */
export const owedSix = (): Duel | undefined => save.duels?.find((d) => d.in);

/** Today's: how many goes there've been at him, and whether that's that. */
export function sixToday(): { goes: number; won: boolean; over: boolean; next: number } {
  const q = save.six;
  const on = q?.day === today() ? q : noSix();
  return { goes: on.goes.length, won: solved(on), over: spent(on), next: SOLVE_PAY[Math.min(SOLVE_PAY.length - 1, on.goes.length)] };
}

// ---------------------------------------------------------------- today's three

/** Which of today's have been done, and how the card stands. */
export const threeToday = (): Three => threeNow({ rapid: rapidToday().played, barrage: barrageToday().played, six: sixToday().over }, save.three, today());
/** One that's gone on the card and hasn't been seen going on it yet. */
export let stampDue: { at: number; full: boolean } | null = null;
export function takeStamp() {
  const s = stampDue;
  stampDue = null;
  return s;
}
/** If that was the last of the three, there's a stamp on the card for it. The money goes on `lines`; what comes back is what it's
 *  worth on the pass. */
function stampOn(lines: [string, number][]): number {
  const s = threeToday().ready ? stampIt(save.three, today()) : null;
  if (!s) return 0;
  save.three = s.c;
  if (s.full) (save.bags ||= []).push(2);
  stampDue = { at: s.at, full: s.full };
  lines.push(['TODAY’S THREE', STAMP_PAY]);
  return STAMP_XP;
}
/** All three done and nothing on the card for it (they were done before there was one): here it is. */
export function stampOwed() {
  const lines: [string, number][] = [];
  const xp = stampOn(lines);
  if (!xp) return;
  passXp({ won: false, qLen: 0, goals: 0, online: false, bounties: 0, trophies: 0, flat: xp });
  save.cash += STAMP_PAY;
  persist();
}

// ---------------------------------------------------------------- clutch moments

/** Bank an attempt at a Clutch Moment: stars over your best pay $40 each; a chapter's last star pays $500. */
export function settleClutch(m: Moment, v: Verdict) {
  const best = (save.clutch ||= {});
  const prev = best[m.id] || 0;
  const now = v.stars.filter(Boolean).length;
  const pay = clutchPay(prev, now);
  const ch = CHAPTERS.find((c) => c.moments.includes(m))!;
  const chStars = () => ch.moments.reduce((n, x) => n + (best[x.id] || 0), 0);
  const before = chStars();
  if (now > prev) best[m.id] = now;
  const lines: [string, number][] = [];
  if (pay.gain) lines.push([`NEW STAR${pay.gain > 1 ? 'S' : ''} ×${pay.gain}`, pay.cash]);
  if (Object.values(best).filter((n) => n > 2).length >= 10) award('ice');
  if (before < ch.moments.length * 3 && chStars() === ch.moments.length * 3) lines.push([`${ch.name}: EVERY STAR`, 500]);
  const pass = passXp({ won: v.won, qLen: 0, goals: 0, online: false, bounties: 0, trophies: 0, flat: pay.xp });
  for (const g of pass.got) if (g.cash) lines.push([`STREET PASS TIER ${g.tier}`, g.cash]);
  const total = lines.reduce((n, l) => n + l[1], 0);
  save.cash += total;
  persist();
  return { prev, now, lines, total, pass };
}

/** The once-a-day 2X XP boost (three games), paid for with an ad. */
export const boostReady = () => passState().boostDay !== today();
export function takeBoost(): boolean {
  const P = passState();
  if (P.boostDay === today()) return false;
  P.boostDay = today();
  P.boost = 3;
  persist();
  return true;
}

/** Wear a trail or stick head you own. */
export function wear(k: 'trail' | 'head', id: string) {
  if (k === 'trail') save.trail = id;
  else save.head = id;
  persist();
}

/** A reward the player watched an ad for. */
export function bonusCash(amt: number) {
  save.cash += Math.max(0, Math.round(amt));
  persist();
}

/** The win streak the last game broke, if it can still be saved. */
export type PbKey = 'g' | 'one' | 'hit' | 'sv' | 'm';
export const PB_NAME: Record<PbKey, string> = { g: 'GOALS IN A GAME', one: 'GOALS BY ONE PLAYER', hit: 'HITS IN A GAME', sv: 'SAVES IN A GAME', m: 'BIGGEST WIN' };

/** Marks this game beat. The first few games only set them: everything is a record then. */
function records(r: MatchResult): Pb[] {
  const now: Record<PbKey, number> = { g: r.score[0], one: Math.max(...r.stats.slice(0, 6).map((s) => s.g)), hit: r.ts[0].hits, sv: r.ts[0].saves, m: Math.max(0, r.score[0] - r.score[1]) };
  const was = save.pb;
  const out: Pb[] = [];
  save.pb = { ...now };
  if (!was) return out;
  for (const k of Object.keys(now) as PbKey[]) {
    const old = was[k] || 0;
    save.pb[k] = Math.max(old, now[k]);
    if (now[k] > old && save.stats.games > 3) out.push({ k, now: now[k], was: old });
  }
  return out;
}

/** The unfinished bounty you're closest to, if it's worth one more game. */
export function closest(): Bounty | null {
  let best: Bounty | null = null;
  for (const b of save.bounties.list) {
    const d = BOUNTY_POOL.find((x) => x.id === b.id);
    if (!b.done && d?.sum && b.prog / b.goal >= 0.4 && (!best || b.prog / b.goal > best.prog / best.goal)) best = b;
  }
  return best;
}

export function brokenStreak(): number {
  const b = save.broke;
  return b && b.g === save.stats.games ? b.n : 0;
}

/** Put a broken streak back (paid for with an ad). */
export function mendStreak(): boolean {
  const n = brokenStreak();
  if (!n) return false;
  save.stats.streak = n;
  delete save.broke;
  persist();
  return true;
}

/** First visit of the day: bank the streak reward. Null if already counted today. */
export function claimDaily(): { streak: number; reward: number } | null {
  const d = dailyStep(save.daily.day, save.daily.streak);
  if (!d) return null;
  save.daily = { day: dayKey(), streak: d.streak, best: Math.max(save.daily.best, d.streak) };
  save.cash += d.reward;
  persist();
  return d;
}
