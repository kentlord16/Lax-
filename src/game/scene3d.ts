// The 3D floor view: arena, players and the follow camera, built from boxes, tubes and balls.
import { BALLS, Ball, HEADS, Head, SNOW_BALL, TRAILS, Trail } from '../data/gear';
import { BEARDS, crownOf, DYES, HAIRS, TOP, TOPS, headgear, rollLook } from '../data/looks';
import { leapU, leapZ } from '../sim/air';
import { BM, CORNER, CREASE_R, DT, GOAL_DEPTH, GOAL_H, GOAL_HALF, GOAL_X, HL, HW, Look, OUT, PH, PS, SNAP, TeamDef } from '../sim/types';
import { mobSpot, pileBack, tooFarBack } from '../sim/util';
import { TRAITS, traitLive } from '../sim/traits';
import { Arena, at as floorAt, buildFloor } from './arenas';
import { View, damp } from './cine';
import type { Boxer, Brawl } from './brawl';
import { CALM, Fx } from './fx';
import { Batch, CLOTH, FL, GL3, GLOSS as SHINY, GLOW, Geo, LIT, M4, METAL, RGBA, SKY, UNLIT, V3, add, cross, dot, len, lookAt, mix, mmul, mul, norm, perspective, rgba, sc, sub } from './gl3';
import { SceneLight, lightFor, lightMap, meter, studioLight, tells } from './light';
import { Litter, Storm, Tracks } from './sky3';
import { gust, snowy } from '../weather';
import { Fall, Motes, glow } from './motes3';
import { Slick, Spin, balloons, beachBall, bomb, festoon, hue, rubberRing, slick, spill, splat, tubeMan } from './partyfx';
import { BIT_COLS, Drift, SHAPE, tumble } from './bits';
import { banner, monthFloor, monthNow, MonthSet, stand } from './monthset';
import { LOOT_T, LOOT_THEIRS, type Month } from '../season';
import { type Drop, LOOT_UP } from './loot';
import { signCol } from '../data/seasonart';
import { paintBall } from './gearfx';
import { BAG_LOOK, BOX_K, BOX_TOP, BagShow, DropShow } from './bagshow';
import { NetFront, plainBottle } from './netfront';
import { ME, PLANE } from '../barrage';
import { BELT_GRIP, BELT_K, BELT_MAT, CUP_K, CUP_LOOK, CUP_MAT, CupShow, REEL_K, REEL_TOP, SPOOL_COLS, beltCols, cupCols, getBelt, peekBelt, prizeLook } from './cupshow';
import { CATCH_T, FAKE_T, LIFT_T, PASS_T, RAM_T, RIP_T, ROB_T, SCOOP_T, Stance, cradle, digAt, digFor, dish, drive, dugOut, guard, handed, hopAt, facingIt, keeper, letFly, loaf, passing, pump, pumpFake, reachFor, ready, reel, ripFor, robbed, room, shield, soft, swat, through, uplift, windUp } from './stance';
import type { Kit, RP, RView } from './render';
import { C as Z, F as WEAR, getCrew, NB, peekCrew, ROW_W, type Crew } from './crew3';
import { MASKS, type Mask } from '../data/masks';
import { maskArt, wreck } from './maskart';
import { looseAt, PARKED, type Flight } from './maskoff';
import { getModels, peekModels, PlayerModels, SkinMesh } from './models';
import { Crowd, Fan, getCrowd, Mood, peekCrowd, seen, signFor, signSheet } from './crowd3';
import { dress, getSet, peekSet, PERCHES, skirt, Stage, strike } from './setdress';
import { capOf, shortName, TEAMS } from '../data/teams';
import { STAGE_ARENA } from '../turf';

/** A bare head is drawn a size up: it's the face you know him by. */
/** How strong a colour is: white and black score nothing. */
const loud = (c: RGBA) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
const headSize = (L: Look, gk: boolean) => (gk || L.top === TOP.LID ? 1 : 1.2);
const SKINS = ['#e6b898', '#d2a07e', '#c1926d', '#976a4d', '#6f4b37', '#4c3327'];
const NATURAL = ['#1a1512', '#2a211b', '#3b2a1e', '#5a3a22', '#8a6a3a', '#c9a35a'];
/** A player's hair colour: fixed per player, darker on darker skin. */
function hairCol(num: number, skin: number): RGBA {
  const n = skin >= 3 ? 3 : 6;
  return rgba(NATURAL[(num * 7 + skin * 3) % n]);
}
const FONT = '"Anton", "Lax Marks", Impact, "Arial Black", sans-serif';
const FONT2 = '"Permanent Marker", "Comic Sans MS", cursive';
const FOV = (36 * Math.PI) / 180;
/** As it is up to `a`; from there on slower and slower, and never as far as `b`. */
const slower = (v: number, a: number, b: number) => (v <= a ? v : a + (b - a) * (1 - Math.exp((a - v) / (b - a))));
/** What a menu picture is of: all of him, head and shoulders, the shirt, the helmet, or his face. */
export type Shot = 'body' | 'bust' | 'fight' | 'shirt' | 'lid' | 'mask' | 'mug' | 'glare';
/** A man caught in the middle of something, for a picture: what he's doing, and where it's taken from. */
export interface Act {
  p?: Partial<RP>;
  /** He's got the ball, he's bent over a face-off, his crew's going off. */
  ball?: boolean;
  draw?: boolean;
  grit?: boolean;
  /** How fast he's going (the way he faces), where he is in his stride (0..1), and how far he's leaning over. */
  run?: number;
  ph?: number;
  roll?: number;
  /** How high up him it's pointed, how far back it is, and how far above that. */
  cam: [number, number, number];
  /** Off to one side, in half pictures. */
  to?: [number, number];
  /** Mouth open, temper. */
  open?: number;
  mad?: number;
  /** Something to look at. */
  look?: [number, number, number];
  /** Which way he's celebrating: 0 arms up, 1 stick over his head, 2 down on a knee. */
  glee?: number;
}
/** How far off the scorer the goal camera starts; it creeps in from there. */
const GOAL_DIST = 30;

/** sim (x, y, height) -> GL (x, up, y) */
const G = (x: number, y: number, z = 0): V3 => [x, z, y];

/** Where everything on a man is this frame, in his own space (x forward, y up, z to his right; feet at 0). */
interface Joints {
  hipY: number;
  waist: V3;
  C: V3; // base of the neck
  side: V3; // across the chest, left to right
  neck: V3;
  head: V3;
  hy: number; // head turn
  legs: [V3, V3, V3][]; // hip, knee, ankle: left then right
  /** Which way each foot points (heel to toe, unit) and how the hips are turned. */
  toes?: V3[];
  hips?: number;
  arms: [V3, V3, V3][]; // shoulder, elbow, hand
  /** Stick: throat, along it, across the head, out of the open face. Null when he isn't holding one. */
  st: { o: V3; Y: V3; X: V3; Z: V3; butt: V3 } | null;
}

/** A sub on the bench. */
interface Sub {
  x: number;
  y: number;
  face: number;
  S: number;
  lean: number;
  h: number;
  look: number;
  team: number;
  look3: Look;
  num: number;
  /** Out of his seat, 0..1. */
  up: number;
}

/** What a face is doing: mouth 0 shut to 1 roaring, eyes 1 shut, where they're looking (his right, up), and his temper, -1 to 1. */
interface Mug {
  open: number;
  blink: number;
  gx: number;
  gy: number;
  mad: number;
}

interface Rest {
  h: V3;
  x: V3;
  y: V3;
  z: V3;
  len: number;
}

/** `v` made square to unit `y`, unit length. */
function square(v: V3, y: V3): V3 {
  const z = sub(v, sc(y, dot(v, y)));
  if (len(z) > 1e-4) return norm(z);
  return Math.abs(y[1]) < 0.9 ? norm(cross(y, [0, 1, 0])) : norm(cross(y, [1, 0, 0]));
}
/** Which way a limb's middle joint sticks out. */
function bendOf([a, m, b]: [V3, V3, V3]): V3 {
  const dd = sub(b, a);
  return sub(m, add(a, sc(dd, dot(sub(m, a), dd) / (dot(dd, dd) || 1))));
}
/** Turn v the shortest way that carries direction a onto direction b. */
function swing(v: V3, a: V3, b: V3): V3 {
  const s = add(a, b);
  const c = 1 + dot(a, b);
  if (c < 1e-3) return v;
  return add(sub(v, sc(s, dot(s, v) / c)), sc(b, 2 * dot(a, v)));
}
/**
 * One foot through its stride: [ahead of the hips, ankle lift, toe-down angle] at f (0..1) of the cycle. It lands on
 * the heel, rolls flat, leaves off the toe while the ground carries it back at an even pace (so it never skates), then
 * the heel tucks up behind and the knee drives through.
 */
function stride(f: number, A: number, st: number, high: number): V3 {
  let x: number;
  let th: number;
  let up = 0;
  if (f < st) {
    const s = f / st;
    const off = Math.max(0, (s - 0.5) / 0.5);
    x = A * (1 - 2 * s);
    th = s < 0.18 ? -0.32 * (1 - s / 0.18) : off * off * 0.9;
  } else {
    const w = (f - st) / (1 - st);
    x = A * (2 * w * w * (3 - 2 * w) - 1);
    th = 0.9 * (1 - w) ** 1.3 + 0.55 * Math.sin(Math.PI * Math.min(1, w * 1.5)) - 0.32 * w ** 3;
    up = high * Math.sin(Math.PI * w ** 0.72);
  }
  // standing on the toe (or the heel) lifts the ankle
  return [x, up + (th > 0 ? 0.55 * Math.sin(th) + 0.41 * (Math.cos(th) - 1) : 0.25 * Math.sin(-th)), th];
}
/** What he'd be doing with himself anyway, as a right-handed stance. */
const st0 = (B: V3, d: V3, h: number, crouch: number): Stance => handed({ B, d, tw: 0, lean: 0.05, crouch, step: 0, sway: 0, kick: 0, free: null }, h);
/** Two-bone reach: where the middle joint goes between a and b. */
function ik(a: V3, b: V3, l1: number, l2: number, bend: V3): V3 {
  const dd = sub(b, a);
  const L = Math.min(len(dd), l1 + l2 - 0.02);
  const dn = norm(dd);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L || 1);
  const hh = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const bd = norm(sub(bend, sc(dn, dot(bend, dn))));
  return add(add(a, sc(dn, x)), sc(bd, hh));
}

interface Pose {
  b: V3;
  d: V3;
  tw: number;
  lean: number;
  tilt: number;
  crouch: number;
  init: boolean;
  roll: number;
  ls: number; // lay-out side, held for the length of the slide
  pf: number;
  hy: number;
  /** How far his head's hung. */
  nod: number;
  /** Laid out flat: how far he's got his chin up, to see where he's going. */
  chin: number;
  /** Longest dodge time seen this dodge: a wall spin starts longer. */
  dm: number;
  /** How far the lower hand has let go of the stick, 0..1. */
  free: number;
  /** Down on both knees, and on one, 0..1. */
  kn: number;
  k1: number;
  /** Last velocity and the push behind it (ft/s², smoothed), so the body leans into starts, stops and cuts. */
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  /** Turning about his hips instead of his feet (off the floor, or flat on it after), and how far his legs trail. */
  piv: number;
  /** How far round a hit's turned him, so he goes down the way he was sent. */
  way: number;
  /** On the floor the frame before this one, and down on his front off a dive. */
  flat: boolean;
  belly: boolean;
  /** Sat on the floor with his feet gone from under him, 0..1. */
  sit: number;
  fly: number;
  /** A goalie after a shot: how far his stick is on its way to it, 0..1, and how far across he's stretched with his feet left behind. */
  put: number;
  lun: number;
  /** Chest over to one side, and the back leg up behind him, 0..1. */
  sw: number;
  kick: number;
}

export interface Extra {
  ctrl: number; // player wearing the marker, -1 for none
  passTo: number;
  aim?: { x0: number; y0: number; x1: number; y1: number; col: string };
  mode: number; // 0 attack, 1 defend, 2 replay
  /** JUST YOU: where he's wanted, and the man he's to stay with (-1 none). */
  spot?: { x: number; y: number; a: number; cut: boolean };
  mark?: number;
  /** Something about to happen that's yours if you hit it on time: seconds till it does (-1 none), round whose feet, and whether
   *  he's one of theirs (1: get closer, 2: near enough). */
  snap?: number;
  snapOn?: number;
  foe?: number;
}

/** Shot clocks: on the end glass rail, this far either side of the middle, faces this far proud of the wall. */
const CLOCK_Z = 9.25;
const CLOCK_Y = [-8.5, 8.5];
const CLOCK_FACE = 0.5;
/** How long a goalie stays in a save once it's made, for you to see it. */
const SEE_IT = 0.3;
/** Seven-segment masks, bit 0 = a (top) through bit 6 = g (middle). */
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

const mix3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lum3 = (c: RGBA) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
const GOLD = '#ffd23f';
/** How much each kind of floor mirrors what stands on it (puddles take most of it). */
const GLOSS: Record<Arena['surface'], number> = { asphalt: 0.5, turf: 0, concrete: 0.85, tile: 0.7, ice: 0.62 };
const IRIS = ['#3a2415', '#2b1a10', '#4a3420', '#35546e', '#4d6a45', '#20140c'];
/** Props: metal, team paint, rubber, white, trim, wood, glass. */
const PROP_MAT = [METAL, SHINY, LIT, LIT, SHINY, LIT, LIT];
const BOX_MAT = [METAL, CLOTH, LIT, LIT, LIT, LIT, LIT];

function rnd(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Scene3 {
  private statics: Batch[] = [];
  /** The plain surroundings a scene starts with if it must, and the real ones (setdress.ts). */
  private plain: Batch[] = [];
  private set: Stage | null = null;
  private floorB!: Batch;
  /** Off when the frame-time watchdog has had to shrink the canvas a lot. */
  refl = true;
  private boardB!: Batch;
  private casters!: Batch;
  private glassB!: Batch;
  private netB!: Batch;
  private hazeB!: Batch;
  private aoB!: Batch;
  private signB!: Batch;
  private dyn: Batch;
  private ghostB: Batch;
  private rings: Batch;
  /** Solid live bits up on the glass (shot-clock digits, goal lights): drawn after the static props so they sit on them. */
  private topB: Batch;
  private gTop = new Geo(6000, 14000);
  private clockCols: RGBA[] = [rgba('#5a5f66'), rgba('#f0531f'), rgba('#121316'), rgba('#f4f4f0'), rgba('#2a2c31'), rgba('#f0531f')];
  private gDyn = new Geo(64000, 400000);
  private gGhost = new Geo(16000, 48000);
  private ghA: number[] = [];
  private eyeWas: V3 = [0, 0, 0];
  private prj = [0, 0, 0];
  private gRing = new Geo(9000, 27000);
  private gNet = new Geo(800, 2400);
  private orbit = 0;
  private orbitA = 0;
  /** How far round the scorer the goal camera is headed, and how far it has got. */
  private orbitTo = 0;
  private orbitS = 0;
  private orbitCk = 0;
  /** Everyone, as last drawn: the goal camera looks for a gap between them. */
  private men: readonly { id: number; x: number; y: number; team: number; st?: number; gk?: boolean }[] = [];
  /** The scorer turning to play to the lens. */
  private showS = 0;
  /** Whose quarter it was, while he's turned to the lens. */
  private hisT = -1;
  private mateS: number[] = new Array(12).fill(0);
  private wasGoal = false;
  private time = 0;
  private tex: WebGLTexture[] = [];
  private atlas: WebGLTexture;
  private pose: Pose[] = [];
  /** Blender-built bodies; until they arrive (or if they fail) players use the procedural figure. */
  mdl: PlayerModels | null = null;
  useMdl = true;
  private bm = new Float32Array(21);
  private subs: Sub[] = [];
  /** Everyone in the stands (WebGL2), how far out of their seats each lot are, and the wave: how far round, how big. */
  private crowd: Crowd | null = null;
  /** Who's coming: the last list that was made (an earlier one's people stay at home). */
  private seats: Fan[] = [];
  private loud: [number, number, number] = [0, 0, 0];
  private lap = 0;
  private lapA = 0;
  private gone = false;
  /** What the month's put up here, and what it's got in the air. (Nothing, in a picture.) */
  monthly: MonthSet | null = null;
  /** What's been knocked out of people, and is lying about. */
  loot: Drop[] | null = null;
  private lootM: M4 = new Float32Array(16);
  private adrift: Drift | null = null;
  mon: Month | null = null;
  private edge: [number, number][] = [];
  /** Each man's cloth: where it hangs off him, and how fast it's moving. */
  private sway: { p: V3; v: V3 }[] = [];
  /** Head size (a street rule turns this up). */
  headK = 1;
  /** BLOCK PARTY: posts the bulbs hang from, tube men, balloons, which way up the beach ball is, and who's been singed. */
  private posts: V3[] = [];
  private tubes: { x: number; y: number; face: number; ph: number }[] = [];
  private bunch: { x: number; y: number; z: number; n: number; ph: number }[] = [];
  spin = new Spin();
  private ballWas = [0, 0];
  /** Tonight's rules by name, for what each one looks like. */
  private rules: string[] = [];
  /** Who's got the armband on, in each crew. */
  private caps: [number, number] = [-1, -1];
  private slicks: Slick[] = [];
  /** The weather: snow they've run through, lightning, and what the wind's got hold of. `wind` is which way it's blowing (x, z) and how hard, 0..1. */
  private tracks: Tracks | null = null;
  storm: Storm | null = null;
  private litter: Litter | null = null;
  /** Which way it's blowing and how hard (0..1) right now. */
  wind: V3 = [0, 0, 0];
  private tk = -1;
  private gale = 0;
  private wetK = 0;
  private sky0: { sun: V3; sky: V3; fog: V3; top: V3 } | null = null;
  private wetFeet: boolean[] = [];
  private was = -1;
  /** What's needed for the weather this place is having. */
  private outside() {
    const { arena: a, gl, li } = this;
    const wx = a.wx;
    if (!wx || wx === 'clear') return;
    this.gale = wx === 'wind' ? 1 : wx === 'storm' ? 0.8 : wx === 'snow' ? (a.id === 'frost' ? 0.85 : 0.3) : 0.12;
    this.wetK = wx === 'rain' ? 0.8 : wx === 'storm' ? 1 : 0;
    if (wx === 'snow') this.tracks = new Tracks(gl.q > 0, a.id === 'frost' ? 7 : 4.2, 1 + Math.floor(Math.random() * 99));
    if (wx === 'storm') {
      this.storm = new Storm();
      this.sky0 = { sun: li.sun, sky: li.sky, fog: li.fog, top: li.top };
    }
    if (wx === 'wind' || wx === 'storm') {
      const leaves = a.id === 'roof' ? ['#ff6ab8', '#58e6ff', '#f2efe4', '#ffe14a'] : a.id === 'frost' ? ['#e8eef2', '#dfe8ee', '#5a4a32'] : a.id === 'docks' ? ['#a8885a', '#8a6a3c', '#d8d2c0'] : ['#c8641e', '#a8481a', '#d89a2a', '#7a3a18', '#e0b040'];
      this.litter = new Litter(wx === 'wind' ? (gl.q > 0 ? 74 : 40) : 26, leaves.map((c) => glow(c)), wx === 'wind' ? 6 : 3);
    }
  }
  /** One frame on: which way it's blowing now, the lightning, the snow filling back in. */
  private blow(v: RView, dt: number) {
    const { gl, li } = this;
    // the wind that moves the ball is the one that moves the litter, whenever there's a ball being played
    const now = v.s.tick * DT;
    const on = now !== this.tk && !v.replay;
    this.tk = now;
    const [x, z, k] = gust(on ? now : this.time);
    const e = Math.min(1, dt * 3);
    this.wind = [this.wind[0] + (x - this.wind[0]) * e, this.wind[1] + (z - this.wind[1]) * e, this.wind[2] + (k * this.gale - this.wind[2]) * e];
    this.litter?.update(Math.min(0.05, dt), this.wind[0], this.wind[1], this.wind[2], [this.look[0], this.look[2]]);
    const st = this.storm;
    if (st && this.sky0) {
      // one goes off over the end that's just been scored on
      if (v.s.phase === PH.GOAL && this.was === PH.PLAY && !v.replay) st.strike(0.06);
      this.was = v.s.phase;
      st.update(dt);
      const f = st.k * CALM.flash;
      const s0 = this.sky0;
      li.sun = [s0.sun[0] + 1.5 * f, s0.sun[1] + 1.75 * f, s0.sun[2] + 2.5 * f];
      li.sky = [s0.sky[0] + 0.85 * f, s0.sky[1] + 0.98 * f, s0.sky[2] + 1.4 * f];
      li.fog = [s0.fog[0] + 0.2 * f, s0.fog[1] + 0.23 * f, s0.fog[2] + 0.36 * f];
      li.top = [s0.top[0] + 0.22 * f, s0.top[1] + 0.25 * f, s0.top[2] + 0.4 * f];
    }
    const tr = this.tracks;
    if (tr) {
      const b = v.ball;
      if (!v.replay) tr.drag(90, b.owner < 0 && b.z < 0.4 && b.mode !== BM.DEAD, b.x, b.y, 0.34, 0.9);
      tr.tick(dt, gl);
    }
  }
  setRules(ids: string[]) {
    this.rules = ids;
    if (ids.includes('oil')) {
      this.slicks = spill(17, HL, HW);
      this.greasy();
    }
  }
  private greasy() {
    Object.assign(this.li, { wet: Math.max(this.li.wet, 0.62), shin: 60, ks: 0.07 });
  }
  private soot: number[] = new Array(12).fill(-99);
  private scorch: { x: number; y: number; t: number; a: number }[] = [];
  /** HOT POTATO went off here, in this man's hands (or -1): leave a mark, on both. */
  burnt(x: number, y: number, id: number) {
    this.scorch.push({ x, y, t: this.time, a: Math.random() * 6 });
    if (this.scorch.length > 7) this.scorch.shift();
    if (id >= 0) this.soot[id] = this.time;
  }
  private vp: M4 = new Float32Array(16);
  private eye: V3 = [-60, 34, 0];
  /** Burn barrels (their fire is drawn live) and sound-system stacks (their woofers pump with the crowd). */
  private barrels: { x: number; y: number; ph: number }[] = [];
  private speakers: { x: number; y: number; face: number }[] = [];
  private eV: V3 = [0, 0, 0];
  private lV: V3 = [0, 0, 0];
  private look: V3 = [0, 0, 0];
  private def = 0;
  /** Which shot each man's hitting (RIP), how many he's had, and whether he's in the middle of one. */
  rip: number[] = new Array(12).fill(0);
  private rips: number[] = new Array(12).fill(0);
  private wound: boolean[] = new Array(12).fill(false);
  /** Which side of him the ball's being kept (-1 the hand he carries it in, 1 pulled across), and how much he's shielding it. */
  private hide: { side: number; k: number }[] = [];
  /** Where the head of each stick's been in the last moment of a swing, and how hard a swing it is. */
  private arcs: { p: V3; t: number; k: number }[][] = [];
  /** Checks thrown, to have them take turns at jabbing and slapping. */
  private swats: { n: number; on: boolean }[] = [];
  /** Whose ankles have gone. */
  private broke: boolean[] = [];
  /** …and who's on his way back up off it. */
  private rose: boolean[] = [];
  private gph: number[] = [];
  /** Knockdowns: when he went down (v.t) and which way (1 on his back, -1 face first). */
  private downAt: number[] = [];
  /** Who's calling for the ball (-1 nobody: one at a time), since when, and when we last looked who's the most open. */
  private caller = { id: -1, at: 0, look: -9 };
  private layAt: number[] = [];
  private celAt: number[] = [];
  private freeAt: V3[] = [];
  /** The goal celebration your scorer does (team 0 in this view). */
  celly = 'mix';
  /** The player with the cup, or -1; which cup; and how far up he's got it (0 at his chest .. 1 over his head). */
  hoist = -1;
  cupLvl = 2;
  up = 1;
  /** It's the league belt he's got, not a cup (cupLvl is then the division). */
  strap = false;
  /** The belt, and which of them has it on, when somebody's come out wearing it. */
  belt: { lvl: number; on: number } | null = null;
  /** How each of the crew round him is taking it (0 arms up, 1 stick overhead, 2 on a knee), when it's a set piece. */
  styles: Record<number, number> | null = null;
  private liftAt = -1;
  /** The stick heads your side carries. */
  head: Head = HEADS[0];
  /** (and what the other lot carry) */
  head2: Head = HEADS[0];
  private downDir: number[] = [];
  /** Seconds since a hit took him off his feet (-1: it didn't), how many times he's going over (-1: he's barely off the floor), which way
   *  it sent him, and how far round that turns him. */
  private flyT: number[] = [];
  private flips: number[] = [];
  private sent: number[] = [];
  private turned: number[] = [];
  /** How a man on the floor got there, for the replay. */
  fallen(id: number, t: number): [number, number, number, number, number] | undefined {
    return this.downAt[id] >= 0 ? [t - this.downAt[id], this.flyT[id], this.flips[id], this.downDir[id], this.turned[id] || 0] : undefined;
  }
  /** Seconds since each of them last ran into somebody, how hard, and which way he was facing. */
  private ram: [number, number, number][] = [];
  rammed(id: number): [number, number, number] | undefined {
    const r = this.ram[id];
    return r && r[0] < RAM_T ? [r[0], r[1], r[2]] : undefined;
  }
  private wasReplay = false;
  private wasSnap = false;
  private li: SceneLight;
  W = 1;
  H = 1;
  zoom = 1;

  constructor(
    public gl: GL3,
    public arena: Arena,
    public teams: [TeamDef, TeamDef],
    public kits: [Kit, Kit],
    public fx: Fx,
    private bare = false,
  ) {
    for (let i = 0; i < 12; i++) this.pose.push({ b: [0, 0, 0], d: [0, 1, 0], tw: 0, lean: 0, tilt: 0, crouch: 0, init: false, roll: 0, ls: 0, pf: 0, hy: 0, nod: 0, chin: 0, dm: 0.4, free: 0, kn: 0, k1: 0, vx: 0, vy: 0, ax: 0, ay: 0, piv: 0, way: 0, flat: false, belly: false, fly: 0, put: 0, lun: 0, sw: 0, kick: 0, sit: 0 });
    this.li = lightFor(arena);
    this.li0 = [this.li.con, this.li.sat];
    this.mdl = peekModels();
    // (the smallest of what it needs, so it's asked for first. If it's late the floor's up already, with stand-ins round it)
    getModels().then((m) => {
      const late = m && !this.mdl;
      this.mdl = m;
      if (late && !bare && !this.gone) this.build();
    });
    if (!bare) {
      this.mon = monthNow();
      this.outside();
      this.build();
      gl.setLightMap(lightMap(arena));
    }
    this.atlas = gl.texture(this.numbers());
    this.paintMasks();
    if (peekCrew()) gl.setCrew(peekCrew());
    else {
      this.due = !!gl.g2;
      getCrew().then((c) => {
        gl.setCrew(c);
        this.due = false;
      });
    }
    this.dyn = gl.batch(this.gDyn, this.atlas, true);
    this.ghostB = gl.batch(this.gGhost, this.atlas, true);
    this.rings = gl.batch(this.gRing, null, true);
    this.topB = gl.batch(this.gTop, null, true);
  }

  /** Different people in different kits, from the next frame. */
  rekit(teams: [TeamDef, TeamDef], kits: [Kit, Kit]) {
    this.teams = teams;
    this.kits = kits;
    this.gl.retex(this.atlas, this.numbers());
    this.paintMasks();
  }

  /** What each side's goalie has on his mask, one beside the other. */
  private maskTex: WebGLTexture | null = null;
  private maskWas = '';
  private maskHurt: [number, number][] = [[0, 0], [0, 0]];
  /** Whose mask has come off, and how it left (MASK OFF). */
  maskFly: { t: number; f: Flight } | null = null;
  crack(t: number, n: number, tape: number) {
    this.maskHurt[t] = [n, tape];
    this.paintMasks();
  }
  private maskOf = (t: number): Mask | undefined => (this.teams[t].mask ? MASKS[this.teams[t].mask!] : undefined);
  paintMasks() {
    const { gl } = this;
    const ms = [this.teams[0].mask || 0, this.teams[1].mask || 0];
    const N = this.bare || gl.q < 1 ? 512 : 1024;
    const key = ms.join() + N + this.maskHurt.join();
    if (!gl.g2 || !(ms[0] || ms[1]) || key === this.maskWas) return;
    this.maskWas = key;
    const c = document.createElement('canvas');
    c.width = N * 2;
    c.height = N;
    const g = c.getContext('2d')!;
    ms.forEach((m, i) => {
      if (!m || !MASKS[m]) return;
      g.setTransform(1, 0, 0, 1, i * N, 0);
      g.drawImage(maskArt(m, N), 0, 0);
      if (this.maskHurt[i][0]) wreck(g, N, ...this.maskHurt[i]);
    });
    if (this.maskTex) gl.retex(this.maskTex, c);
    else this.maskTex = gl.texture(c);
  }

  dispose() {
    const gl = this.gl;
    this.gone = true;
    this.crowd?.free();
    this.crowd = null;
    if (this.set) strike(gl, this.set);
    this.set = null;
    this.monthly?.free();
    this.monthly = null;
    for (const b of [...this.statics, ...this.plain, this.floorB, this.boardB, this.casters, this.glassB, this.netB, this.hazeB, this.aoB, this.signB, this.dyn, this.ghostB, this.rings, this.topB, this.cupB, this.bagB, this.prizeB]) if (b) gl.free(b);
    for (const t of this.tex) gl.freeTex(t);
    gl.freeTex(this.atlas);
    if (this.maskTex) gl.freeTex(this.maskTex);
  }

  // ------------------------------------------------------------ textures

  /** Everything printed on the kits: twelve numbers (4 x 3), twelve names (2 x 6), both crews' chest words. */
  private numbers(): HTMLCanvasElement {
    this.caps = [capOf(this.teams[0]), capOf(this.teams[1])];
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d')!;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const inks = [0, 1].map((t) => {
      const kit = this.kits[t];
      const l1 = lum3(rgba(kit.c1));
      const l2 = lum3(rgba(kit.c2));
      // on a jersey that mixes both colours across the chest, neither reads: go black or white
      const busy = [3, 7, 8, 10, 11].includes(this.teams[t].cut ?? 0);
      const fill = busy ? (l1 + l2 > 1.05 ? '#111216' : '#ffffff') : l1 > 0.6 ? '#111216' : Math.abs(l1 - l2) < 0.16 ? '#ffffff' : kit.c2;
      const dark = lum3(rgba(fill)) < 0.4;
      return { fill, line: dark ? 'rgba(255,255,255,0.92)' : '#101114', dark };
    });
    const put = (txt: string, x: number, y: number, w: number, lw: number, t: number) => {
      g.lineWidth = inks[t].dark ? lw * 0.8 : lw;
      g.strokeStyle = inks[t].line;
      g.fillStyle = inks[t].fill;
      g.strokeText(txt, x, y, w);
      g.fillText(txt, x, y, w);
    };
    for (let id = 0; id < 12; id++) {
      const t = id < 6 ? 0 : 1;
      const p = this.teams[t].roster[id % 6];
      g.font = `142px ${FONT}`;
      put(String(p.num), (id % 4) * 256 + 128, Math.floor(id / 4) * 192 + 100, 230, 15, t);
      g.font = `37px ${FONT}`;
      g.letterSpacing = '2px';
      put(shortName(p.name).toUpperCase(), (id % 2) * 512 + 256, 576 + (id >> 1) * 48 + 25, 300, 4.5, t);
      g.letterSpacing = '0px';
    }
    for (const t of [0, 1]) {
      g.font = `96px ${FONT}`;
      put(this.teams[t].name.replace(/^The /, '').toUpperCase(), t * 512 + 256, 864 + 86, 480, 14, t);
    }
    return c;
  }

  private floorTex(): HTMLCanvasElement {
    const a = this.arena;
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 1024;
    const g = c.getContext('2d')!;
    g.drawImage(buildFloor(a), 0, 0, c.width, c.height);
    g.save();
    g.scale(c.width / (HL * 2), c.height / (HW * 2));
    g.translate(HL, HW);
    // mown bands running across the floor give the eye something to judge distance by
    for (let i = -10; i < 10; i++) {
      if (i & 1) continue;
      g.fillStyle = 'rgba(0,0,0,0.055)';
      g.fillRect(i * 10, -HW, 10, HW * 2);
    }
    if (this.mon) monthFloor(g, this.mon, a.floor, rnd(this.mon.n * 71 + a.id.length), this.edge, a.id === 'frost');
    g.strokeStyle = a.line;
    g.lineWidth = 0.5;
    g.globalAlpha = 0.95;
    const vline = (x: number) => {
      g.beginPath();
      g.moveTo(x, -HW);
      g.lineTo(x, HW);
      g.stroke();
    };
    vline(0);
    g.globalAlpha = 0.65;
    vline(-22.5);
    vline(22.5);
    g.globalAlpha = 0.95;
    g.beginPath();
    g.arc(0, 0, 11, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = a.line;
    g.beginPath();
    g.arc(0, 0, 1.1, 0, Math.PI * 2);
    g.fill();
    for (const sd of [-1, 1]) {
      const gx = sd * GOAL_X;
      g.beginPath();
      g.arc(gx, 0, CREASE_R, 0, Math.PI * 2);
      g.fillStyle = a.crease;
      g.fill();
      g.fill();
      g.stroke();
      g.globalAlpha = 0.55;
      vline(gx);
      g.globalAlpha = 0.95;
    }
    g.restore();
    return c;
  }

  private boardTex(): HTMLCanvasElement {
    const a = this.arena;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = a.boards;
    g.fillRect(0, 0, 1024, 64);
    // panels
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.04)';
      g.fillRect(i * 128, 0, 128, 64);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(i * 128, 0, 2, 64);
    }
    g.fillStyle = a.boardTrim;
    g.fillRect(0, 0, 1024, 7);
    g.fillStyle = a.kick;
    g.fillRect(0, 52, 1024, 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `30px ${FONT2}`;
    for (let i = 0; i < (this.mon ? 3 : 4); i++) {
      g.fillStyle = i % 2 ? a.boardTrim : 'rgba(10,10,12,0.8)';
      g.globalAlpha = 0.85;
      g.fillText(a.tags[i % a.tags.length], i * 256 + 128, 30, 236);
    }
    g.globalAlpha = 1;
    if (this.mon) banner(g, this.mon, 770, 7, 252, 45, FONT);
    return c;
  }

  private gridTex(diag: boolean, col: string, lw: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.beginPath();
    if (diag) {
      for (const o of [-32, 0, 32]) {
        g.moveTo(o, 0);
        g.lineTo(o + 32, 32);
        g.moveTo(o + 32, 0);
        g.lineTo(o, 32);
      }
    } else {
      g.moveTo(0, 0);
      g.lineTo(32, 0);
      g.moveTo(0, 0);
      g.lineTo(0, 32);
      g.moveTo(0, 32);
      g.lineTo(32, 32);
      g.moveTo(32, 0);
      g.lineTo(32, 32);
    }
    g.stroke();
    return c;
  }

  // ------------------------------------------------------------ the building

  /** Everything that stands still. Again once the models are here, if they weren't: then only what's made out of them. */
  private build() {
    const gl = this.gl;
    const a = this.arena;
    const first = !this.floorB;
    const R = rnd(a.id.length * 131 + a.id.charCodeAt(0) * 17);
    const geos: Geo[] = [new Geo()];
    // whatever's only there until the set arrives
    const rough: Geo[] = peekSet() ? [] : [new Geo()];
    let cur = geos;
    const og = () => {
      let g = cur[cur.length - 1];
      if (g.full(600, 1800)) {
        g = new Geo();
        cur.push(g);
      }
      return g;
    };

    // outline of the boards, as one loop
    const c = CORNER;
    const far: [number, number][] = [[-HL, 0], [-HL, -HW + c]];
    for (let i = 1; i <= 8; i++) {
      const an = Math.PI + (i / 8) * (Math.PI / 2);
      far.push([-HL + c + Math.cos(an) * c, -HW + c + Math.sin(an) * c]);
    }
    for (let x = -HL + c + 10; x < HL - c; x += 10) far.push([x, -HW]);
    for (let i = 0; i <= 8; i++) {
      const an = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
      far.push([HL - c + Math.cos(an) * c, -HW + c + Math.sin(an) * c]);
    }
    far.push([HL, 0]);
    const loop: [number, number][] = [...far];
    for (let i = far.length - 2; i >= 1; i--) loop.push([far[i][0], -far[i][1]]);
    loop.push([-HL, 0]);
    this.edge = loop;

    // sky dome and ground
    {
      const g = og();
      const top = rgba(a.sky[1]);
      const hz = rgba(a.sky[0]);
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        const r = 1300;
        const p = (an: number, y: number): V3 => [Math.cos(an) * r, y, Math.sin(an) * r];
        const i0 = g.vert(p(a0, -20), [0, 0, 0], -1, -1, hz, SKY);
        const i1 = g.vert(p(a1, -20), [0, 0, 0], -1, -1, hz, SKY);
        const i2 = g.vert(p(a1, 520), [0, 0, 0], -1, -1, top, SKY);
        const i3 = g.vert(p(a0, 520), [0, 0, 0], -1, -1, top, SKY);
        g.tri(i0, i1, i2);
        g.tri(i0, i2, i3);
        // and a lid on it, for whoever looks straight up
        const at = (an: number): V3 => [Math.cos(an) * 820, 1000, Math.sin(an) * 820];
        const j2 = g.vert(at(a1), [0, 0, 0], -1, -1, top, SKY);
        const j3 = g.vert(at(a0), [0, 0, 0], -1, -1, top, SKY);
        g.tri(i3, i2, j2);
        g.tri(i3, j2, j3);
        g.tri(j3, j2, g.vert([0, 1200, 0], [0, 0, 0], -1, -1, top, SKY));
      }
      const ap = mul(rgba(a.ground), 1.3);
      const ax = HL + 5;
      const ay = HW + 4.4;
      for (const q of rough) {
        skirt(q, [-900, -900, 900, 900], -0.08, rgba(a.ground));
        skirt(q, [-ax, -ay, ax, ay], -0.05, [ap[0] + 0.03, ap[1] + 0.03, ap[2] + 0.03, 1]);
      }
    }

    // floor
    if (first) {
      const g = new Geo(1600, 9000);
      const white: RGBA = [1, 1, 1, 1];
      const uv = (p: [number, number]) => [(p[0] + HL) / (HL * 2), (p[1] + HW) / (HW * 2)];
      // in squares of four feet or so, wall to wall. (now and then a renderer drops a piece that reaches behind the lens: with
      // him up close on a pretend Android, ten-foot ones left a hole from the lens to his feet. This small, it's never in the picture)
      const ROWS = 20;
      const cols: [number, number][] = [];
      for (const [i, p] of far.slice(1, -1).entries()) {
        const o = far[i];
        const n = i ? Math.ceil((p[0] - o[0]) / 4) : 1;
        for (let k = 1; k <= n; k++) cols.push([o[0] + ((p[0] - o[0]) * k) / n, o[1] + ((p[1] - o[1]) * k) / n]);
      }
      const first = g.nv;
      for (const [x, y] of cols)
        for (let k = 0; k <= ROWS; k++) {
          const q: [number, number] = [x, y + (-2 * y * k) / ROWS];
          const t = uv(q);
          g.vert(G(q[0], q[1]), [0, 1, 0], t[0], t[1], white);
        }
      for (let i = 0; i < cols.length - 1; i++)
        for (let k = 0; k < ROWS; k++) {
          const o = first + i * (ROWS + 1) + k;
          g.tri(o, o + ROWS + 1, o + ROWS + 2);
          g.tri(o, o + ROWS + 2, o + 1);
        }
      const t = gl.texture(this.floorTex());
      this.tex.push(t);
      this.floorB = gl.batch(g, t);
    }

    if (a.party && first) {
      this.gTop = new Geo(20000, 60000);
      this.posts = loop.filter((_, i) => i % 2 === 0 || i === loop.length - 1).map((p) => G(p[0], p[1], 9.35));
      const f = (x: number, y: number) => Math.atan2(-y, -x * 0.5);
      for (const [x, y] of [[HL + 7, -23], [HL + 7, 23], [-HL - 7, -23], [-HL - 7, 23], [46, -HW - 13], [-46, -HW - 13], [46, HW + 13], [-46, HW + 13]]) this.tubes.push({ x, y, face: f(x, y), ph: this.tubes.length * 1.37 });
      for (const [x, y] of [[HL + 4, -9.5], [HL + 4, 9.5], [-HL - 4, -9.5], [-HL - 4, 9.5], [0, -HW - 5.5], [14, HW + 6], [-14, HW + 6]]) this.bunch.push({ x, y, z: 2.5, n: 5, ph: this.bunch.length * 2.1 });
    }

    // boards, glass and rails
    {
      const g = new Geo(2000, 6000);
      const gg = new Geo(2000, 6000);
      const white: RGBA = [1, 1, 1, 1];
      const hb = 3.6;
      const ht = 9.2;
      const chain = a.wall === 'chain';
      const glassCol: RGBA = chain ? [0.5, 0.52, 0.56, 0.5] : [0.8, 0.9, 1, 0.05];
      const rail = rgba(chain ? '#4a4d52' : '#dfe6ee');
      let u = 0;
      for (let i = 0; i < loop.length - 1; i++) {
        const p = loop[i];
        const q = loop[i + 1];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const n: V3 = norm([-(p[0] + q[0]) * 0.2, 0.6, -(p[1] + q[1])]);
        g.quad(G(p[0], p[1], hb), G(q[0], q[1], hb), G(q[0], q[1], 0), G(p[0], p[1], 0), white, LIT, [u / 64, 0, (u + l) / 64, 1], n);
        gg.quad(G(p[0], p[1], ht), G(q[0], q[1], ht), G(q[0], q[1], hb), G(p[0], p[1], hb), glassCol, chain ? LIT : UNLIT, chain ? [u / 1.6, 0, (u + l) / 1.6, (ht - hb) / 1.6] : undefined, n);
        const o = og();
        o.tube(G(p[0], p[1], ht), G(q[0], q[1], ht), null, 0.13, 0.13, 0.13, 0.13, rail, 5, false);
        o.tube(G(p[0], p[1], hb), G(q[0], q[1], hb), null, 0.2, 0.2, 0.2, 0.2, rgba(a.boardTrim), 5, false);
        if (i % 2 === 0) o.tube(G(p[0], p[1], hb), G(p[0], p[1], ht), null, 0.11, 0.11, 0.11, 0.11, rail, 5, false);
        u += l;
      }
      // a soft shade where the floor meets the boards
      if (first) {
        const ao = new Geo(600, 1800);
        const dk: RGBA = [0, 0, 0, 0.34];
        const cl: RGBA = [0, 0, 0, 0];
        const base = ao.nv;
        for (const p of loop) {
          const l = Math.hypot(p[0], p[1] * 2.2) || 1;
          const ix = p[0] - (p[0] / l) * 5.5;
          const iy = p[1] - ((p[1] * 2.2) / l) * 5.5;
          ao.vert(G(p[0], p[1], 0.03), [0, 1, 0], -1, -1, dk, UNLIT);
          ao.vert(G(ix, iy, 0.03), [0, 1, 0], -1, -1, cl, UNLIT);
        }
        for (let i = 0; i < loop.length - 1; i++) {
          const o = base + i * 2;
          ao.tri(o, o + 1, o + 3);
          ao.tri(o, o + 3, o + 2);
        }
        this.aoB = gl.batch(ao, null);
        const bt = gl.texture(this.boardTex(), true);
        this.tex.push(bt);
        this.boardB = gl.batch(g, bt);
        let gt: WebGLTexture | null = null;
        if (chain) {
          gt = gl.texture(this.gridTex(true, 'rgba(215,220,226,0.9)', 2.2), true);
          this.tex.push(gt);
        }
        this.glassB = gl.batch(gg, gt);
      }
    }

    // goals
    {
      const g = new Geo(10000, 30000);
      const n = new Geo(400, 1200);
      const or = rgba('#f0531f');
      const net: RGBA = [1, 1, 1, 0.8];
      const frame = this.mdl?.m.prop_goal;
      for (const sd of [-1, 1]) {
        if (frame) {
          // Blender frame: one bent pipe for posts and bar, swept base, foot plates, net hooks
          this.prop(g, frame, sd * GOAL_X, 0, sd > 0 ? Math.PI : 0, [rgba('#3a3d44'), or, rgba('#1d1e22'), rgba('#f4f4f0'), or, or]);
          continue;
        }
        const gx = sd * GOAL_X;
        const bx = sd * (GOAL_X + GOAL_DEPTH);
        const r = 0.16;
        const T = (p: V3, q: V3, rr = r) => g.tube(p, q, null, rr, rr, rr, rr, or, 6, true);
        const pl = G(gx, -GOAL_HALF, 0);
        const pr = G(gx, GOAL_HALF, 0);
        const tl = G(gx, -GOAL_HALF, GOAL_H);
        const tr = G(gx, GOAL_HALF, GOAL_H);
        const bl = G(bx, -GOAL_HALF * 0.55, 0.12);
        const br = G(bx, GOAL_HALF * 0.55, 0.12);
        T(pl, tl);
        T(pr, tr);
        T(tl, tr);
        T(pl, bl, 0.11);
        T(pr, br, 0.11);
        T(bl, br, 0.11);
        T(tl, bl, 0.07);
        T(tr, br, 0.07);
      }
      void net;
      if (!first) gl.free(this.casters);
      this.casters = gl.batch(g, null);
      if (first) {
        const nt = gl.texture(this.netTex(), true);
        this.tex.push(nt);
        this.buildNet(n, 0);
        this.netB = gl.batch(n, nt, true);
      }
    }

    // seats and the people in them
    const dull = ['#2b2d33', '#4a4038', '#5a5f66', '#3a4654', '#6d5a48', '#8a7a6a'].map((s) => rgba(s));
    const hairs = ['#2a211b', '#1a1512', '#5a3a22', '#8a6a3a', '#c9a35a', '#3b3b3b'].map((s) => rgba(s));
    const pants = ['#24262b', '#2f3a4a', '#3a3430', '#1c1d21', '#4a4a50'].map((s) => rgba(s));
    const live = !!gl.g2;
    const seats: Fan[] = (this.seats = []);
    const flags: Fan[] = [];
    // whose floor is it? they bring more people
    const own = this.teams.map((t) => STAGE_ARENA[TEAMS.findIndex((q) => q.id === t.id)] === a.id);
    const lean = own[0] === own[1] ? 0 : own[0] ? 0.22 : -0.22;
    const dealt = [0, 0, 0];
    /** A seat with somebody in it: the first crew's people round the net they shoot at, the other crew's round theirs, and mixed between. */
    const sit = (x: number, y: number, z: number, row: number, face?: number) => {
      const end = Math.abs(x) > HL;
      const along = x / (HL - 14);
      const f: [number, number] = face !== undefined ? [Math.cos(face), Math.sin(face)] : end ? [-Math.sign(x), 0] : [0, -Math.sign(y)];
      const sec = end ? (x > 0 ? 9 : 8) : (y < 0 ? 0 : 4) + Math.min(3, Math.floor((along * 0.5 + 0.5) * 4));
      const side = R() < 0.26 ? 2 : R() < Math.min(0.94, Math.max(0.06, 0.5 + along * 1.1 + lean)) ? 0 : 1;
      const cold = a.backdrop === 'pines';
      const kind = (side === 2 ? [0, 0, 0, 1, 1, 2, 3, 3] : cold ? [0, 0, 1, 1, 1, 1, 3, 4] : [0, 0, 1, 2, 2, 2, 3, 3, 3, 4, 4])[Math.floor(R() * (side === 2 || cold ? 8 : 11))];
      const an = (R() - 0.5) * 0.3;
      const skin = Math.floor(R() * 6);
      const hair = () => hairs[Math.floor(R() * (skin > 2 ? 2 : hairs.length))];
      const fan: Fan = {
        at: G(x, y, z),
        f: [f[0] * Math.cos(an) - f[1] * Math.sin(an), f[0] * Math.sin(an) + f[1] * Math.cos(an)],
        k: 0.9 + R() * 0.17,
        kind,
        side,
        nerve: side === 2 ? 0.2 + R() * 0.8 : 0.04 + R() * 0.86,
        ph: R() * 6.28,
        col: [rgba('#fff'), rgba(SKINS[skin]), pants[Math.floor(R() * pants.length)], hair(), rgba('#fff')],
        sec,
      };
      const dim = (c: RGBA) => mul(c, 0.82 + R() * 0.24);
      const hat = kind === 1 || kind === 3 || kind === 4;
      if (side === 2) {
        fan.col[0] = dim(dull[Math.floor(R() * dull.length)]);
        fan.col[4] = dim(dull[Math.floor(R() * dull.length)]);
        if (hat) fan.col[3] = dim(dull[Math.floor(R() * dull.length)]);
      } else {
        const kit = this.kits[side];
        const [c1, c2] = [rgba(kit.c1), rgba(kit.c2)];
        const flip = R() < 0.24;
        // jerseys the way the crew wear them (now and then the away one); hoodies and coats mostly in the colours too
        fan.col[0] = dim(kind < 2 && R() < 0.3 ? dull[Math.floor(R() * dull.length)] : flip ? c2 : c1);
        fan.col[4] = kind === 4 ? (lum3(c2) > lum3(c1) ? c2 : c1) : flip ? c1 : c2;
        if (hat) fan.col[3] = dim(R() < 0.6 ? c1 : R() < 0.5 ? c2 : dull[0]);
      }
      // a sign here and there, near enough the front to read
      if (face !== undefined) fan.still = true;
      else if (row < 4 && R() < 0.07) {
        fan.kind = 5;
        fan.sign = signFor(side, dealt[side]++);
        if (hat) fan.col[3] = hair();
      }
      if (this.wetK && R() < 0.4) {
        // a bin bag with holes in it, or the yellow one his mother made him bring
        fan.col[0] = dim(rgba(['#e8c22a', '#e8c22a', '#26282e', '#3f8fc4', '#c23a2e', '#dfe6ea'][Math.floor(R() * 6)]));
        if (hat) fan.col[3] = fan.col[0];
      }
      if (brolly(x, y, z, f[0], f[1], row)) fan.still = true;
      seats.push(fan);
    };
    /** An umbrella over whoever's sat here, if he's the sort. */
    const falling = a.wx === 'rain' || a.wx === 'storm' || (a.wx === 'snow' && a.id !== 'frost');
    const brolly = (x: number, y: number, z: number, fx: number, fy: number, row: number): boolean => {
      if (!falling || row > 8 || R() > (a.wx === 'snow' ? 0.07 : 0.15)) return false;
      const g = og();
      const pick = R();
      const c1 = rgba(pick < 0.34 ? this.kits[0].c1 : pick < 0.6 ? this.kits[1].c1 : ['#1b1d22', '#1b1d22', '#b3261e', '#e8c22a', '#2f6fb0', '#2f7d4f'][Math.floor(R() * 6)]);
      const c2 = R() < 0.55 ? c1 : pick < 0.6 ? rgba(pick < 0.34 ? this.kits[0].c2 : this.kits[1].c2) : rgba('#f2efe4');
      const flag = 10 + Math.floor(R() * 40);
      // held a bit in front, tipped whichever way he's stopped caring about
      const cx = x + fx * 0.5;
      const cy = y + fy * 0.5;
      const h = z + 5.3 + R() * 0.7;
      const [tx, ty] = [(R() - 0.5) * 0.34, (R() - 0.5) * 0.34];
      const r = 1.75 + R() * 0.45;
      const up = norm([tx, 1, ty]);
      const at = (rr: number, an: number, drop: number): V3 => {
        const [ox, oz] = [Math.cos(an) * rr, Math.sin(an) * rr];
        return [cx + ox, h - drop - ox * tx - oz * ty, cy + oz];
      };
      const N = 8;
      for (let i = 0; i < N; i++) {
        const [a0, a1] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
        const am = (a0 + a1) / 2;
        const c = i & 1 ? c2 : c1;
        const nr = norm([Math.cos(am) * 0.75 + up[0], 1, Math.sin(am) * 0.75 + up[2]]);
        const top = g.vert(at(0, 0, 0), up, -1, -1, c, flag);
        const m0 = g.vert(at(r * 0.62, a0, 0.22), nr, -1, -1, c, flag);
        const m1 = g.vert(at(r * 0.62, a1, 0.22), nr, -1, -1, c, flag);
        const e0 = g.vert(at(r, a0, 0.68), nr, -1, -1, mul(c, 0.8), flag);
        const e1 = g.vert(at(r, a1, 0.68), nr, -1, -1, mul(c, 0.8), flag);
        g.tri(top, m0, m1);
        g.tri(m0, e0, e1);
        g.tri(m0, e1, m1);
      }
      g.tube([cx, h + 0.2, cy], [cx + tx * 3, h - 2.6, cy + ty * 3], null, 0.04, 0.04, 0.04, 0.04, rgba('#3a3d44'), 4, false, flag);
      return true;
    };
    const full = live ? Math.min(0.97, a.crowd + 0.18) : a.crowd;
    const fan = (x: number, y: number, z: number, row = 0) => {
      if (live) return sit(x, y, z, row);
      brolly(x, y, z, 0, -Math.sign(y) || 1, row);
      const g = og();
      const q = R();
      const col = q < 0.62 ? dull[Math.floor(R() * dull.length)] : q < 0.82 ? rgba(this.kits[0].c1) : rgba(this.kits[1].c1);
      const fl = 10 + Math.floor(R() * 40);
      const sk = rgba(SKINS[Math.floor(R() * 6)]);
      const tall = 0.85 + R() * 0.3;
      g.tube(G(x, y, z), G(x, y, z + 2.3 * tall), null, 0.62, 0.5, 0.78, 0.52, mul(col, 0.8), 6, false, fl, col);
      g.ball(G(x, y, z + 2.95 * tall), 0.48, sk, 6, 4, fl);
      const hat = R();
      if (hat < 0.28) {
        // ball caps and beanies break up the rows of identical heads
        const hc = hat < 0.12 ? rgba(this.kits[0].c1) : dull[Math.floor(R() * dull.length)];
        g.tube(G(x, y, z + 3.08 * tall), G(x, y, z + 3.42 * tall), null, 0.51, 0.51, 0.4, 0.4, hc, 6, true, fl);
        if (hat < 0.2) g.abox(G(x, y - Math.sign(y) * 0.55, z + 3.1 * tall), 0.36, 0.05, 0.3, hc, fl);
      } else if (hat < 0.5) g.ball(G(x, y + Math.sign(y) * 0.06, z + 3.12 * tall), 0.44, mul(rgba('#2a211b'), 0.6 + R() * 0.8), 6, 3, fl);
      if (R() < 0.3) {
        // a few have their arms in the air
        for (const sd of [-1, 1]) g.tube(G(x + sd * 0.7, y, z + 2.1 * tall), G(x + sd * 1.0, y, z + 3.7 * tall), null, 0.16, 0.16, 0.14, 0.14, col, 4, false, fl);
      }
    };
    const bl = this.mdl?.m.prop_bleach;
    /** Blender bleachers: 20 ft runs of ribbed planks, stretched a touch so a whole number spans `len`. */
    const bleachers = (rows: number, wood: boolean) => {
      const alu = rgba(wood ? '#7a5c3c' : '#8c929a');
      const frame = rgba(wood ? '#3d2a18' : '#2a2d33');
      const cols = [alu, alu, frame, alu, rgba(a.kick), alu];
      const run = (cx: number, cy: number, z: number, face: number, len: number) => {
        const n = Math.max(1, Math.round(len / 20));
        const zs = len / n / 20;
        const ax = Math.cos(face);
        const ay = Math.sin(face);
        for (let i = 0; i < n; i++) {
          const u = -len / 2 + (i + 0.5) * (len / n);
          // local z runs along the row: (−sin, cos) of the facing
          const x = cx - ay * u;
          const y = cy + ax * u;
          let g = geos[geos.length - 1];
          if (g.full(bl!.nv, bl!.ni)) geos.push((g = new Geo()));
          this.rigid(g, bl!, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, zs], this.yaw(face), 1, [x, z, y], cols);
        }
      };
      const side = HL - 12;
      for (const sd of [-1, 1]) {
        for (let r = 0; r < rows; r++) {
          const y = sd * (HW + 5.5 + r * 2.7);
          const z = 0.4 + r * 1.75;
          run(0, y, z, -sd * (Math.PI / 2), side * 2);
          for (const ex of [-side, side]) og().abox(G(ex, y, z / 2), 0.08, z / 2, 1.35, frame);
          for (let x = -HL + 14; x < HL - 14; x += 2.5) if (R() < full) fan(x + (r % 2) * 1.2, y, z, r);
        }
        // back wall and a guard rail along the top row
        const yb = sd * (HW + 5.5 + (rows - 1) * 2.7 + 1.4);
        const zt = 0.4 + (rows - 1) * 1.75;
        og().abox(G(0, yb, zt / 2 + 0.8), side, zt / 2 + 0.8, 0.08, frame);
        const g = og();
        g.tube(G(-side, yb, zt + 3.1), G(side, yb, zt + 3.1), null, 0.09, 0.09, 0.09, 0.09, alu, 6, false);
        for (let x = -side; x <= side + 0.1; x += side / 6) g.tube(G(x, yb, zt), G(x, yb, zt + 3.1), null, 0.08, 0.08, 0.08, 0.08, alu, 5, false);
      }
      // behind the far nets
      const half = HW - 14;
      for (let r = 0; r < Math.max(2, rows - 1); r++) {
        const x = HL + 6 + r * 2.7;
        const z = 0.4 + r * 1.75;
        run(x, 0, z, Math.PI, half * 2);
        run(-x, 0, z, 0, half * 2);
        for (const sx of [-1, 1]) for (const ey of [-half, half]) og().abox(G(sx * x, ey, z / 2), 1.35, z / 2, 0.08, frame);
        for (let y = -HW + 16; y < HW - 16; y += 2.5) {
          if (R() < full) fan(x, y + (r % 2) * 1.2, z, r);
          if (live && R() < full) fan(-x, y + (r % 2) * 1.2, z, r);
        }
      }
    };
    const stand = (rows: number, wood: boolean) => {
      if (bl) {
        bleachers(rows, wood);
        return;
      }
      const stepC = rgba(wood ? '#5a4128' : '#3a3d42');
      for (const sd of [-1, 1]) {
        for (let r = 0; r < rows; r++) {
          const y = sd * (HW + 5.5 + r * 2.7);
          const z = 0.4 + r * 1.75;
          og().abox(G(0, y, z / 2), HL - 12, z / 2, 1.35, mul(stepC, 1 - r * 0.04));
          for (let x = -HL + 14; x < HL - 14; x += 2.5) if (R() < full) fan(x + (r % 2) * 1.2, y, z, r);
        }
      }
      // behind the far net
      for (let r = 0; r < Math.max(2, rows - 1); r++) {
        const x = HL + 6 + r * 2.7;
        const z = 0.4 + r * 1.75;
        og().abox(G(x, 0, z / 2), 1.35, z / 2, HW - 14, mul(stepC, 1 - r * 0.04));
        og().abox(G(-x, 0, z / 2), 1.35, z / 2, HW - 14, mul(stepC, 1 - r * 0.04));
        for (let y = -HW + 16; y < HW - 16; y += 2.5) {
          if (R() < full) fan(x, y + (r % 2) * 1.2, z, r);
        }
      }
    };
    const rows = a.backdrop === 'stands' ? 8 : a.crowd > 0.5 ? 5 : 3;
    stand(rows, a.backdrop === 'stands');
    if (live) {
      // the big flags, from the back row: each crew's over its own people
      for (const t of [0, 1])
        for (const sd of [-1, 1])
          for (let i = 0; i < 2; i++) {
            const x = (t ? -1 : 1) * (26 + i * 34 + R() * 12);
            const kit = this.kits[t];
            flags.push({
              at: G(x, sd * (HW + 5.5 + (rows - 1) * 2.7), 0.4 + (rows - 1) * 1.75 + 2.6),
              f: [0, -sd], k: 1.1, kind: 0, side: t as 0 | 1, nerve: 0, ph: R() * 6.28, sec: 10,
              col: [rgba(kit.c1), rgba('#fff'), rgba('#fff'), rgba('#fff'), rgba(kit.c2)],
            });
          }
      const star = (t: number) => {
        const p = this.teams[t].roster.slice(0, 5).sort((p, q) => q.a.sht + q.a.pow - p.a.sht - p.a.pow)[0];
        return `#${p?.num ?? 1}`;
      };
      const nm = (t: number) => this.teams[t].name.replace(/^The /, '').toUpperCase();
      const make = () => {
        const pk = peekCrowd();
        if (!pk || this.gone || !gl.g2 || seats !== this.seats) return;
        // a few have found somewhere better
        if (peekSet()) for (const [x, y, z, f] of PERCHES[a.id] || []) sit(x, y, z, 9, f);
        const c = signSheet([nm(0), nm(1)], [star(0), star(1)], [[this.kits[0].c1, this.kits[0].c2], [this.kits[1].c1, this.kits[1].c2]], FONT2, R);
        this.crowd?.free();
        this.crowd = new Crowd(gl.g2, pk, seats, flags, gl.texture(c));
      };
      if (peekCrowd() && peekSet()) make();
      else Promise.all([getCrowd(), getSet()]).then(make);
    }

    // rinkside: both benches with the subs sat on them, the penalty boxes and the timekeeper's table between
    if (this.mdl) {
      const M = this.mdl;
      this.subs = [];
      const gB = () => {
        let g = geos[geos.length - 1];
        if (g.full(4000, 12000)) {
          g = new Geo();
          geos.push(g);
        }
        return g;
      };
      const metal = rgba('#3a3d44');
      const rub = rgba('#1d1e22');
      const wht = rgba('#e8e8e2');
      const wood = rgba('#8a6a46');
      for (const t of [0, 1]) {
        const kit = this.kits[t];
        const pc = [metal, rgba(kit.c1), rub, wht, rgba(kit.c2), wood];
        const sd = t === 0 ? -1 : 1;
        const bx = sd * 24;
        const by = HW + 2.9;
        this.prop(gB(), M.m.prop_bench, bx, by, -Math.PI / 2, pc);
        this.prop(gB(), M.m.prop_crate, bx + sd * 12.4, HW + 2.1, -Math.PI / 2, pc);
        for (let i = 0; i < 4; i++) {
          const sk = Math.floor(R() * 6);
          this.subs.push({ x: bx - 7.8 + i * 5.2 + (R() - 0.5) * 1.4, y: by, face: -Math.PI / 2, S: 1.2 * (0.95 + R() * 0.12), lean: R() * 0.9, h: R() < 0.5 ? 1 : -1, look: (R() - 0.5) * 1.1, team: t, look3: { ...rollLook(R, { skin: sk, build: 1, helmet: 0, gloves: Math.floor(R() * 3) }), ...(this.mon && i === 1 + t ? { top: +this.mon.hat } : {}) }, num: 2 + Math.floor(R() * 90), up: 0 });
        }
        this.prop(gB(), M.m.prop_stool, sd * 11, -HW - 3.5, Math.PI / 2, pc);
      }
      this.prop(gB(), M.m.prop_table, 0, -HW - 3.2, Math.PI / 2, [metal, rgba('#2b2d33'), rub, wht, rgba('#c0392b'), wood]);
      // street furniture: burn barrels out past the corners, a sound system behind each end
      const D0 = a.backdrop;
      this.barrels = [];
      this.speakers = [];
      if (M.m.prop_barrel && D0 !== 'stands' && D0 !== 'neon') {
        const bands = ['#2f6fb0', '#b8372b', '#2b8a3e', '#c9a227'];
        for (const sx of [-1, 1])
          for (const sy of [-1, 1]) {
            if (R() < 0.25) continue;
            // well out past the corner boards: from the high game camera anything tight behind them is hidden
            const x = sx * (HL + 1 + R() * 3);
            const y = sy * (HW + 4 + R() * 2);
            const rust = mul(rgba('#6e3b22'), 0.8 + R() * 0.4);
            this.prop(gB(), M.m.prop_barrel, x, y, R() * 6.28, [rust, rust, rgba('#121212'), rust, rgba(bands[Math.floor(R() * 4)]), rgba('#3f2a1a')]);
            this.barrels.push({ x, y, ph: R() * 10 });
          }
      }
      if (M.m.prop_speaker && D0 !== 'stands' && D0 !== 'pines') {
        for (const sx of [-1, 1]) {
          const sy = R() < 0.5 ? -1 : 1;
          const x = sx * (HL + 5);
          const y = sy * (HW - 6.5);
          const face = Math.atan2(-y, -x * 0.3);
          this.prop(gB(), M.m.prop_speaker, x, y, face, [rgba('#2a2c31'), rgba(this.kits[0].c1), rgba('#141518'), rgba('#9a9ea6'), rgba('#3a3d44'), wood]);
          this.speakers.push({ x, y, face });
        }
      }
    }

    // floodlights
    const pole = (x: number, y: number, h: number) => {
      const g = og();
      g.tube(G(x, y, 0), G(x, y, h), null, 0.5, 0.5, 0.3, 0.3, rgba('#2c2f34'), 6, false);
      g.abox(G(x, y, h + 1.2), 3.2, 1.4, 1.2, rgba('#1c1e22'));
      g.abox(G(x - Math.sign(x) * 0.2, y - Math.sign(y) * 1.25, h + 1.2), 2.8, 1.1, 0.1, rgba('#fff6d8'), GLOW);
    };
    const mast = this.mdl?.m.prop_lamp;
    const mastCols = [rgba('#4a4e55'), rgba('#2a2c31'), rgba('#1c1d21'), rgba('#8d8a84'), rgba('#e8c531'), rgba('#5c4127'), rgba('#fff6d8')];
    if (a.backdrop !== 'tunnel' && a.backdrop !== 'stands')
      for (const x of [-70, 0, 70])
        for (const sd of [-1, 1]) {
          const y = sd * (HW + 19);
          if (!mast) {
            pole(x, y, 46);
            continue;
          }
          // Blender mast: the bank of lamps turned a touch toward centre floor
          let g = geos[geos.length - 1];
          if (g.full(mast.nv, mast.ni)) geos.push((g = new Geo()));
          this.prop(g, mast, x, y, Math.atan2(-y, -x * 0.4), mastCols, 4, 6);
        }

    const D = a.backdrop;
    cur = rough;
    if (!rough.length) this.dressUp();
    else if (D === 'skyline' || D === 'neon') {
      for (let i = 0; i < 46; i++) {
        const an = (i / 46) * Math.PI * 2 + R() * 0.1;
        const rad = 230 + R() * 170;
        const w = 22 + R() * 30;
        const h = 60 + R() * (D === 'neon' ? 260 : 170);
        const x = Math.cos(an) * rad * 1.5;
        const y = Math.sin(an) * rad;
        const col = rgba(D === 'neon' ? '#141024' : '#241c2c');
        og().abox(G(x, y, h / 2), w, h / 2, w, mul(col, 0.8 + R() * 0.5));
        // lit windows on the side facing the floor
        const fx = Math.abs(x) > Math.abs(y);
        const s = fx ? -Math.sign(x) : -Math.sign(y);
        const wc = D === 'neon' ? (i % 3 ? '#3cf0ff' : '#ff3fa4') : '#ffcf7a';
        for (let k = 0; k < 16; k++) {
          const u = (R() - 0.5) * 1.7 * w;
          const v = 12 + R() * (h - 20);
          const g = og();
          const cc = rgba(wc, 0.55 + R() * 0.45);
          const col2: RGBA = [cc[0] * cc[3], cc[1] * cc[3], cc[2] * cc[3], 1];
          const glo = mul(col2, D === 'neon' ? 0.62 : 0.5);
          if (fx) g.abox(G(x + s * (w + 0.3), y + u, v), 0.2, 2.2, 2.6, glo, GLOW);
          else g.abox(G(x + u, y + s * (w + 0.3), v), 2.6, 2.2, 0.2, glo, GLOW);
        }
      }
      if (D === 'skyline') og().ball([1150, 150, -260], 90, rgba('#ffd89a'), 14, 8, GLOW);
    } else if (D === 'containers') {
      const cols = ['#8a3b2a', '#2f5f7a', '#3d6b45', '#7a6a2f', '#5a3a6a', '#93502a'];
      const stack = (x: number, y: number, alongX: boolean) => {
        const n = 1 + Math.floor(R() * 3);
        for (let k = 0; k < n; k++) {
          const col = rgba(cols[Math.floor(R() * cols.length)]);
          og().abox(G(x + (R() - 0.5) * 2, y + (R() - 0.5) * 2, 4.3 + k * 8.6), alongX ? 10 : 4, 4.2, alongX ? 4 : 10, mul(col, 0.8 + R() * 0.3));
        }
      };
      for (let x = -150; x <= 150; x += 22) for (const sd of [-1, 1]) for (let r = 0; r < 3; r++) stack(x, sd * (HW + 34 + r * 12), true);
      for (let y = -90; y <= 90; y += 12) for (const sd of [-1, 1]) for (let r = 0; r < 2; r++) stack(sd * (HL + 34 + r * 24), y, false);
      // a gantry crane out past the far end
      const g = og();
      const cr = rgba('#c9762a');
      for (const y of [-70, 70]) g.abox(G(210, y, 60), 3, 60, 3, cr);
      g.abox(G(210, 0, 122), 4, 4, 90, cr);
    } else if (D === 'pines') {
      for (let i = 0; i < 150; i++) {
        const an = R() * Math.PI * 2;
        const rad = 95 + R() * 260;
        const x = Math.cos(an) * rad * 1.6;
        const y = Math.sin(an) * rad;
        if (Math.abs(x) < HL + 22 && Math.abs(y) < HW + 26) continue;
        const h = 26 + R() * 34;
        const g = og();
        g.tube(G(x, y, 0), G(x, y, h * 0.2), null, 1.2, 1.2, 1.2, 1.2, rgba('#3a2a1e'), 5, false);
        g.tube(G(x, y, h * 0.15), G(x, y, h), null, h * 0.24, h * 0.24, 0, 0, rgba(R() < 0.5 ? '#24423a' : '#1c362f'), 7, false);
        g.tube(G(x, y, h * 0.68), G(x, y, h * 1.01), null, h * 0.09, h * 0.09, 0, 0, rgba('#eef4f7'), 7, false);
      }
    } else if (D === 'tunnel') {
      const wall = rgba('#2a2d31');
      for (const sd of [-1, 1]) {
        og().abox(G(0, sd * (HW + 30), 27), 260, 27, 1.5, wall);
        og().abox(G(0, sd * (HW + 28.2), 15), 260, 0.9, 0.3, rgba('#f2c230'), UNLIT);
        for (let x = -220; x <= 220; x += 26) {
          og().abox(G(x, sd * (HW + 20), 27), 2, 27, 2, rgba('#1a1c1f'));
          og().abox(G(x + 13, sd * (HW + 12), 53.4), 7, 0.25, 0.9, rgba('#e9ffe9'), GLOW);
        }
      }
      for (const sd of [-1, 1]) og().abox(G(sd * 262, 0, 27), 1.5, 27, HW + 32, mul(wall, 0.7));
      og().abox(G(0, 0, 55), 262, 1, HW + 32, rgba('#17181b'));
      for (let x = -200; x <= 200; x += 40) og().abox(G(x, 0, 53.4), 9, 0.25, 0.9, rgba('#e9ffe9'), GLOW);
    } else if (D === 'stands') {
      const wood = rgba('#5c4127');
      for (const sd of [-1, 1]) {
        og().abox(G(0, sd * (HW + 34), 30), 170, 30, 1.2, wood);
        og().abox(G(sd * (HL + 34), 0, 30), 1.2, 30, HW + 35, mul(wood, 0.85));
      }
      for (let x = -120; x <= 120; x += 40) {
        og().abox(G(x, 0, 58), 1.2, 1.6, HW + 34, rgba('#3d2a18'));
        for (const y of [-22, 22]) {
          og().tube(G(x, y, 58), G(x, y, 49), null, 0.12, 0.12, 0.12, 0.12, rgba('#1a1a1a'), 4, false);
          og().ball(G(x, y, 48), 1.5, rgba('#ffe7ad'), 8, 5, GLOW);
        }
      }
    }

    cur = geos;
    if (rough.length) getSet().then(() => this.dressUp());

    if (first) this.shafts(this.li);
    // the venue's name over the far end
    {
      const sg = new Geo(100, 300);
      const zx = D === 'stands' ? 36 : 30;
      const z0 = D === 'stands' ? 24 : 15;
      for (const sd of [1, -1]) {
        const x = sd * (HL + zx);
        sg.quad(G(x, -sd * 26, z0 + 13), G(x, sd * 26, z0 + 13), G(x, sd * 26, z0), G(x, -sd * 26, z0), [1, 1, 1, 1], UNLIT, [0, 0, 1, 1]);
        const o = geos[geos.length - 1];
        o.abox(G(x + sd * 0.4, 0, z0 + 6.5), 0.3, 7.2, 27, rgba('#0e0f12'));
        for (const y of [-22, 22]) o.tube(G(x + sd * 0.8, y, 0), G(x + sd * 0.8, y, z0), null, 0.5, 0.5, 0.5, 0.5, rgba('#2c2f34'), 6, false);
      }
      if (first) {
        this.signT = gl.texture(this.sign(a.name));
        this.tex.push(this.signT);
        this.signB = gl.batch(sg, this.signT);
      }
    }

    if (this.mon && first) {
      const m = this.mon;
      this.monthly = new MonthSet(gl, m, loop, rnd(m.n * 37 + 3), this.li.glow, { rope: !a.party, corners: [[HL - 0.6, -40.6], [HL - 0.6, 40.6], [-HL + 0.6, -40.6], [-HL + 0.6, 40.6]] });
      // (rain knocks it all out of the air, and there's no telling one lot of snow from another)
      const roof = D === 'tunnel' || D === 'stands';
      if (!(this.wetK || (roof && !m.roof) || (m.air === 'flake' && (this.tracks || a.weather === 'snow')))) this.adrift = new Drift(m.air, BIT_COLS[m.id], (c) => glow(c), gl.q > 0 ? 1 : 0.5);
    }

    for (const b of [...this.statics, ...this.plain]) gl.free(b);
    this.statics = geos.map((g) => gl.batch(g, null));
    this.plain = rough.map((g) => gl.batch(g, null));
  }

  /** Shafts of light falling from the lamps. */
  private shafts(li: SceneLight) {
    const { gl } = this;
    const D = this.arena.backdrop;
    const hz = new Geo(1200, 3600);
    const sh = li.shaft;
    const mx = Math.max(sh[0], sh[1], sh[2], 0.001);
    const lit: RGBA = [(sh[0] / mx) ** 0.4545, (sh[1] / mx) ** 0.4545, (sh[2] / mx) ** 0.4545, mx];
    if (D !== 'tunnel' && D !== 'stands') {
      for (const x of [-70, 0, 70]) for (const sd of [-1, 1]) hz.beam(G(x, sd * (HW + 17.5), 46), G(x * 0.9, sd * 14, 0), 1.6, 1.6, 22, 22, lit);
    } else if (D === 'stands') {
      for (let x = -120; x <= 120; x += 40) for (const y of [-22, 22]) hz.beam(G(x, y, 47), G(x, y, 0), 1.2, 1.2, 15, 15, lit);
    } else {
      for (let x = -200; x <= 200; x += 40) hz.beam(G(x, 0, 53), G(x, 0, 0), 6, 1, 26, 14, lit);
    }
    if (this.hazeB) gl.free(this.hazeB);
    this.hazeB = gl.batch(hz, null);
  }

  private dusk: { from: number; to: number; m: HTMLCanvasElement[]; t: number; T: number; at: number; k: number } | null = null;
  /** The clock goes round to `hr` over `T` seconds, and the light out there with it. (Over a whole game that's a few steps a
   *  second, too small to see.) */
  later(hr: number, T = 1.6) {
    const a = this.arena;
    if (a.hr === undefined || a.hr === hr || !tells(a.id)) return;
    const was = this.dusk?.m[2] ?? lightMap(a);
    const end = floorAt(a, hr);
    const m = [was, lightMap(end), document.createElement('canvas')];
    m[2].width = was.width;
    m[2].height = was.height;
    m[2].getContext('2d')!.drawImage(was, 0, 0);
    this.dusk = { from: a.hr, to: hr, m, t: 0, T: Math.max(0.01, T), at: 0, k: 0 };
    this.shafts(lightFor(end));
  }
  private sink(dt: number) {
    const D = this.dusk!;
    D.t = Math.min(D.T, D.t + dt);
    const u = D.t / D.T;
    const slow = D.T > 10;
    if (slow && u < 1 && D.t - D.at < 0.25) return;
    D.at = D.t;
    const k = slow ? u : u * u * (3 - 2 * u);
    this.arena = floorAt(this.arena, D.from + (D.to - D.from) * k);
    const li = (this.li = lightFor(this.arena));
    this.li0 = [li.con, li.sat];
    if (this.sky0) this.sky0 = { sun: li.sun, sky: li.sky, fog: li.fog, top: li.top };
    if (this.slicks.length) this.greasy();
    // the lamps come up on the floor a step at a time
    if (k - D.k > 0.07 || u >= 1) {
      D.k = k;
      const g = D.m[2].getContext('2d')!;
      g.globalAlpha = 1;
      g.drawImage(D.m[0], 0, 0);
      g.globalAlpha = k;
      g.drawImage(D.m[1], 0, 0);
      this.gl.setLightMap(D.m[2]);
    }
    if (u >= 1) this.dusk = null;
  }

  /** Light on the ground, gone by its edge. */
  private pool(g: Geo, x: number, y: number, rad: number, c: RGBA) {
    if (g.full(40, 120)) return;
    const n: V3 = [0, 1, 0];
    const mid = g.vert(G(x, y, 0.05), n, -1, -1, c, UNLIT);
    const half: RGBA = [c[0], c[1], c[2], c[3] * 0.36];
    const none: RGBA = [c[0], c[1], c[2], 0];
    const N = 18;
    const at = g.nv;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      g.vert(G(x + Math.cos(a) * rad * 0.5, y + Math.sin(a) * rad * 0.5, 0.05), n, -1, -1, half, UNLIT);
      g.vert(G(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 0.05), n, -1, -1, none, UNLIT);
    }
    for (let i = 0; i < N; i++) {
      const p = at + i * 2;
      const q = at + ((i + 1) % N) * 2;
      g.tri(mid, p, q);
      g.tri(p, p + 1, q + 1);
      g.tri(p, q + 1, q);
    }
  }

  /** The real place goes up round the floor, and the plain one comes down. */
  private dressUp() {
    const pk = peekSet();
    const { gl, arena } = this;
    if (!pk || this.gone || this.set) return;
    this.set = dress(gl, arena, pk, rnd(arena.id.charCodeAt(1) * 977 + 5), this.li.glow, gl.q);
    if (!this.set) return;
    for (const b of this.plain) gl.free(b);
    this.plain = [];
  }

  private sees = (lo: V3, hi: V3) => seen(this.vp, lo, hi);
  /** What's round the floor: only as much of it as can be seen. */
  private around(S: Stage) {
    const { gl } = this;
    for (const c of S.chunks) if (seen(this.vp, c.lo, c.hi)) gl.draw(c.b);
    gl.draw(S.plain);
    gl.draw(S.signs);
    for (const q of S.movers) {
      q.on = q.at(this.time, q.m);
      if (q.on) gl.moved(q.b, q.m);
    }
    gl.ground(S.ground, this.wetK ? [Math.max(0.74, S.wet[0]), Math.max(38, S.wet[1]), Math.max(0.055, S.wet[2]), S.wet[3]] : S.wet);
    if (S.water) gl.ground(S.water, [-1, 26, 0.16, 1.6], 0);
  }

  /** Knotted string, four diamonds to a side. */
  private netTex(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    const Q = 256;
    c.width = c.height = Q;
    const g = c.getContext('2d')!;
    const st = Q / 4;
    g.lineCap = 'round';
    g.strokeStyle = '#fff';
    g.lineWidth = 5.5;
    g.beginPath();
    for (let o = -Q; o <= Q; o += st) {
      g.moveTo(o, 0);
      g.lineTo(o + Q, Q);
      g.moveTo(o + Q, 0);
      g.lineTo(o, Q);
    }
    g.stroke();
    g.fillStyle = '#fff';
    for (let i = 0; i <= 8; i++)
      for (let j = 0; j <= 8; j++) {
        if ((i + j) & 1) continue;
        g.beginPath();
        g.arc((i * st) / 2, (j * st) / 2, 5, 0, Math.PI * 2);
        g.fill();
      }
    return c;
  }

  /** The mesh, rebuilt each frame so it can balloon when the ball hits it. */
  private buildNet(n: Geo, t: number) {
    n.reset();
    // string, not a sheet: lit by the lamps like everything else, and thin enough to see the man through it
    const col: RGBA = [0.92, 0.93, 0.95, 0.9];
    // (feet to one repeat of the string picture; the shader reads anything past 1.5 as a decal, so each square of the
    // panel starts again from the nearest whole repeat)
    const cell = 3.1;
    const N = 4;
    for (const sd of [-1, 1]) {
      const rip = this.fx.net[sd < 0 ? 0 : 1];
      const wob = rip * (0.65 + 0.35 * Math.sin(t * 26));
      const gx = sd * GOAL_X;
      const bx = sd * (GOAL_X + GOAL_DEPTH);
      const pl = G(gx, -GOAL_HALF, 0);
      const pr = G(gx, GOAL_HALF, 0);
      const tl = G(gx, -GOAL_HALF, GOAL_H);
      const tr = G(gx, GOAL_HALF, GOAL_H);
      const bl = G(bx, -GOAL_HALF * 0.55, 0.12);
      const br = G(bx, GOAL_HALF * 0.55, 0.12);
      const panel = (p0: V3, p1: V3, p2: V3, p3: V3, push: V3) => {
        const W = Math.max(1, Math.round(len(sub(p1, p0)) / cell));
        const H = Math.max(1, Math.round(Math.max(len(sub(p3, p0)), len(sub(p2, p1))) / cell));
        const P = (u: number, v: number): V3 => {
          const q = mix(mix(p0, p1, u), mix(p3, p2, u), v);
          const b = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
          return add(q, sc(push, b));
        };
        for (let i = 0; i < N; i++)
          for (let j = 0; j < N; j++) {
            const u0 = i / N;
            const u1 = (i + 1) / N;
            const v0 = j / N;
            const v1 = (j + 1) / N;
            n.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, LIT, [u0 * W - Math.floor(u0 * W + 1e-6), v0 * H, u1 * W - Math.floor(u0 * W + 1e-6), v1 * H]);
          }
      };
      panel(tl, tr, br, bl, [sd * 1.9 * wob, -0.5 * wob, 0]);
      panel(pl, tl, bl, bl, [0, 0, -0.8 * wob]);
      panel(pr, tr, br, br, [0, 0, 0.8 * wob]);
    }
  }

  // ------------------------------------------------------------ camera

  /** Shot wind-up, 0..1, set by the renderer each frame. */
  push = 0;
  private pushS = 0;
  /** Title / menu backdrop: the face-off camera drifts. */
  demo = false;
  private drift = 0;
  /** How long each crew's been alight. */
  private lit = [0, 0];
  camOverride: { e: V3; c: V3 } | null = null;
  /** BARRAGE: what's going on in front of the net. */
  front: NetFront | null = null;
  /** Which side of him his hands are on, eased, so he doesn't swap over in one frame. */
  private tendS = 1;
  /** The shot a replay or a clip wants, instead of the cameras below; and how wide the lens is when it's one of ours
   *  (0 as usual). */
  cine: View | null = null;
  lens = 0;
  /** How much of its swing round the scorer the goal camera's already done when it cuts to him. */
  jump = 0;
  private fov = FOV;
  /** Turn the colour and the contrast up or down on everything (1 as it comes). */
  tone(con: number, sat: number) {
    this.li.con = this.li0[0] * con;
    this.li.sat = this.li0[1] * sat;
  }
  private li0 = [0, 1];
  /** The man the goal camera is on, if he isn't standing right on the spot it's looking at yet. */
  star = -1;
  /** The goal camera framed for a clip: how high it looks, how high it stands and how far off it starts. */
  shot: { at: number; eye: number; far: number } | null = null;
  /** In open play: where the ball is, and everybody and everything that has to stay in the picture round it ([x, y, height]).
   *  The lens closes in as far as they'll let it. No points and it stays as near as it's got. A fourth number (and `clr` for
   *  the ball) is how far over they'd sooner be, in half-screens, right or left (minus): it goes to that side for them if it
   *  can, and doesn't back off for it. (With a fifth, that's all they want: they needn't be in it at all. With a seventh, he's in it
   *  before anybody but the ball's man, if there's any getting him in; if there isn't, nobody moves for him.) */
  keep: { x: number; y: number; pts: number[][] | null; hi?: number; clr?: number } | null = null;
  private near = 1;
  private slide = 0;
  private closing = false;
  /** Coming out of some other shot: nothing to ease from. */
  private recut = true;
  private wasMode = -1;
  /** How far off centre to put the picture, in half screens: right and up. */
  off: [number, number] = [0, 0];
  /** The next goal camera's a cut, not a swing down to him. */
  hard = false;
  /** It's the end, and this side's piling on the man in the picture (-1: it isn't, or nobody is). */
  pile = -1;
  /** In behind your own net: which side of the goalie it's looking past, and how far up the floor (0 the duel, 1 all the way). */
  private inSd = 1;
  private inFar = 0;
  /** How much wider the lens is for the last of it, so he, your goalie and the whole of the net are all in the picture. */
  private inWide = 0;
  /** Which side of a diving man the camera sits (away from where he's flying, so he doesn't cover the goalie). */
  diveSd = -1;

  /** The shot a goalie's after: whose it is, where it comes past him, how far across from him that was when it was let go, what comes of it, and
   *  how much longer he stays with it once it's over. */
  private saving: { id: number; ty: number; at: V3; go: number; out: number; left: number } | null = null;
  /** Where the head of his stick's to be. */
  private putAt: V3[] = [];

  /** A shot on its way in. One he's going to stop goes as far as his stick and no further, instead of through him to the line and back. */
  private incoming(v: RView, dt: number): RView {
    const b = v.ball;
    const q = this.saving;
    const g = b.mode === BM.SHOT && !this.front ? v.P.find((p) => p.gk && p.team !== b.fromTeam && p.st === PS.SAVE) : undefined;
    if (!g) {
      if (q && (q.left -= dt) <= 0) this.saving = null;
      return v;
    }
    const known = b.out !== undefined && b.ty !== undefined;
    const w = known ? passing(g, b, Math.sign(g.x) * GOAL_X, b.ty!, b.tz!) : { at: facingIt(g, b), by: false };
    const out = known ? b.out! : OUT.CATCH;
    if (!q || q.id !== g.id || q.ty !== b.ty || q.left < SEE_IT) {
      const go = -(w.at[0] - g.x) * Math.sin(g.face) + (w.at[2] - g.y) * Math.cos(g.face);
      this.saving = { id: g.id, ty: b.ty!, at: w.at, go, out, left: SEE_IT };
    } else {
      if (!w.by) q.at = w.at;
      q.out = out;
      if (known && w.by && (out === OUT.CATCH || out === OUT.REBOUND)) return { ...v, ball: { ...b, x: q.at[0], y: q.at[2], z: q.at[1] } };
    }
    return v;
  }

  /** Cut to another moment: everybody's already in whatever pose he's in there, not getting up out of the last one. */
  private afresh() {
    for (const P of this.pose) {
      P.init = P.flat = false;
      P.tilt = P.piv = P.fly = P.put = P.lun = P.roll = P.kn = P.k1 = P.sit = P.kick = P.sw = P.ax = P.ay = 0;
    }
  }

  follow(tx: number, ty: number, dt: number, snap: boolean, mode: number, focus?: { x: number; y: number }) {
    const fx = this.fx;
    const replay = mode === 2;
    // (somebody who's got the camera on rails asks for it every frame: that's one cut, not sixty)
    if (replay !== this.wasReplay || (snap && !this.wasSnap)) this.afresh();
    this.wasSnap = snap;
    snap ||= replay !== this.wasReplay;
    this.wasReplay = replay;
    let e: V3;
    let c: V3;
    const goal = mode === 3;
    if (goal && !this.wasGoal) {
      const f = focus || { x: tx, y: ty };
      this.orbitA = Math.atan2(f.y - this.eye[2], f.x - this.eye[0]);
      this.orbit = 0;
      this.orbitS = 0;
      this.orbitTo = 0;
      // from in behind the cage or off his shoulder there's no swinging round to see his face: a clean cut, from anywhere
      const cut = this.hard || this.wasMode === 5 || this.wasMode === 6;
      this.orbitTo = this.clearSwing(f, cut);
      this.orbitS = this.orbitTo * (cut ? 1 : this.jump);
      this.orbitCk = cut ? 9 : 0.5;
      snap ||= cut;
    }
    this.wasGoal = goal;
    if (goal) {
      // swing down to the scorer and slowly round him
      const f = focus || { x: tx, y: ty };
      this.orbit += dt;
      const t = this.orbit;
      if (t > this.orbitCk && t < 2) {
        // they've moved: look again
        this.orbitCk = t + 0.4;
        this.orbitTo = this.clearSwing(f);
      }
      this.orbitS += (this.orbitTo - this.orbitS) * (1 - Math.exp(-dt * 1.7));
      const a = this.orbitA + this.orbitS + Math.sign(this.orbitTo || 1) * t * 0.09;
      const q = this.shot;
      const dist = (q?.far ?? GOAL_DIST) - Math.min(6, t * 2.4);
      e = [Math.max(-HL - 2, Math.min(HL + 2, f.x - Math.cos(a) * dist)), q?.eye ?? 6.6, Math.max(-HW - 2, Math.min(HW + 2, f.y - Math.sin(a) * dist))];
      // (looking a little over his head, so the banner has the sky to itself)
      c = [f.x, q?.at ?? 7.7, f.y];
    } else if (mode === 5) {
      // he's left his feet: on his shoulder, the cage and the goalie dead ahead
      const f = focus || { x: tx, y: ty };
      e = [f.x - 21, 17, f.y * 0.6 + this.diveSd * 5];
      c = [GOAL_X, 1.6, f.y * 0.1];
    } else if (mode === 6) {
      // somebody's in on your goalie: from behind the cage, seeing what he sees. With a man who's a long way to come yet it's from
      // lower down and looks up the floor at him, over the goalie's shoulder; the nearer he gets the higher it goes, to see round him
      const f = focus || { x: tx, y: ty };
      const cold = snap || this.wasMode !== 6;
      if (cold || Math.abs(f.y) > 2) this.inSd = f.y > 0 ? -1 : 1;
      const u = Math.max(0, Math.min(1, (f.x + GOAL_X - 36) / 34));
      const far = u * u * (3 - 2 * u);
      this.inFar = cold ? far : this.inFar + (far - this.inFar) * (1 - Math.exp(-dt * 6));
      const k = this.inFar;
      e = [-HL + 0.6, 12.8 - 3.2 * k, f.y * -0.1 * (1 - k) + this.inSd * 2.5];
      c = [-GOAL_X + 13 + 8 * k, 3.9 - 1.5 * k, f.y * 0.36 * (1 - k * 0.6)];
    } else if (mode === 7) {
      // RAPID FIRE: a good deal nearer than in a game, him at the bottom of the picture and the net at the top of it
      this.pushS += (this.push - this.pushS) * Math.min(1, dt * 4);
      const x = Math.max(24, Math.min(HL - 19, tx));
      const zf = 1 / (this.zoom * (1 + fx.zoomKick * 0.08 + this.pushS * 0.12));
      e = [x - 47 * zf, 27 * zf, ty * 0.62];
      c = [x + 10, 0, ty * 0.74];
    } else if (mode === 8 && this.front) {
      // BARRAGE: in behind your own cage, the whole mouth of it on the glass
      e = this.front.view.e;
      c = this.front.view.c;
      snap = true;
    } else if (mode === 4) {
      // face-off: down low behind the draw
      e = [-36, 25, -24];
      c = [5, 0, 1];
      if (this.demo) {
        // behind the title: a slow drift so the menu feels alive
        this.drift += dt;
        const T = this.drift;
        e = [-36 + Math.sin(T * 0.13) * 7, 24 + Math.sin(T * 0.09) * 3, -24 + Math.sin(T * 0.07) * 16];
      } else if (this.wasMode >= 0 && this.wasMode !== 4) {
        // they lined up while you were looking at something else: straight there, a step further back, and move in. (Flying
        // down from the other net takes up all the time there is to get your thumb ready.)
        snap = false;
        this.afresh();
        this.eye = [-50, 34, -34];
        this.look = [2, 0, -1];
        this.eV = [30, -19, 21];
        this.lV = [6, 0, 4];
      }
    } else if (replay) {
      // low and tight from the wing, swinging round as the play develops
      const f = focus || { x: tx, y: ty };
      const sd = f.y > 4 ? -1 : 1;
      // high enough that bodies near the lens don't wall off the play
      e = [Math.min(HL - 24, tx - 28), 17, sd * Math.min(HW - 6, 30)];
      c = [tx * 0.6 + f.x * 0.4 + 5, 2.6, ty * 0.6 + f.y * 0.4];
    } else {
      this.def += ((mode === 1 ? 1 : 0) - this.def) * (snap ? 1 : Math.min(1, dt * 1.6));
      // lean in a little while the shooter winds up
      this.pushS += (this.push - this.pushS) * Math.min(1, dt * 4);
      // (at either end the ball can go on, but the picture's gone far enough: what there is to see then is in front of the net,
      // not in the stands behind it)
      const x = tx > 0 ? slower(tx, 60, 80) : -slower(-tx, 56, 76);
      const zf = 1 / (this.zoom * (1 + fx.zoomKick * 0.08 + this.pushS * 0.1));
      const back = (62 + 6 * this.def) * zf;
      // deep in our own end the camera sits out over the end boards (their near faces are culled)
      const ex = Math.max(-HL - 32, x - back);
      const lost = ex - (x - back);
      e = [ex, 41 * zf + lost * 0.6, ty * 0.5];
      const low = Math.max(0, Math.min(1, (-x - 50) / 20));
      c = [slower(x + 14 - 12 * this.def - 7 * low * (1 - this.def) - lost * 0.25, 66, 84), 0, ty * 0.74];
      const q = this.keep;
      if (q?.pts) {
        const [want, side] = this.snug(e, c, Math.min(1, Math.max(0.76, 0.7 * this.zoom)));
        const now = snap || this.recut;
        this.recut = false;
        // (one man's all there is to look for in JUST YOU, and he's not to be lost for a moment)
        const haste = (q.hi ?? 1) > 1 ? 1.6 : 1;
        this.slide += (side - this.slide) * (now ? 1 : 1 - Math.exp(-dt * 2 * haste));
        // back out as soon as somebody's about to be lost; in again only when there's something to be had by it
        const out = want > this.near;
        this.closing = !out && (this.closing ? this.near - want > 0.012 : this.near - want > 0.07);
        if (now) this.near = want;
        else if (out || this.closing) this.near += (want - this.near) * (1 - Math.exp(-dt * (out ? 2.8 * haste : 1.25)));
      }
      // the same shot, smaller, round the ball: he stays where he was on the glass and it all gets bigger
      const k = this.near;
      const bx = q ? q.x : tx;
      const by = q ? q.y : ty;
      e = [bx + (e[0] - bx) * k, e[1] * k, by + (e[2] - by) * k + this.slide];
      c = [bx + (c[0] - bx) * k, 0, by + (c[2] - by) * k + this.slide];
    }
    if (mode > 1) this.recut = true;
    this.wasMode = mode;
    if (this.cine) {
      e = this.cine.e;
      c = this.cine.c;
      snap = true;
    }
    if (this.camOverride) {
      // dev hook for close-up checks of the models
      e = this.camOverride.e;
      c = this.camOverride.c;
      snap = true;
    }
    if (snap) {
      this.eye = e;
      this.look = c;
      this.eV = [0, 0, 0];
      this.lV = [0, 0, 0];
    } else {
      // a critically damped spring: the frame eases in and out of every move with no kink when the play turns
      const st = replay ? 0.55 : goal ? 0.7 : mode === 4 ? 0.65 : mode === 7 ? 0.26 : mode > 4 ? 0.17 : 0.32;
      this.eye = damp(this.eye, e, this.eV, st, dt);
      this.look = damp(this.look, c, this.lV, st * 0.9, dt);
    }
    const sh = fx.shake * fx.shake * 0.7 * CALM.shake;
    const ey: V3 = [this.eye[0] + (Math.random() - 0.5) * sh, this.eye[1] + (Math.random() - 0.5) * sh, this.eye[2] + (Math.random() - 0.5) * sh];
    const wide = mode === 6 ? 1 - this.inFar : 0;
    this.inWide = snap ? wide : this.inWide + (wide - this.inWide) * (1 - Math.exp(-dt * 7));
    this.fov = this.cine && !this.camOverride ? this.cine.f : this.lens || (mode === 8 && this.front && !this.camOverride ? this.front.view.lens : replay ? FOV * 0.92 : FOV * (1 + 0.22 * this.inWide));
    const proj = perspective(this.fov, this.W / this.H, 2, 3000);
    // a screen with something down one side of it: the middle of the picture goes in the middle of what's left
    const room = mode === 8 && !this.camOverride ? this.front?.view.room : null;
    const [ox, oy] = room ? [(room.x * 2) / this.front!.view.W, 0] : this.off;
    if (ox || oy) for (let i = 0; i < 4; i++) (proj[i * 4] += ox * proj[i * 4 + 3]), (proj[i * 4 + 1] += oy * proj[i * 4 + 3]);
    this.vp = mmul(proj, lookAt(ey, this.look, [0, 1, 0]));
  }

  /** JUST YOU: get over here. A ring that keeps closing on the spot; and when there's a gap to run into, arrows all the way. */
  private wanted(r: Geo, sp: NonNullable<Extra['spot']>, me: RP | null, t: number, k: number) {
    const col = sp.cut ? '#2bd65b' : '#ffe14a';
    const a = sp.a * k;
    const R = sp.cut ? 3.6 : 3.1;
    this.pool(r, sp.x, sp.y, R * 1.7, rgba(col, (sp.cut ? 0.34 : 0.2) * a));
    for (let i = 0; i < 6; i++) {
      const a0 = -t * (sp.cut ? 2.6 : 1.1) + (i * Math.PI) / 3;
      this.ring(r, sp.x, sp.y, R, R + 0.5, rgba(col, 0.9 * a), a0, a0 + 0.62);
    }
    const f = (t * (sp.cut ? 1.9 : 1.05)) % 1;
    const rr = R + (1 - f) * 3.4;
    this.ring(r, sp.x, sp.y, rr, rr + 0.28, rgba(col, 0.7 * f * a));
    if (!me) return;
    const dx = sp.x - me.x;
    const dy = sp.y - me.y;
    const l = Math.hypot(dx, dy);
    if (l < 7) return;
    const ux = dx / l;
    const uy = dy / l;
    const gap = 3.6;
    const from = 4.2;
    const to = l - R - 1;
    const c = rgba(col, (sp.cut ? 0.9 : 0.42) * a);
    for (let q = from + ((t * (sp.cut ? 13 : 6)) % gap); q < to; q += gap) {
      const fade = Math.min(1, (q - from) / 3, (to - q) / 3);
      const w = sp.cut ? 1.05 : 0.7;
      const [x, y] = [me.x + ux * q, me.y + uy * q];
      const cc: RGBA = [c[0], c[1], c[2], c[3] * fade];
      for (const sd of [-1, 1]) {
        const [bx, by] = [x - ux * w - uy * w * sd, y - uy * w + ux * w * sd];
        r.quad(G(x, y, 0.07), G(x - ux * 0.62, y - uy * 0.62, 0.07), G(bx - ux * 0.62, by - uy * 0.62, 0.07), G(bx, by, 0.07), cc, UNLIT, undefined, [0, 1, 0]);
      }
    }
  }

  /** How much nearer to the ball this shot could be taken from (1 not at all, down to `lo`) with everything in `keep` still in
   *  it, and how many feet to one side to stand to get them all in. The lens points the same way whichever it does, so each
   *  edge of the glass gives a straight answer. */
  private snug(e: V3, c: V3, lo: number): [number, number] {
    const q = this.keep!;
    const F = norm(sub(c, e));
    const R = norm(cross(F, [0, 1, 0]));
    const U = cross(R, F);
    const E: V3 = [e[0] - q.x, e[1], e[2] - q.y];
    const gy = 1 / Math.tan(FOV / 2);
    const gx = (gy * this.H) / this.W;
    const bf = -dot(E, F);
    const br = dot(E, R) * gx;
    const bu = dot(E, U) * gy;
    let k = lo;
    // (a squarer screen sees less to either side, and has the room to stand back)
    const hi = (q.hi ?? 1) * (this.W < this.H * 1.6 ? 1.2 : 1);
    // left and right: how far over it has to stand (at least, and at most) goes up and down in a straight line with how near
    // it is. [at least: base, slope, margin; at most: the same]. The ball's man first, out from under either thumb
    const S: number[][] = [[0, -br - 0.56 * bf, 0.56, 0, -br + 0.64 * bf, 0.64]];
    // out from behind the buttons as well, for the asking: [who, slope], as above
    const over: number[][] = [];
    const under: number[][] = [];
    const ask = (m: number | undefined, af: number, ar: number) => {
      if (m! > 0) over.push([ar - m! * af, -br - m! * bf]);
      else if (m! < 0) under.push([ar - m! * af, -br - m! * bf]);
    };
    ask(q.clr, 0, 0);
    const like: number[][] = [];
    let need = 0;
    for (const p of q.pts!) {
      const P: V3 = [p[0] - q.x, p[2], p[1] - q.y];
      const af = dot(P, F);
      const ar = dot(P, R) * gx;
      const au = dot(P, U) * gy;
      ask(p[3], af, ar);
      if (p[4]) continue;
      const edge = (a: number, b: number, m: number) => (a - m * af) / Math.max(1e-3, m * bf + b);
      const v = Math.max(edge(au, bu, 0.78), edge(-au, -bu, 0.88));
      // (the one it might be going to: all of him, and his name)
      const w = p[6] ? 0.84 : 0.92;
      const side = [ar - w * af, -br - w * bf, w, ar + w * af, -br + w * bf, w, p[5] ? 0 : 1];
      if (p[6]) {
        need = Math.max(need, v);
        like.push(side);
        continue;
      }
      k = Math.max(k, v);
      S.push(side);
    }
    const both = (a: number[], b: number[]) => (a[0] - b[3]) / (bf * (a[2] + b[5]));
    for (const a of like) need = Math.max(need, both(a, S[0]), both(S[0], a));
    // (and it'll stand a bit further back for a long one than for anything else)
    if (need > hi * 1.12) like.length = 0;
    S.push(...like);
    for (const a of S) for (const b of S) k = Math.max(k, both(a, b));
    k = Math.max(Math.min(hi, k), like.length ? need : 0);
    let least = -1e9;
    let most = 1e9;
    // (the same for the ball's man and yours alone)
    let least1 = -1e9;
    let most1 = 1e9;
    for (const a of S) {
      const l = a[0] + k * a[1];
      const m = a[3] + k * a[4];
      least = Math.max(least, l);
      most = Math.min(most, m);
      if (a[6]) continue;
      least1 = Math.max(least1, l);
      most1 = Math.min(most1, m);
    }
    // no more to the side than it has to be; and if they won't all go in, the ball's man will
    let to = 0;
    for (const a of over) to = Math.max(to, a[0] + k * a[1]);
    for (const a of under) to = Math.min(to, a[0] + k * a[1]);
    if (to && (q.hi ?? 1) > 1) {
      // JUST YOU: out from under the buttons before anybody else gets a place
      to = to > 0 ? Math.max(to, least) : Math.min(to, most);
      least = least1;
      most = most1;
    }
    to = least > most ? (least + most) / 2 : Math.max(least, Math.min(most, to));
    let lo1 = k * S[0][1];
    let hi1 = k * S[0][4];
    for (const a of like) {
      lo1 = Math.max(lo1, a[0] + k * a[1]);
      hi1 = Math.min(hi1, a[3] + k * a[4]);
    }
    return [k, Math.max(lo1, Math.min(hi1, to)) / gx];
  }

  /** The goal camera's heading round the scorer, t seconds into its swing. */
  private orbitAt(t: number) {
    return this.orbitA + this.orbitTo * (1 - Math.exp(-t * 1.7)) + Math.sign(this.orbitTo || 1) * t * 0.09;
  }

  /** How far to swing round the scorer (radians, either way) for the cleanest look at him: nobody in the road, room
   *  behind the lens, the net and his crew at his back. */
  private clearSwing(f: { x: number; y: number }, all = false): number {
    let me = -1;
    if (this.star >= 0) me = this.star;
    else for (const o of this.men) if (Math.hypot(o.x - f.x, o.y - f.y) < 0.6) me = o.id;
    const dir = me >= 0 ? (me < 6 ? 1 : -1) : f.x > 0 ? 1 : -1;
    const wantSd = f.y > 0 ? -1 : 1;
    // his mates are on their way round him: it's where they'll be that counts. And the other lot are off
    const mates = this.men.filter((o) => o.team === (me < 6 ? 0 : 1) && o.id !== me && o.st === PS.CELEB && !o.gk).sort((a, b) => a.y - b.y || a.id - b.id);
    const men = this.men.map((o) => {
      const i = me < 0 ? -1 : mates.indexOf(o);
      if (i >= 0) {
        const [x, y] = mobSpot(f, i, mates.length, dir);
        return { id: o.id, x, y, off: 0 };
      }
      return { id: o.id, x: o.x, y: o.y, off: me >= 0 && o.team !== (me < 6 ? 0 : 1) && !o.gk ? 1.4 : 0 };
    });
    let best = -1e9;
    let pick = wantSd * 1.5;
    const most = all ? 17 : 13;
    const keeper = this.hard && !!this.men[this.star]?.gk;
    // (the pile at the end: they'll all be round the back of him, seen from the middle of the floor)
    const back = this.pile >= 0 ? pileBack(f.x, f.y, this.pile) : null;
    for (let k = -most; k <= most; k++) {
      if (Math.abs(k) < 2 && !all) continue;
      const sw = k * 0.18;
      let v = 0;
      for (const drift of [0, 0.3 * Math.sign(sw)]) {
        const a = this.orbitA + sw + drift;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const D = (this.shot?.far ?? GOAL_DIST) - 5;
        const ex = Math.max(-HL - 2, Math.min(HL + 2, f.x - ca * D));
        const ey = Math.max(-HW - 2, Math.min(HW + 2, f.y - sa * D));
        const room = Math.hypot(ex - f.x, ey - f.y) || 1;
        const ux = (f.x - ex) / room;
        const uy = (f.y - ey) / room;
        let clear = 4.5;
        for (const o of men) {
          if (o.id === me || (back !== null && o.id < 6 === (this.pile === 0) && !this.men[o.id]?.gk)) continue;
          const al = (o.x - ex) * ux + (o.y - ey) * uy;
          if (al < -1 || al > room + 1) continue;
          // (it won't be moving again, so nobody half in the picture and right up against it either)
          if (all && al < room * 0.7 && Math.abs((o.x - ex) * -uy + (o.y - ey) * ux) < Math.max(0, al) * 0.72 + 2) v -= 2.5 * (1 - Math.max(0, al) / (room * 0.7)) + 0.5;
          // the lens sees a wedge: the nearer to it, the more a man gets in the way
          const off = Math.abs((o.x - ex) * -uy + (o.y - ey) * ux) + o.off;
          clear = Math.min(clear, off + (al / room) * 1.2);
        }
        // the cage counts as well
        const gx = GOAL_X * dir + 2 * dir;
        const gl = (gx - ex) * ux - ey * uy;
        if (gl > 0 && gl < room) clear = Math.min(clear, Math.max(0, Math.abs((gx - ex) * -uy - ey * ux) - 2.5));
        // (a goalie's seen from out on the floor, not through the back of his net)
        v += clear * 1.1 + Math.min(1, room / D) * 3 + (back !== null ? Math.cos(a - back) * 9 : ux * dir * (keeper ? -7 : 1.4));
      }
      v = v / 2 - (all ? 0 : Math.abs(Math.abs(sw) - 1.4) * 0.5) + (Math.sign(sw) === wantSd ? 0.3 : 0) + (Math.abs(sw - this.orbitTo) < 0.1 ? 1 : 0);
      if (v > best) {
        best = v;
        pick = sw;
      }
    }
    return pick;
  }

  /** How much of a light to show, `w` ft across at `at` and going to nothing at `to`: from in or near it it's only a
   *  coloured screen, so it's gone by the time it would take up most of the picture. */
  private offBeam(at: V3, to: V3, w: number): number {
    let big = 0;
    for (const k of [1, 0.55]) {
      const p = mix(to, at, k);
      const q = this.project(p[0], p[2], p[1], this.prj);
      if (q[2] <= 0) return 0;
      big = Math.max(big, (q[2] * w * k) / this.H);
    }
    return Math.max(0, Math.min(1, (0.8 - big) / 0.35));
  }

  /** Which way the lens will point across the floor (sim x, y; unit length) at that moment of a goal swing, or now. */
  viewDir(f?: { y: number }, t?: number): [number, number] {
    if (f && t !== undefined && this.wasGoal) {
      const a = this.orbitAt(t);
      return [Math.cos(a), Math.sin(a)];
    }
    const dx = this.look[0] - this.eye[0];
    const dy = this.look[2] - this.eye[2];
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }

  /** World point to canvas pixels. out = [x, y, pixels per foot]; scale is 0 when behind the camera. */
  project(x: number, y: number, z: number, out: number[]) {
    const m = this.vp;
    const cx = m[0] * x + m[4] * z + m[8] * y + m[12];
    const cy = m[1] * x + m[5] * z + m[9] * y + m[13];
    const cw = m[3] * x + m[7] * z + m[11] * y + m[15];
    if (cw < 1) {
      out[0] = -9999;
      out[1] = -9999;
      out[2] = 0;
      return out;
    }
    out[0] = (cx / cw / 2 + 0.5) * this.W;
    out[1] = (0.5 - cy / cw / 2) * this.H;
    out[2] = this.H / (2 * Math.tan(this.fov / 2)) / cw;
    return out;
  }

  // ------------------------------------------------------------ block party

  /** Tonight's ball, when it isn't a lacrosse ball: a bomb, or a beach ball. */
  private sillyBall(g: Geo, c: V3, v: RView, bs: number, near: boolean) {
    const H = v.s.cfg.house!;
    if (H.fuse) {
      const left = v.s.fuse ? Math.max(0, v.s.fuse.t / H.fuse) : 1;
      const r = Math.max(near ? 0.4 : 0.62, bs * 1.35);
      const at = bomb(g, [c[0], c[1] + r * 0.4, c[2]], r, v.t, left, near ? 2 : 1);
      if (Math.random() < 0.45 + (1 - left) * 0.5) this.fx.add({ x: at[0], y: at[2], z: at[1], vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.5) * 12, vz: 3 + Math.random() * 9, life: 0.18 + Math.random() * 0.22, size: 0.14, color: Math.random() < 0.5 ? '#ffe27a' : '#ff9a2a', kind: 1, grav: 30 });
      return;
    }
    const r = bs * (H.ball ?? 1);
    beachBall(g, [c[0], Math.max(r, c[1] + r * 0.35), c[2]], r, this.spin, !!v.s.gold, near ? 2 : 1);
  }

  /** The gear bag, when there's one being opened, and something floating in front of him to have a look at. */
  bag: BagShow | null = null;
  float: { x: number; y: number; z: number; r: number } | null = null;
  /** How much light there is on the man the picture's of (GL3.face). */
  lamp = 0;
  /** One man under one light, for the locker. */
  solo = false;
  private signT!: WebGLTexture;
  /** The board over the far end: the floor's name, or (with a page in front of it that has words of its own) stripes. */
  private sign(name = '') {
    const a = this.arena;
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 128;
    const q = cv.getContext('2d')!;
    q.fillStyle = '#0e0f12';
    q.fillRect(0, 0, 512, 128);
    q.fillStyle = a.kick;
    if (name) {
      q.font = `76px ${FONT}`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillText(name, 256, 68, 480);
    } else {
      q.globalAlpha = 0.34;
      for (let x = -64; x < 512; x += 64) {
        q.beginPath();
        for (const [px, py] of [[x, 112], [x + 32, 112], [x + 96, 16], [x + 64, 16]]) q.lineTo(px, py);
        q.fill();
      }
      q.globalAlpha = 1;
    }
    q.fillStyle = a.boardTrim;
    q.fillRect(0, 0, 512, 8);
    q.fillRect(0, 120, 512, 8);
    return cv;
  }
  /** This is behind a page: nothing to read out there, and nobody's on till he's himself. (In a game there has to be somebody to play
   *  with, so a stand-in's body does till the men are here. Up close he's a tailor's dummy.) */
  hush() {
    this.gl.retex(this.signT, this.sign());
    this.stage = true;
  }
  private stage = false;
  /** The men are still on their way. */
  private due = false;
  /** Two captains toe to toe. */
  duo = false;
  /** There's more to see behind him than him: keep it sharp. */
  open = false;
  /** What the lens is sharp on, when it isn't the man himself. */
  focus: V3 | null = null;
  /** The cups, when they're stood out to be looked at. */
  cups: CupShow | null = null;
  private gCup: Geo | null = null;
  /** What's held up at the end. It's drawn with the rest but doesn't block the light: the lamps are straight over his head, and the
   *  one face everybody's looking at would be in the shade of it. */
  private gPrize: Geo | null = null;
  private prizeB: Batch | null = null;
  private cupB: Batch | null = null;
  private cupDraw() {
    const b = this.cups;
    const cup = this.mdl?.m.prop_cup;
    const reel = this.mdl?.m.prop_spool;
    if (!b?.cups.length || !cup || !reel) {
      if (this.cupB) this.cupB.n = 0;
      return;
    }
    const n = b.cups.length;
    const g = (this.gCup ||= new Geo(n * (cup.nv + reel.nv) + 8, n * (cup.ni + reel.ni) + 24));
    g.reset();
    for (const c of b.cups) {
      const k = 1 + c.on * 0.09;
      const h = c.on * b.heat * b.heat;
      const cols = cupCols(c.lvl, c.holder).map((q): RGBA => [q[0] + (1.7 - q[0]) * h, q[1] + (1.7 - q[1]) * h, q[2] + (1.7 - q[2]) * h, 1]);
      this.prop(g, reel, c.x, c.y, c.lvl * 1.3 + 0.4, SPOOL_COLS, REEL_K);
      this.prop(g, cup, c.x, c.y, c.a, cols, CUP_K * k, -1, REEL_TOP, CUP_MAT);
    }
    if (this.cupB) this.gl.upload(this.cupB, g);
    else this.cupB = this.gl.batch(g, null, true);
  }

  /** Light coming round something from behind, turning. */
  private raysAt(M: Motes, mid: V3, c: V3, n: number, l: number, a: number, t: number) {
    const f = [this.look[0] - this.eye[0], this.look[1] - this.eye[1], this.look[2] - this.eye[2]] as V3;
    const fw = sc(f, 1 / (len(f) || 1));
    const rt = norm([-fw[2], 0, fw[0]]);
    const up: V3 = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
    const at = add(mid, sc(fw, 2.4));
    for (let i = 0; i < n; i++) {
      const q = (i / n) * Math.PI * 2 + t * 0.22;
      const w = 1 + 0.35 * Math.sin(t * 2.2 + i * 2.6);
      const d = add(sc(rt, Math.cos(q)), sc(up, Math.sin(q)));
      M.tail(add(at, sc(d, l * w)), at, 1.15, 0.12, 0, 1, sc(c, 1.5), sc(c, 2.4), 0, a);
    }
  }

  /** Cameras going off all round the stands. */
  private snapAt: { p: V3; t: number }[] = [];
  private flashes(M: Motes, dt: number) {
    const k = this.fx.snaps;
    if (k > 0 && Math.random() < k * dt * 26) {
      const row = Math.random() * 4;
      const end = Math.random() < 0.45;
      const side = Math.random() < 0.5 ? -1 : 1;
      // (the end behind the man the camera's on gets most of them)
      const x = end ? Math.sign(this.look[0] - this.eye[0] || 1) * (HL + 7 + row * 2.7) : (Math.random() - 0.5) * 2 * (HL - 16);
      const y = end ? (Math.random() - 0.5) * 2 * (HW - 10) : side * (HW + 6 + row * 2.7);
      this.snapAt.push({ p: G(x, y, 4.6 + row * 1.75), t: 0.13 + Math.random() * 0.1 });
    }
    for (const q of this.snapAt) {
      q.t -= dt;
      const e = Math.max(0, Math.min(1, q.t / 0.1));
      M.star(q.p, 7 + e * 6, [5, 5.4, 6.4], e);
    }
    this.snapAt = this.snapAt.filter((q) => q.t > 0);
  }

  private gBag: Geo | null = null;
  private bagB: Batch | null = null;
  /** Its points at the moment, somewhere between zipped and open. */
  private bagM: SkinMesh | null = null;
  private bagAt = -1;
  private bagDraw() {
    const b = this.bag;
    if (!b?.shut || !b.wide || b.gone >= 1) {
      if (this.bagB) this.bagB.n = 0;
      return;
    }
    const g = (this.gBag ||= new Geo(b.shut.nv + b.wide.nv + 8, b.shut.ni + b.wide.ni + 24));
    g.reset();
    if (b instanceof DropShow) return this.dropDraw(g, b);
    const m = (this.bagM ||= { ...b.shut, pos: new Float32Array(b.shut.pos), nrm: new Float32Array(b.shut.nrm), ao: new Float32Array(b.shut.ao) });
    if (Math.abs(b.open - this.bagAt) > 0.002) {
      const k = (this.bagAt = b.open);
      for (let i = 0; i < m.pos.length; i++) {
        m.pos[i] = b.shut.pos[i] + (b.wide.pos[i] - b.shut.pos[i]) * k;
        m.nrm[i] = b.shut.nrm[i] + (b.wide.nrm[i] - b.shut.nrm[i]) * k;
      }
      for (let i = 0; i < m.nv; i++) m.ao[i] = b.shut.ao[i] + (b.wide.ao[i] - b.shut.ao[i]) * k;
    }
    const L = BAG_LOOK[b.tier];
    const h = b.heat * b.heat;
    const hot = (c: string): RGBA => {
      const q = rgba(c);
      return [q[0] + (1.6 - q[0]) * h, q[1] + (1.6 - q[1]) * h, q[2] + (1.6 - q[2]) * h, 1];
    };
    const lit = rgba(L.glow);
    const mouth = 0.2 + b.open * 1.5;
    const cols: RGBA[] = [b.tier === 3 ? hot('#fff0b0') : hot('#c3c8d0'), hot(L.body), hot(L.web), hot('#f4f3ee'), hot(L.trim), hot(L.trim), [lit[0] * mouth + 0.25 * b.open, lit[1] * mouth + 0.25 * b.open, lit[2] * mouth + 0.25 * b.open, 1]];
    const yaw = this.yaw(0.32 + b.yaw);
    const cr = Math.cos(b.roll);
    const sr = Math.sin(b.roll);
    // rocked about the edge it's sat on, along its own length
    const Wd = (l: V3): V3 => yaw([l[0] * cr - l[1] * sr, l[0] * sr + l[1] * cr, l[2]]);
    const k = 1.28 * (1 - b.gone * b.gone);
    const w = 1 + b.sq * 0.55;
    this.rigid(g, m, [0, 0, 0], [w, 0, 0], [0, 1 - b.sq, 0], [0, 0, w], Wd, k, [b.x, b.z + Math.abs(sr) * 0.7, b.y], cols, 6);
    // canvas doesn't shine like paint does; a gold one's another matter
    if (b.tier < 3) for (let i = 0; i < g.nv; i++) if (g.v[i * FL + 12] === SHINY) g.v[i * FL + 12] = CLOTH;
    if (this.bagB) this.gl.upload(this.bagB, g);
    else this.bagB = this.gl.batch(g, null, true);
  }

  /** THE DROP's crate, and its lid wherever that's got to. */
  private dropDraw(g: Geo, b: DropShow) {
    const h = b.heat * b.heat;
    const lit = rgba(BAG_LOOK[b.tier].glow);
    const out = b.crack * (1.1 + b.open * 0.7 + 0.25 * Math.sin(b.t * 9));
    const hot = (c: string): RGBA => {
      const q = rgba(c);
      return [q[0] + (lit[0] * 1.5 - q[0]) * h, q[1] + (lit[1] * 1.5 - q[1]) * h, q[2] + (lit[2] * 1.5 - q[2]) * h, 1];
    };
    const cols: RGBA[] = [...['#a7afba', '#ff7a1a', '#17120d', '#d8c79c', '#82552a', '#c0894c'].map(hot), [0.03 + lit[0] * out, 0.02 + lit[1] * out, 0.015 + lit[2] * out, 1]];
    const yaw = this.yaw(0.32 + b.yaw);
    const [cr, sr] = [Math.cos(b.roll), Math.sin(b.roll)];
    const Wd = (l: V3): V3 => yaw([l[0] * cr - l[1] * sr, l[0] * sr + l[1] * cr, l[2]]);
    const k = BOX_K * (1 - b.gone * b.gone);
    const w = 1 + b.sq * 0.4;
    const O: V3 = [b.x, b.z + Math.abs(sr) * 0.8, b.y];
    this.rigid(g, b.shut!, [0, 0, 0], [w, 0, 0], [0, 1 - b.sq, 0], [0, 0, w], Wd, k, O, cols, 6, BOX_MAT);
    // (over backwards, then crooked, then whatever the box is doing)
    const { x, y, z, a, b: q } = b.lid;
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(q), Math.sin(q)];
    const R = (l: V3): V3 => {
      const u = l[0] * ca - l[1] * sa;
      const v = l[0] * sa + l[1] * ca;
      return Wd([u, v * cb - l[2] * sb, v * sb + l[2] * cb]);
    };
    const at = Wd([x, BOX_TOP * (1 - b.sq) + y, z]);
    this.rigid(g, b.wide!, [0, 0, 0], [w, 0, 0], [0, 1, 0], [0, 0, w], R, k, [O[0] + at[0] * k, O[1] + at[1] * k, O[2] + at[2] * k], cols, 6, BOX_MAT);
    if (this.bagB) this.gl.upload(this.bagB, g);
    else this.bagB = this.gl.batch(g, null, true);
  }

  /** LIGHTS OUT: one on the ball, a small one on you, and enough to find the nets by. */
  private blackout(v: RView, ex: Extra) {
    const b = v.ball;
    const me = ex.ctrl >= 0 ? v.P[ex.ctrl] : null;
    const live = v.s.phase === PH.GOAL && v.P[v.s.lastScorer];
    const a = live ? v.P[v.s.lastScorer] : b;
    this.li.dark = 0.955;
    this.li.spots = [[a.x, a.y, 25, 1.15], [me ? me.x : 0, me ? me.y : 0, 10, me ? 0.5 : 0], [GOAL_X, 0, 17, 0.42], [-GOAL_X, 0, 17, 0.42]];
  }

  /** What's been brought along for the party, and what the lights are doing. */
  private dressing(top: Geo, v: RView) {
    const t = v.t;
    const hype = this.fx.hype;
    const eye = this.eye;
    const li = this.li;
    // the coloured lamps behind everyone go round the wheel
    const c1 = hue(t * 0.045);
    const c2 = hue(t * 0.045 + 0.42);
    const k1 = 2.3 + hype;
    li.r1c = [0.15 + c1[0] * k1, 0.15 + c1[1] * k1, 0.15 + c1[2] * k1];
    li.r2c = [0.15 + c2[0] * k1, 0.15 + c2[1] * k1, 0.15 + c2[2] * k1];
    li.disco = (v.s.cfg?.house?.dark ? 0.32 : 1.35) + hype * 0.7;
    festoon(top, this.posts, t, hype, eye);
    const cols: [RGBA, RGBA][] = [[rgba(this.kits[0].c1), rgba(this.kits[0].c2)], [rgba(this.kits[1].c1), rgba(this.kits[1].c2)]];
    this.tubes.forEach((q, i) => {
      if (Math.hypot(q.x - eye[0], q.y - eye[2]) < 64 || top.full(900, 3600)) return;
      const h = hue(0.08 + i * 0.29);
      const [body, trim] = i % 4 === 3 ? cols[0] : i % 4 === 2 ? cols[1] : [[0.1 + h[0] * 0.9, 0.1 + h[1] * 0.9, 0.1 + h[2] * 0.9, 1] as RGBA, i % 2 ? rgba('#ffffff') : rgba('#ffe14a')];
      tubeMan(top, q.x, q.y, q.face, t, q.ph, body, trim, hype);
    });
    for (const q of this.bunch) if (Math.hypot(q.x - eye[0], q.y - eye[2]) > 24 && !top.full(800, 2600)) balloons(top, q.x, q.y, q.z, t, q.n, q.ph);
  }

  // ------------------------------------------------------------ players

  private mugs: Mug[] = [];
  /** Just put something new on him: how long the little bounce has left. And whether he's looking in the mirror. */
  popT = 0;
  mirror = false;
  /** Two of them squared up: how they stand comes from here instead. */
  brawl: Brawl | null = null;
  /** Black eyes, for the rest of the game: + his right, - his left. */
  marks = new Float32Array(12);
  /** A head shot for a menu: he stands easy. */
  private plain3 = false;
  /** A portrait's face, instead of whatever the game would have him doing. */
  private sat: Mug | null = null;

  /** Somebody's taking a picture: nobody blinks. */
  cheese = false;

  /** Shouting, gritting his teeth, watching the ball, blinking now and then. */
  private mug(p: RP, v: RView, dt: number, hy: number, celeb: boolean, has: boolean): Mug {
    if (this.sat) return this.sat;
    const m = (this.mugs[p.id] ??= { open: 0, blink: 0, gx: 0, gy: 0, mad: 0.3 });
    const s = v.s;
    const sp = Math.hypot(p.vx, p.vy);
    // (shown again, nobody knows it's going in till it has)
    const scored = s.phase === PH.GOAL && s.lastScorer >= 0 && (!v.replay || Math.abs(v.ball.x) > GOAL_X - 1);
    const lost = scored && v.P[s.lastScorer]?.team !== p.team;
    // (and the one with the cup over his head has as much to shout about as anybody)
    const won = this.hoist >= 0 && s.phase === PH.FINAL && p.team === 0;
    // (flat on his face with the ball in the net is as good as it gets)
    const glad = celeb || (won && this.up > 0.3) || (scored && !lost && p.st === PS.DOWN);
    const agog = p.gk && p.mk !== undefined && p.mk >= 0 && p.mk < 2.4;
    const going = p.st === PS.HIT || (p.st === PS.FREE && this.ram[p.id]?.[0] < 0.36);
    const loud =
      agog ? 0.95
      : glad ? 0.78 + 0.3 * Math.sin(v.t * 8 + p.id * 2)
      : p.st === PS.LEAP || going ? 1
      : p.st === PS.DOWN ? 0.7
      : p.st === PS.CHECK || p.st === PS.STAGGER ? 0.6
      : (p.sh ?? this.fx.shootT[p.id]) > 0 ? 0.8
      : lost ? 0.12
      : sp > 12 ? 0.22 + 0.16 * Math.sin(v.t * 5 + p.id)
      : 0.04;
    m.open += (loud - m.open) * Math.min(1, dt * 14);
    const b = (v.t * 0.3 + p.id * 0.377) % 1;
    m.blink = p.st === PS.DOWN && !glad && !(this.pose[p.id].chin > 0.2) ? 0.8 : b < 0.036 && !this.cheese ? Math.sin((b / 0.036) * Math.PI) : lost ? 0.25 : 0;
    const bx = v.ball.x - p.x;
    const by = v.ball.y - p.y;
    if ((has && this.mirror) || (s.phase === PH.QEND && v.mode === 3 && v.on === p.id)) {
      // looking himself in the eye, and pleased with it (or you, between quarters)
      const a = Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x) - p.face - hy;
      return Object.assign(m, { gx: Math.max(-0.36, Math.min(0.36, Math.sin(a) * 0.9)), gy: 0, open: this.popT > 0 ? 0.5 : has && this.mirror ? 0 : 0.14 + 0.1 * Math.sin(v.t * 3.6), mad: 0.15 });
    }
    const at =
      has ? Math.sin(v.t * 0.9 + p.id) * 0.2
      : // (nothing on the floor to watch any more: it's all up in the seats)
      won ? Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x) - p.face - hy + Math.sin(v.t * 0.8 + p.id * 2.1) * 0.16
      : Math.atan2(-Math.sin(p.face) * bx + Math.cos(p.face) * by, Math.cos(p.face) * bx + Math.sin(p.face) * by) - hy;
    const e = Math.min(1, dt * 16);
    m.gx += (Math.max(-0.36, Math.min(0.36, Math.sin(at) * 0.9)) - m.gx) * e;
    m.gy += (has || won ? 0 : Math.max(-0.2, Math.min(0.2, ((v.ball.z - 7) / Math.max(4, Math.hypot(bx, by))) * 0.8)) - m.gy) * e;
    const mad = agog ? -1 : glad || lost ? -0.6 : s.rage?.[p.team] || going || p.st === PS.CHECK ? 1 : this.teams[p.team].roster[p.id % 6].trait === 'enforcer' ? 0.8 : 0.4;
    m.mad += (mad - m.mad) * Math.min(1, dt * 8);
    return m;
  }

  /** Where the head of a player's stick is, for the held ball. */
  private pocket: V3[] = [];
  /** The same, for anybody who needs to know where one's about to come from. */
  headOf = (id: number): V3 | undefined => this.pocket[id];

  private figure(g: Geo, p: RP, v: RView, dt: number, alpha = 1) {
    const gl3 = this.gl;
    const cr3 = this.useMdl ? gl3.crew : null;
    const def = this.teams[p.team].roster[p.id % 6];
    const kit = this.kits[p.team];
    const h = def.hand < 0 ? -1 : 1;
    const s = v.s;
    const H = s.cfg?.house;
    // (some nights one crew's enormous, or the goalies have shrunk)
    const hs = (H?.size?.[p.team] ?? 1) * (p.gk ? H?.keeper ?? 1 : 1);
    // (whoever's in net while you're the one shooting at it: they're all of a size, so the bar and the bottles are where you'd think)
    const S = 1.2 * (p.id === ME && this.front?.face ? 1 : def.look.build) * (p.gk ? 1.08 : 1) * hs;
    this.headK = H?.head ?? 1;
    const has = (v.ball.owner === p.id && v.ball.mode === BM.HELD) || !!this.front?.armed[p.id];
    const tend = p.id === ME ? this.front : null;
    // a goalie with a shot on its way to him, or just there
    const stop = p.gk && !tend && this.saving?.id === p.id && p.st !== PS.DOWN && p.st !== PS.CELEB && Math.hypot(p.vx, p.vy) < 7 ? this.saving : null;
    const sp = Math.hypot(p.vx, p.vy);
    // laid out across a shooting lane: on his side on the floor, sliding, stick stretched past his head
    const lay = p.st === PS.HIT && p.lay;
    const leap = p.st === PS.LEAP;
    let moving = sp > 2.5 && p.st !== PS.DOWN && !lay && !leap;
    // the stride: longer and with less time on the ground the faster he goes; how quickly he turns his feet over
    // comes from his ground speed, so a planted foot stays planted
    const pace = Math.max(0, Math.min(1, (sp - 3) / 19));
    // which way he's going against the way he faces: feet step along that line (back-pedals and shuffles too)
    const along = moving ? (Math.cos(p.face) * p.vx + Math.sin(p.face) * p.vy) / sp : 1;
    const across = moving ? (-Math.sin(p.face) * p.vx + Math.cos(p.face) * p.vy) / sp : 0;
    const gA = (0.5 + 0.92 * pace) * (1 - 0.42 * Math.abs(across) - 0.2 * Math.max(0, -along));
    const gT = 0.6 - 0.24 * pace;
    let ph = this.gph[p.id] || 0;
    if (moving) {
      ph = (ph + ((gT * sp) / (2 * gA * S)) * Math.max(0, Math.min(0.1, dt)) * (v.replay ? v.k ?? 0.6 : 1)) % 1;
      this.gph[p.id] = ph;
    }
    // at a cup lift the rest of the crew celebrate round the man with the trophy
    const celeb = p.st === PS.CELEB || (this.hoist >= 0 && this.hoist !== p.id && this.up > 0.55 && s.phase === PH.FINAL && p.team === 0 && !p.gk);
    const cel = celeb && p.id === s.lastScorer && p.team === 0 ? this.celly : 'mix';
    if (celeb && (!(this.celAt[p.id] >= 0) || this.celAt[p.id] > v.t)) this.celAt[p.id] = v.t;
    if (!celeb && this.celAt[p.id] >= 0) this.celAt[p.id] = -1;
    const ce = celeb ? v.t - this.celAt[p.id] : 0;
    const down = p.st === PS.DOWN;
    const grit = s.gritT[p.team] > 0;
    // (white for the moment it lands and no longer: you want to see his face)
    const flash = Math.min(1, (Math.max(0, p.ht ?? (this.fx.hitT[p.id] || 0)) / 0.3) ** 4);
    if (p.st === PS.BOX && cr3) {
      // serving time: sat on the box stool, stewing, watching the play
      const bx = v.ball.x - p.x;
      const by = v.ball.y - p.y;
      const look = Math.max(-0.9, Math.min(0.9, Math.atan2(-bx * Math.sin(p.face) + by * Math.cos(p.face), bx * Math.cos(p.face) + by * Math.sin(p.face)) * 0.6));
      this.bones(cr3, p.id, p.gk, this.sit(0.6 + 0.2 * Math.sin(v.t * 0.7 + p.id), h, look), this.yaw(p.face), S, [p.x, 0, p.y], this.heft(def, p.gk), headSize(def.look, p.gk && p.mk === undefined));
      this.dress(cr3, p.id, p.team, def, { tile: p.id, mug: this.mug(p, v, dt, look, false, false), bare: p.mk !== undefined });
      this.wear(cr3, p.id, p.gk, this.project(p.x, p.y, 3, this.prj)[2] > this.H / 60 ? 1 : 0, def.look, true, false, true, false, p.gk ? this.maskOf(p.team) : undefined, p.mk !== undefined);
      return;
    }

    const sq = this.brawl?.man(p.id);
    if (sq) {
      this.square(g, p, sq, S, v);
      return;
    }

    // ---- pose targets (local feet: x forward, y up, z to the player's right)
    const vb = v.ball;
    const holds = v.replay ? (vb.owner >= 0 && v.P[vb.owner] ? v.P[vb.owner].team : vb.fromTeam ?? -1) : s.poss;
    const defend = holds >= 0 && holds !== p.team && !p.gk;
    // out over his feet the faster he goes, hips back when he's going the other way
    const runL = moving ? Math.min(0.8, 0.08 + sp * 0.029) * (0.3 + 0.7 * Math.max(0, along)) : 0;
    let crouch = p.gk ? 0.4 : defend ? 0.22 : moving ? 0.16 + 0.06 * pace : 0;
    let lean = p.gk ? (moving ? Math.min(0.4, sp * 0.02) : 0.05) : moving ? runL : 0.05;
    let sway = 0;
    let kick = 0;
    let quick = false;
    // a pose out of stance.ts, and how much of the lean of his run goes on top of it
    let Z: Stance | null = null;
    let zl = 1;
    let tilt = 0;
    let tw = 0;
    let kn = 0;
    let k1 = 0;
    let sat = 0;
    let step = 0; // how far apart front to back his feet are set, standing
    let B: V3 = [0.5, 3.55, -0.45 * h];
    // where the lower hand goes when it isn't on the stick
    let free: V3 | null = null;
    let d: V3 = [0.25, 0.8, 0.65 * h];
    const shoot = p.sh ?? this.fx.shootT[p.id];
    const btb = p.bb ?? this.fx.btb[p.id];
    const lifted = p.lf ?? this.fx.liftT[p.id];
    const pass = p.pa ?? this.fx.passT[p.id];
    const cycle = Math.cos(ph * Math.PI * 2);
    // where somebody or something is, seen from him: how far ahead, how far to his right
    const from = (x: number, y: number): [number, number] => {
      const dx = x - p.x;
      const dy = y - p.y;
      return [Math.cos(p.face) * dx + Math.sin(p.face) * dy, -Math.sin(p.face) * dx + Math.cos(p.face) * dy];
    };
    // a loose one: how near he is to having to be down for it
    let dig = 0;
    if (vb.mode === BM.LOOSE) {
      const [x, y] = [vb.x - p.x, vb.y - p.y];
      const [bx, by] = v.replay ? [0, 0] : [s.ball.vx, s.ball.vy];
      const away = Math.hypot(x, y) || 1;
      dig = digAt(away, ((p.vx - bx) * x + (p.vy - by) * y) / away);
    }
    // somebody he's just run into. The frame it lands he's into him, whatever he was doing with his hands the frame before
    let snap = false;
    if (v.replay) {
      if (p.rm) snap = p.rm[0] < 0.02;
      this.ram[p.id] = p.rm ?? [RAM_T, 0, 0];
    } else if (this.fx.ram[p.id]) {
      this.ram[p.id] = [0, this.fx.ram[p.id], p.face];
      this.fx.ram[p.id] = 0;
      snap = true;
    } else if (this.ram[p.id]?.[0] < RAM_T) this.ram[p.id][0] += dt * (v.k ?? 1);
    const ram = this.ram[p.id];
    const ramming = !!ram && ram[0] < RAM_T && p.st === PS.FREE && !p.gk && !celeb && !(has && ram[0] > 0.2);
    const firing = shoot > 0 || (p.charge > 0 && has);
    if (firing && !this.wound[p.id]) this.rip[p.id] = p.sk ?? ripFor(p.id, this.rips[p.id]++, sp);
    this.wound[p.id] = firing;
    const rip = p.sk ?? this.rip[p.id];
    let hop = 0;
    let saveSide = 0;
    let wideSave = 0;
    let lunge = 0;
    // how high his hips are when he's in the air, and whether his legs are out behind him
    let hipH = -1;
    let slip = 0;
    let trail = 0;
    let chin = 0;
    const Q = this.pose[p.id];
    const foC = s.phase === PH.FACEOFF && !p.gk && Math.hypot(p.x, p.y) < 5;
    // the cup over his head, both hands on the handles, pumping it to the crowd
    const prize = this.strap ? peekBelt()?.prop_beltup : this.mdl?.m.prop_cup;
    const lift = this.hoist === p.id && s.phase === PH.FINAL && !down && !!prize;
    const grip = lift && this.strap ? BELT_GRIP : 1.35;
    if (tend) {
      // BARRAGE: after wherever the thumb's put his stick (the stick itself is seen to further down)
      const cl = (q: number) => Math.max(0, Math.min(1, q));
      const sd = (tend.y - p.y) / S;
      const lo = cl((2.1 - tend.z) / 1.3);
      const hi = cl((tend.z - 3) / 1.4);
      const w = cl(Math.abs(sd) / 1.7);
      saveSide = Math.sign(sd || 1) * Math.max(0.001, w * 0.85);
      kn = 0.82 * lo;
      crouch = 0.46 - 0.3 * hi;
      lean = 0.4 + 0.16 * lo - 0.22 * hi;
      if (tend.face) {
        // (right down in it when it's him you're looking at: you want to see his mask, and what's stood on the bar behind him)
        crouch = 1.2 - 0.62 * hi - 0.3 * lo;
        lean = 0.62 + 0.06 * lo - 0.4 * hi;
      }
      tw = -0.32 * Math.max(-1, Math.min(1, sd / 1.4));
      moving = false;
      quick = true;
    } else if (lift) {
      // held to his chest till it goes up, a dip of the knees first, then pumping it
      const u = this.up;
      const pump = Math.abs(Math.sin(v.t * 3.2)) * Math.max(0, u * 4 - 3);
      const e = u * u * (3 - 2 * u);
      B = [1.05 - 0.6 * e + Math.sin(e * Math.PI) * 0.45, 4.05 + 3.52 * e + pump * 0.26, (-grip / 2) * h];
      d = [0, 0, h];
      crouch = 0.05 + (u >= 1 ? (1 - pump) * 0.1 : Math.sin(Math.min(1, u * 2.4) * Math.PI) * 0.3);
      lean = 0.06 - 0.16 * e;
      tilt = 0;
    } else if (down) {
      // the fall: gravity takes him (slow start, fast finish), a bounce off the floor, then he lies there
      if (v.replay && p.fl) {
        this.downAt[p.id] = v.t - p.fl[0];
        this.flyT[p.id] = p.fl[1];
        this.flips[p.id] = p.fl[2];
        this.downDir[p.id] = p.fl[3];
        this.turned[p.id] = p.fl[4] ?? 0;
      }
      if (!(this.downAt[p.id] >= 0) || this.downAt[p.id] > v.t) {
        this.downAt[p.id] = v.t;
        // shoved the way he faces (hit from behind) he goes face first, otherwise onto his back
        this.downDir[p.id] = Q.piv > 0.5 || Math.cos(p.face) * p.vx + Math.sin(p.face) * p.vy > 2 ? -1 : 1;
        const f = this.fx.fly[p.id];
        this.flyT[p.id] = f ? 0 : -1;
        this.flips[p.id] = f && f < 1 ? -1 : Math.max(0, f - 1);
        this.fx.fly[p.id] = 0;
        this.sent[p.id] = f && sp > 6 ? Math.atan2(p.vy, p.vx) : NaN;
        this.turned[p.id] = 0;
        if (f) snap = true;
      }
      if (!v.replay && !Number.isNaN(this.sent[p.id])) {
        // hit from the side he's spun round by it: he goes down the way he was sent, whichever way he was looking
        const a = room(p.x, p.y, this.sent[p.id]) - p.face + (this.downDir[p.id] > 0 ? Math.PI : 0) - this.turned[p.id];
        this.turned[p.id] += Math.atan2(Math.sin(a), Math.cos(a));
      }
      // came down off a dive: he's on his front already, sliding
      if (!Q.flat) Q.belly = Q.piv > 0.5;
      const belly = Q.belly && !(this.flyT[p.id] >= 0);
      const e = v.t - this.downAt[p.id] + (belly ? 0.3 : 0);
      const f = Math.min(1, (e / 0.3) ** 2);
      const bump = e > 0.3 ? 0.16 * Math.exp(-(e - 0.3) * 7) * Math.abs(Math.sin((e - 0.3) * 16)) : 0;
      if (e > 0.3 && e - dt <= 0.3) this.fx.thud(p.x, p.y, 8, this.arena.dust);
      tilt = this.downDir[p.id] * (Math.PI / 2 - 0.06) * f - this.downDir[p.id] * bump;
      // (his feet go from under him: it's the middle of him that stays where it was)
      slip = f;
      // arms thrown out on the way down, stick across the chest once he's flat
      B = f < 1 ? [0.2, 5.2, 0.8 * h] : [0.6, 3.6, 0.2 * h];
      d = f < 1 ? [0.3, 1, 0.5 * h] : [0.2, 0.2, 1 * h];
      crouch = f < 1 ? 0.15 : 0.05;
      lean = 0;
      if (belly) {
        B = [0.95, 5.3, 0.1 * h];
        d = [0.15, 1, 0.12 * h];
        trail = 1;
        // (did it go in?)
        chin = 0.85;
        if (e - dt <= 0.3) this.fx.thud(p.x, p.y, 12, this.arena.dust);
        if (sp > 4 && Math.random() < dt * 30) this.fx.dust(p.x - Math.sign(p.vx) * 2.4, p.y - Math.sign(p.vy), 1, this.arena.dust);
      }
      const low = this.flips[p.id] < 0;
      const F = low ? 0.42 : 0.66;
      let round = 1;
      if (this.flyT[p.id] >= 0 && this.flyT[p.id] < F) {
        // taken clean off his feet: up, over (all the way round if it was that kind of hit) and down flat; or just off them, if it wasn't
        const u0 = this.flyT[p.id] / F;
        if (!snap) this.flyT[p.id] += dt * (v.k ?? 1);
        const u = Math.min(1, this.flyT[p.id] / F);
        const s3 = u * u * (3 - 2 * u);
        const on = this.downDir[p.id];
        const turn = on * Math.PI * 2 * Math.max(0, this.flips[p.id]);
        // (it's a blow: his chest's on its way before his feet know about it)
        tilt = on * (Math.PI / 2 - 0.06) * Math.min(1, low ? 0.16 + u : 0.1 + s3 * 1.5) + turn * s3;
        if (u >= 1) tilt -= turn;
        hipH = (4.1 * (1 - s3) + 0.75 * s3) * hs + (low ? 1.1 : this.flips[p.id] ? 4.2 : 2.9) * 4 * u * (1 - u);
        round = Math.min(1, u * 2.6);
        // folded round it to start with, then thrown open: one hand's still got the stick, the other's grabbing at air
        const fl = Math.sin(v.t * 17) * 0.4;
        const open = Math.min(1, u * (low ? 2.6 : 3.4));
        B = mix([1.25, 4.5, 0.55 * h], [0.45, 4.4 + fl * 0.5, 0.95 * h], open);
        d = mix([0.75, 0.7, 0.3 * h], [0.25, 0.95, 0.75 * h + fl * 0.5], open);
        free = mix([1.5, 4.4, -1.1 * h], [0.45, 5.3 - fl, -2.0 * h], open);
        lean = on * (-0.5 + 0.5 * open);
        trail = -on * (0.45 + (low ? 0.5 : 0.4) * open) * (1 - 0.5 * Math.max(0, u - 0.7) / 0.3);
        // the thump comes when he lands, not when he's hit
        if (u0 < 0.97 && u >= 0.97) {
          this.fx.thud(p.x, p.y, low ? 9 : 14, this.arena.dust);
          this.fx.kick(low ? 0.22 : 0.45);
        }
        if (this.flyT[p.id] >= F) this.downAt[p.id] = v.t - 0.301;
      }
      Q.way = (this.turned[p.id] || 0) * round;
      const up = p.gk || hipH >= 0 ? 0 : 1 - p.stT / (belly ? 0.22 : 0.32);
      if (up > 0) {
        // the last of it he's on his way back up: sat up off his back, or pushed up off his front and onto a knee
        const r = up * up * (3 - 2 * up);
        this.rose[p.id] = true;
        if (this.downDir[p.id] > 0) {
          tilt *= 1 - r;
          hipH = 0.85 * (1 - r) + 0.84 * hs * r;
          Q.sit = sat = r;
          lean = 0.5 * r;
          B = mix(B, [0.7, 3.9, 0.6 * h], r);
          d = mix(d, [0.3, 0.6, 0.8 * h], r);
          free = [-1.05, 2.6, -1.3 * h];
        } else {
          tilt *= 1 - 0.72 * r;
          hipH = 0.85 * (1 - r) + 2.12 * hs * r;
          Q.k1 = k1 = r;
          lean = 0.25 * r;
          trail *= 1 - r;
          chin *= 1 - r;
          free = [1.2 + 0.25 * r, 4.9 - 0.9 * r, -0.9 * h];
        }
      }
    } else if (leap) {
      // laid out flat over the crease: the stick cocked back over his head till he lets it go, then whipped through
      const u = leapU(p);
      const s3 = Math.min(1, u * 1.9);
      const land = u * u * (3 - 2 * u);
      tilt = -(0.3 + 1.2 * s3 * s3 * (3 - 2 * s3));
      hipH = (4.1 * (1 - land) + 0.75 * land) * hs + leapZ(p);
      lean = -0.12;
      trail = 1;
      chin = Math.max(0, Math.min(1, (-tilt - 0.35) / 0.9));
      // (the low hand stays out in front of his chin: behind his head, the arm would have to go through it)
      if (has) {
        B = [0.72, 5.3, 0.12 * h];
        d = [-0.5, 0.72, 0.78 * h];
        tw = -0.5 * h;
      } else if (shoot > 0) {
        const k = Math.max(0, Math.min(1, (RIP_T - shoot) / 0.2));
        B = mix([0.72, 5.3, 0.12 * h], [1.15, 5.1, -0.1 * h], k);
        d = mix([-0.5, 0.72, 0.78 * h], [0.85, 0.55, -0.35 * h], k);
        tw = -0.5 * h * (1 - 2 * k);
      } else {
        // nothing in it: reaching for the one on its way, or for the floor
        B = [0.85, 5.5, 0.1 * h];
        d = [0.3, 1, 0.12 * h];
      }
    } else if (foC) {
      // face-off: down in a crouch, stick laid flat on the floor by the ball
      B = [0.9, 2.6, 0.1 * h];
      d = [0.85, -0.53, -0.05 * h];
      crouch = 0.8;
      lean = 0.62;
    } else if (celeb && cel !== 'mix') {
      if (cel === 'heli') {
        // stick spun flat over the head like rotor blades
        const a = ce * 13;
        d = [Math.cos(a) * 0.99, 0.12, Math.sin(a) * 0.99];
        // it turns about the one hand holding it, up over his helmet; the other's out for balance
        B = [0.15 - d[0] * 1.35, 7.0 - d[1] * 1.35, 0.35 * h - d[2] * 1.35];
        free = [0.35, 5.5, -2.1 * h];
      } else if (cel === 'spin') {
        B = [0.25, 5.75, 0.75 * h];
        d = [0, 0.95, 0.3 * h];
        free = [0.35, 7.1, -1.55 * h];
      } else if (cel === 'slide') {
        // down on both knees, leaning back, stick held flat overhead
        B = [0.15, 6.45, -0.68 * h];
        d = [0, 0.05, 1 * h];
        crouch = 0;
        kn = 1;
        moving = false;
        lean = -0.42 + 0.1 * Math.sin(ce * 9);
        if (sp > 3 && Math.random() < dt * 40) this.fx.dust(p.x, p.y, 1, this.arena.dust);
      } else if (cel === 'shush') {
        // a glove up to the cage, stick hanging from the other hand
        B = [0.75, 5.1, 0.15 * h];
        d = [0.2, -1, 0.35 * h];
        lean = 0.12;
        tw = -0.25 * h;
      } else if (cel === 'bow') {
        // draw the stick back like an arrow on a string, hold it, let it fly
        const pull = Math.min(1, ce / 0.7);
        const loose = ce > 1.1;
        B = loose ? [1.0, 5.0, -0.2 * h] : [0.7 - pull * 0.9, 5.0, -0.45 * h];
        d = [1, 0.12, 0.05 * h];
        tw = loose ? 0.2 * h : -0.5 * h * pull;
      } else {
        // the stick across the body like a guitar, strumming, rocking back
        const st = Math.sin(ce * 17);
        B = [0.6, 3.7 + st * 0.07, 0.15 * h];
        d = [0.45, 0.55, -0.7 * h];
        lean = -0.2 + Math.abs(Math.sin(ce * 4)) * 0.25;
        crouch = 0.18;
        tw = 0.25 * h + st * 0.05;
      }
    } else if (celeb) {
      // nobody drops to a knee on the run, or in the picture at the end
      const st3 = this.styles?.[p.id] ?? (p.id + s.score[0] + s.score[1]) % 3;
      const style = s.phase === PH.FINAL && p.id === s.lastScorer ? 0 : (moving || s.phase === PH.FINAL) && st3 === 2 ? 1 : st3;
      if (style === 0) {
        // both arms up: the stick in one, a fist going in the other
        B = [0.25, 5.75, 0.75 * h];
        d = [0, 0.95, 0.3 * h];
        free = [0.4, 6.75 + Math.sin(v.t * 11 + p.id) * 0.5, -1.5 * h];
      } else if (style === 1) {
        // stick held up over his head in both hands, pumping
        B = [0.2, 6.85 + Math.sin(v.t * 10 + p.id) * 0.3, -0.68 * h];
        d = [0, 0.05, 1 * h];
      } else {
        // drop to a knee and fire the stick at the crowd
        const kick = Math.max(0, Math.sin(v.t * 9 + p.id));
        B = [0.9 - kick * 0.3, 4.0 + kick * 0.1, 0.1 * h];
        d = [1, 0.65 + kick * 0.2, 0.1 * h];
        crouch = 0;
        k1 = 1;
        tw = 0.3 * h;
      }
    } else if (shoot > 0 && btb) {
      // behind the back: hands whip round behind the hip, the head of the stick snaps back past the far shoulder
      const k = Math.max(0, Math.min(1, (RIP_T - shoot) / 0.28));
      d = mix([0.55, 0.75, 0.45 * h], [-1, 0.05, -0.45 * h], k);
      B = mix([0.3, 4.6, 0.6 * h], [-0.55, 4.3, 0.25 * h], k);
      tw = -0.6 * h * (1 - 2 * k);
      lean = 0.15;
    } else if (shoot > 0) {
      const t = RIP_T - shoot;
      Z = letFly(rip, t);
      hop = hopAt(rip, t);
      zl = 0.35;
      quick = true;
    } else if (lifted > 0 && p.st !== PS.DOWN && p.st !== PS.HIT) {
      // up under his stick
      Z = uplift((LIFT_T - lifted) / LIFT_T);
      zl = 0;
      quick = true;
    } else if (lifted < 0 && p.st !== PS.DOWN && !has) {
      Z = robbed((ROB_T + lifted) / ROB_T, v.t + p.id);
      zl = 0;
      quick = true;
    } else if (p.charge > 0 && has) {
      Z = windUp(rip, p.charge, cradle(0, pace));
      zl = 0.6;
    } else if (p.st === PS.CHECK) {
      const w = (this.swats[p.id] ??= { n: p.id, on: false });
      if (!w.on) w.n++;
      w.on = true;
      Z = swat(w.n % 2 === 0, Math.max(0, (0.3 - p.stT) / 0.3));
      zl = 0.4;
      quick = true;
    } else if (lay) {
      if (!(this.layAt[p.id] >= 0) || this.layAt[p.id] > v.t) this.layAt[p.id] = v.t;
      const e = v.t - this.layAt[p.id];
      if (e > 0.16 && e - dt <= 0.16) this.fx.dust(p.x, p.y, 6, this.arena.dust);
      B = [0.35, 5.0, 0.15];
      d = [0.15, 1, 0.1];
      crouch = 0.1;
      lean = 0;
      chin = 0.55;
    } else if (p.st === PS.HIT) {
      Z = drive(Math.max(0, (0.34 - p.stT) / 0.34));
      zl = 0.3;
      quick = true;
    } else if (ramming) {
      Z = through(ram[0], ram[1]);
      zl = 0.3;
      quick = true;
      // all of him behind it, his feet where they were; a big one lifts him off them
      const on = Math.min(1, ram[1]);
      tilt = -0.3 * on * (ram[0] < 0.09 ? 0.4 + ram[0] / 0.15 : Math.max(0, 1 - (ram[0] - 0.09) / 0.2));
      if (ram[1] > 1) hop = 0.7 * Math.sin(Math.PI * Math.min(1, ram[0] / 0.26));
      if (ram[0] < 0.24 && sp < 14) moving = false;
      // (he sees it through, even if he's off somewhere else already)
      const a = ram[2] - p.face;
      Q.way = Math.atan2(Math.sin(a), Math.cos(a)) * Math.max(0, Math.min(1, (0.3 - ram[0]) / 0.16));
    } else if (p.st === PS.STAGGER && !p.gk && (p.stT > 0.62 || this.broke[p.id] || this.rose[p.id])) {
      // his feet go one way and he goes the other: sat on the floor, stick in the air, watching him leave
      const up = p.stT < 0.2 || this.rose[p.id];
      if (!up) this.broke[p.id] = true;
      const w = Math.sin(v.t * 14 + p.id) * 0.25;
      sat = up ? 0 : 1;
      moving = false;
      B = up ? [0.8, 3.2, 0.3 * h] : [0.6, 4.7 + w, 1.0 * h];
      d = up ? [0.3, 0.8, 0.5 * h] : [0.3, 0.9, (0.45 + w) * h];
      free = up ? null : [-1.05, 2.6, -1.3 * h];
      lean = up ? 0.5 : -0.62;
      crouch = up ? 0.4 : 0;
      if (up) k1 = 0.7;
      quick = true;
    } else if (p.st === PS.STAGGER && !p.gk) {
      const [f, r] = from(p.x + p.vx, p.y + p.vy);
      const m = 1 / Math.max(9, sp);
      Z = reel(f * m, r * m * h, Math.min(1, p.stT / 0.3), v.t + p.id);
      zl = 0;
    } else if (stop) {
      // across after it, and the head of his stick goes to where it's coming past him (the stick itself is seen to further down)
      const cl = (q: number) => Math.max(0, Math.min(1, q));
      const go = stop.go / S;
      const lo = cl((2.1 - stop.at[1]) / 1.3);
      const hi = cl((stop.at[1] - 3) / 1.4);
      const w = cl(Math.abs(go) / 1.6);
      saveSide = Math.sign(go || 1) * Math.max(0.001, w * 0.85);
      // (one well out past his pads: all the way over after it)
      wideSave = cl((Math.abs(go) - 2) / 2) * (1 - 0.5 * lo);
      lunge = 0.8;
      kn = 0.82 * lo;
      crouch = 0.46 - 0.3 * hi;
      lean = 0.4 + 0.16 * lo - 0.22 * hi;
      tw = -0.32 * Math.max(-1, Math.min(1, go / 1.4));
      moving = false;
      quick = true;
      const at = stop.at.slice() as V3;
      if (stop.out === OUT.GOAL || stop.out === OUT.WIDE || stop.out === OUT.POST) {
        // he doesn't get to this one: short of it, and under it or over it
        const m = stop.out === OUT.GOAL ? 1 : 0.6;
        const q = -(at[0] - p.x) * Math.sin(p.face) + (at[2] - p.y) * Math.cos(p.face);
        const e = Math.sign(q) * Math.min(Math.abs(q), 1.3 * m);
        at[0] += e * Math.sin(p.face);
        at[2] -= e * Math.cos(p.face);
        at[1] += (at[1] > 2.4 ? -0.95 : 1.05) * m;
      }
      this.putAt[p.id] = at;
    } else if (has && !p.gk) {
      // rocking it as he goes, in time with his feet; tucked in tight through a dodge
      const c = moving ? cycle : Math.sin(v.t * 6.5 + p.id);
      Z = p.st === PS.DODGE ? { ...cradle(0, pace), B: [0.42, 3.55, 0.05], d: [-0.12, 1, 0.16], crouch: 0.36, lean: 0.3 } : cradle(c, pace);
      const G0 = (this.hide[p.id] ??= { side: -1, k: 0 });
      let near = 9;
      let nx = 0;
      let nz = 0;
      for (const q of v.P) {
        if (q.team === p.team || q.gk || q.st === PS.DOWN || q.st === PS.BOX) continue;
        const [x, z] = from(q.x, q.y);
        const far = Math.hypot(x, z) + (x < -2 ? 1.2 : 0);
        if (far < near) [near, nx, nz] = [far, x, z];
      }
      const to = p.st === PS.FREE ? Math.max(0, Math.min(1, (6.6 - near) / 2.2)) : 0;
      G0.k += (to - G0.k) * Math.min(1, dt * 8);
      // (he doesn't change his mind about which side for every step the man takes)
      if (Math.abs(nz) > 0.9 || G0.k < 0.1) G0.side = nz * h > 0 ? 1 : -1;
      if (G0.k > 0.01) Z = shield(Math.atan2(nz * h, nx), G0.side, c, G0.k, Z);
      const sold = p.fk ?? this.fx.fakeT[p.id];
      const got = p.cg ?? this.fx.catchT[p.id];
      const dug = p.sp ?? this.fx.scoopT[p.id];
      if (sold > 0) {
        Z = pumpFake(rip, FAKE_T - sold, Z);
        quick = true;
      } else if (dug > 0) Z = dugOut(SCOOP_T - dug, Z);
      else if (got > 0) Z = soft(CATCH_T - got, Z);
    } else if (has) {
      const cr = Math.sin(v.t * 11 + p.id) * 0.3;
      B = [0.55, 3.65, -0.1 * h];
      d = [0.15 + cr * 0.2, 1, 0.45 * h + cr * 0.25];
    } else if (pass > 0 && !p.gk) {
      Z = dish(PASS_T - pass, Math.atan2(Math.sin((p.pw ?? this.fx.passA[p.id]) - p.face), Math.cos((p.pw ?? this.fx.passA[p.id]) - p.face)) * h);
      zl = 0.6;
      quick = true;
    } else if (p.gk && p.st === PS.SAVE && s.du && s.du.rd && !v.replay) {
      // he's gone: down and across, before it's even left the stick
      saveSide = Math.sign(s.du.rd) * (Math.cos(p.face) > 0 ? 1 : -1) * Math.min(1, Math.abs(s.du.rd) * 1.2);
      B = [0.85, 3.3, saveSide * 1.1];
      d = norm([0.6, 0.35, saveSide * 0.9 || 0.2]);
      kn = 0.75;
      crouch = 0.3;
      moving = false;
      wideSave = 0.45;
    } else if (p.gk) {
      const c = vb.owner >= 0 && v.P[vb.owner] ? v.P[vb.owner] : null;
      const far = Math.hypot((c ?? vb).x - p.x, (c ?? vb).y - p.y);
      Z = keeper(far, c && c.team !== p.team && c.charge > 0 ? Math.min(1, c.charge * 1.6) : 0, v.t, p.id);
      zl = 0.4;
    } else if (p.set) {
      // setting a pick: feet wide, stick across his chest, braced for it
      B = [0.42, 4.3, -0.55 * h];
      d = [0.1, 0.3, 1 * h];
      crouch = 0.34;
      lean = 0.1;
      step = 0.35;
    } else if (p.st === PS.FREE && vb.mode === BM.PASS && vb.tgt === p.id) {
      // it's on its way to him
      const [x, z] = from(vb.x, vb.y);
      Z = reachFor(Math.atan2(z, x) * h, Math.hypot(x, z), vb.z);
      zl = 0.7;
    } else if (p.st === PS.FREE && vb.mode === BM.LOOSE && vb.z < 3 && dig > 0) {
      const [x, z] = from(vb.x, vb.y);
      const base = moving ? st0(B, d, h, crouch) : ready(v.t, p.id);
      // (behind him, or somebody else's: he only gets down for one he's going to reach)
      Z = x > -0.5 ? digFor(x, z * h, dig, base) : base;
      zl = 0.5;
      quick = dig > 0.3;
    } else if (defend) {
      const c = vb.owner >= 0 && v.P[vb.owner] ? v.P[vb.owner] : vb;
      Z = guard(Math.hypot(c.x - p.x, c.y - p.y), v.t, p.id);
      zl = 0.55;
      // beaten, and chasing: he runs
      const k = Math.max(0, Math.min(1, (sp - 17) / 5)) * Math.max(0, along) * Math.max(0, Math.min(1, (Math.hypot(c.x - p.x, c.y - p.y) - 9) / 6));
      if (k > 0) Z = pump(cycle, k, Z);
      if (!moving && s.phase !== PH.PLAY && !v.replay) Z = loaf(v.t, p.id);
    } else if (this.calling(p, s, v)) {
      // nobody near him and he knows it: stick held out for a target, the other hand straight up and waving
      const w = Math.sin(v.t * 10 + p.id);
      B = [0.6, 3.85, 0.95 * h];
      d = [0.3, 1, 0.16 * h];
      free = [0.45, 7.35 + 0.12 * w, (-0.55 + 0.34 * w) * h];
      lean = Math.min(lean, 0.12);
    } else if (p.st === PS.FREE && moving) {
      const k = Math.max(0, Math.min(1, (sp - 13) / 5)) * Math.max(0, along);
      Z = pump(cycle, k, st0(B, d, h, crouch));
    } else if (p.st === PS.FREE) Z = s.phase === PH.PLAY || s.phase === PH.FACEOFF || v.replay ? ready(v.t, p.id) : loaf(v.t, p.id);
    if (p.st !== PS.CHECK && this.swats[p.id]) this.swats[p.id].on = false;
    if (p.st !== PS.STAGGER) this.broke[p.id] = false;
    if (p.st !== PS.STAGGER && !down) this.rose[p.id] = false;
    if (Z) {
      Z = handed(Z, h);
      B = Z.B;
      d = Z.d;
      free = Z.free;
      crouch = Z.crouch + (moving ? 0.05 * pace : 0);
      lean = Z.lean + runL * zl;
      tw = Z.tw;
      step = Z.step;
      sway = Z.sway;
      kick = Z.kick;
    }
    if (hop > 0) trail = Math.max(trail, hop * 0.3);
    if (!moving && !has && !p.gk && !foC && !celeb && p.st === PS.FREE && shoot <= 0 && p.stam < 0.3 && (s.phase === PH.PLAY || s.phase === PH.WHISTLE)) {
      // gassed: hands on the knees, sucking wind, stick hanging
      const br = Math.sin(v.t * 5.5 + p.id) * 0.05;
      B = [0.75, 2.85 + br, -0.25 * h];
      d = [0.55, -0.75, 0.35 * h];
      crouch = 0.5;
      lean = 0.78 + br;
      free = null;
      sway = tw = kick = 0;
    }
    // between quarters: the man it was all about plays to the lens, and whoever's come over to him gets his breath back
    let nod = 0;
    const his = s.phase === PH.QEND && v.mode === 3 && v.on === p.id && !v.replay && !down && !leap;
    if (his && !p.gk) {
      const br = Math.sin(v.t * 3.6) * 0.03;
      const way = (p.id + s.q) % 3;
      crouch = 0.03;
      lean = br - 0.02;
      sway = tw = kick = 0;
      if (way === 0) {
        // stick over his shoulder, a glove on his hip
        B = [0.6, 4.45 + br, 0.42 * h];
        d = [-0.66, 0.72, 0.3 * h];
        free = [0.12, 3.5, -1.3 * h];
      } else if (way === 1) {
        // you
        B = [0.3, 3.05, 0.95 * h];
        d = [0.42, -0.85, 0.3 * h];
        free = [1.6, 4.75 + br, -0.85 * h];
        tw = 0.25 * h;
      } else {
        // the stick across the back of his neck, an arm hung over each end of it
        B = [-0.12, 5.95 + br, 1.5 * h];
        d = [-0.05, 0.03, -1 * h];
        free = [-0.12, 5.95 + br, -1.45 * h];
      }
      nod = 0.12 + 0.1 * Math.sin(v.t * 2.3);
    } else if (s.phase === PH.QEND && !v.replay && !moving && !has && !p.gk && !down && !leap && p.st === PS.FREE) {
      const br = Math.sin(v.t * 4.5 + p.id) * 0.045;
      sway = tw = kick = 0;
      if (p.id % 2) {
        // bent over, hands on his knees
        B = [0.75, 2.85 + br, -0.25 * h];
        d = [0.55, -0.75, 0.35 * h];
        crouch = 0.5;
        lean = 0.78 + br;
        free = null;
      } else {
        // stood tall, stick on the floor
        B = [0.75, 3.5 + br, 0.6 * h];
        d = [0.12, -1, 0.12 * h];
        free = [0.12, 3.5, -1.3 * h];
        lean = 0.04 + br;
        crouch = 0.05;
      }
    }
    // it went in, or it's all over, and not for them
    if (!v.replay && !has && !down && !leap && (p.st === PS.FREE || (p.gk && s.phase !== PH.PLAY && p.st !== PS.CELEB && p.st !== PS.BOX))) {
      const by = v.P[s.lastScorer];
      const sunk = s.phase === PH.FINAL ? s.winner === 1 - p.team : s.phase === PH.GOAL && !!by && by.team !== p.team && s.pt < (s.cfg.first ? 2.7 : 3.5);
      const way = (p.id + s.score[0] + s.score[1]) % 3;
      if (sunk) {
        free = null;
        sway = tw = kick = 0;
      }
      if (sunk && p.gk) {
        B = [0.75, 2.75, 0.55 * h];
        d = [0.6, -0.8, 0.2 * h];
        nod = 1;
        crouch = 0.1;
        lean = 0.3;
        kn = saveSide = wideSave = 0;
      } else if (sunk && way === 0 && !moving) {
        // bent over, hands on his knees
        const br = Math.sin(v.t * 4.5 + p.id) * 0.04;
        B = [0.75, 2.85 + br, -0.25 * h];
        d = [0.55, -0.75, 0.35 * h];
        crouch = 0.5;
        lean = 0.78 + br;
        nod = 0.7;
      } else if (sunk && way === 1) {
        // a glove to his helmet, stick dragging
        B = [0.3, 3.05, 0.95 * h];
        d = [0.42, -0.85, 0.3 * h];
        free = [0.62, 6.15, -0.42 * h];
        lean = 0.12;
        crouch = 0.05;
        nod = 0.7;
      } else if (sunk) {
        // arms hanging, looking at his shoes
        B = [0.3, 3.05, 0.95 * h];
        d = [0.42, -0.85, 0.3 * h];
        free = [0.15, 2.95, -1.0 * h];
        lean = 0.2;
        crouch = 0.05;
        nod = 1;
      }
    }
    // that was his mask: rocked back by it, then a glove to where it used to be, and where's it gone?
    const bareT = p.gk && p.mk !== undefined && p.mk >= 0 && p.mk < 3.6 && this.maskFly && !down && p.st !== PS.CELEB ? p.mk : -1;
    let gone: V3 | null = null;
    if (bareT >= 0) {
      gone = looseAt(this.maskFly!.f, bareT).p;
      const hit = Math.max(0, 1 - bareT / 0.55);
      B = [0.34, 3.05, 0.95 * h];
      d = [0.42, -0.85, 0.3 * h];
      free = bareT < 0.16 ? [0.5, 5.0, -1.7 * h] : [0.3, 6.72, -0.5 * h];
      lean = 0.06 - 0.42 * hit;
      crouch = 0.06 + 0.1 * hit;
      tw = 0.5 * hit * h;
      nod = sway = kick = kn = saveSide = wideSave = 0;
      chin = Math.max(0, Math.min(0.8, Math.atan2(gone[2] - 7, Math.hypot(gone[0] - p.x, gone[1] - p.y) + 0.8) / 0.98));
      quick = bareT < 0.3;
      moving = false;
    }
    if ((has && this.mirror) || this.plain3) {
      // having his picture done: stick hanging, nothing in front of his face
      B = [0.3, 3.05, 0.95 * h];
      d = [0.42, -0.85, 0.3 * h];
      free = [0.15, 2.95, -1.0 * h];
      crouch = lean = nod = sway = kick = tw = 0;
    }
    if (moving && !has && !p.gk && !foC && p.st === PS.FREE && shoot <= 0 && !(pass > 0) && !free) {
      // carry rhythm: hands and stick ride the stride instead of hanging still
      const amp = Math.min(1, sp / 18);
      const c = cycle;
      B = [B[0] + 0.1 * amp * Math.abs(c), B[1] + 0.12 * amp * Math.abs(Math.sin(ph * Math.PI * 2)), B[2] + 0.2 * amp * c];
      d = [d[0], d[1], d[2] + 0.12 * amp * c];
    }
    if (moving) tw -= cycle * (p.gk ? 0.08 : 0.2) * (0.4 + 0.6 * pace);
    if (p.st === PS.STAGGER && p.gk) {
      tw = Math.sin(v.t * 22) * 0.5;
      lean = -0.3;
    }
    const P = this.pose[p.id];
    {
      // what's pushing him: he pitches into a start, sits back on a stop, drops a shoulder into a cut
      const far = Math.abs(p.vx - P.vx) + Math.abs(p.vy - P.vy) > 40;
      if (dt > 0 && P.init && !far) {
        const e = Math.min(1, dt * 9);
        const c = (q: number) => Math.max(-90, Math.min(90, q));
        P.ax += (c((p.vx - P.vx) / dt) - P.ax) * e;
        P.ay += (c((p.vy - P.vy) / dt) - P.ay) * e;
      } else if (dt > 0) P.ax = P.ay = 0;
      if (dt > 0) {
        P.vx = p.vx;
        P.vy = p.vy;
      }
    }
    const pushF = Math.cos(p.face) * P.ax + Math.sin(p.face) * P.ay;
    const pushS = -Math.sin(p.face) * P.ax + Math.cos(p.face) * P.ay;
    const free3 = p.st === PS.FREE && !celeb && !down && !foC && !lift;
    if (free3) lean += Math.max(-0.34, Math.min(0.34, pushF * 0.0068));
    // bank into turns: the faster the run and the sharper the cut, the more the body leans in
    let dF = p.face - P.pf;
    dF = Math.atan2(Math.sin(dF), Math.cos(dF));
    P.pf = p.face;
    const turn = P.init && dt > 0 && moving && !down ? dF / dt : 0;
    if (!lay && this.layAt[p.id] >= 0) this.layAt[p.id] = -1;
    // a lay-out goes down on the side he slides to, head first
    const laySide = lay ? (-p.vx * Math.sin(p.face) + p.vy * Math.cos(p.face) < 0 ? -1 : 1) : 0;
    if (lay && !(P.ls === -1 || P.ls === 1)) P.ls = laySide;
    if (!lay) P.ls = 0;
    const rollT = lay ? P.ls * (Math.PI / 2 - 0.12) : saveSide ? saveSide * (0.38 + 0.55 * wideSave) : Math.max(-0.36, Math.min(0.36, turn * sp * 0.004 + (free3 ? pushS * 0.0042 : 0)));
    P.roll += (rollT - P.roll) * Math.min(1, dt * (lay ? 15 : saveSide ? 14 : 8));
    // (a shot, a pass or a check is over before he'd have eased into it)
    const k = P.init && !snap ? Math.min(1, dt * (quick ? 38 : 16)) : 1;
    const now = dt > 0 && !snap ? 0 : 1;
    P.init = true;
    P.sw += (sway - P.sw) * Math.min(1, dt * 12 + now);
    P.kick += (kick - P.kick) * Math.min(1, dt * (kick > P.kick ? 16 : 8) + now);
    P.b = mix(P.b, B, k);
    P.free += ((free ? 1 : 0) - P.free) * k;
    if (free) this.freeAt[p.id] = free;
    P.d = norm(mix(P.d, norm(d), k));
    P.tw += (tw - P.tw) * k;
    P.lean += (lean - P.lean) * k;
    if (down || leap) {
      P.tilt = tilt;
      P.piv = leap || hipH >= 0 ? 1 : Math.max(P.piv, slip);
    } else {
      if (this.downAt[p.id] >= 0) this.downAt[p.id] = -1;
      // up off the floor: quick, the way a body pops back up
      P.tilt += (tilt - P.tilt) * Math.min(1, ramming ? dt * 24 + now : dt * 11);
      if (Math.abs(P.tilt) < 0.05) P.piv = 0;
      // (and turning back to where he was looking as he does)
      if (!ramming) P.way -= P.way * Math.min(1, dt * 7);
    }
    P.flat = down;
    P.fly += (trail - P.fly) * Math.min(1, dt * 12 + (snap ? 1 : 0));
    P.put += ((stop ? 1 : 0) - P.put) * Math.min(1, dt * (stop ? 24 : 8) + now);
    P.lun += (lunge - P.lun) * Math.min(1, dt * (stop ? 15 : 8) + now);
    P.crouch += (crouch - P.crouch) * k;
    // getting up off the floor he comes through his knees
    if (!down && !ramming) k1 = Math.max(k1, Math.min(1, Math.max(0, Math.abs(P.tilt) - 0.12) * 2.4));
    P.kn += (kn - P.kn) * Math.min(1, dt * 11 + (dt > 0 ? 0 : 1));
    {
      const was = P.sit;
      P.sit += (sat - P.sit) * Math.min(1, dt * (sat ? 13 : 9) + (dt > 0 ? 0 : 1));
      if (was < 0.8 && P.sit >= 0.8 && dt > 0) this.fx.thud(p.x, p.y, 7, this.arena.dust);
    }
    P.k1 += (k1 - P.k1) * Math.min(1, dt * 14 + (dt > 0 ? 0 : 1));
    lean = P.lean;
    tw = P.tw;
    tilt = P.tilt;
    crouch = P.crouch;

    // ---- local -> world
    // dodge: one full roll, turning toward the side you cut to (starts and ends square, no snap)
    let spin = 0;
    if (p.st === PS.DODGE) {
      P.dm = Math.max(P.dm, p.stT);
      const e = Math.max(0, Math.min(1, p.stT / P.dm));
      const side = Math.sin(Math.atan2(p.vy, p.vx) - p.face) < 0 ? -1 : 1;
      spin = side * Math.PI * 2 * Math.pow(e, 1.4);
    } else P.dm = 0.4;
    if (v.mode === 3 && p.id === s.lastScorer && celeb && this.hoist < 0 && !this.camOverride) {
      // he finds the lens and plays to it
      const a = Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x) - p.face;
      const w = ce < 0.05 ? -this.showS : Math.atan2(Math.sin(a - this.showS), Math.cos(a - this.showS)) * Math.min(1, dt * 4.5);
      this.showS += w;
      spin = this.showS;
    } else if (v.mode === 3 && celeb && this.hoist < 0 && !this.camOverride && !p.gk) {
      // and once they've got to him so does everybody round him, near enough: as far towards him as still shows their faces
      const star = s.P[s.lastScorer];
      const lens = Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x);
      let to = p.id % 2 ? 0.4 : -0.4;
      if (star && s.phase !== PH.FINAL) {
        const w = Math.atan2(star.y - p.y, star.x - p.x) - lens;
        to = Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(w), Math.cos(w))));
      }
      const a = s.phase === PH.FINAL || sp < 5 ? lens + to - p.face : 0;
      this.mateS[p.id] = ce < 0.05 ? 0 : this.mateS[p.id] + Math.atan2(Math.sin(a - this.mateS[p.id]), Math.cos(a - this.mateS[p.id])) * Math.min(1, dt * (s.phase === PH.FINAL ? 3.5 : 5));
      spin = this.mateS[p.id];
    }
    if (his) {
      const a = Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x) - p.face + 0.12 * h;
      this.showS += Math.atan2(Math.sin(a - this.showS), Math.cos(a - this.showS)) * (this.hisT === p.id ? Math.min(1, dt * 6) : 1);
      this.hisT = p.id;
      spin = this.showS;
    } else if (this.hisT === p.id) this.hisT = -1;
    if (P.way) spin += P.way;
    if (cel === 'spin') spin += (1 - (1 - Math.min(1, ce / 1.3)) ** 2) * Math.PI * 4;
    if (lift) {
      // turn to the camera to show it off
      if (!(this.liftAt >= 0) || this.liftAt > v.t) this.liftAt = v.t;
      const a = Math.atan2(this.eye[2] - p.y, this.eye[0] - p.x) - p.face;
      const e = Math.min(1, (v.t - this.liftAt) / 0.5);
      spin = Math.atan2(Math.sin(a), Math.cos(a)) * (1 - (1 - e) ** 2);
    } else if (this.hoist !== p.id) this.liftAt = this.hoist >= 0 ? this.liftAt : -1;
    const cf = Math.cos(p.face + spin);
    const sf = Math.sin(p.face + spin);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const jump = celeb && cel === 'mix' && (this.styles?.[p.id] ?? (p.id + s.score[0] + s.score[1]) % 3) === 0 ? Math.abs(Math.sin(v.t * 11 + p.id)) * 1.1 : 0;
    const cr = Math.cos(P.roll);
    const sr = Math.sin(P.roll);
    // laid on his side, the body rests on its own width instead of sinking into the floor
    const sideLift = sr * sr * 0.55;
    const Wd = (l: V3): V3 => {
      const y0 = l[1] * cr - l[2] * sr;
      const z0 = l[1] * sr + l[2] * cr;
      const x = l[0] * ct - y0 * st;
      const y = l[0] * st + y0 * ct;
      return [x * cf - z0 * sf, y, x * sf + z0 * cf];
    };
    const off: V3 = [0, jump + hop + Math.abs(st) * 0.5 + sideLift, 0];
    const W = (l: V3): V3 => {
      const q = Wd(l);
      return [p.x + q[0] * S + off[0], q[1] * S + off[1], p.y + q[2] * S + off[2]];
    };
    // detail by screen size
    const pr = this.project(p.x, p.y, 3, this.prj);
    const dq = pr[2] > this.H / 34 ? 1.6 : pr[2] > this.H / 70 ? 1.25 : 1;
    const nearCam = pr[2] > this.H / 16;

    // ---- joints
    // sinks onto the planted leg, floats as he pushes off it; standing, he breathes and shifts his weight
    const TAU = Math.PI * 2;
    const idle = Math.sin(v.t * 1.9 + p.id * 2.1);
    const bob = moving ? (0.05 + 0.07 * pace) * (1 - Math.cos(TAU * 2 * (ph - gT / 2))) - 0.03 : 0.02 * idle;
    const knee = Math.max(P.kn, P.k1);
    const hipY = ((3.45 - crouch * 1.1 + bob) * (1 - knee) + (p.gk ? 2.3 : P.kn >= P.k1 ? 1.98 : 2.12) * knee) * (1 - P.sit) + 0.84 * P.sit;
    const piv = Math.max(P.piv, P.lun);
    if (piv > 0) {
      // turning about his hips: they stay over his spot on the floor while the rest of him goes round them
      const q = Wd([0, hipY, 0]);
      off[0] = -q[0] * S * piv;
      off[2] = -q[2] * S * piv;
      if (hipH >= 0) off[1] = hipH - q[1] * S;
    }
    const shift = moving || p.gk ? 0 : 0.05 * Math.sin(v.t * 0.8 + p.id * 1.7) * (1 - knee);
    const side: V3 = [Math.sin(tw), 0, Math.cos(tw)];
    const C: V3 = [lean, hipY + Math.sqrt(Math.max(1.6, 4.5 - lean * lean - P.sw * P.sw)), shift * 1.3 + P.sw];
    const legs: Joints['legs'] = [];
    const toes: V3[] = [];
    const hips = moving ? 0.17 * (0.4 + 0.6 * pace) * Math.cos(TAU * ph) * along : 0;
    const base = cr3 ? 0.41 : 0.3;
    for (const sg of [-1, 1]) {
      const wide = p.gk ? 0.95 : moving ? 0.32 + 0.12 * (1 - pace) + 0.42 * Math.abs(across) + crouch * 0.25 : 0.5 + crouch * 0.6;
      let foot: V3 = [moving || p.gk ? 0 : -sg * h * Math.max(step, 0.12 * (1 + crouch)) + step * 0.15, base, sg * wide];
      let th = 0;
      if (moving) {
        const q = stride((ph + (sg > 0 ? 0 : 0.5)) % 1, gA, gT, (0.25 + 1.0 * pace) * (p.gk ? 0.6 : 1));
        th = q[2] * along;
        foot = [q[0] * along, base + q[1], sg * wide + q[0] * across];
      }
      const hip: V3 = [sg * 0.36 * Math.sin(hips), hipY + (moving ? 0.03 * sg * Math.cos(TAU * (ph - 0.2)) : 0), sg * 0.36 * Math.cos(hips) + shift];
      let bend: V3 = [1, 0.2, sg * (moving ? 0.08 : 0.16)];
      let toe: V3 = norm([0.5 * Math.cos(th) - 0.32 * Math.sin(th), -0.5 * Math.sin(th) - 0.32 * Math.cos(th), sg * (moving ? 0.03 : 0.09)]);
      if (knee > 0.01) {
        // on the floor: shin flat behind him (both, or just the one on his stick side)
        const flat = P.kn >= P.k1 || sg === h;
        // (a goalie's feet flare out wide, pads to the shooter)
        const kf: V3 = p.gk ? [-0.55, 0.4, sg * 1.75] : flat ? [P.kn >= P.k1 ? -1.28 : -1.5, 0.36, sg * 0.5] : [1.35, base, sg * 0.52];
        foot = mix(foot, kf, knee);
        bend = mix(bend, p.gk ? [0.8, -1, -sg * 0.45] : flat ? [0.6, -1, sg * 0.1] : [0.7, 1, 0], knee);
        toe = norm(mix(toe, flat ? [-0.42, -0.4, 0] : [0.84, -0.54, 0], knee));
      }
      if (P.kick > 0.01 && sg === h) {
        // the follow-through brings his back foot up off the floor behind him
        foot = mix(foot, [-1.35, 1.15, sg * 0.4], P.kick);
        toe = norm(mix(toe, [-0.1, -0.8, 0], P.kick));
      }
      if (P.sit > 0.01) {
        // heels out in front of him, one of them still in the air
        const hi = sg === h;
        foot = mix(foot, [hi ? 2.0 : 2.45, hi ? 1.25 : base, sg * 0.8], P.sit);
        bend = mix(bend, [0.35, 1, sg * 0.3], P.sit);
        toe = norm(mix(toe, [0.35, 0.95, sg * 0.12], P.sit));
      }
      if (Math.abs(P.fly) > 0.01) {
        // off the floor: legs trailing out behind him, one kicked up; or thrown out in front when he's been hit
        const q = Math.abs(P.fly);
        const ft: V3 = P.fly > 0 ? (sg === h ? [-1.25, 1.15, sg * 0.42] : [-0.35, 0.2, sg * 0.55]) : sg === h ? [1.5, 1.2, sg * 0.7] : [0.8, 0.7, sg * 0.95];
        foot = mix(foot, ft, q);
        toe = norm(mix(toe, P.fly > 0 ? [-0.25, -1, 0] : [0.6, 0.3, 0], q));
      }
      legs.push([hip, ik(hip, foot, 1.75, 1.75, bend), foot]);
      toes.push(toe);
    }
    const heft = this.heft(def, p.gk);
    // big men are broad across the shoulders, quick ones narrow
    const rw = p.gk ? 1.18 : 0.9 * (1 + 0.085 * heft);
    const shL = add(C, add(sc(side, -rw * 0.92), [0, -0.16, 0]));
    const shR = add(C, add(sc(side, rw * 0.92), [0, -0.16, 0]));
    {
      // the head turns to keep an eye on the ball
      const bx = (gone ? gone[0] : v.ball.x) - p.x;
      const by = (gone ? gone[1] : v.ball.y) - p.y;
      const lx = Math.cos(p.face) * bx + Math.sin(p.face) * by;
      const lz = -Math.sin(p.face) * bx + Math.cos(p.face) * by;
      let want = down || celeb || his ? 0 : Math.max(-0.85, Math.min(0.85, Math.atan2(lz, lx)));
      if (has) {
        // eyes up: the net when he's facing it, a look over his shoulder when he isn't
        const [gx, gz] = from(p.team === 0 ? GOAL_X : -GOAL_X, 0);
        const a = Math.atan2(gz, gx);
        want = this.mirror || p.gk || down || celeb || his ? 0 : Math.max(-0.8, Math.min(0.8, a)) * (Math.abs(a) > 1.9 ? Math.max(0, Math.sin(v.t * 1.7 + p.id)) : 0.8);
      }
      P.hy += (want * (1 - nod) - P.hy) * Math.min(1, dt * 6);
      P.nod += (nod - P.nod) * Math.min(1, dt * 4);
      P.chin += (chin - P.chin) * Math.min(1, dt * 11 + (dt > 0 ? 0 : 1));
    }
    const neck: V3 = [C[0] + 0.05, C[1] + 0.1, C[2]];
    // he keeps his head up and level however far over the rest of him goes
    const head: V3 = [C[0] + 0.14 + lean * 0.2 + P.nod * 0.44, C[1] + 0.8 - P.nod * 0.16 + (moving ? 0 : Math.sin(v.t * 2.3 + p.id) * 0.03), C[2] * 0.9];
    if (P.chin > 0.01) {
      // (the neck comes forward as it goes back, or the back of his head would be in his collar)
      const a = 0.98 * P.chin;
      const hx = head[0] - neck[0];
      const hy = head[1] - neck[1];
      neck[0] += 0.24 * P.chin;
      neck[1] += 0.1 * P.chin;
      head[0] = neck[0] + hx * Math.cos(a) - hy * Math.sin(a);
      head[1] = neck[1] + hy * Math.cos(a) + hx * Math.sin(a);
    }
    // stick, then the arms out to it
    let b0 = P.b.slice() as V3;
    b0[1] += hipY - 3.05 + crouch * 0.4;
    let dn = P.d;
    // how far up it he's got hold of it
    let choke = 0;
    const put: V3 | undefined = tend ? [PLANE + 0.25 + 0.95 * Math.max(0, 1 - Math.abs(tend.y - p.y) / 1.9), tend.z, tend.y] : P.put > 0.01 ? this.putAt[p.id] : undefined;
    if (!tend) {
      // gloves ride on the outside of the jersey: if either would sink into his front, push the stick out
      const fw: V3 = [Math.cos(tw), 0, -Math.sin(tw)];
      const fat = Math.max(0, heft) * 0.13;
      const wide = p.gk ? 1.3 : 1.12 + fat;
      const deep = p.gk ? 1.3 : 1.02 + fat;
      let out = 0;
      for (const t of [0, grip]) {
        const q = add(b0, sc(dn, t));
        const up = (q[1] - hipY) / 2.12;
        if (up < -0.3 || up > 1.08) continue;
        const r: V3 = [q[0] - lean * Math.max(0, up), 0, q[2]];
        const a = dot(r, side) / wide;
        const w = dot(r, fw);
        if (a * a < 1 && w > -0.25) out = Math.max(out, deep * Math.sqrt(1 - a * a) * Math.min(1, (1.08 - up) * 5, (up + 0.3) * 5) - w);
      }
      b0[0] += fw[0] * out;
      b0[2] += fw[2] * out;
    }
    if (put) {
      // the head of it goes exactly where it's been put, a bit out in front of him, and his hands go wherever that leaves them
      const dx = (put[0] - p.x - off[0]) / S;
      const dy = (put[1] - off[1]) / S;
      const dz = (put[2] - p.y - off[2]) / S;
      const x = dx * cf + dz * sf;
      const z0 = dz * cf - dx * sf;
      const y0 = dy * ct - x * st;
      const T: V3 = [x * ct + dy * st, y0 * cr + z0 * sr, z0 * cr - y0 * sr];
      if (tend) this.tendS += ((Math.abs(T[2]) < 0.4 ? h : Math.sign(T[2])) - this.tendS) * (1 - Math.exp(-dt * 13));
      const go = this.saving?.id === p.id ? this.saving.go : 0;
      const home: V3 = [lean * 0.8 + 1.12, C[1] - 0.8, -0.62 * (tend ? this.tendS : Math.abs(go) < 0.5 ? h : Math.sign(go))];
      const q = sub(T, home);
      const l = Math.max(2.15, Math.min(4.08, len(q)));
      const to = norm(len(q) > 0.05 ? q : [0.3, -1, 0]);
      const w = tend ? 1 : P.put;
      dn = norm(mix(dn, to, w));
      b0 = mix(b0, sub(T, sc(to, l)), w);
      if (tend) P.d = dn;
      choke = (4.08 - l) * w;
    }
    const top = add(b0, sc(dn, grip));
    const hb = add(b0, sc(dn, (p.gk ? 3.3 : 2.95) - choke));
    const hl = p.gk ? 1.3 : 1.0;
    const flat = norm(cross(dn, [dn[1], -dn[0], 0.3]));
    // open face turned toward the player's front
    let Zf = norm(cross(flat, dn));
    let Xf = flat;
    if (Zf[0] < 0) {
      Zf = sc(Zf, -1);
      Xf = sc(Xf, -1);
    }
    const armTo = (sh0: V3, hand: V3, sgn: number): [V3, V3, V3] => {
      // the shoulder rides up and in as the arm goes over his head, so the sleeve doesn't crease under it
      const up = Math.max(0, Math.min(1, (hand[1] - sh0[1] - 0.5) / 1.4));
      const sh: V3 = up ? [sh0[0], sh0[1] + 0.13 * up, sh0[2] - 0.05 * up * Math.sign(sh0[2])] : sh0;
      return [sh, ik(sh, hand, 1.32, 1.28, [-0.3, -1, sgn * 0.7]), hand];
    };
    const upper = armTo(h > 0 ? shR : shL, top, h);
    // the lower hand lets go of the stick for some celebrations
    let low = b0;
    const letGo = P.free > 0.01 && this.freeAt[p.id];
    if (letGo) {
      const f = this.freeAt[p.id].slice() as V3;
      f[1] += hipY - 3.05 + crouch * 0.4;
      low = mix(b0, f, P.free);
    }
    const lower = armTo(h > 0 ? shL : shR, low, -h);
    const J: Joints = {
      hipY, C, side, neck, head, hy: P.hy, legs, toes, hips,
      waist: [0, hipY + 0.12, shift],
      arms: h > 0 ? [lower, upper] : [upper, lower],
      st: lift ? null : { o: hb, Y: dn, X: Xf, Z: Zf, butt: sub(b0, sc(dn, 0.55 + choke)) },
    };
    const O: V3 = [p.x + off[0], off[1], p.y + off[2]];
    if (lift) {
      // no stick in the photo: the cup sits between his hands, handles in his gloves
      const mid = add(b0, sc(dn, grip / 2));
      if (!this.gPrize || this.gPrize.full(prize.nv, prize.ni)) this.gPrize = new Geo(prize.nv + 8, prize.ni + 24);
      const g = this.gPrize;
      if (this.strap) {
        // pulled tight between his fists, tipped down at everybody looking up at it
        const a = 0.06 + this.up * 0.2;
        const c = Math.cos(a) * BELT_K;
        const q = Math.sin(a) * BELT_K;
        this.rigid(g, prize, mid, [c, -q, 0], [q, c, 0], [0, 0, BELT_K], Wd, S, O, beltCols(this.cupLvl, kit.c1), -1, BELT_MAT);
      } else {
        // hands low on the handles, so the kerb clears his helmet
        const k = 1.15;
        this.rigid(g, prize, [mid[0], mid[1] - (1.22 - this.up * 0.24) * k, mid[2]], [k, 0, 0], [0, k, 0], [0, 0, k], Wd, S, O, cupCols(this.cupLvl, kit.c1), -1, CUP_MAT);
      }
    }
    if (this.belt?.on === p.id && !lift) {
      const m = peekBelt()?.prop_belt;
      if (m) {
        // round his waist, over the jersey, going wherever his back does
        const y = norm(sub(C, J.waist));
        const z = square(side, y);
        const f = 1 + heft * (heft > 0 ? 0.15 : 0.09);
        this.rigid(g, m, add(J.waist, sc(y, 0.07)), sc(cross(y, z), f), y, sc(z, f), Wd, S, O, beltCols(this.belt.lvl, kit.c1), -1, BELT_MAT);
      } else void getBelt();
    }
    this.pocket[p.id] = W(add(add(hb, sc(dn, hl * 0.6)), sc(Zf, cr3 ? -0.12 : 0)));
    if ((this.tracks || this.wetK) && dt > 0 && !v.replay) {
      const fell = p.st === PS.DOWN || (p.st === PS.HIT && !!p.lay);
      legs.forEach((l, i) => {
        const f = W(l[2]);
        const id = p.id * 4 + i;
        const on = f[1] < base * S + 0.16;
        if (this.tracks) this.tracks.drag(id, on, f[0], f[2], p.gk ? 0.95 : 0.56, 1);
        else if (on && !this.wetFeet[id] && sp > 9) {
          // straight through a puddle
          for (let n = 0; n < 2; n++) this.fx.spray(f[0], f[2], p.vx * 0.35, p.vy * 0.35, 1 + sp * 0.07);
        }
        this.wetFeet[id] = on;
      });
      if (this.tracks) {
        const m = W([0, hipY, 0]);
        this.tracks.drag(p.id * 4 + 2, fell && m[1] < 1.9, m[0], m[2], 1.15, 1);
        if (fell) this.tracks.drag(p.id * 4 + 3, m[1] < 1.9, ...((q: V3): [number, number] => [q[0], q[2]])(W(C)), 1.0, 1);
        else this.tracks.drag(p.id * 4 + 3, false, 0, 0, 1);
      }
    }
    {
      // the head of it leaves a streak in the air when he really lets go
      const a = (this.arcs[p.id] ??= []);
      const k = quick && !lift ? (shoot > RIP_T - 0.2 ? 1 : p.st === PS.CHECK ? 0.55 : pass > PASS_T - 0.12 ? 0.35 : 0) : 0;
      if (a.length && (v.t - a[a.length - 1].t > 0.12 || v.t < a[a.length - 1].t)) a.length = 0;
      if (dt > 0 && (k || a.length)) a.push({ p: W(add(hb, sc(dn, hl * 0.7))), t: v.t, k });
      while (a.length && v.t - a[0].t > 0.17) a.shift();
      if (a.length && !a.some((q) => q.k)) a.length = 0;
    }
    const hot = !!s.P?.[p.id]?.hot;
    if (cr3) {
      // the cloth: pulled back by his speed, swinging on past when he stops or turns
      const cl = (this.sway[p.id] ??= { p: [0, 0, 0], v: [0, 0, 0] });
      const e = Math.min(0.05, Math.max(0, dt));
      const to = [-p.vx * 0.009, moving ? Math.sin(ph * TAU * 2) * 0.03 : 0, -p.vy * 0.009];
      const wk = this.wind[2];
      if (wk > 0.05) {
        const fl = 1 + 0.45 * Math.sin(v.t * 13 + p.id * 2.1) + 0.25 * Math.sin(v.t * 21 + p.id);
        to[0] += this.wind[0] * wk * 0.13 * fl;
        to[2] += this.wind[1] * wk * 0.13 * fl;
      }
      for (let i = 0; i < 3; i++) {
        cl.v[i] += ((to[i] - cl.p[i]) * 130 - cl.v[i] * 8) * e;
        cl.p[i] = Math.max(-0.24, Math.min(0.24, cl.p[i] + cl.v[i] * e));
      }
      const rage = !!s.rage?.[p.team];
      const heat: RGBA = rage ? [2.5, 0.42, 0.06, 0.9 + 0.1 * Math.sin(v.t * 14 + p.id)] : grit ? [2.3, 0.85, 0.1, 0.66 + 0.1 * Math.sin(v.t * 10 + p.id)] : hot ? [1.8, 0.85, 0.16, 0.5] : [0, 0, 0, 0];
      const pop = has && this.popT > 0 ? 0.15 * Math.sin((1 - this.popT / 0.3) * Math.PI) : 0;
      const bare = p.mk !== undefined;
      this.bones(cr3, p.id, p.gk, J, Wd, S, O, heft, headSize(bare ? { ...def.look, top: TOP.BARE } : def.look, p.gk && !bare) * (1 + pop));
      this.dress(cr3, p.id, p.team, def, { tile: p.id, alpha, flash, heat, soot: Math.max(0, 1 - Math.max(0, this.time - this.soot[p.id] - 5) / 2), sway: cl.p, rip: 0.012 + 0.05 * Math.min(1, sp / 24), mug: this.mug(p, v, dt, P.hy, celeb, has) });
      if (pr[2] > 0 && pr[0] > -this.H * 0.2 - pr[2] * 9 && pr[0] < this.W + pr[2] * 9 && pr[1] > -pr[2] * 9 && pr[1] < this.H + pr[2] * 12) {
        const tall = (pr[2] * 7.6) / this.H;
        const lv = tall > (gl3.q > 1 ? 0.3 : 0.42) ? 2 : tall > (gl3.q > 0 ? 0.1 : 0.16) ? 1 : 0;
        // (once he's as good as gone his shadow goes with him: four of them left lying on an empty floor is a strange thing to see)
        this.wear(cr3, p.id, p.gk, lv, def.look, !lift, alpha < 0.97, alpha > 0.3, !!tend, p.gk ? this.maskOf(p.team) : undefined, bare);
      }
    } else {
      const v0 = g.nv;
      this.tubeMan(g, p, J, W, Wd, S, dq);
      // grounding: a touch of occlusion toward the feet, so bodies don't look pasted on
      const base = S * 6.2;
      for (let i = v0; i < g.nv; i++) {
        const o = i * FL;
        const hgt = Math.max(0, Math.min(1, g.v[o + 1] / base));
        g.v[o + 13] *= 0.62 + 0.38 * Math.sqrt(hgt);
        g.v[o + 11] *= alpha;
      }
    }
    if (this.rules.includes('bump')) rubberRing(g, W, Wd, hipY + 0.05, rgba(kit.c1), rgba(kit.c2 === kit.c1 ? '#ffffff' : kit.c2), Math.max(0, Math.min(1, this.fx.hitT[p.id] / 0.3)), nearCam);
    // oversized and self-lit from up in the stands so you never lose it; close up it's just a ball
    if (has && (H?.fuse || (H?.ball ?? 1) > 1.5)) this.sillyBall(g, this.pocket[p.id], v, 0.42, nearCam);
    else if (has && this.ball.id !== 'std' && !v.s.gold && !grit) paintBall(g, this.pocket[p.id], (nearCam ? 0.25 : 0.48) * S / hs, this.ball, this.spin, v.t, nearCam ? (v.replay || v.show || v.demo ? 5 : 2) : 1, nearCam ? 1 : 1.35);
    else if (has) g.ball(this.pocket[p.id], (nearCam ? 0.25 : 0.48) * S / hs, rgba(v.s.gold ? GOLD : grit ? '#ffb020' : this.plainBall), nearCam ? 14 : 8, nearCam ? 9 : 5, nearCam && !v.s.gold && !grit ? LIT : UNLIT);
    if ((grit || hot) && Math.random() < (hot && !grit ? 0.35 : 0.6)) this.fx.ember(p.x, p.y, 1 + Math.random() * 4);
  }

  /** What he weighs, -1 (all legs) to 1.3 (a wall): from how he plays, and whatever you've fed him. */
  private heft(def: { a: { tgh: number; spd: number }; look: Look }, gk: boolean): number {
    return Math.max(-1, Math.min(1.3, (gk ? 0 : (def.a.tgh - def.a.spd) / 20) + (def.look.mass || 0)));
  }

  /** Lay a man's joints down as the bones of his row: each maps its rest frame onto the live one. */
  private bones(c: Crew, row: number, gk: boolean, J: Joints, Wd: (l: V3) => V3, S: number, O: V3, heft = 0, big = 1) {
    const bulk = 1 + heft * (heft > 0 ? 0.15 : 0.09);
    const hk = this.headK * big;
    const rest = this.restFrames(c, gk);
    const ax = [Wd([1, 0, 0]), Wd([0, 1, 0]), Wd([0, 0, 1])];
    const out = c.rows;
    const base = row * ROW_W * 4;
    let k = 0;
    /** Rest frame k onto origin h, axes x y z (unit), stretched by sx sy sz. */
    const set = (h: V3, x: V3, y: V3, z: V3, sx: number, sy: number, sz: number) => {
      const R = rest[k];
      const wh = Wd(h);
      const o = base + k * 12;
      for (let i = 0; i < 3; i++) {
        const X = (ax[0][i] * x[0] + ax[1][i] * x[1] + ax[2][i] * x[2]) * S * sx;
        const Y = (ax[0][i] * y[0] + ax[1][i] * y[1] + ax[2][i] * y[2]) * S * sy;
        const Z = (ax[0][i] * z[0] + ax[1][i] * z[1] + ax[2][i] * z[2]) * S * sz;
        const a = X * R.x[0] + Y * R.y[0] + Z * R.z[0];
        const b = X * R.x[1] + Y * R.y[1] + Z * R.z[1];
        const d = X * R.x[2] + Y * R.y[2] + Z * R.z[2];
        out[o + i * 4] = a;
        out[o + i * 4 + 1] = b;
        out[o + i * 4 + 2] = d;
        out[o + i * 4 + 3] = wh[i] * S + O[i] - (a * R.h[0] + b * R.h[1] + d * R.h[2]);
      }
      k++;
    };
    const seg = (h: V3, t: V3, roll: V3, thick = 1) => {
      const d = sub(t, h);
      const L = len(d) || 1;
      const y = sc(d, 1 / L);
      const z = square(roll, y);
      set(h, cross(y, z), y, z, thick, L / rest[k].len, thick);
    };
    const { legs, arms } = J;
    const hp = J.hips || 0;
    seg([0, J.hipY, 0], [0.01, J.hipY + 0.15, 0], [Math.sin(hp), 0, Math.cos(hp)], bulk);
    seg(J.waist, J.C, J.side, bulk);
    {
      const y = norm(sub(J.head, J.neck));
      const z = square([-Math.sin(J.hy), 0, Math.cos(J.hy)], y);
      set(J.neck, cross(y, z), y, z, hk, hk, hk);
    }
    for (const l of legs) seg(l[0], l[1], bendOf(l), bulk);
    for (const l of legs) seg(l[1], l[2], bendOf(l), bulk);
    legs.forEach((l, i) => seg(l[2], add(l[2], J.toes ? sc(J.toes[i], 0.594) : [0.5, -0.32, 0]), [0, 0, 1]));
    for (const a of arms) seg(a[0], a[1], bendOf(a), bulk);
    for (const a of arms) seg(a[1], a[2], bendOf(a), bulk);
    const grip: V3[] = [];
    for (const a of arms) {
      // gloves close round the shaft, knuckles down the line of the forearm
      const fore = norm(sub(a[2], a[1]));
      const on = J.st && Math.abs(dot(sub(a[2], J.st.o), J.st.X)) + Math.abs(dot(sub(a[2], J.st.o), J.st.Z)) < 0.15;
      let x: V3 = on ? J.st!.Y : square([1, 0, 0.2], fore);
      if (Math.abs(dot(x, fore)) > 0.94) x = norm(add(x, sc(bendOf(a), 0.4)));
      const y = square(fore, x);
      set(a[2], x, y, cross(x, y), 1, 1, 1);
      grip.push(x);
    }
    // the jersey's own bones: the shoulder turns half as far as the arm (and most of the rest once it's over his head, or it'd hold
    // the inside of the sleeve out where the arm was), the sleeve all the way but without the arm's twist, sliding down a bit
    const cap: [V3, V3, V3][] = [];
    const slv: [V3, V3, V3, number][] = [];
    {
      const up = norm(sub(J.C, J.waist));
      const zc = square(J.side, up);
      const xc = cross(up, zc);
      const into = (q: V3): V3 => add(add(sc(xc, q[0]), sc(up, q[1])), sc(zc, q[2]));
      arms.forEach((a, i) => {
        const R = rest[9 + i];
        const a0 = into(R.y);
        const z0 = into(R.z);
        const a1 = norm(sub(a[1], a[0]));
        const mid = norm(add(add(a0, a1), sc(zc, i ? 0.35 : -0.35)));
        const zm = swing(z0, a0, mid);
        const lift = Math.max(0, Math.min(1, (dot(a1, up) + 0.25) / 1.1));
        const most = norm(add(sc(mid, 1 - 0.8 * lift), sc(a1, 0.8 * lift)));
        cap.push([a[0], most, square(swing(zm, mid, most), most)]);
        slv.push([sub(a[0], sc(a1, 0.08 * lift)), a1, square(swing(zm, mid, a1), a1), lift]);
      });
    }
    const s = J.st || { o: [0, -50, 0] as V3, X: [1, 0, 0] as V3, Y: [0, 1, 0] as V3, Z: [0, 0, 1] as V3 };
    set(s.o, s.X, s.Y, s.Z, 1, 1, 1);
    for (const [o, y, z] of cap) set(o, cross(y, z), y, z, bulk, 1, bulk);
    for (const [o, y, z, l] of slv) set(o, cross(y, z), y, z, bulk * (1 - 0.08 * l), 1 - 0.08 * l, bulk * (1 - 0.08 * l));
    // a glove's cuff points down the forearm and turns with the hand (round with the forearm, it's wrung like a wet cloth)
    arms.forEach((a, i) => {
      const d = sub(a[2], a[1]);
      const L = len(d) || 1;
      const y = sc(d, 1 / L);
      const x = square(grip[i], y);
      set(a[1], x, y, cross(x, y), bulk, L / rest[k].len, bulk);
    });
  }

  private rests = new Map<object, Rest[]>();
  /** Every bone's frame in the pose the meshes were built in. */
  private restFrames(c: Crew, gk: boolean): Rest[] {
    const src = gk ? c.pack.restGk : c.pack.rest;
    let r = this.rests.get(src);
    if (r) return r;
    // (shoulder caps and sleeves share the upper arm's rest frame)
    const limb = (n: string, sd: string): [V3, V3, V3] => (n === 'leg' ? [src['thigh' + sd][0], src['thigh' + sd][1], src['shin' + sd][1]] : [src['uarm' + sd][0], src['uarm' + sd][1], src['farm' + sd][1]]);
    r = c.pack.order.map((n): Rest => {
      const sd = n.slice(-1);
      if (n === 'stick') return { h: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], len: 1 };
      if (n.startsWith('hand')) {
        const [, el, hd] = limb('arm', sd);
        const y = square(sub(hd, el), [1, 0, 0]);
        return { h: hd, x: [1, 0, 0], y, z: cross([1, 0, 0], y), len: 1 };
      }
      const [a, b] = src[n];
      const y = norm(sub(b, a));
      if (n.startsWith('cuf')) {
        const x = square([1, 0, 0], y);
        return { h: a, x, y, z: cross(x, y), len: len(sub(b, a)) || 1 };
      }
      const roll: V3 = n.startsWith('thigh') || n.startsWith('shin') ? bendOf(limb('leg', sd)) : n.includes('arm') || n.startsWith('cap') || n.startsWith('slv') ? bendOf(limb('arm', sd)) : [0, 0, 1];
      const z = square(roll, y);
      return { h: a, x: cross(y, z), y, z, len: len(sub(b, a)) || 1 };
    });
    this.rests.set(src, r);
    return r;
  }

  /** His colours, kit design and whatever is happening to him, into his row. */
  private dress(c: Crew, row: number, team: number, d: { num: number; look: Look }, o: { alpha?: number; flash?: number; heat?: RGBA; soot?: number; sway?: V3; rip?: number; tile?: number; mug?: Mug; bare?: boolean }) {
    const kit = this.kits[team];
    const T = this.teams[team];
    const L = d.look;
    const n = d.num;
    const R = c.rows;
    const at = row * ROW_W * 4;
    const pal = (i: number, col: RGBA | string) => {
      const q = typeof col === 'string' ? rgba(col) : col;
      const k = at + (NB * 3 + i) * 4;
      // singed: everything but the whites of his eyes
      const f = o.soot && i !== Z.EYE ? 1 - o.soot * 0.74 : 1;
      R[k] = q[0] * f;
      R[k + 1] = q[1] * f;
      R[k + 2] = q[2] * f;
      R[k + 3] = 1;
    };
    const set = (i: number, a: number, b: number, e: number, f: number) => {
      const k = at + (NB * 3 + 32 + i) * 4;
      R[k] = a;
      R[k + 1] = b;
      R[k + 2] = e;
      R[k + 3] = f;
    };
    const white = '#efeee9';
    const black = '#212329';
    const gkTile = o.tile !== undefined && o.tile % 6 === 5;
    const sk = L.skin % 6;
    const skin = rgba(SKINS[sk]);
    const hair = L.dye ? rgba(DYES[L.dye] === '#TEAM' ? kit.c2 : DYES[L.dye]) : hairCol(n, sk);
    const c1 = rgba(kit.c1);
    const c2 = rgba(kit.c2);
    const lid = L.helmet === 1 ? '#f1f1f1' : L.helmet === 2 ? black : L.helmet === 3 ? '#c9ced6' : kit.c1;
    const shoes = L.gloves === 1 ? white : n % 4 === 0 ? kit.c2 : n % 4 === 2 ? kit.c3 : '#1b1c20';
    const pale = lum3(rgba(shoes)) > 0.5;
    pal(Z.SKIN, skin);
    pal(Z.FACE, skin);
    pal(Z.JER, c1);
    pal(Z.TRIM, c2);
    pal(Z.THIRD, kit.c3);
    pal(Z.SHORTS, kit.shorts);
    pal(Z.SOCK, c2[0] + c2[1] + c2[2] > 1.2 ? c2 : '#f1f1f1');
    pal(Z.SHOE, shoes);
    pal(Z.SOLE, pale ? '#d8d6d0' : n % 3 ? '#e6e4de' : '#8a5a3a');
    pal(Z.LACE, pale ? black : white);
    // gloves and arm pads: the blocks on them are in whichever of the crew's colours stands out most from the rest
    const gl = this.rules.includes('butter') ? '#ffd43a' : L.gloves === 1 ? white : L.gloves === 2 ? black : kit.c2;
    const apart = (q: string) => rgba(q).reduce((s, v, i) => s + Math.abs(v - rgba(gl)[i]), 0);
    pal(Z.GLOVE, gl);
    pal(Z.PLATE, [kit.c1, kit.c3, kit.c2, black, white].find((q) => apart(q) > 0.6) || black);
    pal(Z.HELM, lid);
    pal(Z.CAGE, n % 5 === 0 ? '#24262b' : n % 5 === 1 ? '#f0efe9' : '#c4c9d1');
    pal(Z.PAD, '#ecebe6');
    pal(Z.DARK, '#1b1c20');
    pal(Z.ARM, L.gloves === 1 ? white : '#3a3d45');
    pal(Z.HAIR, hair);
    pal(Z.EYE, '#e8e4dc');
    pal(Z.IRIS, IRIS[sk > 2 ? (n * 5) % 3 : (n * 5 + sk) % 6]);
    pal(Z.BROW, [hair[0] * 0.8, hair[1] * 0.8, hair[2] * 0.8, 1]);
    // lips a shade redder than the skin; half of them wear eye black
    const k = 0.62 + 0.05 * sk;
    pal(Z.LIPS, [skin[0] * 0.86, skin[1] * k, skin[2] * (k + 0.02), 1]);
    // war paint: whichever of the crew's colours is brightest
    pal(Z.BLACK, [kit.c1, kit.c2, kit.c3].map(rgba).sort((a, b) => loud(b) - loud(a))[0]);
    // what's on his head: crew colours, or plain
    const top = TOPS[o.bare ? TOP.BARE : gkTile ? 0 : L.top] || TOPS[0];
    const hat = L.helmet === 1 ? '#ecebe6' : L.helmet === 2 ? '#1d1e23' : L.helmet === 3 ? '#8d949e' : top.id === 'band' ? kit.c2 : kit.c1;
    const trim = L.helmet || top.id === 'band' ? (lum3(rgba(hat)) > 0.4 ? kit.c1 : kit.c2) : kit.c2;
    pal(Z.WEAR1, hat);
    pal(Z.WEAR2, top.id === 'lid' || top.id === 'bare' ? '#17181c' : top.id === 'crown' ? GOLD : trim);
    pal(Z.LENS, top.id === 'crown' && L.eyes !== 1 ? kit.c1 : '#0b0c10');
    if (top.id === 'crown') pal(Z.CAGE, '#f4bd32');
    if (top.own) {
      const o1 = top.own;
      const own = (z: number, v?: string) => v && pal(z, v === 'c1' ? kit.c1 : v === 'c2' ? kit.c2 : v);
      own(Z.WEAR1, o1.cloth);
      own(Z.WEAR2, o1.trim);
      own(Z.HELM, o1.shell);
      own(Z.CAGE, o1.metal);
      own(Z.PAD, o1.pad);
    }
    const mk = gkTile && !o.bare ? this.maskOf(team) : undefined;
    if (mk) {
      const own = (z: number, v?: string) => v && pal(z, v === 'c1' ? kit.c1 : v === 'c2' ? kit.c2 : v);
      own(Z.HELM, mk.shell);
      own(Z.WEAR1, mk.a);
      own(Z.WEAR2, mk.b);
      own(Z.BLACK, mk.c);
      own(Z.CAGE, mk.cage);
      own(Z.LENS, mk.lamp);
    }
    // everybody's twig is his own: silver, black or team shaft, white or dark mesh
    const gk = gkTile;
    const hd = team ? this.head2 : this.head;
    const gear = !gk && hd.hc ? hd : null;
    const sv = (n * 7 + team) % 5;
    pal(Z.HEAD, gear ? gear.hc! : lum3(c2) < 0.25 ? '#e9e9e9' : c2);
    pal(Z.STRING, gear ? gear.mesh : !gk && n % 4 === 1 ? '#34363c' : '#ecebe4');
    pal(Z.SHAFT, gk || sv < 2 ? '#d9dde2' : sv < 4 ? '#24262b' : c1);
    pal(Z.TAPE, sv < 2 ? '#17181c' : white);
    let f = 0;
    if (n % 3) f |= WEAR.GUARD;
    if (n % 5 === 1) f |= WEAR.KNEE_R;
    if (n % 7 === 2) f |= WEAR.KNEE_L;
    if (n % 3 === 0 && n % 2) f |= WEAR.INK_R;
    if (n % 4 === 3) f |= WEAR.INK_L;
    if (n % 4 === 2) f |= WEAR.BAND;
    if (n % 6 === 4) f |= WEAR.TIGHTS;
    if (o.tile !== undefined && o.tile % 6 === this.caps[team]) f |= WEAR.CAP;
    const id = o.tile ?? 0;
    set(0, T.cut ?? 0, (id % 4) / 4, Math.floor(id / 4) * 0.1875, f);
    const ht = o.heat;
    set(1, ht ? ht[0] : 0, ht ? ht[1] : 0, ht ? ht[2] : 0, ht ? ht[3] : 0);
    const sw = o.sway;
    set(2, sw ? sw[0] : 0, sw ? sw[1] : 0, sw ? sw[2] : 0, o.rip ?? 0.01);
    // (a mask of his own: which picture, how shiny, and which bit of it moves)
    const kind = mk?.like ? MASKS[mk.like] : mk;
    set(3, o.alpha ?? 1, o.flash ?? 0, mk ? 20 + team + 2 * (mk.matte ? 1 : mk.id === 'bot' ? 2 : 0) + 6 * (kind!.id === 'eye' ? 1 : kind!.id === 'bot' ? 2 : kind!.id === 'jack' ? 3 : 0) : gkTile && o.bare ? 19 : T.lid ?? 0, [0.72, 1.02, 0.88, 1.12][n % 4]);
    set(4, id, team, row < 12 ? this.marks[row] : 0, gear?.glow ? 1 : 0);
    const m = o.mug;
    const beard = BEARDS[L.beard] || BEARDS[0];
    const cut = HAIRS[L.hair] || HAIRS[0];
    set(5, m ? m.open : 0, m ? m.blink : 0, m ? m.gx : 0, m ? m.gy : 0);
    set(6, beard.dark, cut.dark[0], cut.dark[1], m ? m.mad : 0.25);
    // (every third man chews a gumshield in his crew's colour; every ninth has lost a tooth)
    set(7, L.paint, n % 3 === 0 ? (lum3(c2) > 0.55 ? 2 : 1) : n % 9 === 4 ? -1 : 0, mk ? (mk.id === 'crane' ? 9 : 8) : top.pat ?? (L.eyes === 2 ? 1 : 0), top.id === 'lid' ? 0.45 : top.dark ?? (top.mesh ? 0.32 : 0));
  }

  /** Put his meshes on the list: body, stick, his head and whatever's on it. */
  private wear(c: Crew, row: number, gk: boolean, lv: number, L: Look, stick: boolean, fade = false, throws = true, solid = false, mask?: Mask, bare = false) {
    const k = gk ? 'gk' : 'sk';
    const H = bare ? headgear({ ...L, top: TOP.BARE, eyes: 0 }, false) : headgear(L, gk);
    if (mask?.on && !bare) H.on.push(mask.on);
    const near = lv ? 1 : 0;
    c.put(`${k}_body${lv}`, row, fade);
    if (stick) c.put(`stick_${k}${near}`, row, fade && !solid);
    if (H.lid) c.put(`${k}_lid${lv}`, row, fade);
    // (behind a cage the lightest face will do till he's right up close)
    if (lv || !H.lid) c.put(H.face + (H.lid && lv < 2 ? 0 : lv), row, fade);
    for (const m of H.on) c.put(m + near, row, fade);
    if (!throws) return;
    const lo = lv > 1 ? 1 : 0;
    c.cast(`${k}_body${lo}`, row);
    if (H.lid) {
      c.cast(`${k}_lid${lo}`, row);
      if (mask?.on) c.cast(mask.on + '0', row);
    } else {
      c.cast(H.face + '0', row);
      for (const m of H.on) c.cast(m + '0', row);
    }
    if (stick) c.cast(`stick_${k}0`, row);
  }

  /**
   * Sat down: on the bench or serving time in the box, elbows on the knees, stick stood up between the
   * feet. `lean` tips him forward (0 sitting back, 1 hunched); `up` gets him on his feet, cheering.
   */
  private sit(lean: number, h: number, look: number, up = 0, t = 0): Joints {
    const hop = up * Math.abs(Math.sin(t * 9)) * 0.35;
    const hipX = up * 0.9;
    const hipY = 1.78 + up * 1.6 + hop;
    const ln = lean * (1 - up);
    const C: V3 = [hipX + 0.12 + ln * 0.55, hipY + 1.95 + up * 0.15 - ln * 0.2, 0];
    const neck: V3 = [C[0] + 0.06 + ln * 0.06, C[1] + 0.1, 0];
    const head: V3 = [neck[0] + 0.12 + ln * 0.1, neck[1] + 0.68, Math.sin(look) * 0.08];
    const legs: Joints['legs'] = [-1, 1].map((sd) => {
      const hip: V3 = [hipX, hipY - 0.05, sd * 0.36];
      const ank: V3 = [1.85 - ln * 0.15 - up * 0.8, 0.41 - 0.4 * (1 - up) + hop, sd * 0.44];
      return [hip, ik(hip, ank, 1.75, 1.75, [1, 0.35, 0]), ank];
    });
    // the stick stands on its butt end; on his feet it's up over his head
    const butt: V3 = mix([1.95, -0.05, 0.62 * h], [hipX + 0.35, hipY + 2.9 + Math.sin(t * 11) * 0.3, 0.7 * h], up);
    const tip: V3 = mix([1.75 - ln * 0.1, 5.4, 1.35 * h], [hipX + 0.2, hipY + 6.2, 0.9 * h], up);
    const dn = norm(sub(tip, butt));
    const o = add(butt, sc(dn, 3.5));
    const arms: Joints['arms'] = [-1, 1].map((sd) => {
      const sh: V3 = [C[0] - 0.05, C[1] - 0.18, sd * 0.83];
      const at = add(butt, sc(dn, 2.55 + (sd * h > 0 ? 0.55 : 0)));
      const hi: V3 = sd === h ? add(butt, sc(dn, 0.6)) : [hipX + 0.4, C[1] + 1.35 + Math.sin(t * 10 + 1) * 0.4, sd * 1.25];
      const hand = mix(at, hi, up);
      return [sh, ik(sh, hand, 1.32, 1.28, mix([0.1, -0.6, sd * 0.6], [-0.3, -1, sd * 0.7], up)), hand];
    });
    let X = norm(cross(dn, [0, 0, 1]));
    let Z = norm(cross(X, dn));
    if (Z[0] < 0) {
      Z = sc(Z, -1);
      X = sc(X, -1);
    }
    return { hipY, waist: [hipX + 0.01, hipY + 0.15, 0], C, side: [0, 0, 1], neck, head, hy: look, legs, arms, st: { o, Y: dn, X, Z, butt } };
  }

  /** Squared up: gloves wherever `b` has them, left foot forward, no stick. */
  private boxer(b: Boxer, heft: number): Joints {
    const hipY = 3.45 - b.crouch * 1.1;
    const side: V3 = [Math.sin(b.tw), 0, Math.cos(b.tw)];
    const C: V3 = [b.lean, hipY + 2.12 - Math.abs(b.lean) * 0.25 - Math.abs(b.side) * 0.14, b.side];
    const hips = b.tw * 0.5;
    // the back foot stays planted when he steps in, the front one when he's knocked back
    const at = [0.55 - Math.min(0, b.step), -0.66 - Math.max(0, b.step)];
    const legs = [-1, 1].map((sg, i): [V3, V3, V3] => {
      const hip: V3 = [sg * 0.36 * Math.sin(hips), hipY, sg * 0.36 * Math.cos(hips) + b.side * 0.35];
      const foot: V3 = [at[i], 0.41, sg * (0.5 + b.crouch * 0.3)];
      return [hip, ik(hip, foot, 1.75, 1.75, [1, 0.2, sg * 0.3]), foot];
    });
    const rw = 0.9 * (1 + 0.085 * heft);
    const arm = (hand: V3, sg: number, el: number): [V3, V3, V3] => {
      const sh = add(C, add(sc(side, sg * rw * 0.92), [0, -0.16, 0]));
      const up = Math.max(0, Math.min(1, (hand[1] - sh[1] - 0.5) / 1.4));
      sh[1] += 0.13 * up;
      return [sh, ik(sh, hand, 1.32, 1.28, mix([-0.25, -1, sg * 0.3], [-0.55, 0.1, sg], el)), hand];
    };
    return {
      hipY, C, side, hips, legs,
      waist: [b.lean * 0.12, hipY + 0.12, b.side * 0.45],
      toes: [norm([0.5, -0.32, 0.04]), norm([0.4, -0.32, 0.3])],
      neck: [C[0] + 0.05, C[1] + 0.1, C[2]],
      head: [C[0] + 0.16 + b.lean * 0.2 + b.nod * 0.44, C[1] + 0.8 - Math.abs(b.nod) * 0.16, C[2] + b.tip * 0.32],
      hy: b.hy,
      arms: [arm(b.L, -1, b.eL), arm(b.R, 1, b.eR)],
      st: null,
    };
  }
  /** Whoever's got the most room, in range and with a clear lane to him, calls for it. One of them at a time, or it says nothing. */
  private calling(p: RP, s: RView['s'], v: RView): boolean {
    const C = this.caller;
    const c = v.ball.owner >= 0 ? v.P[v.ball.owner] : null;
    if (!c || c.gk || c.id === p.id || c.team !== p.team || v.replay || s.phase !== PH.PLAY || p.st !== PS.FREE) return false;
    if (Math.abs(v.t - C.look) > 0.14) {
      C.look = v.t;
      const gx = c.team === 0 ? GOAL_X : -GOAL_X;
      let best = -1;
      let most = 0;
      for (const m of v.P) {
        if (m.team !== c.team || m.id === c.id || m.gk || m.st !== PS.FREE || Math.hypot(gx - m.x, m.y) > 36 || Math.abs(m.x) > GOAL_X - 4) continue;
        const dx = m.x - c.x;
        const dy = m.y - c.y;
        const L = dx * dx + dy * dy || 1;
        let room = 14;
        let lane = 6;
        for (const q of v.P) {
          if (q.team === m.team || q.gk || q.st === PS.BOX || q.st === PS.DOWN) continue;
          const u = Math.max(0.08, Math.min(1, ((q.x - c.x) * dx + (q.y - c.y) * dy) / L));
          room = Math.min(room, Math.hypot(q.x - m.x, q.y - m.y));
          lane = Math.min(lane, Math.hypot(c.x + dx * u - q.x, c.y + dy * u - q.y));
        }
        // (once it's up it stays up, unless somebody's a good deal better off)
        const k = room + lane + (m.id === C.id ? 3 : 0);
        if (room > 6.5 && lane > 3 && k > most) [most, best] = [k, m.id];
      }
      if (best !== C.id && (best >= 0 || v.t - C.at > 0.6)) [C.id, C.at] = [best, v.t];
    }
    return C.id === p.id;
  }

  private square(g: Geo, p: RP, b: Boxer, S: number, v: RView) {
    const cr3 = this.useMdl ? this.gl.crew : null;
    const T = this.teams[p.team].roster[p.id % 6];
    const def = { ...T, look: this.brawl!.look(p.id) || T.look };
    const heft = this.heft(def, false);
    const J = this.boxer(b, heft);
    const cf = Math.cos(p.face);
    const sf = Math.sin(p.face);
    const ct = Math.cos(b.fall * 1.5);
    const st = Math.sin(b.fall * 1.5);
    const Wd = (l: V3): V3 => {
      const x = l[0] * ct - l[1] * st;
      return [x * cf - l[2] * sf, l[0] * st + l[1] * ct, x * sf + l[2] * cf];
    };
    // over he goes, on his heels; flat out he's lying on his back, not in the floor
    const q = Wd([-0.66, 0.05, 0]);
    const O: V3 = [p.x + (-0.66 * cf - q[0]) * S, (0.05 - q[1] + st * 0.66) * S, p.y + (-0.66 * sf - q[2]) * S];
    if (!cr3) {
      this.tubeMan(g, p, J, (l) => add(O, sc(Wd(l), S)), Wd, S, 1.6);
      return;
    }
    this.bones(cr3, p.id, false, J, Wd, S, O, heft, headSize(def.look, false));
    this.dress(cr3, p.id, p.team, def, { tile: p.id, flash: 0, rip: 0.03, mug: { open: b.open, blink: b.blink, gx: 0, gy: 0, mad: b.mad } });
    this.wear(cr3, p.id, false, 2, def.look, false);
    this.pocket[p.id] = [0, -50, 0];
    // whatever's been knocked off him
    this.brawl!.loose.forEach((h, i) => {
      if (h.who !== p.id) return;
      const row = 12 + this.subs.length + i;
      const a = Math.min(h.a, 7.6);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const kf = Math.cos(h.face);
      const ks = Math.sin(h.face);
      const Hd = (l: V3): V3 => {
        const x = l[0] * ca - l[1] * sa;
        return [x * kf - l[2] * ks, l[0] * sa + l[1] * ca, x * ks + l[2] * kf];
      };
      const J0 = this.boxer({ ...b, crouch: 0, lean: 0, side: 0, nod: 0, hy: 0, tip: 0, step: 0, tw: 0 }, heft);
      const m = Hd(J0.head);
      this.bones(cr3, row, false, J0, Hd, S, [h.p[0] - m[0] * S, h.p[2] - m[1] * S, h.p[1] - m[2] * S], heft, headSize(h.look, false));
      this.dress(cr3, row, p.team, { num: T.num, look: h.look }, {});
      const G3 = headgear(h.look, false);
      if (G3.lid) (cr3.put('sk_lid2', row), cr3.cast('sk_lid1', row));
      for (const n of G3.on) (cr3.put(n + '1', row), cr3.cast(n + '0', row));
    });
    void v;
  }

  /** A goalie's mask with nobody in it: coming down, or sat on his net where somebody's put it. */
  private strayAt(v: RView) {
    const Q = this.maskFly;
    if (!Q) return null;
    const p = v.P[Q.t * 6 + 5];
    if (!p || p.mk === undefined || p.mk < 0) return null;
    const def = this.teams[Q.t].roster[5];
    const S = 1.2 * def.look.build * 1.08;
    const end = Q.t ? 1 : -1;
    const q = p.mk >= PARKED ? { p: [end * (GOAL_X + 0.55), Q.f.sd * 1.35, GOAL_H + 0.9 * S] as V3, face: (Q.t ? Math.PI : 0) + Q.f.sd * 0.3, tip: 0.1, roll: 0 } : looseAt(Q.f, p.mk);
    return { Q, def, S, q };
  }
  private stray(c: Crew, row: number, v: RView) {
    const at = this.strayAt(v);
    if (!at) return 0;
    const { Q, def, S, q } = at;
    const [ca, sa] = [Math.cos(q.tip), Math.sin(q.tip)];
    const [cr, sr] = [Math.cos(q.roll), Math.sin(q.roll)];
    const [kf, ks] = [Math.cos(q.face), Math.sin(q.face)];
    const Hd = (l: V3): V3 => {
      const y0 = l[1] * cr - l[2] * sr;
      const z0 = l[1] * sr + l[2] * cr;
      const x = l[0] * ca - y0 * sa;
      return [x * kf - z0 * ks, l[0] * sa + y0 * ca, x * ks + z0 * kf];
    };
    const J = this.sit(0, 1, 0);
    // (turned about its own middle, not where his neck was)
    const m = Hd([J.head[0], J.head[1] + 0.05, J.head[2]]);
    this.bones(c, row, true, J, Hd, S, [q.p[0] - m[0] * S, q.p[2] - m[1] * S, q.p[1] - m[2] * S], this.heft(def, true), 1);
    this.dress(c, row, Q.t, def, { tile: 5 });
    const near = this.project(q.p[0], q.p[1], q.p[2], this.prj)[2] > this.H / 60 ? 1 : 0;
    c.put(`gk_lid${near ? 2 : 1}`, row);
    c.cast('gk_lid1', row);
    const on = this.maskOf(Q.t)?.on;
    if (on) {
      c.put(on + near, row);
      c.cast(on + '0', row);
    }
    return 1;
  }

  /** The benches: sat watching, out of their seats when their side scores. */
  private bench(c: Crew, v: RView, dt: number) {
    const s = v.s;
    this.subs.forEach((b, i) => {
      const row = 12 + i;
      const joy = (s.phase === PH.GOAL && v.P[s.lastScorer]?.team === b.team) || (s.phase === PH.FINAL && s.score[b.team] > s.score[1 - b.team]);
      b.up += ((joy ? 1 : 0) - b.up) * Math.min(1, dt * (joy ? 5 + (i % 4) : 2.5));
      const q = this.project(b.x, b.y, 3, this.prj);
      if (q[2] <= 0 || q[0] < -q[2] * 6 || q[0] > this.W + q[2] * 6 || q[1] < -q[2] * 6 || q[1] > this.H + q[2] * 8) return;
      // they follow the ball up and down the floor
      const bx = v.ball.x - b.x;
      const by = v.ball.y - b.y;
      const want = Math.max(-0.95, Math.min(0.95, Math.atan2(-bx * Math.sin(b.face) + by * Math.cos(b.face), bx * Math.cos(b.face) + by * Math.sin(b.face)) * 0.7 + Math.sin(v.t * 0.6 + i * 2) * 0.12));
      b.look += (want - b.look) * Math.min(1, dt * 3);
      const J = this.sit(b.lean + 0.06 * Math.sin(v.t * 0.9 + i), b.h, b.look, b.up, v.t + i * 0.7);
      this.bones(c, row, false, J, this.yaw(b.face), b.S, [b.x, 0, b.y], b.lean - 0.4, headSize(b.look3, false));
      this.dress(c, row, b.team, { num: b.num, look: b.look3 }, { rip: 0.02 * b.up, mug: { open: b.up, blink: 0, gx: 0, gy: 0, mad: 0 } });
      this.wear(c, row, false, (q[2] * 7.6) / this.H > 0.12 ? 1 : 0, b.look3, true, false, false);
    });
  }

  /** The stand-in figure of tubes and balls: WebGL1 devices, and the moment before the models arrive. */
  private tubeMan(g: Geo, p: RP, J: Joints, W: (l: V3) => V3, Wd: (l: V3) => V3, S: number, dq: number) {
    const def = this.teams[p.team].roster[p.id % 6];
    const kit = this.kits[p.team];
    const c1 = rgba(kit.c1);
    const c2 = rgba(kit.c2);
    const shorts = rgba(kit.shorts);
    const skin = rgba(SKINS[def.look.skin % 6]);
    const own = hairCol(def.num, def.look.skin % 6);
    const top = crownOf(p.mk === undefined ? def.look : { ...def.look, top: TOP.BARE }, p.gk && p.mk === undefined, kit, SKINS[def.look.skin % 6], '', this.maskOf(p.team)?.shell);
    const helmet = top ? rgba(top) : own;
    const glove = rgba(def.look.gloves === 1 ? '#f1f1f1' : def.look.gloves === 2 ? '#17181c' : kit.c2);
    const pad = rgba('#ecebe6');
    const shoe = rgba('#1b1c20');
    const tube = (a: V3, b: V3, side: V3 | null, ru0: number, rv0: number, ru1: number, rv1: number, col: RGBA, seg = 7) => g.tube(W(a), W(b), side ? Wd(side) : null, ru0 * S, rv0 * S, ru1 * S, rv1 * S, col, Math.round(seg * dq), !!side, LIT);
    const ball = (c: V3, r: number, col: RGBA) => g.ball(W(c), r * S, col, Math.round(7 * dq), Math.round(5 * dq), LIT);
    for (const [hip, knee, foot] of J.legs) {
      const mid = mix(hip, knee, 0.62);
      tube(hip, mid, null, 0.42, 0.42, 0.39, 0.39, shorts, 8);
      if (p.gk) {
        tube(mid, knee, null, 0.42, 0.42, 0.44, 0.44, pad, 8);
        tube(knee, foot, [0, 0, 1], 0.5, 0.42, 0.44, 0.36, pad, 8);
      } else {
        tube(mid, knee, null, 0.31, 0.31, 0.24, 0.24, skin, 8);
        ball(knee, 0.245, skin);
        tube(knee, foot, null, 0.26, 0.26, 0.17, 0.17, skin, 8);
      }
      tube([foot[0] - 0.18, foot[1] - 0.1, foot[2]], [foot[0] + 0.46, foot[1] - 0.16, foot[2]], [0, 1, 0], 0.22, 0.2, 0.14, 0.18, shoe, 8);
    }
    const { waist, C, side } = J;
    const deep = p.gk ? 0.68 : 0.56;
    const rw = p.gk ? 1.18 : 0.9;
    const chest = mix(waist, C, 0.72);
    tube([0, J.hipY - 0.6, 0], [0, J.hipY + 0.3, 0], [0, 0, 1], 0.76, 0.52, 0.7, 0.46, shorts, 12);
    tube(waist, chest, side, 0.68, 0.46, rw, deep, c1, 12);
    tube(chest, C, side, rw, deep, rw * 0.88, 0.48, c1, 12);
    tube(add(C, sc(side, -rw)), add(C, sc(side, rw)), [0, 1, 0], 0.28, 0.45, 0.28, 0.45, c2, 8);
    const fwd: V3 = [side[2], 0, -side[0]];
    const mid = mix(waist, C, 0.56);
    const up = norm(sub(C, waist));
    const u0 = (p.id % 4) / 4;
    const v0 = Math.floor(p.id / 4) * 0.1875;
    const at = (o: number, sx: number, sy: number): V3 => W(add(add(add(mid, sc(fwd, o)), sc(side, sx * 0.6)), sc(up, sy * 0.5)));
    for (const f of [-1, 1]) g.quad(at(f * (deep + 0.03), f, 1), at(f * (deep + 0.03), -f, 1), at(f * (deep + 0.03), -f, -1), at(f * (deep + 0.03), f, -1), [1, 1, 1, 1], LIT, [u0, v0, u0 + 0.25, v0 + 0.1875], Wd(sc(fwd, f)));
    tube(J.neck, J.head, null, 0.22, 0.22, 0.22, 0.22, skin, 6);
    ball(add(J.head, [0.08, -0.05, 0]), 0.4 * this.headK, skin);
    g.ball(W(add(J.head, [-0.05, 0.08, 0])), 0.51 * S * this.headK, helmet, Math.round(10 * dq), Math.round(7 * dq), LIT);
    for (const [sh, el, hand] of J.arms) {
      tube(sh, el, null, 0.29, 0.29, 0.25, 0.25, c1, 8);
      ball(el, 0.24, skin);
      tube(el, hand, null, 0.22, 0.22, 0.24, 0.24, skin, 8);
      ball(hand, 0.31, glove);
    }
    if (J.st) {
      const { o, X, Y, butt } = J.st;
      const hl = p.gk ? 1.3 : 1;
      const w = p.gk ? 0.72 : 0.4;
      tube(butt, o, null, 0.075, 0.075, 0.075, 0.075, rgba('#d9dde2'), 6);
      const tip = add(o, sc(Y, hl));
      const [ml, mr] = [-1, 1].map((k) => add(add(o, sc(Y, hl * 0.55)), sc(X, k * w * 0.85)));
      const [tl, tr] = [-1, 1].map((k) => add(tip, sc(X, k * w)));
      for (const [a, b] of [[o, ml], [ml, tl], [o, mr], [mr, tr], [tl, tr]] as [V3, V3][]) tube(a, b, null, 0.065, 0.065, 0.065, 0.065, c2, 4);
      g.quad(W(o), W(ml), W(tl), W(tip), pad, LIT);
      g.quad(W(o), W(tip), W(tr), W(mr), pad, LIT);
    }
  }

  /** Rotation about the vertical for a player or prop facing `face` (sim radians). */
  private yaw(face: number) {
    const cf = Math.cos(face);
    const sf = Math.sin(face);
    return (l: V3): V3 => [l[0] * cf - l[2] * sf, l[1], l[0] * sf + l[2] * cf];
  }

  /** A rigid prop on the floor at (x, y), its local x pointing along `face`. */
  private prop(g: Geo, mesh: SkinMesh | undefined, x: number, y: number, face: number, cols: RGBA[], k = 1, glow = -1, z = 0, mats = PROP_MAT) {
    if (!mesh) return;
    this.rigid(g, mesh, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], this.yaw(face), k, [x, z, y], cols, glow, mats);
  }

  /** Live shot-clock digits: red seven-segment bars on the housing's face, unlit segments faintly there. */
  private clockDigits(r: Geo, sd: number, y0: number, sc: number, live: boolean) {
    const n = Math.max(0, Math.min(99, Math.ceil(sc - 0.001)));
    const x = sd * (HL - CLOCK_FACE);
    const h0 = CLOCK_Z + 1.8;
    const late = live && n <= 5 && n > 0;
    const on: RGBA = late && Math.sin(performance.now() / 90) > 0 ? [1, 0.55, 0.2, 1] : [1, 0.14, 0.06, 1];
    const off: RGBA = [0.17, 0.035, 0.03, 1];
    const w = 0.34;
    const hh = 0.6;
    const t = 0.065;
    for (let k = 0; k < 2; k++) {
      // tens on the left as you look at it from the floor; no leading zero
      const dgt = k === 0 ? Math.floor(n / 10) : n % 10;
      const mask = k === 0 && dgt === 0 ? 0 : SEG[dgt];
      const yc = y0 + sd * (k === 0 ? -0.45 : 0.45);
      const L = yc - sd * (w - t);
      const Rr = yc + sd * (w - t);
      // a b c d e f g
      const segs: [number, number, number, number][] = [
        [h0 + hh - t, yc, t, w - t * 1.5],
        [h0 + hh / 2, Rr, hh / 2 - t * 1.5, t],
        [h0 - hh / 2, Rr, hh / 2 - t * 1.5, t],
        [h0 - hh + t, yc, t, w - t * 1.5],
        [h0 - hh / 2, L, hh / 2 - t * 1.5, t],
        [h0 + hh / 2, L, hh / 2 - t * 1.5, t],
        [h0, yc, t, w - t * 1.5],
      ];
      for (let i = 0; i < 7; i++) {
        const [hz, yy, hy, hw] = segs[i];
        r.abox(G(x, yy, hz), 0.03, hy, hw, mask & (1 << i) ? on : off, UNLIT);
      }
    }
  }

  /** A model placed by a frame in local space: o + X*x + Y*y + Z*z. `glow`: a zone that gives off light (lamp glass). */
  private rigid(g: Geo, mesh: SkinMesh, o: V3, X: V3, Y: V3, Z: V3, Wd: (l: V3) => V3, S: number, O: V3, cols: RGBA[], glow = -1, mats = PROP_MAT) {
    if (g.full(mesh.nv, mesh.ni)) return;
    const bm = this.bm;
    const ax = [Wd(X), Wd(Y), Wd(Z)];
    const ln = ax.map((a) => len(a) || 1);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        bm[i * 3 + j] = S * ax[j][i];
        bm[12 + i * 3 + j] = ax[j][i] / ln[j];
      }
    const wo = Wd(o);
    for (let i = 0; i < 3; i++) bm[9 + i] = S * wo[i] + O[i];
    const base = g.nv;
    const V = g.v;
    const { pos, nrm, zone, ao } = mesh;
    for (let i = 0; i < mesh.nv; i++) {
      const px = pos[i * 3];
      const py = pos[i * 3 + 1];
      const pz = pos[i * 3 + 2];
      const nx = nrm[i * 3];
      const ny = nrm[i * 3 + 1];
      const nz = nrm[i * 3 + 2];
      const NX = bm[12] * nx + bm[13] * ny + bm[14] * nz;
      const NY = bm[15] * nx + bm[16] * ny + bm[17] * nz;
      const NZ = bm[18] * nx + bm[19] * ny + bm[20] * nz;
      const nl = 1 / (Math.sqrt(NX * NX + NY * NY + NZ * NZ) || 1);
      const zi = zone[i];
      const col = cols[zi];
      const o = (base + i) * FL;
      V[o] = bm[0] * px + bm[1] * py + bm[2] * pz + bm[9];
      V[o + 1] = bm[3] * px + bm[4] * py + bm[5] * pz + bm[10];
      V[o + 2] = bm[6] * px + bm[7] * py + bm[8] * pz + bm[11];
      V[o + 3] = NX * nl;
      V[o + 4] = NY * nl;
      V[o + 5] = NZ * nl;
      V[o + 6] = -1;
      V[o + 7] = -1;
      V[o + 8] = col[0];
      V[o + 9] = col[1];
      V[o + 10] = col[2];
      V[o + 11] = col[3];
      V[o + 12] = zi === glow ? GLOW : mats[zi] ?? LIT;
      V[o + 13] = ao[i];

    }
    g.nv += mesh.nv;
    const I = g.i;
    for (let j = 0; j < mesh.ni; j++) I[g.ni + j] = base + mesh.idx[j];
    g.ni += mesh.ni;
  }

  /** In the studio: every picture taken in there has the same light on it, whatever floor's up behind the page. */
  private inStudio(gl: GL3, team: number, t: number) {
    const c = rgba(this.kits[team].c1);
    gl.face = 0.85;
    gl.meter = 1;
    gl.begin(this.vp, studioLight([c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2]), { t, hype: 0, clear: [0, 0, 0], clearA: 0, eye: this.eye });
  }

  /** Soft dark patch under a player so he sits on the floor. */
  private blob(g: Geo, x: number, y: number, rad: number, a: number) {
    const n = 14;
    const ci = g.vert(G(x, y, 0.05), [0, 1, 0], -1, -1, [0, 0, 0, a], UNLIT);
    const first = g.nv;
    for (let i = 0; i <= n; i++) {
      const an = (i / n) * Math.PI * 2;
      g.vert(G(x + Math.cos(an) * rad, y + Math.sin(an) * rad, 0.05), [0, 1, 0], -1, -1, [0, 0, 0, 0], UNLIT);
    }
    for (let i = 0; i < n; i++) g.tri(ci, first + i, first + i + 1);
  }

  /** A man's shadow, near enough, where there's no chip to work out a real one: long and soft, away from the light. */
  private smear(g: Geo, x: number, y: number, a: number) {
    const L = this.li.L;
    const dx = (-L[0] / L[1]) * 5.6;
    const dy = (-L[2] / L[1]) * 5.6;
    const d = Math.hypot(dx, dy) || 1;
    const half = d / 2 + 1.1;
    const n = 18;
    const put = (u: number, w: number, al: number) => g.vert(G(x + dx / 2 + (dx * u - dy * w) / d, y + dy / 2 + (dy * u + dx * w) / d, 0.045), [0, 1, 0], -1, -1, [0.02, 0.02, 0.05, al], UNLIT);
    const mid = put(0, 0, a);
    const first = g.nv;
    for (let i = 0; i <= n; i++) {
      const an = (i / n) * Math.PI * 2;
      put(Math.cos(an) * half * 0.72, Math.sin(an) * 0.75, a * 0.9);
      put(Math.cos(an) * half * 1.12, Math.sin(an) * 1.5, 0);
    }
    for (let i = 0; i < n; i++) {
      const o = first + i * 2;
      g.tri(mid, o, o + 2);
      g.tri(o, o + 1, o + 3);
      g.tri(o, o + 3, o + 2);
    }
  }

  private ring(g: Geo, x: number, y: number, r0: number, r1: number, col: RGBA, a0 = 0, a1 = Math.PI * 2) {
    const n = Math.max(3, Math.ceil((28 * Math.abs(a1 - a0)) / (Math.PI * 2)));
    const base = g.nv;
    for (let i = 0; i <= n; i++) {
      const an = a0 + ((a1 - a0) * i) / n;
      const c = Math.cos(an);
      const s = Math.sin(an);
      g.vert(G(x + c * r0, y + s * r0, 0.06), [0, 1, 0], -1, -1, col, UNLIT);
      g.vert(G(x + c * r1, y + s * r1, 0.06), [0, 1, 0], -1, -1, col, UNLIT);
    }
    for (let i = 0; i < n; i++) {
      const o = base + i * 2;
      g.tri(o, o + 1, o + 3);
      g.tri(o, o + 3, o + 2);
    }
  }

  // ------------------------------------------------------------ frame

  /** One player alone on a clear background, framed head to toe (or from the chest up): the crew screen's portraits. */
  studio(p: RP, v: RView, w: number, h: number, shot: Shot, act?: Act) {
    const gl = this.gl;
    if (p.gk) this.paintMasks();
    const g = this.gDyn;
    g.reset();
    gl.crew?.clear();
    this.W = w;
    this.H = h;
    const def = this.teams[p.team].roster[p.id % 6];
    const S = 1.2 * def.look.build * (p.gk ? 1.08 : 1);
    // how high up him it looks, how far back it stands, how far above that the camera is
    const [at, far, up] = { body: [3.86, 20, 1.6], bust: [5.0, 13.3, 0.6], fight: [5.15, 13.6, -2.2], shirt: [4.12, 8.7, 0.5], lid: [6.02, 5.3, 0.9], mask: [6.51, 4.56, 0.44], mug: [6.36, 5.3, 0.3], glare: [6.12, 5.0, -0.7] }[shot];
    if (act) return this.action(g, p, v, w, h, S, act);
    const hi = shot === 'mug' && !p.gk ? TOPS[def.look.top]?.high ?? 0 : 0;
    const ty = (at + hi * 0.42) * S;
    const dist = (far + hi * 1.6) * S * (p.gk ? 1.08 : 1);
    this.look = [0, ty, 0];
    this.eye = [Math.cos(0.15) * dist, ty + up, Math.sin(0.15) * dist];
    this.vp = mmul(perspective(0.42, w / h, 1, 200), lookAt(this.eye, this.look, [0, 1, 0]));
    // looking you in the eye
    const cross = shot === 'fight' || shot === 'glare';
    this.sat = { open: cross ? 0.3 : 0, blink: 0, gx: Math.max(-0.34, Math.min(0.34, Math.sin(0.15 - p.face) * 0.8)), gy: 0, mad: cross ? 1 : 0.35 };
    // (one scene does the whole rail: nothing carries over from the last picture)
    this.pose[p.id].init = false;
    this.plain3 = shot === 'mask' || (!p.gk && (shot === 'mug' || shot === 'lid' || shot === 'glare'));
    this.figure(g, p, v, 0);
    this.plain3 = false;
    this.sat = null;
    gl.upload(this.dyn, g);
    if (gl.crew) {
      gl.crew.ink = this.atlas;
      gl.crew.masks = this.maskTex;
      gl.crew.upload(p.id + 1);
    }
    this.inStudio(gl, p.team, v.t);
    gl.rim(1);
    gl.draw(this.dyn);
    gl.rim(0);
    gl.men();
  }

  private action(g: Geo, p: RP, v: RView, w: number, h: number, S: number, act: Act) {
    const gl = this.gl;
    const [at, far, up] = act.cam;
    const dist = far * S;
    const ty = at * S;
    this.look = [0, ty, 0];
    this.eye = [Math.cos(0.15) * dist, ty + up, Math.sin(0.15) * dist];
    const pr = perspective(0.42, w / h, 1, 200);
    if (act.to) {
      pr[8] -= act.to[0];
      pr[9] -= act.to[1];
    }
    this.vp = mmul(pr, lookAt(this.eye, this.look, [0, 1, 0]));
    this.sat = { open: act.open ?? 0.35, blink: 0, gx: Math.max(-0.34, Math.min(0.34, Math.sin(0.15 - p.face) * 0.8)), gy: 0, mad: act.mad ?? 0.7 };
    if (act.look) [v.ball.x, v.ball.y, v.ball.z] = act.look;
    // let him settle into it (he eases from one thing to the next), then the picture
    p.sk ??= 0;
    this.pose[p.id].init = false;
    this.celAt[p.id] = v.t - 0.6;
    this.styles = { [p.id]: act.glee ?? 0 } as unknown as number[];
    if (act.run) {
      p.vx = Math.cos(p.face) * act.run;
      p.vy = Math.sin(p.face) * act.run;
    }
    for (let i = 0; i < 9; i++) {
      this.figure(g, p, v, i < 8 ? 0.1 : 0);
      if (i === 8) break;
      g.reset();
      gl.crew?.clear();
      if (act.ph !== undefined) this.gph[p.id] = act.ph;
      if (act.roll !== undefined) this.pose[p.id].roll = act.roll;
    }
    this.sat = null;
    this.pose[p.id].init = this.pose[p.id].flat = false;
    this.pose[p.id].tilt = this.pose[p.id].piv = this.pose[p.id].fly = this.pose[p.id].roll = 0;
    gl.upload(this.dyn, g);
    if (gl.crew) {
      gl.crew.ink = this.atlas;
      gl.crew.masks = this.maskTex;
      gl.crew.upload(p.id + 1);
    }
    this.inStudio(gl, p.team, v.t);
    gl.rim(1);
    gl.draw(this.dyn);
    gl.rim(0);
    gl.men();
  }

  /** What the stands are doing: who's up, what they're watching, and the wave. */
  private mood(v: RView, dt: number): Mood {
    const { fx, loud } = this;
    const s = v.s;
    // the last minute of a close one: nobody can sit down
    const late = s.phase === PH.PLAY && !this.demo && s.q >= 3 && s.clock < 40 && Math.abs(s.score[0] - s.score[1]) < 2;
    const base = late ? 0.52 : this.arena.party ? 0.36 : 0.05;
    for (const t of [0, 1, 2] as const) {
      const glum = t === 2 ? 0 : fx.glum[t];
      const to = Math.min(1, Math.max(base * (1 - glum), fx.cheer[t], fx.hype * 0.52 * (1 - glum)));
      // up in a flash, down in their own time
      loud[t] += (to - loud[t]) * (1 - Math.exp(-dt * (to > loud[t] ? 7 : 1.3)));
    }
    const wave = s.phase === PH.QEND && !this.demo;
    if (wave || this.lapA > 0.01) this.lap += dt * 0.24;
    this.lapA = Math.max(0, Math.min(1, this.lapA + (wave ? dt * 2 : -dt * 1.5)));
    if (!this.lapA) this.lap = 0.1;
    const m = this.star >= 0 && v.mode === 3 ? v.P[this.star] : null;
    return { up: loud, ball: m ? [m.x, 4, m.y, 0.8] : [s.ball.x, s.ball.z, s.ball.y, 0.85], wave: [this.lap, this.lapA], head: this.headK };
  }

  draw(v: RView, dt: number, ex: Extra) {
    const gl = this.gl;
    if (gl.lost) return;
    if (this.dusk) this.sink(dt);
    v = this.incoming(v, dt);
    const g = this.gDyn;
    g.reset();
    this.gPrize?.reset();
    gl.crew?.clear();
    const gh = this.gGhost;
    gh.reset();
    // a body right under the lens goes see-through in the follow cameras, if there's something behind him you need to see
    const follow = v.mode === 0 || v.mode === 1 || v.mode === 4 || v.mode === 5;
    const need: number[][] = [];
    if (follow && v.mode !== 5) {
      for (const id of [ex.ctrl, ex.passTo, v.ball.owner]) if (v.P[id]) need.push([...this.project(v.P[id].x, v.P[id].y, 3, this.prj)]);
      need.push([...this.project(v.ball.x, v.ball.y, v.ball.z, this.prj)]);
    }
    const close = v.mode === 2 || v.mode === 3;
    const star = v.on ?? v.s.lastScorer;
    // somebody's gone off: the whole night heats up with them
    const fired = v.s.cfg?.house?.rage ? 0 : Math.max(0, ...[0, 1].map((t) => (v.s.gritT?.[t] > 0 ? (v.s.rage?.[t] ? 1 : 0.35) : 0)));
    gl.hot += (fired - gl.hot) * Math.min(1, dt * 7);
    this.men = v.P;
    // (a cut: whoever's in the way of this one was never there, and whoever isn't was there all along)
    const cutTo = Math.hypot(this.eye[0] - this.eyeWas[0], this.eye[1] - this.eyeWas[1], this.eye[2] - this.eyeWas[2]) > 7;
    this.eyeWas = [...this.eye] as V3;
    // what the close cameras are there to show: the scorer, and the spot they're looking at
    const seen: [number, number][] = [];
    if (close && !this.camOverride) {
      const at = (x: number, y: number, z: number) => {
        const q = this.project(x, y, z, this.prj);
        if (q[2] > 0) seen.push([q[0], q[2]]);
      };
      if (v.P[star]) at(v.P[star].x, v.P[star].y, 3);
      at(this.look[0], this.look[2], this.look[1]);
    }
    // (between quarters his own lot can stand where they like round him, as long as it isn't in front of him)
    const rest = v.mode === 3 && v.s.phase === PH.QEND;
    for (const p of v.P) {
      if (this.stage && this.due) {
        this.ghA[p.id] = 0;
        continue;
      }
      let want = 1;
      if ((follow || close) && !this.camOverride && (close || (p.id !== ex.ctrl && p.id !== ex.passTo)) && (p.id !== v.ball.owner || rest) && p.st !== PS.BOX && !(close && p.id === star)) {
        const q = this.project(p.x, p.y, 3, this.prj);
        if (q[2] > 0) {
          const big = (q[2] * 6) / this.H; // body height as a share of the screen
          const low = q[1] / this.H;
          // (never the goalie: he's the one to beat)
          if (v.mode === 5) want = big > 0.2 && low > 0.45 && !p.gk && p.id !== star ? 0.14 : 1;
          else if (follow) {
            let hides = 0;
            for (const n of need) if (n[2] > 0 && q[2] > n[2] * 1.02) hides = Math.max(hides, 1 - Math.max(0, Math.min(1, (Math.max(Math.abs(q[0] - n[0]) / 1.5, Math.abs(q[1] - n[1]) / 3.1) / q[2] - 1) / 0.5)));
            want = 1 - Math.max(0, Math.min(1, (big - 0.1) / 0.07)) * hides * 0.5;
          }
          else {
            // low replay / goal cameras: only a man standing in the way fades, and then he really goes
            let cover = big > 1.6 ? 1 : 0;
            for (const [sx, sk] of seen) if (q[2] > sk * 1.12) cover = Math.max(cover, 1 - Math.max(0, Math.min(1, (Math.abs(q[0] - sx) / q[2] - 1.3) / 0.7)));
            want = 1 - Math.max(0, Math.min(1, (big - 0.3) / 0.15)) * cover * (p.gk ? 0.42 : 0.84);
            // it's not the other lot's party: anyone of theirs nearer the lens than the scorer clears right out as it gets to him
            // (from up in the stands they're just men with their heads down, and that's part of it)
            if (v.mode === 3 && star >= 0 && p.team !== (star < 6 ? 0 : 1) && seen.length) {
              if (v.s.phase === PH.FINAL) want = q[2] > seen[0][1] * 0.94 ? 0 : want;
              else if (q[2] > seen[0][1] * 1.08) want = Math.min(want, big > 0.3 ? 0 : 1);
            }
            // and in a clip nobody at all gets between him and the lens
            // (somebody right up against it fills the picture however faint he is)
            if (big > 1.15) want = 0;
            // (nor on his way past it to join in)
            if (v.mode === 3 && seen.length && q[2] > seen[0][1] * 1.2) want *= 1 - Math.max(0, Math.min(1, (big - 0.8) / 0.2));
            // (and there's nothing to see of anybody else while a goalie's looking for his mask)
            if (rest && seen.length) want = q[2] > seen[0][1] * (p.team === (star < 6 ? 0 : 1) ? 1.4 : 1.04) || (q[2] > seen[0][1] * 1.05 && Math.abs(q[0] - seen[0][0]) / q[2] < 1.7) ? 0 : 1;
            else if (v.on !== undefined && seen.length && q[2] > seen[0][1] * 1.04) want = 0;
            if (this.shot && !rest && v.mode === 3 && seen.length && q[2] > seen[0][1] * 1.03 && Math.abs(q[0] - seen[0][0]) / q[2] < 2.6) want = 0;
          }
        }
      }
      // nothing can touch him: you can see it in him
      const q0 = v.replay ? null : v.s.P[p.id];
      if (q0 && q0.gho > 0.08 && v.s.phase === PH.PLAY && q0.st !== PS.DODGE && !p.gk) want = Math.min(want, 0.46 + 0.12 * Math.sin(v.t * 11 + p.id));
      // BARRAGE: you're looking over his shoulder, and he's not to be in the way of what's coming at him
      if (this.front && p.id === ME) want = this.front.R.over || this.front.face ? 1 : 0.52;
      const a = cutTo ? want : (this.ghA[p.id] ??= 1);
      this.ghA[p.id] = a + (want - a) * Math.min(1, dt * (want ? 8 : 20));
      const al = this.ghA[p.id];
      if (al < 0.03) continue;
      this.figure(al < 0.97 && !gh.full(6000, 18000) ? gh : g, p, v, dt, al < 0.97 ? al : 1);
    }
    if (gl.crew && this.useMdl) {
      this.bench(gl.crew, v, dt);
      gl.crew.ink = this.atlas;
      gl.crew.masks = this.maskTex;
      const row = 12 + this.subs.length + (this.brawl?.loose.length || 0);
      gl.crew.upload(row + this.stray(gl.crew, row, v));
    } else {
      // (the stand-ins' is a ball with a dark front to it, the way they wear it)
      const at = this.strayAt(v);
      if (at) {
        const { p: m, face, tip } = at.q;
        const k = 0.2 * at.S * Math.cos(tip);
        g.ball(G(m[0], m[1], m[2]), 0.54 * at.S, rgba(this.maskOf(at.Q.t)?.shell || this.kits[at.Q.t].c1), 10, 7, LIT);
        g.ball(G(m[0] + Math.cos(face) * k, m[1] + Math.sin(face) * k, m[2] + 0.2 * at.S * Math.sin(tip)), 0.42 * at.S, rgba('#1d1f25'), 8, 6, LIT);
      }
    }
    gl.upload(this.ghostB, gh);
    const b = v.ball;
    // from the stands the ball is drawn oversized so you never lose it; down at floor level it's its real size
    const bs = Math.max(0.27, Math.min(0.5, 0.62 - (this.project(b.x, b.y, b.z, this.prj)[2] / this.H) * 5.5));
    const hB = v.s.cfg?.house;
    const fr = this.front;
    if (fr) {
      fr.balls(g, v.t, this.plainBall);
      if (fr.held) g.ball(this.pocket[ME], 0.28, rgba(fr.held > 1 ? GOLD : this.plainBall), 14, 9, UNLIT);
      const m = this.mdl?.m.prop_bottle;
      // (the light's behind them, and they're the thing to keep an eye on: they get more than their share of it)
      const c1: RGBA = [1.12, 1.62, 0.1, 1];
      const cols: RGBA[] = [c1, c1, c1, [1.3, 1.36, 1.3, 1], [0.12, 0.14, 0.16, 1], c1, c1];
      for (const [o, X, Y, Z] of fr.stood()) {
        if (m) this.rigid(g, m, [0, 0, 0], X, Y, Z, (l) => l, 1, o, cols);
        else plainBottle(g, o, X, Y, c1);
      }
    } else if (b.mode !== BM.HELD && hB && (hB.fuse || (hB.ball ?? 1) > 1.5)) {
      // rolled by how far it's actually moved, so it turns the right way in replays too
      const w = this.ballWas;
      const dx = b.x - w[0];
      const dy = b.y - w[1];
      if (dt > 0 && Math.hypot(dx, dy) < 6) this.spin.roll(dx / dt, dy / dt, bs * (hB.ball ?? 1), dt);
      this.ballWas = [b.x, b.y];
      this.sillyBall(g, G(b.x, b.y, Math.max(bs * (hB.ball ?? 1.7) * 0.95, b.z)), v, bs, close);
    } else if (b.mode !== BM.HELD) {
      const at = G(b.x, b.y, Math.max(bs * 0.84, b.z));
      const plain = this.plainBall;
      if (this.ball.id === 'std' || v.s.gold || b.hot) g.ball(at, bs, rgba(v.s.gold ? GOLD : b.hot ? '#ffb020' : plain), 8, 5, b.hot || v.s.gold || plain === SNOW_BALL || (b.mode === BM.LOOSE && !v.replay) ? UNLIT : LIT);
      else {
        const w = this.ballWas;
        if (dt > 0 && Math.hypot(b.x - w[0], b.y - w[1]) < 6) this.spin.roll((b.x - w[0]) / dt, (b.y - w[1]) / dt, bs * 2, dt);
        this.ballWas = [b.x, b.y];
        paintBall(g, at, bs, this.ball, this.spin, v.t, close ? 2 : 1, 1.15);
      }
    }
    if (this.float) paintBall(g, G(this.float.x, this.float.y, this.float.z), this.float.r, this.ball, this.spin, v.t, 7);
    gl.upload(this.dyn, g);
    if (this.prizeB) gl.upload(this.prizeB, this.gPrize!);
    else if (this.gPrize) this.prizeB = gl.batch(this.gPrize, null, true);

    const r = this.gRing;
    r.reset();
    {
      // straight-down shadow under a ball in the air: reads height on lobs and bounces
      const bb = v.ball;
      if (fr) {
        for (const q of fr.fly) this.blob(r, q.at[0], q.at[2], 0.8 + Math.min(1, q.at[1] / 14) * 0.5, 0.5 * (1 - Math.min(1, q.at[1] / 14) * 0.6));
        // and whoever's next
        for (const q of fr.R.rings) {
          if (q.from) continue;
          const m = v.P[q.by];
          const k = Math.max(0, Math.min(1, (q.rel - fr.R.t) / Math.max(0.1, q.rel - q.tell)));
          const c = q.hot ? '#ff3a1e' : q.gold ? GOLD : '#ffffff';
          this.pool(r, m.x, m.y, 5.5, rgba(c, 0.3 * (1 - k)));
          this.ring(r, m.x, m.y, 2.3 + k * 4, 2.75 + k * 4, rgba(c, 0.95 * (1 - k * 0.6)));
        }
      } else if (bb.mode !== BM.HELD && bb.z > 0.5) {
        const hz = Math.min(1, bb.z / 14);
        this.blob(r, bb.x, bb.y, 0.95 + hz * 0.5, 0.5 * (1 - hz * 0.6));
      }
      // a gold ball (3 ON 3) throws a warm halo wherever it goes, so you can follow it from anywhere
      if (v.s.gold) {
        const pu = 0.5 + 0.5 * Math.sin(v.t * 7);
        this.ring(r, bb.x, bb.y, 0.9, 1.7 + pu * 0.5, rgba(GOLD, 0.35 + pu * 0.2));
      }
    }
    for (const q of this.slicks) slick(r, q, v.t, this.eye, 1 - this.arena.dark * 0.4);
    for (const q of this.fx.splats) splat(r, q);
    // where hot potatoes have gone off
    for (const q of this.scorch) {
      const k = Math.max(0, Math.min(1, (26 - (this.time - q.t)) / 6));
      if (k <= 0) continue;
      this.ring(r, q.x, q.y, 0, 3.4, [0.03, 0.025, 0.02, 0.62 * k]);
      for (let i = 0; i < 9; i++) {
        const a = q.a + i * 0.698;
        this.ring(r, q.x, q.y, 3.4, 4.6 + ((i * 7) % 4) * 0.7, [0.03, 0.025, 0.02, 0.5 * k], a, a + 0.34);
      }
    }
    // the fuse, burning down round whoever has it
    const H = v.s.cfg?.house;
    if (H?.fuse && v.s.fuse && !v.replay && v.s.phase === PH.PLAY) {
      const f = Math.max(0, v.s.fuse.t / H.fuse);
      const hot = v.s.fuse.t < 2;
      const pu = hot ? 0.5 + 0.5 * Math.sin(v.t * 24) : 0;
      const at = v.ball.owner >= 0 && v.P[v.ball.owner] ? v.P[v.ball.owner] : v.ball;
      this.ring(r, at.x, at.y, 3.7, 4.5 + pu * 0.5, [0.05, 0.05, 0.06, 0.55]);
      this.ring(r, at.x, at.y, 3.75, 4.45 + pu * 0.5, hot ? [1, 0.25 + pu * 0.5, 0.12, 1] : [1, 0.68, 0.16, 0.95], -Math.PI * f, Math.PI * f);
    }
    const calm = v.calm || 0;
    for (const [x, y, k] of this.monthly?.feet() || []) this.blob(r, x, y, k, 0.62);
    if (this.monthly && this.loot)
      for (const d of this.loot) {
        if (d.who >= 0) continue;
        const near = Math.max(0, 1 - d.z / 7);
        this.blob(r, d.x, d.y, 1.5, 0.5 * near);
        if (d.z > 1.5) continue;
        // how long it's got left, round it: only yours to begin with, anybody's when it goes white
        const f = Math.max(0, 1 - d.t / LOOT_T);
        const c = d.t < LOOT_THEIRS ? rgba(signCol(this.monthly.month), 0.95) : rgba('#ffffff', 0.7);
        const pu = 0.12 * Math.sin(v.t * 6 + d.f);
        this.ring(r, d.x, d.y, 1.75 + pu, 2.1 + pu, [c[0], c[1], c[2], 0.2]);
        this.ring(r, d.x, d.y, 1.75 + pu, 2.1 + pu, c, -Math.PI / 2 - Math.PI * f, -Math.PI / 2 + Math.PI * f);
      }
    for (const p of v.P) {
      if (p.st === PS.BOX) continue;
      const al = this.ghA[p.id] ?? 1;
      // (see-through he keeps what's round his feet; on his way out of the picture he takes it with him)
      const on = Math.min(1, al * 2);
      this.blob(r, p.x, p.y, 2.6, 0.42 * al);
      if (this.gl.footless) this.smear(r, p.x, p.y, (0.46 - this.arena.dark * 0.16) * al);
      if (v.s.gritT[p.team] > 0 && calm < 0.98) {
        const rg = !!v.s.rage?.[p.team];
        const pu = 0.5 + 0.5 * Math.sin(v.t * (rg ? 14 : 10) + p.id);
        this.pool(r, p.x, p.y, (rg ? 6 : 4.4) + pu * 0.7, rgba(rg ? '#ff3a10' : '#ff8a1a', ((rg ? 0.42 : 0.26) + pu * 0.1) * on));
        this.ring(r, p.x, p.y, 2.0, rg ? 2.5 : 2.35, rgba(rg ? '#ff2410' : '#ff8a1a', (0.7 + pu * 0.25) * on));
      }
      const mods = v.replay || calm > 0.97 ? null : v.s.cfg?.mods;
      if (mods && !p.gk) {
        // THE OUTLET: everybody's got the green light. WHITEOUT: and everybody's feet are freezing
        const go = v.s.ol?.[p.team] || 0;
        const ice = mods[1 - p.team].chill * Math.min(5, v.s.gn[1 - p.team]);
        if (go > 0) this.ring(r, p.x, p.y, 2.1, 2.9 + 0.4 * Math.sin(v.t * 12 + p.id), rgba('#2bff7a', Math.min(1, go) * 0.6));
        if (ice > 0) this.ring(r, p.x, p.y, 0.2, 2.3 + ice * 3, rgba('#a8e4ff', 0.2 + ice * 1.4));
      }
      if (calm < 0.98) this.ring(r, p.x, p.y, 1.75, 2.1, rgba(this.kits[p.team].c1, 0.75 * (1 - calm) * on));
      // signature trait at work: notches in its colour turning round him (a whole ring in blue would be "pass it here")
      const sp = v.replay ? null : v.s.P[p.id];
      if (sp?.tr && traitLive(v.s, sp)) {
        const pu = 0.5 + 0.5 * Math.sin(v.t * 12 + p.id);
        const c = rgba(TRAITS[sp.tr].color, 0.6 + pu * 0.35);
        // (outside whatever else he's got round his feet)
        const r0 = p.id === ex.ctrl ? 3.55 : p.id === v.ball.owner || p.id === ex.passTo ? 3.05 : 2.25;
        for (let k = 0; k < 8; k++) {
          const a0 = v.t * 2 + (k * Math.PI) / 4;
          this.ring(r, p.x, p.y, r0, r0 + 0.45 + pu * 0.25, c, a0, a0 + 0.3);
        }
      }
    }
    if (ex.ctrl >= 0 && v.P[ex.ctrl] && calm < 0.95) {
      const p = v.P[ex.ctrl];
      const pulse = 1 + Math.sin(v.t * 8) * 0.05;
      this.ring(r, p.x, p.y, 2.35 * pulse, 2.95 * pulse, [1, 1, 1, 0.95 * (1 - calm)]);
      this.ring(r, p.x, p.y, 3.05 * pulse, 3.4 * pulse, rgba(p.stam > 0.25 ? '#ffe14a' : '#ff4a3a', 0.95 * (1 - calm)), -Math.PI * p.stam, Math.PI * p.stam);
    }
    // on defence, the man with the ball wears a spinning red target
    const bo = v.ball.owner;
    if (ex.ctrl >= 0 && bo >= 0 && v.ball.mode === BM.HELD && v.P[bo] && v.P[bo].team !== v.P[ex.ctrl].team) {
      const p = v.P[bo];
      const sp = v.t * 2.4;
      for (let k = 0; k < 3; k++) {
        const a0 = sp + (k * Math.PI * 2) / 3;
        this.ring(r, p.x, p.y, 2.45, 2.95, rgba('#ff4a3a', 0.9), a0, a0 + 1.35);
      }
    }
    if (ex.passTo >= 0 && v.P[ex.passTo]) {
      const p = v.P[ex.passTo];
      this.ring(r, p.x, p.y, 2.3, 2.8, rgba(tooFarBack(v.s, p) ? '#ff5a48' : '#3cf0ff', 0.9));
    }
    if ((ex.snap ?? -1) >= 0 && (ex.snapOn ?? -1) >= 0) {
      // a pass on the way (or one of theirs winding up): a ring closes on him, and the moment to hit it is when it gets there
      const p = v.P[ex.snapOn!];
      const now = ex.snap! < SNAP && ex.foe !== 1;
      const R = 2.1 + Math.min(1.2, ex.snap!) * 9;
      const a = Math.min(1, (1.2 - Math.min(1.2, ex.snap!)) * 4) * (ex.foe === 1 ? 0.6 : 1);
      this.ring(r, p.x, p.y, 1.75, now ? 2.35 : 2, rgba(now ? '#8dffb0' : '#ffffff', now ? 0.95 : 0.5 * a));
      this.ring(r, p.x, p.y, R, R + (now ? 0.75 : 0.5), rgba(now ? '#2bff7a' : ex.foe ? '#ff6a3a' : '#3cf0ff', (now ? 1 : 0.85) * a));
    }
    const mk = (ex.mark ?? -1) >= 0 ? v.P[ex.mark!] : null;
    if (mk && mk.id !== bo) {
      // your man, and he hasn't got it: four corners round his feet, turning slowly
      for (let k = 0; k < 4; k++) {
        const a0 = v.t * 0.9 + (k * Math.PI) / 2;
        this.ring(r, mk.x, mk.y, 2.4, 2.9, rgba('#ff9a2e', 0.85 * (1 - calm)), a0, a0 + 0.9);
      }
    }
    const sp = ex.spot;
    if (sp && calm < 0.95) this.wanted(r, sp, ex.ctrl >= 0 ? v.P[ex.ctrl] : null, v.t, 1 - calm);
    if (ex.aim) {
      const a = ex.aim;
      const dx = a.x1 - a.x0;
      const dy = a.y1 - a.y0;
      const l = Math.hypot(dx, dy) || 1;
      const nx = (-dy / l) * 0.32;
      const ny = (dx / l) * 0.32;
      const col = rgba(a.col, 0.85);
      const n = Math.max(2, Math.floor(l / 3.2));
      const off = (v.t * 3) % 1;
      for (let i = 0; i < n; i++) {
        const f0 = Math.min(1, (i + off) / n);
        const f1 = Math.min(1, (i + off + 0.55) / n);
        const p0 = [a.x0 + dx * f0, a.y0 + dy * f0];
        const p1 = [a.x0 + dx * f1, a.y0 + dy * f1];
        r.quad(G(p0[0] - nx, p0[1] - ny, 0.07), G(p0[0] + nx, p0[1] + ny, 0.07), G(p1[0] + nx, p1[1] + ny, 0.07), G(p1[0] - nx, p1[1] - ny, 0.07), col, UNLIT, undefined, [0, 1, 0]);
      }
    }
    // burn barrels: a few licking tongues of flame and a warm glow on the ground round them
    for (const br of this.barrels) {
      if (gl.motes) {
        if (Math.random() < dt * 5) this.fx.ember(br.x, br.y, 3.2);
        const fl = 0.75 + 0.25 * Math.sin(v.t * 12.4 + br.ph) * Math.sin(v.t * 5.3 + br.ph);
        this.pool(r, br.x, br.y, 9 + fl * 1.5, rgba('#ff8a2a', 0.26 + fl * 0.1));
        continue;
      }
      const t = v.t * 1.7 + br.ph;
      const fl = 0.75 + 0.25 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1);
      this.ring(r, br.x, br.y, 0, 7 + fl * 1.5, rgba('#ff8a2a', 0.16 + fl * 0.08));
      this.ring(r, br.x, br.y, 0, 3.2 + fl, rgba('#ffc04a', 0.2 + fl * 0.1));
      for (let k = 0; k < 4; k++) {
        const a0 = k * 1.9 + br.ph;
        const ox = Math.cos(a0) * 0.32;
        const oy = Math.sin(a0) * 0.32;
        const h = (2.2 + 1.4 * Math.abs(Math.sin(t * (3.1 + k * 0.7) + k))) * (k === 0 ? 1.3 : 1);
        const sway = Math.sin(t * 2.3 + k) * 0.25;
        r.tube(G(br.x + ox, br.y + oy, 2.45), G(br.x + ox * 0.4 + sway, br.y + oy * 0.4, 2.45 + h), null, 0.55, 0.55, 0.03, 0.03, [1, 0.45 + k * 0.06, 0.1, 0.95], 6, false, UNLIT, [1, 0.92, 0.4, 0.1]);
      }
      if (Math.random() < dt * 5) this.fx.ember(br.x, br.y, 3.2);
    }
    if (this.set && this.fx.glee > 0.05 && !this.li.dark) {
      const k = Math.min(1, this.fx.glee * 1.6);
      for (const [i, q] of this.set.jumps.entries()) if (Math.sin(this.time * 19 + i * 2.1) > 0) this.pool(r, q.x, q.y, q.r, rgba(q.hex, 0.34 * k));
    }
    // a rocket coming apart lights the floor up in its colour
    for (const q of this.fx.orbs) if (q.z > 11) this.pool(r, q.x * 0.62, q.y * 0.62, 44, rgba(q.color, 0.3 * (q.t / q.max)));
    // phones and flashbulbs going off in the stands when the place is loud
    const hype = this.fx.hype;
    if (hype > 0.4 && this.arena.crowd > 0) {
      const n = Math.floor((hype - 0.4) * 30);
      for (let i = 0; i < n; i++) {
        const sd = Math.random() < 0.5 ? -1 : 1;
        const row = Math.floor(Math.random() * 4);
        const x = (Math.random() * 2 - 1) * (HL - 16);
        const y = sd * (HW + 5.5 + row * 2.7);
        const z = 0.4 + row * 1.75 + 3.2;
        r.abox(G(x, y, z), 0.28, 0.28, 0.28, [1, 1, 0.95, 1], UNLIT);
      }
    }
    // goal lights on top of the end glass: spin red after a goal
    const top = this.gTop;
    top.reset();
    if (this.arena.party) this.dressing(top, v);
    if (v.s.cfg?.house?.dark) this.blackout(v, ex);
    this.bagDraw();
    this.cupDraw();
    const cs = this.cups;
    if (cs && cs.mode !== 'lift') {
      const c = cs.cups.find((q) => q.on > 0.5) ?? cs.cups[0];
      const g3 = rgba(CUP_LOOK[c.lvl].glow);
      this.li.disco = 0;
      if (cs.mode === 'shelf') {
        // a light over each of them, all but one turned down
        const k = 0.9 + cs.heat * 3;
        this.li.dark = 0.9;
        this.li.spots = cs.cups.map((q) => [q.x, q.y, 3.6 + q.on * 1.6, 0.17 + q.on * (0.5 + cs.heat * 0.8)]);
        this.li.r1c = [g3[0] * k + 0.35, g3[1] * k + 0.35, g3[2] * k + 0.4];
        this.li.r2c = [g3[0] * k * 0.6 + 0.35, g3[1] * k * 0.6 + 0.4, g3[2] * k * 0.6 + 0.55];
      } else {
        this.li.dark = 0.6;
        this.li.spots = [[0, 0, 8, 0.9], [c.x, c.y, 4.2, 0.12]];
        this.li.r1c = [1.4, 1.5, 1.8];
        this.li.r2c = [g3[0] * 1.2 + 0.2, g3[1] * 1.2 + 0.25, g3[2] * 1.2 + 0.4];
      }
    } else if (this.bag) {
      // the house lights go down, and what's on the bag lights up everything round it
      const b = this.bag;
      const c = rgba(BAG_LOOK[b.tier].glow);
      const on = 1 - b.gone;
      const k = 1.1 + b.heat * 5 + b.open * 1.4 + b.tier * 0.5;
      this.li.dark = 0.6 + 0.3 * on;
      this.li.disco = 0;
      // the man behind it is a shape in the dark till it's his turn
      this.li.spots = [[b.x, b.y, 7.4, 1.15 * on + b.heat], [0, 0, 9, 0.12 + 0.93 * b.gone]];
      this.li.r1c = mix3([c[0] * k + 0.25, c[1] * k + 0.25, c[2] * k + 0.25], [1.5, 1.6, 1.9], b.gone);
      this.li.r2c = mix3([c[0] * k * 0.7 + 0.2, c[1] * k * 0.7 + 0.25, c[2] * k * 0.7 + 0.35], [0.9, 1.1, 1.7], b.gone);
    }
    else if (this.duo) {
      // two captains toe to toe, each with his own colours on his back
      const c = (t: number, k: number): V3 => {
        const q = rgba(this.kits[t].c1);
        const w = Math.max(q[0], q[1], q[2], 0.12);
        return [(q[0] / w) * k + 0.32, (q[1] / w) * k + 0.32, (q[2] / w) * k + 0.36];
      };
      this.li.dark = 0.5;
      this.li.disco = 0;
      this.li.spots = [[0.5, 0, 9.5, 0.72]];
      this.li.r1 = [-0.55, 0.42, 0.72];
      this.li.r2 = [-0.55, 0.42, -0.72];
      this.li.r1c = c(0, 1.45);
      this.li.r2c = c(1, 1.45);
    }
    else if (this.solo) {
      this.li.dark = 0.6;
      this.li.disco = 0;
      this.li.spots = [[0, 0, 9, 1.05]];
      this.li.r1c = [1.5, 1.6, 1.9];
      this.li.r2c = [0.9, 1.1, 1.7];
    }
    // sound-system woofers: a thump on the beat, harder the louder the place gets
    const wf = this.mdl?.m.prop_woofer;
    if (wf && this.speakers.length) {
      const beat = Math.pow(Math.max(0, Math.sin(v.t * Math.PI * 2 * 1.9)), 6) * (0.25 + this.fx.hype * 0.75);
      const wc = [rgba('#7d828a'), rgba('#7d828a'), rgba('#0e0f11'), rgba('#2b2d32'), rgba('#2b2d32'), rgba('#2b2d32'), rgba('#2b2d32')];
      for (const sp of this.speakers)
        for (const z of [0.78, 2.02]) {
          const out = 0.88 + beat * 0.12;
          this.prop(top, wf, sp.x + Math.cos(sp.face) * out, sp.y + Math.sin(sp.face) * out, sp.face, wc, 1 + beat * 0.05, -1, z);
        }
    }
    for (const sd of [-1, 1]) {
      const rip = this.fx.net[sd < 0 ? 0 : 1];
      const lx = sd * (HL + 0.5);
      const on = rip > 0.02;
      // right under the lens (deep defence camera) the lamp is just a red smear: skip it
      const deep = sd * this.eye[0] > HL - 14;
      // shot clocks either side of it; from the deep camera they'd only be the backs of two boxes by the net
      const clock = this.mdl?.m.prop_sclock;
      if (clock && !deep)
        for (const y of CLOCK_Y) {
          this.prop(top, clock, sd * HL, y, sd > 0 ? Math.PI : 0, this.clockCols, 1, -1, CLOCK_Z);
          this.clockDigits(top, sd, y, v.s.sc, v.s.phase === PH.PLAY);
        }
      if (deep && !on) continue;
      const lamp: RGBA = on && Math.sin(v.t * 30) > -0.3 ? [1, 0.2, 0.1, 1] : [0.35, 0.06, 0.04, 1];
      const gm = this.mdl?.m.prop_glight;
      if (gm) this.prop(top, gm, sd * HL, 0, 0, [rgba('#5a5f66'), lamp, rgba('#18191c'), lamp, lamp, lamp, lamp], 1, 6, CLOCK_Z);
      else r.abox(G(lx, 0, 10.1), 0.7, 0.8, 0.7, lamp, UNLIT);
      if (on && !gl.motes) {
        const a = v.t * 9;
        const tip = G(lx - sd * 30, Math.sin(a) * 26, 10.1 + Math.cos(a) * 8);
        r.beam(G(lx, 0, 10.1), tip, 0.6, 0.6, 6, 6, [1, 0.25, 0.12, 0.35 * Math.min(1, rip * 2) * this.offBeam(tip, G(lx, 0, 10.1), 12)]);
      }
    }
    gl.upload(this.rings, r);
    gl.upload(this.topB, top);
    this.time += dt;
    this.buildNet(this.gNet, this.time);
    gl.upload(this.netB, this.gNet);

    // the shadow map covers whoever is on screen
    const lo: V3 = [1e9, 0, 1e9];
    const hi: V3 = [-1e9, 7.5, -1e9];
    for (const p of v.P) {
      const q = this.project(p.x, p.y, 2, this.prj);
      if (q[2] <= 0 || q[0] < -80 || q[0] > this.W + 80 || q[1] < -80 || q[1] > this.H + 120) continue;
      lo[0] = Math.min(lo[0], p.x - 4);
      hi[0] = Math.max(hi[0], p.x + 4);
      lo[2] = Math.min(lo[2], p.y - 4);
      hi[2] = Math.max(hi[2], p.y + 4);
    }
    if (hi[0] < lo[0]) {
      lo[0] = lo[2] = -10;
      hi[0] = hi[2] = 10;
    }
    if (cs?.cups.length) {
      const c = cs.cups;
      lo[0] = Math.min(lo[0], c[0].x - 4);
      hi[0] = Math.max(hi[0], c[0].x + 4);
      lo[2] = Math.min(lo[2], c[c.length - 1].y - 4);
      hi[2] = Math.max(hi[2], c[0].y + 4);
    }
    const shown = [this.bagB, this.cupB].filter((q): q is Batch => !!q?.n);
    if (this.arena.wx) this.blow(v, dt);
    const mapped = gl.castShadows(this.li.L, lo, hi, [this.casters, this.dyn, this.ghostB, ...shown], v.t);
    if (this.prizeB?.n) shown.push(this.prizeB);
    // close cameras get a shallow focus, like a long lens at floor level
    // sharp on the man himself, even while he's still running to where the camera's looking
    const cn = this.cine;
    const at = cn?.at || this.focus || (v.mode === 3 && this.star >= 0 && v.P[this.star] ? [v.P[this.star].x, 4, v.P[this.star].y] : this.look);
    gl.dof = close ? { at: Math.max(cn ? 6 : this.mirror || this.brawl ? 4 : 12, Math.hypot(at[0] - this.eye[0], at[1] - this.eye[1], at[2] - this.eye[2])), k: cn ? cn.k : this.open ? 5 : this.brawl ? 11 : this.mirror ? 11 : v.mode === 3 ? 34 : 24 } : { at: 60, k: 0 };
    gl.face = this.lamp;
    const to = sub(this.eye, at);
    gl.meter = meter(this.li, to, len(to), this.lamp);
    gl.begin(this.vp, this.li, { t: v.t, hype: this.fx.hype, eye: this.eye });
    for (const s of this.statics) gl.draw(s);
    for (const s of this.plain) gl.draw(s);
    if (this.set) this.around(this.set);
    this.monthly?.draw(this.eye, this.sees);
    if (this.monthly && this.loot)
      for (const d of this.loot) {
        // the last couple of seconds it comes and goes
        if (d.who < 0 && d.t > LOOT_T - 2 && Math.sin(d.t * (18 + (d.t - LOOT_T + 2) * 9)) < -0.2) continue;
        const u = d.who < 0 ? 0 : Math.min(1, d.up / LOOT_UP);
        const p = u ? v.P[d.who] : null;
        const bob = d.z > 0.4 ? 0 : 0.35 + 0.16 * Math.sin(v.t * 3.4 + d.x);
        const e = u * u;
        const [x, y, z] = p ? [d.x + (p.x - d.x) * e, d.y + (p.y - d.y) * e, d.z + bob + (5.4 - d.z) * u] : [d.x, d.y, d.z + bob];
        this.monthly.drop(stand(this.lootM, d.f + u * 5, x, y, z, this.monthly.size * (1 - u * 0.6)));
      }
    if (this.crowd) gl.crowd(this.crowd, this.mood(v, dt));
    const shine = GLOSS[this.arena.surface];
    const gloss = this.refl ? (this.slicks.length ? 0.95 : this.wetK ? Math.max(0.86, shine) : this.tracks ? Math.min(0.5, Math.max(0.3, shine)) : shine) : 0;
    if (gloss > 0) gl.glossFloor(this.floorB, [[this.boardB, 14], [this.signB, 60], [this.casters, 9], ...(this.monthly?.tape ? [[this.monthly.tape, 9] as [Batch, number]] : []), [this.topB, 24], [this.dyn, 7.5], ...shown.map((q): [Batch, number] => [q, 7])], gloss);
    else gl.floor(this.floorB);
    gl.draw(this.aoB, true);
    gl.draw(this.boardB, false, true);
    gl.draw(this.rings, true);
    if (!mapped) {
      const sa = 0.34 - this.arena.dark * 0.12;
      gl.shadow(this.casters, sa);
      gl.shadow(this.dyn, sa);
      gl.shadow(this.ghostB, sa * 0.7);
    }
    gl.draw(this.casters);
    gl.draw(this.topB);
    gl.rim(1);
    gl.draw(this.dyn);
    for (const q of shown) gl.draw(q);
    gl.men();
    if (this.ghostB.n) gl.ghost(this.ghostB);
    gl.rim(0);
    gl.draw(this.signB);
    gl.draw(this.netB, true);
    if (!this.li.dark) {
      gl.draw(this.hazeB, true, false, true);
      if (this.set) {
        gl.draw(this.set.haze, true, false, true);
        for (const q of this.set.movers) if (q.on && q.beam) gl.moved(q.beam, q.m, true);
      }
    }
    gl.draw(this.glassB, true, true);
    this.air(v, dt);
    gl.end();
  }

  /** The tail your shots wear, and the ball you play with. */
  trail: Trail = TRAILS[0];
  trail2: Trail = TRAILS[0];
  ball: Ball = BALLS[0];
  /** What the plain white one is here. (With snow on the floor they play with the orange one: you'd never find a white one in it) */
  private get plainBall(): string {
    return snowy(this.arena) ? SNOW_BALL : BALLS[0].a;
  }

  /** Fill the air and draw it: weather, fire, whatever the last few seconds threw up, and the ball's tail. */
  private air(v: RView, dt: number) {
    const { gl, fx, li } = this;
    const M = gl.motes;
    if (!M) return;
    M.reset(this.eye, this.look);
    const t = this.time;
    const out = 1 - (li.dark || 0);
    // what light a bit of smoke picks up
    const amb: V3 = [0, 1, 2].map((i) => (li.sun[i] * 0.5 + li.sky[i] * 0.75) * (0.3 + 0.7 * out)) as V3;
    const w = this.arena.weather;
    const lx = this.look[0];
    const lz = this.look[2];

    // floodlights, seen head on
    if (!li.dark && this.arena.backdrop !== 'tunnel' && this.arena.backdrop !== 'stands') {
      const m = Math.max(li.lampC[0], li.lampC[1], li.lampC[2]);
      const c: V3 = [0.55 + (li.lampC[0] / m) * 0.45, 0.55 + (li.lampC[1] / m) * 0.45, 0.55 + (li.lampC[2] / m) * 0.45];
      const k = 1.6 + this.arena.dark * 7;
      for (const x of [-70, 0, 70])
        for (const sd of [-1, 1]) {
          const y = sd * (HW + 19);
          const l = Math.hypot(x * 0.4, y);
          const p = G(x - (x * 0.4 * 2.6) / l, y - (y * 2.6) / l, 47.3);
          M.star(p, (15 + this.arena.dark * 14) * (this.arena.wx === 'fog' ? 2.1 : this.wetK || this.tracks ? 1.35 : 1), sc(c, k), 0.8);
        }
    }

    const S = this.set;
    if (S) {
      for (const q of S.vents)
        for (let i = 0; i < 7; i++) {
          const e = (t * 0.13 + i / 7 + q.ph) % 1;
          M.puff([q.p[0] + Math.sin(t * 0.4 + i * 2.1 + q.ph * 9) * e * 1.6 + e * e * 5, q.p[1] + e * q.h, q.p[2] + e * e * 2.4], q.r * (0.7 + e * 3.4), [q.c[0] * out, q.c[1] * out, q.c[2] * out], Math.sin(Math.PI * Math.min(1, e * 1.1 + 0.06)) * 0.34, (i * 0.23 + q.ph) % 1, i + e * 1.1);
        }
      if (out > 0.3) {
        const joy = Math.min(1, fx.glee * 1.6);
        // lights on wires run along; headlights flash
        S.bulbs.forEach((q, i) => M.glow(q.p, 1.25 + joy * 0.6 * Math.max(0, Math.sin(t * 11 - i * 0.9)), q.c, (0.4 + joy * 0.9 * Math.max(0, Math.sin(t * 11 - i * 0.9))) * out));
        for (const q of S.flares) {
          const on = q.blink ? Math.max(0, Math.sin((t / q.blink + q.ph) * Math.PI)) ** 4 : q.joy ? 1 + joy * (Math.sin(t * 19 + (q.ph % 0.74 > 0.36 ? Math.PI : 0)) > 0 ? 1.1 : -0.8) : 1;
          if (on > 0.03) M.star(q.p, q.r * (0.6 + 0.4 * on), sc(q.c, on * 1.3), 0.75 * out);
        }
        for (const q of S.movers)
          if (q.on)
            for (const l of q.lamps) {
              const m = q.m;
              const [x, y, z] = l.p;
              M.star([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], l.r, l.c, 0.8 * out);
            }
      }
    }

    if (this.monthly) {
      const joy = Math.min(1, fx.glee * 1.6);
      if (out > 0.3)
        this.monthly.lit(this.eye, (p, r, c, i) => {
          const run = Math.max(0, Math.sin(t * 11 - i * 0.9));
          const slow = 0.72 + 0.28 * Math.sin(t * 1.9 + i * 1.7);
          M.glow(p, r * (1.05 + joy * 0.6 * run), c, (0.42 * slow + joy * 0.9 * run) * out);
        });
      if (this.adrift && !this.front) this.adrift.draw(M, t, this.look, this.eye, amb, this.wind, out);
    }

    // smoke and dust go under the bright things
    const L = fx.parts;
    for (const p of L) {
      if (p.kind !== 2 && p.kind !== 5) continue;
      const a = Math.min(1, p.life / p.max);
      const age = 1 - a;
      const sd = (p.max * 7.31 + p.size * 3.17) % 1;
      if (p.kind === 2) M.puff(G(p.x, p.y, p.z + p.size * 0.5), p.size * (0.9 + age * 1.6) * 1.35, glow(p.color, 1.25), a * 0.6, sd, sd * 6 + age * 1.2);
      else M.puff(G(p.x, p.y, p.z), p.size * (0.8 + age * 2.5) * 1.3, glow(p.color, 1.5), Math.min(1, a * 1.6) * 0.72 * Math.min(1, age / 0.06), sd, sd * 6 + age * 0.9);
    }
    // cold enough to see your breath
    if (w === 'snow')
      for (const p of v.P) {
        const f = (t * 0.62 + p.id * 0.37) % 1;
        if (f > 0.55 || p.st === PS.DOWN || p.st === PS.BOX) continue;
        const e = f / 0.55;
        const d = 1.1 + e * 1.7;
        M.puff(G(p.x + Math.cos(p.face) * d, p.y + Math.sin(p.face) * d, 5.6 + e * 0.7), 0.35 + e * 0.85, [1, 1, 1], Math.sin(Math.PI * e) * 0.34, (p.id * 0.13 + Math.floor(t * 0.62 + p.id * 0.37) * 0.31) % 1, e);
      }
    if (this.rules.includes('coffee'))
      for (const p of v.P) {
        if (p.st === PS.BOX) continue;
        for (let k = 0; k < 2; k++) {
          const e = (t * 0.8 + p.id * 0.37 + k * 0.5) % 1;
          M.puff(G(p.x - p.vx * 0.05 * e, p.y - p.vy * 0.05 * e, 7.7 + e * 2.6), 0.3 + e * 0.8, [1.3, 1.25, 1.15], Math.sin(Math.PI * e) * 0.4, (p.id * 0.13 + k * 0.4) % 1, e * 2);
        }
      }
    if (this.rules.includes('moon'))
      for (const p of v.P) {
        if (p.st === PS.BOX) continue;
        const z = p.st === PS.LEAP ? leapZ(p) + 2.5 : 0.5;
        M.glow(G(p.x - Math.cos(p.face) * (p.st === PS.LEAP ? 3 : 0), p.y - Math.sin(p.face) * (p.st === PS.LEAP ? 3 : 0), z), p.st === PS.LEAP ? 2.6 : 1.9, [0.3, 1.1, 2], 0.42 + 0.12 * Math.sin(t * 5 + p.id));
      }
    // and steam coming up through the grates down in the station
    if (w === 'steam')
      for (let k = 0; k < 6; k++) {
        const bx = [-66, 0, 66][k % 3];
        const by = (k < 3 ? -1 : 1) * (HW + 3.2);
        if (Math.abs(bx - lx) > 95) continue;
        for (let i = 0; i < 9; i++) {
          const e = (t * 0.2 + i / 9 + k * 0.17) % 1;
          M.puff(G(bx + Math.sin(t * 0.6 + i * 2 + k) * e * 3, by + e * e * 2, 0.6 + e * 15), 1.2 + e * 4.6, [0.75, 0.8, 0.78], Math.sin(Math.PI * Math.min(1, e * 1.15)) * 0.3, (i * 0.23 + k * 0.41) % 1, i + e * 1.4);
        }
      }

    // a crew on a RAMPAGE is alight: it stands up behind each of them and streams off him as he runs. On GRIT it's at his heels
    for (const k of [0, 1]) this.lit[k] = v.s.gritT?.[k] > 0 ? this.lit[k] + dt : 0;
    if (!v.s.cfg?.house?.rage)
      for (const p of v.P) {
        if (!(v.s.gritT?.[p.team] > 0) || p.st === PS.BOX) continue;
        const rg = !!v.s.rage?.[p.team];
        const ex = p.x - this.eye[0];
        const ey = p.y - this.eye[2];
        const l = Math.hypot(ex, ey) || 1;
        // (it doesn't hide the legs of a man running away from you: what's streaming back at the lens is thinner)
        const a = (this.ghA[p.id] ?? 1) * (rg ? 0.75 : 0.6) * (1 - 0.45 * Math.max(0, Math.min(1, (p.vx * ex + p.vy * ey) / l / 18)));
        const up = (p.st === PS.LEAP ? leapZ(p) : 0) - 0.3;
        // (it goes up with a whoosh)
        const go = v.replay ? 0 : Math.exp(-this.lit[p.team] * 4.5) * Math.min(1, this.lit[p.team] * 12);
        const h = (rg ? 8.6 : 3.4) * (p.st === PS.DOWN ? 0.45 : 1) * (1 + (rg ? 1.3 : 1.6) * go);
        for (let i = 0; i < (rg ? 3 : 1); i++) {
          const o = rg ? (i - 1) * 1.05 : 0;
          const s = i === 1 || !rg ? 1 : 0.72;
          M.flame(G(p.x + (ex / l) * 0.8 - (ey / l) * o, p.y + (ey / l) * 0.8 + (ex / l) * o, up), h * s, (rg ? 1.7 : 1.5) * s, t * 1.9 + i * 1.7 + p.id, (p.id * 0.37 + i * 0.29) % 1, 1, a, [-p.vx * 0.15 * s, -p.vy * 0.15 * s]);
        }
      }

    // barrel fires
    for (const br of this.barrels) {
      M.glow(G(br.x, br.y, 3.6), 6.5, [1.5, 0.5, 0.1], 0.32 + 0.06 * Math.sin(t * 17 + br.ph));
      for (let i = 0; i < 11; i++) {
        const e = (t * 1.35 + i / 11 + br.ph) % 1;
        const sw = Math.sin(t * 2.6 + i * 1.9 + br.ph) * 0.5 * e;
        M.fire(G(br.x + sw + Math.cos(i * 2.4) * 0.35 * (1 - e), br.y + Math.sin(i * 2.4) * 0.35 * (1 - e), 2.5 + e * 3.4), 1.15 - e * 0.45, e * 0.95, 1, (i * 0.171 + br.ph) % 1);
      }
    }

    // fire standing up out of the floor
    for (const [i, q] of fx.jets.entries()) {
      if (q.wait > 0 || !q.on) continue;
      const k = Math.min(1, q.on / 0.16) * Math.min(1, q.t / 0.45);
      const sd = (i * 0.37 + q.x * 0.013 + q.y * 0.031) % 1;
      const h = (9.5 + 2.4 * Math.sin(t * 9 + i * 2.1) + Math.max(0, 0.3 - q.on) * 22) * (0.25 + 0.75 * k);
      M.glow(G(q.x, q.y, 3), 8.5, [2, 0.62, 0.1], 0.3 * k);
      M.flame(G(q.x, q.y, -0.4), h, 2.1, t * 1.7 + i, sd, 1, k, [Math.sin(t * 3.1 + i) * 0.7, Math.cos(t * 2.7 + i) * 0.7]);
      M.flame(G(q.x + 0.5, q.y - 0.4, -0.4), h * 0.72, 1.5, t * 2.1 + i * 2, (sd + 0.43) % 1, 1.15, k * 0.9);
    }

    // rings running out along the floor
    for (const q of fx.waves) {
      const e = 1 - q.t / q.max;
      M.ring(q.x, q.y, q.r * (0.15 + 0.85 * (1 - (1 - e) * (1 - e))), glow(q.color, 3 * q.k), (1 - e) * (1 - e) * 0.8);
    }

    this.flashes(M, dt);
    // it's in: the lamp's round and round behind it
    for (const sd of [-1, 1]) {
      const rip = this.fx.net[sd < 0 ? 0 : 1];
      if (rip <= 0.02 || this.front) continue;
      const on = Math.min(1, rip * 2);
      const at = G(sd * (HL - 0.4), 0, 10.1);
      for (const k of [0, Math.PI]) {
        const a = t * 9 + k;
        const tip = G(sd * (HL - 34), Math.sin(a) * 30, 10.1 + Math.cos(a) * 9);
        M.tail(tip, at, 8.5, 0.8, 0, 1, [2.6, 0.34, 0.12], [4, 0.7, 0.3], 0, 0.34 * on * this.offBeam(tip, at, 17));
      }
      M.glow(at, 9, [3, 0.35, 0.12], 0.5 * on * (0.75 + 0.25 * Math.sin(t * 18)) * this.offBeam(at, at, 14));
    }
    const show = this.cups;
    if (show && show.mode !== 'lift' && this.cupB?.n) {
      // the light it stands in, and what comes back off it
      for (const q of show.cups) {
        if (q.on < 0.04) continue;
        const c = glow(CUP_LOOK[q.lvl].glow);
        const mid = G(q.x, q.y, REEL_TOP + 1.9);
        const side = show.mode === 'side';
        if (!side) this.raysAt(M, mid, c, 11, 6.5 + q.lvl * 0.8, (0.1 + q.lvl * 0.025 + show.heat * 0.2) * q.on, t);
        M.glow(mid, 4.6 + show.heat * 3, sc(c, 1 + show.heat * 2.5), ((side ? 0.03 : 0.07) + q.lvl * 0.012 + show.heat * 0.4) * q.on);
        M.tail(G(q.x, q.y, 21), G(q.x, q.y, REEL_TOP - 1), 0.7, 3.2, 0.7, 1, sc(c, 0.7), sc(c, 0.5), 0, 0.09 * q.on);
        // a glint going round the rim
        const a = t * 1.3 + q.lvl;
        const g1 = Math.max(0, Math.sin(t * 1.9 + q.lvl)) ** 10;
        if (g1 > 0.05) M.star(G(q.x + Math.cos(a) * 0.4 + 0.75, q.y + Math.sin(a) * 0.75, REEL_TOP + 3.05), 1.5 * g1, [1.6, 1.6, 1.5], g1 * q.on * 0.7);
      }
    }
    if (this.hoist >= 0 && this.up > 0.9 && v.s.phase === PH.FINAL && v.P[this.hoist]) {
      const p = v.P[this.hoist];
      const c = glow(prizeLook(this.cupLvl, this.strap).glow);
      this.raysAt(M, G(p.x, p.y, this.strap ? 9.2 : 10.4), c, 13, 11, 0.12, t);
    }
    const bag = this.bag;
    if (bag && bag.gone < 1 && bag.shut) {
      const c = glow(BAG_LOOK[bag.tier].glow);
      const on = 1 - bag.gone;
      const mid = G(bag.x, bag.y, bag.z + 0.95);
      if (bag.rays > 0) this.raysAt(M, mid, c, 9 + bag.tier * 2, 7 + bag.tier * 1.6, 0.26 * bag.rays * on * (0.6 + 0.4 * bag.heat), t);
      M.glow(mid, 4.2 + bag.tier * 0.8 + bag.heat * 3, sc(c, 1.3 + bag.heat * 3), (0.14 + bag.tier * 0.07 + bag.heat * 0.5) * on);
      if (bag.open > 0.02) {
        // and straight up out of the top of it
        const o = bag.open * on;
        const yw = 0.32 + bag.yaw;
        for (let i = -3; i <= 3; i++) {
          const zz = i * 0.42;
          const p = G(bag.x + Math.sin(-yw) * zz, bag.y + Math.cos(yw) * zz, bag.z + 1.0);
          const q: V3 = [p[0], p[1] + 7.5 + Math.sin(t * 3 + i) * 0.8, p[2] + i * 0.55];
          M.tail(q, p, 1.0, 0.42, 0, 1, sc(c, 1.8), sc(c, 3.4), 0.4, 0.3 * o);
        }
        M.glow(G(bag.x, bag.y, bag.z + 1.5), 2.6, sc(c, 4), 0.55 * o);
      }
    }
    for (const q of fx.orbs) {
      const e = 1 - q.t / q.max;
      const at = G(q.x, q.y, q.z);
      if (q.suck) {
        M.glow(at, q.r * (0.25 + 0.75 * e * e), glow(q.color, 2.2 + e * 3), 0.35 + e * 0.65);
        M.glow(at, q.r * 0.3 * (1.5 - e), [6, 6, 6], e * e);
      } else M.glow(at, q.r * (0.4 + 0.6 * Math.sqrt(e)), glow(q.color, 5), (1 - e) * (1 - e));
    }
    for (const q of fx.bolts) {
      const a = q.t / q.max;
      const f = a > 0.75 ? 1 : a * (Math.sin(t * 90) > -0.2 ? 1 : 0.35);
      const n = q.p.length - 1;
      for (let i = 0; i < n; i++) {
        const p0 = G(...q.p[i]);
        const p1 = G(...q.p[i + 1]);
        M.tail(p0, p1, 2.6 * q.w, 2.6 * q.w, 0.8, 0.8, [0.5, 1.5, 4], [0.5, 1.5, 4], 0, 0.5 * f);
        M.tail(p0, p1, 0.5 * q.w, 0.5 * q.w, 1, 1, [2, 4, 7], [2, 4, 7], 9, f);
      }
    }

    // wind off anyone going flat out
    if (!v.replay)
      for (const p of v.P) {
        const sp = Math.hypot(p.vx, p.vy);
        if (sp < 21 || p.st === PS.BOX || p.st === PS.DOWN) continue;
        const k = Math.min(1, (sp - 21) / 10);
        const ux = p.vx / sp;
        const uy = p.vy / sp;
        for (let i = 0; i < 3; i++) {
          const side = (i - 1) * 1.15;
          const h = 2.1 + i * 1.3;
          const ph = (v.t * 3 + p.id * 0.37 + i * 0.31) % 1;
          const bx = p.x - ux * (1.2 + ph * 3) - uy * side;
          const by = p.y - uy * (1.2 + ph * 3) + ux * side;
          M.tail(G(bx - ux * 4.6, by - uy * 4.6, h), G(bx, by, h), 0.05, 0.13, 0, 1, [0.9, 0.95, 1], [0.9, 0.95, 1], 0, 0.5 * k * (1 - ph));
        }
      }

    if (this.front) this.front.trails(M, v.t, this.kits[1].c1);
    else this.tail(M, v);
    for (const p of v.P) {
      const a = this.arcs[p.id];
      // (once he's through with it, what's left ends where the swing did, and fades)
      let m = a ? a.length - 1 : 0;
      while (m > 0 && !a[m].k && !a[m - 1].k) m--;
      if (m < 2 || p.st === PS.BOX) continue;
      const old = 1 - Math.min(1, (v.t - a[m].t) / 0.17);
      const fire = v.s.gritT?.[p.team] > 0;
      const tl = p.team === 0 ? this.trail : this.trail2;
      const c: V3 = fire ? [3, 0.8, 0.12] : a[0].k > 0.9 ? mix3(glow(tl.glow, 2), [1.5, 1.6, 1.8], 0.5) : [0.8, 0.9, 1];
      // a smooth line through where it's been, thin at the old end
      const at = (i: number, u: number): V3 => {
        const [p0, p1, p2, p3] = [a[Math.max(0, i - 1)].p, a[i].p, a[i + 1].p, a[Math.min(m, i + 2)].p];
        const e = (j: number) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u);
        return [e(0), e(1), e(2)];
      };
      // (and gone again by the new one, in the head of his stick: cut off square it stood in the air like a plank)
      const nose = (u: number) => Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.5) / 0.5) ** 2));
      let q0 = a[0].p;
      for (let i = 0; i < m; i++) {
        const k = Math.max(a[i].k, a[i + 1].k) * old;
        if (len(sub(a[i + 1].p, a[i].p)) > 9) break;
        for (let j = 1; j <= 3; j++) {
          const u0 = (i + (j - 1) / 3) / m;
          const u1 = (i + j / 3) / m;
          const q1 = at(i, j / 3);
          const n0 = nose(u0);
          const n1 = nose(u1);
          M.tail(q0, q1, (0.12 + 0.5 * u0) * n0, (0.12 + 0.5 * u1) * n1, u0 * n0, u1 * n1, c, c, 1.6 * k, 0.75 * k);
          q0 = q1;
        }
      }
    }

    for (const p of L) {
      const a = Math.min(1, p.life / p.max);
      const k = p.kind;
      if (k === 1) {
        const s = 0.05;
        M.streak(G(p.x - p.vx * s, p.y - p.vy * s, Math.max(0, p.z - p.vz * s)), G(p.x, p.y, p.z), p.size * 0.42, glow(p.color, 7), Math.min(1, a * 1.7));
      } else if (k === 8) {
        // white hot, then its own colour, then crackling out
        const s = 0.05 + (1 - a) * 0.13;
        const tw = a < 0.42 ? 0.35 + 0.65 * Math.abs(Math.sin(p.life * 37 + p.size * 91 + p.vx)) : 1;
        const c = glow(p.color, 5.5 * tw);
        const hot = Math.max(0, (a - 0.8) / 0.2) * 6;
        M.streak(G(p.x - p.vx * s, p.y - p.vy * s, p.z - p.vz * s), G(p.x, p.y, p.z), p.size * 0.75, [c[0] + hot, c[1] + hot, c[2] + hot], Math.min(1, a * 2));
      } else if (k === 3) {
        // paper: tumbles, and catches the light as it turns (a bit of it right under the lens would be a great white sheet)
        const clear = Math.min(1, (Math.hypot(p.x - this.eye[0], p.y - this.eye[2], p.z - this.eye[1]) - 8) / 6);
        if (clear <= 0) continue;
        const s = p.life * 7 + p.y;
        const b = p.life * 11 + p.x * 3;
        const ca = Math.cos(s);
        const sa = Math.sin(s);
        const cb = Math.cos(b);
        const sb = Math.sin(b);
        const c = glow(p.color);
        if (p.sh) {
          const lit: V3 = [0.42 + amb[0] * 0.6, 0.42 + amb[1] * 0.6, 0.42 + amb[2] * 0.6];
          const o = Math.min(clear, a * 3);
          if (p.sh === SHAPE.bubble) M.cut(G(p.x, p.y, p.z), p.size * 0.5, p.sh, sc(lit, 1.5), o);
          else if (p.sh === SHAPE.bat) M.cut(G(p.x, p.y, p.z), p.size * 0.85, p.sh, [c[0] * lit[0], c[1] * lit[1], c[2] * lit[2]], o, Math.sin(p.life * 5 + p.y) * 0.35, 0.68 + 0.36 * Math.sin(p.life * 34 + p.x));
          else if (p.sh === SHAPE.flake) M.cut(G(p.x, p.y, p.z), p.size * 0.5, p.sh, sc(c, 1.1), o, s * 0.5);
          else tumble(M, G(p.x, p.y, p.z), p.size * 0.5, p.sh, c, lit, o, s, b);
          continue;
        }
        const W = p.size * 0.52;
        const H = p.size * 0.3;
        const up = Math.abs(cb);
        const lit = 0.55 + up * 0.75 + Math.pow(up, 14) * 1.6;
        M.paper(G(p.x, p.y, p.z), [ca * W, 0, sa * W], [-sa * cb * H, sb * H, ca * cb * H], [c[0] * lit * (0.4 + amb[0] * 0.6), c[1] * lit * (0.4 + amb[1] * 0.6), c[2] * lit * (0.4 + amb[2] * 0.6)], Math.min(clear, a * 3));
      } else if (k === 4) M.glow(G(p.x, p.y, p.z), p.size * (0.3 + a * 0.5), glow(p.color, 4.5), Math.min(1, a * 1.5));
      else if (k === 0) M.glow(G(p.x, p.y, p.z), 0.35, glow(p.color, 3), a);
      else if (k === 7) {
        // a gob of it, stringing out behind
        const c = glow(p.color);
        for (let i = 3; i >= 0; i--) M.drop(G(p.x - p.vx * 0.013 * i, p.y - p.vy * 0.013 * i, Math.max(0.05, p.z - p.vz * 0.013 * i)), p.size * (0.6 - i * 0.13), c, 1);
      }
      else if (k === 9) M.streak(G(p.x - p.vx * 0.022, p.y - p.vy * 0.022, Math.max(0, p.z - p.vz * 0.022)), G(p.x, p.y, p.z), p.size * 1.3, [0.8 + amb[0] * 0.9, 0.9 + amb[1] * 0.9, 1.05 + amb[2] * 0.9], Math.min(1, a * 2) * 0.85);
      else if (k === 6) M.fire(G(p.x, p.y, p.z), p.size * (0.75 + (1 - a) * 1.25), (1 - a) * 0.95, 1.15, (p.max * 9.7 + p.size * 2.3) % 1);
    }

    // a goal: the lamp behind the glass throws red

    // what's falling
    const fall: Fall[] = [];
    const hi = gl.q > 0;
    const wx = this.arena.wx;
    this.storm?.draw(M);
    this.litter?.draw(M, amb);
    if (w === 'rain') {
      const g = 0.25 + 0.75 * out;
      const st = wx === 'storm';
      fall.push({ v: st ? [-15, -76, 24] : [-7, -66, 6], w: st ? 0.042 : 0.036, l: st ? 2.5 : 1.9, snow: false, col: [0.5 * g, 0.6 * g, 0.74 * g, st ? 0.46 : 0.42], n: hi ? (st ? 1700 : 1150) : st ? 800 : 520 });
      if (wx)
        for (const p of v.P) {
          // it bounces off them
          if (p.st === PS.BOX || p.st === PS.LEAP) continue;
          for (let i = 0; i < (hi ? 5 : 2); i++) {
            const q = t / 0.17 + i * 0.41 + p.id * 0.173;
            const c = Math.floor(q);
            const e = q - c;
            const h1 = Math.abs(Math.sin(c * 12.9898 + i * 78.233 + p.id) * 43758.5453) % 1;
            const h2 = Math.abs(Math.sin(c * 39.346 + i * 11.135 + p.id) * 24634.6345) % 1;
            const an = h1 * 6.28;
            const top = i % 3 === 0;
            const r0 = top ? 0.4 : 1.0;
            const [ox, oy] = [Math.cos(an) * (r0 + e * 0.7), Math.sin(an) * (r0 + e * 0.7)];
            const z0 = (top ? 7.4 : 5.9) * (p.st === PS.DOWN ? 0.3 : 1) + h2 * 0.2;
            M.glow(G(p.x + ox, p.y + oy, z0 + e * (0.9 - e) * 1.6), 0.16, [0.8 * g, 0.9 * g, 1.05 * g], (1 - e) * 0.75);
          }
        }
      const n = (hi ? 90 : 45) * (st ? 1.5 : 1);
      for (let i = 0; i < n; i++) {
        const q = t / 0.4 + i * 0.618;
        const c = Math.floor(q);
        const e = q - c;
        const h1 = Math.sin(c * 12.9898 + i * 78.233) * 43758.5453;
        const h2 = Math.sin(c * 39.346 + i * 11.135) * 24634.6345;
        const x = lx + ((h1 - Math.floor(h1)) * 2 - 1) * 52;
        const y = lz + ((h2 - Math.floor(h2)) * 2 - 1) * 38;
        if (Math.abs(x) >= HL - 1 || Math.abs(y) >= HW - 1) continue;
        M.ring(x, y, 0.12 + e * 0.75, [0.7 * g, 0.8 * g, 0.95 * g], (1 - e) * 0.5);
        // and a little crown of it, for the first instant
        if (wx && e < 0.3 && i % 3 === 0) M.streak([x, 0.02, y], [x, 0.18 + e * 1.5, y], 0.07, [0.8 * g, 0.9 * g, 1.05 * g], 1 - e * 3);
      }
    } else if (w === 'snow') {
      const bl = wx && this.arena.id === 'frost';
      fall.push({ v: bl ? [15, -11, 17] : [4, -7.5, 2.5], w: bl ? 0.15 : 0.17, l: 0, snow: true, col: [0.95, 0.98, 1.05, bl ? 0.8 : 0.85], n: hi ? (bl ? 1100 : wx ? 1200 : 800) : bl ? 600 : 480 });
      // and in a blizzard, the rest of it coming at you sideways
      if (bl) fall.push({ v: [24, -17, 40], w: 0.1, l: 0.75, snow: false, col: [0.95, 0.98, 1.05, 0.5], n: hi ? 1300 : 500, off: 41 });
    } else if (w === 'dust') {
      const k = 0.35 + out * 0.65;
      fall.push({ v: wx === 'wind' ? [9, -0.8, 17] : [1.4, -0.35, -0.9], w: 0.075, l: 0, snow: true, col: [li.lampC[0] * 0.75 * k, li.lampC[1] * 0.75 * k, li.lampC[2] * 0.75 * k, 0.5], n: hi ? 320 : 160 });
    }
    if (wx && this.wind[2] > 0.04 && (wx === 'wind' || wx === 'storm' || this.arena.id === 'frost')) this.gusts(M, t, amb, lx, lz);
    if (wx === 'fog') {
      // banks of it coming across
      const c: V3 = [li.fog[0] / Math.max(0.05, amb[0]), li.fog[1] / Math.max(0.05, amb[1]), li.fog[2] / Math.max(0.05, amb[2])];
      const n = gl.q > 1 ? 7 : gl.q ? 4 : 0;
      for (let i = 0; i < n; i++) {
        const q = (t * 0.012 + i * 0.381) % 1;
        const x = lx - 46 + ((i * 37.7 + Math.floor(t * 0.012 + i * 0.381) * 61) % 104);
        const y = lz + (q - 0.5) * 150;
        M.puff(G(x, y, 4 + (i % 3) * 3), 15 + (i % 4) * 3, sc(c, 1.12), Math.sin(Math.PI * q) * 0.2, (i * 0.27) % 1, i + t * 0.02);
      }
    }
    // quick off the mark, quick to go
    gl.flash = fx.flash > 0 ? [...glow(fx.flashColor), Math.min(1, fx.flash * fx.flash * 1.7) * CALM.flash] : [0, 0, 0, 0];
    gl.air(this.vp, amb, t, fall, [lx + (this.look[0] - this.eye[0]) * 0.1, 23, lz + (this.look[2] - this.eye[2]) * 0.1]);
  }

  /** Wind you can see: thin lines of it tearing across low down, and what it lifts off the floor. */
  private gusts(M: Motes, t: number, amb: V3, lx: number, lz: number) {
    const [wx, wz, k] = this.wind;
    const cold = this.arena.id === 'frost';
    const n = this.gl.q > 0 ? 15 : 8;
    for (let i = 0; i < n; i++) {
      const q = t * (0.42 + (i % 5) * 0.07) + i * 0.618;
      const c = Math.floor(q);
      const e = q - c;
      const h1 = Math.abs(Math.sin(c * 12.9898 + i * 78.233) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(c * 39.346 + i * 11.135) * 24634.6345) % 1;
      const go = (e - 0.5) * (74 + 40 * k);
      const x0 = lx + (h1 - 0.5) * 92 + wx * go;
      const y0 = lz + (h2 - 0.5) * 44 + wz * go;
      const z = 0.5 + ((h1 * 7) % 1) ** 2 * 7;
      const a = Math.sin(Math.PI * e) * Math.max(0, k - 0.12) * (cold ? 0.36 : 0.24);
      if (a < 0.01) continue;
      // a line with a lazy bend in it
      const at = (u: number): V3 => G(x0 - wx * u * 15 - wz * Math.sin(u * 2.4 + i + t) * 1.5, y0 - wz * u * 15 + wx * Math.sin(u * 2.4 + i + t) * 1.5, z + Math.sin(u * 3 + i) * 0.4);
      for (let j = 0; j < 4; j++) M.tail(at(1 - j / 4), at(1 - (j + 1) / 4), 0.1 + j * 0.05, 0.15 + j * 0.05, j / 4, (j + 1) / 4, [0.4 + amb[0] * 0.5, 0.4 + amb[1] * 0.5, 0.42 + amb[2] * 0.5], [0.4 + amb[0] * 0.5, 0.4 + amb[1] * 0.5, 0.42 + amb[2] * 0.5], 0, a);
      if (i % 2) continue;
      const c2 = cold ? [1.25, 1.3, 1.4] : glow(this.arena.dust.replace(/rgba\((\d+),(\d+),(\d+).*/, (_, r, g, b) => `#${[r, g, b].map((q: string) => (+q).toString(16).padStart(2, '0')).join('')}`), 0.9);
      M.puff(G(x0, y0, 0.6 + e * 1.6), 1.4 + e * 3.4, c2 as V3, a * (cold ? 1.1 : 0.7), h1, i + t * 0.6);
    }
  }

  /** What a ball in flight drags behind it: a comet in your colours for a shot, a thin line for a pass, fire if it's hot. */
  private tail(M: Motes, v: RView) {
    const b = v.ball;
    const tr = v.tail || this.fx.trail;
    if (b.mode === BM.HELD || (v.replay && !v.tail)) return;
    const shot = b.mode === BM.SHOT;
    if (!shot && b.mode !== BM.PASS && !b.hot) return;
    const at = G(b.x, b.y, Math.max(0.42, b.z));
    const tl = b.fromTeam === 0 ? this.trail : this.trail2;
    const col = (i: number, hot: boolean): V3 => (hot ? [3.2, 0.75, 0.06] : tl.spin && shot ? sc(hue(tl.arc ? tl.arc[0] + (tl.arc[1] - tl.arc[0]) * (0.5 + 0.5 * Math.sin(v.t * 3 + i * 0.35)) : v.t * 0.9 + i * 0.09) as unknown as V3, 2.6) : shot ? (tl.to ? mix3(glow(tl.to, 3.2), glow(tl.glow, 2.6), Math.max(0, Math.min(1, (i / tr.length - 0.42) / 0.45))) : glow(tl.glow, 2.6)) : [0.8, 0.85, 0.95]);
    M.glow(at, shot || b.hot ? 2.1 : 1.3, b.hot ? [2.2, 0.8, 0.12] : shot ? col(tr.length, false) : [0.6, 0.65, 0.75], 0.55);
    const n = tr.length;
    if (n < 2) return;
    const smoke = shot && tl.id === 'smoke';
    const pts: V3[] = tr.map((q) => G(q.x, q.y, Math.max(0.2, q.z)));
    if (len(sub(pts[n - 1], at)) > 0.2) pts.push(at);
    const m = pts.length - 1;
    for (let i = 0; i < m; i++) {
      const hot = tr[Math.min(i + 1, n - 1)].hot;
      // (one that changes colour stays lit further back, so you see what it turns into)
      const show = shot && !hot && (tl.to || tl.spin) ? 0.55 : 1;
      const u0 = (i / m) ** show;
      const u1 = ((i + 1) / m) ** show;
      const big = hot ? 1 : shot ? 0.78 : 0.3;
      if (smoke && !hot) M.ink(pts[i], pts[i + 1], 0.35 + (1 - u0) * 0.9, 0.35 + (1 - u1) * 0.9, u0, u1, [0.09, 0.09, 0.1], 0.37, 0.9);
      M.tail(pts[i], pts[i + 1], big * (0.35 + 0.65 * u0), big * (0.35 + 0.65 * u1), u0, u1, col(i, hot), col(i + 1, hot), shot || hot ? (smoke ? 1.2 : 5) : 0.9, shot || hot ? 0.85 : 0.6);
      if (hot && i % 2 === 0) M.fire(pts[i + 1], 0.5 + (1 - u1) * 0.75, 0.25 + (1 - u1) * 0.6, 0.9, (i * 0.21 + v.t) % 1, 0.8);
    }
  }
}
