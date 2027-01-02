// Core types and constants for the box lacrosse simulation.
// Units: feet and seconds. Team 0 attacks +x, team 1 attacks -x.

import type { Career } from '../career';

export const HL = 100; // half length of the floor (200 ft)
export const HW = 42.5; // half width (85 ft)
export const CORNER = 20; // corner radius of the boards
export const GOAL_X = 88; // goal line distance from centre
export const GOAL_HALF = 3.3; // half the goal mouth (bigger than a real box net, so picking a spot matters)
export const GOAL_H = 4.9;
/** How far toward the post a full aim goes, as a share of GOAL_HALF. */
export const AIM_REACH = 0.88;
/** SHOOT pressed inside this many seconds of a pass landing is a SNAP: a one-timer hit dead on. */
export const SNAP = 0.24;
/** …and this long after it's landed, for a thumb that's a hair late. */
export const SNAP_LATE = 0.1;
/** SHOOT hit this long before he gets to one that's loose in front of their net: it goes straight back in. */
export const BACK_IN = 0.5;
/** …and this long after he's got it. */
export const BACK_IN_LATE = 0.3;
/** The other end of it: CHECK thrown inside this many seconds of a man catching it or letting it go, from this near, LIFTS his stick. */
export const LIFT = 0.22;
export const LIFT_REACH = 5.6;
/** Shot height on the goal line for an aim of -1 (low) .. 1 (high). */
export const aimHeight = (az: number) => 0.6 + ((Math.max(-1, Math.min(1, az)) + 1) / 2) * (GOAL_H - 1.3);
export const GOAL_DEPTH = 3.6;
export const CREASE_R = 9.25;
export const DT = 1 / 60;
export const PR = 1.35; // runner body radius
export const SHOT_CLOCK = 30;
export const EIGHT = 8;
/** How far over halfway it has to have been before it can't go back (a draw's won right on the line: a step over and a pass
 *  back to start again is nobody's idea of a turnover). */
export const OVER = 12;
export const PEN_MINOR = 30; // seconds of real play (scaled, like the game clock)

export const PS = {
  FREE: 0,
  DOWN: 1,
  DODGE: 2,
  CHECK: 3,
  HIT: 4,
  STAGGER: 5,
  CELEB: 6,
  BOX: 7,
  SAVE: 8,
  /** Off his feet, diving over the crease with it. */
  LEAP: 9,
} as const;

export const BM = { HELD: 0, LOOSE: 1, PASS: 2, SHOT: 3, DEAD: 4 } as const;

export const PH = { FACEOFF: 0, PLAY: 1, GOAL: 2, WHISTLE: 3, QEND: 4, FINAL: 5 } as const;

export const OUT = { GOAL: 0, CATCH: 1, REBOUND: 2, POST: 3, WIDE: 4 } as const;

export interface Attrs {
  spd: number; // speed
  sht: number; // shot accuracy
  pow: number; // shot power
  stk: number; // stick skills: passing, ball security, faceoffs
  def: number; // stick checking, interceptions
  tgh: number; // toughness: hitting and taking hits
  gk: number; // goaltending
}

export interface Look {
  skin: number; // index into skin tones
  build: number; // 0.9 .. 1.15
  helmet: number; // 0 team colour, 1 white, 2 black, 3 chrome
  gloves: number; // 0 team, 1 white, 2 black
  // from the neck up, all by their places in data/looks.ts
  hair: number;
  top: number; // helmet, bare head, cap...
  beard: number;
  face: number;
  eyes: number; // shades, or a bandana over his mouth
  paint: number;
  dye: number;
  /** Carrying more (or less) than his toughness says, -1 to 1. */
  mass?: number;
}

import type { Mods } from './mods';
import type { Trait } from './traits';

export interface PlayerDef {
  id: string;
  name: string;
  num: number;
  pos: 'F' | 'T' | 'D' | 'G';
  hand: 1 | -1;
  a: Attrs;
  look: Look;
  custom?: boolean;
  /** Signature trait, if he has one. */
  trait?: Trait;
  /** Your own players: his level, experience toward the next, and level-ups waiting for you to choose. */
  lv?: number;
  xp?: number;
  up?: number;
  /** Everything he's done since he joined (career.ts). */
  car?: Career;
}

export interface TeamDef {
  id: string;
  name: string;
  abbr: string;
  hood: string; // where they're from
  c1: string; // primary
  c2: string; // secondary
  c3: string; // trim
  roster: PlayerDef[]; // 5 runners then the goalie (index 5)
  blurb?: string;
  /** Jersey and helmet designs (CUTS and LIDS in game/crew3.ts). */
  cut?: number;
  lid?: number;
  /** What's painted on the goalie's mask (data/masks.ts); 0 or nothing is the crew's helmet paint. */
  mask?: number;
  /** Who wears the armband (a player's id). In your own crew, that's you. */
  cap?: string;
}

export interface Input {
  mx: number;
  my: number;
  spr: boolean;
  a: boolean; // pass / switch
  b: boolean; // shoot (hold) / stick check
  c: boolean; // dodge / body check
  g: boolean; // unleash grit
  ay?: number; // shot aim across the goal mouth -1..1 (NaN / missing = use the stick)
  az?: number; // shot aim low..high -1..1 (NaN / missing = wherever it goes)
  to?: number; // pass straight to this teammate (a tap on him); missing = whoever the stick points at
}

/** Skill moves that build a style chain. Each kind counts once a possession, so mixing them up is what pays. */
export const STY = { ANKLES: 1, WALL: 2, FAKE: 4, BTB: 8, QS: 16, DIME: 32, TAKE: 64, AIR: 128 } as const;
export const STY_NAME: Record<number, string> = { 1: 'ANKLES', 2: 'WALL SPIN', 4: 'FAKE', 8: 'BEHIND THE BACK', 16: 'QUICK STICK', 32: 'DIME', 64: 'TAKEAWAY', 128: 'AIRBORNE' };

/** How many links in a style chain. */
export function styLinks(m: number): number {
  let n = 0;
  for (let v = m; v; v &= v - 1) n++;
  return n;
}

export const noInput = (): Input => ({ mx: 0, my: 0, spr: false, a: false, b: false, c: false, g: false });

export interface Intent {
  mx: number;
  my: number;
  spr: boolean;
  pass: boolean;
  passTo: number;
  charge: boolean;
  shoot: boolean;
  aimY: number; // -1..1 or NaN = auto
  aimZ: number; // -1 low .. 1 high, NaN = no preference
  dodge: boolean;
  check: boolean;
  hit: boolean;
  block: boolean; // (AI) the hit is a lay-out across the shooter's lane, not a body check
  grit: boolean;
  sw: boolean;
  qs: boolean; // holding shoot while a pass is on the way
  call: boolean; // calling for the ball
  pick: boolean; // going to plant himself at the shoulder of the man on the ball (JUST YOU)
  leap: boolean; // leave his feet at the crease
  snap: boolean; // SHOOT hit as the pass got there
}

export interface P {
  id: number;
  team: number;
  slot: number;
  gk: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  st: number;
  stT: number;
  /** × how long this dive hangs (moon gravity). */
  air: number;
  stam: number;
  charge: number;
  cdCheck: number;
  cdHit: number;
  cdDodge: number;
  box: number;
  run: number;
  a: Attrs;
  hand: number;
  tr: Trait | '';
  /** Goals this quarter; two and he has the HOT HAND until a big hit or the horn. */
  qg: number;
  hot: boolean;
  // goalie
  saveY: number;
  saveK: number;
  // ai scratch
  tx: number;
  ty: number;
  think: number;
  mark: number;
  chase: boolean;
  /** Cutting through (to tx, ty) looking for it, and seconds he's got left; or planted at a man's shoulder, setting a pick. */
  cutOn: boolean;
  cutT: number;
  set: boolean;
  planT: number;
  aiCharge: number;
  aiAim: number;
  qs: boolean;
  qsT: number;
  resolved: boolean; // check / hit already resolved this swing
  lay: boolean; // this HIT is a dive across a shooting lane (a shot block), not a body check
  /** Perks: extra green window, seconds of speed burst left, seconds nothing can touch him. */
  gw: number;
  bst: number;
  gho: number;
  /** DOMINOES: he's been sent, by whom, and how many have gone over since. */
  dom?: [number, number];
}

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  owner: number;
  mode: number;
  tgt: number;
  from: number;
  fromTeam: number;
  life: number;
  eta: number;
  miss: number; // bitmask of players that already failed to block / pick off
  out: number;
  ty: number;
  tz: number;
  assist: number;
  lastTouch: number;
  scReset: boolean;
  noPick: number; // player who can't re-scoop for a moment
  noPickT: number;
  hot: boolean; // shot thrown with grit on
  /** Thrown behind the back: carrying away from the net, he let it go without turning. */
  btb?: boolean;
  /** Let go in mid-air, diving over the crease; `oop` if he caught it up there too. */
  air?: boolean;
  oop?: boolean;
  /** Let go first time, straight off a pass; let go with everything on it. */
  qs?: boolean;
  full?: boolean;
  /** Let go from DOWNTOWN; a FREE SAVE is about to stop it. */
  far?: boolean;
  fs?: boolean;
}

export interface Ev {
  k: string;
  t?: number; // team
  p?: number; // player id
  p2?: number;
  x?: number;
  y?: number;
  v?: number;
  s?: string;
}

export interface PStat {
  g: number;
  a: number;
  sh: number;
  sv: number;
  hit: number;
  lb: number;
  ta: number; // takeaways
}

export interface TStat {
  shots: number;
  sog: number;
  hits: number;
  ta: number;
  fo: number;
  lb: number;
  saves: number;
  pen: number;
  ppg: number;
}

export interface Tac {
  d: number;
  o: number;
}

export interface Cfg {
  qLen: number; // seconds per quarter
  street: boolean; // street rules: no penalties
  human: [boolean, boolean];
  lvl: [number, number]; // AI skill 0..3 used by each side's CPU players (part of the way between two is fine)
  shotBias: [number, number];
  checkBias: [number, number];
  spdMul: [number, number];
  /** A side that's well behind digs in (heart.ts). */
  heart?: boolean;
  autoSwitch: boolean;
  /** JUST YOU: the one man (by slot, side 0) the person on that side ever runs. The other four think for themselves. */
  one?: number;
  /** ... and the man of theirs (by id) he's been told to stay on all night. */
  shadow?: number;
  /** 3 ON 3: two runners a side sit out the whole game, and some draws put a gold ball (worth two) in play. */
  three?: boolean;
  /** SHOOTOUT: no game, just penalty shots in turn, five each and then sudden death. */
  shootout?: boolean;
  /** Cup rules: a game level at the end of regulation goes to a shootout instead of overtime. */
  soTie?: boolean;
  /** Pick-up rules (WINNER STAYS): one short period, first to this many goals ends it, level at the horn is next goal wins. */
  first?: number;
  /** What each side's perks change. */
  mods?: [Mods, Mods];
  /** The ball starts gold: the opening goal counts two for whoever gets it. */
  goldStart?: boolean;
  /** BLOCK PARTY: tonight's silly rules. */
  house?: House;
  /** What the weather's doing to the floor. */
  wx?: Wx;
  /** The first-minute drills: a script moves everyone but you, there are no clocks, and your shots go in. */
  drill?: {
    think(s: S, p: P, it: Intent): void;
    /** Men can leave their feet in this one. */
    air?: boolean;
    /** Practice is about when, not luck: swing, lay out or read it right and it works, every time. */
    sure?: boolean;
  };
  /** RAPID FIRE: one chance after another. No clocks and no whistles, men can be told what to do for a second or two (true
   *  if this one has been), and a good look goes in while a bad one doesn't, near enough every time. */
  rapid?: { think(s: S, p: P, it: Intent): boolean };
}

/** The weather, the same for both sides: how well shoes bite, how soon the floor stops a ball and how high it comes back up
 *  (all × a dry floor); wind on a ball nobody has (ft/s² at its worst); and what a shot from range gains by coming out of the murk. */
export interface Wx {
  grip: number;
  roll: number;
  hop: number;
  gust?: number;
  haze?: number;
}

/** House rules, the same for both sides. Everything is optional and off means the ordinary game. */
export interface House {
  /** HOT POTATO: the ball's on a fuse this many seconds long. A pass buys two more; when it runs out, whoever has it wears it. */
  fuse?: number;
  /** Moon gravity for men: dives start this many times further out and hang about that much longer. */
  moon?: number;
  /** × gravity on a loose ball or a pass. */
  grav?: number;
  /** Every hit sends him flying. */
  bump?: boolean;
  /** × how well shoes bite: under 1 is a slick floor. */
  grip?: number;
  /** Both crews are on GRIT all night. */
  rage?: boolean;
  /** Rubber boards: men and balls come off them faster than they went in. */
  rubber?: boolean;
  /** Every ball is gold. */
  gold?: boolean;
  // ---- how it looks: × heads, the ball, both goalies, and each crew's size; and whether the lights are on
  head?: number;
  ball?: number;
  keeper?: number;
  size?: [number, number];
  dark?: boolean;
}

/** How the side with the ball has set itself up (spacing.ts). */
export interface Off {
  /** Who had it when the spots were last given out, where he was, seconds till they're looked at again, and whether it was on the way up. */
  own: number;
  x: number;
  y: number;
  t: number;
  up: boolean;
  /** Which spot each man has, by slot. */
  at: number[];
  /** Seconds till the next man cuts. */
  ct: number;
  /** Who's up setting a pick, on which defender, seconds left (or till the next one), and how long the man with it has had it. */
  pick: number;
  on: number;
  pt: number;
  held: number;
}

export interface S {
  tick: number;
  phase: number;
  pt: number;
  q: number;
  clock: number;
  sc: number;
  poss: number;
  eight: number;
  crossed: boolean;
  score: [number, number];
  P: P[];
  ball: Ball;
  ctrl: [number, number];
  grit: [number, number];
  gritT: [number, number];
  /** RAMPAGE: grit spent from a double meter. 1 while it's burning. */
  rage: [number, number];
  /** Style chain: which kinds of skill move (STY bits) each side has strung together this possession. */
  sty: [number, number];
  /** How rattled each side's goalie is (0..1): shots in quick succession pile it on, time settles it. */
  rat: [number, number];
  /** Shootout tally: each side's attempts in order (1 scored, 0 not), and whose turn it is. */
  so?: { r: [number[], number[]]; t: number };
  ev: Ev[];
  seed: number;
  cfg: Cfg;
  fo: { wait: number; live: number; r: [number, number]; early: [boolean, boolean]; ai: [number, number] };
  why: string;
  prev: [Input, Input];
  /** Pass taps a human made just before the ball reached them, so a quick catch-and-move still goes. */
  bufA: [number, number];
  /** SHOOT and a pass on its way to your man. Above 0: hit just as it gets there, and good for that long. A shade below: he's
   *  only just caught it, so a hair late still counts. -9: pressed too soon, and there's only the one go at it a pass. */
  snap: [number, number];
  /** Dodge pressed while locked (staggered, mid-pass) waits this long for a free frame. */
  bufC: [number, number];
  /** Sticky pass target per team while a human carries: what the arrow shows is what the pass hits. */
  ptg: [number, number];
  /** Seconds each human's stick has been idle on defence (drives the drift-to-your-man assist). */
  idle: [number, number];
  /** You've just become somebody else and your thumb hasn't caught up yet: how much longer he carries on by himself, and which
   *  way it was pushing. */
  lag: [number, number];
  lagA: [number, number];
  /** Seconds left in which whoever you picked with SWITCH is who you stay. */
  kept: [number, number];
  stats: PStat[];
  ts: [TStat, TStat];
  /** Between quarters: the man everybody's looking at (-1 nobody). And everybody's numbers as they were at the last horn. */
  man: number;
  was: PStat[];
  winner: number;
  slide: [number, number];
  off: [Off, Off];
  /** Team tactics. d: -1 pack it in, 0 normal, 1 press high. o: -1 spread out, 0 normal, 1 crash the net. */
  tac: [Tac, Tac];
  lastScorer: number;
  /** Penalty shot: shooter id, seconds since it went live, whether he's let it go. live is false during the whistle. */
  ps: { p: number; t: number; shot: boolean; live: boolean } | null;
  /** 3 ON 3: the ball in play is gold, and the next goal counts two. */
  gold: boolean;
  /**
   * A big chance: one man in on a goalie, about to let it go. `y` is the side he means to put it (-1, 1), `at` when he
   * gives it away, `rd` the side the goalie has gone (0 while he's still square), `len` how long till it leaves the stick.
   */
  du: { p: number; y: number; at: number; rd: number; t: number; len: number; held: number } | null;
  /** Dives each side has tried: goalies wise up. */
  lp: [number, number];
  /** Goals each side has put in (SNOWBALL and FIRST BLOOD count them), and free saves used up. */
  gn: [number, number];
  fr: [number, number];
  /** Seconds of play left: THE OUTLET's green light, and BACK TO BACK's double. */
  ol: [number, number];
  bb: [number, number];
  /** HOT POTATO: how long the ball's got, and who had it last. */
  fuse: { p: number; t: number } | null;
  /** JUST YOU: what he's shouted for. Seconds the man he's asked for stays his; who's coming over to help him, and for how long;
   *  seconds he's still asking for the ball; and whether he's on his way to set a pick. */
  say?: { mine: number; help: number; t: number; call: number; pick: boolean };
}

export const dirOf = (team: number) => (team === 0 ? 1 : -1);

/** Grit meter level for RAMPAGE: two full bars, unspent. */
export const RAGE_AT = 2;
/** How long GRIT and RAMPAGE burn, in seconds. */
export const GRIT_TIME = 10;
export const RAGE_TIME = 14;
