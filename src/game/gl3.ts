// A very small WebGL layer: one shader, CPU-built triangle batches, planar shadows.
// Everything in the 3D view goes through here so the game ships no 3D library.

export type V3 = [number, number, number];
export type RGBA = [number, number, number, number];

const FL = 13; // floats per vertex: pos3 normal3 uv2 colour4 flag1

// flags: 0 lit, 1 unlit, 2 unlit and no fog (sky), 10+ lit and bobbing with the crowd
export const LIT = 0;
export const UNLIT = 1;
export const SKY = 2;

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
  vert(p: V3, n: V3, u: number, w: number, c: RGBA, flag = 0): number {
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

// ---------------------------------------------------------------- GL

const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec2 aU; attribute vec4 aC; attribute float aF;
uniform mat4 uVP; uniform mat4 uSh; uniform float uShadow; uniform float uT; uniform float uHype;
varying vec3 vN; varying vec2 vU; varying vec4 vC; varying float vF; varying float vD; varying vec3 vW;
void main(){
  vec3 p = aP;
  if (aF >= 10.0) p.y += abs(sin(uT * 9.0 + aF * 7.3)) * uHype * 0.9;
  vec4 w = vec4(p, 1.0);
  if (uShadow > 0.5) w = uSh * w;
  gl_Position = uVP * w;
  vN = aN; vU = aU; vC = aC; vF = aF; vD = gl_Position.w; vW = w.xyz;
}`;
const FS = `
precision mediump float;
uniform sampler2D uTex; uniform float uUseTex; uniform vec3 uL; uniform vec3 uAmb; uniform vec3 uSun;
uniform vec3 uFog; uniform vec2 uFogR; uniform float uShF; uniform float uShA; uniform vec3 uEye; uniform float uRim;
uniform float uRef; uniform float uA;
varying vec3 vN; varying vec2 vU; varying vec4 vC; varying float vF; varying float vD; varying vec3 vW;
void main(){
  if (uShF > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, uShA); return; }
  vec4 c = vC;
  if (uUseTex > 0.5 && vU.x > 1.5) { vec4 t = texture2D(uTex, vU - vec2(2.0, 0.0)); c.rgb = mix(c.rgb, t.rgb, t.a); }
  else if (uUseTex > 0.5 && vU.x > -0.5) { vec4 t = texture2D(uTex, vU); if (t.a < 0.08) discard; c *= t; }
  vec3 col = c.rgb;
  if (vF < 0.5 || vF >= 10.0) {
    vec3 n = normalize(vN);
    float nl = dot(n, uL);
    float d = max(nl, 0.0);
    float wrap = nl * 0.5 + 0.5;
    vec3 base = col;
    col *= uAmb * (0.7 + 0.3 * n.y) + uSun * (d * 0.8 + wrap * wrap * 0.3);
    if (n.y > 0.97 && vW.y < 0.08) {
      // sealed concrete: a broad soft sheen toward the lamps
      vec3 ve = normalize(uEye - vW);
      float h = max(dot(n, normalize(ve + uL)), 0.0);
      col += uSun * (pow(h, 14.0) * 0.14 + pow(h, 90.0) * 0.08);
    }
    if (uRim > 0.0) {
      vec3 vd = normalize(uEye - vW);
      float r = pow(1.0 - max(dot(n, vd), 0.0), 3.0);
      col += base * r * uRim * 0.45 * (uAmb + uSun);
      col += pow(max(dot(n, normalize(vd + uL)), 0.0), 28.0) * uRim * 0.16 * uSun;
    }
  }
  if (vF < 1.5 || vF >= 10.0) col = mix(col, uFog, clamp((vD - uFogR.x) / (uFogR.y - uFogR.x), 0.0, 1.0));
  if (uRef > 0.5) {
    // mirrored under the floor: strongest at the feet, gone by the shoulders
    float f = clamp(1.0 + vW.y / 6.5, 0.0, 1.0);
    if (f < 0.02) discard;
    gl_FragColor = vec4(col * 0.92, f);
    return;
  }
  gl_FragColor = vec4(col, c.a * uA);
}`;

export interface Batch {
  vb: WebGLBuffer;
  ib: WebGLBuffer;
  n: number;
  tex: WebGLTexture | null;
}

export class GL3 {
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private att: number[] = [];
  private aniso: any;
  private white: WebGLTexture;
  W = 1;
  H = 1;

  constructor(public canvas: HTMLCanvasElement, alpha = false) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha, stencil: true, depth: true, powerPreference: 'high-performance' }) as WebGLRenderingContext | null;
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    const sh = (t: number, src: string) => {
      const s = gl.createShader(t)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    this.prog = p;
    gl.useProgram(p);
    for (const n of ['uVP', 'uSh', 'uShadow', 'uT', 'uHype', 'uTex', 'uUseTex', 'uShF', 'uEye', 'uRim', 'uL', 'uAmb', 'uSun', 'uFog', 'uFogR', 'uShA', 'uRef', 'uA']) this.loc[n] = gl.getUniformLocation(p, n);
    this.att = ['aP', 'aN', 'aU', 'aC', 'aF'].map((n) => gl.getAttribLocation(p, n));
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.white = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  }

  resize(w: number, h: number, dpr: number) {
    this.W = Math.round(w * dpr);
    this.H = Math.round(h * dpr);
    if (this.canvas.width !== this.W || this.canvas.height !== this.H) {
      this.canvas.width = this.W;
      this.canvas.height = this.H;
    }
  }

  /** Power-of-two canvas -> mipmapped texture. */
  texture(src: HTMLCanvasElement, repeat = false): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
    return t;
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

  begin(vp: M4, o: { L: V3; amb: V3; sun: V3; fog: V3; fogR: [number, number]; t: number; hype: number; clear: V3; eye: V3; clearA?: number }) {
    const gl = this.gl;
    const u = this.loc;
    gl.viewport(0, 0, this.W, this.H);
    gl.clearColor(o.clear[0], o.clear[1], o.clear[2], o.clearA ?? 1);
    gl.clearStencil(0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uL, o.L);
    gl.uniform3fv(u.uAmb, o.amb);
    gl.uniform3fv(u.uSun, o.sun);
    gl.uniform3fv(u.uFog, o.fog);
    gl.uniform2fv(u.uFogR, o.fogR);
    gl.uniform1f(u.uT, o.t);
    gl.uniform1f(u.uHype, o.hype);
    gl.uniform1f(u.uShadow, 0);
    gl.uniform3fv(u.uEye, o.eye);
    gl.uniform1f(u.uRim, 0);
    gl.uniform1f(u.uShF, 0);
    gl.uniform1f(u.uRef, 0);
    gl.uniform1f(u.uA, 1);
    gl.uniform1i(u.uTex, 0);
    // flatten along the light onto the floor
    const h = 0.04;
    const L = o.L;
    const m = new Float32Array([1, 0, 0, 0, -L[0] / L[1], 0, -L[2] / L[1], 0, 0, 0, 1, 0, (L[0] / L[1]) * h, h, (L[2] / L[1]) * h, 1]);
    this.shM = m;
    gl.uniformMatrix4fv(u.uSh, false, m);
  }

  private shM: M4 = new Float32Array(16);

  /**
   * A polished floor: the floor, then whatever is in `objs` mirrored under it, then the floor again
   * over that at (1 - k), so a k-strength reflection shows through. Clipped to where the floor shows.
   */
  glossFloor(floor: Batch, objs: Batch[], k: number) {
    const gl = this.gl;
    const u = this.loc;
    // 1: the floor as usual, marking where it shows
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 2, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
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
    // 3: the mirror images
    gl.uniformMatrix4fv(u.uSh, false, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
    gl.uniform1f(u.uShadow, 1);
    gl.uniform1f(u.uRef, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const b of objs) {
      if (!b.n) continue;
      this.bind(b);
      gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.uniform1f(u.uRef, 0);
    gl.uniform1f(u.uShadow, 0);
    gl.uniformMatrix4fv(u.uSh, false, this.shM);
    gl.disable(gl.STENCIL_TEST);
    // 4: the floor over them, mostly solid, putting its depth back
    this.bind(floor);
    gl.uniform1f(u.uA, 1 - k);
    gl.drawElements(gl.TRIANGLES, floor.n, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(u.uA, 1);
    gl.disable(gl.BLEND);
  }

  /** Rim light and a little shine, for the players. */
  rim(v: number) {
    this.gl.uniform1f(this.loc.uRim, v);
  }

  private bind(b: Batch) {
    const gl = this.gl;
    const a = this.att;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib);
    const st = FL * 4;
    const sizes = [3, 3, 2, 4, 1];
    let off = 0;
    for (let i = 0; i < 5; i++) {
      if (a[i] >= 0) {
        gl.enableVertexAttribArray(a[i]);
        gl.vertexAttribPointer(a[i], sizes[i], gl.FLOAT, false, st, off);
      }
      off += sizes[i] * 4;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.tex || this.white);
    gl.uniform1f(this.loc.uUseTex, b.tex ? 1 : 0);
  }

  /** `inside` hides faces seen from behind, so walls vanish when the camera is outside them. */
  draw(b: Batch, blend = false, inside = false) {
    if (!b.n) return;
    const gl = this.gl;
    this.bind(b);
    if (inside) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
    }
    if (blend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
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

  /** Draw a batch squashed onto the floor as one even shadow. */
  shadow(b: Batch, alpha: number) {
    if (!b.n) return;
    const gl = this.gl;
    this.bind(b);
    gl.uniform1f(this.loc.uShadow, 1);
    gl.uniform1f(this.loc.uShF, 1);
    gl.uniform1f(this.loc.uShA, alpha);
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
    gl.uniform1f(this.loc.uShadow, 0);
    gl.uniform1f(this.loc.uShF, 0);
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
  } catch {
    failed = true;
    document.getElementById('game3d')?.remove();
    return null;
  }
}
