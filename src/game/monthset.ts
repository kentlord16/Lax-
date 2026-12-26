// What a month puts up round every floor (see ../season.ts): one big thing behind each far corner, something along the top
// of the glass, its colours round the goalposts, its banner on the boards, its sign on the floor and its small stuff trodden
// in along the edges. The pieces are made in Blender (tools/blender/season.py) and coloured here. It's kept apart from the
// place itself (setdress.ts), so either can go up without the other.
import { type Bit, type Month, type MonthId, monthOf } from '../season';
import { BITS, SIGN, spray } from '../data/seasonart';
import { GOAL_H, GOAL_HALF, GOAL_X, HL, HW } from '../sim/types';
import { BIT_COLS } from './bits';
import { Batch, FL, GL3, GLOW, GLOSS, Geo, LIT, M4, RGBA, UNLIT, V3, mul, rgba } from './gl3';
import { loadModels, type SkinMesh } from './models';
import { lay, type Pal, PAL, SHINE, ZONES } from './setdress';

type Pack = Record<string, SkinMesh>;
let got: Promise<Pack | null> | null = null;
let have: Pack | null = null;
/** The pieces, fetched once. Null where they can't be had. */
export const getPieces = () => (got ??= loadModels('models/season.bin').then((m) => (have = m?.m ?? null)));
export const peekPieces = () => have;

const G = (x: number, y: number, z = 0): V3 => [x, z, y];
type Rnd = () => number;

/** A piece and its colours. `lit`: how hard its lamps shine; `soft`: it's cloth or petals, nothing on it shines. */
interface Piece {
  m: string;
  p: Pal;
  lit?: number;
  soft?: boolean;
}
export const BIG: Record<MonthId, Piece> = {
  jan: { m: 'snowman', soft: true, p: { a: '#2a6ad8', b: '#e8f3fb', c: '#ff8426', snow: '#eef6fc', wood: '#5a4030', metal: '#c3ccd6', white: '#f4f4f0', dark: '#17181c' } },
  feb: { m: 'broken', lit: 3.4, p: { a: '#ff2a68', b: '#ffd0de', c: '#ff7fae', warm: '#ffe6c4', red: '#ff86ac', dark: '#1d161b', white: '#f6eef2' } },
  mar: { m: 'clover', p: { a: '#2cae4c', b: '#23262c', c: '#8be68a', metal: '#ffc62e' } },
  apr: { m: 'duck', p: { a: '#ffd21a', b: '#ff7a14', c: '#e25c12', white: '#ffffff', dark: '#17181c' } },
  may: { m: 'blossom', soft: true, p: { a: '#ff62aa', b: '#ff9cc8', c: '#ffd2e6', stone: '#c2bbae', wood: '#6a4a36', dark: '#3c2d20' } },
  jun: { m: 'flamingo', lit: 0.5, p: { a: '#ff559c', b: '#2fbcf4', c: '#ff8cbf', d: '#ffd23f', white: '#ffffff', cool: '#38b6ee', dark: '#1a1a1f' } },
  jul: { m: 'rockets', lit: 5, p: { a: '#f5362c', b: '#2f6cf2', c: '#ffce38', d: '#d8b566', white: '#fff4e0', warm: '#ffb040', wood: '#8a6240' } },
  aug: { m: 'cone', lit: 0.8, p: { a: '#ff93c0', b: '#8ff0d6', c: '#5a2f1c', d: '#dba052', wood: '#b67c36', red: '#ff2c3c', white: '#ffffff', leaf: '#ffe14a', snow: '#ff6fae', stone: '#4ab8ff', metal: '#cfd5dc', dark: '#3a2018' } },
  sep: { m: 'books', p: { a: '#e2322a', b: '#3079d8', c: '#ffbe14', d: '#d8402c', leaf: '#2f9a58', white: '#f3ecda', metal: '#e6b944', wood: '#6b4a2e', stone: '#ecd0a8', snow: '#ff9ab4', dark: '#22242a' } },
  oct: { m: 'pumpkin', lit: 2.1, p: { a: '#f0660c', b: '#ffae48', warm: '#ffbe3c', leaf: '#68833a', wood: '#6e4c32' } },
  nov: { m: 'roast', p: { a: '#c8372a', b: '#b8662c', c: '#96501f', d: '#ffcf3a', snow: '#f6efe2', leaf: '#56a03c', metal: '#ccd2da', white: '#f4efe4', wood: '#6e4a2c' } },
  dec: { m: 'tree', lit: 4, p: { a: '#e5323a', b: '#ffcb42', c: '#3a88f0', leaf: '#1e7040', warm: '#ffd888', red: '#ff3d30', cool: '#62b8ff', metal: '#ffd25a', white: '#f6f4ee', wood: '#5a3e28' } },
};
/** What falls out of people. */
export const SMALL: Record<MonthId, Piece> = {
  jan: { m: 'mitten', soft: true, p: { a: '#2f8bea', b: '#f4fbff' } },
  feb: { m: 'sweetheart', p: { a: '#ff9cc2', b: '#f0165a' } },
  mar: { m: 'coin', p: { a: '#2fb04e', metal: '#ffcf3a' } },
  apr: { m: 'duckling', p: BIG.apr.p },
  may: { m: 'flower', soft: true, p: { a: '#ff7ab8', b: '#ffe27a', leaf: '#4fae5a' } },
  jun: { m: 'balloon', p: { a: '#22b8ff', b: '#0f86dc', white: '#e9fbff' } },
  jul: { m: 'cracker', lit: 6, p: { a: '#f5362c', b: '#2f6cf2', white: '#fff4e0', warm: '#ffb040' } },
  aug: { m: 'icepop', p: { a: '#ff6fae', b: '#ffe14a', c: '#5fe8cc', wood: '#e0b87c', white: '#ffffff' } },
  sep: { m: 'apple', p: { a: '#e2322a', wood: '#6b4a2e', leaf: '#4fae3a' } },
  oct: { m: 'candy', p: { a: '#ff7a1a', b: '#8a3cff' } },
  nov: { m: 'drumstick', p: { a: '#c06a2a', white: '#f6efe2' } },
  dec: { m: 'present', p: { a: '#e5323a', b: '#ffd25a' } },
};

/** A piece at the origin, facing +x, in feet. */
export function pieceGeo(q: Piece, pack: Pack, glow: number): Geo | null {
  const m = pack[q.m];
  if (!m) return null;
  const lamp = (hex: string, k: number): RGBA => {
    const c = rgba(hex);
    const f = (k / glow) ** (1 / 2.2);
    return [c[0] * f, c[1] * f, c[2] * f, 1];
  };
  const g = new Geo(m.nv + 1, m.ni + 3);
  const cols = ZONES.map((z, i) => (i >= 6 && i <= 8 ? lamp(q.p[z] ?? PAL[z], q.lit ?? 4) : rgba(q.p[z] ?? PAL[z])));
  lay(g, { m, x: 0, y: 0, z: 0, f: 0, K: m.k ?? 1, cols, mats: q.soft ? SHINE.map((f) => (f === GLOSS ? LIT : f)) : SHINE });
  return g;
}

/** Where the lamps on a piece are: the middle of each, how big, and what colour (as linear light). */
function lampsOf(m: SkinMesh, p: Pal): { p: V3; r: number; c: V3 }[] {
  const K = m.k ?? 1;
  const par = new Int32Array(m.nv).map((_, i) => i);
  const top = (i: number) => {
    while (par[i] !== i) i = par[i] = par[par[i]];
    return i;
  };
  const lit = (i: number) => m.zone[i] >= 6 && m.zone[i] <= 8;
  // (its corners are split where the faces meet at an angle: anything in the same place is the same lamp)
  const at = new Map<string, number>();
  for (let i = 0; i < m.nv; i++) {
    if (!lit(i)) continue;
    const k = [0, 1, 2].map((j) => Math.round(m.pos[i * 3 + j] * 200)).join();
    const was = at.get(k);
    if (was === undefined) at.set(k, i);
    else par[top(i)] = top(was);
  }
  for (let i = 0; i < m.ni; i += 3) if (lit(m.idx[i])) for (const j of [1, 2]) par[top(m.idx[i + j])] = top(m.idx[i]);
  const by = new Map<number, { lo: V3; hi: V3; z: number }>();
  for (let i = 0; i < m.nv; i++) {
    if (!lit(i)) continue;
    const r = top(i);
    let q = by.get(r);
    if (!q) by.set(r, (q = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], z: m.zone[i] }));
    for (let k = 0; k < 3; k++) {
      const v = m.pos[i * 3 + k] * K;
      if (v < q.lo[k]) q.lo[k] = v;
      if (v > q.hi[k]) q.hi[k] = v;
    }
  }
  return [...by.values()].map((q) => {
    const c = rgba(p[ZONES[q.z]] ?? PAL[ZONES[q.z]]);
    return { p: [0, 1, 2].map((k) => (q.lo[k] + q.hi[k]) / 2) as V3, r: Math.max(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]) / 2, c: [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2] as V3 };
  });
}

/** Turned `f`, `k` times the size, its foot at x, y, z. */
export function stand(m: M4, f: number, x: number, y: number, z = 0, k = 1) {
  const c = Math.cos(f) * k;
  const s = Math.sin(f) * k;
  m.set([c, 0, s, 0, 0, k, 0, 0, -s, 0, c, 0, x, z, y, 1]);
  return m;
}

// ---------------------------------------------------------------- along the top of the glass

/** One stretch of it. `a` to `b` are the tops of two posts. */
type Span = (g: Geo, a: V3, b: V3, n: number, i: number) => void;

function hang(m: Month, R: Rnd, lamp: (hex: string, k: number) => RGBA, bulbs: MonthSet['bulbs']): Span {
  const cols = (m.id === 'dec' ? ['#ff3a30', '#ffd25a', '#35d06a', '#4aa8ff'] : [m.c1, m.c2, m.c3]).map((h) => rgba(h));
  const hex = m.id === 'dec' ? ['#ff3a30', '#ffd25a', '#35d06a', '#4aa8ff'] : [m.c1, m.c2, m.c3];
  const wire = rgba('#15161a');
  const on = (a: V3, b: V3, u: number, sag: number): V3 => {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * l * sag, a[2] + (b[2] - a[2]) * u];
  };
  const string = (g: Geo, p: V3, q: V3, w = 0.05) => g.quad([p[0], p[1] + w, p[2]], [q[0], q[1] + w, q[2]], [q[0], q[1] - w, q[2]], [p[0], p[1] - w, p[2]], wire, UNLIT, undefined, [0, 1, 0]);
  /** Straight at whoever's playing. */
  const inward = (p: V3): V3 => {
    const l = Math.hypot(p[0] * 0.5, p[2]) || 1;
    return [(-p[0] * 0.5) / l, 0, -p[2] / l];
  };
  let c = 0;
  if (m.rope === 'bulbs')
    return (g, a, b, n) => {
      const k = Math.max(1, Math.round(n / 2.9));
      let p = a;
      for (let j = 1; j <= k; j++) {
        const q = on(a, b, j / k, 0.085);
        string(g, p, q);
        const h = hex[c++ % hex.length];
        const o: V3 = [q[0], q[1] - 0.34, q[2]];
        g.abox([q[0], q[1] - 0.06, q[2]], 0.09, 0.1, 0.09, wire, LIT);
        g.ball(o, 0.27, lamp(h, 4.2), 5, 4, GLOW);
        const l = rgba(h);
        bulbs.push({ p: o, r: 1.2, c: [l[0] ** 2.2 * 1.5, l[1] ** 2.2 * 1.5, l[2] ** 2.2 * 1.5] });
        p = q;
      }
    };
  if (m.rope === 'flags')
    return (g, a, b, n) => {
      const k = Math.max(1, Math.round(n / 1.9));
      const d: V3 = [(b[0] - a[0]) / n, 0, (b[2] - a[2]) / n];
      const f = inward([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2]);
      for (let j = 0; j < k; j++) {
        const p = on(a, b, j / k, 0.05);
        const q = on(a, b, (j + 1) / k, 0.05);
        string(g, p, q, 0.04);
        const o = on(a, b, (j + 0.5) / k, 0.05);
        const col = mul(cols[c++ % cols.length], 0.92 + R() * 0.16);
        const w = 0.74;
        // each caught by the wind in its own way
        const out = (R() - 0.35) * 0.7;
        const tw = (R() - 0.5) * 0.4;
        const tip: V3 = [o[0] + f[0] * out + d[0] * tw, o[1] - 1.75, o[2] + f[2] * out + d[2] * tw];
        const nr: V3 = [f[0] + d[0] * tw, 0.25 - out * 0.5, f[2] + d[2] * tw];
        const l = Math.hypot(nr[0], nr[1], nr[2]);
        const nn: V3 = [nr[0] / l, nr[1] / l, nr[2] / l];
        g.tri(g.vert([o[0] - d[0] * w, o[1] - 0.02, o[2] - d[2] * w], nn, -1, -1, col, LIT), g.vert([o[0] + d[0] * w, o[1] - 0.02, o[2] + d[2] * w], nn, -1, -1, col, LIT), g.vert(tip, nn, -1, -1, mul(col, 0.86), LIT));
      }
    };
  if (m.rope === 'garland') {
    const leaves = m.id === 'may' ? ['#3f9a4a', '#5cb85a', '#2f7d3e'].map((h) => rgba(h)) : BIT_COLS[m.id].map((h) => rgba(h));
    const blooms = [m.c1, '#ffffff', m.c3].map((h) => rgba(h));
    return (g, a, b, n) => {
      const k = Math.max(1, Math.round(n / 0.36));
      for (let j = 0; j < k; j++) {
        const o = on(a, b, (j + 0.5) / k, 0.07);
        const an = R() * 6.283;
        const up = R() * 6.283;
        // a leaf, stuck in whichever way
        const s = 0.42 + R() * 0.3;
        const u: V3 = [Math.cos(an) * s, Math.sin(up) * s * 0.7, Math.sin(an) * s];
        const v: V3 = [-Math.sin(an) * s * 0.55, Math.cos(up) * s * 0.55, Math.cos(an) * s * 0.55];
        const q: V3 = [o[0] + (R() - 0.5) * 0.4, o[1] + (R() - 0.5) * 0.5, o[2] + (R() - 0.5) * 0.4];
        const nr = inward(q);
        g.quad([q[0] - u[0], q[1] - u[1], q[2] - u[2]], [q[0] + v[0], q[1] + v[1], q[2] + v[2]], [q[0] + u[0], q[1] + u[1], q[2] + u[2]], [q[0] - v[0], q[1] - v[1], q[2] - v[2]], mul(leaves[c++ % leaves.length], 0.8 + R() * 0.4), LIT, undefined, [nr[0], 0.5, nr[2]]);
        if (m.id !== 'may' || j % 5) continue;
        // and a flower every so often, facing in
        const e = blooms[(j / 5) % blooms.length | 0];
        const f: V3 = [o[0] + nr[0] * 0.5, o[1], o[2] + nr[2] * 0.5];
        const sd: V3 = [-nr[2], 0, nr[0]];
        const mid = g.vert(f, nr, -1, -1, mul(e, 0.8), LIT);
        const pt = (t: number, r: number) => g.vert([f[0] + sd[0] * Math.cos(t) * r + nr[0] * 0.12, f[1] + Math.sin(t) * r, f[2] + sd[2] * Math.cos(t) * r + nr[2] * 0.12], nr, -1, -1, e, LIT);
        for (let i = 0; i < 5; i++) {
          const t = (i / 5) * 6.283 + an;
          const p0 = pt(t - 0.52, 0.42);
          const p1 = pt(t, 0.62);
          const p2 = pt(t + 0.52, 0.42);
          g.tri(mid, p0, p1);
          g.tri(mid, p1, p2);
        }
        g.ball([f[0] + nr[0] * 0.14, f[1], f[2] + nr[2] * 0.14], 0.17, rgba('#ffd23f'), 5, 3, LIT);
      }
    };
  }
  // ice: a lid of snow on the rail and what's hanging off it
  const snow = rgba('#f2f8fd');
  const ice: RGBA = [0.66, 0.86, 1, 1];
  return (g, a, b, n) => {
    g.tube([a[0], a[1] - 0.04, a[2]], [b[0], b[1] - 0.04, b[2]], null, 0.3, 0.24, 0.3, 0.24, snow, 6, false, LIT);
    const k = Math.max(1, Math.round(n / 0.62));
    for (let j = 0; j < k; j++) {
      const o = on(a, b, (j + R()) / k, 0);
      const l = 0.25 + R() ** 2.4 * 2.5;
      const r = 0.07 + l * 0.055;
      g.tube([o[0], o[1] - 0.12, o[2]], [o[0], o[1] - 0.12 - l, o[2]], null, r, r, 0.012, 0.012, ice, 4, false, GLOSS);
    }
  };
}

// ---------------------------------------------------------------- the lot of it

const POLE: Partial<Record<MonthId, [string, string]>> = { dec: ['#ffffff', '#e5232f'], jan: ['#ffffff', '#2f7fe0'], feb: ['#ffffff', '#ff2f6f'], mar: ['#ffffff', '#1fa648'], may: ['#ffffff', '#ff7ab8'], jul: ['#ffffff', '#2f6cf2'], sep: ['#17181c', '#ffc21a'], oct: ['#17181c', '#ff7a1a'], nov: ['#ffcf5a', '#9a3f1e'] };
const NEAR = 24;

export class MonthSet {
  /** Small lights, for the glow round them. */
  bulbs: { p: V3; r: number; c: V3 }[] = [];
  /** Lamps on the big thing: as if it stood at the origin. */
  private lamps: { p: V3; r: number; c: V3 }[] = [];
  private rope: { b: Batch; lo: V3; hi: V3 }[] = [];
  tape: Batch | null = null;
  private big: Batch | null = null;
  private tall = 12;
  private small: Batch | null = null;
  /** What makes the small one the size a thing has to be to be seen from the stands. */
  size = 1;
  private gone = false;
  /** Where the big thing is: behind the glass in each corner. */
  private spots: { m: M4; x: number; y: number; k: number }[] = [];
  /** And, on the pages with somebody stood on the floor, near him: set by whoever has him. x, y, turn, size. */
  home: { x: number; y: number; f: number; k: number } | null = null;
  private hm: M4 = new Float32Array(16);

  constructor(
    private gl: GL3,
    readonly month: Month,
    /** The boards' outline. */
    loop: [number, number][],
    R: Rnd,
    private glow: number,
    /** No rope where somebody's already hung one. */
    o: { rope: boolean; corners: [number, number][] },
  ) {
    const lamp = (hex: string, k: number): RGBA => {
      const c = rgba(hex);
      const f = (k / glow) ** (1 / 2.2);
      return [c[0] * f, c[1] * f, c[2] * f, 1];
    };
    if (o.rope) {
      const posts = loop.filter((_, i) => i % 2 === 0 || i === loop.length - 1);
      const span = hang(month, R, lamp, this.bulbs);
      const each = Math.ceil((posts.length - 1) / 12);
      for (let i = 0; i < posts.length - 1; i += each) {
        const g = new Geo(4000, 12000);
        const lo: V3 = [1e9, 6.5, 1e9];
        const hi: V3 = [-1e9, 9.8, -1e9];
        for (let j = i; j < Math.min(posts.length - 1, i + each); j++) {
          const [a, b] = [posts[j], posts[j + 1]];
          span(g, G(a[0], a[1], 9.3), G(b[0], b[1], 9.3), Math.hypot(b[0] - a[0], b[1] - a[1]), j);
          for (const q of [a, b]) {
            lo[0] = Math.min(lo[0], q[0]);
            hi[0] = Math.max(hi[0], q[0]);
            lo[2] = Math.min(lo[2], q[1]);
            hi[2] = Math.max(hi[2], q[1]);
          }
        }
        this.rope.push({ b: gl.batch(g, null), lo, hi });
      }
    }
    // the posts, taped
    {
      const g = new Geo(6000, 18000);
      const [c1, c2] = (POLE[month.id] || [month.c2, month.c1]).map((h) => rgba(h));
      const r = 0.215;
      for (const sd of [-1, 1]) {
        const x = sd * GOAL_X;
        for (const y of [-GOAL_HALF, GOAL_HALF]) for (let i = 0; i < 8; i++) g.tube(G(x, y, 0.34 + i * 0.56), G(x, y, 0.34 + (i + 1) * 0.56), null, r, r, r, r, i % 2 ? c1 : c2, 9, false, LIT);
        for (let i = 0; i < 11; i++) g.tube(G(x, -GOAL_HALF + (i * GOAL_HALF * 2) / 11, GOAL_H), G(x, -GOAL_HALF + ((i + 1) * GOAL_HALF * 2) / 11, GOAL_H), null, r, r, r, r, i % 2 ? c1 : c2, 9, false, LIT);
      }
      this.tape = gl.batch(g, null);
    }
    // (the one that lies low has to be a big one to be seen over the boards)
    const k = month.id === 'nov' ? 1.3 : 1;
    for (const [x, y] of o.corners) this.spots.push({ m: stand(new Float32Array(16), Math.atan2(-y * 0.8, 62 * Math.sign(x) - x), x, y, 0, k), x, y, k });
    if (peekPieces()) this.fill();
    else getPieces().then(() => !this.gone && !gl.lost && this.fill());
  }

  /** The pieces have come. */
  private fill() {
    const pk = peekPieces();
    if (!pk) return;
    const id = this.month.id;
    const b = pieceGeo(BIG[id], pk, this.glow);
    const s = pieceGeo(SMALL[id], pk, this.glow);
    if (b) {
      this.big = this.gl.batch(b, null);
      this.tall = 0;
      for (let i = 0; i < b.nv; i++) this.tall = Math.max(this.tall, b.v[i * FL + 1]);
      this.lamps = lampsOf(pk[BIG[id].m], BIG[id].p).filter((q) => q.r > 0.1);
    }
    if (s) {
      this.small = this.gl.batch(s, null);
      let [w, h, d] = [0, 0, 0];
      for (let i = 0; i < s.nv; i++) {
        w = Math.max(w, Math.abs(s.v[i * FL]) * 2);
        h = Math.max(h, s.v[i * FL + 1]);
        d = Math.max(d, Math.abs(s.v[i * FL + 2]) * 2);
      }
      this.size = 2.5 / Math.max(0.3, (w + h + d + Math.max(w, h, d)) / 4);
    }
  }

  /** Whatever can be seen of it. */
  draw(eye: V3, vis: (lo: V3, hi: V3) => boolean) {
    const { gl } = this;
    for (const q of this.rope) {
      // (right by the lens it'd only be in the way)
      const d = Math.hypot(Math.max(q.lo[0] - eye[0], 0, eye[0] - q.hi[0]), Math.max(q.lo[1] - eye[1], 0, eye[1] - q.hi[1]), Math.max(q.lo[2] - eye[2], 0, eye[2] - q.hi[2]));
      if (d > NEAR && vis(q.lo, q.hi)) gl.draw(q.b);
    }
    if (this.tape) gl.draw(this.tape);
    if (!this.big) return;
    for (const q of this.spots) if (Math.hypot(q.x - eye[0], q.y - eye[2]) > 46 && vis([q.x - 6, 0, q.y - 6], [q.x + 6, this.tall, q.y + 6])) gl.moved(this.big, q.m);
    const h = this.home;
    if (h) gl.moved(this.big, stand(this.hm, h.f, h.x, h.y, 0, h.k));
  }

  /** The small one, stood somewhere. */
  drop(m: M4) {
    if (this.small) this.gl.moved(this.small, m);
  }

  /** What's got a light on it, and where: `out` is called for each. */
  lit(eye: V3, out: (p: V3, r: number, c: V3, i: number) => void) {
    this.bulbs.forEach((q, i) => {
      if (Math.hypot(q.p[0] - eye[0], q.p[1] - eye[1], q.p[2] - eye[2]) > NEAR) out(q.p, q.r, q.c, i);
    });
    if (!this.big || !this.lamps.length) return;
    const h = this.home;
    const at = this.spots.filter((q) => Math.hypot(q.x - eye[0], q.y - eye[2]) > 46).map((q) => [q.m, 1] as [M4, number]);
    if (h) at.push([stand(this.hm, h.f, h.x, h.y, 0, h.k), h.k]);
    for (const [m, k] of at)
      this.lamps.forEach((q, i) => {
        const [x, y, z] = q.p;
        out([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], Math.min(4.5, 0.5 + q.r * 2.2) * k, q.c, i * 3);
      });
  }

  /** What darkens the ground under it: x, y, how far. */
  feet(): [number, number, number][] {
    const h = this.home;
    return [...(this.big ? this.spots.map((q) => [q.x, q.y, 6.5] as [number, number, number]) : []), ...(h && this.big ? [[h.x, h.y, 6 * h.k] as [number, number, number]] : [])];
  }

  free() {
    this.gone = true;
    for (const b of [...this.rope.map((q) => q.b), this.tape, this.big, this.small]) if (b) this.gl.free(b);
    this.rope = [];
    this.tape = this.big = this.small = null;
  }
}

// ---------------------------------------------------------------- paint

const lum = (h: string) => {
  const c = rgba(h);
  return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
};

/** The month's banner on the boards: `x`, `w` wide, between the trim and the kick strip. */
export function banner(g: CanvasRenderingContext2D, m: Month, x: number, y: number, w: number, h: number, font: string) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = m.c1;
  g.fillRect(x, y, w, h);
  // cut on the slant at both ends
  for (const [c, o] of [[m.c3, 0], [m.c2, 14]] as [string, number][]) {
    g.fillStyle = c;
    for (const sd of [0, 1]) {
      const e = sd ? x + w - o : x + o;
      const k = sd ? -1 : 1;
      g.beginPath();
      g.moveTo(e, y);
      g.lineTo(e + k * (o ? 5 : 22), y);
      g.lineTo(e + k * (o ? -7 : 10), y + h);
      g.lineTo(e - k * 12, y + h);
      g.fill();
    }
  }
  const ink = lum(m.c1) > 0.52 ? '#14151a' : '#ffffff';
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = 33;
  do g.font = `${px}px ${font}`;
  while (g.measureText(m.name).width > w - 118 && --px > 14);
  g.fillText(m.name, x + w / 2, y + h / 2 + 1);
  const at = Math.min(w / 2 - 38, g.measureText(m.name).width / 2 + 27);
  g.fillStyle = lum(m.c1) > 0.52 ? m.c3 : m.c2;
  for (const sd of [-1, 1]) spray(g, SIGN[m.id], x + w / 2 + sd * at, y + h / 2, 37);
  g.restore();
}

/** What its sign's sprayed in, where the loud colour wouldn't do. */
const CAN: Partial<Record<MonthId, string>> = { dec: '#3fd070', jan: '#bfe9ff', nov: '#ff9a3c', jul: '#ff5a44' };

/** Its sign on the floor either side of each net, and what's been trodden in along the boards. `g` is in feet from centre floor. */
export function monthFloor(g: CanvasRenderingContext2D, m: Month, floor: string, R: Rnd, loop: [number, number][], ice = false) {
  const light = lum(floor) > 0.6;
  const S = 17.5;
  // the paint's been on there since the first of the month: people have run on it
  const Q = 256;
  const c = document.createElement('canvas');
  c.width = c.height = Q;
  const q = c.getContext('2d')!;
  // (up the floor is up: that's the way everybody's looking)
  for (const x of [-50, 50])
    for (const y of [-27, 27]) {
      q.globalCompositeOperation = 'source-over';
      q.clearRect(0, 0, Q, Q);
      q.fillStyle = light ? m.c3 : (CAN[m.id] ?? m.c1);
      spray(q, SIGN[m.id], Q / 2, Q / 2, Q * 0.86, Math.PI / 2 + Math.sign(y) * -0.14);
      q.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 150; i++) {
        q.globalAlpha = 0.25 + R() * 0.6;
        q.beginPath();
        q.ellipse(R() * Q, R() * Q, 1 + R() * 7, 1 + R() * 3, R() * 3, 0, 6.283);
        q.fill();
      }
      for (let i = 0; i < 13; i++) {
        q.globalAlpha = 0.3 + R() * 0.4;
        q.lineWidth = 1 + R() * 3.5;
        q.beginPath();
        const a = R() * 6.283;
        const [px, py] = [R() * Q, R() * Q];
        q.moveTo(px, py);
        q.quadraticCurveTo(px + Math.cos(a) * 40, py + Math.sin(a) * 40, px + Math.cos(a + 0.5) * 90, py + Math.sin(a + 0.5) * 90);
        q.stroke();
      }
      q.globalAlpha = 1;
      const w = S / 0.86;
      g.globalAlpha = light ? 0.3 : 0.3;
      g.drawImage(c, x - w / 2, y - w / 2, w, w);
      // where the can was held too close
      g.fillStyle = light ? m.c3 : (CAN[m.id] ?? m.c1);
      g.globalAlpha = 0.2;
      for (let i = 0; i < 26; i++) {
        const a = R() * 6.283;
        const r = S * (0.42 + R() * 0.2);
        g.beginPath();
        g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.06 + R() * 0.16, 0, 6.283);
        g.fill();
      }
    }
  // in along the boards, thick at the edge and gone in a few feet
  const bit: Bit = m.litter;
  const cols = bit === 'flake' ? ['#ffffff', '#eef7ff'] : bit === 'star' ? [m.c1, m.c2, m.c3] : bit === 'drop' ? ['#58b4dc', '#7cc9e6'] : bit === 'sheet' ? ['#d8ccab', '#c9bd9c', '#e0d8c0'] : bit === 'leaf' ? BIT_COLS.nov : BIT_COLS[m.id];
  const put = (n: number, deep: number, f: (x: number, y: number, k: number, d: number) => void) => {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(R() * (loop.length - 1));
      const u = R();
      const [a, b] = [loop[j], loop[j + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (R() > l / 10.5) continue;
      const px = a[0] + (b[0] - a[0]) * u;
      const py = a[1] + (b[1] - a[1]) * u;
      const d = R() ** 2.1 * deep;
      let [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      if (nx * px + ny * py > 0) [nx, ny] = [-nx, -ny];
      f(px + nx * d, py + ny * d, R(), d / deep);
    }
  };
  if (bit === 'flake') {
    if (ice) return;
    // blown up against them
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = '#eef6fc';
    for (const [w, a] of [[9, 0.07], [6.4, 0.1], [4, 0.16], [2.2, 0.26]]) {
      g.lineWidth = w;
      g.globalAlpha = a;
      g.beginPath();
      loop.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    g.restore();
    put(1300, 6.5, (x, y, k, d) => {
      const r = 0.5 + k * 1.7 * (1 - d * 0.7);
      const c = g.createRadialGradient(x, y, 0, x, y, r);
      c.addColorStop(0, `rgba(240,247,253,${0.5 * (1 - d)})`);
      c.addColorStop(1, 'rgba(240,247,253,0)');
      g.fillStyle = c;
      g.globalAlpha = 1;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    });
    return;
  }
  // (nothing white and nothing round out where the ball is: it's hard enough to see)
  const [n, deep, size, al] = bit === 'sheet' ? [210, 7, 1.8, 0.62] : bit === 'drop' ? [300, 9, 1.2, 0.5] : [420, 11, bit === 'leaf' ? 1.75 : 1.35, 0.86];
  put(n, deep, (x, y, k, d) => {
    g.fillStyle = cols[Math.floor(k * 97) % cols.length];
    g.globalAlpha = (1 - d * 0.45) * (light ? al * 0.92 : al);
    spray(g, BITS[bit], x, y, size * (0.75 + k * 0.5), k * 60);
  });
  g.globalAlpha = 1;
}

/** This month, or none of it: scripts and the store's pictures can ask for another (`?month=oct`), or for none (`?month=0`). */
export function monthNow(): Month | null {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('month');
  return q === '0' ? null : ((q && MONTH_BY[q]) || monthOf());
}
const MONTH_BY = Object.fromEntries((Object.keys(BIG) as MonthId[]).map((id, i) => [id, monthOf(new Date(2026, i, 1))])) as Record<string, Month>;
