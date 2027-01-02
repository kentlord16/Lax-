// Runs one game: loop, input, sim stepping (or snapshots when we're the online
// guest), and turning sim events into sound, effects and banners.
import { goalCall } from '../career';
import { GearKind, HEADS, TRAILS, ballById, blastById, headById, trailById } from '../data/gear';
import { TOP, TOPS, putOn } from '../data/looks';
import { MASKS } from '../data/masks';
import { shortName } from '../data/teams';
import { leapOk, leapProb, leapU } from '../sim/air';
import type { Rule } from '../party';
import { Stage, addGrit, clearChance, createState, fightResult, passTarget, rattleBonus, setOwner, soSettled, soTally, stageMoment, step } from '../sim/sim';
import type { Verdict } from '../clutch';
import type { Teacher } from '../school';
import type { Rapid } from '../rapid';
import { type Barrage, type Note as SaveNote, REST } from '../barrage';
import type { DareNews, Dares } from '../dares';
import { Grade, type GradeNews, type Mark } from '../grade';
import { Feats, noFeats } from '../trophies';
import { AIM_REACH, BM, Cfg, DT, Ev, GOAL_H, GOAL_HALF, GOAL_X, GRIT_TIME, HL, HW, Input, LIFT, LIFT_REACH, Look, PH, PS, PStat, PlayerDef, RAGE_TIME, S, SNAP, STY_NAME, TStat, TeamDef, dirOf, noInput } from '../sim/types';
import { TRAITS, perfectWin } from '../sim/traits';
import { inWords } from '../sim/notice';
import { ballTeam, bestAim, blockLane, lone, lookWhy, looseInFront, partySpot, pickAt, sharp, shotProb, shotWide, shotWorth, snapWin, steered } from '../sim/util';
import { Arena } from './arenas';
import { AudioSys } from './audio';
import { mirrorEvents, pack, packInput, unpack, unpackInput } from './codec';
import { BagShow, DropShow } from './bagshow';
import { CupSet, CupShow, getBelt, prizeLook } from './cupshow';
import { Brawl } from './brawl';
import { Fight } from './fight';
import { CALM, Fx } from './fx';
import { letGo, shed, shower } from './bits';
import { type Drop, Loot } from './loot';
import { LOOT_GRIT, lootFor, monthOf } from '../season';
import { signCol } from '../data/seasonart';
import { blastAt, blastShow, skyShow } from './gearfx';
import type { V3 } from './gl3';
import { SKIES, skyName } from '../weather';
import { type Mouth, VOICES } from '../talk';
import { Cam, Cine, bestCam } from './cine';
import { Clip, Frame, landing, release, replaySpeed, tailOf, tween, untilReset } from './clip';
import { Controls, Labels, type Pad } from './input';
import { RapidHud } from './rapidhud';
import { BarrageHud } from './barragehud';
import { NetFront, type Room } from './netfront';
import { SixHud } from './sixhud';
import { SixNet } from '../six';
import { GradeHud } from './gradehud';
import type { Named } from './plates';
import { MaskOff, PARKED, STRAIGHT, facing, launch, looseAt, thumps } from './maskoff';
import { Badge, FONT, RB, RP, RView, Renderer, type Wipe, portrait } from './render';
import { due } from './pace';
import { CATCH_T, FAKE_T, LIFT_T, PASS_T, RIP_T, ROB_T, SCOOP_T } from './stance';
import { RAR_COL } from '../data/perkart';
import { gameOn } from '../shell';

export interface NetLink {
  send(m: any): void;
  onMsg: (m: any) => void;
  onDrop: () => void;
}

export interface MatchResult {
  score: [number, number];
  winner: number;
  me: number;
  ts: [TStat, TStat];
  stats: PStat[];
  ot: boolean;
  fw?: number; // scraps won
  /** Feats along the way, for the trophy case. */
  x?: Feats;
  forfeit?: 'me' | 'them';
  quit?: boolean;
  /** A Clutch Moment's outcome. */
  clutch?: Verdict;
  /** Level at the horn under cup rules: the shootout tally that settled it. */
  so?: [number, number];
  /** Dares pulled off, and what they paid. */
  dares?: { n: number; cash: number };
  /** How many of the month's things your side picked up. */
  loot?: number;
  /** Your side's goals, to watch back and send to people. */
  clips?: Clip[];
  /** What the man you were steering did, by event: how many of each. */
  did?: Record<string, number>;
  /** MASK OFF: which one their goalie had on, the most in a row you put past him, whether it came off, and whether it's yours
   *  now (`need`: what it would have taken). */
  mask?: { i: number; best: number; off: boolean; got: boolean; own: boolean; need: string };
  /** JUST YOU: what he got, and what did the most for it and against it. */
  grade?: { at: number; v: number; up: [Mark, number][]; down: [Mark, number][] };
}

/** A job for the night, how it reads, and how far along it is. */
export interface Chore {
  text: string;
  /** Short enough for the glass. */
  tag: string;
  need: number;
  /** Kept to, not got to: only settled at the horn. */
  hold?: boolean;
  /** Up and down all night, and settled at the horn as well. */
  swing?: boolean;
  /** It's been done before tonight. */
  had?: boolean;
  n: (s: S, x: Feats) => number;
}

export interface MatchOpts {
  canvas: HTMLCanvasElement;
  teams: [TeamDef, TeamDef];
  arena: Arena;
  cfg: Cfg;
  mode: 'local' | 'demo' | 'host' | 'guest';
  audio: AudioSys;
  net?: NetLink;
  seed?: number;
  hints?: boolean;
  /** Spell out the draw on screen. */
  tips?: boolean;
  /** Spell out what there is to do when you're only the one man. */
  oneTips?: boolean;
  replays?: boolean;
  zoom?: number;
  lefty?: boolean;
  /** How big the buttons are, how solid, and where they've been put. */
  pad?: Pad;
  autoSprint?: boolean;
  vibrate?: boolean;
  gameMusic?: boolean;
  fights?: boolean;
  broadcast?: boolean;
  /** Your crew's goal celebration (see data/cellys). */
  celly?: string;
  /** Your shot trail and stick heads (see data/gear). */
  trail?: string;
  head?: string;
  onEnd?: (r: MatchResult) => void;
  /** Clutch Moments: the situation to start from, a judge that calls it, and the objective line for the HUD. */
  stage?: Stage;
  judge?: (s: S, evs: Ev[]) => Verdict | null;
  goal?: string;
  /** WINNER STAYS: both sides' perks for the HUD, and what the opening card says. */
  run?: { mine: Badge[]; theirs: Badge[]; title: string; sub: string };
  /** Whoever does the talking for them, and which of them he is. */
  mouth?: { m: Mouth; who: number };
  /** BLOCK PARTY: tonight's two rules. (`rules`: somebody's own, in a run.) */
  party?: Rule[];
  rules?: Rule[];
  /** What time it'll be by the end of this one (the floor knows what time it is now). */
  until?: number;
  /** Not a game at all: one of your own on an empty floor, close up, for the home screen. */
  /** `bag` puts a gear bag on the floor in front of him: 0 plain, 2 gold, -1 a crate. `left` stands him that much of the screen's
   *  width left of the middle; `solo` puts the lights down on everything else; `back` has him stood the other way round, with
   *  the sky behind him. */
  hero?: { id: number; mood: 'home' | 'win' | 'loss'; off?: number; bag?: number; left?: number; /** (Where `left`'s on its way to.) */ to?: number; solo?: boolean; duo?: number; still?: boolean; far?: number; cups?: CupSet; back?: boolean; /** Where the month's big thing stands: feet to his left on the glass, and behind him. */ beside?: [number, number] };
  /** The ball you play with and what goes off when you score (data/gear). */
  ball?: string;
  blast?: string;
  /** What the other lot wear, when there's a person behind them. */
  theirs?: { head?: string; trail?: string; blast?: string };
  /** Bets from the stands, one at a time. */
  dares?: Dares;
  /** Things get knocked out of people, and they're there to be picked up; `tell`: nobody's told them yet. */
  loot?: { tell: boolean };
  /** Which of them is you, and how many career goals he'd had before tonight. */
  you?: { i: number; g: number };
  /** Something to get done besides winning: a block's third star, or what a captain who rang you wants. */
  job?: Chore;
  /** THE RINGER: the letter he wants to see, as a place in LETTERS. */
  want?: number;
  /** A lesson instead of a game: the first-minute drills, or a page of the Playbook. */
  school?: Teacher;
  /** MASK OFF: the one their goalie's got on, whether you've already got it, and what it'd take before he gave it up. */
  mask?: { i: number; own: boolean; need?: string };
  /** RAPID FIRE instead of a game: a minute of chances, and what there is to beat. */
  rapid?: { run: Rapid; best: number; who?: string; you?: Named };
  /** BARRAGE: you're the goalie, and what there is to beat. */
  barrage?: {
    run: Barrage;
    best: number;
    who?: string;
    you?: Named;
    /** SIX DOWN: from out front (where the net goes on the glass) or from in it, and somebody to tell as it goes. It's over when they say. */
    six?: { face: Room | null; on: (n: SaveNote) => void };
  };
  /** After every frame's been drawn. */
  onFrame?: (dt: number) => void;
  /** A cup final, and which cup: win it and your top scorer lifts it at the horn. (Or the league's, and it's a belt.) */
  trophy?: { name: string; lvl: number; belt?: boolean };
  /** What the first draw says, when there's more to it than a game: a line, and a smaller one. */
  card?: [string, string];
  /** The league belt, and which of the twelve has it on. */
  belt?: { lvl: number; on: number };
  onPause?: () => void;
}

/** A goal being shown again: where it's up to, the frames it left the stick and went in on, who from, and which camera. */
interface Replay {
  f: Frame[];
  pos: number;
  t: number;
  rel: number;
  at: number;
  p: number;
  cam: Cam;
  d: number;
  sd: number;
  st: number;
  in?: boolean;
}

/** What makes a goal count for more than one, as the scoreboard puts it. */
const WORTH: [string, string][] = [['deep', 'FROM DOWNTOWN'], ['gold', 'GOLD BALL'], ['blood', 'FIRST BLOOD'], ['dish', 'GIVE AND GO'], ['late', 'OVERTIME PAY'], ['b2b', 'BACK TO BACK']];
/** What the whistle was for, in the first few games. */
const WHY: Record<string, string> = { 'OVER AND BACK': "ONCE YOU’VE GOT IT OVER HALFWAY IT CAN’T GO BACK", '8 SECONDS': 'EIGHT SECONDS TO GET IT OVER HALFWAY', 'SHOT CLOCK': 'THIRTY SECONDS TO GET A SHOT AWAY' };
/** Which tips only mean something while your lot have it (1), or while the others do (2). */
const TIP_ON: Record<string, number> = { shoot: 1, aim: 1, screen: 1, pass: 1, tap: 1, style: 1, qs: 1, snap: 1, dive: 1, fake: 1, dodge: 1, cut: 1, spot: 1, setone: 1, mine: 2, stay: 2, help: 2, block: 2, check: 2, switch: 2, lift: 2 };
const COUNT = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'];
const HIT_WORDS = ['LEVELED!', 'CRUNCH!', 'FLATTENED!', 'WRECKED!', 'TRUCKED!', 'LIGHTS OUT!'];
const SAVE_WORDS = ['DENIED!', 'ROBBED!', 'NOT TODAY!', 'STONED!'];
const ROBBED_SAY = ['Robbed him!', 'Not tonight!', 'What a stop!', 'Shuts the door!', 'Get that out of here!', 'How did he get to that?', 'No way through!'];
/** What the voice shouts when one goes in: these fit any goal, and the ones below only a goal that went there. */
const GOAL_SAY = ['Buried!', 'He scores!', 'Back of the net!', 'Filthy!'];
const SPOT_SAY: Record<string, string> = { 'TOP CORNER': 'Top shelf!', 'UNDER THE BAR': 'Just under the bar!', 'FIVE HOLE': 'Five hole!', 'LOW CORNER': 'Bottom corner!' };
const goalSay = (spot = '') => (SPOT_SAY[spot] && Math.random() < 0.6 ? SPOT_SAY[spot] : pick(GOAL_SAY));
const HIT_SAY = ['Oh! He got wrecked!', 'Leveled!', 'Somebody check on him!', 'That is a big hit!'];
const SAVE_SAY = ['Denied!', 'Robbery!', 'What a stop!'];
const LOOSE_SAY = ['Rebound!', 'Loose in front!', 'Who wants it?'];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const bestSide = bestAim;
/** Two captains toe to toe: how far each stands from the middle. */
const DUO = 3.05;
/** How long the camera stays with a goalie who's just lost his mask before it goes to the man who did it. */
const MASK_SHOT = 2.7;
/** Between quarters: how long after the horn the picture goes to the man of it, and how far across he stands. */
const BREAK_AT = 0.55;
const BREAK_X = 0.69;

export class Match {
  s: S;
  fx = new Fx();
  r: Renderer;
  ctl: Controls;
  o: MatchOpts;
  me: number;
  paused = false;
  done = false;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Where everything was one sim tick ago: frames between ticks blend from there, so 90/120 Hz screens and uneven frame times stay smooth. */
  private prev: { P: Float32Array; b: Float32Array; ok: boolean; a: number } = { P: new Float32Array(36), b: new Float32Array(3), ok: false, a: 1 };
  private t = 0;
  private freeze = 0;
  private resumeT = 0;
  private slow = 0;
  /** Time scale while `slow` runs: deep for goals, lighter for a big hit you were part of. */
  private slowK = 0.32;
  /** How deep into the big-chance slow motion we are, 0..1, and the clock rate that comes out of it all. */
  private hang = 0;
  private rate = 1;
  /** Last shot's speed per team, for the goal banner. */
  private mph = [0, 0];
  /** When each player's trait was last called out, so it doesn't spam. */
  private trT = new Map<number, number>();
  /** Shot charge last frame, to tick when the release window opens. */
  private prevCh = 0;
  /** Carrier who is in alone right now (-1 if nobody), and when the last one was called. */
  private brk = -1;
  private brkT = -99;
  private brkOn = false;
  /** How the last shot went off (the sim's own words), and whether the shooter's tell has been felt yet. */
  private lastShot = '';
  /** Whose shot came back off the goalie or the iron, and when: what they put in straight after it is a second go at it. */
  private spilt = { t: -1, at: -99 };
  /** Somebody's three down and has had enough: which side, and by how many. Said at the next draw. */
  private dig: [number, number] | null = null;
  /** Four in the morning: whose GRIT has just been filled for them. Said once everybody's lined up again, like digging in. */
  private risen = -1;
  /** There's a ring round one of theirs right now (so it's only pointed out once). */
  private ringed = false;
  private told = false;
  /** Penalty shot under way: the shooter (from the events, so the online guest knows too). */
  private psOn = -1;
  /** One man in on a goalie, everybody else watching: who's up, from when he's called till it's somebody else's turn or the game's
   *  going again (-1: nobody). `upDone` = he's had his go, and `upAt` is where it ended. */
  private upNow = -1;
  private upDone = false;
  private upAt = { x: 0, y: 0 };
  /** The next picture's somewhere else altogether: straight there, no flying down the floor to it. */
  private cutIn = false;
  private lead = { x: 0, y: 0 };
  private lab: Labels | null = null;
  /** What's been knocked loose, and how many you've got to one after another. */
  private loot: Loot | null = null;
  private row: { n: number; at: number; pop?: { life: number } } = { n: 0, at: -9 };
  private frames: Frame[] = [];
  private replay: Replay | null = null;
  private cine = new Cine();
  /** Goals of yours worth keeping, and the one we're still catching the end of. */
  private clips: Clip[] = [];
  private clipPend: { at: number; idx: number; c: Omit<Clip, 'f' | 'at' | 'rel'>; pic: number } | null = null;
  private shotAim = NaN;
  private coach = false;
  private ctlA = 1;
  private replayAt = -1;
  /** Between quarters: who had the best of it, what he did, and when the horn went. */
  private his: { p: number; say: string; at: number } | null = null;
  private hisOn = false;
  /** When the picture goes down to the winners, if it's to be cut to, and when the last horn went. */
  private finAt = -1;
  /** A win: when the paper goes up round the pile (once there's a picture of it to go up in). */
  private paperAt = -1;
  private hornAt = -9;
  /** Where the picture was when the horn went: it stays there till there's something else to see. */
  private held: { x: number; y: number; m: number } | null = null;
  /** The picture's changing to something else: when, and in whose colours. */
  private cut: { at: number; t: number; gold?: boolean } | null = null;
  private goalAt = -9;
  private goalIdx = 0;
  /** Play of the game: the best goal's frames, kept to show after the final horn (local games only). */
  private potg: { f: Frame[]; at: number; sc: number; p: number; n: number; line: string } | null = null;
  private potgPend: { at: number; idx: number; sc: number; p: number; n: number; line: string } | null = null;
  private potgOn = false;
  private goalN = 0;
  private shownN = -1;
  private inp: [Input, Input] = [noInput(), noInput()];
  private guestIn = noInput();
  private lastSent = 0;
  private lastPacked = '';
  private pend: Ev[] = [];
  private endAt = -1;
  private result: MatchResult | null = null;
  private hint = '';
  private hintT = 0;
  private hintK = '';
  private hintOff = 0;
  /** How far the picture's hanging back from a ball that's got away from everybody. */
  private lag = 0;
  private after = -1;
  private hintSeen = new Set<string>();
  private lastIn: Input = noInput(); // the same input turned to floor directions
  private aimKeep = { y: NaN, z: NaN, t: -1 };
  private aimCur = { on: false, y: 0, z: 0.3, by: 0, bz: 0.3 };
  /** Nobody's playing: a game behind a menu, or the Playbook showing how it's done. */
  private get quiet() {
    return this.o.mode === 'demo' || !!this.o.school?.hush;
  }
  // scraps: a big hit sometimes ends with the gloves on the floor
  private fight: Fight | null = null;
  /** The same fight, stood on the floor in 3D. */
  private brawl: Brawl | null = null;
  private pics: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
  private fightIds: [number, number] = [-1, -1];
  private ask: { mine: number; theirs: number; t: number; armed: boolean } | null = null;
  private askAt = -1;
  private askIds: [number, number] = [-1, -1];
  private fightsLeft = 1;
  private lastScv = 0;
  private fightCd = 45;
  private fw = 0;
  private feats = noFeats();
  private did: Record<string, number> = {};
  /** Goal flares waiting for the goal camera to settle: when, colours, and which end (flat view). */
  private flarePend: { at: number; cols: string[]; end: number; blast?: string } | null = null;
  /** A tap-to-pass in flight: who it's for, and frames left. */
  private tapPass: { id: number; n: number; from: number } | null = null;
  /** Hero shot: seconds since he last did his celebration. */
  private showT = 5;
  /** Who's lifting the cup (a won cup final), or -1. */
  private hoist = -1;
  /** GAME POINT has been called. */
  private gp = false;
  /** The score before the last goal. */
  private had: [number, number] = [0, 0];
  /** Is this one of tonight's rules? */
  private has(id: string) {
    return !!(this.o.party ?? this.o.rules)?.some((r) => r.id === id);
  }
  /** MASK OFF: how it's going with their goalie, when it went, and what there is to say about it at the next draw. */
  private mo: MaskOff | null = null;
  private moAt = -99;
  private moSay = '';
  /** Things to be done at a given time, as long as the goal's still being celebrated. */
  private cues: { at: number; f: () => void }[] = [];
  private verdict: Verdict | null = null;
  /** JUST YOU: how he's getting on, and where he's wanted (eased, so it doesn't hop about). */
  readonly grade: Grade | null = null;
  private spot = { x: 0, y: 0, a: 0, cut: false };
  private resize = () => {
    this.r.resize();
    this.ctl.layout(this.r.W, this.r.H, this.r.ui);
  };

  constructor(o: MatchOpts) {
    this.o = o;
    this.me = o.mode === 'demo' ? -1 : 0;
    if (o.hero) o.cfg.drill = { think() {} };
    this.s = createState(o.cfg, o.teams, o.seed ?? (Math.random() * 1e9) | 0);
    if (o.stage) stageMoment(this.s, o.stage);
    this.had = [this.s.score[0], this.s.score[1]];
    if (o.school) {
      o.cfg.drill = o.school;
      o.school.set(this.s);
    }
    if (o.rapid) {
      o.cfg.rapid = o.rapid.run;
      o.rapid.run.start(this.s);
    }
    if (o.barrage) o.barrage.run.start(this.s);
    if (o.hero && !o.hero.still) this.pose(o.hero.cups?.mode === 'shelf' ? -1 : o.hero.id, o.hero.mood);
    this.r = new Renderer(o.canvas, o.arena, o.teams, this.fx);
    this.r.userZoom = o.zoom ?? 1;
    this.r.persp = true;
    this.r.lefty = !!o.lefty;
    if (o.broadcast !== false) this.r.use3d();
    if (this.r.gl) {
      this.r.gl.demo = o.mode === 'demo';
      this.r.gl.celly = o.mode === 'demo' && !o.hero ? 'mix' : o.celly || 'mix';
      this.r.gl.head = o.mode === 'demo' && !o.hero ? HEADS[0] : headById(o.head);
      this.r.gl.head2 = headById(o.theirs?.head);
      this.r.gl.hoist = -1;
    }
    this.r.tips = !!o.tips;
    if (o.cfg.one !== undefined && this.me === 0) {
      this.grade = new Grade(o.cfg.one, o.cfg.qLen * 4);
      this.r.grade = new GradeHud(this.grade, o.want);
    }
    if (o.mask?.i && o.mode === 'local') {
      this.mo = new MaskOff(o.mask.i, o.mask.own, o.mask.need);
      this.r.mask = { m: this.mo, pic: null, at: -99 };
    }
    this.r.dares = o.dares || null;
    if (o.loot && o.mode === 'local' && this.r.gl?.mon) this.loot = new Loot();
    if (o.run) {
      this.r.badges = [o.run.mine, o.run.theirs];
      this.r.foCard = [o.run.title, o.run.sub];
    }
    // rough out there: the first draw says so, and what it does
    const w = o.arena.wx && SKIES[o.arena.wx];
    if (w?.pay && !o.run && !o.party && !o.tips && !o.stage && !o.rapid && !o.school && o.mode !== 'demo') this.r.foCard = [skyName(o.arena), w.d.toUpperCase()];
    if (o.card) this.r.foCard = o.card;
    const rules = o.party ?? o.rules;
    if (rules) this.r.gl?.setRules(rules.map((q) => q.id));
    if (rules && !o.hero) {
      this.r.rules = rules;
      const tags = rules.map((q) => ({ id: q.id, name: q.name, n: 1, rar: 1 as const, at: -9, col: q.color }));
      if (o.party) {
        this.r.badges = [tags, []];
        this.r.foCard = ['BLOCK PARTY', `FIRST TO ${o.cfg.first}  ·  TIED AT THE HORN, NEXT GOAL WINS`];
      } else {
        this.r.badges?.[1].unshift(...tags);
        this.r.ruleHead = 'THEIR FLOOR, THEIR RULES';
      }
    }
    this.r.trail = o.mode === 'demo' && !o.hero ? TRAILS[0] : trailById(o.trail);
    this.r.trail2 = trailById(o.theirs?.trail);
    if (this.r.gl && (o.mode !== 'demo' || o.hero)) this.r.gl.ball = ballById(o.ball);
    this.fx.sound = (n, vol, rate) => {
      if (!this.quiet || o.hero) o.audio.play(n as Parameters<AudioSys['play']>[0], { vol, rate });
    };
    if (this.r.gl) {
      this.r.gl.solo = !!o.hero?.solo;
      this.r.gl.duo = o.hero?.duo !== undefined;
      this.r.gl.open = !!o.hero?.back;
      if (o.hero) this.r.gl.hush();
    }
    if (o.hero?.cups) {
      const q = o.hero.cups;
      if (this.r.gl) {
        this.cups = this.r.gl.cups = new CupShow(this.fx, q.mode, q.lvl, q.holders);
        this.r.gl.cupLvl = q.lvl;
        this.r.gl.strap = !!q.belt;
      }
      if (q.mode === 'lift') this.lift = { t: q.up ? 5 : 0.7, cap: o.hero.id, in: false, up: !!q.up, n: 0 };
    }
    if (this.r.gl) this.r.gl.belt = o.belt ?? null;
    if (o.belt || o.trophy?.belt || o.hero?.cups?.belt) void getBelt();
    if (o.hero?.bag !== undefined && this.r.gl) {
      this.nextBag(o.hero.bag);
      this.camK = 0;
    }
    this.ctl = new Controls(o.canvas);
    this.ctl.lefty = !!o.lefty;
    this.ctl.autoSprint = o.autoSprint ?? true;
    this.ctl.haptic = o.vibrate !== false;
    if (o.pad) this.ctl.pad = o.pad;
    this.ctl.onPause = () => {
      if (!this.done && this.me >= 0) o.onPause?.();
    };
    this.ctl.onTap = () => {
      this.liftSkip();
      if (this.replay) {
        if (this.replay.t > (this.potgOn ? 0.6 : 0.35)) this.endReplay();
      } else if (this.me >= 0 && this.s.phase === PH.GOAL && this.t - this.goalAt > 1.7) this.getOn();
      else if (this.hisOn && this.canSkip() && this.t - this.his!.at > 1.1) this.s.pt = Math.min(this.s.pt, 0.16);
      else if (this.me >= 0 && this.s.phase === PH.FINAL && !this.lift && this.canSkip() && this.t - Math.max(this.finAt, this.hornAt) > 1.2) this.endAt = Math.min(this.endAt, this.t + 0.17);
    };
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    if (o.net) {
      o.net.onMsg = (m) => this.onNet(m);
      o.net.onDrop = () => this.forfeit('them');
    }
    this.r.follow(0, 0, 0, true);
    if (o.rapid) this.deal();
    if (o.barrage) this.gate();
  }

  start() {
    this.last = performance.now();
    if (!this.quiet) {
      gameOn(true);
      this.o.audio.crowd(true, 0.25 + this.o.arena.crowd * 0.75);
      this.o.audio.music(this.o.gameMusic === false ? '' : 'game');
      const M = this.o.mouth;
      if (M)
        setTimeout(() => {
          if (this.done) return;
          const cv = document.createElement('canvas');
          portrait(cv, this.o.teams[1], M.who, false, false, 0.45, 'mug', [112, 112]);
          this.r.foe = { name: shortName(this.o.teams[1].roster[M.who].name).toUpperCase(), pic: cv };
        }, 500);
      if (this.mo && this.r.gl)
        setTimeout(() => {
          if (this.done) return;
          const cv = document.createElement('canvas');
          portrait(cv, this.o.teams[1], 5, false, false, 0.5, 'mask', [64, 64]);
          this.r.mask!.pic = cv;
        }, 800);
      this.o.audio.weather(this.o.arena.wx || '');
      const w = this.o.arena.wx && SKIES[this.o.arena.wx];
      if (w?.say && this.r.foCard) setTimeout(() => !this.done && !this.paused && this.o.audio.say(w.say), 700);
      // (a run game takes about this long, one with another)
      if (this.o.until !== undefined) this.r.gl?.later(this.o.until, 105);
      const st = this.r.gl?.storm;
      if (st)
        st.boom = (far) => {
          if (this.paused || this.done) return;
          this.o.audio.play('thunder', { vol: 1 - far * 0.62 });
          if (far < 0.35 && this.o.vibrate !== false) this.o.audio.buzz(35);
        };
    }
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    this.ctl.destroy();
    this.r.destroy();
    if (!this.quiet) {
      gameOn(false);
      this.o.audio.crowd(false);
      this.o.audio.weather('');
    }
    this.done = true;
  }

  setPaused(p: boolean) {
    // an online game can't stop for one player
    const was = this.paused;
    this.paused = p && this.o.mode !== 'host' && this.o.mode !== 'guest';
    this.last = performance.now();
    if (!this.quiet) gameOn(!this.paused);
    // coming back to live play: a beat to get the thumbs on the controls before the clock runs
    if (was && !this.paused && this.s.phase === PH.PLAY && !this.replay && !this.fight) {
      this.freeze = Math.max(this.freeze, 0.75);
      this.resumeT = 0.75;
    }
  }

  /** Walk away from the game. Online this hands the other side the win. */
  quit() {
    if (this.done) return;
    if (this.o.net) {
      this.o.net.send({ t: 'bye' });
      this.forfeit('me');
    } else this.finish({ quit: true });
  }

  private forfeit(who: 'me' | 'them') {
    if (this.done || this.result) return;
    // the horn already went: whoever leaves first is just heading for the results screen
    if (who === 'them' && this.s.phase === PH.FINAL) return this.finish({});
    this.finish({ forfeit: who });
  }

  /** A Clutch Moment has been decided: say so, let the moment breathe, then the results. */
  private callIt(v: Verdict | null) {
    if (!v) return;
    this.verdict = v;
    this.endAt = this.t + (v.won ? 3.2 : 2.3);
    const fx = this.r.fx;
    const n = v.stars.filter(Boolean).length;
    if (v.won) {
      fx.banner('CLUTCH!', '★'.repeat(n) + '☆'.repeat(3 - n) + '  ·  ' + v.why, '#ffd23f', '#111111', true, 3);
      if (!this.quiet) {
        this.o.audio.play('cheer');
        this.o.audio.say(n === 3 ? 'Three stars! Ice cold!' : 'Clutch!', true);
      }
    } else {
      fx.banner(v.why, 'SO CLOSE  ·  RUN IT BACK', '#b3261e', '#ffe14a', true, 2.3);
      if (!this.quiet) this.o.audio.play('lose');
    }
  }

  private finish(extra: Partial<MatchResult>) {
    if (this.result) return;
    const s = this.s;
    let winner = s.winner >= 0 ? s.winner : s.score[0] >= s.score[1] ? 0 : 1;
    if (extra.forfeit) winner = extra.forfeit === 'them' ? 0 : 1;
    this.result = { score: [s.score[0], s.score[1]], winner, me: 0, ts: s.ts, stats: s.stats, ot: s.q > 4, so: s.so && !s.cfg.shootout ? soTally(s) : undefined, fw: this.fw, x: this.feats, did: this.did, clutch: this.verdict ?? undefined, loot: this.loot?.n, clips: this.clips.length ? this.clips : undefined, mask: this.mo ? { i: this.mo.i, best: this.mo.best, off: !!this.mo.fly, got: !!this.mo.fly && this.mo.live, own: this.mo.own, need: this.mo.need } : undefined, dares: this.o.dares?.won ? { n: this.o.dares.won, cash: this.o.dares.cash } : undefined, grade: this.grade ? { at: this.grade.close(winner === 0), v: this.grade.v, ...this.grade.sheet() } : undefined, ...extra };
    const r = this.result;
    this.done = true;
    if (!this.quiet) gameOn(false);
    setTimeout(() => this.o.onEnd?.(r), 0);
  }

  // ---------------------------------------------------------------- net

  private onNet(m: any) {
    if (this.done) return;
    if (m.t === 'i' && this.o.mode === 'host') unpackInput(m.i, this.guestIn);
    else if (m.t === 's' && this.o.mode === 'guest') {
      unpack(this.s, m.d, true, 0.55);
      if (m.e && m.e.length) this.events(mirrorEvents(m.e));
      this.record();
      if (this.replay && this.s.phase !== PH.GOAL) this.endReplay();
    } else if (m.t === 'fin' && this.o.mode === 'guest') {
      this.s.ts = [m.ts[1], m.ts[0]];
      this.s.stats = [...m.stats.slice(6), ...m.stats.slice(0, 6)];
    } else if (m.t === 'bye') this.forfeit('them');
  }

  // ---------------------------------------------------------------- loop

  private record() {
    const s = this.s;
    const b = s.ball;
    const fly = this.mo?.fly;
    const mk = fly ? this.maskT(1) : undefined;
    this.frames.push({
      P: s.P.map((p) => ({ id: p.id, team: p.team, gk: p.gk, x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: fly && p.id === 11 ? facing(fly, dirOf(0), mk!, p.face) : p.face, st: p.st, stT: p.stT, run: p.run, charge: p.charge, stam: p.stam, lay: p.lay, set: p.set, air: p.air, fl: p.st === PS.DOWN ? this.r.gl?.fallen(p.id, this.t) : undefined, rm: this.r.gl?.rammed(p.id), sh: Math.max(0, this.fx.shootT[p.id]), bb: !!this.fx.btb[p.id], ht: Math.max(0, this.fx.hitT[p.id]), pa: Math.max(0, this.fx.passT[p.id]), pw: this.fx.passA[p.id], cg: Math.max(0, this.fx.catchT[p.id]), sp: Math.max(0, this.fx.scoopT[p.id]), fk: Math.max(0, this.fx.fakeT[p.id]), lf: this.fx.liftT[p.id], sk: this.r.gl?.rip[p.id], mk: p.id === 11 ? mk : undefined })),
      ball: { x: b.x, y: b.y, z: b.z, owner: b.owner, mode: b.mode, hot: b.hot, fromTeam: b.fromTeam, tgt: b.tgt, ...(b.mode === BM.SHOT ? { ty: b.ty, tz: b.tz, out: b.out } : null) },
    });
    if (this.frames.length > 200) {
      this.frames.shift();
      this.goalIdx--;
      if (this.potgPend) this.potgPend.idx--;
      if (this.clipPend) this.clipPend.idx--;
    }
  }

  /**
   * Screen input -> floor input. In the 3D view the camera looks up the floor, so "up" on the
   * stick is +x and "right" is +y. Also folds in the aim pad (thumb slid on the shoot button).
   */
  private toSim(raw: Input, dt: number): Input {
    const three = !!this.r.gl;
    const i: Input = three ? { ...raw, mx: -raw.my, my: raw.mx } : { ...raw };
    const s = this.s;
    const c = s.P[s.ctrl[0]];
    this.ctl.aimMode = this.me >= 0 && !!c && s.ball.owner === c.id && !this.fight && !this.ask;
    const a = this.ctl.aim();
    let ay = NaN;
    let az = NaN;
    const A = this.aimCur;
    const cl = (v: number) => Math.max(-1, Math.min(1, v));
    if (three && c && c.st === PS.LEAP) {
      // in the air it's left or right: the stick, or the thumb on SHOOT, whichever is doing the pointing
      A.on = false;
      if (a && Math.hypot(a.x, a.y) > 0.22) {
        ay = cl(a.x * 1.7);
        az = cl(a.y * 1.7);
      } else if (Math.abs(raw.mx) > 0.25) {
        ay = cl(raw.mx * 1.25);
        az = cl(-raw.my * 0.9 + 0.2);
      }
    } else if (three) {
      if (this.ctl.aimMode && raw.b && c) {
        // the spot starts on the open side and the thumb (or the stick, off touch) moves it from there
        if (!A.on) {
          A.on = true;
          A.by = A.y = bestAim(s, c) * 0.35;
          A.bz = A.z = 0.3;
        }
        if (a) {
          A.y = cl(A.by + a.x * 1.6);
          A.z = cl(A.bz + a.y * 1.6);
        } else if (!this.ctl.touchUsed) {
          A.y = cl(A.y + raw.mx * dt * 2.6);
          A.z = cl(A.z - raw.my * dt * 2.2);
        }
        ay = A.y;
        az = A.z;
      } else A.on = false;
    } else if (a && Math.hypot(a.x, a.y) > 0.2) ay = -a.y;
    // the shot goes on the frame the thumb lifts, so remember where it was pointing
    if (raw.b) this.aimKeep = { y: ay, z: az, t: this.t };
    else if (this.t - this.aimKeep.t < 0.2) {
      ay = this.aimKeep.y;
      az = this.aimKeep.z;
    }
    i.ay = ay;
    i.az = az;
    // tap a teammate to hit him: the stick points at him for a frame, then PASS
    const tp = this.ctl.takeTap();
    if (tp && c && s.ball.owner === c.id && s.phase === PH.PLAY && this.me >= 0 && !this.replay) {
      let best = -1;
      let bd = 64 * this.r.ui;
      for (const q of s.P) {
        if (q.team !== 0 || q.id === c.id || q.gk || q.st === PS.BOX) continue;
        const pr = this.r.pt(q.x, q.y, 3);
        const d = Math.hypot(pr[0] - tp.x, pr[1] - tp.y);
        if (d < bd) {
          bd = d;
          best = q.id;
        }
      }
      if (best >= 0) this.tapPass = { id: best, n: 3, from: c.id };
    }
    if (this.tapPass) {
      const q = s.P[this.tapPass.id];
      // only while the man who tapped still has it: once it's gone, it's gone
      if (q && c && c.id === this.tapPass.from && s.ball.owner === c.id) {
        const dx = q.x - c.x;
        const dy = q.y - c.y;
        const m = Math.hypot(dx, dy) || 1;
        i.mx = dx / m;
        i.my = dy / m;
        i.to = q.id;
        i.a = this.tapPass.n <= 2;
        this.tapPass.n--;
        if (this.tapPass.n <= 0) this.tapPass = null;
      } else this.tapPass = null;
    }
    return i;
  }

  /** The cups, when they're what you've come to look at. */
  cups: CupShow | null = null;
  /** Everybody in for the lift: him in the middle with it held to his chest, two on a knee, the rest at his shoulders, your own
   *  people behind them. The other lot have gone in. */
  private crewIn(cap: number) {
    const s = this.s;
    const run = [0, 1, 2, 3, 4].filter((k) => k !== cap);
    // (towards the lens, across the screen, how he takes it)
    const at: Record<number, [number, number, number]> = { [cap]: [0, -0.7, 1], [run[0]]: [-1.8, -4.2, 1], [run[1]]: [-1.8, 2.8, 0], [run[2]]: [0.5, -6.8, 2], [run[3]]: [0.2, 5.3, 2], 5: [-1.2, 8.7, 0] };
    const gl = this.r.gl;
    // (and nothing left lying about between them and the lens)
    if (this.loot) this.loot.list.length = 0;
    if (gl) gl.styles = {};
    for (const p of s.P) {
      const a = at[p.id];
      p.vx = p.vy = 0;
      p.charge = 0;
      p.lay = p.set = false;
      if (a) {
        // they face the far end, so the end you shoot at is behind them in the picture
        p.x = -a[0];
        p.y = a[1];
        p.face = Math.PI + a[1] * 0.045;
        p.st = PS.FREE;
        p.box = 0;
        if (gl) gl.styles![p.id] = a[2];
      } else {
        p.st = PS.BOX;
        p.box = 1e9;
        p.x = (p.team ? 14 : -14) + (p.team ? 1 : -1) * (p.id % 6) * 4;
        p.y = -HW - 3.5;
        p.face = Math.PI / 2;
      }
    }
    s.ball.mode = BM.DEAD;
    s.ball.owner = -1;
    s.ball.x = -60;
    s.ball.y = 20;
    s.ball.z = -6;
    s.lastScorer = cap;
    s.phase = PH.FINAL;
    s.ev.length = 0;
    this.hoist = cap;
    if (gl) {
      gl.hoist = cap;
      gl.up = 0;
    }
    this.snap();
  }
  private liftFrom = 0;
  private liftWipe = false;
  /** The lift: how long it's been going, and what's been done. */
  private lift: { t: number; cap: number; in: boolean; up: boolean; n: number } | null = null;
  private lifting(dt: number) {
    const q = this.lift!;
    const { fx, o } = this;
    const gl = this.r.gl;
    const was = q.t;
    q.t += dt;
    const at = (t: number) => was < t && q.t >= t;
    const T = o.teams[0];
    const belt = !!(o.trophy?.belt || o.hero?.cups?.belt);
    const L = prizeLook(gl?.cupLvl ?? o.trophy?.lvl ?? 2, belt);
    if (!q.in) {
      q.in = true;
      this.crewIn(q.cap);
      fx.banners.length = 0;
      fx.cheer[0] = 0.35;
      if (!q.up && !(this.cut && this.cut.gold)) {
        fx.flash = 0.9;
        fx.flashColor = '#ffffff';
      }
    }
    // it goes quiet; a drum under it, quicker and quicker
    if (q.t < 1.5) {
      if (at(0.35) || at(0.65) || at(0.9) || at(1.1) || at(1.25) || at(1.37)) fx.sound?.('thud', 0.35 + q.t * 0.35, 0.75 + q.t * 0.25);
      if (gl) gl.up = 0;
    } else if (gl) gl.up = Math.min(1, (q.t - 1.5) / 0.42);
    if (at(1.86)) {
      q.up = true;
      const cols = [L.glow, '#ffffff', T.c1, T.c2];
      fx.roar(0, 2);
      fx.flash = 0.5;
      fx.flashColor = '#fff6dc';
      fx.kick(0.8);
      fx.hype = 1;
      fx.snaps = 1;
      for (const y of [-11, 11]) fx.cannon(-2, y, -0.08, -y * 0.035, cols, 90);
      fx.wave(0, 0, 26, L.glow, 1.6, 0.7);
      fx.later(0.16, () => fx.wave(0, 0, 38, T.c1, 1.1, 0.8));
      fx.sound?.('horn', 0.7, 1);
      fx.sound?.('cheer', 1, 1);
      fx.sound?.('win', 0.8, 1);
      fx.glee = 1;
      this.rockets(9);
      this.skyT = this.t + 4.6;
      if (o.vibrate !== false) o.audio.buzz([80, 40, 80, 40, 160]);
      if (o.trophy) {
        o.audio.say(belt ? 'And the new champions! Hold it up!' : 'Champions! Lift it up!', true);
        fx.banner('CHAMPIONS!', `${o.trophy.name}  ·  ${T.abbr} ${this.s.score[0]} – ${this.s.score[1]} ${o.teams[1].abbr}`, '#ffd23f', T.c1, true, 5.4, true);
      }
    }
    if (q.up) {
      fx.hype = Math.max(fx.hype, 0.85);
      fx.cheer[0] = Math.max(fx.cheer[0], 0.8);
      fx.snaps += ((q.t < 5 ? 1 : 0.3) - fx.snaps) * Math.min(1, dt);
      q.n -= dt;
      if (this.t > this.skyT) {
        this.skyT = this.t + 1.6 + Math.random() * 1.8;
        fx.glee = 1;
        this.rockets(1 + Math.floor(Math.random() * 2));
      }
      if (q.n <= 0) {
        // paper keeps coming down on them
        q.n = q.t < 5 ? 0.5 : 2.6;
        fx.confetti(-2 + (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 22, [L.glow, '#ffffff', T.c1, T.c2], q.t < 5 ? 26 : 34);
      }
    }
  }
  /** Low in front of them, creeping in; then back and up with it as it goes over his head. */
  private liftCamera(dt: number) {
    const gl = this.r.gl;
    if (!gl || !this.lift) return;
    const t = this.lift.t;
    const k = t < 1.5 ? 0 : 1 - Math.exp(-(t - 1.5) * 2.6);
    const wide = this.r.W / this.r.H;
    // on a tall screen they need more room either side
    const room = Math.max(1, 1.95 / Math.max(1, wide));
    const d = (13.7 - Math.min(1.5, t) * 1.1 + k * 11.9) * room;
    const a = 0.17 - Math.min(1.5, t) * 0.1 - k * 0.05 + Math.sin(Math.max(0, t - 1.5) * 0.24) * 0.3 * k;
    const left = this.o.hero?.left ?? 0;
    // (up this close it's their faces you're looking at, and the lamps are all over their heads)
    gl.lamp = 0.8;
    gl.cheese = !!this.film;
    if (this.film) {
      // hold still: everybody in, elbows and all, and the flash goes off
      const q = 25.2 * Math.max(1, (this.film.w / this.film.h) / Math.max(0.6, wide));
      gl.camOverride = { e: [-q, 4.6, 1.5], c: [0, 5.3, 0.85] };
      gl.focus = [0, 5, 0];
      gl.lamp = 1.7;
      return;
    }
    const off = -left * wide * 0.65 * d;
    const h = 3.9 + k * 0.3;
    const e: V3 = [-Math.cos(a) * d - Math.sin(a) * off, h, Math.sin(a) * d - Math.cos(a) * off];
    // (on a menu there's a title along the top: leave it some sky)
    // (and the big men at the ends keep their heads)
    const c: V3 = [-Math.sin(a) * off, 5.65 + k * (this.o.hero ? 1.4 : 0.7), -Math.cos(a) * off];
    gl.camOverride = { e, c };
    gl.focus = [0, 5, 0];
    void dt;
  }
  /** Where a cup's reel meets the floor, on the glass (null if there's no 3D to put it in). */
  cupAt(i: number): [number, number] | null {
    const c = this.cups?.cups[i];
    if (!c || !this.r.gl) return null;
    const q = this.r.gl.project(c.x, c.y, 0, this.at3);
    return [q[0], q[1]];
  }
  private at3: number[] = [0, 0, 0];
  /** The team photo: everybody square on, cropped `w` by `h`, handed over once it's been drawn. */
  photo(w: number, h: number): Promise<HTMLCanvasElement | null> {
    if (!this.r.gl || !this.lift) return Promise.resolve(null);
    return new Promise((ok) => (this.film = { w, h, ok }));
  }
  private film: { w: number; h: number; ok: (c: HTMLCanvasElement | null) => void } | null = null;

  /** On to the results, once it's been up a moment. */
  private liftSkip() {
    if (this.lift && this.lift.t > 2.6 && this.o.mode === 'local' && this.endAt > this.t) this.endAt = this.t;
  }

  /** Him out front, two of the crew behind him, the rest sat down. Ball in his stick at home; spent, hands on his knees, after a loss. */
  private pose(id: number, mood: string) {
    const s = this.s;
    const back = [0, 1, 2, 3, 4].filter((k) => k !== id).slice(0, 2);
    // (-1 is nobody: the floor's for something else)
    const at: Record<number, [number, number, number]> = id < 0 ? {} : { [id]: [0, 0, 0.35] };
    const duo = this.o.hero?.duo;
    if (duo !== undefined) {
      // squared up to the other lot's best, each with two of his own at his back
      at[id] = [0, DUO, -0.42];
      at[6 + duo] = [0, -DUO, 0.42];
      back.forEach((k, n) => (at[k] = [-10 - n * 3, DUO + 1.8 + n * 5.4, -0.25]));
      [0, 1, 2, 3, 4].filter((k) => k !== duo).slice(0, 2).forEach((k, n) => (at[6 + k] = [-10 - n * 3, -DUO - 1.8 - n * 5.4, 0.25]));
    } else if (id >= 0 && !this.o.hero?.cups && !this.o.hero?.solo) {
      // (stood with the sky behind them, there's writing down the other side)
      const sky = this.o.hero?.back;
      at[back[0]] = sky ? [-13, 9.5, 0.1] : [-13, -9, 0.5];
      at[back[1]] = sky ? [-19, 15.5, 0.3] : [-15, 8, 0.1];
    }
    for (const p of s.P) {
      const a = at[p.id];
      p.vx = p.vy = 0;
      if (a) {
        [p.x, p.y, p.face] = this.o.hero?.back ? [-a[0], -a[1], a[2] + Math.PI] : a;
        p.st = PS.FREE;
        p.box = 0;
      } else {
        p.st = PS.BOX;
        p.box = 1e9;
        p.x = (p.team ? 14 : -14) + (p.team ? 1 : -1) * (p.id % 6) * 4;
        p.y = -HW - 3.5;
        p.face = Math.PI / 2;
      }
    }
    if (mood === 'home' && id >= 0) setOwner(s, id);
    else {
      s.ball.mode = BM.DEAD;
      // everybody watches the ball: leave it out past the lens
      s.ball.x = this.o.hero?.back ? -60 : 60;
      s.ball.y = this.o.hero?.back ? -26 : 26;
      s.ball.z = -6;
    }
    if (mood === 'loss') for (const p of s.P) p.stam = 0.1;
    if (mood === 'win') this.showT = -0.4;
    s.phase = PH.PLAY;
    s.lastScorer = id;
    s.ev.length = 0;
  }

  /** The gear bag, and where the camera is between it (0) and him (1). */
  bag: BagShow | null = null;
  private camK = 1;
  private camTo = 1;
  /** Look at the bag, or at him. */
  lookAt(him: boolean) {
    this.camTo = him ? 1 : 0;
  }
  /** Another one. (-1's THE DROP: a crate) */
  nextBag(tier: number) {
    if (!this.r.gl) return;
    this.bag = this.r.gl.bag = tier < 0 ? new DropShow(this.fx) : new BagShow(this.fx, tier);
    this.r.gl.float = null;
    this.orbit = false;
    this.lookAt(false);
  }
  /** Dress him in all of it, quietly. */
  wears(w: { roster?: PlayerDef[]; cut: number; lid: number; mask?: number; head?: string; ball?: string; trail?: string }) {
    const gl = this.r.gl;
    this.orbit = false;
    this.o.teams[0].cut = w.cut;
    this.o.teams[0].lid = w.lid;
    this.o.teams[0].mask = w.mask;
    gl?.paintMasks();
    if (w.roster) this.o.teams[0].roster = w.roster;
    if (!gl) return;
    gl.float = null;
    gl.head = headById(w.head);
    gl.ball = ballById(w.ball);
    this.r.trail = gl.trail = trailById(w.trail);
  }
  /** Show him in something: put it on him, or set it going. */
  private orbit = false;
  private orbitT = 0;
  tryOn(k: GearKind, id: string) {
    const gl = this.r.gl;
    const T = this.o.teams[0];
    const h = this.o.hero;
    this.orbit = false;
    if (!gl || !h) return;
    gl.float = null;
    if (k === 'cut') T.cut = +id;
    else if (k === 'lid') {
      T.lid = +id;
      this.looks(putOn(T.roster[h.id].look, 'top', String(TOP.LID)));
    } else if (k === 'mask') {
      T.mask = +id;
      gl.paintMasks();
      gl.popT = 0.3;
    } else if (k === 'top' || k === 'face') this.looks(putOn(T.roster[h.id].look, k, id));
    else if (k === 'head') gl.head = headById(id);
    else if (k === 'ball') {
      gl.ball = ballById(id);
      gl.float = { x: 3.6, y: -2.1, z: 5.2, r: 0.85 };
    } else if (k === 'trail') {
      this.r.trail = gl.trail = trailById(id);
      this.orbit = true;
    } else {
      const f = this.s.P[h.id];
      const v = gl.viewDir();
      this.fx.hype = 0.8;
      if (id === 'std') this.fx.confetti(f.x - 4, f.y, [T.c1, T.c2, '#ffffff', '#ffe14a'], 80);
      else {
        blastAt(this.fx, id, f.x - 13, f.y, 1, [T.c1, T.c2]);
        this.fx.later(0.35, () => blastShow(this.fx, id, f.x, f.y, v[0], v[1], [T.c1, T.c2]));
      }
    }
  }

  /** Him with a different look, for as long as he's stood there: a little pop as it goes on. */
  looks(l: Look, pop = true) {
    const T = this.o.teams[0];
    const id = this.o.hero!.id;
    T.roster = T.roster.map((p, i) => (i === id ? { ...p, look: l } : p));
    if (pop && this.r.gl) this.r.gl.popT = 0.3;
  }
  /** The camera right up at his face (the mirror), or back where it was. */
  private nearTo = 0;
  private nearK = 0;
  private upK = -1;
  mirror(on: boolean, quick = false) {
    this.nearTo = on ? 1 : 0;
    if (quick) this.nearK = this.nearTo;
    if (on) this.showT = Math.max(this.showT, 3);
  }

  /** Fireworks where the camera's looking (paper, under a roof). */
  private rockets(n: number) {
    const gl = this.r.gl;
    const f = this.lift ? { x: 0, y: 0 } : this.s.P[this.o.hero ? this.o.hero.id : this.s.lastScorer];
    if (!gl || !f) return;
    const v = gl.viewDir(this.o.hero || this.lift ? undefined : f, 1.2);
    const { c1, c2 } = this.r.kits[0];
    // their colours, and a gold one: nothing white or black, which don't look like anything up there
    const dyed = [c1, c2].filter((c) => {
      const q = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      return Math.max(...q) - Math.min(...q) > 60;
    });
    const roof = this.o.arena.backdrop === 'tunnel' || this.o.arena.backdrop === 'stands';
    skyShow(this.fx, f.x, f.y, v[0], v[1], roof ? [c1, c2, '#ffe14a'] : [...dyed, ...dyed, '#ffb52e', '#ff4a5e'], n, roof);
  }
  /** You've won: fireworks behind them, a paper cannon either side of the pile, and whatever the month rains down. */
  private paper() {
    this.rockets(8);
    const gl = this.r.gl;
    const f = this.s.P[this.s.lastScorer];
    if (!gl || !f || f.team !== 0) return;
    const [vx, vy] = gl.viewDir(f, 1.2);
    const { c1, c2 } = this.r.kits[0];
    for (const k of [-1, 1])
      this.fx.later(0.12 + (k + 1) * 0.16, () => {
        this.fx.cannon(f.x + vx * 4 - vy * 11 * k, f.y + vy * 4 + vx * 11 * k, vy * 0.3 * k, -vx * 0.3 * k, [c1, c2, '#ffffff', '#ffe14a'], 80);
        this.o.audio.play('hit', { vol: 0.35, rate: 1.7 });
      });
    const M = gl.mon;
    if (M) this.fx.later(0.8, () => shower(this.fx, M, f.x, f.y, 30));
  }
  private skyT = 0.6;

  /** Him doing his celebration (a tap on the home screen, or every so often on his own). */
  show() {
    this.showT = 0;
  }
  private shelfY = NaN;
  private heroCam(dt: number) {
    const gl = this.r.gl;
    const { id, mood } = this.o.hero!;
    const p = this.s.P[id];
    if (this.lift) {
      this.lifting(dt);
      this.liftCamera(dt);
      return;
    }
    const q = this.cups;
    q?.tick(dt);
    if (q?.mode === 'shelf' && gl) {
      // square on to the four of them, leaning towards the one you've picked
      const want = q.cups[q.sel].y;
      this.shelfY = Number.isNaN(this.shelfY) ? want : this.shelfY + (want - this.shelfY) * Math.min(1, dt * 3.4);
      const wide = this.r.W / this.r.H;
      // (a short screen: what's along the bottom's a bigger part of it, so they stand further off, and higher up)
      const short = Math.max(0, (this.r.inn.b + 67) / this.r.H - 0.18);
      const d = (21.5 * Math.max(0.82, 2.05 / wide) - q.heat * 0.7) * (1 + short * 2);
      const y = this.shelfY;
      gl.camOverride = { e: [d, 6.1 + Math.sin(this.t * 0.3) * 0.12, y * 0.34 + Math.sin(this.t * 0.21) * 0.5], c: [0, 1.75 - short * 9, y * 0.13] };
      gl.focus = [0, 4, y];
      return;
    }
    if (mood === 'win' && this.t > this.skyT) {
      this.skyT = this.t + 1.5 + Math.random() * 1.6;
      this.fx.glee = 1;
      this.rockets(1 + Math.floor(Math.random() * 2));
    }
    if (this.o.hero!.still) return this.stillCam();
    if (this.o.hero!.duo !== undefined) return this.duoCam(dt);
    // a turn now and then
    if (!this.nearTo) this.showT += dt;
    const on = mood !== 'loss' && this.showT > 0 && this.showT < 2.4;
    if (on && p.st === PS.FREE) p.st = PS.CELEB;
    else if (!on && p.st === PS.CELEB) p.st = PS.FREE;
    if (this.showT > (mood === 'win' ? 5 : 16)) this.showT = 0;
    if (!gl) return;
    // tall screens stand further back; wide ones put him right of the menu
    const wide = Math.min(2.3, Math.max(1.2, this.r.W / this.r.H));
    const sky = !!this.o.hero!.back;
    const a = sky ? Math.PI + 0.1 + Math.sin(this.t * 0.22) * 0.05 : 0.42 + Math.sin(this.t * 0.22) * 0.16;
    const back = this.o.hero!.far ?? 0;
    const big = (this.s.cfg.house?.head ?? 1) - 1;
    // (and far enough off to have the whole of a beach ball in, up there on his stick)
    const high = Math.max(0, (this.s.cfg.house?.ball ?? 1) - 1.5);
    const d = 19 + Math.sin(this.t * 0.17) * 0.8 + (2.3 - wide) * 5 + back + big * 2.6 + high * 1.7;
    const sx = Math.sin(a);
    const cx = Math.cos(a);
    const h = this.o.hero!;
    if (h.to !== undefined && h.left !== undefined) {
      h.left += (h.to - h.left) * Math.min(1, dt * 5);
      if (Math.abs(h.to - h.left) < 0.0004) h.left = h.to;
    }
    const L = h.left;
    const off = L !== undefined ? L * (this.r.W / this.r.H) * 0.65 * d : this.o.hero!.off ?? 0.55;
    const e: V3 = [p.x + cx * d + sx * off, (sky ? 1.9 : 3.9) + Math.sin(this.t * 0.13) * (sky ? 0.15 : 0.4), p.y + sx * d - cx * off];
    // (dressing him up: he stands a little lower, clear of the title)
    // (stood further back, there's something along the bottom to keep his feet out of)
    const c: V3 = [p.x + sx * off, sky ? 5.5 : back ? 2.9 : this.o.hero!.solo || q ? 4.8 : 4.2, p.y - cx * off];
    // (a big man in a tall hat, or anybody on a night of enormous heads: look up a little)
    const lk = this.o.teams[0].roster[id]?.look;
    const up = Math.max(0, 1.2 * (lk?.build ?? 1) * (6.1 + big * 1.5 + (id === 5 ? 0 : TOPS[lk?.top ?? 0]?.high ?? 0) * (1 + big)) - 8.5) * 0.8;
    this.upK = this.upK < 0 ? up : this.upK + (up - this.upK) * Math.min(1, dt * 5);
    c[1] += this.upK + high * 0.75;
    if (gl.float) {
      gl.spin.turn([0.2, 0.96, 0.2], dt * 0.9);
      gl.float.z = 5.1 + Math.sin(this.t * 1.7) * 0.2;
    }
    // the month's own thing, behind his shoulder (when there's nothing else stood there)
    if (gl.monthly) {
      const s = Math.sin(0.42);
      const k = Math.cos(0.42);
      const [w, z] = h.beside ?? (h.solo ? [7.1, 6.5] : [5, 8]);
      const x = p.x - s * w - k * z;
      const y = p.y + k * w - s * z;
      // (not in the net, when he's a goalie stood in front of it)
      const net = Math.abs(Math.abs(x) - GOAL_X) < 9 && Math.abs(y) < 7.5;
      gl.monthly.home = q || this.bag || sky || net ? null : { x, y, f: 0.12, k: h.solo ? 0.62 : 0.7 };
    }
    const near = (this.nearK += (this.nearTo - this.nearK) * Math.min(1, dt * 5));
    if (near > 0.001) {
      // head and shoulders, turning a little each way so you see the sides of it
      // (a goalie's a size up, and he may have horns on)
      const gk = id === 5;
      const S = 1.2 * (this.o.teams[0].roster[id]?.look.build ?? 1) * (gk ? 1.08 : 1);
      const nd = (gk ? 8.8 : 7.6) * S;
      const n2 = L !== undefined ? L * (this.r.W / this.r.H) * 0.65 * nd : 0;
      const w = 0.12;
      const ne: V3 = [p.x + Math.cos(w) * nd + Math.sin(w) * n2, (gk ? 6.6 : 6.8) * S, p.y + Math.sin(w) * nd - Math.cos(w) * n2];
      const nc: V3 = [p.x + Math.sin(w) * n2, (gk ? 6.2 : 6.32) * S, p.y - Math.cos(w) * n2];
      for (let i = 0; i < 3; i++) {
        e[i] += (ne[i] - e[i]) * near;
        c[i] += (nc[i] - c[i]) * near;
      }
      if (this.nearTo) p.face = 0.12 + Math.sin(this.t * 0.7) * 0.62;
    }
    gl.mirror = near > 0.5;
    const b = this.bag;
    if (b) {
      b.tick(dt);
      this.camK += Math.sign(this.camTo - this.camK) * Math.min(Math.abs(this.camTo - this.camK), dt * 1.9);
      const k = this.camK * this.camK * (3 - 2 * this.camK);
      // down low in front of it, a touch closer every time it's thumped
      const q = 13.2 - Math.min(1.6, Math.abs(b.sq) * 2.4 + b.heat * 1.2);
      const w = 0.24 + Math.sin(this.t * 0.4) * 0.05;
      const be: V3 = [b.x + Math.cos(w) * q, 3.1, b.y + Math.sin(w) * q];
      const bc: V3 = [b.x, 2.75 + b.z * 0.1, b.y];
      for (let i = 0; i < 3; i++) {
        e[i] = be[i] + (e[i] - be[i]) * k;
        c[i] = bc[i] + (c[i] - bc[i]) * k;
      }
    }
    gl.camOverride = { e, c };
    gl.lamp = (mood === 'loss' ? 0.45 : 0.85) * (b ? this.camK : 1);
    gl.focus = b && this.camK < 0.5 ? [b.x, 1.2, b.y] : near > 0.4 ? [p.x + 0.6, 6.4, p.y] : null;
  }
  /** What the man who's up decides in a shootout: 1 = if it goes your way you've won it, -1 = if it doesn't you've lost it. */
  private stake(): number {
    const ours = this.s.so?.t === 0;
    return soSettled(this.s, ours ? 1 : 0) ? 1 : soSettled(this.s, ours ? 0 : 1) ? -1 : 0;
  }
  /** A situation, held just as it starts, with the camera drifting round it. */
  private stillCam() {
    const gl = this.r.gl;
    if (!gl) return;
    const s = this.s;
    const wide = this.r.W / this.r.H;
    const at = s.ps ? s.P[s.ps.p] : null;
    // which end it's all happening at (the draw's in the middle)
    const end = s.phase === PH.FACEOFF ? 0 : at ? 1 : s.poss === 1 ? -1 : 1;
    const w = Math.sin(this.t * 0.13) * (at ? 0.2 : end ? 0.42 : 0.9) + (at ? 0.16 : end ? 0.1 : 0.6);
    // (one man and a goalie: stood at his shoulder, looking down the barrel)
    const [cx, d, up] = at ? [at.x + 15, 36, 10] : end ? [end * 68, 47, 19.5] : [0, 33, 11];
    const fx = Math.cos(w) * (end || 1);
    const fy = Math.sin(w);
    // (the briefing's down the left: everything sits right of the middle)
    const off = (this.o.hero!.left ?? 0) * wide * 0.65 * d;
    const rx = -fy * off;
    const ry = fx * off;
    gl.camOverride = { e: [cx - fx * d + rx, up, -fy * d + ry], c: [cx + rx, 1.6, ry] };
    gl.focus = null;
  }
  /** Two captains toe to toe: a new one jogs in from the side and plants. */
  private inT: [number, number] = [9, 9];
  private duoCam(dt: number) {
    const gl = this.r.gl;
    const { id, duo } = this.o.hero!;
    const n = 0.55;
    for (const t of [0, 1]) {
      const p = this.s.P[t ? 6 + duo! : id];
      const sd = t ? -1 : 1;
      const was = this.inT[t];
      if (was > n + 1) continue;
      const k = Math.min(1, (this.inT[t] += dt) / n);
      const far = 1 - k;
      p.x = -far * far * 3;
      p.y = sd * (DUO + far * far * 7.5);
      p.vy = k < 1 ? (-sd * 2 * far * 7.5) / n : 0;
      p.vx = k < 1 ? (2 * far * 3) / n : 0;
      // (eyes where he's going, then round to the lens)
      p.face = sd * -(0.42 + Math.min(1, far * 1.7) * 0.9);
      if (was < n && k >= 1) {
        this.fx.dust(p.x + 0.3, p.y, 5, this.o.arena.dust);
        this.o.audio.play('thud', { vol: 0.35, rate: 1.25 });
      }
    }
    if (!gl) return;
    const wide = this.r.W / this.r.H;
    const far = this.o.hero!.far ?? 0;
    const d = (18.8 + far) * Math.max(1, 2.05 / wide);
    const off = -(this.o.hero!.left ?? 0) * wide * 0.65 * d;
    const up = far ? 2.7 : 3.3;
    gl.camOverride = { e: [d, 3.1 + Math.sin(this.t * 0.31) * 0.15, Math.sin(this.t * 0.23) * 1.1 + off], c: [0, up, off] };
    gl.focus = [0, 4, 0];
  }
  /** Somebody else stands in on one side: his crew, his kit, and he comes jogging in. */
  swapTeam(t: 0 | 1, team: TeamDef, idx: number) {
    const o = this.o;
    o.teams = t ? [o.teams[0], team] : [team, o.teams[1]];
    this.r.rekit(o.teams);
    if (t) o.hero!.duo = idx;
    else o.hero!.id = idx;
    this.pose(o.hero!.id, 'home');
    this.inT[t] = 0;
    this.duoCam(0);
  }

  /** The same crew with something about it changed: colours, a name, a number. */
  redress(team: TeamDef) {
    this.o.teams = [team, this.o.teams[1]];
    this.r.rekit(this.o.teams);
  }

  /** Somebody else up against you. */
  against(team: TeamDef) {
    this.o.teams = [this.o.teams[0], team];
    this.r.rekit(this.o.teams);
  }

  /** Somebody else has got the phone: his crew, and whatever they play with. */
  handTo(team: TeamDef, gear: Pick<MatchOpts, 'celly' | 'trail' | 'head' | 'ball' | 'blast'>) {
    Object.assign(this.o, gear);
    this.redress(team);
    const gl = this.r.gl;
    this.r.trail = trailById(gear.trail);
    if (!gl) return;
    gl.trail = this.r.trail;
    gl.celly = gear.celly || 'mix';
    gl.head = headById(gear.head);
    gl.ball = ballById(gear.ball);
  }

  /** His celebration, right now. */
  celly(id: string) {
    if (this.r.gl) {
      this.r.gl.celly = id;
      this.r.gl.float = null;
    }
    this.orbit = false;
    this.showT = 0;
  }
  /** Somebody else's turn in front of the camera. */
  swapHero(id: number) {
    this.o.hero!.id = id;
    this.pose(id, this.o.hero!.mood);
    this.showT = 0;
  }

  /** A ball going round and round him, so you can see what it leaves behind it. */
  private flyRound(v: RView, dt: number) {
    const p = this.s.P[this.o.hero!.id];
    this.orbitT += dt;
    const at = (t: number) => ({ x: p.x + Math.cos(t * 4.6) * 5.4, y: p.y + Math.sin(t * 4.6) * 5.4, z: 4.3 + Math.sin(t * 2.9) * 2.1, hot: false });
    const T = this.orbitT;
    v.ball = { ...v.ball, ...at(T), mode: BM.SHOT, owner: -1, fromTeam: 0 } as RView['ball'];
    v.tail = Array.from({ length: 16 }, (_, i) => at(T - (16 - i) * 0.036));
  }

  /** For the pause menu: the third star, and how far along it is. */
  get job(): { text: string; at: string; done: boolean } | null {
    const j = this.o.job;
    if (!j) return null;
    const n = this.jobN ?? 0;
    const done = !!j.had || (!j.hold && !j.swing && n >= j.need);
    return { text: j.text, at: done ? 'DONE' : j.swing ? (n > 0 ? `+${n}` : `${n}`) : j.hold ? (n > j.need ? 'GONE' : j.need ? `${n} SO FAR` : 'STILL ON') : `${n}/${j.need}`, done };
  }
  /** That job: where it's got to, whenever it moves. */
  private jobN: number | null = null;
  private jobbed() {
    const j = this.o.job!;
    const n = j.n(this.s, this.feats);
    const was = this.jobN;
    if (n === was) return;
    this.jobN = n;
    if (j.had || (was === null && n === 0)) return;
    const r = this.r;
    const at = (k: 'up' | 'won' | 'lost') => (r.jobAt = { t: this.t, k, n, j });
    if (j.swing) at('up');
    else if (j.hold) {
      if ((was ?? 0) > j.need) return;
      at(n > j.need ? 'lost' : 'up');
    } else if ((was ?? 0) >= j.need) return;
    else if (n >= j.need) {
      at('won');
      this.o.audio.play('grit', { vol: 0.8, rate: 1.25 });
      this.o.audio.play('cheer', { vol: 0.7 });
      this.fx.hype = Math.min(1, this.fx.hype + 0.4);
      if (this.o.vibrate !== false) this.o.audio.buzz([20, 30, 20, 30, 60]);
    } else if (j.need <= 5 || n % 5 === 0 || j.need - n <= 3) at('up');
  }

  /** A dare called, moved along, pulled off or let go. */
  private dared(n: DareNews | null) {
    if (!n) return;
    const a = this.o.audio;
    const r = this.r;
    if (n.k === 'new') {
      r.dareAt = { t: this.t, k: 'new', d: n.d };
      a.play('ready', { vol: 0.8 });
      a.say(n.d.say, true);
    } else if (n.k === 'up') {
      r.dareAt = { t: this.t, k: 'up', d: n.d };
      a.play('tick', { vol: 0.9 });
    } else {
      r.dareAt = { t: this.t, k: n.k, d: n.d };
      if (n.k === 'won') {
        addGrit(this.s, 0, 0.3);
        a.play('cash');
        a.play('cheer', { vol: 0.6 });
        this.fx.hype = Math.min(1, this.fx.hype + 0.4);
        if (this.o.vibrate !== false) a.buzz([25, 30, 50]);
      }
    }
  }

  /** The floor's been laid out for something else: nothing carries over, and the camera's already there. */
  cutTo() {
    this.fx.flash = 0.35;
    this.fx.flashColor = '#0c0d10';
    this.fx.banners.length = this.fx.parts.length = this.fx.pops.length = this.fx.flares.length = 0;
    this.fx.glee = 0;
    this.flarePend = null;
    this.prev.ok = false;
    this.slow = this.freeze = this.hang = this.acc = 0;
    this.frames.length = 0;
    this.ctlA = 1;
    this.lead = { x: 0, y: 0 };
    const s = this.s;
    const bt = ballTeam(s);
    this.r.follow(s.ball.x + (bt >= 0 ? dirOf(bt) * 8 : 0), s.ball.y * 0.92, 0, true, s.phase === PH.FACEOFF ? 4 : this.o.rapid && this.r.gl ? 7 : this.front ? 8 : bt === 1 ? 1 : 0);
  }

  /** RAPID FIRE: a fresh set of chances, and its own glass to read. */
  private deal() {
    const q = this.o.rapid!;
    const hud = (this.r.rapid = new RapidHud(q.run));
    hud.best = q.best;
    hud.who = q.who || '';
    hud.you = q.you;
    hud.onPast = (name) => {
      // a medal's worth, or the best there's been
      const a = this.o.audio;
      a.play('grit', { vol: 0.8, rate: 1.2 });
      a.play('cheer', { vol: 0.8 });
      this.fx.hype = 1;
      if (this.o.vibrate !== false) a.buzz([25, 30, 60]);
      a.say(name ? `${name}!` : 'That is a new best!', true);
    };
    this.dealt(q.run);
  }
  /** The next one's laid out: straight there, and a beat to look at it. */
  private dealt(R: Rapid) {
    const f = this.fx.flash;
    this.cutTo();
    // (a blink, not a blackout: there's one of these every other second)
    this.fx.flash = Math.max(0.22, f * 0.5);
    for (const n of R.notes) {
      this.r.rapid!.note(n, this.t);
      if (n.k === 'look') this.freeze = n.hold;
    }
    this.o.audio.play(R.gold ? 'ready' : 'whiff', { vol: R.gold ? 0.9 : 0.55, rate: R.gold ? 1.3 : 0.8 });
    if (R.n === 1) this.o.audio.play('whistle', { vol: 0.8 });
  }
  /** RAPID FIRE: what the last tick was worth. */
  private rush(R: Rapid) {
    const n = R.cuts;
    const notes = R.see(this.s);
    if (R.cuts !== n) return this.dealt(R);
    const a = this.o.audio;
    const buzz = (ms: number | number[]) => this.o.vibrate !== false && a.buzz(ms);
    for (const q of notes) {
      this.r.rapid!.note(q, this.t);
      if (q.k === 'goal') {
        // every one in a row rings a note higher
        a.play('cash', { vol: 0.75, rate: 0.9 + Math.min(12, R.row) * 0.055 });
        if (q.gold || q.last) a.play('cheer', { vol: 1 });
        if (Math.random() < 0.3) a.say(goalSay(q.tags.some(([n]) => n === 'TOP CORNER') ? 'TOP CORNER' : ''));
      } else if (q.k === 'up') {
        a.play('grit', { vol: 0.7, rate: 0.9 + q.mult * 0.08 });
        this.fx.roar(0, 1);
        this.fx.zoomKick = 1.4;
        buzz([20, 25, 70]);
      } else if (q.k === 'miss') {
        a.play('whiff', { vol: 0.7, rate: 0.7 });
        if (q.lost > 1) {
          a.play('ooh', { vol: 0.8 });
          this.fx.kick(0.5);
          buzz(60);
        }
      } else if (q.k === 'tick') {
        a.play('tick', { vol: 0.9, rate: 1 + (5 - q.v) * 0.07 });
        buzz(8);
      } else if (q.k === 'last') {
        a.play('ready', { vol: 1 });
        this.slow = 0.25;
        this.slowK = 0.4;
      } else if (q.k === 'horn') {
        a.play('buzzer', { vol: 0.9 });
        a.play('cheer', { vol: 0.7 });
        buzz([80, 40, 120]);
        this.endAt = this.t + 1.15;
        this.freeze = 9;
      }
    }
  }
  /** It's in, and there's another one coming: the net and a roar, but no banner, no replay and nobody hanging about. */
  private netted() {
    const { fx } = this;
    const a = this.o.audio;
    const kit = this.r.kits[0];
    const n = Math.min(10, this.o.rapid!.run.row);
    a.play('net');
    a.play('cheer', { vol: 0.45 + n * 0.04 });
    fx.flash = 0.35;
    fx.flashColor = kit.c1;
    fx.kick(0.7);
    fx.hype = Math.min(1, 0.55 + n * 0.05);
    fx.glee = 1;
    fx.roar(0, 0.7 + n * 0.04);
    fx.net[1] = 1;
    fx.zoomKick = 1;
    fx.confetti(GOAL_X - 3, 0, [kit.c1, kit.c2, '#ffffff', '#ffe14a'], 26 + n * 6);
    this.slow = 0.14;
    this.slowK = 0.35;
    if (this.o.vibrate !== false) a.buzz([30, 25, 55]);
  }
  /** BARRAGE: what's going on in front of the net, in and round it. */
  front: NetFront | null = null;
  /** BARRAGE: in behind the cage, with its own glass to read and the whole of it to put a thumb on. */
  private gate() {
    const q = this.o.barrage!;
    const R = q.run;
    const front = (this.front = new NetFront(R, this.fx, q.six?.face));
    if (this.r.gl) this.r.gl.front = front;
    const hud = (this.r.barrage = R instanceof SixNet ? new SixHud(R, front) : new BarrageHud(R, front));
    hud.best = q.best;
    hud.who = q.who || '';
    hud.you = q.you;
    hud.onPast = (name) => {
      const a = this.o.audio;
      a.play('grit', { vol: 0.8, rate: 1.2 });
      a.play('cheer', { vol: 0.8 });
      this.fx.hype = 1;
      if (this.o.vibrate !== false) a.buzz([25, 30, 60]);
      a.say(name ? `${name}!` : 'That is a new best!', true);
    };
    this.ctl.whole = {
      near: (x, y) =>
        R.rings.some((o) => {
          const [px, py] = front.view.toGlass(o.y, o.z);
          return !o.hot && Math.hypot(px - x, py - y) < 62 * this.r.ui;
        }),
    };
    this.ctl.moved = false;
    front.sync(this.r.W, this.r.H, 0, 1, () => undefined);
    this.cutTo();
    for (const n of R.notes.slice()) this.stopped(n, R);
  }
  /** Where the thumb would have his stick: across, and up. Nobody touching anything: nowhere. */
  paw = (): [number, number] | null => {
    const h = this.ctl.hand();
    if (!h) return null;
    if (h.at) return this.front!.view.toMouth(h.at[0], h.at[1]);
    return [REST[0] + h.x * 3.7, REST[1] + h.y * (h.y > 0 ? 2.6 : 2)];
  };
  /** BARRAGE: something came of the last tick. */
  private stopped(n: SaveNote, R: Barrage) {
    const { fx } = this;
    const a = this.o.audio;
    const front = this.front!;
    const s = this.s;
    const buzz = (ms: number | number[]) => this.o.vibrate !== false && a.buzz(ms);
    this.r.barrage!.note(n, this.t);
    const six = this.o.barrage!.six;
    if (six) {
      six.on(n);
      // five in, and the last of them's on its way
      if (six.face && n.k === 'shoot' && R.goals === R.total - 1 && R.done === R.total - 1) {
        this.slow = 0.95;
        this.slowK = 0.38;
        fx.zoomKick = 1;
        this.o.audio.play('grit', { vol: 0.6, rate: 0.7 });
      }
      // (from in net it all sounds the way it does in there)
      if (n.k === 'wave' || n.k === 'over' || (six.face && (n.k === 'save' || n.k === 'goal' || n.k === 'boom'))) return this.sixth(n, R);
    }
    if (n.k === 'wave') {
      this.r.gl?.later(n.hr, 2);
      a.play('whistle', { vol: n.n > 1 ? 0.5 : 0.8 });
      if (n.n > 1) a.play('cheer', { vol: 0.35 });
    } else if (n.k === 'ring') {
      // each one has its own note: up top high, down low low, and a hot one's sour
      if (n.q.hot) a.play('ready', { vol: 0.45, rate: 0.55 });
      else a.play('tick', { vol: 0.5, rate: 0.72 + n.q.z * 0.17 });
    } else if (n.k === 'pass') {
      const [p, q] = [s.P[n.q.via!], s.P[n.q.by]];
      fx.passT[p.id] = PASS_T;
      fx.passA[p.id] = Math.atan2(q.y - p.y, q.x - p.x);
      a.play('pass', { vol: 0.55 });
    } else if (n.k === 'shoot') {
      fx.shootT[n.q.by] = RIP_T;
      a.play(n.q.last || n.q.hot ? 'rip' : 'shot', { vol: 0.6 + (n.q.by > 7 ? 0.15 : 0) });
      if (n.q.hot) a.play('whiff', { vol: 0.6, rate: 0.6 });
    } else if (n.k === 'lie') {
      fx.fakeT[n.q.by] = FAKE_T;
      a.play('whiff', { vol: 0.65, rate: 1.25 });
    } else if (n.k === 'leap') a.play('dodge', { vol: 0.6 });
    else if (n.k === 'save') {
      const { q, how } = n;
      const best = n.robbed || !!q.last;
      const row = Math.min(18, R.row);
      if (how === 'left') {
        fx.net[0] = 0.5;
        a.play('net', { vol: 0.6 });
        a.play('confirm', { vol: 0.5 });
      } else {
        a.play(how === 'catch' ? 'catch' : 'save', { vol: 1 });
        if (how !== 'catch') a.play('thud', { vol: 0.4 });
        if (how === 'tips') a.play('ooh', { vol: 0.8 });
        buzz(how === 'catch' ? 16 : 11);
        fx.sparks(-86, q.y, q.z, how === 'catch' ? 7 : 12, q.gold ? '#ffd23f' : '#fff3c4', how === 'catch' ? 14 : 22);
        if (how !== 'catch') front.rattle();
      }
      // every one in a row rings a note higher
      a.play('cash', { vol: 0.34, rate: 0.8 + row * 0.045 });
      fx.hype = Math.min(1, Math.max(fx.hype, 0.2 + n.mult * 0.13 + (best ? 0.25 : 0)));
      if (best || q.k === 'reb') {
        fx.roar(0, 0.9);
        a.play('cheer', { vol: 0.75 });
        fx.zoomKick = 1;
        fx.kick(0.4);
        buzz([18, 24, 42]);
        this.slow = 0.3;
        this.slowK = 0.38;
        if (Math.random() < 0.6) a.say(pick(ROBBED_SAY));
      } else if (n.mult > 2) fx.roar(0, 0.3 + n.mult * 0.08);
      if (q.gold) a.play('ready', { vol: 0.9, rate: 1.3 });
    } else if (n.k === 'goal' || n.k === 'boom') {
      fx.net[0] = 1;
      fx.kick(n.k === 'boom' ? 1.1 : 0.8);
      fx.roar(1, 0.8);
      fx.hype = Math.min(fx.hype, 0.25);
      a.play('net');
      a.play('buzzer', { vol: 0.4 });
      a.play('ooh', { vol: 0.9 });
      if (n.which >= 0) {
        front.knock(n.which);
        a.play('strip', { vol: 0.9, rate: 0.7 });
        a.play('bounce', { vol: 0.7, rate: 0.6 });
      }
      buzz(n.k === 'boom' ? [70, 20, 90] : [55, 30, 70]);
      this.slow = 0.36;
      this.slowK = 0.3;
      if (n.k === 'boom') {
        a.play('bighit', { vol: 1 });
        a.play('thunder', { vol: 0.5, rate: 1.3 });
        fx.flash = 0.8;
        fx.flashColor = '#ff8a2a';
        for (let i = 0; i < 26; i++) {
          const an = Math.random() * 6.28;
          const v = 4 + Math.random() * 13;
          fx.add({ x: -86, y: n.q.y, z: n.q.z, vx: Math.cos(an) * v * 0.6 + 3, vy: Math.sin(an) * v, vz: 2 + Math.random() * 13, life: 0.3 + Math.random() * 0.45, size: 0.5 + Math.random() * 0.8, color: '#ff8a2a', kind: i % 3 ? 6 : 1, grav: i % 3 ? 3 : 26 });
        }
      }
    } else if (n.k === 'up') {
      a.play('grit', { vol: 0.7, rate: 0.9 + n.mult * 0.08 });
      fx.roar(0, 1);
      fx.zoomKick = 1.3;
      buzz([20, 25, 70]);
    } else if (n.k === 'bottle') {
      front.stand(n.which);
      this.fx.later(0.16, () => a.play('post', { vol: 0.35, rate: 1.4 }));
      a.play('ready', { vol: 0.8 });
      buzz(14);
    } else if (n.k === 'clean') {
      a.play('cash', { vol: 0.8 });
      a.play('cheer', { vol: 0.9 });
      fx.roar(0, 1);
      fx.glee = 1;
      if (Math.random() < 0.5) a.say(pick(['Nothing gets by him!', 'Shutout!', 'He is a wall tonight!']));
    } else if (n.k === 'over') {
      a.play('horn', { vol: 0.8 });
      this.slow = 0.9;
      this.slowK = 0.3;
      this.endAt = this.t + 2.1;
    }
  }
  /** Get on with it: how many times as fast it goes when it's yours you're watching. */
  hurry = 1;
  /** SIX DOWN: the start and the end of it, and from out front it's good news when they go in. */
  private sixth(n: SaveNote, R: Barrage) {
    const { fx } = this;
    const a = this.o.audio;
    const buzz = (ms: number | number[]) => this.o.vibrate !== false && a.buzz(ms);
    if (n.k === 'wave') {
      a.play('whistle', { vol: 0.7 });
      this.front!.bottles.forEach((b, i) => !b.on && this.front!.stand(i));
    } else if (n.k === 'goal' || n.k === 'boom') {
      // each one that goes in is a note higher than the last
      fx.net[0] = 1;
      fx.kick(n.k === 'boom' ? 0.9 : 0.45);
      fx.zoomKick = 0.8;
      a.play('net');
      a.play('cash', { vol: 0.5, rate: 0.75 + R.goals * 0.12 });
      a.play('cheer', { vol: 0.3 + R.goals * 0.1 });
      fx.hype = Math.min(1, 0.2 + R.goals * 0.14);
      this.front!.knock(n.which);
      a.play('strip', { vol: 0.8, rate: 0.7 });
      fx.sparks(-88, n.q.y, n.q.z, 9, '#2bff7a', 18);
      if (n.k === 'boom') {
        a.play('bighit', { vol: 0.9 });
        fx.flash = 0.6;
        fx.flashColor = '#ff8a2a';
      }
      buzz(R.goals > 4 ? [20, 20, 50] : 22);
      if (R.goals > 3) fx.roar(1, 0.2 + R.goals * 0.12);
      if (R.goals === R.total) {
        // the lot
        this.slow = 0.7;
        this.slowK = 0.35;
        fx.roar(1, 1);
        fx.glee = 1;
        const k = this.r.kits[1];
        for (const y of [-6, 6]) fx.confetti(-84, y, [k.c1, k.c2, '#ffffff', '#ffe14a'], 46);
        a.play('horn', { vol: 0.8 });
        a.play('win', { vol: 0.8 });
        buzz([40, 30, 40, 30, 120]);
      }
    } else if (n.k === 'save') {
      if (n.how === 'left') a.play('whiff', { vol: 0.5, rate: 0.8 });
      else {
        a.play(n.how === 'catch' ? 'catch' : 'save', { vol: 0.9 });
        if (n.how !== 'catch') {
          a.play('ooh', { vol: 0.7 });
          this.front!.rattle();
        }
        fx.sparks(-86, n.q.y, n.q.z, 6, '#fff3c4', 14);
      }
      fx.hype = Math.max(0.1, fx.hype - 0.12);
      buzz(9);
    }
  }
  /** Back in behind the cage: a new one, or one more bottle and carry on. */
  defend(q?: NonNullable<MatchOpts['barrage']>) {
    const c = this.s.cfg;
    const gl = this.r.gl;
    const on = (this.o.barrage = q || this.o.barrage!);
    this.o.hero = undefined;
    this.me = 0;
    c.drill = undefined;
    this.resting = this.done = this.paused = false;
    this.result = null;
    this.endAt = -1;
    this.resumeT = 0;
    if (gl) gl.camOverride = gl.focus = null;
    if (q) on.run.start(this.s);
    else on.run.extend(this.s);
    this.gate();
  }
  /** The minute's up: he's stood out there on his own while you look at what you got. */
  rest(id: number, mood: 'home' | 'win' | 'loss', left: number) {
    const c = this.s.cfg;
    this.o.hero = { id, mood, left };
    this.me = -1;
    c.rapid = undefined;
    c.drill = { think() {} };
    this.r.rapid = this.r.barrage = this.front = this.ctl.whole = null;
    if (this.r.gl) this.r.gl.front = null;
    this.cutTo();
    this.s.gold = false;
    this.bigCam = null;
    this.endAt = -1;
    this.skyT = this.t + 0.6;
    this.showT = 5;
    this.pose(id, mood);
    this.resting = true;
  }
  private resting = false;
  /** Straight back in, on the same floor: a new one, or fifteen more seconds of this one. */
  again(q?: NonNullable<MatchOpts['rapid']>) {
    const c = this.s.cfg;
    const gl = this.r.gl;
    const on = (this.o.rapid = q || this.o.rapid!);
    this.o.hero = undefined;
    this.me = 0;
    c.drill = undefined;
    c.rapid = on.run;
    this.resting = this.done = this.paused = false;
    this.result = null;
    this.endAt = -1;
    this.resumeT = 0;
    if (gl) gl.camOverride = gl.focus = null;
    if (q) on.run.start(this.s);
    else on.run.extend(this.s);
    this.deal();
  }

  /** What the buttons say, and the wind-up, for a screen that draws its own thumbs. */
  get pad() {
    const c = this.me >= 0 ? this.s.P[this.s.ctrl[0]] : null;
    return { lab: this.labels(), charge: c ? c.charge : 0, grit: this.s.grit[0], on: this.s.gritT[0] > 0 };
  }

  /** School: what the last tick earned, out loud, and the bell when it's over. */
  private lesson(c: Teacher) {
    const n = c.cuts;
    const r = c.see(this.s);
    if (c.cuts !== n) this.cutTo();
    if (c.over) return this.finish({});
    if (!r) return;
    const again = r[0] === '!';
    const a = this.o.audio;
    a.play(again ? 'whiff' : 'confirm');
    // a goal has its own banner
    if (!again) {
      if (this.s.phase !== PH.GOAL) this.fx.banner(r, '', '#2bd65b', '#0c0d10', false, 1.2);
      a.play('cheer', { vol: 0.5 });
      if (this.o.vibrate !== false) a.buzz(30);
    }
  }

  /** Show it again. The camera depends on what there is to see, and it's a different one next time. */
  private showAgain(f: Frame[], at: number, p: number) {
    const rel = release(f, at);
    const q = f[rel].P[p] || f[rel].P[0];
    const d = f[Math.min(at, f.length - 1)].ball.x < 0 ? -1 : 1;
    const air = f.slice(rel - 4 < 0 ? 0 : rel - 4, rel + 3).some((x) => x.P[p]?.st === PS.LEAP);
    const mk = f[Math.min(at + 6, f.length - 1)].P[11]?.mk;
    const cams: [Cam, number][] = mk !== undefined && mk < 1 ? [['chase', 0]] : air ? [['lens', -0.4], ['line', 1], ['net', 1.5], ['chase', 1.7]] : [['net', 0], ['wing', 0], ['chase', 0], ['fence', 0]];
    // the one you've just had goes to the back of the queue
    for (const c of cams) c[1] += c[0] === this.camWas ? 2.5 : Math.random() * 0.8;
    const { cam, sd, st } = this.r.gl ? bestCam(cams, f, rel, at, q.id, d, false) : { cam: 'wing' as Cam, sd: q.y > 0 ? 1 : -1, st: 0 };
    this.camWas = cam;
    this.cine.cut();
    // on the floor by the post, it's done when he starts getting up: the next thing he'd do is walk through the lens
    if (cam === 'lens') {
      const down = f.findIndex((x, i) => i > rel && x.P[p]?.st === PS.DOWN);
      const up = down < 0 ? -1 : f.findIndex((x, i) => i > down && x.P[p]?.st !== PS.DOWN);
      if (up > at) f = f.slice(0, up);
    }
    // sat at the net there's nothing to see till they get there: straight to it. (The others follow it all the way up.)
    const from = Math.max(0, rel - (cam === 'lens' || cam === 'line' ? 34 : cam === 'net' ? 46 : 84));
    // it hasn't gone in yet: nothing in the air from when it did
    this.fx.parts.length = this.fx.flares.length = 0;
    this.flarePend = null;
    this.replay = { f, pos: from, t: 0, rel, at, p, cam, d, sd, st };
    this.r.zoomMul = 1.22;
  }
  private camWas: Cam | null = null;
  /** Goals of yours since the last one that was shown again (the first of a game always is). */
  private plain = 1;

  /** Your goal, with a couple of seconds either side, put by for the results. */
  private keepClip() {
    const q = this.clipPend;
    if (!q) return;
    this.clipPend = null;
    const a = Math.max(0, q.idx - 84);
    let f = this.frames.slice(a, q.idx + 66);
    const at = q.idx - a;
    f = f.slice(0, untilReset(f, Math.min(at, f.length - 1)));
    if (f.length < at + 14 || at < 12) return;
    this.clips.push({ ...q.c, f, at, rel: release(f, at) });
    // the best half-dozen, in the order they went in
    if (this.clips.length > 6) {
      const worst = this.clips.reduce((m, c) => (c.sc < m.sc ? c : m));
      this.clips = this.clips.filter((c) => c !== worst);
    }
  }

  // ------------------------------------------------------------ mask off

  /** How long ago it came off him (`a`: how far we are through the tick), or that it's been put on his net. */
  private maskT(a: number) {
    const q = this.mo!;
    return q.put ? PARKED : Math.max(0, (this.s.tick - q.at - 1 + a) * DT);
  }

  /** Another one's gone in: what it did to their goalie's mask. True when this is the one that takes it off him. */
  private maskGoal(t: number, p: number): boolean {
    const q = this.mo;
    const s = this.s;
    if (!q || s.so) return false;
    const was = q.run;
    const k = q.goal(t);
    if (q.run !== was) this.r.mask!.at = this.t;
    if (!k) return false;
    this.moSay = k;
    this.r.crack(1, q.cracks, q.tape);
    if (k === 'tape') return false;
    const g = s.P[11];
    const au = this.o.audio;
    const M = MASKS[q.i];
    const paint = [M.shell, M.a, M.b].map((c) => (c === 'c1' ? this.r.kits[1].c1 : c === 'c2' ? this.r.kits[1].c2 : c));
    if (k === 'crack') {
      // you hear it before you see it
      this.fx.sparks(g.x, g.y, 6.4, 12, '#ffffff', 20);
      this.fx.sparks(g.x, g.y, 6.4, 7, paint[0], 14);
      if (!this.quiet) au.play('post', { vol: 0.8, rate: 0.62 });
      return false;
    }
    q.at = s.tick;
    q.fly = launch(g, dirOf(0), s.P[p]?.y ?? 0);
    this.moAt = this.t;
    this.cine.cut();
    if (this.r.gl) this.r.gl.maskFly = { t: 1, f: q.fly };
    this.fx.wave(g.x, g.y, 9, '#ffffff', 0.7, 0.3);
    for (const [i, c] of ['#ffffff', ...paint].entries()) this.fx.sparks(g.x - 1, g.y, 6.6, i ? 9 : 20, c, 26 - i * 4);
    this.freeze = Math.max(this.freeze, 0.11);
    if (!this.quiet) {
      au.play('bighit', { rate: 1.25 });
      au.play('post', { vol: 0.9, rate: 0.5 });
      au.play('ooh', { vol: 0.9 });
    }
    return true;
  }

  /** Every tick it's loose: it's heard coming down, and somebody puts it where everybody can see it. */
  private maskLoose() {
    const q = this.mo;
    if (!q?.fly || q.put) return;
    const s = this.s;
    if (s.phase === PH.FACEOFF) {
      q.put = true;
      return;
    }
    const T = thumps(q.fly);
    const t = this.maskT(1);
    while (q.heard < T.length && t >= T[q.heard][0]) {
      const [at, hit] = T[q.heard++];
      const p = looseAt(q.fly, at).p;
      const k = Math.min(1, hit / 26);
      this.fx.thud(p[0], p[1], 3 + 9 * k, this.o.arena.dust);
      if (!this.quiet) this.o.audio.play('boards', { vol: 0.75 * k, rate: 1.7 });
    }
  }

  /** How it stands with him, said while they're lining up again. */
  private maskSay() {
    if (this.r.foSay && this.s.phase !== PH.FACEOFF) this.r.foSay = null;
    const q = this.mo;
    const k = this.moSay;
    if (!q || !k || this.s.phase !== PH.FACEOFF || this.replay) return;
    this.moSay = '';
    const him = this.nm(11);
    const last = q.run === STRAIGHT - 1;
    if (last) this.dig = null;
    this.r.foSay =
      k === 'off' ? ['NO MASK, NO MERCY', `${him} PLAYS ON WITHOUT ONE. HIS IS SITTING ON TOP OF THE NET`, '#ffe14a']
      : k === 'tape' ? ['HE’S TAPED IT UP', `THEY ANSWERED, SO THAT’S ${COUNT[STRAIGHT]} STRAIGHT TO GET ALL OVER AGAIN`, '#d9dce2']
      : last ? ['ONE MORE', `THE NEXT ONE PAST ${him} TAKES HIS MASK OFF${q.live ? ', AND IT’S YOURS' : ''}`, '#ff6a5a']
      : ['HIS MASK’S CRACKING', `${COUNT[STRAIGHT]} STRAIGHT WITH NO ANSWER TAKES IT OFF${q.live ? ' HIM, AND IT’S YOURS' : ' HIM'}`, '#ffe14a'];
    if (!this.quiet && last) {
      this.o.audio.play('ready', { vol: 0.8 });
      this.fx.roar(0, 0.6);
    }
  }

  private endReplay() {
    this.wipeTo(this.t, this.replay ? this.s.P[this.replay.p]?.team ?? 0 : 0);
    this.replay = null;
    this.frames.length = 0;
    this.r.zoomMul = 1;
    this.last = performance.now();
    if (this.potgOn) {
      this.potgOn = false;
      this.finish({});
    } else this.getOn();
  }
  /** Change the picture for another one `at` then, behind a wipe in a crew's colours. */
  private wipeTo(at: number, t: number) {
    if (this.r.gl && CALM.flash > 0.5) this.cut = { at, t };
  }
  private canSkip() {
    const o = this.o;
    return o.mode !== 'host' && o.mode !== 'guest' && !o.school && !o.stage;
  }
  /** Seen enough of that goal: line them up again. (Not online, where there's somebody else watching.) */
  private getOn() {
    if (this.s.phase !== PH.GOAL || !this.canSkip()) return;
    if (this.clipPend) this.keepClip();
    this.replayAt = -1;
    this.s.pt = Math.min(this.s.pt, 0.02);
  }

  private frame(now: number) {
    const ms = now - this.last;
    if (!due(ms)) return;
    // a frame queued before start() carries an older timestamp: never let the clock run backwards
    const dt = Math.max(0, Math.min(0.05, ms / 1000));
    this.last = now;
    if (!this.paused && !document.hidden && this.r.pace(ms)) return;
    const s = this.s;
    const o = this.o;
    if (!this.paused) {
      this.t += dt;
      const raw = this.ctl.read();
      const sch = o.school;
      if (sch) {
        // only what's been taught so far does anything
        const on = sch.on;
        raw.a &&= on.includes('a');
        raw.b &&= on.includes('b');
        raw.c &&= on.includes('c');
        raw.g &&= on.includes('g');
        if (sch.slow(this.s)) {
          this.slow = 0.06;
          this.slowK = 0.3;
        }
      }
      const sim = this.toSim(raw, dt);
      this.lastIn = sim;
      if (this.potgPend && this.t >= this.potgPend.at) {
        const q = this.potgPend;
        this.potgPend = null;
        const a = Math.max(0, q.idx - 66);
        const f = this.frames.slice(a, q.idx + 18);
        if (f.length > 30 && (!this.potg || q.sc >= this.potg.sc)) this.potg = { f, at: q.idx - a, sc: q.sc, p: q.p, n: q.n, line: q.line };
      }
      if (this.clipPend && (this.t >= this.clipPend.at || (this.replayAt > 0 && this.t >= this.replayAt))) this.keepClip();
      if (this.replayAt > 0 && this.t >= this.replayAt) {
        this.replayAt = -1;
        this.shownN = this.goalN;
        const a = Math.max(0, this.goalIdx - 84);
        const f = this.frames.slice(a, this.goalIdx + (this.moAt === this.goalAt ? 54 : 24));
        if (f.length > 30 && s.phase === PH.GOAL) this.showAgain(f, this.goalIdx - a, s.lastScorer);
      }
      if (this.cues.length && (s.phase !== PH.GOAL || this.t >= this.cues[0].at)) {
        const q = this.cues.shift()!;
        if (s.phase === PH.GOAL) q.f();
      }
      // nobody's seeing that one again: over to the draw behind the same wipe
      if (s.phase === PH.GOAL && !this.replay && this.replayAt < 0 && s.pt < 0.17 && s.pt > 0 && this.canSkip() && !this.o.rapid && s.clock > 0 && s.q <= 4 && !s.so && !(this.cut && this.cut.at > this.t - 0.5) && !(s.cfg.first && Math.max(s.score[0], s.score[1]) >= s.cfg.first)) this.wipeTo(this.t + s.pt, s.P[s.lastScorer]?.team ?? 0);
      // one man in on a goalie: him, and whoever's after him, behind one in the colours of the side whose turn it is
      if (!this.replay && this.replayAt < 0 && s.pt < 0.17 && s.pt > 0 && this.canSkip() && !(this.cut && this.cut.at > this.t - 0.5)) {
        const next = s.so ? (s.phase === PH.GOAL || (s.phase === PH.WHISTLE && this.upDone)) && !soSettled(s, s.phase === PH.GOAL ? 1 : 0) : s.phase === PH.WHISTLE && !!s.ps && !s.ps.shot;
        if (next) this.wipeTo(this.t + s.pt, s.so ? 1 - s.so.t : s.ps!.p < 6 ? 0 : 1);
      }
      if (this.askAt > 0 && this.t >= this.askAt) {
        this.askAt = -1;
        const [a, b] = this.askIds;
        const ok = (i: number) => s.P[i].st !== PS.BOX;
        if (s.phase === PH.PLAY && ok(a) && ok(b) && !this.replay) {
          this.ask = { mine: a, theirs: b, t: 3.6, armed: false };
          this.pics = this.r.gl ? [this.shotOf(a), this.shotOf(b)] : null;
          if (!this.quiet) {
            o.audio.play('ready');
            o.audio.play('ooh', { vol: 0.8 });
            o.audio.say('Oh, they want to go!');
          }
        }
      }
      if (this.fight) {
        const f = this.fight;
        f.update(dt, raw);
        this.ctl.hot.b = f.open;
        const B = this.brawl;
        const gl = this.r.gl;
        if (B && gl) {
          B.tick(f.dt, dt);
          gl.camOverride = { e: B.e, c: B.c };
        }
        if (f.done) {
          this.fight = null;
          const w = f.winner === 0 ? 0 : 1;
          if (B && gl) {
            // back to the game, and whoever came off worse wears it till the final horn
            const eye = (i: number, hp: number) => (gl.marks[this.fightIds[i]] = w !== i ? (i ? -1 : 1) : hp < 45 ? (i ? 0.6 : -0.6) : gl.marks[this.fightIds[i]]);
            eye(0, f.hp);
            eye(1, f.fhp);
            this.brawl = gl.brawl = gl.camOverride = null;
            this.fx.clear();
            this.fx.flash = 0.8;
            this.r.follow(s.ball.x, s.ball.y, 0, true, 0);
          }
          if (w === 0) this.fw++;
          fightResult(s, this.fightIds[0], this.fightIds[1], w);
          this.events(s.ev.slice());
          s.ev.length = 0;
          if (!this.quiet) o.audio.music(o.gameMusic === false ? '' : 'game');
        }
      } else if (this.ask) {
        const q = this.ask;
        q.t -= dt;
        if (!raw.a && !raw.b && !raw.c) q.armed = true;
        if (q.armed && (raw.a || raw.b)) {
          this.ask = null;
          this.fightsLeft--;
          this.fightCd = this.t + 150;
          this.fightIds = [q.mine, q.theirs];
          const au = o.audio;
          this.fight = new Fight({
            mine: o.teams[0].roster[q.mine % 6],
            theirs: o.teams[1].roster[q.theirs % 6],
            kits: [this.r.kits[0], this.r.kits[1]],
            lvl: Math.max(0, Math.min(3, Math.round(o.cfg.lvl[1]))),
            floor: o.arena.floor,
            sfx: (n, vol = 1) => au.play(n, { vol }),
            buzz: (ms) => o.vibrate !== false && au.buzz(ms),
            say: (t) => au.say(t, true),
            faces: this.r.gl ? this.pics || [this.shotOf(q.mine), this.shotOf(q.theirs)] : undefined,
          });
          this.pics = null;
          if (this.r.gl) {
            const [a, b] = [s.P[q.mine], s.P[q.theirs]];
            this.brawl = this.r.gl.brawl = new Brawl(this.fight, this.fx, this.fightIds, [o.teams[0].roster[q.mine % 6].look, o.teams[1].roster[q.theirs % 6].look], { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            this.fx.flash = 1;
          }
          au.say('Here we go!', true);
        } else if ((q.armed && raw.c) || q.t <= 0) {
          this.ask = null;
          this.pics = null;
          this.fightCd = this.t + 70;
        }
      } else if (this.replay) {
        const q = this.replay;
        const k = replaySpeed(q.pos, q.rel, q.at);
        this.rate += (k - this.rate) * Math.min(1, dt * 14);
        q.pos += dt * 30 * this.rate;
        q.t += dt;
        if (!q.in && q.pos >= q.at) {
          // it hits the net again
          q.in = true;
          this.fx.net[q.d > 0 ? 1 : 0] = 1;
          this.fx.kick(0.35);
          if (!this.quiet) o.audio.play('net', { vol: 0.8, rate: 0.6 });
        }
        if (q.pos >= q.f.length - 1) this.endReplay();
      } else if (this.freeze > 0) this.freeze -= dt;
      else if (o.mode === 'guest') {
        // dead-reckon between snapshots
        for (const p of s.P) {
          if (p.st === PS.BOX) continue;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.run += Math.hypot(p.vx, p.vy) * dt;
        }
        const b = s.ball;
        if (b.owner < 0 && b.mode !== BM.DEAD) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z = Math.max(0.2, b.z + b.vz * dt);
        } else if (b.owner >= 0) {
          const c = s.P[b.owner];
          b.x = c.x + Math.cos(c.face) * 1.1;
          b.y = c.y + Math.sin(c.face) * 1.1;
        }
        const pk = packInput(sim, true);
        const key = pk.join(',');
        if (key !== this.lastPacked || now - this.lastSent > 50) {
          this.lastPacked = key;
          this.lastSent = now;
          o.net?.send({ t: 'i', i: pk });
        }
        if (s.phase === PH.FINAL && this.endAt < 0) this.endAt = this.t + 2.6;
      } else {
        // your own man in the air with it, or somebody in on your goalie: the clock crawls while you decide
        this.hang += ((this.big() ? 1 : 0) - this.hang) * Math.min(1, dt * 11);
        if (this.hang < 0.01) this.hang = 0;
        const scale = this.slow > 0 ? this.slowK : (1 - (this.big() === 2 ? 0.5 : 0.6) * this.hang) * (this.front?.face ? this.hurry : 1);
        this.rate = scale;
        if (this.slow > 0) this.slow -= dt;
        this.acc += dt * scale;
        let n = 0;
        while (this.acc >= DT && n < 6) {
          this.acc -= DT;
          n++;
          if (o.mode === 'demo') {
            this.inp[0] = noInput();
          } else this.inp[0] = sim;
          const th = sch?.thumb?.(s);
          if (th) this.inp[0] = this.lastIn = th;
          this.inp[1] = o.mode === 'host' ? this.guestIn : noInput();
          this.snap();
          // (they've been told where to stand)
          if (this.lift?.in || o.hero?.still) continue;
          if (this.front && o.barrage) {
            // none of the rules of a game: just one after another at you
            this.front.mark();
            for (const n of o.barrage.run.step(s, this.paw())) this.stopped(n, o.barrage.run);
            continue;
          }
          step(s, this.inp);
          if (this.loot) this.grab(this.loot.step(s));
          if (s.ev.length) {
            this.events(s.ev);
            if (o.job) this.jobbed();
            if (o.mode === 'host') for (const e of s.ev) this.pend.push({ ...e });
          }
          if (o.judge && !this.verdict) this.callIt(o.judge(s, s.ev));
          if (sch) this.lesson(sch);
          if (o.rapid) this.rush(o.rapid.run);
          if (o.dares) this.dared(o.dares.see(s));
          if (this.grade) this.graded(this.grade.see(s));
          this.maskLoose();
          if ((s.tick & 1) === 0) {
            this.record();
            if (o.mode === 'host') {
              o.net?.send({ t: 's', d: pack(s), e: this.pend });
              this.pend = [];
            }
          }
          if (this.freeze > 0) break;
        }
        if (n >= 6) this.acc = 0;
        this.prev.a = this.freeze > 0 ? 1 : Math.max(0, Math.min(1, this.acc / DT));
        if (s.phase === PH.FINAL && this.endAt < 0 && !o.hero) {
          // a win gets a moment longer for the pile-on
          this.endAt = this.t + (this.hoist >= 0 ? 10.6 : s.winner === 0 && this.me >= 0 ? (this.upNow >= 6 ? 4.1 : o.run || o.party ? 2.7 : 3.2) : 2.6);
          if (o.mode === 'host') o.net?.send({ t: 'fin', ts: s.ts, stats: s.stats });
        }
      }
      if (this.endAt > 0 && this.t >= this.endAt - 0.17 && !this.result) {
        const pg = this.potg;
        // the best goal of the night once more before the results; an overtime winner just replayed is not shown twice
        const more = !!pg && o.mode === 'local' && o.replays !== false && !o.run && !o.party && !this.lift && !(s.q > 4 && pg.n === this.goalN && this.shownN === pg.n);
        if (this.t < this.endAt) {
          if (more && !(this.cut && this.cut.at >= this.t)) this.wipeTo(this.endAt, s.P[pg.p]?.team ?? 0);
        } else if (more) {
          this.endAt = Infinity;
          this.potgOn = true;
          this.showAgain(pg.f, pg.at, pg.p);
          if (!this.quiet) {
            o.audio.play('cheer', { vol: 0.5 });
            o.audio.say('Here is your play of the game!', true);
          }
        } else if (!this.replay) this.finish({});
      }
      {
        // a tick in the hand the moment the release window opens
        const c = this.me >= 0 && s.phase === PH.PLAY && !this.replay ? s.P[s.ctrl[0]] : null;
        const ch = c && s.ball.owner === c.id ? c.charge : 0;
        const lo = c ? perfectWin(c)[0] : 0.8;
        if (ch >= lo && this.prevCh > 0 && this.prevCh < lo && !this.quiet) {
          o.audio.play('tick', { vol: 0.8 });
          if (o.vibrate !== false) o.audio.buzz(9);
        }
        this.prevCh = ch;
      }
      this.breakaway();
      if (s.du && !this.told && this.big() === 2 && s.du.t >= s.du.at) {
        // his tell, in the hand as well
        this.told = true;
        if (!this.quiet) {
          o.audio.play('tick', { vol: 1 });
          if (o.vibrate !== false) o.audio.buzz(22);
        }
      }
      this.fx.update(dt);
      this.ambient(dt);
    }
    this.yap();
    this.render(dt);
    this.o.onFrame?.(dt);
    if (this.film) {
      const { w, h, ok } = this.film;
      this.film = null;
      const from = this.r.gl?.gl.canvas ?? this.r.canvas;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const k = Math.min(from.width / w, from.height / h);
      c.getContext('2d')?.drawImage(from, (from.width - w * k) / 2, (from.height - h * k) / 2, w * k, h * k, 0, 0, w, h);
      ok(c);
    }
    const q = this.clipPend;
    if (q && q.pic > 0 && this.t >= q.pic && !this.replay) {
      // a still of him while the camera's on him (the picture's only there to copy until this frame's done)
      q.pic = 0;
      const from = this.r.gl?.gl.canvas ?? this.r.canvas;
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const h = Math.min(from.height, (from.width * 9) / 16);
      const w = (h * 16) / 9;
      c.getContext('2d')?.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, 320, 180);
      q.c.pic = c;
    }
  }

  /** Something's come out of somebody, `n` of them, going (dx, dy). */
  private spill(x: number, y: number, n: number, dx = 0, dy = 0) {
    const L = this.loot;
    if (!L || !n) return;
    const M = this.r.gl?.mon || monthOf();
    L.spill(x, y, n, dx, dy);
    if (!this.o.loot!.tell) return;
    // the first one there's ever been, this month
    this.o.loot!.tell = false;
    this.hintK = 'loot';
    this.hint = `${M.loot[1]} FALL OUT OF PEOPLE. RUN OVER THEM BEFORE THEY DO`;
    this.hintT = 3.8;
  }

  /** Somebody's got to one, or to a few. */
  private grab(l: { p: number; d: Drop }[]) {
    if (!l.length) return;
    const { s, fx, r } = this;
    const M = r.gl?.mon || monthOf();
    const col = signCol(M);
    let mine = 0;
    for (const { p, d } of l) {
      const q = s.P[p];
      addGrit(s, q.team, LOOT_GRIT);
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * 6.283;
        letGo(fx, 'star', q.team ? '#8d919c' : i % 2 ? '#ffffff' : col, d.x, d.y, 1, Math.cos(a) * 7, Math.sin(a) * 7, 8 + Math.random() * 9, 0.5);
      }
      if (q.team === 0) mine = p + 1;
      else if (Math.hypot(d.x - s.P[s.ctrl[0]].x, d.y - s.P[s.ctrl[0]].y) < 26) fx.pop(q.x, q.y, 'TOO SLOW', '#aeb2bd', 0.6, 8);
    }
    if (!mine) return;
    const w = this.row;
    const n = l.filter((q) => s.P[q.p].team === 0).length;
    w.n = this.t - w.at < 2.6 ? w.n + n : n;
    w.at = this.t;
    r.lootAt = { t: this.t, n: this.loot!.n, m: M };
    const q = s.P[mine - 1];
    // (the one before makes way for it)
    if (w.pop) w.pop.life = Math.min(w.pop.life, 0.05);
    fx.pop(q.x, q.y, `${M.loot[w.n > 1 ? 1 : 0]} +${w.n}`, col, 0.72 + Math.min(4, w.n) * 0.07, 8.6);
    w.pop = fx.pops[fx.pops.length - 1];
    if (this.quiet) return;
    // (a note higher each time, for as long as they keep coming)
    this.o.audio.play('scoop', { vol: 0.7, rate: 1.15 });
    this.o.audio.play('tick', { vol: 1, rate: 1.1 + Math.min(6, w.n) * 0.17 });
    if (this.o.vibrate !== false) this.o.audio.buzz(14);
  }

  /** JUST YOU: something he did counted for something. */
  private graded(l: GradeNews[]) {
    for (const n of l) {
      this.r.grade!.add(n, this.t);
      if (!n.turn || this.quiet) continue;
      this.o.audio.play('tick', { vol: 0.9, rate: n.turn > 0 ? 1.5 : 0.62 });
      if (this.o.vibrate !== false) this.o.audio.buzz(n.turn > 0 ? 12 : [10, 40, 10]);
    }
  }

  /** JUST YOU: where he's wanted while somebody else has it, and which of theirs is his when they do. */
  private wanted(dt: number): Pick<RView, 'spot' | 'mark'> {
    const s = this.s;
    const q = this.spot;
    const you = lone(s, 0);
    const c = s.P[you];
    if (!this.grade || !c) return {};
    const b = s.ball;
    const live = s.phase === PH.PLAY && !this.replay && !this.fight && !this.ask && c.st !== PS.DOWN;
    const on = live && ballTeam(s) === 0 && b.owner !== you && !(b.mode === BM.PASS && b.tgt === you) && !s.say?.pick;
    const far = Math.hypot(c.tx - q.x, c.ty - q.y);
    // a new place altogether goes out here and comes up there
    if (q.a < 0.04) {
      q.x = c.tx;
      q.y = c.ty;
    } else if (far < 7) {
      const k = Math.min(1, dt * 5);
      q.x += (c.tx - q.x) * k;
      q.y += (c.ty - q.y) * k;
    }
    q.cut = on && c.cutOn;
    const there = Math.hypot(q.x - c.x, q.y - c.y) < 3.5;
    const to = !on || far >= 7 ? 0 : there ? 0.35 : 1;
    q.a += (to - q.a) * Math.min(1, dt * (to < q.a ? 14 : 7));
    return { spot: q.a > 0.04 ? q : undefined, mark: live && ballTeam(s) === 1 && c.mark >= 0 && s.P[c.mark].st !== PS.BOX ? c.mark : -1 };
  }

  private ambient(dt: number) {
    const s = this.s;
    const fx = this.fx;
    const b = s.ball;
    // ball trail
    if (b.mode === BM.SHOT || b.mode === BM.PASS || (b.mode === BM.LOOSE && Math.hypot(b.vx, b.vy) > 30)) {
      fx.trail.push({ x: b.x, y: b.y, z: b.z, hot: b.hot });
      if (fx.trail.length > 9) fx.trail.shift();
      // (and what the month's own trails leave lying about)
      const T = b.fromTeam === 0 ? this.r.trail : this.r.trail2;
      if (b.mode === BM.SHOT && T.bit && this.r.gl) shed(fx, T, b.x, b.y, b.z, b.vx, b.vy, b.vz, dt);
      if (b.hot && Math.random() < 0.8) fx.ember(b.x, b.y, b.z);
    } else if (fx.trail.length) fx.trail.shift();
    // afterimages on dodges, dust when sprinting hard
    for (const p of s.P) {
      if ((p.st === PS.DODGE || p.st === PS.LEAP) && (s.tick & 3) === 0) fx.ghosts.push({ id: p.id, x: p.x, y: p.y, face: p.face, run: p.run, life: 0.3 });
      else if (p.st === PS.FREE && Math.hypot(p.vx, p.vy) > 24 && Math.random() < dt * 9) fx.dust(p.x, p.y, 1, this.o.arena.dust);
    }
    if (this.o.run && this.r.badges && s.cfg.mods)
      for (let t = 0; t < 2; t++) {
        const M = s.cfg.mods[t];
        for (const q of this.r.badges[t]) {
          // the ones that run for a while have a clock on them
          if (q.rar < 3) continue;
          if (q.id === 'outlet') q.left = s.ol[t] / M.outlet;
          else if (q.id === 'back2back') q.left = s.bb[t] / M.b2b;
          else if (q.id === 'hitrun') q.left = Math.min(...s.P.filter((p) => p.team === t && !p.gk && p.st !== PS.BOX).map((p) => p.gho)) / M.run;
          else if (q.id === 'redmist') q.left = s.gritT[t] > 0 ? 1 : 0;
          if (!(q.left! > 0.01)) q.left = 0;
        }
        // WHITEOUT: they're running through snow, whatever the weather
        const n = M.chill ? Math.min(5, s.gn[t]) : 0;
        if (n) for (const p of s.P) if (p.team !== t && !p.gk && p.st === PS.FREE && Math.hypot(p.vx, p.vy) > 9 && Math.random() < dt * (1 + n * 1.6)) fx.dust(p.x, p.y, 1, '#eaf7ff');
      }
    if (!this.quiet) {
      this.o.audio.setHype(fx.hype);
      if (this.r.gl) this.o.audio.blow(this.r.gl.wind[2]);
    }
    // hints. One that's about them having it is no use once you do (or the other way about): off it goes, to come round
    // again if it was hardly up
    if (this.hint && TIP_ON[this.hintK]) {
      const bt = ballTeam(s);
      this.hintOff = bt >= 0 && bt !== TIP_ON[this.hintK] - 1 ? this.hintOff + dt : 0;
      if (this.hintOff > 0.6) {
        if (this.hintT > 2.9) this.hintSeen.delete(this.hintK);
        this.hintT = this.hintOff = 0;
      }
    }
    if ((this.o.hints || this.o.oneTips) && this.me >= 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) {
        this.hint = '';
        const mine = b.owner >= 0 && b.owner === s.ctrl[0];
        const def = ballTeam(s) === 1;
        const touch = this.ctl.touchUsed;
        const tryHint = (k: string, txt: string) => {
          if (this.hint || this.hintSeen.has(k)) return;
          this.hintSeen.add(k);
          this.hint = txt;
          this.hintK = k;
          this.hintT = 4.5;
        };
        const you = this.o.oneTips ? s.P[lone(s, 0)] : undefined;
        if (you && s.phase === PH.PLAY) {
          if (def) {
            if (b.owner >= 6 && you.mark !== b.owner && !s.P[b.owner].gk) tryHint('mine', 'MINE! PUTS YOU ON THE MAN WITH THE BALL');
            tryHint('stay', 'STAY BETWEEN YOUR MAN AND THE NET');
            if (b.owner === you.mark && this.hintSeen.has('mine')) tryHint('help', 'HELP! BRINGS SOMEBODY OVER TO DOUBLE HIM');
          } else if (!mine && b.owner >= 0) {
            if (you.cutOn) tryHint('cut', 'CUT! GET THERE BEFORE HE DOES');
            tryHint('spot', 'RUN TO THE RING ON THE FLOOR, THEN CALL FOR IT');
            const q = pickAt(s, you);
            if (q && Math.hypot(q.x - you.x, q.y - you.y) < 12) tryHint('setone', 'HOLD PICK NEXT TO HIM AND STAND YOUR GROUND');
          }
        }
        if (this.o.hints && s.phase === PH.PLAY) {
          if (this.coach && this.r.gl) tryHint('corner', touch ? 'SAVED — SLIDE YOUR THUMB ALL THE WAY TO A GREEN CORNER' : 'SAVED — STEER ALL THE WAY TO A GREEN CORNER');
          if (s.grit[0] >= 1) tryHint('grit', touch ? 'GRIT IS FULL — TAP GRIT TO GO OFF' : 'GRIT IS FULL — PRESS E TO GO OFF');
          else if (this.hintSeen.has('grit') && s.grit[0] >= 1.15) tryHint('rage', 'OR SIT ON IT — FILL A SECOND BAR FOR A RAMPAGE');
          if (mine && dirOf(0) * b.x > 40) tryHint('shoot', 'HOLD SHOOT — LET GO IN THE GREEN');
          if (mine && dirOf(0) * b.x > 10) tryHint('aim', this.r.gl ? (touch ? 'WHILE HOLDING SHOOT, SLIDE YOUR THUMB TO PICK A CORNER' : 'WHILE WINDING UP, STEER LEFT OR RIGHT TO PICK A CORNER') : 'WHILE WINDING UP, PUSH UP OR DOWN — PUT THE ARROW ON GREEN');
          if (mine && s.off[0].pick >= 0 && s.P[s.off[0].pick].set) tryHint('screen', `${this.o.teams[0].roster[s.off[0].pick]?.name?.toUpperCase() || 'A TEAMMATE'} HAS SET A PICK: RUN OFF HIS SHOULDER`);
          if (mine) tryHint('pass', 'POINT AT A TEAMMATE AND HIT PASS');
          if (mine && touch && this.hintSeen.has('pass')) tryHint('tap', 'OR TAP A TEAMMATE TO PASS STRAIGHT TO HIM');
          if (mine && (s.sty?.[0] ?? 0) && this.hintSeen.has('pass')) tryHint('style', 'NEW MOVES BUILD A STYLE CHAIN: SCORE OFF IT FOR EXTRA GRIT');
          if (mine && dirOf(0) * b.x > 0) tryHint('qs', 'HOLD SHOOT WHILE THE PASS IS IN THE AIR FOR A QUICK-STICK');
          if (mine && dirOf(0) * b.x > 20 && this.hintSeen.has('qs')) tryHint('snap', 'BETTER STILL: HIT SHOOT JUST AS THE RING CLOSES ON HIM');
          if (mine && this.r.gl && dirOf(0) * b.x > 52) tryHint('dive', touch ? 'RUN AT THE NET AND HOLD SHOOT AT THE CREASE TO DIVE OVER IT' : 'RUN AT THE NET AND HOLD K AT THE CREASE TO DIVE OVER IT');
          if (mine && dirOf(0) * b.x > 55) tryHint('fake', 'TAP SHOOT TO PUMP FAKE — THEN GO THE OTHER WAY');
          if (mine) tryHint('dodge', 'DODGE WHEN THEY SWING — LEAVE THEM STANDING');
          if (b.owner >= 0 && this.secondGo(0) && !this.did.dug) tryHint('dug', 'ONE LOOSE IN FRONT OF THEIR NET? RUN AT IT AND HIT SHOOT');
          if (def && s.P[s.ctrl[0]] && blockLane(s, s.P[s.ctrl[0]])) tryHint('block', "HE’S WINDING UP — HIT TO LAY OUT AND BLOCK IT");
          if (def) tryHint('check', 'CHECK POKES IT LOOSE · HIT FLATTENS THEM');
          if (def && !you) tryHint('switch', 'SWITCH JUMPS TO THE MAN NEAREST THE BALL');
          if (touch) tryHint('sprint', 'PUSH THE STICK TO THE EDGE TO SPRINT');
        }
      }
    } else if ((this.hintT -= dt) <= 0) this.hint = '';
  }

  private snap() {
    const pv = this.prev;
    const s = this.s;
    for (let j = 0; j < s.P.length && j < 12; j++) {
      pv.P[j * 3] = s.P[j].x;
      pv.P[j * 3 + 1] = s.P[j].y;
      pv.P[j * 3 + 2] = s.P[j].face;
    }
    pv.b[0] = s.ball.x;
    pv.b[1] = s.ball.y;
    pv.b[2] = s.ball.z;
    pv.ok = true;
  }

  /** Who you've got to be able to see: whoever's up with the ball or ahead of it on the side that has it, the net they're
   *  after once they're near it, the man you're on, and the one a pass is going to or would be. */
  private inShot(P: RP[], ball: RB, passTo: number) {
    const s = this.s;
    const bt = ballTeam(s);
    const dir = bt === 1 ? -1 : 1;
    const pts: number[][] = [];
    // (with the ball down by the net, or in behind it, everybody it could be fed to is on this side of it)
    const back = 5 + 42 * Math.max(0, Math.min(1, (ball.x * dir - 68) / 14));
    // (JUST YOU: he's always in it)
    const one = lone(s, 0);
    const reach = one >= 0 ? 80 : 45;
    const air = s.ball.mode === BM.PASS;
    const to = air ? s.ball.tgt : passTo;
    for (const p of P) {
      if (p.gk || p.st === PS.BOX || p.id === s.ball.owner) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      const mine = (this.me >= 0 && p.id === s.ctrl[0] && d < reach) || (p.id === this.after && d < 90) || (air && p.id === to && d < 60);
      // (one of yours down in the corner where the buttons are: round far enough to have him out from under them, if there's room)
      // (and in JUST YOU it's you that matters: whoever has to go out of the picture for it, goes)
      const m = p.team === 0 && this.me >= 0 && (one < 0 ? d < 58 : p.id === one) ? this.clearOf(p) : 0;
      const up = p.team === bt && (p.x - ball.x) * dir > -back && d < 58;
      // (where you're pointing it: him before the rest of them, if he can be had. He may be right behind the lens)
      if (p.id === to && d < 60) pts.push([p.x, p.y, 0, 0, 0, 0, 1], [p.x, p.y, 7, 0, 0, 0, 1]);
      if (!mine && !up) {
        if (m && p.team === bt) pts.push([p.x, p.y, 0, m, 1]);
        continue;
      }
      const own = p.id === one ? 1 : 0;
      pts.push([p.x, p.y, 0, m, 0, own], [p.x, p.y, 7, 0, 0, own]);
    }
    if (bt >= 0 && ball.x * dir > 25) {
      // (your own net's right under the lens: having all of it in from halfway on would make everybody small. It comes in as they do)
      const short = dir < 0 ? 18 * Math.max(0, Math.min(1, (76 + ball.x) / 34)) : 0;
      const gx = (GOAL_X - short) * dir;
      pts.push([gx, 4, 6], [gx, -4, 6], [gx, 0, 0]);
    }
    return pts;
  }

  /** How far over a man may stand before he's behind the buttons, in half-screens from the middle (left is minus), if he's
   *  as far down the glass as they are; 0 when he can stand where he likes. */
  private clearOf(p: { x: number; y: number }): number {
    const c = this.ctl.corner();
    if (!c || !this.r.W) return 0;
    const y = this.r.pt(p.x, p.y, 0)[1];
    const k = Math.max(0, Math.min(1, (y - c[1] - 4) / (0.1 * this.r.H)));
    if (!k || y > this.r.H * 1.04) return 0;
    const left = this.ctl.lefty;
    const in_ = Math.abs((c[0] / this.r.W) * 2 - 1) - (0.05 * this.r.H) / this.r.W;
    return (0.92 + (in_ - 0.92) * k) * (left ? -1 : 1);
  }

  /** Tell the buttons who they're on top of. */
  private behind(P: RP[], ball: RB, passTo: number) {
    const r = this.r;
    const s = this.s;
    const out: number[][] = [];
    if (this.me >= 0 && s.phase === PH.PLAY && !this.replay && this.ctl.touchUsed) {
      const ids = new Set([s.ctrl[0], ball.owner, passTo, s.ball.mode === BM.PASS ? s.ball.tgt : -1]);
      for (const i of ids) {
        const p = P[i];
        if (!p || p.st === PS.BOX) continue;
        const q = r.pt(p.x, p.y, 3.6);
        if (q[2] > 0) out.push([q[0], q[1], q[2] * 3.4]);
      }
      if (ball.owner < 0) {
        const q = r.pt(ball.x, ball.y, ball.z);
        if (q[2] > 0) out.push([q[0], q[1], 0]);
      }
    }
    this.ctl.men = out;
  }

  /** How far across the wipe is, if there's one going. */
  private wiping(): Wipe | null {
    const c = this.cut;
    if (!c) return null;
    const k = (this.t - c.at + 0.16) / 0.42;
    if (k >= 1) this.cut = null;
    if (k <= 0 || k >= 1) return null;
    if (c.gold) return { k, c: ['#ffd23f', '#16171b'], mark: 'CHAMPIONS' };
    const kit = this.r.kits[c.t];
    return { k, c: [kit.c1, kit.c2], mark: this.o.teams[c.t].name.toUpperCase() };
  }
  private render(dt: number) {
    const s = this.s;
    const r = this.r;
    let P: RP[] = s.P;
    let ball: RB = s.ball;
    const pv = this.prev;
    if (!this.replay && pv.ok && pv.a < 0.999 && this.o.mode !== 'guest') {
      const k = pv.a;
      const q = pv.P;
      P = s.P.map((p, j) => {
        const x0 = q[j * 3];
        const y0 = q[j * 3 + 1];
        // a teleport (face-off reset, penalty box) snaps rather than sliding across the floor
        if (Math.abs(p.x - x0) + Math.abs(p.y - y0) > 6) return p;
        let df = p.face - q[j * 3 + 2];
        df = Math.atan2(Math.sin(df), Math.cos(df));
        const m = { ...p, x: x0 + (p.x - x0) * k, y: y0 + (p.y - y0) * k, face: p.face - df * (1 - k) };
        if (p.st === PS.LEAP) m.stT += DT * (1 - k);
        return m;
      });
      const b = pv.b;
      if (Math.abs(s.ball.x - b[0]) + Math.abs(s.ball.y - b[1]) < 8) ball = { ...s.ball, x: b[0] + (s.ball.x - b[0]) * k, y: b[1] + (s.ball.y - b[1]) * k, z: b[2] + (s.ball.z - b[2]) * k };
    }
    if (this.o.mode === 'guest') ball = { ...ball, out: undefined };
    if (this.replay) {
      const q = tween(this.replay.f, this.replay.pos);
      P = q.P;
      ball = q.ball;
    }
    const mo = this.mo;
    if (mo?.fly && !this.replay) {
      const mk = this.maskT(pv.a);
      P = P.map((p) => (p.id === 11 ? { ...p, mk, face: facing(mo.fly!, dirOf(0), mk, p.face) } : p));
    }
    // it's just come off him: that's what everybody's looking at
    const off = !!mo?.fly && !mo.put && !this.replay && s.phase === PH.GOAL && this.t - this.moAt < MASK_SHOT && !!r.gl;
    let passTo = -1;
    if (this.me >= 0 && !this.replay && this.upNow < 0 && s.phase === PH.PLAY && s.ball.owner === s.ctrl[0] && s.ball.mode === BM.HELD) {
      // the sim keeps a sticky target each tick; fall back to a fresh pick before its first tick
      if (s.ptg[0] >= 0) passTo = s.ptg[0];
      else {
        const tg = passTarget(s, s.P[s.ctrl[0]], this.lastIn.mx, this.lastIn.my);
        if (tg) passTo = tg.id;
      }
    }
    // camera
    let tx = ball.x;
    let ty = ball.y;
    if (this.cutIn) this.lead.x = this.lead.y = this.lag = 0;
    if (!this.replay) {
      if (s.phase === PH.GOAL && s.lastScorer >= 0) {
        const sc = s.P[s.lastScorer];
        tx = sc.x * 0.6 + ball.x * 0.4;
        ty = sc.y * 0.6 + ball.y * 0.4;
      } else {
        const bt = ballTeam(s);
        if (bt >= 0) tx += dirOf(bt) * 8;
        // look ahead of the play, eased so the frame glides rather than jerks
        const mv = s.ball.owner >= 0 ? s.P[s.ball.owner] : s.ball;
        const kL = Math.min(1, dt * 2.2);
        this.lead.x += (Math.max(-9, Math.min(9, mv.vx * 0.4)) - this.lead.x) * kL;
        this.lead.y += (Math.max(-5, Math.min(5, mv.vy * 0.25)) - this.lead.y) * kL;
        tx += this.lead.x;
        ty += this.lead.y;
        if (this.me >= 0) {
          const c = s.P[s.ctrl[0]];
          const one = lone(s, 0) >= 0;
          if (c && c.st !== PS.BOX && Math.abs(c.x - ball.x) < (one ? 90 : 40)) {
            const w = one ? 0.42 : 0.3;
            tx += (c.x - tx) * w;
            ty += (c.y - ty) * w;
          }
        }
        // it's got away from everybody: hang back far enough to have whoever's after it in the picture as well
        this.after = -1;
        if (s.phase === PH.PLAY && s.ball.mode === BM.LOOSE) {
          let d = 1e9;
          for (const p of P) {
            if (p.gk || p.st === PS.BOX) continue;
            const q = Math.hypot(p.x - ball.x, p.y - ball.y) - (this.me >= 0 && p.id === s.ctrl[0] ? 18 : 0);
            if (q < d) (d = q), (this.after = p.id);
          }
        }
        const a = this.after >= 0 ? P[this.after] : null;
        const lag = a ? Math.max(0, Math.min(42, ball.x - a.x - 22)) : 0;
        this.lag += (lag - this.lag) * Math.min(1, dt * (lag > this.lag ? 4.5 : 2.2));
        tx -= this.lag;
      }
      ty *= 0.92;
    }
    // on touch the action buttons sit over the right end: let the camera run past the boards so the net stays clear
    r.padR = this.me >= 0 && this.ctl.touchUsed ? Math.max(0, GOAL_X + ((this.ctl.lefty ? 150 : 235) * r.ui) / r.cam.z - (HL + 9)) : 0;
    const three = !!r.gl;
    r.touch = this.ctl.touchUsed;
    if (this.liftWipe && this.t >= this.liftFrom - 0.17) {
      this.liftWipe = false;
      if (r.gl && CALM.flash > 0.5) this.cut = { at: this.liftFrom, t: 0, gold: true };
    }
    const liftCam = !this.replay && s.phase === PH.FINAL && !!this.lift && this.t >= this.liftFrom;
    // it's over: down to the pile, yours or theirs
    const winCam = !this.replay && !liftCam && s.phase === PH.FINAL && s.winner >= 0 && (s.winner === 0 || !this.verdict) && this.me >= 0 && P[s.lastScorer]?.team === s.winner && !P[s.lastScorer].gk && (!s.so || s.so.t === s.winner) && this.t >= this.finAt;
    // one of theirs against your goalie and nobody else in it: from in behind your own net, from when he's called till it's over
    // (and if that was the one that won it, till they've all got to him)
    const inNet = !!r.gl && !this.replay && this.me >= 0 && this.upNow >= 6 && (s.phase === PH.PLAY || s.phase === PH.WHISTLE || s.phase === PH.FINAL);
    const goalCam = (!this.replay && s.phase === PH.GOAL && s.lastScorer >= 0 && !this.o.rapid) || liftCam || winCam;
    // the man of the quarter, and what's come of the crew round him
    const his = !this.replay && s.phase === PH.QEND && this.his && this.t >= this.his.at + BREAK_AT && P[this.his.p] ? this.his : null;
    if (r.gl && !!his !== this.hisOn) {
      this.hisOn = !!his;
      r.gl.hard = !!his;
      r.gl.off = his ? [BREAK_X * 2 - 1, 0] : [0, 0];
      r.gl.shot = his ? { at: 4.6, eye: 5.0, far: P[his.p].gk ? 27 : 23 } : null;
    }
    if (r.gl && s.phase === PH.FINAL) {
      r.gl.hard = winCam && this.finAt > 0;
      r.gl.pile = winCam ? s.winner : -1;
    }
    if (his && s.pt < 0.17 && !(this.cut && this.cut.at > this.t)) this.wipeTo(this.t + s.pt, P[his.p].team);
    const big = this.big();
    // a goal out of a dive or a one-on-one plays out in the shot it happened in, then cuts to the party
    if (big && !this.replay) this.bigCam = { mode: big === 1 ? 5 : 6, who: big === 1 ? s.ctrl[0] : s.du!.p };
    else if (s.phase !== PH.GOAL && !(s.phase === PH.PLAY && s.ball.mode === BM.SHOT)) this.bigCam = null;
    const bc = this.bigCam;
    const stay = !!r.gl && !!bc && !this.replay && s.phase === PH.GOAL && s.lastScorer === bc.who && (bc.mode === 5 ? P[bc.who].st === PS.LEAP || P[bc.who].st === PS.DOWN : s.pt > (s.cfg.first ? 3.4 : 4.2) - 0.6);
    let mode = this.front ? 8 : this.replay || off ? 2 : stay ? bc!.mode : goalCam || his ? 3 : inNet ? 6 : s.phase === PH.FACEOFF ? 4 : big === 1 ? 5 : big === 2 && !!r.gl ? 6 : this.o.rapid && !this.resting && three ? 7 : ballTeam(s) === 1 ? 1 : 0;
    // the horn's gone and nobody's playing: no chasing after whoever's walking off with the ball
    const had = this.upDone && this.upNow >= 0 && s.phase !== PH.PLAY;
    const still = mode < 2 && (s.phase === PH.QEND || had || (s.phase === PH.FINAL && this.t < this.finAt)) ? this.held : null;
    if (still) {
      tx = still.x;
      ty = still.y;
      mode = still.m;
    } else if (mode < 2 && s.phase === PH.PLAY) this.held = { x: tx, y: ty, m: mode };
    let focus: { x: number; y: number } | undefined;
    const fid = this.potgOn && this.potg ? this.potg.p : liftCam ? this.hoist : s.lastScorer;
    if (his) focus = P[his.p];
    else if (off) focus = P[11];
    else if (stay) focus = P[bc!.who];
    else if ((this.replay || goalCam) && fid >= 0 && P[fid]) focus = this.replay || s.phase !== PH.GOAL ? P[fid] : partySpot(P[fid]);
    else if (mode === 5) {
      focus = P[s.ctrl[0]];
      if (r.gl) r.gl.diveSd = P[s.ctrl[0]].vy > 0 ? -1 : 1;
    } else if (mode === 6) focus = inNet && this.upDone ? (s.phase === PH.FINAL || (s.so && soSettled(s, 0)) ? { x: -52, y: 0 } : this.upAt) : P[s.du ? s.du.p : this.upNow];
    if (liftCam && P[this.hoist]) {
      tx = P[this.hoist].x;
      ty = P[this.hoist].y * 0.92;
    }
    if (r.gl) {
      r.gl.star = his ? his.p : mode === 3 && !liftCam ? s.lastScorer : -1;
      r.gl.loot = this.loot && !this.replay && !this.fight ? this.loot.list : null;
    }
    if (this.o.hero) this.heroCam(dt);
    else if (liftCam) {
      this.lifting(dt);
      this.liftCamera(dt);
    }
    if (r.gl) {
      const q = this.replay;
      // before he shoots it's about whoever has it; after, it's about him
      const on = q && (q.pos >= q.rel || ball.owner < 0 ? q.p : ball.owner);
      const m = P[on!] as RP | undefined;
      const l = off ? looseAt(mo!.fly!, P[11].mk!).p : null;
      // (his mask, on its way up, in a replay)
      const up = q && q.cam === 'chase' && mo?.fly && P[11].mk !== undefined && P[11].mk < PARKED ? looseAt(mo.fly, P[11].mk).p : null;
      r.gl.cine = l ? this.cine.go('mask', { x: l[0], y: l[1], z: l[2] }, { x: P[11].x, y: P[11].y, face: mo!.fly!.face }, dirOf(0), mo!.fly!.sd, false, this.t, dt) : q ? this.cine.go(q.cam, up ? { x: up[0], y: up[1], z: up[2], up: true } : ball, m && !(q.cam === 'chase' && q.pos >= q.rel) ? { x: m.x, y: m.y, vx: m.vx * this.rate, vy: m.vy * this.rate, low: landing(m) } : q.pos >= q.rel ? q.f[q.rel].P[q.p] : ball, q.d, q.sd, false, this.t, dt, q.st) : null;
    }
    if (r.gl && still && r.gl.keep) r.gl.keep.pts = null;
    else if (r.gl) r.gl.keep = mode < 2 ? { x: ball.x, y: ball.y, hi: this.grade || this.lag > 4 ? 1.25 : 1, clr: this.me >= 0 ? this.clearOf(ball) : 0, pts: s.phase === PH.PLAY && !this.fight ? this.inShot(P, ball, passTo) : null } : null;
    if (this.front) {
      r.part = this.paused || this.freeze > 0 ? 1 : pv.a;
      const held = this.o.barrage!.run.waiting;
      this.front.sync(r.W, r.H, this.paused || this.freeze > 0 || held ? 0 : dt * this.rate, held ? 1 : r.part, (id) => r.gl?.headOf(id));
      const hud = r.barrage!;
      hud.touch = this.ctl.touchUsed;
      hud.reach = this.ctl.reach;
      hud.ghost = (!this.ctl.moved || held) && this.o.barrage!.run.n === 1;
    }
    r.follow(tx, ty, dt, this.cutIn, mode, focus);
    this.cutIn = false;
    if (this.paperAt >= 0 && this.t >= this.paperAt) {
      this.paperAt = -1;
      this.paper();
    }
    if (this.flarePend && this.t >= this.flarePend.at) {
      // light them on the wall behind the scorer as the goal camera sees him, or the end wall in flat view
      const fp = this.flarePend;
      this.flarePend = null;
      const f = P[s.lastScorer];
      // where the swing round the scorer will be pointing once the smoke is up
      const vd = f ? r.gl?.viewDir(f, 1.6) : undefined;
      if (vd && f && fp.blast && fp.blast !== 'std') blastShow(this.fx, fp.blast, f.x, f.y, vd[0], vd[1], fp.cols);
      else if (vd && f) {
        const [dx, dy] = vd;
        let k = 1e9;
        if (Math.abs(dx) > 1e-3) k = Math.min(k, ((Math.sign(dx) * (HL - 1)) - f.x) / dx);
        if (Math.abs(dy) > 1e-3) k = Math.min(k, ((Math.sign(dy) * (HW - 1)) - f.y) / dy);
        const cx = f.x + dx * k;
        const cy = f.y + dy * k;
        // two flares either side of that spot, slid along whichever wall it is
        const onEnd = Math.abs(Math.abs(cx) - (HL - 1)) < 0.5;
        const pts = [-14, 14].map((o) => (onEnd ? { x: cx, y: Math.max(-HW + 4, Math.min(HW - 4, cy + o)) } : { x: Math.max(-HL + 8, Math.min(HL - 8, cx + o)), y: cy }));
        this.fx.flare(pts, fp.cols);
      } else this.fx.flare([{ x: fp.end * (HL - 1), y: -17 }, { x: fp.end * (HL - 1), y: 17 }], fp.cols);
    }
    const v: RView = { s, P, ball, me: this.front ? -1 : this.me, t: this.t, replay: !!this.replay, demo: this.o.mode === 'demo' || this.resting, hint: this.replay || this.ask || s.ps ? '' : this.hint, potg: this.potgOn && this.potg ? this.potg.line : undefined, dt, passTo, mode: this.o.hero && !this.o.hero.still ? 3 : mode, on: off || (this.replay && P[11]?.mk !== undefined && P[11].mk! < PARKED) ? 11 : his ? his.p : undefined, brk: this.brk >= 0, k: this.freeze > 0 ? 0 : this.rate, goal: this.verdict ? undefined : this.o.goal, called: !!this.verdict, tail: this.replay ? tailOf(this.replay.f, this.replay.pos) : undefined, calm: this.replay || this.lift ? 1 : this.me >= 0 ? 1 - Math.max(0, Math.min(1, this.ctlA)) : 0, show: liftCam, ctl: inNet ? 5 : undefined, man: this.his && s.phase === PH.QEND ? { ...this.his, on: !!his, at: BREAK_X, skip: this.canSkip() } : undefined, ...this.wanted(dt) };
    if (this.orbit) this.flyRound(v, dt);
    {
      // the moment to hit it: a pass landing on your man, or one of theirs about to let go within reach of him
      const L = this.replay ? null : this.winding();
      v.snap = L ? L.t : this.replay ? -1 : this.landing();
      v.snapOn = L ? L.on : s.ctrl[0];
      v.foe = L ? (L.near ? 2 : 1) : 0;
      const on = v.foe === 1 ? -1 : v.snap;
      if (on >= 0 && on < SNAP && this.ctl.snap >= SNAP) this.ctl.tick();
      this.ctl.snap = on;
      this.ctl.foe = !!L;
      if (L && !this.ringed && L.t > 0.5) {
        this.ringed = true;
        if (!this.hint && !this.quiet && !this.o.school && this.o.tips && !this.did.lift && !this.hintSeen.has('lift')) {
          this.hintSeen.add('lift');
          this.hintK = 'lift';
          this.hint = 'RING AT HIS FEET? HIT CHECK WHEN IT’S GREEN: UP GOES HIS STICK';
          this.hintT = 4.5;
        }
      }
      if (!L) this.ringed = false;
    }
    {
      const li = this.lastIn;
      v.aim = Number.isFinite(li.ay) ? li.ay! : Math.abs(li.my) > 0.3 ? li.my : NaN;
      v.aimZ = Number.isFinite(li.az) ? li.az! : NaN;
      const c = this.me >= 0 ? s.P[s.ctrl[0]] : null;
      if (three && c && c.st === PS.LEAP) v.odds = leapProb(s, c, (Number.isNaN(v.aim) ? Math.sign(c.vy || 1) * 0.6 : Math.max(-1, Math.min(1, v.aim))) * GOAL_HALF * AIM_REACH, Math.max(0.4, leapU(c)));
      else if (three && c && c.charge > 0 && s.ball.owner === c.id) {
        const n = Number.isNaN(v.aim) ? NaN : Math.max(-1, Math.min(1, v.aim));
        // the same call the sim makes when the ball leaves the stick, at a clean release
        const ty = (Number.isNaN(n) ? bestSide(s, c) : n) * GOAL_HALF * AIM_REACH;
        const d = Math.hypot(GOAL_X - c.x, c.y);
        const q = shotProb(s, c, 0.9, ty, false) + (Number.isFinite(v.aimZ) ? 0.04 * Math.abs(Math.max(-1, Math.min(1, v.aimZ!))) : 0) + rattleBonus(s, 0);
        v.odds = Math.max(0.02, Math.min(0.97, (1 - Math.max(0.03, shotWide(s, c, 0.9, d))) * (s.cfg.rapid ? sharp(q) : shotWorth(s, c, q, 0.9, d, false))));
        v.why = lookWhy(s, c, ty);
      }
    }
    if (this.fight) {
      const g = r.ctx;
      const B = this.brawl;
      if (B && r.gl) {
        // nobody's playing: put them all where they'd be stood, and leave the ball out of it
        r.draw({ ...v, P: B.crowd(P), ball: { ...ball, owner: -1, mode: BM.DEAD, x: 400, y: 0, z: 0, hot: false }, me: -1, demo: true, hint: '', mode: 3, calm: 1, passTo: -1, brk: false });
        g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
        const h = B.head(1);
        const w = B.glove(1, -this.fight.fside);
        this.fight.hud(g, r.W, r.H, { foe: r.gl.project(...h, []), glove: r.gl.project(...w, []) });
      } else {
        g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
        this.fight.draw(g, r.W, r.H);
      }
      const over = this.fight.outro > 0 || this.fight.intro > 0;
      if (!over) this.ctl.draw(g, { a: 'JAB', b: 'HAYMAKER', c: 'BLOCK' }, 0, false, 0, this.t, r.kits[0].c1);
    } else {
      if (this.o.school) {
        r.lesson = this.o.school.card;
        this.ctl.teach = r.lesson.key === 'g' && s.gritT[0] > 0 ? null : r.lesson.key;
      }
      r.draw(v);
    }
    if (this.resumeT > 0) {
      this.resumeT -= dt;
      const g = r.ctx;
      const k = Math.max(0, this.resumeT / 0.75);
      g.save();
      g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const sz = Math.round(56 * r.ui * (1 + (1 - (k * 3) % 1) * 0.25));
      g.font = `${sz}px ${FONT}`;
      g.globalAlpha = Math.min(1, ((k * 3) % 1) * 3);
      g.lineWidth = 8 * r.ui;
      g.strokeStyle = '#0c0d10';
      const txt = k > 0.67 ? 'READY' : k > 0.33 ? 'SET' : 'GO!';
      g.strokeText(txt, r.W / 2, r.H * 0.42);
      g.fillStyle = k > 0.33 ? '#fff' : '#ffe14a';
      g.fillText(txt, r.W / 2, r.H * 0.42);
      g.restore();
    }
    if (this.ask && !this.fight) {
      this.askCard(r.ctx, this.ask);
      this.ctl.hot.b = this.ctl.hot.c = false;
      this.ctl.draw(r.ctx, { a: '', b: 'SQUARE UP', c: 'WALK AWAY' }, 0, false, 0, this.t, r.kits[0].c1);
    } else if (this.front) {
      r.ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
      if (!this.o.barrage!.run.over && !this.front.face) this.ctl.drawHand(r.ctx);
    } else if (this.me >= 0 && !this.replay && !this.fight && !this.o.school?.hush) {
      const c = s.P[s.ctrl[0]];
      {
        // last five on our shot clock: a tick per second says shoot it
        const scv = Math.ceil(s.sc - 0.001);
        if (!this.paused && !this.quiet && s.phase === PH.PLAY && s.poss === 0 && scv >= 1 && scv <= 5 && scv !== this.lastScv) this.o.audio.play('click', { vol: 0.35 + (5 - scv) * 0.08 });
        this.lastScv = scv;
      }
      r.ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
      // controls step back while the play is dead so the celebration owns the screen
      const quiet = this.o.rapid ? 1 : s.phase === PH.GOAL || s.phase === PH.FINAL || s.phase === PH.QEND ? 0 : 1;
      this.ctlA += (quiet - this.ctlA) * Math.min(1, DT * 8);
      r.ctx.globalAlpha = this.ctlA;
      {
        // light up CHECK / HIT when the carrier is in reach
        const me = c && c.st !== PS.BOX ? c : null;
        const bo = s.ball.owner >= 0 && s.ball.mode === BM.HELD ? s.P[s.ball.owner] : null;
        const live = s.phase === PH.PLAY && !!me && !!bo && bo.team !== 0;
        const d = live ? Math.hypot(bo!.x - me!.x, bo!.y - me!.y) : 99;
        const bl = s.ball;
        // an enemy pass about to go by: swing now
        const lane = s.phase === PH.PLAY && !!me && bl.mode === BM.PASS && bl.fromTeam === 1 && me.cdCheck <= 0 && Math.hypot(bl.x + bl.vx * 0.12 - me.x, bl.y + bl.vy * 0.12 - me.y) < 6;
        const dive = s.phase === PH.PLAY && !!me && (me.st === PS.LEAP || ((bl.owner === me.id || (bl.mode === BM.PASS && bl.tgt === me.id)) && leapOk(s, me, bl.owner === me.id ? 15 : 9)));
        this.ctl.hot.b = (live && d < 4.6 && me!.cdCheck <= 0) || lane || dive;
        this.ctl.hot.c = live && d < 7.5 && me!.cdHit <= 0 && !bo!.gk;
      }
      this.behind(P, ball, passTo);
      // after the final horn there's nothing to press: let the celebration have the screen
      if (s.phase !== PH.FINAL) this.ctl.draw(r.ctx, this.labels(), s.grit[0], s.gritT[0] > 0, c ? c.charge : 0, this.t, r.kits[0].c1, s.gritT[0] / (s.rage[0] ? RAGE_TIME : GRIT_TIME), !!s.rage[0], s.gritT[0]);
      r.ctx.globalAlpha = 1;
    }
    const w = this.wiping();
    if (w) r.wipe(w);
    if (this.paused) {
      const g = r.ctx;
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, 0, r.W, r.H);
    }
  }

  /** What their captain wants to say, once there's a moment for it, and how far through saying it he is. */
  private yapNext: { at: number; text: string } | null = null;
  private yapQ = 1;
  private yapI = 0;
  private yapAt(e: 'goal' | 'quarter', team?: number, him?: boolean) {
    const o = this.o.mouth;
    if (!o || this.quiet || this.s.so) return;
    const s = this.s;
    const text = o.m.hear(e, { t: this.t, us: s.score[0], them: s.score[1], team, him, q: s.q });
    if (text) this.yapNext = { at: this.t + (e === 'goal' ? 1.4 : 0.3), text };
  }
  private yap() {
    this.maskSay();
    const o = this.o.mouth;
    if (!o || !this.r.foe) return;
    const s = this.s;
    if (this.risen >= 0 && s.phase === PH.FACEOFF && !this.replay) {
      const t = this.risen;
      this.risen = -1;
      this.dig = null;
      if (this.me >= 0) {
        this.r.foSay = t === 0 ? ['NOBODY LIES DOWN', `TWO DOWN, AND YOUR GRIT IS FULL. ${this.ctl.touchUsed ? 'TAP IT' : 'PRESS E'}`, '#9be15d'] : [`${this.o.teams[1].name} AREN’T LYING DOWN`.toUpperCase(), 'TWO UP, SO THEIR GRIT IS FULL. WATCH YOURSELF', '#ff6a5a'];
        this.o.audio.play(t === 0 ? 'ready' : 'grit', { vol: t === 0 ? 1 : 0.6 });
        this.o.audio.say(t === 0 ? 'Get up! Get up! Nobody lies down!' : 'They’re getting up! Watch yourself!', true);
        if (t === 0 && this.o.vibrate !== false) this.o.audio.buzz([30, 40, 30]);
        this.fx.roar(t, 0.8);
      }
    }
    if (this.dig && s.phase === PH.FACEOFF && !this.replay) {
      // well behind, and not having it: say so once everybody's lined up again
      const [t, by] = this.dig;
      this.dig = null;
      if (!this.quiet && this.me >= 0) {
        this.r.foSay =
          t === 0
            ? ['BACKS TO THE WALL', `${by} DOWN  ·  YOUR GRIT FILLS FASTER TILL YOU’RE BACK IN IT`, '#ff9a3a']
            : [`${this.o.teams[1].name} DIG IN`.toUpperCase(), "THEY’VE HAD ENOUGH OF THIS. DON’T LET UP NOW", '#ff6a5a'];
        this.o.audio.play('ooh', { vol: 0.7 });
        this.fx.roar(t, 0.6);
      }
    }
    if (s.phase === PH.FACEOFF && s.q !== this.yapQ) {
      this.yapQ = s.q;
      this.yapAt('quarter');
    }
    const n = this.yapNext;
    if (n && this.t >= n.at && !this.replay && !this.fight && !this.ask && (s.phase === PH.FACEOFF || s.phase === PH.PLAY)) {
      this.yapNext = null;
      this.yapI = -1;
      if (this.t - n.at < 14) this.r.yap = { t: this.t, text: n.text, life: 2.3 + n.text.length * 0.032 };
    }
    const y = this.r.yap;
    if (!y) return;
    // a syllable for every few letters, as they come up
    const k = Math.floor((this.t - y.t - 0.12) / 0.085);
    if (k > this.yapI && k >= 0 && k * 3.6 < y.text.length) {
      this.yapI = k;
      const V = VOICES[o.m.id];
      if (/[^ .,!?]/.test(y.text[Math.floor(k * 3.6)] || '')) this.o.audio.play('talk', { vol: 0.34 * V.loud, rate: V.pitch * (0.9 + Math.random() * 0.24) });
    }
  }

  /** One of them with his lid off, glaring at the other. */
  private shotOf(id: number) {
    const cv = document.createElement('canvas');
    const k = this.s.P[id].team;
    const T = this.o.teams[k];
    const roster = T.roster.map((p) => (p.look.top === TOP.LID ? { ...p, look: { ...p.look, top: TOP.BARE } } : p));
    portrait(cv, { ...T, roster }, id % 6, false, false, k ? -0.4 : 0.7, 'glare', [150, 150]);
    return cv;
  }

  /** He's in your face: square up, or walk away. */
  private askCard(g: CanvasRenderingContext2D, q: { mine: number; theirs: number; t: number }) {
    const r = this.r;
    const { W, H } = r;
    const u = Math.min(W / 844, H / 390);
    const k = 3.6 - q.t;
    const inn = 1 - (1 - Math.min(1, k / 0.28)) ** 3;
    g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
    g.fillStyle = `rgba(4,5,8,${0.62 * inn})`;
    g.fillRect(0, 0, W, H);
    const y0 = H * 0.2;
    const h = H * 0.37;
    g.save();
    g.beginPath();
    g.moveTo(0, y0 + 16 * u);
    g.lineTo(W, y0 - 16 * u);
    g.lineTo(W, y0 + h - 16 * u);
    g.lineTo(0, y0 + h + 16 * u);
    g.closePath();
    g.fillStyle = '#101116';
    g.fill();
    g.clip();
    for (const i of [0, 1]) {
      const kit = r.kits[i];
      const sd = i ? 1 : -1;
      const w = W * 0.27;
      const x = (i ? W - w : 0) + sd * (1 - inn) * w;
      g.beginPath();
      g.moveTo(i ? x + 46 * u : x, y0 - 30 * u);
      g.lineTo(i ? x + w : x + w + 0, y0 - 30 * u);
      g.lineTo(i ? x + w : x + w - 46 * u, y0 + h + 30 * u);
      g.lineTo(x, y0 + h + 30 * u);
      g.closePath();
      g.fillStyle = kit.c1;
      g.fill();
      if (this.pics) {
        const s = h * 1.12;
        // (his chest's going up and down)
        const b = Math.sin(this.t * 6 + i) * 2 * u;
        g.drawImage(this.pics[i], x + w / 2 - s / 2 + sd * 4 * u, y0 + h / 2 - s / 2 + 4 * u + b, s, s);
      }
    }
    g.restore();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const pu = 1 + 0.03 * Math.sin(this.t * 14);
    g.save();
    g.translate(W / 2, y0 + h * 0.4);
    g.rotate(-0.035);
    g.scale(pu, pu);
    g.font = `italic ${Math.round(37 * u)}px ${FONT}`;
    g.lineJoin = 'round';
    g.lineWidth = 9 * u;
    g.strokeStyle = '#0c0d10';
    g.strokeText(`${this.nm(q.theirs)} WANTS TO GO!`, 0, 0);
    g.fillStyle = '#ffe14a';
    g.fillText(`${this.nm(q.theirs)} WANTS TO GO!`, 0, 0);
    g.restore();
    g.font = `${Math.round(15.5 * u)}px ${FONT}`;
    g.fillStyle = '#e6e8ee';
    const kb = !this.ctl.touchUsed;
    g.fillText(kb ? 'K  SQUARE UP     ·     L  WALK AWAY' : 'WIN IT AND YOUR GRIT METER’S FULL', W / 2, y0 + h * 0.72);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(W * 0.34, y0 + h * 0.9, W * 0.32, 5 * u);
    g.fillStyle = '#ff4a3a';
    g.fillRect(W * 0.34, y0 + h * 0.9, W * 0.32 * Math.max(0, q.t / 3.6), 5 * u);
  }

  /** After a big hit somebody may take exception. Solo games only: the bout runs outside the sim. */
  private maybeFight(e: Ev) {
    const s = this.s;
    const o = this.o;
    if (o.mode !== 'local' || o.fights === false || this.fight || this.ask || this.askAt > 0) return;
    if (this.fightsLeft <= 0 || this.t < this.fightCd || s.phase !== PH.PLAY || s.q > 4) return;
    if (e.p === undefined || e.p2 === undefined) return;
    const a = s.P[e.p];
    const b = s.P[e.p2];
    if (!a || !b || a.team === b.team || a.gk || b.gk) return;
    // rare: a fight should feel like an event, not a routine
    if (Math.random() > (e.s === 'boards' ? 0.12 : 0.045)) return;
    this.askIds = a.team === 0 ? [a.id, b.id] : [b.id, a.id];
    this.askAt = this.t + 0.8;
  }

  /** Seconds till a pass gets to your man somewhere he could hit it first time; -1 when there isn't one on its way. (Stretched
   *  for a short one, so that inside SNAP always means now.) */
  private landing(): number {
    const s = this.s;
    const b = s.ball;
    if (this.me < 0 || s.phase !== PH.PLAY || b.mode !== BM.PASS || this.fight || (this.o.school && !this.o.school.rings)) return -1;
    const c = s.P[s.ctrl[0]];
    if (!c || c.gk || c.st !== PS.FREE || GOAL_X - c.x < 1 || Math.hypot(GOAL_X - c.x, c.y) > 44) return -1;
    const host = this.o.mode !== 'guest';
    if (host && (b.tgt !== c.id || b.fromTeam !== 0)) return -1;
    if (host) return (Math.max(0, b.eta - b.life) * SNAP) / Math.max(0.05, snapWin(b.eta));
    // (the guest's only told where the ball is and how fast it's going)
    const dx = c.x - b.x;
    const dy = c.y - b.y;
    const d = Math.hypot(dx, dy);
    const v = Math.hypot(b.vx, b.vy);
    if (s.poss !== 0 || v < 8 || b.vx * dx + b.vy * dy < 0.94 * d * v) return -1;
    return Math.max(0, d - 2.6) / v;
  }

  /** One of theirs winding up, or about to catch one in range, with your man near enough to do something about it: who, how long
   *  (on the same clock as `landing`), and whether he's within reach yet. Only the CPU: a person's thumb gives nothing away. */
  private winding(): { t: number; on: number; near: boolean } | null {
    const s = this.s;
    const b = s.ball;
    if (this.me < 0 || s.phase !== PH.PLAY || s.cfg.human[1] || this.o.mode === 'guest' || this.fight || this.big() || s.ps || s.so || (this.o.school && !this.o.school.rings)) return null;
    const c = s.P[s.ctrl[0]];
    if (!c || c.gk || (c.st !== PS.FREE && c.st !== PS.CHECK)) return null;
    let o: (typeof s.P)[0] | null = null;
    let left = 0;
    if (b.mode === BM.HELD && b.owner >= 6) {
      o = s.P[b.owner];
      if (o.charge <= 0 || o.aiCharge <= 0 || o.st !== PS.FREE) return null;
      left = ((o.aiCharge - o.charge) * 0.8) / (s.cfg.mods?.[1].charge ?? 1);
    } else if (b.mode === BM.PASS && b.fromTeam === 1 && b.tgt >= 6) {
      o = s.P[b.tgt];
      if (Math.hypot(o.x + GOAL_X, o.y) > 45) return null;
      left = b.eta - b.life;
    }
    if (!o || o.gk || (s.rage[1] > 0 && s.gritT[1] > 0)) return null;
    const d = Math.hypot(c.x - o.x, c.y - o.y);
    return d > 13 ? null : { t: (Math.max(0, left) * SNAP) / LIFT, on: o.id, near: d < LIFT_REACH + (s.cfg.mods?.[0].reach ?? 0) };
  }

  /** One of this side's has just come back off the goalie or the iron, and they're still at it. */
  private secondGo(t: number): boolean {
    return this.spilt.t === t && this.t - this.spilt.at < 4;
  }

  private labels(): Labels {
    const L = this.names();
    const on = this.o.school?.on;
    if (on === undefined) return L;
    // a lesson: what the buttons really say, but only the ones it's about
    const f = this.s.phase === PH.FACEOFF;
    return { a: on.includes('a') && !f ? L.a : '', b: on.includes('b') ? L.b : '', c: on.includes('c') && !f ? L.c : '' };
  }

  private names(): Labels {
    const s = this.s;
    if (s.phase === PH.FACEOFF) return (this.lab = { a: '', b: 'DRAW', c: '' });
    // one man in on a goalie: what you'll be doing if he's yours, and nothing at all when there's nothing for a button to do
    if (this.upNow >= 0 && s.phase !== PH.GOAL) return (this.lab = this.upNow === s.ctrl[0] && !this.upDone ? { a: '', b: 'SHOOT', c: 'DODGE' } : { a: '', b: '', c: '' });
    // dead ball: hold the last labels rather than flicker to the other side's
    if (s.phase !== PH.PLAY && this.lab) return this.lab;
    const bt = ballTeam(s);
    const c = s.P[s.ctrl[0]];
    const toMe = s.ball.mode === BM.PASS && s.ball.tgt === c.id && s.ball.fromTeam === 0;
    if (c.st === PS.LEAP) return (this.lab = { a: '', b: 'LET GO', c: '' });
    if (this.big() === 2) return (this.lab = { a: '', b: '', c: Math.hypot(c.x - s.P[s.du!.p].x, c.y - s.P[s.du!.p].y) < 8 ? 'HIT' : '' });
    if (toMe && leapOk(s, c, 9)) return (this.lab = { a: 'PASS', b: 'ALLEY-OOP', c: 'DODGE' });
    if (s.ball.owner === c.id && leapOk(s, c)) return (this.lab = { a: 'PASS', b: 'DIVE', c: 'DODGE' });
    if (toMe) return (this.lab = { a: 'PASS', b: this.ctl.snap >= 0 && this.ctl.snap < SNAP ? 'NOW!' : 'ONE-TIME', c: 'DODGE' });
    if (s.ball.owner === c.id) return (this.lab = { a: 'PASS', b: 'SHOOT', c: 'DODGE' });
    // a teammate has it: ask for it, or ask and hold the one-timer
    const you = lone(s, 0) === c.id;
    if (bt === 0 && (you || s.ball.mode === BM.HELD)) {
      const q = you ? pickAt(s, c) : null;
      return (this.lab = { a: 'CALL', b: 'ONE-TIME', c: s.say?.pick || (q && Math.hypot(q.x - c.x, q.y - c.y) < 9) ? 'PICK' : 'DODGE' });
    }
    if (bt === 0) return (this.lab = { a: 'PASS', b: 'SHOOT', c: 'DODGE' });
    // a shooter winding up with you in his lane: HIT lays you down in front of it
    // (JUST YOU: there's nobody to switch to. Ask for the man with it, or for a hand with him)
    const o = s.ball.owner >= 6 ? s.P[s.ball.owner] : null;
    const a = !you ? 'SWITCH' : o && !o.gk ? (o.id === c.mark ? 'HELP!' : 'MINE!') : this.lab?.a === 'HELP!' ? 'HELP!' : 'MINE!';
    const again = looseInFront(s, 0) && Math.hypot(c.x - s.ball.x, c.y - s.ball.y) < 10;
    return (this.lab = { a, b: again ? 'SHOOT' : this.ctl.snap >= 0 && this.ctl.snap < SNAP ? 'NOW!' : 'CHECK', c: c && blockLane(s, c) ? 'BLOCK' : 'HIT' });
  }

  // ---------------------------------------------------------------- events

  /** A decision worth slowing down for: 1 your man's diving with it (or for it), 2 one of theirs is in on your goalie. */
  /** The camera the last big chance was shot from, and who had it. */
  private bigCam: { mode: 5 | 6; who: number } | null = null;

  private big(): 0 | 1 | 2 {
    const s = this.s;
    if (this.me < 0 || this.replay || this.fight || s.phase !== PH.PLAY) return 0;
    const c = s.P[s.ctrl[0]];
    const b = s.ball;
    if (c && c.st === PS.LEAP && (b.owner === c.id || (b.mode === BM.PASS && b.tgt === c.id))) return 1;
    return s.du && s.P[s.du.p].team === 1 && steered(s, 0) ? 2 : 0;
  }

  /** Nobody between the carrier and the net, and he's going: call it, once. */
  private breakaway() {
    if (this.o.school || this.o.rapid || this.front) return;
    const s = this.s;
    const b = s.ball;
    let who = -1;
    if (s.phase === PH.PLAY && b.mode === BM.HELD && b.owner >= 0 && !this.replay && clearChance(s, s.P[b.owner])) who = b.owner;
    if (this.psOn >= 0) {
      // penalty shot: the camera leans in, but it's not a breakaway call
      this.brk = s.phase === PH.PLAY && !this.replay ? this.psOn : -1;
      return;
    }
    // (shouted when he really is in alone: in range, and nobody within three strides of him. It's worth hearing a few times a game)
    const c = who >= 0 ? s.P[who] : null;
    const alone = !!c && Math.abs((c.team ? -GOAL_X : GOAL_X) - c.x) < 50 && s.P.every((o) => o.team === c.team || o.gk || o.st === PS.BOX || o.st === PS.DOWN || Math.hypot(o.x - c.x, o.y - c.y) > 9);
    const first = alone && !this.brkOn;
    this.brkOn = alone;
    if (c && first && this.t - this.brkT > 12 && !this.quiet) {
      this.brkT = this.t;
      const ours = c.team === 0;
      this.fx.pop(c.x, c.y, 'BREAKAWAY!', ours ? '#3cf0ff' : '#ff4a3a', 1.05, 8);
      this.fx.hype = Math.min(1, this.fx.hype + 0.4);
      this.o.audio.play('ooh', { vol: 0.7 });
      if (Math.random() < 0.6) this.o.audio.say(ours || this.me < 0 ? pick(['He is in alone!', 'Breakaway!', 'Nobody near him!']) : pick(['Somebody catch him!', 'He is behind everybody!']));
      if (ours && this.me >= 0 && this.o.vibrate !== false) this.o.audio.buzz(20);
    }
    this.brk = who;
  }

  /** Call out a player's trait over his head when it just made the difference. */
  private traitPop(pid: number) {
    const p = this.s.P[pid];
    if (!p?.tr || this.quiet) return;
    if (this.t - (this.trT.get(pid) ?? -99) < 5) return;
    this.trT.set(pid, this.t);
    const T = TRAITS[p.tr];
    this.fx.pop(p.x, p.y, '★ ' + T.name, T.color, 0.6, 10.6);
  }

  private nm(pid: number) {
    return shortName(this.o.teams[pid < 6 ? 0 : 1].roster[pid % 6].name).toUpperCase();
  }
  private num(pid: number) {
    return this.o.teams[pid < 6 ? 0 : 1].roster[pid % 6].num;
  }

  private events(evs: Ev[]) {
    const s = this.s;
    const fx = this.fx;
    const au = this.o.audio;
    const q = this.quiet;
    const kits = this.r.kits;
    const sfx = (n: string, vol = 1) => {
      if (!q) au.play(n, { vol });
    };
    const say = (t: string, pr = false) => {
      if (!q) au.say(t, pr);
    };
    const buzz = (ms: number | number[]) => {
      if (!q && this.o.vibrate !== false) au.buzz(ms);
    };
    // (RAPID FIRE says what happened to it across the middle of the screen, once)
    const word: Fx['pop'] = (...a) => {
      if (!this.o.rapid) fx.pop(...a);
    };
    for (const e of evs) {
      const p = e.p !== undefined && e.p >= 0 ? s.P[e.p] : null;
      const mine = e.t === 0 || (p && p.team === 0 && e.t === undefined);
      if (this.me >= 0 && (e.p === this.s.ctrl[this.me] || (e.k.startsWith('grit') && e.t === this.me) || (e.k === 'read' && mine))) {
        this.did[e.k] = (this.did[e.k] || 0) + 1;
        if (e.k === 'shot') for (const w of ['qs', 'btb', 'snap', 'dug']) if (e.s?.includes(w)) this.did[w] = (this.did[w] || 0) + 1;
        if (e.k === 'leap' && e.v) this.did.oop = (this.did.oop || 0) + 1;
      }
      switch (e.k) {
        case 'pass':
          if (p) {
            const to = s.P[e.p2 ?? -1];
            fx.passT[p.id] = PASS_T;
            fx.passA[p.id] = to ? Math.atan2(to.y - p.y, to.x - p.x) : p.face;
          }
          if (e.v) {
            // floated over a man in the lane: softer release, a little air under it
            sfx('pass', 0.6);
            sfx('whiff', 0.7);
            if (p && p.team === 0 && this.me >= 0) fx.pop(p.x, p.y, 'OVER THE TOP', '#9fe8ff', 0.6);
          } else sfx('pass');
          break;
        case 'fake':
          sfx('whiff', 0.8);
          if (p) {
            fx.fakeT[p.id] = FAKE_T;
            fx.pop(p.x, p.y, 'PUMP FAKE!', '#3cf0ff', 0.85);
          }
          buzz(10);
          break;
        case 'catch':
          sfx('catch');
          if (p) fx.catchT[p.id] = CATCH_T;
          if (p && p.team === 0 && this.me >= 0) buzz(12);
          break;
        case 'pickup':
          sfx('scoop');
          if (p && p.team !== this.spilt.t) this.spilt.at = -99;
          if (p) fx.scoopT[p.id] = SCOOP_T;
          if (p && p.team === 0 && this.me >= 0) buzz(15);
          break;
        case 'leap':
          sfx('whiff', 1);
          sfx('dodge', 0.8);
          if (p) {
            fx.dust(p.x, p.y, 8, this.o.arena.dust);
            if (this.big() !== 1) fx.pop(p.x, p.y, e.v ? 'GOES UP FOR IT!' : 'TAKES OFF!', p.team === 0 ? '#3cf0ff' : '#ff4a3a', 1, 9);
            fx.hype = Math.min(1, fx.hype + 0.35);
            sfx('ooh', 0.7);
            if (p.team === 0) this.feats.leap = (this.feats.leap || 0) + 1;
            if (p.team === 0 && this.me >= 0) buzz(24);
          }
          break;
        case 'land':
          sfx('thud', 0.6);
          fx.kick(0.18);
          break;
        case 'stuffed':
          sfx('hit');
          sfx('ooh', 0.8);
          fx.kick(0.6);
          fx.impact(e.x!, e.y!, true, [kits[0].c1, kits[1].c1, '#fff']);
          fx.pop(e.x!, e.y!, pick(['STUFFED!', 'NOT TODAY!', 'NO WAY THROUGH!']), e.t === 0 ? '#2bd65b' : '#ff4a3a', 1.15, 8);
          if (e.t === 0 && this.me >= 0) say(pick(['Stood him up!', 'Nothing doing!']));
          buzz(45);
          break;
        case 'chance':
          // one of theirs in on your goalie: everything goes quiet
          if (e.t === 1 && this.me >= 0) {
            sfx('ready', 0.7);
            sfx('ooh', 0.5);
            this.told = false;
            if (Math.random() < 0.5) say(pick(['One on one!', 'Which way is he going?', 'Read him!']), true);
          }
          break;
        case 'read':
          if (e.t === 0 && this.me >= 0) {
            sfx('whiff', 0.7);
            buzz(18);
          }
          break;
        case 'shot':
          this.lastShot = e.s || '';
          sfx('shot', 0.6 + Math.min(1, e.v || 0) * 0.5);
          if (p) {
            fx.shootT[p.id] = RIP_T;
            fx.passT[p.id] = fx.fakeT[p.id] = 0;
            fx.btb[p.id] = !!e.s?.includes('btb');
            if (fx.btb[p.id]) {
              word(p.x, p.y, 'BEHIND THE BACK!', '#ffe14a', 0.95, 7.6);
              sfx('ooh', 0.8);
              this.fx.hype = Math.min(1, this.fx.hype + 0.25);
            }
            const bb = s.ball;
            if (this.has('cannon')) fx.muzzle(bb.x, bb.y, bb.z, bb.vx, bb.vy);
            const mph = Math.round(Math.hypot(bb.vx, bb.vy, bb.vz) * 0.82);
            this.mph[p.team] = mph;
            if (p.team === 0 && this.me >= 0 && mph >= 95) word(p.x, p.y, `${mph} MPH`, '#ffffff', 0.62, 4.6);
            if (p.team === 0 && this.me >= 0) buzz(Math.round(16 + Math.min(1, e.v || 0) * 22));
            if (p.team === 0 && this.me >= 0) this.shotAim = this.t - this.aimKeep.t < 0.4 ? Math.abs(this.aimKeep.y) : NaN;
            if (p.team === 0 && this.me >= 0) fx.zoomKick = Math.max(fx.zoomKick, 0.35 + Math.min(1, e.v || 0) * 0.35);
            if (e.s?.includes(' tr')) this.traitPop(p.id);
            if (e.s?.includes('dime') && e.p2 !== undefined) this.traitPop(e.p2);
            if (e.s?.includes('air')) word(p.x, p.y, e.s.includes('qs') ? 'ALLEY-OOP!' : 'IN MID-AIR!', '#ffe14a', 1, 9);
            else if (e.s?.includes(' dug') && p.team !== 0 && this.me >= 0) sfx('rip');
            else if (e.s?.includes(' snap') || e.s?.includes(' dug')) {
              word(p.x, p.y, e.s.includes(' snap') ? 'SNAP!' : this.secondGo(p.team) ? 'PUT BACK!' : 'QUICK HANDS!', '#8dffb0', 1.15);
              sfx('rip');
            } else if (e.s?.includes('qs')) {
              // (theirs is news when it goes in, and that has its own way of telling you)
              if (p.team === 0 || this.me < 0) word(p.x, p.y, 'QUICK STICK!', '#3cf0ff', 0.9);
            } else if (e.s?.includes('perfect')) {
              word(p.x, p.y, 'LASER!', '#2bd65b', 1);
              sfx('rip');
            } else if (p.team === 0 && this.me >= 0 && (e.v || 0) > perfectWin(p)[1] + 0.02) fx.pop(p.x, p.y, 'HELD TOO LONG', '#ff7a5a', 0.75);
            else if (p.team === 0 && this.me >= 0 && p.id === s.ctrl[0] && !e.s?.includes('btb') && (e.v || 0) > 0.4 && (e.v || 0) < perfectWin(p)[0] - 0.03) fx.pop(p.x, p.y, 'A BIT EARLY', '#c8cdd6', 0.6);
          }
          break;
        case 'goal': {
          if (this.o.rapid) {
            this.netted();
            break;
          }
          const t = e.t!;
          const kit = kits[t];
          const gx = dirOf(t) * GOAL_X;
          let later: (() => void) | null = null;
          this.goalAt = this.t;
          const off = this.maskGoal(t, e.p!);
          // (everything that's for the man who scored waits for the camera to get to him)
          const hold = off ? MASK_SHOT : 0;
          sfx('net');
          sfx('horn', 0.9);
          sfx('cheer', t === 0 || this.me < 0 ? 1 : 0.45);
          fx.flash = 0.6;
          fx.flashColor = kit.c1;
          fx.kick(1);
          fx.hype = 1;
          fx.glee = t === 0 || this.me < 0 ? 1 : 0.3;
          fx.roar(t, 1);
          fx.net[t === 0 ? 1 : 0] = 1;
          // your own way of celebrating, if you've earned one; paper and flares otherwise
          const bl = this.me >= 0 && this.r.gl ? blastById(t === 0 ? this.o.blast : this.o.theirs?.blast).id : 'std';
          if (off) this.cues.push({ at: this.t + hold, f: () => fx.confetti(gx - dirOf(t) * 3, 0, [kit.c1, kit.c2, '#ffffff', '#ffe14a']) });
          else if (bl === 'std') fx.confetti(gx - dirOf(t) * 3, 0, [kit.c1, kit.c2, '#ffffff', '#ffe14a']);
          else blastAt(fx, bl, gx, 0, -dirOf(t), [kit.c1, kit.c2]);
          // and the net's full of whatever the month is
          if (t === 0 || this.me < 0) {
            const M = this.r.gl?.mon;
            if (M) {
              this.cues.push({ at: this.t + hold, f: () => shower(fx, M, gx - dirOf(t) * 4, 0, bl === 'std' ? 34 : 16, -dirOf(t)) });
              // (and again round the lot of them, once they've got to him)
              later = () => {
                const to = partySpot(s.P[e.p!]);
                shower(fx, M, to.x, to.y, bl === 'std' ? 30 : 16);
              };
            }
            if (t === 0 && !s.so) this.loot?.burst(dirOf(0), 2);
          }
          // flares off the end wall behind their net, in the scorers' colours
          if (!s.so || s.cfg.shootout) this.flarePend = { at: this.t + 0.4 + hold, cols: [kit.c1, kit.c2], end: dirOf(t), blast: bl };
          fx.zoomKick = 1;
          const g = s.stats[e.p!]?.g ?? 0;
          this.psOn = this.upNow = -1;
          const ft = this.feats;
          if (t === 0) {
            if (e.s?.startsWith('ps') && !s.so) ft.psg++;
            if (e.s?.includes('btb')) ft.btbg++;
            if (e.s?.includes(' air')) ft.airg = (ft.airg || 0) + 1;
            if (e.s?.includes('oop')) ft.oop = (ft.oop || 0) + 1;
            if (this.lastShot.includes(' snap')) ft.snapg = (ft.snapg || 0) + 1;
            if (e.s?.includes('gold')) ft.goldg++;
            if (e.s?.includes('rage')) ft.rgoal = (ft.rgoal || 0) + 1;
          }
          this.yapAt('goal', t, t === 1 && this.o.mouth?.who === e.p! % 6);
          const links = +(/sty(\d)/.exec(e.s || '')?.[1] || 0);
          if (t === 0 && links) ft.sty = Math.max(ft.sty || 0, links);
          ft.down = Math.max(ft.down, s.score[1] - s.score[0]);
          let head = 'GOAL!';
          const won = s.q > 4 || soSettled(s, 1);
          if (won) head = 'WINNER!';
          else if (g === 3) head = 'HAT TRICK!';
          else if (e.v) head = 'UNSTOPPABLE!';
          else if (e.s?.includes('oop')) head = 'ALLEY-OOP!';
          else if (e.s?.includes(' air')) head = pick(['TAKES FLIGHT!', 'OVER THE CREASE!', 'HANG TIME!']);
          else if (e.s?.includes('btb')) head = 'BEHIND THE BACK!';
          else if (this.lastShot.includes(' snap')) head = pick(['SNAPPED IN!', 'FIRST TIME!', 'ONE TOUCH!']);
          else if (e.s?.startsWith('pp')) head = 'POWER PLAY GOAL!';
          else if (e.s?.startsWith('ps')) head = s.so ? 'SCORES!' : 'PENALTY SHOT GOAL!';
          const again = this.secondGo(t) && !s.so;
          this.spilt.at = -99;
          if (again && head === 'GOAL!') head = pick(['CLEANED UP!', 'GARBAGE GOAL!', 'SECOND HELPING!']);
          if (e.s?.includes('gold') && head === 'GOAL!') head = 'GOLD GOAL!';
          if (e.s?.includes('rage') && (head === 'GOAL!' || head === 'UNSTOPPABLE!')) head = 'RAMPAGE GOAL!';
          // where it went in, so picking a spot pays off on screen. (Nothing goes in off a post: one that hits it stays out)
          const by = Math.abs(s.ball.y);
          const bz = s.ball.z;
          const mid = by > GOAL_HALF * 0.72 ? 'INSIDE THE POST' : 'PAST HIS HIP';
          const low = Math.abs(s.ball.y - s.P[t ? 5 : 11].y) < 0.9 ? 'FIVE HOLE' : 'ALONG THE FLOOR';
          const spot = by > GOAL_HALF * 0.55 ? (bz > GOAL_H * 0.55 ? 'TOP CORNER' : bz < 1.4 ? 'LOW CORNER' : mid) : bz < 1.3 ? low : bz > GOAL_H * 0.7 ? 'UNDER THE BAR' : '';
          const who = `#${this.num(e.p!)} ${this.nm(e.p!)}`;
          const mph = this.mph[t];
          const heat = s.P[e.p!]?.hot && s.P[e.p!].qg === 2;
          if (heat && head === 'GOAL!') head = 'HOT HAND!';
          if (links >= 3 && (head === 'GOAL!' || head === 'HOT HAND!')) head = 'SHOWTIME!';
          // one of yours, and one to remember
          const big = t === 0 && this.me >= 0 && !s.so && this.o.you?.i === e.p ? goalCall(this.o.you!.g + g) : '';
          if (big && s.q <= 4 && g !== 3) head = big + '!';
          // worth more than one, and why
          const pays = +(/ x(\d)/.exec(e.s || '')?.[1] || 1);
          const counts = pays > 1 ? `COUNTS ${COUNT[pays] || pays}` : '';
          const why = pays > 1 ? WORTH.filter(([k]) => e.s!.includes(' ' + k)).map(([, w]) => w).join(' + ') : '';
          if (pays > 2 && s.q <= 4) {
            head = counts + '!';
            fx.roar(t, 1);
          }
          const sub = (links >= 2 ? `STYLE x${links}  ·  ` : '') + (pays > 2 ? `${why}  ·  ` : pays > 1 ? `${why}, ${counts}  ·  ` : '') + (e.s?.includes('rage') ? 'THEIR GRIT IS GONE  ·  ' : '') + who + (e.p2 !== undefined && e.p2 >= 0 ? `  ·  FROM ${this.nm(e.p2)}` : again ? '  ·  OFF THE REBOUND' : spot || mph ? '' : '  ·  UNASSISTED') + (spot ? `  ·  ${spot}` : '') + (mph >= 60 ? `  ·  ${mph} MPH` : '') + (heat && head !== 'HOT HAND!' ? '  ·  HOT HAND' : '');
          this.mph[t] = 0;
          if (off) {
            const q = this.mo!;
            const M = MASKS[q.i];
            const tail = q.live ? `${M.name} IS YOURS` : q.own ? 'ANOTHER ONE FOR THE SHELF' : `HE’D ONLY GIVE IT UP ON ${q.need}`;
            fx.banner('MASK OFF!', `${COUNT[STRAIGHT]} STRAIGHT PAST ${this.nm(11)}  ·  ${tail}`, '#ffd23f', '#14151a', true, hold, true);
            const [h1, s1] = [head, sub];
            this.cues.push({ at: this.t + hold, f: () => fx.banner(h1, s1, kit.c1, kit.c2, true, 1.5) });
            head = 'MASK OFF!';
          } else fx.banner(head, sub, kit.c1, kit.c2, true, 2.4);
          // the ones worth a few rockets
          if (t === 0 && this.me >= 0 && (off || g === 3 || links >= 3 || pays > 2 || won || head === 'RAMPAGE GOAL!' || big)) fx.later(0.7 + hold * 0.7, () => this.rockets(3));
          const pretty0 = off || links >= 2 || heat || pays > 1 || /gold|deep|rage|btb|air/.test(e.s || '');
          this.goalN++;
          const pts = Math.max(1, s.score[t] - this.had[t]);
          this.had = [s.score[0], s.score[1]];
          if (e.p !== undefined && e.p >= 0) {
            // what makes a goal the one to show again: yours, late, pretty, or the winner
            const pretty = (off ? 9 : 0) + (s.q > 4 ? 6 : 0) + (e.s?.includes('btb') ? 4 : 0) + (e.s?.includes('oop') ? 6 : e.s?.includes(' air') ? 4.5 : 0) + (e.s?.startsWith('ps') ? 3 : 0) + (g === 3 ? 3 : 0) + (e.v ? 2 : 0) + (heat ? 1 : 0) + (e.s?.includes('gold') ? 2 : 0) + (links >= 2 ? links * 1.5 : 0);
            const sc = (t === 0 ? 5 : 0) + pretty + (spot === 'TOP CORNER' ? 1.5 : spot ? 0.8 : 0) + (mph >= 70 ? 1 : 0) + (s.q >= 4 ? 0.5 : 0) + (e.p2 !== undefined && e.p2 >= 0 ? 0.3 : 0);
            const tags = [links >= 2 ? `STYLE x${links}` : '', heat ? 'HOT HAND' : '', counts, spot, mph >= 60 ? `${mph} MPH` : ''].filter(Boolean);
            const line = [who, head !== 'GOAL!' ? head.replace('!', '') : '', links >= 2 ? `STYLE x${links}` : '', spot, mph >= 60 ? `${mph} MPH` : ''].filter(Boolean).join('  ·  ');
            if (this.o.mode === 'local') this.potgPend = { at: this.t + 1.0, idx: this.frames.length, sc, p: e.p, n: this.goalN, line };
            if (t === 0 && this.me >= 0 && !this.o.school) {
              const o = this.o;
              const cl = Math.max(0, Math.ceil(s.clock - 0.001));
              const when = s.so ? 'SHOOTOUT' : s.q > 4 ? 'SUDDEN DEATH' : `${o.run || o.party ? '' : `Q${s.q}  `}${Math.floor(cl / 60)}:${String(cl % 60).padStart(2, '0')}`;
              this.clipPend = {
                at: this.t + (off ? 3.4 : 2.25),
                pic: this.t + (off ? 0.95 : 1.5),
                idx: this.frames.length,
                c: { set: { cfg: o.cfg, teams: o.teams, arena: o.arena, party: o.party ?? o.rules, celly: o.celly, trail: o.trail, head: o.head, ball: o.ball, blast: o.blast, theirs: o.theirs }, p: e.p, a: e.p2 ?? -1, num: this.num(e.p), name: this.nm(e.p), head, tags, score: [s.score[0], s.score[1]], pts, when, sc, air: / air|oop/.test(e.s || ''), grit: s.gritT[0] > 0, gold: !!e.s?.includes('gold'), mask: this.mo && (this.mo.cracks || this.mo.fly) ? { hurt: [this.mo.cracks, this.mo.tape], f: this.mo.fly ?? undefined, off } : undefined },
              };
            }
          }
          if (later) this.cues.push({ at: this.t + hold + 0.95, f: later });
          this.slow = off ? 1.15 : 0.5;
          this.slowK = off ? 0.36 : 0.32;
          this.goalIdx = this.frames.length;
          // Seen again if it's worth it: pretty, or one that settles something, or yours when there hasn't been one for a while. The
          // plain ones they get are over and done with before they've had time to sting. (Online there's somebody at the other end
          // of it, so nobody's side counts.)
          const net = this.o.mode === 'host' || this.o.mode === 'guest';
          const settles = won || s.score[t] >= (s.cfg.first || 99) || (s.q === 4 && s.clock < 45 && Math.abs(s.score[0] - s.score[1]) <= 1);
          const quick = !!(this.o.run || this.o.party);
          const worth = net || t === 0 || this.me < 0 ? pretty0 || settles || g === 3 || this.lastShot.includes(' snap') || (!!e.s?.startsWith('ps') && !s.so) || (!net && !quick && !s.so && this.plain > 0) : off;
          if (t === 0) this.plain = worth ? 0 : this.plain + 1;
          // (cut short a moment later, so the beaten side still get their second to take it in)
          if (!worth && this.canSkip()) {
            const t0 = this.t;
            this.cues.push({ at: t0 + 0.8, f: () => (s.pt = Math.min(s.pt, (t === 0 ? (s.so ? 2.9 : 3.4) : 2.4) - (this.t - t0))) });
          }
          if (worth && this.o.replays !== false && this.o.mode !== 'demo') {
            this.replayAt = this.t + (this.r.gl ? 2.4 + (off ? MASK_SHOT - 1 : 0) : 1.5);
            this.wipeTo(this.replayAt, e.t ?? 0);
          }
          if (off) say(pick(['Off comes the mask!', 'He knocked it clean off him!', 'His mask is gone!']), true);
          else say(g === 3 ? 'Hat trick!' : again ? 'He puts it right back in!' : goalSay(spot), true);
          buzz(off ? [30, 30, 160, 60, 60] : t === 0 ? [60, 40, 120] : 80);
          break;
        }
        case 'save':
          // shot it into the goalie from the middle: worth a word of coaching
          if (p && p.team === 1 && this.me >= 0 && !(this.shotAim > 0.6)) this.coach = true;
          sfx('save');
          sfx('ooh', 0.7);
          if (p && p.team === 0 && this.me >= 0 && this.lastShot.includes(' read')) {
            // you called it: the biggest cheer there is that isn't a goal
            fx.banner(pick(['ROBBED HIM!', 'READ HIM LIKE A BOOK!', 'NOT IN YOUR HOUSE!']), `${this.nm(p.id)} KNEW ALL ALONG` + (this.upNow >= 0 || s.so ? '' : '  ·  YOUR BALL, GO!'), kits[0].c1, '#3cf0ff', true, 1.7);
            this.feats.read = (this.feats.read || 0) + 1;
            this.slow = 0.35;
            this.slowK = 0.35;
            fx.hype = 1;
            fx.kick(0.5);
            sfx('cheer', 0.9);
            addGrit(s, 0, 0.15);
            say(pick(['He read him all the way!', 'Robbed!', 'What a save!']), true);
            buzz([40, 30, 80]);
          } else if (p && !e.v && !s.ps && !s.so) {
            // (he's stopped it and hasn't got it: that's what there is to know)
            word(p.x, p.y, 'REBOUND!', '#ffe14a', 1.1);
            this.spilt = { t: 1 - p.team, at: this.t };
          } else if (p) word(p.x, p.y, pick(SAVE_WORDS), '#3cf0ff', 1);
          this.lastShot = '';
          if (p) fx.roar(p.team, 0.55);
          if (p?.tr === 'wall') this.traitPop(p.id);
          fx.hype = Math.min(1, fx.hype + 0.35);
          fx.kick(0.3);
          if (Math.random() < 0.4) say(pick(this.t === this.spilt.at ? LOOSE_SAY : SAVE_SAY));
          break;
        case 'post':
          this.spilt = { t: e.t ?? -1, at: this.t };
          sfx('post');
          word(e.x!, e.y!, 'PING!', '#ffe14a', 1.1);
          fx.sparks(e.x!, e.y!, 4, 12, '#fff3b0');
          fx.kick(0.4);
          fx.hype = Math.min(1, fx.hype + 0.3);
          sfx('ooh', 0.6);
          break;
        case 'wide':
          // a near thing from your own man gets a groan; the rest just go
          if (e.t === 0 && this.me >= 0) {
            word(s.ball.x, s.ball.y, Math.abs(s.ball.y) < GOAL_HALF + 0.6 ? 'OVER THE TOP' : 'WIDE', '#c9ccd3', 0.7);
            sfx('ooh', 0.35);
          }
          break;
        case 'block':
          sfx('check');
          sfx('thud');
          if (e.v) {
            // sold out and ate it: the bench loves that more than a goal
            const ours = !!p && p.team === 0;
            if (ours) this.feats.lay++;
            fx.pop(e.x!, e.y!, pick(['SOLD OUT!', 'ATE IT!', 'LAID OUT!']), ours ? '#3cf0ff' : '#ff4a3a', 1.15, 8);
            fx.hype = Math.min(1, fx.hype + 0.45);
            if (p) fx.roar(p.team, 0.7);
            fx.kick(0.45);
            sfx('cheer', ours || this.me < 0 ? 0.7 : 0.3);
            if (Math.random() < 0.7) say(pick(['He sold out for that one!', 'Laid out and blocked it!', 'What a block!', 'Took one for the team!']), true);
            if (ours && this.me >= 0) this.o.audio.buzz(30);
          } else word(e.x!, e.y!, 'BLOCKED!', '#fff', 0.9);
          break;
        case 'layout':
          sfx('whiff', 0.7);
          sfx('thud', 0.5);
          break;
        case 'swap':
          sfx('click', 0.7);
          if (p) fx.pop(p.x, p.y, 'I’VE GOT HIM!', '#3cf0ff', 0.8);
          break;
        case 'help': {
          sfx('click', 0.7);
          if (p) fx.pop(p.x, p.y, 'HELP!', '#3cf0ff', 0.8);
          const m = s.P[e.p2!];
          if (m) fx.pop(m.x, m.y, 'COMING!', '#fff', 0.7);
          break;
        }
        case 'call':
          if (e.p === s.ctrl[0]) {
            sfx('click', 0.6);
            fx.pop(s.P[e.p].x, s.P[e.p].y, 'HERE!', '#3cf0ff', 0.8);
          }
          break;
        case 'pick': {
          // somebody's just run into a man he never saw
          const near = this.me >= 0 && s.ball.owner >= 0 && s.P[s.ball.owner].team === e.t;
          sfx('hit', 0.75);
          sfx('thud', 0.6);
          fx.impact(e.x!, e.y!, false, [kits[0].c1, kits[1].c1, '#fff']);
          fx.dust(e.x!, e.y!, 5, this.o.arena.dust);
          fx.hitT[e.p2!] = 0.26;
          fx.kick(0.22);
          if (near) {
            sfx('ooh', 0.35);
            fx.pop(e.x!, e.y!, e.t === 0 ? pick(['SOLID PICK!', 'BRICK WALL!', 'SCREENED!']) : 'PICKED!', e.t === 0 ? '#2bd65b' : '#ff4a3a', 0.95);
          }
          if (e.t === 0 && s.ball.owner === s.ctrl[0]) buzz(12);
          break;
        }
        case 'intercept':
          sfx('catch');
          sfx('ooh', 0.5);
          word(e.x!, e.y!, 'PICKED OFF!', mine ? '#2bd65b' : '#ff4a3a', 1);
          break;
        case 'check':
          sfx('check', 0.8);
          if (e.x !== undefined) fx.sparks(e.x, e.y!, 4, 4, '#ffffff', 14);
          break;
        case 'heart':
          this.dig = [e.t!, e.v || 3];
          break;
        case 'tactic': {
          // the CPU changing its plan: worth a heads-up
          const t = e.t!;
          const d = e.v || 0;
          const o = +(e.s || 0);
          const ab = this.o.teams[t].abbr;
          const word = d > 0 ? `${ab} PRESSING` : d < 0 ? `${ab} PACK IT IN` : o > 0 ? `${ab} CRASHING THE NET` : `${ab} BACK TO NORMAL`;
          const why = d > 0 ? 'Down late, so it’s two men on the ball. Find the open one.' : d < 0 ? 'Protecting a lead. Shooting lanes will be clogged.' : o > 0 ? 'Playing from behind. Three to the net on every shot.' : '';
          if (!this.quiet && why) fx.banner(word, why, '#16171b', kits[t].c1, false, 2.4);
          break;
        }
        case 'hot':
          if (p) {
            // the goal banner carries it; the voice and the embers on him do the rest
            say(p.team === 0 ? 'He is feeling it!' : 'Somebody slow him down!', true);
          }
          break;
        case 'cooled':
          if (p) fx.pop(p.x, p.y, 'COOLED OFF', '#3cf0ff', 0.85, 9.5);
          break;
        case 'rattled':
          if (p) {
            fx.pop(p.x, p.y, 'RATTLED!', '#ff9a2a', 1.05);
            fx.hype = Math.min(1, fx.hype + 0.3);
            sfx('ooh', 0.8);
            if (e.t === 1 && this.me >= 0) say(pick(['He is rattled!', 'Keep firing!', 'The goalie is shaken!']));
          }
          break;
        case 'lift':
          sfx('strip');
          sfx('rip', 0.7);
          sfx('ooh', 0.8);
          if (e.t === 0) this.feats.lift = (this.feats.lift || 0) + 1;
          fx.liftT[e.p!] = LIFT_T;
          fx.liftT[e.p2!] = -ROB_T;
          fx.shootT[e.p2!] = fx.fakeT[e.p2!] = fx.catchT[e.p2!] = 0;
          word(e.x!, e.y!, 'LIFTED!', e.t === 0 || this.me < 0 ? '#8dffb0' : '#ff4a3a', 1.15, 10.5);
          fx.impact(e.x!, e.y!, false, [kits[e.t!].c1, '#ffffff', '#ffe14a']);
          fx.kick(0.45);
          fx.hype = Math.min(1, fx.hype + 0.3);
          if (this.me >= 0) {
            this.freeze = Math.max(this.freeze, 0.07);
            fx.zoomKick = Math.max(fx.zoomKick, 0.5);
            if (this.slow <= 0) {
              this.slow = 0.24;
              this.slowK = 0.45;
            }
            buzz(e.t === 0 ? [12, 20, 34] : 40);
          }
          break;
        case 'strip':
          sfx('strip');
          word(e.x!, e.y!, 'STRIPPED!', mine || (p && p.team === 0) ? '#2bd65b' : '#ff4a3a', 1);
          // a beat of hit-stop when you're in it, either end of the stick
          if (this.me >= 0 && (e.p === s.ctrl[0] || e.p2 === s.ctrl[0])) {
            this.freeze = Math.max(this.freeze, 0.05);
            fx.zoomKick = Math.max(fx.zoomKick, 0.3);
          }
          if (p?.tr === 'pest') this.traitPop(p.id);
          fx.kick(0.3);
          fx.hype = Math.min(1, fx.hype + 0.2);
          break;
        case 'hit': {
          const big = !!e.v;
          const boards = e.s === 'boards';
          const cols = [kits[0].c1, kits[1].c1, '#fff'];
          fx.impact(e.x!, e.y!, big, cols);
          if (e.p2 !== undefined) {
            fx.hitT[e.p2] = 0.3;
            if (big) fx.fly[e.p2] = Math.max(0.5, e.v! - 1);
          }
          // (the next domino's knocked over by the one before)
          if (e.p !== undefined && e.s !== 'domino') fx.ram[e.p] = !big ? 0.5 : e.v! > 1 ? 1.4 : 1;
          if (big) {
            const v = s.P[e.p2!];
            if (v && p) this.spill(v.x, v.y, lootFor(e.v), v.x - p.x, v.y - p.y);
            sfx('bighit');
            if (boards) {
              sfx('boards');
              fx.rattle = 1;
            }
            fx.kick(boards ? 1.1 : 0.85);
            fx.zoomKick = Math.max(fx.zoomKick, 0.6);
            this.freeze = 0.085;
            const mineHit = this.me >= 0 && (e.p === s.ctrl[0] || e.p2 === s.ctrl[0]);
            if ((mineHit || boards) && this.slow <= 0) {
              this.slow = boards ? 0.34 : 0.26;
              this.slowK = 0.42;
            }
            const sky = (e.v || 0) > 1;
            if (sky) {
              // off his feet: long enough to enjoy it
              this.freeze = 0.12;
              if (mineHit || (e.v || 0) > 2) {
                this.slow = 0.5;
                this.slowK = 0.38;
              }
              fx.hype = 1;
              fx.zoomKick = 1.5;
              sfx('cheer', 0.6);
            }
            fx.pop(e.x!, e.y!, sky ? pick((e.v || 0) > 2 ? ['HEAD OVER HEELS!', 'SENT HIM FLYING!', 'WHERE DID HE GO?!'] : ['OFF HIS FEET!', 'LAUNCHED!', 'GOOD NIGHT!']) : boards ? 'INTO THE BOARDS!' : e.s === 'domino' ? pick(['DOMINOES!', 'AND ANOTHER ONE!', 'TWO FOR ONE!']) : pick(HIT_WORDS), e.s === 'domino' ? RAR_COL[3] : '#ffe14a', sky ? 1.5 : 1.25, sky ? 15 : undefined);
            if (p?.tr === 'enforcer') this.traitPop(p.id);
            fx.hype = Math.min(1, fx.hype + 0.5);
            if (p) fx.roar(p.team, sky ? 0.74 : 0.6);
            fx.dust(e.x!, e.y!, 8, this.o.arena.dust);
            sfx('ooh', 0.9);
            if (Math.random() < 0.45) say(pick(HIT_SAY));
            buzz(boards ? [90, 30, 60] : 70);
            if (e.s !== 'domino') this.maybeFight(e);
          } else {
            sfx('hit');
            fx.kick(0.3);
            buzz(25);
          }
          break;
        }
        case 'fight': {
          const w = e.t!;
          fx.banner(w === 0 ? `${this.nm(e.p!)} WINS THE SCRAP` : `${this.nm(e.p!)} WINS THE SCRAP`, s.P[e.p!].st === PS.BOX ? 'BOTH SIT 30 SECONDS · ' + (w === 0 ? 'YOUR GRIT IS FULL' : 'THEIR GRIT IS FULL') : w === 0 ? 'YOUR GRIT IS FULL' : 'THEIR GRIT IS FULL', '#16171b', w === 0 ? '#2bd65b' : '#ff4a3a', true, 2.4);
          fx.hype = 1;
          fx.roar(w, 1);
          sfx(w === 0 ? 'cheer' : 'boo');
          break;
        }
        case 'rattle':
          sfx('boards', 0.6);
          fx.rattle = Math.max(fx.rattle, 0.7);
          break;
        case 'whiff':
          sfx('whiff');
          break;
        case 'dodge':
          sfx('dodge');
          if (e.s === 'wall' && e.p !== undefined) {
            // off the boards and gone: a thump on the glass, dust and a call
            const p = s.P[e.p];
            sfx('boards', 0.6);
            if (p) {
              fx.dust(p.x, p.y, 10, '#cfc6b4');
              fx.sparks(p.x, p.y, 1.2, 6, '#ffffff', 14);
              fx.pop(p.x, p.y, 'WALL SPIN!', '#3fd0ff', 1.1);
            }
            fx.hype = Math.min(1, fx.hype + 0.25);
            if (e.p < 6) this.feats.wall = (this.feats.wall || 0) + 1;
          }
          break;
        case 'style':
          // a new kind of move added to the chain: the chip on the scoreboard does the talking, plus a ping from x2 up
          if (e.t === 0 && this.me >= 0) this.r.styTag = { txt: STY_NAME[+(e.s || 0)] || '', at: this.t };
          if ((e.v || 0) >= 2 && e.t === 0 && this.me >= 0) {
            sfx('tick', 0.5 + Math.min(3, e.v!) * 0.15);
            if ((e.v || 0) >= 3) fx.hype = Math.min(1, fx.hype + 0.15);
          }
          break;
        case 'faceoffSet':
          this.upNow = -1;
          const tonight = this.o.party ?? this.o.rules;
          if (tonight && s.tick < 90 && this.me >= 0) setTimeout(() => !this.done && say(tonight.map((q) => q.say).join(' '), true), 450);
          // pick-up rules: one away from it
          if (s.cfg.first && s.q === 4 && !this.gp && this.me >= 0) {
            const gp = [0, 1].filter((k) => s.score[k] >= s.cfg.first! - (s.cfg.house?.gold ? 2 : 1));
            if (gp.length) {
              this.gp = true;
              fx.banner('GAME POINT', gp.length === 2 ? 'NEXT GOAL TAKES IT' : `${this.o.teams[gp[0]].abbr} NEEDS ONE MORE`, '#16171b', '#ffe14a', false, 1.7);
              say(gp.length === 2 ? 'Next goal takes it!' : gp[0] === 0 ? 'One more and you keep the floor!' : 'They need one more. Lock it down!', true);
            }
          }
          break;
        case 'perk': {
          const b = this.r.badges?.[e.t!]?.find((x) => x.id === e.s);
          if (!b || this.t - b.at < 0.9) break;
          b.at = this.t;
          if (e.t === 0 && this.me >= 0) sfx('tick', 0.7);
          // the ones that change the play say so on the floor too
          if (p && /^(bricked|ghost|finders|wallrat|novacancy|meltdown|pickpocket|hitrun|lucky)$/.test(e.s!)) fx.pop(p.x, p.y, b.name + '!', RAR_COL[b.rar], b.rar > 2 ? 1.15 : 1, 9);
          if (b.rar > 2 && e.t === 0 && this.me >= 0) buzz(18);
          if (e.s === 'meltdown') {
            fx.kick(0.7);
            sfx('thud', 1);
            sfx('ooh', 0.8);
          }
          if (e.s === 'outlet' && e.t === 0 && this.me >= 0) {
            // the clock on it's round the badge
            fx.pop(p!.x, p!.y, 'GREEN LIGHTS! GO!', '#2bff7a', 1.25, 10);
            say(pick(['Go, go, go!', 'Green lights! Run it!', 'All green. Get up the floor!']), true);
          }
          break;
        }
        case 'ankles':
          sfx('ankles');
          // (on ahead of whoever did it to him, to be had on the way past)
          this.spill(e.x!, e.y!, 1, p?.vx, p?.vy);
          fx.pop(e.x!, e.y!, e.s === 'smoke' ? 'SMOKED!' : 'ANKLES!', e.s === 'smoke' ? RAR_COL[3] : '#ff3fa4', 1.15);
          if (e.s === 'smoke') fx.dust(e.x!, e.y!, 12, '#d9d6e2');
          fx.hype = Math.min(1, fx.hype + 0.3);
          if (p) fx.roar(p.team, 0.62);
          if (this.me >= 0 && e.p === s.ctrl[0]) {
            // long enough to see him sit down
            if (this.slow <= 0) {
              this.slow = 0.3;
              this.slowK = 0.4;
            }
            fx.zoomKick = Math.max(fx.zoomKick, 1.1);
            sfx('ooh', 0.7);
            buzz([12, 24, 45]);
          }
          break;
        case 'bobble':
          sfx('thud', 0.5);
          break;
        case 'bounce':
          if (e.v) {
            sfx('thud', 0.7);
            fx.rattle = Math.max(fx.rattle, 0.3);
          } else sfx('bounce');
          break;
        case 'buzzer':
          sfx('buzzer');
          break;
        case 'whistle': {
          sfx('whistle');
          if (e.s !== 'PENALTY') {
            const txt = e.s === 'SHOT CLOCK' ? 'SHOT CLOCK VIOLATION' : e.s === '8 SECONDS' ? '8-SECOND VIOLATION' : e.s || 'WHISTLE';
            // (somebody new to it gets told what that was for)
            const why = this.o.tips && this.me >= 0 && e.t === 1 ? WHY[e.s!] : undefined;
            fx.banner(txt, why || `${this.o.teams[e.t!].name.toUpperCase()} BALL`, '#16171b', kits[e.t!].c1, false, why ? 2.6 : 1.7);
          }
          break;
        }
        case 'penalty': {
          const off = e.p!;
          if (e.v === 2) {
            // a foul from behind on a man in alone: no box, a free run at the goalie
            fx.banner('PENALTY SHOT!', `${e.s} · ${this.nm(off)}  ·  ${this.nm(e.p2!)} GETS A FREE RUN`, '#16171b', '#ffe14a', true, 2.4);
            sfx('boo', e.t === 0 ? 0.35 : 0.9);
            sfx('ooh', 0.7);
            say(pick(['Penalty shot!', 'Taken down from behind. That is a penalty shot!']), true);
            this.fx.hype = Math.min(1, this.fx.hype + 0.5);
            break;
          }
          const on = !!e.v;
          fx.banner(on ? `PLAY ON · ${e.s}` : `${e.s} · ${this.nm(off)}`, on ? `${this.nm(off)} TO THE BOX · ${this.o.teams[1 - e.t!].abbr} KEEP IT, A MAN UP` : `#${this.num(off)} SITS · ${this.o.teams[1 - e.t!].name.toUpperCase()} POWER PLAY`, '#16171b', '#ff4a3a', false, 2.3);
          if (on) sfx('whistle', 0.35);
          sfx('boo', e.t === 0 ? 0.3 : 0.8);
          say(`Penalty. ${String(e.s).toLowerCase()}.`);
          break;
        }
        case 'tick': {
          // HOT POTATO: three, two, one
          const mine = this.me >= 0 && s.fuse && s.P[s.fuse.p]?.team === 0;
          fx.pop(s.ball.x, s.ball.y, String(e.v), (e.v || 0) > 1 ? '#ffb020' : '#ff4a2a', 1.5 + (3 - (e.v || 0)) * 0.35, 10);
          sfx('tick', mine ? 1 : 0.6);
          if (mine) buzz(18);
          break;
        }
        case 'boom': {
          const o = e.p !== undefined && e.p >= 0 ? s.P[e.p] : null;
          fx.boom(e.x!, e.y!);
          if (this.r.gl) this.r.gl.burnt(e.x!, e.y!, o ? o.id : -1);
          for (const q of s.P)
            if (q.st === PS.DOWN && Math.hypot(q.x - e.x!, q.y - e.y!) < 9) {
              fx.fly[q.id] = q === o && !q.gk ? 2 : 1;
              fx.hitT[q.id] = 0.3;
            }
          sfx('bighit');
          sfx('boards');
          sfx('thud');
          this.freeze = 0.12;
          this.slow = 0.55;
          this.slowK = 0.4;
          fx.zoomKick = 1.3;
          fx.hype = 1;
          fx.rattle = 1;
          const gk = !!e.v;
          fx.pop(e.x!, e.y!, 'BOOM!', '#ffb020', 2.1, 15);
          if (gk) fx.banner(o!.team === 1 ? pick(['THE GOALIE HAD IT!', 'WRONG ONE TO SAVE!']) : 'YOUR GOALIE HAD IT!', o!.team === 1 ? 'EMPTY NET · GO AND GET IT' : 'EMPTY NET · GET BACK', '#16171b', o!.team === 1 ? '#2bd65b' : '#ff4a3a', false, 1.3);
          sfx('ooh');
          say(gk ? pick(['The goalie was holding it!', 'He saved it, and it went off!']) : pick(['Boom!', 'He held it too long!', 'And up he goes!']), true);
          buzz([120, 40, 80]);
          break;
        }
        case 'boing':
          if ((e.v || 0) < 7) break;
          fx.wave(e.x!, e.y!, 8, '#6fd0ff', 1, 0.35);
          fx.pop(e.x!, e.y!, 'BOING!', '#6fd0ff', 0.9);
          sfx('bounce', 1);
          fx.rattle = Math.max(fx.rattle, 0.5);
          break;
        case 'gold':
          // 3 ON 3: this draw's ball is worth two
          fx.banner('GOLD BALL', 'NEXT GOAL COUNTS TWO', '#16171b', '#ffd23f', false, 1.8);
          sfx('ooh', 0.6);
          if (Math.random() < 0.6) say(pick(['Gold ball! Next one counts two.', 'Here comes the gold ball.', 'Gold ball in play. Two points on this one.']), true);
          break;
        case 'soNext': {
          // shootout: who's up, and what's riding on it
          this.upNow = e.p!;
          this.upDone = false;
          this.cutIn = true;
          const n = e.v ?? 1;
          const on = this.me >= 0 ? this.stake() : 0;
          const head = on > 0 ? (e.t === 0 ? 'SCORE AND YOU WIN' : 'SAVE IT AND YOU WIN') : on < 0 ? (e.t === 0 ? 'SCORE OR IT’S OVER' : 'SAVE IT OR IT’S OVER') : e.t === 0 ? 'YOUR SHOOTER' : 'THEIR SHOOTER';
          fx.banner(head, `${n > 5 ? 'SUDDEN DEATH' : `ROUND ${n}`}  ·  #${this.num(e.p!)} ${this.nm(e.p!)}`, on ? kits[on > 0 ? 0 : 1].c1 : '#16171b', on ? '#ffffff' : kits[e.t!].c1, false, on ? 1.9 : 1.5);
          sfx('whistle', 0.5);
          if (n === 1 && e.t === 0) say('Shootout! Five each.', true);
          break;
        }
        case 'pshot': {
          this.psOn = this.upNow = e.p!;
          this.upDone = false;
          if (!s.so) this.cutIn = true;
          const mine = e.t === 0 && this.me >= 0;
          // (said the first couple of times; after that he knows)
          if (mine || this.me < 0) {
            if (p && (!s.so || s.so.r[0].length < 2)) fx.pop(p.x, p.y, mine ? 'ONE ON ONE · NO PASSING' : 'ONE ON ONE', '#3cf0ff', 0.85, 8);
          } else if (!s.so || s.so.r[1].length < 2) fx.pop(s.P[5].x, s.P[5].y, 'IN GOAL: PUSH THE STICK TO CHEAT A SIDE', '#ff4a3a', 0.85, 3);
          sfx('whistle', 0.4);
          if (mine) this.o.audio.buzz(25);
          const on = mine || this.me >= 0 ? this.stake() : 0;
          say(on > 0 ? (mine ? 'This is to win it.' : 'One stop wins it.') : on < 0 ? (mine ? 'He has to score.' : 'He scores, and it’s over.') : mine ? pick(['All yours. Beat him.', 'Him and the goalie. Nobody else.']) : pick(['Their shooter, our goalie. Here we go.', 'Stand tall in there.']), true);
          break;
        }
        case 'psEnd': {
          this.psOn = -1;
          this.upDone = true;
          if (p) this.upAt = { x: p.x, y: p.y };
          const ours = e.t === 0;
          // a save already gets its own call
          const txt = e.s === 'miss' ? 'NO GOOD' : e.s === 'time' ? 'TOOK TOO LONG' : e.s === 'lost' ? 'LOST IT' : '';
          if (txt) fx.pop(e.x ?? 0, e.y ?? 0, txt, ours ? '#ff4a3a' : '#3cf0ff', 1.05, 8);
          sfx(e.s === 'save' ? 'cheer' : 'ooh', ours ? 0.4 : 0.9);
          if (e.s === 'save') say(ours ? 'Robbed! The goalie wins that one.' : 'What a stop!', true);
          break;
        }
        case 'boxout':
          if (p) fx.pop(p.x, p.y + 3, 'BACK IN', '#fff', 0.8);
          break;
        case 'horn': {
          sfx('buzzer');
          const qn = e.v || 1;
          const txt = qn === 2 ? 'HALFTIME' : qn >= 4 ? (s.score[0] === s.score[1] ? 'END OF REGULATION' : 'FINAL HORN') : `END OF Q${qn}`;
          this.his = null;
          this.hornAt = this.t;
          if (this.r.gl && this.me >= 0 && p && !this.o.stage && !this.verdict && !this.quiet) {
            // down to whoever's quarter it was
            this.his = { p: p.id, say: inWords(e.s || ''), at: this.t };
            this.wipeTo(this.t + BREAK_AT, p.team);
          }
          // the 3D view shows a break card instead
          if (!this.r.gl || this.me < 0) fx.banner(txt, `${this.o.teams[0].abbr} ${s.score[0]}  –  ${s.score[1]} ${this.o.teams[1].abbr}`, '#16171b', '#ffe14a', false, 2.4);
          break;
        }
        case 'soStart':
          fx.banner('SHOOTOUT', 'TIED AT THE HORN  ·  FIVE EACH, THEN SUDDEN DEATH', '#b3261e', '#ffe14a', true, 2.6);
          sfx('whistle');
          say('Tied at the horn. It goes to a shootout!', true);
          break;
        case 'overtime':
          fx.banner('SUDDEN DEATH', 'NEXT GOAL WINS', '#b3261e', '#ffe14a', true, 1.7);
          say('Sudden death. Next goal wins.', true);
          break;
        case 'final': {
          const w = e.t!;
          const so = s.so && !s.cfg.shootout ? soTally(s) : null;
          fx.roar(w, 2);
          const won = !!this.verdict?.won && w === 0;
          const hero = s.P[s.lastScorer];
          if (this.r.gl && this.me >= 0 && !this.quiet && !s.so && this.t - this.hornAt < 1.5 && (!this.verdict || won) && hero?.team === w && !hero.gk) {
            // it was the horn that ended it, so there's nobody in the picture yet
            this.finAt = this.t + 0.5;
            this.wipeTo(this.finAt, w);
          }
          // (a moment's been called already, and for more than who won)
          if (this.verdict) {
            if (won) {
              this.endAt = Math.max(this.endAt, this.t + 3.2);
              this.paperAt = Math.max(this.t, this.finAt) + 0.04;
            }
            break;
          }
          if (w === 0 && this.o.trophy && this.me >= 0) {
            // a moment to lose their minds in, then everybody in: your top scorer lifts it
            let best = -1;
            for (const p of s.P) if (p.team === 0 && !p.gk && (best < 0 || s.stats[p.id].g > s.stats[best].g)) best = p.id;
            this.hoist = best;
            this.lift = { t: 0, cap: best, in: false, up: false, n: 0 };
            this.liftFrom = this.t + 2.1;
            this.liftWipe = true;
            if (this.r.gl) {
              this.r.gl.cupLvl = this.o.trophy.lvl;
              this.r.gl.strap = !!this.o.trophy.belt;
            }
            const hp = s.P[s.lastScorer >= 0 && s.lastScorer < 5 ? s.lastScorer : best];
            if (this.loot) this.grab(this.loot.sweep(s));
            if (hp) fx.confetti(hp.x, hp.y, ['#ffd23f', '#fff3b0', '#ffffff', kits[0].c1], 140);
            fx.banner(this.o.trophy.belt ? "THAT’S THE BELT!" : "THAT’S THE CUP!", `${this.o.trophy.name}  ·  ${this.o.teams[0].abbr} ${s.score[0]} – ${s.score[1]} ${this.o.teams[1].abbr}` + (so ? `  ·  SHOOTOUT ${so[0]}–${so[1]}` : ''), '#ffd23f', '#16171b', true, 5.5);
            fx.flash = 0.6;
            fx.flashColor = '#ffe38a';
            fx.hype = 1;
            sfx('win');
            sfx('cheer');
            say('That is it! It is all over!', true);
            buzz([60, 40, 60]);
            break;
          }
          fx.banner(this.me < 0 ? 'FINAL' : w === 0 ? 'YOU WIN!' : 'YOU LOSE', `${this.o.teams[0].abbr} ${s.score[0]}  –  ${s.score[1]} ${this.o.teams[1].abbr}` + (so ? `  ·  SHOOTOUT ${so[0]}–${so[1]}` : ''), kits[w].c1, kits[w].c2, true, 3);
          sfx(w === 0 ? 'win' : 'lose');
          if (w === 0) {
            sfx('cheer');
            fx.glee = 1;
            // (and whatever's still on the floor)
            if (this.loot) this.grab(this.loot.sweep(s));
            if (this.me >= 0) this.paperAt = Math.max(this.t, this.finAt) + 0.04;
          }
          break;
        }
        case 'foWhistle':
          sfx('whistle', 0.8);
          break;
        case 'foEarly':
          if (e.t === 0) sfx('back');
          break;
        case 'fo':
          sfx('check');
          sfx('scoop');
          if (this.me >= 0 && p) fx.pop(p.x, p.y, e.s === 'fwd' ? (e.t === 0 ? 'CLAMP AND GO!' : 'HE WALKED THROUGH') : e.s === 'back' ? (e.t === 0 ? 'DRAWN BACK' : 'LOST IT') : e.t === 0 ? 'WON IT!' : 'LOST IT', e.t === 0 ? '#2bd65b' : '#ff4a3a', 1);
          break;
        case 'gritReady':
          if (e.s === 'rise') {
            this.risen = e.t!;
            break;
          }
          if (e.t === 0 && this.me >= 0) {
            sfx('ready');
            fx.banner('GRIT IS FULL', (this.ctl.touchUsed ? 'TAP GRIT TO GO OFF' : 'PRESS E TO GO OFF') + '  ·  OR SAVE IT FOR A RAMPAGE', '#ff7a1a', '#ffe14a', false, 1.8);
          }
          break;
        case 'rageReady':
          if (this.me >= 0) {
            sfx(e.t === 0 ? 'ready' : 'buzzer', e.t === 0 ? 1 : 0.4);
            if (e.t === 0) {
              fx.banner('RAMPAGE READY', this.ctl.touchUsed ? 'TAP IT AND THEY CANNOT STOP YOU' : 'PRESS E AND THEY CANNOT STOP YOU', '#b3001e', '#ffe14a', false, 2);
              buzz([30, 40, 30]);
            } else fx.pop(0, 0, 'THEIR RAMPAGE IS READY', '#ff2a45', 1);
          }
          break;
        case 'grit': {
          sfx('grit');
          const t = e.t!;
          const rage = e.v === 2;
          if (t === 0) this.feats.grit++;
          fx.roar(t, rage ? 1 : 0.7);
          // all of them, at once
          for (const p of s.P) if (p.team === t && !p.gk && p.st !== PS.BOX) fx.wave(p.x, p.y, rage ? 14 : 9, rage ? '#ff4a14' : '#ffa03c', rage ? 1 : 0.7, 0.45);
          if (rage) {
            fx.banner('RAMPAGE!', `${this.o.teams[t].name.toUpperCase()} CAN’T BE STOPPED`, '#b3001e', '#ffe14a', true, 1.6);
            fx.flash = 0.75;
            fx.flashColor = '#ff1e3c';
            fx.kick(1.3);
            fx.hype = 1;
            // a beat of slow motion as it lights up
            this.slow = 0.55;
            this.slowK = 0.3;
            sfx('cheer', 0.8);
            say(t === 0 || this.me < 0 ? 'Rampage! Get out of the way!' : 'Oh no. Rampage.', true);
            buzz([60, 30, 60, 30, 120]);
          } else {
            fx.banner('GOING OFF!', `${this.o.teams[t].name.toUpperCase()} ARE UNLEASHED`, '#ff5a1f', '#ffe14a', true, 1.3);
            fx.flash = 0.5;
            fx.flashColor = '#ff7a1a';
            fx.kick(0.8);
            fx.hype = 1;
            say(t === 0 || this.me < 0 ? 'They are going off!' : 'Look out!', true);
            buzz([40, 30, 40, 30, 80]);
          }
          break;
        }
      }
    }
  }
}
