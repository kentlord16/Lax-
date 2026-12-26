// What you've earned, drawn: painted balls, and everything that can go off when your crew scores.
import type { Ball, Trail } from '../data/gear';
import { BITS, spray } from '../data/seasonart';
import { SHAPE } from './bits';
import type { Fx } from './fx';
import { GLOSS, GLOW, Geo, LIT, RGBA, V3, rgba } from './gl3';
import { Spin, hue } from './partyfx';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** The seas on the moon: where the middle of each one is, and how far off it still counts. */
const SEAS: [number, number, number, number][] = [
  [0.46, 0.62, 0.63, 0.87], [-0.2, 0.55, 0.81, 0.93], [0.82, 0.12, 0.56, 0.91], [-0.62, -0.05, 0.78, 0.9], [0.1, -0.7, 0.71, 0.95], [-0.8, 0.5, -0.33, 0.9],
  [0.3, 0.2, -0.93, 0.88], [0.7, -0.55, -0.46, 0.94], [-0.35, -0.8, -0.49, 0.9], [-0.95, -0.25, 0.18, 0.96],
];

/** Where the stickers go on a ball that's got them: its six sides, and in between. */
const SIDES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const ALL: V3[] = [...SIDES, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): V3 => [i & 1 ? 0.577 : -0.577, i & 2 ? 0.577 : -0.577, i & 4 ? 0.577 : -0.577])];
/** Points scattered evenly all over it. */
const even = (n: number): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const u = 1 - (2 * (i + 0.5)) / n;
    const s = Math.sqrt(1 - u * u);
    return [Math.cos(i * 2.39996) * s, u, Math.sin(i * 2.39996) * s];
  });
const LEAVES = even(46);
const RODS = even(58);
/** The nearest of `P`, and where on the sticker this is: across and up from its middle, `r` round the ball being 1. */
function onto(P: V3[], r: number, x: number, y: number, z: number): [number, number, number] {
  let k = 0;
  let m = -2;
  P.forEach((d, i) => {
    const q = d[0] * x + d[1] * y + d[2] * z;
    if (q > m) {
      m = q;
      k = i;
    }
  });
  const d = P[k];
  const flat = Math.abs(d[1]) > 0.9;
  // right is up x out, up is out x right
  const R: V3 = flat ? [0, 0, -d[1]] : [d[2], 0, -d[0]];
  const l = Math.hypot(R[0], R[1], R[2]);
  R[0] /= l;
  R[2] /= l;
  const U: V3 = [d[1] * R[2] - d[2] * R[1], d[2] * R[0] - d[0] * R[2], d[0] * R[1] - d[1] * R[0]];
  const a = Math.acos(Math.min(1, m));
  const f = a > 1e-4 ? a / Math.sin(a) / r : 1 / r;
  return [(R[0] * x + R[1] * y + R[2] * z) * f, (U[0] * x + U[1] * y + U[2] * z) * f, k];
}

/** Which of a ball's colours is at this spot (a point on the unit sphere): 0 is the ball's own. */
export function onPat(b: Ball, x: number, y: number, z: number): number {
  switch (b.pat) {
    case 'hearts': {
      const [u, v] = onto(ALL, 0.42, x, y, z);
      return u * u * 1.1 + (v * 1.05 + 0.1 - 0.62 * Math.sqrt(Math.abs(u))) ** 2 < 0.52 ? 1 : 0;
    }
    case 'clovers': {
      const [u, v] = onto(ALL, 0.44, x, y, z);
      const [p, q] = [Math.abs(u), Math.abs(v)];
      if (Math.hypot(u, v) < 0.14) return 2;
      return Math.min(Math.hypot(p - 0.28, q - 0.62), Math.hypot(p - 0.62, q - 0.28)) < 0.32 || (p + q < 0.95 && Math.abs(p - q) < 0.34 * (p + q)) ? 1 : 0;
    }
    case 'daisy': {
      const [u, v] = onto(ALL, 0.45, x, y, z);
      const r = Math.hypot(u, v);
      return r < 0.3 ? 2 : r < 0.5 + 0.48 * Math.abs(Math.cos(Math.atan2(u, v) * 4)) ? 1 : 0;
    }
    case 'eyes': {
      // each of them looking somewhere else
      const [u, v, k] = onto(SIDES, 0.56, x, y, z);
      if (Math.hypot(u, v) > 1) return 0;
      return Math.hypot(u - Math.cos(k * 2.3 - 1) * 0.4, v - Math.sin(k * 2.3 - 1) * 0.4) < 0.5 ? 2 : 1;
    }
    case 'beach':
      return Math.abs(y) > 0.95 ? 0 : [1, 0, 2, 0, 3, 0][Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * 6) % 6];
    case 'bomb':
      return y > 0.955 ? 2 : y > 0.84 ? 1 : 0;
    case 'sprinkle': {
      const [u, v, k] = onto(RODS, 0.15, x, y, z);
      const a = hash(k) * 3.14;
      const [p, q] = [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)];
      return Math.hypot(Math.max(0, Math.abs(p) - 0.66), q) < 0.3 ? 1 + (k % 5) : 0;
    }
    case 'globe': {
      if (Math.abs(y) > 0.9 + 0.03 * Math.sin(x * 9 + z * 7)) return 2;
      const l = Math.sin(x * 3.1 + y * 1.7 + 0.5) + Math.sin(y * 4.3 - z * 2.1 + 1.1) + Math.sin(z * 3.7 + x * 1.3 + 2.6) + 0.35 * Math.sin(x * 11 - y * 8) + 0.3 * Math.sin(z * 13 + y * 9);
      return l < 0.55 ? 0 : l > 1.35 && Math.abs(y) < 0.5 ? 3 : 1;
    }
    case 'jack': {
      const [u, v] = onto([[1, 0, 0], [-1, 0, 0]], 0.92, x, y, z);
      const a = Math.abs(u);
      const eye = v > 0.1 && v < 0.62 && Math.abs(a - 0.44) < (0.62 - v) * 0.6;
      const nose = v > -0.12 && v < 0.08 && a < (0.08 - v) * 0.7;
      const tooth = (v > -0.44 && Math.abs(a - 0.22) < 0.085) || (v < -0.44 && Math.abs(a - 0.44) < 0.08);
      const mouth = a < 0.8 && v < -0.2 + 0.3 * a * a && v > -0.66 + 0.62 * a * a && !tooth;
      return eye || nose || mouth ? 1 : Math.cos(Math.atan2(z, x) * 10) < -0.86 ? 2 : 0;
    }
    case 'patch': {
      const k = onto(LEAVES, 1, x, y, z)[2];
      return Math.floor(hash(k * 3.1) * 5);
    }
    case 'bauble': {
      const lon = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
      const zig = Math.abs(((lon * 12) % 1) - 0.5) * 0.36;
      const a = Math.abs(y);
      if (y > 0.93 || a < 0.045 || Math.abs(a - 0.62) < 0.03) return 1;
      return Math.abs(a - 0.2 - zig) < 0.05 ? 2 : 0;
    }
  }
  return onOld(b, x, y, z) ? 1 : 0;
}
function onOld(b: Ball, x: number, y: number, z: number): boolean {
  if (b.pat === 'moon') return SEAS.some((s) => s[0] * x + s[1] * y + s[2] * z > s[3]);
  const lon = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
  if (b.pat === 'band') return Math.abs(y) < 0.36;
  if (b.pat === 'rib') return Math.floor(lon * 12) % 2 === 1;
  if (b.pat === 'check') return (Math.floor(lon * 8) + Math.floor((Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * 4)) % 2 === 1;
  if (b.pat === 'swirl') return Math.sin(lon * Math.PI * 6 + y * 5.5 + Math.sin(y * 9 + lon * 12.6) * 0.5) > 0.3;
  if (b.id === 'star') {
    // pinpricks scattered over it, the odd one big
    const n = 8;
    const la = (Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * n;
    const row = Math.min(n - 1, Math.floor(la));
    const rs = Math.sin(((row + 0.5) / n) * Math.PI);
    const m = Math.max(3, Math.round(n * 2 * rs));
    const lo = lon * m;
    const col = Math.floor(lo) % m;
    const h1 = hash(row * 53.7 + col * 7.31 + 2.2);
    const h2 = hash(row * 17.9 + col * 31.7 + 9.1);
    const du = (lo - Math.floor(lo) - 0.25 - 0.5 * h1) * ((Math.PI * 2) / m) * rs;
    const dv = (la - row - 0.25 - 0.5 * h2) * (Math.PI / n);
    return h1 > 0.22 && Math.hypot(du, dv) < 0.045 + 0.1 * h2 * h2 * h2;
  }
  if (b.pat === 'spots') return Math.sin(x * 5.1 + 1.3) + Math.sin(y * 6.3 + x * 2.2 + 0.4) + Math.sin(z * 5.7 - y * 1.9 + 2.1) > 0.72;
  return false;
}

/** The same ball for a menu: a little shaded sphere. */
export function ballPic(cv: HTMLCanvasElement, b: Ball) {
  const n = (cv.width = cv.height = 96);
  const g = cv.getContext('2d')!;
  const im = g.createImageData(n, n);
  const A = rgba(b.a);
  const C = [A, rgba(b.b || b.a), ...(b.more || []).map(rgba)];
  const lit = b.glow === true ? 1 : b.glow || -1;
  // (the one with a face looks at you)
  const [tx, tz] = b.pat === 'jack' ? [0.3, 0.954] : [0.86, 0.5];
  const ca = Math.cos(0.5);
  const sa = Math.sin(0.5);
  const SS = 2;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const s = [0, 0, 0, 0];
      for (let k = 0; k < SS * SS; k++) {
        const u = ((i + ((k % SS) + 0.5) / SS) / n) * 2 - 1;
        const v = 1 - ((j + (Math.floor(k / SS) + 0.5) / SS) / n) * 2;
        const x = u / 0.94;
        const y = v / 0.94;
        const d = x * x + y * y;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d);
        // tipped toward you and turned a little
        const y1 = y * ca + z * sa;
        const z1 = z * ca - y * sa;
        const x2 = x * tx + z1 * tz;
        const z2 = z1 * tx - x * tz;
        let c: ArrayLike<number> = A;
        let glow = 0;
        if (b.pat === 'disco') {
          const h = hash(Math.floor((Math.atan2(z2, x2) / 6.2832 + 0.5) * 18) * 37 + Math.floor(Math.acos(y1) * 5));
          const e = hue(h * 7.3);
          c = h > 0.72 ? [0.6 + e[0] * 0.5, 0.6 + e[1] * 0.5, 0.6 + e[2] * 0.5] : [0.32 + h * 0.6, 0.35 + h * 0.6, 0.45 + h * 0.6];
        } else if (b.pat) {
          const at = onPat(b, x2, y1, z2);
          c = C[at] || A;
          glow = at === lit && b.pat !== 'moon' ? 1 : 0;
        }
        const l = -0.42 * x + 0.66 * y + 0.62 * z;
        const moon = b.pat === 'moon';
        const sh = glow ? 1.05 : moon ? 0.72 + 0.34 * Math.max(0, l) : 0.34 + 0.74 * Math.max(0, l) + 0.1 * Math.max(0, -l);
        const hot = moon ? 0 : Math.pow(Math.max(0, -0.38 * x + 0.62 * y + 0.69 * z), 34) * 0.75;
        for (let q = 0; q < 3; q++) s[q] += Math.min(1, c[q] * sh + hot);
        s[3]++;
      }
      if (!s[3]) continue;
      const o = (j * n + i) * 4;
      for (let q = 0; q < 3; q++) im.data[o + q] = (s[q] / s[3]) * 255;
      im.data[o + 3] = (s[3] / (SS * SS)) * 255;
    }
  g.putImageData(im, 0, 0);
}

/** A stick head for a menu: plastic, pocket and shooting strings, and the top of the shaft. */
export function headPic(cv: HTMLCanvasElement, plastic: string, mesh: string) {
  const W = (cv.width = 120);
  const H = (cv.height = 132);
  const g = cv.getContext('2d')!;
  g.translate(W / 2, H / 2);
  g.rotate(0.32);
  // outline of the head: a wide scoop up top, pinched at the throat
  const path = (k: number, dy = 0) => {
    g.beginPath();
    g.moveTo(-6 * k, 34 + dy);
    g.bezierCurveTo(-13 * k, 24 + dy, -15 * k, 14, -20 * k, -2);
    g.bezierCurveTo(-28 * k, -20, -29 * k, -40 * k - 4, -14 * k, -50 * k);
    g.bezierCurveTo(-6 * k, -55 * k, 6 * k, -55 * k, 14 * k, -50 * k);
    g.bezierCurveTo(29 * k, -40 * k - 4, 28 * k, -20, 20 * k, -2);
    g.bezierCurveTo(15 * k, 14, 13 * k, 24 + dy, 6 * k, 34 + dy);
    g.closePath();
  };
  // the shaft
  const sg = g.createLinearGradient(-5, 0, 5, 0);
  sg.addColorStop(0, '#6d7480');
  sg.addColorStop(0.4, '#e6eaf0');
  sg.addColorStop(1, '#4b5059');
  g.fillStyle = sg;
  g.fillRect(-4.6, 34, 9.2, 40);
  // the pocket
  g.save();
  path(0.86, -6);
  g.clip();
  g.fillStyle = 'rgba(0,0,0,0.34)';
  g.fillRect(-60, -70, 120, 130);
  g.lineCap = 'round';
  for (const [w, c] of [
    [3.4, 'rgba(0,0,0,0.5)'],
    [2.1, mesh],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    for (let k = -9; k < 10; k++)
      for (const sd of [-1, 1]) {
        // each string sags toward the middle, where the ball sits
        for (let y = -60; y <= 40; y += 5) {
          const x = k * 8.4 + sd * (y + 60) * 0.62 - sd * 32;
          const sag = 1 - Math.exp(-(((y + 4) / 26) ** 2)) * 0.12;
          if (y === -60) g.moveTo(x * sag, y);
          else g.lineTo(x * sag, y);
        }
      }
    g.stroke();
  }
  // shooting strings
  g.lineWidth = 3.4;
  g.strokeStyle = '#ffffff';
  for (const y of [-36, -27]) {
    g.beginPath();
    g.moveTo(-30, y + 5);
    g.quadraticCurveTo(0, y - 5, 30, y + 5);
    g.stroke();
  }
  g.restore();
  // the plastic: dark edge, colour, then the light along the top of it
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 11.5;
  path(0.95);
  g.stroke();
  g.strokeStyle = plastic;
  g.lineWidth = 8;
  path(0.95);
  g.stroke();
  const hi = g.createLinearGradient(-26, -50, 26, 30);
  hi.addColorStop(0, 'rgba(255,255,255,0.75)');
  hi.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  hi.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.strokeStyle = hi;
  g.lineWidth = 4;
  path(0.95);
  g.stroke();
  g.fillStyle = plastic;
  g.beginPath();
  g.roundRect(-8.5, 28, 17, 17, 4);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(-6, 30, 3, 13);
}

/** What a shot leaves behind it, for a menu. */
export function trailPic(cv: HTMLCanvasElement, t: Trail) {
  const W = (cv.width = 150);
  const H = (cv.height = 116);
  const g = cv.getContext('2d')!;
  const dark = t.id === 'smoke';
  const at = (u: number): [number, number] => [12 + u * 112, H - 16 - Math.pow(u, 1.35) * 74];
  const col = (u: number) => {
    if (t.spin) {
      const [a, b] = t.arc || [0, 1];
      const c = hue(a + (b - a) * u);
      return [c[0], c[1], c[2]].map((v) => Math.round(Math.min(1, v) * 255)).join(',');
    }
    const a = (t.to || t.glow).split(',').map(Number);
    const b = t.glow.split(',').map(Number);
    const k = Math.max(0, Math.min(1, (u - 0.35) / 0.5));
    return a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',');
  };
  if (!dark) g.globalCompositeOperation = 'lighter';
  for (let i = 0; i <= 80; i++) {
    const u = i / 80;
    const [x, y] = at(u);
    const r = 4 + u * 13;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = dark ? '96,98,108' : col(u);
    gr.addColorStop(0, `rgba(${c},${(dark ? 0.16 : 0.2) * Math.sqrt(u)})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // what comes off it
  if (t.bit && t.bits) {
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 15; i++) {
      const u = 0.06 + (i / 15) * 0.8;
      const [x, y] = at(u);
      const s = (12 + hash(i * 3.3) * 9) * (0.6 + 0.4 * u);
      const px = x + (hash(i * 1.7) - 0.5) * 34 * (1.15 - u) + 3;
      const py = y + (hash(i * 2.9) - 0.5) * 40 * (1.15 - u) + 5;
      const c = t.bits[i % t.bits.length];
      if (SHAPE[t.bit]) {
        g.fillStyle = t.bit === 'bat' ? '#d9a8ff' : c;
        g.globalAlpha = 0.5 + 0.5 * u;
        spray(g, BITS[t.bit], px, py, s, hash(i * 7.7) * 6.3);
      } else {
        const gr = g.createRadialGradient(px, py, 0, px, py, s * 0.62);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.3, c);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = gr;
        g.fillRect(px - s, py - s, s * 2, s * 2);
      }
    }
    g.globalAlpha = 1;
    if (!dark) g.globalCompositeOperation = 'lighter';
  }
  g.lineCap = 'round';
  for (let i = 30; i < 80; i++) {
    const u = i / 80;
    const [x, y] = at(u);
    const [x1, y1] = at(u + 1 / 80);
    g.strokeStyle = `rgba(${t.core},${(u - 0.36) * 1.1})`;
    g.lineWidth = 1 + (u - 0.36) * 8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x1, y1);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  const [bx, by] = at(1);
  const b = g.createRadialGradient(bx - 3, by - 4, 1, bx, by, 10);
  b.addColorStop(0, '#ffffff');
  b.addColorStop(0.6, '#f0f0ea');
  b.addColorStop(1, '#a9aca8');
  g.fillStyle = b;
  g.beginPath();
  g.arc(bx, by, 9.5, 0, 7);
  g.fill();
}

/** Which colour every little square of it is: worked out once for each ball and how finely it's drawn. */
const maps = new Map<string, Uint8Array>();
function painted(b: Ball, seg: number, rings: number): Uint8Array {
  const id = b.id + seg;
  let m = maps.get(id);
  if (m) return m;
  m = new Uint8Array(seg * rings);
  for (let j = 0; j < rings; j++)
    for (let k = 0; k < seg; k++) {
      const th = ((j + 0.5) / rings) * Math.PI;
      const a = ((k + 0.5) / seg) * Math.PI * 2;
      m[j * seg + k] = onPat(b, Math.cos(a) * Math.sin(th), Math.cos(th), Math.sin(a) * Math.sin(th));
    }
  maps.set(id, m);
  return m;
}

/** A ball with a paint job, turned the way `q` says it's rolled. `gain` is for the far camera, where it has to stand out. */
export function paintBall(g: Geo, c: V3, r: number, b: Ball, q: Spin, t: number, detail: number, gain = 1) {
  const A = rgba(b.a);
  const B = rgba(b.b || b.a);
  const C = [A, B, ...(b.more || []).map(rgba)];
  const lit = b.glow === true ? 1 : b.glow || -1;
  if (!b.pat) {
    g.ball(c, r, [A[0] * gain, A[1] * gain, A[2] * gain, 1], detail > 1 ? 18 : 9, detail > 1 ? 12 : 6, b.glow ? GLOW : detail > 1 ? GLOSS : LIT);
    return;
  }
  const seg = 12 * detail;
  const rings = 8 * detail;
  const map = b.pat === 'disco' ? null : painted(b, seg, rings);
  const shine = detail > 1 && b.id !== 'snowball' && b.pat !== 'patch' ? GLOSS : LIT;
  const n: V3[] = [];
  const l: V3[] = [];
  for (let j = 0; j <= rings; j++) {
    const th = (j / rings) * Math.PI;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const p: V3 = [Math.cos(a) * Math.sin(th), Math.cos(th), Math.sin(a) * Math.sin(th)];
      l.push(p);
      n.push([q.x[0] * p[0] + q.y[0] * p[1] + q.z[0] * p[2], q.x[1] * p[0] + q.y[1] * p[1] + q.z[1] * p[2], q.x[2] * p[0] + q.y[2] * p[1] + q.z[2] * p[2]]);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rings; j++)
    for (let k = 0; k < seg; k++) {
      const o = j * w + k;
      const m = l[o];
      const m2 = l[o + w + 1];
      const x = (m[0] + m2[0]) / 2;
      const y = (m[1] + m2[1]) / 2;
      const z = (m[2] + m2[2]) / 2;
      const on = map ? map[j * seg + k] : 0;
      let col: RGBA = A;
      let flag = shine;
      if (b.pat === 'disco') {
        // every tile catches a lamp when its turn comes round
        const h = hash(j * 37 + k);
        const f = Math.pow(Math.max(0, Math.sin(t * (1.6 + h * 1.4) + h * 40)), 10);
        const e = hue(h * 0.35 + t * 0.06);
        col = [A[0] * (0.3 + h * 0.4) + (0.5 + e[0]) * f, A[1] * (0.3 + h * 0.4) + (0.5 + e[1]) * f, A[2] * (0.34 + h * 0.4) + (0.5 + e[2]) * f, 1];
        flag = f > 0.35 ? GLOW : GLOSS;
      } else if (b.pat === 'moon') {
        // all of it's lit, the seas a good bit less
        const c0 = on ? B : A;
        const f = on ? 0.13 : 0.24;
        col = [c0[0] * f, c0[1] * f, c0[2] * f, 1];
        flag = GLOW;
      } else if (on) {
        col = C[on] || A;
        if (on === lit) {
          // (a candle, a fuse, or something slower than either)
          const f = b.pat === 'jack' ? 0.62 + 0.12 * Math.sin(t * 9.7) + 0.09 * Math.sin(t * 17.3 + 1) : b.pat === 'bomb' ? 0.9 + 0.5 * Math.sin(t * 41) : 0.8 + 0.3 * Math.sin(t * 3 + x * 5 + y * 3);
          col = [col[0] * f, col[1] * f, col[2] * f, 1];
          flag = GLOW;
        }
      }
      col = [col[0] * gain, col[1] * gain, col[2] * gain, 1];
      const base = g.nv;
      for (const i of [o, o + w, o + w + 1, o + 1]) g.vert([c[0] + n[i][0] * r, c[1] + n[i][1] * r, c[2] + n[i][2] * r], n[i], -1, -1, col, flag);
      g.tri(base, base + 1, base + 2);
      g.tri(base, base + 2, base + 3);
    }
}

const BILLS = ['#5f8f52', '#7fae6b', '#a9cf95', '#86b374'];
const R = Math.random;

/** One rocket going up and coming apart. */
function shell(fx: Fx, x: number, y: number, z: number, cols: string[], big = 1) {
  const T = 0.42;
  for (let i = 0; i < 5; i++) fx.add({ x, y, z: Math.max(0, z - 26 - i * 1.6), vx: 0, vy: 0, vz: 26 / T, life: T, size: 0.24 * big, color: '#ffe9a8', kind: 1, grav: 0 });
  fx.later(T, () => {
    const c = cols[Math.floor(R() * cols.length)];
    const c2 = R() < 0.5 ? '#ffffff' : cols[Math.floor(R() * cols.length)];
    const v0 = (30 + R() * 14) * big;
    // some are one ball of stars, some have a smaller one inside, some fall like a willow
    const way = R();
    const N = 46;
    for (let i = 0; i < N; i++) {
      // even all round the ball
      const u = 1 - (2 * (i + 0.5)) / N;
      const a = i * 2.39996;
      const s = Math.sqrt(1 - u * u);
      const inner = way > 0.4 && way < 0.75 && i % 3 === 0;
      const v = v0 * (0.92 + R() * 0.16) * (inner ? 0.5 : 1);
      const wil = way >= 0.75;
      fx.add({ x, y, z, vx: Math.cos(a) * s * v, vy: Math.sin(a) * s * v, vz: u * v + 3, life: (0.95 + R() * 0.5) * (wil ? 1.45 : 1), size: 0.34 * big, color: wil ? (i % 4 ? '#ffd27a' : c) : inner ? c2 : i % 5 ? c : c2, kind: 8, grav: wil ? 15 : 10 });
    }
    fx.orb(x, y, z, 6.5 * big, c, 0.3);
    fx.sound?.('bighit', 0.35, 1.5 + R() * 0.4);
  });
}

/** Rockets over the street, the way `ux, uy` is looking from (x, y). Indoors it comes down as paper. */
export function skyShow(fx: Fx, x: number, y: number, ux: number, uy: number, cols: string[], n = 7, roof = false, every = 0.32) {
  const at = (far: number, side: number): [number, number] => [x + ux * far - uy * side, y + uy * far + ux * side];
  if (roof) {
    for (let i = 0; i < n * 26; i++) {
      const [px, py] = at(4 + R() * 46, (R() * 2 - 1) * 26);
      fx.add({ x: px, y: py, z: 15 + R() * 22 + (i / n) * 0.9, vx: (R() - 0.5) * 7, vy: (R() - 0.5) * 7, vz: -3 - R() * 3, life: 3.4 + R() * 2, size: 0.4 + R() * 0.25, color: cols[i % cols.length], kind: 3, grav: 3.4 });
    }
    return;
  }
  for (let k = 0; k < n; k++)
    fx.later(0.05 + k * every + R() * 0.14, () => {
      const far = 58 + R() * 40;
      shell(fx, ...at(far, (R() * 2 - 1) * far * 0.46), (far + 14) * (0.1 + R() * 0.1) + 9, [...cols, '#ffe14a'], 1.35);
    });
}

function strike(fx: Fx, x: number, y: number, big = 1) {
  fx.bolt(x, y);
  fx.sparks(x, y, 0.6, Math.round(34 * big), '#d8f2ff', 48);
  fx.wave(x, y, 26 * big, '#8fdcff', 1.5, 0.42);
  fx.orb(x, y, 2, 15 * big, '#bfe9ff', 0.3);
  fx.thud(x, y, 9, '#8a9098');
  fx.flash = Math.max(fx.flash, 0.55 * big);
  fx.flashColor = '#cfeaff';
  fx.kick(0.9 * big);
  fx.sound?.('bighit', 0.9 * big, 0.8 + R() * 0.15);
}

/** A falling star: out of the sky at `a`, gone by `b`, shedding what it's made of all the way. */
function star(fx: Fx, a: [number, number, number], b: [number, number, number], T: number, col: string, big = 1, land?: () => void) {
  const v = [0, 1, 2].map((i) => (b[i] - a[i]) / T);
  const head = { x: a[0], y: a[1], z: a[2], vx: v[0], vy: v[1], vz: v[2], life: T, grav: 0 };
  fx.add({ ...head, size: 0.5 * big, color: '#ffffff', kind: 1 });
  fx.add({ ...head, size: 1.15 * big, color: col, kind: 1 });
  for (let k = 1; k < 12; k++) {
    const u = k / 12;
    fx.later(u * T, () => {
      const at = { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: a[2] + (b[2] - a[2]) * u };
      fx.add({ ...at, vx: v[0] * 0.05 + (R() - 0.5) * 3, vy: v[1] * 0.05 + (R() - 0.5) * 3, vz: v[2] * 0.05 + (R() - 0.5) * 3, life: 0.5 + R() * 0.8, size: (0.3 + R() * 0.4) * big, color: k % 3 ? col : '#ffffff', kind: 4, grav: 1.5 });
    });
  }
  if (land) fx.later(T, land);
}
const WISH = ['#fff1b8', '#9fe0ff', '#ffb8e6', '#c9b8ff'];

const paint = (fx: Fx, x: number, y: number, z: number, n: number, cols: string[], ux = 0, uy = 0) => {
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2;
    const v = 6 + R() * 24;
    fx.add({ x, y, z: z + R() * 3, vx: Math.cos(a) * v + ux * 12, vy: Math.sin(a) * v + uy * 12, vz: 8 + R() * 24, life: 4, size: 0.24 + R() * R() * 0.62, color: cols[i % cols.length], kind: 7, grav: 38 });
  }
};

/** At the net, the moment it goes in. `inn` is the way back up the floor. */
export function blastAt(fx: Fx, id: string, x: number, y: number, inn: number, cols: string[]) {
  const [c1, c2] = cols;
  if (id === 'paint') {
    paint(fx, x + inn * 3, y, 2, 84, cols, inn * 0.7);
    fx.wave(x, y, 20, c1, 1.2, 0.4);
    fx.sound?.('thud', 1, 0.7);
  } else if (id === 'cash') {
    for (let i = 0; i < 120; i++) fx.add({ x: x + inn * (4 + R() * 44), y: y + (R() * 2 - 1) * 30, z: 16 + R() * 34, vx: (R() - 0.5) * 6, vy: (R() - 0.5) * 6, vz: -2 - R() * 3, life: 3.4 + R() * 1.6, size: 1.15, color: BILLS[i % 4], kind: 3, grav: 3.2 });
    fx.sparks(x, y, 4, 30, '#ffe27a', 34);
    fx.sound?.('cash', 1, 1);
  } else if (id === 'bolt') {
    strike(fx, x, y);
    fx.later(0.17, () => strike(fx, x + inn * 9, y - 11, 0.7));
    fx.later(0.36, () => strike(fx, x + inn * 7, y + 12, 0.8));
  } else if (id === 'blaze') {
    for (let k = 0; k < 9; k++) {
      const a = (k / 8 - 0.5) * Math.PI;
      fx.jet(x + inn * Math.cos(a) * 10.5, y + Math.sin(a) * 10.5, 1.5, 0.05 * Math.abs(k - 4));
    }
    fx.wave(x, y, 22, '#ff8a2a', 1.4, 0.5);
    fx.flash = Math.max(fx.flash, 0.5);
    fx.flashColor = '#ffb060';
    fx.sound?.('rip', 1, 0.6);
  } else if (id === 'works') {
    for (let k = 0; k < 4; k++) fx.later(k * 0.13, () => shell(fx, x - inn * (6 + R() * 14), y + (k - 1.5) * 15 + R() * 5, 28 + R() * 14, [c1, c2, '#ffe14a']));
    fx.confetti(x + inn * 3, y, cols, 36);
  } else if (id === 'stars') {
    // twelve of them down round the net, and the last one's for the net itself
    for (let k = 0; k < 12; k++) {
      const last = k === 11;
      const px = x + (last ? 0 : inn * (R() * 26 - 3));
      const py = y + (last ? 0 : (R() * 2 - 1) * 24);
      const c = last ? '#fff1b8' : WISH[k % WISH.length];
      fx.later(last ? 0.95 : k * 0.075, () =>
        star(fx, [px + inn * (26 + R() * 14), py - 34 - R() * 16, 44 + R() * 12], [px, py, 0.4], last ? 0.3 : 0.42 + R() * 0.12, c, last ? 2 : 1, () => {
          fx.sparks(px, py, 0.4, last ? 60 : 12, c, last ? 56 : 26);
          fx.wave(px, py, last ? 38 : 8, c, last ? 2.2 : 1.1, last ? 0.6 : 0.35);
          if (!last) return void fx.sound?.('tick', 0.5, 1.4 + k * 0.06);
          fx.orb(x, y, 2, 16, '#fff6d8', 0.4);
          fx.flash = Math.max(fx.flash, 0.5);
          fx.flashColor = '#fff3cf';
          fx.kick(0.8);
          fx.sound?.('bighit', 0.9, 1.1);
        }),
      );
    }
  } else if (id === 'nova') {
    for (let i = 0; i < 80; i++) {
      const a = R() * Math.PI * 2;
      const d = 15 + R() * 20;
      const h = R() * 15;
      const T = 0.34 + R() * 0.16;
      fx.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: h, vx: (-Math.cos(a) * d) / T, vy: (-Math.sin(a) * d) / T, vz: (3 - h) / T, life: T, size: 0.26, color: i % 2 ? '#bfe6ff' : c1, kind: 1, grav: 0 });
    }
    fx.orb(x, y, 3, 13, '#dff2ff', 0.62, true);
    fx.later(0.5, () => {
      fx.wave(x, y, 66, '#cfe9ff', 2.4, 0.75);
      fx.wave(x, y, 44, c1, 2.4, 0.6);
      fx.wave(x, y, 26, c2, 2, 0.5);
      fx.sparks(x, y, 3, 90, '#e8f6ff', 74);
      fx.sparks(x, y, 3, 40, c1, 52);
      fx.orb(x, y, 3, 34, '#ffffff', 0.4);
      fx.thud(x, y, 18, '#9aa0aa');
      fx.flash = 1;
      fx.flashColor = '#eaf6ff';
      fx.kick(1.4);
      fx.sound?.('bighit', 1, 0.6);
    });
  }
}

/** And again behind the scorer once the camera's down with him. `ux, uy` is the way it's looking. */
export function blastShow(fx: Fx, id: string, x: number, y: number, ux: number, uy: number, cols: string[]) {
  const at = (far: number, side: number): [number, number] => [x + ux * far - uy * side, y + uy * far + ux * side];
  if (id === 'paint') {
    for (const s of [-9, 9]) {
      const [px, py] = at(13, s);
      paint(fx, px, py, 1, 40, cols);
    }
    fx.sound?.('thud', 0.8, 0.8);
  } else if (id === 'cash') {
    for (let i = 0; i < 90; i++) {
      const [px, py] = at(-6 + R() * 30, (R() * 2 - 1) * 16);
      fx.add({ x: px, y: py, z: 9 + R() * 20, vx: (R() - 0.5) * 5, vy: (R() - 0.5) * 5, vz: -2, life: 3 + R() * 1.4, size: 0.85, color: BILLS[i % 4], kind: 3, grav: 2.4 });
    }
  } else if (id === 'bolt') {
    for (const [t, d, s] of [[0.1, 24, -10], [0.55, 30, 9], [1.15, 22, -3]] as const) fx.later(t, () => strike(fx, ...at(d, s), 0.7));
  } else if (id === 'blaze') for (let k = -3; k <= 3; k++) fx.jet(...at(13 + Math.abs(k), k * 4.6), 1.7, Math.abs(k) * 0.08);
  else if (id === 'works') for (let k = 0; k < 9; k++) fx.later(k * 0.2, () => shell(fx, ...at(46 + R() * 22, (R() * 2 - 1) * 26), 13 + R() * 17, [...cols, '#ffe14a']));
  else if (id === 'stars') {
    // and a whole shower of them across the sky behind him
    for (let k = 0; k < 16; k++)
      fx.later(k * 0.13 + R() * 0.1, () => {
        const far = 44 + R() * 46;
        const sd = (R() - 0.25) * far * 0.8;
        const h0 = 20 + R() * 0.32 * far;
        const [ax, ay] = at(far, sd);
        const [bx, by] = at(far, sd - far * (0.42 + R() * 0.2));
        star(fx, [ax, ay, h0], [bx, by, h0 - 9 - R() * 8], 0.55 + R() * 0.3, WISH[k % WISH.length], 1.5);
      });
    for (let i = 0; i < 50; i++) {
      const [px, py] = at(4 + R() * 26, (R() * 2 - 1) * 16);
      fx.add({ x: px, y: py, z: R() * 12, vx: 0, vy: 0, vz: 1 + R() * 3, life: 1.4 + R() * 1.6, size: 0.3, color: WISH[i % WISH.length], kind: 4, grav: 0 });
    }
  } else if (id === 'nova') {
    for (let k = 0; k < 3; k++) fx.later(0.1 + k * 0.34, () => fx.wave(x, y, 34, k % 2 ? cols[1] : cols[0], 1.8, 0.7));
    for (let i = 0; i < 70; i++) {
      const [px, py] = at(2 + R() * 22, (R() * 2 - 1) * 15);
      fx.add({ x: px, y: py, z: R() * 9, vx: 0, vy: 0, vz: 3 + R() * 7, life: 1.2 + R() * 1.3, size: 0.4, color: i % 2 ? '#dff2ff' : cols[0], kind: 4, grav: 0 });
    }
  }
}
