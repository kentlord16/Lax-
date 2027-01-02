// Canvas renderer: oblique 2.5D view of the floor, drawn entirely with code.
import { RIP_T } from './stance';
import { SNOW_BALL, TRAILS, Trail } from '../data/gear';
import { TOP, crownOf } from '../data/looks';
import { MASKS } from '../data/masks';
import { type MaskOff, STRAIGHT } from './maskoff';
import { shortName } from '../data/teams';
import { dense, edges } from '../fit';
import { LEAP_MAX, leapU, leapZ } from '../sim/air';
import { heart } from '../sim/heart';
import { RATTLED, ppState } from '../sim/sim';
import { perfectWin } from '../sim/traits';
import { AIM_REACH, BM, CORNER, CREASE_R, GOAL_DEPTH, GOAL_H, GOAL_HALF, aimHeight, GOAL_X, GRIT_TIME, HL, HW, PH, PS, RAGE_AT, RAGE_TIME, S, TeamDef, dirOf, styLinks } from '../sim/types';
import { tooFarBack } from '../sim/util';
import { Arena, LIGHT_MARGIN, buildChain, buildFloor, buildGrain, buildLights } from './arenas';
import { CALM, Fx } from './fx';
import { PERK_ART, RAR_COL } from '../data/perkart';
import { RULE_ART } from '../data/partyart';
import type { Card } from '../school';
import type { Month } from '../season';
import { SIGN, signCol, spray } from '../data/seasonart';
import { snowy } from '../weather';
import type { RapidHud } from './rapidhud';
import type { BarrageHud } from './barragehud';
import { flatNet } from './netflat';
import type { GradeHud } from './gradehud';
import type { Dare, Dares } from '../dares';
import type { Chore } from './match';
import { GL3, sharedGL } from './gl3';
import { getCrew, peekCrew } from './crew3';
import { getModels, peekModels } from './models';
import { SAVER, Watch } from './pace';
import { ARENAS } from './arenas';
import { type Act, Scene3, type Shot } from './scene3d';

export const YS = 0.74;
export const ZS = 0.95;
// broadcast camera: a sideline camera up in the seats, so the far boards are smaller than the near ones
const PD = 170; // feet from the camera to the point it is looking at
const PHK = 96; // camera height: sets how flat the floor looks
const PKZ = 0.9; // how tall things stand
export const FONT = '"Anton", "Lax Marks", Impact, "Arial Black", sans-serif';
export const FONT2 = '"Permanent Marker", "Comic Sans MS", cursive';

export const SKIN = ['#f5d0b0', '#e2b48c', '#c8935f', '#a26a3d', '#7a4a28', '#54301a'];

export interface RP {
  id: number;
  team: number;
  gk: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  st: number;
  stT: number;
  run: number;
  charge: number;
  stam: number;
  lay?: boolean;
  /** Feet planted at a man's shoulder: he's setting a pick. */
  set?: boolean;
  air?: number;
  /** In a replay, how he went down: seconds since, seconds in the air (-1 he wasn't), times over (-1 barely off the floor), on his back (1) or
   *  his face (-1), and how far round he was turned by it. */
  fl?: [number, number, number, number, number?];
  /** And if he's just run into somebody himself: seconds since, how hard, and which way he was facing when he did. */
  rm?: [number, number, number];
  /** And: what's left of his follow-through, whether it was behind his back, and of the jolt from a hit. */
  sh?: number;
  bb?: boolean;
  ht?: number;
  /** Same for a pass (and which way it went, on the floor), a catch, a pick-up and a pump fake; and which shot it is (RIP). */
  pa?: number;
  pw?: number;
  cg?: number;
  sp?: number;
  fk?: number;
  /** Lifting a stick, or having it lifted (`FX.liftT`). */
  lf?: number;
  sk?: number;
  /** A goalie who's lost his mask: seconds since it went (PARKED: it's been put on top of his net). */
  mk?: number;
}
export interface RB {
  x: number;
  y: number;
  z: number;
  owner: number;
  mode: number;
  hot: boolean;
  fromTeam?: number;
  /** Who a pass is on its way to. */
  tgt?: number;
  /** Where a shot's headed on the goal line (across it, and up), and what'll come of it (`OUT`). Not known to somebody playing on your phone. */
  ty?: number;
  tz?: number;
  out?: number;
}

export interface Kit {
  c1: string;
  c2: string;
  c3: string;
  shorts: string;
}

export interface RView {
  s: S;
  P: RP[];
  ball: RB;
  me: number; // team the viewer plays, -1 for none
  ctl?: number; // who that's running, when it isn't the runner the sim's got down for it (your goalie, with somebody in on him)
  t: number;
  replay: boolean;
  /** Set while the play of the game runs: who scored and how. */
  potg?: string;
  /** Clutch Moment objective. */
  goal?: string;
  /** The moment's been called one way or the other: no stat cards over the top of it. */
  called?: boolean;
  demo: boolean;
  hint: string;
  dt: number;
  passTo: number; // teammate a pass would go to right now, -1 for none
  aim?: number; // aim across the goal mouth -1..1, NaN = auto
  aimZ?: number; // aim low..high -1..1, NaN = none
  odds?: number; // chance this look goes in if the release is clean
  /** The main thing wrong with it, if there is one. */
  why?: 'far' | 'angle' | 'man' | 'lane' | 'goalie' | '';
  /** Seconds till a pass lands on your man's stick, -1 for none; whose feet the ring goes round; and when it's one of theirs about to
   *  let go, 1 for not near enough to him yet and 2 for within reach. */
  snap?: number;
  snapOn?: number;
  foe?: number;
  mode?: number; // 3D camera: 0 attacking, 1 defending
  /** Who a close shot's about, when that isn't whoever scored. */
  on?: number;
  brk?: boolean; // someone is in alone: the camera leans in
  /** How fast the game is running against the clock on the wall (slow motion is under 1). */
  k?: number;
  /** 0 in play .. 1 when there's nothing to press: the markers and the map get out of the picture. */
  calm?: number;
  /** The game's done and this is for show: nothing on the glass but the picture. */
  show?: boolean;
  /** Between quarters: who the picture's of, what he did, how far across it he is, and whether a tap moves it on. */
  man?: { p: number; say: string; at: number; skip: boolean; on: boolean };
  /** In a replay: where the ball's just been. */
  tail?: { x: number; y: number; z: number; hot: boolean }[];
  /** JUST YOU: where he's wanted (how brightly, and whether it's now or never), and which of theirs is his (-1 none). */
  spot?: { x: number; y: number; a: number; cut: boolean };
  mark?: number;
}

/** On the way from one shot to another (0..1), in whose colours, with whose name on it. */
export interface Wipe {
  k: number;
  c: [string, string];
  mark: string;
}

const LOOK_WHY = { far: 'GET CLOSER', angle: 'NO ANGLE', man: 'MAN ON YOU', lane: 'BODIES IN THE WAY', goalie: "HE’S THERE", '': '' };

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function shade(h: string, f: number): string {
  const [r, g, b] = hexRgb(h);
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
export function lum(h: string): number {
  const [r, g, b] = hexRgb(h);
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
}
function colDist(a: string, b: string): number {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]);
}

export function makeKits(teams: [TeamDef, TeamDef]): [Kit, Kit] {
  const k = (t: TeamDef, alt: boolean): Kit =>
    alt ? { c1: t.c2, c2: t.c1, c3: t.c3, shorts: shade(t.c1, -0.3) } : { c1: t.c1, c2: t.c2, c3: t.c3, shorts: shade(t.c1, -0.45) };
  const clash = colDist(teams[0].c1, teams[1].c1) < 150;
  return [k(teams[0], false), k(teams[1], clash)];
}

const FAR: [number, number][] = [];
const NEAR: [number, number][] = [];
(function outline() {
  const c = CORNER;
  FAR.push([-HL, 0], [-HL, -HW + c]);
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI + (i / 8) * (Math.PI / 2);
    FAR.push([-HL + c + Math.cos(a) * c, -HW + c + Math.sin(a) * c]);
  }
  for (let x = -HL + c + 10; x < HL - c; x += 10) FAR.push([x, -HW]);
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    FAR.push([HL - c + Math.cos(a) * c, -HW + c + Math.sin(a) * c]);
  }
  FAR.push([HL, 0]);
  for (const p of FAR) NEAR.push([p[0], -p[1]]);
})();

/** Style chain colours by length: x2, x3, x4 and up. */
const STY_COL = ['#3cf0ff', '#ff3fa4', '#ffd23f'];

/** How rich the 3D picture is: 2 everything, 1 no lens blur and lighter shadows, 0 the least. AUTO starts from a guess
 *  about the device and keeps whatever the frame-time watchdog settled on. */
export type GfxMode = 'auto' | 'high' | 'smooth';
const gfx: { mode: GfxMode; q: number; k: number } = { mode: 'auto', q: 2, k: 1 };
/** How sharp the 3D is drawn on this device, as a share of its pixels. */
export const gfxScale = () => gfx.k;
const GFXK = 'concrete-lax-gfx';
/** How long a phone that was turned down has to have kept up before it's given another go at the next one up. */
const TRY_AGAIN = 3 * 864e5;
let gfxAt = 0;
function learnGfx(q: number, k: number, down = false) {
  gfx.q = q;
  gfx.k = k;
  if (down) gfxAt = Date.now();
  try {
    localStorage.setItem(GFXK, JSON.stringify({ q, k, at: gfxAt }));
  } catch {
    // private browsing: it just measures again next time
  }
}
/** The city was too much for it: the plainest there is everywhere else too, from the off. */
export const plainGfx = (k: number) => {
  if (gfx.mode === 'auto') learnGfx(0, k, true);
};
/** How big everything on the glass is on a screen this size. */
export const hudScale = (w: number, h: number) => Math.max(0.75, Math.min(1.5, Math.min(h / 390, w / 760)));
/** How much this phone can take: 2 everything .. 0 the least. */
export const gfxQ = () => gfx.q;
export function setGfx(mode: GfxMode, fresh = false) {
  gfx.mode = mode;
  SAVER.all = mode !== 'auto';
  if (mode === 'high') [gfx.q, gfx.k] = [2, 1];
  else if (mode === 'smooth') [gfx.q, gfx.k] = [0, 0.75];
  else {
    const n = navigator as unknown as { deviceMemory?: number };
    [gfx.q, gfx.k] = [(n.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 4 ? 1 : 2, 1];
    try {
      if (fresh) localStorage.removeItem(GFXK);
      let l = JSON.parse(localStorage.getItem(GFXK) || 'null');
      // (a plain number's from somebody trying it out)
      if (typeof l === 'number') l = { q: l, k: 1, at: Date.now() };
      // it may have been a hot day: give a phone that was turned down a little room to climb back
      if (l && l.q >= 0 && l.q <= 2 && l.k > 0.3 && l.k <= 1) {
        gfxAt = l.at || 0;
        [gfx.q, gfx.k] = [l.q, Math.min(1, l.k * 1.1)];
        // (and one that's been fine for days might have only been busy with something else at the time)
        if (l.q < 2 && l.k === 1 && Date.now() - gfxAt > TRY_AGAIN) learnGfx(l.q + 1, 1, true);
      }
    } catch {
      // nothing learned yet
    }
  }
}

export interface Badge {
  id: string;
  name: string;
  n: number;
  rar: number;
  at: number;
  /** Its own colour, when it isn't a perk. */
  col?: string;
  /** The ones that run for a while: how much of it's left, 1..0. */
  left?: number;
}

/** One of tonight's rules, as the opening card shows it. */
export interface RuleCard {
  id: string;
  name: string;
  d: string;
  color: string;
}

export class Renderer {
  /** Style chain chips: the length last drawn, when it last grew, and when it broke (for the fade). */
  private styN = [0, 0];
  private styAt = [-9, -9];
  private styGone = [Infinity, Infinity];
  /** The move that last joined your chain, named under the chip for a moment. */
  styTag = { txt: '', at: -9 };
  ctx: CanvasRenderingContext2D;
  W = 0;
  H = 0;
  dpr = 1;
  cam = { x: 0, y: 0, z: 7 };
  zoomMul = 1;
  userZoom = 1;
  /** The shot trail your side wears. */
  trail: Trail = TRAILS[0];
  trail2: Trail = TRAILS[0];
  floorTex: HTMLCanvasElement;
  lights: HTMLCanvasElement | null;
  grain: HTMLCanvasElement;
  chain: CanvasPattern | null = null;
  kits: [Kit, Kit];
  crowdSeed: number[] = [];
  ox = 0;
  oy = 0;
  ui = 1; // HUD scale
  persp = false; // broadcast (perspective) camera; off gives the flat overhead look
  padR = 0; // extra world feet the camera may show past the right end, so thumbs don't cover the net
  gl: Scene3 | null = null; // the 3D view, when WebGL is there
  lefty = false;
  /** How far in the camera and the corners of this phone come. */
  inn = { l: 0, r: 0, b: 0 };
  /** What goes along the bottom goes this far up it: over the bar an iPhone draws there. */
  private foot = 0;
  touch = false;
  /** WINNER STAYS: each side's perks as badges; `at` is when it last did something. */
  badges: [Badge[], Badge[]] | null = null;
  /** What the first draw says instead of FACE-OFF: a title and a line. */
  foCard: [string, string] | null = null;
  /** The same for this one draw, whenever it is: a title, a line and a colour. The line stays up till the whistle. */
  foSay: [string, string, string] | null = null;
  /** BLOCK PARTY: tonight's two rules, for the opening card. */
  rules: RuleCard[] | null = null;
  /** The dare on now, and what last happened with one. */
  dares: Dares | null = null;
  dareAt: { t: number; k: 'new' | 'up' | 'won' | 'lost'; d: Dare } | null = null;
  /** The block's third star, when it last moved. */
  jobAt: { t: number; k: 'up' | 'won' | 'lost'; n: number; j: Chore } | null = null;
  /** The month's things: when you last got to one, and how many that makes. */
  lootAt: { t: number; n: number; m: Month } | null = null;
  /** School: no scoreboard, map or clocks; the lesson card instead. */
  lesson: Card | null = null;
  /** RAPID FIRE: its own points and its own clock. */
  rapid: RapidHud | null = null;
  barrage: BarrageHud | null = null;
  /** How far it is from the last tick to this picture, 0..1. */
  part = 1;
  /** Their captain: his name and his face. And what he's saying right now. */
  foe: { name: string; pic: HTMLCanvasElement } | null = null;
  yap: { t: number; text: string; life: number; L?: string[] } | null = null;
  private cardAt = { key: '', t: 0 };
  /** Spell out how the draw works (the first few games only). */
  tips = true;
  private art: Record<string, Path2D> = {};
  private scoreSeen = [-1, -1];
  private scorePop = [0, 0];
  private lastCtrl = -1;
  private switchT = 0;
  private lastPassTo = -1;
  private passPopT = 0;
  private passNameT = 0;
  private pv = [0, 0, 0];

  constructor(
    public canvas: HTMLCanvasElement,
    public arena: Arena,
    public teams: [TeamDef, TeamDef],
    public fx: Fx,
  ) {
    this.ctx = canvas.getContext('2d')!;
    const old = document.getElementById('game3d');
    if (old) old.style.display = 'none';
    this.floorTex = buildFloor(arena);
    this.lights = buildLights(arena);
    this.grain = buildGrain();
    this.chain = this.ctx.createPattern(buildChain('rgba(210,215,220,0.5)'), 'repeat');
    this.kits = makeKits(teams);
    for (let i = 0; i < 400; i++) this.crowdSeed.push(Math.random());
    this.resize();
  }

  /** Different crews out there (a menu showing you who's who). */
  /** MASK OFF: how it's going with their goalie, his picture, and when that last changed. */
  mask: { m: MaskOff; pic: HTMLCanvasElement | null; at: number } | null = null;
  /** Something's happened to the mask on the goalie at that end. */
  crack(t: number, n: number, tape: number) {
    this.gl?.crack(t, n, tape);
  }

  rekit(teams: [TeamDef, TeamDef]) {
    this.teams = teams;
    this.kits = makeKits(teams);
    this.gl?.rekit(teams, this.kits);
  }

  /** Switch to the 3D view. False (and nothing changes) if the device has no WebGL. */
  use3d(): boolean {
    const g = sharedGL(this.canvas);
    if (!g) return false;
    g.q = gfx.q;
    try {
      this.gl = new Scene3(g, this.arena, this.teams, this.kits, this.fx);
    } catch (e) {
      if (import.meta.env?.DEV) console.error(e);
      this.gl = null;
      return false;
    }
    this.gl.refl = g.q > 0;
    // a phone may take the context away while the app is in the background: rebuild what lived in it
    g.onRestore = () => {
      const o = this.gl;
      if (!o) return;
      const n = new Scene3(g, this.arena, this.teams, this.kits, this.fx);
      n.refl = o.refl;
      n.demo = o.demo;
      n.celly = o.celly;
      n.head = o.head;
      n.head2 = o.head2;
      n.hoist = o.hoist;
      this.gl = n;
      this.resize();
    };
    g.canvas.style.display = 'block';
    this.resize();
    return true;
  }

  destroy() {
    if (this.gl) this.gl.dispose();
    this.gl = null;
  }

  /** Floor point to screen: [x, y, pixels per foot]. The array is reused, so read it straight away. */
  pt(x: number, y: number, z = 0): number[] {
    if (this.gl) return this.gl.project(x, y, z, this.pv);
    this.pv[0] = this.X(x, y);
    this.pv[1] = this.Y(y, z);
    this.pv[2] = this.S(y);
    return this.pv;
  }

  /** 3D resolution scale on top of the device ratio, eased down when frames run long. */
  private glk = gfx.k;
  private watch = new Watch();
  /** Dots to a pixel for the floor and the men. (A tablet's got twice as many to fill as a phone: they all get filled on the top setting only.) */
  private fine() {
    return this.gl!.gl.q > 1 ? this.dpr : Math.min(this.dpr, 2);
  }
  /** Frame-time watchdog: on a struggling phone drop the costly effects first, then shrink the 3D canvas; grow
   *  the canvas back when there's headroom. What it settles on is remembered for the next game.
   *  The HUD canvas keeps full resolution so text stays sharp. (True: leave this one out. See `Watch`.) */
  pace(ms: number) {
    if (!this.gl || (window as unknown as { __fixedRes?: boolean }).__fixedRes) return false;
    const least = Math.min(1, Math.max(0.5, 1 / this.dpr));
    const k = this.glk;
    const q = this.gl.gl.q;
    const say = this.watch.see(ms, k > least || q > 0);
    if (say === 'lost') {
      const to = gfx.mode === 'high' ? q : 0;
      if (k > least || q > to) this.settle(to, least, true);
    } else if (say === 'slow' && (k > least || q > 0)) {
      // effects, a little sharpness, more effects, then as much sharpness as it takes
      if (q === 2 && gfx.mode !== 'high') this.settle(1, k, true);
      else if (q === 1 && k <= 0.82) this.settle(0, k, true);
      else this.settle(q, Math.max(least, k * 0.82), true);
    } else if (say === 'fast' && k < 1) this.settle(q, Math.min(1, k * 1.15), false);
    return say === 'skip';
  }
  /** This much of it, this sharp, from here on. */
  private settle(q: number, k: number, down: boolean) {
    this.glk = k;
    this.gl!.gl.q = q;
    this.gl!.refl = q > 0;
    this.gl!.gl.resize(this.W, this.H, this.fine() * k);
    if (gfx.mode === 'auto') learnGfx(q, k, down);
  }

  resize() {
    const dpr = dense();
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.dpr = dpr;
    this.W = w;
    this.H = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ui = hudScale(w, h);
    this.inn = edges();
    this.foot = Math.max(0, this.inn.b - 4);
    if (this.gl) {
      this.gl.gl.resize(w, h, this.fine() * this.glk);
      this.gl.W = w;
      this.gl.H = h;
    }
  }

  baseZoom() {
    return Math.min(this.W / 112, this.H / (60 * YS)) * this.userZoom * (this.persp ? 0.92 : 1);
  }

  private dep(y: number) {
    return Math.max(30, PD + this.cam.y - y);
  }
  /** Pixels per foot at floor depth y. */
  S(y: number) {
    return this.persp ? (this.cam.z * PD) / this.dep(y) : this.cam.z;
  }
  /** How much a foot of depth is squashed on screen at y, relative to a foot of width. */
  ys(y: number) {
    return this.persp ? PHK / this.dep(y) : YS;
  }
  X(x: number, y: number) {
    return (x - this.cam.x) * this.S(y) + this.W / 2 + this.ox;
  }
  Y(y: number, z = 0) {
    if (!this.persp) return (y - this.cam.y) * this.cam.z * YS + this.H / 2 + this.oy - z * this.cam.z * ZS;
    const k = PD / this.dep(y);
    return this.H / 2 + this.oy + this.cam.z * (PHK * (k - 1) - z * k * PKZ);
  }
  /** Screen y of a point dy feet nearer than the camera target, without shake. */
  private relY(dy: number, z: number) {
    const k = PD / Math.max(30, PD - dy);
    return this.H / 2 + this.cam.z * (PHK * (k - 1) - z * k * PKZ);
  }
  /** Lay a flat image over a rectangle of floor. */
  private warp(img: HTMLCanvasElement, wx0: number, wy0: number, wx1: number, wy1: number) {
    const g = this.ctx;
    if (!this.persp) {
      g.drawImage(img, this.X(wx0, 0), this.Y(wy0), (wx1 - wx0) * this.cam.z, (wy1 - wy0) * this.cam.z * YS);
      return;
    }
    const yTop = Math.max(0, Math.floor(this.Y(wy0)));
    const yBot = Math.min(this.H, this.Y(wy1));
    const step = 2;
    const inv = (sy: number) => {
      const k = 1 + (sy - this.H / 2 - this.oy) / (this.cam.z * PHK);
      return k > 0.05 ? this.cam.y + PD - PD / k : -1e6;
    };
    let a = Math.max(wy0, inv(yTop));
    for (let sy = yTop; sy < yBot; sy += step) {
      const b = Math.min(wy1, inv(sy + step));
      if (b > a) {
        const m = (a + b) / 2;
        const sc = this.S(m);
        const xa = Math.max(wx0, this.cam.x - (this.W / 2 + this.ox + 4) / sc);
        const xb = Math.min(wx1, this.cam.x + (this.W / 2 - this.ox + 4) / sc);
        if (xb > xa) {
          const fx = img.width / (wx1 - wx0);
          const fy = img.height / (wy1 - wy0);
          g.drawImage(img, (xa - wx0) * fx, (a - wy0) * fy, (xb - xa) * fx, Math.max(0.5, (b - a) * fy), this.X(xa, m), sy, (xb - xa) * sc, step + 0.6);
        }
      }
      a = b;
    }
  }
  /** Add an arc lying on the floor to the current path. */
  private floorArc(cx: number, cy: number, r: number, a0: number, a1: number) {
    const g = this.ctx;
    const n = 30;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i) g.lineTo(this.X(x, y), this.Y(y));
      else g.moveTo(this.X(x, y), this.Y(y));
    }
  }

  follow(tx: number, ty: number, dt: number, snap = false, mode = 0, focus?: { x: number; y: number }) {
    if (this.gl) {
      this.gl.zoom = this.userZoom;
      this.gl.follow(tx, ty, dt, snap, mode, focus);
      return;
    }
    const z = this.baseZoom() * this.zoomMul * (1 + this.fx.zoomKick * 0.06);
    const cam = this.cam;
    cam.z += (z - cam.z) * Math.min(1, dt * 4);
    if (snap) cam.z = z;
    const hw = this.W / 2 / cam.z;
    const hh = this.H / 2 / (cam.z * YS);
    const mx = HL + 9 - hw;
    tx = mx > 0 ? Math.max(-mx, Math.min(mx + this.padR, tx)) : 0;
    let top = -(HW + 24) + hh;
    let bot = HW + 8 - hh;
    if (this.persp) {
      // keep the top of the far glass and the near boards on screen
      const solve = (z: number, target: number, lo: number, hi: number) => {
        for (let i = 0; i < 22; i++) {
          const m = (lo + hi) / 2;
          if (this.relY(m, z) < target) lo = m;
          else hi = m;
        }
        return (lo + hi) / 2;
      };
      top = -HW - solve(11, 2, -260, 0);
      bot = HW + 5 - solve(0, this.H - 2, 0, PD - 31);
    }
    ty = top < bot ? Math.max(top, Math.min(bot, ty)) : (top + bot) / 2;
    const k = snap ? 1 : Math.min(1, dt * 5.5);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // ------------------------------------------------------------ world

  private rinkPath(g: CanvasRenderingContext2D) {
    g.beginPath();
    g.moveTo(this.X(FAR[0][0], FAR[0][1]), this.Y(FAR[0][1]));
    for (const p of FAR) g.lineTo(this.X(p[0], p[1]), this.Y(p[1]));
    for (let i = NEAR.length - 1; i >= 0; i--) g.lineTo(this.X(NEAR[i][0], NEAR[i][1]), this.Y(NEAR[i][1]));
    g.closePath();
  }

  private backdrop(v: RView) {
    const g = this.ctx;
    const a = this.arena;
    const horizon = this.Y(-HW, 3);
    const gr = g.createLinearGradient(0, horizon - 220, 0, horizon);
    gr.addColorStop(0, a.sky[1]);
    gr.addColorStop(1, a.sky[0]);
    g.fillStyle = gr;
    g.fillRect(0, 0, this.W, Math.max(0, horizon));
    const z = this.S(-HW - 12);
    const par = (wx: number, f: number) => this.W / 2 + (wx - this.cam.x) * z * f + this.ox;
    const base = horizon;
    const cs = this.crowdSeed;
    if (a.backdrop === 'skyline' || a.backdrop === 'neon') {
      for (let i = 0; i < 40; i++) {
        const wx = -260 + i * 13;
        const x = par(wx, 0.45);
        const w = (8 + cs[i] * 8) * z * 0.6;
        if (x + w < 0 || x > this.W) continue;
        const h = (14 + cs[i + 50] * 34) * z * 0.6;
        g.fillStyle = a.backdrop === 'neon' ? '#0d0a18' : '#1c1622';
        g.fillRect(x, base - h, w, h);
        g.fillStyle = a.backdrop === 'neon' ? (i % 3 ? '#3cf0ff' : '#ff3fa4') : '#ffcf7a';
        g.globalAlpha = 0.55;
        for (let k = 0; k < 6; k++) {
          if (cs[(i * 7 + k * 13) % 400] < 0.55) continue;
          g.fillRect(x + w * (0.15 + 0.6 * cs[(i + k * 5) % 400]), base - h * (0.2 + 0.12 * k), w * 0.14, h * 0.05);
        }
        g.globalAlpha = 1;
      }
      if (a.backdrop === 'skyline') {
        const sx = par(40, 0.2);
        g.fillStyle = 'rgba(255,210,120,0.5)';
        g.beginPath();
        g.arc(sx, base - 16 * z * 0.5, 9 * z * 0.5, 0, Math.PI * 2);
        g.fill();
      }
    } else if (a.backdrop === 'containers') {
      const cols = ['#8a3b2a', '#2f5f7a', '#3d6b45', '#7a6a2f', '#5a3a6a'];
      for (let i = 0; i < 30; i++) {
        const x = par(-240 + i * 17, 0.6);
        const w = 16 * z * 0.6;
        if (x + w < 0 || x > this.W) continue;
        const stack = 1 + Math.floor(cs[i] * 3);
        for (let k = 0; k < stack; k++) {
          const h = 6.5 * z * 0.6;
          g.fillStyle = cols[Math.floor(cs[i * 3 + k] * cols.length)];
          g.fillRect(x, base - h * (k + 1), w - 2, h - 1);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          for (let q = 1; q < 8; q++) g.fillRect(x + (w * q) / 8, base - h * (k + 1), 1, h - 1);
        }
      }
    } else if (a.backdrop === 'stands') {
      g.fillStyle = '#1b130c';
      g.fillRect(0, 0, this.W, Math.max(0, base));
      for (let r = 0; r < 9; r++) {
        const y = base - (4 + r * 3.1) * z * 0.7;
        for (let i = 0; i < 90; i++) {
          const x = par(-150 + i * 3.4 + (r % 2) * 1.7, 0.85);
          if (x < -10 || x > this.W + 10) continue;
          const c = cs[(i * 3 + r * 17) % 400];
          if (c < 0.12) continue;
          const bob = Math.abs(Math.sin(v.t * 8 + i * 1.3 + r)) * this.fx.hype * 5;
          g.fillStyle = c < 0.4 ? '#6d5a48' : c < 0.7 ? '#8a7a6a' : c < 0.85 ? this.kits[0].c1 : this.kits[1].c1;
          g.fillRect(x - 3, y - bob, 6, 7);
          g.fillStyle = SKIN[Math.floor(c * 60) % 6];
          g.fillRect(x - 2, y - 4 - bob, 4, 4);
        }
      }
    } else if (a.backdrop === 'tunnel') {
      g.fillStyle = '#2a2d31';
      g.fillRect(0, 0, this.W, Math.max(0, base));
      for (let i = 0; i < 26; i++) {
        const x = par(-230 + i * 19, 0.7);
        if (x < -80 || x > this.W + 80) continue;
        g.fillStyle = '#16181b';
        g.fillRect(x, base - 26 * z * 0.7, 3 * z * 0.7, 26 * z * 0.7);
        g.fillStyle = '#0a0b0c';
        g.beginPath();
        g.ellipse(x + 10 * z * 0.7, base, 6 * z * 0.7, 12 * z * 0.7, 0, Math.PI, 0);
        g.fill();
      }
      g.fillStyle = '#f2c230';
      g.fillRect(0, base - 15 * z * 0.7, this.W, 2);
    } else if (a.backdrop === 'pines') {
      for (let i = 0; i < 60; i++) {
        const x = par(-250 + i * 8.5 + cs[i] * 4, 0.55);
        if (x < -60 || x > this.W + 60) continue;
        const h = (12 + cs[i + 80] * 16) * z * 0.6;
        g.fillStyle = cs[i] < 0.5 ? '#24423a' : '#1c362f';
        g.beginPath();
        g.moveTo(x, base - h);
        g.lineTo(x + h * 0.28, base);
        g.lineTo(x - h * 0.28, base);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.beginPath();
        g.moveTo(x, base - h);
        g.lineTo(x + h * 0.1, base - h * 0.66);
        g.lineTo(x - h * 0.1, base - h * 0.66);
        g.fill();
      }
    }
    // ground strip between backdrop and boards
    g.fillStyle = a.ground;
    g.fillRect(0, Math.max(0, base), this.W, this.H);
  }

  private crowd(v: RView) {
    const a = this.arena;
    if (a.crowd <= 0) return;
    const g = this.ctx;
    const z = this.S(-HW - 4);
    const cs = this.crowdSeed;
    const x0 = this.cam.x - this.W / 2 / z - 4;
    const x1 = this.cam.x + this.W / 2 / z + 4;
    for (let r = 2; r >= 0; r--) {
      const wy = -HW - 2.2 - r * 2.3;
      const wz = 1.2 + r * 2.4;
      const step = 2.7;
      const i0 = Math.floor(Math.max(x0, -HL + 4) / step);
      const i1 = Math.ceil(Math.min(x1, HL - 4) / step);
      for (let i = i0; i <= i1; i++) {
        const k = ((i + 200) * 7 + r * 31) % 400;
        const c = cs[k];
        if (c > a.crowd) continue;
        if (Math.abs(i * step) < 24) continue; // penalty boxes / benches
        const wx = i * step + (r % 2) * 1.3;
        const bob = Math.abs(Math.sin(v.t * 9 + k)) * this.fx.hype * 1.1;
        const x = this.X(wx, wy);
        const y = this.Y(wy, wz + bob);
        const u = z;
        const q = cs[(k * 3) % 400];
        g.fillStyle = q < 0.45 ? '#2b2d33' : q < 0.7 ? '#4a4038' : q < 0.85 ? this.kits[0].c1 : this.kits[1].c1;
        g.fillRect(x - u * 0.9, y - u * 2.6, u * 1.8, u * 3);
        g.fillStyle = SKIN[k % 6];
        g.beginPath();
        g.arc(x, y - u * 3.2, u * 0.75, 0, Math.PI * 2);
        g.fill();
        if (this.fx.hype > 0.5 && q > 0.5) {
          g.strokeStyle = g.fillStyle;
          g.lineWidth = u * 0.4;
          g.beginPath();
          g.moveTo(x - u * 0.8, y - u * 2.2);
          g.lineTo(x - u * 1.3, y - u * 4.4 - bob * u);
          g.moveTo(x + u * 0.8, y - u * 2.2);
          g.lineTo(x + u * 1.3, y - u * 4.4 - bob * u);
          g.stroke();
        }
      }
    }
  }

  private floor() {
    const g = this.ctx;
    const a = this.arena;
    const z = this.cam.z;
    g.save();
    this.rinkPath(g);
    g.clip();
    this.warp(this.floorTex, -HL, -HW, HL, HW);
    // lines
    g.strokeStyle = a.line;
    g.lineWidth = Math.max(1.5, z * 0.32);
    g.globalAlpha = 0.9;
    const vline = (x: number) => {
      g.beginPath();
      g.moveTo(this.X(x, -HW), this.Y(-HW));
      g.lineTo(this.X(x, HW), this.Y(HW));
      g.stroke();
    };
    vline(0);
    g.globalAlpha = 0.6;
    vline(-22.5);
    vline(22.5);
    g.globalAlpha = 0.9;
    // faceoff circle
    g.beginPath();
    this.floorArc(0, 0, 11, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = a.line;
    g.beginPath();
    this.floorArc(0, 0, 1.1, 0, Math.PI * 2);
    g.fill();
    // creases and goal lines
    for (const sd of [-1, 1]) {
      const gx = sd * GOAL_X;
      g.beginPath();
      this.floorArc(gx, 0, CREASE_R, sd > 0 ? Math.PI / 2 : -Math.PI / 2, sd > 0 ? (Math.PI * 3) / 2 : Math.PI / 2);
      g.closePath();
      g.fillStyle = a.crease;
      g.fill();
      g.stroke();
      g.globalAlpha = 0.5;
      vline(gx);
      g.globalAlpha = 0.9;
    }
    g.globalAlpha = 1;
    g.restore();
  }

  private wall(pts: [number, number][], near: boolean, v: RView) {
    const g = this.ctx;
    const a = this.arena;
    const z = this.cam.z;
    const hb = 3.6;
    const ht = near ? 3.6 : 9;
    const rat = near ? 0 : Math.sin(v.t * 70) * this.fx.rattle * 2.5;
    const strip = (h0: number, h1: number) => {
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const x = this.X(pts[i][0], pts[i][1]);
        const y = this.Y(pts[i][1], h0);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      for (let i = pts.length - 1; i >= 0; i--) g.lineTo(this.X(pts[i][0], pts[i][1]) + (h1 > hb ? rat : 0), this.Y(pts[i][1], h1));
      g.closePath();
    };
    if (near) g.globalAlpha = 0.42;
    strip(0, hb);
    g.fillStyle = near ? shade(a.boards, -0.25) : a.boards;
    g.fill();
    strip(0, 0.7);
    g.fillStyle = a.kick;
    g.fill();
    g.globalAlpha = 1;
    // top rail
    g.strokeStyle = a.boardTrim;
    g.lineWidth = Math.max(2, z * 0.4);
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = this.X(pts[i][0], pts[i][1]);
      const y = this.Y(pts[i][1], hb);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    if (near) g.globalAlpha = 0.7;
    g.stroke();
    g.globalAlpha = 1;
    if (near) return;
    // tags on the far boards
    g.save();
    g.font = `${Math.round(hb * this.S(-HW) * ZS * 0.6)}px ${FONT2}`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const tags = a.tags;
    for (let i = 0; i < 6; i++) {
      const wx = -62 + i * 25;
      const x = this.X(wx, -HW);
      if (x < -150 || x > this.W + 150) continue;
      g.fillStyle = i % 2 ? shade(a.boardTrim, 0.1) : 'rgba(10,10,12,0.75)';
      g.globalAlpha = 0.75;
      g.fillText(tags[i % tags.length], x, this.Y(-HW, hb * 0.52));
    }
    g.restore();
    // glass or chain link above the boards
    strip(hb, ht);
    if (a.wall === 'chain' && this.chain) {
      g.fillStyle = this.chain;
      g.fill();
    } else {
      g.fillStyle = 'rgba(200,230,255,0.10)';
      g.fill();
    }
    g.strokeStyle = a.wall === 'chain' ? 'rgba(60,62,66,0.9)' : 'rgba(230,240,250,0.45)';
    g.lineWidth = Math.max(1.5, z * 0.22);
    for (let i = 0; i < pts.length; i += 2) {
      const x = this.X(pts[i][0], pts[i][1]);
      g.beginPath();
      g.moveTo(x, this.Y(pts[i][1], hb));
      g.lineTo(x + rat, this.Y(pts[i][1], ht));
      g.stroke();
    }
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = this.X(pts[i][0], pts[i][1]) + rat;
      const y = this.Y(pts[i][1], ht);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }

  private goalHalf(side: number, nearHalf: boolean) {
    const g = this.ctx;
    const z = this.cam.z;
    const gx = side * GOAL_X;
    const bx = side * (GOAL_X + GOAL_DEPTH);
    const rip = this.fx.net[side < 0 ? 0 : 1];
    const wob = Math.sin(rip * 30) * rip * 1.4;
    const yA = nearHalf ? GOAL_HALF : -GOAL_HALF;
    const lw = Math.max(2, z * 0.34);
    g.lineWidth = lw;
    g.lineCap = 'round';
    const px = this.X(gx, 0);
    const pb = this.X(bx + side * wob, 0);
    // side netting
    g.beginPath();
    g.moveTo(px, this.Y(yA, 0));
    g.lineTo(px, this.Y(yA, GOAL_H));
    g.lineTo(pb, this.Y(yA * 0.75, 0));
    g.closePath();
    g.fillStyle = 'rgba(235,235,235,0.20)';
    g.fill();
    g.strokeStyle = 'rgba(240,240,240,0.5)';
    g.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const f = i / 5;
      g.beginPath();
      g.moveTo(px + (pb - px) * f, this.Y(yA * (1 - 0.25 * f), 0));
      g.lineTo(px + (pb - px) * f, this.Y(yA * (1 - 0.25 * f), GOAL_H * (1 - f)));
      g.stroke();
      g.beginPath();
      g.moveTo(px, this.Y(yA, GOAL_H * f));
      g.lineTo(px + (pb - px) * (1 - f), this.Y(yA * (1 - 0.25 * (1 - f)), GOAL_H * f));
      g.stroke();
    }
    if (nearHalf) {
      // top / back panel between the two halves
      g.beginPath();
      g.moveTo(px, this.Y(-GOAL_HALF, GOAL_H));
      g.lineTo(px, this.Y(GOAL_HALF, GOAL_H));
      g.lineTo(pb, this.Y(GOAL_HALF * 0.75, 0));
      g.lineTo(pb, this.Y(-GOAL_HALF * 0.75, 0));
      g.closePath();
      g.fillStyle = 'rgba(235,235,235,0.16)';
      g.fill();
    }
    g.strokeStyle = '#e8501f';
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(px, this.Y(yA, 0));
    g.lineTo(px, this.Y(yA, GOAL_H));
    g.stroke();
    if (nearHalf) {
      g.beginPath();
      g.moveTo(px, this.Y(-GOAL_HALF, GOAL_H));
      g.lineTo(px, this.Y(GOAL_HALF, GOAL_H));
      g.stroke();
    }
    g.strokeStyle = 'rgba(232,80,31,0.7)';
    g.lineWidth = lw * 0.7;
    g.beginPath();
    g.moveTo(px, this.Y(yA, 0));
    g.lineTo(pb, this.Y(yA * 0.75, 0));
    g.stroke();
  }

  // ------------------------------------------------------------ players

  private limb(x1: number, y1: number, x2: number, y2: number, w: number, col: string) {
    const g = this.ctx;
    g.strokeStyle = '#101114';
    g.lineWidth = w + 2;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  drawPlayer(p: RP, v: RView, alpha = 1) {
    const g = this.ctx;
    const def = this.teams[p.team].roster[p.id % 6];
    const kit = this.kits[p.team];
    const z = this.S(p.y);
    const ysl = this.ys(p.y);
    const u = z * 1.12 * def.look.build * (p.gk ? 1.08 : 1);
    const sx = this.X(p.x, p.y);
    const sy = this.Y(p.y, leapZ(p));
    if (sx < -80 || sx > this.W + 80 || sy < -40 || sy > this.H + 120) return;
    const s = v.s;
    const has = v.ball.owner === p.id && v.ball.mode === BM.HELD;
    const fx = Math.cos(p.face);
    const fy = Math.sin(p.face);
    const skin = SKIN[def.look.skin % 6];
    const grit = s.gritT[p.team] > 0;
    const helmet = crownOf(p.mk === undefined ? def.look : { ...def.look, top: TOP.BARE }, p.gk && p.mk === undefined, kit, skin, '#2a211b', MASKS[this.teams[p.team].mask || 0]?.shell);
    const glove = def.look.gloves === 1 ? '#f1f1f1' : def.look.gloves === 2 ? '#17181c' : kit.c2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.globalAlpha = alpha;

    if (p.st === PS.DOWN) {
      // flat on the deck
      const a = p.face;
      const dx = Math.cos(a) * u * 2.6;
      const dy = Math.sin(a) * u * 2.6 * ysl;
      this.limb(sx - dx, sy - dy - u * 0.5, sx + dx * 0.2, sy + dy * 0.2 - u * 0.5, u * 1.9, kit.c1);
      this.limb(sx + dx * 0.3, sy + dy * 0.3 - u * 0.4, sx + dx, sy + dy - u * 0.3, u * 0.7, skin);
      g.fillStyle = helmet;
      g.strokeStyle = '#101114';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(sx - dx * 1.25, sy - dy * 1.25 - u * 0.7, u * 0.9, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // stars
      g.fillStyle = '#ffe14a';
      g.font = `${Math.round(u * 1.2)}px ${FONT}`;
      g.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const an = v.t * 6 + (i * Math.PI * 2) / 3;
        g.fillText('✶', sx - dx * 1.25 + Math.cos(an) * u * 1.5, sy - dy * 1.25 - u * 2 + Math.sin(an) * u * 0.5);
      }
      g.globalAlpha = 1;
      return;
    }

    const sp = Math.hypot(p.vx, p.vy);
    const moving = sp > 2.5;
    const ph = p.run * 0.62;
    const celeb = p.st === PS.CELEB;
    const bob = (moving ? Math.abs(Math.sin(ph)) * 0.28 : 0) * u + (celeb ? Math.abs(Math.sin(v.t * 11 + p.id)) * u * 1.1 : 0);
    let lean = Math.max(-0.5, Math.min(0.5, p.vx * 0.014)) * u;
    if (p.st === PS.HIT) lean = fx * u * 0.9;
    if (p.st === PS.STAGGER) lean = Math.sin(v.t * 22) * u * 0.35;
    let spin = 1;
    if (p.st === PS.DODGE) spin = Math.cos(p.stT * 18);
    const hipY = sy - 2.7 * u - bob * 0.4;
    const shY = sy - 5.1 * u - bob + (p.st === PS.HIT ? u * 0.5 : 0);
    const wT = (p.gk ? 3.3 : 2.35) * u * Math.max(0.35, Math.abs(spin));
    const cx = sx + lean;

    // legs
    const stride = moving ? Math.sin(ph) * u * 1.05 : 0;
    const perpX = -fy * 0.5 * u;
    const perpY = fx * 0.5 * u * ysl;
    for (const sg of [-1, 1]) {
      const fxo = fx * stride * sg;
      const fyo = fy * stride * sg * ysl;
      const lift = moving ? Math.max(0, Math.sin(ph) * sg) * u * 0.5 : 0;
      const hx = sx + perpX * sg * 0.8 + lean * 0.3;
      const footX = sx + perpX * sg + fxo;
      const footY = sy + perpY * sg + fyo - lift;
      this.limb(hx, hipY, footX, footY, (p.gk ? 1.15 : 0.66) * u, p.gk ? '#ecebe6' : skin);
      this.limb(hx, hipY, hx + (footX - hx) * 0.45, hipY + (footY - hipY) * 0.45, 0.9 * u, kit.shorts);
      g.fillStyle = '#16171a';
      g.beginPath();
      g.ellipse(footX + fx * u * 0.25, footY, u * 0.5, u * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }

    // stick pose -> grip point and direction (screen space)
    let gxp = cx + fx * u * 1.0;
    let gyp = shY + u * 1.6 + fy * u * 0.3;
    let dx = fx * 0.75;
    let dy = 0.35;
    const shoot = this.fx.shootT[p.id];
    if (celeb) {
      gxp = cx + u * 0.6;
      gyp = shY - u * 0.6;
      dx = 0.25;
      dy = -1;
    } else if (shoot > 0) {
      const k = Math.min(1, (RIP_T - shoot) / 0.28);
      dx = fx * (0.2 + k);
      dy = -0.9 + k * 1.3;
    } else if (p.charge > 0) {
      const k = Math.min(1, p.charge);
      dx = -fx * (0.5 + k * 0.5);
      dy = -0.9 + k * 0.25;
      gyp = shY + u * 0.6;
    } else if (p.st === PS.CHECK) {
      const k = Math.sin(Math.min(1, (0.3 - p.stT) / 0.3) * Math.PI);
      gxp += fx * u * k * 1.4;
      gyp += fy * u * k * 0.8;
      dx = fx;
      dy = fy * ysl - 0.1;
    } else if (p.st === PS.HIT) {
      gxp = cx + fx * u * 1.4;
      gyp = shY + u * 0.9;
      dx = -fy;
      dy = fx * ysl * 0.6 - 0.4;
    } else if (has) {
      const cr = Math.sin(v.t * 11 + p.id) * 0.3;
      dx = fx * 0.25 + cr * 0.4;
      dy = -1;
      gyp = shY + u * 1.3;
    } else if (p.gk) {
      dx = fx * 0.35 + def.hand * 0.25;
      dy = -0.9;
      gxp = cx + p0(fx) * u * 1.6;
      gyp = shY + u * 1.9;
    } else if (s.poss >= 0 && s.poss !== p.team) {
      dx = fx * 0.9;
      dy = fy * 0.5 * ysl - 0.25;
    }
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    const sl = (p.gk ? 3.7 : 3.1) * u;
    const hxp = gxp + dx * sl;
    const hyp = gyp + dy * sl;
    const stickBehind = fy < -0.2 && !celeb;
    const drawStick = () => {
      this.limb(gxp - dx * u * 0.9, gyp - dy * u * 0.9, hxp, hyp, Math.max(1.5, u * 0.22), '#d9dde2');
      // head
      const hw = (p.gk ? 1.5 : 0.8) * u;
      g.save();
      g.translate(hxp, hyp);
      g.rotate(Math.atan2(dy, dx));
      g.fillStyle = 'rgba(245,245,245,0.35)';
      g.strokeStyle = kit.c2;
      g.lineWidth = Math.max(1.5, u * 0.24);
      g.beginPath();
      g.moveTo(0, -hw * 0.35);
      g.quadraticCurveTo(hw * 1.5, -hw * 0.95, hw * 1.7, 0);
      g.quadraticCurveTo(hw * 1.5, hw * 0.95, 0, hw * 0.35);
      g.closePath();
      g.fill();
      g.strokeStyle = '#101114';
      g.lineWidth = Math.max(2.5, u * 0.42);
      g.stroke();
      g.strokeStyle = lum(kit.c2) < 0.25 ? '#e9e9e9' : kit.c2;
      g.lineWidth = Math.max(1.5, u * 0.22);
      g.stroke();
      if (has) {
        g.fillStyle = v.s.gold ? '#ffd23f' : grit ? '#ffb020' : snowy(this.arena) ? SNOW_BALL : '#f7f7f2';
        g.strokeStyle = '#101114';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(hw * 0.95, 0, u * 0.42, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.restore();
    };
    if (stickBehind) drawStick();

    // far arm
    const shW = wT * 0.48;
    this.limb(cx - shW * Math.sign(fx || 1), shY + u * 0.5, gxp + dx * u * 1.2, gyp + dy * u * 1.2, u * 0.6, skin);

    // torso
    const top = shY;
    const bot = hipY + u * 0.5;
    g.fillStyle = kit.c1;
    g.strokeStyle = '#101114';
    g.lineWidth = Math.max(2, u * 0.2);
    const rr = u * 0.6;
    g.beginPath();
    g.moveTo(cx - wT / 2 + rr, top);
    g.lineTo(cx + wT / 2 - rr, top);
    g.quadraticCurveTo(cx + wT / 2, top, cx + wT / 2, top + rr);
    g.lineTo(sx + lean * 0.3 + wT * 0.42, bot);
    g.lineTo(sx + lean * 0.3 - wT * 0.42, bot);
    g.lineTo(cx - wT / 2, top + rr);
    g.quadraticCurveTo(cx - wT / 2, top, cx - wT / 2 + rr, top);
    g.closePath();
    g.fill();
    g.stroke();
    // shoulder yoke + number
    g.fillStyle = kit.c2;
    g.fillRect(cx - wT / 2 + 1, top + u * 0.1, wT - 2, u * 0.42);
    if (Math.abs(spin) > 0.5) {
      g.fillStyle = lum(kit.c1) > 0.6 ? '#111' : kit.c2 === kit.c1 ? '#fff' : kit.c2;
      g.font = `${Math.round(u * 1.45)}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(def.num), cx, top + (bot - top) * 0.6);
    }

    // near arm + glove
    this.limb(cx + shW * Math.sign(fx || 1), shY + u * 0.5, gxp, gyp, u * 0.62, kit.c1);
    g.fillStyle = glove;
    g.strokeStyle = '#101114';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(gxp, gyp, u * 0.48, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(gxp + dx * u * 1.2, gyp + dy * u * 1.2, u * 0.45, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // head
    const hx = cx + lean * 0.5 + fx * u * 0.25;
    const hy = shY - u * 0.8;
    const hr = u * 0.98;
    g.fillStyle = helmet;
    g.strokeStyle = '#101114';
    g.lineWidth = Math.max(2, u * 0.2);
    g.beginPath();
    g.arc(hx, hy, hr, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (fy > -0.35) {
      // cage on the side we're facing
      const ox = fx * hr * 0.45;
      g.fillStyle = '#1a1b1f';
      g.beginPath();
      g.ellipse(hx + ox, hy + hr * 0.2, hr * 0.62, hr * 0.56, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#cfd3d8';
      g.lineWidth = Math.max(1, u * 0.12);
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(hx + ox - hr * 0.55, hy + hr * (0.2 + i * 0.25));
        g.lineTo(hx + ox + hr * 0.55, hy + hr * (0.2 + i * 0.25));
        g.stroke();
      }
    } else {
      g.strokeStyle = kit.c2;
      g.lineWidth = Math.max(1.5, u * 0.3);
      g.beginPath();
      g.moveTo(hx, hy - hr * 0.9);
      g.lineTo(hx, hy + hr * 0.6);
      g.stroke();
    }
    if (!stickBehind) drawStick();
    g.globalAlpha = 1;

    if (grit && Math.random() < 0.6) this.fx.ember(p.x, p.y, 1 + Math.random() * 4);
  }

  private shadows(v: RView) {
    const g = this.ctx;
    for (const p of v.P) {
      if (p.st === PS.BOX) continue;
      const z = this.S(p.y);
      const x = this.X(p.x, p.y);
      const y = this.Y(p.y);
      g.fillStyle = 'rgba(0,0,0,0.33)';
      g.beginPath();
      g.ellipse(x, y, z * 1.9, z * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      // team disc for readability on small screens
      const kit = this.kits[p.team];
      g.strokeStyle = kit.c1;
      g.globalAlpha = 0.85;
      g.lineWidth = Math.max(2, z * 0.3);
      g.beginPath();
      g.ellipse(x, y, z * 1.55, z * 0.68, 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    const b = v.ball;
    if (b.mode !== BM.HELD) {
      const k = Math.max(0.4, 1 - b.z / 14);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.beginPath();
      const z = this.S(b.y);
      g.ellipse(this.X(b.x, b.y), this.Y(b.y), z * 0.55 * k, z * 0.28 * k, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  private marker(v: RView) {
    if (v.me < 0 || v.replay) return;
    const g = this.ctx;
    const p = v.P[mine(v)];
    if (!p || p.st === PS.BOX) return;
    const z = this.S(p.y);
    const x = this.X(p.x, p.y);
    const y = this.Y(p.y);
    const pulse = 1 + Math.sin(v.t * 8) * 0.06;
    g.strokeStyle = '#fff';
    g.lineWidth = Math.max(3, z * 0.5);
    g.beginPath();
    g.ellipse(x, y, z * 2.2 * pulse, z * 1.0 * pulse, 0, 0, Math.PI * 2);
    g.stroke();
    // stamina arc
    g.strokeStyle = p.stam > 0.25 ? '#ffe14a' : '#ff4a3a';
    g.lineWidth = Math.max(2, z * 0.34);
    g.beginPath();
    g.ellipse(x, y, z * 2.2 * pulse, z * 1.0 * pulse, 0, Math.PI * 0.5 - Math.PI * p.stam, Math.PI * 0.5 + Math.PI * p.stam);
    g.stroke();
  }

  /**
   * While you wind up: a line to where the shot is going and a blown-up goal
   * mouth showing what the goalie has covered (red) and what is open (green).
   */
  private aimGuide(v: RView, p: RP) {
    const g = this.ctx;
    const ui = this.ui;
    const dir = p.team === 0 ? 1 : -1;
    const gx = dir * GOAL_X;
    const gk = v.P[p.team === 0 ? 11 : 5];
    if (!gk || dir * (gx - p.x) < 1) return;
    // the goalie's shadow on the goal line as the shooter sees it
    const k = Math.max(1, Math.min(4, (gx - p.x) / (gk.x - p.x || 0.01)));
    const gp = p.y + (gk.y - p.y) * k;
    const hard = 0.9 * k;
    const soft = 1.8 * k;
    const auto = v.aim === undefined || Number.isNaN(v.aim);
    let n = auto ? 0 : Math.max(-1, Math.min(1, v.aim!));
    if (auto) {
      const t = Math.max(0, Math.min(1, (gk.x - p.x) / (gx - p.x || 0.01)));
      n = gk.y > p.y * (1 - t) ? -0.56 : 0.56;
    }
    const ty = n * GOAL_HALF * AIM_REACH;
    const off = Math.abs(ty - gp);
    const col = off > soft ? '#2bd65b' : off > hard ? '#ffe14a' : '#ff4a3a';
    // line along the floor
    const x0 = this.X(p.x, p.y);
    const y0 = this.Y(p.y, 2.5);
    const x1 = this.X(gx, ty);
    const y1 = this.Y(ty, 2);
    g.save();
    g.lineCap = 'round';
    g.setLineDash([7 * ui, 7 * ui]);
    g.lineDashOffset = -v.t * 60;
    g.lineWidth = 5 * ui;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.lineWidth = 2.5 * ui;
    g.strokeStyle = col;
    g.stroke();
    g.setLineDash([]);
    // blown-up goal mouth, just behind the real net
    const hh = 52 * ui;
    const w = 26 * ui;
    const cx = x1 + dir * 46 * ui;
    const cy = this.Y(0, 2);
    const sy = (y: number) => cy + Math.max(-1, Math.min(1, y / GOAL_HALF)) * hh;
    g.fillStyle = 'rgba(12,13,16,0.85)';
    g.beginPath();
    g.roundRect(cx - w / 2 - 4 * ui, cy - hh - 18 * ui, w + 8 * ui, hh * 2 + 26 * ui, 5 * ui);
    g.fill();
    g.fillStyle = '#1f9a45';
    g.fillRect(cx - w / 2, cy - hh, w, hh * 2);
    g.fillStyle = '#d9b320';
    g.fillRect(cx - w / 2, sy(gp - soft), w, sy(gp + soft) - sy(gp - soft));
    g.fillStyle = '#c4322a';
    g.fillRect(cx - w / 2, sy(gp - hard), w, sy(gp + hard) - sy(gp - hard));
    // the goalie himself, so the red block reads as "him"
    const gy = sy(gp);
    if (gy > cy - hh + 2 && gy < cy + hh - 2) {
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath();
      g.arc(cx, gy, 4.5 * ui, 0, Math.PI * 2);
      g.fill();
    }
    // posts
    g.fillStyle = '#ff5a3a';
    g.fillRect(cx - w / 2 - 2 * ui, cy - hh - 3 * ui, w + 4 * ui, 3 * ui);
    g.fillRect(cx - w / 2 - 2 * ui, cy + hh, w + 4 * ui, 3 * ui);
    // where you're aiming
    const ay = sy(ty);
    g.strokeStyle = '#fff';
    g.lineWidth = 3 * ui;
    g.beginPath();
    g.moveTo(cx - w / 2 - 3 * ui, ay);
    g.lineTo(cx + w / 2 + 3 * ui, ay);
    g.stroke();
    g.fillStyle = col;
    g.strokeStyle = '#0c0d10';
    g.lineWidth = 2 * ui;
    g.beginPath();
    const ax = cx - dir * (w / 2 + 5 * ui);
    g.moveTo(ax, ay);
    g.lineTo(ax - dir * 11 * ui, ay - 8 * ui);
    g.lineTo(ax - dir * 11 * ui, ay + 8 * ui);
    g.closePath();
    g.fill();
    g.stroke();
    g.font = `${Math.round(10 * ui)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(off > soft ? 'OPEN' : off > hard ? 'TIGHT' : 'COVERED', cx, cy - hh - 10 * ui);
    g.restore();
  }

  /** Whose name is under his feet instead of over his head. */
  private tagLow = -1;
  /** The names that are up this frame: whose, and where. Whatever gets shouted keeps off them. */
  private readonly tags: { id: number; x: number; y: number; w: number; h: number }[] = [];

  private overhead(v: RView) {
    this.tags.length = 0;
    if (v.me < 0 || v.replay) return;
    const s = v.s;
    const g = this.ctx;
    const z = this.cam.z;
    const p = v.P[mine(v)];
    if (!p || p.st === PS.BOX) return;
    if (!this.gl && p.charge > 0 && s.ball.owner === p.id && s.ball.mode === BM.HELD) this.aimGuide(v, p);
    // who the pass is going to
    if (v.passTo !== this.lastPassTo) {
      if (v.passTo >= 0 && this.lastPassTo >= 0) this.passPopT = 0.18;
      // the name shows when the target changes, then steps back to just the arrow
      if (v.passTo >= 0) this.passNameT = 1.6;
      this.lastPassTo = v.passTo;
    }
    if (this.passPopT > 0) this.passPopT -= v.dt;
    if (this.passNameT > 0) this.passNameT -= v.dt;
    // (however near the edge he is, all of it's on the glass)
    const inside = (x: number, half: number) => Math.max(this.inn.l + half, Math.min(this.W - this.inn.r - half, x));
    if (v.passTo >= 0 && v.P[v.passTo]) {
      const m = v.P[v.passTo];
      const off = this.offGlass(m, 5 * this.ui);
      const at = off || this.pt(m.x, m.y, 9.2 + Math.sin(v.t * 9) * 0.5);
      const mx = inside(at[0], 7 * this.ui);
      const my = at[1];
      // the arrow pops when the target hops to someone new, so the change is noticed
      const w = 6 * this.ui * (1 + Math.max(0, this.passPopT) * 3);
      // (it can't go back over halfway: said before it's thrown, not by the whistle)
      const no = tooFarBack(s, m);
      if (no || off) this.passNameT = Math.max(this.passNameT, 0.3);
      g.save();
      g.translate(mx, my);
      if (off) g.rotate(off[2] - Math.PI / 2);
      g.beginPath();
      g.moveTo(-w, -w * 1.2);
      g.lineTo(w, -w * 1.2);
      g.lineTo(0, 0);
      g.closePath();
      g.fillStyle = no ? '#ff5a48' : '#3cf0ff';
      g.strokeStyle = 'rgba(0,0,0,0.8)';
      g.lineWidth = 2.5;
      g.stroke();
      g.fill();
      g.restore();
      const na = Math.max(0, Math.min(1, this.passNameT / 0.3));
      if (this.gl && na > 0) {
        const d2 = this.teams[m.team].roster[m.id % 6];
        const t = no ? 'OVER AND BACK' : `PASS  ${shortName(d2.name).toUpperCase()}`;
        g.save();
        g.globalAlpha *= na;
        g.font = `${Math.round(10 * this.ui)}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'bottom';
        const tw = g.measureText(t).width + 10 * this.ui;
        const x = inside(mx, tw / 2 + 4 * this.ui);
        g.fillStyle = 'rgba(12,13,16,0.8)';
        g.fillRect(x - tw / 2, my - w * 1.2 - 16 * this.ui, tw, 14 * this.ui);
        g.fillStyle = no ? '#ff8a7a' : '#3cf0ff';
        g.fillText(t, x, my - w * 1.2 - 3 * this.ui);
        g.restore();
        this.tags.push({ id: m.id, x, y: my - w * 1.2 - 9 * this.ui, w: tw / 2, h: 8 * this.ui });
      }
    }
    // in 3D the ring already marks you: the name only shows in open play, and steps aside for the shot HUD
    if (this.gl && (s.phase !== PH.PLAY || p.charge > 0 || p.st === PS.LEAP || v.mode === 5 || v.mode === 6)) return;
    // (gone off the edge of it he gets an arrow instead: `edgeArrow`)
    if (this.gl && this.offGlass(p, 0)) return;
    const def = this.teams[p.team].roster[p.id % 6];
    const q = this.pt(p.x, p.y, this.gl ? 9.6 : 8.4);
    const hx = q[0];
    let y = q[1];
    const ui = this.ui;
    g.font = `${Math.round(11 * ui)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    const name = shortName(def.name).toUpperCase();
    // a small dark pill, like the pass tag, so the name reads over busy floors and bodies
    const tw = g.measureText(name).width + 10 * ui;
    const th = 14 * ui;
    const x = inside(hx, tw / 2 + 4 * ui);
    // away up the other end his name would be all over the scoreboard: under his feet instead
    const off = Math.abs(x - this.W / 2) - tw / 2;
    // (and there it stays till it's well clear again, or it hops up and down on the edge of it)
    const more = this.tagLow === p.id ? 14 * ui : 0;
    const low = !!this.gl && ((off < 132 * ui + more && y - th < 40 * ui + more) || (off < 42 * ui + more && y - th < 74 * ui + more) || y - th < 4 * ui + more);
    this.tagLow = low ? p.id : -1;
    if (low) y = this.pt(p.x, p.y, 0)[1] + th + 10 * ui;
    this.tags.push({ id: low ? -1 : p.id, x, y: y - th / 2 - ui, w: tw / 2, h: th / 2 + ui });
    g.fillStyle = 'rgba(14,15,18,0.78)';
    g.fillRect(x - tw / 2, y - th - 1 * ui, tw, th);
    g.fillStyle = '#ffe14a';
    g.fillRect(x - tw / 2, y - 1 * ui - 2 * ui, tw, 2 * ui);
    g.fillStyle = '#fff';
    g.fillText(name, x, y - 3 * ui);
    g.beginPath();
    const [y0, y1] = low ? [y - th - 1 * ui, y - th - 7 * ui] : [y, y + 6 * ui];
    // (him, still, if his name's had to step in from the edge)
    const ax = Math.max(x - tw / 2 + 5 * ui, Math.min(x + tw / 2 - 5 * ui, hx));
    g.moveTo(ax - 5 * ui, y0);
    g.lineTo(ax + 5 * ui, y0);
    g.lineTo(ax, y1);
    g.closePath();
    g.fillStyle = '#ffe14a';
    g.fill();
    if (p.charge > 0 && !this.gl) {
      const w = 84 * ui;
      const h = 12 * ui;
      const bx = x - w / 2;
      const by = y - 32 * ui;
      const full = 1.3;
      g.fillStyle = 'rgba(0,0,0,0.75)';
      g.fillRect(bx - 2, by - 2, w + 4, h + 4);
      const [lo, hi] = perfectWin(v.s.P[p.id] ?? {});
      g.fillStyle = '#2bd65b';
      g.fillRect(bx + (w * lo) / full, by, (w * (hi - lo)) / full, h);
      g.fillStyle = 'rgba(255,60,40,0.55)';
      g.fillRect(bx + (w * hi) / full, by, w - (w * hi) / full, h);
      const c = Math.min(p.charge, full);
      g.fillStyle = c >= lo && c <= hi ? '#eaffea' : c > hi ? '#ff5a3a' : '#ffffff';
      g.fillRect(bx, by + 2, (w * c) / full, h - 4);
      g.fillStyle = '#111';
      g.fillRect(bx + (w * c) / full - 1.5, by - 3, 3, h + 6);
    }
    void z;
  }

  private ball(v: RView) {
    const b = v.ball;
    if (b.mode === BM.HELD) return;
    const g = this.ctx;
    const z = this.S(b.y);
    const tr = this.fx.trail;
    if (!v.replay && tr.length > 1 && (b.mode === BM.SHOT || b.mode === BM.PASS || b.hot)) {
      for (let i = 1; i < tr.length; i++) {
        const a = i / tr.length;
        g.strokeStyle = tr[i].hot ? `rgba(255,${120 + a * 80},20,${a * 0.8})` : `rgba(255,255,255,${a * 0.55})`;
        g.lineWidth = z * (tr[i].hot ? 0.9 : 0.5) * a;
        g.beginPath();
        g.moveTo(this.X(tr[i - 1].x, tr[i - 1].y), this.Y(tr[i - 1].y, tr[i - 1].z));
        g.lineTo(this.X(tr[i].x, tr[i].y), this.Y(tr[i].y, tr[i].z));
        g.stroke();
      }
    }
    const x = this.X(b.x, b.y);
    const y = this.Y(b.y, b.z);
    g.fillStyle = v.s.gold ? '#ffd23f' : b.hot ? '#ffb020' : snowy(this.arena) ? SNOW_BALL : '#f7f7f2';
    g.strokeStyle = '#101114';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, Math.max(3, z * 0.5), 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  /** A soft round puff in a colour (greyed a touch, so it reads as smoke), cached. */
  private puffs = new Map<string, HTMLCanvasElement>();
  private puff(col: string): HTMLCanvasElement {
    let c = this.puffs.get(col);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = col;
    const hex = String(x.fillStyle);
    const n = hex.startsWith('#') ? parseInt(hex.slice(1), 16) : 0x999999;
    const mix = (v: number) => Math.round(v * 0.75 + 0x9a * 0.25);
    const rgb = `${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)}`;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},0.95)`);
    gr.addColorStop(0.5, `rgba(${rgb},0.55)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    this.puffs.set(col, c);
    return c;
  }

  private particles() {
    const g = this.ctx;
    for (const p of this.fx.parts) {
      const q = this.pt(p.x, p.y, p.z);
      const z = q[2];
      if (!z) continue;
      const a = Math.min(1, p.life / p.max);
      const x = q[0];
      const y = q[1];
      if (p.kind === 1 || p.kind === 8) {
        g.strokeStyle = p.color;
        g.globalAlpha = a;
        g.lineWidth = Math.max(1.5, p.size * z);
        g.beginPath();
        g.moveTo(x, y);
        const q2 = this.pt(p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.z - p.vz * 0.03);
        g.lineTo(q2[0], q2[1]);
        g.stroke();
      } else if (p.kind === 2) {
        const r = p.size * z * (1.6 - a * 0.8);
        if (r > 6 * this.ui) {
          // up close it's a soft puff, not a disc
          const R = Math.min(r * 1.55, 46 * this.ui);
          g.globalAlpha = a * 0.36;
          g.drawImage(this.puff(p.color), x - R, y - R, R * 2, R * 2);
        } else {
          g.fillStyle = p.color;
          g.globalAlpha = a * 0.5;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
      } else if (p.kind === 3) {
        // a fluttering paper strip; capped so pieces by the lens don't turn into slabs
        g.fillStyle = p.color;
        g.globalAlpha = Math.min(1, a * 2);
        const w = Math.min(p.size * z, 9 * this.ui);
        const fl = Math.sin(p.life * 13 + p.x * 3);
        g.save();
        g.translate(x, y);
        g.rotate(p.life * 6 + p.y);
        g.fillRect(-w / 2, (-w * 0.3 * Math.abs(fl)) / 2, w, Math.max(1, w * 0.3 * Math.abs(fl) + 1));
        g.restore();
      } else if (p.kind >= 5) {
        // flare smoke: a soft puff that swells and thins as it climbs
        const age = 1 - a;
        const r = Math.min(p.size * z * (0.8 + age * 2.6), 90 * this.ui);
        g.globalAlpha = Math.min(1, a * 1.6) * 0.62 * Math.min(1, age / 0.08);
        g.drawImage(this.puff(p.color), x - r, y - r, r * 2, r * 2);
      } else if (p.kind === 4) {
        g.fillStyle = p.color;
        g.globalAlpha = a * 0.85;
        g.beginPath();
        // capped: one drifting past the lens shouldn't become a disc
        g.arc(x, y, Math.min(p.size * z * a, 4.5 * this.ui), 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = p.color;
        g.globalAlpha = a;
        g.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    g.globalAlpha = 1;
  }

  private popups(v: RView) {
    const g = this.ctx;
    // a big banner owns the screen; small pop-ups would only fight it
    if (this.fx.banners[0]?.big) return;
    const L = this.fx.pops;
    const u = this.ui;
    const put: { x: number; y: number; w: number; h: number }[] = [];
    // (a one-on-one's got its own words up there)
    if (v.s.du && !v.replay && (v.mode === 6 || v.mode === 5)) put.push({ x: this.W / 2, y: this.H * 0.17 + 14 * u, w: 180 * u, h: 34 * u });
    g.font = `italic ${Math.round(22 * u)}px ${FONT}`;
    // newest first: it gets the spot it wants, and whatever's still up from a moment ago moves over it, a size smaller
    let man: { x: number; y: number; w: number; h: number } | null = null;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      const k = 1 - p.life / p.max;
      if (p.who === undefined) {
        p.who = -1;
        for (const o of v.P) if (Math.hypot(o.x - p.x, o.y - p.y) < 1.4 && (p.who < 0 || Math.hypot(o.x - p.x, o.y - p.y) < Math.hypot(v.P[p.who].x - p.x, v.P[p.who].y - p.y))) p.who = o.id;
      }
      const o = p.who >= 0 ? v.P[p.who] : null;
      if (o && Math.hypot(o.x - p.x, o.y - p.y) < 6) (p.x = o.x), (p.y = o.y);
      const q = this.pt(p.x, p.y, p.z);
      if (this.gl && !q[2]) continue;
      // stood on top of whoever it's about, name and all, and drifting up: never printed across him
      const w = (g.measureText(p.text).width * p.size) / 2 + 5 * u;
      const h = 13.5 * p.size * u;
      const name = p.who >= 0 ? this.tags.find((t) => t.id === p.who) : undefined;
      const clear = name ? name.y - name.h - h - (2 + 9 * k) * u : Infinity;
      const y0 = Math.max(Math.min(q[1] - (11 * p.size + 15 + 9 * k) * u, clear), 74 * u);
      let y = y0;
      // all of it on the glass while he is, and none of it over your grade
      const edge = this.grade && y0 + h > 112 * u && y0 - h < 184 * u ? 18 * u + this.grade.wide : 6 * u;
      const lo = this.inn.l + (this.lefty ? 6 * u : edge) + w;
      const hi = this.W - this.inn.r - (this.lefty ? edge : 6 * u) - w;
      const x = q[0] < -30 * u || q[0] > this.W + 30 * u ? q[0] : Math.max(lo, Math.min(hi, q[0]));
      for (const o of this.tags) if (Math.abs(x - o.x) < w + o.w && Math.abs(y - o.y) < h + o.h) y = o.y - o.h - h;
      const up = y;
      for (const o of put) if (Math.abs(x - o.x) < w + o.w && Math.abs(y - o.y) < h + o.h) y = o.y - o.h - h;
      // (and nothing from a moment ago is printed across the man the newest one's about: you want to see what he did)
      if (man && Math.abs(x - man.x) < w + man.w && Math.abs(y - man.y) < h + man.h) p.life = Math.min(p.life, 0.12);
      else if (!man && o && p === L[L.length - 1]) {
        const [top, low] = [this.pt(o.x, o.y, 7)[1], this.pt(o.x, o.y, 0)[1]];
        man = { x: q[0], y: (top + low) / 2, w: (low - top) * 0.3, h: (low - top) / 2 };
      }
      p.up = p.up === undefined ? y - y0 : p.up + (y - y0 - p.up) * 0.35;
      if (y < 62 * u) continue; // (no room left under the scoreboard: it's had its moment)
      put.push({ x, y, w, h });
      const old = y < up - 1;
      // (and it doesn't hang about: what's just happened is what there is to read)
      if (old) p.life = Math.min(p.life, 0.34);
      const sc = (k < 0.12 ? 0.4 + (k / 0.12) * 0.9 : 1.3 - Math.min(0.3, (k - 0.12) * 2)) * p.size * (old ? 0.86 : 1);
      const a = (k > 0.75 ? (1 - k) / 0.25 : 1) * (old ? 0.85 : 1);
      g.save();
      g.translate(x, y0 + p.up);
      g.rotate(p.rot);
      g.scale(sc, sc);
      g.globalAlpha = a;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 6;
      g.strokeStyle = '#101114';
      g.strokeText(p.text, 0, 0);
      g.fillStyle = p.color;
      g.fillText(p.text, 0, 0);
      g.restore();
    }
  }

  private weather(v: RView) {
    const g = this.ctx;
    const a = this.arena;
    const W = this.W;
    const H = this.H;
    if (a.weather === 'rain') {
      g.strokeStyle = 'rgba(190,215,240,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 70; i++) {
        const sx = (((i * 97.3 + v.t * 900) % (W + 200)) + W + 200) % (W + 200);
        const sy = (((i * 53.7 + v.t * 1500 + i * i) % (H + 60)) + H + 60) % (H + 60);
        g.moveTo(sx - 100, sy - 30);
        g.lineTo(sx - 106, sy - 12);
      }
      g.stroke();
    } else if (a.weather === 'snow') {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 60; i++) {
        const sx = (((i * 131.1 + Math.sin(v.t * 0.7 + i) * 30 + v.t * 20) % W) + W) % W;
        const sy = (((i * 71.9 + v.t * (40 + (i % 5) * 14)) % H) + H) % H;
        g.fillRect(sx, sy, 2 + (i % 3), 2 + (i % 3));
      }
    } else if (a.weather === 'dust' || a.weather === 'steam') {
      const puff = this.puff(a.weather === 'steam' ? '#dce6e1' : '#ffdcaa');
      g.globalAlpha = 0.14;
      for (let i = 0; i < 7; i++) {
        const sx = (((i * 211 + v.t * (12 + i * 3)) % (W + 300)) + W + 300) % (W + 300);
        const sy = H * (0.2 + 0.1 * i) + Math.sin(v.t * 0.4 + i) * 20;
        g.drawImage(puff, sx - 340, sy - 44, 380, 88);
      }
      g.globalAlpha = 1;
    }
  }

  private post(v: RView) {
    const g = this.ctx;
    const W = this.W;
    const H = this.H;
    const a = this.arena;
    // the 3D view grades, vignettes and grains itself on the way out
    const flat = !this.gl;
    if (flat) {
      g.fillStyle = a.tint;
      g.fillRect(0, 0, W, H);
    }
    const s = v.s;
    // (when it's on all night for everyone it isn't news)
    const anyGrit = (s.gritT[0] > 0 || s.gritT[1] > 0) && !s.cfg.house?.rage;
    if (anyGrit) {
      const t = s.gritT[0] > 0 ? 0 : 1;
      const rg = !!s.rage?.[t];
      // (only round the edge of it: in the middle everybody's still in their own colours)
      const gr = g.createRadialGradient(W / 2, H / 2, H * (flat ? (rg ? 0.22 : 0.3) : 0.55), W / 2, H / 2, W * (flat ? 0.7 : 0.62));
      gr.addColorStop(0, rg ? 'rgba(200,10,10,0)' : 'rgba(220,80,10,0)');
      gr.addColorStop(1, rg ? `rgba(200,${t === v.me ? 24 : 0},${t === v.me ? 12 : 20},${0.5 + Math.sin(v.t * 14) * 0.1})` : `rgba(230,${t === v.me ? 100 : 40},10,${0.34 + Math.sin(v.t * 10) * 0.07})`);
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    if (flat) {
      // vignette
      const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      // film grain, kept faint so the floor reads clean
      const ox = Math.floor(Math.random() * 160);
      const oy = Math.floor(Math.random() * 160);
      g.globalAlpha = 0.4;
      for (let x = -ox; x < W; x += 160) for (let y = -oy; y < H; y += 160) g.drawImage(this.grain, x, y);
      g.globalAlpha = 1;
    }
    if (this.fx.flash > 0 && !this.gl?.gl.motes) {
      g.globalAlpha = Math.min(0.75, this.fx.flash) * CALM.flash;
      g.fillStyle = this.fx.flashColor;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (v.replay) {
      const bar = H * 0.1;
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, bar);
      g.fillRect(0, H - bar, W, bar);
      g.fillStyle = 'rgba(255,255,255,0.04)';
      for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
      if (v.potg) {
        g.font = `italic ${Math.round(22 * this.ui)}px ${FONT}`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillStyle = '#ffd23f';
        g.fillText('PLAY OF THE GAME', this.inn.l + 18 * this.ui, bar / 2 + 1);
        g.font = `italic ${Math.round(13 * this.ui)}px ${FONT}`;
        g.fillStyle = '#fff';
        g.fillText(v.potg, this.inn.l + 18 * this.ui, H - bar / 2);
      } else if (Math.sin(v.t * 6) > -0.3) {
        g.font = `italic ${Math.round(20 * this.ui)}px ${FONT}`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillStyle = '#ff3b30';
        g.beginPath();
        g.arc(this.inn.l + 22 * this.ui, bar / 2, 6 * this.ui, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.fillText('REPLAY', this.inn.l + 36 * this.ui, bar / 2 + 1);
      }
      g.font = `${Math.round(11 * this.ui)}px ${FONT}`;
      g.textAlign = 'right';
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillText(this.touch ? 'TAP TO SKIP' : 'ANY KEY TO SKIP', W - this.inn.r - 16 * this.ui, H - bar / 2);
    }
  }

  // ------------------------------------------------------------ HUD

  private hud(v: RView) {
    const g = this.ctx;
    const s = v.s;
    const ui = this.ui;
    const W = this.W;
    const tm = this.teams;
    const bw = 92 * ui;
    const mid = 74 * ui;
    const h = 30 * ui;
    const x0 = W / 2 - mid / 2 - bw;
    const y0 = 6 * ui + (v.replay ? this.H * 0.1 : 0);
    g.textBaseline = 'middle';
    const pp = ppState(s);
    // a line of small print under a team's meter, on its own plate so the crowd behind can't swallow it
    const plate = (txt: string, col: string, t: number, dy: number) => {
      g.font = `${Math.round(10 * ui)}px ${FONT}`;
      const pw = g.measureText(txt).width + 10 * ui;
      const px = t === 0 ? x0 - 2 : W / 2 + mid / 2 + bw + 2 - pw;
      const py = y0 + h + (3 + dy) * ui;
      g.fillStyle = 'rgba(12,13,16,0.84)';
      g.fillRect(px, py - 6.5 * ui, pw, 13 * ui);
      g.fillStyle = col;
      g.fillRect(t === 0 ? px : px + pw - 2 * ui, py - 6.5 * ui, 2 * ui, 13 * ui);
      g.textAlign = 'center';
      g.fillText(txt, px + pw / 2 + (t === 0 ? ui : -ui), py + 0.5 * ui);
    };
    const under = (txt: string, col: string) => {
      g.font = `${Math.round(11 * ui)}px ${FONT}`;
      g.textAlign = 'center';
      const pw = g.measureText(txt).width + 12 * ui;
      g.fillStyle = 'rgba(12,13,16,0.84)';
      g.fillRect(W / 2 - pw / 2, y0 + h + 22 * ui, pw, 15 * ui);
      g.fillStyle = col;
      g.fillText(txt, W / 2, y0 + h + 30 * ui);
    };
    for (let t = 0; t < 2; t++) {
      const bx = t === 0 ? x0 : W / 2 + mid / 2;
      const kit = this.kits[t];
      g.fillStyle = '#0c0d10';
      g.fillRect(bx - 2, y0 - 2, bw + 4, h + 4);
      g.fillStyle = kit.c1;
      g.fillRect(bx, y0, bw, h);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.beginPath();
      if (t === 0) {
        g.moveTo(bx + bw * 0.62, y0);
        g.lineTo(bx + bw, y0);
        g.lineTo(bx + bw, y0 + h);
        g.lineTo(bx + bw * 0.52, y0 + h);
      } else {
        g.moveTo(bx, y0);
        g.lineTo(bx + bw * 0.38, y0);
        g.lineTo(bx + bw * 0.48, y0 + h);
        g.lineTo(bx, y0 + h);
      }
      g.fill();
      // gloss and a kit-colour underline
      g.fillStyle = 'rgba(255,255,255,0.13)';
      g.fillRect(bx, y0, bw, h * 0.45);
      g.fillStyle = kit.c2;
      g.fillRect(bx, y0 + h - 3 * ui, bw, 3 * ui);
      const tc = lum(kit.c1) > 0.62 ? '#111' : '#fff';
      g.font = `${Math.round(17 * ui)}px ${FONT}`;
      g.fillStyle = tc;
      g.textAlign = t === 0 ? 'left' : 'right';
      g.fillText(tm[t].abbr, t === 0 ? bx + 7 * ui : bx + bw - 7 * ui, y0 + h / 2 + 1);
      // the number jumps and glows when it changes
      if (this.scoreSeen[t] !== s.score[t]) {
        if (this.scoreSeen[t] >= 0 && s.score[t] > this.scoreSeen[t]) this.scorePop[t] = 1;
        this.scoreSeen[t] = s.score[t];
      }
      const sp = this.scorePop[t];
      this.scorePop[t] = Math.max(0, sp - v.dt * 0.9);
      if (sp > 0) {
        g.fillStyle = `rgba(255,255,255,${sp * sp * 0.6})`;
        g.fillRect(bx, y0, bw, h);
      }
      const big = sp > 0.6 ? 1 + (1 - (sp - 0.6) / 0.4) * 0.8 * (sp > 0.85 ? 1 : (sp - 0.6) / 0.25) : 1 + sp * 0.3;
      g.save();
      g.translate(t === 0 ? bx + bw * 0.8 : bx + bw * 0.2, y0 + h / 2 + 1);
      g.scale(big, big);
      g.font = `${Math.round(23 * ui)}px ${FONT}`;
      g.textAlign = 'center';
      if (sp > 0) {
        g.lineWidth = 4 * ui;
        g.strokeStyle = '#0c0d10';
        g.strokeText(String(s.score[t]), 0, 0);
      }
      g.fillStyle = sp > 0.15 ? '#ffe14a' : '#fff';
      g.fillText(String(s.score[t]), 0, 0);
      g.restore();
      // grit meter
      const gy = y0 + h + 3 * ui;
      if (s.so) {
        // shootout tally: one mark per attempt, five to start, more in sudden death
        const r = s.so.r[t];
        const n = Math.max(5, r.length + (s.so.t === t && s.phase !== PH.FINAL ? 1 : 0), s.so.r[1 - t].length);
        const sp2 = Math.min(13 * ui, (bw - 6 * ui) / n);
        const rad = Math.min(4.6 * ui, sp2 * 0.38);
        for (let i = 0; i < n; i++) {
          const cx2 = t === 0 ? bx + bw - 6 * ui - i * sp2 : bx + 6 * ui + i * sp2;
          const cy2 = gy + 6 * ui;
          g.beginPath();
          g.arc(cx2, cy2, rad, 0, Math.PI * 2);
          if (i < r.length) {
            g.fillStyle = r[i] ? '#2bd65b' : '#ff4a3a';
            g.fill();
          } else {
            const up = i === r.length && s.so.t === t && s.phase !== PH.FINAL;
            g.fillStyle = 'rgba(12,13,16,0.6)';
            g.fill();
            g.lineWidth = 1.5 * ui;
            g.strokeStyle = up ? (Math.sin(v.t * 8) > 0 ? '#ffe14a' : '#fff') : 'rgba(255,255,255,0.45)';
            g.stroke();
          }
        }
        continue;
      }
      const on = s.gritT[t] > 0;
      const rage = on && !!s.rage?.[t];
      const val = on ? s.gritT[t] / (rage ? RAGE_TIME : GRIT_TIME) : s.grit[t];
      g.fillStyle = 'rgba(12,13,16,0.55)';
      g.fillRect(bx - 2, gy, bw + 4, 6 * ui);
      const full = val >= 1 || on;
      const blink = Math.sin(v.t * 14) > 0;
      g.fillStyle = rage ? (blink ? '#ffe14a' : '#ff2a45') : full ? (blink ? '#ffe14a' : '#ff7a1a') : '#ff7a1a';
      const fw = (bw - 2) * Math.min(1, val);
      const fx0 = (w: number) => (t === 0 ? bx + 1 : bx + bw - 1 - w);
      g.fillRect(fx0(fw), gy + 1.5 * ui, fw, 3 * ui);
      if (!on && val > 1) {
        // the second bar, red, laid over the first: two full is a RAMPAGE
        const rw = (bw - 2) * Math.min(1, val - 1);
        g.fillStyle = val >= RAGE_AT ? (Math.sin(v.t * 18) > 0 ? '#fff' : '#ff2a45') : '#e0102f';
        g.fillRect(fx0(rw), gy + 1.5 * ui, rw, 3 * ui);
        if (val >= RAGE_AT) {
          g.font = `${Math.round(9 * ui)}px ${FONT}`;
          g.textAlign = t === 0 ? 'right' : 'left';
          g.lineWidth = 3 * ui;
          g.strokeStyle = 'rgba(12,13,16,0.84)';
          g.strokeText('RAMPAGE', t === 0 ? bx - 5 * ui : bx + bw + 5 * ui, gy + 4 * ui);
          g.fillStyle = '#ff5a48';
          g.fillText('RAMPAGE', t === 0 ? bx - 5 * ui : bx + bw + 5 * ui, gy + 4 * ui);
        }
      }
      const dug = !on && val < RAGE_AT ? heart(s as S, t) : 0;
      if (dug >= 0.5 && s.phase === PH.PLAY) {
        // well behind: it fills faster, and it says so
        g.font = `italic ${Math.round(11.5 * ui)}px ${FONT}`;
        g.textAlign = t === 0 ? 'right' : 'left';
        g.lineWidth = 3 * ui;
        g.strokeStyle = 'rgba(12,13,16,0.84)';
        const txt = `GRIT ×${1 + dug}`;
        g.strokeText(txt, t === 0 ? bx - 5 * ui : bx + bw + 5 * ui, gy + 4 * ui);
        g.fillStyle = Math.sin(v.t * 7) > 0 ? '#ffb04a' : '#ff7a1a';
        g.fillText(txt, t === 0 ? bx - 5 * ui : bx + bw + 5 * ui, gy + 4 * ui);
      }
      // style chain: a chip beside the score, growing with every new kind of move
      {
        const n = s.phase === PH.PLAY || s.phase === PH.GOAL ? styLinks(s.sty?.[t] ?? 0) : 0;
        if (n >= 2) {
          if (n > this.styN[t]) this.styAt[t] = v.t;
          this.styN[t] = n;
          this.styGone[t] = Infinity;
        } else if (this.styN[t] >= 2 && this.styGone[t] === Infinity) this.styGone[t] = v.t;
        // a broken chain keeps its number while it fades
        const fade = n >= 2 ? 1 : Math.max(0, 1 - (v.t - this.styGone[t]) / 0.45);
        if (fade <= 0) this.styN[t] = 0;
        const shown = this.styN[t];
        if (shown >= 2 && fade > 0) {
          const col = STY_COL[Math.min(2, shown - 2)];
          const k = 1 + Math.max(0, 0.35 - (v.t - this.styAt[t])) * 1.6;
          const cw = 44 * ui;
          const ch = h;
          const cx0 = t === 0 ? bx - 8 * ui - cw : bx + bw + 8 * ui;
          g.save();
          g.globalAlpha = fade * (t === 0 ? 1 : 0.8);
          g.translate(cx0 + cw / 2, y0 + ch / 2);
          g.scale(k, k);
          g.fillStyle = 'rgba(12,13,16,0.78)';
          g.fillRect(-cw / 2, -ch / 2, cw, ch);
          g.fillStyle = col;
          g.fillRect(-cw / 2, ch / 2 - 2.5 * ui, cw, 2.5 * ui);
          g.textAlign = 'center';
          g.font = `${Math.round(7.5 * ui)}px ${FONT}`;
          g.fillText('STYLE', 0, -ch / 2 + 9 * ui);
          g.font = `${Math.round(15 * ui)}px ${FONT}`;
          g.fillStyle = '#fff';
          g.fillText(`x${shown}`, 0, ch / 2 - 5.5 * ui);
          const ta = v.t - this.styTag.at;
          if (t === 0 && n >= 2 && this.styTag.txt && ta < 1.3) {
            g.globalAlpha = fade * Math.min(1, (1.3 - ta) * 3);
            g.font = `${Math.round(8 * ui)}px ${FONT}`;
            g.fillStyle = col;
            g.fillText(`+ ${this.styTag.txt}`, 0, ch / 2 + 10 * ui);
          }
          g.restore();
        }
      }
      // power play
      if (pp[t] > 0) {
        let tl = 0;
        for (const p of s.P) if (p.team === t && p.st === PS.BOX) tl = Math.max(tl, p.box);
        plate(`${5 - pp[t]} ON ${5 - pp[1 - t]}  ·  :${String(Math.ceil(tl)).padStart(2, '0')}`, '#ff5a48', t, 15.5);
      }
      // goalie pressure: a small gauge under the grit meter, and a word once he's shaken
      const rt = s.rat?.[t] ?? 0;
      if (rt > 0.05 && s.phase === PH.PLAY) {
        const rw = (bw - 2) * Math.min(1, rt);
        const shaken = rt >= RATTLED;
        g.fillStyle = shaken ? (Math.sin(v.t * 10) > 0 ? '#ff9a2a' : '#ffd23f') : 'rgba(255,154,42,0.55)';
        g.fillRect(t === 0 ? bx + 1 : bx + bw - 1 - rw, gy + 6 * ui, rw, 2 * ui);
        if (shaken) {
          plate('GOALIE RATTLED', '#ff9a2a', t, pp[t] > 0 ? 29.5 : 15.5);
        }
      }
    }
    if (!s.so) this.maskChip(v, W / 2 + mid / 2 + bw + (this.styN[1] >= 2 ? 60 : 8) * ui, y0 - 2, h + 4);
    // clock
    const cx = W / 2 - mid / 2;
    g.fillStyle = '#0c0d10';
    g.fillRect(cx, y0 - 2, mid, h + 4);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(cx, y0 - 2, mid, (h + 4) * 0.45);
    g.fillStyle = '#f1f1f1';
    g.font = `${Math.round(10 * ui)}px ${FONT}`;
    g.textAlign = 'center';
    if (s.so) {
      const rd = s.phase === PH.FINAL ? Math.max(s.so.r[0].length, s.so.r[1].length) : s.so.r[s.so.t].length + 1;
      g.fillText(rd > 5 ? 'SUDDEN' : `ROUND ${Math.max(1, rd)}`, W / 2, y0 + 7 * ui);
      g.font = `${Math.round(15 * ui)}px ${FONT}`;
      g.fillStyle = '#ffe14a';
      g.fillText('SHOOTOUT', W / 2, y0 + 21 * ui);
      return;
    }
    g.fillText(s.cfg.first ? (s.q > 4 ? 'NEXT GOAL' : `FIRST TO ${s.cfg.first}`) : s.q > 4 ? 'OT' : `Q${s.q}`, W / 2, y0 + 7 * ui);
    const cl = Math.max(0, Math.ceil(s.clock - 0.001));
    g.font = `${Math.round(17 * ui)}px ${FONT}`;
    g.fillStyle = s.clock < 10 && s.phase === PH.PLAY ? '#ff4a3a' : '#fff';
    g.fillText(`${Math.floor(cl / 60)}:${String(cl % 60).padStart(2, '0')}`, W / 2, y0 + 21 * ui);
    // shot clock (it's nobody's ball once the horn's gone)
    const scW = 34 * ui;
    if (s.phase !== PH.QEND && s.phase !== PH.FINAL) {
      const scv = Math.max(0, Math.ceil(s.sc - 0.001));
      const low = scv <= 8 && s.phase === PH.PLAY && s.poss >= 0;
      g.fillStyle = low && Math.sin(v.t * 12) > 0 ? '#ff3b30' : '#0c0d10';
      g.fillRect(W / 2 - scW / 2, y0 + h + 3 * ui, scW, 17 * ui);
      g.fillStyle = low ? '#fff' : '#ffb020';
      g.font = `${Math.round(13 * ui)}px ${FONT}`;
      g.fillText(String(scv), W / 2, y0 + h + 12 * ui);
    }
    if (s.poss >= 0 && s.phase === PH.PLAY) {
      g.fillStyle = this.kits[s.poss].c1;
      const px = s.poss === 0 ? W / 2 - scW / 2 - 7 * ui : W / 2 + scW / 2 + 3 * ui;
      g.fillRect(px, y0 + h + 6 * ui, 4 * ui, 11 * ui);
    }
    const clear = !s.crossed && s.poss >= 0 && s.phase === PH.PLAY && s.eight < 5 && dirOf(s.poss) * s.ball.x < 0;
    if (clear) {
      under(`CLEAR IT! ${Math.ceil(s.eight)}`, '#ff5a48');
    } else if (s.gold) {
      under('GOLD BALL · COUNTS 2', Math.sin(v.t * 5) > -0.3 ? '#ffd23f' : '#b8901a');
    }
    if (v.goal && !v.replay) {
      // a Clutch Moment's objective, under the clocks
      g.font = `${Math.round(10.5 * ui)}px ${FONT}`;
      const txt = '★ ' + v.goal.toUpperCase();
      const tw = g.measureText(txt).width + 16 * ui;
      const gy = y0 + h + (s.gold || clear ? 44 : 30) * ui;
      g.fillStyle = 'rgba(12,13,16,0.82)';
      g.fillRect(W / 2 - tw / 2, gy - 8 * ui, tw, 16 * ui);
      g.fillStyle = '#ffd23f';
      g.fillRect(W / 2 - tw / 2, gy - 8 * ui, 3 * ui, 16 * ui);
      g.fillStyle = '#f1f1f1';
      g.fillText(txt, W / 2 + 2 * ui, gy + 0.5 * ui);
    }
  }

  /** The first minute's card: which drill, what it's called, what to do. And the ring to run to. */
  private lessonCard(v: RView, c: Card) {
    const g = this.ctx;
    const ui = this.ui;
    const W = this.W;
    if (c.ring) {
      const [x, y] = c.ring;
      const beat = (v.t * 0.9) % 1;
      const loop = (r: number, z: number) => {
        g.beginPath();
        let ok = true;
        for (let i = 0; i <= 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const q = this.pt(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
          if (!q[2]) ok = false;
          if (i) g.lineTo(q[0], q[1]);
          else g.moveTo(q[0], q[1]);
        }
        return ok;
      };
      g.save();
      if (loop(5, 0.1)) {
        g.fillStyle = 'rgba(255,225,74,0.22)';
        g.fill();
        g.strokeStyle = '#ffe14a';
        g.lineWidth = 4 * ui;
        g.stroke();
      }
      if (loop(5 + beat * 4, 0.1)) {
        g.globalAlpha = 1 - beat;
        g.stroke();
      }
      g.globalAlpha = 1;
      const q = this.pt(x, y, 7 + Math.sin(v.t * 5) * 0.8);
      if (q[2]) {
        const u = 13 * ui;
        g.fillStyle = '#ffe14a';
        g.strokeStyle = '#0c0d10';
        g.lineWidth = 3 * ui;
        g.beginPath();
        g.moveTo(q[0], q[1] + u);
        g.lineTo(q[0] - u, q[1] - u * 0.5);
        g.lineTo(q[0] + u, q[1] - u * 0.5);
        g.closePath();
        g.stroke();
        g.fill();
      }
      g.restore();
    }
    if (c.bare) return;
    const key = c.n + c.title + c.line;
    if (this.cardAt.key !== key) this.cardAt = { key, t: v.t };
    // a goal gets the top of the screen to itself
    if (v.s.phase === PH.GOAL) this.cardAt.t = v.t;
    const k = Math.min(1, (v.t - this.cardAt.t) * 5);
    const e = 1 - (1 - k) * (1 - k);
    g.save();
    g.globalAlpha = e;
    g.translate(0, (1 - e) * -16 * ui);
    g.font = `italic ${Math.round(27 * ui)}px ${FONT}`;
    const tw = g.measureText(c.title).width;
    g.font = `${Math.round(15 * ui)}px ${FONT}`;
    const lw = g.measureText(c.line.toUpperCase()).width;
    const w = Math.max(210 * ui, lw + 36 * ui, tw + 40 * ui);
    const x = W / 2 - w / 2;
    const y = 10 * ui;
    const h = 66 * ui;
    g.fillStyle = 'rgba(12,13,16,0.86)';
    g.beginPath();
    g.moveTo(x + 8 * ui, y);
    g.lineTo(x + w + 4 * ui, y);
    g.lineTo(x + w - 8 * ui, y + h);
    g.lineTo(x - 4 * ui, y + h);
    g.fill();
    // one pip a drill
    const pw = 22 * ui;
    for (let i = 0; i < c.of; i++) {
      g.fillStyle = i < c.n ? '#2bd65b' : i === c.n ? '#ffe14a' : 'rgba(255,255,255,0.22)';
      g.fillRect(W / 2 - (c.of * pw) / 2 + i * pw + 2 * ui, y + 6 * ui, pw - 4 * ui, 3.5 * ui);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic ${Math.round(27 * ui)}px ${FONT}`;
    g.fillStyle = '#ffe14a';
    g.fillText(c.title, W / 2, y + 27 * ui);
    g.font = `${Math.round(15 * ui)}px ${FONT}`;
    g.fillStyle = '#fff';
    g.fillText(c.line.toUpperCase(), W / 2, y + 51 * ui);
    g.restore();
  }

  /** MASK OFF: their goalie, and how many have gone past him since they last scored. */
  private maskChip(v: RView, x: number, y: number, s: number) {
    const q = this.mask;
    // (no 3D, no picture of it)
    if (!q?.pic || v.replay) return;
    const { m, pic } = q;
    const age = v.t - q.at;
    const gone = !!m.fly;
    if (gone ? age > 9 : !m.run && !m.live) return;
    const g = this.ctx;
    const ui = this.ui;
    const last = m.run === STRAIGHT - 1 && !gone;
    const beat = last ? Math.max(0, Math.sin(v.t * 7)) * 0.07 : 0;
    const k = 1 + Math.max(0, 1 - age * 2.4) * 0.5 * (m.run ? 1 : 0) + beat;
    g.save();
    g.globalAlpha = gone ? Math.min(1, (9 - age) * 3) : m.run ? 1 : 0.6;
    g.translate(x + s / 2, y + s / 2);
    g.scale(k, k);
    g.fillStyle = '#0c0d10';
    g.fillRect(-s / 2, -s / 2, s, s);
    g.save();
    g.beginPath();
    g.rect(-s / 2 + ui, -s / 2 + ui, s - 2 * ui, s - 2 * ui);
    g.clip();
    g.fillStyle = this.kits[1].c1;
    g.globalAlpha *= 0.42;
    g.fillRect(-s / 2, -s / 2, s, s);
    g.globalAlpha = gone ? 0.35 : 1;
    if (pic) g.drawImage(pic, -s / 2, -s / 2 - 1.5 * ui, s, s);
    g.globalAlpha = 1;
    // what's been done to it, drawn big enough to see from here
    for (let i = 0; i < Math.min(4, m.cracks) && !gone; i++) {
      const ox = [0.13, -0.17, 0.02, -0.06][i] * s;
      const oy = [-0.17, -0.1, -0.24, 0.06][i] * s;
      g.lineCap = 'round';
      if (i < m.tape) {
        g.strokeStyle = '#efece2';
        g.lineWidth = 2.6 * ui;
        g.beginPath();
        for (const a of [0.6, -0.8]) {
          g.moveTo(ox - Math.cos(a) * 5 * ui, oy - Math.sin(a) * 5 * ui);
          g.lineTo(ox + Math.cos(a) * 5 * ui, oy + Math.sin(a) * 5 * ui);
        }
        g.stroke();
        continue;
      }
      const path = () => {
        g.beginPath();
        for (let a = 0; a < 5; a++) {
          const t = a * 1.2566 + i * 1.9;
          const l = (4.4 + ((a * 7 + i * 3) % 5) * 1.05) * ui;
          g.moveTo(ox, oy);
          g.lineTo(ox + Math.cos(t + 0.35) * l * 0.5, oy + Math.sin(t + 0.35) * l * 0.5);
          g.lineTo(ox + Math.cos(t) * l, oy + Math.sin(t) * l);
        }
        g.stroke();
      };
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 2.2 * ui;
      path();
      g.strokeStyle = '#0b0a0a';
      g.lineWidth = 1.1 * ui;
      path();
    }
    g.restore();
    if (gone) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `${Math.round((m.live ? 11 : 13) * ui)}px ${FONT}`;
      g.lineWidth = 3 * ui;
      g.strokeStyle = '#0c0d10';
      g.strokeText(m.live ? 'YOURS' : 'OFF', 0, 1 * ui);
      g.fillStyle = '#ffe14a';
      g.fillText(m.live ? 'YOURS' : 'OFF', 0, 1 * ui);
    } else {
      const pw = (s - 3 * ui) / STRAIGHT;
      g.fillStyle = 'rgba(12,13,16,0.9)';
      g.fillRect(-s / 2, s / 2 - 6 * ui, s, 6 * ui);
      for (let i = 0; i < STRAIGHT; i++) {
        g.fillStyle = i < m.run ? (last ? '#ff5a48' : '#ffe14a') : 'rgba(255,255,255,0.26)';
        g.fillRect(-s / 2 + 1.5 * ui + i * pw + 0.7 * ui, s / 2 - 4.6 * ui, pw - 1.4 * ui, 3.2 * ui);
      }
    }
    g.restore();
  }

  /** How the block's third star is coming along: a tag that drops in beside the scoreboard and goes back up. */
  private jobChip(v: RView) {
    const at = this.jobAt;
    if (!at || v.replay) return;
    const age = v.t - at.t;
    const life = at.k === 'won' ? 3.2 : 2;
    if (age > life) return;
    const g = this.ctx;
    const ui = this.ui;
    const j = at.j;
    const won = at.k === 'won';
    const e = 1 - (1 - Math.min(1, age * 5, (life - age) * 5)) ** 2;
    const txt = won ? j.text : j.swing ? `${j.tag}  ${at.n > 0 ? '+' : ''}${at.n}` : at.k === 'lost' ? `${j.need ? `${at.n} ${j.tag}` : j.tag}: STAR GONE` : j.need ? `${j.tag}  ${at.n}/${j.need}` : j.tag;
    g.save();
    g.font = `${Math.round((won ? 15 : 13) * ui)}px ${FONT}`;
    const w = g.measureText(txt).width + 44 * ui;
    const h = (won ? 26 : 21) * ui;
    const pop = won ? 1 + Math.max(0, 1 - age * 3.4) * 0.35 : 1;
    g.globalAlpha = e;
    g.translate(this.lefty ? this.inn.l + 58 * ui + w / 2 : this.W - this.inn.r - 58 * ui - w / 2, (30 * e - 14) * ui + h / 2);
    g.scale(pop, pop);
    g.transform(1, 0, -0.14, 1, 0, 0);
    g.fillStyle = won ? '#ffe14a' : at.k === 'lost' ? 'rgba(120,28,22,0.92)' : 'rgba(12,13,16,0.86)';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = won ? '#14151a' : at.k === 'lost' ? '#ffb3a5' : '#fff';
    g.fillText(txt, 10 * ui, 1 * ui);
    // the star itself, filling up as it goes
    const f = won || (j.swing && at.n >= j.need) ? 1 : j.hold || j.swing ? 0 : j.need ? Math.min(1, at.n / j.need) : 0;
    const sx = -w / 2 + 14 * ui;
    const r = (won ? 9 : 7) * ui;
    const star = () => {
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5 + (won ? age * 2.4 * Math.max(0, 1 - age) : 0);
        const q = k % 2 ? r * 0.45 : r;
        g.lineTo(sx + Math.cos(a) * q, Math.sin(a) * q);
      }
      g.closePath();
    };
    star();
    g.fillStyle = won ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.22)';
    g.fill();
    if (f > 0) {
      g.save();
      star();
      g.clip();
      g.fillStyle = won ? '#d9281c' : '#ffe14a';
      g.fillRect(sx - r, r - 2 * r * f, 2 * r, 2 * r * f);
      g.restore();
    }
    g.restore();
  }

  /** What you've picked up so far tonight: up beside the score for a moment each time there's another. */
  private lootChip(v: RView) {
    const at = this.lootAt;
    if (!at || v.replay) return;
    const age = v.t - at.t;
    const life = 2.4;
    if (age > life || age < 0) return;
    const g = this.ctx;
    const ui = this.ui;
    const e = 1 - (1 - Math.min(1, age * 7, (life - age) * 5)) ** 2;
    const pop = 1 + Math.max(0, 1 - age * 4) * 0.4;
    const txt = String(at.n);
    g.save();
    g.font = `${Math.round(17 * ui)}px ${FONT}`;
    const w = g.measureText(txt).width + 37 * ui;
    const h = 25 * ui;
    g.globalAlpha = e;
    g.translate(this.W / 2 - (74 / 2 + 92 + 9) * ui - w / 2, 6 * ui + 15 * ui);
    g.scale(pop, pop);
    g.transform(1, 0, -0.14, 1, 0, 0);
    g.fillStyle = 'rgba(12,13,16,0.88)';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = signCol(at.m);
    g.fillRect(-w / 2, h / 2 - 2.5 * ui, w, 2.5 * ui);
    spray(g, SIGN[at.m.id], -w / 2 + 16 * ui, -0.8 * ui, 19 * ui);
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(txt, -w / 2 + 29 * ui, 0.6 * ui);
    g.restore();
  }

  /** The dare on the go: what, how much, how long. It lands with a thump, ticks down, and pays out or slides away. */
  private dareChip(v: RView) {
    const at = this.dareAt;
    const D = this.dares;
    if (!at || !D || v.replay) return;
    const age = v.t - at.t;
    const over = at.k === 'won' || at.k === 'lost';
    if (over && age > (at.k === 'won' ? 2.6 : 0.5)) return;
    const g = this.ctx;
    const ui = this.ui;
    const d = at.d;
    const w = 158 * ui;
    const h = 36 * ui;
    // slides in from the side, slides back out
    let k = 1;
    if (at.k === 'new') k = Math.min(1, age * 4);
    if (at.k === 'won') k = Math.min(1, (2.6 - age) * 4);
    if (at.k === 'lost') k = 1 - age * 2;
    const e = 1 - (1 - k) * (1 - k);
    const y = (this.badges ? 46 : 12) * ui + (this.badges && this.badges[0].length > 5 ? 22 * ui : 0);
    const x0 = 64 * ui + (this.lefty ? this.inn.r : this.inn.l);
    const x = this.lefty ? this.W - x0 - w * 1 + (1 - e) * (w + x0 + 16 * ui) : x0 - (1 - e) * (w + x0 + 16 * ui);
    const won = at.k === 'won';
    const pop = at.k === 'up' || won ? Math.max(0, 1 - age * 3) : 0;
    g.save();
    g.globalAlpha = at.k === 'lost' ? e * 0.8 : 1;
    g.translate(x + w / 2, y + h / 2);
    g.scale(1 + pop * 0.14, 1 + pop * 0.14);
    g.transform(1, 0, -0.14, 1, 0, 0);
    g.fillStyle = won ? '#2bd65b' : 'rgba(12,13,16,0.86)';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = won ? '#fff' : '#ff3fa4';
    g.fillRect(-w / 2, -h / 2, 4 * ui, h);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
    g.fillStyle = won ? '#0b3517' : '#ff8cc8';
    const him = this.foe ? `${this.foe.name} DARES YOU` : 'I DARE YOU';
    if (!won) while (g.measureText(him).width > w - 48 * ui && parseFloat(g.font) > 7 * ui) g.font = `${(parseFloat(g.font) - 0.5).toFixed(1)}px ${FONT}`;
    g.fillText(won ? 'DARE DONE' : him, -w / 2 + 11 * ui, -h / 2 + 10 * ui);
    g.textAlign = 'right';
    g.font = `${Math.round(13 * ui)}px ${FONT}`;
    g.fillStyle = won ? '#fff' : '#2bd65b';
    g.fillText(`${won ? '+' : ''}$${d.pay}`, w / 2 - 9 * ui, -h / 2 + 10 * ui);
    g.textAlign = 'left';
    let fs = 14;
    const txt = d.text + (d.need > 1 && !won ? `  ${D.on === d ? D.n : 0}/${d.need}` : '');
    g.font = `${Math.round(fs * ui)}px ${FONT}`;
    const tw = g.measureText(txt).width;
    if (tw > w - 22 * ui) g.font = `${Math.round((fs *= (w - 22 * ui) / tw) * ui)}px ${FONT}`;
    g.fillStyle = won ? '#0b1a10' : '#fff';
    g.fillText(txt, -w / 2 + 11 * ui, -h / 2 + 24.5 * ui);
    if (!over && D.on === d) {
      const f = Math.max(0, D.left / d.secs);
      const hot = D.left < 8;
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(-w / 2 + 4 * ui, h / 2 - 3 * ui, w - 4 * ui, 3 * ui);
      g.fillStyle = hot && Math.sin(v.t * 12) > 0 ? '#ff4a3a' : '#ff3fa4';
      g.fillRect(-w / 2 + 4 * ui, h / 2 - 3 * ui, (w - 4 * ui) * f, 3 * ui);
    }
    g.restore();
  }

  /** Their captain with something to say about it: his face in the corner, and a bubble. */
  private yapCard(v: RView) {
    const y = this.yap;
    const f = this.foe;
    if (!y || !f || v.replay) return;
    const age = v.t - y.t;
    if (age > y.life) {
      this.yap = null;
      return;
    }
    const g = this.ctx;
    const ui = this.ui;
    const inn = 1 - (1 - Math.min(1, age * 5)) ** 3;
    const out = Math.min(1, (y.life - age) * 6);
    const M = 44 * ui;
    const sd = this.lefty ? -1 : 1;
    const rows = this.badges ? Math.ceil(this.badges[1].length / 5) : 0;
    const top = 48 * ui + Math.max(0, rows - 1) * 22 * ui;
    const nook = sd > 0 ? this.inn.r : this.inn.l;
    const edge = sd > 0 ? this.W - nook - 9 * ui : nook + 9 * ui;
    const mx = edge - (sd > 0 ? M : 0) + sd * (1 - inn) * (M + nook + 20 * ui);
    g.save();
    g.globalAlpha = out;
    // his picture, in his colours, nodding along while he talks
    const jaw = age < y.text.length / 42 + 0.1 ? Math.abs(Math.sin(age * 21)) * 1.6 * ui : 0;
    const { c1, c2 } = this.teams[1];
    g.fillStyle = c1;
    g.fillRect(mx, top, M, M);
    g.save();
    g.beginPath();
    g.rect(mx, top, M, M);
    g.clip();
    g.drawImage(f.pic, mx - 1.5 * ui, top - 1.5 * ui - jaw, M + 3 * ui, M + 3 * ui + jaw * 0.6);
    g.restore();
    g.lineWidth = 2 * ui;
    g.strokeStyle = '#fff';
    g.strokeRect(mx, top, M, M);
    g.fillStyle = c2;
    g.fillRect(mx, top + M, M, 3 * ui);
    // the bubble, as wide as it needs to be
    const pop = Math.min(1, Math.max(0, age - 0.1) * 7);
    if (pop > 0) {
      const fs = Math.round(12.5 * ui);
      g.font = `700 ${fs}px Inter, system-ui, sans-serif`;
      const max = Math.min(232 * ui, this.W * 0.5 - 96 * ui);
      const wrap = (room: number) => {
        const L: string[] = [''];
        for (const w of y.text.split(' ')) {
          const t = L[L.length - 1] ? `${L[L.length - 1]} ${w}` : w;
          if (g.measureText(t).width > room && L[L.length - 1]) L.push(w);
          else L[L.length - 1] = t;
        }
        return L;
      };
      if (!y.L) {
        // as narrow as it goes without taking another line, so the last one isn't a word on its own
        y.L = wrap(max);
        for (let m = max * 0.94, L; y.L.length > 1 && m > max * 0.4 && (L = wrap(m)).length === y.L.length; m *= 0.94) y.L = L;
      }
      const L = y.L;
      const tw = Math.max(...L.map((l) => g.measureText(l).width));
      const bw = tw + 20 * ui;
      const lh = 15.5 * ui;
      const bh = L.length * lh + 11 * ui;
      const bx = sd > 0 ? mx - 9 * ui - bw : mx + M + 9 * ui;
      const by = top + Math.max(0, (M - bh) / 2 - 3 * ui);
      const px = sd > 0 ? bx + bw : bx;
      const e = 1 + 0.12 * Math.sin(pop * Math.PI);
      g.translate(px, by + bh / 2);
      g.scale(pop * e, pop * e);
      g.translate(-px, -(by + bh / 2));
      g.beginPath();
      g.roundRect?.(bx, by, bw, bh, 7 * ui);
      if (!g.roundRect) g.rect(bx, by, bw, bh);
      g.moveTo(px - sd * 1, by + bh / 2 - 6 * ui);
      g.lineTo(px + sd * 8 * ui, by + bh / 2 + 1 * ui);
      g.lineTo(px - sd * 1, by + bh / 2 + 6 * ui);
      g.closePath();
      g.shadowColor = 'rgba(0,0,0,0.45)';
      g.shadowBlur = 7 * ui;
      g.shadowOffsetY = 2 * ui;
      g.fillStyle = '#fff';
      g.fill();
      g.shadowColor = 'transparent';
      g.shadowBlur = 0;
      g.shadowOffsetY = 0;
      // it comes out as fast as he can say it
      let left = Math.ceil(Math.max(0, age - 0.12) * 46);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = '#14151a';
      L.forEach((l, i) => {
        if (left <= 0) return;
        g.fillText(l.slice(0, left), bx + 10 * ui, by + 5.5 * ui + (i + 0.5) * lh);
        left -= l.length + 1;
      });
    }
    g.restore();
  }

  ruleHead = "TONIGHT’S RULES";
  /** The opening card at a BLOCK PARTY: tonight's rules slam in one after the other. `left` is how long it's still up. */
  private ruleCard(v: RView, left: number) {
    const g = this.ctx;
    const ui = this.ui;
    const age = v.s.tick / 60;
    const rs = this.rules!;
    const out = Math.min(1, left / 0.22);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.globalAlpha = out * Math.min(1, age * 4);
    g.font = `italic ${Math.round(15 * ui)}px ${FONT}`;
    g.lineWidth = 5 * ui;
    g.strokeStyle = '#0c0d10';
    const top = this.H * 0.13;
    g.strokeText(this.ruleHead, this.W / 2, top);
    g.fillStyle = '#fff';
    g.fillText(this.ruleHead, this.W / 2, top);
    rs.forEach((r, i) => {
      const t = age - 0.25 - i * 0.55;
      if (t <= 0) return;
      const k = Math.min(1, t / 0.16);
      const over = 1 + Math.max(0, 1 - t / 0.3) * 0.18 + (1 - k) * 0.9;
      const w = 318 * ui;
      const h = 54 * ui;
      const y = top + 44 * ui + i * 60 * ui;
      g.save();
      g.globalAlpha = out * k;
      g.translate(this.W / 2 + (i ? 1 : -1) * (1 - out) * 120 * ui + (i ? 8 : -8) * ui, y);
      g.scale(over, over);
      g.transform(1, 0, -0.16, 1, 0, 0);
      g.fillStyle = 'rgba(8,9,12,0.92)';
      g.fillRect(-w / 2 + 4 * ui, -h / 2 + 4 * ui, w, h);
      g.fillStyle = r.color;
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(8,9,12,0.9)';
      g.fillRect(-w / 2, -h / 2, 54 * ui, h);
      g.fillRect(-w / 2 + 54 * ui, h / 2 - 20 * ui, w - 54 * ui, 20 * ui);
      const p = (this.art[r.id] ??= new Path2D(RULE_ART[r.id] || ''));
      const z = (34 * ui) / 24;
      g.save();
      g.translate(-w / 2 + 27 * ui, 0);
      g.scale(z, z);
      g.translate(-12, -12);
      g.lineWidth = 2;
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = r.color;
      g.stroke(p);
      g.restore();
      const x0 = -w / 2 + 64 * ui;
      const room = w - 74 * ui;
      g.textAlign = 'left';
      let fs = 25;
      g.font = `italic ${Math.round(fs * ui)}px ${FONT}`;
      const tw = g.measureText(r.name).width;
      if (tw > room) g.font = `italic ${Math.round((fs *= room / tw) * ui)}px ${FONT}`;
      g.fillStyle = '#101114';
      g.fillText(r.name, x0, -h / 2 + 18 * ui);
      fs = 11;
      g.font = `${Math.round(fs * ui)}px ${FONT}`;
      const dw = g.measureText(r.d.toUpperCase()).width;
      if (dw > room) g.font = `${((fs * room) / dw) * ui}px ${FONT}`;
      g.fillStyle = '#fff';
      g.fillText(r.d.toUpperCase(), x0, h / 2 - 9.5 * ui);
      g.restore();
    });
    const last = age - 0.25 - rs.length * 0.55;
    if (last > 0 && this.foCard) {
      g.globalAlpha = out * Math.min(1, last * 4);
      g.textAlign = 'center';
      g.font = `${Math.round(12 * ui)}px ${FONT}`;
      const y = top + 44 * ui + rs.length * 60 * ui - 6 * ui;
      g.strokeText(this.foCard[1], this.W / 2, y);
      g.fillStyle = '#ffe14a';
      g.fillText(this.foCard[1], this.W / 2, y);
    }
    g.globalAlpha = 1;
  }

  /** Perk badges: yours beside the map, theirs by the pause button. A badge jumps and says its name when it does something. */
  private perkRow(v: RView) {
    if (!this.badges || v.replay) return;
    const g = this.ctx;
    const ui = this.ui;
    const R = 9.5 * ui;
    const gap = 22 * ui;
    // room between the map (or the pause button) and the scoreboard
    const room = this.W / 2 - Math.max(this.inn.l, this.inn.r) - 37 * ui - 92 * ui - 66 * ui;
    const per = Math.max(3, Math.floor(room / gap));
    for (let t = 0; t < 2; t++) {
      const left = (t === 0) !== this.lefty;
      this.badges[t].forEach((b, i) => {
        const row = Math.floor(i / per);
        const cx = left ? this.inn.l + 70 * ui + (i % per) * gap : this.W - this.inn.r - 62 * ui - (i % per) * gap;
        const cy = 18 * ui + row * gap;
        const age = v.t - b.at;
        const hit = age >= 0 && age < 1.2 ? 1 - age / 1.2 : 0;
        const col = b.col || RAR_COL[b.rar];
        g.save();
        g.translate(cx, cy);
        const k = 1 + hit * hit * 0.7;
        g.scale(k, k);
        g.globalAlpha = t === 0 ? 0.92 : 0.7;
        g.beginPath();
        g.arc(0, 0, R, 0, Math.PI * 2);
        g.fillStyle = hit > 0.05 ? col : 'rgba(12,13,16,0.78)';
        g.fill();
        g.lineWidth = 1.5 * ui;
        g.strokeStyle = col;
        g.stroke();
        if (b.left) {
          // running: the light goes round and out
          g.globalAlpha = 1;
          g.lineWidth = 3 * ui;
          g.strokeStyle = 'rgba(12,13,16,0.85)';
          g.beginPath();
          g.arc(0, 0, R + 2.6 * ui, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = b.left < 0.3 && Math.sin(v.t * 16) > 0 ? '#fff' : col;
          g.beginPath();
          g.arc(0, 0, R + 2.6 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, b.left));
          g.stroke();
        }
        const p = (this.art[b.id] ??= new Path2D(PERK_ART[b.id] || RULE_ART[b.id] || ''));
        const z = (R * 1.25) / 24;
        g.save();
        g.scale(z, z);
        g.translate(-12, -12);
        g.lineWidth = 2.6;
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = hit > 0.05 ? '#111' : '#fff';
        g.stroke(p);
        g.restore();
        if (b.n > 1) {
          g.font = `${Math.round(8 * ui)}px ${FONT}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = col;
          g.fillText(`x${b.n}`, R * 0.85, R * 0.85);
        }
        g.restore();
        if (hit > 0 && row === Math.floor((this.badges![t].length - 1) / per)) {
          g.globalAlpha = Math.min(1, hit * 3);
          g.font = `${Math.round(10 * ui)}px ${FONT}`;
          g.textAlign = left ? 'left' : 'right';
          g.textBaseline = 'middle';
          // (on a plate: there's a crowd behind it)
          const w = g.measureText(b.name).width + 9 * ui;
          const x0 = cx + (left ? -R : R);
          g.fillStyle = 'rgba(12,13,16,0.82)';
          g.fillRect(left ? x0 - 4 * ui : x0 + 4 * ui - w, cy + R + 4.5 * ui, w, 14 * ui);
          g.fillStyle = col;
          g.fillText(b.name, x0 + (left ? 0.5 : -0.5) * ui, cy + R + 12 * ui);
          g.globalAlpha = 1;
        }
      });
    }
  }

  private radar(v: RView) {
    const g = this.ctx;
    const ui = this.ui;
    if (this.gl) {
      this.radar3(v);
      return;
    }
    const w = 104 * ui;
    const h = w * 0.425;
    const x = this.W / 2 - w / 2;
    const y = this.H - h - 8 * ui;
    g.globalAlpha = 0.55;
    g.fillStyle = '#0c0d10';
    g.beginPath();
    g.roundRect(x, y, w, h, 8 * ui);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 1;
    g.stroke();
    g.beginPath();
    g.moveTo(x + w / 2, y);
    g.lineTo(x + w / 2, y + h);
    g.stroke();
    g.globalAlpha = 0.95;
    for (const p of v.P) {
      if (p.st === PS.BOX) continue;
      g.fillStyle = this.kits[p.team].c1;
      const px = x + ((p.x + HL) / (HL * 2)) * w;
      const py = y + ((p.y + HW) / (HW * 2)) * h;
      g.fillRect(px - 2 * ui, py - 2 * ui, 4 * ui, 4 * ui);
      if (mine(v) === p.id) {
        g.strokeStyle = '#fff';
        g.strokeRect(px - 3 * ui, py - 3 * ui, 6 * ui, 6 * ui);
      }
    }
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x + ((v.ball.x + HL) / (HL * 2)) * w, y + ((v.ball.y + HW) / (HW * 2)) * h, 2.2 * ui, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }

  /** Mini-map for the 3D view: stood on end so up the map is up the floor. */
  private radar3(v: RView) {
    const g = this.ctx;
    const ui = this.ui;
    const k = 1 - (v.calm || 0);
    if (k < 0.02) return;
    const w = 42 * ui;
    const h = w / 0.425;
    const x = this.lefty ? this.W - this.inn.r - w - 12 * ui : this.inn.l + 12 * ui;
    const y = 10 * ui;
    g.globalAlpha = 0.6 * k;
    g.fillStyle = '#0c0d10';
    g.beginPath();
    g.roundRect(x, y, w, h, 8 * ui);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 1;
    g.stroke();
    g.beginPath();
    g.moveTo(x, y + h / 2);
    g.lineTo(x + w, y + h / 2);
    g.stroke();
    g.globalAlpha = 0.95 * k;
    const mx = (wy: number) => x + ((wy + HW) / (HW * 2)) * w;
    const my = (wx: number) => y + (1 - (wx + HL) / (HL * 2)) * h;
    // creases and nets at each end
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    for (const e of [-1, 1]) {
      const cy = my(e * GOAL_X);
      g.beginPath();
      g.arc(x + w / 2, cy, (CREASE_R / (HW * 2)) * w, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#f0531f';
      g.fillRect(x + w / 2 - 3 * ui, cy - 1 * ui, 6 * ui, 2 * ui);
    }
    g.lineWidth = 1.2 * ui;
    for (const p of v.P) {
      if (p.st === PS.BOX) continue;
      const px = mx(p.y);
      const py = my(p.x);
      const meP = mine(v) === p.id;
      g.fillStyle = this.kits[p.team].c1;
      g.strokeStyle = this.kits[p.team].c2;
      g.beginPath();
      g.arc(px, py, (meP ? 3.2 : 2.3) * ui, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (meP) {
        g.strokeStyle = '#ffe14a';
        g.beginPath();
        g.arc(px, py, 5 * ui, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.fillStyle = '#fff';
    g.strokeStyle = '#0c0d10';
    g.beginPath();
    g.arc(mx(v.ball.y), my(v.ball.x), 1.8 * ui, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.globalAlpha = 1;
  }

  /** What the shooter is looking at: where the goalie sits on the goal line and where the shot is pointed. */
  private shotLook(v: RView, p: RP) {
    const dir = p.team === 0 ? 1 : -1;
    const gx = dir * GOAL_X;
    const gk = v.P[p.team === 0 ? 11 : 5];
    if (!gk || dir * (gx - p.x) < 1) return null;
    const k = Math.max(1, Math.min(4, (gx - p.x) / (gk.x - p.x || 0.01)));
    const gp = p.y + (gk.y - p.y) * k;
    const hard = 0.9 * k;
    const soft = 1.8 * k;
    const auto = v.aim === undefined || Number.isNaN(v.aim);
    let n = auto ? 0 : Math.max(-1, Math.min(1, v.aim!));
    if (auto) {
      const t = Math.max(0, Math.min(1, (gk.x - p.x) / (gx - p.x || 0.01)));
      n = gk.y > p.y * (1 - t) ? -0.56 : 0.56;
    }
    const ty = n * GOAL_HALF * AIM_REACH;
    const off = Math.abs(ty - gp);
    let col = off > soft ? '#2bd65b' : off > hard ? '#ffe14a' : '#ff4a3a';
    let word = off > soft ? 'OPEN' : off > hard ? 'TIGHT' : 'COVERED';
    if (v.odds !== undefined && !this.lesson) {
      // the whole look, not just the goalie: is it on, and if it isn't, what's the matter with it?
      col = v.odds >= 0.5 ? '#2bd65b' : v.odds >= 0.2 ? '#ffe14a' : '#ff4a3a';
      word = v.odds >= 0.5 ? 'GOOD LOOK' : LOOK_WHY[v.why || ''] || (v.odds >= 0.35 ? 'NOT BAD' : 'TIGHT');
    }
    return { gx, gp, hard, soft, auto, n, ty, col, word, gkTeam: gk.team };
  }

  /** The goal picture: what the goalie covers, and where this one is headed. */
  private goalFace(v: RView, L: NonNullable<ReturnType<Renderer['shotLook']>>, az: number) {
    // (whatever their captain was saying can stop: this goes where he is)
    if (this.yap) this.yap.life = Math.min(this.yap.life, v.t - this.yap.t + 0.15);
    const g = this.ctx;
    const ui = this.ui;
    const W = this.W;
    const H = this.H;
    const mw = 138 * ui;
    const mh = mw * (GOAL_H / (GOAL_HALF * 2));
    const pw = mw + 20 * ui;
    const phh = mh + 52 * ui;
    const px = this.lefty ? this.inn.l + 52 * ui : W - this.inn.r - pw - 52 * ui;
    const py = Math.max(8 * ui, H - 198 * ui - phh);
    g.fillStyle = 'rgba(12,13,16,0.9)';
    g.beginPath();
    g.roundRect(px, py, pw, phh, 8 * ui);
    g.fill();
    g.strokeStyle = L.col;
    g.lineWidth = 2 * ui;
    g.stroke();
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `${Math.round(11 * ui)}px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText('PICK YOUR SPOT', px + 10 * ui, py + 13 * ui);
    if (v.odds !== undefined) {
      g.textAlign = 'right';
      g.font = `${Math.round(17 * ui)}px ${FONT}`;
      g.fillStyle = L.col;
      g.fillText(`${Math.round(v.odds * 100)}%`, px + pw - 10 * ui, py + 13 * ui);
    }
    const x0 = px + 10 * ui;
    const y0 = py + 26 * ui;
    const sx = (wy: number) => x0 + mw / 2 + Math.max(-1, Math.min(1, wy / GOAL_HALF)) * (mw / 2);
    g.save();
    g.beginPath();
    g.rect(x0, y0, mw, mh);
    g.clip();
    // the open net is lit, the goalie's reach is shaded: hard reach dark red, soft reach amber
    g.fillStyle = '#16402a';
    g.fillRect(x0, y0, mw, mh);
    const gxp = sx(L.gp);
    const rh = Math.max(8 * ui, sx(L.gp + L.hard) - gxp);
    const rs = Math.max(rh * 1.5, sx(L.gp + L.soft) - gxp);
    const gr = g.createLinearGradient(gxp - rs, 0, gxp + rs, 0);
    gr.addColorStop(0, 'rgba(232,178,40,0)');
    gr.addColorStop(0.5 - (rh / rs) * 0.5, 'rgba(232,178,40,0.5)');
    gr.addColorStop(0.5 - (rh / rs) * 0.45, 'rgba(150,34,30,0.85)');
    gr.addColorStop(0.5 + (rh / rs) * 0.45, 'rgba(150,34,30,0.85)');
    gr.addColorStop(0.5 + (rh / rs) * 0.5, 'rgba(232,178,40,0.5)');
    gr.addColorStop(1, 'rgba(232,178,40,0)');
    g.fillStyle = gr;
    g.fillRect(gxp - rs, y0, rs * 2, mh);
    // diamond mesh
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.lineWidth = 1;
    g.beginPath();
    const cell = mw / 10;
    for (let i = -10; i < 20; i++) {
      g.moveTo(x0 + i * cell, y0);
      g.lineTo(x0 + i * cell + mh, y0 + mh);
      g.moveTo(x0 + i * cell, y0);
      g.lineTo(x0 + i * cell - mh, y0 + mh);
    }
    g.stroke();
    // four corner targets: the shots that beat a set goalie
    const ax = x0 + mw / 2 + L.n * AIM_REACH * (mw / 2);
    const ay = y0 + mh - (aimHeight(az) / GOAL_H) * mh;
    for (const cxn of [-1, 1])
      for (const czn of [-1, 1]) {
        const tx = x0 + mw / 2 + cxn * AIM_REACH * (mw / 2);
        const ty = y0 + mh - (aimHeight(czn * 0.85) / GOAL_H) * mh;
        const open = Math.abs(cxn * GOAL_HALF * AIM_REACH - L.gp) > L.soft;
        const near = Math.hypot(ax - tx, ay - ty) < 12 * ui;
        g.strokeStyle = open ? (near ? '#8dffb0' : 'rgba(141,255,176,0.55)') : 'rgba(255,255,255,0.18)';
        g.lineWidth = (near ? 2.5 : 1.5) * ui;
        g.beginPath();
        g.arc(tx, ty, 9 * ui, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(tx, ty, 4 * ui, 0, Math.PI * 2);
        g.stroke();
      }
    // the goalie, drawn to scale on his line: the real model when 3D is up, a cut-out otherwise
    const spr = playerSprite(this.teams[L.gkTeam], 5, this.kits[L.gkTeam], 0.15);
    if (spr) {
      const u = mh / 4.9;
      const hh = u * 4.5;
      const ww = (spr.w / spr.h) * hh;
      const fy = y0 + mh;
      // pin the body's centre of mass (not the box, which the stick widens) on his spot
      g.drawImage(spr.c, spr.x, spr.y, spr.w, spr.h, gxp - ww * spr.cx, fy - hh, ww, hh);
    } else {
      const kit = this.kits[L.gkTeam];
      const u = mh / 4.9;
      const bw = Math.min(mw * 0.55, Math.max(rh * 1.2, (mw * 2.3) / (GOAL_HALF * 2)));
      const fy = y0 + mh;
      g.globalAlpha = 0.92;
      g.strokeStyle = '#0c0d10';
      g.lineWidth = 1.6 * ui;
      g.fillStyle = '#e6e5df';
      for (const sg of [-1, 1]) {
        g.beginPath();
        g.roundRect(gxp + sg * bw * 0.25 - bw * 0.19, fy - u * 1.6, bw * 0.38, u * 1.6, 3 * ui);
        g.fill();
        g.stroke();
      }
      g.fillStyle = kit.c1;
      g.beginPath();
      g.roundRect(gxp - bw / 2, fy - u * 3.4, bw, u * 2, 5 * ui);
      g.fill();
      g.stroke();
      g.strokeStyle = '#d9dde2';
      g.lineWidth = 2.2 * ui;
      g.beginPath();
      g.moveTo(gxp + bw * 0.55, fy - u * 2);
      g.lineTo(gxp + bw * 0.66, fy - u * 4.2);
      g.stroke();
      g.strokeStyle = '#0c0d10';
      g.lineWidth = 1.6 * ui;
      g.fillStyle = '#e9e9e9';
      g.beginPath();
      g.arc(gxp, fy - u * 3.85, u * 0.48, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#1a1b1f';
      g.fillRect(gxp - u * 0.28, fy - u * 3.95, u * 0.56, u * 0.28);
      g.globalAlpha = 1;
    }
    g.restore();
    g.strokeStyle = '#f0531f';
    g.lineWidth = 4 * ui;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0, y0 + mh);
    g.lineTo(x0, y0);
    g.lineTo(x0 + mw, y0);
    g.lineTo(x0 + mw, y0 + mh);
    g.stroke();
    g.lineCap = 'butt';
    // the aim spot
    g.strokeStyle = '#0c0d10';
    g.lineWidth = 6 * ui;
    g.beginPath();
    g.arc(ax, ay, 9 * ui, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 3 * ui;
    g.stroke();
    g.fillStyle = L.col;
    g.beginPath();
    g.arc(ax, ay, 4.5 * ui, 0, Math.PI * 2);
    g.fill();
    // verdict and how to move it
    g.textAlign = 'left';
    g.font = `${Math.round(13 * ui)}px ${FONT}`;
    g.fillStyle = L.col;
    g.fillText(L.word, x0, y0 + mh + 14 * ui);
    if (L.word.length > 10) return;
    g.textAlign = 'right';
    g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(this.touch ? 'SLIDE TO AIM' : 'STEER TO AIM', x0 + mw, y0 + mh + 14 * ui, mw - 62 * ui);
  }

  /** The shooting HUD for the 3D view: a goal face to aim on, a marker on the real net and a release bar to time. */
  private shotUI(v: RView, p: RP, L: NonNullable<ReturnType<Renderer['shotLook']>>) {
    const g = this.ctx;
    const ui = this.ui;
    const W = this.W;
    const H = this.H;
    const az = v.aimZ !== undefined && Number.isFinite(v.aimZ) ? Math.max(-1, Math.min(1, v.aimZ)) : 0.2;
    g.save();
    g.lineJoin = 'round';
    // ---- marker on the net itself, so the eye can stay on the play
    {
      const q = this.pt(L.gx, L.ty, aimHeight(az));
      if (q[2]) {
        const r = Math.max(8 * ui, q[2] * 0.75);
        const x = q[0];
        const y = q[1];
        const pulse = 1 + Math.sin(v.t * 12) * 0.08;
        g.strokeStyle = 'rgba(12,13,16,0.85)';
        g.lineWidth = 5.5 * ui;
        g.beginPath();
        g.arc(x, y, r * pulse, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = L.col;
        g.lineWidth = 3 * ui;
        g.stroke();
        g.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          g.moveTo(x + dx * r * 0.55, y + dy * r * 0.55);
          g.lineTo(x + dx * r * 1.5, y + dy * r * 1.5);
        }
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x, y, 2.2 * ui, 0, Math.PI * 2);
        g.fill();
      }
    }
    // ---- goal face (the first shooting drill is about the release alone)
    const bare = !!this.lesson?.bare;
    if (!this.lesson?.blind && !bare) this.goalFace(v, L, az);
    // ---- release bar
    const full = 1.3;
    const c = Math.min(p.charge, full);
    const bw = Math.min(250 * ui, W * 0.32);
    const bh = 12 * ui;
    const bx = W / 2 - bw / 2;
    const by = H - 24 * ui - this.foot;
    const [lo, hi] = perfectWin(v.s.P[p.id] ?? {});
    const good = c >= lo && c <= hi;
    const late = c > hi;
    if (!bare) {
      g.fillStyle = 'rgba(12,13,16,0.9)';
      g.beginPath();
      g.roundRect(bx - 9 * ui, by - 22 * ui, bw + 18 * ui, bh + 30 * ui, 7 * ui);
      g.fill();
      if (good) {
        g.strokeStyle = '#2bd65b';
        g.lineWidth = 2.5 * ui;
        g.stroke();
      }
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.font = `${Math.round(12.5 * ui)}px ${FONT}`;
      g.fillStyle = good ? '#2bd65b' : late ? '#ff4a3a' : '#fff';
      g.fillText(good ? 'LET GO NOW!' : late ? 'HELD TOO LONG' : 'HOLD…', bx, by - 10 * ui);
      g.textAlign = 'right';
      g.font = `${Math.round(9 * ui)}px ${FONT}`;
      g.fillStyle = 'rgba(255,255,255,0.6)';
      g.fillText(`POWER ${Math.round(Math.min(1, c) * 100)}%`, bx + bw, by - 10 * ui);
      g.fillStyle = '#2a2c31';
      g.fillRect(bx, by, bw, bh);
      const gx0 = bx + (bw * lo) / full;
      const gw = (bw * (hi - lo)) / full;
      g.fillStyle = good && Math.sin(v.t * 30) > 0 ? '#8dffb0' : '#2bd65b';
      g.fillRect(gx0, by, gw, bh);
      g.fillStyle = 'rgba(255,60,40,0.65)';
      g.fillRect(gx0 + gw, by, bx + bw - gx0 - gw, bh);
      g.fillStyle = late ? '#ff5a3a' : '#ffffff';
      g.globalAlpha = 0.9;
      g.fillRect(bx, by + 3 * ui, (bw * c) / full, bh - 6 * ui);
      g.globalAlpha = 1;
      g.fillStyle = '#fff';
      g.strokeStyle = '#0c0d10';
      g.lineWidth = 1.5 * ui;
      g.beginPath();
      g.rect(bx + (bw * c) / full - 2.5 * ui, by - 4 * ui, 5 * ui, bh + 8 * ui);
      g.fill();
      g.stroke();
      // (till the needle's on it: then the words above say it)
      if (c < lo - 0.04) {
        g.fillStyle = '#0c0d10';
        g.font = `${Math.round(9 * ui)}px ${FONT}`;
        g.textAlign = 'center';
        g.fillText('GREEN', gx0 + gw / 2, by + bh / 2 + 1, gw);
      }
    }
    // ---- the same meter standing beside the shooter, where the eye already is
    {
      const q = this.pt(p.x, p.y, 3.2);
      if (q[2]) {
        const mh = Math.max(42 * ui, Math.min(68 * ui, q[2] * 5.5));
        const mw = 8 * ui;
        const mx = q[0] + Math.max(14 * ui, q[2] * 1.9);
        const my = q[1] - mh / 2;
        const yAt = (k: number) => my + mh - (mh * k) / full;
        g.fillStyle = 'rgba(12,13,16,0.85)';
        g.beginPath();
        g.roundRect(mx - 2.5 * ui, my - 2.5 * ui, mw + 5 * ui, mh + 5 * ui, 4 * ui);
        g.fill();
        if (good) {
          g.strokeStyle = Math.sin(v.t * 30) > 0 ? '#8dffb0' : '#2bd65b';
          g.lineWidth = 2 * ui;
          g.stroke();
        }
        g.fillStyle = '#2a2c31';
        g.fillRect(mx, my, mw, mh);
        g.fillStyle = 'rgba(255,60,40,0.75)';
        g.fillRect(mx, my, mw, yAt(hi) - my);
        g.fillStyle = good ? '#8dffb0' : '#2bd65b';
        g.fillRect(mx, yAt(hi), mw, yAt(lo) - yAt(hi));
        g.fillStyle = late ? '#ff5a3a' : good ? '#2bd65b' : '#ffffff';
        g.globalAlpha = 0.95;
        g.fillRect(mx + 1.5 * ui, yAt(c), mw - 3 * ui, my + mh - yAt(c));
        g.globalAlpha = 1;
        g.fillStyle = '#fff';
        g.fillRect(mx - 3 * ui, yAt(c) - 1.5 * ui, mw + 6 * ui, 3 * ui);
      }
    }
    g.restore();
  }

  private trail3(v: RView) {
    const b = v.ball;
    const tr = this.fx.trail;
    if (v.replay || tr.length < 2 || !(b.mode === BM.SHOT || b.mode === BM.PASS || b.hot)) return;
    const g = this.ctx;
    const shot = b.mode === BM.SHOT;
    // your shots burn in the trail you wear; theirs in the street default
    const tl = b.fromTeam === 0 ? this.trail : this.trail2;
    g.lineCap = 'round';
    let q = this.pt(tr[0].x, tr[0].y, tr[0].z);
    let lx = q[0];
    let ly = q[1];
    for (let i = 1; i < tr.length; i++) {
      q = this.pt(tr[i].x, tr[i].y, tr[i].z);
      const a = i / tr.length;
      if (q[2]) {
        g.beginPath();
        g.moveTo(lx, ly);
        g.lineTo(q[0], q[1]);
        if (shot && !tr[i].hot) {
          // a shot is a comet: a coloured glow round a white-hot core
          const smoke = tl.id === 'smoke';
          g.strokeStyle = tl.spin ? `hsla(${(v.t * 240 + i * 22) % 360},100%,60%,${a * 0.5})` : `rgba(${tl.glow},${a * (smoke ? 0.6 : 0.4)})`;
          g.lineWidth = Math.max(2, q[2] * (smoke ? 1.7 : 1.2) * a);
          g.stroke();
          g.strokeStyle = `rgba(${tl.core},${a * 0.85})`;
          g.lineWidth = Math.max(1, q[2] * 0.4 * a);
          g.stroke();
        } else {
          g.strokeStyle = tr[i].hot ? `rgba(255,${120 + a * 80},20,${a * 0.8})` : `rgba(255,255,255,${a * 0.5})`;
          g.lineWidth = Math.max(1, q[2] * (tr[i].hot ? 0.9 : 0.5) * a);
          g.stroke();
        }
      }
      lx = q[0];
      ly = q[1];
    }
  }

  /** Wind lines off anyone going flat out. */
  private streaks(v: RView) {
    const g = this.ctx;
    g.lineCap = 'round';
    for (const p of v.P) {
      if (p.st === PS.BOX || p.st === PS.DOWN) continue;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp < 21) continue;
      const k = Math.min(1, (sp - 21) / 10);
      const ux = p.vx / sp;
      const uy = p.vy / sp;
      for (let i = 0; i < 3; i++) {
        const side = (i - 1) * 1.1;
        const h = 2.2 + i * 1.3;
        const ph = (v.t * 3 + p.id * 0.37 + i * 0.31) % 1;
        const bx = p.x - ux * (1.5 + ph * 3) - uy * side;
        const by = p.y - uy * (1.5 + ph * 3) + ux * side;
        const a = this.pt(bx, by, h);
        if (!a[2]) continue;
        const ax = a[0];
        const ay = a[1];
        const w = a[2];
        const b = this.pt(bx - ux * 3.2, by - uy * 3.2, h);
        g.strokeStyle = `rgba(255,255,255,${0.32 * k * (1 - ph)})`;
        g.lineWidth = Math.max(1, w * 0.16);
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(b[0], b[1]);
        g.stroke();
      }
    }
  }

  /** A soft glow round a ball in flight, so a hard shot reads at a glance. */
  /** Soft bloom round the floodlight banks (the masts stand at the open-air venues). */
  private lampGlow() {
    const a = this.arena;
    if (a.backdrop === 'tunnel' || a.backdrop === 'stands') return;
    const g = this.ctx;
    const k = 0.42 + a.dark * 0.5;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const x of [-70, 0, 70])
      for (const sd of [-1, 1]) {
        const y = sd * (HW + 19);
        const l = Math.hypot(x * 0.4, y);
        const q = this.pt(x - (x * 0.4 * 1.6) / l, y - (y * 1.6) / l, 47.3);
        if (!q[2]) continue;
        const r = Math.max(14, q[2] * 7);
        if (q[0] < -r || q[0] > this.W + r || q[1] < -r || q[1] > this.H + r) continue;
        const gr = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
        gr.addColorStop(0, `rgba(255,246,222,${k})`);
        gr.addColorStop(0.3, `rgba(255,238,200,${k * 0.5})`);
        gr.addColorStop(0.6, `rgba(255,230,180,${k * 0.14})`);
        gr.addColorStop(1, 'rgba(255,230,180,0)');
        g.fillStyle = gr;
        g.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
      }
    g.restore();
  }

  private ballGlow(v: RView) {
    const b = v.ball;
    if (b.mode === BM.HELD) return;
    const fast = b.mode === BM.SHOT || b.hot;
    if (!fast && b.mode !== BM.PASS) return;
    const q = this.pt(b.x, b.y, Math.max(0.42, b.z));
    if (!q[2]) return;
    const g = this.ctx;
    const r = Math.max(10, q[2] * (fast ? 2.6 : 1.8));
    const gr = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
    gr.addColorStop(0, b.hot ? 'rgba(255,190,60,0.7)' : 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
  }

  /** Dotted line on the floor to whoever the pass would go to. */
  private passLane(v: RView, me: RP | null) {
    if (!me || v.replay || v.passTo < 0 || me.charge > 0) return;
    const m = v.P[v.passTo];
    if (!m) return;
    const g = this.ctx;
    const n = 14;
    const off = (v.t * 2) % 1;
    g.fillStyle = tooFarBack(v.s, m) ? 'rgba(255,90,72,0.8)' : 'rgba(60,240,255,0.75)';
    for (let i = 1; i < n; i++) {
      const f = (i + off) / n;
      if (f > 0.92) continue;
      const q = this.pt(me.x + (m.x - me.x) * f, me.y + (m.y - me.y) * f, 0.1);
      if (!q[2]) continue;
      g.beginPath();
      g.ellipse(q[0], q[1], Math.max(1.5, q[2] * 0.32), Math.max(1, q[2] * 0.16), 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** JUST YOU: his letter, under the map. */
  grade: GradeHud | null = null;
  private gradeChip(v: RView) {
    if (!this.grade || v.replay) return;
    const w = 42 * this.ui;
    this.grade.draw(this.ctx, this.lefty ? this.W - this.inn.r - w - 12 * this.ui : this.inn.l + 12 * this.ui, (this.gl ? 115 : 10) * this.ui, this.ui, v.t, v.dt, this.lefty, 1 - (v.calm || 0));
  }

  /** JUST YOU: a tag on the man who's yours (it says so when he changes, then it's only the arrow), and CUT! over the spot. */
  private markId = -1;
  private markT = 0;
  private yourMan(v: RView) {
    const g = this.ctx;
    const ui = this.ui;
    const id = v.mark ?? -1;
    if (id !== this.markId) {
      this.markId = id;
      this.markT = 1.9;
    }
    this.markT -= v.dt;
    const say = (x: number, y: number, t: string, col: string, k: number, s: number) => {
      g.save();
      g.globalAlpha *= k;
      g.font = `${Math.round(s * ui)}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      const w = g.measureText(t).width + 10 * ui;
      g.fillStyle = 'rgba(12,13,16,0.8)';
      g.fillRect(x - w / 2, y - (s + 4) * ui, w, (s + 4) * ui);
      g.fillStyle = col;
      g.fillText(t, x, y - 1.5 * ui);
      g.restore();
    };
    const calm = 1 - (v.calm || 0);
    const m = id >= 0 ? v.P[id] : null;
    if (m && calm > 0.1) {
      const hot = v.ball.owner === id;
      const col = hot ? '#ff5a48' : '#ff9a2e';
      const q = this.pt(m.x, m.y, 9.2);
      if (q[2]) {
        const w = 6 * ui;
        g.save();
        g.globalAlpha = calm;
        g.beginPath();
        g.moveTo(q[0] - w, q[1] - w * 1.2);
        g.lineTo(q[0] + w, q[1] - w * 1.2);
        g.lineTo(q[0], q[1]);
        g.closePath();
        g.strokeStyle = 'rgba(0,0,0,0.8)';
        g.lineWidth = 2.5;
        g.fillStyle = col;
        g.stroke();
        g.fill();
        g.restore();
        const k = Math.min(1, this.markT / 0.3);
        if (k > 0) say(q[0], q[1] - w * 1.4, 'YOUR MAN', col, k * calm, 10);
      }
    }
    const s = v.spot;
    if (s?.cut && s.a > 0.3) {
      const q = this.pt(s.x, s.y, 3.4 + Math.sin(v.t * 12) * 0.35);
      if (q[2]) say(q[0], q[1], 'CUT!', '#2bd65b', Math.min(1, s.a), 15);
    }
    if (!this.gl && s) {
      const q = this.pt(s.x, s.y, 0);
      g.strokeStyle = s.cut ? '#2bd65b' : '#ffe14a';
      g.globalAlpha = s.a * 0.8;
      g.lineWidth = 3 * ui;
      g.setLineDash([7 * ui, 6 * ui]);
      g.beginPath();
      g.ellipse(q[0], q[1], 22 * ui, 10 * ui, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
  }

  /** Somebody who's off the glass: the spot on its edge nearest to him with no thumb on it, and which way he is from there
   *  (radians, 0 to the right). Null when he's on it. */
  private offGlass(p: RP, m: number): [number, number, number] | null {
    const { W, H } = this;
    const q = this.pt(p.x, p.y, 3);
    const ahead = q[2] > 0;
    const px = ahead ? q[0] : W / 2;
    const py = ahead ? q[1] : H * 2;
    if (ahead && px > 0 && px < W && py > 0 && py < H) return null;
    const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const t = this.touch;
    // (along the bottom it keeps between the thumbs, up a side it keeps above them)
    const low = py >= H;
    const [a, b] = t && low ? (this.lefty ? [0.38, 0.75] : [0.25, 0.62]) : [0, 1];
    const x = cl(px, Math.max(this.inn.l + m, a * W), Math.min(W - this.inn.r - m, b * W));
    const y = cl(py, m + 60 * this.ui, t && !low ? H * 0.46 : H - this.foot - m);
    return [x, y, Math.atan2(py - y, px - x || 0.001)];
  }

  /** When your man is off screen, an arrow on the edge says where. */
  private edgeArrow(p: RP) {
    const e = this.offGlass(p, 16 * this.ui);
    if (!e) return;
    const g = this.ctx;
    g.save();
    g.translate(e[0], e[1]);
    g.rotate(e[2]);
    g.fillStyle = '#ffe14a';
    g.strokeStyle = '#0c0d10';
    g.lineWidth = 2.5;
    const u = 11 * this.ui;
    g.beginPath();
    g.moveTo(u, 0);
    g.lineTo(-u * 0.7, u * 0.75);
    g.lineTo(-u * 0.35, 0);
    g.lineTo(-u * 0.7, -u * 0.75);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  private looseAt = -1;
  /** One that's anybody's: a ring that closes on the ball the moment it's loose, over the top of everybody's backs, and stays
   *  round it till somebody's got it. */
  private anybodys(v: RView) {
    const b = v.ball;
    if (b.mode !== BM.LOOSE || v.s.phase !== PH.PLAY || v.replay || v.demo || v.show || (v.calm || 0) > 0.4) {
      this.looseAt = -1;
      return;
    }
    if (this.looseAt < 0) this.looseAt = v.t;
    const q = this.pt(b.x, b.y, b.z);
    if (this.gl && !q[2]) return;
    const g = this.ctx;
    const u = this.ui;
    const k = Math.min(1, (v.t - this.looseAt) / 0.2);
    const r = Math.max(8 * u, q[2] * 0.95) + (1 - k) * (1 - k) * 26 * u + (k < 1 ? 0 : Math.sin((v.t - this.looseAt) * 12) * 0.9 * u);
    g.beginPath();
    g.arc(q[0], q[1], r, 0, Math.PI * 2);
    g.lineWidth = 4.6 * u;
    g.strokeStyle = `rgba(12,13,16,${0.7 * k})`;
    g.stroke();
    g.lineWidth = 2.2 * u;
    g.strokeStyle = `rgba(255,255,255,${0.35 + 0.65 * k})`;
    g.stroke();
  }

  /** A ring that bursts out from the player you just switched to. */
  private switchFlash(v: RView, me: RP | null) {
    const id = me && me.st !== PS.BOX ? me.id : -1;
    if (id !== this.lastCtrl) {
      if (this.lastCtrl >= 0 && id >= 0) this.switchT = 0.45;
      this.lastCtrl = id;
    }
    if (this.switchT <= 0 || !me) return;
    this.switchT -= v.dt;
    const k = 1 - Math.max(0, this.switchT) / 0.45;
    const q = this.pt(me.x, me.y, 0.1);
    if (!q[2]) return;
    const g = this.ctx;
    const rx = q[2] * (2.5 + k * 5);
    g.strokeStyle = `rgba(255,225,74,${(1 - k) * 0.95})`;
    g.lineWidth = Math.max(2, q[2] * 0.7 * (1 - k));
    g.beginPath();
    g.ellipse(q[0], q[1], rx, rx * 0.5, 0, 0, Math.PI * 2);
    g.stroke();
  }

  /** Hanging over the crease with it: the spot on the net, how good it looks, and how much air is left. */
  private diveUI(v: RView, p: RP) {
    const g = this.ctx;
    const ui = this.ui;
    const auto = v.aim === undefined || Number.isNaN(v.aim);
    const n = auto ? Math.sign(p.vy || 1) * 0.6 : Math.max(-1, Math.min(1, v.aim!));
    const az = v.aimZ !== undefined && Number.isFinite(v.aimZ) ? Math.max(-1, Math.min(1, v.aimZ)) : 0.35;
    const q = this.pt((p.team ? -1 : 1) * GOAL_X, n * GOAL_HALF * AIM_REACH, aimHeight(az));
    const o = v.odds ?? 0.4;
    const col = o > 0.42 ? '#2bd65b' : o > 0.24 ? '#ffe14a' : '#ff4a3a';
    const left = Math.max(0, 1 - leapU(p) / LEAP_MAX);
    g.save();
    g.lineJoin = 'round';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (q[2]) {
      const r = Math.max(15 * ui, q[2] * 1.05);
      const [x, y] = q;
      // time left in the air runs down round the spot
      g.lineWidth = 9 * ui;
      g.strokeStyle = 'rgba(12,13,16,0.7)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 5 * ui;
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.stroke();
      g.strokeStyle = col;
      g.beginPath();
      g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      g.stroke();
      g.lineWidth = 3 * ui;
      g.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        g.moveTo(x + dx * r * 0.35, y + dy * r * 0.35);
        g.lineTo(x + dx * r * 0.72, y + dy * r * 0.72);
      }
      g.stroke();
      const word = `${Math.round(o * 100)}%`;
      g.font = `${Math.round(19 * ui)}px ${FONT}`;
      g.lineWidth = 5 * ui;
      g.strokeStyle = 'rgba(12,13,16,0.85)';
      g.strokeText(word, x, y - r - 13 * ui);
      g.fillStyle = col;
      g.fillText(word, x, y - r - 13 * ui);
    }
    // the way out: which side to slide it
    const y = this.H - 27 * ui - this.foot;
    const txt = o > 0.42 ? 'LET IT GO!' : 'AIM WHERE HE ISN’T';
    g.font = `${Math.round(17 * ui)}px ${FONT}`;
    const w = g.measureText(txt).width + 74 * ui;
    g.fillStyle = 'rgba(12,13,16,0.85)';
    g.beginPath();
    g.roundRect(this.W / 2 - w / 2, y - 16 * ui, w, 32 * ui, 16 * ui);
    g.fill();
    g.fillStyle = col;
    g.fillText(txt, this.W / 2, y + 1);
    const wob = Math.sin(v.t * 12) * 3 * ui;
    for (const sg of [-1, 1]) {
      const cx = this.W / 2 + sg * (w / 2 - 18 * ui + wob);
      g.beginPath();
      g.moveTo(cx + sg * 7 * ui, y);
      g.lineTo(cx - sg * 4 * ui, y - 7 * ui);
      g.lineTo(cx - sg * 4 * ui, y + 7 * ui);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  /** When the shooter last gave it away, so the flash runs off real time. */
  private tellAt = -9;
  private duN = -1;
  /** Somebody's in on your goalie: which way is it going? He'll give it away; push the stick that side. */
  private duelUI(v: RView) {
    const d = v.s.du!;
    const g = this.ctx;
    const ui = this.ui;
    const sh = v.P[d.p];
    if (!sh) return;
    const gx = (sh.team ? -1 : 1) * GOAL_X;
    const shown = d.y !== 0 && d.t >= d.at;
    if (this.duN !== d.p) {
      this.duN = d.p;
      this.tellAt = -9;
    }
    if (shown && (this.tellAt < 0 || this.tellAt > v.t || v.t - this.tellAt > 3)) this.tellAt = v.t;
    const lit = shown ? Math.max(0, 1 - (v.t - this.tellAt) / 0.9) : 0;
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    // the sides of the net: one lights up as he shows his hand
    for (const sg of [-1, 1]) {
      const a = this.pt(gx, sg * GOAL_HALF * 0.62, GOAL_H * 0.5);
      if (!a[2]) continue;
      const w = a[2] * GOAL_HALF * 0.62;
      const h = a[2] * GOAL_H * 0.44;
      const his = shown && d.y === sg;
      const mine = Math.sign(d.rd) === sg;
      if (his) {
        const p = 0.55 + 0.45 * Math.sin(v.t * 26);
        g.fillStyle = `rgba(255,58,44,${0.16 + lit * 0.42 * p})`;
        g.beginPath();
        g.roundRect(a[0] - w, a[1] - h, w * 2, h * 2, 10 * ui);
        g.fill();
        g.lineWidth = (3 + lit * 3) * ui;
        g.strokeStyle = `rgba(255,120,90,${0.35 + lit * 0.65})`;
        g.stroke();
      }
      // the way to push: big chevrons either side of the net
      const cx = a[0] + sg * (w + 34 * ui);
      const cy = Math.min(this.H - 62 * ui, a[1]);
      const k = mine ? 1.25 : 1 + (d.rd ? 0 : Math.sin(v.t * 9 + sg) * 0.06);
      g.globalAlpha = d.rd && !mine ? 0.35 : 1;
      g.beginPath();
      for (const o of [0, 11]) {
        const bx = cx + sg * o * ui * k;
        g.moveTo(bx - sg * 7 * ui * k, cy - 17 * ui * k);
        g.lineTo(bx + sg * 8 * ui * k, cy);
        g.lineTo(bx - sg * 7 * ui * k, cy + 17 * ui * k);
      }
      g.lineCap = 'round';
      g.lineWidth = 12 * ui * k;
      g.strokeStyle = 'rgba(12,13,16,0.8)';
      g.stroke();
      g.lineWidth = 6 * ui * k;
      g.strokeStyle = mine ? '#3cf0ff' : his && lit > 0 ? '#ff6a4a' : '#ffffff';
      g.stroke();
      g.globalAlpha = 1;
    }
    // his eyes: a line from the stick to the spot, there and gone
    if (lit > 0.35) {
      const a = this.pt(sh.x, sh.y, 5 + leapZ(sh));
      const b = this.pt(gx, d.y * GOAL_HALF * 0.75, GOAL_H * 0.5);
      if (a[2] && b[2]) {
        g.globalAlpha = (lit - 0.35) / 0.65;
        g.setLineDash([9 * ui, 9 * ui]);
        g.lineDashOffset = -v.t * 160;
        g.lineWidth = 4 * ui;
        g.strokeStyle = '#ff6a4a';
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      }
    }
    const y = this.H * 0.17;
    const txt = d.rd ? 'YOU’RE COMMITTED!' : shown ? 'THERE! GO!' : d.y ? 'READ HIM' : 'GUESS A SIDE';
    g.font = `italic ${Math.round(30 * ui)}px ${FONT}`;
    g.lineWidth = 7 * ui;
    g.strokeStyle = 'rgba(12,13,16,0.85)';
    g.strokeText(txt, this.W / 2, y);
    g.fillStyle = d.rd ? '#3cf0ff' : shown ? '#ff6a4a' : '#ffe14a';
    g.fillText(txt, this.W / 2, y);
    g.font = `${Math.round(12 * ui)}px ${FONT}`;
    g.fillStyle = '#fff';
    g.lineWidth = 4 * ui;
    const sub = d.rd ? '' : shown ? 'PUSH THE STICK THAT WAY' : 'WAIT FOR HIS TELL, THEN PUSH THE STICK';
    g.strokeText(sub, this.W / 2, y + 25 * ui);
    g.fillText(sub, this.W / 2, y + 25 * ui);
    const bw = 170 * ui;
    g.fillStyle = 'rgba(12,13,16,0.7)';
    g.fillRect(this.W / 2 - bw / 2, y + 38 * ui, bw, 6 * ui);
    g.fillStyle = '#ffe14a';
    g.fillRect(this.W / 2 - bw / 2, y + 38 * ui, bw * Math.max(0, 1 - d.t / d.len), 6 * ui);
    g.restore();
  }

  private draw3(v: RView) {
    const g = this.ctx;
    const s = v.s;
    this.ox = 0;
    this.oy = 0;
    const me = v.me >= 0 && !v.replay ? v.P[mine(v)] : null;
    const charging = !!me && me.charge > 0 && v.ball.owner === me.id && v.ball.mode === BM.HELD;
    const look = charging ? this.shotLook(v, me!) : null;
    this.gl!.trail = this.trail;
    this.gl!.trail2 = this.trail2;
    this.gl!.push = v.replay ? 0 : look ? Math.min(1, me!.charge) : v.brk ? 0.55 : 0;
    this.gl!.draw(v, v.dt, {
      ctrl: me && me.st !== PS.BOX ? me.id : -1,
      passTo: v.replay ? -1 : v.passTo,
      mode: v.mode || 0,
      aim: look ? { x0: me!.x, y0: me!.y, x1: look.gx, y1: look.ty, col: look.col } : undefined,
      spot: v.spot,
      mark: v.mark,
      snap: v.snap,
      snapOn: v.snapOn,
      foe: v.foe,
    });
    g.clearRect(0, 0, this.W, this.H);
    // the air is drawn in the scene itself where the device can; otherwise it's painted on top here
    const flat = !this.gl!.gl.motes;
    this.fx.flat = flat;
    if (flat) {
      this.lampGlow();
      this.streaks(v);
    }
    if (this.barrage) {
      // (nobody out there's yours to run about)
      if (flat) this.particles();
      this.barrage.draw(g, this.W, this.H, this.ui, v.t, this.part, this.inn);
      this.banners(v);
      return;
    }
    this.passLane(v, me);
    if (flat) {
      this.trail3(v);
      this.ballGlow(v);
      this.particles();
    }
    this.overhead(v);
    this.yourMan(v);
    if (me && s.phase === PH.PLAY && !(v.calm! > 0.4)) this.edgeArrow(me);
    this.switchFlash(v, me);
    this.anybodys(v);
    this.popups(v);
    if (flat) this.weather(v);
    this.post(v);
    if (this.lesson) this.lessonCard(v, this.lesson);
    else if (this.rapid) this.rapid.draw(g, this.W, this.H, this.ui, v.t, s.phase !== PH.PLAY || v.ball.mode === BM.SHOT);
    else if (!v.demo && !v.replay && !v.show) {
      this.hud(v);
      this.perkRow(v);
      this.dareChip(v);
      this.yapCard(v);
      this.jobChip(v);
      this.lootChip(v);
      // (two men and a goal: nobody needs a map for that)
      if (!s.so) this.radar(v);
      this.gradeChip(v);
    }
    if (look) this.shotUI(v, me!, look);
    if (this.lesson?.bare) {
      // (the page round it says all this)
    } else if (me && me.st === PS.LEAP && v.ball.owner === me.id && v.s.phase === PH.PLAY) this.diveUI(v, me);
    else if (v.mode === 6 && v.s.du) this.duelUI(v);
    this.breakCard(v);
    this.banners(v);
  }

  /** Between quarters: the score and how the teams stack up, on a card that slides in. With a man to look at it goes down the
   *  side of him, and his name goes under him. */
  private breakCard(v: RView) {
    const s = v.s;
    if (s.phase !== PH.QEND || v.replay || v.demo || v.called) return;
    // (settled: there's a party to get to)
    if (s.q >= 4 && s.score[0] !== s.score[1]) return;
    const g = this.ctx;
    const u = this.ui;
    const M = v.man;
    if (M && !M.on) return;
    const life = 3 - s.pt - (M ? 0.5 : 0);
    const inA = Math.min(1, life / 0.32);
    if (inA <= 0) return;
    const e = 1 - Math.pow(1 - inA, 3);
    const w = Math.min(this.W * 0.46, 340 * u);
    const hgt = 172 * u;
    const x = M ? this.inn.l + this.W * 0.045 - (1 - e) * (w + 90 * u) : this.W / 2 - w / 2;
    const y = this.H * 0.55 - hgt / 2 + (M ? 0 : (1 - e) * 24 * u);
    const SK = -0.1;
    const slab = (sx: number, sy: number, sw: number, sh: number, c: string) => {
      const o = (yy: number) => (yy - y - hgt / 2) * SK;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(sx + o(sy), sy);
      g.lineTo(sx + sw + o(sy), sy);
      g.lineTo(sx + sw + o(sy + sh), sy + sh);
      g.lineTo(sx + o(sy + sh), sy + sh);
      g.fill();
    };
    const lean = (yy: number) => (yy - y - hgt / 2) * SK;
    if (M) this.manCard(M, life);
    g.save();
    g.globalAlpha = M ? 1 : inA;
    g.textBaseline = 'middle';
    const qn = s.q;
    const head = qn === 2 ? 'HALFTIME' : qn >= 4 ? 'END OF REGULATION' : `END OF Q${qn}`;
    g.font = `italic ${Math.round(17 * u)}px ${FONT}`;
    slab(x, y, g.measureText(head).width + 26 * u, 25 * u, '#ffe14a');
    g.textAlign = 'left';
    g.fillStyle = '#111';
    g.fillText(head, x + 12 * u + lean(y + 12 * u), y + 13.5 * u);
    // the score, on each crew's own colours
    const sy = y + 29 * u;
    const sh = 47 * u;
    const half = (w - 4 * u) / 2;
    for (let t = 0; t < 2; t++) {
      const kit = this.kits[t];
      const sx = x + t * (half + 4 * u);
      slab(sx, sy, half, sh, kit.c1);
      const ink = lum(kit.c1) > 0.62 ? '#111' : '#fff';
      const my = sy + sh / 2 + 1.5 * u;
      const o = lean(my);
      g.fillStyle = ink;
      g.globalAlpha = (M ? 1 : inA) * 0.8;
      g.font = `${Math.round(18 * u)}px ${FONT}`;
      g.textAlign = t ? 'right' : 'left';
      g.fillText(this.teams[t].abbr, (t ? sx + half - 13 * u : sx + 13 * u) + o, my);
      g.globalAlpha = M ? 1 : inA;
      g.font = `${Math.round(38 * u)}px ${FONT}`;
      g.textAlign = t ? 'left' : 'right';
      g.fillText(String(s.score[t]), (t ? sx + 14 * u : sx + half - 14 * u) + o, my);
    }
    // and who's had the better of what
    const by = sy + sh + 4 * u;
    slab(x, by, w, y + hgt - by, 'rgba(12,13,17,0.88)');
    const rows: [string, number, number][] = [
      ['SHOTS', s.ts[0].shots, s.ts[1].shots],
      ['HITS', s.ts[0].hits, s.ts[1].hits],
      ['LOOSE BALLS', s.ts[0].lb, s.ts[1].lb],
    ];
    rows.forEach(([l, p, q], i) => {
      const yy = by + 15 * u + i * 29 * u;
      const k = Math.min(1, Math.max(0, (life - 0.25 - i * 0.12) / 0.4));
      const tot = p + q;
      const f = tot > 0 ? p / tot : 0.5;
      const bw = w - 88 * u;
      const bx = x + 44 * u + lean(yy + 9 * u);
      g.textAlign = 'center';
      g.font = `${Math.round(11 * u)}px ${FONT}`;
      g.fillStyle = 'rgba(255,255,255,0.65)';
      g.fillText(l, x + w / 2 + lean(yy), yy);
      // the split eases from even to the real share
      const fk = 0.5 + (f - 0.5) * (1 - (1 - k) ** 3);
      g.fillStyle = this.kits[0].c1;
      g.fillRect(bx, yy + 8 * u, Math.max(0, bw * fk - 1 * u), 5 * u);
      g.fillStyle = this.kits[1].c1;
      g.fillRect(bx + bw * fk + 1 * u, yy + 8 * u, Math.max(0, bw * (1 - fk) - 1 * u), 5 * u);
      g.fillStyle = '#ffffff';
      g.font = `${Math.round(17 * u)}px ${FONT}`;
      g.globalAlpha = (M ? 1 : inA) * (p >= q ? 1 : 0.5);
      g.fillText(String(p), x + 23 * u + lean(yy + 6 * u), yy + 6 * u);
      g.globalAlpha = (M ? 1 : inA) * (q >= p ? 1 : 0.5);
      g.fillText(String(q), x + w - 23 * u + lean(yy + 6 * u), yy + 6 * u);
      g.globalAlpha = M ? 1 : inA;
    });
    g.restore();
  }

  /** Whose quarter it was, under him: his number and name, and what he did. */
  private manCard(M: NonNullable<RView['man']>, life: number) {
    const g = this.ctx;
    const u = this.ui;
    const t = M.p < 6 ? 0 : 1;
    const def = this.teams[t].roster[M.p % 6];
    const kit = this.kits[t];
    const k = Math.min(1, Math.max(0, (life - 0.12) / 0.34));
    if (k <= 0) return;
    const e = 1 - (1 - k) ** 3;
    const cx = this.W * M.at + (1 - e) * this.W * 0.3;
    const base = this.H - this.inn.b - 14 * u;
    const dark = g.createLinearGradient(0, base - 120 * u, 0, this.H);
    dark.addColorStop(0, 'rgba(6,7,10,0)');
    dark.addColorStop(1, `rgba(6,7,10,${0.72 * k})`);
    g.fillStyle = dark;
    g.fillRect(0, base - 120 * u, this.W, this.H);
    g.save();
    g.globalAlpha = k;
    g.translate(cx, base);
    g.transform(1, 0, -0.1, 1, 0, 0);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // what he did
    g.font = `${Math.round(16 * u)}px ${FONT}`;
    g.fillStyle = '#ffe14a';
    g.fillText(M.say, 0, -9 * u);
    // who he is
    g.font = `italic ${Math.round(33 * u)}px ${FONT}`;
    const name = shortName(def.name).toUpperCase();
    const no = `#${def.num}`;
    const wn = g.measureText(name).width;
    g.font = `italic ${Math.round(20 * u)}px ${FONT}`;
    const wo = g.measureText(no).width;
    const x0 = -(wn + wo + 8 * u) / 2;
    g.textAlign = 'left';
    g.fillStyle = lum(kit.c1) < 0.6 ? shade(kit.c1, 0.6) : kit.c1;
    g.fillText(no, x0, -34 * u);
    g.fillStyle = '#fff';
    g.font = `italic ${Math.round(33 * u)}px ${FONT}`;
    g.fillText(name, x0 + wo + 8 * u, -36 * u);
    // and what that makes him
    const tag = t ? 'WATCH THIS ONE' : 'MAN OF THE QUARTER';
    g.font = `${Math.round(11 * u)}px ${FONT}`;
    const wt = g.measureText(tag).width + 18 * u;
    g.fillStyle = t ? '#ff4a3a' : kit.c1;
    g.fillRect(-wt / 2, -72 * u, wt, 16 * u);
    g.textAlign = 'center';
    g.fillStyle = !t && lum(kit.c1) > 0.62 ? '#111' : '#fff';
    g.fillText(tag, 0, -63.5 * u);
    g.restore();
    if (M.skip && life > 0.6) {
      g.font = `${Math.round(11 * u)}px ${FONT}`;
      g.textAlign = 'right';
      g.fillStyle = `rgba(255,255,255,${0.6 * Math.min(1, (life - 0.6) * 3)})`;
      g.fillText(this.touch ? 'TAP TO SKIP' : 'ANY KEY TO SKIP', this.W - this.inn.r - 16 * u, this.H - this.inn.b - 12 * u);
    }
  }

  /** From one shot to another: two bands in somebody's colours across the glass, and it's changed behind them. `k` runs 0 to 1
   *  and there's nothing to be seen but them at .4. */
  wipe(w: Wipe) {
    const g = this.ctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { W, H } = this;
    const sl = H * 0.32;
    const full = W + sl;
    const ease = (x: number) => x * x * (3 - 2 * x);
    // the front edge and the back edge
    const a = full * ease(Math.min(1, w.k / 0.36));
    const b = full * ease(Math.max(0, (w.k - 0.44) / 0.56));
    if (a <= b) return;
    const band = (x0: number, x1: number, c: string) => {
      if (x1 <= x0) return;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x0, 0);
      g.lineTo(x1, 0);
      g.lineTo(x1 - sl, H);
      g.lineTo(x0 - sl, H);
      g.fill();
    };
    g.save();
    const t = W * 0.07;
    band(b, a, w.c[1]);
    band(b + (b > 0 ? t : 0), a - (a < full ? t : 0), w.c[0]);
    // the crew's letters, going the same way and not quite as quick
    g.beginPath();
    g.moveTo(b, 0);
    g.lineTo(a, 0);
    g.lineTo(a - sl, H);
    g.lineTo(b - sl, H);
    g.clip();
    // (a darker stripe or two in it, so it isn't only a sheet of paint)
    const dark = lum(w.c[0]) > 0.62 ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.16)';
    for (let i = -1; i < 4; i++) {
      const x = W * (i * 0.34 + w.k * 0.3);
      band(x, x + W * (i % 2 ? 0.1 : 0.17), dark);
    }
    g.fillStyle = Math.abs(lum(w.c[1]) - lum(w.c[0])) > 0.25 ? w.c[1] : lum(w.c[0]) > 0.62 ? '#111' : '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic ${Math.round(H * 0.34)}px ${FONT}`;
    const tw = g.measureText(w.mark).width;
    if (tw > W * 0.8) g.font = `italic ${Math.round((H * 0.34 * W * 0.8) / tw)}px ${FONT}`;
    g.fillText(w.mark, W * (0.36 + 0.36 * w.k), H * 0.53);
    g.restore();
  }

  /** How far the banner's slid down out of the way (0..1), and when it was last looked at. */
  private bDrop = 0;
  private bT = 0;
  /** How far down the picture the banner comes, while there's one up. */
  private bLow = 0;

  private banners(v: RView) {
    const b = this.fx.banners[0];
    const g = this.ctx;
    const ui = this.ui;
    const W = this.W;
    const H = this.H;
    this.bLow = 0;
    if (b) {
      const k = 1 - b.life / b.max;
      const age = k * b.max;
      const inn = Math.min(1, age / 0.22);
      const out = b.life < 0.25 ? b.life / 0.25 : 1;
      const e = 1 - Math.pow(1 - inn, 3);
      // it slams in across the top, then once the camera's down with the scorers it gets out of their faces
      const want = this.gl && b.big && !b.low && (v.mode === 3 || (v.mode === 6 && v.s.phase === PH.FINAL)) && age > 0.7 ? 1 : 0;
      if (age < 0.12) this.bDrop = 0;
      // (a clean cut down to them: it's out of the way already)
      else if (this.gl?.hard && v.mode === 3 && b.big && !b.low) this.bDrop = 1;
      else this.bDrop += (want - this.bDrop) * (1 - Math.exp(-Math.max(0, Math.min(0.1, v.t - this.bT)) * 9));
      this.bT = v.t;
      const dr = this.bDrop;
      const small = 1 - dr * 0.26;
      const bh = (b.big ? 54 : 34) * ui * small;
      const y0 = this.gl ? H * (b.big ? 0.255 : 0.24) : H * (b.big ? 0.28 : 0.25);
      const y = b.low ? H * 0.83 : y0 + (H - 58 * ui - this.foot - y0) * dr;
      if (!b.low && b.life > 0.12) this.bLow = y + bh / 2 + (b.sub ? 24 * ui : 4 * ui);
      const tc = lum2(b.color) > 0.62 ? '#111' : '#fff';
      g.font = `italic ${Math.round((b.big ? 42 : 22) * ui)}px ${FONT}`;
      const tw = g.measureText(b.text).width * small;
      const pw = Math.min(W - 40 * ui, tw + (b.big ? 110 : 64) * ui * small);
      const x0 = W / 2 - pw / 2;
      g.save();
      g.globalAlpha = out;
      // plate slides in on a slant, overshooting a touch
      const over = inn < 1 ? Math.sin(inn * Math.PI) * 14 * ui : 0;
      g.translate((1 - e) * -W * 0.8 + over, 0);
      g.transform(1, 0, -0.24, 1, y * 0.24, 0);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x0 + 5 * ui, y - bh / 2 + 6 * ui, pw, bh);
      g.fillStyle = '#0c0d10';
      g.fillRect(x0 - 3 * ui, y - bh / 2 - 3 * ui, pw + 6 * ui, bh + 6 * ui);
      g.fillStyle = b.color;
      g.fillRect(x0, y - bh / 2, pw, bh);
      g.fillStyle = b.color2;
      g.fillRect(x0, y - bh / 2, 9 * ui, bh);
      g.fillRect(x0 + pw - 9 * ui, y - bh / 2, 9 * ui, bh);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(x0, y - bh / 2, pw, bh * 0.42);
      // a shine sweeps across once it lands
      const sw = (age - 0.2) / 0.45;
      if (sw > 0 && sw < 1) {
        g.save();
        g.beginPath();
        g.rect(x0, y - bh / 2, pw, bh);
        g.clip();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x0 - 40 * ui + sw * (pw + 80 * ui), y - bh / 2, 22 * ui, bh);
        g.restore();
      }
      g.restore();
      g.save();
      g.globalAlpha = out;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // the word punches in
      const pop = age < 0.18 ? 1.7 - (age / 0.18) * 0.7 : age < 0.3 ? 1 + Math.sin(((age - 0.18) / 0.12) * Math.PI) * 0.06 : 1;
      g.translate(W / 2 + (1 - e) * W * 0.3, y + 1);
      g.scale(pop * small, pop * small);
      g.lineWidth = 6;
      // (dark letters on a pale plate go to mud with a dark edge on them)
      g.strokeStyle = tc === '#fff' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)';
      g.strokeText(b.text, 0, 0);
      g.fillStyle = tc;
      g.fillText(b.text, 0, 0);
      g.restore();
      if (b.sub && age > 0.15) {
        const sa = Math.min(1, (age - 0.15) / 0.15) * out;
        g.save();
        g.globalAlpha = sa;
        g.font = `${Math.round((b.big ? 13 : 11) * ui)}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const sw2 = g.measureText(b.sub).width + 20 * ui;
        const sy = y + bh / 2 + (b.big ? 13 : 11) * ui + (1 - sa) * 6 * ui;
        g.fillStyle = 'rgba(12,13,16,0.92)';
        g.fillRect(W / 2 - sw2 / 2, sy - 10 * ui, sw2, 20 * ui);
        g.fillStyle = '#fff';
        g.fillText(b.sub, W / 2, sy + 1);
        g.restore();
      }
    }
    // faceoff prompt
    const s = v.s;
    if (s.phase === PH.FACEOFF && v.me >= 0 && !v.replay) {
      const live = s.fo.wait <= 0;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `italic ${Math.round((live ? 46 : 28) * ui)}px ${FONT}`;
      g.lineWidth = 7;
      g.strokeStyle = '#0c0d10';
      const early = s.fo.early[v.me];
      const say = !live && !early ? this.foSay : null;
      const card = this.foCard && s.tick < 600 && !live && !early && s.fo.wait >= 1.2 ? this.foCard : null;
      if (card && this.rules) {
        this.ruleCard(v, s.fo.wait - 1.2);
        return;
      }
      const txt = live ? 'DRAW!' : early ? 'TOO EARLY!' : s.fo.wait < 1.2 ? 'SET…' : say ? say[0] : card ? card[0] : 'FACE-OFF';
      // (under whatever else is being said, and not to say what they can see for themselves)
      if (this.bLow && !live && !early) return;
      const yy = Math.max(this.gl ? H * 0.25 : H * 0.34, this.bLow ? this.bLow + 27 * ui : 0);
      g.strokeText(txt, W / 2, yy);
      g.fillStyle = live ? '#2bd65b' : early ? '#ff4a3a' : say && s.fo.wait >= 1.2 ? say[2] : '#fff';
      g.fillText(txt, W / 2, yy);
      if (say || card) {
        const line = (say || card)![1];
        g.font = `${Math.round(12 * ui)}px ${FONT}`;
        g.strokeText(line, W / 2, yy + 28 * ui);
        g.fillStyle = '#ffe14a';
        g.fillText(line, W / 2, yy + 28 * ui);
      } else if (!live && this.tips) {
        // (one thing at a time: when to hit it, and from the second one on, where the stick sends it)
        const first = s.tick < 600;
        const line = first ? (this.touch ? 'HIT DRAW ON THE WHISTLE' : 'ANY BUTTON ON THE WHISTLE') : 'STICK BACK: DRAW IT BACK  ·  FORWARD: CLAMP AND GO';
        g.font = `${Math.round((first ? 19 : 14) * ui)}px ${FONT}`;
        g.strokeText(line, W / 2, yy + 32 * ui);
        g.fillStyle = '#ffe14a';
        g.fillText(line, W / 2, yy + 32 * ui);
      }
    }
    const meC = v.me >= 0 ? v.P[s.ctrl[v.me]] : null;
    if (v.hint && s.phase === PH.PLAY && !(this.gl && meC && meC.charge > 0)) {
      g.font = `${Math.round(13 * ui)}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const tw = g.measureText(v.hint).width + 24 * ui;
      const hy = this.gl ? H - 20 * ui - this.foot : 74 * ui;
      g.fillStyle = 'rgba(12,13,16,0.82)';
      g.fillRect(W / 2 - tw / 2, hy - 13 * ui, tw, 26 * ui);
      g.fillStyle = '#ffe14a';
      g.fillRect(W / 2 - tw / 2, hy - 13 * ui, 4 * ui, 26 * ui);
      g.fillStyle = '#fff';
      g.fillText(v.hint, W / 2 + 2 * ui, hy + 1);
    }
  }

  // ------------------------------------------------------------ frame

  draw(v: RView) {
    const g = this.ctx;
    const fx = this.fx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // outlined italic text with mitred corners throws long spikes off every sharp letter: keep them round
    g.lineJoin = 'round';
    const sh = fx.shake * fx.shake * 9 * CALM.shake;
    this.ox = (Math.random() - 0.5) * sh;
    this.oy = (Math.random() - 0.5) * sh;
    if (this.gl) {
      this.draw3(v);
      return;
    }
    if (this.barrage) {
      flatNet(g, this.W, this.H, this.barrage.front, this.barrage.R, this.kits);
      this.barrage.draw(g, this.W, this.H, this.ui, v.t, this.part, this.inn);
      this.banners(v);
      return;
    }
    this.backdrop(v);
    this.crowd(v);
    // players serving time sit behind the glass
    for (const p of v.P) if (p.st === PS.BOX) this.drawPlayer({ ...p, st: PS.FREE, vx: 0, vy: 0 }, v);
    this.floor();
    this.wall(FAR, false, v);
    this.shadows(v);
    this.marker(v);
    // afterimages
    for (const gh of fx.ghosts) {
      const p = v.P[gh.id];
      if (p) this.drawPlayer({ ...p, x: gh.x, y: gh.y, face: gh.face, run: gh.run, st: PS.FREE, charge: 0 }, v, gh.life * 1.6);
    }
    // depth-sorted things
    const items: { y: number; f: () => void }[] = [];
    for (const p of v.P) if (p.st !== PS.BOX) items.push({ y: p.y + (p.st === PS.DOWN ? -1 : 0), f: () => this.drawPlayer(p, v) });
    for (const sd of [-1, 1]) {
      items.push({ y: -GOAL_HALF, f: () => this.goalHalf(sd, false) });
      items.push({ y: GOAL_HALF, f: () => this.goalHalf(sd, true) });
    }
    items.push({ y: v.ball.y + 0.01, f: () => this.ball(v) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.f();
    this.wall(NEAR, true, v);
    this.particles();
    if (this.lights) {
      this.warp(this.lights, -HL - LIGHT_MARGIN, -HW - LIGHT_MARGIN, HL + LIGHT_MARGIN, HW + LIGHT_MARGIN);
    }
    this.overhead(v);
    this.anybodys(v);
    this.popups(v);
    this.weather(v);
    this.post(v);
    if (this.lesson) this.lessonCard(v, this.lesson);
    else if (this.rapid) this.rapid.draw(g, this.W, this.H, this.ui, v.t, v.s.phase !== PH.PLAY || v.ball.mode === BM.SHOT);
    else if (!v.demo) {
      this.hud(v);
      this.perkRow(v);
      this.dareChip(v);
      this.yapCard(v);
      this.jobChip(v);
      if (!v.replay) this.radar(v);
      this.gradeChip(v);
    }
    this.banners(v);
  }
}

function p0(v: number) {
  return v >= 0 ? 1 : -1;
}
/** Whoever's under the viewer's thumb (-1: he's only watching). */
const mine = (v: RView) => (v.me < 0 ? -1 : (v.ctl ?? v.s.ctrl[v.me]));

function lum2(c: string) {
  return c.startsWith('#') && c.length === 7 ? lum(c) : 0.3;
}

/** Draw one player standing still onto a small canvas (menus, cards). */
interface Studio {
  gl: GL3;
  sc: Scene3 | null;
  key: string;
}
let studio: Studio | null = null;
let noStudio = false;
/** Draws the Blender-built player, in kit, into a 2D canvas. False when 3D or the models aren't there. */
function portrait3(cv: HTMLCanvasElement, team: TeamDef, idx: number, w: number, h: number, dpr: number, bg: boolean, face = 0.42, kit?: Kit, shadow = true, shot: Shot = w < 60 ? 'bust' : 'body', act?: Act): boolean {
  if (noStudio || !peekModels() || !peekCrew()) return false;
  try {
    if (!studio) {
      const st: Studio = { gl: new GL3(document.createElement('canvas'), true), sc: null, key: '' };
      studio = st;
      st.gl.onRestore = () => (st.sc = null);
    }
  } catch {
    noStudio = true;
    return false;
  }
  const st = studio;
  if (st.gl.lost) return false;
  // (jersey, lid and looks are read as he's drawn, so a rail of them can share one scene: only what's printed on the shirts matters)
  const key = JSON.stringify([team.id, team.name, team.abbr, team.c1, team.c2, team.c3, team.roster.map((p) => [p.name, p.num]), kit]);
  if (!st.sc || st.key !== key) {
    st.sc?.dispose();
    st.sc = new Scene3(st.gl, ARENAS[0], [team, team], kit ? [kit, kit] : makeKits([team, team]), new Fx(), true);
    st.key = key;
  }
  st.sc.teams = [team, team];
  const W = Math.round(w * dpr);
  const H = Math.round(h * dpr);
  st.gl.resize(W, H, 1);
  const gk = idx === 5;
  const p: RP = { id: idx, team: 0, gk, x: 0, y: 0, vx: 0, vy: 0, face, st: 0, stT: 0, run: 0, charge: 0, stam: 1 };
  const v: any = { s: { gritT: [0, 0], poss: -1, phase: PH.PLAY, score: [0, 0] }, ball: { owner: -1, mode: BM.HELD, x: 0, y: 0, z: 0 }, t: 0.2, P: [p] };
  if (act) {
    Object.assign(p, act.p);
    v.t = 5;
    if (act.ball) v.ball.owner = idx;
    if (act.draw) v.s.phase = PH.FACEOFF;
    if (act.grit) v.s.gritT[0] = 5;
    // (going down is only ever told in a replay)
    v.replay = !!p.fl;
  }
  st.sc.studio(p, v, W, H, shot, act);
  const ctx = cv.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // a soft team-coloured spotlight behind, and a contact shadow at the feet
  if (bg) {
    const gr = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.62);
    gr.addColorStop(0, shade(team.c1, -0.35).replace('rgb', 'rgba').replace(')', ',0.55)'));
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  }
  if (shadow && shot === 'body' && !act) {
    const sg = ctx.createRadialGradient(W * 0.5, H * 0.93, 0, W * 0.5, H * 0.93, W * 0.3);
    sg.addColorStop(0, 'rgba(0,0,0,0.55)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.save();
    ctx.translate(0, H * 0.93);
    ctx.scale(1, 0.22);
    ctx.translate(0, -H * 0.93);
    ctx.fillRect(0, 0, W, H * 2);
    ctx.restore();
  }
  ctx.drawImage(st.gl.canvas, 0, 0);
  return true;
}

const sprites = new Map<string, { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; cx: number } | null>();
/** A player rendered once, square to the camera, trimmed to their outline: for HUD panels. Null without 3D. */
export function playerSprite(team: TeamDef, idx: number, kit: Kit, face: number) {
  const key = team.name + idx + JSON.stringify(kit) + JSON.stringify(team.roster[idx].look) + face;
  if (sprites.has(key)) return sprites.get(key)!;
  if (!noStudio && (!peekModels() || !peekCrew())) return null; // still downloading: ask again later
  const c = document.createElement('canvas');
  c.width = 150;
  c.height = 200;
  let out: { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; cx: number } | null = null;
  if (portrait3(c, team, idx, 150, 200, 1, false, face, kit, false)) {
    const d = c.getContext('2d')!.getImageData(0, 0, 150, 200).data;
    let x0 = 150, y0 = 200, x1 = 0, y1 = 0, sx = 0, n = 0;
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 150; x++)
        if (d[(y * 150 + x) * 4 + 3] > 24) {
          sx += x;
          n++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 > x0) out = { c, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (sx / n - x0) / (x1 - x0 + 1) };
  }
  sprites.set(key, out);
  return out;
}

export function portrait(cv: HTMLCanvasElement, team: TeamDef, idx: number, withBall = true, bg = true, face = 0.42, shot?: Shot, size?: [number, number], act?: Act) {
  const dpr = dense();
  // (`size`: for a picture that's going on the glass, not on the page)
  const w = size?.[0] || cv.clientWidth || 44;
  const h = size?.[1] || cv.clientHeight || 52;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  if (portrait3(cv, team, idx, w, h, dpr, bg, face, undefined, true, shot, act)) return;
  // models still on the way: show the sprite now and swap the real thing in when they land
  if (!noStudio && (!peekModels() || !peekCrew()))
    Promise.all([getModels(), getCrew()]).then(([m, c]) => m && c && (cv.isConnected || size) && portrait(cv, team, idx, withBall, bg, face, shot, size, act)).catch(() => {});
  const r: any = Object.create(Renderer.prototype);
  r.ctx = cv.getContext('2d');
  r.W = w;
  r.H = h;
  r.dpr = dpr;
  r.cam = { x: 0, y: 0, z: h / 9.4 };
  r.ox = -w * 0.06;
  r.oy = h * 0.44;
  r.teams = [team, team];
  r.kits = makeKits([team, team]);
  r.fx = new Fx();
  r.ui = 1;
  r.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  r.ctx.clearRect(0, 0, w, h);
  const p: RP = { id: idx, team: 0, gk: idx === 5, x: 0, y: 0, vx: 0, vy: 0, face: 0.5, st: 0, stT: 0, run: 0, charge: 0, stam: 1 };
  const v: any = { s: { gritT: [0, 0], poss: -1 }, ball: { owner: withBall && idx !== 5 ? idx : -1, mode: 0 }, t: 0.2, P: [p] };
  r.drawPlayer(p, v);
}
