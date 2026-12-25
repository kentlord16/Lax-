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
uniform sampler2D uNz; uniform vec3 uAmb;
varying vec4 vU; varying vec4 vC; varying float vH;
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
  } else if (k < 3.5) add = 0.0;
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
    float f = (1.0 - pow(u, 1.6)) * 1.15 - w * (0.95 + u * 1.5) + (n - 0.5) * (0.7 + 2.0 * u);
    float h = clamp(f * 1.15, 0.0, 1.0);
    a *= smoothstep(0.02, 0.3, f) * (1.0 - smoothstep(0.86, 1.0, w)) * smoothstep(0.0, 0.1, u - q.y * q.y * 0.07);
    vec3 o = mix(vec3(0.3, 0.02, 0.0), vec3(1.7, 0.34, 0.015), smoothstep(0.0, 0.42, h));
    c = mix(o, vec3(3.0, 1.75, 0.42), smoothstep(0.42, 1.0, h)) * vC.g;
    add = 0.45;
  } else {
    a *= 1.0 - smoothstep(0.86, 1.0, r2);
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r2)));
    c = c * (0.35 + uAmb * 0.55) * (0.62 + 0.5 * max(0.0, dot(n, vec3(-0.4, 0.75, 0.5)))) + 1.1 * pow(max(0.0, dot(n, normalize(vec3(-0.35, 0.6, 0.75)))), 26.0);
    add = 0.0;
  }
  if (a < 0.003) discard;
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
    this.pr = prog(VS, FS, ['uVP', 'uNz', 'uAmb'], ['aP', 'aU', 'aC']);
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

  /** A scrap of paper: a little rectangle at any angle at all. */
  paper(p: V3, ax: V3, ay: V3, c: V3, a: number) {
    if (this.q >= MAXQ) return;
    let o = this.q++ * 4 * ST;
    for (const [u, w] of CORN) {
      this.vert(o, p[0] + ax[0] * u + ay[0] * w, p[1] + ax[1] * u + ay[1] * w, p[2] + ax[2] * u + ay[2] * w, u, w, PAPER, 0, c, a);
      o += ST;
    }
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

  draw(vp: M4, amb: V3, noise: WebGLTexture) {
    if (!this.q) return;
    const gl = this.gl;
    const { p, u, a } = this.pr;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uAmb, amb);
    gl.uniform1i(u.uNz, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, noise);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    this.on(a, [3, 4, 4]);
    gl.drawElements(gl.TRIANGLES, this.q * 6, gl.UNSIGNED_SHORT, 0);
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
