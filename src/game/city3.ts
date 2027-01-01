// The city: ten blocks round a harbour, one for each crew on the Street Circuit, after dark. The shapes come out of
// Blender (tools/blender/city.py) knowing only what they're made of. Whatever can change is made here: whose colours a
// block wears, which lights are on, what the signs say, and the flags, traffic, smoke and snow.
import { dense } from '../fit';
import { CALM } from './fx';
import { type Batch, FL, GL3, GLOSS, GLOW, Geo, LIT, type Light, type M4, METAL, type RGBA, SKY, UNLIT, type V3, lookAt, mmul, norm, perspective, rgba } from './gl3';
import { glow } from './motes3';
import { peekCrew } from './crew3';

interface Head {
  zones: string[];
  meshes: { name: string; d: number; nv: number; ni: number }[];
  /** block, style, foot corner x y z, along it x z, height, columns, rows, how much of its cell each fills. */
  win: number[][];
  /** x, z, what kind, how high its bulb is (none if it's only light on the ground). */
  lamp: number[][];
  /** block, kind (0 a hoarding, 1 painted or neon), foot corner x y z, along it x z, height. */
  sign: number[][];
  /** block, x y z, size, kind (1 from a furnace). */
  smoke: number[][];
  dot: [number, number, number, string][];
  /** block, x y z, turn, width, depth. */
  court: number[][];
  /** block, the top of the pole. */
  flag: number[][];
  /** x0 x1 z0 z1, in circuit order. */
  block: number[][];
}
interface Raw {
  d: number;
  n: number;
  p: Float32Array;
  nm: Int8Array;
  z: Uint8Array;
  s: Uint8Array;
  i: Uint16Array;
}
export interface CityPack {
  h: Head;
  m: Raw[];
}

async function load(url: string): Promise<CityPack | null> {
  const r = await fetch(url);
  if (!r.ok) return null;
  const buf = await r.arrayBuffer();
  if (new DataView(buf).getUint32(0, false) !== 0x43495459) return null; // 'CITY'
  const z = new Blob([new Uint8Array(buf, 4)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(z).arrayBuffer());
  const n = new DataView(raw.buffer).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))) as Head;
  let o = 4 + n;
  const m = h.meshes.map(({ d, nv, ni }) => {
    const p = new Float32Array(nv * 3);
    for (let a = 0; a < 3; a++) {
      const lo = o + a * 2 * nv;
      for (let k = 0, at = 0; k < nv; k++) {
        at = (at + raw[lo + k] + (raw[lo + nv + k] << 8)) & 65535;
        p[k * 3 + a] = (at > 32767 ? at - 65536 : at) / 150;
      }
    }
    const nm = new Int8Array(nv * 3);
    for (let a = 0; a < 3; a++) for (let k = 0, q = o + (6 + a) * nv; k < nv; k++) nm[k * 3 + a] = raw[q + k];
    const zn = raw.slice(o + 9 * nv, o + 10 * nv);
    const s = raw.slice(o + 10 * nv, o + 11 * nv);
    const i = new Uint16Array(ni);
    const b = o + 11 * nv;
    for (let k = 0, at = 0; k < ni; k++) i[k] = at = (at + raw[b + k] + (raw[b + ni + k] << 8)) & 65535;
    o = b + ni * 2;
    return { d, n: nv, p, nm, z: zn, s, i };
  });
  return { h, m };
}

let got: Promise<CityPack | null> | null = null;
let have: CityPack | null = null;
/** The city if it's already here. */
export const cityNow = () => have;
/** The city, fetched once. Null where it can't be had (no file, or a browser too old to unpack it). */
export function getCity(): Promise<CityPack | null> {
  if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
  return (got ??= load('models/city.bin')
    .catch(() => null)
    .then((p) => {
      have = p;
      if (!p) got = null;
      return p;
    }));
}

// ---------------------------------------------------------------- how it looks

/** One block as it stands: who runs it, the floor they play on, and what it is to you. */
export interface BlockLook {
  c1: string;
  c2: string;
  name: string;
  abbr: string;
  floor: string;
  line: string;
  st: 'yours' | 'next' | 'locked';
}

const PAL: Record<string, string> = {
  road: '#3b3e47', walk: '#686b74', wall: '#8d4a39', wall2: '#a5654a', wall3: '#6d4a44', roof: '#41444f', trim: '#bdb7aa', metal: '#99a1ab', dark: '#24262c',
  wood: '#8a5f3c', green: '#4d7a3c', green2: '#3c6630', snow: '#e6f0fb', line: '#e9e6d8', glass: '#2f4a66', lamp: '#ffe2a8', red: '#d8452f', stone: '#8c8a86',
  boxA: '#cc4a30', boxB: '#2f74b8', boxC: '#e3a42c', boxD: '#3f9460', hull: '#234a70', pale: '#dcdad2', leaf: '#4f8040', pine: '#2f5f48', hay: '#cda348', sand: '#c8b282', fire: '#ff5a2a', tarp: '#3d7fa6',
};
/** What each neighbourhood's built of. */
const OWN: Record<string, string>[] = [
  { wall: '#96503c', wall2: '#b0704c', wall3: '#7c5850' },
  { wall: '#cc8c62', wall2: '#7ea9ae', wall3: '#bd6d57', pale: '#ebe3d2' },
  { wall: '#56758f', wall2: '#7f8b96', stone: '#80838a' },
  { wood: '#845432', stone: '#8d97a4' },
  { wall: '#934435', wall2: '#713a33', metal: '#7f8790' },
  { wall: '#cf9c40', wall2: '#30847e', wall3: '#ba4d3c', pale: '#eadcbd' },
  { wall: '#806d5a', wall2: '#97846d', wall3: '#6a5c50' },
  { wall3: '#9a93a6', glass: '#33456f', pale: '#d8d3e6' },
  { pale: '#e8e0cf' },
  { glass: '#1a1b24', stone: '#3f4049', dark: '#191a20' },
];
const SHINE: Record<string, number> = { glass: GLOSS, metal: METAL, hull: GLOSS, lamp: GLOW, fire: GLOW, boxA: LIT };

const SUNK = 5; // how bright the lights go (see Light.glow)

/** The night: a warm glow left along the horizon, blue everywhere the lamps don't reach. */
const NIGHT: Light = {
  L: norm([-0.52, 0.7, 0.5]), sun: [2.9, 2.8, 2.7], sky: [0.17, 0.21, 0.46], gnd: [0.13, 0.07, 0.08],
  r1: norm([0.62, 0.25, -0.74]), r1c: [0.55, 0.16, 0.34], r2: norm([-0.8, 0.2, -0.4]), r2c: [0.05, 0.22, 0.42],
  lamps: [[356, 101, -700], [356, 101, -700], [200, 2100, -1500], [200, 2100, -1500], [-900, 260, -900], [900, 300, -900]], lampC: [0.42, 0.27, 0.27],
  fog: [0.15, 0.07, 0.17], top: [0.008, 0.012, 0.05], fogR: [300, 1500, 0.0006],
  exp: 1.12, lift: [0.012, 0.0, 0.03], gain: [1.03, 1, 1.02], con: 0.34, sat: 1.16, bloom: 0.3, glow: SUNK,
  wet: 1.4, shin: 60, ks: 0.05, bump: 0.5, low: [0.095, 0.14, 0.28, 0.085],
};

const lum = (c: RGBA) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const vivid = (c: RGBA) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) + 0.25 * Math.max(c[0], c[1], c[2]);
/** Whichever of a crew's colours makes the better light. */
export function neonOf(c1: string, c2: string): string {
  const a = rgba(c1);
  const b = rgba(c2);
  const c = vivid(a) >= vivid(b) ? a : b;
  const m = Math.max(c[0], c[1], c[2], 0.05);
  const v = [c[0], c[1], c[2]].map((q) => Math.round(255 * Math.min(1, (q / m) * 0.96 + 0.04)));
  return '#' + v.map((q) => q.toString(16).padStart(2, '0')).join('');
}
/** A light `k` times brighter than white (0 off). */
function lit(c: string | RGBA, k: number, a = 1): RGBA {
  const q = typeof c === 'string' ? rgba(c) : c;
  const f = Math.pow(Math.min(1, k / SUNK), 1 / 2.2);
  return [q[0] * f, q[1] * f, q[2] * f, a];
}
/** Nobody's home. */
function dull(c: RGBA): RGBA {
  const l = lum(c);
  return [(c[0] * 0.55 + l * 0.45) * 0.72, (c[1] * 0.55 + l * 0.45) * 0.76, (c[2] * 0.55 + l * 0.45) * 0.88, c[3]];
}
function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- where it's seen from

/** Look at `c` from `d` away: `yaw` 0 is from the harbour, `el` how high. `sx` slides the picture across (-1..1). */
export interface Pose {
  c: V3;
  yaw: number;
  el: number;
  d: number;
  f: number;
  sx: number;
  sy: number;
}
const DEG = Math.PI / 180;
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mx = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

/** The best look at each block: x y z to look at, how far off, how high up, which way round. */
const SPOT: [number, number, number, number, number, number][] = [
  [-84, 5, 34, 80, 27, 7],
  [-29, 5, 36, 72, 28, -6],
  [80, 7, 44, 92, 26, -8],
  [79, 6, -42, 94, 38, -36],
  [80, 10, 0, 92, 31, 8],
  [17, 6, 31, 74, 27, 20],
  [-85, 3, -5, 86, 46, 27],
  [-29, 17, -4, 112, 24, -8],
  [-62, 6, -44, 96, 36, -27],
  [17, 25, -24, 132, 20, 14],
];
/** How tall each block stands, for tapping on it. */
const TALL = [14, 8, 17, 14, 22, 13, 10, 32, 12, 42];

const HALF: [number, number] = [150, 92]; // what the light map covers (see GL3)
const GRD = 1.38;

interface Car {
  lane: number;
  s: number;
  v: number;
  c: RGBA;
}
/** x z x z, the height, one way or both. */
const LANES: number[][] = [
  [-114, 13.1, -3, 13.1, 1.2], [-3, 10.9, -114, 10.9, 1.2], [-114, -22.9, -3, -22.9, 1.2], [-3, -25.1, -114, -25.1, 1.2],
  [-52.9, 54, -52.9, -22, 1.2], [-55.1, -22, -55.1, 54, 1.2], [-2.9, 54, -2.9, -64, 1.2], [-5.1, -64, -5.1, 54, 1.2],
  [-104, 53.4, 28, 53.4, 1.2], [48, 17.9, 112, 17.9, 1.2], [112, 16.1, 48, 16.1, 1.2], [112, -19.9, 48, -19.9, 1.2],
  [-118, 25.6, -206, 25.6, 7.9], [-206, 22.4, -118, 22.4, 7.9], [-118, 25.6, -206, 25.6, 7.9], [-206, 22.4, -118, 22.4, 7.9],
];

interface Bit {
  p: V3;
  v: V3;
  c: V3;
  life: number;
  max: number;
  w: number;
}

export class City {
  t = 0;
  /** CSS pixels. */
  W = 1;
  H = 1;
  /** Called after each picture, to put the labels where they belong. */
  onFrame: ((dt: number) => void) | null = null;
  /** The block with the curtain of light round it, if any, and in what colour. */
  mark = -1;
  markC = '#ffe14a';
  /** A shaft of light going up from it. */
  beam = -1;
  /** The block somebody's trying to take: a red one, and it won't keep still. */
  alarm = -1;
  /** Extra light over the whole picture, dying away. */
  flash = 0;
  private flashC: V3 = [1, 1, 1];
  private li: Light = { ...NIGHT };
  private blk: Batch[] = [];
  private raw: Raw[] = [];
  private lits: { b: Batch; n: number; on: number; to: number }[] = [];
  private glassB!: Batch;
  private skyB!: Batch;
  private farB!: Batch;
  private hazeB!: Batch;
  private duskB!: Batch;
  private wallT: WebGLTexture | null = null;
  /** The red lights on the far towers. */
  private tips: V3[] = [];
  private waterB!: Batch;
  private signB!: Batch;
  private flagB!: Batch;
  private dynB!: Batch;
  private fxB!: Batch;
  private tex: WebGLTexture | null = null;
  private moonB!: Batch;
  private moonT: WebGLTexture | null = null;
  private tmp: Geo;
  private gDyn = new Geo(6000, 12000);
  private gFx = new Geo(3000, 9000);
  private gFlag = new Geo(1200, 3600);
  private flagUV: number[][] = [];
  private cars: Car[] = [];
  private bits: Bit[] = [];
  private rings: { x: number; z: number; r: number; k: number; c: string }[] = [];
  private from: Pose;
  private to: Pose;
  /** Where the picture's taken from now. */
  pose: Pose;
  private fk = 1;
  private fT = 1;
  private hump = 0;
  private sway = [0, 0];
  private push = [0, 0];
  held = false;
  eye: V3 = [0, 0, 0];
  private vp: M4 = new Float32Array(16);
  private shAt: number[] = [];
  private raf = 0;
  private last = 0;
  private slow = 0;
  private long = 0;
  private avg = 16;
  private was: [number, number];
  private k: number;
  private dead = false;
  /** What this phone turned out to manage, for next time. */
  private static keep = { q: 2, k: 1 };

  constructor(
    private g: GL3,
    private pack: CityPack,
    public look: BlockLook[],
    private under: HTMLCanvasElement,
    scale = 1,
  ) {
    this.was = [g.near, g.far];
    this.k = Math.min(scale, City.keep.k);
    g.q = Math.min(g.q, City.keep.q);
    this.tmp = new Geo(Math.max(16000, ...pack.m.map((m) => m.n)), Math.max(48000, ...pack.m.map((m) => m.i.length)));
    this.pose = this.from = this.to = this.wide();
    this.build();
    const r = dice(5);
    const C = ['#c8472f', '#2f6fb0', '#e0a02c', '#dcdad2', '#3a3d45', '#8f98a3', '#3f8f5c'];
    LANES.forEach((l, lane) => {
      const L = Math.hypot(l[2] - l[0], l[3] - l[1]);
      const n = Math.max(1, Math.round(L / (l[4] > 5 ? 20 : 34)));
      for (let i = 0; i < n; i++) this.cars.push({ lane, s: ((i + r() * 0.7) / n) * L, v: 7 + r() * 5, c: rgba(C[Math.floor(r() * C.length)]) });
    });
  }

  // ------------------------------------------------------------ making it

  /** Everything the card holds (made again if the browser takes the context away). */
  private build() {
    const { g, pack, tmp } = this;
    this.raw = pack.m;
    this.shAt = [];
    this.blk = pack.m.map((m) => {
      this.fill(m);
      return g.batch(tmp, null, false);
    });
    this.lits = this.look.map((q, d) => {
      this.fillLit(d);
      const n = tmp.ni / 6;
      return { b: g.batch(tmp, null, false), n, on: onOf(q), to: onOf(q) };
    });
    tmp.reset();
    for (const w of pack.h.win) eachWin(w, 0.045, (a, b, c, d, n) => tmp.quad(a, b, c, d, [0.09, 0.12, 0.2, 1], GLOSS, undefined, n));
    this.glassB = g.batch(tmp, null, false);
    // the water, out to where the haze takes it
    tmp.reset();
    const N = 14;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x0 = -900 + (1800 * i) / N;
        const z0 = -900 + (1500 * j) / N;
        tmp.quad([x0, 0, z0 + 1500 / N], [x0 + 1800 / N, 0, z0 + 1500 / N], [x0 + 1800 / N, 0, z0], [x0, 0, z0], rgba('#134a72'), LIT, undefined, [0, 1, 0]);
      }
    this.waterB = g.batch(tmp, null, false);
    this.skyB = this.dome();
    this.shore();
    this.moon();
    this.signB = g.batch(tmp, null, false);
    this.flagB = g.batch(this.gFlag, null, true);
    this.signs();
    this.gDyn.reset();
    this.dynB = g.batch(this.gDyn, null, true);
    this.gFx.reset();
    this.fxB = g.batch(this.gFx, null, true);
    this.lamps();
  }

  private dome(): Batch {
    const g = this.tmp;
    g.reset();
    const R = 1700;
    const n = 32;
    const w: RGBA = [1, 1, 1, 1];
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < n; i++) {
        const P = (a: number, e: number): V3 => [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R - 30, Math.sin(a) * Math.cos(e) * R];
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        const e0 = (j / 7) * 1.5 - 0.06;
        const e1 = ((j + 1) / 7) * 1.5 - 0.06;
        g.quad(P(a0, e0), P(a1, e0), P(a1, e1), P(a0, e1), w, SKY, undefined, [0, 0, 0]);
      }
    return this.g.batch(g, null, false);
  }

  /** Other people's windows, a quarter of the sheet to each kind of place: offices, flats, somewhere tall with its stairs lit, nobody much. */
  private facades(): WebGLTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d')!;
    const r = dice(31);
    for (let k = 0; k < 4; k++) {
      x.fillStyle = ['#14131f', '#1a121c', '#111221', '#150f19'][k];
      x.fillRect(k * 128, 0, 128, 512);
      for (let j = 0; j < 32; j++) {
        const late = r() < 0.34; // (somebody's working late on this floor)
        for (let i = 0; i < 16; i++) {
          if (!(k === 0 ? r() < (late ? 0.88 : 0.16) : k === 1 ? r() < 0.27 : k === 2 ? i % 5 === 2 || r() < 0.12 : r() < 0.1)) continue;
          const v = 0.2 + r() * 0.2;
          const q = k === 0 || r() < 0.24 ? [158, 184, 255] : [255, 182, 118];
          x.fillStyle = `rgb(${q.map((n) => Math.round(n * v)).join()})`;
          x.fillRect(k * 128 + i * 8 + 1, j * 16 + 4, 6, 9);
        }
      }
    }
    return this.g.texture(c, true);
  }

  /** The far shore: other people's city, with hills behind it. Ground to stand on, a front along the water, and the haze lying thicker
      in every street further back. What's left of the day is behind the lot. */
  private shore() {
    const g = this.tmp;
    g.reset();
    const r = dice(77);
    // hills
    for (const [z, h, c] of [[-820, 120, '#4a2c4c'], [-560, 50, '#33233f']] as [number, number, string][]) {
      let y0 = h * 0.6;
      const col = rgba(c);
      for (let x = -1300; x < 1300; x += 65) {
        const y1 = h * (0.45 + 0.75 * r());
        g.quad([x, 0, z], [x + 65, 0, z], [x + 65, y1, z], [x, y0, z], col, UNLIT, undefined, [0, 0, 1]);
        y0 = y1;
      }
    }
    const up: V3 = [0, 0, 1];
    /** Four corners from bottom left, one colour at its foot and another at its head. */
    const face = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, foot: RGBA, head: RGBA, flag: number, uv = [-1, -1, -1, -1]) => {
      const o = g.vert([x0, y0, z0], up, uv[0], uv[1], foot, flag);
      g.vert([x1, y0, z1], up, uv[2], uv[1], foot, flag);
      g.vert([x1, y1, z1], up, uv[2], uv[3], head, flag);
      g.vert([x0, y1, z0], up, uv[0], uv[3], head, flag);
      g.tri(o, o + 1, o + 2);
      g.tri(o, o + 2, o + 3);
    };
    const flat = (x0: number, x1: number, z0: number, z1: number, y: number, c: RGBA, flag = UNLIT) => g.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, flag, undefined, [0, 1, 0]);
    // the ground, and a wall for the water to come up to
    flat(-1300, 1300, -560, BANK, 1.2, rgba('#1b1226'));
    face(-1300, BANK, 1300, BANK, 0, 1.2, rgba('#2b1e38'), rgba('#54405e'), UNLIT);
    /** One box of a building, `k` its kind of windows and `b` how awake it is. */
    const box = (x: number, z: number, w: number, d: number, y0: number, h: number, k: number, b: number) => {
      const cells = (ft: number) => Math.max(2, Math.min(15, Math.round(ft / 1.5)));
      const rows = Math.max(1, Math.round(h / 2.2));
      const j = Math.floor(r() * 32);
      const at = (n: number): number[] => {
        const i = k * 16 + Math.floor(r() * (16 - n));
        return [i / 64, j / 32, (i + n) / 64, (j + rows) / 32];
      };
      const lo = Math.max(0, 1 - y0 / 16);
      const foot = (q: number): RGBA => [b * q * (1 + 0.5 * lo), b * q * (1 + 0.28 * lo), b * q * (1 + 0.1 * lo), 1];
      const head = (q: number): RGBA => [b * q * 0.9, b * q * 0.92, b * q * 1.06, 1];
      const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
      const n = cells(d);
      face(x0, z0, x0, z1, y0, y0 + h, foot(0.62), head(0.6), GLOW, at(n));
      face(x1, z1, x1, z0, y0, y0 + h, foot(0.8), head(0.82), GLOW, at(n));
      face(x0, z1, x1, z1, y0, y0 + h, foot(1), head(1), GLOW, at(cells(w)));
      flat(x0, x1, z0, z1, y0 + h, rgba(b > 0.9 ? '#33273f' : '#3a2c48'));
    };
    const lamp = (x: number, z: number, y: number, s: number, c: RGBA) => g.quad([x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z], c, GLOW, undefined, up);
    this.tips = [];
    // five streets of it. The tall ones stand either side of where the name goes
    const AVE = [[BANK - 13, 7, 11, 2], [BANK - 38, 11, 20, 8], [BANK - 66, 13, 24, 20], [BANK - 100, 15, 26, 42], [BANK - 142, 16, 24, 62]];
    AVE.forEach(([z, lo, more, tall], row) => {
      let x = -640 + r() * 12;
      let n = 0;
      while (x < 660) {
        const w = 9 + r() * (row ? 10 : 14);
        const mid = Math.exp(-(((x + 118) / 74) ** 2)) * 0.92 + Math.exp(-(((x - 196) / 88) ** 2));
        const h = lo + r() * more + mid * tall * (0.35 + 0.65 * r());
        const d = 10 + r() * 8;
        const k = h > 44 ? (r() < 0.5 ? 0 : 2) : row && r() < 0.3 ? 0 : r() < 0.72 ? 1 : 3;
        const b = [1, 0.86, 0.8, 0.84, 0.92][row] * (0.66 + r() * 0.36);
        const c = x + w / 2;
        if (h > 46) {
          // (they step in as they go up)
          const a = h * (0.56 + r() * 0.14);
          box(c, z, w, d, 1.2, a, k, b);
          box(c, z, w * 0.74, d * 0.74, 1.2 + a, (h - a) * 0.72, k, b);
          box(c, z, w * 0.42, d * 0.42, 1.2 + a + (h - a) * 0.72, (h - a) * 0.28, k, b);
          if (r() < 0.55) {
            const s = 7 + r() * 11;
            face(c - 0.35, z, c + 0.35, z, h + 1.2, h + 1.2 + s, rgba('#2a2036'), rgba('#3a2c48'), UNLIT);
            this.tips.push([c, h + 1.6 + s, z + 0.3]);
          } else lamp(c, z + 3, h + 2, 0.45, lit('#ff3a2a', 3));
        } else {
          box(c, z, w, d, 1.2, h, k, b);
          if (r() < 0.3) box(c + w * 0.18, z, 3.4, 3.4, 1.2 + h, 2.6, 3, 0.5);
        }
        // somebody's open downstairs
        if (!row && r() < 0.42) {
          const a = x + 1 + r() * w * 0.4;
          face(a, z + d / 2 + 0.1, a + 2.5 + r() * w * 0.45, z + d / 2 + 0.1, 1.6, 2.6 + r() * 1.3, lit(r() < 0.66 ? '#ffb45e' : r() < 0.5 ? '#ff6a8a' : '#6fd0ff', 0.3 + r() * 0.7), lit('#ffcf8e', 0.3), GLOW);
        }
        x += w + 0.8 + r() * 2.6 + (++n % 5 === 0 ? 8 : 0);
      }
      // the street in front of it
      const s = z + 14;
      if (row) flat(-660, 660, s - 2, s + 2, 1.3, lit('#c8604e', 0.05), GLOW);
      for (let q = -655; q < 655; q += row ? 15 : 10.5) lamp(q + (row % 2) * 7, row ? s : BANK - 1.5, row ? 3.4 : 4, row ? 0.5 : 0.44, lit(row && r() < 0.2 ? '#fff0d8' : '#ffa552', (row ? 0.8 : 1.5) + r() * 0.7));
    });
    if (this.wallT) this.g.freeTex(this.wallT);
    this.farB = this.g.batch(g, (this.wallT = this.facades()), false);

    // the haze: a sheet of it behind every street, furthest first
    g.reset();
    const sheet = (z: number, h: number, a: number, foot: string, head: string) => {
      const [p, q] = [rgba(foot), rgba(head)];
      const N = 5;
      for (let j = 0; j < N; j++) {
        const at = (k: number): RGBA => [mx(p[0], q[0], k), mx(p[1], q[1], k), mx(p[2], q[2], k), a * (1 - k) * (1 - k)];
        face(-1000, z, 1000, z, 0.5 + (h * j) / N, 0.5 + (h * (j + 1)) / N, at(j / N), at((j + 1) / N), UNLIT);
      }
    };
    for (let i = AVE.length - 1; i >= 0; i--) sheet(AVE[i][0] + 9.5, 30 + i * 14, 0.42 + i * 0.05, '#8c4a72', '#4c3c86');
    this.hazeB = this.g.batch(g, null, false);

    // and what's left of the day: most of it to the left, nothing where the moon is
    g.reset();
    const DUSK = [['#ff9a5a', 0.62], ['#ee6a62', 0.5], ['#b8487c', 0.34], ['#7c3c8c', 0.16], ['#4a3080', 0]] as [string, number][];
    const X = 14;
    const warm = (i: number) => Math.exp(-(((-1500 + (3000 * i) / X + 330) / 620) ** 2)) * 0.86 + 0.14;
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < X; i++) {
        const P = (a: number, b: number) => {
          const c = rgba(DUSK[b][0]);
          return g.vert([-1500 + (3000 * a) / X, b * b * 15 + b * 22, -1150], up, -1, -1, [c[0], c[1], c[2], DUSK[b][1] * warm(a)], GLOW);
        };
        const o = P(i, j);
        P(i + 1, j);
        P(i + 1, j + 1);
        P(i, j + 1);
        g.tri(o, o + 1, o + 2);
        g.tri(o, o + 2, o + 3);
      }
    this.duskB = this.g.batch(g, null, false);
  }

  private moon() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const r = dice(9);
    x.fillStyle = '#f6e6cf';
    x.beginPath();
    x.arc(128, 128, 124, 0, 7);
    x.fill();
    x.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 26; i++) {
      const a = r() * 7;
      const d = Math.sqrt(r()) * 118;
      const s = 6 + r() * r() * 46;
      x.fillStyle = `rgba(150,120,125,${0.1 + r() * 0.16})`;
      x.beginPath();
      x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, s, 0, 7);
      x.fill();
    }
    if (this.moonT) this.g.freeTex(this.moonT);
    this.moonT = this.g.texture(c);
    const g = this.tmp;
    g.reset();
    const [X, Y, Z] = MOON;
    const R = 28;
    g.quad([X - R, Y - R, Z], [X + R, Y - R, Z], [X + R, Y + R, Z], [X - R, Y + R, Z], [0.72, 0.72, 0.72, 1], GLOW, [0.001, 0.999, 0.999, 0.001], [0, 0, 1]);
    this.moonB = this.g.batch(g, this.moonT, false);
  }

  /** What a block's made of, in whoever's colours. */
  private fill(m: Raw) {
    const g = this.tmp;
    const z = this.pack.h.zones;
    const q = m.d < 0 ? null : this.look[m.d];
    const off = q?.st === 'locked';
    const neon = q ? neonOf(q.c1, q.c2) : '#ffb35c';
    const col = z.map((n): RGBA => {
      if (n === 'crew1') return tame(rgba(q ? q.c1 : '#8a5f3c'), off);
      if (n === 'crew2') return tame(rgba(q ? q.c2 : '#dcdad2'), off);
      if (n === 'court') return tame(rgba(q ? q.floor : '#4a4d52'), off, 1.12);
      if (n === 'line') return tame(rgba(q ? q.line : '#c9c6b8'), off);
      if (n === 'lamp') return off ? rgba('#4a4a52') : lit('#ffe6b8', 3.4);
      if (n === 'fire') return lit(neon, off ? 0.35 : 3);
      const c = rgba((q && OWN[m.d]?.[n]) || PAL[n] || '#888888');
      return off ? dull(c) : c;
    });
    const fl = z.map((n) => (n === 'lamp' && off ? LIT : (SHINE[n] ?? LIT)));
    const v = g.v;
    for (let k = 0, o = 0; k < m.n; k++, o += FL) {
      const c = col[m.z[k]];
      v[o] = m.p[k * 3];
      v[o + 1] = m.p[k * 3 + 1];
      v[o + 2] = m.p[k * 3 + 2];
      v[o + 3] = m.nm[k * 3] / 127;
      v[o + 4] = m.nm[k * 3 + 1] / 127;
      v[o + 5] = m.nm[k * 3 + 2] / 127;
      v[o + 6] = v[o + 7] = -1;
      v[o + 8] = c[0];
      v[o + 9] = c[1];
      v[o + 10] = c[2];
      v[o + 11] = 1;
      v[o + 12] = fl[m.z[k]];
      v[o + 13] = m.s[k] / 255;
    }
    g.i.set(m.i);
    g.nv = m.n;
    g.ni = m.i.length;
  }

  /** The windows with somebody in, in no order: draw the first so many and they come on one by one. */
  private fillLit(d: number) {
    const g = this.tmp;
    g.reset();
    const q = this.look[d];
    const r = dice(100 + d * 31);
    const mine = q.st === 'yours' ? neonOf(q.c1, q.c2) : '';
    const Q: [V3, V3, V3, V3, V3, RGBA, RGBA][] = [];
    for (const w of this.pack.h.win) {
      if (w[0] !== d) continue;
      const st = w[1];
      const odds = [0.6, 0.62, 1, 1, 1, 1, 0.95, 0.55][st];
      let shop = '';
      eachWin(w, 0.09, (a, b, c, e, n, i, j) => {
        if (r() > odds) return void r();
        const u = r();
        let top: RGBA;
        let bot: RGBA;
        const k = 0.7 + r() * 0.9;
        if (st === 3) {
          if (!shop || r() < 0.2) shop = ['#fff0cc', '#ffe0a0', '#d6fff2', '#ffd8ea', '#ffe9b8'][Math.floor(r() * 5)];
          top = lit(shop, 2.6);
          bot = lit(shop, 1.5);
        } else if (st === 2) {
          top = lit(['#ff6a5a', '#5ab0ff', '#ffd45a', '#7dff9a'][(i + j) % 4], 2);
          bot = lit('#ffd9a0', 1.6);
        } else if (st === 4) {
          top = lit('#ffb04a', 1.8);
          bot = lit('#ffd9a0', 2.4);
        } else if (st === 5) {
          top = lit('#ff5a14', 1.5 + k * 0.4);
          bot = lit('#ffc24a', 3);
        } else if (st === 6) {
          const c6 = ['#6dff8a', '#b8ff7a', '#ffd37a', '#6dffd0'][Math.floor(r() * 4)];
          top = lit(c6, 2.4);
          bot = lit(c6, 1.3);
        } else if (st === 7) {
          const c7 = u < 0.85 ? '#ff3347' : '#ffd9d0';
          top = lit(c7, 1.7 * k);
          bot = lit(c7, 1.0 * k);
        } else {
          const cs = st === 1 ? (u < 0.72 ? '#bfe0ff' : u < 0.85 ? '#e8f4ff' : '#ffe2b0') : u < 0.5 ? '#ffc070' : u < 0.78 ? '#ffd9a0' : u < 0.92 ? '#ff9d4d' : '#9fc4ff';
          const c = mine && r() < 0.17 ? mine : cs;
          top = lit(c, (st === 1 ? 1.25 : 1.55) * k);
          bot = lit(c, (st === 1 ? 0.8 : 0.9) * k);
        }
        Q.push([a, b, c, e, n, top, bot]);
      });
    }
    for (let i = Q.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [Q[i], Q[j]] = [Q[j], Q[i]];
    }
    // (the big ones last: an empty street has a few bedrooms lit, not its shops)
    const big = (w: (typeof Q)[0]) => (Math.hypot(w[1][0] - w[0][0], w[1][2] - w[0][2]) * (w[2][1] - w[0][1]) > 3.4 ? 1 : 0);
    Q.sort((a, b) => big(a) - big(b));
    for (const [a, b, c, e, n, top, bot] of Q) {
      const i = g.vert(a, n, -1, -1, bot, GLOW);
      g.vert(b, n, -1, -1, bot, GLOW);
      g.vert(c, n, -1, -1, top, GLOW);
      g.vert(e, n, -1, -1, top, GLOW);
      g.tri(i, i + 1, i + 2);
      g.tri(i, i + 2, i + 3);
    }
  }

  /** Every sign and flag in town, on one sheet. */
  private signs() {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d')!;
    const g = this.tmp;
    g.reset();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    let sx = 0;
    let sy = 0;
    const SH = 112;
    for (const [d, kind, ox, oy, oz, ux, uz, h] of this.pack.h.sign) {
      const q = this.look[d];
      const off = q.st === 'locked';
      const L = Math.hypot(ux, uz);
      const w = Math.min(S, Math.round((SH * L) / h));
      if (sx + w > S) {
        sx = 0;
        sy += SH + 4;
      }
      const neon = neonOf(q.c1, q.c2);
      const txt = q.name.toUpperCase();
      x.save();
      x.translate(sx, sy);
      x.beginPath();
      x.rect(0, 0, w, SH);
      x.clip();
      const fit = (font: string, px: number, room: number) => {
        x.font = `${px}px ${font}`;
        const m = x.measureText(txt).width;
        if (m > room) x.font = `${Math.floor((px * room) / m)}px ${font}`;
      };
      if (kind === 0) {
        x.fillStyle = q.c1;
        x.fillRect(0, 0, w, SH);
        const gr = x.createLinearGradient(0, 0, 0, SH);
        gr.addColorStop(0, 'rgba(255,255,255,0.22)');
        gr.addColorStop(0.6, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,0.3)');
        x.fillStyle = gr;
        x.fillRect(0, 0, w, SH);
        const ink = Math.abs(lum(rgba(q.c1)) - lum(rgba(q.c2))) > 0.28 ? q.c2 : lum(rgba(q.c1)) > 0.5 ? '#14161b' : '#ffffff';
        x.strokeStyle = ink;
        x.lineWidth = 7;
        x.strokeRect(8, 8, w - 16, SH - 16);
        x.fillStyle = ink;
        fit('Anton', 70, w - 50);
        x.fillText(txt, w / 2, SH / 2 + 4);
      } else {
        fit('"Permanent Marker"', 84, w - 26);
        x.lineJoin = 'round';
        x.strokeStyle = neon;
        x.globalAlpha = 0.35;
        x.lineWidth = 16;
        x.strokeText(txt, w / 2, SH / 2 + 4);
        x.globalAlpha = 1;
        x.fillStyle = neon;
        x.fillText(txt, w / 2, SH / 2 + 4);
        x.strokeStyle = neon;
        x.lineWidth = 3;
        x.strokeText(txt, w / 2, SH / 2 + 4);
      }
      x.restore();
      const uv = [(sx + 1) / S, (sy + SH - 1) / S, (sx + w - 1) / S, (sy + 1) / S];
      const n: V3 = [-uz / L, 0, ux / L];
      const e = 0.06;
      const P = (k: number, y: number): V3 => [ox + ux * k + n[0] * e, oy + y, oz + uz * k + n[2] * e];
      g.quad(P(0, 0), P(1, 0), P(1, h), P(0, h), lit('#ffffff', off ? 0.09 : kind ? 3.4 : 1.15), GLOW, uv, n);
      sx += w + 4;
    }
    // flags
    sy += SH + 6;
    sx = 0;
    this.flagUV = this.look.map((q) => {
      const w = 168;
      const fh = 104;
      if (sx + w > S) {
        sx = 0;
        sy += fh + 4;
      }
      x.fillStyle = q.c1;
      x.fillRect(sx, sy, w, fh);
      x.fillStyle = q.c2;
      x.fillRect(sx, sy + fh * 0.78, w, fh * 0.22);
      x.fillStyle = Math.abs(lum(rgba(q.c1)) - lum(rgba(q.c2))) > 0.28 ? q.c2 : '#ffffff';
      x.font = '64px Anton';
      x.fillText(q.abbr, sx + w / 2, sy + fh * 0.42);
      const uv = [(sx + 1) / S, (sy + 1) / S, (sx + w - 1) / S, (sy + fh - 1) / S];
      sx += w + 4;
      return uv;
    });
    const t = this.g.texture(c);
    if (this.tex) this.g.freeTex(this.tex);
    this.tex = t;
    this.g.upload(this.signB, g, false);
    this.signB.tex = t;
    this.flagB.tex = t;
  }

  /** Where the lamplight falls. */
  private lamps() {
    const W = 1024;
    const H = 628;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d')!;
    const X = (v: number) => ((v + HALF[0]) / (2 * HALF[0])) * W;
    const Y = (v: number) => ((v + HALF[1]) / (2 * HALF[1])) * H;
    const u = W / (2 * HALF[0]);
    const low = this.li.low!;
    // (stored as a square root: see Light.low)
    const byte = (v: number) => Math.round(Math.sqrt(Math.max(0, v)) * 127.5);
    x.fillStyle = `rgb(${byte(low[0])},${byte(low[1])},${byte(low[2])})`;
    x.fillRect(0, 0, W, H);
    const at = (px: number, pz: number) => this.pack.h.block.findIndex(([a, b, e, f]) => px >= a - 1 && px <= b + 1 && pz >= e - 1 && pz <= f + 12);
    const dark = (px: number, pz: number) => {
      const d = at(px, pz);
      return d >= 0 && this.look[d].st === 'locked';
    };
    const pool = (px: number, pz: number, r: number, [cr, cg, cb]: number[], sy = 1, rot = 0) => {
      x.save();
      x.translate(X(px), Y(pz));
      x.rotate(rot);
      x.scale(1, sy);
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, r * u);
      const k = (f: number) => `rgba(${Math.round(cr * f)},${Math.round(cg * f)},${Math.round(cb * f)},1)`;
      gr.addColorStop(0, k(1));
      gr.addColorStop(0.35, k(0.62));
      gr.addColorStop(0.7, k(0.2));
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      x.fillStyle = gr;
      x.beginPath();
      x.arc(0, 0, r * u, 0, 7);
      x.fill();
      x.restore();
    };
    x.globalCompositeOperation = 'lighter';
    const KIND = [[118, 78, 26], [112, 74, 30], [92, 88, 84], [150, 132, 98], [150, 70, 14], [52, 104, 62], [140, 22, 34]];
    for (const [px, pz, k] of this.pack.h.lamp) pool(px, pz, [10, 7.5, 7, 13, 11, 7, 9][k], dark(px, pz) ? KIND[k].map((v) => v * 0.36) : KIND[k]);
    // shop fronts and furnace doors spill onto the pavement
    for (const w of this.pack.h.win) {
      const [d, st, ox, oy, oz, ux, uz, h] = w;
      if (oy > 3.5 || (st !== 3 && st !== 5 && st !== 6) || this.look[d].st === 'locked') continue;
      const L = Math.hypot(ux, uz);
      const n = Math.max(1, Math.round(L / 4));
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        pool(ox + ux * f - (uz / L) * 1.6, oz + uz * f + (ux / L) * 1.6, 3.4 + Math.min(3, h * 0.5), st === 3 ? [66, 54, 32] : st === 5 ? [104, 44, 8] : [30, 70, 34]);
      }
    }
    // every rink's lit like it matters
    this.pack.h.court.forEach(([d, px, , pz, rot, w, dp]) => {
      const off = this.look[d].st === 'locked';
      const k = off ? 0.3 : 1;
      pool(px, pz, w * 0.72, [104 * k, 100 * k, 92 * k], (dp / w) * 1.25, -rot);
      if (!off) pool(px, pz, w * 0.45, [44, 42, 38], (dp / w) * 1.3, -rot);
    });
    // and whoever runs the place colours the edges of it
    this.pack.h.block.forEach(([a, b, e, f], d) => {
      const q = this.look[d];
      if (q.st === 'locked') return;
      const n = rgba(neonOf(q.c1, q.c2));
      const s = (q.st === 'yours' ? 58 : 50) / 6;
      x.strokeStyle = `rgb(${Math.round(n[0] * s)},${Math.round(n[1] * s)},${Math.round(n[2] * s)})`;
      x.lineJoin = 'round';
      for (let k = 1; k <= 6; k++) {
        x.lineWidth = k * 1.7 * u;
        x.strokeRect(X(a + 1), Y(e + 1), (b - a - 2) * u, (f - e - 2) * u);
      }
    });
    // (past the edge of this it's whatever its last dot was: plain dark, or a lamp on the bridge lights the water for miles)
    x.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 14; i++) {
      x.strokeStyle = `rgba(${byte(low[0])},${byte(low[1])},${byte(low[2])},${1 - i / 14})`;
      x.lineWidth = 1;
      x.strokeRect(i + 0.5, i + 0.5, W - 2 * i - 1, H - 2 * i - 1);
    }
    this.g.setLightMap(c);
  }

  /** Somebody new runs a block, or it's opened up. */
  set(d: number, q: BlockLook) {
    this.look[d] = q;
    const { g, tmp } = this;
    this.raw.forEach((m, i) => {
      if (m.d !== d) return;
      this.fill(m);
      g.upload(this.blk[i], tmp, false);
    });
    const L = this.lits[d];
    this.fillLit(d);
    g.upload(L.b, tmp, false);
    L.n = tmp.ni / 6;
    L.to = onOf(q);
    this.signs();
    this.lamps();
  }
  /** Put a block's lights out: they come back on by themselves, unless it's `stay`. */
  dim(d: number, stay = false) {
    if (stay) this.lits[d].to = 0;
    else this.lits[d].on = 0;
  }

  // ------------------------------------------------------------ running

  start() {
    this.g.crew?.clear();
    this.under.getContext('2d')?.clearRect(0, 0, this.under.width, this.under.height);
    this.g.canvas.style.display = 'block';
    this.g.onRestore = () => !this.dead && this.build();
    this.resize();
    this.last = performance.now();
    const go = (now: number) => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(go);
      // (a slow start and the first picture's stamped from before start(): never let the clock run backwards)
      const ms = Math.max(0, now - this.last);
      this.last = now;
      if (ms) this.pace(ms);
      const dt = Math.min(0.05, ms / 1000);
      this.frame(dt);
      this.onFrame?.(dt);
      // (it's quiet up here: the men and the crowd they'll want next can be got ready meanwhile)
      if (this.t > 0.8 && !this.g.crew && this.g.warm()) this.g.setCrew(peekCrew());
    };
    this.raf = requestAnimationFrame(go);
    window.addEventListener('resize', this.resize);
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    const { g } = this;
    for (const b of [...this.blk, ...this.lits.map((l) => l.b), this.glassB, this.skyB, this.farB, this.hazeB, this.duskB, this.waterB, this.signB, this.flagB, this.dynB, this.fxB, this.moonB]) g.free(b);
    g.freeTex(this.tex);
    g.freeTex(this.moonT);
    g.freeTex(this.wallT);
    g.setLightMap(null);
    g.flash = [0, 0, 0, 0];
    [g.near, g.far] = this.was;
    g.onRestore = null;
  }

  private resize = () => {
    this.W = this.under.clientWidth || window.innerWidth;
    this.H = this.under.clientHeight || window.innerHeight;
    this.g.resize(this.W, this.H, (this.g.q > 1 ? dense() : Math.min(dense(), 2)) * this.k);
  };

  /** A slow phone gets a softer picture rather than a jerky one. */
  /** It can't manage any of this: nor will it whatever comes next. */
  onLost: ((k: number) => void) | null = null;
  private pace(ms: number) {
    if ((window as unknown as { __fixedRes?: boolean }).__fixedRes) return;
    // (five very long ones on the trot: it's never going to manage, so straight to the plainest)
    const lost = ms > 250 && ++this.long > 4;
    if (ms > 250 && !lost) return;
    this.long = 0;
    this.avg += (ms - this.avg) * 0.06;
    this.slow = this.avg > 23 ? this.slow + ms : 0;
    if (this.slow < 1200 && !lost) return;
    this.slow = 0;
    if (lost) {
      [this.g.q, this.k] = [0, Math.min(this.k, 1, Math.max(0.5, 1 / dense()))];
      this.onLost?.(this.k);
    }
    else if (this.g.q > 1) this.g.q = 1;
    else if (this.k > 0.55) this.k *= 0.8;
    else if (this.g.q > 0) this.g.q = 0;
    City.keep = { q: this.g.q, k: this.k };
    this.resize();
  }

  // ------------------------------------------------------------ the camera

  /** All of it, from over the harbour, however wide the screen is. */
  wide(): Pose {
    const f = 30 * DEG;
    const a = Math.max(1, this.W / this.H);
    return { c: [-3, 0, -4], yaw: 0, el: 41 * DEG, d: Math.max(222, 46 + 121 / (Math.tan(f / 2) * a)), f, sx: 0, sy: 0.13 };
  }
  /** One block, slid across to leave room for the card (`sx`). */
  near(i: number, sx = 0): Pose {
    const [x, y, z, d, el, yaw] = SPOT[i];
    const a = Math.max(1, this.W / this.H);
    return { c: [x, y, z], yaw: yaw * DEG, el: el * DEG, d: d * Math.max(1, Math.min(1.5, 1.9 / a)), f: 30 * DEG, sx, sy: 0 };
  }

  /** From out on the water, the towers up against the moon. It never quite keeps still. */
  title(): Pose {
    const a = Math.max(1, this.W / this.H);
    return { c: [-6, 17, -10], yaw: -0.2, el: 5.4 * DEG, d: Math.max(196, 40 + 92 / (Math.tan(13 * DEG) * a)), f: 26 * DEG, sx: 0, sy: -0.1 };
  }
  /** Down onto somebody's rink until it fills the glass. */
  dive(i: number): Pose {
    const c = this.over(i, 2);
    return { c, yaw: SPOT[i][5] * DEG, el: 32 * DEG, d: 13, f: 46 * DEG, sx: 0, sy: 0 };
  }

  /** Go and look from there: over `T` seconds, rising on the way if it's far (0 cuts). */
  fly(to: Pose, T = 1.4) {
    this.from = { ...this.pose };
    this.to = to;
    this.fT = T;
    this.fk = T > 0 ? 0 : 1;
    const far = Math.hypot(to.c[0] - this.from.c[0], to.c[2] - this.from.c[2]);
    this.hump = Math.min(60, far * 0.34) * (Math.min(this.from.d, to.d) < 150 ? 1 : 0.2);
    if (T <= 0) this.pose = to;
  }
  get flying() {
    return this.fk < 1;
  }
  /** A thumb on the glass pushes the view about a little (screen widths). */
  drag(dx: number, dy: number) {
    this.push[0] = cl(this.push[0] - dx * 1.3, -0.5, 0.5);
    this.push[1] = cl(this.push[1] + dy * 0.8, -0.16, 0.3);
  }

  private step(dt: number) {
    if (this.fk < 1) {
      this.fk = Math.min(1, this.fk + dt / this.fT);
      const k = ease(this.fk);
      const a = this.from;
      const b = this.to;
      this.pose = {
        c: [mx(a.c[0], b.c[0], k), mx(a.c[1], b.c[1], k), mx(a.c[2], b.c[2], k)],
        yaw: mx(a.yaw, b.yaw, k), el: mx(a.el, b.el, k), d: mx(a.d, b.d, k) + Math.sin(Math.PI * k) * this.hump, f: mx(a.f, b.f, k), sx: mx(a.sx, b.sx, k), sy: mx(a.sy, b.sy, k),
      };
    }
    if (!this.held) for (const i of [0, 1]) this.push[i] *= Math.exp(-dt * 2.2);
    for (const i of [0, 1]) this.sway[i] += (this.push[i] - this.sway[i]) * Math.min(1, dt * 9);
    const p = this.pose;
    const near = cl((230 - p.d) / 130, 0, 1);
    const low = cl((0.3 - p.el) / 0.2, 0, 1); // (the title drifts further round)
    const yaw = p.yaw + this.sway[0] + Math.sin(this.t * mx(0.16, 0.07, low)) * (0.025 + 0.05 * near + 0.2 * low);
    const el = cl(p.el + this.sway[1] + Math.sin(this.t * 0.11 + 1) * 0.018, 0.03, 1.4);
    const co = Math.cos(el) * p.d;
    this.eye = [p.c[0] + Math.sin(yaw) * co, Math.max(3, p.c[1] + Math.sin(el) * p.d), p.c[2] + Math.cos(yaw) * co];
    const g = this.g;
    g.near = Math.max(1.5, p.d * 0.05);
    g.far = 2600;
    const pr = perspective(p.f, this.W / this.H, g.near, g.far);
    pr[8] = p.sx;
    pr[9] = p.sy;
    this.vp = mmul(pr, lookAt(this.eye, p.c, [0, 1, 0]));
  }

  /** Where a spot in town is on the screen: x, y (CSS pixels), pixels to a foot. */
  project(p: V3): [number, number, number] {
    const m = this.vp;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w;
    const y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    return [(x * 0.5 + 0.5) * this.W, (0.5 - y * 0.5) * this.H, w > 0 ? this.H / (2 * Math.tan(this.pose.f / 2) * w) : -1];
  }
  /** Over the middle of a block's rink. */
  over(i: number, up = 9): V3 {
    const c = this.pack.h.court.find((q) => q[0] === i)!;
    return [c[1], c[2] + up, c[3]];
  }
  /** The block under a tap, or -1. */
  at(px: number, py: number): number {
    const p = this.pose;
    const fw = norm([p.c[0] - this.eye[0], p.c[1] - this.eye[1], p.c[2] - this.eye[2]]);
    const h = Math.hypot(fw[0], fw[2]) || 1;
    const rt: V3 = [-fw[2] / h, 0, fw[0] / h];
    const up: V3 = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
    const tn = Math.tan(p.f / 2);
    const x = ((px / this.W) * 2 - 1 + p.sx) * tn * (this.W / this.H);
    const y = (1 - (py / this.H) * 2 + p.sy) * tn;
    const d: V3 = [fw[0] + rt[0] * x + up[0] * y, fw[1] + rt[1] * x + up[1] * y, fw[2] + rt[2] * x + up[2] * y];
    if (d[1] > -0.01) return -1;
    for (let q = 44; q >= 1; q -= 1.5) {
      const k = (q - this.eye[1]) / d[1];
      if (k < 0) continue;
      const wx = this.eye[0] + d[0] * k;
      const wz = this.eye[2] + d[2] * k;
      const i = this.pack.h.block.findIndex(([a, b, e, f], n) => q <= TALL[n] && wx > a - 2 && wx < b + 2 && wz > e - 2 && wz < f + (n === 2 ? 14 : 3));
      if (i >= 0) return i;
    }
    return -1;
  }

  // ------------------------------------------------------------ showing off

  /** Fireworks, `n` sparks of them. */
  burst(p: V3, cols: string[], n = 60, v = 20) {
    for (let i = 0; i < n && this.bits.length < 420; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const s = v * (0.72 + Math.random() * 0.4);
      const life = 0.9 + Math.random() * 0.7;
      this.bits.push({ p: [...p], v: [Math.cos(a) * r * s, u * s + 4, Math.sin(a) * r * s], c: glow(cols[i % cols.length], 4), life, max: life, w: 0.16 + Math.random() * 0.14 });
    }
  }
  /** A ring of light running out over the ground. */
  ring(x: number, z: number, c: string) {
    this.rings.push({ x, z, r: 0, k: 1, c });
  }
  light(c: string, k: number) {
    const q = rgba(c);
    this.flashC = [q[0] ** 2.2, q[1] ** 2.2, q[2] ** 2.2];
    this.flash = k;
  }

  private traffic(dt: number) {
    const g = this.gDyn;
    const M = this.g.motes;
    g.reset();
    const dark = rgba('#1b1d23');
    for (const c of this.cars) {
      const [x0, z0, x1, z1, y] = LANES[c.lane];
      const L = Math.hypot(x1 - x0, z1 - z0);
      c.s = (c.s + c.v * dt) % L;
      const ux = (x1 - x0) / L;
      const uz = (z1 - z0) / L;
      // (in and out of sight at the ends, not in one jump)
      const k = Math.min(1, c.s / 5, (L - c.s) / 5);
      if (k < 0.15) continue;
      const x = x0 + ux * c.s;
      const z = z0 + uz * c.s;
      const f: V3 = [ux * 1.15 * k, 0, uz * 1.15 * k];
      const s: V3 = [-uz * 0.52 * k, 0, ux * 0.52 * k];
      g.box([x, y + 0.45 * k, z], f, [0, 0.27 * k, 0], s, c.c, GLOSS);
      g.box([x - ux * 0.1, y + 0.9 * k, z - uz * 0.1], [f[0] * 0.55, 0, f[2] * 0.55], [0, 0.2 * k, 0], [s[0] * 0.85, 0, s[2] * 0.85], dark, GLOSS);
      const hx = x + f[0] * 1.03;
      const hz = z + f[2] * 1.03;
      const bx = x - f[0] * 1.03;
      const bz = z - f[2] * 1.03;
      for (const q of [-0.62, 0.62]) {
        g.box([hx + s[0] * q, y + 0.5 * k, hz + s[2] * q], [ux * 0.04, 0, uz * 0.04], [0, 0.11, 0], [s[0] * 0.24, 0, s[2] * 0.24], lit('#fff2d0', 4), GLOW);
        g.box([bx + s[0] * q, y + 0.5 * k, bz + s[2] * q], [ux * 0.04, 0, uz * 0.04], [0, 0.09, 0], [s[0] * 0.24, 0, s[2] * 0.24], lit('#ff2a1c', 3), GLOW);
      }
      if (M) {
        M.glow([hx + ux * 0.4, y + 0.5, hz + uz * 0.4], 1.5 * k, [1.2, 1.0, 0.7], 0.55);
        M.glow([bx - ux * 0.3, y + 0.5, bz - uz * 0.3], 1.1 * k, [1.4, 0.12, 0.05], 0.5);
      }
    }
    this.g.upload(this.dynB, g);
  }

  private flags() {
    const g = this.gFlag;
    g.reset();
    const over = cl((this.pose.d - 110) / 110, 0, 1);
    const big = 1 + over * 0.85;
    for (const [d, x, y, z] of this.pack.h.flag) {
      const q = this.look[d];
      const uv = this.flagUV[d];
      const w = 4.6 * big * (q.st === 'locked' ? 0.8 : 1);
      const h = 2.8 * big * (q.st === 'locked' ? 0.8 : 1);
      const n = 7;
      const k0 = q.st === 'locked' ? 0.38 : 0.95;
      let p0: V3 | null = null;
      let c0: RGBA = [1, 1, 1, 1];
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const a = this.t * 3.4 + d * 1.7 - f * 4.6;
        const p: V3 = [x + w * f * (0.97 - 0.05 * f), y - 0.1 + Math.sin(a) * 0.16 * f * big - f * f * 0.3, z + Math.sin(a) * 0.62 * f * big];
        const l = k0 * (0.86 + 0.26 * Math.cos(a) * Math.min(1, f * 3));
        const c: RGBA = [l, l, l, 1];
        if (p0) {
          const u0 = mx(uv[0], uv[2], (i - 1) / n);
          const u1 = mx(uv[0], uv[2], f);
          const nn: V3 = [0, 0, 1];
          const o = g.vert([p0[0], p0[1] - h, p0[2]], nn, u0, uv[3], c0, UNLIT);
          g.vert([p[0], p[1] - h, p[2]], nn, u1, uv[3], c, UNLIT);
          g.vert(p, nn, u1, uv[1], c, UNLIT);
          g.vert(p0, nn, u0, uv[1], c0, UNLIT);
          g.tri(o, o + 1, o + 2);
          g.tri(o, o + 2, o + 3);
        }
        p0 = p;
        c0 = c;
      }
    }
    this.g.upload(this.flagB, g);
  }

  private curtain(d: number, col: string, k: number) {
    const g = this.gFx;
    const t = this.t;
    const [a, b, e, f] = this.pack.h.block[d];
    const pts = rounded(a - 0.7, b + 0.7, e - 0.7, f + 0.7, 2.8);
    const over = cl((this.pose.d - 110) / 110, 0, 1);
    const H = (3.6 + 3.4 * over) * (0.9 + 0.1 * Math.sin(t * 2.6)) * (0.6 + 0.4 * k);
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const A = (v: number) => (0.34 + 0.2 * Math.sin(v * 0.13 - t * 2.4) + 0.12 * Math.sin(v * 0.31 + t * 1.7)) * k;
      const c0 = lit(col, 2.6, A(s));
      const c1 = lit(col, 2.6, A(s + L));
      const o = g.vert([p[0], GRD, p[1]], [0, 0, 1], -1, -1, c0, GLOW);
      g.vert([q[0], GRD, q[1]], [0, 0, 1], -1, -1, c1, GLOW);
      g.vert([q[0], GRD + H, q[1]], [0, 0, 1], -1, -1, [c1[0], c1[1], c1[2], 0], GLOW);
      g.vert([p[0], GRD + H, p[1]], [0, 0, 1], -1, -1, [c0[0], c0[1], c0[2], 0], GLOW);
      g.tri(o, o + 1, o + 2);
      g.tri(o, o + 2, o + 3);
      // and the line it stands on
      const nx = -(q[1] - p[1]) / L;
      const nz = (q[0] - p[0]) / L;
      const w = 0.3 + 0.5 * over;
      const l = lit(col, 4, 0.9 * k);
      g.quad([p[0] + nx * w, GRD + 0.07, p[1] + nz * w], [q[0] + nx * w, GRD + 0.07, q[1] + nz * w], [q[0] - nx * w, GRD + 0.07, q[1] - nz * w], [p[0] - nx * w, GRD + 0.07, p[1] - nz * w], l, GLOW, undefined, [0, 1, 0]);
      s += L;
    }
  }

  /** Light with nothing solid to it: the curtain round a block, the shaft over it, rings on the ground. */
  private glows(dt: number) {
    const g = this.gFx;
    g.reset();
    const t = this.t;
    if (this.mark >= 0 && this.mark !== this.alarm) this.curtain(this.mark, this.markC, 1);
    if (this.alarm >= 0) this.curtain(this.alarm, '#ff3626', 0.62 + 0.38 * Math.sin(t * 5.2));
    if (this.beam >= 0) {
      const [x, y, z] = this.over(this.beam, 0);
      const dx = this.eye[0] - x;
      const dz = this.eye[2] - z;
      const l = Math.hypot(dx, dz) || 1;
      const r: V3 = [dz / l, 0, -dx / l];
      for (const [w, H, a] of [[3.6, 88, 0.13], [1.1, 96, 0.26]]) {
        const c = lit(this.markC, 2.4, a * (0.85 + 0.15 * Math.sin(t * 3)));
        const z0: RGBA = [c[0], c[1], c[2], 0];
        const P = (k: number, h: number, f: number): V3 => [x + r[0] * w * k * f, y + h, z + r[2] * w * k * f];
        for (const k of [-1, 1]) {
          const o = g.vert(P(0, 0, 1), [0, 0, 1], -1, -1, c, GLOW);
          g.vert(P(k, 0, 1), [0, 0, 1], -1, -1, z0, GLOW);
          g.vert(P(k, H, 1.7), [0, 0, 1], -1, -1, z0, GLOW);
          g.vert(P(0, H, 1.7), [0, 0, 1], -1, -1, z0, GLOW);
          g.tri(o, o + 1, o + 2);
          g.tri(o, o + 2, o + 3);
        }
      }
    }
    this.rings = this.rings.filter((q) => (q.k -= dt / 1.3) > 0);
    for (const q of this.rings) {
      q.r += dt * (70 * q.k + 14);
      const n = 48;
      const w = 0.5 + 2.4 * (1 - q.k);
      const c = lit(q.c, 3, 0.75 * q.k * q.k);
      const z: RGBA = [c[0], c[1], c[2], 0];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        const P = (a: number, r: number): V3 => [q.x + Math.cos(a) * r, GRD + 0.15, q.z + Math.sin(a) * r];
        const o = g.vert(P(a0, q.r), [0, 1, 0], -1, -1, c, GLOW);
        g.vert(P(a1, q.r), [0, 1, 0], -1, -1, c, GLOW);
        g.vert(P(a1, Math.max(0, q.r - w * 2)), [0, 1, 0], -1, -1, z, GLOW);
        g.vert(P(a0, Math.max(0, q.r - w * 2)), [0, 1, 0], -1, -1, z, GLOW);
        g.tri(o, o + 1, o + 2);
        g.tri(o, o + 2, o + 3);
      }
    }
    this.g.upload(this.fxB, g);
  }

  /** Smoke, snow, bulbs, the glare off the lamps, sparks. */
  private air(dt: number) {
    const M = this.g.motes;
    if (!M) {
      this.bits.length = 0;
      return;
    }
    const t = this.t;
    const { h } = this.pack;
    const near = cl((200 - this.pose.d) / 100, 0, 1);
    // stars, when there's any sky to see them in
    if (this.pose.el < 0.5) {
      M.glow([MOON[0], MOON[1], MOON[2] + 4], 124, [0.75, 0.42, 0.36], 0.34);
      const r = dice(3);
      for (let i = 0; i < 110; i++) {
        const a = (r() - 0.5) * 2.6;
        const e = 0.1 + r() * 0.62;
        const k = 0.35 + r() * 0.9;
        M.glow([Math.sin(a) * 1500, Math.sin(e) * 1500, -Math.cos(a) * 1500], 3.4 + k * 2.4, [1, 0.95, 1], k * (0.75 + 0.25 * Math.sin(t * (1 + r() * 2) + i)));
      }
    }
    if (this.pose.el < 0.62) this.tips.forEach((p, i) => M.glow(p, 7, [1.9, 0.12, 0.07], 0.1 + 0.8 * Math.max(0, Math.sin(t * 1.7 + i * 2.3)) ** 5));
    for (const [d, x, y, z, s, kind] of h.smoke) {
      const off = this.look[d].st === 'locked';
      const n = kind ? 9 : 5;
      for (let i = 0; i < n; i++) {
        const a = (t * (kind ? 0.075 : 0.11) + i / n + d * 0.13) % 1;
        const warm = kind ? Math.max(0, 1 - a * 2.6) : 0;
        M.puff([x + a * a * s * 5 + Math.sin(a * 9 + i) * s * 0.3, y + a * s * (kind ? 6.4 : 7), z + Math.sin(i * 2.1 + a * 4) * s * 0.4], s * (0.7 + a * 2.2), [0.7 + warm * 2.2, 0.72 + warm * 0.7, 0.86], Math.min(1, a * 8) * (1 - a) * (off ? 0.3 : 0.55), (i * 0.37 + d * 0.21) % 1, i + a * 1.4);
      }
    }
    const HUE: V3[] = [[1.3, 0.75, 0.22], [1.2, 0.72, 0.28], [1, 1, 0.9], [1, 0.9, 0.7], [1, 0.4, 0.1], [0.4, 1.2, 0.6], [1.3, 0.15, 0.2]];
    for (const [x, z, k, y] of h.lamp) {
      if (!y) continue;
      const d = h.block.findIndex(([a, b, e, f]) => x > a && x < b && z > e && z < f);
      if (d >= 0 && this.look[d].st === 'locked') continue;
      M.glow([x, y, z], 1.9 + 0.5 * near, HUE[k], 0.5);
    }
    for (const [x, y, z, c] of h.dot) {
      if (c === 'red') {
        const on = Math.max(0, Math.sin(t * 2.1 + x)) ** 6;
        M.glow([x, y, z], (0.8 + on) * (1.5 - 0.7 * near), [1.8, 0.1, 0.06], 0.3 + on * 0.7);
      } else if (c === 'green') M.glow([x, y, z], 0.9, [0.1, 1.5, 0.5], 0.9);
      else M.glow([x, y, z], c === 'bulb' ? 0.7 : 0.9, [1.5, 1.0, 0.45], c === 'bulb' ? 0.95 : 0.8);
    }
    // snow over Northgate
    const [a, b, e, f] = h.block[3];
    const n = near > 0.2 ? 130 : 60;
    const r = dice(41);
    for (let i = 0; i < n; i++) {
      const v = 0.05 + r() * 0.05;
      const k = (r() + t * v) % 1;
      M.glow([mx(a - 2, b + 2, r()) + Math.sin(t * 0.8 + i) * 0.8, 30 * (1 - k) + 2, mx(e - 2, f + 4, r()) + Math.cos(t * 0.6 + i * 2) * 0.8], near > 0.2 ? 0.16 : 0.32, [1, 1.05, 1.15], 0.85 * Math.min(1, k * 8, (1 - k) * 8));
    }
    this.bits = this.bits.filter((q) => (q.life -= dt) > 0);
    for (const q of this.bits) {
      const dr = Math.exp(-dt * 1.7);
      for (const i of [0, 1, 2]) q.v[i] *= dr;
      q.v[1] -= dt * 9;
      const was: V3 = [q.p[0] - q.v[0] * 0.09, q.p[1] - q.v[1] * 0.09, q.p[2] - q.v[2] * 0.09];
      for (const i of [0, 1, 2]) q.p[i] += q.v[i] * dt;
      const k = Math.min(1, (q.life / q.max) * 1.6);
      M.streak(was, q.p, q.w, q.c, k);
      M.glow(q.p, q.w * 4.5, q.c, 0.22 * k);
    }
  }

  private frame(dt: number) {
    const { g, li } = this;
    if (g.lost) return;
    this.t += dt;
    this.step(dt);
    g.motes?.reset(this.eye, this.pose.c);
    for (const L of this.lits) {
      L.on += (L.to - L.on) * Math.min(1, dt * (L.to ? 1.6 : 7));
      L.b.n = Math.floor(L.n * L.on) * 6;
    }
    this.traffic(dt);
    this.flags();
    this.glows(dt);
    this.air(dt);
    // shadows only need doing again when we've moved
    const p = this.pose;
    const r = Math.min(135, p.d * 0.62);
    const box = [cl(p.c[0] - r, -120, 60), cl(p.c[0] + r, -60, 118), cl(p.c[2] - r, -72, 0), cl(p.c[2] + r, 0, 66)];
    if (!g.direct && (this.shAt.length === 0 || box.some((v, i) => Math.abs(v - this.shAt[i]) > 1.5))) {
      g.castShadows(li.L, [box[0], 0, box[2]], [box[1], 50, box[3]], this.blk, 0);
      this.shAt = box;
    }
    const at = Math.hypot(this.eye[0] - p.c[0], this.eye[1] - p.c[1], this.eye[2] - p.c[2]);
    // a long lens held close makes a model of anything
    g.dof = { at, k: at * (p.d < 160 ? 1.35 : 1.15) * cl((p.el - 0.3) / 0.25, 0.12, 1) };
    this.flash = Math.max(0, this.flash - dt * 1.9);
    g.flash = [...this.flashC, Math.min(1, this.flash * this.flash) * CALM.flash];
    g.begin(this.vp, li, { t: this.t, hype: 0, eye: this.eye });
    if (p.el < 0.62) {
      g.draw(this.skyB);
      g.draw(this.duskB, true);
      g.draw(this.moonB, true);
      g.draw(this.farB);
      g.draw(this.hazeB, true);
    }
    for (const b of this.blk) g.draw(b);
    g.draw(this.dynB);
    g.draw(this.glassB);
    for (const L of this.lits) g.draw(L.b);
    if (g.q > 0) g.glossFloor(this.waterB, [...(g.q > 1 ? [...this.blk, this.farB] : [this.farB]), ...this.lits.map((l) => l.b), this.signB, this.dynB].map((b): [Batch, number] => [b, 70]), 1.5, 0, 0.42);
    else g.floor(this.waterB);
    g.draw(this.signB, true);
    g.draw(this.flagB);
    g.draw(this.fxB, true, false, true);
    g.air(this.vp, [0.34, 0.3, 0.44], this.t);
    g.end();
  }
}

const MOON: V3 = [356, 101, -700];
/** Where the far shore starts. */
const BANK = -172;

/** The share of a block's windows with a light on. */
const onOf = (q: BlockLook) => (q.st === 'locked' ? 0.2 : q.st === 'next' ? 0.86 : 1);
/** Paint that's bright enough to see at night, and dull where the lights are off. */
function tame(c: RGBA, off: boolean, k = 1): RGBA {
  const m = Math.max(c[0], c[1], c[2]);
  const f = m < 0.16 ? 0.16 / Math.max(m, 0.02) : 1;
  const q: RGBA = [Math.min(1, c[0] * f * k), Math.min(1, c[1] * f * k), Math.min(1, c[2] * f * k), 1];
  return off ? dull(q) : q;
}

/** Four corners, the way it faces, and which one it is, for every window in a grid. */
function eachWin(w: number[], out: number, fn: (a: V3, b: V3, c: V3, d: V3, n: V3, i: number, j: number) => void) {
  const [, , ox, oy, oz, ux, uz, h, cols, rows, fw, fh] = w;
  const L = Math.hypot(ux, uz);
  const n: V3 = [-uz / L, 0, ux / L];
  const x = ox + n[0] * out;
  const z = oz + n[2] * out;
  const ch = h / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = (i + 0.5 - fw / 2) / cols;
      const b = (i + 0.5 + fw / 2) / cols;
      const y0 = oy + ch * (j + 0.5 - fh / 2);
      const y1 = oy + ch * (j + 0.5 + fh / 2);
      fn([x + ux * a, y0, z + uz * a], [x + ux * b, y0, z + uz * b], [x + ux * b, y1, z + uz * b], [x + ux * a, y1, z + uz * a], n, i, j);
    }
}

function rounded(x0: number, x1: number, z0: number, z1: number, r: number): [number, number][] {
  const o: [number, number][] = [];
  for (const [cx, cz, a0] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 90], [x0 + r, z0 + r, 180], [x1 - r, z0 + r, 270]])
    for (let k = 0; k <= 4; k++) {
      const a = (a0 + 22.5 * k) * DEG;
      o.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
  return o;
}
