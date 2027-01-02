// A small WebGL layer: one lit shader over CPU-built triangle batches, a shadow map, and a post chain
// (HDR target, bloom, close-up depth of field, tone curve and grade). No 3D library.
// WebGL2 gets all of it; a WebGL1-only device falls back to the same shader drawn straight to the
// canvas with flat shadows on the floor.

import { CREW_ATTR, CREW_DVS, CREW_FS, CREW_UNI, CREW_VS, Crew, type CrewPack } from './crew3';
import { Crowd, CROWD_ATTR, CROWD_UNI, CROWD_VS, type Mood } from './crowd3';
import { Fall, Motes } from './motes3';

export type V3 = [number, number, number];
export type RGBA = [number, number, number, number];

export const FL = 14; // floats per vertex: pos3 normal3 uv2 colour4 flag1 occlusion1

// flags: what a surface is made of. 10+ is a fan (lit, bobbing with the crowd).
export const LIT = 0; // matte
export const UNLIT = 1;
export const HAZE = 1.3; // a beam of light in the air (Geo.beam)
export const SKY = 2; // the dome
export const METAL = 3;
export const GLOSS = 4; // helmet shells, painted plastic
export const PLATE = 7; // polished metal: trophies
export const SKIN = 5;
export const CLOTH = 6;
export const GLOW = 8; // lamps, neon, digits: brighter than white, so they bloom
export const BACK = 9; // painted on, a long way off: the only thing it knows about the light is how late it is

const colCache = new Map<string, RGBA>();
export function rgba(c: string, a = 1): RGBA {
  let v = colCache.get(c);
  if (!v) {
    if (c[0] === '#') {
      const h = c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7);
      const n = parseInt(h, 16);
      v = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
    } else {
      const m = c.match(/[\d.]+/g) || ['255', '255', '255'];
      v = [+m[0] / 255, +m[1] / 255, +m[2] / 255, m[3] !== undefined ? +m[3] : 1];
    }
    colCache.set(c, v);
  }
  return a === 1 ? v : [v[0], v[1], v[2], v[3] * a];
}
export function mul(c: RGBA, f: number): RGBA {
  return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f), c[3]];
}

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export function norm(a: V3): V3 {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Triangle soup builder. */
export class Geo {
  v: Float32Array;
  i: Uint16Array;
  nv = 0;
  ni = 0;
  constructor(maxV = 60000, maxI = 180000) {
    this.v = new Float32Array(maxV * FL);
    this.i = new Uint16Array(maxI);
  }
  reset() {
    this.nv = 0;
    this.ni = 0;
  }
  full(v = 400, i = 1200) {
    return (this.nv + v) * FL > this.v.length || this.ni + i > this.i.length;
  }
  vert(p: V3, n: V3, u: number, w: number, c: RGBA, flag = 0, ao = 1): number {
    if ((this.nv + 1) * FL > this.v.length) return 0;
    const o = this.nv * FL;
    const v = this.v;
    v[o] = p[0];
    v[o + 1] = p[1];
    v[o + 2] = p[2];
    v[o + 3] = n[0];
    v[o + 4] = n[1];
    v[o + 5] = n[2];
    v[o + 6] = u;
    v[o + 7] = w;
    v[o + 8] = c[0];
    v[o + 9] = c[1];
    v[o + 10] = c[2];
    v[o + 11] = c[3];
    v[o + 12] = flag;
    v[o + 13] = ao;
    return this.nv++;
  }
  tri(a: number, b: number, c: number) {
    if (this.ni + 3 > this.i.length) return;
    this.i[this.ni++] = a;
    this.i[this.ni++] = b;
    this.i[this.ni++] = c;
  }
  /** Four corners in order round the edge. uv = [u0,v0,u1,v1] maps p0..p3 to (u0,v0) (u1,v0) (u1,v1) (u0,v1). */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, c: RGBA, flag = 0, uv?: number[], n?: V3) {
    const nn = n || norm(cross(sub(p1, p0), sub(p3, p0)));
    const u = uv || [-1, -1, -1, -1];
    const a = this.vert(p0, nn, u[0], u[1], c, flag);
    const b = this.vert(p1, nn, u[2], u[1], c, flag);
    const d = this.vert(p2, nn, u[2], u[3], c, flag);
    const e = this.vert(p3, nn, u[0], u[3], c, flag);
    this.tri(a, b, d);
    this.tri(a, d, e);
  }
  /** Box from a centre and three half-extent vectors. */
  box(c: V3, ax: V3, ay: V3, az: V3, col: RGBA, flag = 0) {
    const P = (i: number, j: number, k: number): V3 => [c[0] + ax[0] * i + ay[0] * j + az[0] * k, c[1] + ax[1] * i + ay[1] * j + az[1] * k, c[2] + ax[2] * i + ay[2] * j + az[2] * k];
    const nx = norm(ax);
    const ny = norm(ay);
    const nz = norm(az);
    this.quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), col, flag, undefined, nx);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), col, flag, undefined, sc(nx, -1));
    this.quad(P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), col, flag, undefined, ny);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), col, flag, undefined, sc(ny, -1));
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col, flag, undefined, nz);
    this.quad(P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), col, flag, undefined, sc(nz, -1));
  }
  /** Axis-aligned box by centre and half sizes. */
  abox(c: V3, hx: number, hy: number, hz: number, col: RGBA, flag = 0) {
    this.box(c, [hx, 0, 0], [0, hy, 0], [0, 0, hz], col, flag);
  }
  /**
   * Tube from a to b. `side` picks the direction the first radius runs in (the second is
   * square to it), so a tube can be oval: a torso is wider than it is deep.
   */
  tube(a: V3, b: V3, side: V3 | null, ru0: number, rv0: number, ru1: number, rv1: number, col: RGBA, seg = 8, caps = true, flag = 0, col1?: RGBA) {
    const d = sub(b, a);
    const dn = norm(d);
    let u = side || (Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
    u = norm(sub(u as V3, sc(dn, dot(u as V3, dn))));
    const w = cross(dn, u as V3);
    const base = this.nv;
    const c1 = col1 || col;
    for (let k = 0; k <= seg; k++) {
      const an = (k / seg) * Math.PI * 2;
      const cs = Math.cos(an);
      const sn = Math.sin(an);
      const n: V3 = norm([u[0] * cs * rv0 + w[0] * sn * ru0, u[1] * cs * rv0 + w[1] * sn * ru0, u[2] * cs * rv0 + w[2] * sn * ru0]);
      this.vert([a[0] + u[0] * cs * ru0 + w[0] * sn * rv0, a[1] + u[1] * cs * ru0 + w[1] * sn * rv0, a[2] + u[2] * cs * ru0 + w[2] * sn * rv0], n, -1, -1, col, flag);
      this.vert([b[0] + u[0] * cs * ru1 + w[0] * sn * rv1, b[1] + u[1] * cs * ru1 + w[1] * sn * rv1, b[2] + u[2] * cs * ru1 + w[2] * sn * rv1], n, -1, -1, c1, flag);
    }
    for (let k = 0; k < seg; k++) {
      const o = base + k * 2;
      this.tri(o, o + 1, o + 3);
      this.tri(o, o + 3, o + 2);
    }
    if (caps) {
      for (const end of [0, 1]) {
        const p = end ? b : a;
        const ru = end ? ru1 : ru0;
        const rv = end ? rv1 : rv0;
        if (ru < 0.01) continue;
        const n = end ? dn : sc(dn, -1);
        const cidx = this.vert(p, n, -1, -1, end ? c1 : col, flag);
        const first = this.nv;
        for (let k = 0; k <= seg; k++) {
          const an = (k / seg) * Math.PI * 2;
          const cs = Math.cos(an);
          const sn = Math.sin(an);
          this.vert([p[0] + u[0] * cs * ru + w[0] * sn * rv, p[1] + u[1] * cs * ru + w[1] * sn * rv, p[2] + u[2] * cs * ru + w[2] * sn * rv], n, -1, -1, end ? c1 : col, flag);
        }
        for (let k = 0; k < seg; k++) this.tri(cidx, first + k, first + k + 1);
      }
    }
  }
  /** A beam of light in the air from `a` to `b`, strongest where it starts and gone by the end, and thinning out to nothing at its
   *  edges from wherever it's looked at (the shader does that: it's told which way the beam goes, and how fast it spreads). */
  beam(a: V3, b: V3, ru0: number, rv0: number, ru1: number, rv1: number, col: RGBA) {
    const d = sub(b, a);
    const l = Math.sqrt(dot(d, d));
    const dn = sc(d, 1 / l);
    const k0: V3 = Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(sub(k0, sc(dn, dot(k0, dn))));
    const w = cross(dn, u);
    // (two numbers are enough for which way it goes, if the third's never less than nothing)
    const up = dn[1] < 0 ? -1 : 1;
    const spread = (up * (ru1 + rv1 - ru0 - rv0)) / 2 / l;
    const seg = 16;
    const o = this.nv;
    for (let k = 0; k <= seg; k++) {
      const an = (k / seg) * Math.PI * 2;
      const cs = Math.cos(an);
      const sn = Math.sin(an);
      for (const [p, ru, rv, al] of [[a, ru0, rv0, col[3]], [b, ru1, rv1, 0]] as [V3, number, number, number][]) {
        this.vert(add(p, add(sc(u, cs * ru), sc(w, sn * rv))), norm(add(sc(u, cs * rv), sc(w, sn * ru))), dn[0] * up, dn[2] * up, [col[0], col[1], col[2], al], HAZE, spread);
      }
      if (k < seg) {
        const i = o + k * 2;
        this.tri(i, i + 1, i + 3);
        this.tri(i, i + 3, i + 2);
      }
    }
  }
  ball(c: V3, r: number, col: RGBA, seg = 8, rings = 5, flag = 0, sy = 1) {
    const base = this.nv;
    for (let j = 0; j <= rings; j++) {
      const ph = (j / rings) * Math.PI;
      const y = Math.cos(ph);
      const rr = Math.sin(ph);
      for (let k = 0; k <= seg; k++) {
        const an = (k / seg) * Math.PI * 2;
        const n: V3 = [Math.cos(an) * rr, y, Math.sin(an) * rr];
        this.vert([c[0] + n[0] * r, c[1] + n[1] * r * sy, c[2] + n[2] * r], n, -1, -1, col, flag);
      }
    }
    const w = seg + 1;
    for (let j = 0; j < rings; j++)
      for (let k = 0; k < seg; k++) {
        const o = base + j * w + k;
        this.tri(o, o + w, o + w + 1);
        this.tri(o, o + w + 1, o + 1);
      }
  }
}

// ---------------------------------------------------------------- matrices (column major)

export type M4 = Float32Array;
export function perspective(fovy: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}
export function ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
  const m = new Float32Array(16);
  m[0] = 2 / (r - l);
  m[5] = 2 / (t - b);
  m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l);
  m[13] = -(t + b) / (t - b);
  m[14] = -(f + n) / (f - n);
  m[15] = 1;
  return m;
}
export function lookAt(e: V3, c: V3, up: V3): M4 {
  const f = norm(sub(c, e));
  const s = norm(cross(f, up));
  const u = cross(s, f);
  const m = new Float32Array(16);
  m[0] = s[0];
  m[4] = s[1];
  m[8] = s[2];
  m[1] = u[0];
  m[5] = u[1];
  m[9] = u[2];
  m[2] = -f[0];
  m[6] = -f[1];
  m[10] = -f[2];
  m[12] = -dot(s, e);
  m[13] = -dot(u, e);
  m[14] = dot(f, e);
  m[15] = 1;
  return m;
}
export function mmul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

// ---------------------------------------------------------------- shaders

/** Who does the comparing when something asks whether it's in shadow. 0: the chip, which is what it's for. 1: we do: we read the
 *  depths out and compare them ourselves, for the ones where asking the chip gets the same answer every time (then the whole floor's in
 *  the dark: every pretend iPhone is like that). -1: nobody, and shadows are flat ones on the floor. Not known till it's been tried. */
let shWay = -2;

/** Try it: a tiny shadow map with something in front of its left half, and is it dark on the left and light on the right? */
function tryShadows(g: WebGL2RenderingContext): number {
  const forced = (globalThis as unknown as { __sh?: number }).__sh;
  if (forced !== undefined) return forced;
  const W = 16;
  const bin: (() => void)[] = [];
  const prog = (fs: string) => {
    const p = g.createProgram()!;
    bin.push(() => g.deleteProgram(p));
    const vs = 'layout(location=0) in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,-.4,1.);}';
    for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as [number, string][]) {
      const o = g.createShader(t)!;
      g.shaderSource(o, '#version 300 es\nprecision highp float;precision highp sampler2D;precision highp sampler2DShadow;\n' + s);
      g.compileShader(o);
      g.attachShader(p, o);
      g.deleteShader(o);
    }
    g.linkProgram(p);
    return p;
  };
  const tex = () => {
    const t = g.createTexture()!;
    bin.push(() => g.deleteTexture(t));
    g.bindTexture(g.TEXTURE_2D, t);
    return t;
  };
  const buf = () => {
    const f = g.createFramebuffer()!;
    bin.push(() => g.deleteFramebuffer(f));
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    return f;
  };
  const vb = g.createBuffer()!;
  bin.push(() => g.deleteBuffer(vb));
  let way = -1;
  try {
    g.activeTexture(g.TEXTURE0);
    const map = tex();
    smTex(g, W, 0);
    const mapTo = buf();
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, map, 0);
    g.drawBuffers([g.NONE]);
    g.readBuffer(g.NONE);
    g.bindBuffer(g.ARRAY_BUFFER, vb);
    // (the left half, then the lot)
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 0, -1, -1, 1, 0, 1, -1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    for (let i = 1; i < 6; i++) g.disableVertexAttribArray(i);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.disable(g.BLEND);
    g.disable(g.CULL_FACE);
    g.disable(g.STENCIL_TEST);
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);
    g.depthFunc(g.LEQUAL);
    g.viewport(0, 0, W, W);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.useProgram(prog('out vec4 c;void main(){c=vec4(1.);}'));
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.disable(g.DEPTH_TEST);
    const got = tex();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 4, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    const gotTo = buf();
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, got, 0);
    g.viewport(0, 0, 4, 1);
    const px = new Uint8Array(16);
    for (const w of [0, 1]) {
      g.bindTexture(g.TEXTURE_2D, map);
      smHow(g, w);
      const p = prog(w ? 'uniform sampler2D s;in vec2 v;out vec4 c;void main(){c=vec4(step(.5,texture(s,v).r));}' : 'uniform sampler2DShadow s;in vec2 v;out vec4 c;void main(){c=vec4(texture(s,vec3(v,.5)));}');
      g.bindFramebuffer(g.FRAMEBUFFER, gotTo);
      g.useProgram(p);
      g.uniform1i(g.getUniformLocation(p, 's'), 0);
      g.drawArrays(g.TRIANGLE_STRIP, 4, 4);
      g.readPixels(0, 0, 4, 1, g.RGBA, g.UNSIGNED_BYTE, px);
      if (px[0] < 60 && px[12] > 195) {
        way = w;
        break;
      }
    }
    g.bindFramebuffer(g.FRAMEBUFFER, mapTo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, null, 0);
  } catch {
    // (then it isn't one that can)
  }
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  g.bindTexture(g.TEXTURE_2D, null);
  g.bindBuffer(g.ARRAY_BUFFER, null);
  g.useProgram(null);
  for (const f of bin) f();
  while (g.getError()) if (g.isContextLost()) break;
  if (way) console.warn('3D: shadows the', way < 0 ? 'flat' : 'long', 'way');
  return way;
}

/** What a frame's drawn to before it's on the glass, best first: brighter-than-white and smoothed, plain and smoothed, plain. */
const PAINTS3: [boolean, boolean][] = [
  [true, true],
  [false, true],
  [false, false],
];
let paints = -2;
/** Which of its pictures get looked at, to see there's something in them. */
const LOOKS = [4, 14, 45, 150, 600];
/** Does what's drawn there come back the colour it went in? The first of those that does, or 3: none of them, straight onto the glass.
 *  (There are phones that say they can, and then it's all white.) */
function tryPaint(g: WebGL2RenderingContext): number {
  const float = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'));
  const W = 8;
  const bin: (() => void)[] = [];
  const mk = <T>(o: T, kill: (o: T) => void) => (bin.push(() => kill(o)), o);
  const quad = mk(g.createBuffer()!, (o) => g.deleteBuffer(o));
  const p = mk(g.createProgram()!, (o) => g.deleteProgram(o));
  for (const [t, s] of [
    [g.VERTEX_SHADER, 'layout(location=0) in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}'],
    [g.FRAGMENT_SHADER, 'uniform sampler2D s;uniform vec4 k;in vec2 v;out vec4 c;void main(){c=k.a>0.?vec4(k.rgb,1.):vec4(texture(s,v*.5+.2).rgb*.5,1.);}'],
  ] as [number, string][]) {
    const o = g.createShader(t)!;
    g.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s);
    g.compileShader(o);
    g.attachShader(p, o);
    g.deleteShader(o);
  }
  g.linkProgram(p);
  const tex = (i: number, t: number) => {
    const x = mk(g.createTexture()!, (o) => g.deleteTexture(o));
    g.bindTexture(g.TEXTURE_2D, x);
    g.texImage2D(g.TEXTURE_2D, 0, i, W, W, 0, g.RGBA, t, null);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    const f = mk(g.createFramebuffer()!, (o) => g.deleteFramebuffer(o));
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, x, 0);
    return { x, f };
  };
  let best = 3;
  try {
    g.activeTexture(g.TEXTURE0);
    g.bindBuffer(g.ARRAY_BUFFER, quad);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    for (let i = 1; i < 6; i++) g.disableVertexAttribArray(i);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    for (const c of [g.DEPTH_TEST, g.CULL_FACE, g.STENCIL_TEST]) g.disable(c);
    g.viewport(0, 0, W, W);
    g.useProgram(p);
    const k = g.getUniformLocation(p, 'k');
    g.uniform1i(g.getUniformLocation(p, 's'), 0);
    const px = new Uint8Array(4);
    for (let i = 0; i < 3 && best > 2; i++) {
      const [hdr, smooth] = PAINTS3[i];
      if (hdr && !float) continue;
      const f = hdr ? g.RGBA16F : g.RGBA8;
      const most = smooth ? (g.getInternalformatParameter(g.RENDERBUFFER, f, g.SAMPLES) as Int32Array | null) : null;
      const rb = mk(g.createRenderbuffer()!, (o) => g.deleteRenderbuffer(o));
      g.bindRenderbuffer(g.RENDERBUFFER, rb);
      g.renderbufferStorageMultisample(g.RENDERBUFFER, Math.min(4, most && most.length ? most[0] : 0), f, W, W);
      const from = mk(g.createFramebuffer()!, (o) => g.deleteFramebuffer(o));
      g.bindFramebuffer(g.FRAMEBUFFER, from);
      g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, rb);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) continue;
      // a colour, a bit more on top of it, resolved, and halved on the way out: 0.5, 0.75 and 1.75 (or white, if that's as far as it goes)
      g.disable(g.BLEND);
      g.uniform4f(k, 0.25, 0.5, 1.5, 1);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      g.uniform4f(k, 0.25, 0.25, 0.25, 1);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      g.disable(g.BLEND);
      const mid = tex(f, hdr ? g.HALF_FLOAT : g.UNSIGNED_BYTE);
      g.bindFramebuffer(g.READ_FRAMEBUFFER, from);
      g.bindFramebuffer(g.DRAW_FRAMEBUFFER, mid.f);
      g.blitFramebuffer(0, 0, W, W, 0, 0, W, W, g.COLOR_BUFFER_BIT, g.NEAREST);
      const out = tex(g.RGBA8, g.UNSIGNED_BYTE);
      g.bindTexture(g.TEXTURE_2D, mid.x);
      g.uniform4f(k, 0, 0, 0, 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      g.bindFramebuffer(g.FRAMEBUFFER, out.f);
      g.readPixels(4, 4, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
      const want = [64, 96, hdr ? 223 : 128];
      if (want.every((v, j) => Math.abs(px[j] - v) < 9)) best = i;
      else console.warn('3D: paint', i, 'came back', px.join(' '));
    }
  } catch {
    // (then it isn't one that can)
  }
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  g.bindRenderbuffer(g.RENDERBUFFER, null);
  g.bindTexture(g.TEXTURE_2D, null);
  g.bindBuffer(g.ARRAY_BUFFER, null);
  g.useProgram(null);
  for (const f of bin) f();
  while (g.getError()) if (g.isContextLost()) break;
  // (one that's lost its context says nothing's right: that isn't the phone's fault)
  return g.isContextLost() ? 0 : best;
}

/** The depths a shadow map's made of, for whatever texture's bound. */
function smTex(g: WebGL2RenderingContext, size: number, way: number) {
  g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, size, size, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  smHow(g, way);
}
function smHow(g: WebGL2RenderingContext, way: number) {
  const f = way ? g.NEAREST : g.LINEAR;
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, f);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, f);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, way ? g.NONE : g.COMPARE_REF_TO_TEXTURE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
}

/** GLSL written once: ES 3.00 under WebGL2, ES 1.00 under WebGL1. */
const head2 = (frag: boolean) =>
  `#version 300 es\n#define GL2 1\n${shWay > 0 ? '#define SMREAD 1\n' : ''}#define attribute in\n#define varying ${frag ? 'in' : 'out'}\n#define texture2D texture\n` +
  (frag ? 'precision highp float;\nprecision highp sampler2DShadow;\nout vec4 oC;\n#define gl_FragColor oC\n' : 'precision highp float;\n');
const head1 = (frag: boolean) => (frag ? '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' : '');

const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec2 aU; attribute vec4 aC; attribute float aF; attribute float aO;
uniform mat4 uVP; uniform mat4 uSh; uniform float uShadow; uniform float uT; uniform float uHype; uniform float uWv; uniform vec3 uEye;
varying vec3 vN; varying vec2 vU; varying vec4 vC; varying float vF; varying float vD; varying vec3 vW; varying float vO;
void main(){
  vec3 p = aP;
  if (aF >= 10.0) p.y += abs(sin(uT * 9.0 + aF * 7.3)) * uHype * 0.9;
  vec4 w = vec4(p, 1.0);
  if (uShadow > 0.5) {
    w = uSh * w;
    // water never holds a picture still: the deeper down it, the more it wanders
    float d = -w.y;
    w.x += (sin(d * 1.7 - uT * 1.9 + w.z * 0.6) + 0.6 * sin(d * 3.9 + uT * 2.7 + w.x * 0.5)) * uWv * smoothstep(0.0, 5.0, d);
  }
  gl_Position = uVP * w;
  vN = aN; vU = aU; vF = aF; vD = gl_Position.w; vW = w.xyz; vO = aO;
  if (aF > 1.1 && aF < 1.5) {
    // light in the air: how much of it there is to look through here, one down the middle of the beam and none along its outline
    // (aU's which way it goes, aO how fast it spreads)
    vec3 x = vec3(aU.x, sqrt(max(0.0, 1.0 - dot(aU, aU))), aU.y);
    vec3 n = aN;
    if (uShadow > 0.5) { x = (uSh * vec4(x, 0.0)).xyz; n = (uSh * vec4(n, 0.0)).xyz; }
    vec3 v = normalize(uEye - w.xyz);
    float l = dot(v, x);
    float e = dot(v, n) - l * aO;
    float m = length(v - x * l);
    vO = e / max(e > 0.0 ? m - l * aO : m + l * aO, 0.02);
  }
  // colours are authored in sRGB; light them in linear
  vC = vec4(pow(aC.rgb, vec3(2.2)), aC.a);
}`;

const TONE = `
vec3 tone(vec3 c){
  // rolls highlights off above ~0.76 and leaves everything under it alone, so kit colours stay true
  float x = min(c.r, min(c.g, c.b));
  float o = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= o;
  float p = max(c.r, max(c.g, c.b));
  if (p < 0.76) return c;
  float d = 0.24;
  float np = 1.0 - d * d / (p + d - 0.76);
  c *= np / p;
  float g = 1.0 - 1.0 / (0.15 * (p - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 grade(vec3 c, vec3 lift, vec3 gain, float con, float sat){
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = c * gain + lift * (1.0 - c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat);
  c = clamp(c, 0.0, 1.0);
  return mix(c, c * c * (3.0 - 2.0 * c), con);
}`;

const FS = `
uniform sampler2D uTex; uniform float uUseTex; uniform sampler2D uNz; uniform sampler2D uLM; uniform vec2 uLMr;
uniform vec3 uL; uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uGnd;
uniform vec3 uR1; uniform vec3 uR1c; uniform vec3 uR2; uniform vec3 uR2c;
uniform vec3 uLamp[6]; uniform vec3 uLampC;
uniform vec3 uFog; uniform vec3 uTop; uniform vec3 uFogR; uniform float uShF; uniform float uShA; uniform vec3 uEye; uniform float uRim; uniform float uFace;
uniform float uRef; uniform float uK; uniform float uFloor; uniform vec4 uFl; uniform float uGlow; uniform float uT; uniform float uQ;
uniform float uDirect; uniform float uExp; uniform vec3 uLift; uniform vec3 uGain; uniform vec2 uCS;
uniform vec4 uSpot[4]; uniform float uDark; uniform float uDisco; uniform vec4 uLow;
uniform vec3 uNt; // what the night does to whatever's painted on back there
uniform vec4 uSk; // which way the sun is and how strong, or (less than nothing) the moon and how many stars
uniform vec4 uWx; uniform sampler2D uTrk; // snow lying about, snow on this floor, wet through, cloud over; where the snow's been run through
#ifdef GL2
#ifdef SMREAD
uniform highp sampler2D uSM;
#else
uniform sampler2DShadow uSM;
#endif
uniform mat4 uSMm; uniform float uSMt;
#endif
varying vec3 vN; varying vec4 vC; varying float vF; varying float vD; varying vec3 vW; varying float vO;
#ifndef CREW
varying vec2 vU;
#endif
${TONE}
vec4 tx(vec2 uv){
  vec4 t = texture2D(uTex, uv);
#ifndef GL2
  t.rgb = pow(t.rgb, vec3(2.2));
#endif
  return t;
}
#ifdef GL2
float shade(vec3 w, vec3 n){
  if (uSMt <= 0.0) return 1.0;
  vec4 q = uSMm * vec4(w + n * 0.14 + uL * 0.05, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  s.z -= 0.0012;
  float t = uSMt;
#ifdef SMREAD
  // how much of a square round here has nothing in front of it, three dots across (two if it's to be quick)
  float hw = uQ < 1.5 ? 1.0 : 1.5;
  int wd = uQ < 1.5 ? 3 : 4;
  vec2 at = s.xy / t - hw;
  vec2 b = floor(at);
  vec2 f = at - b;
  int most = int(1.0 / t + 0.5) - 1;
  float a = 0.0;
  for (int j = 0; j < wd; j++) for (int i = 0; i < wd; i++) {
    vec2 k = vec2(i == 0 ? 1.0 - f.x : i == wd - 1 ? f.x : 1.0, j == 0 ? 1.0 - f.y : j == wd - 1 ? f.y : 1.0);
    a += k.x * k.y * step(s.z, texelFetch(uSM, clamp(ivec2(b) + ivec2(i, j), 0, most), 0).r);
  }
  return a / (4.0 * hw * hw);
#else
  if (uQ < 1.5) {
    return (texture(uSM, s + vec3(-0.6, -0.9, 0.0) * t) + texture(uSM, s + vec3(0.9, -0.6, 0.0) * t)
          + texture(uSM, s + vec3(-0.9, 0.6, 0.0) * t) + texture(uSM, s + vec3(0.6, 0.9, 0.0) * t)) * 0.25;
  }
  float a = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) a += texture(uSM, s + vec3(float(i) + float(j) * 0.4, float(j) - float(i) * 0.4, 0.0) * t * 1.7);
  return a / 9.0;
#endif
}
#endif
vec3 hue3(float h){ return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
/** Spots off the mirror ball over centre floor, going slowly round the place. */
vec3 disco(vec3 w, vec3 n){
  vec3 q = normalize(w - vec3(0.0, 44.0, 0.0));
  float th = acos(clamp(-q.y, -1.0, 1.0)) / 0.115;
  float row = floor(th);
  float m = max(3.0, floor(54.6 * sin((row + 0.5) * 0.115)));
  float x = ((atan(q.z, q.x) + uT * (0.10 + 0.05 * mod(row, 2.0))) / 6.28319 + row * 0.37) * m;
  float id = mod(floor(x), m);
  float s = smoothstep(0.34, 0.15, length(vec2(fract(x), fract(th)) - 0.5));
  float h = fract(sin(id * 12.9898 + row * 78.233) * 43758.5453);
  return (0.22 + 0.78 * hue3(h * 9.0 + uT * 0.06)) * s * step(0.38, h) * (0.3 + 0.7 * max(dot(n, -q), 0.0));
}
//CREW
void main(){
  if (uShF > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, uShA); return; }
  // (along the edge of something thin and right up against the lens these can come out at a million)
  vec4 c = clamp(vC, 0.0, 30.0);
  float fl = vF;
  float oc = clamp(vO, 0.0, 1.0);
  vec3 nn = normalize(vN);
#ifdef CREW
  vec4 heat = vec4(0.0);
  crew(c, fl, oc, nn, heat);
#else
  if (uUseTex > 0.5 && vU.x > 1.5) { vec4 t = tx(vU - vec2(2.0, 0.0)); c.rgb = mix(c.rgb, t.rgb, t.a); }
  else if (uUseTex > 0.5 && vU.x > -0.5) { vec4 t = tx(vU); if (t.a < 0.08) discard; c *= t; }
#endif
  vec3 col = c.rgb;
  float al = c.a;
  bool crowd = fl >= 10.0;
  bool skyF = fl > 1.5 && fl < 2.5;
  if (fl > 7.5 && fl < 8.5) col *= uGlow;
  else if (fl > 8.5 && fl < 9.5) col *= uNt;
  else if (fl > 1.1 && fl < 1.5) { float e = min(abs(vO), 1.0); al *= e * e * e * 1.5; }
  else if (skyF) {
    vec3 d = normalize(vW - uEye);
    float h = clamp(d.y * 2.6 + 0.12, 0.0, 1.0);
    col = mix(uFog, uTop, pow(h, 0.7));
    vec2 p = d.xz / (max(d.y, 0.0) + 0.22);
    float cl = texture2D(uNz, p * 0.07 + uT * 0.0012).b * 0.65 + texture2D(uNz, p * 0.19 - uT * 0.002).b * 0.35;
    cl = smoothstep(0.42 - uWx.w * 0.3, 0.78 - uWx.w * 0.12, cl) * smoothstep(0.0, 0.18, d.y);
    col = mix(col, mix(uFog * 1.25, uTop * 1.6, h) + uSun * 0.02, cl * 0.55);
    if (uWx.w > 0.0) {
      // a lid on the place: the bellies of the clouds, darker where they hang lowest
      float b = texture2D(uNz, p * 0.05 + vec2(uT * 0.0036, uT * 0.0014)).b * 0.62 + texture2D(uNz, p * 0.17 - uT * 0.0026).b * 0.38;
      col *= 1.0 + uWx.w * smoothstep(0.02, 0.3, d.y) * (0.45 - 1.15 * smoothstep(0.3, 0.72, b));
    }
#ifndef CREW
    if (uSk.w > 0.0) {
      // it's coming up (or going down): it runs along the rooftops either side of itself, and burns the edges of the clouds
      float s = dot(d, uSk.xyz);
      float k = max(s, 0.0);
      float low = 1.0 - smoothstep(-0.02, 0.5, d.y);
      float w = uSk.w * (1.0 - uWx.w * 0.6);
      col += uSun * w * (pow(k, 4.0) * 0.06 * low + pow(k, 26.0) * 0.1 * (0.55 + cl) + pow(k, 420.0) * 0.5);
      col += uSun * uSk.w * (1.0 - uWx.w) * 5.0 * smoothstep(0.99885, 0.9992, s);
    } else if (uSk.w < 0.0) {
      float open = (1.0 - cl * 0.85) * max(0.0, 1.0 - uWx.w * 1.6);
      // one to a square of sky, and most of the squares have nobody in
      vec2 q = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 45.996;
      vec2 id = vec2(mod(floor(q.x), 289.0), floor(q.y));
      vec3 h3 = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
      float mag = h3.z * h3.z * h3.z;
      float r = length(fract(q) - 0.2 - 0.6 * h3.xy) / (0.07 + 0.07 * mag);
      float st = max(0.0, 1.0 - r * r) * step(fract(h3.x * 7.31 + h3.y * 3.7), -uSk.w * 0.62) * (0.14 + 1.5 * mag);
      st *= 0.72 + 0.28 * sin(uT * (1.2 + 3.0 * h3.y) + h3.x * 40.0);
      // and a moon, with most of its face lit
      vec3 mr = normalize(vec3(-uSk.z, 0.0, uSk.x));
      vec2 m = vec2(dot(d, mr), dot(d, cross(mr, uSk.xyz))) / 0.047;
      float at = step(0.0, dot(d, uSk.xyz));
      float disc = smoothstep(1.0, 0.93, length(m)) * at;
      col += vec3(0.86, 0.92, 1.0) * st * open * smoothstep(0.02, 0.22, d.y) * (1.0 - disc);
      float seas = smoothstep(0.36, 0.62, texture2D(uNz, m * 0.052 + 0.31).b * 0.7 + texture2D(uNz, m * 0.13 + 0.7).b * 0.3);
      float lit = smoothstep(1.62, 0.78, length(m - vec2(-0.5, -0.34)));
      col = mix(col, vec3(1.32, 1.24, 1.06) * mix(0.62, 1.0, seas) * (0.05 + lit), disc * open);
      col += (uTop * 2.0 + vec3(0.1, 0.12, 0.2)) * (exp(-dot(m, m) * 0.12) * 0.55 + exp(-dot(m, m) * 0.012) * 0.16) * at * open;
    }
#endif
  } else if (fl < 0.5 || fl > 2.5) {
    vec3 n = nn;
    vec3 v = normalize(uEye - vW);
    float ao = 0.08 + 0.92 * oc;
    float shin = 10.0; float ks = 0.02; float env = 0.0; float wrap = 0.0;
    vec3 alb = col;
    float wet = 0.0;
    float snow = 0.0; float pack = 0.0;
    bool cloth = fl > 5.5 && fl < 6.5;
    if (uFloor > 0.5) {
      vec4 nz = texture2D(uNz, vW.xz * 0.13);
      float fade = clamp(1.0 - vD / 150.0, 0.0, 1.0);
      vec4 nf = texture2D(uNz, vW.xz * 0.61);
      if (uFl.x > 0.0) wet = smoothstep(0.96 - uFl.x, 1.2 - uFl.x, texture2D(uNz, vW.xz * 0.011 + 0.37).b * 0.7 + nz.b * 0.3);
      vec2 rut = vec2(0.0);
      if (uWx.y > 0.0) {
        // settled deep along the boards, thin where the wind gets at it, gone where they've been running
        vec2 tu = vW.xz / vec2(208.0, 96.0) + 0.5;
        vec2 px = vec2(1.0 / 1024.0, 1.0 / 512.0);
        float tr = texture2D(uTrk, tu).r;
        if (uQ > 0.5) rut = vec2(texture2D(uTrk, tu + vec2(px.x, 0.0)).r, texture2D(uTrk, tu + vec2(0.0, px.y)).r) - vec2(texture2D(uTrk, tu - vec2(px.x, 0.0)).r, texture2D(uTrk, tu - vec2(0.0, px.y)).r);
        float e = clamp(max(abs(vW.x) / 100.0, abs(vW.z) / 42.5), 0.0, 1.0);
        e *= e; e *= e; e *= e;
        float q = texture2D(uNz, vW.xz * 0.0173 + 0.21).b * 0.5 + texture2D(uNz, vec2(vW.z + vW.x * 0.3, vW.z * 0.3 - vW.x) * 0.041).b * 0.3 + nf.a * 0.2;
        float lie = mix(0.5, 1.0, smoothstep(0.34, 0.6, q + uWx.y * 0.5 - 0.3 + e * 0.35)) * smoothstep(0.0, 0.25, uWx.y);
        // the first boot packs it down, the ones after go through to the floor
        pack = smoothstep(0.05, 0.45, tr);
        snow = lie * smoothstep(1.0, 0.42, tr);
        rut *= lie;
      }
      n = normalize(n + vec3(nz.r - 0.5, 0.0, nz.g - 0.5) * uFl.w * (1.0 - wet * 0.93) + vec3(nf.r - 0.5, 0.0, nf.g - 0.5) * uFl.w * fade * (1.0 - wet));
      if (uLow.w > 0.0) {
        // the harbour never lies still
        vec2 w1 = texture2D(uNz, vW.xz * vec2(0.008, 0.031) + vec2(uT * 0.003, uT * 0.012)).rg;
        vec2 w2 = texture2D(uNz, vW.xz * vec2(0.021, 0.073) - vec2(uT * 0.005, uT * 0.019)).rg;
        n = normalize(n + vec3((w1.x + w2.x - 1.0) * 0.16, 0.0, (w1.y + w2.y - 1.0) * 0.34));
      }
      alb *= 0.86 + 0.28 * nz.a;
      alb *= 1.0 + (nf.a - 0.5) * 0.5 * fade * (1.0 - wet);
      alb *= 1.0 - 0.3 * wet;
      if (uWx.y > 0.0) {
        // what's been trodden is dark and wet; what hasn't is white, with a lip pushed up either side of every track
        alb *= 0.8;
        alb = mix(alb, mix(vec3(0.63, 0.675, 0.76), vec3(0.4, 0.45, 0.56), pack) * (0.92 + 0.16 * nf.a), snow);
        n = normalize(mix(n, vec3(nz.r - 0.5 + (nf.r - 0.5) * 0.7, 1.0, nz.g - 0.5 + (nf.g - 0.5) * 0.7), snow) + vec3(rut.x, 0.0, rut.y) * 1.5);
        wet *= 1.0 - snow;
      }
      if (uFl.x > 0.4 && wet > 0.02 && uQ > 0.5) {
        // rain keeps the puddles shivering
        vec4 rp = texture2D(uNz, vW.xz * 0.21 + vec2(uT * 0.05, -uT * 0.037));
        vec4 rq = texture2D(uNz, vW.zx * 0.27 - vec2(uT * 0.043, uT * 0.06));
        n = normalize(n + vec3(rp.r + rq.g - 1.0, 0.0, rp.g + rq.r - 1.0) * 0.16 * wet);
      }
      shin = mix(uFl.y, 260.0, wet); ks = mix(uFl.z, 0.05, wet); env = (0.25 * uFl.z / 0.04) * (1.0 - snow) + wet * 0.9;
    }
    else if (fl > 2.5 && fl < 3.5) { shin = 60.0; ks = 0.55; env = 0.7; alb *= 0.55; }
    else if (fl > 3.5 && fl < 4.5) { shin = 130.0; ks = 0.05; env = 1.0; }
    else if (fl > 4.5 && fl < 5.5) { shin = 22.0; ks = 0.035; wrap = 0.3; ao = 0.42 + 0.58 * ao; }
    else if (cloth) {
      shin = 9.0; ks = 0.025; wrap = 0.12;
    }
    bool plate = fl > 6.5 && fl < 7.5;
    if (plate) { alb *= 0.16; shin = 90.0; ks = 0.4; }
    if (uFloor < 0.5 && !plate) {
#ifdef CREW
      // rained on: darker, and it catches the light
      if (uWx.z > 0.0) { alb *= 1.0 - 0.16 * uWx.z; ks += 0.035 * uWx.z; shin = max(shin, 38.0 * uWx.z); env = max(env, 0.35 * uWx.z); }
      float sn = smoothstep(0.62, 0.99, n.y) * 0.5 * uWx.x;
#else
      if (uWx.z > 0.0 && !crowd) { ks += 0.03 * uWx.z; shin = max(shin, 44.0 * uWx.z); env = max(env, (0.25 + 0.5 * max(n.y, 0.0)) * uWx.z); }
      float sn = 0.0;
      if (uWx.x > 0.0) sn = smoothstep(0.28, 0.6, n.y + (texture2D(uNz, vW.xz * 0.063 + vW.y * 0.01).b - 0.5) * 0.7) * uWx.x * (crowd ? 0.55 : 1.0);
#endif
      if (sn > 0.0) { alb = mix(alb, vec3(0.63, 0.675, 0.76), sn); ks = mix(ks, 0.03, sn); shin = mix(shin, 12.0, sn); env *= 1.0 - sn; }
    }
    float nl = dot(n, uL);
    float sh = 1.0;
#ifdef GL2
    if (!crowd && nl > -0.3) sh = shade(vW, n);
#endif
    vec3 lm = texture2D(uLM, vW.xz * uLMr + 0.5).rgb * 2.0;
    // the city: lamps light the street and the feet of the buildings, not the tops of the towers
    if (uLow.w > 0.0) lm = mix(uLow.rgb, lm * lm, exp(-abs(vW.y) * uLow.w));
    vec3 key = uSun * lm;
    float d = max((nl + wrap) / (1.0 + wrap), 0.0);
    vec3 hemi = mix(uGnd, uSky, n.y * 0.5 + 0.5) * (0.35 + 0.65 * dot(lm, vec3(0.333)));
    vec3 lit = hemi * ao + key * d * sh * (0.6 + 0.4 * ao);
    if (fl > 4.5 && fl < 5.5) lit += key * vec3(0.07, 0.022, 0.012) * max(0.0, 1.0 - abs(nl) * 2.0) * sh;
    // (never a hair over 1: a power of less than nothing is a broken dot, and some phones draw those white hot)
    float nv = clamp(dot(n, v), 0.0, 1.0);
    float f5 = pow(1.0 - nv, 5.0);
    // a soft fill from the camera side when he's close, so faces read behind the cage
    lit += uRim * (uSky * 0.7 + key * 0.16) * nv * smoothstep(30.0, 9.0, vD) * (0.35 + 0.65 * ao) * (1.0 - 0.85 * sh * max(nl, 0.0));
#ifdef CREW
    if (uFace > 0.0) {
      // somebody's holding a big soft light up for the picture, over the lens's shoulder: no cap's going to hide him from that
      vec3 pl = normalize(v + vec3(v.z, 0.0, -v.x) * 0.55 + vec3(0.0, 0.3, 0.0));
      float pf = max(dot(n, pl) * 0.75 + 0.25, 0.0);
      lit += uFace * (mix(vec3(dot(uSun, vec3(0.333))), uSun, 0.55) * 0.34 + uSky * 0.3) * pf * pf * (cloth ? 0.3 : 1.0) * (0.35 + 0.65 * ao) * smoothstep(34.0, 20.0, vD);
    }
#endif
    // two coloured back lights, seen on the edges of bodies
    float e1 = max(dot(n, uR1), 0.0); float e2 = max(dot(n, uR2), 0.0);
    float edge = pow(1.0 - nv, 2.2);
    // (a little less on pale cloth, which would otherwise take the lamp's colour whole)
    float pale = 1.0 - 0.45 * dot(alb, vec3(0.333));
    vec3 back = (uR1c * e1 + uR2c * e2) * (0.18 + 1.35 * edge) * pale;
    lit += back * (0.25 + 0.75 * uRim) * ao;
    col = alb * lit;
    // highlights
    vec3 F = (fl > 2.5 && fl < 3.5) || plate ? c.rgb * 0.9 : vec3(ks + (1.0 - ks) * f5 * (shin > 40.0 ? 0.6 : 0.12));
    float nh = max(dot(n, normalize(v + uL)), 0.0);
    col += key * sh * F * pow(nh, shin) * (shin + 6.0) * 0.045 * max(nl, 0.0);
    col += uRim * 0.05 * edge * (uSky + key * 0.3) * (cloth ? 1.0 : 0.5);
    if (plate) {
      // polished: next to no colour of its own, only what it's stood in. A dark floor, the glow along the horizon, a
      // sky, and two tall lights that keep either side of whoever's looking
      vec3 r = reflect(-v, n);
      float q = dot(normalize(r.xz + 1e-4), normalize(vec2(-v.z, v.x) + 1e-4));
      float b = dot(normalize(r.xz + 1e-4), normalize(v.xz + 1e-4));
      vec3 white = mix(vec3(dot(key, vec3(0.333))), key, 0.35) + uSky * 0.4;
      vec3 room = mix(uGnd * 0.22 + uFog * 0.08, uSky * 0.75 + uTop * 0.5, smoothstep(-0.1, 0.75, r.y));
      room += (uFog * 0.7 + white * 0.16) * exp(-r.y * r.y * 34.0);
      float tall = smoothstep(-0.35, -0.05, r.y) * smoothstep(0.95, 0.6, r.y);
      room += white * tall * (smoothstep(0.70, 0.80, q) * smoothstep(-0.3, 0.15, b) * 1.15 + smoothstep(0.9, 0.96, -q) * 0.55);
      room += white * smoothstep(0.86, 0.93, r.y) * 0.9;
      room += (uR1c * pow(max(dot(r, uR1), 0.0), 6.0) + uR2c * pow(max(dot(r, uR2), 0.0), 6.0)) * 0.5;
      col += mix(c.rgb, vec3(1.0), f5 * 0.6) * room * (0.25 + 0.75 * ao) * (0.55 + 0.45 * sh);
    }
    if (env > 0.0) {
      vec3 r = reflect(-v, n);
      vec3 ev = mix(uFog * 1.2 + uGnd * 0.4, uTop * 1.3 + uSky * 0.25, clamp(r.y * 1.6, 0.0, 1.0));
      float sp = 0.0;
      if (uFloor > 0.5) {
        // lamps in the floor: a broad sheen, and where it's wet a streak, narrow and long toward the eye
        vec3 rs = normalize(vec3(r.x, r.y * 0.6, r.z));
        vec2 rh = normalize(r.xz + 1e-4);
        // (half of them will do on a slow phone, twice as bright)
        float lk = uQ > 0.5 ? 1.0 : 2.0;
        for (int i = 0; i < 6; i++) {
          if (lk > 1.5 && i > 2) break;
          if (uLow.w > 0.0 && (i == 2 || i == 5)) continue; // (nothing but the moon on the harbour)
          vec3 ld = normalize(uLamp[i] - vW);
          float a = max(dot(rs, normalize(vec3(ld.x, ld.y * 0.6, ld.z))), 0.0);
          sp += pow(a, uFl.y) * 0.5 * (1.0 - 0.8 * wet);
          if (wet > 0.02) sp += wet * pow(a, 60.0) * pow(max(dot(rh, normalize(ld.xz + 1e-4)), 0.0), 420.0) * 4.0;
        }
        sp *= lk;
        ev += (uFog * 3.0 + uSky * 0.5) * wet * (uLow.w > 0.0 ? 0.12 : 1.0);
      } else for (int i = 0; i < 6; i++) {
        if (uQ < 0.5 && i > 2) break;
        sp += pow(max(dot(r, normalize(uLamp[i] - vW)), 0.0), 240.0) * 14.0;
      }
      vec3 lamp = F * env * ao * uLampC * sp;
      if (uFloor > 0.5) {
        // seen from down by the boards it would drown the floor it's lying on: bright, and no brighter
        float m = max(lamp.r, max(lamp.g, lamp.b));
        float q = max(m - 0.26, 0.0);
        lamp *= (min(m, 0.26) + q / (1.0 + q * 2.6)) / max(m, 1e-4);
      }
      col += F * env * ao * ev + lamp;
    }
    if (uDark > 0.0) {
      // the lights are out: what a spot falls on, and an edge of colour on everyone else
      float k = 1.0 - uDark;
      for (int i = 0; i < 4; i++) k += uSpot[i].w * smoothstep(uSpot[i].z, uSpot[i].z * 0.66, length(vW.xz - uSpot[i].xy));
      col = col * k + alb * back * ao * uRim * 0.5 * max(0.0, 1.0 - k);
    }
    if (uDisco > 0.0) col += alb * disco(vW, n) * uDisco * (0.4 + 0.6 * ao);
#ifdef CREW
    if (heat.a > 0.0) {
      // he's alight: it licks up the outline of him, and in the middle he's still in his own colours
      vec2 fq = vec2(dot(vW.xz, vec2(0.33, 0.29)), vW.y * 0.16 - uT * 0.75);
      float lick = texture2D(uNz, fq).b * 0.6 + texture2D(uNz, fq * 2.4 + vec2(0.37, -uT * 0.5)).b * 0.4;
      float burn = heat.a * smoothstep(0.5, 1.02, pow(1.0 - nv, 1.25) + (lick - 0.42) * 0.9);
      col = mix(col, heat.rgb * (0.55 + 0.9 * burn) + vec3(0.9, 0.5, 0.06) * burn * burn * burn, burn * 0.92);
    }
#endif
    if (uFloor > 0.5 && uK > 0.0) al = max(0.0, 1.0 - uK * (1.0 - snow) * (0.3 + 0.7 * wet) * clamp(0.35 + f5 * 2.0, 0.0, 1.0));
    if (uFloor > 0.5 && uK < 0.0) al = 1.0;
  }
  if (!skyF) {
    float fg = clamp((vD - uFogR.x) / (uFogR.y - uFogR.x), 0.0, 1.0);
    float hz = uFogR.z;
    // real fog comes in banks, and they drift
    // and lies thickest along the ground
    if (hz > 0.005) hz *= (0.45 + 1.1 * texture2D(uNz, vW.xz * 0.0037 + vec2(uT * 0.009, uT * 0.004)).b) * mix(1.25, 0.6, smoothstep(1.0, 46.0, vW.y));
    fg = max(fg, (1.0 - exp(-max(vD - 40.0, 0.0) * hz)) * ((fl > 0.5 && fl < 1.5) || (fl > 8.5 && fl < 9.5) ? (uFogR.z > 0.005 ? 0.8 : 0.0) : 1.0));
    col = mix(col, uFog, fg);
  }
  if (uRef > 0.5) {
    // mirrored under the floor: strongest at the feet, fading as it goes down
    float f = clamp(1.0 + vW.y / uRef, 0.0, 1.0);
    if (f < 0.02 || vW.y > 0.05) discard;
    al *= f;
  }
  if (uDirect > 0.5) col = grade(tone(col * uExp), uLift, uGain, uCS.x, uCS.y);
  else col = min(col, vec3(24.0));
  gl_FragColor = vec4(col, al);
}`;

const SVS = `attribute vec3 aP; uniform mat4 uVP; void main(){ gl_Position = uVP * vec4(aP, 1.0); }`;
const SFS = `void main(){ gl_FragColor = vec4(1.0); }`;

const PVS = `attribute vec2 aP; varying vec2 vU; void main(){ vU = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
/** A dot that isn't a number, or is past all reason, is left out of anything that gets spread about: one of those in here and it'd
 *  take the whole picture with it. */
const WHOLE = `vec3 whole(vec3 c){ return c.r + c.g + c.b < 900.0 ? c : vec3(0.0); }`;
/** Halve the image with a soft tent; the first step also keeps only what's brighter than the knee. */
const DOWN = `
uniform sampler2D uA; uniform vec2 uPx; uniform vec2 uKn; varying vec2 vU;
${WHOLE}
// (weighed by brightness first so one hot pixel doesn't flicker as it crosses the grid)
vec3 hot(vec3 c){ c = whole(c); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
void main(){
  vec3 a = texture2D(uA, vU + uPx * vec2(-1.0, -1.0)).rgb; vec3 b = texture2D(uA, vU + uPx * vec2(1.0, -1.0)).rgb;
  vec3 c = texture2D(uA, vU + uPx * vec2(-1.0, 1.0)).rgb; vec3 d = texture2D(uA, vU + uPx * vec2(1.0, 1.0)).rgb;
  vec3 o;
  if (uKn.x > 0.0) {
    o = (hot(a) + hot(b) + hot(c) + hot(d)) * 0.25;
    float m = max(o.r, max(o.g, o.b));
    float k = clamp(m - uKn.x + uKn.y, 0.0, 2.0 * uKn.y);
    k = max(k * k / (4.0 * uKn.y), m - uKn.x) / max(m, 0.0001);
    o *= k;
  } else o = (a + b + c + d) * 0.25;
  gl_FragColor = vec4(o, 1.0);
}`;
const UP = `
uniform sampler2D uA; uniform vec2 uPx; uniform float uW; varying vec2 vU;
void main(){
  vec3 o = texture2D(uA, vU).rgb * 4.0;
  o += (texture2D(uA, vU + uPx * vec2(1.0, 0.0)).rgb + texture2D(uA, vU - uPx * vec2(1.0, 0.0)).rgb + texture2D(uA, vU + uPx * vec2(0.0, 1.0)).rgb + texture2D(uA, vU - uPx * vec2(0.0, 1.0)).rgb) * 2.0;
  o += texture2D(uA, vU + uPx).rgb + texture2D(uA, vU - uPx).rgb + texture2D(uA, vU + uPx * vec2(1.0, -1.0)).rgb + texture2D(uA, vU + uPx * vec2(-1.0, 1.0)).rgb;
  gl_FragColor = vec4(o * uW / 16.0, 1.0);
}`;
/** Depth of field, step one: halve the picture keeping each sample only as far as it's out of focus (alpha is how much was kept),
 *  so a sharp man in front doesn't smear a halo of his own colour over the blur behind him. */
const OUTF = `
uniform sampler2D uA; uniform sampler2D uDp; uniform vec2 uPx; uniform vec3 uDof; uniform vec2 uNF; varying vec2 vU;
${WHOLE}
vec4 s(vec2 p){
  float z = texture2D(uDp, p).r * 2.0 - 1.0;
  float w = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
  float k = clamp(abs(1.0 / uDof.x - 1.0 / w) * uDof.y - uDof.z, 0.0, 1.0);
  return vec4(min(whole(texture2D(uA, p).rgb), vec3(12.0)), 1.0) * k;
}
void main(){ gl_FragColor = (s(vU + uPx * vec2(-1.0, -1.0)) + s(vU + uPx * vec2(1.0, -1.0)) + s(vU + uPx * vec2(-1.0, 1.0)) + s(vU + uPx * vec2(1.0, 1.0))) * 0.25; }`;
/** ...and the soft tent that spreads it, alpha and all. */
const SOFT = `
uniform sampler2D uA; uniform vec2 uPx; varying vec2 vU;
void main(){
  vec4 o = texture2D(uA, vU) * 4.0;
  o += (texture2D(uA, vU + uPx * vec2(1.0, 0.0)) + texture2D(uA, vU - uPx * vec2(1.0, 0.0)) + texture2D(uA, vU + uPx * vec2(0.0, 1.0)) + texture2D(uA, vU - uPx * vec2(0.0, 1.0))) * 2.0;
  o += texture2D(uA, vU + uPx) + texture2D(uA, vU - uPx) + texture2D(uA, vU + uPx * vec2(1.0, -1.0)) + texture2D(uA, vU + uPx * vec2(-1.0, 1.0));
  gl_FragColor = o / 16.0;
}`;
const COMP = `
uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uC; uniform sampler2D uDp; uniform float uBl; uniform vec3 uDof; uniform vec2 uNF;
uniform float uExp; uniform vec3 uLift; uniform vec3 uGain; uniform vec2 uCS; uniform vec2 uVg; uniform float uT; uniform vec4 uFlash; varying vec2 vU;
${TONE}
void main(){
  vec3 c = texture2D(uA, vU).rgb;
  if (uDof.y > 0.0) {
    float z = texture2D(uDp, vU).r * 2.0 - 1.0;
    float w = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
    float coc = clamp(abs(1.0 / uDof.x - 1.0 / w) * uDof.y - uDof.z, 0.0, 1.0);
    vec4 bl = texture2D(uC, vU);
    c = mix(c, bl.rgb / max(bl.a, 0.001), coc * min(1.0, bl.a * 8.0));
  }
  if (uBl > 0.0) c += texture2D(uB, vU).rgb * uBl;
  vec2 q = vU - 0.5;
  float vg = 1.0 - uVg.x * smoothstep(0.12, 0.62, dot(q, q) * (1.0 + uVg.y));
  c *= uExp * vg;
  // a flash is light, not paint: what was bright burns out, what was dark takes its colour
  if (uFlash.a > 0.0) c = c * (1.0 + uFlash.a * 1.1) + uFlash.rgb * uFlash.a * (0.5 - 0.5 * dot(q, q));
  c = grade(tone(c), uLift, uGain, uCS.x, uCS.y);
  // a breath of grain, which also hides banding in the dark gradients
  float r = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  c += (r - 0.5) * 0.022;
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- GL

export interface Batch {
  vb: WebGLBuffer;
  ib: WebGLBuffer;
  n: number;
  tex: WebGLTexture | null;
}

/** How a place is lit and graded. Colours are linear and may go past 1. */
export interface Light {
  L: V3; // toward the key light
  sun: V3;
  sky: V3; // light from above
  gnd: V3; // bounce from below
  r1: V3; // back light 1: direction toward it, colour
  r1c: V3;
  r2: V3;
  r2c: V3;
  lamps: V3[]; // up to 6 lamp positions (GL coords), mirrored in shiny things
  lampC: V3;
  fog: V3;
  top: V3; // sky overhead
  fogR: [number, number, number]; // start, end, near-haze density
  exp: number;
  lift: V3;
  gain: V3;
  con: number;
  sat: number;
  bloom: number;
  glow: number; // how far past white the lamps and neon go
  wet: number; // 0 dry .. 1 flooded
  shin: number; // floor highlight tightness and strength
  ks: number;
  bump: number;
  /** How far down the lights are (0 on .. 1 off), and up to four spots on the floor: x, z, how wide, how bright. */
  dark?: number;
  spots?: [number, number, number, number][];
  /** Mirror-ball spots all over the place. */
  disco?: number;
  /** Weather, 0..1 each: snow lying on whatever faces up, snow on the floor, everybody wet through, cloud over. */
  wx?: [number, number, number, number];
  /** How much of the near haze gets between you and the men (1 all of it). */
  mist?: number;
  /** What's up there: the way to the sun and how strong it is (1 all of it), or the way to the moon and, below nothing,
   *  how many of the stars are out. */
  sk?: [number, number, number, number];
  /** What the night does to the far off painted things (BACK). */
  nt?: V3;
  /** Lamp light dies out this quickly with height, down to this much of the key light (and the light map is squared:
   *  half grey is still 1x, but there's room at the dark end for a night). */
  low?: [number, number, number, number];
}

export interface Frame {
  t: number;
  hype: number;
  eye: V3;
  clear?: V3;
  clearA?: number;
}

interface Tgt {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; a: number[] };

const UNI = ['uVP', 'uSh', 'uShadow', 'uT', 'uHype', 'uTex', 'uUseTex', 'uNz', 'uLM', 'uLMr', 'uL', 'uSun', 'uSky', 'uGnd', 'uR1', 'uR1c', 'uR2', 'uR2c', 'uLamp', 'uLampC', 'uFog', 'uTop', 'uFogR', 'uShF', 'uShA', 'uEye', 'uRim', 'uFace', 'uRef', 'uK', 'uFloor', 'uFl', 'uGlow', 'uQ', 'uDirect', 'uExp', 'uLift', 'uGain', 'uCS', 'uSM', 'uSMm', 'uSMt', 'uSpot', 'uDark', 'uDisco', 'uLow', 'uWv', 'uWx', 'uTrk', 'uSk', 'uNt'];

const LMX = 200; // the light map covers this far each way from centre floor
const LMY = 130;
export const LM_HALF: [number, number] = [LMX, LMY];

/** Tiling noise: RG a fine normal, B soft blobs (puddles, folds, clouds), A grain. */
function noiseTex(): Uint8Array {
  const N = 256;
  const lat = (seed: number, P: number) => {
    let a = seed;
    const v = new Float32Array(P * P);
    for (let i = 0; i < v.length; i++) {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      v[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return (x: number, y: number) => {
      const fx = (x / N) * P;
      const fy = (y / N) * P;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const s = (q: number) => q * q * (3 - 2 * q);
      const ux = s(fx - ix);
      const uy = s(fy - iy);
      const g = (i: number, j: number) => v[(((j % P) + P) % P) * P + (((i % P) + P) % P)];
      return (g(ix, iy) * (1 - ux) + g(ix + 1, iy) * ux) * (1 - uy) + (g(ix, iy + 1) * (1 - ux) + g(ix + 1, iy + 1) * ux) * uy;
    };
  };
  const f1 = lat(11, 64);
  const f2 = lat(12, 128);
  const b1 = lat(21, 5);
  const b2 = lat(22, 11);
  const b3 = lat(23, 23);
  const g1 = lat(31, 32);
  const g2 = lat(32, 128);
  const ht = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) ht[y * N + x] = f1(x, y) * 0.55 + f2(x, y) * 0.45;
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      const h = ht[y * N + x];
      d[o] = 128 + 180 * (h - ht[y * N + ((x + 1) % N)]);
      d[o + 1] = 128 + 180 * (h - ht[((y + 1) % N) * N + x]);
      d[o + 2] = 255 * Math.max(0, Math.min(1, (b1(x, y) * 0.55 + b2(x, y) * 0.3 + b3(x, y) * 0.15 - 0.5) * 1.5 + 0.5));
      d[o + 3] = 255 * (g1(x, y) * 0.4 + g2(x, y) * 0.6);
    }
  return d;
}

export class GL3 {
  gl: WebGLRenderingContext;
  /** The same context when it is WebGL2, else null. */
  g2: WebGL2RenderingContext | null = null;
  /** Draws straight to the canvas (portraits, WebGL1): no post chain, no shadow map. */
  direct: boolean;
  /** 2 everything, 1 lighter shadows and no close-up blur, 0 no bloom and a small shadow map. */
  q = 2;
  private main!: Prog;
  private sprog!: Prog;
  private cmain: Prog | null = null;
  private cdepth: Prog | null = null;
  private stands: Prog | null = null;
  private view: M4 = new Float32Array(16);
  /** The players' own meshes and shader, once they have arrived (WebGL2 only). */
  crew: Crew | null = null;
  private down!: Prog;
  private up!: Prog;
  private outf!: Prog;
  private soft!: Prog;
  private comp!: Prog;
  private aniso: any;
  private most = 1;
  private white!: WebGLTexture;
  private grey!: WebGLTexture;
  private black!: WebGLTexture;
  private trk: WebGLTexture | null = null;
  private noise!: WebGLTexture;
  private tri!: WebGLBuffer;
  private lm: WebGLTexture | null = null;
  // targets
  private ms: { fb: WebGLFramebuffer; col: WebGLRenderbuffer; dep: WebGLRenderbuffer } | null = null;
  private res: (Tgt & { dep: WebGLTexture }) | null = null;
  private chain: Tgt[] = [];
  private blur: Tgt[] = [];
  private tw = 0;
  private th = 0;
  private tq = -1;
  private sm: { fb: WebGLFramebuffer; tex: WebGLTexture; size: number } | null = null;
  private smM: M4 = new Float32Array(16);
  private smOn = false;
  private hdr: [number, number, number] = [0, 0, 0]; // internal format, format, type
  private li!: Light;
  private fr!: Frame;
  /** Close-up blur: distance in focus and strength (0 off). Set by the scene each frame. */
  dof: { at: number; k: number } = { at: 60, k: 0 };
  /** What's in the air. Null where there's no post chain (the HUD canvas paints it instead). */
  motes: Motes | null = null;
  /** A burst of light over the whole picture: linear colour and strength. */
  flash: [number, number, number, number] = [0, 0, 0, 0];
  near = 2;
  far = 3000;
  W = 1;
  H = 1;
  lost = false;
  /** Called after the browser hands back a lost context (every buffer and texture is gone by then). */
  onRestore: (() => void) | null = null;

  constructor(public canvas: HTMLCanvasElement, alpha = false) {
    const force1 = (globalThis as unknown as { __gl1?: boolean }).__gl1;
    const at = { antialias: alpha, alpha, stencil: true, depth: true, powerPreference: 'high-performance' as const };
    const g2 = force1 ? null : (canvas.getContext('webgl2', at) as WebGL2RenderingContext | null);
    const gl = (g2 as unknown as WebGLRenderingContext) || (canvas.getContext('webgl', { ...at, antialias: true }) as WebGLRenderingContext | null);
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    this.g2 = g2;
    this.direct = alpha || !g2;
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.ms = this.res = this.sm = this.lm = this.trk = null;
      this.chain = [];
      this.blur = [];
      this.tq = -1;
      this.seen = this.blank = 0;
      this.init();
      this.gen++;
      this.lost = false;
      this.onRestore?.();
    });
  }

  /** Goes up each time the context is lost and comes back with nothing in it. */
  gen = 0;

  /** What it draws to before it's on the glass: 0 as good as it gets, 1 nothing brighter than white, 2 no smoothing of edges
   *  either, 3 nothing: straight onto the glass. Down a step whenever a phone turns out not to be able to. */
  private how = 0;
  private seen = 0;
  private blank = 0;
  private worse() {
    const g = this.g2!;
    this.how += this.how === 0 && this.hdr[0] === g.RGBA8 ? 2 : 1;
    if (this.how > 0) this.hdr = [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE];
    if (this.how > 2) {
      this.direct = true;
      this.smOn = false;
      this.motes = null;
      g.bindFramebuffer(g.FRAMEBUFFER, null);
    }
    this.tq = -1;
    this.seen = this.blank = 0;
    this.canvas.dataset.how = String(this.how);
    console.warn('3D: down to', this.how);
  }

  /** The first few pictures: is there anything in them? There are phones that say they can do all this, and then it's all one
   *  colour, or it is by the time they've drawn a few dozen of them. (Looked at a handful of times, and that's the last of it:
   *  asking for a picture back holds everything up.) */
  private check() {
    if (this.seen < 0 || !LOOKS.includes(++this.seen)) return;
    const g = this.g2!;
    const row = new Uint8Array(this.W * 4);
    // (edges, that is: grain and darker corners go over the top of anything)
    let edges = 0;
    for (const y of [0.3, 0.55, 0.8]) {
      g.readPixels(0, Math.floor(this.H * y), this.W, 1, g.RGBA, g.UNSIGNED_BYTE, row);
      const v = (i: number) => row[i] + row[i + 1] + row[i + 2];
      for (let i = 16; i < row.length; i += 16) if (Math.abs(v(i) - v(i - 16)) > 27) edges++;
    }
    if (edges > 7) {
      this.blank = 0;
      if (this.seen === LOOKS[LOOKS.length - 1]) this.seen = -1;
      this.canvas.dataset.how = String(this.how);
    } else if (++this.blank > 1) this.worse();
  }

  /** Take in the players' meshes. Safe to call again with the same pack. */
  setCrew(pack: CrewPack | null) {
    if (!pack || !this.g2 || this.crew?.pack === pack) return;
    try {
      const { men, feet } = this.early ?? this.menProgs();
      [this.cmain, this.cdepth] = [men, feet];
      // (either of these throws if it couldn't be built)
      void men.u;
      void feet?.u;
      this.crew = new Crew(this.g2, pack);
    } catch (e) {
      if (import.meta.env?.DEV) console.error(e);
      this.crew = this.early = null;
      this.cant = true;
    }
  }
  private cant = false;
  private menProgs = () => ({
    men: this.prog(CREW_VS, '#define CREW 1\n' + FS.replace('//CREW', () => CREW_FS), [...UNI, ...CREW_UNI], CREW_ATTR),
    feet: this.direct ? null : this.prog(CREW_DVS, SFS, ['uVP', 'uPl', 'uRw', 'uT'], CREW_ATTR),
  });
  private crowdProg = () => this.prog(CROWD_VS, FS, [...UNI, ...CROWD_UNI], CROWD_ATTR);

  private early: { men: Prog; feet: Prog | null; stands: Prog } | null = null;
  /** The men and the crowd, sent off to be built while there's something else to look at. True once they're done (asking about
   *  one that isn't stops everything till it is; where a phone can't be asked nicely it's a few seconds' grace instead). */
  warm(): boolean {
    if (!this.g2 || this.cant) return false;
    if (this.direct || this.crew) return true;
    const gl = this.gl;
    if (!this.early) {
      this.early = { ...this.menProgs(), stands: this.crowdProg() };
      this.warmT = performance.now();
      this.nice = gl.getExtension('KHR_parallel_shader_compile');
      return false;
    }
    const { nice } = this;
    if (!nice) return performance.now() - this.warmT > 2500;
    const { men, feet, stands } = this.early;
    return [men, feet!, stands].every((q) => gl.getProgramParameter(q.p, nice.COMPLETION_STATUS_KHR));
  }
  private warmT = 0;
  private nice: { COMPLETION_STATUS_KHR: number } | null = null;

  /** Sends one off to be built, and doesn't wait: they get done side by side that way. The first look at what's in it does the
   *  waiting (and throws if it couldn't be). */
  private prog(vs: string, fs: string, un: string[], at: string[]): Prog {
    const gl = this.gl;
    const v2 = !!this.g2;
    const sh = (t: number, src: string) => {
      const s = gl.createShader(t)!;
      const fr = t === gl.FRAGMENT_SHADER;
      gl.shaderSource(s, (v2 ? head2(fr) : head1(fr)) + src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    const two = [sh(gl.VERTEX_SHADER, vs), sh(gl.FRAGMENT_SHADER, fs)];
    for (const s of two) gl.attachShader(p, s);
    at.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    const know = () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(two.map((s) => gl.getShaderInfoLog(s) || '').join('\n').trim() || gl.getProgramInfoLog(p) || 'link');
      const u: Prog['u'] = {};
      for (const n of un) u[n] = gl.getUniformLocation(p, n);
      Object.defineProperties(q, { u: { value: u }, a: { value: at.map((n) => gl.getAttribLocation(p, n)) } });
    };
    const q: Prog = {
      p,
      get u() {
        know();
        return this.u;
      },
      get a() {
        know();
        return this.a;
      },
    };
    this.made.push(q);
    return q;
  }
  private made: Prog[] = [];

  private init() {
    const gl = this.gl;
    const g2 = this.g2;
    if (g2 && !this.direct) {
      if (paints < -1) paints = (globalThis as unknown as { __how?: number }).__how ?? tryPaint(g2);
      if (paints > this.how) {
        this.how = paints;
        this.direct = paints > 2;
        this.canvas.dataset.how = String(paints);
        console.warn('3D: starting at', paints);
      }
      if (shWay < -1) shWay = tryShadows(g2);
      this.canvas.dataset.sh = String(shWay);
    }
    this.early = null;
    this.made = [];
    this.main = this.prog(
      VS,
      FS,
      UNI,
      ['aP', 'aN', 'aU', 'aC', 'aF', 'aO'],
    );
    this.stands = null;
    const pk = this.crew?.pack;
    if (pk) {
      // after a lost context: everything goes up to the card again
      this.crew = null;
      this.setCrew(pk);
    }
    if (g2 && !this.direct) {
      this.sprog = this.prog(SVS, SFS, ['uVP'], ['aP']);
      this.down = this.prog(PVS, DOWN, ['uA', 'uPx', 'uKn'], ['aP']);
      this.up = this.prog(PVS, UP, ['uA', 'uPx', 'uW'], ['aP']);
      this.outf = this.prog(PVS, OUTF, ['uA', 'uDp', 'uPx', 'uDof', 'uNF'], ['aP']);
      this.soft = this.prog(PVS, SOFT, ['uA', 'uPx'], ['aP']);
      this.comp = this.prog(PVS, COMP, ['uA', 'uB', 'uC', 'uDp', 'uBl', 'uDof', 'uNF', 'uExp', 'uLift', 'uGain', 'uCS', 'uVg', 'uT', 'uFlash'], ['aP']);
      this.motes = new Motes(gl, (a, b, c, d) => this.prog(a, b, c, d));
      this.tri = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      // brighter-than-white targets where the device can draw to them; plain 8-bit otherwise
      this.slim = !!gl.getExtension('EXT_color_buffer_float');
      if (!this.how && (this.slim || gl.getExtension('EXT_color_buffer_half_float'))) this.hdr = [g2.RGBA16F, g2.RGBA, g2.HALF_FLOAT];
      else this.hdr = [g2.RGBA8, g2.RGBA, g2.UNSIGNED_BYTE];
    }
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    // (asked once: every question put to the driver holds everything up while it answers)
    this.most = this.aniso ? Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
    const px = (c: number[]) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c));
      return t;
    };
    this.white = px([255, 255, 255, 255]);
    this.black = px([0, 0, 0, 255]);
    this.grey = px([128, 128, 128, 255]);
    this.noise = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseTex());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // (and now they're wanted: one that couldn't be built means none of this, and the flat picture instead)
    for (const q of this.made) void q.u;
  }

  resize(w: number, h: number, dpr: number) {
    this.W = Math.round(w * dpr);
    this.H = Math.round(h * dpr);
    if (this.canvas.width !== this.W || this.canvas.height !== this.H) {
      this.canvas.width = this.W;
      this.canvas.height = this.H;
    }
  }

  /** Power-of-two canvas -> mipmapped texture (colours in sRGB, decoded to linear when sampled). */
  texture(src: HTMLCanvasElement, repeat = false): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.g2 ? this.g2.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.most);
    return t;
  }

  /** The same texture with something else printed on it. */
  retex(t: WebGLTexture, src: HTMLCanvasElement) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.g2 ? this.g2.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** The light map: how much (and what colour) lamp light reaches each part of the ground. Mid grey is 1x. */
  setLightMap(src: HTMLCanvasElement | null) {
    const gl = this.gl;
    if (this.lm) gl.deleteTexture(this.lm);
    this.lm = null;
    if (!src) return;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.lm = t;
  }

  /** Where the snow's been run through: a byte a texel, 208 ft by 96 ft round centre floor. Rows `lo` to `hi` have changed. */
  setTrack(d: Uint8Array | null, w = 0, h = 0, lo = 0, hi = h) {
    const gl = this.gl;
    if (!d) {
      if (this.trk) gl.deleteTexture(this.trk);
      this.trk = null;
      return;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    if (this.trk) {
      gl.bindTexture(gl.TEXTURE_2D, this.trk);
      if (hi > lo) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, lo, w, hi - lo, gl.LUMINANCE, gl.UNSIGNED_BYTE, d.subarray(lo * w, hi * w));
      return;
    }
    this.trk = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.trk);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }

  batch(g: Geo, tex: WebGLTexture | null = null, dynamic = false): Batch {
    const gl = this.gl;
    const vb = gl.createBuffer()!;
    const ib = gl.createBuffer()!;
    const b: Batch = { vb, ib, n: 0, tex };
    this.upload(b, g, dynamic);
    return b;
  }

  upload(b: Batch, g: Geo, dynamic = true) {
    const gl = this.gl;
    const use = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bufferData(gl.ARRAY_BUFFER, g.v.subarray(0, g.nv * FL), use);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i.subarray(0, g.ni), use);
    b.n = g.ni;
  }

  free(b: Batch) {
    this.gl.deleteBuffer(b.vb);
    this.gl.deleteBuffer(b.ib);
  }
  freeTex(t: WebGLTexture | null) {
    if (t) this.gl.deleteTexture(t);
  }

  // ---------------------------------------------------------------- targets

  /** What a frame's kept in. (Below the top setting it's half the size: nothing see-through about it and a little less exact, which
   *  nobody can tell and a slow phone can.) */
  private get kept(): [number, number, number] {
    const g = this.g2!;
    return this.q < 2 && this.slim && this.hdr[0] === g.RGBA16F ? [g.R11F_G11F_B10F, g.RGB, g.UNSIGNED_INT_10F_11F_11F_REV] : this.hdr;
  }
  private slim = false;

  private target(w: number, h: number): Tgt {
    const g = this.g2!;
    const tex = g.createTexture()!;
    const how = this.kept;
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, how[0], w, h, 0, how[1], how[2], null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    const fb = g.createFramebuffer()!;
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  private targets() {
    if (this.tw === this.W && this.th === this.H && this.tq === this.q) return;
    const g = this.g2!;
    const kill = (t: Tgt) => {
      g.deleteFramebuffer(t.fb);
      g.deleteTexture(t.tex);
    };
    if (this.ms) {
      g.deleteFramebuffer(this.ms.fb);
      g.deleteRenderbuffer(this.ms.col);
      g.deleteRenderbuffer(this.ms.dep);
    }
    if (this.res) {
      g.deleteTexture(this.res.dep);
      kill(this.res);
    }
    this.chain.forEach(kill);
    this.blur.forEach(kill);
    this.chain = [];
    this.blur = [];
    const W = (this.tw = this.W);
    const H = (this.th = this.H);
    this.tq = this.q;
    const kind = this.kept[0];
    const ok = g.getInternalformatParameter(g.RENDERBUFFER, kind, g.SAMPLES) as Int32Array | null;
    const n = this.how > 1 ? 0 : Math.min(this.q > 0 ? 4 : 2, ok && ok.length ? ok[0] : 0);
    const whole = () => g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    const col = g.createRenderbuffer()!;
    g.bindRenderbuffer(g.RENDERBUFFER, col);
    g.renderbufferStorageMultisample(g.RENDERBUFFER, n, kind, W, H);
    const dep = g.createRenderbuffer()!;
    g.bindRenderbuffer(g.RENDERBUFFER, dep);
    g.renderbufferStorageMultisample(g.RENDERBUFFER, n, g.DEPTH24_STENCIL8, W, H);
    const fb = g.createFramebuffer()!;
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, col);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_STENCIL_ATTACHMENT, g.RENDERBUFFER, dep);
    this.ms = { fb, col, dep };
    const good = whole();
    const r = this.target(W, H);
    const dt = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, dt);
    g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH24_STENCIL8, W, H, 0, g.DEPTH_STENCIL, g.UNSIGNED_INT_24_8, null);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.bindFramebuffer(g.FRAMEBUFFER, r.fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_STENCIL_ATTACHMENT, g.TEXTURE_2D, dt, 0);
    this.res = { ...r, dep: dt };
    if (!good || !whole()) {
      // (not a phone that can: something plainer)
      this.worse();
      if (!this.direct) this.targets();
      return;
    }
    let w = W;
    let h = H;
    if (this.q > 0)
      for (let i = 0; i < (this.q > 1 ? 5 : 4); i++) {
        w = Math.max(2, w >> 1);
        h = Math.max(2, h >> 1);
        this.chain.push(this.target(w, h));
      }
    if (this.q > 1) this.blur = [this.target(W >> 1, H >> 1), this.target(W >> 2, H >> 2), this.target(W >> 1, H >> 1)];
  }

  // ---------------------------------------------------------------- the frame

  /** No shadow map, and the men drawn where a flat one can't get at them: they want something painted on the floor for them. */
  get footless() {
    return !!this.crew && (this.direct || shWay < 0);
  }

  /**
   * Draw what blocks the key light into the shadow map. `lo`/`hi` bound the casters (GL coords).
   * Returns false when this device draws flat shadows instead (see `shadow`).
   */
  castShadows(L: V3, lo: V3, hi: V3, list: Batch[], t = 0): boolean {
    this.smOn = false;
    const g = this.g2;
    if (!g || this.direct || shWay < 0) return false;
    const size = this.q > 1 ? 2048 : this.q > 0 ? 1536 : 1024;
    if (!this.sm || this.sm.size !== size) {
      if (this.sm) {
        g.deleteFramebuffer(this.sm.fb);
        g.deleteTexture(this.sm.tex);
      }
      const tex = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, tex);
      smTex(g, size, shWay);
      const fb = g.createFramebuffer()!;
      g.bindFramebuffer(g.FRAMEBUFFER, fb);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, tex, 0);
      g.drawBuffers([g.NONE]);
      g.readBuffer(g.NONE);
      this.sm = { fb, tex, size };
    }
    // fit the box in light space, stepped so the map doesn't crawl as players move
    const view = lookAt(sc(L, 200), [0, 0, 0], [1, 0, 0]);
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    let z0 = 1e9;
    let z1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const p = [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
      const X = view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12];
      const Y = view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13];
      const Z = view[2] * p[0] + view[6] * p[1] + view[10] * p[2] + view[14];
      x0 = Math.min(x0, X);
      x1 = Math.max(x1, X);
      y0 = Math.min(y0, Y);
      y1 = Math.max(y1, Y);
      z0 = Math.min(z0, Z);
      z1 = Math.max(z1, Z);
    }
    const st = 8;
    const wd = Math.ceil((x1 - x0) / st + 1) * st;
    const hd = Math.ceil((y1 - y0) / st + 1) * st;
    const tx = wd / size;
    const ty = hd / size;
    const cx = Math.round((x0 + x1) / 2 / tx) * tx;
    const cy = Math.round((y0 + y1) / 2 / ty) * ty;
    this.smM = mmul(ortho(cx - wd / 2, cx + wd / 2, cy - hd / 2, cy + hd / 2, -z1 - 2, -z0 + 2), view);
    g.bindFramebuffer(g.FRAMEBUFFER, this.sm.fb);
    g.viewport(0, 0, size, size);
    g.depthMask(true);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.disable(g.CULL_FACE);
    g.disable(g.BLEND);
    g.disable(g.STENCIL_TEST);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.useProgram(this.sprog.p);
    g.uniformMatrix4fv(this.sprog.u.uVP, false, this.smM);
    g.enable(g.POLYGON_OFFSET_FILL);
    g.polygonOffset(1.5, 3);
    for (let i = 1; i < 6; i++) g.disableVertexAttribArray(i);
    g.enableVertexAttribArray(0);
    for (const b of list) {
      if (!b.n) continue;
      g.bindBuffer(g.ARRAY_BUFFER, b.vb);
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b.ib);
      g.vertexAttribPointer(0, 3, g.FLOAT, false, FL * 4, 0);
      g.drawElements(g.TRIANGLES, b.n, g.UNSIGNED_SHORT, 0);
    }
    if (this.crew && this.cdepth) {
      const { p, u } = this.cdepth;
      g.useProgram(p);
      g.uniformMatrix4fv(u.uVP, false, this.smM);
      g.uniform1f(u.uT, t);
      this.crew.bind(u);
      this.crew.drawCast(u);
    }
    g.disable(g.POLYGON_OFFSET_FILL);
    this.smOn = true;
    return true;
  }

  begin(vp: M4, li: Light, o: Frame) {
    const gl = this.gl;
    const g2 = this.g2;
    this.li = li;
    this.fr = o;
    this.view = vp;
    if (!this.direct && g2) {
      this.targets();
      g2.bindFramebuffer(g2.FRAMEBUFFER, this.direct ? null : this.ms!.fb);
    }
    const cl = o.clear || li.fog;
    gl.viewport(0, 0, this.W, this.H);
    gl.clearColor(cl[0], cl[1], cl[2], o.clearA ?? 1);
    gl.clearStencil(0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    // flatten along the light onto the floor
    const h = 0.04;
    const L = li.L;
    this.shM = new Float32Array([1, 0, 0, 0, -L[0] / L[1], 0, -L[2] / L[1], 0, 0, 0, 1, 0, (L[0] / L[1]) * h, h, (L[2] / L[1]) * h, 1]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.lm || this.grey);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.trk || this.black);
    if (g2) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.smOn ? this.sm!.tex : this.noSm());
    }
    gl.activeTexture(gl.TEXTURE0);
    if (this.crew && this.cmain) {
      const k = this.meter;
      const d = (c: V3): V3 => [c[0] * k, c[1] * k, c[2] * k];
      this.light(this.cmain, vp, k === 1 ? li : { ...li, sun: d(li.sun), sky: d(li.sky), gnd: d(li.gnd), r1c: d(li.r1c), r2c: d(li.r2c), lampC: d(li.lampC) }, o);
      gl.uniform1f(this.cmain.u.uRim, 1);
      gl.uniform1f(this.cmain.u.uFace, this.face);
      this.crew.bind(this.cmain.u);
    }
    this.light(this.main, vp, li, o);
  }

  /** The place's light, haze and eye for one of the two lit shaders, which is left in use. */
  private light(pr: Prog, vp: M4, li: Light, o: Frame) {
    const gl = this.gl;
    const u = pr.u;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uL, li.L);
    gl.uniform3fv(u.uSun, li.sun);
    gl.uniform3fv(u.uSky, li.sky);
    gl.uniform3fv(u.uGnd, li.gnd);
    gl.uniform3fv(u.uR1, li.r1);
    gl.uniform3fv(u.uR1c, li.r1c);
    gl.uniform3fv(u.uR2, li.r2);
    gl.uniform3fv(u.uR2c, li.r2c);
    const lp = new Float32Array(18);
    // (every other one first: a slow phone stops half way)
    [0, 2, 4, 1, 3, 5].forEach((k, i) => lp.set(li.lamps[k % li.lamps.length], i * 3));
    gl.uniform3fv(u.uLamp, lp);
    gl.uniform3fv(u.uLampC, li.lampC);
    gl.uniform3fv(u.uFog, li.fog);
    gl.uniform3fv(u.uTop, li.top);
    gl.uniform3f(u.uFogR, li.fogR[0], li.fogR[1], li.fogR[2] * (pr === this.cmain ? li.mist ?? 1 : 1));
    gl.uniform4fv(u.uWx, li.wx || [0, 0, 0, 0]);
    gl.uniform4fv(u.uSk, li.sk || [0, 0, 0, 0]);
    gl.uniform3fv(u.uNt, li.nt || [1, 1, 1]);
    gl.uniform1i(u.uTrk, 7);
    gl.uniform4f(u.uFl, li.wet, li.shin, li.ks, li.bump);
    gl.uniform1f(u.uGlow, li.glow);
    gl.uniform1f(u.uDark, li.dark || 0);
    gl.uniform1f(u.uDisco, li.disco || 0);
    gl.uniform4fv(u.uLow, li.low || [0, 0, 0, 0]);
    if (li.dark) {
      const sp = new Float32Array(16);
      li.spots?.slice(0, 4).forEach((q, i) => sp.set(q, i * 4));
      gl.uniform4fv(u.uSpot, sp);
    }
    gl.uniform1f(u.uT, o.t);
    gl.uniform1f(u.uHype, o.hype);
    gl.uniform1f(u.uShadow, 0);
    gl.uniform3fv(u.uEye, o.eye);
    gl.uniform1f(u.uRim, 0);
    gl.uniform1f(u.uShF, 0);
    gl.uniform1f(u.uRef, 0);
    gl.uniform1f(u.uK, 0);
    gl.uniform1f(u.uFloor, 0);
    gl.uniform1f(u.uQ, this.q);
    gl.uniform1f(u.uDirect, this.direct ? 1 : 0);
    gl.uniform1f(u.uExp, li.exp);
    gl.uniform3fv(u.uLift, li.lift);
    gl.uniform3fv(u.uGain, this.gain(li));
    gl.uniform2f(u.uCS, li.con + 0.16 * this.hot, li.sat);
    gl.uniform2f(u.uLMr, 1 / (2 * LMX), 1 / (2 * LMY));
    gl.uniform1i(u.uTex, 0);
    gl.uniform1i(u.uNz, 1);
    gl.uniform1i(u.uLM, 2);
    if (this.g2) {
      gl.uniform1i(u.uSM, 3);
      gl.uniform1f(u.uSMt, this.smOn ? 1 / this.sm!.size : 0);
      gl.uniformMatrix4fv(u.uSMm, false, this.smM);
    }
    gl.uniformMatrix4fv(u.uSh, false, this.shM);
  }

  private smNone: WebGLTexture | null = null;
  /** A shadow sampler must always have a depth texture bound, even when nothing casts. */
  private noSm(): WebGLTexture {
    const g = this.g2!;
    if (!this.smNone || !g.isTexture(this.smNone)) {
      const t = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, t);
      smTex(g, 1, shWay > 0 ? 1 : 0);
      this.smNone = t;
    }
    return this.smNone;
  }

  private pass(pr: Prog, to: Tgt | null, a: WebGLTexture, px: [number, number]) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
    gl.viewport(0, 0, to ? to.w : this.W, to ? to.h : this.H);
    gl.useProgram(pr.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a);
    gl.uniform1i(pr.u.uA, 0);
    if (pr.u.uPx) gl.uniform2f(pr.u.uPx, px[0], px[1]);
  }

  /** Smoke, sparks, rain: over the solid things, behind whatever stands in front of them. */
  air(vp: M4, amb: V3, t: number, fall: Fall[] = [], at: V3 = [0, 0, 0]) {
    if (!this.motes) return;
    this.motes.load();
    for (const f of fall) this.motes.fall(f, vp, at, t);
    this.motes.draw(vp, amb, this.noise, !this.direct && this.q > 1 && this.dof.k > 0);
  }

  /** Resolve, bloom, blur, grade, and put it on the canvas. */
  end() {
    const g = this.g2;
    if (this.direct || !g || !this.ms || !this.res) return;
    const { W, H, li } = this;
    const dof = this.q > 1 && this.dof.k > 0;
    g.bindFramebuffer(g.READ_FRAMEBUFFER, this.ms.fb);
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.res.fb);
    g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT | (dof ? g.DEPTH_BUFFER_BIT : 0), g.NEAREST);
    g.invalidateFramebuffer(g.READ_FRAMEBUFFER, [g.COLOR_ATTACHMENT0, g.DEPTH_STENCIL_ATTACHMENT]);
    g.disable(g.DEPTH_TEST);
    g.disable(g.STENCIL_TEST);
    g.disable(g.CULL_FACE);
    g.disable(g.BLEND);
    g.depthMask(false);
    for (let i = 1; i < 6; i++) g.disableVertexAttribArray(i);
    g.enableVertexAttribArray(0);
    g.bindBuffer(g.ARRAY_BUFFER, this.tri);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const T = () => g.drawArrays(g.TRIANGLES, 0, 3);
    const C = this.chain;
    if (C.length) {
      let src: WebGLTexture = this.res.tex;
      let w = W;
      let h = H;
      C.forEach((t, i) => {
        this.pass(this.down, t, src, [1 / w, 1 / h]);
        g.uniform2f(this.down.u.uKn, i ? 0 : 1.05, 0.5);
        T();
        src = t.tex;
        w = t.w;
        h = t.h;
      });
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      for (let i = C.length - 1; i > 0; i--) {
        this.pass(this.up, C[i - 1], C[i].tex, [1 / C[i].w, 1 / C[i].h]);
        g.uniform1f(this.up.u.uW, 0.85);
        T();
      }
      g.disable(g.BLEND);
    }
    if (dof) {
      const [b1, b2, b3] = this.blur;
      this.pass(this.outf, b1, this.res.tex, [1 / W, 1 / H]);
      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, this.res.dep);
      g.uniform1i(this.outf.u.uDp, 1);
      g.uniform3f(this.outf.u.uDof, this.dof.at, this.dof.k, 0.12);
      g.uniform2f(this.outf.u.uNF, this.near, this.far);
      T();
      this.pass(this.soft, b2, b1.tex, [1.5 / b1.w, 1.5 / b1.h]);
      T();
      this.pass(this.soft, b3, b2.tex, [1.3 / b2.w, 1.3 / b2.h]);
      T();
    }
    const u = this.comp.u;
    this.pass(this.comp, null, this.res.tex, [0, 0]);
    const tex = (n: number, k: string, t: WebGLTexture) => {
      g.activeTexture(g.TEXTURE0 + n);
      g.bindTexture(g.TEXTURE_2D, t);
      g.uniform1i(u[k], n);
    };
    tex(1, 'uB', C.length ? C[0].tex : this.white);
    tex(2, 'uC', dof ? this.blur[2].tex : this.white);
    tex(3, 'uDp', dof ? this.res.dep : this.white);
    g.activeTexture(g.TEXTURE0);
    g.uniform1f(u.uBl, C.length ? li.bloom : 0);
    g.uniform3f(u.uDof, this.dof.at, dof ? this.dof.k : 0, 0.12);
    g.uniform2f(u.uNF, this.near, this.far);
    g.uniform1f(u.uExp, li.exp);
    g.uniform3fv(u.uLift, li.lift);
    g.uniform3fv(u.uGain, this.gain(li));
    g.uniform2f(u.uCS, li.con + 0.16 * this.hot, li.sat);
    g.uniform2f(u.uVg, 0.42 + 0.34 * this.hot, 0.35 + 0.25 * this.hot);
    g.uniform1f(u.uT, this.fr.t);
    g.uniform4fv(u.uFlash, this.flash);
    T();
    g.depthMask(true);
    g.enable(g.DEPTH_TEST);
    this.check();
  }

  private shM: M4 = new Float32Array(16);

  /** Somebody's gone off (0 not at all, 1 a RAMPAGE): the whole night goes hot and hard round them. */
  hot = 0;
  /** A light on whoever the picture's of, 0..1. The scene says, each frame. */
  face = 0;
  /** How much of the light the men get (1 all of it): stopped down for a picture of one of them, or he'd come out paler than he is. */
  meter = 1;
  private gain(li: Light): V3 {
    const h = this.hot;
    return h > 0 ? [li.gain[0] * (1 + 0.05 * h), li.gain[1] * (1 - 0.05 * h), li.gain[2] * (1 - 0.13 * h)] : li.gain;
  }

  /** The playing surface (its own shading: grain, puddles, lamp streaks). */
  floor(b: Batch) {
    const gl = this.gl;
    gl.uniform1f(this.main.u.uFloor, 1);
    this.draw(b);
    gl.uniform1f(this.main.u.uFloor, 0);
  }

  /** The ground past the boards: shaded like the floor, with puddles and polish of its own, and gone by its edges. */
  ground(b: Batch, fl: [number, number, number, number], snow = this.li.wx?.[0] ?? 0) {
    const gl = this.gl;
    const u = this.main.u;
    const li = this.li;
    const wx = li.wx;
    gl.uniform4f(u.uFl, ...fl);
    if (wx) gl.uniform4f(u.uWx, wx[0], snow, wx[2], wx[3]);
    gl.uniform1f(u.uFloor, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.bind(b);
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    gl.uniform1f(u.uFloor, 0);
    gl.uniform4f(u.uFl, li.wet, li.shin, li.ks, li.bump);
    if (wx) gl.uniform4fv(u.uWx, wx);
  }

  /** A batch somewhere other than where it was built. (Its shading turns with it only as far as the eye can tell.) */
  moved(b: Batch, m: M4, add = false) {
    const gl = this.gl;
    const u = this.main.u;
    gl.uniformMatrix4fv(u.uSh, false, m);
    gl.uniform1f(u.uShadow, 1);
    gl.uniform1f(u.uWv, 0);
    this.draw(b, add, false, add);
    gl.uniform1f(u.uShadow, 0);
    gl.uniformMatrix4fv(u.uSh, false, this.shM);
  }

  /**
   * A polished floor: the floor, then whatever is in `objs` mirrored under it, then the floor again
   * over that, thinner where it is wet or seen edge-on. Each object carries how deep its mirror image
   * runs before it fades (a lit sign goes all the way down, a player only to the knees).
   */
  glossFloor(floor: Batch, objs: [Batch, number][], k: number, men = 7.5, wave = 0) {
    const gl = this.gl;
    const u = this.main.u;
    // 1: the floor as usual, marking where it shows
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 2, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.uniform1f(u.uFloor, 1);
    this.bind(floor);
    gl.drawElements(gl.TRIANGLES, floor.n, gl.UNSIGNED_SHORT, 0);
    // 2: push the depth there to the back, so things under the floor can draw
    gl.stencilFunc(gl.EQUAL, 2, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    gl.colorMask(false, false, false, false);
    gl.depthFunc(gl.ALWAYS);
    gl.depthRange(1, 1);
    gl.drawElements(gl.TRIANGLES, floor.n, gl.UNSIGNED_SHORT, 0);
    gl.depthRange(0, 1);
    gl.depthFunc(gl.LEQUAL);
    gl.colorMask(true, true, true, true);
    gl.uniform1f(u.uFloor, 0);
    // 3: the mirror images
    const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    gl.uniformMatrix4fv(u.uSh, false, flip);
    gl.uniform1f(u.uShadow, 1);
    gl.uniform1f(u.uWv, wave);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const [b, deep] of objs) {
      if (!b.n) continue;
      gl.uniform1f(u.uRef, deep);
      this.bind(b);
      gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.uniform1f(u.uRef, 0);
    gl.uniform1f(u.uWv, 0);
    gl.uniform1f(u.uShadow, 0);
    gl.uniformMatrix4fv(u.uSh, false, this.shM);
    if (this.crew && this.cmain) {
      const c = this.cmain.u;
      gl.useProgram(this.cmain.p);
      gl.uniformMatrix4fv(c.uSh, false, flip);
      gl.uniform1f(c.uShadow, 1);
      gl.uniform1f(c.uRef, men);
      this.crew.drawCast(c);
      gl.uniform1f(c.uRef, 0);
      gl.uniform1f(c.uShadow, 0);
      gl.uniformMatrix4fv(c.uSh, false, this.shM);
      gl.useProgram(this.main.p);
    }
    gl.disable(gl.STENCIL_TEST);
    // 4: the floor over them, mostly solid, putting its depth back
    this.bind(floor);
    gl.uniform1f(u.uFloor, 1);
    gl.uniform1f(u.uK, k);
    gl.drawElements(gl.TRIANGLES, floor.n, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(u.uK, 0);
    gl.uniform1f(u.uFloor, 0);
    gl.disable(gl.BLEND);
  }

  /** Everyone in the stands. */
  crowd(c: Crowd, m: Mood) {
    if (!this.g2) return;
    const pr = (this.stands ??= this.early?.stands ?? this.crowdProg());
    const gl = this.gl;
    this.light(pr, this.view, this.li, this.fr);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, c.signs);
    gl.uniform1f(pr.u.uUseTex, 1);
    c.draw(pr.u, m, this.view, this.fr.eye, this.q);
    gl.useProgram(this.main.p);
  }

  /** Every player whose turn it is this frame (see Crew.put). */
  men() {
    if (!this.crew || !this.cmain) return;
    this.gl.useProgram(this.cmain.p);
    this.crew.drawSolid(this.cmain.u);
    this.crew.drawFaded(this.cmain.u);
    this.gl.useProgram(this.main.p);
  }

  /** Stronger back lights, for the players. */
  rim(v: number) {
    this.gl.uniform1f(this.main.u.uRim, v);
  }

  private bind(b: Batch) {
    const gl = this.gl;
    const a = this.main.a;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib);
    const st = FL * 4;
    const sizes = [3, 3, 2, 4, 1, 1];
    let off = 0;
    for (let i = 0; i < sizes.length; i++) {
      if (a[i] >= 0) {
        gl.enableVertexAttribArray(a[i]);
        gl.vertexAttribPointer(a[i], sizes[i], gl.FLOAT, false, st, off);
      }
      off += sizes[i] * 4;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.tex || this.white);
    gl.uniform1f(this.main.u.uUseTex, b.tex ? 1 : 0);
  }

  /** `inside` hides faces seen from behind, so walls vanish when the camera is outside them. `add` adds light. */
  draw(b: Batch, blend = false, inside = false, add = false) {
    if (!b.n) return;
    const gl = this.gl;
    this.bind(b);
    if (inside) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
    }
    if (blend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    }
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    if (blend) {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    if (inside) gl.disable(gl.CULL_FACE);
  }

  /** See-through bodies: depth first so only the nearest surface blends (no inner limbs showing). */
  ghost(b: Batch) {
    if (!b.n) return;
    const gl = this.gl;
    this.bind(b);
    gl.colorMask(false, false, false, false);
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  /** The flat fallback: a batch squashed onto the floor as one even shadow. */
  shadow(b: Batch, alpha: number) {
    if (!b.n) return;
    const gl = this.gl;
    const u = this.main.u;
    this.bind(b);
    gl.uniform1f(u.uShadow, 1);
    gl.uniform1f(u.uShF, 1);
    gl.uniform1f(u.uShA, alpha);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.NOTEQUAL, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniform1f(u.uShadow, 0);
    gl.uniform1f(u.uShF, 0);
  }
}

let shared: GL3 | null = null;
let failed = false;
/** One WebGL context for the life of the page, on a canvas slipped in under the 2D one. */
export function sharedGL(under: HTMLCanvasElement): GL3 | null {
  if (shared) return shared;
  if (failed) return null;
  try {
    const c = document.createElement('canvas');
    c.id = 'game3d';
    under.parentElement!.insertBefore(c, under);
    shared = new GL3(c);
    return shared;
  } catch (e) {
    if (import.meta.env?.DEV) console.error(e);
    failed = true;
    document.getElementById('game3d')?.remove();
    return null;
  }
}
