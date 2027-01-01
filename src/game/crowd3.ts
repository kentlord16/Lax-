// The people in the stands. Half a dozen fans built in Blender (tools/blender/crowd.py -> public/models/crowd.bin),
// each one mesh in two positions: sat on the bleachers, and up with his arms in the air. The card slides everybody
// between the two. How loud it has to get before a man's out of his seat is his own, and each crew's people only get up
// for their crew, so a goal lifts one end of the place while the other sits on its hands. WebGL2 only; without it the
// scene bakes simple figures into the bleachers instead.
import type { M4, RGBA, V3 } from './gl3';

interface Mesh {
  name: string;
  nv: number;
  ni: number;
  /** Neck sat (x, y) and stood (x, y): what the head turns about. */
  piv: number[];
  v: Uint8Array;
  i: Uint16Array;
}
export type CrowdPack = Record<string, Mesh>;

const ST = 24; // bytes a point, laid out in tools/blender/crowd.py
const IST = 52; // bytes a fan
/** Hoodie, parka, jersey, big fella, foam finger, sign. */
export const KINDS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export interface Fan {
  /** Where he's stood, in GL coordinates, and which way he's facing there. */
  at: V3;
  f: [number, number];
  k: number;
  kind: number;
  /** 0 and 1 belong to a crew; 2 came for the game. */
  side: 0 | 1 | 2;
  /** How loud it has to be before he's up, 0..1. */
  nerve: number;
  ph: number;
  /** Top, skin, trousers, hair or hat, the other colour. */
  col: [RGBA, RGBA, RGBA, RGBA, RGBA];
  /** Which stretch of the stands he's in: each is drawn, or not, as one. */
  sec: number;
  /** What's on his sign. */
  sign?: number;
  /** Sat on something he can't get up off: a car, a box, the edge of a loft. */
  still?: boolean;
}

async function load(url: string): Promise<CrowdPack | null> {
  const r = await fetch(url);
  if (!r.ok) return null;
  const buf = await r.arrayBuffer();
  if (new DataView(buf).getUint32(0, false) !== 0x43525744) return null; // 'CRWD'
  const z = new Blob([new Uint8Array(buf, 4)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(z).arrayBuffer());
  const n = new DataView(raw.buffer).getUint32(0, true);
  const out: CrowdPack = {};
  let o = 4 + n;
  for (const m of JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))) as Omit<Mesh, 'v' | 'i'>[]) {
    const v = new Uint8Array(m.nv * ST);
    for (let c = 0; c < ST; c++) for (let k = 0, q = o + c * m.nv; k < m.nv; k++) v[k * ST + c] = raw[q + k];
    const b = o + m.nv * ST;
    const i = new Uint16Array(m.ni);
    for (let k = 0; k < m.ni; k++) i[k] = raw[b + k] + (raw[b + m.ni + k] << 8);
    o = b + m.ni * 2;
    out[m.name] = { ...m, v, i };
  }
  return out;
}

let got: Promise<CrowdPack | null> | null = null;
let have: CrowdPack | null = null;
export const peekCrowd = () => have;
/** The fans, fetched once. Null where they can't be had. */
export function getCrowd(): Promise<CrowdPack | null> {
  if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
  return (got ??= load('models/crowd.bin')
    .catch(() => null)
    .then((p) => (have = p)));
}

// ---------------------------------------------------------------- shader

export const CROWD_ATTR = ['aA', 'aB', 'aNA', 'aNB', 'aM', 'aS', 'iA', 'iB', 'iC0', 'iC1', 'iC2', 'iC3', 'iC4'];
export const CROWD_UNI = ['uUp', 'uPv', 'uBall', 'uWave', 'uFlag', 'uHd'];
export const CROWD_VS = `
in vec3 aA; in vec3 aB; in vec3 aNA; in vec3 aNB; in vec4 aM; in vec2 aS;
in vec4 iA; in vec4 iB; in vec4 iC0; in vec4 iC1; in vec4 iC2; in vec4 iC3; in vec4 iC4;
uniform mat4 uVP; uniform float uT; uniform vec3 uEye;
uniform vec4 uUp; uniform vec4 uPv; uniform vec4 uBall; uniform vec2 uWave; uniform float uFlag; uniform float uHd;
out vec3 vN; out vec2 vU; out vec4 vC; out float vF; out float vD; out vec3 vW; out float vO;
void main(){
  float side = floor(iB.w), nerve = iB.w - side, can = 1.0;
  if (side > 3.5) { side -= 4.0; can = 0.0; }
  float loud = side < 0.5 ? uUp.x : side < 1.5 ? uUp.y : uUp.z;
  float up = smoothstep(nerve, nerve + 0.2, loud * 1.2);
  if (uWave.y > 0.0) {
    // the wave, going round the place
    float a = abs(fract(atan(iA.z * 2.0, iA.x) / 6.28319 - uWave.x + 0.5) - 0.5);
    up = max(up, smoothstep(0.08, 0.02, a) * uWave.y);
  }
  up *= can;
  float beat = uT * (6.0 + nerve * 3.0) + iA.w;
  int z = int(aM.x + 0.5);
  vec3 p; vec3 n; float ao; vec2 f = iB.xy;
  if (uFlag > 0.5) {
    // swung side to side off a pole, the cloth running out behind it
    float u = aM.z / 255.0, go = 0.3 + 0.7 * loud;
    p = aA / 2048.0;
    float w = uT * (4.0 + 4.0 * go) - u * 5.0 + iA.w;
    float sw = sin(uT * (0.8 + 1.4 * go) + iA.w);
    p.x += u * sin(w) * (0.35 + 0.35 * go);
    p.y -= u * u * (0.9 - 0.7 * go) + u * 0.12 * sin(w * 0.7);
    n = z == 5 ? aNA : normalize(vec3(1.0, 0.0, -cos(w) * (0.35 + 0.35 * go)));
    float a = sw * (0.12 + 0.42 * go), c = cos(a), s = sin(a);
    p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
    ao = 1.0;
  } else {
    float k = up * (0.91 + 0.09 * sin(beat * 1.3));
    p = mix(aA, aB, k) / 2048.0; n = normalize(mix(aNA, aNB, k)); ao = mix(aS.x, aS.y, k);
    // heads follow the ball (and are as big as everybody else's tonight)
    vec2 d = uBall.xz - iA.xz;
    float hw = aM.y / 255.0, yaw = clamp(atan(dot(d, vec2(-f.y, f.x)), dot(d, f)), -1.2, 1.2) * hw * uBall.w;
    float c = cos(yaw), s = sin(yaw);
    vec3 pv = vec3(mix(uPv.xy, uPv.zw, k), 0.0), q = (p - pv) * (1.0 + (uHd - 1.0) * hw);
    p = pv + vec3(q.x * c - q.z * s, q.y, q.x * s + q.z * c); n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c);
    // nobody's ever quite still, and nobody who's up keeps his feet on the ground
    p.z += p.y * (0.012 * sin(uT * 0.9 + iA.w * 5.0) + up * 0.024 * sin(beat * 0.5));
    p.y += up * (0.15 + 0.85 * loud) * abs(sin(beat)) * 0.62;
    // packed in: the light doesn't get down between the rows
    ao *= mix(0.5, 1.0, smoothstep(0.0, 3.6, p.y));
  }
  vec3 w = iA.xyz + iB.z * vec3(f.x * p.x - f.y * p.z, p.y, f.y * p.x + f.x * p.z);
  vN = vec3(f.x * n.x - f.y * n.z, n.y, f.y * n.x + f.x * n.z);
  if (uFlag > 0.5 && dot(vN, uEye - w) < 0.0) vN = -vN;
  vec4 c = z == 0 ? iC0 : z == 1 ? iC1 : z == 2 ? iC2 : z == 3 ? iC3 : z == 4 ? iC4 : z == 5 ? vec4(0.10, 0.10, 0.11, 1.0) : z == 6 ? vec4(1.0) : z == 7 ? vec4(0.05, 0.03, 0.03, 1.0) : mix(vec4(0.13, 0.09, 0.07, 1.0), vec4(0.40, 0.27, 0.16, 1.0), fract(iA.w * 3.7) * fract(iA.w * 9.1));
  float cell = floor(iC0.a * 255.0 + 0.5);
  vU = z == 6 ? (vec2(mod(cell, 4.0), floor(cell / 4.0)) + aM.zw / 255.0 * 0.98 + 0.01) * 0.25 : vec2(-1.0);
  vC = vec4(pow(c.rgb, vec3(2.2)), 1.0);
  vF = 10.0; vO = ao; vW = w;
  gl_Position = uVP * vec4(w, 1.0); vD = gl_Position.w;
}`;

type Uni = Record<string, WebGLUniformLocation | null>;

/** What the place is up to this frame. */
export interface Mood {
  /** Out of their seats: the first crew's people, the second's, everyone else. 0..1. */
  up: [number, number, number];
  /** Where they're all looking, and how hard. */
  ball: [number, number, number, number];
  /** How far round the wave has got (laps) and how big it is. */
  wave: [number, number];
  /** Head size. */
  head: number;
}

interface Part {
  near: WebGLVertexArrayObject;
  far: WebGLVertexArrayObject;
  nn: number;
  fn: number;
  n: number;
  piv: number[];
  flag: boolean;
  lo: V3;
  hi: V3;
}

/** Everyone in one arena. */
export class Crowd {
  private parts: Part[] = [];
  private bufs: WebGLBuffer[] = [];

  constructor(
    private g: WebGL2RenderingContext,
    pack: CrowdPack,
    fans: Fan[],
    flags: Fan[],
    /** Sixteen signs, four across. */
    public signs: WebGLTexture,
  ) {
    const buf = (t: number, d: ArrayBufferView<ArrayBuffer>) => {
      const b = g.createBuffer()!;
      g.bindBuffer(t, b);
      g.bufferData(t, d, g.STATIC_DRAW);
      this.bufs.push(b);
      return b;
    };
    g.bindVertexArray(null);
    const mesh: Record<string, { v: WebGLBuffer; i: WebGLBuffer }> = {};
    for (const k in pack) mesh[k] = { v: buf(g.ARRAY_BUFFER, pack[k].v as Uint8Array<ArrayBuffer>), i: buf(g.ELEMENT_ARRAY_BUFFER, pack[k].i as Uint16Array<ArrayBuffer>) };
    // everyone in one buffer, those drawn together next to each other (in no order past that, so any share of them is
    // spread over the seats)
    const key = (f: Fan) => f.sec * 8 + f.kind;
    const all = [...fans].sort((a, b) => key(a) - key(b) || a.ph - b.ph).concat(flags);
    const raw = new ArrayBuffer(all.length * IST);
    const F = new Float32Array(raw);
    const U = new Uint8Array(raw);
    all.forEach((q, i) => {
      F.set([...q.at, q.ph, q.f[0], q.f[1], q.k, q.side + (q.still ? 4 : 0) + Math.min(0.98, Math.max(0, q.nerve))], (i * IST) / 4);
      q.col.forEach((c, j) => U.set([c[0] * 255, c[1] * 255, c[2] * 255, j ? 255 : q.sign || 0], i * IST + 32 + j * 4));
    });
    const ib = buf(g.ARRAY_BUFFER, F);
    const vao = (nm: string, from: number) => {
      const a = g.createVertexArray()!;
      g.bindVertexArray(a);
      g.bindBuffer(g.ARRAY_BUFFER, mesh[nm].v);
      const at = (i: number, n: number, type: number, norm: boolean, off: number, st: number, each = 0) => {
        g.enableVertexAttribArray(i);
        g.vertexAttribPointer(i, n, type, norm, st, off);
        if (each) g.vertexAttribDivisor(i, 1);
      };
      at(0, 3, g.SHORT, false, 0, ST);
      at(1, 3, g.SHORT, false, 6, ST);
      at(2, 3, g.BYTE, true, 12, ST);
      at(3, 3, g.BYTE, true, 15, ST);
      at(4, 4, g.UNSIGNED_BYTE, false, 18, ST);
      at(5, 2, g.UNSIGNED_BYTE, true, 22, ST);
      g.bindBuffer(g.ARRAY_BUFFER, ib);
      const o = from * IST;
      at(6, 4, g.FLOAT, false, o, IST, 1);
      at(7, 4, g.FLOAT, false, o + 16, IST, 1);
      for (let c = 0; c < 5; c++) at(8 + c, 4, g.UNSIGNED_BYTE, true, o + 32 + c * 4, IST, 1);
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, mesh[nm].i);
      return a;
    };
    for (let i = 0; i < all.length; ) {
      const flag = i >= fans.length;
      let j = i + 1;
      while (j < all.length && (flag || (j < fans.length && key(all[j]) === key(all[i])))) j++;
      const lo: V3 = [1e9, 1e9, 1e9];
      const hi: V3 = [-1e9, -1e9, -1e9];
      for (let q = i; q < j; q++)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], all[q].at[c] - (c === 1 ? 0 : 4));
          hi[c] = Math.max(hi[c], all[q].at[c] + (c === 1 ? 14 : 4));
        }
      const nm = flag ? 'flag' : KINDS[all[i].kind];
      const fr = flag ? 'flag' : nm + '-';
      if (pack[nm] && pack[fr]) this.parts.push({ near: vao(nm, i), far: vao(fr, i), nn: pack[nm].ni, fn: pack[fr].ni, n: j - i, piv: pack[nm].piv, flag, lo, hi });
      i = j;
    }
    g.bindVertexArray(null);
  }

  /** How many instanced draws the last frame took, for the profiler. */
  drew = 0;

  draw(u: Uni, m: Mood, vp: M4, eye: V3, q: number) {
    const g = this.g;
    g.uniform4f(u.uUp, m.up[0], m.up[1], m.up[2], 0);
    g.uniform4fv(u.uBall, m.ball);
    g.uniform2fv(u.uWave, m.wave);
    g.uniform1f(u.uHd, m.head);
    this.drew = 0;
    let flag = false;
    g.uniform1f(u.uFlag, 0);
    for (const p of this.parts) {
      if (!seen(vp, p.lo, p.hi)) continue;
      if (p.flag !== flag) g.uniform1f(u.uFlag, (flag = p.flag) ? 1 : 0);
      // the full cut only for the stretch of seats right by the camera
      let d = 0;
      for (let c = 0; c < 3; c++) d += Math.max(p.lo[c] - eye[c], 0, eye[c] - p.hi[c]) ** 2;
      const near = q > 0 && d < (q > 1 ? 44 * 44 : 26 * 26);
      g.uniform4fv(u.uPv, p.piv);
      g.bindVertexArray(near ? p.near : p.far);
      // (an old phone gets a thinner crowd)
      g.drawElementsInstanced(g.TRIANGLES, near ? p.nn : p.fn, g.UNSIGNED_SHORT, 0, q > 0 || p.flag ? p.n : Math.ceil(p.n * 0.62));
      this.drew++;
    }
    g.bindVertexArray(null);
  }

  free() {
    for (const p of this.parts) {
      this.g.deleteVertexArray(p.near);
      this.g.deleteVertexArray(p.far);
    }
    for (const b of this.bufs) this.g.deleteBuffer(b);
    this.g.deleteTexture(this.signs);
    this.parts = [];
    this.bufs = [];
  }
}

/** Is any of this box in the picture? */
export function seen(m: M4, lo: V3, hi: V3): boolean {
  let out = 63;
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? hi[0] : lo[0];
    const y = i & 2 ? hi[1] : lo[1];
    const z = i & 4 ? hi[2] : lo[2];
    const X = m[0] * x + m[4] * y + m[8] * z + m[12];
    const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
    const Z = m[2] * x + m[6] * y + m[10] * z + m[14];
    const W = m[3] * x + m[7] * y + m[11] * z + m[15];
    out &= (X < -W ? 1 : 0) | (X > W ? 2 : 0) | (Y < -W ? 4 : 0) | (Y > W ? 8 : 0) | (Z < -W ? 16 : 0) | (Z > W ? 32 : 0);
  }
  return !out;
}

// ---------------------------------------------------------------- what's on the signs

/** How many signs there are for each crew's people, and for the ones who came for the game. */
export const SIGNS = [6, 6, 4];
/** Which one's the `n`th for somebody on that side: they're dealt out in turn, so no two near each other say the same. */
export const signFor = (side: 0 | 1 | 2, n: number) => (side === 2 ? 12 + (n % SIGNS[2]) : side + 2 * (n % SIGNS[side]));

/** Sixteen hand-drawn signs, four across: six for each crew and four from people who came for the game. */
export function signSheet(names: [string, string], stars: [string, string], cols: [[string, string], [string, string]], font: string, rnd: () => number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const pick = <T>(a: T[]) => a.splice(Math.floor(rnd() * a.length), 1)[0];
  const card = ['#f4f1e6', '#ffe14a', '#f4f1e6', '#d8b483', '#ffffff'];
  const crew = [
    ["LET'S GO|$", '$|RUN THIS', 'GO $ GO', '$|OR NOTHING', 'THIS IS|OUR BLOCK', 'LOUD FOR|$'],
    ['HIT|SOMEBODY', 'RIP IT!', 'NO MERCY', 'PUT IT IN|THE NET', 'SHOOT!|SHOOT!', 'WHO WANTS|SOME?'],
    ['MARRY ME|#', '# FOR|MAYOR', "THAT'S MY|BOY #", '#|IS A PROBLEM'],
  ];
  const all = ['I SKIPPED|WORK FOR THIS', 'HI MOM!', 'MY DOG|LOVES LAX', 'FREE|HUGS', 'HONK IF|YOU LAX', 'BOX IS|LIFE', 'IS THIS|THE LINE FOR|TACOS?'];
  for (let i = 0; i < 16; i++) {
    const t = i < 12 ? i % 2 : 2;
    const x = (i % 4) * 256;
    const y = (i >> 2) * 128;
    const say = t < 2 ? pick(crew[(i >> 1) % 3]).replace('$', names[t]).replace('#', stars[t]) : pick(all);
    const ink = t < 2 ? cols[t][0] : ['#1a1a1a', '#b3001e', '#16489a'][Math.floor(rnd() * 3)];
    g.fillStyle = card[Math.floor(rnd() * card.length)];
    g.fillRect(x, y, 256, 128);
    g.strokeStyle = t < 2 ? cols[t][1] : ink;
    g.lineWidth = 10;
    g.strokeRect(x + 7, y + 7, 242, 114);
    g.save();
    g.translate(x + 128, y + 66);
    g.rotate((rnd() - 0.5) * 0.08);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const ls = say.split('|');
    const h = ls.length > 2 ? 33 : ls.length > 1 ? 47 : 66;
    g.font = `${h}px ${font}`;
    g.lineJoin = 'round';
    ls.forEach((s, k) => {
      const ty = (k - (ls.length - 1) / 2) * h * 1.02;
      // a pale marker goes over twice in black to show up
      g.lineWidth = 7;
      g.strokeStyle = '#14151a';
      if (lum(ink) > 0.5) g.strokeText(s, 0, ty, 214);
      g.fillStyle = ink;
      g.fillText(s, 0, ty, 214);
    });
    g.restore();
  }
  return c;
}

function lum(c: string): number {
  const n = parseInt(c.slice(1, 7), 16);
  return (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
}
