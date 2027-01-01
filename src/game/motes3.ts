// Everything in the air that isn't a man or the ball: sparks, fire, smoke, dust, paper, the tail behind a shot, the flare
// round a floodlight, rain and snow. It goes down after the solid things, into the same brighter-than-white target, so
// fire and sparks bloom, and a man standing in front of them hides them. Quads are built on the CPU every frame; rain and
// snow sit on the card and only need to be told the time.
import type { M4 } from './gl3';

type V3 = [number, number, number];

export const GLOWM = 0; // soft light, added
const STREAK = 1; // a spark: hot at the head, thin at the tail
const PUFF = 2; // smoke and dust, lit by the place
const PAPER = 3;
const FIRE = 4;
const TAIL = 5; // the ribbon behind a shot
const RING = 6; // a drop hitting a wet floor
const STAR = 7; // a floodlight seen head on
const INK = 8; // a ribbon of smoke: covers rather than lights
const DROP = 9; // a wet blob of paint
const FLAME = 10; // a tall tongue of fire standing on the floor

const ST = 11; // pos3 uv2 kind seed rgba
const MAXQ = 1500;

const VS = `
attribute vec3 aP; attribute vec4 aU; attribute vec4 aC;
uniform mat4 uVP; varying vec4 vU; varying vec4 vC; varying float vH;
void main(){ vU = aU; vC = aC; vH = aP.y; gl_Position = uVP * vec4(aP, 1.0); }`;

const FS = `
uniform sampler2D uNz; uniform vec3 uAmb; uniform float uSolid;
varying vec4 vU; varying vec4 vC; varying float vH;
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
// what's cut out of a square: petals, leaves, hearts (bits.ts SHAPE has the numbers). e is how far inside the edge this is
void cut(vec2 q, float k, inout vec3 c, inout float a, inout float add){
  vec2 s = vec2(abs(q.x), q.y); float r = length(q), th = atan(q.x, q.y), e = 0.0, w = 0.08;
  if (k < 1.5) {
    float t = mod(th + 0.5236, 1.0472) - 0.5236;
    vec2 p = r * vec2(cos(t), abs(sin(t)));
    e = 0.11 - min(seg(p, vec2(0.0), vec2(0.90, 0.0)), seg(p, vec2(0.48, 0.0), vec2(0.72, 0.26)));
  } else if (k < 2.5) {
    float d = q.y * 1.05 + 0.10 - 0.62 * sqrt(s.x);
    e = 0.60 - (q.x * q.x * 1.05 + d * d);
    c *= 0.86 + 0.24 * q.y;
  } else if (k < 3.5) {
    vec2 p = abs(q);
    e = max(0.33 - min(length(p - vec2(0.28, 0.62)), length(p - vec2(0.62, 0.28))), min(0.95 - p.x - p.y, 0.34 * (p.x + p.y) - abs(p.x - p.y)));
    c *= 0.74 + 0.42 * r;
  } else if (k < 4.5) {
    float rim = smoothstep(0.52, 0.90, r) * (1.0 - smoothstep(0.92, 1.0, r));
    vec2 g = q - vec2(-0.40, 0.46), g2 = q + vec2(-0.44, 0.46);
    float hi = exp(-dot(g, g) * 26.0) + 0.45 * exp(-dot(g2, g2) * 60.0);
    c = c * (0.55 + 0.45 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + th * 0.16 + r * 1.1 + q.y * 0.3))) * (0.25 + rim) + vec3(1.2) * hi;
    a *= clamp(rim * 0.62 + 0.05 * (1.0 - step(1.0, r)) + hi * 0.9, 0.0, 1.0);
    add = 0.55; e = 1.0;
  } else if (k < 5.5) {
    float u = q.y * 0.5 + 0.5;
    e = min(0.60 * sqrt(max(0.0, sin(3.1416 * pow(clamp(u, 0.0, 1.0), 0.8)))) - s.x, s.x * 1.3 + 0.84 - q.y);
    c *= 0.66 + 0.5 * u;
  } else if (k < 6.5) {
    e = min(0.76 - s.x, 0.97 - s.y * sign(s.y));
    float l = abs(fract(q.y * 3.5) - 0.5);
    c = mix(c, c * vec3(0.30, 0.46, 0.85), step(l, 0.10) * step(q.y, 0.70) * step(s.x, 0.62));
    c = mix(c, c * vec3(1.0, 0.3, 0.3), step(abs(q.x + 0.50), 0.04));
  } else if (k < 7.5) {
    e = min((1.0 - q.y) * 0.46 - s.x, q.y + 0.94 - max(0.0, 0.36 - s.x) * 1.3);
    c *= (q.x > 0.0 ? 0.62 : 1.0) * (s.x < 0.09 * (1.0 - q.y) ? 0.5 : 1.0);
  } else if (k < 8.5) {
    float u = clamp((s.x - 0.12) / 0.88, 0.0, 1.0);
    float hi = s.x < 0.12 ? 0.22 + 0.24 * max(0.0, 1.0 - abs(s.x - 0.08) / 0.05) : 0.12 + 0.44 * sin(3.1416 * pow(u, 0.72));
    float lo = mix(-0.46, 0.10, pow(s.x, 0.62)) + 0.20 * abs(sin(s.x * 7.854)) * (1.0 - 0.6 * s.x);
    e = min(hi - q.y, q.y - lo) * 1.4;
    // the moon round the edge of it, and it's looking at you: black on a black sky was nothing at all
    c = mix(vec3(0.50, 0.26, 0.92), c, smoothstep(0.03, 0.17, e));
    c = mix(c, vec3(3.2, 1.5, 0.2), 1.0 - smoothstep(0.030, 0.052, length(vec2(s.x - 0.055, q.y - 0.06))));
  } else if (k < 9.5) {
    e = 0.96 - r;
    c *= r > 0.74 ? 1.15 : 0.66 + 0.7 * step(max(s.x * 1.7, s.y * sign(s.y)), 0.46);
  } else if (k < 10.5) {
    float t = mod(th + 0.62832, 1.25664) - 0.62832;
    e = 0.328 - dot(r * vec2(cos(t), abs(sin(t))), vec2(0.328, 0.945));
    w = 0.05; c *= 0.84 + 0.3 * step(0.0, t);
  } else if (k < 11.5) {
    e = max(0.60 - length(q + vec2(0.0, 0.34)), min((0.96 - q.y) * 0.40 - s.x, q.y + 0.12));
    vec2 g = q + vec2(0.22, 0.22);
    c = c * (0.62 + 0.4 * smoothstep(-0.9, 0.5, -q.y)) + 0.9 * exp(-dot(g, g) * 40.0);
    a *= 0.9;
  } else if (k < 12.5) {
    float d = seg(q, vec2(0.0, -0.64), vec2(0.0, 0.64));
    e = 0.30 - d; c *= 1.12 - 1.5 * d;
  } else {
    // a maple's: five points and a stalk
    float m = abs(cos(2.5 * th));
    e = max(mix(0.40, 0.98, pow(m, 1.5)) * (0.86 + 0.14 * cos(th)) - r, min(0.055 - s.x, min(-q.y, q.y + 0.98)));
    c *= 0.72 + 0.4 * smoothstep(0.0, 0.16, abs(sin(2.5 * th)) * r) - 0.12 * r;
  }
  a *= smoothstep(-w, w, e);
}
void main(){
  vec2 q = vU.xy; float k = vU.z; float sd = vU.w; float r2 = dot(q, q);
  vec3 c = vC.rgb; float a = vC.a; float add = 1.0;
  if (k < 0.5) a *= max(exp(-r2 * 4.2) - 0.015, 0.0) * smoothstep(0.0, 1.0, vH / (sd * 0.55 + 0.001));   // (no hard line where it meets the floor)
  else if (k < 1.5) {
    float w = 1.0 - abs(q.y); float t = q.x * 0.5 + 0.5;
    a *= smoothstep(0.0, 0.9, w) * t * t * (1.0 - smoothstep(0.93, 1.0, t));
    c = mix(c, vec3(max(c.r, max(c.g, c.b))), w * w * t * 0.55);
  } else if (k < 2.5) {
    float n = texture2D(uNz, q * 0.13 + sd).r * 0.62 + texture2D(uNz, q * 0.31 - sd * 1.7).g * 0.38;
    float d = 1.0 - sqrt(r2);
    a *= smoothstep(0.05, 0.8, d + (n - 0.5) * 1.5 * min(1.0, (1.0 - d) * 1.6)) * smoothstep(-0.1, 1.1, vH);
    c *= uAmb * (0.86 + 0.3 * q.y + (n - 0.5) * 0.9);
    add = 0.0;
  } else if (k < 3.5) {
    add = 0.0;
    if (sd > 0.5) cut(q, sd, c, a, add);
  }
  else if (k < 4.5) {
    // rgb is how far gone it is and how hot it burns
    float n = texture2D(uNz, q * 0.12 + vec2(sd, sd * 0.7 - c.r * 0.22)).r * 0.6 + texture2D(uNz, q * 0.27 + vec2(-sd, sd - c.r * 0.35)).g * 0.4;
    float f = (1.0 - sqrt(r2)) * 1.55 + (n - 0.5) * 1.5 - c.r * 1.15;
    float h = clamp(f * 1.35, 0.0, 1.0);
    a *= smoothstep(0.0, 0.28, f);
    vec3 o = mix(vec3(0.22, 0.012, 0.0), vec3(1.5, 0.3, 0.012), smoothstep(0.0, 0.5, h));
    c = mix(o, vec3(3.4, 1.75, 0.32), smoothstep(0.45, 1.0, h)) * vC.g;
    add = 0.3;
  } else if (k < 5.5) {
    float w = 1.0 - abs(q.y);
    float g = w * w;
    float core = smoothstep(0.62, 0.92, w);
    c = c * g + vec3(sd) * core * q.x;
    a *= q.x * smoothstep(0.0, 0.25, q.x) * smoothstep(-0.05, 0.3, vH);
  } else if (k < 6.5) {
    float r = sqrt(r2);
    a *= smoothstep(0.5, 0.82, r) * (1.0 - smoothstep(0.86, 1.0, r));
    add = 0.7;
  } else if (k < 7.5) {
    float g = exp(-r2 * 34.0) * 1.6 + exp(-r2 * 7.0) * 0.32 + exp(-r2 * 2.4) * 0.07;
    float s = exp(-abs(q.y) * 34.0) * exp(-abs(q.x) * 4.2) + exp(-abs(q.x) * 34.0) * exp(-abs(q.y) * 4.2);
    a *= max(g + s * 0.5 - 0.008, 0.0) * (1.0 - smoothstep(0.4, 1.0, sqrt(r2)));
  } else if (k < 8.5) {
    float w = 1.0 - abs(q.y); float n = texture2D(uNz, vec2(q.x * 0.2 + sd, q.y * 0.06)).r;
    a *= smoothstep(0.0, 0.7, w + (n - 0.5) * 0.9) * q.x * smoothstep(0.0, 0.3, q.x);
    c *= uAmb;
    add = 0.0;
  } else if (k > 9.5) {
    // q.x runs from the floor to the tip; red is the clock, green how hot
    float u = q.x; float tm = c.r;
    float n = texture2D(uNz, vec2(q.y * 0.09 + sd, u * 0.2 - tm * 0.62 + sd * 3.1)).r * 0.62 + texture2D(uNz, vec2(q.y * 0.2 - sd * 1.7, u * 0.42 - tm * 1.1)).g * 0.38;
    float lick = (texture2D(uNz, vec2(sd * 2.3, u * 0.12 - tm * 0.4)).g - 0.5) * 1.5 * u;
    float w = abs(q.y + lick);
    float f = (1.0 - pow(max(u, 0.0), 1.6)) * 1.15 - w * (0.95 + u * 1.5) + (n - 0.5) * (0.7 + 2.0 * u);
    float h = clamp(f * 1.15, 0.0, 1.0);
    a *= smoothstep(0.02, 0.3, f) * (1.0 - smoothstep(0.86, 1.0, w)) * (1.0 - smoothstep(0.6, 0.98, abs(q.y))) * smoothstep(0.0, 0.13, u - q.y * q.y * 0.17);
    vec3 o = mix(vec3(0.3, 0.02, 0.0), vec3(1.7, 0.34, 0.015), smoothstep(0.0, 0.42, h));
    c = mix(o, vec3(3.0, 1.75, 0.42), smoothstep(0.42, 1.0, h)) * vC.g;
    add = 0.45;
  } else {
    a *= 1.0 - smoothstep(0.86, 1.0, r2);
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r2)));
    c = c * (0.35 + uAmb * 0.55) * (0.62 + 0.5 * max(0.0, dot(n, vec3(-0.4, 0.75, 0.5)))) + 1.1 * pow(max(0.0, dot(n, normalize(vec3(-0.35, 0.6, 0.75)))), 26.0);
    add = 0.0;
  }
  // (by how much light it is: a floodlight's so bright that the last of its glow would end in a line)
  if (a * (1.0 + c.r + c.g + c.b) < 0.003) discard;
  if (uSolid > 0.5 && (a < 0.5 || k < 2.5 || k > 9.5 || (k > 3.5 && k < 8.5))) discard;
  gl_FragColor = vec4(c * a, a * (1.0 - add));
}`;

/** Rain and snow: each drop has a home in the unit box, falls, and comes back in at the top (or the other side) of a box
 *  that follows the camera. */
const WVS = `
attribute vec3 aP; attribute vec4 aU;
uniform mat4 uVP; uniform vec3 uC; uniform vec3 uB; uniform vec3 uV; uniform float uT; uniform vec3 uEye; uniform vec3 uS; uniform vec3 uRt; uniform vec3 uUp;
varying vec3 vU;
void main(){
  vec3 v = uV * (0.82 + 0.36 * aU.w);
  vec3 lo = uC - uB * 0.5;
  vec3 h = aP * uB + v * uT;
  if (uS.z > 0.5) h.xz += vec2(sin(uT * (0.7 + aU.z) + aU.w * 40.0), cos(uT * (0.5 + aU.w) + aU.z * 40.0)) * 2.2;
  vec3 p = mod(h - lo, uB) + lo;
  float d = distance(p, uEye);
  if (uS.z > 0.5) p += (uRt * aU.x + uUp * aU.y) * uS.x * (0.6 + 0.8 * aU.z);
  else { vec3 ax = normalize(v); p += ax * aU.y * uS.y + normalize(cross(ax, uEye - p)) * aU.x * uS.x * (0.7 + d * 0.012); }
  // gone by the edges of the box and right up against the lens
  vec3 e = abs(p - uC) / (uB * 0.5);
  vU = vec3(aU.xy, (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * smoothstep(6.0, 16.0, d));
  gl_Position = uVP * vec4(p, 1.0);
}`;
const WFS = `
uniform vec4 uCol; uniform vec3 uS; varying vec3 vU;
void main(){
  float a = uS.z > 0.5 ? 1.0 - smoothstep(0.35, 1.0, length(vU.xy)) : (1.0 - abs(vU.x)) * (1.0 - vU.y * vU.y);
  a *= vU.z * uCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uCol.rgb * a, a * 0.6);
}`;

export interface Prog3 {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
  a: number[];
}

/** How a place's weather falls: feet a second (GL axes), size across and along, colour, how many. */
export interface Fall {
  v: V3;
  w: number;
  l: number;
  snow: boolean;
  col: [number, number, number, number];
  n: number;
  /** So two lots of it don't fall in step. */
  off?: number;
}

const lin = new Map<string, V3>();
/** '#rrggbb' or 'r,g,b' to linear light. */
export function glow(c: string, k = 1): V3 {
  let v = lin.get(c);
  if (!v) {
    let s: number[];
    if (c[0] === '#') {
      const n = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7), 16);
      s = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    } else s = (c.match(/[\d.]+/g) || ['255', '255', '255']).map(Number);
    v = [0, 1, 2].map((i) => Math.pow(s[i] / 255, 2.2)) as V3;
    lin.set(c, v);
  }
  return k === 1 ? v : [v[0] * k, v[1] * k, v[2] * k];
}

export class Motes {
  private v = new Float32Array(MAXQ * 4 * ST);
  private q = 0;
  /** There's something in this frame you can't see through. */
  private solid = false;
  private pr: Prog3;
  private wp: Prog3;
  private vb: WebGLBuffer;
  private ib: WebGLBuffer;
  private wb: WebGLBuffer | null = null;
  private wn = 0;
  private rt: V3 = [1, 0, 0];
  private up: V3 = [0, 1, 0];
  private eye: V3 = [0, 0, 0];

  constructor(
    private gl: WebGLRenderingContext,
    prog: (vs: string, fs: string, un: string[], at: string[]) => Prog3,
  ) {
    this.pr = prog(VS, FS, ['uVP', 'uNz', 'uAmb', 'uSolid'], ['aP', 'aU', 'aC']);
    this.wp = prog(WVS, WFS, ['uVP', 'uC', 'uB', 'uV', 'uT', 'uEye', 'uS', 'uRt', 'uUp', 'uCol'], ['aP', 'aU']);
    this.vb = gl.createBuffer()!;
    this.ib = gl.createBuffer()!;
    const ix = new Uint16Array(MAXQ * 6);
    for (let i = 0; i < MAXQ; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  }

  /** A new frame, seen from here. */
  reset(eye: V3, look: V3) {
    this.q = 0;
    this.solid = false;
    this.eye = eye;
    let fx = look[0] - eye[0];
    let fy = look[1] - eye[1];
    let fz = look[2] - eye[2];
    const l = Math.hypot(fx, fy, fz) || 1;
    fx /= l;
    fy /= l;
    fz /= l;
    const h = Math.hypot(fx, fz) || 1;
    this.rt = [-fz / h, 0, fx / h];
    this.up = [this.rt[1] * fz - this.rt[2] * fy, this.rt[2] * fx - this.rt[0] * fz, this.rt[0] * fy - this.rt[1] * fx];
  }

  private vert(o: number, x: number, y: number, z: number, u: number, w: number, k: number, sd: number, c: V3, a: number) {
    const v = this.v;
    v[o] = x;
    v[o + 1] = y;
    v[o + 2] = z;
    v[o + 3] = u;
    v[o + 4] = w;
    v[o + 5] = k;
    v[o + 6] = sd;
    v[o + 7] = c[0];
    v[o + 8] = c[1];
    v[o + 9] = c[2];
    v[o + 10] = a;
  }

  /** A square facing the lens. */
  private bill(p: V3, r: number, k: number, sd: number, c: V3, a: number, rot = 0) {
    if (this.q >= MAXQ || a <= 0) return;
    const co = Math.cos(rot) * r;
    const si = Math.sin(rot) * r;
    const R = this.rt;
    const U = this.up;
    let o = this.q++ * 4 * ST;
    for (const [u, w] of CORN) {
      const m = u * co - w * si;
      const n = u * si + w * co;
      this.vert(o, p[0] + R[0] * m + U[0] * n, p[1] + R[1] * m + U[1] * n, p[2] + R[2] * m + U[2] * n, u, w, k, sd, c, a);
      o += ST;
    }
  }

  glow(p: V3, r: number, c: V3, a = 1) {
    this.bill(p, r, GLOWM, r, c, a);
  }
  star(p: V3, r: number, c: V3, a = 1) {
    this.bill(p, r, STAR, 0, c, a);
  }
  puff(p: V3, r: number, c: V3, a: number, sd: number, rot = 0) {
    this.bill(p, r, PUFF, sd, c, a, rot);
  }
  drop(p: V3, r: number, c: V3, a: number) {
    this.solid = true;
    this.bill(p, r, DROP, 0, c, a);
  }
  /** `age` 0 just lit .. 1 burnt out, `heat` how bright. */
  fire(p: V3, r: number, age: number, heat: number, sd: number, a = 1) {
    this.bill(p, r, FIRE, sd, [age, heat, 0], a);
  }

  /** A tongue of fire from the floor at `p` up to `h`, `w` half as wide as it is at the foot; `t` keeps it moving. */
  flame(p: V3, h: number, w: number, t: number, sd: number, heat = 1, a = 1, lean: [number, number] = [0, 0]) {
    this.strip(p, [p[0] + lean[0], p[1] + h, p[2] + lean[1]], w, w * 0.9, 0, 1, FLAME, sd, [t, heat, 0], a);
  }

  /** A strip between two points, turned to face the lens. */
  private strip(a: V3, b: V3, wa: number, wb: number, ua: number, ub: number, k: number, sd: number, c: V3, al: number, cb = c) {
    if (this.q >= MAXQ || al <= 0) return;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const ex = this.eye[0] - b[0];
    const ey = this.eye[1] - b[1];
    const ez = this.eye[2] - b[2];
    let sx = dy * ez - dz * ey;
    let sy = dz * ex - dx * ez;
    let sz = dx * ey - dy * ex;
    const l = Math.hypot(sx, sy, sz) || 1;
    sx /= l;
    sy /= l;
    sz /= l;
    const o = this.q++ * 4 * ST;
    this.vert(o, a[0] - sx * wa, a[1] - sy * wa, a[2] - sz * wa, ua, -1, k, sd, c, al);
    this.vert(o + ST, a[0] + sx * wa, a[1] + sy * wa, a[2] + sz * wa, ua, 1, k, sd, c, al);
    this.vert(o + ST * 2, b[0] + sx * wb, b[1] + sy * wb, b[2] + sz * wb, ub, 1, k, sd, cb, al);
    this.vert(o + ST * 3, b[0] - sx * wb, b[1] - sy * wb, b[2] - sz * wb, ub, -1, k, sd, cb, al);
  }
  streak(tail: V3, head: V3, w: number, c: V3, a = 1) {
    this.strip(tail, head, w * 0.5, w, -1, 1, STREAK, 0, c, a);
  }
  /** One link of the ribbon behind a shot: `ua..ub` how far along it is (1 is the ball). `core` how white-hot the middle is. */
  tail(a: V3, b: V3, wa: number, wb: number, ua: number, ub: number, c: V3, cb: V3, core: number, al: number) {
    this.strip(a, b, wa, wb, ua, ub, TAIL, core, c, al, cb);
  }
  ink(a: V3, b: V3, wa: number, wb: number, ua: number, ub: number, c: V3, sd: number, al: number) {
    this.strip(a, b, wa, wb, ua, ub, INK, sd, c, al);
  }

  /** A scrap of paper: a little rectangle at any angle at all, or (`sh`) one of the shapes above cut out of it. */
  paper(p: V3, ax: V3, ay: V3, c: V3, a: number, sh = 0) {
    if (this.q >= MAXQ || a <= 0) return;
    this.solid = true;
    let o = this.q++ * 4 * ST;
    for (const [u, w] of CORN) {
      this.vert(o, p[0] + ax[0] * u + ay[0] * w, p[1] + ax[1] * u + ay[1] * w, p[2] + ax[2] * u + ay[2] * w, u, w, PAPER, sh, c, a);
      o += ST;
    }
  }
  /** One of those shapes turned to face the lens; `sx` how wide it is for its height. */
  cut(p: V3, r: number, sh: number, c: V3, a: number, rot = 0, sx = 1) {
    const co = Math.cos(rot) * r;
    const si = Math.sin(rot) * r;
    const [R, U] = [this.rt, this.up];
    this.paper(p, [(R[0] * co + U[0] * si) * sx, (R[1] * co + U[1] * si) * sx, (R[2] * co + U[2] * si) * sx], [U[0] * co - R[0] * si, U[1] * co - R[1] * si, U[2] * co - R[2] * si], c, a, sh);
  }

  /** Flat on the ground: a ring opening where a drop landed. */
  ring(x: number, z: number, r: number, c: V3, a: number) {
    if (this.q >= MAXQ) return;
    let o = this.q++ * 4 * ST;
    for (const [u, w] of CORN) {
      this.vert(o, x + u * r, 0.06, z + w * r, u, w, RING, 0, c, a);
      o += ST;
    }
  }

  /** Send this frame's quads up. */
  load() {
    const gl = this.gl;
    if (!this.q) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bufferData(gl.ARRAY_BUFFER, this.v.subarray(0, this.q * 4 * ST), gl.DYNAMIC_DRAW);
  }

  private on(a: number[], sizes: number[]) {
    const gl = this.gl;
    for (let i = 0; i < 6; i++) if (!a.includes(i)) gl.disableVertexAttribArray(i);
    const st = sizes.reduce((n, s) => n + s, 0) * 4;
    let off = 0;
    sizes.forEach((s, i) => {
      gl.enableVertexAttribArray(a[i]);
      gl.vertexAttribPointer(a[i], s, gl.FLOAT, false, st, off);
      off += s * 4;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
  }
  private off() {
    this.gl.disable(this.gl.BLEND);
    this.gl.depthMask(true);
  }

  /** `deep`: there's a lens in front of all this, so paper and paint say how far off they are (or they'd be as blurred as
   *  whatever's behind them). */
  draw(vp: M4, amb: V3, noise: WebGLTexture, deep = false) {
    if (!this.q) return;
    const gl = this.gl;
    const { p, u, a } = this.pr;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uAmb, amb);
    gl.uniform1i(u.uNz, 1);
    gl.uniform1f(u.uSolid, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, noise);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    this.on(a, [3, 4, 4]);
    gl.drawElements(gl.TRIANGLES, this.q * 6, gl.UNSIGNED_SHORT, 0);
    if (deep && this.solid) {
      gl.uniform1f(u.uSolid, 1);
      gl.colorMask(false, false, false, false);
      gl.depthMask(true);
      gl.drawElements(gl.TRIANGLES, this.q * 6, gl.UNSIGNED_SHORT, 0);
      gl.colorMask(true, true, true, true);
    }
    this.off();
  }

  /** Rain or snow, in a box round `c`. */
  fall(f: Fall, vp: M4, c: V3, t: number) {
    const gl = this.gl;
    if (!this.wb || this.wn < f.n) {
      const d = new Float32Array(f.n * 6 * 7);
      let s = 1234567;
      const R = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let i = 0; i < f.n; i++) {
        const h = [R(), R(), R()];
        const r = [R(), R()];
        [0, 1, 2, 0, 2, 3].forEach((k, j) => d.set([...h, CORN[k][0], CORN[k][1], ...r], (i * 6 + j) * 7));
      }
      this.wb ??= gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.wb);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      this.wn = f.n;
    }
    const { p, u, a } = this.wp;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uC, c);
    gl.uniform3f(u.uB, 150, 46, 110);
    gl.uniform3fv(u.uV, f.v);
    gl.uniform1f(u.uT, (t % 900) + (f.off ?? 0));
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform3f(u.uS, f.w, f.l, f.snow ? 1 : 0);
    gl.uniform3fv(u.uRt, this.rt);
    gl.uniform3fv(u.uUp, this.up);
    gl.uniform4fv(u.uCol, f.col);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wb);
    this.on(a, [3, 4]);
    gl.drawArrays(gl.TRIANGLES, 0, f.n * 6);
    this.off();
  }
}

const CORN: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
