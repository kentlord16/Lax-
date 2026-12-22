// The 3D floor view: arena, players and the follow camera, built from boxes, tubes and balls.
import { HEADS, Head } from '../data/gear';
import { BM, CORNER, CREASE_R, GOAL_DEPTH, GOAL_H, GOAL_HALF, GOAL_X, HL, HW, PH, PS, TeamDef } from '../sim/types';
import { TRAITS, traitLive } from '../sim/traits';
import { Arena, buildFloor } from './arenas';
import { Fx } from './fx';
import { Batch, CLOTH, FL, GL3, GLOSS as SHINY, GLOW, Geo, LIT, M4, METAL, RGBA, SKIN, SKY, UNLIT, V3, add, cross, dot, len, lookAt, mix, mmul, mul, norm, perspective, rgba, sc, sub } from './gl3';
import { SceneLight, lightFor, lightMap, studioLight } from './light';
import type { Kit, RP, RView } from './render';
import { getModels, peekModels, PlayerModels, SkinMesh } from './models';

const SKINS = ['#f1cdb4', '#dcb193', '#c1926d', '#976a4d', '#6f4b37', '#4c3327'];
const HAIRS = ['#1a1512', '#2a211b', '#3b2a1e', '#5a3a22', '#8a6a3a', '#c9a35a'];
/** A player's hair colour: fixed per player, darker on darker skin. */
/** Forearm guards: most wear them, dark unless the gloves are white; every third number goes bare-armed. */
function armGuard(def: { num: number; look: { gloves: number } }): string | undefined {
  if (def.num % 3 === 0) return undefined;
  return def.look.gloves === 1 ? '#e8e7e2' : '#22242a';
}

function hairCol(num: number, skin: number): RGBA {
  const n = skin >= 3 ? 3 : 6;
  return rgba(HAIRS[(num * 7 + skin * 3) % n]);
}
const FONT = '"Anton", Impact, "Arial Black", sans-serif';
const FONT2 = '"Permanent Marker", "Comic Sans MS", cursive';
const FOV = (36 * Math.PI) / 180;
/** How far off the scorer the goal camera starts; it creeps in from there. */
const GOAL_DIST = 30;

/** Smooth-damp toward a target (critically damped), carrying velocity in v between frames. */
function damp(cur: V3, to: V3, v: V3, time: number, dt: number): V3 {
  const om = 2 / Math.max(0.0001, time);
  const x = om * Math.min(dt, 0.1);
  const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const out: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const ch = cur[i] - to[i];
    const tmp = (v[i] + om * ch) * Math.min(dt, 0.1);
    v[i] = (v[i] - om * tmp) * ex;
    out[i] = to[i] + (ch + tmp) * ex;
  }
  return out;
}

/** sim (x, y, height) -> GL (x, up, y) */
const G = (x: number, y: number, z = 0): V3 => [x, z, y];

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
  /** Longest dodge time seen this dodge: a wall spin starts longer. */
  dm: number;
  /** How far the lower hand has let go of the stick, 0..1. */
  free: number;
}

export interface Extra {
  ctrl: number; // player wearing the marker, -1 for none
  passTo: number;
  aim?: { x0: number; y0: number; x1: number; y1: number; col: string };
  mode: number; // 0 attack, 1 defend, 2 replay
}

/** Shot clocks: on the end glass rail, this far either side of the middle, faces this far proud of the wall. */
const CLOCK_Z = 9.25;
const CLOCK_Y = [-8.5, 8.5];
const CLOCK_FACE = 0.5;
/** Seven-segment masks, bit 0 = a (top) through bit 6 = g (middle). */
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

const lum3 = (c: RGBA) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
const GOLD = '#ffd23f';
/** How much each kind of floor mirrors what stands on it (puddles take most of it). */
const GLOSS: Record<Arena['surface'], number> = { asphalt: 0.5, turf: 0, concrete: 0.85, tile: 0.7, ice: 0.62 };
/** What each colour zone of a player is made of (skin, jersey, trim, shorts, sock, shoe, sole, glove, helmet, cage, pad, dark, numbers, arm; 14-15 double as the stick head and its mesh). */
const BODY_MAT = [SKIN, CLOTH, CLOTH, CLOTH, CLOTH, LIT, LIT, LIT, SHINY, METAL, LIT, LIT, CLOTH, CLOTH, SKIN, LIT];
const STICK_MAT = Array(15).fill(SHINY).concat(LIT);
const HAIR_MAT = [LIT];
/** The close-up face: skin, eye, iris, brow, lips, eye black. */
const FACE_MAT = [SKIN, SHINY, SHINY, LIT, SKIN, LIT];
const IRIS = ['#3a2415', '#2b1a10', '#4a3420', '#35546e', '#4d6a45', '#20140c'];
function faceCols(skinHex: string, hair: RGBA, num: number, skin: number): RGBA[] {
  const s = rgba(skinHex);
  const k = 0.62 + 0.05 * skin;
  // lips a shade redder than the skin; half of them wear eye black
  const lip: RGBA = [s[0] * 0.86, s[1] * k, s[2] * (k + 0.02), 1];
  const brow: RGBA = [hair[0] * 0.8, hair[1] * 0.8, hair[2] * 0.8, 1];
  return [s, rgba('#e8e4dc'), rgba(IRIS[skin > 2 ? (num * 5) % 3 : (num * 5 + skin) % 6]), brow, lip, num % 2 ? rgba('#1c1a1c') : s];
}
/** Props: metal, team paint, rubber, white, trim, wood, glass. */
const PROP_MAT = [METAL, SHINY, LIT, LIT, SHINY, LIT, LIT];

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
  private prj = [0, 0, 0];
  private gRing = new Geo(6000, 18000);
  private gNet = new Geo(800, 2400);
  private orbit = 0;
  private orbitA = 0;
  /** How far round the scorer the goal camera is headed, and how far it has got. */
  private orbitTo = 0;
  private orbitS = 0;
  private orbitCk = 0;
  /** Everyone, as last drawn: the goal camera looks for a gap between them. */
  private men: readonly { id: number; x: number; y: number; team: number }[] = [];
  /** The scorer turning to play to the lens. */
  private showS = 0;
  private wasGoal = false;
  private time = 0;
  private tex: WebGLTexture[] = [];
  private atlas: WebGLTexture;
  private pose: Pose[] = [];
  /** Blender-built bodies; until they arrive (or if they fail) players use the procedural figure. */
  mdl: PlayerModels | null = null;
  useMdl = true;
  private bm = new Float32Array(13 * 21);
  private hiN = 0;
  private vp: M4 = new Float32Array(16);
  private eye: V3 = [-60, 34, 0];
  /** Burn barrels (their fire is drawn live) and sound-system stacks (their woofers pump with the crowd). */
  private barrels: { x: number; y: number; ph: number }[] = [];
  private speakers: { x: number; y: number; face: number }[] = [];
  private eV: V3 = [0, 0, 0];
  private lV: V3 = [0, 0, 0];
  private look: V3 = [0, 0, 0];
  private def = 0;
  private gph: number[] = [];
  /** Knockdowns: when he went down (v.t) and which way (1 on his back, -1 face first). */
  private downAt: number[] = [];
  private layAt: number[] = [];
  private celAt: number[] = [];
  private freeAt: V3[] = [];
  /** The goal celebration your scorer does (team 0 in this view). */
  celly = 'mix';
  /** The player hoisting the cup at the final horn, or -1. */
  hoist = -1;
  private liftAt = -1;
  /** The stick heads your side carries. */
  head: Head = HEADS[0];
  private downDir: number[] = [];
  private wasReplay = false;
  private li: SceneLight;
  private netPts: { side: number; idx: number }[] = [];
  W = 1;
  H = 1;
  zoom = 1;

  constructor(
    public gl: GL3,
    public arena: Arena,
    public teams: [TeamDef, TeamDef],
    public kits: [Kit, Kit],
    public fx: Fx,
    bare = false,
  ) {
    for (let i = 0; i < 12; i++) this.pose.push({ b: [0, 0, 0], d: [0, 1, 0], tw: 0, lean: 0, tilt: 0, crouch: 0, init: false, roll: 0, ls: 0, pf: 0, hy: 0, dm: 0.4, free: 0 });
    this.li = lightFor(arena);
    this.mdl = peekModels();
    if (!bare) {
      this.build();
      gl.setLightMap(lightMap(arena));
    }
    this.atlas = gl.texture(this.numbers());
    this.dyn = gl.batch(this.gDyn, this.atlas, true);
    this.ghostB = gl.batch(this.gGhost, this.atlas, true);
    this.rings = gl.batch(this.gRing, null, true);
    this.topB = gl.batch(this.gTop, null, true);
    getModels().then((m) => (this.mdl = m));
  }

  dispose() {
    const gl = this.gl;
    for (const b of [...this.statics, this.floorB, this.boardB, this.casters, this.glassB, this.netB, this.hazeB, this.aoB, this.signB, this.dyn, this.ghostB, this.rings, this.topB]) if (b) gl.free(b);
    for (const t of this.tex) gl.freeTex(t);
    gl.freeTex(this.atlas);
  }

  // ------------------------------------------------------------ textures

  private numbers(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `100px ${FONT}`;
    for (let id = 0; id < 12; id++) {
      const t = id < 6 ? 0 : 1;
      const kit = this.kits[t];
      const c1 = rgba(kit.c1);
      const light = c1[0] * 0.299 + c1[1] * 0.587 + c1[2] * 0.114 > 0.6;
      const x = (id % 4) * 128 + 64;
      const y = Math.floor(id / 4) * 128 + 68;
      const fill = light ? '#111111' : kit.c2 === kit.c1 ? '#ffffff' : kit.c2;
      const f = rgba(fill);
      // the outline always contrasts the fill, so a dark number on a mid jersey still reads
      const dark = f[0] * 0.299 + f[1] * 0.587 + f[2] * 0.114 < 0.4;
      g.lineWidth = dark ? 8 : 10;
      g.strokeStyle = dark ? 'rgba(255,255,255,0.9)' : '#101114';
      g.fillStyle = fill;
      const n = String(this.teams[t].roster[id % 6].num);
      g.strokeText(n, x, y, 116);
      g.fillText(n, x, y, 116);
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
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? a.boardTrim : 'rgba(10,10,12,0.8)';
      g.globalAlpha = 0.85;
      g.fillText(a.tags[i % a.tags.length], i * 256 + 128, 30, 236);
    }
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

  private build() {
    const gl = this.gl;
    const a = this.arena;
    const R = rnd(a.id.length * 131 + a.id.charCodeAt(0) * 17);
    const geos: Geo[] = [new Geo()];
    const og = () => {
      let g = geos[geos.length - 1];
      if (g.full(600, 1800)) {
        g = new Geo();
        geos.push(g);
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
      }
      g.quad([-900, -0.08, -900], [900, -0.08, -900], [900, -0.08, 900], [-900, -0.08, 900], rgba(a.ground), LIT, undefined, [0, 1, 0]);
      const ap = mul(rgba(a.ground), 1.3);
      const ax = HL + 5;
      const ay = HW + 4.4;
      g.quad([-ax, -0.05, -ay], [ax, -0.05, -ay], [ax, -0.05, ay], [-ax, -0.05, ay], [ap[0] + 0.03, ap[1] + 0.03, ap[2] + 0.03, 1], LIT, undefined, [0, 1, 0]);
    }

    // floor
    {
      const g = new Geo(200, 600);
      const white: RGBA = [1, 1, 1, 1];
      const uv = (p: [number, number]) => [(p[0] + HL) / (HL * 2), (p[1] + HW) / (HW * 2)];
      const ci = g.vert([0, 0, 0], [0, 1, 0], 0.5, 0.5, white);
      const first = g.nv;
      for (const p of loop) {
        const t = uv(p);
        g.vert(G(p[0], p[1]), [0, 1, 0], t[0], t[1], white);
      }
      for (let i = 0; i < loop.length - 1; i++) g.tri(ci, first + i, first + i + 1);
      const t = gl.texture(this.floorTex());
      this.tex.push(t);
      this.floorB = gl.batch(g, t);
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
      {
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
      }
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

    // goals
    {
      const g = new Geo(10000, 20000);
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
      this.casters = gl.batch(g, null);
      const nt = gl.texture(this.gridTex(false, 'rgba(255,255,255,1)', 2.4), true);
      this.tex.push(nt);
      this.buildNet(n, 0);
      this.netB = gl.batch(n, nt, true);
    }

    // seats and the people in them
    const dull = ['#2b2d33', '#4a4038', '#5a5f66', '#3a4654', '#6d5a48', '#8a7a6a'].map((s) => rgba(s));
    const hairs = ['#2a211b', '#1a1512', '#5a3a22', '#8a6a3a', '#c9a35a', '#3b3b3b'].map((s) => rgba(s));
    const pants = ['#24262b', '#2f3a4a', '#3a3430', '#1c1d21', '#4a4a50'].map((s) => rgba(s));
    const fan = (x: number, y: number, z: number, lo = false) => {
      const g = og();
      const q = R();
      const col = q < 0.62 ? dull[Math.floor(R() * dull.length)] : q < 0.82 ? rgba(this.kits[0].c1) : rgba(this.kits[1].c1);
      const fl = 10 + Math.floor(R() * 40);
      const sk = rgba(SKINS[Math.floor(R() * 6)]);
      const tall = 0.85 + R() * 0.3;
      const M = this.mdl;
      if (M) {
        // Blender fan facing the rink; a hat now and then in a team colour
        const pr = R();
        const nm = pr < 0.55 ? 'fanA' : pr < 0.8 ? 'fanC' : 'fanB';
        // back rows get the lighter cut of the same pose
        const mesh = (lo && M.m[nm + 'lo']) || M.m[nm];
        const fx = Math.abs(x) > HL ? -Math.sign(x) : 0;
        const fy = fx ? 0 : -Math.sign(y);
        const rx = fy;
        const ry = -fx;
        const hr = R();
        const cols: RGBA[] = [col, sk, pants[Math.floor(R() * pants.length)], hr < 0.15 ? rgba(this.kits[0].c1) : hr < 0.22 ? rgba(this.kits[1].c1) : hairs[Math.floor(R() * hairs.length)]];
        const k = 1.32 * tall;
        if (g.full(mesh.nv, mesh.ni)) return;
        const base = g.nv;
        const { pos, nrm, zone } = mesh;
        for (let i = 0; i < mesh.nv; i++) {
          const lx = pos[i * 3] * k;
          const ly = pos[i * 3 + 1] * k;
          const lz = pos[i * 3 + 2] * k;
          const nx = nrm[i * 3];
          const ny = nrm[i * 3 + 1];
          const nz = nrm[i * 3 + 2];
          g.vert(G(x + fx * lx + rx * lz, y + fy * lx + ry * lz, z + ly), [fx * nx + rx * nz, ny, fy * nx + ry * nz], -1, -1, cols[zone[i]], fl, mesh.ao[i]);
        }
        for (let j = 0; j < mesh.ni; j++) g.i[g.ni + j] = base + mesh.idx[j];
        g.ni += mesh.ni;
        return;
      }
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
          for (let x = -HL + 14; x < HL - 14; x += 2.5) if (R() < a.crowd) fan(x + (r % 2) * 1.2, y, z, r >= 2);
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
          if (R() < a.crowd) fan(x, y + (r % 2) * 1.2, z, r >= 1);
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
          for (let x = -HL + 14; x < HL - 14; x += 2.5) if (R() < a.crowd) fan(x + (r % 2) * 1.2, y, z);
        }
      }
      // behind the far net
      for (let r = 0; r < Math.max(2, rows - 1); r++) {
        const x = HL + 6 + r * 2.7;
        const z = 0.4 + r * 1.75;
        og().abox(G(x, 0, z / 2), 1.35, z / 2, HW - 14, mul(stepC, 1 - r * 0.04));
        og().abox(G(-x, 0, z / 2), 1.35, z / 2, HW - 14, mul(stepC, 1 - r * 0.04));
        for (let y = -HW + 16; y < HW - 16; y += 2.5) {
          if (R() < a.crowd) fan(x, y + (r % 2) * 1.2, z);
        }
      }
    };
    stand(a.backdrop === 'stands' ? 8 : a.crowd > 0.5 ? 5 : 3, a.backdrop === 'stands');

    // rinkside: both benches with the subs sat on them, the penalty boxes and the timekeeper's table between
    if (this.mdl) {
      const M = this.mdl;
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
          const sx = bx - 7.8 + i * 5.2 + (R() - 0.5) * 1.4;
          const look = (R() - 0.5) * 1.1;
          const sk = Math.floor(R() * 6);
          this.seated(gB(), M, this.kitCols(t, SKINS[sk]), sx, by, -Math.PI / 2, 1.2 * (0.95 + R() * 0.12), R() * 0.9, R() < 0.5 ? 1 : -1, look, [0, 0], true, Math.floor(R() * 4), hairCol(Math.floor(R() * 99), sk));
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
    if (D === 'skyline' || D === 'neon') {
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

    // shafts of light falling from the lamps
    {
      const hz = new Geo(1200, 3600);
      const sh = this.li.shaft;
      const mx = Math.max(sh[0], sh[1], sh[2], 0.001);
      const lit: RGBA = [(sh[0] / mx) ** 0.4545, (sh[1] / mx) ** 0.4545, (sh[2] / mx) ** 0.4545, mx];
      const none: RGBA = [lit[0], lit[1], lit[2], 0];
      if (D !== 'tunnel' && D !== 'stands') {
        for (const x of [-70, 0, 70]) for (const sd of [-1, 1]) hz.tube(G(x, sd * (HW + 17.5), 46), G(x * 0.9, sd * 14, 0), null, 1.6, 1.6, 22, 22, lit, 12, false, UNLIT, none);
      } else if (D === 'stands') {
        for (let x = -120; x <= 120; x += 40) for (const y of [-22, 22]) hz.tube(G(x, y, 47), G(x, y, 0), null, 1.2, 1.2, 15, 15, lit, 10, false, UNLIT, none);
      } else {
        for (let x = -200; x <= 200; x += 40) hz.tube(G(x, 0, 53), G(x, 0, 0), null, 6, 1, 26, 14, lit, 10, false, UNLIT, none);
      }
      this.hazeB = gl.batch(hz, null);
    }
    // the venue's name over the far end
    {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 128;
      const q = cv.getContext('2d')!;
      q.fillStyle = '#0e0f12';
      q.fillRect(0, 0, 512, 128);
      q.fillStyle = a.boardTrim;
      q.fillRect(0, 0, 512, 8);
      q.fillRect(0, 120, 512, 8);
      q.fillStyle = a.kick;
      q.font = `76px ${FONT}`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillText(a.name, 256, 68, 480);
      const t = gl.texture(cv);
      this.tex.push(t);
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
      this.signB = gl.batch(sg, t);
    }

    for (const g of geos) this.statics.push(gl.batch(g, null));
  }

  /** The mesh, rebuilt each frame so it can balloon when the ball hits it. */
  private buildNet(n: Geo, t: number) {
    n.reset();
    const col: RGBA = [1, 1, 1, 0.8];
    const cell = 0.85;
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
        const H = Math.max(1, Math.round(len(sub(p3, p0)) / cell));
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
            n.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, UNLIT, [u0 * W, v0 * H, u1 * W, v1 * H]);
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
  camOverride: { e: V3; c: V3 } | null = null;

  follow(tx: number, ty: number, dt: number, snap: boolean, mode: number, focus?: { x: number; y: number }) {
    const fx = this.fx;
    const replay = mode === 2;
    if (replay !== this.wasReplay) snap = true;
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
      this.orbitTo = this.clearSwing(f);
      this.orbitCk = 0.5;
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
      const dist = GOAL_DIST - Math.min(6, t * 2.4);
      e = [Math.max(-HL - 2, Math.min(HL + 2, f.x - Math.cos(a) * dist)), 6.6, Math.max(-HW - 2, Math.min(HW + 2, f.y - Math.sin(a) * dist))];
      c = [f.x, 6.7, f.y];
    } else if (mode === 4) {
      // face-off: down low behind the draw
      e = [-36, 25, -24];
      c = [5, 0, 1];
      if (this.demo) {
        // behind the title: a slow drift so the menu feels alive
        this.drift += dt;
        const T = this.drift;
        e = [-36 + Math.sin(T * 0.13) * 7, 24 + Math.sin(T * 0.09) * 3, -24 + Math.sin(T * 0.07) * 16];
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
      const x = Math.max(-HL + 6, Math.min(HL - 10, tx));
      // and close in a touch as the play gets down to their net
      const near = Math.max(0, Math.min(1, (x - 48) / 30)) * (1 - this.def);
      const zf = 1 / (this.zoom * (1 + fx.zoomKick * 0.08 + this.pushS * 0.1 + near * near * (3 - 2 * near) * 0.08));
      const back = (62 + 6 * this.def) * zf;
      // deep in our own end the camera sits out over the end boards (their near faces are culled)
      const ex = Math.max(-HL - 32, x - back);
      const lost = ex - (x - back);
      e = [ex, 41 * zf + lost * 0.6, ty * 0.5];
      c = [x + 14 - 12 * this.def - lost * 0.25, 0, ty * 0.74];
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
      const st = replay ? 0.55 : goal ? 0.7 : mode === 4 ? 0.65 : 0.32;
      this.eye = damp(this.eye, e, this.eV, st, dt);
      this.look = damp(this.look, c, this.lV, st * 0.9, dt);
    }
    const sh = fx.shake * fx.shake * 0.7;
    const ey: V3 = [this.eye[0] + (Math.random() - 0.5) * sh, this.eye[1] + (Math.random() - 0.5) * sh, this.eye[2] + (Math.random() - 0.5) * sh];
    const proj = perspective(replay ? FOV * 0.92 : FOV, this.W / this.H, 2, 3000);
    this.vp = mmul(proj, lookAt(ey, this.look, [0, 1, 0]));
  }

  /** The goal camera's heading round the scorer, t seconds into its swing. */
  private orbitAt(t: number) {
    return this.orbitA + this.orbitTo * (1 - Math.exp(-t * 1.7)) + Math.sign(this.orbitTo || 1) * t * 0.09;
  }

  /** How far to swing round the scorer (radians, either way) for the cleanest look at him: nobody in the road, room
   *  behind the lens, the net and his crew at his back. */
  private clearSwing(f: { x: number; y: number }): number {
    let me = -1;
    for (const o of this.men) if (Math.hypot(o.x - f.x, o.y - f.y) < 0.6) me = o.id;
    const dir = me >= 0 ? (me < 6 ? 1 : -1) : f.x > 0 ? 1 : -1;
    const wantSd = f.y > 0 ? -1 : 1;
    let best = -1e9;
    let pick = wantSd * 1.5;
    for (let k = -13; k <= 13; k++) {
      if (Math.abs(k) < 2) continue;
      const sw = k * 0.18;
      let v = 0;
      for (const drift of [0, 0.3 * Math.sign(sw)]) {
        const a = this.orbitA + sw + drift;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const D = GOAL_DIST - 5;
        const ex = Math.max(-HL - 2, Math.min(HL + 2, f.x - ca * D));
        const ey = Math.max(-HW - 2, Math.min(HW + 2, f.y - sa * D));
        const room = Math.hypot(ex - f.x, ey - f.y) || 1;
        const ux = (f.x - ex) / room;
        const uy = (f.y - ey) / room;
        let clear = 4.5;
        for (const o of this.men) {
          if (o.id === me) continue;
          const al = (o.x - ex) * ux + (o.y - ey) * uy;
          if (al < -1 || al > room + 1) continue;
          // the lens sees a wedge: the nearer to it, the more a man gets in the way
          const off = Math.abs((o.x - ex) * -uy + (o.y - ey) * ux);
          clear = Math.min(clear, off + (al / room) * 1.2);
        }
        // the cage counts as well
        const gx = GOAL_X * dir + 2 * dir;
        const gl = (gx - ex) * ux - ey * uy;
        if (gl > 0 && gl < room) clear = Math.min(clear, Math.max(0, Math.abs((gx - ex) * -uy - ey * ux) - 2.5));
        v += clear * 1.1 + Math.min(1, room / D) * 3 + ux * dir * 1.4;
      }
      v = v / 2 - Math.abs(Math.abs(sw) - 1.4) * 0.5 + (Math.sign(sw) === wantSd ? 0.3 : 0) + (Math.abs(sw - this.orbitTo) < 0.1 ? 1 : 0);
      if (v > best) {
        best = v;
        pick = sw;
      }
    }
    return pick;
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
    out[2] = this.H / (2 * Math.tan(FOV / 2)) / cw;
    return out;
  }

  // ------------------------------------------------------------ players

  /** Where the head of a player's stick is, for the held ball. */
  private pocket: V3[] = [];

  private figure(g: Geo, p: RP, v: RView, dt: number) {
    const def = this.teams[p.team].roster[p.id % 6];
    const kit = this.kits[p.team];
    const h = def.hand < 0 ? -1 : 1;
    const S = 1.2 * def.look.build * (p.gk ? 1.08 : 1);
    const s = v.s;
    const has = v.ball.owner === p.id && v.ball.mode === BM.HELD;
    const sp = Math.hypot(p.vx, p.vy);
    // laid out across a shooting lane: on his side on the floor, sliding, stick stretched past his head
    const lay = p.st === PS.HIT && p.lay;
    const moving = sp > 2.5 && p.st !== PS.DOWN && !lay;
    // gait phase advances with ground speed over stride length, so planted feet stay planted
    const strideT = moving ? Math.min(1.65, 0.5 + sp * 0.058) : 0;
    let ph = this.gph[p.id] || 0;
    if (moving) {
      ph += (sp / (strideT * S * 0.637)) * Math.max(0, Math.min(0.1, dt)) * (v.replay ? 0.6 : 1);
      this.gph[p.id] = ph;
    }
    // at a cup lift the rest of the crew celebrate round the man with the trophy
    const celeb = p.st === PS.CELEB || (this.hoist >= 0 && this.hoist !== p.id && s.phase === PH.FINAL && p.team === 0 && !p.gk);
    const cel = celeb && p.id === s.lastScorer && p.team === 0 ? this.celly : 'mix';
    if (celeb && (!(this.celAt[p.id] >= 0) || this.celAt[p.id] > v.t)) this.celAt[p.id] = v.t;
    if (!celeb && this.celAt[p.id] >= 0) this.celAt[p.id] = -1;
    const ce = celeb ? v.t - this.celAt[p.id] : 0;
    const down = p.st === PS.DOWN;
    const grit = s.gritT[p.team] > 0;
    const skin = rgba(SKINS[def.look.skin % 6]);
    const flash = Math.max(0, this.fx.hitT[p.id] || 0) / 0.3;
    const wh = (c: RGBA): RGBA => (flash > 0 ? [c[0] + (1 - c[0]) * flash * 0.75, c[1] + (1 - c[1]) * flash * 0.75, c[2] + (1 - c[2]) * flash * 0.75, c[3]] : c);
    const c1 = wh(rgba(kit.c1));
    const c2 = wh(rgba(kit.c2));
    const shorts = wh(rgba(kit.shorts));
    const helmet0 = rgba(def.look.helmet === 1 ? '#f1f1f1' : def.look.helmet === 2 ? '#17181c' : def.look.helmet === 3 ? '#c9ced6' : kit.c1);
    const helmet = wh(helmet0);
    const glove = rgba(def.look.gloves === 1 ? '#f1f1f1' : def.look.gloves === 2 ? '#17181c' : kit.c2);
    if (p.st === PS.BOX && this.useMdl && this.mdl) {
      // serving time: sat on the box stool, stewing, watching the play
      const cols = this.kitCols(p.team, SKINS[def.look.skin % 6], def.look.helmet === 1 ? '#f1f1f1' : def.look.helmet === 2 ? '#17181c' : def.look.helmet === 3 ? '#c9ced6' : kit.c1, armGuard(def));
      cols[7] = glove;
      const bx = v.ball.x - p.x;
      const by = v.ball.y - p.y;
      const look = Math.max(-0.9, Math.min(0.9, Math.atan2(-bx * Math.sin(p.face) + by * Math.cos(p.face), bx * Math.cos(p.face) + by * Math.sin(p.face)) * 0.6));
      this.seated(g, this.mdl, cols, p.x, p.y, p.face, S, 0.6 + 0.2 * Math.sin(v.t * 0.7 + p.id), h, look, [(p.id % 4) / 4, Math.floor(p.id / 4) / 4], false, def.look.hair | 0, hairCol(def.num, def.look.skin));
      return;
    }

    // ---- pose targets (local feet: x forward, y up, z to the player's right)
    const defend = s.poss >= 0 && s.poss !== p.team && !p.gk;
    let crouch = p.gk ? 0.4 : defend ? 0.22 : moving ? 0.12 : 0;
    let lean = moving ? Math.min(0.55, sp * 0.02) : 0.05;
    let tilt = 0;
    let tw = 0;
    let B: V3 = [0.5, 3.55, -0.45 * h];
    // where the lower hand goes when it isn't on the stick
    let free: V3 | null = null;
    let d: V3 = [0.25, 0.8, 0.65 * h];
    const shoot = this.fx.shootT[p.id];
    let saveSide = 0;
    const foC = s.phase === PH.FACEOFF && !p.gk && Math.hypot(p.x, p.y) < 5;
    // the cup over his head, both hands on the handles, pumping it to the crowd
    const lift = this.hoist === p.id && s.phase === PH.FINAL && !down && !!this.mdl?.m.prop_cup;
    if (lift) {
      const pump = Math.abs(Math.sin(v.t * 3.2));
      B = [0.35, 7.3 + pump * 0.3, -0.675];
      d = [0, 0, 1];
      crouch = 0.05 + (1 - pump) * 0.1;
      lean = -0.1;
      tilt = 0;
    } else if (down) {
      // the fall: gravity takes him (slow start, fast finish), a bounce off the floor, then he lies there
      if (!(this.downAt[p.id] >= 0) || this.downAt[p.id] > v.t) {
        this.downAt[p.id] = v.t;
        // shoved the way he faces (hit from behind) he goes face first, otherwise onto his back
        this.downDir[p.id] = Math.cos(p.face) * p.vx + Math.sin(p.face) * p.vy > 2 ? -1 : 1;
      }
      const e = v.t - this.downAt[p.id];
      const f = Math.min(1, (e / 0.3) ** 2);
      const bump = e > 0.3 ? 0.16 * Math.exp(-(e - 0.3) * 7) * Math.abs(Math.sin((e - 0.3) * 16)) : 0;
      if (e > 0.3 && e - dt <= 0.3) this.fx.dust(p.x, p.y, 7, this.arena.dust);
      tilt = this.downDir[p.id] * (Math.PI / 2 - 0.06) * f - this.downDir[p.id] * bump;
      // arms thrown out on the way down, stick across the chest once he's flat
      B = f < 1 ? [0.2, 5.2, 0.8 * h] : [0.6, 3.6, 0.2 * h];
      d = f < 1 ? [0.3, 1, 0.5 * h] : [0.2, 0.2, 1 * h];
      crouch = f < 1 ? 0.15 : 0.05;
      lean = 0;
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
        crouch = 0.9;
        lean = -0.3;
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
      // nobody drops to a knee on the run
      const st3 = (p.id + s.score[0] + s.score[1]) % 3;
      const style = moving && st3 === 2 ? 1 : st3;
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
        B = [0.9, 4.0, 0.1 * h];
        d = [1, 0.65, 0.1 * h];
        crouch = 0.75;
        tw = 0.3 * h;
      }
    } else if (shoot > 0 && this.fx.btb[p.id]) {
      // behind the back: hands whip round behind the hip, the head of the stick snaps back past the far shoulder
      const k = Math.max(0, Math.min(1, 1 - shoot / 0.28));
      d = mix([0.55, 0.75, 0.45 * h], [-1, 0.05, -0.45 * h], k);
      B = mix([0.3, 4.6, 0.6 * h], [-0.55, 4.3, 0.25 * h], k);
      tw = -0.6 * h * (1 - 2 * k);
      lean = 0.15;
    } else if (shoot > 0) {
      const k = Math.max(0, Math.min(1, 1 - shoot / 0.28));
      d = mix([-0.75, 0.6, 0.55 * h], [1, -0.2, -0.35 * h], k);
      B = [0.7, 4.75, 0];
      tw = 0.7 * h * (1 - 2 * k);
      lean = 0.5;
    } else if (p.charge > 0 && has) {
      const k = Math.min(1, p.charge);
      B = [0.1, 4.9, 0.2 * h];
      d = [-0.75, 0.55 + 0.1 * k, 0.55 * h];
      tw = 0.7 * h * k;
      crouch = 0.25;
    } else if (p.st === PS.CHECK) {
      const k = Math.sin(Math.min(1, Math.max(0, (0.3 - p.stT) / 0.3)) * Math.PI);
      B = [0.6 + 1.3 * k, 4.0, -0.2 * h];
      d = [1, 0.05, 0.2 * h];
      lean = 0.5;
    } else if (lay) {
      if (!(this.layAt[p.id] >= 0) || this.layAt[p.id] > v.t) this.layAt[p.id] = v.t;
      const e = v.t - this.layAt[p.id];
      if (e > 0.16 && e - dt <= 0.16) this.fx.dust(p.x, p.y, 6, this.arena.dust);
      B = [0.35, 5.0, 0.15];
      d = [0.15, 1, 0.1];
      crouch = 0.1;
      lean = 0;
    } else if (p.st === PS.HIT) {
      B = [1.1, 4.5, -0.7];
      d = [0, 0.05, 1];
      lean = 0.8;
      crouch = 0.3;
    } else if (has) {
      const cr = Math.sin(v.t * 11 + p.id) * 0.3;
      B = [0.55, 3.65, -0.1 * h];
      d = [0.15 + cr * 0.2, 1, 0.45 * h + cr * 0.25];
    } else if (p.gk && p.st === PS.SAVE) {
      // lunge: reach the stick toward the ball's side and height, body leaning into it
      const bx = v.ball.x - p.x;
      const by = v.ball.y - p.y;
      const lz = -bx * Math.sin(p.face) + by * Math.cos(p.face);
      saveSide = Math.max(-1, Math.min(1, lz / 2));
      const hz = Math.max(0, Math.min(5, v.ball.z));
      B = [0.7, 2.6 + hz * 0.45, saveSide * 1.3];
      d = [0.35, 1, saveSide * 0.7];
      crouch = 0.35 + (hz < 1.5 ? 0.25 : 0);
    } else if (p.gk) {
      B = [0.5, 3.1, 0.8 * h];
      d = [0.2, 1, 0.15 * h];
    } else if (defend) {
      B = [0.45, 3.6, -0.4 * h];
      d = [1, 0.25, 0.45 * h];
    }
    if (!moving && !has && !p.gk && !foC && !celeb && p.st === PS.FREE && shoot <= 0 && p.stam < 0.3 && (s.phase === PH.PLAY || s.phase === PH.WHISTLE)) {
      // gassed: hands on the knees, sucking wind, stick hanging
      const br = Math.sin(v.t * 5.5 + p.id) * 0.05;
      B = [0.75, 2.85 + br, -0.25 * h];
      d = [0.55, -0.75, 0.35 * h];
      crouch = 0.5;
      lean = 0.78 + br;
    }
    if (moving && !has && !p.gk && !foC && p.st === PS.FREE && shoot <= 0) {
      // carry rhythm: hands and stick ride the stride instead of hanging still
      const amp = Math.min(1, sp / 18);
      B = [B[0] + Math.sin(ph) * 0.14 * amp, B[1] + Math.abs(Math.cos(ph)) * 0.12 * amp, B[2]];
      tw += Math.sin(ph) * 0.12 * amp;
    }
    if (p.st === PS.STAGGER) {
      tw = Math.sin(v.t * 22) * 0.5;
      lean = -0.3;
    }
    const P = this.pose[p.id];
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
    const rollT = lay ? P.ls * (Math.PI / 2 - 0.12) : saveSide ? saveSide * 0.38 : Math.max(-0.32, Math.min(0.32, turn * sp * 0.006));
    P.roll += (rollT - P.roll) * Math.min(1, dt * (lay ? 15 : saveSide ? 14 : 8));
    const k = P.init ? Math.min(1, dt * 16) : 1;
    P.init = true;
    P.b = mix(P.b, B, k);
    P.free += ((free ? 1 : 0) - P.free) * k;
    if (free) this.freeAt[p.id] = free;
    P.d = norm(mix(P.d, norm(d), k));
    P.tw += (tw - P.tw) * k;
    P.lean += (lean - P.lean) * k;
    if (down) P.tilt = tilt;
    else {
      if (this.downAt[p.id] >= 0) this.downAt[p.id] = -1;
      // up off the floor: quick, the way a body pops back up
      P.tilt += (tilt - P.tilt) * Math.min(1, dt * 11);
    }
    P.crouch += (crouch - P.crouch) * k;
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
    }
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
    const jump = celeb && cel === 'mix' && (p.id + s.score[0] + s.score[1]) % 3 === 0 ? Math.abs(Math.sin(v.t * 11 + p.id)) * 1.1 : 0;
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
    const W = (l: V3): V3 => {
      const q = Wd(l);
      return [p.x + q[0] * S, q[1] * S + jump + Math.abs(st) * 0.5 + sideLift, p.y + q[2] * S];
    };
    // detail by screen size: close-ups (replays, goal cams, face-offs) get rounder limbs
    const pr = this.project(p.x, p.y, 3, this.prj);
    const dq = pr[2] > this.H / 34 ? 1.6 : pr[2] > this.H / 70 ? 1.25 : 1;
    const nearCam = pr[2] > this.H / 16;
    const M = this.useMdl ? this.mdl : null;
    let mute = false;
    const tube = (a: V3, b: V3, side: V3 | null, ru0: number, rv0: number, ru1: number, rv1: number, col: RGBA, seg = 7, col1?: RGBA) =>
      mute ||
      // round limbs (no side vector) always meet a joint or another piece, so they skip end caps
      g.tube(W(a), W(b), side ? Wd(side) : null, ru0 * S, rv0 * S, ru1 * S, rv1 * S, col, Math.round(seg * dq), !!side, LIT, col1);
    const ball = (c: V3, r: number, col: RGBA, flag = LIT) => mute || g.ball(W(c), r * S, col, Math.round(7 * dq), Math.round(5 * dq), flag);
    const v0 = g.nv;
    const Wside = (sy: number, cy: number): V3 => [-sy, 0, cy];
    const ik = (a: V3, b: V3, l1: number, l2: number, bend: V3): V3 => {
      const dd = sub(b, a);
      const L = Math.min(len(dd), l1 + l2 - 0.02);
      const dn = norm(dd);
      const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L || 1);
      const hh = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const bd = norm(sub(bend, sc(dn, dot(bend, dn))));
      return add(add(a, sc(dn, x)), sc(bd, hh));
    };

    // high over the planted foot, low as the legs scissor apart
    const bob = moving ? Math.abs(Math.cos(ph)) * 0.18 : 0;
    const hipY = 3.45 - crouch * 1.1 + bob;
    const side: V3 = [Math.sin(tw), 0, Math.cos(tw)];
    const fwd: V3 = [Math.cos(tw), 0, -Math.sin(tw)];
    const Hc: V3 = [0, hipY, 0];
    const C: V3 = [lean, hipY + 2.12 - lean * 0.25, 0];
    const dark = rgba('#16171a');
    const pad = rgba('#ecebe6');
    const shoe = rgba(def.look.gloves === 1 ? '#f1f1f1' : '#1b1c20');
    const sole = rgba(def.look.gloves === 1 ? '#2a2b30' : '#c9c9c4');
    const sock = c2[0] + c2[1] + c2[2] > 1.2 ? c2 : rgba('#f1f1f1');

    // legs
    const stride = strideT;
    const LJ: V3[][] = [];
    mute = !!M;
    for (const sg of [-1, 1]) {
      const pp = ph + (sg > 0 ? 0 : Math.PI);
      const fz = sg * (p.gk ? 0.95 : 0.5);
      const foot: V3 = [Math.sin(pp) * stride, Math.max(0, Math.cos(pp)) * 0.75 * Math.min(1, stride / 1.5) + 0.3, fz];
      const hip: V3 = [0, hipY, sg * 0.36];
      if (M) foot[1] += 0.11; // the modelled shoe sits a little deeper under the ankle
      const knee = ik(hip, foot, 1.75, 1.75, [1, 0.2, 0]);
      LJ.push([hip, knee, foot]);
      const midT = mix(hip, knee, 0.62);
      tube(hip, midT, null, 0.42, 0.42, 0.39, 0.39, shorts, 8);
      tube(mix(hip, knee, 0.5), mix(hip, knee, 0.66), null, 0.405, 0.405, 0.4, 0.4, c2, 8);
      if (p.gk) {
        tube(midT, knee, null, 0.42, 0.42, 0.44, 0.44, pad, 8);
        tube(knee, foot, [0, 0, 1], 0.5, 0.42, 0.44, 0.36, pad, 8);
        tube(mix(knee, foot, 0.3), mix(knee, foot, 0.42), [0, 0, 1], 0.51, 0.43, 0.5, 0.42, c1, 8);
      } else {
        tube(midT, knee, null, 0.31, 0.31, 0.24, 0.24, skin, 8);
        ball(knee, 0.245, skin);
        // calf swells just below the knee, then tapers to the ankle
        const mc = mix(knee, foot, 0.3);
        const ms = mix(knee, foot, 0.55);
        tube(knee, mc, null, 0.24, 0.24, 0.27, 0.27, skin, 8);
        tube(mc, ms, null, 0.27, 0.27, 0.22, 0.22, skin, 8);
        tube(ms, foot, null, 0.225, 0.225, 0.17, 0.17, sock, 8);
      }
      // shoe: a rounded upper from heel to toe sitting on a sole that just peeks out, heel tab in the kit colour
      const fy = foot[1] - 0.1;
      const heel: V3 = [foot[0] - 0.18, fy, foot[2]];
      const toe: V3 = [foot[0] + 0.46, fy - 0.06, foot[2]];
      tube(heel, toe, [0, 1, 0], 0.22, 0.2, 0.14, 0.18, shoe, 8);
      ball(toe, 0.14, shoe);
      tube([heel[0] - 0.01, fy - 0.16, foot[2]], [toe[0] + 0.04, fy - 0.17, foot[2]], [0, 1, 0], 0.04, 0.215, 0.04, 0.19, sole, 8);
      tube([heel[0] - 0.06, fy + 0.02, foot[2]], [heel[0] + 0.12, fy + 0.06, foot[2]], [0, 1, 0], 0.2, 0.235, 0.22, 0.24, c2, 6);
    }

    // shorts, jersey, shoulders
    tube([0, hipY - 0.6, 0], [0, hipY + 0.3, 0], [0, 0, 1], 0.76, 0.52, 0.7, 0.46, shorts, 12);
    const rw = p.gk ? 1.18 : 0.9;
    const waist: V3 = [Hc[0], Hc[1] + 0.12, 0];
    const chest = mix(waist, C, 0.72);
    tube(waist, mix(waist, C, 0.09), side, 0.7, 0.47, 0.71, 0.48, c2, 12);
    tube(mix(waist, C, 0.09), chest, side, 0.68, 0.46, rw, p.gk ? 0.68 : 0.56, c1, 12);
    tube(chest, C, side, rw, p.gk ? 0.68 : 0.56, rw * 0.88, 0.48, c1, 12);
    // side panels in the second colour give the jersey a cut instead of a tube
    for (const sd of [-1, 1]) {
      const a0 = add(mix(waist, C, 0.12), sc(side, sd * 0.67));
      const a1 = add(mix(waist, C, 0.8), sc(side, sd * rw * 0.97));
      tube(a0, a1, fwd, 0.06, 0.26, 0.06, p.gk ? 0.38 : 0.31, c2, 6);
    }
    // collar
    tube(add(C, [-0.02, -0.05, 0]), add(C, [0.04, 0.14, 0]), side, 0.34, 0.28, 0.29, 0.24, c2, 10);
    const shL = add(C, add(sc(side, -rw * 0.92), [0, -0.16, 0]));
    const shR = add(C, add(sc(side, rw * 0.92), [0, -0.16, 0]));
    // shoulder pads: a yoke across the top with a cap each side
    tube(add(shL, [0, 0.1, 0]), add(shR, [0, 0.1, 0]), [0, 1, 0], 0.28, 0.45, 0.28, 0.45, c1, 8);
    const gp = p.gk ? 1.45 : 1;
    for (const sh of [shL, shR]) {
      const out = sub(sh, C);
      tube(add(sh, sc(out, -0.12)), add(sh, sc(out, 0.3 * gp)), [0, 1, 0], 0.33 * gp, 0.42 * gp, 0.28 * gp, 0.35 * gp, c2, 8);
    }
    if (p.gk && !M) {
      // goalie chest protector: a rounded slab out front, arcs riding up over the shoulders
      g.ball(W(add(mix(waist, C, 0.62), sc(fwd, 0.26))), 0.94 * S, c1, Math.round(10 * dq), Math.round(7 * dq), LIT, 1.05);
      for (const sh of [shL, shR]) g.ball(W(add(sh, [0, 0.38, 0])), 0.42 * S, c2, Math.round(8 * dq), Math.round(5 * dq), LIT, 0.7);
    }

    // number, front and back
    {
      const u0 = (p.id % 4) / 4;
      const v0 = Math.floor(p.id / 4) / 4;
      const mid = mix(waist, C, 0.56);
      const up = norm(sub(C, waist));
      const hw = M ? 0.56 : 0.6;
      const off = M ? (p.gk ? 0.7 : 0.6) : p.gk ? 1.14 : 0.575;
      const corner = (o: number, sx: number, sy: number): V3 => W(add(add(add(mid, sc(fwd, o)), sc(side, sx * hw)), sc(up, sy * hw)));
      const white: RGBA = [1, 1, 1, 1];
      if (!M) g.quad(corner(-off, -1, 1), corner(-off, 1, 1), corner(-off, 1, -1), corner(-off, -1, -1), white, LIT, [u0, v0, u0 + 0.25, v0 + 0.25], Wd(sc(fwd, -1)));
      if (!M) g.quad(corner(off, 1, 1), corner(off, -1, 1), corner(off, -1, -1), corner(off, 1, -1), white, LIT, [u0, v0, u0 + 0.25, v0 + 0.25], Wd(fwd));
    }

    // head: neck, face, helmet shell, cage. The head turns to keep an eye on the ball.
    {
      const bx = v.ball.x - p.x;
      const by = v.ball.y - p.y;
      const lx = Math.cos(p.face) * bx + Math.sin(p.face) * by;
      const lz = -Math.sin(p.face) * bx + Math.cos(p.face) * by;
      const want = down || celeb || has ? 0 : Math.max(-0.85, Math.min(0.85, Math.atan2(lz, lx)));
      P.hy += (want - P.hy) * Math.min(1, dt * 6);
    }
    const hcy = Math.cos(P.hy);
    const hsy = Math.sin(P.hy);
    const neck: V3 = [C[0] + 0.05, C[1] + 0.1, 0];
    const HS = 0.8; // head scale: closer to real proportions than the old big-helmet look
    const head: V3 = [C[0] + 0.14 + lean * 0.25, C[1] + 0.8 + (moving ? 0 : Math.sin(v.t * 2.3 + p.id) * 0.03), 0];
    const hp = (dx: number, dy: number, dz: number): V3 => [head[0] + (dx * hcy - dz * hsy) * HS, head[1] + dy * HS, head[2] + (dx * hsy + dz * hcy) * HS];
    tube(neck, head, null, 0.22, 0.22, 0.22, 0.22, skin, 6);
    ball(hp(0.1, -0.06, 0), 0.5 * HS, skin);
    if (!M) g.ball(W(hp(-0.06, 0.1, 0)), 0.64 * HS * S, helmet, Math.round(10 * dq), Math.round(7 * dq), LIT);
    tube(hp(-0.62, 0.32, 0), hp(0.5, 0.56, 0), Wside(hsy, hcy), 0.17 * HS, 0.1 * HS, 0.17 * HS, 0.1 * HS, c2, 5);
    tube(hp(0.3, 0.36, 0), hp(0.78, 0.3, 0), Wside(hsy, hcy), 0.46 * HS, 0.06 * HS, 0.36 * HS, 0.05 * HS, helmet, 6);
    // back of the shell flares out over the neck
    if (!M) g.ball(W(hp(-0.28, -0.2, 0)), 0.56 * HS * S, helmet, Math.round(8 * dq), Math.round(5 * dq), LIT, 0.62);
    // ear pieces where the cage bolts on
    if (!M) for (const sd of [-1, 1]) g.ball(W(hp(0.12, -0.12, sd * 0.6)), 0.12 * HS * S, wh(rgba('#d9dde2')), 6, 4, LIT);
    const cage = rgba('#c9ced6');
    for (const yy of [0.14, -0.1, -0.34]) {
      const r = yy < -0.2 ? 0.4 : 0.52;
      let prev: V3 | null = null;
      for (let i = -2; i <= 2; i++) {
        const an = (i / 2) * 1.15;
        const q = hp(0.12 + Math.cos(an) * r, yy, Math.sin(an) * r);
        if (prev) tube(prev, q, null, 0.035, 0.035, 0.035, 0.035, cage, 4);
        prev = q;
      }
    }
    tube(hp(0.64, 0.2, 0), hp(0.5, -0.4, 0), null, 0.035, 0.035, 0.035, 0.035, cage, 4);
    tube(hp(0.1, -0.52, -0.3), hp(0.1, -0.52, 0.3), null, 0.08, 0.08, 0.08, 0.08, helmet, 5);

    // stick and arms
    mute = false;
    const AJ: V3[][] = [[], []];
    const b0 = P.b.slice() as V3;
    b0[1] += hipY - 3.05 + crouch * 0.4;
    const dn = P.d;
    const top = add(b0, sc(dn, 1.35));
    const butt = sub(b0, sc(dn, 0.55));
    const sl = p.gk ? 3.3 : 2.95;
    const hb = add(b0, sc(dn, sl));
    const hl = p.gk ? 1.3 : 1.0;
    const hwd = p.gk ? 0.72 : 0.4;
    const tip = add(hb, sc(dn, hl));
    // everybody's twig is his own: silver, black or team shaft, white or dark mesh
    const sv = (def.num * 7 + p.team) % 5;
    const shaft = p.gk ? rgba('#d9dde2') : sv < 2 ? rgba('#d9dde2') : sv < 4 ? rgba('#24262b') : c1;
    if (lift) {
      // no stick in the photo: the cup sits between his hands, handles in his gloves
      const mid = add(b0, sc(dn, 0.675));
      const cols = [rgba('#f2c230'), c1, rgba('#1c1d21'), rgba('#ecebe4'), c1, rgba('#7a5230'), rgba('#ffffff')];
      const k = 1.15;
      // hands round the belly of the bowl, so the plinth clears his helmet
      this.rigid(g, M!.m.prop_cup, [mid[0], mid[1] - 1.3 * k, mid[2]], [k, 0, 0], [0, k, 0], [0, 0, k], Wd, S, [p.x, jump + st * 0.5 + sideLift, p.y], cols);
    } else {
    tube(butt, hb, null, 0.075, 0.075, 0.075, 0.075, shaft, 6);
    ball(butt, 0.1, dark);
    // head of the stick: two rails, a scoop across the top, mesh between
    const flat = norm(cross(dn, [dn[1], -dn[0], 0.3]));
    const gear = p.team === 0 && !p.gk && this.head.hc ? this.head : null;
    const hc = gear ? rgba(gear.hc) : lum3(c2) < 0.25 ? rgba('#e9e9e9') : c2;
    const tl = add(tip, sc(flat, -hwd));
    const trr = add(tip, sc(flat, hwd));
    const ml = add(add(hb, sc(dn, hl * 0.55)), sc(flat, -hwd * 0.85));
    const mr = add(add(hb, sc(dn, hl * 0.55)), sc(flat, hwd * 0.85));
    const mesh = rgba(gear ? gear.mesh : '#d6d6cf');
    if (M) {
      // modelled head: open face turned toward the player's front
      let Zf = norm(cross(flat, dn));
      let Xf = flat;
      if (Zf[0] < 0) {
        Zf = sc(Zf, -1);
        Xf = sc(Xf, -1);
      }
      const k = p.gk ? 1.3 : 1;
      this.rigid(g, M.m.stick, hb, sc(Xf, hwd / 0.4), sc(dn, hl), sc(Zf, k), Wd, S, [p.x, jump + st * 0.5 + sideLift, p.y], [...Array(14).fill(hc), hc, wh(gear ? mesh : rgba(!p.gk && def.num % 4 === 1 ? '#34363c' : '#ecebe4'))], -1, STICK_MAT);
    } else {
      for (const [a, b] of [[hb, ml], [ml, tl], [hb, mr], [mr, trr], [tl, trr]] as [V3, V3][]) tube(a, b, null, 0.065, 0.065, 0.065, 0.065, hc, 4);
      g.quad(W(hb), W(ml), W(tl), W(tip), mesh, LIT);
      g.quad(W(hb), W(tip), W(trr), W(mr), mesh, LIT);
    }
    }
    this.pocket[p.id] = W(add(hb, sc(dn, hl * 0.6)));
    const arm = (sh0: V3, hand: V3, sgn: number) => {
      // the shoulder rides up and in as the arm goes over his head, so the sleeve doesn't crease under it
      const up = Math.max(0, Math.min(1, (hand[1] - sh0[1] - 0.5) / 1.4));
      const sh: V3 = up ? [sh0[0], sh0[1] + 0.24 * up, sh0[2] - 0.1 * up * Math.sign(sh0[2])] : sh0;
      const el = ik(sh, hand, 1.32, 1.28, [-0.3, -1, sgn * 0.7]);
      if (M) {
        AJ[sh0 === shL ? 0 : 1] = [sh, el, hand];
        return;
      }
      const ar = p.gk ? 1.4 : 1;
      tube(sh, el, null, 0.29 * ar, 0.29 * ar, 0.245 * ar, 0.245 * ar, c1, 8);
      tube(mix(sh, el, 0.72), el, null, 0.26 * ar, 0.26 * ar, 0.255 * ar, 0.255 * ar, c2, 8);
      ball(el, 0.255 * ar, c2);
      if (p.gk) tube(el, mix(el, hand, 0.6), null, 0.36, 0.36, 0.32, 0.32, c1, 8);
      const wr = mix(el, hand, 0.55);
      tube(el, wr, null, 0.22, 0.22, 0.18, 0.18, skin, 8);
      tube(wr, hand, null, 0.27, 0.27, 0.3, 0.3, glove, 8);
      // padded cuff with a trim ring, then the fist
      tube(mix(wr, hand, 0.05), mix(wr, hand, 0.22), null, 0.285, 0.285, 0.29, 0.29, c1, 8);
      ball(hand, 0.31, glove);
    };
    arm(h > 0 ? shR : shL, top, h);
    // the lower hand lets go of the stick for some celebrations
    if (P.free > 0.01 && this.freeAt[p.id]) {
      const f = this.freeAt[p.id].slice() as V3;
      f[1] += hipY - 3.05 + crouch * 0.4;
      arm(h > 0 ? shL : shR, mix(b0, f, P.free), -h);
    } else arm(h > 0 ? shL : shR, b0, -h);
    if (M) {
      const sock2 = sock;
      const cols: RGBA[] = [skin, c1, c2, shorts, sock2, shoe, sole, glove, helmet, wh(rgba('#d3d7dd')), pad, dark, c1, c1, wh(rgba(armGuard(def) || SKINS[def.look.skin % 6]))];
      const bend = (a: V3, m: V3, b: V3): V3 => {
        const dd = sub(b, a);
        const t = dot(sub(m, a), dd) / (dot(dd, dd) || 1);
        return sub(m, add(a, sc(dd, t)));
      };
      const Z0: V3 = [0, 0, 1];
      const neckJ: V3 = [C[0] + 0.05, C[1] + 0.1, 0];
      const cur: [V3, V3, V3][] = [
        [[0, hipY, 0], [0.01, hipY + 0.15, 0], Z0],
        [waist, C, side],
        [neckJ, head, [-hsy, 0, hcy]],
      ];
      for (const k of [0, 1]) cur.push([LJ[k][0], LJ[k][1], bend(LJ[k][0], LJ[k][1], LJ[k][2])]);
      for (const k of [0, 1]) cur.push([LJ[k][1], LJ[k][2], bend(LJ[k][0], LJ[k][1], LJ[k][2])]);
      for (const k of [0, 1]) cur.push([LJ[k][2], add(LJ[k][2], [0.5, -0.32, 0]), Z0]);
      for (const k of [0, 1]) cur.push([AJ[k][0], AJ[k][1], bend(AJ[k][0], AJ[k][1], AJ[k][2])]);
      for (const k of [0, 1]) cur.push([AJ[k][1], AJ[k][2], bend(AJ[k][0], AJ[k][1], AJ[k][2])]);
      const O: V3 = [p.x, jump + st * 0.5 + sideLift, p.y];
      const hi = M.m[p.gk ? 'gk_hi' : 'sk_hi'];
      const big = dq > 1.4 && this.hiN < 3 && !g.full(hi.nv + 6000, hi.ni + 16000);
      if (big) this.hiN++;
      const body = big ? hi : M.m[p.gk ? 'gk_lo' : 'sk_lo'];
      const rest = p.gk ? M.restGk : M.rest;
      this.skin(g, M, body, rest, cur, Wd, S, O, cols, [(p.id % 4) / 4, Math.floor(p.id / 4) / 4]);
      // far players get the light helmet and shoes: the cage wires and stitching are sub-pixel up there anyway
      const far = !big && dq < 1.2;
      const lid = p.gk && M.m.helm_gk ? (far && M.m.helm_gk_lo) || M.m.helm_gk : (far && M.m.helm_lo) || M.m.helm;
      this.skin(g, M, lid, M.rest, cur, Wd, S, O, cols);
      if (big && !p.gk && M.m.face) this.skin(g, M, M.m.face, M.rest, cur, Wd, S, O, faceCols(SKINS[def.look.skin % 6], hairCol(def.num, def.look.skin), def.num, def.look.skin % 6), [0, 0], FACE_MAT);
      const hs = def.look.hair | 0;
      if (hs && !far) {
        // flow out the back of the lid, and a beard behind the cage
        const hcol = [hairCol(def.num, def.look.skin)];
        this.skin(g, M, M.m[hs === 2 ? 'hair_long' : 'hair_short'], M.rest, cur, Wd, S, O, hcol, [0, 0], HAIR_MAT);
        if (hs === 3) this.skin(g, M, M.m.hair_beard, M.rest, cur, Wd, S, O, hcol, [0, 0], HAIR_MAT);
      }
      const sh = p.gk ? 'shoes_gk' : 'shoes_sk';
      this.skin(g, M, (dq < 1.4 && M.m[sh + '_lo']) || M.m[sh], rest, cur, Wd, S, O, cols);
    }
    // oversized and self-lit from up in the stands so you never lose it; close up it's just a ball
    if (has) g.ball(this.pocket[p.id], (nearCam ? 0.25 : 0.48) * S, v.s.gold ? rgba(GOLD) : grit ? rgba('#ffb020') : rgba('#fbfbf6'), nearCam ? 14 : 8, nearCam ? 9 : 5, nearCam && !v.s.gold && !grit ? LIT : UNLIT);
    {
      // grounding: a touch of occlusion toward the feet, so bodies don't look pasted on
      const base = S * 6.2;
      for (let i = v0; i < g.nv; i++) {
        const o = i * FL;
        const hgt = Math.max(0, Math.min(1, g.v[o + 1] / base));
        g.v[o + 13] *= 0.62 + 0.38 * Math.sqrt(hgt);
      }
    }
    const hot = !!s.P?.[p.id]?.hot;
    if ((grit || hot) && Math.random() < (hot && !grit ? 0.35 : 0.6)) this.fx.ember(p.x, p.y, 1 + Math.random() * 4);
  }

  /** Rotation about the vertical for a player or prop facing `face` (sim radians). */
  private yaw(face: number) {
    const cf = Math.cos(face);
    const sf = Math.sin(face);
    return (l: V3): V3 => [l[0] * cf - l[2] * sf, l[1], l[0] * sf + l[2] * cf];
  }

  /** Kit colours in the skinned meshes' zone order. */
  private kitCols(team: number, skinHex: string, helmetHex?: string, armHex?: string): RGBA[] {
    const kit = this.kits[team];
    const c1 = rgba(kit.c1);
    const c2 = rgba(kit.c2);
    const sock = c2[0] + c2[1] + c2[2] > 1.2 ? c2 : rgba('#f1f1f1');
    return [rgba(skinHex), c1, c2, rgba(kit.shorts), sock, rgba('#1b1c20'), rgba('#c9c9c4'), c2, rgba(helmetHex || kit.c1), rgba('#d3d7dd'), rgba('#ecebe6'), rgba('#16171a'), c1, c1, rgba(armHex || skinHex)];
  }

  /**
   * A player sat down: on the bench or serving time in the box. Elbows on the knees, stick stood up
   * between the feet. `lean` tips him forward (0 sitting back, 1 hunched).
   */
  private seated(g: Geo, M: PlayerModels, cols: RGBA[], x: number, y: number, face: number, S: number, lean: number, h: number, look: number, tile: [number, number], lo: boolean, hair = 0, hcol: RGBA = rgba(HAIRS[0])) {
    const Wd = this.yaw(face);
    const O: V3 = [x, 0, y];
    const bend = (a: V3, m: V3, b: V3): V3 => {
      const dd = sub(b, a);
      const t = dot(sub(m, a), dd) / (dot(dd, dd) || 1);
      return sub(m, add(a, sc(dd, t)));
    };
    const hipY = 1.78;
    const Z0: V3 = [0, 0, 1];
    const C: V3 = [0.12 + lean * 0.55, hipY + 1.95 - lean * 0.2, 0];
    const waist: V3 = [0.01, hipY + 0.15, 0];
    const neck: V3 = [C[0] + 0.06 + lean * 0.06, C[1] + 0.1, 0];
    const head: V3 = [neck[0] + 0.12 + lean * 0.1, neck[1] + 0.68, Math.sin(look) * 0.08];
    const cur: [V3, V3, V3][] = [
      [[0, hipY, 0], [0.01, hipY + 0.15, 0], Z0],
      [waist, C, [0, 0, 1]],
      [neck, head, [-Math.sin(look), 0, Math.cos(look)]],
    ];
    const L: V3[][] = [];
    for (const sd of [-1, 1]) {
      const hip: V3 = [0, hipY - 0.05, sd * 0.36];
      const knee: V3 = [1.7, hipY + 0.05, sd * 0.46];
      const ank: V3 = [1.85 - lean * 0.15, -0.1 + 0.11, sd * 0.44];
      L.push([hip, knee, ank]);
    }
    for (const k of [0, 1]) cur.push([L[k][0], L[k][1], bend(L[k][0], L[k][1], L[k][2])]);
    for (const k of [0, 1]) cur.push([L[k][1], L[k][2], bend(L[k][0], L[k][1], L[k][2])]);
    for (const k of [0, 1]) cur.push([L[k][2], add(L[k][2], [0.5, -0.32, 0]), Z0]);
    // stick stood on its butt end between the feet, both gloves on the shaft
    const butt: V3 = [2.0, -0.05, 0.05 * h];
    const hb: V3 = [1.55 - lean * 0.1, 5.4, -0.1 * h];
    const dn = norm(sub(hb, butt));
    const A: V3[][] = [];
    for (const sd of [-1, 1]) {
      const sh: V3 = [C[0] - 0.05, C[1] - 0.18, sd * 0.83];
      const hand = add(butt, sc(dn, 2.55 + (sd * h > 0 ? 0.55 : 0)));
      hand[2] += sd * 0.16;
      const el: V3 = [0.95 + lean * 0.25, hipY + 0.55 + lean * 0.1, sd * 0.88];
      A.push([sh, el, hand]);
    }
    for (const k of [0, 1]) cur.push([A[k][0], A[k][1], bend(A[k][0], A[k][1], A[k][2])]);
    for (const k of [0, 1]) cur.push([A[k][1], A[k][2], bend(A[k][0], A[k][1], A[k][2])]);
    this.skin(g, M, M.m[lo ? 'sk_lo' : 'sk_lo'], M.rest, cur, Wd, S, O, cols, tile);
    this.skin(g, M, (lo && M.m.helm_lo) || M.m.helm, M.rest, cur, Wd, S, O, cols);
    this.skin(g, M, M.m.shoes_sk_lo || M.m.shoes_sk, M.rest, cur, Wd, S, O, cols);
    if (hair) {
      this.skin(g, M, M.m[hair === 2 ? 'hair_long' : 'hair_short'], M.rest, cur, Wd, S, O, [hcol], [0, 0], HAIR_MAT);
      if (hair === 3) this.skin(g, M, M.m.hair_beard, M.rest, cur, Wd, S, O, [hcol], [0, 0], HAIR_MAT);
    }
    const W = (l: V3): V3 => {
      const q = Wd(l);
      return [x + q[0] * S, q[1] * S, y + q[2] * S];
    };
    g.tube(W(butt), W(hb), null, 0.075 * S, 0.075 * S, 0.075 * S, 0.075 * S, rgba('#d9dde2'), 6, false, LIT);
    let X = norm(cross(dn, [0, 0, 1]));
    let Z = norm(cross(X, dn));
    if (Z[0] < 0) {
      Z = sc(Z, -1);
      X = sc(X, -1);
    }
    const hc = cols[2][0] + cols[2][1] + cols[2][2] < 0.75 ? rgba('#e9e9e9') : cols[2];
    this.rigid(g, M.m.stick, hb, X, dn, Z, Wd, S, O, [...Array(14).fill(hc), hc, rgba('#ecebe4')], -1, STICK_MAT);
  }

  /** A rigid prop on the floor at (x, y), its local x pointing along `face`. */
  private prop(g: Geo, mesh: SkinMesh | undefined, x: number, y: number, face: number, cols: RGBA[], k = 1, glow = -1, z = 0) {
    if (!mesh) return;
    this.rigid(g, mesh, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], this.yaw(face), k, [x, z, y], cols, glow);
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

  private restRef = new Map<object, V3[]>();
  /** Pose a Blender mesh on the figure's joints: each bone maps its rest frame onto the live one. */
  private skin(g: Geo, M: PlayerModels, mesh: SkinMesh, rest: Record<string, [V3, V3]>, cur: [V3, V3, V3][], Wd: (l: V3) => V3, S: number, O: V3, cols: RGBA[], tile: [number, number] = [0, 0], mat: number[] = BODY_MAT) {
    if (!mesh || g.full(mesh.nv, mesh.ni)) return;
    const order = M.order;
    let rr = this.restRef.get(rest);
    if (!rr) {
      const bend = (a: V3, m: V3, b: V3): V3 => {
        const dd = sub(b, a);
        const t = dot(sub(m, a), dd) / (dot(dd, dd) || 1);
        return sub(m, add(a, sc(dd, t)));
      };
      rr = order.map((n) => {
        const sd = n.slice(-1);
        if (n.startsWith('thigh') || n.startsWith('shin')) return bend(rest['thigh' + sd][0], rest['thigh' + sd][1], rest['shin' + sd][1]);
        if (n.startsWith('uarm') || n.startsWith('farm')) return bend(rest['uarm' + sd][0], rest['uarm' + sd][1], rest['farm' + sd][1]);
        return [0, 0, 1] as V3;
      });
      this.restRef.set(rest, rr);
    }
    const perp = (y: V3): V3 => (Math.abs(y[1]) < 0.9 ? norm(cross(y, [0, 1, 0])) : norm(cross(y, [1, 0, 0])));
    const rx = Wd([1, 0, 0]);
    const ry = Wd([0, 1, 0]);
    const rz = Wd([0, 0, 1]);
    const bm = this.bm;
    for (let k = 0; k < order.length; k++) {
      const [h0, t0] = rest[order[k]];
      const [h1, t1, r1] = cur[k];
      const d0 = sub(t0, h0);
      const d1 = sub(t1, h1);
      const L0 = len(d0) || 1;
      const L1 = len(d1) || 1;
      const y0 = sc(d0, 1 / L0);
      const y1 = sc(d1, 1 / L1);
      const r0 = rr[k];
      let z0 = sub(r0, sc(y0, dot(r0, y0)));
      z0 = len(z0) > 1e-4 ? norm(z0) : perp(y0);
      let z1 = sub(r1, sc(y1, dot(r1, y1)));
      z1 = len(z1) > 1e-4 ? norm(z1) : perp(y1);
      const x0 = cross(y0, z0);
      const x1 = cross(y1, z1);
      const s = L1 / L0;
      const o = k * 21;
      for (let j = 0; j < 3; j++) {
        const l0 = x1[0] * x0[j] + y1[0] * y0[j] * s + z1[0] * z0[j];
        const l1 = x1[1] * x0[j] + y1[1] * y0[j] * s + z1[1] * z0[j];
        const l2 = x1[2] * x0[j] + y1[2] * y0[j] * s + z1[2] * z0[j];
        const n0 = x1[0] * x0[j] + y1[0] * y0[j] + z1[0] * z0[j];
        const n1 = x1[1] * x0[j] + y1[1] * y0[j] + z1[1] * z0[j];
        const n2 = x1[2] * x0[j] + y1[2] * y0[j] + z1[2] * z0[j];
        for (let i = 0; i < 3; i++) {
          bm[o + i * 3 + j] = S * (rx[i] * l0 + ry[i] * l1 + rz[i] * l2);
          bm[o + 12 + i * 3 + j] = rx[i] * n0 + ry[i] * n1 + rz[i] * n2;
        }
      }
      const wh1 = Wd(h1);
      for (let i = 0; i < 3; i++) bm[o + 9 + i] = S * wh1[i] + O[i] - (bm[o + i * 3] * h0[0] + bm[o + i * 3 + 1] * h0[1] + bm[o + i * 3 + 2] * h0[2]);
    }
    this.emit(g, mesh, cols, tile, -1, mat);
  }

  /** A rigid model placed by a frame in player-local space: o + X*x + Y*y + Z*z. */
  private rigid(g: Geo, mesh: SkinMesh, o: V3, X: V3, Y: V3, Z: V3, Wd: (l: V3) => V3, S: number, O: V3, cols: RGBA[], glow = -1, mat: number[] = PROP_MAT) {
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
    this.emit(g, mesh, cols, [0, 0], glow, mat);
  }

  /** `glow`: a zone that gives off light (lamp glass). `mat`: what each zone is made of. */
  private emit(g: Geo, mesh: SkinMesh, cols: RGBA[], tile: [number, number], glow: number, mat: number[]) {
    const bm = this.bm;
    const base = g.nv;
    const V = g.v;
    const { pos, nrm, b0, b1, w, zone, ao } = mesh;
    for (let i = 0; i < mesh.nv; i++) {
      const px = pos[i * 3];
      const py = pos[i * 3 + 1];
      const pz = pos[i * 3 + 2];
      const nx = nrm[i * 3];
      const ny = nrm[i * 3 + 1];
      const nz = nrm[i * 3 + 2];
      const a = b0[i] * 21;
      const wa = w[i];
      let X = bm[a] * px + bm[a + 1] * py + bm[a + 2] * pz + bm[a + 9];
      let Y = bm[a + 3] * px + bm[a + 4] * py + bm[a + 5] * pz + bm[a + 10];
      let Zz = bm[a + 6] * px + bm[a + 7] * py + bm[a + 8] * pz + bm[a + 11];
      let NX = bm[a + 12] * nx + bm[a + 13] * ny + bm[a + 14] * nz;
      let NY = bm[a + 15] * nx + bm[a + 16] * ny + bm[a + 17] * nz;
      let NZ = bm[a + 18] * nx + bm[a + 19] * ny + bm[a + 20] * nz;
      if (wa < 0.999) {
        const c = b1[i] * 21;
        const wb = 1 - wa;
        X = X * wa + (bm[c] * px + bm[c + 1] * py + bm[c + 2] * pz + bm[c + 9]) * wb;
        Y = Y * wa + (bm[c + 3] * px + bm[c + 4] * py + bm[c + 5] * pz + bm[c + 10]) * wb;
        Zz = Zz * wa + (bm[c + 6] * px + bm[c + 7] * py + bm[c + 8] * pz + bm[c + 11]) * wb;
        NX = NX * wa + (bm[c + 12] * nx + bm[c + 13] * ny + bm[c + 14] * nz) * wb;
        NY = NY * wa + (bm[c + 15] * nx + bm[c + 16] * ny + bm[c + 17] * nz) * wb;
        NZ = NZ * wa + (bm[c + 18] * nx + bm[c + 19] * ny + bm[c + 20] * nz) * wb;
      }
      const nl = 1 / (Math.sqrt(NX * NX + NY * NY + NZ * NZ) || 1);
      const zi = zone[i];
      const col = cols[zi];
      const o = (base + i) * FL;
      V[o] = X;
      V[o + 1] = Y;
      V[o + 2] = Zz;
      V[o + 3] = NX * nl;
      V[o + 4] = NY * nl;
      V[o + 5] = NZ * nl;
      if (zi === 12 || zi === 13) {
        // number decal: shader reads u >= 2 as "paint the atlas over the colour"
        V[o + 6] = 2 + tile[0] + mesh.uv[i * 2] * 0.25;
        V[o + 7] = tile[1] + mesh.uv[i * 2 + 1] * 0.25;
      } else {
        V[o + 6] = -1;
        V[o + 7] = -1;
      }
      V[o + 8] = col[0];
      V[o + 9] = col[1];
      V[o + 10] = col[2];
      V[o + 11] = col[3];
      V[o + 12] = zi === glow ? GLOW : mat[zi] ?? LIT;
      V[o + 13] = ao[i];
      // rest-pose position, for folds that stay put on the cloth as he moves
      V[o + 14] = pz + px * 0.7;
      V[o + 15] = py;
    }
    g.nv += mesh.nv;
    const I = g.i;
    for (let j = 0; j < mesh.ni; j++) I[g.ni + j] = base + mesh.idx[j];
    g.ni += mesh.ni;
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

  private ring(g: Geo, x: number, y: number, r0: number, r1: number, col: RGBA, a0 = 0, a1 = Math.PI * 2) {
    const n = 28;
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
  studio(p: RP, v: RView, w: number, h: number, close: boolean) {
    const gl = this.gl;
    const g = this.gDyn;
    g.reset();
    this.hiN = 0;
    this.W = w;
    this.H = h;
    const def = this.teams[p.team].roster[p.id % 6];
    const S = 1.2 * def.look.build * (p.gk ? 1.08 : 1);
    const ty = close ? 5.0 * S : 4.0 * S;
    const dist = close ? 16 : 23;
    this.look = [0, ty, 0];
    this.eye = [Math.cos(0.15) * dist, ty + (close ? 0.6 : 1.6), Math.sin(0.15) * dist];
    this.vp = mmul(perspective(0.42, w / h, 1, 200), lookAt(this.eye, this.look, [0, 1, 0]));
    this.figure(g, p, v, 0);
    gl.upload(this.dyn, g);
    const k1 = rgba(this.kits[p.team].c1);
    gl.begin(this.vp, studioLight([k1[0] ** 2.2, k1[1] ** 2.2, k1[2] ** 2.2]), { t: v.t, hype: 0, clear: [0, 0, 0], clearA: 0, eye: this.eye });
    gl.rim(1);
    gl.draw(this.dyn);
    gl.rim(0);
  }

  draw(v: RView, dt: number, ex: Extra) {
    const gl = this.gl;
    if (gl.lost) return;
    const g = this.gDyn;
    g.reset();
    this.hiN = 0;
    const gh = this.gGhost;
    gh.reset();
    // bodies right under the lens in the follow cameras go see-through, so they don't wall off the play
    const follow = v.mode === 0 || v.mode === 1 || v.mode === 4;
    const close = v.mode === 2 || v.mode === 3;
    const star = v.s.lastScorer;
    this.men = v.P;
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
    for (const p of v.P) {
      let want = 1;
      if ((follow || close) && !this.camOverride && p.id !== ex.ctrl && p.id !== ex.passTo && p.id !== v.ball.owner && p.st !== PS.BOX && !(close && p.id === star)) {
        const q = this.project(p.x, p.y, 3, this.prj);
        if (q[2] > 0) {
          const big = (q[2] * 6) / this.H; // body height as a share of the screen
          const low = q[1] / this.H;
          if (follow) want = 1 - Math.max(0, Math.min(1, (big - 0.1) / 0.07)) * Math.max(0, Math.min(1, (low - 0.7) / 0.12)) * 0.5;
          else {
            // low replay / goal cameras: only a man standing in the way fades, and then he really goes
            let cover = big > 1.6 ? 1 : 0;
            for (const [sx, sk] of seen) if (q[2] > sk * 1.12) cover = Math.max(cover, 1 - Math.max(0, Math.min(1, (Math.abs(q[0] - sx) / q[2] - 1.3) / 0.7)));
            want = 1 - Math.max(0, Math.min(1, (big - 0.3) / 0.15)) * cover * 0.74;
          }
        }
      }
      const a = (this.ghA[p.id] ??= 1);
      this.ghA[p.id] = a + (want - a) * Math.min(1, dt * 8);
      if (this.ghA[p.id] < 0.97 && !gh.full(6000, 18000)) {
        const v0 = gh.nv;
        this.figure(gh, p, v, dt);
        const al = this.ghA[p.id];
        for (let i = v0; i < gh.nv; i++) gh.v[i * FL + 11] *= al;
      } else this.figure(g, p, v, dt);
    }
    gl.upload(this.ghostB, gh);
    const b = v.ball;
    if (b.mode !== BM.HELD) g.ball(G(b.x, b.y, Math.max(0.42, b.z)), 0.5, v.s.gold ? rgba(GOLD) : b.hot ? rgba('#ffb020') : rgba('#f7f7f2'), 8, 5, b.hot || v.s.gold ? UNLIT : LIT);
    gl.upload(this.dyn, g);

    const r = this.gRing;
    r.reset();
    {
      // straight-down shadow under a ball in the air: reads height on lobs and bounces
      const bb = v.ball;
      if (bb.mode !== BM.HELD && bb.z > 0.5) {
        const hz = Math.min(1, bb.z / 14);
        this.blob(r, bb.x, bb.y, 0.95 + hz * 0.5, 0.5 * (1 - hz * 0.6));
      }
      // a gold ball (3 ON 3) throws a warm halo wherever it goes, so you can follow it from anywhere
      if (v.s.gold) {
        const pu = 0.5 + 0.5 * Math.sin(v.t * 7);
        this.ring(r, bb.x, bb.y, 0.9, 1.7 + pu * 0.5, rgba(GOLD, 0.35 + pu * 0.2));
      }
    }
    for (const p of v.P) {
      if (p.st === PS.BOX) continue;
      this.blob(r, p.x, p.y, 2.6, 0.42);
      if (v.s.gritT[p.team] > 0) {
        const rg = !!v.s.rage?.[p.team];
        const pu = 0.5 + 0.5 * Math.sin(v.t * (rg ? 14 : 10) + p.id);
        this.ring(r, p.x, p.y, 2.0, 3.2 + pu * 0.6, rgba(rg ? '#ff1e3c' : '#ff7a1a', 0.35 + pu * 0.25));
        if (rg) this.ring(r, p.x, p.y, 3.6 + pu * 0.8, 4.0 + pu * 0.9, rgba('#ffe14a', 0.25 + pu * 0.3));
      }
      const c = rgba(this.kits[p.team].c1, 0.75);
      this.ring(r, p.x, p.y, 1.75, 2.1, c);
      // signature trait at work: a ring in its colour, like a badge lighting up
      const sp = v.replay ? null : v.s.P[p.id];
      if (sp?.tr && traitLive(v.s, sp)) {
        const pu = 0.5 + 0.5 * Math.sin(v.t * 12 + p.id);
        this.ring(r, p.x, p.y, 2.2, 2.55 + pu * 0.25, rgba(TRAITS[sp.tr].color, 0.6 + pu * 0.35));
      }
    }
    if (ex.ctrl >= 0 && v.P[ex.ctrl]) {
      const p = v.P[ex.ctrl];
      const pulse = 1 + Math.sin(v.t * 8) * 0.05;
      this.ring(r, p.x, p.y, 2.35 * pulse, 2.95 * pulse, [1, 1, 1, 0.95]);
      this.ring(r, p.x, p.y, 3.05 * pulse, 3.4 * pulse, rgba(p.stam > 0.25 ? '#ffe14a' : '#ff4a3a', 0.95), -Math.PI * p.stam, Math.PI * p.stam);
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
      this.ring(r, p.x, p.y, 2.3, 2.8, rgba('#3cf0ff', 0.9));
    }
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
      if (on) {
        const a = v.t * 9;
        const tip = G(lx - sd * 30, Math.sin(a) * 26, 10.1 + Math.cos(a) * 8);
        r.tube(G(lx, 0, 10.1), tip, null, 0.6, 0.6, 6, 6, [1, 0.25, 0.12, 0.35 * Math.min(1, rip * 2)], 8, false, UNLIT, [1, 0.25, 0.12, 0]);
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
    const mapped = gl.castShadows(this.li.L, lo, hi, [this.casters, this.dyn, this.ghostB]);
    // close cameras get a shallow focus, like a long lens at floor level
    gl.dof = close ? { at: Math.max(12, Math.hypot(this.look[0] - this.eye[0], this.look[1] - this.eye[1], this.look[2] - this.eye[2])), k: v.mode === 3 ? 34 : 24 } : { at: 60, k: 0 };
    gl.begin(this.vp, this.li, { t: v.t, hype: this.fx.hype, eye: this.eye });
    for (const s of this.statics) gl.draw(s);
    const gloss = this.refl ? GLOSS[this.arena.surface] : 0;
    if (gloss > 0) gl.glossFloor(this.floorB, [[this.boardB, 14], [this.signB, 60], [this.casters, 9], [this.topB, 24], [this.dyn, 7.5]], gloss);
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
    if (this.ghostB.n) gl.ghost(this.ghostB);
    gl.rim(0);
    gl.draw(this.signB);
    gl.draw(this.netB, true);
    gl.draw(this.hazeB, true, false, true);
    gl.draw(this.glassB, true, true);
    gl.end();
  }
}
