// BLOCK PARTY dressing, all of it drawn live: inflatable tube men, bulbs strung round the glass, balloons, and the
// silly balls. GL axes: x up the floor, y up, z across.
import { CLOTH, GLOW, Geo, LIT, RGBA, GLOSS, UNLIT, V3, add, norm, rgba, sc } from './gl3';

/** A colour off the wheel, `h` in turns. */
export function hue(h: number, a = 1): RGBA {
  const f = (o: number) => Math.max(0, Math.min(1, Math.abs((((h + o) % 1) + 1) % 1 * 6 - 3) - 1));
  return [f(0), f(2 / 3), f(1 / 3), a];
}

/** One of the big wobbly dancers with a fan up it. Face points him the way he looks. */
export function tubeMan(g: Geo, x: number, y: number, face: number, t: number, ph: number, body: RGBA, trim: RGBA, hype: number) {
  const N = 9;
  const L = 15.5;
  const pump = 0.75 + 0.35 * hype;
  // every so often the air goes out of him and he folds, then snaps back up
  const sag = Math.pow(Math.max(0, Math.sin(t * 0.9 + ph * 2.1)), 10);
  const cx = Math.cos(face);
  const cz = Math.sin(face);
  const pts: V3[] = [[x, 2.3, y]];
  const dirs: V3[] = [];
  let bend = 0;
  let side = 0;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    bend += (Math.sin(t * 5.2 - u * 5.5 + ph) * 0.34 * pump * (0.25 + u) + sag * (i === 3 || i === 4 ? 1.05 : 0)) * 0.62;
    side += Math.sin(t * 3.7 - u * 4.1 + ph * 1.7) * 0.3 * pump * (0.2 + u) * 0.62;
    bend *= 0.86;
    side *= 0.86;
    const d = norm([cx * bend - cz * side, 1 - 0.42 * (Math.abs(bend) + Math.abs(side)), cz * bend + cx * side]);
    dirs.push(d);
    pts.push(add(pts[i], sc(d, L / N)));
  }
  // the blower
  g.abox([x, 1.15, y], 1.35, 1.15, 1.35, rgba('#23252b'), LIT);
  g.abox([x, 2.2, y], 1.5, 0.14, 1.5, trim, LIT);
  const rad = (i: number) => (1.12 - 0.26 * (i / N)) * (1 + 0.05 * Math.sin(t * 11 + i * 2 + ph)) * (1 - sag * (i > 2 && i < 6 ? 0.35 : 0));
  for (let i = 0; i < N; i++) {
    const c = i === 2 || i === 6 ? trim : body;
    g.tube(pts[i], pts[i + 1], null, rad(i), rad(i), rad(i + 1), rad(i + 1), c, 9, i === N - 1, CLOTH);
  }
  // arms flung about by whatever air gets to them
  const sh = pts[6];
  const right: V3 = [-cz, 0, cx];
  for (const s of [-1, 1]) {
    let p = add(sh, sc(right, s * 0.85));
    let a = 0.5 + Math.sin(t * 6.1 + ph + s) * 0.55 * pump - sag * 1.2;
    for (let k = 0; k < 4; k++) {
      const d = norm(add(add(sc(right, s * Math.cos(a)), [0, Math.sin(a), 0]), sc([cx, 0, cz], 0.3 * Math.sin(t * 4.3 + k + ph))));
      const q = add(p, sc(d, 1.35));
      g.tube(p, q, null, 0.5 - k * 0.06, 0.5 - k * 0.06, 0.44 - k * 0.06, 0.44 - k * 0.06, k === 3 ? trim : body, 7, k === 3, CLOTH);
      p = q;
      a += Math.sin(t * 7.7 - k * 1.3 + ph * 1.3 + s) * 0.75 * pump;
    }
  }
  // a face, and a shock of streamers
  const up = dirs[N - 1];
  const fw = norm(add([cx, 0, cz], sc(up, -(cx * up[0] + cz * up[2]))));
  const rt: V3 = [up[1] * fw[2] - up[2] * fw[1], up[2] * fw[0] - up[0] * fw[2], up[0] * fw[1] - up[1] * fw[0]];
  const hd = pts[N - 1];
  const r0 = rad(N - 1);
  for (const s of [-1, 1]) {
    const e = add(add(add(hd, sc(fw, r0 * 0.86)), sc(rt, s * 0.42)), sc(up, 0.85));
    g.ball(e, 0.34, rgba('#ffffff'), 7, 5, LIT);
    g.ball(add(e, add(sc(fw, 0.22), sc(up, 0.05 * Math.sin(t * 9 + s)))), 0.17, rgba('#101114'), 6, 4, LIT);
  }
  const m = add(add(hd, sc(fw, r0 * 0.98)), sc(up, 0.1));
  g.box(m, sc(rt, 0.52), sc(up, 0.17 + 0.09 * Math.sin(t * 6 + ph)), sc(fw, 0.1), rgba('#101114'), LIT);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const o = add(sc(rt, Math.cos(a) * 0.55), sc(fw, Math.sin(a) * 0.55));
    const b = add(pts[N], o);
    const e = add(add(b, sc(o, 1.5 + 0.7 * Math.sin(t * 8 + k * 1.9 + ph))), sc(up, 1.7 + 0.4 * Math.sin(t * 10 + k)));
    const w = sc(rt, 0.17);
    g.quad([b[0] - w[0], b[1] - w[1], b[2] - w[2]], add(b, w), e, e, trim, CLOTH);
  }
}

/** Coloured bulbs on a wire that droops from post to post round the top of the glass, chasing each other. */
export function festoon(g: Geo, posts: V3[], t: number, hype: number, eye: V3) {
  const wire = rgba('#1a1b20');
  let n = 0;
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i];
    const b = posts[i + 1];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const k = Math.max(1, Math.round(l / 3.6));
    // (close to the lens they'd only be blobs in the way)
    const near = Math.hypot((a[0] + b[0]) / 2 - eye[0], (a[2] + b[2]) / 2 - eye[2]) < 24;
    let p = a;
    for (let j = 1; j <= k; j++) {
      const u = j / k;
      const q: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * l * 0.09, a[2] + (b[2] - a[2]) * u];
      n++;
      if (!near) {
        g.quad([p[0], p[1] + 0.05, p[2]], [q[0], q[1] + 0.05, q[2]], [q[0], q[1] - 0.05, q[2]], [p[0], p[1] - 0.05, p[2]], wire, UNLIT, undefined, [0, 1, 0]);
        const on = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(n * 0.9 - t * (4 + hype * 6)), 2);
        const c = hue(((n * 5) % 7) / 7);
        g.abox([q[0], q[1] - 0.3, q[2]], 0.21, 0.27, 0.21, [(0.25 + c[0] * 0.75) * on, (0.25 + c[1] * 0.75) * on, (0.25 + c[2] * 0.75) * on, 1], GLOW);
      }
      p = q;
    }
  }
}

/** A bunch of balloons tied to something, bobbing about. */
export function balloons(g: Geo, x: number, y: number, z: number, t: number, n: number, ph: number) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + ph;
    const r = i === 0 ? 0 : 1.25 + (i % 2) * 0.35;
    const h = 4.6 + (i % 3) * 1.15 + Math.sin(t * 1.7 + i * 1.3 + ph) * 0.22;
    const c: V3 = [x + Math.cos(a) * r + Math.sin(t * 1.1 + i + ph) * 0.35, z + h, y + Math.sin(a) * r + Math.cos(t * 0.9 + i * 1.7) * 0.3];
    const col = hue((i * 0.27 + ph * 0.13) % 1);
    const k: RGBA = [0.12 + col[0] * 0.88, 0.12 + col[1] * 0.88, 0.12 + col[2] * 0.88, 1];
    g.ball(c, 0.95, k, 9, 7, GLOSS, 1.18);
    g.tube([c[0], c[1] - 1.12, c[2]], [x, z, y], null, 0.035, 0.035, 0.035, 0.035, rgba('#d9d9d4'), 3, false, LIT);
  }
}

/** Rolls with the ball: which way is up on it, as three axes. */
export class Spin {
  x: V3 = [1, 0, 0];
  y: V3 = [0, 1, 0];
  z: V3 = [0, 0, 1];
  /** Turn by `a` about the (unit) axis `k`. */
  turn(k: V3, a: number) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rot = (v: V3): V3 => {
      const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
      return norm([v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d]);
    };
    this.x = rot(this.x);
    this.y = rot(this.y);
    this.z = rot(this.z);
  }
  roll(vx: number, vy: number, r: number, dt: number) {
    const sp = Math.hypot(vx, vy);
    if (sp > 0.5) this.turn([vy / sp, 0, -vx / sp], (Math.min(sp, 60) / r) * dt);
  }
}

const BEACH = ['#ff3d5a', '#ffffff', '#2f9bff', '#ffffff', '#ffd02e', '#ffffff'].map((c) => rgba(c));
const BEACH_GOLD = ['#ffb300', '#fff2b8', '#ffb300', '#fff2b8', '#ffb300', '#fff2b8'].map((c) => rgba(c));

/** The beach ball: six panels, a white button at each end. */
export function beachBall(g: Geo, c: V3, r: number, q: Spin, gold: boolean, detail = 1) {
  const cols = gold ? BEACH_GOLD : BEACH;
  const seg = detail > 1 ? 4 : 2;
  const rings = detail > 1 ? 14 : 8;
  for (let p = 0; p < 6; p++) {
    const base = g.nv;
    for (let j = 0; j <= rings; j++) {
      const th = (j / rings) * Math.PI;
      const y = Math.cos(th);
      const rr = Math.sin(th);
      const col = j === 0 || j === rings ? BEACH[1] : cols[p];
      for (let k = 0; k <= seg; k++) {
        const a = ((p + k / seg) / 6) * Math.PI * 2;
        const l: V3 = [Math.cos(a) * rr, y, Math.sin(a) * rr];
        const n: V3 = [q.x[0] * l[0] + q.y[0] * l[1] + q.z[0] * l[2], q.x[1] * l[0] + q.y[1] * l[1] + q.z[1] * l[2], q.x[2] * l[0] + q.y[2] * l[1] + q.z[2] * l[2]];
        g.vert([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n, -1, -1, col, GLOSS);
      }
    }
    const w = seg + 1;
    for (let j = 0; j < rings; j++)
      for (let k = 0; k < seg; k++) {
        const o = base + j * w + k;
        g.tri(o, o + w, o + w + 1);
        g.tri(o, o + w + 1, o + 1);
      }
  }
}

/** HOT POTATO's ball: a round black bomb that burns down. `left` is 1 fresh to 0 bang; returns where the spark is. */
export function bomb(g: Geo, c: V3, r: number, t: number, left: number, detail = 1): V3 {
  // it glows from inside, faster and faster
  const f = 3 + (1 - left) * (1 - left) * 26;
  const pu = Math.pow(0.5 + 0.5 * Math.sin(t * f), 2) * (0.25 + 0.75 * (1 - left));
  const k = 1 + pu * 0.16 * (1 - left);
  const body: RGBA = [0.07 + pu * 0.93, 0.07 + pu * 0.1, 0.08 + pu * 0.03, 1];
  g.ball(c, r * k, body, detail > 1 ? 16 : 10, detail > 1 ? 11 : 7, pu > 0.45 ? GLOW : GLOSS);
  const top: V3 = [c[0], c[1] + r * k, c[2]];
  g.tube([top[0], top[1] - r * 0.1, top[2]], [top[0], top[1] + r * 0.22, top[2]], null, r * 0.3, r * 0.3, r * 0.28, r * 0.28, rgba('#5b5f68'), 8, true, LIT);
  // the fuse gets shorter
  const h = r * (0.25 + 1.0 * left);
  const mid: V3 = [top[0] + r * 0.12, top[1] + r * 0.2 + h * 0.6, top[2]];
  const end: V3 = [top[0] + r * 0.34 * (0.4 + left), top[1] + r * 0.2 + h, top[2] + r * 0.08];
  g.tube([top[0], top[1] + r * 0.2, top[2]], mid, null, r * 0.07, r * 0.07, r * 0.07, r * 0.07, rgba('#d8c7a0'), 5, false, LIT);
  g.tube(mid, end, null, r * 0.07, r * 0.07, r * 0.06, r * 0.06, rgba('#d8c7a0'), 5, false, LIT);
  const sp = r * (0.26 + 0.14 * Math.sin(t * 37) + (1 - left) * 0.2);
  g.ball(end, sp, [1, 0.86, 0.4, 1], 6, 4, GLOW);
  return end;
}

/** BUMPER CARS: a rubber ring round his middle, in stripes. `W` and `Wd` put his own space on the floor; `sq` is how
 *  squashed it is from the last knock. */
export function rubberRing(g: Geo, W: (l: V3) => V3, Wd: (l: V3) => V3, y: number, c1: RGBA, c2: RGBA, sq: number, near: boolean) {
  const N = near ? 24 : 16;
  const M = near ? 9 : 6;
  const R = 1.32 + sq * 0.22;
  const r = 0.46 - sq * 0.1;
  for (let i = 0; i < N; i++) {
    const c = Math.floor((i / N) * 8) % 2 ? c2 : c1;
    const b = g.nv;
    for (let e = 0; e < 2; e++) {
      const a = ((i + e) / N) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      for (let j = 0; j <= M; j++) {
        const f = (j / M) * Math.PI * 2;
        const cf = Math.cos(f);
        const sf = Math.sin(f);
        g.vert(W([ca * (R + r * cf), y + r * sf, sa * (R + r * cf)]), Wd([ca * cf, sf, sa * cf]), -1, -1, c, GLOSS);
      }
    }
    for (let j = 0; j < M; j++) {
      const o = b + j;
      g.tri(o, o + 1, o + M + 2);
      g.tri(o, o + M + 2, o + M + 1);
    }
  }
}

export interface Slick {
  x: number;
  y: number;
  r: number;
  ph: number;
}
/** OIL SPILL: puddles all over the floor, clear of the goal mouths. */
export function spill(n: number, hl: number, hw: number): Slick[] {
  const out: Slick[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 0.618 + 0.21) % 1;
    const b = (i * 0.755 + 0.43) % 1;
    out.push({ x: (a * 2 - 1) * (hl - 12), y: (b * 2 - 1) * (hw - 6), r: 4.5 + ((i * 7) % 5) * 1.3, ph: i * 1.7 });
  }
  return out;
}
/** A puddle of it: black in the middle, every colour round the edge depending on where you stand. */
export function slick(g: Geo, q: Slick, t: number, eye: V3, lit: number) {
  const N = 26;
  const ci = g.vert([q.x, 0.03, q.y], [0, 1, 0], -1, -1, [0.012, 0.012, 0.02, 0.86], UNLIT);
  const b = g.nv;
  const d = Math.hypot(q.x - eye[0], q.y - eye[2]);
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const w = 1 + 0.2 * Math.sin(a * 3 + q.ph) + 0.12 * Math.sin(a * 5 - q.ph * 2) + 0.05 * Math.sin(a * 9 + q.ph * 3);
    const c = hue(a / Math.PI + q.ph + d * 0.03 + t * 0.05);
    for (const [k, m, al] of [[0.72, 0.1, 0.84], [0.9, 0.75, 0.62], [1, 0.3, 0]] as const) {
      const r = q.r * w * k;
      const f = m * lit;
      g.vert([q.x + Math.cos(a) * r, 0.03, q.y + Math.sin(a) * r * 0.8], [0, 1, 0], -1, -1, [0.012 + c[0] * f * 0.5, 0.012 + c[1] * f * 0.42, 0.02 + c[2] * f * 0.6, al], UNLIT);
    }
  }
  for (let i = 0; i < N; i++) {
    const o = b + i * 3;
    g.tri(ci, o, o + 3);
    for (let k = 0; k < 2; k++) {
      g.tri(o + k, o + k + 1, o + k + 4);
      g.tri(o + k, o + k + 4, o + k + 3);
    }
  }
}

/** A splash of paint on the floor: a body, a few fingers, a wet shine along one side. */
export function splat(g: Geo, q: { x: number; y: number; r: number; color: string; seed: number; t: number }) {
  const c = rgba(q.color);
  const k = Math.min(1, q.t / 0.09);
  const a = 0.94 * Math.min(1, (16 - q.t) / 3);
  const r = q.r * (0.5 + 0.5 * k);
  const N = 18;
  const put = (s: number, dx: number, dy: number, col: RGBA) => {
    const m = g.vert([q.x + dx, 0.045, q.y + dy], [0, 1, 0], -1, -1, col, LIT);
    const b = g.nv;
    for (let i = 0; i <= N; i++) {
      const f = (i / N) * Math.PI * 2;
      const e = r * s * (0.72 + 0.22 * Math.sin(f * 3 + q.seed) + 0.2 * Math.pow(Math.max(0, Math.sin(f * 5 + q.seed * 2.3)), 3) + 0.12 * Math.sin(f * 8 - q.seed));
      g.vert([q.x + dx + Math.cos(f) * e, 0.045, q.y + dy + Math.sin(f) * e], [0, 1, 0], -1, -1, col, LIT);
    }
    for (let i = 0; i < N; i++) g.tri(m, b + i, b + i + 1);
  };
  put(1, 0, 0, [c[0], c[1], c[2], a]);
  put(0.4, r * 0.18, -r * 0.2, [c[0] * 0.6 + 0.4, c[1] * 0.6 + 0.4, c[2] * 0.6 + 0.4, a * 0.35]);
}
