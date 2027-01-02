// Match lifecycle around the menus: attract-mode demo, versus splash, the
// game itself, pause menu and the post-game screen.
import { LETTERS } from '../grade';
import { cupScreen } from './cup';
import { CUP_LEVELS, ROUND_NAMES } from '../cup';
import { Moment, judge, needText } from '../clutch';
import { clutchResult, clutchScreen } from './clutch';
import { type Foe, HOURS, ROUND, TWISTS, cfgForRun, clockOf, minuteOf, perkById } from '../run';
import { runResult } from './run';
import { partyResult, partyScreen } from './party';
import { type Night, type Rule, cfgForParty, ruleById } from '../party';
import type { Coach } from '../moves';
import { School } from '../school';
import { Dares } from '../dares';
import { gains, xpPanel } from './bag';
import { coachPanel, noteOn } from './coachnote';
import { bank, reelCard } from './clips';
import { rateMoment } from './nudges';
import { passPanel } from './pass';
import { careerOf } from '../career';
import { TEAMS, capOf, shortName, teamOverall } from '../data/teams';
import { cardScreen, nightPanel } from './you';
import { ARENAS, Arena } from '../game/arenas';
import { audio } from '../game/audio';
import { type Chore, Match, MatchOpts, MatchResult, NetLink } from '../game/match';
import type { CupMode, CupSet } from '../game/cupshow';
import { Peer, type Wear, net } from '../game/net';
import { gfxQ, gfxScale, lum, plainGfx, portrait } from '../game/render';
import { type BlockLook, City, cityNow } from '../game/city3';
import { sharedGL } from '../game/gl3';
import { cfgForDifficulty, defaultCfg, ease, step } from '../sim/sim';
import { JOBS, starText } from '../turf';
import { SKIES, skyName, under } from '../weather';
import { TRAITS } from '../sim/traits';
import type { PlayerDef, TeamDef } from '../sim/types';
import { CUT, DIVS, beltOf, champOf, myPlayoff, ordinal, rankOf, standings } from '../league';
import { Challenge, type LeagueGain, blockStars, bonusCash, PB_NAME, brokenStreak, closest, chPrize, challengeLink, dropEscrow, guestGone, levelBeat, maskStake, mendStreak, myMan, newChallengeId, paybackFor, passState, persist, placeBet, save, settle, sixTonight } from '../store';
import { FIRST_PAY, LEVELS, LEVEL_SAYS, levelFor, outgrown } from '../flow';
import { onCovered } from '../shell';
import { between, gamePlayed } from '../ads';
import { adOffer } from './adoffer';
import { beltPic } from './belt';
import { brag, btn, h, ico, modal, mount, root, scr, seg, sting, toast, touch, TAP } from './dom';
import { leagueScreen } from './league';
import { circuitScreen, turfPanel } from './citymap';
import { owedPick, poachScreen } from './poach';
import { mainMenu } from './menus';
import { playbookText } from './playbook';
import { playSetup } from './quick';
import { maskPanel, maskTag } from './mask';
import { soonPanel } from './opens';
import { bubble, helloFrom, partingFrom, saysCard } from './says';
import { skyBadge, skyLine, skyPanel, tonight } from './sky';
import { isOpen } from '../opens';
import { Mouth, mouthOf, talks } from '../talk';
import { newStickers, slapOn } from './stickers';
import { p2p } from '../game/p2p';
import { hangUp, onlineScreen, rematch, rematchDirect } from './online';
import { repPanel } from './rank';
import { gradePanel, stampOf } from './gradeui';
import { type RingNight, chore, ringResult, ringerScreen, wants } from './ringer';

export const canvas = document.getElementById('game') as HTMLCanvasElement;
export const DIFFS = LEVELS;

export interface Spec {
  kind: 'quick' | 'circuit' | 'online' | 'league' | 'clutch' | 'cup' | 'run' | 'party' | 'ring';
  teams: [TeamDef, TeamDef];
  arena: Arena;
  diff: number;
  /** What the computer plays at when that isn't quite one of the four levels. */
  hard?: number;
  qLen: number;
  street: boolean;
  /** 3 ON 3: three runners a side and gold balls (street rules). */
  three?: boolean;
  /** SHOOTOUT: no game, penalty shots in turn. */
  shootout?: boolean;
  stage?: number;
  /** A turf war: they've come for a block that's yours. */
  raid?: boolean;
  /** Set by RESTART in the pause menu: the quit goes straight back into a fresh game. */
  restart?: boolean;
  /** Side bet (online: each side's stake) and what a win pays on top of it. */
  bet?: number;
  odds?: number;
  online?: { role: 'host' | 'guest'; link: NetLink; seed: number; opp: Peer; p2p?: boolean; wear?: Wear };
  /** Playing a friend's "beat my score" link. */
  challenge?: Challenge;
  /** A game against the computer while quick match keeps looking for a real opponent. */
  warm?: boolean;
  /** A Clutch Moment instead of a game. */
  moment?: Moment;
  /** WINNER STAYS: who this is, in the run. */
  foe?: Foe;
  /** BLOCK PARTY: what's on tonight. */
  night?: Night;
  /** The weather's one they asked for, not the forecast. */
  skyAsked?: boolean;
  /** A league game that's a playoff. */
  po?: 'semi' | 'final';
  /** THE RINGER: a night for somebody else's crew. */
  ring?: RingNight;
  /** Somebody else's captain is in your six for this one, and which of yours sat out for him. */
  guest?: { slot: number; from: string };
}

const fmtM = (m: number) => (m > 0 ? `+${m}` : String(m));

/** Someone sent a "beat my score" link: show what they did and offer the same game. */
export function challengeModal(c: Challenge) {
  const opp = TEAMS.find((t) => t.id === c.o);
  const floor = ARENAS.find((a) => a.id === c.a);
  const arena = floor && (c.w ? under(floor, c.w) : floor);
  if (!opp || !arena) {
    toast("THAT CHALLENGE DIDN’T COME THROUGH");
    return;
  }
  const beaten = save.chBeat?.includes(c.id);
  const res = c.m > 0 ? `beat ${opp.name} ${c.g}–${c.ga}` : c.m < 0 ? `lost to ${opp.name} ${c.g}–${c.ga}` : `drew ${opp.name} ${c.g}–${c.ga}`;
  const rules = c.r === 2 ? '3 ON 3' : c.r === 1 ? 'STREET RULES' : 'LEAGUE RULES';
  const close = modal(
    `${c.n} CHALLENGES YOU`,
    [
      h('p', { class: 'chline' }, `${c.n} ${res}.`),
      h('p', { class: 'chwhere' }, `${arena.name}${skyLine(arena) ? ` · ${skyName(arena)}` : ''} · ${DIFFS[c.d]} · ${Math.round(c.q / 60)} MIN QUARTERS · ${rules}`),
      h('div', { class: 'chbar' }, h('span', null, 'BEAT'), h('b', null, fmtM(c.m)), h('span', null, beaten ? 'ALREADY BEATEN' : `WIN BY MORE · +$${chPrize(c)}`)),
      h('p', { class: 'chwhere' }, 'Your crew, their game. Win by more than they did.'),
    ],
    [
      ['NOT NOW', () => close(), 'ghost'],
      [
        'PLAY IT',
        () => {
          close();
          play({ kind: 'quick', teams: [save.crew, opp], arena, diff: c.d, qLen: c.q, street: c.r > 0, three: c.r === 2, challenge: c });
        },
        'pri',
      ],
    ],
  );
}

/** A link that hands this exact game to a friend, with the margin to beat. */
function challengeFor(r: MatchResult, spec: Spec): string | null {
  if (spec.online || spec.shootout || spec.kind === 'cup' || !TEAMS.some((t) => t.id === spec.teams[1].id)) return null;
  return challengeLink({
    id: newChallengeId(),
    n: (save.name || save.crew.name).slice(0, 16),
    o: spec.teams[1].id,
    a: spec.arena.id,
    d: spec.diff,
    q: spec.qLen,
    r: spec.three ? 2 : spec.street ? 1 : 0,
    m: r.score[0] - r.score[1],
    g: r.score[0],
    ga: r.score[1],
    w: spec.arena.wx,
  });
}

let cur: Match | null = null;
let town: City | null = null;
let isDemo = false;
let warmSpec: Spec | null = null;
let warmChip: HTMLElement | null = null;

export function stopMatch() {
  if (cur) cur.destroy();
  cur = null;
  town?.destroy();
  town = null;
  isDemo = false;
  heroKey = '';
  warmSpec = null;
  warmChip?.remove();
  warmChip = null;
}

/** They're in the middle of one, stopped for a moment or not. (Looking at how one went, or at somebody else in net, isn't.) */
export const inGame = () => !!cur && !isDemo && !cur.done && !cur.o.hero && !cur.front?.face;
/** Is this still the one that's on? */
export const onNow = (m: Match) => cur === m;

/** Is there a game going on? Stop it for a moment, the way its own button does (`look`: only say). */
export function pauseGame(look = false): boolean {
  const m = cur;
  if (!m || isDemo || m.done || m.paused || !m.o.onPause) return false;
  if (!look) m.ctl.onPause();
  return true;
}

/** Quick match found somebody: drop the warm-up game where it stands (it doesn't count) and go. */
export function endWarmUp() {
  if (!warmSpec) return false;
  stopMatch();
  startDemo();
  return true;
}

/** How the game feels in your hands, and what's yours in it: the same for every kind of game. */
const mine = () => {
  const st = save.settings;
  return {
    zoom: st.zoom,
    lefty: st.lefty,
    pad: st.pad,
    autoSprint: st.autoSprint,
    vibrate: st.vibrate,
    gameMusic: st.gameMusic,
    broadcast: st.broadcast,
    celly: save.celly,
    trail: save.trail,
    head: save.head,
    ball: save.ball,
    blast: save.blast,
  };
};

/** What's in the locker is yours: a crew of anybody else's plays in what they came in. */
export const gearFor = (t: TeamDef) => (t.id === save.crew.id ? { celly: save.celly, trail: save.trail, head: save.head, ball: save.ball, blast: save.blast } : { celly: undefined, trail: undefined, head: undefined, ball: undefined, blast: undefined });

/** What's been gone over already, this time in. */
const shown: string[] = [];
/** The first minute: six drills on a live floor, then `then`. `only` some of them, if what they're here for doesn't want the rest (those
 *  come later). `to` is what they're here for. */
export function beginSchool(then: () => void, only?: string[], to = '') {
  stopMatch();
  audio.music('');
  const st = save.settings;
  const c = new School(touch(), (t) => (only ? only.includes(t) : !shown.includes(t)));
  const cfg = cfgForDifficulty(0, 60, true);
  cfg.autoSwitch = false;
  let out = false;
  const leave = () => {
    if (out) return;
    out = true;
    if (only) shown.push(...only);
    else {
      save.seenIntro = true;
      persist();
    }
    stopMatch();
    then();
  };
  const pause = () => {
    if (out || root.querySelector('.over')) return;
    m.setPaused(true);
    modal('PAUSED', [h('p', null, `${only ? 'Two' : 'A few'} quick drills, then ${only ? 'you’re on' : 'a real game'}.`)], [['SKIP IT', leave, 'ghost'], ['KEEP GOING', () => m.setPaused(false), 'pri']]);
  };
  const m = new Match({ canvas, teams: [save.crew, TEAMS[0]], arena: ARENAS[0], cfg, mode: 'local', audio, replays: false, fights: false, ...mine(), school: c, onPause: pause, onEnd: leave });
  cur = m;
  isDemo = false;
  mount(h('div', { class: 'scr schoolui' + (st.lefty ? ' lefty' : '') }, btn('SKIP', leave, 'ghost sm', to && `to ${to}`)));
  if (import.meta.env.DEV) (window as any).__m = m;
  m.start();
}

/** A page of the Playbook: an empty floor with whatever `c` puts on it. */
export function lessonStage(c: Coach, teams: [TeamDef, TeamDef], arena: Arena, onPause: () => void, onFrame: (dt: number) => void): Match {
  stopMatch();
  const cfg = cfgForDifficulty(0, 60, true);
  cfg.autoSwitch = false;
  const m = new Match({ canvas, teams, arena, cfg, mode: 'local', audio, replays: false, fights: false, ...mine(), school: c, onPause, onFrame });
  cur = m;
  isDemo = false;
  audio.music('menu');
  if (import.meta.env.DEV) (window as any).__m = m;
  m.start();
  return m;
}

/** RAPID FIRE: a floor with the first chance already laid out on it. */
export function rapidStage(rapid: NonNullable<MatchOpts['rapid']>, foe: TeamDef, arena: Arena, onPause: () => void, onEnd: (r: MatchResult) => void, crew: TeamDef = save.crew): Match {
  stopMatch();
  mount(null);
  const m = new Match({
    canvas,
    teams: [crew, foe],
    arena,
    cfg: cfgForDifficulty(1, 60, true),
    mode: 'local',
    audio,
    replays: false,
    fights: false,
    ...mine(),
    ...gearFor(crew),
    rapid,
    onPause,
    onEnd,
  });
  cur = m;
  isDemo = false;
  if (import.meta.env.DEV) (window as any).__m = m;
  m.start();
  return m;
}

/** BARRAGE on the main canvas: you in net, and all of them having a go. */
export function barrageStage(barrage: NonNullable<MatchOpts['barrage']>, foe: TeamDef, arena: Arena, onPause: () => void, onEnd: (r: MatchResult) => void, crew: TeamDef = save.crew): Match {
  stopMatch();
  mount(null);
  const cfg = cfgForDifficulty(1, 60, true);
  cfg.house = { keeper: barrage.six ? 0.86 : 0.9 };
  const m = new Match({
    canvas,
    teams: [crew, foe],
    arena,
    cfg,
    mode: 'local',
    audio,
    replays: false,
    fights: false,
    ...mine(),
    ...gearFor(crew),
    barrage,
    onPause,
    onEnd,
  });
  cur = m;
  isDemo = false;
  if (import.meta.env.DEV) (window as any).__m = m;
  m.start();
  return m;
}

/** CPU v CPU behind the menus. */
export function startDemo() {
  if (cur && isDemo) return;
  stopMatch();
  const a = Math.floor(Math.random() * TEAMS.length);
  let b = Math.floor(Math.random() * TEAMS.length);
  if (b === a) b = (a + 1) % TEAMS.length;
  const cfg = defaultCfg();
  cfg.human = [false, false];
  cfg.lvl = [2, 2];
  cfg.qLen = 600;
  cur = new Match({ canvas, teams: [TEAMS[a], TEAMS[b]], arena: anyFloor(), cfg, mode: 'demo', audio, replays: false, broadcast: save.settings.broadcast });
  isDemo = true;
  cur.start();
  audio.music('menu');
}

/** The city on the glass, looking like this. Null if it isn't here yet or this device can't draw it. */
export function cityStage(look: BlockLook[]): City | null {
  const pack = cityNow();
  const g = pack && sharedGL(canvas);
  if (!g || g.lost) return null;
  if (town) {
    look.forEach((q, i) => JSON.stringify(q) !== JSON.stringify(town!.look[i]) && town!.set(i, q));
    town.mark = town.beam = town.alarm = -1;
    town.onFrame = null;
    return town;
  }
  stopMatch();
  g.q = gfxQ();
  town = new City(g, pack, look, canvas, gfxScale());
  town.onLost = plainGfx;
  town.start();
  audio.music('menu');
  return town;
}

let heroKey = '';
/** Whoever has the league belt has it on when he's stood there: your captain, or one of theirs. */
function strapped(a: TeamDef, b?: TeamDef): { lvl: number; on: number } | undefined {
  const L = save.league;
  if (!L?.belt) return;
  const { id, div } = beltOf(L);
  return a.id === id ? { lvl: div, on: capOf(a) } : b?.id === id ? { lvl: div, on: 6 + capOf(b) } : undefined;
}
/** One of a crew, close up on a floor: what the home screen and the results stand on. */
function heroOn(t: TeamDef, idx: number, mood: 'home' | 'win' | 'loss', arena: Arena, key = '', night?: Night, x: { bag?: number; left?: number; solo?: boolean; duo?: number; still?: boolean; far?: number; cups?: CupSet; belt?: { lvl: number; on: number }; rule?: Rule; back?: boolean; beside?: [number, number] } = {}, foe?: TeamDef, set?: Moment) {
  stopMatch();
  const cfg = defaultCfg();
  if (night) cfg.house = { ...night.big.house, ...night.small.house };
  cfg.human = [false, false];
  if (set?.three) cfg.three = true;
  const { belt, rule, ...hero } = x;
  // (he's the one on the other end of it: whatever it does to them, it's done to him)
  if (rule) cfg.house = { ...rule.house, ...(rule.house.size ? { size: [rule.house.size[1], rule.house.size[0]] } : {}) };
  cur = new Match({ canvas, belt, stage: set?.stage, teams: [t, foe ?? TEAMS[Math.floor(Math.random() * TEAMS.length)]], arena, cfg, mode: 'demo', audio, replays: false, broadcast: save.settings.broadcast, celly: save.celly, head: save.head, trail: save.trail, ball: save.ball, blast: save.blast, hero: { id: idx, mood, left: night ? (innerWidth / innerHeight > 2 ? -0.1 : -0.04) : undefined, ...hero }, party: night && [night.big, night.small], rules: rule && [rule] });
  heroKey = key;
  isDemo = true;
  cur.start();
  audio.music('menu');
  if (import.meta.env.DEV) (window as any).__m = cur;
}

/** Your man. */
export const bestMan = myMan;
const anyFloor = () => tonight(ARENAS[Math.floor(Math.random() * ARENAS.length)]);
/** Somebody from your crew on his own out there, to dress up or cheer on (a copy: nothing sticks until it's saved), with
 *  a gear bag in front of him if there's one to open. The match is handed back so the screen can run it. */
export function soloStage(o: { id?: number; bag?: number; left: number; far?: number; beside?: [number, number]; arena?: Arena }): Match {
  heroOn({ ...save.crew }, o.id ?? bestMan(), 'home', o.arena ?? anyFloor(), '', undefined, { bag: o.bag, left: o.left, far: o.far, beside: o.beside, solo: true });
  return cur!;
}

/** You in somebody else's colours, on their floor. The match is handed back so the screen can swap one lot for another. */
export function ringStage(t: TeamDef, slot: number, arena: Arena, left: number): Match {
  heroOn({ ...t }, slot, 'home', arena, '', undefined, { left, solo: true });
  return cur!;
}

/** Your best player, on a floor somewhere in the city: right of the menu, or (`left`) wherever a page wants him first. Ask again
 *  and he walks over. */
export function heroStage(arena?: Arena, left = 0.02) {
  const c = save.crew;
  const best = bestMan();
  const belt = strapped(c);
  const key = JSON.stringify([c.c1, c.c2, c.abbr, c.cut, c.lid, c.mask, c.roster[best], save.head, save.celly, belt]);
  if (!(cur && isDemo && heroKey === key)) heroOn(c, best, 'home', arena || anyFloor(), key, undefined, { belt, left });
  else cur.o.hero!.to = left;
  return best;
}
/** Whatever's stood behind the page. */
export const stageNow = () => cur!;
/** Your best man out on tonight's floor, with tonight's rules done to him. */
export function partyStage(n: Night, mood: 'home' | 'win' | 'loss' = 'home') {
  const c = save.crew;
  const best = bestMan();
  const key = JSON.stringify(['party', n.day, n.big.id, mood, c.c1, c.c2, c.cut, c.mask, c.roster[best]]);
  if (!(cur && isDemo && heroKey === key)) heroOn(c, best, mood, partyFloor(ARENAS[n.arena], n), key, n);
}
/** Tapped him: he does his thing. */
export const heroShow = () => cur?.show();
/** Whoever's stood there now, thumped or lit up, to show what a setting does. */
export const heroJolt = (shake: number, flash: number) => {
  if (!cur || !isDemo) return;
  cur.fx.kick(shake);
  cur.fx.flashColor = '#fff';
  cur.fx.flash = Math.max(cur.fx.flash, flash);
};
let heroHr: number | undefined;
/** Anybody from any crew, on any floor: who you're about to meet, or how a run ended (and under whose rule). The same man on
 *  the same floor at another time of night, and the light goes round to it over `T` seconds; somewhere else across the screen, and
 *  he moves over. (`k` tells apart two that are otherwise the same.) */
export function standOn(t: TeamDef, idx: number, mood: 'home' | 'win' | 'loss', arena: Arena, left: number, x: { rule?: Rule; T?: number; back?: boolean; k?: string } = {}) {
  const belt = strapped(t);
  const key = JSON.stringify(['stand', t.id, idx, mood, arena.id, arena.wx, arena.hr === undefined, belt, x.rule?.id, x.back, x.k]);
  if (!(cur && isDemo && heroKey === key)) heroOn(t, idx, mood, arena, key, undefined, { left, belt, rule: x.rule, back: x.back });
  else {
    cur.o.hero!.to = left;
    if (arena.hr !== undefined && arena.hr !== heroHr) cur.r.gl?.later(arena.hr, x.T);
  }
  heroHr = arena.hr;
}

/** A clutch moment, held still the second before it starts. */
export function momentStage(m: Moment, left: number) {
  const key = 'moment ' + m.id;
  if (cur && isDemo && heroKey === key) return;
  heroOn({ ...save.crew }, 0, 'home', ARENAS.find((a) => a.id === m.arena) || ARENAS[0], key, undefined, { still: true, left }, TEAMS.find((t) => t.id === m.opp), m);
}

/** The best runner of any crew. */
export const topMan = capOf;
/** Two crews squared up on a floor, best man to best man. The match is handed back so the screen can change who's in it. */
export function duoStage(a: TeamDef, b: TeamDef, arena: Arena, x: { left?: number; far?: number } = {}): Match {
  heroOn({ ...a }, topMan(a), 'home', arena, '', undefined, { duo: topMan(b), belt: strapped(a, b), ...x }, { ...b });
  return cur!;
}

/** The Street Cup: all four stood out on the floor, the one you're playing for next to your man, or a crew lifting it (or a
 *  league belt). The match is handed back so the screen can run it. */
export function cupStage(mode: CupMode, o: { lvl: number; holders: string[]; left: number; team?: TeamDef; idx?: number; foe?: TeamDef; arena?: Arena; up?: boolean; belt?: boolean }): Match {
  const t = o.team ?? save.crew;
  const key = JSON.stringify(['cup', mode, mode === 'shelf' ? 0 : [o.lvl, o.idx, o.foe?.id, o.arena?.id, o.arena?.wx, o.belt], t.id, t.c1, t.c2, t.abbr, o.holders]);
  if (!(cur && isDemo && heroKey === key)) heroOn({ ...t }, o.idx ?? bestMan(), 'home', o.arena ?? anyFloor(), key, undefined, { left: o.left, cups: { mode, lvl: o.lvl, holders: o.holders, up: o.up, belt: o.belt } }, o.foe);
  return cur!;
}

/** (Read in two seconds and a bit, on one line of the smallest phone: 80 letters at the most.) */
const TIPS = [
  'Let go of SHOOT in the green for a laser.',
  'Hold SHOOT while a pass is in the air to quick-stick it.',
  'One loose in front of their net? Run at it and hit SHOOT. Straight back in.',
  'Dodge the moment they swing and they eat turf.',
  'Hold SHOOT and slide over to a green corner. That’s the one he can’t reach.',
  'A goalie caught moving is a goalie you can beat. Swing it cross-floor.',
  'Takeaways, big hits and goals fill your GRIT. Full? Light it and go off.',
  '30 seconds to shoot. 8 seconds to get it past center.',
  'Nobody runs through the crease. Hit SHOOT at a full run and he dives over it.',
  'Hitting a guy who never had the ball buys you 30 seconds in the box.',
  'Street rules: no whistles for hits. Keep your head up.',
  'A ★ means a signature trait. Teach your guys one in MY CREW.',
  'Down late? Pause and set PRESS and CRASH NET. Up late? PACK IT IN.',
  'Take a crew’s block on THE CIRCUIT and one of theirs comes over to you.',
  'Running away from the net? Flick SHOOT and it goes behind the back.',
  'Hack a man in alone from behind and he gets a penalty shot.',
  'In his lane while he winds up? HIT lays you out in front of it.',
];

/** Each crew's signature players, for the VS card. */
function traitLine(t: TeamDef) {
  const ps = t.roster.filter((p) => p.trait);
  if (!ps.length) return null;
  return h('div', { class: 'trs' }, ps.map((p) => h('span', { style: `--tc:${TRAITS[p.trait!].color}` }, h('b', null, '★ ' + TRAITS[p.trait!].name), ' ' + shortName(p.name).toUpperCase())));
}

/** Who the head-to-head book files this game under. */
function rivalKey(spec: Spec) {
  return spec.online ? { key: 'p:' + spec.online.opp.id, name: spec.online.opp.name } : { key: spec.teams[1].id, name: spec.teams[1].name };
}

function seriesLine(spec: Spec): string {
  const r = save.rivals[rivalKey(spec).key];
  if (!r || r.w + r.l === 0) return 'FIRST MEETING';
  return r.w > r.l ? `YOU LEAD THE SERIES ${r.w}–${r.l}` : r.w < r.l ? `THEY LEAD THE SERIES ${r.l}–${r.w} · PAYBACK +$${paybackFor(rivalKey(spec).key)}` : `SERIES TIED ${r.w}–${r.l}`;
}

/** A league game with the belt in it somewhere: who has it, or that it's what they're playing for. */
function leagueStake(spec: Spec) {
  const L = save.league;
  if (!L) return null;
  const { id } = beltOf(L);
  const t = spec.po === 'final' ? (id === 'mine' ? 'YOUR BELT IS ON THE LINE' : 'WINNER TAKES THE BELT') : id === spec.teams[1].id ? 'THEY HAVE THE BELT' : id === 'mine' ? 'YOU HAVE THE BELT' : spec.po ? 'WIN OR GO HOME' : '';
  return t ? h('span', { class: 'strap' }, ico('belt'), t) : null;
}

/** Could this one be played as just the one man? (Not a man who stands in goal, nor anything that isn't a game.) */
export const oneOk = (spec: Spec) => isOpen(save.modes, 'ring') && ['quick', 'circuit', 'league', 'cup'].includes(spec.kind) && !spec.shootout && capOf(spec.teams[0]) < 5;
/** THE CREW, or JUST YOU: a switch for the versus card. */
function asWho(t: TeamDef, hold: () => void) {
  const el = seg([['THE CREW', false], [`JUST ${shortName(t.roster[capOf(t)].name).toUpperCase()}`, true]] as [string, boolean][], !!save.one, (v) => {
    save.one = v;
    persist();
    hold();
  });
  const w = h('div', { class: 'vwho' }, h('small', null, 'PLAY AS'), el);
  w.addEventListener('pointerdown', (e) => (e.stopPropagation(), hold()));
  return w;
}

/** Is it the kind of game that can cost their goalie his mask? */
const staked = (spec: Spec) => !(spec.online || spec.moment || spec.shootout || spec.night || spec.foe || spec.warm);

/** Your crew, with whoever owes you one in it if they've been called in. (Once: a rematch is back to your own six.) */
function callUps(spec: Spec) {
  if (spec.guest) {
    spec.teams = [save.crew, spec.teams[1]];
    spec.guest = undefined;
  }
  if (!save.guest || spec.teams[0].id !== save.crew.id || spec.teams[1].id === save.guest || !['quick', 'circuit', 'league', 'cup'].includes(spec.kind)) return;
  const { t, slot } = sixTonight();
  if (slot < 0) return;
  spec.guest = { slot, from: save.guest };
  spec.teams = [t, spec.teams[1]];
}

/** The versus card, then the game. A rematch has seen the card: it only gets a beat of it. */
export function play(spec: Spec, again = false) {
  stopMatch();
  audio.music('');
  callUps(spec);
  if (spec.bet && spec.bet > save.cash) spec.bet = 0;
  const [a, b] = spec.teams;
  const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');
  // each crew's top player, rendered in kit, squares up behind their name
  const side = (t: TeamDef, k: string) => {
    const cv = h('canvas', { class: 'hero' });
    requestAnimationFrame(() => portrait(cv, t, k === 'a' && spec.ring ? spec.ring.slot : capOf(t), false, false, k === 'a' ? -0.5 : 0.8, 'fight'));
    return h(
      'div',
      { class: `side ${k}`, style: `background:${t.c1};color:${tc(t.c1)};--c1:${t.c1};--c2:${t.c2}` },
      h('div', { class: 'mark' }, t.abbr),
      cv,
      // the one with the mouth on him gets the first word in
      k === 'b' && spec.kind !== 'online' && !again ? bubble(helloFrom(t, a), 'vsay') : null,
      h('div', { class: 'who' }, h('div', { class: 'o' }, h('b', null, String(teamOverall(t))), h('small', null, 'OVR')), h('div', null, h('div', { class: 'hood' }, t.hood), h('h2', null, t.name), traitLine(t))),
    );
  };
  const el = scr(
    'versus',
    side(a, 'a'),
    side(b, 'b'),
    h('div', { class: 'mid' }, 'VS'),
    h(
      'div',
      { class: 'where' },
      h('b', null, spec.arena.name),
      skyBadge(spec.arena, { pay: !spec.skyAsked && !spec.challenge }),
      spec.kind === 'cup' && save.cup
        ? `  ·  ${CUP_LEVELS[save.cup.lvl].name} ${ROUND_NAMES[save.cup.round]}  ·  TIED AT THE HORN GOES TO A SHOOTOUT`
        : spec.po && save.league
          ? `  ·  ${DIVS[save.league.div]} ${spec.po === 'final' ? 'FINAL' : 'SEMIFINAL'}  ·  TIED AT THE HORN, NEXT GOAL WINS`
          : `  ·  ${spec.kind === 'online' ? 'ONLINE' : spec.ring ? `THE RINGER · ${DIFFS[spec.diff]}` : spec.raid ? `TURF WAR · ${DIFFS[spec.diff]}` : spec.warm ? 'WARM-UP · STILL LOOKING ONLINE' : DIFFS[spec.diff]}  ·  ${spec.shootout ? 'SHOOTOUT · FIVE EACH, THEN SUDDEN DEATH' : spec.three ? '3 ON 3 · GOLD BALLS COUNT TWO' : spec.street ? 'STREET RULES' : 'LEAGUE RULES'}`,
    ),
    h('div', { class: 'vtip' }, h('b', null, 'TIP'), h('span', null, TIPS[Math.floor(Math.random() * TIPS.length)]), spec.kind !== 'online' ? h('i', { class: 'tapgo' }, TAP() + ' TO PLAY ▶') : null),
    h(
      'div',
      { class: 'stakes' },
      spec.kind === 'circuit'
        ? h('div', { class: 'cjobs vjobs' }, starText(spec.stage ?? 0).map((x, k) => h('div', { class: blockStars(spec.stage ?? 0) & (1 << k) ? 'on' : '' }, h('i', null, '★'), x)))
        : spec.ring
          ? h('div', { class: 'cjobs vjobs' }, wants(spec.ring).map((x) => h('div', null, h('i', null, '★'), x)))
          : h('span', null, seriesLine(spec)),
      staked(spec) ? maskTag(spec.teams[1], spec.diff) : null,
      spec.guest ? h('span', { class: 'lent' }, `${shortName(spec.teams[0].roster[spec.guest.slot].name).toUpperCase()} IS IN YOUR SIX`) : null,
      spec.kind === 'league' && save.league && !spec.po ? h('span', null, `${DIVS[save.league.div]} · ROUND ${save.league.played + 1}`) : null,
      spec.kind === 'league' ? leagueStake(spec) : null,
      spec.bet ? h('span', { class: 'bet' }, spec.kind === 'online' ? `$${spec.bet} EACH · WINNER TAKES $${spec.bet * 2}` : `$${spec.bet} ON IT · A WIN PAYS +$${Math.round(spec.bet * (spec.odds ?? 1))}`) : null,
    ),
  );
  mount(el);
  audio.play('bighit', { vol: 0.7 });
  setTimeout(() => audio.play('boards', { vol: 0.5 }), 300);
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    if (spec.kind === 'online') begin(spec);
    else sting(() => el.isConnected && begin(spec), a.c1, b.c1);
  };
  const t0 = performance.now();
  if (spec.kind !== 'online') el.addEventListener('pointerdown', () => performance.now() - t0 > (again ? 250 : 700) && go());
  // (from Play Now they've been stood looking at the pair of them already)
  let timer = setTimeout(go, spec.kind === 'online' ? 2800 : again ? 1300 : spec.kind === 'quick' ? 2200 : 3200);
  if (oneOk(spec)) {
    el.classList.add('who');
    el.append(
      asWho(a, () => {
        // (hands off while they're making their minds up)
        clearTimeout(timer);
        timer = setTimeout(go, 3000);
      }),
    );
  }
}

export function begin(spec: Spec) {
  // (whoever was stood on the floor while they made up their minds: straight from his card, nobody else has sent him off)
  stopMatch();
  mount(null);
  const st = save.settings;
  if (spec.bet) spec.bet = placeBet(spec.bet);
  let cfg;
  if (spec.kind === 'online') {
    cfg = defaultCfg();
    cfg.human = [true, true];
    cfg.lvl = [2, 2];
    cfg.heart = true;
    cfg.qLen = spec.qLen;
    cfg.street = !!spec.street;
  } else if (spec.foe) cfg = cfgForRun(save.run!.cur!, spec.foe);
  else if (spec.night) cfg = cfgForParty(spec.night, spec.diff);
  // (a quick game gets harder as you get better at it, unless there's money on it or somebody's score to beat)
  else cfg = cfgForDifficulty(spec.hard ?? (spec.kind === 'quick' && !spec.bet && !spec.challenge && !spec.moment ? levelFor(save.form, spec.diff) : spec.diff), spec.qLen, spec.street || !!spec.three);
  // no soft touch when there's money down, on Legend (the last blocks aside), or in a run everybody plays the same
  if (!spec.online && !spec.foe && !spec.moment && !spec.bet && !spec.challenge && !spec.ring && (spec.diff < 3 || spec.hard !== undefined)) ease(cfg, save.skid || 0);
  // (a clutch moment's meant to be as hard as it is)
  if (spec.moment) cfg.heart = false;
  if (spec.three && !spec.night) cfg.three = true;
  if (spec.shootout) cfg.shootout = true;
  if (spec.kind === 'cup') cfg.soTie = true;
  if (spec.ring) {
    cfg.one = spec.ring.slot;
    if (spec.ring.c.ask === 'shut') cfg.shadow = 6 + mouthOf(spec.ring.foe);
  } else if (save.one && oneOk(spec)) cfg.one = capOf(spec.teams[0]);
  if (spec.arena.wx) cfg.wx = SKIES[spec.arena.wx].wx;
  const jd = spec.moment ? judge(spec.moment) : null;
  const m = new Match({
    canvas,
    teams: spec.teams,
    arena: spec.night ? partyFloor(spec.arena, spec.night) : spec.arena,
    cfg,
    mode: spec.online ? spec.online.role : 'local',
    net: spec.online?.link,
    seed: spec.online?.seed,
    audio,
    hints: st.hints && save.stats.games < 3 && !spec.moment,
    tips: st.hints && save.stats.games < 6,
    oneTips: cfg.one !== undefined && st.hints && (save.ones || 0) < 3,
    replays: st.replays && !spec.moment,
    stage: spec.moment?.stage,
    run: spec.foe ? runCard(spec.foe) : undefined,
    party: spec.night ? [spec.night.big, spec.night.small] : undefined,
    rules: spec.foe?.house ? [ruleById(spec.foe.house)!] : undefined,
    until: spec.foe ? spec.foe.late + 1 / ROUND : undefined,
    // bets from the stands, once somebody knows their way round
    dares: spec.online || spec.moment || spec.shootout || save.stats.games < 1 ? undefined : new Dares(spec.foe || spec.night || spec.ring ? 2 : 4, spec.foe || spec.night ? 14 : spec.ring ? 34 : 22),
    // what this month's got people carrying about, once there's a pass for it to count on
    loot: spec.online || spec.moment || spec.shootout || !isOpen(save.modes, 'pass') ? undefined : { tell: !passState().n },
    mouth: spec.online || spec.moment || !talks(spec.teams[1].id) || !st.chirp ? undefined : { m: new Mouth(spec.teams[1].id, save.stats.games, Math.random, spec.foe || spec.night ? 3 : 6), who: mouthOf(spec.teams[1]) },
    you: spec.shootout ? undefined : { i: spec.ring ? spec.ring.slot : myMan(), g: careerOf(save.crew.roster[myMan()]).g },
    mask: staked(spec) ? maskStake(spec.teams[1], spec.diff) : undefined,
    job: spec.ring ? chore(spec.ring) : spec.kind === 'circuit' ? blockJob(spec.stage ?? 0) : undefined,
    want: spec.ring?.c.want,
    judge: jd ? (s, evs) => jd.see(s, evs) : undefined,
    trophy: spec.kind === 'cup' && save.cup && save.cup.round === 2 ? { name: CUP_LEVELS[save.cup.lvl].name, lvl: save.cup.lvl } : spec.po === 'final' && save.league ? { name: DIVS[save.league.div], lvl: save.league.div, belt: true } : undefined,
    card: spec.ring ? [`FOR ${/^the /i.test(spec.ring.crew.name) ? '' : 'THE '}${spec.ring.crew.name.toUpperCase()}`, wants(spec.ring).slice(0, 2).join('  ·  ')] : spec.po && save.league ? (spec.po === 'final' ? ['THE FINAL', `THE ${DIVS[save.league.div]} BELT IS ON THE LINE`] : ['SEMIFINAL', 'WIN OR GO HOME']) : cfg.one !== undefined && (save.ones || 0) < 3 ? ['JUST YOU', 'EVERYTHING YOU DO COUNTS TOWARD YOUR GRADE'] : undefined,
    goal: spec.moment ? needText(spec.moment) : undefined,
    theirs: spec.online?.wear,
    ...mine(),
    fights: st.fights && !spec.night && !spec.foe?.house,
    onPause: () => pauseMenu(m, spec),
    onEnd: (r) => postGame(r, spec),
  });
  cur = m;
  isDemo = false;
  if (spec.warm) {
    // still looking online: say so in a corner, with how long it's been
    warmSpec = spec;
    const chip = h('div', { class: 'warmchip' }, 'LOOKING ONLINE…');
    document.body.appendChild(chip);
    warmChip = chip;
    const tick = () => {
      if (warmChip !== chip) return;
      chip.textContent = p2p.phase === 'searching' ? `LOOKING ONLINE · ${Math.floor(p2p.since)}s` : 'NOT LOOKING';
      setTimeout(tick, 1000);
    };
    tick();
  }
  if (import.meta.env.DEV) (window as any).__m = m;
  m.start();
}

/** What a block's third star is, for the glass. */
function blockJob(i: number): Chore {
  const j = JOBS[i];
  return {
    ...j,
    had: !!(blockStars(i) & 4),
    n: (s, x) => j.n({ score: [s.score[0], s.score[1]], won: false, hits: s.ts[0].hits, ta: s.ts[0].ta, top: Math.max(0, ...s.stats.slice(0, 6).map((p) => p.g)), x }),
  };
}

// a phone call or a swipe away mid-play: stop the clock and hold the pause menu for when they're back
document.addEventListener('visibilitychange', () => document.hidden && pauseGame());
// and the same when something's come down over the top of it, or they're typing in another window. (A game with somebody else in it goes on
// underneath: a card in the way of it would only make that worse)
const covered = () => void (cur?.o.net || pauseGame());
window.addEventListener('blur', covered);
onCovered(covered);

const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');

/** A stat row with a tug-of-war bar in the two kit colours; the bigger number lights up. */
function tugRow(a: TeamDef, b: TeamDef) {
  return (l: string, x: number, y: number, lowWins = false) => {
    const t = x + y;
    const pa = t > 0 ? (x / t) * 100 : 50;
    const lead = x === y ? -1 : (x > y) !== lowWins ? 0 : 1;
    return h(
      'tr',
      null,
      h('td', { class: lead === 0 ? 'lead' : '' }, String(x)),
      h('td', null, l, h('div', { class: 'tug' }, h('i', { style: `width:${pa}%;background:${a.c1}` }), h('i', { style: `width:${100 - pa}%;background:${b.c1}` }))),
      h('td', { class: lead === 1 ? 'lead' : '' }, String(y)),
    );
  };
}

/** The floor with the party on it: the boards have been painted for tonight. */
export const partyFloor = (a: Arena, n: Night): Arena => ({ ...a, party: true, logo: 'BLOCK PARTY', tags: ['BLOCK PARTY', n.big.name, 'ONE NIGHT ONLY', n.small.name] });

/** The HUD badges and the opening card for a WINNER STAYS game. */
function runCard(f: Foe) {
  const row = (o: Record<string, number>, ids: string[]) =>
    [...new Set(ids)].filter((id) => o[id]).map((id) => {
      const p = perkById(id)!;
      return { id, name: p.name, n: o[id], rar: p.rar, at: -9 };
    });
  const cur = save.run!.cur!;
  return {
    mine: row(cur.perks, cur.order),
    theirs: row(f.perks, Object.keys(f.perks)),
    title: f.last ? 'THE LAST KING' : f.second ? 'THE KING’S BROTHER' : f.king ? (f.hour ? `KING OF ${HOURS[f.hour].at}` : 'THE KING') : f.twist ? TWISTS[f.twist].name : `GAME ${f.game}  ·  ${clockOf(minuteOf(f.late)).join(' ')}`,
    sub: `FIRST TO ${['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'][f.first]}  ·  TIED AT THE HORN, NEXT GOAL WINS`,
  };
}

/** Where the game stands, for the pause card. */
function pauseCard(m: Match, spec: Spec) {
  const s = m.s;
  const [a, b] = spec.teams;
  const row = tugRow(a, b);
  const G = m.grade;
  const want = m.o.want ?? -1;
  const cl = Math.max(0, Math.ceil(s.clock));
  const per = s.cfg.first ? (s.q > 4 ? 'NEXT GOAL' : `FIRST TO ${s.cfg.first}`) : s.q > 4 ? 'OT' : `Q${s.q}`;
  return h(
    'div',
    { class: 'pcard' },
    h(
      'div',
      { class: 'pscore' },
      h('span', { class: 't', style: `background:${a.c1};color:${tc(a.c1)}` }, a.abbr),
      h('b', null, `${s.score[0]}`),
      h('em', null, `${per} · ${Math.floor(cl / 60)}:${String(cl % 60).padStart(2, '0')}`),
      h('b', null, `${s.score[1]}`),
      h('span', { class: 't', style: `background:${b.c1};color:${tc(b.c1)}` }, b.abbr),
    ),
    h('table', { class: 'stats mini' }, h('tbody', null, row('SHOTS', s.ts[0].shots, s.ts[1].shots), row('HITS', s.ts[0].hits, s.ts[1].hits), row('LOOSE BALLS', s.ts[0].lb, s.ts[1].lb))),
    m.job || G
      ? h(
          'div',
          { class: 'cjobs pjob' },
          G ? h('div', { class: want >= 0 && G.at >= want ? 'on' : '' }, h('i', null, '★'), want < 0 ? 'YOUR GRADE' : `GRADE ${LETTERS[want].replace('-', '–')} OR BETTER`, h('b', null, LETTERS[G.at].replace('-', '–'))) : null,
          m.job ? h('div', { class: m.job.done ? 'on' : '' }, h('i', null, '★'), m.job.text, h('b', null, m.job.at)) : null,
        )
      : null,
  );
}

function pauseMenu(m: Match, spec: Spec) {
  if (root.querySelector('.over')) return;
  const online = spec.kind === 'online';
  m.setPaused(true);
  audio.play('click');
  const resume = () => m.setPaused(false);
  modal(
    online ? 'MENU' : 'PAUSED',
    [pauseCard(m, spec), online ? null : tactics(m), quickSettings(m, online), online ? h('p', null, "The clock doesn’t stop for online games.") : null],
    [
      ['RESUME', resume, 'pri'],
      ...(online || spec.foe
        ? []
        : ([
            [
              'RESTART',
              () => {
                const go = () => {
                  spec.restart = true;
                  m.quit();
                };
                if (!spec.bet) return go();
                modal('RESTART?', [h('p', null, `Your $${spec.bet} side bet is lost if you start over.`)], [
                  ['KEEP PLAYING', resume, 'pri'],
                  ['RESTART', go, 'red'],
                ]);
              },
            ],
          ] as [string, () => void][])),
      [
        'MOVES',
        () =>
          modal('MOVES', [playbookText()], [['GOT IT', resume, 'pri']]),
      ],
      [
        online ? 'FORFEIT' : 'QUIT GAME',
        () =>
          modal(online ? 'FORFEIT?' : 'QUIT?', [h('p', null, online ? 'Walking out counts as a loss.' : spec.foe ? 'Walk off now and the run is over.' : spec.bet ? `This game will not count, and your $${spec.bet} side bet is lost.` : 'This game will not count.')], [
            ['KEEP PLAYING', resume, 'pri'],
            [online ? 'FORFEIT' : 'QUIT', () => m.quit(), 'red'],
          ]),
        'red',
      ],
    ],
  );
}

type Plan = [name: string, v: number, does: string];
const ON_D: Plan[] = [
  ['PACK IT IN', -1, 'Everybody home. Fewer goals, at both ends.'],
  ['NORMAL', 0, 'Everybody takes his man.'],
  ['PRESS', 1, 'Two men on the ball. More takeaways, and more goals at both ends.'],
];
const ON_O: Plan[] = [
  ['SPREAD', -1, 'Room to beat your man. Only one goes for the rebound.'],
  ['NORMAL', 0, 'Two go to the net for the rebound.'],
  ['CRASH NET', 1, 'Three go to the net for every rebound.'],
];

/** Your crew's game plan: how hard to go after the ball, and how hard to go to the net. */
function tactics(m: Match) {
  const tc = m.s.tac[0];
  const th = m.s.tac[1];
  const line = h('p', { class: 'plan' });
  const tell = (who: string, what: string) => line.replaceChildren(h('b', null, who), what);
  const pick = (of: Plan[], k: 'd' | 'o') =>
    seg(of.map(([n, v]) => [n, v] as [string, number]), tc[k], (v) => {
      m.s.tac[0] = { ...m.s.tac[0], [k]: v };
      const p = of.find((q) => q[1] === v)!;
      line.classList.remove('theirs');
      tell(p[0], p[2]);
    });
  // till you touch it: what the other side's up to, and what that leaves you
  const [read, so] = th.d > 0 ? ['pressing', 'Two men on you, so somebody’s open.'] : th.d < 0 ? ['packed in', 'Move it round till there’s a clean look.'] : th.o > 0 ? ['crashing the net', 'Three of them after every rebound.'] : ['', ''];
  if (read) {
    line.classList.add('theirs');
    tell(`${m.o.teams[1].abbr} are ${read}`, so);
  } else line.append('Tap a plan to see what it does. It counts from right now.');
  return h('div', { class: 'set quick tac' }, h('label', null, 'Defense'), pick(ON_D, 'd'), h('label', null, 'Offense'), pick(ON_O, 'o'), line);
}

/** The few switches worth flipping mid-game; they apply at once and are saved. */
function quickSettings(m: Match, online: boolean) {
  const st = save.settings;
  const tog = (label: string, key: 'gameMusic' | 'vibrate' | 'fights', on?: (v: boolean) => void) => {
    const el = seg([['ON', true], ['OFF', false]] as [string, boolean][], st[key] !== false, (v) => {
      st[key] = v;
      (m.o as any)[key] = v;
      on?.(v);
      persist();
      audio.play('click');
    });
    el.classList.add('tog');
    return [h('label', null, label), el];
  };
  return h(
    'div',
    { class: 'set quick' },
    ...tog('Music', 'gameMusic', (v) => audio.music(v ? 'game' : '')),
    ...tog('Vibration', 'vibrate', (v) => (m.ctl.haptic = v)),
    ...(online ? [] : tog('Fights', 'fights')),
  );
}

export function ranked(r: MatchResult, spec: Spec) {
  const list: { p: PlayerDef; t: number; i: number; sc: number; line: string }[] = [];
  r.stats.forEach((s, i) => {
    const t = i < 6 ? 0 : 1;
    const p = spec.teams[t].roster[i % 6];
    const sc = s.g * 3 + s.a * 2 + s.hit * 0.45 + s.ta * 0.7 + s.sv * 0.22 + s.lb * 0.15;
    const bits = [];
    if (s.g) bits.push(`${s.g}G`);
    if (s.a) bits.push(`${s.a}A`);
    if (s.sv) bits.push(`${s.sv} SV`);
    if (s.hit) bits.push(`${s.hit} HIT${s.hit > 1 ? 'S' : ''}`);
    if (s.ta) bits.push(`${s.ta} TA`);
    list.push({ p, t, i: i % 6, sc, line: bits.slice(0, 3).join(' · ') });
  });
  return list.sort((a, b) => b.sc - a.sc);
}

function postGame(r: MatchResult, spec: Spec) {
  stopMatch();
  if (spec.online?.p2p) p2p.endGame();
  else if (spec.kind === 'online') {
    net.send({ t: 'result', won: r.winner === 0 });
    net.leaveGame();
  }
  if (r.quit) {
    const lost = dropEscrow();
    if (lost) toast(`$${lost} BET LOST`);
    spec.bet = 0;
  }
  bank(r.clips, !!spec.foe && spec.foe.game > 1);
  if (spec.foe) return runResult(r, spec.foe);
  if (r.quit && spec.restart) {
    spec.restart = false;
    begin(spec);
    return;
  }
  if (spec.kind === 'party') return r.quit ? partyScreen() : partyResult(r, spec);
  if (spec.kind === 'ring') return r.quit ? ringerScreen() : ringResult(r, spec);
  if (r.quit) {
    startDemo();
    if (spec.warm) onlineScreen();
    else if (spec.moment) clutchScreen();
    else mainMenu();
    return;
  }
  if (spec.moment) return clutchResult(r, spec);
  const won = r.winner === 0;
  const stage = spec.stage ?? 0;
  const first = spec.kind === 'circuit' && won && save.circuit === stage;
  // a friend's challenge: did you beat their margin? pays once per link
  const ch = spec.challenge;
  const mine = r.score[0] - r.score[1];
  const chWon = !!ch && !r.forfeit && (mine > ch.m || (mine === ch.m && r.score[0] > ch.g));
  const pay = settle(r, spec.kind === 'cup' ? 'quick' : (spec.kind as Exclude<Spec['kind'], 'clutch' | 'cup' | 'run' | 'party' | 'ring'>), spec.diff, first, stage, { bet: spec.bet, odds: spec.odds, opp: rivalKey(spec), qLen: spec.shootout ? 30 : spec.qLen, three: spec.three, so: spec.shootout, cup: spec.kind === 'cup', sky: spec.arena.wx, skyAsked: spec.skyAsked || !!spec.challenge, chWon, circuitDone: first && stage + 1 >= TEAMS.length, raid: spec.raid, other: spec.teams[0].id !== save.crew.id, guest: spec.guest?.slot });
  if (spec.guest) guestGone();
  if (first) {
    save.circuit = stage + 1;
    (save.pick ||= []).push(spec.teams[1].id);
    persist();
  }
  let chPay = 0;
  if (ch && chWon && !save.chBeat?.includes(ch.id)) {
    chPay = chPrize(ch);
    save.cash += chPay;
    save.chBeat = [...(save.chBeat || []).slice(-60), ch.id];
    persist();
  }
  gamePlayed();
  const [a, b] = spec.teams;
  // your man of the match (a runner), on the floor it happened on
  const rank = ranked(r, spec);
  const top = rank.find((x) => x.t === 0 && x.i < 5)!;
  // (you, if you were anywhere near it)
  const you = rank.find((x) => x.t === 0 && x.i === myMan());
  const star = r.grade ? rank.find((x) => x.t === 0 && x.i === capOf(a))! : you && you.sc > top.sc * 0.55 ? you : top;
  // (or the whole crew with the cup, or the belt, if that's what it was for)
  const strap = won && !!pay.league?.belt && !!save.league;
  const lift = strap ? save.league!.div : spec.kind === 'cup' && won && save.cup?.champ === 'mine' ? save.cup.lvl : -1;
  const him = () => (lift >= 0 ? void cupStage('lift', { lvl: lift, holders: [], left: 0, team: a, idx: star.i, arena: spec.arena, up: true, belt: strap }) : heroOn(a, star.i, won ? 'win' : 'loss', spec.arena, '', undefined, { belt: strapped(a) }));
  him();
  const row = tugRow(a, b);
  // what the game paid, and the rewarded offer under it: a broken streak back, or the winnings doubled
  const got = pay.total + chPay;
  const cashEl = countUp(save.cash - got, save.cash);
  const earnedB = h('b', null, money(got));
  // the game's own pay doubles; trophies, bets and bounties don't
  const dbl = Math.min(200, pay.lines.reduce((n, [l, v]) => n + (/BET|POT|TROPHY|BOUNTY|PASS|CAREER/.test(l) || v < 0 ? 0 : v), 0));
  const broke = r.forfeit ? 0 : brokenStreak();
  const offer = r.forfeit
    ? null
    : broke
      ? adOffer('streak', `SAVE YOUR ${broke}-WIN STREAK`, 'watch a short ad', () => mendStreak(), `${broke}-WIN STREAK SAVED`, 'hot')
      : dbl >= 20
        ? adOffer('double', `DOUBLE IT  +$${dbl}`, 'watch a short ad', () => {
            bonusCash(dbl);
            earnedB.textContent = money(got + dbl);
            cashEl.textContent = `$${save.cash}`;
          }, `+$${dbl} BANKED`)
        : null;
  // leaving the results is the one natural break for an ad (never before a live online rematch)
  const brk = (f: () => void) => () => between('results', f);
  const chLink = r.forfeit ? null : challengeFor(r, spec);
  const ts = r.ts;
  rateMoment({ won, streak: save.stats.streak, big: lift >= 0 || first });
  const po = pay.league?.po;
  const head = lift >= 0 ? (pay.league?.belt === 'kept' ? 'STILL THE CHAMPS!' : 'CHAMPIONS!') : po ? (won ? 'INTO THE FINAL' : po === 'final' ? 'BEATEN IN THE FINAL' : 'OUT IN THE SEMI') : first ? 'THE BLOCK IS YOURS' : spec.raid && !r.forfeit ? (won ? 'HELD IT!' : 'THEY GOT IN') : r.forfeit ? (won ? 'THEY WALKED OUT' : 'FORFEIT') : r.so ? (won ? 'WON THE SHOOTOUT' : 'LOST THE SHOOTOUT') : won ? (r.ot ? 'SUDDEN DEATH WIN' : 'YOU WIN') : r.ot ? 'LOST IN SUDDEN DEATH' : 'YOU LOSE';
  const next = () => {
    if (spec.kind === 'circuit') {
      const from = owedPick();
      if (from) poachScreen(from, () => sting(() => circuitScreen(first ? { took: stage } : { at: stage }), a.c1, b.c1));
      else sting(() => circuitScreen(pay.turf?.held ? { held: stage } : won && !spec.raid && stage === save.circuit - 1 ? {} : { at: stage }), a.c1, b.c1);
    } else if (spec.kind === 'online' || spec.warm) onlineScreen();
    else if (spec.kind === 'league') leagueScreen();
    else if (spec.kind === 'cup') cupScreen();
    else playSetup();
  };
  const close = r.forfeit ? null : closest();
  const note = noteOn(r, (spec.qLen || 60) * 4, spec.shootout);
  // one more game is the first thing to hand when there's nothing waiting to be collected
  const again = (spec.kind === 'quick' && !spec.warm) || (spec.kind === 'circuit' && !won);
  // and when it's got too easy, one more game a level up (they're told why the first time; after that it's only a button)
  const plain = spec.kind === 'quick' && again && !spec.shootout && !ch;
  const up = plain && won && outgrown(save.form, spec.diff);
  const upFirst = up && !save.form!.told;
  if (upFirst) {
    save.form!.told = true;
    persist();
  }
  const down = plain && !won && spec.diff > 0 && (save.skid || 0) >= 3;
  const atLevel = (d: number) => () => {
    save.last.diff = d;
    persist();
    play({ ...spec, diff: d, bet: 0 }, true);
  };
  const mode = po ? `LEAGUE ${po === 'final' ? 'FINAL' : 'SEMI'}` : spec.kind === 'league' ? 'LEAGUE' : spec.raid ? 'TURF WAR' : spec.kind === 'circuit' ? 'CIRCUIT' : spec.kind === 'cup' ? 'THE CUP' : spec.kind === 'online' ? 'ONLINE' : DIFFS[spec.diff];
  const passed = (got: boolean) => (pay.pass && isOpen(save.modes, 'pass') && pay.pass.got.length > 0 === got ? passPanel(pay.pass) : null);
  const el: HTMLElement = scr(
    'result' + (won ? ' won' : ' lost'),
    h(
      'div',
      { class: 'rmid' },
      h(
        'div',
        { class: 'rl' },
        h('small', { class: 'rwhere' }, `${spec.arena.name}${skyLine(spec.arena) ? ` · ${skyName(spec.arena)}` : ''} · ${mode}`),
        h('h1', { class: (won ? 'ok' : '') + (head.length > 12 ? ' long' : '') }, head),
        h(
          'div',
          { class: 'rscore' },
          h('div', { class: 'rt' + (won ? ' w' : ''), style: `background:${a.c1};color:${tc(a.c1)};--c2:${a.c2}` }, h('span', null, a.abbr), h('b', null, r.score[0])),
          h('div', { class: 'rt' + (won ? '' : ' w'), style: `background:${b.c1};color:${tc(b.c1)};--c2:${b.c2}` }, h('b', null, r.score[1]), h('span', null, b.abbr)),
        ),
        h('div', { class: 'earned' + (got < 0 ? ' neg' : '') }, h('small', null, got < 0 ? 'LOST' : 'EARNED'), earnedB, h('span', { class: 'bank' }, 'BANK', cashEl)),
        gains(() => (him(), mount(el)), pay.bag?.got),
        offer,
      ),
      h('div', { class: 'hhero' }, r.grade ? stampOf(r.grade.at) : null, h('span', { class: 'plate' }, h('em', null, `#${star.p.num}`), h('b', null, shortName(star.p.name).toUpperCase()), h('small', null, star.line || 'LEFT IT ALL OUT THERE'))),
      h(
        'div',
        { class: 'rr' },
          upFirst ? levelPanel(spec.diff + 1) : null,
          // (what the whole game was about, when a friend sent it)
          ch
            ? h(
                'div',
                { class: 'panel chres' + (chWon ? ' ok' : '') },
                h('h3', null, `${ch.n}’S CHALLENGE`),
                h('div', { class: 'chbar' }, h('span', null, 'YOU'), h('b', null, fmtM(mine)), h('span', null, ch.n), h('b', null, fmtM(ch.m))),
                h('p', null, chWon ? (chPay ? `BEATEN · +$${chPay}` : 'BEATEN AGAIN') : mine === ch.m ? 'TIED ON MARGIN · NEEDED ONE MORE GOAL' : 'NOT THIS TIME · RUN IT BACK'),
              )
            : null,
          maskPanel(r, pay.mask, b),
          spec.kind === 'online' || r.forfeit ? null : saysCard(b, partingFrom(b, mine), won ? '' : 'up'),
          soonPanel(),
          pay.league ? leaguePanel(pay.league) : null,
          pay.turf ? turfPanel(pay.turf) : null,
          skyPanel(pay.sky),
          r.grade ? gradePanel(r.grade, pay.me?.grade) : null,
          // (something off the pass isn't to be missed for want of scrolling)
          passed(true),
          nightPanel(pay.me, () => cardScreen(() => (him(), mount(el)))),
          won ? null : coachPanel(note, () => (him(), mount(el))),
          reelCard(() => (him(), mount(el))),
          pay.pbs?.length
            ? h(
                'div',
                { class: 'panel pbs' },
                h('h3', null, pay.pbs.length > 1 ? 'PERSONAL BESTS' : 'PERSONAL BEST'),
                pay.pbs.slice(0, 3).map((p) => h('div', { class: 'pb' }, h('b', null, p.now), h('span', null, PB_NAME[p.k]), h('small', null, `was ${p.was}`))),
              )
            : null,
          close
            ? h('div', { class: 'panel near' }, h('h3', null, 'SO CLOSE', h('em', null, `$${close.reward}`)), h('div', { class: 'bounty' }, h('em', null, `${close.goal - close.prog} TO GO`), close.text, h('div', { class: 'bar' }, h('i', { style: `width:${(close.prog / close.goal) * 100}%` }))))
            : null,
          won ? coachPanel(note, () => (him(), mount(el))) : null,
          xpPanel(pay),
          passed(false),
          newStickers(pay.trophies),
          pay.rep ? repPanel(pay.rep) : null,
          spec.kind === 'league' && pay.league && !pay.league.po && pay.league.seed === undefined ? leagueNote() : null,
          h(
            'div',
            { class: 'panel' },
            h('h3', null, 'THREE STARS'),
            rank.slice(0, 3).map((s, i) =>
              h('div', { class: 'star' }, starPic(spec.teams[s.t], s.p), h('b', { class: 'grow' }, h('i', null, '★'.repeat(3 - i) + ' '), shortName(s.p.name).toUpperCase(), ' ', h('span', { class: 'chip', style: `background:${spec.teams[s.t].c1};color:${tc(spec.teams[s.t].c1)}` }, spec.teams[s.t].abbr)), h('span', null, s.line, s.p.trait ? h('em', { class: 'strait', style: `--tc:${TRAITS[s.p.trait].color}` }, '★ ' + TRAITS[s.p.trait].name) : null)),
            ),
          ),
          h(
            'div',
            { class: 'panel' },
            h('h3', null, 'PAYOUT'),
            pay.lines.map(([l, v], i) => h('div', { class: 'pay' + (v < 0 ? ' neg' : ''), style: `animation-delay:${0.2 + i * 0.18}s` }, h('span', null, l), h('b', null, money(v)))),
            h('div', { class: 'pay tot', style: `animation-delay:${0.2 + pay.lines.length * 0.18}s` }, h('span', null, 'TOTAL'), h('b', null, money(pay.total))),
          ),
          h(
            'div',
            { class: 'panel' },
            h('h3', null, 'TALE OF THE TAPE'),
            h(
              'table',
              { class: 'stats' },
              row('SHOTS', ts[0].shots, ts[1].shots),
              row('ON GOAL', ts[0].sog, ts[1].sog),
              row('SAVES', ts[0].saves, ts[1].saves),
              row('HITS', ts[0].hits, ts[1].hits),
              row('TAKEAWAYS', ts[0].ta, ts[1].ta),
              row('FACE-OFFS', ts[0].fo, ts[1].fo),
              row('LOOSE BALLS', ts[0].lb, ts[1].lb),
              row('PENALTIES', ts[0].pen, ts[1].pen, true),
            ),
          ),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      btn('MAIN MENU', () => {
        if (spec.online?.p2p) hangUp();
        between('results', () => sting(mainMenu));
      }, 'ghost'),
      r.forfeit ? null : chLink ? btn(ch ? 'SEND IT BACK' : 'CHALLENGE A FRIEND', () => brag(bragLine(r, spec) + ` Beat ${fmtM(mine)}:`, chLink), 'ghost') : btn('SHARE', () => brag(bragLine(r, spec)), 'ghost'),
      spec.online ? btn('REMATCH', () => (spec.online!.p2p ? rematchDirect(spec.bet || 0) : rematch(spec.online!.opp, spec.bet || 0)), 'rematch') : spec.kind === 'league' || spec.kind === 'cup' ? null : upFirst ? btn('RUN IT BACK', brk(() => play(spec, true))) : up ? btn(`STEP UP TO ${DIFFS[spec.diff + 1]}`, brk(atLevel(spec.diff + 1)), 'stepbtn') : down ? btn(`TRY IT ON ${DIFFS[spec.diff - 1]}`, brk(atLevel(spec.diff - 1))) : again ? btn(spec.kind === 'circuit' ? 'CIRCUIT' : 'NEW GAME', brk(next)) : btn('RUN IT BACK', brk(() => play(spec, true))),
      upFirst ? btn(`STEP UP TO ${DIFFS[spec.diff + 1]} ▶`, brk(atLevel(spec.diff + 1)), 'pri') : again ? btn(won ? 'RUN IT BACK ▶' : 'REMATCH ▶', brk(() => play(spec, true)), 'pri') : btn(first ? 'PICK YOUR RECRUIT' : (po === 'semi' && won) || (pay.league?.seed ?? 9) < CUT ? 'THE PLAYOFFS ▶' : 'CONTINUE', spec.online ? next : brk(next), 'pri'),
    ),
  );
  mount(el);
  audio.play(won ? 'win' : 'lose');
  if (pay.total > 0) setTimeout(() => audio.play('cash'), 900);
  slapOn();
}

/** Too good for where they are: what the next one up's like, and what it pays. */
function levelPanel(d: number) {
  const first = levelBeat() < d ? `, and your first one $${FIRST_PAY[d]} on top` : '';
  return h(
    'div',
    { class: 'panel stepup' },
    h('h3', null, `TOO GOOD FOR ${DIFFS[d - 1]}`),
    h('div', { class: 'steprow' }, h('div', { class: 'stepbars' }, [0, 1, 2, 3].map((i) => h('i', { class: i < d ? 'on' : i === d ? 'next' : '' }))), h('p', null, h('b', null, DIFFS[d]), ` ${LEVEL_SAYS[d]} Every win pays $40 more${first}.`)),
  );
}

/** One line to send the group chat. */
function bragLine(r: MatchResult, spec: Spec) {
  const [s0, s1] = r.score;
  const opp = spec.online ? spec.online.opp.name : spec.teams[1].name;
  const sd = r.ot ? ' in sudden death' : '';
  if (spec.po === 'final' && r.winner === 0 && save.league) return `${DIVS[save.league.div]} champions: beat ${opp} ${s0}–${s1}${sd} in the Concrete Lax final. The belt's here if you want to come and get it.`;
  const where = spec.kind === 'league' && save.league ? ` (${DIVS[save.league.div]} league)` : spec.kind === 'online' ? ' online' : '';
  const head = r.winner === 0 ? `Beat ${opp} ${s0}–${s1}${sd}${where} in Concrete Lax.` : `Dropped one to ${opp} ${s0}–${s1}${sd}${where} in Concrete Lax. Running it back.`;
  return `${head} I’m ${rankOf(save.rep).label}. Think you can take me?`;
}

const money = (v: number) => (v < 0 ? `−$${-v}` : `+$${v}`);

/** The table's settled, or a playoff is: who's left, and what that means for you. */
function leaguePanel(g: LeagueGain) {
  const L = save.league;
  if (!L?.po || (!g.po && g.seed === undefined)) return null;
  const p = myPlayoff(L);
  const foe = p ? (L.ids[p.g.a || p.g.b] === 'mine' ? save.crew : TEAMS.find((t) => t.id === L.ids[p.g.a || p.g.b]) || TEAMS[0]) : null;
  const champ = champOf(L);
  const who = champ && champ !== 'mine' ? TEAMS.find((t) => t.id === champ) : null;
  const head = g.seed !== undefined ? (g.seed < CUT ? `${ordinal(g.seed + 1)}: YOU’RE IN THE PLAYOFFS` : `${ordinal(g.seed + 1)}: MISSED THE CUT`) : g.belt === 'won' ? 'THE BELT IS YOURS' : g.belt === 'kept' ? 'THE BELT STAYS PUT' : p ? 'ONE GAME FROM THE BELT' : g.belt === 'lost' ? 'THE BELT’S GONE' : 'THAT’S YOUR WEEK';
  const text = p && foe ? `${p.final ? 'The final' : 'The semi'}: ${foe.name}, ${teamOverall(foe)} OVR.` : champ === 'mine' ? (L.div < DIVS.length - 1 ? `It goes with you up to Division ${5 - (L.div + 1)} next week.` : 'It goes with you into next week. There’s nobody above you.') : who ? `${who.name} won it. They’ll be in with you next week, wearing it.` : '';
  return h('div', { class: 'panel pores' + (champ === 'mine' || p ? ' yes' : '') }, h('h3', null, head), h('div', { class: 'porow' }, beltPic(L.div, champ ?? beltOf(L).id), h('p', null, text)));
}

/** League games: where that leaves you in the table. */
function leagueNote() {
  const L = save.league;
  if (!L) return null;
  const rows = standings(L);
  const pos = rows.findIndex((r) => r.i === 0);
  const me = rows[pos];
  const left = L.rounds.length - L.played;
  return h('div', { class: 'panel lgnote' }, h('h3', null, DIVS[L.div]), h('p', null, h('b', null, ordinal(pos + 1)), ` with ${me.pts} pts · ${left ? `${left} game${left > 1 ? 's' : ''} left this week` : 'all seven played'}`));
}

/** The cash readout ticks from what you had to what you have, after the payout rows land. */
export function countUp(from: number, to: number) {
  const el = h('div', { class: 'cash' }, `$${from}`);
  if (to === from) return el;
  const t0 = performance.now() + 700;
  const dur = Math.min(1600, 500 + Math.abs(to - from) * 3);
  let ticks = 0;
  const step = (now: number) => {
    if (!el.isConnected && now > t0 + 100) return;
    const k = Math.max(0, Math.min(1, (now - t0) / dur));
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = `$${Math.round(from + (to - from) * e)}`;
    if (k > 0 && k < 1 && ++ticks % 4 === 0) audio.play('click', { vol: 0.25 });
    if (k < 1) requestAnimationFrame(step);
    else el.classList.add('flash');
  };
  requestAnimationFrame(step);
  return el;
}

function starPic(t: TeamDef, p: PlayerDef) {
  const cv = h('canvas', { class: 'pic' });
  const i = t.roster.indexOf(p);
  if (i >= 0) requestAnimationFrame(() => portrait(cv, t, i));
  return cv;
}

// Dev-only hooks for poking at the game from the console / test scripts.
if (import.meta.env.DEV) {
  (window as any).__dev = { play, TEAMS, ARENAS, save, step, under };
  (window as any).__town = () => town;
}
