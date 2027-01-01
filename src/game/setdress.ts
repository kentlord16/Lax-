// What stands round each floor, past the boards. The pieces are built in Blender (tools/blender/street.py ->
// public/models/set.bin); where they go, what colour they are and what moves is all here, and the paint is in setart.ts.
// A set goes up when its pack has arrived, over the plain scenery the scene starts with. Sim coordinates throughout:
// x along the floor, y across it, z up. The game camera looks up +x, so the corners behind that net get the best of it.
import { CORNER, HL, HW } from '../sim/types';
import type { Arena } from './arenas';
import { BACK, Batch, FL, GL3, GLOSS, GLOW, Geo, LIT, M4, METAL, RGBA, UNLIT, V3, cross, mul, norm, rgba, sub } from './gl3';
import { SkinMesh, loadModels } from './models';
import * as Art from './setart';
import { Cell, Foot, GX, GY, Rnd, UV } from './setart';

type Pack = Record<string, SkinMesh>;
let got: Promise<Pack | null> | null = null;
let have: Pack | null = null;
/** The pieces, fetched once. Null where they can't be had. */
export const getSet = () => (got ??= loadModels('models/set.bin').then((m) => (have = m?.m ?? null)));
export const peekSet = () => have;

const PI = Math.PI;
const G = (x: number, y: number, z = 0): V3 => [x, z, y];
const deg = (d: number) => (d * PI) / 180;

/** Flat ground with a hole in it: as it comes, the floor's own shape and a foot less all round (half as long, half as wide, how round).
 *  There's never ground under the floor. It'd be painting the same dots twice on every phone, and with the two a hair apart
 *  one of them (Android's emulator) has shown the one underneath, in patches. */
export function skirt(g: Geo, [x0, y0, x1, y1]: number[], z: number, c: RGBA, uv?: (x: number, y: number) => number[], [a, b, r] = [HL - 1, HW - 1, CORNER - 1]) {
  const X = [x0, -a, r - a, a - r, a, x1];
  const Y = [y0, -b, r - b, b - r, b, y1];
  const v = (x: number, y: number) => {
    const [s, t] = uv ? uv(x, y) : [-1, -1];
    return g.vert(G(x, y, z), [0, 1, 0], s, t, c, LIT);
  };
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const [sx, sy] = [i - 2, j - 2];
      if (i % 4 && j % 4) {
        // (all there is in here is what's behind the boards where they go round the corners)
        if (!sx || !sy || !r) continue;
        const k = v(sx * a, sy * b);
        for (let n = 0, was = k; n <= 8; n++) {
          const p = v(sx * (a - r + r * Math.cos((n * PI) / 16)), sy * (b - r + r * Math.sin((n * PI) / 16)));
          if (n) g.tri(k, was, p);
          was = p;
        }
      } else if (X[i] < X[i + 1] && Y[j] < Y[j + 1]) {
        const o = v(X[i], Y[j]);
        v(X[i + 1], Y[j]);
        v(X[i + 1], Y[j + 1]);
        v(X[i], Y[j + 1]);
        g.tri(o, o + 1, o + 2);
        g.tri(o, o + 2, o + 3);
      }
    }
}

/** What each zone of a piece is made of. In this order in the pack. */
export const ZONES = ['a', 'b', 'c', 'metal', 'dark', 'glass', 'warm', 'cool', 'red', 'wood', 'stone', 'white', 'leaf', 'snow', 'rub', 'd'] as const;
export type Pal = Partial<Record<(typeof ZONES)[number], string>>;
export const PAL: Record<(typeof ZONES)[number], string> = {
  a: '#8a3b2a', b: '#2f5f7a', c: '#c9c2b4', metal: '#9aa0a8', dark: '#1a1b1f', glass: '#1a2530', warm: '#ffc878', cool: '#8fd0ff',
  red: '#ff2a1a', wood: '#7a5636', stone: '#8d867a', white: '#e4e1d8', leaf: '#234f3a', snow: '#eef4f8', rub: '#141416', d: '#c9a45a',
};
export const SHINE = [GLOSS, GLOSS, LIT, METAL, LIT, GLOSS, GLOW, GLOW, GLOW, LIT, LIT, LIT, LIT, LIT, LIT, LIT];
const DULL = [LIT, LIT, ...SHINE.slice(2)];
/** Pieces that are paint, not brick. */
const PAINTED = new Set(['car', 'pickup', 'truck', 'fork', 'can', 'bar_can', 'crane', 'train', 'vend', 'heli', 'tractor', 'snowman', 'skip']);
/** Pieces whose lamps are whole windows: those shouldn't glare. */
const ROOMS: Record<string, number> = { tenement: 0.7, corner: 0.75, works: 0.6, cabin: 0.9, truck: 1.5, bar_can: 1.1, train: 1.1, vend: 0.9, ship: 0.9 };

interface Opt extends Pal {
  k?: number;
  z?: number;
  /** How bright its lamps are, against the usual. */
  lit?: number;
  /** Doesn't darken the ground it's on. */
  up?: boolean;
}
interface Item {
  m: SkinMesh;
  x: number;
  y: number;
  z: number;
  f: number;
  K: number;
  cols: RGBA[];
  mats: number[];
}

/** Something that goes by now and then. */
export interface Mover {
  b: Batch;
  /** The light it throws ahead of it, added on. */
  beam: Batch | null;
  /** Where it is, or false while it's out of sight. */
  at: (t: number, m: M4) => boolean;
  /** Its lamps, on it. */
  lamps: { p: V3; r: number; c: V3 }[];
  m: M4;
  on: boolean;
}
export interface Stage {
  key: string;
  gen: number;
  chunks: { b: Batch; lo: V3; hi: V3 }[];
  plain: Batch;
  signs: Batch;
  ground: Batch;
  water: Batch | null;
  /** Puddles, polish, shine and roughness of the ground (as Light's wet, shin, ks, bump). */
  wet: [number, number, number, number];
  haze: Batch;
  movers: Mover[];
  /** Lamps seen head on, and what blinks. */
  flares: { p: V3; r: number; c: V3; blink?: number; ph: number; joy?: boolean }[];
  /** Where light jumps on the ground when somebody scores: headlights, mostly. */
  jumps: { x: number; y: number; r: number; hex: string }[];
  /** Party lights. */
  bulbs: { p: V3; c: V3 }[];
  /** Chimneys, grates, fryers. */
  vents: { p: V3; r: number; c: V3; h: number; ph: number }[];
  tex: WebGLTexture[];
  batches: Batch[];
}

/** People who've found somewhere better to sit than the bleachers: where, and which way they're looking. */
export type Perch = [x: number, y: number, z: number, face: number];

// ---------------------------------------------------------------- light on the ground

/** Light spilled where the set stands, as so many times the key light: x, y, half sizes, turn, colour. */
export type Pool = [x: number, y: number, rx: number, ry: number, turn: number, c: V3];

const CARS: [number, number, number][] = [[122, -43, 150], [114.5, -55, 128], [103, -63.5, 108]];
const beamOf = ([x, y, d]: [number, number, number], len: number, w: number, c: V3): Pool => [x + Math.cos(deg(d)) * (9 + len), y + Math.sin(deg(d)) * (9 + len), len, w, deg(d), c];

export const POOLS: Record<string, Pool[]> = {
  lot: [
    ...CARS.map((c) => beamOf(c, 26, 8, [0.62, 0.52, 0.34])),
    [110, 41, 22, 18, 0.6, [0.9, 0.58, 0.26]], [122, 52, 16, 16, 0, [0.4, 0.26, 0.12]],
    [153, -62, 20, 24, 0, [0.6, 0.4, 0.2]], [153, 0, 20, 24, 0, [0.6, 0.4, 0.2]], [153, 62, 20, 24, 0, [0.6, 0.4, 0.2]],
    [172, -31, 18, 22, 0, [0.5, 0.34, 0.18]], [172, 31, 18, 22, 0, [0.5, 0.34, 0.18]],
    [70, 95, 30, 14, 0, [0.4, 0.28, 0.14]], [70, -95, 30, 14, 0, [0.4, 0.28, 0.14]], [-60, 95, 30, 14, 0, [0.4, 0.28, 0.14]], [-60, -95, 30, 14, 0, [0.4, 0.28, 0.14]],
    [180, 0, 12, 110, 0, [0.25, 0.18, 0.1]],
  ],
  docks: [
    [112, 42, 24, 20, 0.6, [1.3, 0.8, 0.36]], [124, 52, 18, 18, 0, [0.6, 0.36, 0.16]],
    [112, -56, 30, 30, 0, [0.95, 0.62, 0.32]], [140, -60, 24, 34, 0, [0.7, 0.5, 0.3]], [146, 0, 22, 40, 0, [0.6, 0.44, 0.28]], [146, 70, 26, 30, 0, [0.9, 0.56, 0.24]],
    [70, 80, 40, 18, 0, [0.8, 0.5, 0.22]], [70, -80, 40, 18, 0, [0.8, 0.5, 0.22]], [-60, 80, 46, 18, 0, [0.7, 0.44, 0.2]], [-60, -80, 46, 18, 0, [0.7, 0.44, 0.2]],
    [-124, 0, 24, 60, 0, [0.6, 0.4, 0.2]], [178, 0, 26, 100, 0, [0.5, 0.42, 0.34]],
  ],
  frost: [[111, 44, 16, 13, 0.6, [0.3, 0.17, 0.05]], beamOf([120, -54, 146], 22, 7, [0.26, 0.2, 0.1])],
  subway: [
    [122, -46, 22, 26, 0, [0.7, 0.8, 0.62]], [122, 46, 22, 26, 0, [0.7, 0.8, 0.62]], [176, 0, 18, 80, 0, [1.1, 1.2, 0.95]], [150, 0, 14, 80, 0, [0.6, 0.6, 0.45]],
    [0, 72, 130, 14, 0, [0.6, 0.68, 0.54]], [0, -72, 130, 14, 0, [0.6, 0.68, 0.54]], [-124, 0, 24, 70, 0, [0.6, 0.68, 0.54]],
  ],
  roof: [
    [130, -62, 26, 26, 0, [0.3, 0.75, 0.95]], [114, 52, 20, 18, 0, [0.85, 0.55, 0.3]], [150, 0, 20, 60, 0, [0.75, 0.16, 0.5]],
    [40, 84, 110, 14, 0, [0.12, 0.5, 0.65]], [40, -84, 110, 14, 0, [0.6, 0.14, 0.4]], [-120, 0, 22, 70, 0, [0.4, 0.2, 0.5]],
  ],
  barn: [
    [112, 52, 24, 18, 0, [0.7, 0.46, 0.2]], beamOf([118, -52, 146], 24, 8, [0.7, 0.5, 0.24]), [118, -50, 20, 18, 0, [0.5, 0.33, 0.15]], [140, 0, 14, 60, 0, [0.5, 0.34, 0.16]],
    [0, 74, 140, 12, 0, [0.4, 0.27, 0.12]], [0, -74, 140, 12, 0, [0.4, 0.27, 0.12]], [-124, 0, 24, 60, 0, [0.4, 0.27, 0.12]],
  ],
};

// ---------------------------------------------------------------- putting it up

const turnTo = (m: M4, f: number, x: number, y: number, z: number) => {
  const c = Math.cos(f);
  const s = Math.sin(f);
  m.set([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, z, y, 1]);
};

/** Points of a piece near the ground, for the shade under it. */
const feetOf = new WeakMap<SkinMesh, [number, number, number, number, number]>();
function foot(m: SkinMesh, K: number) {
  let f = feetOf.get(m);
  if (!f) {
    f = [1e9, -1e9, 1e9, -1e9, 0];
    for (let i = 0; i < m.nv; i++) {
      const [x, y, z] = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
      f[4] = Math.max(f[4], y);
      if (y * K > 2.6) continue;
      f = [Math.min(f[0], x), Math.max(f[1], x), Math.min(f[2], z), Math.max(f[3], z), f[4]];
    }
    feetOf.set(m, f);
  }
  return f;
}

/** Straight into the buffer: turned, scaled, coloured. */
export function lay(g: Geo, q: Item) {
  const { m, x, y, z, K, cols, mats } = q;
  if (g.full(m.nv, m.ni)) return;
  const c = Math.cos(q.f);
  const s = Math.sin(q.f);
  const base = g.nv;
  const V = g.v;
  for (let i = 0, o = base * FL; i < m.nv; i++, o += FL) {
    const px = m.pos[i * 3];
    const pz = m.pos[i * 3 + 2];
    const nx = m.nrm[i * 3];
    const nz = m.nrm[i * 3 + 2];
    const zi = m.zone[i];
    const col = cols[zi];
    V[o] = x + K * (px * c - pz * s);
    V[o + 1] = z + K * m.pos[i * 3 + 1];
    V[o + 2] = y + K * (px * s + pz * c);
    V[o + 3] = nx * c - nz * s;
    V[o + 4] = m.nrm[i * 3 + 1];
    V[o + 5] = nx * s + nz * c;
    V[o + 6] = V[o + 7] = -1;
    V[o + 8] = col[0];
    V[o + 9] = col[1];
    V[o + 10] = col[2];
    V[o + 11] = 1;
    V[o + 12] = mats[zi];
    V[o + 13] = m.ao[i];
  }
  g.nv += m.nv;
  for (let j = 0; j < m.ni; j++) g.i[g.ni + j] = base + m.idx[j];
  g.ni += m.ni;
}

class Dresser {
  items: Item[] = [];
  feet: Foot[] = [];
  /** Plain shapes, painted ones, and light in the air. */
  g = new Geo(12000, 36000);
  s = new Geo(6000, 18000);
  hz = new Geo(3000, 9000);
  movers: { items: Item[]; beam: (g: Geo) => void; at: Mover['at']; lamps: Mover['lamps'] }[] = [];
  /** Flat ground out to the haze, under the painted bit. */
  base = true;
  flares: Stage['flares'] = [];
  vents: Stage['vents'] = [];
  bulbs: Stage['bulbs'] = [];
  jumps: Stage['jumps'] = [];
  /** Flat roofs, seen from above. */
  tar = '#2b2522';
  cells: Record<string, Cell> = {};
  uv: Record<string, UV> = {};
  /** The painted bit: from, to, how high. The first's the one the floor's in the middle of. */
  ground: [number, number, number, number, number][] = [[-GX, -GY, GX, GY, -0.05]];
  water: [number, number, number, number, number] | null = null;
  wet: Stage['wet'] = [0.25, 16, 0.04, 0.5];
  /** Pictures wait for the sheet to be painted: they need to know where on it they are. */
  private later: (() => void)[] = [];

  constructor(
    public a: Arena,
    private pack: Pack,
    public glow: number,
    public R: Rnd,
    /** 0 on a phone that's struggling. */
    public q: number,
  ) {}

  /** A colour that comes out `k` bright once the place's glow has been at it. */
  lamp(hex: string, k: number): RGBA {
    const c = rgba(hex);
    const f = (k / this.glow) ** (1 / 2.2);
    return [c[0] * f, c[1] * f, c[2] * f, 1];
  }
  /** Of these, one. */
  any = <T>(l: T[]): T => l[Math.floor(this.R() * l.length)];

  make(name: string, x: number, y: number, f = 0, o: Opt = {}): Item | null {
    const m = this.pack[name];
    if (!m) return null;
    const lit = (o.lit ?? 1) * (ROOMS[name] ?? 5);
    const cols = ZONES.map((z, i) => (i >= 6 && i <= 8 ? this.lamp(o[z] ?? PAL[z], lit) : rgba(o[z] ?? PAL[z])));
    return { m, x, y, z: o.z ?? 0, f, K: (m.k ?? 1) * (o.k ?? 1), cols, mats: PAINTED.has(name) ? SHINE : DULL };
  }
  put(name: string, x: number, y: number, f = 0, o: Opt = {}): Item | null {
    const it = this.make(name, x, y, f, o);
    if (!it) return null;
    this.items.push(it);
    if (!o.up && !(o.z && o.z > 0.5)) {
      const [x0, x1, y0, y1, h] = foot(it.m, it.K);
      if (x1 > x0) {
        const [cx, cy] = this.at(it, ((x0 + x1) / 2) * it.K, 0, ((y0 + y1) / 2) * it.K);
        this.feet.push({ x: cx, y: cy, a: f, hx: ((x1 - x0) / 2) * it.K, hy: ((y1 - y0) / 2) * it.K, h: h * it.K });
      }
    }
    return it;
  }
  /** A point on a piece (its own x, up, side, in feet) in the world: x, y, z. */
  at(it: Item, lx: number, up: number, lz: number): [number, number, number] {
    const c = Math.cos(it.f);
    const s = Math.sin(it.f);
    return [it.x + lx * c - lz * s, it.y + lx * s + lz * c, it.z + up];
  }

  /** A picture stood up: middle of its foot, size, which way it faces. */
  card(cell: string, x: number, y: number, z: number, w: number, h: number, f: number, o: { flag?: number; tint?: RGBA; both?: boolean } = {}) {
    this.later.push(() => {
      const uv = this.uv[cell];
      if (!uv || this.s.full(8, 12)) return;
      const rx = (Math.sin(f) * w) / 2;
      const ry = (-Math.cos(f) * w) / 2;
      const n: V3 = [Math.cos(f), 0, Math.sin(f)];
      const c = o.tint || [1, 1, 1, 1];
      this.s.quad(G(x - rx, y - ry, z + h), G(x + rx, y + ry, z + h), G(x + rx, y + ry, z), G(x - rx, y - ry, z), c, o.flag ?? UNLIT, uv, n);
      const [bx, by] = [x - n[0] * 0.08, y - n[2] * 0.08];
      if (o.both) this.s.quad(G(bx + rx, by + ry, z + h), G(bx - rx, by - ry, z + h), G(bx - rx, by - ry, z), G(bx + rx, by + ry, z), c, o.flag ?? UNLIT, uv, [-n[0], 0, -n[2]]);
    });
  }
  /** The same, on the front, side or back of a piece. */
  tag(it: Item | null, cell: string, lx: number, up: number, lz: number, w: number, h: number, turn = 0, o: { flag?: number; tint?: RGBA } = {}) {
    if (!it) return;
    const [x, y, z] = this.at(it, lx, up - h / 2, lz);
    this.card(cell, x, y, z, w, h, it.f + turn, o);
  }
  /** A box with a picture on each side that can be seen from the floor. `end` for the short sides. */
  block(cell: string, x: number, y: number, z: number, lx: number, ly: number, h: number, f = 0, tint: RGBA = [1, 1, 1, 1], flag = BACK, end = cell, roof = 0.5) {
    for (const [k, n, w, c] of [[0, lx / 2, ly, end], [1, ly / 2, lx, cell], [2, lx / 2, ly, end], [3, ly / 2, lx, cell]] as [number, number, number, string][]) {
      const d = f + (k * PI) / 2;
      const px = x + Math.cos(d) * n;
      const py = y + Math.sin(d) * n;
      if (Math.cos(d) * px + Math.sin(d) * py > 0) continue;
      this.card(c, px, py, z, w, h, d, { flag, tint: mul(tint, k % 2 ? 1 : 0.82) });
    }
    if (roof > 0) {
      const c = Math.cos(f);
      const s = Math.sin(f);
      const P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => G(x + (i * lx * c - j * ly * s) / 2, y + (i * lx * s + j * ly * c) / 2, z + h));
      this.g.quad(P[0], P[1], P[2], P[3], flag === BACK ? mul(rgba(this.tar), roof * 2) : mul(tint, roof), flag, undefined, [0, 1, 0]);
    }
  }
  box(x: number, y: number, z0: number, z1: number, hx: number, hy: number, col: string, flag = LIT) {
    this.g.abox(G(x, y, (z0 + z1) / 2), hx, (z1 - z0) / 2, hy, rgba(col), flag);
  }

  flare(p: [number, number, number], r: number, hex: string, k = 1, blink?: number, joy = false) {
    const c = rgba(hex);
    this.flares.push({ p: G(...p), r, c: [c[0] ** 2.2 * k, c[1] ** 2.2 * k, c[2] ** 2.2 * k], blink, ph: this.flares.length * 0.37, joy });
  }
  vent(p: [number, number, number], r: number, c: V3, h = 16) {
    this.vents.push({ p: G(...p), r, c, h, ph: this.vents.length * 0.41 });
  }
  /** A shaft of light through the dust. */
  beam(p: [number, number, number], q: [number, number, number], r0: number, r1: number, hex: string, k: number, g = this.hz) {
    const c = rgba(hex);
    if (!g.full(40, 120)) g.tube(G(...p), G(...q), null, r0, r0, r1, r1, [c[0], c[1], c[2], k], 10, false, UNLIT, [c[0], c[1], c[2], 0]);
  }

  // things made of several things

  /** A street lamp, lit. */
  post(x: number, y: number, f: number, hex = '#ffc070', k = 1) {
    const it = this.put('lamp', x, y, f, { warm: hex, lit: 1.3 });
    if (!it) return;
    const p = this.at(it, 6.5, 23.4, 0);
    this.flare(p, 6.5, hex, 1.1 * k);
    this.beam(p, [p[0], p[1], 0], 0.9, 9, hex, 0.035 * k);
  }
  /** Bulbs on a wire. */
  wire(a: [number, number, number], b: [number, number, number], n: number, sag: number, cols: string[]) {
    const P = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)];
    for (let i = 0; i < 8; i++) this.g.tube(G(...P(i / 8)), G(...P((i + 1) / 8)), null, 0.07, 0.07, 0.07, 0.07, rgba('#0c0c0e'), 3, false);
    for (let i = 1; i < n; i++) {
      const p = P(i / n);
      const hex = cols[i % cols.length];
      const o = G(p[0], p[1], p[2] - 0.45);
      if (this.g.full(60, 200)) return;
      this.g.ball(o, 0.3, this.lamp(hex, 4.5), 6, 4, GLOW);
      const c = rgba(hex);
      this.bulbs.push({ p: o, c: [c[0] ** 2.2 * 1.6, c[1] ** 2.2 * 1.6, c[2] ** 2.2 * 1.6] });
    }
  }
  /** Headlights on, pointing at the game. */
  lights(it: Item | null, up: number, side: number, nose: number, len: number, hex = '#fff0c4') {
    if (!it) return;
    for (const s of [-1, 1]) {
      const p = this.at(it, nose, up, s * side);
      const q = this.at(it, nose + len, up * 0.6, s * side * 1.7);
      this.flare(p, 4.2, hex, 1, undefined, true);
      this.beam(p, q, 0.5, 5, hex, 0.1);
    }
    const [x, y] = this.at(it, nose + 9 + len * 0.3, 0, 0);
    this.jumps.push({ x, y, r: 13, hex });
  }
  /** Towers all round, their feet at `z`; `neon` runs up the corner of every third one. */
  city(n: number, r0: number, r1: number, cells: string[], h0: number, h1: number, z: number, tint: RGBA, o: { gap?: (an: number) => boolean; neon?: string[]; wide?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const an = (i / n) * PI * 2 + this.R() * 0.12;
      const r = r0 + this.R() * (r1 - r0);
      const [w, d] = [0, 0].map(() => (40 + this.R() * 46) * (o.wide ?? 1));
      const h = h0 + this.R() * (h1 - h0);
      const f = Math.round(this.R() * 3) * 0.12;
      const cell = this.any(cells);
      const k = 0.75 + this.R() * 0.5;
      if (o.gap?.(an)) continue;
      const [x, y] = [Math.cos(an) * r * 1.25, Math.sin(an) * r];
      this.block(cell, x, y, z, w, d, h, f, mul(tint, k));
      if (!o.neon || i % 3) continue;
      const P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [x + (a * w * Math.cos(f) - b * d * Math.sin(f)) / 2, y + (a * w * Math.sin(f) + b * d * Math.cos(f)) / 2]);
      const near = P.reduce((b, p, j) => (Math.hypot(...p) < Math.hypot(...P[b]) ? j : b), 0);
      const col = this.lamp(o.neon[(i / 3) % o.neon.length | 0], 1.8);
      const t = z + h;
      const tube = (p: number[], q: number[], z0: number, z1: number) => this.g.tube(G(p[0], p[1], z0), G(q[0], q[1], z1), null, 1.1, 1.1, 1.1, 1.1, col, 4, false, GLOW);
      tube(P[near], P[near], Math.max(z, -90), t);
      for (const j of [1, 3]) tube(P[near], P[(near + j) % 4], t, t);
      if (h + z > 60) this.flare([P[near][0], P[near][1], t + 5], 13, '#ff2a1a', 1.2, 0.7);
    }
  }

  finish(gl: GL3): Omit<Stage, 'key' | 'gen'> {
    // (the plain sort starts just before the painted sort fades out)
    if (this.base) skirt(this.g, [-900, -900, 900, 900], -0.08, rgba(this.a.ground), undefined, [Math.min(GX * 0.8, this.ground[0][2] - 4), Math.min(GY * 0.8, this.ground[0][3] - 4), 0]);
    const tex: WebGLTexture[] = [];
    const batches: Batch[] = [];
    const keep = (b: Batch) => (batches.push(b), b);
    const sheet = Art.sheet(this.cells, this.q > 0 ? 1 : 0.5);
    this.uv = sheet.uv;
    for (const f of this.later) f();
    const st = gl.texture(sheet.c);
    // whatever's stood together is drawn, or not, together
    const area = (q: Item) => (q.x > HL ? 'far' : q.x < -HL ? 'near' : q.y > 0 ? 'right' : 'left');
    const by: Record<string, Item[]> = {};
    for (const q of this.items) (by[area(q)] ??= []).push(q);
    const fill = (l: Item[]) => {
      const out: Geo[] = [];
      for (let i = 0; i < l.length; ) {
        let [nv, ni, j] = [0, 0, i];
        while (j < l.length && nv + l[j].m.nv < 65000) {
          nv += l[j].m.nv;
          ni += l[j++].m.ni;
        }
        const g = new Geo(nv + 1, ni + 3);
        for (; i < j; i++) lay(g, l[i]);
        out.push(g);
      }
      return out;
    };
    const chunks: Stage['chunks'] = [];
    for (const k in by)
      for (const g of fill(by[k])) {
        const lo: V3 = [1e9, 1e9, 1e9];
        const hi: V3 = [-1e9, -1e9, -1e9];
        for (let i = 0; i < g.nv; i++)
          for (let c = 0; c < 3; c++) {
            const v = g.v[i * FL + c];
            if (v < lo[c]) lo[c] = v;
            if (v > hi[c]) hi[c] = v;
          }
        chunks.push({ b: keep(gl.batch(g)), lo, hi });
      }
    const L = this.a.id === 'lot' ? [0.27, 1.12] : this.a.id === 'frost' ? [0.4, -1.19] : [0, 0];
    const gt = gl.texture(Art.groundArt(this.a, this.R, this.feet, L as [number, number], this.q));
    tex.push(st, gt);
    const gg = new Geo(128, 240);
    for (const [i, [x0, y0, x1, y1, z]] of this.ground.entries()) {
      const u = (x: number) => (x + GX) / (GX * 2);
      const v = (y: number) => (y + GY) / (GY * 2);
      if (i) gg.quad(G(x0, y0, z), G(x1, y0, z), G(x1, y1, z), G(x0, y1, z), [1, 1, 1, 1], LIT, [u(x0), v(y0), u(x1), v(y1)], [0, 1, 0]);
      else skirt(gg, [x0, y0, x1, y1], z, [1, 1, 1, 1], (x, y) => [u(x), v(y)]);
    }
    let water: Batch | null = null;
    if (this.water) {
      const [x0, y0, x1, y1, z] = this.water;
      const wg = new Geo(8, 12);
      wg.quad(G(x0, y0, z), G(x1, y0, z), G(x1, y1, z), G(x0, y1, z), rgba('#0c1c28'), LIT, undefined, [0, 1, 0]);
      water = keep(gl.batch(wg));
    }
    const movers = this.movers.map((q): Mover => {
      const bg = new Geo(400, 1200);
      q.beam(bg);
      return { b: keep(gl.batch(fill(q.items)[0] ?? new Geo(1, 3))), beam: bg.ni ? keep(gl.batch(bg)) : null, at: q.at, lamps: q.lamps, m: new Float32Array(16), on: false };
    });
    return {
      chunks, movers, water, tex, batches, wet: this.wet, flares: this.flares, vents: this.vents, bulbs: this.bulbs, jumps: this.jumps,
      plain: keep(gl.batch(this.g)), signs: keep(gl.batch(this.s, st)), ground: keep(gl.batch(gg, gt)), haze: keep(gl.batch(this.hz)),
    };
  }
}

// ---------------------------------------------------------------- the six of them

const BRICK = ['#8a4632', '#7a3a2c', '#9a6a4a', '#6a4a44', '#a07a58', '#5f3530'];
const SHOP = ['#23473f', '#2b3a5a', '#5a2230', '#3a3a40', '#6a4a1e'];
const AWN = ['#b8322a', '#1f6a5a', '#d8a028', '#2f5fa0'];
const PAINT = ['#b3261e', '#2f5fa0', '#d8d4c8', '#1f6a5a', '#c98a1e', '#2a2c33', '#6a3a7a'];

type Plan = (d: Dresser) => void;

const PLANS: Record<string, Plan> = {
  // a corner lot at the end of the day: people have driven down, somebody's selling tacos
  lot(d) {
    const { R } = d;
    const night: RGBA = d.a.party ? [0.4, 0.38, 0.5, 1] : [1, 0.94, 0.9, 1];
    d.wet = [0.2, 14, 0.04, 0.5];
    BRICK.slice(0, 4).forEach((wall, i) => (d.cells[`b${i}`] = Art.front(R, { wall, trim: '#b8a68a', cols: 4 + (i % 2), floors: 3 + (i % 2), shop: SHOP[i], awn: AWN[i], lit: 0.4, esc: i % 2 === 0 })));
    d.cells.t0 = Art.tower(R, '#5a3444', ['#ffcf7a', '#ffe6b0'], 8, 26, 0.34);
    d.cells.t1 = Art.tower(R, '#4a2f48', ['#ffd890', '#ff9a50'], 6, 30, 0.28, true);
    d.cells.t2 = Art.tower(R, '#6a3c40', ['#ffcf7a', '#ffb45a'], 10, 22, 0.24);
    d.cells.grit = Art.grit;
    d.cells.tacos = Art.board('REBOUND TACOS', '#1c3a34', '#ffd23f', '#d9412b', 340, 112);
    d.cells.sticks = Art.board('STICKS & STRINGS', '#15161a', '#f2efe4', '#d9412b', 256, 50);
    d.cells.deli = Art.board('DELI · OPEN LATE', '#7a1a18', '#ffe9b0', '#ffd23f', 256, 50);
    d.cells.wash = Art.board('WASH + FOLD', '#1f4a7a', '#ffffff', '#8fd0ff', 256, 50);
    d.cells.mural = Art.mural(R, '#d8622a', '#2f6a8a', '#ffd23f', 'NO BLOOD NO FOUL');

    const brick = (i: number): Opt => ({ a: BRICK[i % 6], b: SHOP[i % 5], c: AWN[i % 4], d: '#6a5844', stone: '#a89a84' });
    // over the road: the block that's always been there
    d.put('tenement', 183, -57, PI, brick(0));
    const c1 = d.put('corner', 183, -89, PI, brick(1));
    d.put('works', 184, -8, PI, { ...brick(3), c: '#4a5a50', d: '#7a7468', cool: '#a8c8d0', lit: 0.7 });
    d.put('tenement', 183, 42, PI, brick(2));
    const c2 = d.put('corner', 183, 74, PI, brick(4));
    d.put('tenement', 183, 107, PI, brick(5));
    for (const c of [c1, c2]) d.tag(c, 'grit', -5.5, 49, 0, 21.4, 10.6);
    d.tag(c1, 'sticks', 0.6, 9.9, 2, 14, 2.6);
    d.tag(c2, 'deli', 0.6, 9.9, 2, 14, 2.6);
    d.card('mural', 182.4, -38.4, 1.4, 14, 13, PI, { flag: LIT });
    // round the sides
    if (d.q > 0) {
      d.put('tenement', 106, 110, -PI / 2, brick(4));
      d.put('corner', 138, 110, -PI / 2, brick(3));
      d.put('tenement', 108, -110, PI / 2, brick(1));
      const c4 = d.put('corner', 140, -110, PI / 2, brick(2));
      d.tag(c4, 'wash', 0.6, 9.9, 2, 14, 2.6);
    } else for (const s of [-1, 1]) for (const x of [106, 140]) d.block(`b${x === 106 ? 1 : 2}`, x, s * 122, 0, 34, 24, 46, 0, night);
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const w = 32 + R() * 8;
        const x = 70 - i * 38;
        d.block(`b${Math.floor(R() * 4)}`, x, s * (110 + 12), 0, w, 24, 40 + R() * 18, 0, night);
      }
    for (let i = 0; i < 5; i++) d.block(`b${i % 4}`, -176, -76 + i * 38, 0, 24, 35, 40 + R() * 18, 0, night);
    const west = (a: number) => Math.cos(a) > 0.955;
    d.city(22, 520, 760, ['t0', 't1', 't2'], 150, 420, 0, night, { gap: west, wide: 1.7 });
    d.city(18, 330, 430, ['t0', 't2'], 60, 130, 0, night, { gap: west, wide: 1.3 });
    if ((!d.a.wx || d.a.wx === 'clear' || d.a.wx === 'wind') && d.a.hr === undefined) {
      d.g.ball([1130, 290, -40], 66, d.lamp('#ffb457', d.a.party ? 1.4 : 3.4), 20, 14, GLOW);
      d.flare([1120, -40, 290], 420, '#ff9a3c', d.a.party ? 0.35 : 0.9);
    }

    // the corner by the net: three cars with their lights on it
    const cols = ['#b3261e', '#2f5fa0', '#d8a028'];
    CARS.forEach(([x, y, a], i) => {
      const it = d.put('car', x, y, deg(a), { a: cols[i], b: i ? cols[i] : '#efe8da' });
      d.lights(it, 2, 2.1, 7.9, 34);
    });
    const van = d.put('truck', 125, 50, deg(127), { a: '#1f6a5a', b: '#ffd23f', c: '#d9412b', white: '#f4efe0' });
    d.tag(van, 'tacos', -2.3, 11.7, 2.56, 8.4, 2.8, PI / 2);
    d.tag(van, 'tacos', -2.3, 11.7, 2.04, 8.4, 2.8, -PI / 2);
    if (van) {
      d.vent(d.at(van, 0.5, 13, -2), 1, [0.9, 0.86, 0.8], 15);
      d.flare(d.at(van, -2.3, 7, 5), 9, '#ffc070', 0.7);
      d.wire(d.at(van, -10.6, 11, 3.9), [70, HW + 18, 33], 15, 5, ['#ffd98a', '#ff8a5a', '#ffd98a', '#8fe0c0']);
    }
    d.put('pallets', 107, 60, 0.6, { a: '#c9442a', b: '#efe8da' });
    d.put('skip', 137, 73, deg(200), { a: '#2f5a48' });
    d.put('cones', 145, -16, PI, { a: '#e8641a', lit: 0.8 });
    d.put('pickup', 151.8, 20, PI / 2, { a: '#2a4a5a', lit: 0 });
    d.put('car', 151.8, -40, PI / 2, { a: '#e4e0d4', b: '#e4e0d4', lit: 0 });
    if (d.q > 0) {
      d.put('car', 170.4, 52, -PI / 2, { a: '#3a3d45', b: '#3a3d45', lit: 0 });
      d.put('car', 170.4, -28, -PI / 2, { a: '#7a4a2a', b: '#7a4a2a', lit: 0 });
    }
    for (const y of [-62, 0, 62]) d.post(146.4, y, 0);
    for (const y of [-31, 31]) d.post(175.6, y, PI);
    for (const x of [70, -60]) for (const s of [-1, 1]) d.post(x, s * 86.6, (s * PI) / 2, '#ffc070', 0.8);
    // the other end gets what's left
    d.put('pickup', -122, 53, deg(-28), { a: '#8a3b2a' });
    d.put('car', -120, -50, deg(30), { a: '#4a5a3a', b: '#4a5a3a', lit: 0 });
    d.put('skip', -108, -66, deg(60), { a: '#5a2f28' });

    if (d.q > 0) {
      // and life goes on
      const lane = (x: number, way: 1 | -1, T: number, off: number, v: number, a: string) => {
        const it = d.make('car', 0, 0, (way * PI) / 2, { a, b: a });
        if (!it) return;
        d.movers.push({
          items: [it],
          lamps: [-2.1, 2.1].map((s) => ({ p: G(s, way * 7.9, 2), r: 5, c: [1.6, 1.4, 0.9] })),
          beam: (g) => { for (const s of [-2.1, 2.1]) d.beam([s, way * 8, 2], [s * 1.6, way * 44, 0.6], 0.5, 6, '#fff0c4', 0.14, g); },
          at: (t, m) => {
            const y = way * (-250 + ((t + off) % T) * v);
            turnTo(m, 0, x, y, 0);
            return Math.abs(y) < 250;
          },
        });
      };
      lane(157.8, 1, 17, 3, 42, PAINT[Math.floor(R() * 3)]);
      lane(164.4, -1, 23, 11, 38, PAINT[3 + Math.floor(R() * 4)]);
    }
  },

  // the end of Pier 9: whatever came in today, and somewhere to get fed
  docks(d) {
    const { R } = d;
    d.wet = [0.52, 30, 0.05, 0.4];
    d.tar = '#0c1218';
    d.base = false;
    d.ground = [[-GX, -GY, 152, GY, -0.05]];
    d.water = [152, -900, 1100, 900, -7];
    d.g.quad(G(152, -900, 0), G(152, 900, 0), G(152, 900, -8), G(152, -900, -8), rgba('#1a1e22'), LIT, undefined, [1, 0, 0]);
    for (const [x0, y0, x1, y1] of [[-900, -900, -GX + 40, 900], [-GX, -900, 152, -GY + 24], [-GX, GY - 24, 152, 900]]) d.g.quad(G(x0, y0, -0.08), G(x1, y0, -0.08), G(x1, y1, -0.08), G(x0, y1, -0.08), rgba(d.a.ground), LIT, undefined, [0, 1, 0]);
    const names = ['HAULR', 'WRECK LINE', 'NORTHGATE', 'OX & SONS', ''];
    names.forEach((n, i) => (d.cells[`s${i}`] = Art.steel(n)));
    d.cells.end = { ...Art.steel(''), w: 80 };
    d.cells.pier = Art.board('PIER 9 FREIGHT', '#13202c', '#e8731a', '#e8731a', 420, 74);
    d.cells.grub = Art.neon('THE GALLEY', '#ff8a3a', 256, 76);
    d.cells.t0 = Art.tower(R, '#0c141c', ['#ffcf7a', '#ffe6b0'], 7, 24, 0.2);
    const cols = ['#a8442c', '#2f6480', '#3f7a4e', '#8f7a30', '#6a4680', '#b0622e', '#53606c'];
    const pile = (x: number, y: number, f: number, n: number) => {
      for (let k = 0; k < n; k++) d.block(`s${Math.floor(R() * 5)}`, x + (R() - 0.5) * 1.4, y + (R() - 0.5) * 1.4, k * 8.6, 20, 8, 8.5, f, mul(rgba(d.any(cols)), 0.7), LIT, 'end', 0.7);
    };
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const r of [0, 1]) if (R() < 0.94) pile(-136 + i * 25, s * (83 + r * 12), 0, 1 + Math.floor(R() * (2 + r)));
    for (let y = -66; y <= 66; y += 11) if (Math.abs(y) > 8) pile(-150, y, 0, 1 + Math.floor(R() * 3));
    const wh = d.put('works', -172, 0, 0, { a: '#4a5058', c: '#a8542a', d: '#3a4048', cool: '#a8d8e8' });
    d.tag(wh, 'pier', 1.6, 17, 0, 30, 5);
    // out over the water
    const boat = d.put('ship', 187, 4, PI, { z: -7, a: '#a8442c', b: '#b0622e', c: '#6a1f1c', d: '#182430', white: '#dfe4e4', wood: '#3f7a4e', stone: '#5a6066', lit: 1.4 });
    if (boat) {
      d.flare(d.at(boat, 0, 98, -62), 7, '#ff3a26', 1.4, 1.1);
      for (const z of [-69, -55]) d.flare(d.at(boat, 0, 88.6, z), 6, '#fff0c4', 1.2);
      for (let i = 0; i < 5; i++) d.flare(d.at(boat, 17.4, 27, -34 + i * 22), 4.4, '#ffd890', 1, undefined, true);
    }
    const cr = d.put('crane', 126, -78, 0, { a: '#c9661e', b: '#d8a028', c: '#2f6480', white: '#cfd4d6', lit: 0.5 });
    if (cr) {
      for (const [x, y] of [[4, 115.5], [111, 83.6], [-71, 83.6]]) d.flare(d.at(cr, x, y, 0), 8, '#ff2a1a', 1.8, 0.9);
      for (const s of [-1, 1]) {
        d.flare(d.at(cr, s * 14, 69, 0), 11, '#ffd9a0', 1.1);
        d.beam(d.at(cr, s * 14, 69, 0), d.at(cr, s * 10, 0, 8), 1.4, 20, '#ffcf90', 0.03);
      }
    }
    // the corner by the net
    const bar = d.put('bar_can', 125, 53, deg(122), { a: '#2f6480', b: '#c9501e', c: '#3f7a4e' });
    d.tag(bar, 'grub', 0, 10.2, 4.2, 13, 3.6, PI / 2);
    if (bar) {
      d.put('can', ...d.at(bar, 0.6, 0, -3).slice(0, 2) as [number, number], deg(118), { z: 8.65, a: '#a8442c' });
      d.flare(d.at(bar, 0, 6.4, 5), 11, '#ffb868', 0.8, undefined, true);
      d.jumps.push({ x: 113, y: 41, r: 15, hex: '#ffa040' });
      d.vent(d.at(bar, 7, 8.6, -2), 0.9, [0.62, 0.64, 0.68], 14);
    }
    const seat = d.put('can', 128, -46, deg(58), { a: '#3f7a4e' });
    d.put('can', 139, -62, deg(74), { a: '#8f7a30' });
    d.put('can', 139.6, -62.4, deg(70), { a: '#6a4680', z: 8.65 });
    void seat;
    d.lights(d.put('fork', 113, -58, deg(130), { a: '#d8a028', b: '#8a6a46', lit: 1 }), 5, 0.8, 1.2, 16);
    d.put('pallets', 107, 60, 2.2, { a: '#2f6480', b: '#e4e0d4' });
    d.put('can', 128, 80, 0.06, { a: '#b0622e' });
    d.put('can', 127, 90, 0, { a: '#53606c' });
    d.put('can', 127.6, 85, 0.02, { a: '#2f6480', z: 8.65 });
    for (const y of [-40, -14, 12, 38, 64, 92]) d.put('bollard', 147.2, y, 0);
    for (const y of [-26, 26]) d.post(143, y, PI, '#ffa84a', 1.2);
    d.post(118, 72, deg(-120), '#ffa84a', 1.2);
    for (const x of [64, -50]) for (const s of [-1, 1]) d.post(x, s * 68, (s * PI) / 2, '#ffa84a');
    d.put('pickup', -122, 50, deg(-20), { a: '#53606c' });
    d.put('fork', -116, -52, deg(40), { a: '#c9661e' });
    d.city(26, 700, 860, ['t0'], 60, 230, -7, [1, 1, 1, 1], { gap: (a) => Math.cos(a) < 0.3, wide: 1.6 });
  },

  // the warming hut's got a stove in it; nowhere else has
  frost(d) {
    const { R } = d;
    d.wet = [0, 8, 0.02, 0.25];
    const dusk: RGBA = d.a.party ? [0.22, 0.26, 0.42, 1] : [0.86, 0.94, 1, 1];
    d.cells.f0 = Art.forest(R, '#2c5a52', '#5f8a90', '#e4eef6');
    d.cells.f1 = Art.forest(R, '#34645c', '#6a949a', '#eef5fa');
    d.cells.hut = Art.board('WARMING HUT', '#3a2416', '#f4e8cc', '#c0392b', 256, 46, '"Permanent Marker", Impact, sans-serif');
    d.cells.soup = Art.board('SOUP $2', '#efe6d0', '#b3261e', '#3a2416', 130, 84, '"Permanent Marker", Impact, sans-serif');
    for (const [n, rx, ry, w, h, k] of [[22, 330, 250, 104, 40, 0.92], [16, 236, 176, 104, 33, 1]] as number[][])
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.3 + R() * 0.3) / n) * PI * 2;
        d.card(i % 2 ? 'f0' : 'f1', Math.cos(a) * rx, Math.sin(a) * ry, -1.5, w * (0.9 + R() * 0.2), h * (0.85 + R() * 0.35), a + PI, { tint: mul(dusk, k), flag: BACK });
      }
    // the mountains: each one a fan of facets, the left of them in the light, snow on all but a few of the low ones and haze round
    // their feet. near enough that the air between doesn't wash them out
    for (const [r, n, h0, h1] of [[480, 16, 84, 168], [405, 21, 36, 88]])
      for (let i = 0; i < n; i++) {
        const an = ((i + R() * 0.5) / n) * PI * 2;
        const [ux, uy] = [Math.cos(an), Math.sin(an)];
        const H = h0 + R() * (h1 - h0);
        const W = ((r * PI) / n) * (1.25 + R() * 0.5);
        const M = 8;
        // across it (right as you look at it), out of it toward the floor, up
        const at = (x: number, o: number, z: number): V3 => G(ux * r - uy * x - ux * o, uy * r + ux * x - uy * o, z);
        const ring = (q: number, z: number, rough: number): V3[] =>
          Array.from({ length: M + 1 }, (_, k) => {
            const t = ((k + (k && k < M ? (R() - 0.5) * 0.5 : 0)) / M) * PI;
            const g = q * W * (1 + (k % 2 ? rough : -rough) * (0.6 + R() * 0.8));
            return at(Math.cos(t) * g, Math.sin(t) * g * 0.56, z * (k % 2 ? 1.1 : 0.9));
          });
        const top = at((R() - 0.5) * W * 0.3, 0, H);
        const rows = [ring(0.36, H * 0.6, 0.2), ring(0.68, H * 0.27, 0.16), ring(1, -4, 0.06)];
        const face = (x: V3, y: V3, z: V3, rock: boolean) => {
          const q = norm(cross(sub(y, x), sub(z, x)));
          const f = q[1] < 0 ? -1 : 1;
          // (looking out at it, left is -x across it)
          const lit = Math.min(1, Math.max(0, 0.42 + f * (q[1] * 0.3 - (-uy * q[0] + ux * q[2]) * 0.72)));
          const low = 1 - (x[1] + y[1] + z[1]) / 3 / H;
          const [c0, c1] = rock ? [[0.22, 0.34, 0.48], [0.46, 0.58, 0.7]] : [[0.42, 0.56, 0.72], [1, 1, 1]];
          const c = [0, 1, 2].map((k) => (c0[k] + (c1[k] - c0[k]) * lit) * (1 - low * 0.3) + [0.68, 0.79, 0.88][k] * low * 0.3);
          const v = (o: V3) => d.g.vert(o, [0, 1, 0], -1, -1, [c[0] * dusk[0], c[1] * dusk[1], c[2] * dusk[2], 1], BACK);
          d.g.tri(v(x), v(y), v(z));
        };
        for (let k = 0; k < M; k++) {
          face(top, rows[0][k], rows[0][k + 1], false);
          for (const j of [0, 1]) {
            const bare = R() < [0.3, 0.45][j];
            face(rows[j][k], rows[j + 1][k], rows[j + 1][k + 1], bare);
            face(rows[j][k], rows[j + 1][k + 1], rows[j][k + 1], bare && R() < 0.5);
          }
        }
      }
    // the corner by the net
    const hut = d.put('cabin', 119, 47, deg(212), { a: '#b3261e', b: '#d8a028', wood: '#7a5236', stone: '#7d8288', glass: '#a8cfe0' });
    d.tag(hut, 'hut', 3.7, 8.3, 0, 11, 2.1);
    if (hut) {
      const v = d.at(hut, -7.6, 17, 4.4);
      d.vent(v, 1.3, [0.86, 0.9, 0.96], 26);
      d.flare(d.at(hut, 1.4, 6, 2.4), 5, '#ffc070', 0.9);
      const [sx, sy] = d.at(hut, 6, 0, -8.5);
      d.box(sx, sy, 0, 3.4, 0.1, 0.1, '#5a3d28');
      d.card('soup', sx - 0.2, sy - 0.1, 1.3, 3.4, 2.2, hut.f, { flag: LIT, both: true });
      for (const [lz, to] of [[8.6, [70, HW + 18, 34]], [-8.6, [112, 20, 15]]] as [number, [number, number, number]][]) d.wire(d.at(hut, 1.6, 8.6, lz), to, 13, 4, ['#ff5a4a', '#ffd25a', '#6ad08a', '#5ab4ff']);
    }
    d.put('snowman', 106, 34, deg(205), { a: '#b3261e', b: '#1a6a8a', d: '#e8761e', wood: '#4a3424' });
    d.lights(d.put('pickup', 121, -54, deg(146), { a: '#b3261e', wood: '#8a6a46', metal: '#c8ccd2' }), 2.5, 2.35, 9, 22);
    const drift = (x: number, y: number, f: number, k = 1) => d.put('drift', x, y, f, { k, up: true });
    for (const [x, y, f, k] of [[97, -62, 1.4, 0.8], [110, -68, 1.3, 1.1], [133, -38, 0.2, 1], [131, 32, 0, 0.8], [104, 58, -0.8, 1], [136, 66, 0.5, 1.4], [94, 74, 1.5, 1.2], [94, -76, 1.6, 1.2], [-114, 42, -0.7, 0.9], [-114, -44, 0.7, 1], [-132, 40, 0.3, 1.3], [-130, -30, 0, 1.2], [30, 76, 1.6, 1.1], [-34, -76, 1.5, 1.3]]) drift(x, y, f, k);
    const tree = (x: number, y: number, k: number) => d.put('pine', x, y, R() * 6, { k, leaf: R() < 0.5 ? '#2b5e4c' : '#234f42', wood: '#4a3526' });
    const near: [number, number, number][] = [[142, 44, 1], [150, 60, 1.25], [139, 74, 0.9], [118, 78, 1.1], [152, 30, 0.8], [146, -46, 1.1], [138, -66, 0.85], [154, -62, 1.3], [122, -80, 1], [158, -28, 1.1], [162, 8, 1.2], [160, 46, 1.4], [98, 90, 1.2], [96, -92, 1.1], [150, 86, 1.3], [148, -88, 1.25]];
    const more: [number, number, number][] = [[60, 88, 1], [24, 92, 1.2], [-16, 90, 0.9], [-60, 92, 1.3], [-100, 84, 1], [64, -90, 1.2], [20, -88, 0.9], [-24, -92, 1.2], [-70, -88, 1], [-108, -80, 1.2], [-136, 60, 1.2], [-142, -54, 1.1], [-150, 20, 1.3], [-146, -14, 1]];
    for (const p of d.q > 0 ? [...near, ...more] : near) tree(...p);
    d.put('pallets', -112, 58, 1, { a: '#7a5236', b: '#b3261e' });
  },

  // Line 6, last stop: there's a train every so often, and nobody gets off
  subway(d) {
    const { R } = d;
    d.wet = [0.16, 40, 0.05, 0.25];
    d.base = false;
    const [E, B, W0] = [192, 80, -172];
    d.ground = [[W0, -B, 138, B, -0.05], [138, -GY, 164, GY, -3.4], [164, -B, E, B, -0.05]];
    d.cells.wall = Art.tiles(R, 'DEPOT', [['#e8c531', '#1a1a1e', 'GRIT', 'cola'], ['#b3261e', '#f4efe0', 'LOST', '1 stick'], ['#1f4a7a', '#ffffff', 'NO BALL', 'games'], ['#efe6d0', '#2a2c33', 'WIN', 'or walk']]);
    d.cells.wall2 = Art.tiles(R, 'LINE 6', [['#1f6a5a', '#f4efe0', 'TACOS', 'exit 4'], ['#efe6d0', '#b3261e', 'BIG', 'Sal'], ['#2a2c33', '#ffd23f', 'NIGHT', 'league'], ['#d9742a', '#1a1a1e', 'OX', 'movers']]);
    d.cells.way = Art.board('6  UPTOWN & ROOFTOP', '#0c0d10', '#f4efe0', '#f25c05', 380, 60);
    const wall = (x: number, y: number, w: number, f: number, i: number, k = 1) => {
      d.card(i % 2 ? 'wall2' : 'wall', x, y, 0, w, 27, f, { flag: LIT, tint: [k, k, k, 1] });
      const [sx, sy] = [(Math.abs(Math.sin(f)) * w) / 2, (Math.abs(Math.cos(f)) * w) / 2];
      d.g.quad(G(x - sx, y - sy, 55), G(x + sx, y + sy, 55), G(x + sx, y + sy, 27), G(x - sx, y - sy, 27), rgba('#24262a'), LIT, undefined, [Math.cos(f), 0, Math.sin(f)]);
      // a pipe along it that's been dripping since it went in
      d.box(x + Math.cos(f) * 1.2, y + Math.sin(f) * 1.2, 29, 30.2, Math.max(0.6, sx), Math.max(0.6, sy), '#5a3a28');
    };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) wall(-141 + i * 62, s * B, 62, (-s * PI) / 2, i + (s > 0 ? 1 : 0));
      wall(178, s * B, 28, (-s * PI) / 2, 0);
      // where the line goes
      d.box(151, s * (B + 34), -4, 24, 14, 0.2, '#030304', UNLIT);
      for (const x of [138, 164]) d.g.quad(G(x, s * B, 24), G(x, s * (B + 34), 24), G(x, s * (B + 34), -4), G(x, s * B, -4), rgba('#101113'), LIT, undefined, [x > 150 ? -1 : 1, 0, 0]);
      d.g.quad(G(136, s * B, 55), G(166, s * B, 55), G(166, s * B, 17), G(136, s * B, 17), rgba('#2c2f33'), LIT, undefined, [0, 0, -s]);
      for (const x of [137, 165]) d.box(x, s * (B - 0.3), 0, 17.5, 1.1, 0.6, '#d2521a');
      d.box(151, s * (B - 0.4), 16.4, 18, 15, 0.6, '#d2521a');
      d.flare([151, s * (B - 1), 20], 6, s > 0 ? '#ff3a26' : '#3affa0', 1);
      for (let x = -150; x <= 126; x += 30.6) d.put('column', x, s * 66.5, 0, { a: '#d2521a', b: '#f25c05', stone: '#a8a496' });
    }
    for (let i = 0; i < 3; i++) wall(E, -53 + i * 53, 54, PI, i);
    for (let i = 0; i < 3; i++) wall(W0, -53 + i * 53, 54, 0, i + 1);
    for (const y of [-56, -28, 28, 56]) d.put('column', 172, y, 0, { a: '#d2521a', b: '#f25c05', stone: '#a8a496' });
    for (const x of [138, 164]) d.g.quad(G(x, -B, 0), G(x, B, 0), G(x, B, -3.5), G(x, -B, -3.5), rgba('#6a665a'), LIT, undefined, [x > 150 ? -1 : 1, 0, 0]);
    // the roof of it
    d.box(8, 0, 55, 57, 186, B + 2, '#17181b');
    for (let x = -160; x <= 180; x += 20) d.box(x, 0, 51.6, 55, 0.7, B, '#1f2124');
    for (const y of [-60, 60]) for (let x = -150; x <= 130; x += 28) d.g.abox(G(x, y, 50.6), 7, 0.25, 0.8, d.lamp('#e9ffe9', 4), GLOW);
    for (const y of [-50, 0, 50]) d.g.abox(G(178, y, 30), 0.7, 0.25, 9, d.lamp('#e9ffe9', 4), GLOW);
    for (let x = -200; x <= 200; x += 40) if (Math.abs(x) < 170) d.g.abox(G(x, 0, 51.3), 9, 0.25, 0.9, d.lamp('#e9ffe9', 6), GLOW);
    for (const y of [-44, 44]) {
      d.card('way', 133, y, 17, 20, 3.2, PI);
      for (const s of [-8, 8]) d.box(133.4, y + s, 20, 52, 0.1, 0.1, '#1a1b1e');
    }
    // the corners by the net
    d.put('vend', 121, 47, deg(212), { a: '#b3261e', b: '#1f4a7a' });
    d.put('skip', 108, 62, deg(-70), { a: '#4a5058' });
    d.put('pallets', 122, -46, 0.5, { a: '#d2521a', b: '#efe6d0' });
    d.put('cones', 110, -54, deg(130), { a: '#e8641a' });
    d.put('vend', -118, -48, deg(30), { a: '#1f6a5a', b: '#b3261e' });
    d.put('pallets', -114, 52, 2, { a: '#5a606a' });
    // and the 6
    const cars = [-59, 0, 59].map((y) => d.make('train', 0, y, PI / 2, { a: '#d2521a', b: '#f2c230', metal: '#a8aeb6', z: -3.4 })).filter((x): x is Item => !!x);
    if (cars.length)
      d.movers.push({
        items: d.q > 0 ? cars : cars.slice(1, 2),
        lamps: [-3, 3].map((s) => ({ p: G(s, 87.6, 1.4), r: 7, c: [1.7, 1.6, 1.2] })),
        beam: (g) => { for (const s of [-3, 3]) d.beam([s, 88, 1.4], [s * 1.5, 150, 0], 0.6, 8, '#fff6d8', 0.16, g); },
        at: (t, m) => {
          // in, stood there with its doors shut, out
          const T = 34;
          const u = (t + 26) % T;
          const e = (k: number) => 1 - (1 - k) ** 3;
          const y = u < 7 ? -330 + 330 * e(u / 7) : u < 17 ? 0 : u < 24 ? 330 * ((u - 17) / 7) ** 3 : 999;
          turnTo(m, 0, 151, y, 0);
          return y < 400;
        },
      });
  },

  // forty floors up, with the lights of everybody who isn't here
  roof(d) {
    const { R } = d;
    d.wet = [0.3, 26, 0.05, 0.5];
    d.tar = '#171029';
    d.base = false;
    const [X0, X1, Y] = [-150, 166, 98];
    d.ground = [[X0, -Y, X1, Y, -0.05]];
    const lamps = ['#ffcf8a', '#8fe8ff', '#ff8ac8', '#fff0d8'];
    d.cells.t0 = Art.tower(R, '#120d22', lamps, 8, 34, 0.42);
    d.cells.t1 = Art.tower(R, '#0e0b1c', ['#8fe8ff', '#d8f4ff'], 7, 40, 0.34, true);
    d.cells.t2 = Art.tower(R, '#180f26', ['#ffcf8a', '#ffe8c0'], 11, 30, 0.36);
    d.cells.t3 = Art.tower(R, '#0c0a18', ['#ff8ac8', '#ffcf8a'], 5, 44, 0.5, true);
    d.cells.sky = Art.neon('Sky Bar', '#ff3fa4', 256, 104, undefined, '40TH FLOOR');
    d.cells.kings = Art.neon('KINGS', '#3cf0ff', 256, 104, 'Anton, Impact, sans-serif');
    d.cells.late = Art.neon('open late', '#ffb03a', 220, 70);
    const neon = ['#ff3fa4', '#3cf0ff', '#a45cff'];
    d.city(20, 300, 420, ['t0', 't1', 't2', 't3'], 250, 440, -300, [1, 1, 1, 1], { neon });
    d.city(26, 480, 760, ['t0', 't1', 't2', 't3'], 300, 640, -300, [0.8, 0.8, 0.9, 1], { neon });
    // the edge of the roof
    const wall = '#3a3350';
    for (const s of [-1, 1]) {
      d.box(8, s * Y, -20, 3.6, 158.8, 0.9, wall);
      d.box(8, s * Y, 3.6, 4.1, 159, 1.3, '#5a5078');
      d.g.abox(G(8, s * (Y - 1.3), 3.3), 158, 0.16, 0.16, d.lamp(s > 0 ? '#3cf0ff' : '#ff3fa4', 3), GLOW);
    }
    for (const x of [X0, X1]) {
      d.box(x, 0, -20, 3.6, 0.9, Y, wall);
      d.box(x, 0, 3.6, 4.1, 1.3, Y + 0.6, '#5a5078');
    }
    d.g.abox(G(X1 - 1.3, 0, 3.3), 0.16, 0.16, Y - 1, d.lamp('#ff3fa4', 3), GLOW);
    // the corners by the net: a ride home, and the bar
    const hl = d.put('heli', 130, -62, deg(148), { a: '#e4e4ea', b: '#3a1a6a', glass: '#14202c', lit: 0.8 });
    if (hl) {
      d.flare(d.at(hl, 1.5, 2.9, 0), 4, '#ff2a1a', 1.4, 1.3);
      d.flare(d.at(hl, -20.6, 12.1, 0), 5, '#ff2a1a', 1.4, 1.3);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      const [x, y] = [130 + Math.cos(a) * 24, -62 + Math.sin(a) * 24];
      d.g.abox(G(x, y, 0.3), 0.4, 0.3, 0.4, d.lamp('#3cf0ff', 5), GLOW);
      if (i % 2) d.flare([x, y, 0.8], 2.6, '#3cf0ff', 0.8, undefined, true);
    }
    d.jumps.push({ x: 130, y: -62, r: 24, hex: '#3cf0ff' }, { x: 116, y: 50, r: 16, hex: '#ff3fa4' });
    const tw = d.put('tower', 129, 54, deg(208), { a: '#7a1a4a', wood: '#5a4238', d: '#4a4460', stone: '#6a6284', white: '#d8d4e4' });
    d.tag(tw, 'sky', 4.7, 14.6, 8, 13, 5.3);
    if (tw) {
      d.box(...(d.at(tw, 4.2, 0, 8).slice(0, 2) as [number, number]), 10, 12, 0.2, 0.2, '#1a1b1f');
      d.flare(d.at(tw, -5.6, 20, 11), 5, '#ff2a1a', 1.2, 1);
    }
    d.put('plant', 109, 63, deg(120), { a: '#a8542a', metal: '#8a86a0' });
    d.put('plant', 150, 30, PI / 2, { a: '#a8542a', metal: '#8a86a0' });
    d.put('plant', 150, -22, PI / 2, { a: '#a8542a', metal: '#8a86a0' });
    for (const y of [30, -22]) d.vent([150, y, 7.4], 1.6, [0.5, 0.36, 0.62], 14);
    for (const [x, y] of [[40, 82], [-46, 84], [10, -84], [-70, -82]]) d.put('plant', x, y, y > 0 ? 0 : PI, { a: '#7a1a4a', metal: '#8a86a0' });
    d.card('kings', X1 + 0.4, -52, 4, 40, 15, PI);
    for (const y of [-71, -33]) d.box(X1 + 1.2, y, 0, 19, 0.4, 0.4, '#1a1b1f');
    d.card('late', 110, Y - 1.2, 4.6, 16, 5, -PI / 2);
    d.wire([88, HW + 18, 26], [128, 74, 18], 10, 4, ['#ffd98a', '#ff8ac8', '#8fe8ff']);
    d.wire([88, HW + 18, 26], [150, 97, 16], 13, 5, ['#ffd98a']);
    d.wire([88, -HW - 18, 26], [150, -97, 16], 13, 5, ['#8fe8ff', '#ffd98a']);
    d.put('tower', -126, 50, deg(-20), { a: '#3a1a6a', wood: '#5a4238', d: '#4a4460', stone: '#6a6284' });
    d.put('plant', -122, -52, deg(40), { a: '#a8542a', metal: '#8a86a0' });
    d.put('pallets', -110, -64, 0.4, { a: '#7a1a4a' });
    if (d.q > 0) {
      const it = d.make('heli', 0, 0, 0, { a: '#2a2c33', b: '#b3261e', lit: 1.4 });
      if (it)
        d.movers.push({
          items: [it],
          lamps: [{ p: G(-20.6, 0, 12.1), r: 8, c: [2, 0.1, 0.05] }, { p: G(7.4, 0, 3.5), r: 7, c: [1.5, 1.7, 1.9] }],
          beam: (g) => d.beam([7.4, 0, 3.5], [70, 0, -90], 0.6, 14, '#dff4ff', 0.12, g),
          at: (t, m) => {
            const a = t * 0.16;
            turnTo(m, a + PI / 2, 90 + Math.cos(a) * 250, Math.sin(a) * 210, 74 + Math.sin(t * 0.3) * 10);
            return true;
          },
        });
    }
  },

  // where it started: hay to the rafters, and every year they won it
  barn(d) {
    d.wet = [0, 8, 0.015, 0.7];
    const [X, Y] = [152, 78];
    d.ground = [[-X, -Y, X, Y, -0.05]];
    d.cells.doors = Art.doors;
    const years = ['1931', '1938', '1947', '1948', '1956', '1963', '1971', '1984', '1999'];
    years.forEach((y, i) => (d.cells[`y${i}`] = Art.banner(y, i % 3 ? '#efe3c8' : '#b3261e', i % 3 ? '#b3261e' : '#efe3c8')));
    d.cells.home = Art.board('HOME OF THE ORIGINALS', '#2a1c12', '#efe3c8', '#b3261e', 420, 60);
    const red = { a: '#7a2a1e', wood: '#7d5a38', d: '#c9a352', white: '#e8e0cc' };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) if (d.q > 0 || i > 4) d.put('barnside', -X + 20 + i * 40, s * (Y - 0.6), (-s * PI) / 2, { ...red, up: true });
      if (!d.q) d.g.quad(G(-X, s * Y, 58), G(48, s * Y, 58), G(48, s * Y, 0), G(-X, s * Y, 0), rgba('#6a2519'), LIT, undefined, [0, 0, -s]);
      d.put('barnside', X, s * 58, PI, { ...red, up: true });
      d.put('barnside', -X, s * 58, 0, { ...red, up: true });
    }
    for (const s of [-1, 1]) {
      d.card('doors', s * (X - 0.5), 0, 0, 76, 40, s > 0 ? PI : 0, { flag: LIT });
      d.box(s * X, 0, 40, 60, 0.6, 38, '#5a241a');
      d.box(s * (X - 1), 0, 40, 42, 0.8, 40, '#7d5a38');
      d.g.abox(G(s * (X - 0.9), 0, 20), 0.1, 20, 0.34, d.lamp('#9ec4ff', 1.5), GLOW);
      d.card('home', s * (X - 1.9), 0, 43, 40, 5.6, s > 0 ? PI : 0, { flag: LIT });
      // the slope of the roof
      d.g.quad(G(-X, 0, 86), G(X, 0, 86), G(X, s * Y, 58), G(-X, s * Y, 58), rgba('#3a2618'), LIT, undefined, [0, -1, 0]);
      d.g.quad(G(s * X, -Y, 58), G(s * X, Y, 58), G(s * X, 0, 86), G(s * X, 0, 86), rgba('#4a2a1c'), LIT, undefined, [-s, 0, 0]);
    }
    for (let x = -120; x <= 120; x += 40) {
      d.put('truss', x, 0, 0, { wood: '#6a4a2e', up: true });
      for (const y of [-22, 22]) {
        d.g.tube(G(x, y, 58), G(x, y, 49), null, 0.12, 0.12, 0.12, 0.12, rgba('#1a1a1a'), 4, false);
        d.g.ball(G(x, y, 48), 1.4, d.lamp('#ffe7ad', 5), 8, 5, GLOW);
      }
    }
    years.forEach((_, i) => d.card(`y${i}`, 60 + (i % 3) * 40, (Math.floor(i / 3) - 1) * 34 + 2, 43, 8.4, 15, PI, { flag: LIT, both: true }));
    for (let i = 0; i < 6; i++) d.card(`y${i}`, -60 - (i % 2) * 40, (Math.floor(i / 2) - 1) * 34, 43, 8.4, 15, 0, { flag: LIT, both: true });
    // the corners by the net
    d.lights(d.put('tractor', 118, -52, deg(146), { a: '#b3261e', b: '#e8d8a0' }), 5.5, 1.35, 6.2, 26, '#ffe2a8');
    d.put('hay', 122, 52, deg(212), { d: '#d0aa54', wood: '#7a5636' });
    d.put('hay', 109, 62, deg(258), { d: '#c49c48', wood: '#7a5636' });
    d.put('hay', 136, -40, PI, { d: '#c49c48', wood: '#7a5636' });
    d.put('hay', -120, 50, deg(-30), { d: '#d0aa54' });
    d.put('hay', -120, -52, deg(30), { d: '#c49c48' });
    d.put('pallets', -108, -64, 1, { a: '#7a5636', b: '#b3261e' });
  },
};

/** Somewhere better than the bleachers, floor by floor. */
export const PERCHES: Record<string, Perch[]> = (() => {
  const on = (x: number, y: number, a: number, pts: [number, number, number][], turn = 0): Perch[] =>
    pts.map(([lx, lz, z]) => [x + Math.cos(deg(a)) * lx - Math.sin(deg(a)) * lz, y + Math.sin(deg(a)) * lx + Math.cos(deg(a)) * lz, z - 1.45, deg(a + turn)]);
  return {
    lot: [
      ...CARS.flatMap(([x, y, a], i) => on(x, y, a, i === 1 ? [[1.7, -1.1, 4.72], [1.7, 1.1, 4.72]] : [[1.7, i ? 0.8 : -0.9, 4.72]])),
      ...on(151.8, 20, 90, [[-5, 3.1, 3.7], [-7.4, 3.1, 3.7]], 90),
      ...on(107, 60, 34, [[1.4, 1.4, 3.1]], -160),
    ],
    docks: [
      ...on(128, -46, 58, [[-8, 4.3, 8.6], [-5.4, 4.3, 8.6], [-1.2, 4.3, 8.6], [1.4, 4.3, 8.6], [6.8, 4.3, 8.6]], 90),
      ...on(125, 53, 122, [[-7.2, 6.6, 2.72], [-3.8, 6.6, 2.72], [3, 6.6, 2.72]], 90),
    ],
    frost: [...on(121, -54, 146, [[-6, 3.3, 3.7], [-3.6, -3.3, 3.7]], 0), ...on(119, 47, 212, [[3.7, -1.8, 0.95], [3.7, 1.2, 0.95]])],
    subway: [...on(121, 47, 212, [[0.5, 6.6, 1.75], [0.5, 9, 1.75], [0.5, 11.4, 1.75]]), ...on(122, -46, 28, [[-1.6, -0.6, 3.1], [-1.6, 1.5, 3.1]], 150)],
    roof: [...on(129, 54, 208, [[4.6, 5, 10.2], [4.6, 10.6, 10.2]]), ...on(109, 63, 120, [[-4.6, 3.7, 6.4], [0.4, 3.7, 6.4], [5.4, 3.7, 6.4]], 90)],
    barn: [
      ...on(122, 52, 212, [[3.2, -4, 2.3], [3.2, 0.4, 2.3], [-0.4, -2, 4.5], [-0.4, 2.4, 4.5], [-0.6, 0.4, 6.8]]), ...on(109, 62, 258, [[3.2, -2, 2.3], [-0.4, 1.6, 4.5]]), ...on(136, -40, 180, [[3.2, -4, 2.3], [3.2, 2.4, 2.3], [-0.4, 0, 4.5]]),
      ...[-34, -26, 30, 42].map((y): Perch => [140.4, y * 1.6, 25.2 - 1.45, PI]),
    ],
  };
})();

/** The last set taken down. The next game's usually in the same place, so it waits in the wings. */
let wings: Stage | null = null;
let owner: GL3 | null = null;

export function dress(gl: GL3, a: Arena, pack: Pack, R: Rnd, glow: number, q: number): Stage | null {
  const plan = PLANS[a.id];
  if (!plan) return null;
  // (what time it is comes out of the light: only the lot has a sun of its own to put away)
  const key = `${a.id}|${a.party ? 'p' : a.hr === undefined ? '' : 'h'}|${q}`;
  if (wings && owner === gl && wings.gen === gl.gen && wings.key === key) {
    const s = wings;
    wings = null;
    return s;
  }
  const d = new Dresser(a, pack, glow, R, q);
  plan(d);
  return { ...d.finish(gl), key, gen: gl.gen };
}

export function strike(gl: GL3, s: Stage) {
  const old = wings;
  const mine = owner === gl;
  wings = s;
  owner = gl;
  if (!old || !mine || old.gen !== gl.gen) return;
  for (const b of old.batches) gl.free(b);
  for (const t of old.tex) gl.freeTex(t);
}
