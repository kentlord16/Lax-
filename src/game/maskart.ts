// Paints goalie masks. The shell is laid out flat from a point over the brow (nothing on it is ever far from the middle of the
// picture, and the one place where it all runs together is down his neck where there's no shell), and everything's drawn on it by
// where it is on the mask: so far round from the front, so far up. The players' shader reads it back the same way.
import { MASKS } from '../data/masks';

const FONT = '"Anton", "Lax Marks", Impact, "Arial Black", sans-serif';
const MARKER = '"Permanent Marker", "Lax Marks", cursive';

type V = [number, number, number];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const step = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Where it's laid out from (forward, up), and how many radians the picture is across. */
const AX = 0.6428;
const AY = 0.766;
const SPAN = 5.95;
/** The same sum for the shader: `p` from the middle of his head, forward, up, right. */
export const MASK_UV = `
vec2 maskAt(vec3 p){
  vec3 m = normalize(vec3((p.x + 0.03) / 0.62, (p.y < 0.0 ? p.y / 1.45 : p.y) / 0.57, p.z / 0.52));
  vec2 q = vec2(m.z, m.y * ${AX} - m.x * ${AY});
  return 0.5 + q / max(length(q), 1e-4) * acos(clamp(m.x * ${AX} + m.y * ${AY}, -1.0, 1.0)) / ${SPAN};
}`;
function uv(p: V): [number, number] {
  let x = (p[0] + 0.03) / 0.62;
  let y = (p[1] < 0 ? p[1] / 1.45 : p[1]) / 0.57;
  let z = p[2] / 0.52;
  const l = Math.hypot(x, y, z) || 1;
  x /= l;
  y /= l;
  z /= l;
  const u = y * AX - x * AY;
  const k = (Math.acos(clamp(x * AX + y * AY, -1, 1)) / SPAN / Math.max(1e-4, Math.hypot(z, u))) as number;
  return [0.5 + z * k, 0.5 + u * k];
}

// ---------------------------------------------------------------- the shell (the outside of tools/blender/lids.py mask())

const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k0 = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2) + 1e-9;
  const k1 = Math.sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2) + 1e-9;
  return (k0 * (k0 - 1)) / k1;
};
const su = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};
const shell = (x: number, y: number, z: number) => su(su(ell(x + 0.03, y < 0 ? y / 1.45 : y, z, 0.62, 0.57, 0.52), ell(x - 0.2, y + 0.45, z, 0.36, 0.34, 0.31), 0.16), ell(x + 0.28, y + 0.32, z, 0.32, 0.24, 0.4), 0.12);
/** Out from `o` along `d` to the outside of the shell. */
function hit(o: V, d: V): V {
  let a = 0;
  let b = 1.2;
  for (let i = 0; i < 24; i++) {
    const t = (a + b) / 2;
    if (shell(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t) < 0) a = t;
    else b = t;
  }
  return [o[0] + d[0] * a, o[1] + d[1] * a, o[2] + d[2] * a];
}
/** On the front, by how far out and how far up. */
const front = (z: number, y: number): V => hit([0, y, z], [1, 0, 0]);
/** Anywhere, by how far round from the front (radians, + his right) and how far up. */
const round = (az: number, y: number): V => hit([-0.03, Math.max(y, -0.76 + 0.29 * step(-Math.cos(az), -0.45, 0.6)), 0], [Math.cos(az), 0, Math.sin(az)]);
/** Over the top: 0 the front, a quarter turn the crown, a half turn the back; so far off the middle. */
const over = (t: number, z: number): V => hit([-0.03, 0, z], [Math.cos(t), Math.sin(t), 0]);
/** Which way's up and which way's right, lying on it. */
function lie(p: V): { up: V; rt: V } {
  let n: V = [(p[0] + 0.03) / 0.384, (p[1] < 0 ? p[1] / 2.1 : p[1]) / 0.325, p[2] / 0.27];
  const l = Math.hypot(...n);
  n = [n[0] / l, n[1] / l, n[2] / l];
  // (right on top of his head, up is back)
  const y: V = n[1] > 0.93 ? [-1, 0, 0] : [0, 1, 0];
  const k = n[0] * y[0] + n[1] * y[1];
  let up: V = [y[0] - n[0] * k, y[1] - n[1] * k, -n[2] * k];
  const m = Math.hypot(...up);
  up = [up[0] / m, up[1] / m, up[2] / m];
  return { up, rt: [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]] };
}
const off = (p: V, f: { up: V; rt: V }, x: number, y: number): V => [p[0] + f.rt[0] * x + f.up[0] * y, p[1] + f.rt[1] * x + f.up[1] * y, p[2] + f.rt[2] * x + f.up[2] * y];

/** Round the edge of the hole he looks out of, clockwise from the middle of the brow: [out, up], and which way is off it. */
const EDGE: [number, number, number, number][] = (() => {
  const P: [number, number][] = [];
  for (let i = 0; i <= 14; i++) P.push([(0.33 * i) / 14, 0.1 + 0.06 * step((0.33 * i) / 14, 0.12, 0.32)]);
  for (let i = 1; i <= 24; i++) {
    const y = 0.16 - (0.62 * i) / 24;
    P.push([0.33 - 0.15 * step(-y, 0.15, 0.46), y]);
  }
  for (let i = 1; i <= 6; i++) P.push([0.18 * (1 - i / 6), -0.46]);
  const all = [...P, ...P.slice(1, -1).reverse().map(([z, y]): [number, number] => [-z, y])];
  const n = all.length;
  return all.map(([z, y], i) => {
    // (looked at over a few points either side, so the corners come out round)
    const a = all[(i + n - 2) % n];
    const b = all[(i + 2) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [z, y, -(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
})();
const LONG = EDGE.map((e, i) => Math.hypot(EDGE[(i + 1) % EDGE.length][0] - e[0], EDGE[(i + 1) % EDGE.length][1] - e[1]));
const ROUND = LONG.reduce((a, b) => a + b, 0);
/** The place `u` of the way round it, `o` feet off it. */
function rim(u: number, o: number): V {
  let d = (((u % 1) + 1) % 1) * ROUND;
  let i = 0;
  while (d > LONG[i]) d -= LONG[i++];
  const a = EDGE[i];
  const b = EDGE[(i + 1) % EDGE.length];
  const t = d / LONG[i];
  const q = a.map((v, k) => v + (b[k] - v) * t);
  return front(q[0] + q[2] * o, q[1] + q[3] * o);
}

// ---------------------------------------------------------------- the brush

const hexa = (c: string, a: number) => {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const mixc = (a: string, b: string, k: number) => {
  const p = parseInt(a.slice(1), 16);
  const q = parseInt(b.slice(1), 16);
  const f = (s: number) => Math.round(((p >> s) & 255) + (((q >> s) & 255) - ((p >> s) & 255)) * k);
  return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
};
interface Eye {
  /** Half as wide and half as tall as it is. */
  w: number;
  h: number;
  /** Outside corner up, in radians. */
  tilt?: number;
  white: string;
  iris: string;
  /** How big the coloured bit is, and whether what's in it is a slit. */
  r?: number;
  slit?: boolean;
  line?: string;
  lit?: boolean;
  /** How far the brow cuts across the top of it. */
  brow?: number;
}

class Paint {
  /** Dots to a foot. */
  k: number;
  private s = 7;
  constructor(
    readonly g: CanvasRenderingContext2D,
    readonly N: number,
  ) {
    this.k = N / SPAN / 0.57;
    g.lineCap = g.lineJoin = 'round';
  }
  r() {
    this.s = (this.s * 48271) % 2147483647;
    return this.s / 2147483647;
  }
  px(p: V): [number, number] {
    const q = uv(p);
    return [q[0] * this.N, q[1] * this.N];
  }
  private trace(P: V[]) {
    const g = this.g;
    g.beginPath();
    let a = P[0];
    let A = this.px(a);
    g.moveTo(A[0], A[1]);
    for (let i = 1; i <= P.length; i++) {
      const b = P[i % P.length];
      const B = this.px(b);
      // (what's straight on the shell is bent on the picture, most of all down the back of his head: a long way goes there in short ones)
      const n = Math.min(16, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 14));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const q = this.px([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        g.lineTo(q[0], q[1]);
      }
      g.lineTo(B[0], B[1]);
      a = b;
      A = B;
    }
    g.closePath();
  }
  /** Lit from inside: what's under the path keeps its colour and gives half its cover away, which is how the shader knows. */
  private burn() {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fill();
    g.restore();
  }
  poly(P: V[], col: string, lit = false) {
    this.trace(P);
    this.g.fillStyle = col;
    this.g.fill();
    if (lit) this.burn();
  }
  /** A stroke lying on the shell, as wide as `w` says all the way along (0 one end, 1 the other). */
  strip(P: V[], w: number | ((t: number) => number), col: string, lit = false) {
    const L: V[] = [];
    const R: V[] = [];
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i];
      const f = lie(p);
      const a = P[Math.max(0, i - 1)];
      const b = P[Math.min(n - 1, i + 1)];
      const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const x = d[0] * f.rt[0] + d[1] * f.rt[1] + d[2] * f.rt[2];
      const y = d[0] * f.up[0] + d[1] * f.up[1] + d[2] * f.up[2];
      const l = Math.hypot(x, y) || 1;
      const h = (typeof w === 'number' ? w : w(i / (n - 1))) / 2;
      L.push(off(p, f, (-y / l) * h, (x / l) * h));
      R.push(off(p, f, (y / l) * h, (-x / l) * h));
    }
    this.poly([...L, ...R.reverse()], col, lit);
  }
  disc(p: V, rx: number, ry: number, col: string, rot = 0, lit = false) {
    const f = lie(p);
    const P: V[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      P.push(off(p, f, x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)));
    }
    this.poly(P, col, lit);
  }
  /** Out of the airbrush. */
  soft(p: V, r: number, col: string, a = 1) {
    const g = this.g;
    const [x, y] = this.px(p);
    const q = g.createRadialGradient(x, y, 0, x, y, r * this.k);
    q.addColorStop(0, hexa(col, a));
    q.addColorStop(0.5, hexa(col, a * 0.55));
    q.addColorStop(1, hexa(col, 0));
    g.fillStyle = q;
    g.fillRect(x - r * this.k, y - r * this.k, r * 2 * this.k, r * 2 * this.k);
  }
  both(f: (sd: 1 | -1) => void) {
    f(1);
    f(-1);
  }
  /** Round the hole he looks out of, from `a` to `b` feet off it. */
  band(a: number, b: number, col: string, lit = false) {
    const g = this.g;
    const n = 90;
    g.beginPath();
    for (const o of [b, a]) {
      for (let i = 0; i <= n; i++) {
        const q = this.px(rim(i / n, o));
        if (i) g.lineTo(q[0], q[1]);
        else g.moveTo(q[0], q[1]);
      }
      g.closePath();
    }
    g.fillStyle = col;
    g.fill('evenodd');
    if (lit) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fill('evenodd');
      g.restore();
    }
  }
  /** Teeth all the way round it, biting in. */
  teeth(n: number, deep: number, col: string, line: string, skip = 0) {
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      if (Math.abs(u - 0.5) < skip) continue;
      const big = 0.82 + 0.3 * this.r();
      const h = 0.46 / n;
      const T: V[] = [rim(u - h, deep), rim(u - h * 0.8, deep * 0.55), rim(u - h * 0.1, deep * (1 - big)), rim(u + h * 0.1, deep * (1 - big)), rim(u + h * 0.8, deep * 0.55), rim(u + h, deep)];
      this.poly(T, line);
      const c = T.map((_, k): V => {
        const q = [rim(u - h * 0.84, deep - 0.004), rim(u - h * 0.62, deep * 0.55), rim(u - h * 0.02, deep * (1.12 - big)), rim(u + h * 0.02, deep * (1.12 - big)), rim(u + h * 0.62, deep * 0.55), rim(u + h * 0.84, deep - 0.004)];
        return q[k];
      });
      this.poly(c, col);
    }
  }
  /** A painted eye. `sd` 1 his right, -1 his left, 0 in the middle. */
  eye(p: V, sd: number, e: Eye) {
    const f = lie(p);
    const t = (e.tilt || 0) * (sd || 1);
    const c = Math.cos(t);
    const s = Math.sin(t);
    const m = sd || 1;
    const at = (x: number, y: number) => {
      const X = x * m;
      return off(p, f, X * c - y * s, X * s + y * c);
    };
    const shape = (g: number): V[] => {
      const P: V[] = [];
      for (let i = 0; i <= 20; i++) {
        const u = -1 + i / 10;
        P.push(at(u * (e.w + g), Math.min((e.h + g) * Math.pow(1 - u * u, 0.7), e.brow === undefined ? 9 : e.brow * e.h + g + u * e.h * 0.55)));
      }
      for (let i = 19; i > 0; i--) {
        const u = -1 + i / 10;
        P.push(at(u * (e.w + g), -(e.h * 0.8 + g) * Math.pow(1 - u * u, 0.8)));
      }
      return P;
    };
    this.poly(shape(0.02), e.line || '#0c0b0d');
    this.poly(shape(0), e.white, e.lit);
    const g = this.g;
    g.save();
    this.trace(shape(-0.002));
    g.clip();
    const R = e.r ?? e.h * 0.9;
    const o = at(0, e.h * 0.04);
    if (!e.slit) {
      this.disc(o, R * 1.12, R * 1.12, e.line || '#0c0b0d');
      this.disc(o, R, R, e.iris);
      const q = this.px(o);
      const w = g.createRadialGradient(q[0], q[1], R * this.k * 0.2, q[0], q[1], R * this.k);
      w.addColorStop(0, 'rgba(255,255,255,0.35)');
      w.addColorStop(0.6, 'rgba(255,255,255,0)');
      w.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = w;
      g.fillRect(q[0] - R * this.k * 1.6, q[1] - R * this.k * 1.6, R * this.k * 3.2, R * this.k * 3.2);
      this.disc(o, R * 0.48, R * 0.48, '#08080a');
    } else {
      const q = this.px(at(0, -e.h));
      const w = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], e.h * this.k * 2.2);
      w.addColorStop(0, hexa(e.iris, 1));
      w.addColorStop(1, hexa(e.iris, 0));
      g.fillStyle = w;
      if (e.lit) g.globalCompositeOperation = 'source-atop';
      g.fillRect(q[0] - e.w * this.k * 2, q[1] - e.w * this.k * 2, e.w * this.k * 4, e.w * this.k * 4);
      g.globalCompositeOperation = 'source-over';
      const P: V[] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        P.push(at(Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 1.6) * e.w * 0.17, Math.sin(a) * e.h * 1.02));
      }
      this.poly(P, '#08080a');
    }
    g.restore();
    if (!e.slit) this.disc(at(R * 0.32 * m, R * 0.42), R * 0.2, R * 0.2, '#ffffff');
  }
  /** Hair: short strokes away from his face and down the back. */
  fur(n: number, len: number, cols: string[], a = 0.5, w = 0.01) {
    const g = this.g;
    for (let i = 0; i < n; i++) {
      const az = (this.r() * 2 - 1) * Math.PI;
      const y = -0.72 + 1.28 * Math.pow(this.r(), 0.85);
      const p = round(az, y);
      const f = lie(p);
      const back = clamp(Math.abs(az) / 1.4, 0, 1);
      const x = (az + (this.r() - 0.5) * 0.5) * 0.9;
      const v = (y + 0.1) * (1 - back) * 1.4 - back * 0.55 + (this.r() - 0.5) * 0.3;
      const l = Math.hypot(x, v) || 1;
      const L = len * (0.6 + 0.8 * this.r());
      const A = this.px(p);
      const B = this.px(off(p, f, (x / l) * L, (v / l) * L));
      g.strokeStyle = hexa(cols[Math.floor(this.r() * cols.length)], a * (0.5 + 0.5 * this.r()));
      g.lineWidth = w * this.k * (0.6 + 0.8 * this.r());
      g.beginPath();
      g.moveTo(A[0], A[1]);
      g.lineTo(B[0], B[1]);
      g.stroke();
    }
  }
  /** Overlapping rows of scales or feathers, from the bottom up so each row sits on the one below. */
  scales(size: number, draw: (p: V, w: number, i: number, j: number) => void, lo = -0.72, hi = 0.56) {
    const rows = Math.ceil((hi - lo) / (size * 0.62));
    for (let j = 0; j <= rows; j++) {
      const y = lo + j * size * 0.62;
      const p0 = round(Math.PI / 2, y);
      const R = Math.max(0.05, Math.hypot(p0[0] + 0.03, p0[2]) * 1.05);
      const n = Math.max(5, Math.round((Math.PI * 2 * R) / size));
      for (let i = 0; i < n; i++) draw(round(((i + (j % 2) * 0.5) / n) * Math.PI * 2 - Math.PI, y), (Math.PI * 2 * R) / n, i, j);
    }
  }
  text(t: string, p: V, size: number, col: string, rot = 0, font = FONT) {
    const g = this.g;
    const f = lie(p);
    const c = this.px(p);
    // (read from outside, so it runs to his left)
    const x = this.px(off(p, f, -0.05, 0));
    const y = this.px(off(p, f, 0, -0.05));
    g.save();
    const s = 1 / 0.05 / 100;
    g.setTransform((x[0] - c[0]) * s, (x[1] - c[1]) * s, (y[0] - c[0]) * s, (y[1] - c[1]) * s, c[0], c[1]);
    g.rotate(rot);
    g.font = `${size * 100}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(t, 0, 0);
    g.restore();
  }
  /** The same, letter by letter round his head, so it stays level however long it is. */
  level(t: string, az: number, y: number, size: number, col: string, font = FONT) {
    const q = round(az, y);
    const R = Math.hypot(q[0] + 0.03, q[2]);
    this.g.font = `${size * 100}px ${font}`;
    const w = [...t].map((c) => this.g.measureText(c).width / 100);
    let x = -w.reduce((a, b) => a + b, 0) / 2;
    [...t].forEach((c, i) => {
      this.text(c, round(az - (x + w[i] / 2) / R, y), size, col, 0, font);
      x += w[i];
    });
  }
  /** It's been hit with a few balls. */
  wear(n: number, col: string, a = 0.5) {
    for (let i = 0; i < n; i++) {
      const p = round((this.r() * 2 - 1) * 2.6, -0.4 + this.r() * 0.9);
      const f = lie(p);
      const t = this.r() * 7;
      const l = 0.02 + this.r() * 0.05;
      this.strip([p, off(p, f, Math.cos(t) * l, Math.sin(t) * l)], 0.004 + this.r() * 0.004, hexa(col, a * (0.4 + 0.6 * this.r())));
    }
  }
}

/** A run of places from one to another. */
const run = (n: number, f: (t: number) => V) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- one for each

type C = { shell: string; a: string; b: string; c: string; lamp: string };
const ART: Record<string, (p: Paint, m: C) => void> = {
  wall(p, m) {
    const H = 0.116;
    for (let j = 0; j < 12; j++) {
      const y = -0.76 + j * H;
      const R = Math.max(0.1, Math.hypot(round(1.57, y + H / 2)[2], 0.1));
      const n = Math.max(6, Math.round((Math.PI * 2 * R) / 0.265));
      for (let i = 0; i < n; i++) {
        const w = (Math.PI * 2) / n;
        const a = (i + (j % 2) * 0.5) * w - Math.PI;
        const g = 0.011;
        const q = p.r();
        const col = q < 0.09 ? mixc(m.b, '#1c1311', 0.4) : mixc(m.a, q < 0.5 ? m.b : '#d0694a', p.r() * 0.55);
        const x0 = a + g / R;
        const x1 = a + w - g / R;
        const jag = () => (p.r() - 0.5) * 0.012;
        const top = run(4, (t) => round(lerp(x0, x1, t), y + H - g + jag()));
        const bot = run(4, (t) => round(lerp(x1, x0, t), y + g + jag()));
        p.poly([...top, ...bot], col);
        // chipped along the top, dark along the bottom
        p.strip(run(4, (t) => round(lerp(x0 + 0.02, x1 - 0.02, t), y + H - g - 0.01)), 0.008, hexa('#ffd9bd', 0.28));
        p.strip(run(4, (t) => round(lerp(x0 + 0.02, x1 - 0.02, t), y + g + 0.008)), 0.012, hexa('#240d08', 0.3));
      }
    }
    for (let i = 0; i < 260; i++) p.disc(round((p.r() * 2 - 1) * Math.PI, -0.7 + p.r() * 1.25), 0.004 + p.r() * 0.007, 0.004 + p.r() * 0.005, hexa(p.r() < 0.5 ? '#1d0d09' : '#f0c4a6', 0.4));
    // somebody's been at it with a can
    p.band(0, 0.035, m.c);
    p.band(0.03, 0.04, hexa('#4c453c', 0.7));
    p.both((s) => {
      p.text('NO', round(s * 1.42, 0.26), 0.25, hexa('#ffffff', 0.92), -0.14, MARKER);
      p.text('ENTRY', round(s * 1.42, 0.04), 0.22, hexa('#ffffff', 0.92), -0.1, MARKER);
    });
    for (const [a, y, l] of [[-1.12, -0.05, 0.13], [-1.6, -0.03, 0.18], [1.3, -0.05, 0.15], [1.75, -0.04, 0.09]]) p.strip(run(4, (t) => round(a, y - l * t)), (t) => 0.016 * (1 - t * 0.5), hexa('#ffffff', 0.8));
    p.both((s) => p.strip(run(12, (t) => round(s * (2.15 + 0.16 * Math.sin(t * 9)), 0.42 - 0.7 * t)), (t) => 0.018 * (1 - t), '#1a0f0c'));
  },
  tiger(p, m) {
    p.soft(over(1.5, 0), 0.9, '#ff9e2e', 0.8);
    p.both((s) => p.soft(round(s * 2.6, -0.1), 0.6, '#b8480a', 0.6));
    p.fur(1500, 0.06, ['#ffb253', '#d2610c', '#ffcf8a'], 0.4);
    // white round the mouth and over each eye
    for (let i = 0; i < 90; i++) {
      const u = 0.22 + (i / 89) * 0.56;
      p.strip([rim(u, -0.02), rim(u, 0.1 + 0.05 * p.r())], (t) => 0.06 * (1 - t * 0.85), m.b);
    }
    p.both((s) => {
      p.soft(front(s * 0.19, 0.27), 0.13, m.b, 0.95);
      p.eye(front(s * 0.175, 0.285), s, { w: 0.088, h: 0.05, tilt: 0.42, white: '#ffe35a', iris: '#2f9e44', slit: true, brow: 0.62 });
    });
    p.poly([front(-0.062, 0.168), front(0, 0.182), front(0.062, 0.168), front(0.03, 0.115), front(-0.03, 0.115)], m.c);
    // stripes, thin at the front and thick where they meet down his back
    const S: [number, number, number, number, number][] = [
      [0.72, 0.2, 0.5, 3.1, 0.075], [0.8, 0.05, 0.3, 3.1, 0.08], [0.86, -0.1, 0.12, 3.1, 0.08], [0.88, -0.25, -0.06, 3.1, 0.075], [0.8, -0.4, -0.24, 3.0, 0.07], [0.62, -0.53, -0.4, 2.5, 0.05],
    ];
    p.both((s) => {
      for (const [a, y0, y1, b, w] of S) p.strip(run(18, (t) => round(s * lerp(a, b, t), lerp(y0, y1, Math.pow(t, 0.8)) + 0.028 * Math.sin(t * 8 + y0 * 20))), (t) => w * Math.min(1, t * 2.6) * (0.75 + 0.35 * Math.sin(t * 11 + a * 9)), m.a);
      // on his brow
      p.strip(run(10, (t) => over(0.62 + t * 0.95, s * (0.075 + 0.17 * t))), (t) => 0.04 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + 0.004, m.a);
      p.strip(run(8, (t) => over(0.7 + t * 0.7, s * (0.2 + 0.17 * t))), (t) => 0.034 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + 0.004, m.a);
      p.strip(run(6, (t) => round(s * lerp(0.62, 0.95, t), lerp(0.31, 0.46, t))), (t) => 0.04 * Math.sin(Math.PI * t) + 0.004, m.a);
      for (let i = 0; i < 6; i++) p.disc(front(s * (0.24 + 0.045 * (i % 3) - 0.04 * (i > 2 ? 1 : 0)), -0.36 - 0.06 * (i > 2 ? 1 : 0)), 0.008, 0.008, m.a);
    });
    p.strip(run(8, (t) => over(0.6 + t * 1.5, 0)), (t) => 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 0.006, m.a);
    p.strip(run(8, (t) => over(2.2 + t * 0.9, 0)), 0.07, m.a);
  },
  shark(p, m) {
    // the white of its belly, up to a wavy line
    const L = (az: number) => -0.13 - 0.14 * step(az, 1.0, 2.6) + 0.02 * Math.sin(az * 7);
    p.g.fillStyle = m.a;
    p.g.fillRect(0, 0, p.N, p.N);
    p.poly(run(90, (t) => round(lerp(-Math.PI, Math.PI, t), L(Math.abs(lerp(-Math.PI, Math.PI, t))))), m.shell);
    p.soft(over(1.4, 0), 0.62, '#7da0bf', 0.6);
    p.both((s) => p.soft(round(s * 2.4, 0.16), 0.36, '#22384c', 0.75));
    p.strip(run(90, (t) => round(lerp(-Math.PI, Math.PI, t), L(Math.abs(lerp(-Math.PI, Math.PI, t))) + 0.014)), 0.034, hexa('#22384c', 0.55));
    p.soft(front(0, -0.62), 0.3, '#9fb0bb', 0.6);
    for (let i = 0; i < 90; i++) p.disc(round((p.r() * 2 - 1) * 3.1, 0.0 + p.r() * 0.55), 0.006 + p.r() * 0.012, 0.005 + p.r() * 0.008, hexa(p.r() < 0.6 ? '#22384c' : '#a9c2d6', 0.35));
    // mouth: gums, then a full set
    p.band(-0.02, 0.15, '#3a0a10');
    p.band(-0.02, 0.135, m.b);
    p.band(0.095, 0.115, hexa('#ff8a8a', 0.4));
    p.teeth(26, 0.1, m.c, '#6d1a22');
    p.both((s) => {
      p.disc(round(s * 0.88, 0.235), 0.075, 0.066, hexa('#14212c', 0.55));
      p.eye(round(s * 0.88, 0.235), s, { w: 0.066, h: 0.055, tilt: 0.05, white: '#0b0d10', iris: '#0b0d10', r: 0.05, brow: 0.55 });
      p.disc(off(round(s * 0.88, 0.235), lie(round(s * 0.88, 0.235)), -0.018, 0.016), 0.013, 0.011, '#ffffff');
      p.strip(run(5, (t) => round(s * lerp(0.68, 1.12, t), lerp(0.262, 0.335, t))), (t) => 0.034 * (1 - t * 0.6), '#1b2c3b');
      for (let i = 0; i < 4; i++) p.strip(run(8, (t) => round(s * (1.42 + i * 0.13 + 0.09 * Math.sin(t * 3)), 0.13 - 0.34 * t)), (t) => 0.024 * Math.sin(Math.PI * t) + 0.004, i < 9 ? '#14212c' : m.a);
      // it's been in a few arguments
      p.strip(run(4, (t) => round(s > 0 ? lerp(0.45, 0.8, t) : -lerp(1.9, 2.4, t), s > 0 ? lerp(0.47, 0.36, t) : lerp(0.3, 0.1, t))), (t) => 0.014 * Math.sin(Math.PI * t) + 0.003, hexa('#c9dae6', 0.8));
      p.disc(front(s * 0.05, 0.235), 0.012, 0.02, '#14212c', -s * 0.5);
    });
  },
  skull(p, m) {
    p.soft(over(1.4, 0), 0.7, '#fffdf0', 0.8);
    p.both((s) => {
      p.soft(round(s * 2.5, -0.1), 0.6, m.b, 0.7);
      p.soft(round(s * 1.25, -0.12), 0.24, '#6b6044', 0.85);
      p.soft(round(s * 1.1, 0.2), 0.16, m.b, 0.6);
    });
    for (let i = 0; i < 240; i++) p.disc(round((p.r() * 2 - 1) * 3.1, -0.7 + p.r() * 1.24), 0.004 + p.r() * 0.02, 0.003 + p.r() * 0.01, hexa(p.r() < 0.6 ? m.b : '#ffffff', 0.16), p.r() * 3);
    // where its eyes were
    p.both((s) => {
      const q = front(s * 0.2, 0.335);
      const f = lie(q);
      const ring = (k: number): V[] => run(29, (t) => {
        const a = t * Math.PI * 2;
        // (flat along the top, dragged down at the outside)
        const x = Math.cos(a) * 0.152 * (1 - 0.1 * Math.max(0, -Math.sin(a)));
        const y = Math.max(-1, Math.min(0.74, Math.sin(a))) * 0.142 + (Math.cos(a) > 0 ? -0.034 : 0.016) * Math.abs(Math.cos(a));
        return off(q, f, s * x * k, y * k);
      });
      p.soft(q, 0.24, '#5b5138', 0.8);
      p.poly(ring(1.1), '#8d8468');
      p.poly(ring(1), m.a);
      p.soft(off(q, f, 0, -0.03), 0.1, '#4a1406', 0.9);
      p.disc(off(q, f, -s * 0.012, -0.012), 0.027, 0.027, m.lamp, 0, true);
      p.poly([front(s * 0.01, 0.252), front(s * 0.05, 0.182), front(s * 0.034, 0.158), front(s * 0.006, 0.182)], m.a);
    });
    // teeth: long ones in a black jaw, and a couple of gaps
    p.band(-0.02, 0.125, '#6f664d');
    p.band(-0.02, 0.11, m.a);
    const n = 28;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      if (i === 11 || i === 18) continue;
      const h = 0.44 / n;
      const d = 0.084 + 0.014 * p.r();
      p.poly([rim(u - h * 0.86, d * 0.8), rim(u - h * 0.5, d), rim(u + h * 0.5, d), rim(u + h * 0.86, d * 0.8), rim(u + h * 0.74, -0.012), rim(u - h * 0.74, -0.012)], mixc(m.c, '#c7ab66', 0.15 + p.r() * 0.45));
      p.strip([rim(u, d * 0.78), rim(u, d * 0.3)], 0.005, hexa('#7a6a3c', 0.5));
    }
    // the joins in it
    const zig = (P: (t: number) => V, k: number, w: number) => {
      const Q = run(k, (t) => P(t)).map((q, i) => off(q, lie(q), 0, 0).map((v, j) => v + (j === 2 ? 0 : 0) + (i % 2 ? 0.0 : 0)) as V);
      p.strip(Q.map((q, i) => off(q, lie(q), (i % 2 ? 1 : -1) * 0.011 * (0.5 + p.r()), 0)), w, '#4b4129');
    };
    zig((t) => over(1.02 + t * 1.9, 0), 44, 0.01);
    p.both((s) => {
      zig((t) => over(1.5 + 0.35 * t, s * 0.44 * t), 20, 0.009);
      p.strip(run(12, (t) => round(s * (s > 0 ? 0.5 + 0.5 * t : 1.6 + 0.5 * t) + 0.05 * Math.sin(t * 17), 0.5 - 0.36 * t)), (t) => 0.02 * (1 - t) + 0.002, '#2a241a');
    });
    p.strip(run(8, (t) => round(0.82 + 0.35 * t, 0.36 + 0.02 * Math.sin(t * 20) + 0.05 * t)), (t) => 0.014 * (1 - t) + 0.002, '#2a241a');
  },
  cat(p, m) {
    p.soft(over(1.4, 0), 0.8, '#3a3c47', 0.9);
    p.fur(1900, 0.065, ['#4b4d5a', '#121318', '#33343d', '#5c5f6e'], 0.45);
    // a grey M on the brow, and rings
    p.both((s) => {
      p.strip(run(8, (t) => over(0.66 + t * 0.7, s * (0.06 + 0.05 * Math.sin(t * 3) + 0.06 * t))), (t) => 0.026 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.004, '#656978');
      p.strip(run(6, (t) => over(0.72 + t * 0.5, s * (0.17 + 0.12 * t))), (t) => 0.022 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.004, '#656978');
      for (const [y, w] of [[0.12, 0.04], [-0.06, 0.045], [-0.24, 0.04]]) p.strip(run(12, (t) => round(s * lerp(1.35, 3.0, t), y + 0.12 * t + 0.02 * Math.sin(t * 9))), (t) => w * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) + 0.004, '#565a68');
      p.soft(front(s * 0.19, 0.28), 0.16, '#0b0b0e', 0.9);
      p.eye(front(s * 0.185, 0.29), s, { w: 0.112, h: 0.074, tilt: 0.36, white: m.a, iris: '#2a9d2a', slit: true, lit: true });
      p.soft(front(s * 0.12, -0.5), 0.12, m.c, 0.6);
    });
    p.fur(0, 0, ['#fff']);
    // white bib, pink nose, whiskers
    for (let i = 0; i < 60; i++) {
      const u = 0.36 + (i / 59) * 0.28;
      p.strip([rim(u, -0.02), rim(u, 0.1 + 0.07 * p.r())], (t) => 0.05 * (1 - t * 0.9), m.c);
    }
    p.poly([front(-0.052, 0.184), front(0, 0.192), front(0.052, 0.184), front(0.012, 0.128), front(-0.012, 0.128)], '#0b0b0e');
    p.poly([front(-0.043, 0.179), front(0, 0.186), front(0.043, 0.179), front(0.009, 0.134), front(-0.009, 0.134)], m.b);
    p.both((s) => {
      for (const [y, d] of [[-0.02, 0.12], [-0.1, 0.02], [-0.18, -0.09]]) p.strip(run(10, (t) => round(s * lerp(0.66, 1.62, t), y + d * t - 0.06 * t * t)), (t) => 0.014 * (1 - t) + 0.003, m.c);
      for (let i = 0; i < 3; i++) p.disc(round(s * (0.68 + 0.07 * i), -0.27 + 0.05 * (i % 2)), 0.008, 0.008, '#b9bcc8');
    });
    // the one he lost
    p.strip(run(5, (t) => round(0.98 + 0.1 * t, 0.42 - 0.2 * t)), (t) => 0.016 * Math.sin(Math.PI * t) + 0.002, m.b);
  },
  web(p, m) {
    p.soft(over(2.4, 0), 1.0, '#4c0810', 0.9);
    p.soft(front(0, 0.34), 0.62, m.b, 1);
    p.soft(front(0, 0.34), 0.34, m.b, 0.9);
    const N = 16;
    const o: V = over(0.72, 0);
    // from the middle out: direct lines over the shell to its far edge
    const c = uv(o);
    const ray = (a: number, t: number): V => {
      const x = c[0] + Math.cos(a) * t - 0.5;
      const y = c[1] + Math.sin(a) * t - 0.5;
      const k = Math.min(1, 0.46 / Math.hypot(x, y));
      return flat(0.5 + x * k, 0.5 + y * k);
    };
    const as = Array.from({ length: N }, (_, i) => ((i + 0.24 * (p.r() - 0.5)) / N) * Math.PI * 2);
    for (const a of as) p.strip(run(16, (t) => ray(a, 0.006 + t * (0.46 - 0.1 * Math.max(0, -Math.sin(a))))), 0.009, m.a);
    for (let k = 0; k < 12; k++) {
      const R = 0.03 + 0.017 * k + 0.0021 * k * k;
      for (let i = 0; i < N; i++) {
        const a = as[i];
        const b = as[(i + 1) % N] + (i === N - 1 ? Math.PI * 2 : 0);
        const j = 1 + 0.05 * (p.r() - 0.5);
        p.strip(run(5, (t) => ray(lerp(a, b, t), R * j * (1 - 0.13 * Math.sin(Math.PI * t)))), 0.0065, hexa(m.a, 0.92));
      }
    }
    for (let i = 0; i < 26; i++) p.disc(ray(as[Math.floor(p.r() * N)], 0.05 + p.r() * 0.3), 0.009, 0.009, '#ffffff');
    p.band(-0.02, 0.03, m.b);
    p.band(0.028, 0.04, m.a);
  },
  eye(p, m) {
    // light coming off it, all the way round
    const o: V = over(0.62, 0);
    const c = uv(o);
    const N = 22;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const w = (Math.PI / N) * 0.94;
      p.poly([flat(c[0], c[1]), ...run(4, (t) => flat(c[0] + Math.cos(a + lerp(-w / 2, w / 2, t)) * 0.55, c[1] + Math.sin(a + lerp(-w / 2, w / 2, t)) * 0.55))], i % 2 ? m.a : mixc(m.a, m.shell, 0.45));
    }
    p.soft(o, 0.5, mixc(m.shell, '#000000', 0.35), 1);
    for (let i = 0; i < 70; i++) {
      const q = round((p.r() * 2 - 1) * 3.1, -0.55 + p.r() * 1.1);
      const r = 0.006 + p.r() * 0.012;
      p.disc(q, r, r * 0.25, '#ffffff');
      p.disc(q, r * 0.25, r, '#ffffff');
    }
    p.band(-0.02, 0.028, '#0c0b0d');
    p.band(0.026, 0.046, '#e6b93a');
    // (the lid and what's under it move: the shader does those)
  },
  bull(p, m) {
    p.soft(over(1.5, 0), 0.8, '#c4382c', 0.8);
    p.both((s) => p.soft(round(s * 2.4, -0.1), 0.6, '#4d0e0c', 0.8));
    p.fur(1900, 0.055, ['#c8432f', '#6d1511', '#8a1d18', '#e0644c'], 0.4);
    p.band(-0.02, 0.19, hexa(m.a, 0.35));
    p.band(-0.02, 0.13, hexa(m.a, 0.55));
    p.band(-0.02, 0.06, m.a);
    p.both((s) => {
      p.soft(front(s * 0.2, 0.26), 0.17, m.a, 1);
      p.eye(front(s * 0.19, 0.262), s, { w: 0.098, h: 0.062, tilt: 0.5, white: m.c, iris: '#ff5a1a', slit: false, r: 0.03, brow: 0.3, lit: false });
      p.strip(run(8, (t) => front(s * lerp(0.055, 0.35, t), lerp(0.225, 0.4, t))), (t) => 0.07 * (1 - t * 0.55), '#1a0706');
      // nostrils, flared
      p.disc(front(s * 0.085, -0.575), 0.05, 0.034, '#120505', s * 0.5);
      p.strip(run(8, (t) => front(s * (0.085 + 0.062 * Math.cos(t * 4 - 1)), -0.572 + 0.05 * Math.sin(t * 4 - 1))), 0.012, '#d2624c');
      for (let i = 0; i < 3; i++) p.strip(run(6, (t) => round(s * (0.92 + i * 0.16 + 0.1 * t), 0.12 - i * 0.02 - 0.3 * t)), (t) => 0.022 * Math.sin(Math.PI * t) + 0.003, hexa(m.a, 0.75));
    });
    // the mop between its horns
    for (let i = 0; i < 90; i++) {
      const z = (p.r() * 2 - 1) * 0.2;
      const t0 = 1.0 + p.r() * 0.75;
      p.strip(run(4, (t) => over(t0 - 0.42 * t, z * (1 + 0.5 * t) + 0.03 * Math.sin(t * 5 + z * 40))), (t) => 0.026 * (1 - t) + 0.003, p.r() < 0.5 ? '#2a0d0b' : '#5a1510');
    }
  },
  owl(p, m) {
    // feathers all over, darker up top
    p.scales(0.125, (q, w, i, j) => {
      const f = lie(q);
      const up = clamp((q[1] + 0.3) / 0.8, 0, 1);
      const fr = q[0] > 0.15 ? 1 : 0;
      const col = mixc(mixc(m.shell, m.b, up * 0.5), m.a, fr && q[1] < 0.05 ? 0.62 : 0.06 + 0.2 * p.r());
      const P: V[] = [];
      for (let k = 0; k <= 10; k++) P.push(off(q, f, -w * 0.56 + (w * 1.12 * k) / 10, -0.085 * Math.sin((Math.PI * k) / 10) - 0.01));
      P.push(off(q, f, w * 0.5, 0.05), off(q, f, -w * 0.5, 0.05));
      p.poly(P, col);
      p.strip(P.slice(0, 11), 0.011, (i + j) % 3 ? hexa(m.b, 0.8) : hexa(m.a, 0.75));
      p.strip([off(q, f, 0, 0.03), off(q, f, 0, -0.075)], 0.007, hexa(m.b, 0.55));
    });
    // two dinner plates
    p.both((s) => {
      const q = front(s * 0.18, 0.285);
      const f = lie(q);
      p.disc(q, 0.178, 0.17, m.b);
      p.disc(q, 0.163, 0.156, m.a);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        p.strip([off(q, f, Math.cos(a) * 0.09, Math.sin(a) * 0.088), off(q, f, Math.cos(a) * 0.158, Math.sin(a) * 0.15)], (t) => 0.012 * (1 - t * 0.6), i % 2 ? '#c9ad74' : '#a07c48');
      }
      p.disc(q, 0.098, 0.096, '#120d08');
    });
    p.band(-0.02, 0.03, m.b);
  },
  bot(p, m) {
    p.soft(over(1.3, 0), 0.7, '#d3dde6', 0.7);
    p.both((s) => p.soft(round(s * 2.5, -0.2), 0.55, '#5c6874', 0.8));
    // brushed
    const g = p.g;
    for (let i = 0; i < 700; i++) {
      const q = round((p.r() * 2 - 1) * 3.1, -0.7 + p.r() * 1.25);
      const f = lie(q);
      const A = p.px(q);
      const B = p.px(off(q, f, 0.05 + p.r() * 0.09, 0));
      g.strokeStyle = hexa(p.r() < 0.5 ? '#ffffff' : '#46525e', 0.16);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(A[0], A[1]);
      g.lineTo(B[0], B[1]);
      g.stroke();
    }
    const seam = (P: V[]) => {
      p.strip(P, 0.018, '#2b333c');
      p.strip(P.map((q) => off(q, lie(q), 0.008, -0.008)), 0.006, hexa('#ffffff', 0.5));
    };
    const riv = (q: V) => {
      const f = lie(q);
      p.disc(q, 0.02, 0.02, '#3a444e');
      p.disc(q, 0.016, 0.016, '#b9c4ce');
      p.disc(off(q, f, -0.004, 0.005), 0.007, 0.007, '#ffffff');
    };
    p.both((s) => {
      seam(run(24, (t) => over(0.75 + t * 2.3, s * 0.2)));
      seam(run(20, (t) => round(s * 1.42, 0.42 - t * 1.0)));
      seam(run(24, (t) => round(s * lerp(1.42, 3.14, t), 0.02)));
      seam(run(10, (t) => round(s * lerp(0.62, 1.42, t), 0.2)));
      for (let i = 0; i < 9; i++) riv(over(0.85 + i * 0.26, s * 0.25));
      for (let i = 0; i < 7; i++) riv(round(s * 1.52, 0.36 - i * 0.13));
      for (let i = 0; i < 5; i++) riv(round(s * (0.72 + i * 0.155), 0.155));
      for (let i = 0; i < 6; i++) riv(round(s * (1.7 + i * 0.24), 0.065));
      // vents
      for (let i = 0; i < 4; i++) p.strip(run(5, (t) => round(s * lerp(0.92, 1.24, t), -0.06 - i * 0.075)), 0.03, m.a);
      for (let i = 0; i < 4; i++) p.strip(run(5, (t) => round(s * lerp(0.92, 1.24, t), -0.078 - i * 0.075)), 0.007, hexa('#ffffff', 0.45));
      // where the paint's gone and it's got to it
      for (let i = 0; i < 26; i++) {
        const q = round(s * (1.5 + p.r() * 0.5), -0.05 - p.r() * 0.32);
        p.soft(q, 0.02 + p.r() * 0.05, m.b, 0.5);
      }
      p.strip(run(6, (t) => round(s * (1.52 + 0.02 * Math.sin(t * 9)), -0.42 + 0.18 * (1 - t))), (t) => 0.03 * (1 - t), hexa(m.b, 0.7));
    });
    // number stencilled on the back
    p.text('01', round(Math.PI, 0.26), 0.3, '#363f49');
    p.band(-0.02, 0.05, m.a);
    p.band(0.045, 0.056, hexa('#ffffff', 0.5));
    // the slot its eye runs along (the shader does the eye)
    p.poly([...run(16, (t) => round(lerp(-0.66, 0.66, t), 0.352)), ...run(16, (t) => round(lerp(0.66, -0.66, t), 0.228))], '#2b333c');
    p.poly([...run(16, (t) => round(lerp(-0.62, 0.62, t), 0.338)), ...run(16, (t) => round(lerp(0.62, -0.62, t), 0.242))], '#0b0c0f');
  },
  dragon(p, m) {
    p.scales(0.105, (q, w) => {
      const f = lie(q);
      const top = clamp((q[1] + 0.1) / 0.6, 0, 1);
      const col = mixc(mixc(m.shell, '#2fa862', 0.55 * p.r()), m.a, 0.15 + 0.25 * (1 - top));
      const P: V[] = [];
      for (let k = 0; k <= 8; k++) {
        const u = -1 + k / 4;
        P.push(off(q, f, u * w * 0.55, -0.08 * (1 - Math.abs(u)) - 0.008));
      }
      P.push(off(q, f, w * 0.52, 0.05), off(q, f, -w * 0.52, 0.05));
      p.poly(P, col);
      p.strip(P.slice(0, 9), 0.012, m.a);
      p.strip([off(q, f, -w * 0.3, -0.018), off(q, f, 0, -0.058)], 0.007, hexa('#9af0bd', 0.45));
    });
    // plates down its jaw and gold round the mouth
    p.band(-0.02, 0.11, m.a);
    for (let i = 0; i < 26; i++) {
      const u = 0.17 + (i / 26) * 0.66;
      p.poly([rim(u + 0.002, 0.0), rim(u + 0.002, 0.095), rim(u + 0.022, 0.1), rim(u + 0.022, 0.0)], mixc(m.b, '#8a5a0c', 0.15 + 0.3 * p.r()));
      p.strip([rim(u + 0.004, 0.088), rim(u + 0.02, 0.092)], 0.009, m.c);
    }
    p.both((s) => {
      p.soft(front(s * 0.2, 0.27), 0.19, '#04170d', 1);
      p.eye(front(s * 0.19, 0.265), s, { w: 0.1, h: 0.06, tilt: 0.44, white: m.lamp, iris: '#ff3d0a', slit: true, brow: 0.5, lit: true });
      p.strip(run(8, (t) => front(s * lerp(0.05, 0.36, t), lerp(0.232, 0.405, t))), (t) => 0.06 * (1 - t * 0.5), m.b);
      p.strip(run(8, (t) => front(s * lerp(0.05, 0.36, t), lerp(0.25, 0.42, t))), (t) => 0.018 * (1 - t * 0.5), m.c);
      p.disc(front(s * 0.05, 0.178), 0.026, 0.015, '#04170d', s * 0.6);
    });
  },
  jack(p, m) {
    // ribs
    const N = 14;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      p.strip(run(20, (t) => round(a, -0.74 + 1.3 * t)), (t) => 0.03 + 0.1 * Math.sin(Math.PI * t), hexa('#ffa63e', 0.5));
      const b = a + Math.PI / N;
      p.strip(run(20, (t) => round(b, -0.74 + 1.3 * t)), (t) => 0.018 + 0.07 * Math.sin(Math.PI * t), hexa(m.a, 0.55));
      p.strip(run(20, (t) => round(b, -0.74 + 1.3 * t)), 0.016, '#6d2c05');
    }
    for (let i = 0; i < 160; i++) p.disc(round((p.r() * 2 - 1) * 3.1, -0.7 + p.r() * 1.2), 0.004 + p.r() * 0.01, 0.003 + p.r() * 0.006, hexa(p.r() < 0.5 ? '#7a3506' : '#ffd08a', 0.4));
    const cut = (P: V[], q: V, r: number) => {
      p.soft(q, r * 2.1, '#ffd45a', 0.35);
      const c = P.reduce((a, v): V => [a[0] + v[0] / P.length, a[1] + v[1] / P.length, a[2] + v[2] / P.length], [0, 0, 0] as V);
      p.poly(P.map((v): V => [c[0] + (v[0] - c[0]) * 1.24, c[1] + (v[1] - c[1]) * 1.24, c[2] + (v[2] - c[2]) * 1.24]), '#5c2204');
      p.poly(P.map((v): V => [c[0] + (v[0] - c[0]) * 1.1, c[1] + (v[1] - c[1]) * 1.1 - 0.006, c[2] + (v[2] - c[2]) * 1.1]), '#ffb347');
      p.poly(P, m.lamp, true);
      p.g.globalCompositeOperation = 'source-atop';
      p.soft(q, r * 0.95, '#fff6c8', 0.95);
      p.g.globalCompositeOperation = 'source-over';
    };
    p.both((s) => cut([front(s * 0.075, 0.235), front(s * 0.31, 0.262), front(s * 0.245, 0.435)], front(s * 0.2, 0.3), 0.12));
    cut([front(-0.042, 0.148), front(0.042, 0.148), front(0, 0.222)], front(0, 0.17), 0.05);
    // grinning all the way round
    const n = 22;
    const J: V[] = [];
    for (let i = 0; i <= n * 2; i++) J.push(rim(0.14 + (i / (n * 2)) * 0.72, i % 2 ? 0.115 : 0.045));
    const inn = run(50, (t) => rim(0.86 - t * 0.72, -0.02));
    p.strip(J, 0.034, '#5c2204');
    p.poly([...J, ...inn], m.lamp, true);
    p.g.globalCompositeOperation = 'source-atop';
    p.band(-0.03, 0.05, hexa('#ffe27a', 0.6));
    p.band(-0.03, 0.022, hexa('#fff6c8', 0.7));
    p.g.globalCompositeOperation = 'source-over';
  },
  crane(p, m) {
    p.soft(over(1.4, 0), 0.7, '#ffdc5e', 0.7);
    p.both((s) => p.soft(round(s * 2.5, 0.2), 0.5, '#d08a00', 0.6));
    // stripes round the bottom half
    const N = 13;
    const y1 = 0.13;
    const y0 = -0.75;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const w = Math.PI / N;
      const k = 0.92;
      p.poly([...run(8, (t) => round(a + k * t, lerp(y0, y1, t))), ...run(8, (t) => round(a + w + k * (1 - t), lerp(y1, y0, t)))], m.a);
    }
    p.strip(run(60, (t) => round(lerp(-Math.PI, Math.PI, t), y1 + 0.012)), 0.05, m.a);
    p.strip(run(60, (t) => round(lerp(-Math.PI, Math.PI, t), y1 + 0.052)), 0.012, m.b);
    p.band(-0.02, 0.05, m.a);
    p.text('KEEP BACK', over(0.66, 0), 0.155, m.a);
    p.level('KEEP BACK', Math.PI, 0.275, 0.135, m.a);
    p.text('MAX LOAD', round(1.45, 0.34), 0.085, m.a);
    p.text('0 GOALS', round(1.45, 0.245), 0.115, m.a);
    p.text('MAX LOAD', round(-1.45, 0.34), 0.085, m.a);
    p.text('0 GOALS', round(-1.45, 0.245), 0.115, m.a);
    p.wear(60, '#5a4a1c', 0.8);
    p.wear(40, '#fff3c0', 0.8);
    for (let i = 0; i < 14; i++) p.soft(round((p.r() * 2 - 1) * 3, -0.5 + p.r() * 0.9), 0.05 + p.r() * 0.08, '#3a2c10', 0.22);
  },
  barn(p, m) {
    // planks
    const N = 22;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const w = (Math.PI * 2) / N;
      p.poly([...run(12, (t) => round(a, -0.76 + 1.32 * t)), ...run(12, (t) => round(a + w, 0.56 - 1.32 * t))], mixc(m.shell, p.r() < 0.5 ? '#7a1c16' : '#b9443a', p.r() * 0.7));
      for (let k = 0; k < 7; k++) {
        const b = a + w * (0.12 + 0.76 * p.r());
        const y = -0.7 + p.r() * 0.9;
        p.strip(run(6, (t) => round(b + 0.02 * Math.sin(t * 5 + k), y + t * (0.15 + 0.25 * p.r()))), 0.005, hexa(p.r() < 0.6 ? '#4c120e' : '#e08a78', 0.4));
      }
      p.strip(run(14, (t) => round(a, -0.76 + 1.32 * t)), 0.012, m.b);
    }
    const bar = (P: V[], w = 0.085) => {
      p.strip(P, w + 0.018, '#3a0f0b');
      p.strip(P, w, m.a);
      p.strip(P.map((q) => off(q, lie(q), 0, w * 0.32)), 0.006, hexa('#ffffff', 0.7));
      p.strip(P.map((q) => off(q, lie(q), 0.004, -w * 0.1)), 0.005, hexa('#a89b80', 0.6));
    };
    const nail = (q: V) => (p.disc(q, 0.013, 0.013, '#4a4a4e'), p.disc(off(q, lie(q), -0.003, 0.004), 0.005, 0.005, '#dfe3e8'));
    // a door on each side of his head, braced corner to corner
    p.both((s) => {
      const a = 0.86;
      const b = 2.2;
      bar(run(16, (t) => round(s * lerp(a, b, t), lerp(-0.3, 0.27, t))));
      bar(run(16, (t) => round(s * lerp(a, b, t), lerp(0.27, -0.3, t))));
      bar(run(14, (t) => round(s * lerp(a - 0.06, b + 0.06, t), 0.3)));
      bar(run(14, (t) => round(s * lerp(a - 0.06, b + 0.06, t), -0.33)));
      bar(run(10, (t) => round(s * a, lerp(-0.36, 0.33, t))));
      bar(run(10, (t) => round(s * b, lerp(-0.36, 0.33, t))));
      for (const [x, y] of [[a, 0.3], [b, 0.3], [a, -0.33], [b, -0.33], [(a + b) / 2, 0]] as [number, number][]) nail(round(s * x, y));
    });
    bar(run(20, (t) => over(0.95 + t * 1.9, 0)), 0.09);
    p.band(-0.02, 0.075, '#3a0f0b');
    p.band(-0.02, 0.066, m.a);
    p.band(0.0, 0.008, '#a89b80');
    for (let i = 0; i < 12; i++) nail(rim((i + 0.5) / 12, 0.036));
  },
  viper(p, m) {
    p.scales(0.088, (q, w) => {
      const f = lie(q);
      const az = Math.abs(Math.atan2(q[2], q[0] + 0.03));
      const belly = q[0] > 0 && q[1] < 0.06 ? step(0.95 - az, 0, 0.25) : 0;
      // diamonds down its back
      const d = Math.abs((((q[1] + 1.02) * 2.9) % 1) - 0.5) * 0.75 + Math.abs(Math.abs(az) - 3.14) * 0.42;
      const back = az > 1.7 && d < 0.34 ? (d < 0.17 ? 2 : 1) : 0;
      const col = back === 1 ? m.a : back === 2 ? m.b : mixc(mixc(m.shell, '#59b94f', 0.6 * p.r()), m.b, belly * 0.85);
      const P: V[] = [];
      for (let k = 0; k <= 8; k++) {
        const u = -1 + k / 4;
        P.push(off(q, f, u * w * 0.54, -0.066 * Math.sqrt(Math.max(0, 1 - u * u)) - 0.006));
      }
      P.push(off(q, f, w * 0.5, 0.045), off(q, f, -w * 0.5, 0.045));
      p.poly(P, col);
      p.strip(P.slice(0, 9), 0.009, hexa(m.a, 0.75));
    });
    p.both((s) => {
      p.soft(front(s * 0.21, 0.26), 0.2, '#07160a', 1);
      p.strip(run(16, (t) => round(s * lerp(0.5, 1.75, t), lerp(0.2, -0.02, t))), (t) => 0.07 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75)), m.a);
      p.eye(front(s * 0.2, 0.262), s, { w: 0.096, h: 0.068, tilt: 0.36, white: '#fff04a', iris: '#ff7a14', slit: true, brow: 0.46 });
      p.strip(run(8, (t) => front(s * lerp(0.07, 0.36, t), lerp(0.258, 0.386, t))), (t) => 0.058 * (1 - t * 0.6), '#1d5e27');
      p.strip(run(8, (t) => front(s * lerp(0.07, 0.36, t), lerp(0.274, 0.4, t))), (t) => 0.014 * (1 - t * 0.5), '#8be078');
      p.disc(front(s * 0.045, 0.188), 0.02, 0.011, '#06100a', s * 0.7);
    });
    // the inside of its mouth
    p.band(-0.02, 0.066, '#2a0a0d');
    p.band(-0.02, 0.05, '#c23b4a');
    p.band(0.03, 0.04, hexa('#ff9aa5', 0.6));
  },
  rat(p, m) {
    p.soft(over(1.5, 0), 0.8, '#a4a9b0', 0.6);
    p.both((s) => p.soft(round(s * 2.4, -0.1), 0.6, '#4a4e56', 0.8));
    p.fur(2400, 0.075, ['#b9bdc4', '#5a5f68', '#6f747d', '#d3d6da'], 0.45);
    p.band(-0.02, 0.1, hexa('#c9ccd1', 0.55));
    p.both((s) => {
      p.soft(front(s * 0.19, 0.28), 0.14, '#33363d', 0.9);
      p.disc(front(s * 0.185, 0.275), 0.064, 0.066, '#070708');
      p.disc(front(s * 0.185 - 0.02, 0.3), 0.018, 0.018, '#ffffff');
      p.disc(front(s * 0.185 + 0.018, 0.255), 0.008, 0.008, hexa('#ff5a5a', 0.9));
      for (const [y, d] of [[0.02, 0.1], [-0.06, 0.0], [-0.14, -0.1]]) p.strip(run(10, (t) => round(s * lerp(0.64, 1.66, t), y + d * t - 0.08 * t * t)), (t) => 0.012 * (1 - t) + 0.003, '#23252a');
      // a bit out of it
      p.strip(run(4, (t) => round(s * (s > 0 ? 1.0 : 1.95) + 0.1 * t, 0.38 - 0.16 * t)), (t) => 0.018 * Math.sin(Math.PI * t) + 0.002, m.b);
    });
    p.disc(front(0, 0.176), 0.066, 0.046, '#c06a72');
    p.disc(front(0, 0.182), 0.056, 0.038, m.b);
    p.both((s) => p.disc(front(s * 0.024, 0.172), 0.012, 0.009, '#7a3138'));
    p.disc(front(-0.018, 0.196), 0.014, 0.008, hexa('#ffffff', 0.8));
  },
  dog(p, m) {
    p.soft(over(1.5, 0), 0.8, '#dcb27a', 0.7);
    p.both((s) => p.soft(round(s * 2.4, -0.1), 0.6, '#8a5f33', 0.7));
    // a white blaze up between his eyes, and white jowls
    p.poly([...run(16, (t) => over(0.42 + 1.75 * t, 0.075 + 0.045 * Math.sin(t * 3.1 + 0.8))), ...run(16, (t) => over(2.17 - 1.75 * t, -(0.075 + 0.045 * Math.sin((1 - t) * 3.1 + 0.8))))], m.a);
    p.poly([...run(30, (t) => rim(0.2 + 0.6 * t, 0.17 + 0.03 * Math.sin(t * 14))), ...run(30, (t) => rim(0.8 - 0.6 * t, -0.02))], m.a);
    // one of them's got a patch on it
    p.disc(front(0.22, 0.29), 0.15, 0.135, m.b, 0.3);
    p.fur(2200, 0.05, ['#ffffff', '#a8793f', '#7a5227', '#f3dcb6'], 0.26);
    p.both((s) => {
      const q = front(s * 0.19, 0.272);
      p.eye(q, s, { w: 0.076, h: 0.052, tilt: -0.22, white: '#fff8ea', iris: '#7a3c12', r: 0.044, brow: 0.42 });
      p.strip(run(8, (t) => front(s * lerp(0.1, 0.3, t), 0.33 + 0.026 * Math.sin(t * 3.1) - 0.02 * t)), (t) => 0.024 * Math.sin(Math.PI * t) + 0.004, s > 0 ? '#21130a' : '#8a5f33');
      p.strip(run(8, (t) => front(s * lerp(0.13, 0.3, t), 0.212 - 0.022 * Math.sin(t * 3.1))), 0.01, hexa('#4a2f1c', 0.8));
      // folds
      for (let i = 0; i < 3; i++) p.strip(run(8, (t) => over(0.72 + i * 0.13, s * lerp(0.02, 0.15 - i * 0.02, t))), (t) => 0.014 * Math.sin(Math.PI * t) + 0.002, hexa('#8a6a45', 0.8));
      p.strip(run(12, (t) => rim(s > 0 ? 0.17 + 0.2 * t : 0.83 - 0.2 * t, 0.13 + 0.05 * t)), (t) => 0.018 * Math.sin(Math.PI * t) + 0.003, hexa('#8a6a45', 0.8));
      for (let i = 0; i < 7; i++) p.disc(rim(s > 0 ? 0.24 + 0.022 * i : 0.76 - 0.022 * i, 0.07 + 0.035 * (i % 2)), 0.008, 0.008, '#4a3524');
    });
    p.disc(front(0, 0.186), 0.082, 0.056, '#0d0b0b');
    p.both((s) => p.disc(front(s * 0.034, 0.17), 0.017, 0.012, '#000000'));
    p.disc(front(-0.02, 0.212), 0.026, 0.01, hexa('#ffffff', 0.6));
    p.band(-0.02, 0.02, '#1a1210');
  },
  ghost(p, m) {
    // how it hangs
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + 0.1 * p.r();
      p.strip(run(14, (t) => round(a + 0.05 * Math.sin(t * 4 + i), 0.5 - 1.24 * t)), (t) => 0.012 + 0.05 * t, hexa(i % 2 ? '#9fb2bb' : '#ffffff', 0.42));
    }
    p.both((s) => p.soft(round(s * 2.5, -0.35), 0.5, '#9fb2bb', 0.6));
    p.both((s) => {
      const q = front(s * 0.18, 0.318);
      p.soft(q, 0.2, m.b, 0.28);
      p.disc(q, 0.093, 0.128, '#6d7f88', s * 0.12);
      p.disc(q, 0.082, 0.117, m.a, s * 0.12);
    });
    // it's a good sheet, or it was
    p.strip(run(40, (t) => round(lerp(-Math.PI, Math.PI, t), -0.36 + 0.02 * Math.sin(t * Math.PI * 12))), 0.018, hexa(m.b, 0.55));
    p.strip(run(40, (t) => round(lerp(-Math.PI, Math.PI, t), -0.41 + 0.02 * Math.sin(t * Math.PI * 12))), 0.03, hexa(m.b, 0.55));
    for (let i = 0; i < 14; i++) {
      const a = round((p.r() * 2 - 1) * 2.8, 0.05 + p.r() * 0.42);
      if (a[0] > 0.3 && a[1] < 0.5) continue;
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * Math.PI * 2;
        p.disc(off(a, lie(a), Math.cos(b) * 0.026, Math.sin(b) * 0.026), 0.017, 0.017, hexa(m.b, 0.5));
      }
      p.disc(a, 0.012, 0.012, '#f2c230');
    }
    p.band(-0.02, 0.016, m.a);
    p.band(0.03, 0.038, hexa('#9fb2bb', 0.9));
    for (let i = 0; i < 40; i++) p.strip([rim(i / 40, 0.026), rim(i / 40 + 0.008, 0.044)], 0.006, '#7d919b');
  },
  king(p, m) {
    p.soft(over(1.4, 0), 0.7, '#6a3aa8', 0.8);
    p.both((s) => p.soft(round(s * 2.4, -0.2), 0.6, '#1a0836', 0.85));
    // quilted
    for (let i = -9; i <= 9; i++) {
      for (const d of [1, -1]) p.strip(run(18, (t) => round(i * 0.35 + d * 1.1 * t, -0.74 + 1.28 * t)), 0.006, hexa('#8e5fd0', 0.45));
    }
    const gold = (P: V[], w: number | ((t: number) => number)) => {
      const W = typeof w === 'number' ? () => w : w;
      p.strip(P, (t) => W(t) + 0.012, '#1a0836');
      p.strip(P, W, m.a);
      p.strip(P.map((q) => off(q, lie(q), 0.002, 0.004)), (t) => W(t) * 0.35, '#fff0a8');
    };
    p.both((s) => {
      // scrolls down each side
      const curl = (a: number, y: number, r: number, h: number, turn: number) =>
        gold(run(26, (t) => {
          const u = t * turn;
          const R = r * (1 - 0.86 * t);
          const q = round(s * a, y);
          return off(q, lie(q), s * h * Math.cos(u) * R, Math.sin(u) * R);
        }), (t) => 0.026 * (1 - 0.55 * t));
      curl(1.15, 0.1, 0.13, 1, 9);
      curl(1.62, -0.1, 0.12, -1, -9);
      curl(1.12, -0.24, 0.1, 1, -8);
      curl(2.15, 0.12, 0.12, 1, 9);
      curl(2.6, -0.08, 0.11, -1, -9);
      gold(run(24, (t) => round(s * lerp(0.75, 3.14, t), 0.33 + 0.02 * Math.sin(t * 20))), 0.024);
      gold(run(24, (t) => round(s * lerp(0.85, 3.14, t), -0.4 + 0.1 * t)), 0.022);
      gold(run(10, (t) => front(s * lerp(0.03, 0.33, t), 0.3 + 0.1 * Math.sin(t * 3.1) - 0.05 * t)), (t) => 0.03 * (1 - 0.7 * t));
      p.disc(front(s * 0.2, 0.3), 0.035, 0.045, '#1a0836');
      p.disc(front(s * 0.2, 0.3), 0.026, 0.036, '#2fb7ff');
      p.disc(front(s * 0.2 - 0.008, 0.314), 0.009, 0.01, '#ffffff');
    });
    // the big one
    const o = front(0, 0.31);
    const f = lie(o);
    const D = (k: number): V[] => [off(o, f, 0, 0.115 * k), off(o, f, 0.082 * k, 0), off(o, f, 0, -0.115 * k), off(o, f, -0.082 * k, 0)];
    p.poly(D(1.32), '#1a0836');
    p.poly(D(1.2), m.a);
    p.poly(D(0.96), '#7d0f1c');
    p.poly(D(0.9), m.b);
    p.poly([off(o, f, 0, 0.1), off(o, f, 0.03, 0.02), off(o, f, 0, 0), off(o, f, -0.05, 0.03)], '#ff8a94');
    p.band(-0.02, 0.07, '#1a0836');
    p.band(-0.02, 0.058, m.a);
    p.band(0.036, 0.046, '#fff0a8');
    p.band(0.0, 0.01, '#a87a10');
    for (let i = 0; i < 18; i++) p.disc(rim((i + 0.5) / 18, 0.024), 0.011, 0.011, i % 2 ? m.b : '#ffffff');
  },
};

/** Back from the flat picture to a place on the shell. */
function flat(x: number, y: number): V {
  const dx = x - 0.5;
  const dy = y - 0.5;
  const l = Math.hypot(dx, dy);
  const a = l * SPAN;
  const s = Math.sin(a);
  const r = l > 1e-6 ? dx / l : 0;
  const u = l > 1e-6 ? dy / l : 0;
  const c = Math.cos(a);
  const m: V = [c * AX - u * s * AY, c * AY + u * s * AX, r * s];
  const d: V = [m[0] * 0.62, m[1] < 0 ? m[1] * 0.57 * 1.45 : m[1] * 0.57, m[2] * 0.52];
  const n = Math.hypot(...d);
  return hit([-0.03, 0, 0], [d[0] / n, d[1] / n, d[2] / n]);
}

/** Where each one's gone in: round from the front, and how far up. The ones you'd see from in front of him first. */
const HITS: [number, number][] = [[0.62, 0.36], [-0.78, 0.3], [0.1, 0.44], [-1.2, -0.02], [1.15, 0.08], [-0.35, 0.47]];
/** What's been done to it: `n` cracks, the first `tape` of them stuck back together. */
export function wreck(g: CanvasRenderingContext2D, N: number, n: number, tape: number) {
  for (let i = 0; i < n; i++) {
    const p = new Paint(g, N);
    for (let k = 0; k < 7 + i * 5; k++) p.r();
    const o = round(...HITS[i % HITS.length]);
    const f = lie(o);
    const R: V[][] = [];
    const arms = 7;
    for (let a = 0; a < arms; a++) {
      let t = ((a + 0.5 * p.r()) / arms) * Math.PI * 2;
      let q = o;
      const P = [o];
      const len = 0.16 + 0.24 * p.r();
      for (let s = 0; s < 6; s++) {
        t += (p.r() - 0.5) * 1.1;
        const w = lie(q);
        q = off(q, w, (Math.cos(t) * len) / 6, (Math.sin(t) * len) / 6);
        P.push(q);
      }
      R.push(P);
      // it forks
      let b = P[3];
      const B = [b];
      let u = t + (p.r() < 0.5 ? 0.9 : -0.9);
      for (let s = 0; s < 3; s++) {
        u += (p.r() - 0.5) * 0.9;
        b = off(b, lie(b), Math.cos(u) * 0.035, Math.sin(u) * 0.035);
        B.push(b);
      }
      R.push(B);
    }
    // paint gone from round the middle of it, then the cracks themselves with a bit of light along one edge
    const chip: V[] = Array.from({ length: 11 }, (_, k) => {
      const a = (k / 11) * Math.PI * 2;
      const r = 0.035 + 0.035 * p.r();
      return off(o, f, Math.cos(a) * r, Math.sin(a) * r);
    });
    for (const P of R) p.strip(P.map((q) => off(q, f, 0.007, -0.007)), (t) => 0.018 * (1 - t * 0.7), hexa('#ffffff', 0.55));
    p.poly(chip.map((q) => off(q, f, 0.006, -0.006)), '#d9d6cf');
    p.poly(chip, '#77746e');
    for (const P of R) p.strip(P, (t) => 0.021 * (1 - t * 0.75) + 0.002, '#0b0a0a');
    p.disc(o, 0.02, 0.018, '#0b0a0a');
    if (i >= tape) continue;
    for (const [r, x] of [[0.5, 0.0], [-0.75, 0.02]] as [number, number][]) {
      const L = 0.21;
      const w = 0.075;
      const at = (u: number, v: number) => off(off(o, f, x, x), f, u * Math.cos(r) - v * Math.sin(r), u * Math.sin(r) + v * Math.cos(r));
      const end = (s: number) => run(6, (t) => at(s * (L + 0.012 * Math.sin(t * 19)), s * lerp(-w, w, t)));
      p.poly([...end(1), ...end(-1)].map((q) => off(q, f, 0.008, -0.01)), hexa('#000000', 0.4));
      p.poly([...end(1), ...end(-1)], '#e9e6dc');
      for (let k = 0; k < 5; k++) p.strip([at(-L, -w + ((k + 0.5) / 5) * 2 * w), at(L, -w + ((k + 0.5) / 5) * 2 * w)], 0.003, hexa('#a7a294', 0.7));
    }
  }
}

const made = new Map<string, HTMLCanvasElement>();
/** The picture for one, `N` dots across. The last few are kept: the same two crews meet again and again. */
export function maskArt(i: number, N: number): HTMLCanvasElement {
  const key = i + ':' + N;
  const was = made.get(key);
  if (was) return was;
  const m = MASKS[i];
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.fillStyle = m.shell;
  g.fillRect(0, 0, N, N);
  (ART[m.like ? MASKS[m.like].id : m.id] || (() => {}))(new Paint(g, N), { shell: m.shell, a: m.a, b: m.b, c: m.c, lamp: m.lamp || '#ffffff' });
  if (made.size > 3) made.delete(made.keys().next().value!);
  made.set(key, c);
  return c;
}
