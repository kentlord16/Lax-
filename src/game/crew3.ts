// The players on the GPU. Their meshes (public/models/crew.bin, built by tools/blender/crew.py) never leave the
// card: each frame every man is one row of a small float texture (bones, colours, how his cloth is swinging)
// and all the men who share a mesh go out in one instanced draw. WebGL2 only; without it the scene falls
// back to the procedural tube figure.

import type { V3 } from './gl3';
import { MASK_UV } from './maskart';
import { shared } from './packs';

/** Bones in a row, in the order the pack is weighted to. */
export const BONES = ['pel', 'spine', 'head', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'uarmL', 'uarmR', 'farmL', 'farmR', 'handL', 'handR', 'stick', 'capL', 'capR', 'slvL', 'slvR', 'cufL', 'cufR'] as const;
/** Colour slots in a row (tools/blender/crew.py paints the meshes with these numbers). */
export const C = {
  SKIN: 0, JER: 1, TRIM: 2, SHORTS: 3, SOCK: 4, SHOE: 5, SOLE: 6, GLOVE: 7, HELM: 8, CAGE: 9, PAD: 10, DARK: 11, LACE: 12, PLATE: 13,
  ARM: 14, THIRD: 15, HAIR: 16, EYE: 17, IRIS: 18, BROW: 19, LIPS: 20, BLACK: 21, HEAD: 22, STRING: 23, SHAFT: 24, TAPE: 25,
  FACE: 26, MOUTH: 27, TEETH: 28, WEAR1: 29, WEAR2: 30, LENS: 31,
} as const;
export const NB = BONES.length;
const PAL = NB * 3; // first colour texel
const KIT = PAL + 32; // first settings texel
export const ROW_W = KIT + 8;
export const ROW_N = 32;
const MAXI = 24;

/** Jersey designs, in the order the shader knows them. */
export const CUTS = ['Classic', 'Hoops', 'Sash', 'Halves', 'Chevron', 'Pins', 'Yoke', 'Fade', 'Camo', 'Bolt', 'Splat', 'Checks'] as const;
/** What they're called on the rack. */
export const CUT_NAMES = ['CLASSIC', 'HOOPS', 'THE SASH', 'HALVES', 'CHEVRON', 'PINSTRIPE', 'THE YOKE', 'FADEAWAY', 'STREET CAMO', 'LIGHTNING', 'PAINT SPLAT', 'CHECKERBOARD'];

/** What a man has on, past the colours. */
export const F = { GUARD: 1, KNEE_R: 2, KNEE_L: 4, INK_R: 8, INK_L: 16, BAND: 32, TIGHTS: 64, CAP: 128 } as const;

export interface Rig {
  order: string[];
  rest: Record<string, [V3, V3]>;
  restGk: Record<string, [V3, V3]>;
}

export interface CrewPack extends Rig {
  /** 32 bytes a vertex, laid out as the attributes below read them. */
  meshes: Record<string, { nv: number; ni: number; v: Uint8Array; i: Uint16Array }>;
  /** Normal + shade maps, RGBA. */
  px: Record<string, { s: number; d: Uint8Array }>;
}

/** Pull the three grey panels (normal x, normal y, shade) out of the packed picture into one RGBA map. */
async function decode(pic: Uint8Array<ArrayBuffer>, s: number): Promise<Uint8Array> {
  const bmp = await createImageBitmap(new Blob([pic], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s * 3;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const q = g.getImageData(0, 0, s, s * 3).data;
  const d = new Uint8Array(s * s * 4);
  const N = s * s;
  for (let i = 0; i < N; i++) {
    d[i * 4] = q[i * 4];
    d[i * 4 + 1] = q[(N + i) * 4];
    d[i * 4 + 2] = q[(2 * N + i) * 4];
    d[i * 4 + 3] = 255;
  }
  return d;
}

async function unpack(buf: ArrayBuffer): Promise<CrewPack | null> {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x43524557) return null; // 'CREW'
  const ml = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, ml)));
  // (some other version's men: the plain bodies, sooner than nobody at all)
  if (String(meta.order) !== String(BONES)) return null;
  const zn = dv.getUint32(8 + ml, true);
  const z = new Blob([new Uint8Array(buf, 12 + ml, zn)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(z).arrayBuffer());
  const p: CrewPack = { order: meta.order, rest: meta.bones, restGk: meta.bonesGk, meshes: {}, px: {} };
  for (const { name, nv, ni, o } of meta.meshes as { name: string; nv: number; ni: number; o: number }[]) {
    // packed as byte planes, which squeeze far better than whole records
    const v = new Uint8Array(nv * 32);
    for (let c = 0; c < 32; c++) for (let k = 0, q = o + c * nv; k < nv; k++) v[k * 32 + c] = raw[q + k];
    const i = new Uint16Array(ni);
    const b = o + nv * 32;
    for (let k = 0, at = 0; k < ni; k++) i[k] = at = (at + raw[b + k] + (raw[b + ni + k] << 8)) & 65535;
    p.meshes[name] = { nv, ni, v, i };
  }
  const pics = 12 + ml + zn;
  await Promise.all((meta.maps as { name: string; o: number; n: number; s: number }[]).map(async (m) => (p.px[m.name] = { s: m.s, d: await decode(new Uint8Array(buf, pics + m.o, m.n), m.s) })));
  return p;
}

const men = shared('crew', unpack);
/** One shared download for every match and portrait. */
export const getCrew = men.get;
export const peekCrew = men.now;

// ---------------------------------------------------------------- shaders

const MAT = [5, 6, 6, 6, 6, 0, 0, 6, 4, 3, 6, 0, 6, 0, 6, 6, 0, 4, 4, 0, 5, 0, 4, 0, 4, 0, 5, 0, 4, 6, 6, 4];
/** Meshes of a head are sculpted with the mouth this far open, and a full tangent slot moves a point this many feet. */
const AJAR = 0.35;
const JAW = 0.15;

/** White kit takes this much less light than it should, or the folds in it burn away; everything else is left alone. */
const PALE = `vec3 kept(vec3 c){ c = pow(c, vec3(2.2)) * 0.84; return c * (1.0 - 0.2 * smoothstep(0.4, 0.84, min(c.r, min(c.g, c.b)))); }`;

const SKINNING = `
uniform highp sampler2D uPl; uniform float uRw[${MAXI}]; uniform float uT;
vec4 m0, m1, m2;
void bones(int r, vec4 b, vec4 w){
  ivec4 i = ivec4(b + 0.5) * 3;
  m0 = texelFetch(uPl, ivec2(i.x, r), 0) * w.x; m1 = texelFetch(uPl, ivec2(i.x + 1, r), 0) * w.x; m2 = texelFetch(uPl, ivec2(i.x + 2, r), 0) * w.x;
  if (w.y > 0.0) { m0 += texelFetch(uPl, ivec2(i.y, r), 0) * w.y; m1 += texelFetch(uPl, ivec2(i.y + 1, r), 0) * w.y; m2 += texelFetch(uPl, ivec2(i.y + 2, r), 0) * w.y; }
  if (w.z > 0.0) { m0 += texelFetch(uPl, ivec2(i.z, r), 0) * w.z; m1 += texelFetch(uPl, ivec2(i.z + 1, r), 0) * w.z; m2 += texelFetch(uPl, ivec2(i.z + 2, r), 0) * w.z; }
  if (w.w > 0.0) { m0 += texelFetch(uPl, ivec2(i.w, r), 0) * w.w; m1 += texelFetch(uPl, ivec2(i.w + 1, r), 0) * w.w; m2 += texelFetch(uPl, ivec2(i.w + 2, r), 0) * w.w; }
}
/** How much further off than it is a point counts as being (feet): what has a shirt over it must never show in front of it. */
float under;
/** Where a point sits before the bones move it. Bare heads keep in the tangent slot which way each point goes as he opens his mouth;
    an arm and the top of the pad on it are thinner up inside the sleeve, or they'd come out through the cloth in front of his armpit. */
vec3 still(int r, vec3 q, vec4 t, float cd){
  int part = int(cd + 0.5) >> 5;
  under = 0.0;
  if (part == 4) under = 0.1 * smoothstep(2.6, 2.95, q.y);
  else if (part == 7) {
    vec3 s = vec3(0.0, 5.41, q.z < 0.0 ? -0.83 : 0.83), d = vec3(-0.0303, -0.8655, q.z < 0.0 ? -0.5000 : 0.5000);
    float l = dot(q - s, d);
    under = 0.1 - 0.1 * smoothstep(0.8, 0.98, l);
    q = mix(s + d * l, q, 0.2 + 0.8 * smoothstep(0.7, 0.98, l));
  }
  return abs(t.w) > 0.4 ? q : q + t.xyz * ${JAW} * (texelFetch(uPl, ivec2(${KIT + 5}, r), 0).x - ${AJAR});
}
vec3 posed(int r, vec3 q, float loose){
  vec4 p = vec4(q, 1.0);
  vec3 w = vec3(dot(m0, p), dot(m1, p), dot(m2, p));
  if (loose > 0.0) {
    // hems and cuffs trail the body and ripple as he runs
    vec4 s = texelFetch(uPl, ivec2(${KIT + 2}, r), 0);
    w += (s.xyz + s.w * vec3(sin(uT * 12.0 + q.y * 6.0 + q.z * 3.0 + float(r)), 0.3 * sin(uT * 15.0 + q.z * 7.0), cos(uT * 10.0 + q.x * 7.0 + q.y * 4.0))) * loose;
  }
  return w;
}
/** Everybody's mesh has arm pads: on whoever isn't wearing any they're put where nothing's drawn. */
vec4 seen(int r, float cd, vec4 p){
  return int(cd + 0.5) % 32 == ${C.ARM} && (int(texelFetch(uPl, ivec2(${KIT}, r), 0).w + 0.5) & ${F.GUARD}) == 0 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
}`;

export const CREW_VS = `
in vec3 aP; in vec2 aLO; in vec3 aN; in float aCd; in vec4 aT; in vec4 aB; in vec4 aW; in vec2 aM; in vec2 aAB;
uniform mat4 uVP; uniform mat4 uSh; uniform float uShadow;
const float MAT[32] = float[32](${MAT.map((m) => m.toFixed(1)).join(', ')});
out vec3 vN; out vec4 vC; out float vF; out float vD; out vec3 vW; out float vO; out vec2 vMU; out vec2 vAB; out vec4 vTg; out vec3 vRs; flat out int vRow; flat out int vCd;
${PALE}
${SKINNING}
void main(){
  int r = int(uRw[gl_InstanceID] + 0.5);
  bones(r, aB, aW);
  vec3 w = posed(r, still(r, aP / 2048.0, aT, aCd), aLO.x);
  int cd = int(aCd + 0.5);
  int z = cd & 31;
  vN = vec3(dot(m0.xyz, aN), dot(m1.xyz, aN), dot(m2.xyz, aN));
  vTg = vec4(dot(m0.xyz, aT.xyz), dot(m1.xyz, aT.xyz), dot(m2.xyz, aT.xyz), abs(aT.w) < 0.5 ? 0.0 : sign(aT.w));
  vec4 c = texelFetch(uPl, ivec2(${PAL} + z, r), 0);
  vC = vec4(kept(c.rgb), texelFetch(uPl, ivec2(${KIT + 3}, r), 0).x);
  vF = MAT[z];
  // a touch of shade toward the feet, so bodies don't look pasted on
  vO = aLO.y * (0.62 + 0.38 * sqrt(clamp(w.y / 7.4, 0.0, 1.0)));
  vMU = aM; vAB = aAB / 4096.0; vRs = aP / 2048.0; vRow = r; vCd = cd;
  vec4 ww = vec4(w, 1.0);
  if (uShadow > 0.5) ww = uSh * ww;
  gl_Position = uVP * ww;
  vD = gl_Position.w; vW = ww.xyz;
  gl_Position.z += 4.0 * under / max(vD, 1.0);
  gl_Position = seen(r, aCd, gl_Position);
}`;

export const CREW_DVS = `
in vec3 aP; in vec2 aLO; in vec3 aN; in float aCd; in vec4 aT; in vec4 aB; in vec4 aW;
uniform mat4 uVP;
${SKINNING}
void main(){
  int r = int(uRw[gl_InstanceID] + 0.5);
  bones(r, aB, aW);
  gl_Position = seen(r, aCd, uVP * vec4(posed(r, still(r, aP / 2048.0, aT, aCd), aLO.x), 1.0));
}`;

/** Goes in front of the main fragment shader's body: kit designs drawn from where on the cloth a point is. */
export const CREW_FS = `
uniform highp sampler2D uPl; uniform sampler2D uMap; uniform sampler2D uInk; uniform sampler2D uMk; uniform float uGk;
${MASK_UV}
${PALE}
in vec2 vMU; in vec2 vAB; in vec4 vTg; in vec3 vRs; flat in int vRow; flat in int vCd;
vec3 pal(int i){ return kept(texelFetch(uPl, ivec2(${PAL} + i, vRow), 0).rgb); }
vec4 kit(int i){ return texelFetch(uPl, ivec2(${KIT} + i, vRow), 0); }
/** 1 inside (d under zero), 0 outside, one pixel of blend. */
float aa(float d){ return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
float band(float x, float c, float h){ return aa(abs(x - c) - h); }
vec3 camo(vec2 q, vec3 a, vec3 b){
  float n1 = texture(uNz, q * 0.12).b; float n2 = texture(uNz, q.yx * 0.17 + 0.31).b; float n3 = texture(uNz, q * 0.23 + 0.7).b;
  vec3 c = mix(a, mix(a, b, 0.55), aa(0.56 - n1));
  c = mix(c, a * 0.32, aa(0.60 - n2));
  return mix(c, b, aa(0.66 - n3));
}
vec4 stamp(vec2 p, vec4 r){
  // p runs 0..1 over the tile r (x, y, w, h)
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return vec4(0.0);
  return texture(uInk, r.xy + p * r.zw);
}
void jersey(int part, vec2 q, inout vec3 c){
  vec4 K = kit(0);
  int d = int(K.x + 0.5);
  vec3 c1 = c, c2 = pal(${C.TRIM}), c3 = pal(${C.THIRD});
  float hem = mix(3.22, 3.12, uGk);
  float wid = mix(1.0, 1.16, uGk);
  bool slv = part == 3;
  float left = slv && q.x > 2.0 ? 1.0 : 0.0;
  q.x -= left * 4.0;
  float az = abs(q.x);
  float cuff = mix(0.90, 1.74, uGk);
  // the top of the body where the sleeve is sewn on: its seam is drawn, not left to the triangles
  float cap = slv ? 1.0 : aa(0.775 * wid - az + 0.10 * (5.2 - q.y)) * aa(4.66 - q.y);
  if (d == 0) {
    if (slv) c = mix(c, c2, max(aa(cuff - q.y), band(q.y, cuff - 0.14, 0.035)));
    else { c = mix(c, c2, max(aa((0.66 + 0.30 * smoothstep(4.1, 4.8, q.y)) * wid - az) * (1.0 - cap), aa(q.y - hem - 0.13))); }
  } else if (d == 1) {
    if (slv) c = mix(c, c2, max(band(q.y, cuff - 0.34, 0.065), band(q.y, cuff - 0.10, 0.065)));
    else c = mix(c, c2, max(band(q.y, 3.98, 0.105), band(q.y, 3.60, 0.105)));
  } else if (d == 2) {
    if (slv) c = mix(c, c2, aa(cuff - q.y));
    else { float e = (q.y - 4.36 - q.x * 1.12) / 1.5; c = mix(c, c3, band(e, 0.0, 0.225)); c = mix(c, c2, band(e, 0.0, 0.18)); }
  } else if (d == 3) {
    c = slv ? (left > 0.5 ? c1 : c2) : mix(c1, c2, aa(-q.x));
    if (slv) c = mix(c, left > 0.5 ? c2 : c1, aa(cuff - q.y));
  } else if (d == 4) {
    if (slv) c = mix(c, c2, aa(cuff - q.y));
    else { float v = q.y + az * 0.62; c = mix(c, c2, max(band(v, 5.18, 0.10), band(v, 4.94, 0.045))); }
  } else if (d == 5) {
    c = mix(c, mix(c1, c2, 0.8), aa(abs(fract(q.x * (slv ? 7.0 : 5.5) + 0.5) - 0.5) - 0.055));
    if (slv) c = mix(c, c2, aa(cuff - q.y));
  } else if (d == 6) {
    if (slv) { c = c2; c = mix(c, c1, aa(cuff - q.y)); }
    else { float v = 5.02 - 0.16 * cos(q.x * 2.6) - q.y; c = mix(c, c3, aa(v - 0.05)); c = mix(c, c2, max(aa(v), cap)); }
  } else if (d == 7) {
    float f = slv ? smoothstep(0.25, cuff + 0.1, q.y) : smoothstep(4.75, hem, q.y);
    vec2 g = q * 11.0; g.x += 0.5 * mod(floor(g.y), 2.0);
    float dots = aa(length(fract(g) - 0.5) - f * 0.78);
    c = mix(c, c2, mix(dots, smoothstep(0.0, 1.0, f), smoothstep(0.25, 0.6, fwidth(g.x))));
  } else if (d == 8) {
    c = camo(q + (slv ? 3.0 + left * 2.0 : 0.0), c1, c2);
  } else if (d == 9) {
    if (slv) c = mix(c, c2, aa(cuff - q.y));
    else { float t = abs(fract(q.x * 1.5 + 0.25) - 0.5) * 2.0; float e = q.y + t * 0.30; c = mix(c, c3, band(e, 3.98, 0.135)); c = mix(c, c2, band(e, 3.98, 0.09)); }
  } else if (d == 10) {
    float n = texture(uNz, q * 0.15 + 0.13).b * 0.62 + texture(uNz, q * 0.55).b * 0.38;
    float k = slv ? 0.60 - 0.16 * q.y / cuff : 0.66 - 0.20 * smoothstep(hem + 0.9, hem, q.y) - 0.10 * smoothstep(5.0, 5.6, q.y);
    c = mix(c, c3, aa(k - 0.02 - n)); c = mix(c, c2, aa(k - n));
  } else {
    vec2 g = q * 6.4; float ck = mod(floor(g.x) + floor(g.y), 2.0);
    float zone = slv ? aa(cuff - 0.04 - q.y) : aa(q.y - hem - 0.46);
    c = mix(c, mix(c2, ck > 0.5 ? c1 : c2, 1.0 - smoothstep(0.4, 1.0, fwidth(g.x))), zone);
  }
  // hem stitching
  float st = slv ? cuff + 0.085 - q.y : q.y - hem - 0.05;
  if (fwidth(st) < 0.02) c *= 1.0 - 0.35 * band(st, 0.0, 0.006);
  // the captain's armband: gold with a C on it, where the number would be on his left
  bool arm = slv && left > 0.5 && (int(K.w + 0.5) & ${F.CAP}) != 0;
  if (arm) {
    float e = abs(q.y - cuff * 0.5) - 0.185;
    float lit = 0.80 + 0.30 * smoothstep(0.5, 0.0, az);
    c = mix(c, vec3(0.010), aa(e - 0.030));
    c = mix(c, vec3(0.94, 0.56, 0.035) * lit, aa(e));
    vec2 g = (q - vec2(0.0, cuff * 0.5)) / 0.130;
    c = mix(c, vec3(0.012), aa(max(abs(length(g * vec2(1.12, 0.92)) - 0.80) - 0.25, min(g.x - 0.18, 0.34 - abs(g.y)))));
  }
  // names and numbers
  vec4 ink = vec4(0.0);
  vec4 num = vec4(K.y, K.z, 0.25, 0.1875);
  vec4 I = kit(4);
  if (arm) {}
  else if (slv) ink = stamp(vec2(0.5 + q.x / 0.56, 0.5 + (q.y - mix(0.44, 0.50, uGk)) / 0.42), num);
  else if (part == 1) {
    ink = stamp(vec2(0.5 - q.x / (1.20 * wid), 0.5 - (q.y - mix(4.29, 4.22, uGk)) / (0.90 * wid)), num);
    if (ink.a < 0.01) ink = stamp(vec2(0.5 - q.x / (1.40 * wid), 0.5 - (q.y - 4.98) / (0.4375 * wid)), vec4(I.y * 0.5, 0.84375, 0.5, 0.15625));
  } else {
    ink = stamp(vec2(0.5 + q.x / (1.58 * wid), 0.5 - (q.y - mix(4.16, 4.12, uGk)) / (1.185 * wid)), num);
    if (ink.a < 0.01) ink = stamp(vec2(0.5 + q.x / (2.80 * wid), 0.5 - (q.y - mix(5.01, 5.04, uGk)) / (0.2625 * wid)), vec4(mod(I.x, 2.0) * 0.5, 0.5625 + floor(I.x * 0.5) * 0.046875, 0.5, 0.046875));
  }
  c = mix(c, ink.rgb, ink.a);
}
/** 1 inside a box this size about the origin. */
float box(vec2 p, vec2 h){ return aa(max(abs(p.x) - h.x, abs(p.y) - h.y)); }
// (arms hang the same way in every mesh: straight down the forearm, and out through the back of the hand)
const vec3 FORE = vec3(0.18429, -0.85119, 0.49144), OUT = vec3(0.0, 0.5, 0.86603), GRIP = vec3(0.98287, 0.15960, -0.09215);
/** A glove: blocks on the back of it and plates on the cuff in the crew's colour, dark between them, a leather palm. */
void glove(float cav, inout vec3 c){
  // in the hand's own frame: along the shaft (his thumb's side up), down the forearm to the knuckles, out through the back of it
  vec3 p = vec3(vRs.xy, abs(vRs.z)) - vec3(0.2, 3.1583, mix(2.13, 2.2794, uGk));
  p = vec3(dot(p, GRIP), dot(p, FORE), dot(p, OUT)) / mix(1.0, 1.16, uGk);
  vec3 c2 = pal(${C.PLATE}), dark = pal(${C.DARK});
  float x = p.x - 0.2 * clamp(floor(p.x / 0.2 + 0.5), -1.0, 1.0), back = smoothstep(0.0, 0.02, p.z);
  // the back of the hand and the wrist: what's between the blocks is lining
  float wrist = aa(max(p.y + 0.072, -0.365 - p.y)) * back;
  c = mix(c, dark, 0.8 * wrist * aa(max(p.z, abs(p.x) - 0.3) - 0.165));
  c = mix(c, c2, wrist * smoothstep(0.150, 0.175, p.z));
  // the cuff: three plates and a rolled edge (the outer plates have a side to them, and what's under that is cuff)
  float u = p.x - 0.178 * clamp(floor(p.x / 0.178 + 0.5), -1.0, 1.0);
  if (abs(p.x) > 0.178) u *= 0.84;
  c = mix(c, c2, max(box(vec2(u, p.y + 0.545), vec2(0.070, 0.092)) * smoothstep(0.115, 0.135, p.z), aa(p.y + 0.690)));
  // leather where he holds on, and dark inside the fist
  c = mix(c, dark, 0.86 * aa(max(p.z - 0.015, max(-0.355 - p.y, p.y + 0.085))) * aa(p.x - 0.245));
  float r = length(vec2(p.y - 0.015, p.z));
  c = mix(c, dark, aa(r - 0.118));
  // the seams between the fingers, and across them where they bend; two across the thumb
  float t = atan(p.y - 0.015, p.z), f = p.x - 0.007 - 0.152 * clamp(floor((p.x - 0.007) / 0.152 + 0.5), -1.0, 1.0);
  float seam = max(band(f, 0.0, 0.0065), max(band((t - 0.80) * r, 0.0, 0.006), band((t - 2.06) * r, 0.0, 0.006))) * aa(p.x - 0.268) * aa(-0.075 - p.y);
  seam = max(seam, aa(0.268 - p.x) * max(band(p.y, -0.030, 0.006), band(p.y, 0.098, 0.006)));
  c *= (1.0 - 0.66 * seam * (1.0 - wrist)) * (0.55 + 0.45 * smoothstep(0.10, 0.60, cav));
}
/** An arm pad: a knitted sleeve, plates and a hard cup on it, straps across the inside. */
void guard(float cav, inout vec3 c, inout float fl){
  // round the arm from the point of the elbow (outside positive), and down it from there
  vec3 p = vec3(vRs.xy, abs(vRs.z)) - vec3(-0.04, 4.2669, 1.49);
  float y = dot(p, vec3(0.0, -0.86603, 0.5));
  float x = atan(dot(p, OUT), y * (y > 0.0 ? 0.1875 : -0.0303) - p.x) * 0.27, r = length(vec2(x / 1.06, y));
  vec3 pad = c, dark = pal(${C.DARK});
  c *= 0.60;
  c = mix(c, dark, max(band(y, -0.31, 0.034), band(y, 0.285, 0.032)));
  c = mix(c, pad, max(box(vec2(x - 0.13, y + 0.335), vec2(0.255, 0.118)), box(vec2(x - 0.13, y - 0.285), vec2(0.245, 0.092))));
  c = mix(c, pad, aa(r - 0.186));
  c = mix(c, pal(${C.PLATE}), aa(r - 0.150));
  if (r < 0.150) fl = 4.0;
  c *= 0.50 + 0.50 * smoothstep(0.10, 0.60, cav);
}
/** One over how far it is once round a head in paint coordinates (heads.py): a print with so many whole turns of it closes at the back. */
const float TURN = 0.370128;
/** How far he is into a cornrow here, nought on the line of scalp between two: they run from his brow over the top and down to the nape. */
float cornrow(vec3 p){ return abs(cos(atan(p.z, p.y + 0.094 - 0.41 * p.x) * 12.0)); }
/** A bare head: eyes that look and blink, brows, stubble, a fade, paint. */
void head(int z, vec2 q, inout vec3 n, inout vec3 c, inout float fl, inout float ao){
  vec3 p = vRs - vec3(0.10, 6.40, 0.0);                       // from the middle of his head: forward, up, right
  float az = abs(p.z);
  vec4 E = kit(5), A = kit(6), D = kit(7);                    // mouth, blink, gaze | stubble, scalp top and sides, temper | paint, gumshield, print, hat
  if (z == ${C.EYE}) {
    float l = q.x > 2.0 ? 1.0 : 0.0; q.x -= 4.0 * l;
    float flip = l > 0.5 ? -1.0 : 1.0;
    vec2 g = q - vec2(E.z * flip - 0.05, E.w - 0.03);
    float r = length(g), w = max(fwidth(r), 1e-3);
    vec3 ir = pal(${C.IRIS});
    c = mix(c, ir * 0.22, clamp(0.5 - (r - 0.50) / w, 0.0, 1.0));
    c = mix(c, ir * (0.75 + 1.5 * smoothstep(0.05, -0.42, g.y)), clamp(0.5 - (r - 0.43) / w, 0.0, 1.0));
    c = mix(c, vec3(0.004), clamp(0.5 - (r - 0.22) / w, 0.0, 1.0));
    c = mix(c, vec3(1.6), clamp(0.5 - (length(g - vec2(0.15 * flip, 0.17)) - 0.085) / w, 0.0, 1.0));
    ao *= 0.62 + 0.38 * smoothstep(0.75, 0.15, q.y);
    // the upper lid: down over the top of the iris, and all the way when he blinks
    float bad = max(0.0, kit(4).z * sign(p.z));                 // (a black one's half shut)
    float top = mix(0.31 - 0.10 * A.w - 0.34 * bad, -0.55, E.y) - 0.35 * q.x * q.x + 0.10 * A.w * q.x;
    vec3 sk = pal(${C.SKIN}) * mix(vec3(1.0), vec3(0.42, 0.20, 0.42), bad);
    float shut = aa(top - q.y);
    c = mix(c, sk * 0.72, shut); fl = shut > 0.5 ? 5.0 : 4.0;
    c = mix(c, vec3(0.012), 0.85 * aa(abs(top - q.y) - 0.055));
    return;
  }
  if (z == ${C.TEETH}) {
    if (D.y > 0.5) c = pal(D.y > 1.5 ? ${C.JER} : ${C.TRIM}) * (1.0 - 0.5 * aa(abs(q.x) - 0.08));
    else { c = vec3(0.80, 0.78, 0.70) * (1.0 - 0.55 * aa(0.44 - abs(fract(q.x) - 0.5))); if (D.y < -0.5 && floor(q.x) == 1.0) c = vec3(0.02, 0.008, 0.008); }
    return;
  }
  // (a 1 on the map of his mouth is his tongue, the rest is the dark round it)
  if (z == ${C.MOUTH}) { c = q.x > 0.5 ? vec3(0.44, 0.10, 0.09) : vec3(0.075, 0.014, 0.014); return; }
  if (z == ${C.HAIR}) {
    float s = texture(uNz, vec2(q.x * 19.0 * TURN, q.y * 0.9)).b;
    c *= 0.55 + 0.85 * s;
    if (A.z < 0.0) {
      // cornrows: round, twisted, and a line of his scalp between them, till they hang loose at the back
      float w = cornrow(p), on = smoothstep(-0.13, -0.03, p.y), fine = fwidth(w);
      vec3 px = dFdx(vW), py = dFdy(vW), a = cross(py, n), b = cross(n, px);
      float k = dot(px, a);
      vec3 m = abs(k) * n - sign(k) * (dFdx(w) * a + dFdy(w) * b) * 0.030 * on * smoothstep(0.7, 0.2, fine);
      k = dot(m, m); if (k > 1e-20) n = m / sqrt(k);           // (dead edge-on there's nothing to go by)
      c *= mix(1.0, 0.72 + 0.56 * abs(sin(p.x * 58.0 + 2.4 * w)), on * smoothstep(0.5, 0.1, fine));
      c = mix(c, pal(${C.SKIN}) * 0.62, on * (1.0 - smoothstep(0.12, 0.30 + fine, w)));
    }
    // light slides off it across the way it grows (an afro keeps it)
    vec3 v = normalize(uEye - vW), t = vec3(n.x * n.y, n.y * n.y - 1.0, n.z * n.y);
    float th = dot(normalize(t + vec3(0.0, -0.02, 0.0)) + n * (s - 0.5) * 0.5, normalize(v + uL));
    c += (c * 1.4 + 0.035) * pow(max(0.0, 1.0 - th * th), 14.0) * (0.4 + 1.2 * s) * (A.y > 0.97 ? 0.3 : 1.0);
    return;
  }
  if (z == ${C.WEAR1}) {
    int d = int(D.z + 0.5);
    if (d == 1) {
      // bandana print: rows of diamonds with dots between
      vec2 g = q * vec2(24.0 * TURN, 9.0); g.x += 0.5 * mod(floor(g.y), 2.0);
      vec2 f = abs(fract(g) - 0.5); float e = f.x + f.y, w = fwidth(g.x) + fwidth(g.y);
      float ink = max(aa(abs(e - 0.30) - 0.05), aa(length(f) - 0.09));
      c = mix(c, pal(${C.WEAR2}), 0.9 * mix(ink, 0.17, smoothstep(0.35, 0.9, w)));
    } else if (d == 2) c = mix(c, pal(${C.WEAR2}), max(band(p.y, 0.415, 0.030), band(p.y, 0.345, 0.010)));
    else if (d == 3) c = camo(p.xz * (1.45 - 1.5 * p.y) * 5.5 + 4.0, c, mix(c, pal(${C.WEAR2}), 0.6));       // (laid over it from above: no seam)
    else if (d == 4) {
      // plaited: round and round, over and under
      float r = length(vec2(p.x + 0.055, p.z * 1.12)), k = (r + max(0.0, p.y - 0.15) * 0.9) * 19.0, a = q.x * 70.0 * TURN, w = fwidth(k) + fwidth(a);
      float up = step(0.5, fract(a + 0.5 * mod(floor(k), 2.0))), s = abs(fract(k) - 0.5) * 2.0;
      c *= mix(0.92, (0.72 + 0.34 * up) * (1.05 - 0.45 * s * s), clamp(1.6 - w * 1.4, 0.0, 1.0)) * (0.9 + 0.2 * texture(uNz, vec2(q.x * 8.0 * TURN, r * 2.0)).b);
    } else if (d == 7) {
      // his own bedtime: stripes round it, from the brim to the bobble
      float v = q.y * 8.4;
      c = mix(c, pal(${C.WEAR2}), mix(aa((abs(fract(v) - 0.5) - 0.2) / 8.4), 0.4, smoothstep(0.4, 1.0, fwidth(v))));
    } else if (d == 14) {
      // big checks, the sort that keep trees up
      vec2 g = vec2(q.x * 17.0 * TURN, p.y * 6.2), w = fwidth(g), s = clamp((abs(fract(g) - 0.5) - 0.25) / max(w, vec2(0.001)) + 0.5, 0.0, 1.0);
      s = mix(s, vec2(0.5), smoothstep(vec2(0.5), vec2(1.1), w));
      c *= (1.0 - 0.66 * s.x) * (1.0 - 0.66 * s.y);
    }
  }
  if (z == ${C.WEAR2} && D.z > 4.5 && D.z < 5.5) {
    // off something that used to slither
    vec2 g = vec2(q.x * 40.0 * TURN, p.y * 24.0); g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 f = abs(fract(g) - 0.5);
    float e = f.x + f.y, w = fwidth(g.x) + fwidth(g.y);
    c = mix(mix(c, vec3(0.05, 0.06, 0.03), 0.92 * step(0.5, fract(q.x * 10.0 * TURN + 0.1 * sin(p.y * 60.0)))), c * 0.35, (1.0 - smoothstep(0.35, 0.9, w)) * smoothstep(0.34, 0.5, e));
    return;
  }
  if (z == ${C.LENS} && D.z > 9.5 && D.z < 13.5 && (p.y > 0.14 || D.z == 11.0)) {
    // what's lit on the months' hats: bulbs on a string, a candle, a fuse, and a halo that wants seeing to
    int d = int(D.z + 0.5);
    float w = 1.0;
    if (d == 10) {
      int i = int(q.x * 2.0 + 0.5);
      c = i == 0 ? vec3(1.0, 0.09, 0.07) : i == 1 ? vec3(0.13, 1.0, 0.22) : i == 2 ? vec3(1.0, 0.66, 0.10) : i == 3 ? vec3(0.16, 0.40, 1.0) : vec3(1.0, 0.22, 0.80);
      w = 0.5 + 0.5 * sin(uT * 2.6 + q.x * 4.2);
      w = 0.7 + 2.0 * w * w;
    } else if (d == 11) {
      c = mix(vec3(1.0, 0.24, 0.02), vec3(1.0, 0.70, 0.16), smoothstep(0.34, -0.30, p.y + 0.4 * abs(p.z)));
      w = 2.0 + 0.36 * sin(uT * 9.7) + 0.26 * sin(uT * 17.3 + 1.0);
    } else if (d == 12) {
      c = vec3(1.0, 0.72, 0.30);
      w = 2.2 + 2.6 * abs(sin(uT * 37.0) * sin(uT * 23.0));
    } else {
      c = vec3(1.0, 0.80, 0.34);
      float g = fract(uT * 0.23);
      w = (1.9 + 0.2 * sin(uT * 3.0)) * (g < 0.10 ? 0.12 + 0.88 * step(0.5, fract(g * 61.0)) : 1.0);
    }
    c *= w / uGlow; fl = 8.0;
    return;
  }
  if (z == ${C.WEAR2} && D.z > 14.5) {
    // a waffle
    vec2 g = abs(fract(vec2(q.x + q.y, q.x - q.y) * 24.0 * TURN) - 0.5);
    c *= 1.0 - 0.42 * (1.0 - smoothstep(0.05, 0.13, min(g.x, g.y))) * clamp(1.5 - fwidth(q.x + q.y) * 14.0, 0.0, 1.0);
    return;
  }
  if (D.z > 7.5 && D.z < 9.5) {
    // what's stuck to a goalie's mask: a bulb, or one that turns
    if (z == ${C.HELM} && int(kit(3).z + 0.5) / 2 % 3 == 1) fl = 0.0;
    if (z == ${C.LENS}) { float w = 0.5 + 0.5 * sin(uT * 7.0 + atan(p.z, p.x + 0.05)); w = D.z > 8.5 ? w * w * w : 0.8 + 0.2 * sin(uT * 5.0); c *= (0.5 + 2.6 * w) / uGlow; fl = 8.0; }
    return;
  }
  // a lamp that's on (whatever's over his eyes is glass as well, but lower down)
  if (z == ${C.LENS} && D.z > 5.5 && p.y > 0.14) { c = vec3(3.2, 2.9, 2.2); fl = 1.0; return; }
  if (z == ${C.WEAR1} || z == ${C.WEAR2}) {
    // knitted, if it's a beanie
    float k = q.x * 6.28318 * 35.0 * TURN, wk = fwidth(k);
    if (D.z > 1.5 && D.z < 2.5 && wk < 2.5) c *= 1.0 - 0.34 * (1.0 - wk / 2.5) * (0.5 - 0.5 * cos(k + 0.9 * sin(p.y * 120.0)));
    return;
  }
  if (z != ${C.FACE}) return;
  ao *= mix(1.0, ao, 0.75);
  float gr = texture(uNz, vec2(p.z + p.x, p.y) * 5.0).b * 0.6 + texture(uNz, vec2(p.x - p.z, p.y) * 13.0).b * 0.4;
  // blood close to the skin: his nose, his cheeks, his ears
  vec3 a = p - vec3(0.42, -0.10, 0.0), b = vec3(p.x, p.y, az) - vec3(0.27, -0.13, 0.20);
  float red = 0.8 * exp(-dot(a, a) * 90.0) + 0.6 * exp(-dot(b, b) * 60.0) + 0.7 * smoothstep(0.325, 0.36, az) * smoothstep(0.20, 0.10, abs(p.y));
  c *= mix(vec3(1.0), vec3(1.09, 0.86, 0.82), min(red, 1.0));
  c *= 0.93 + 0.14 * gr;
  vec3 hr = pal(${C.HAIR});
  // the beard's shadow, and the scalp, fading out toward his neck and ears
  float line = p.x < 0.02 ? -0.02 - (p.x - 0.02) * 0.4 : p.x < 0.17 ? mix(-0.02, -0.160, (p.x - 0.02) / 0.15) : -0.168;
  float jaw = smoothstep(0.0, 0.03, line - p.y) * smoothstep(-0.10, 0.0, p.x) * smoothstep(-0.56, -0.46, p.y) * (1.0 - smoothstep(-0.006, 0.004, q.x));
  c = mix(c, hr * 0.8, jaw * A.x * (0.72 + 0.4 * gr));
  float hl = aa(-q.y - 0.006 * (gr - 0.5));
  float amt = mix(abs(A.z), A.y, smoothstep(0.02, 0.30, p.y));
  // (rows of it, and a line of scalp between them)
  if (A.z < 0.0) { float w = cornrow(p); amt *= 0.35 + 0.65 * smoothstep(0.12, 0.30 + fwidth(w), w); }
  // (mixed the way an eye sees it: halfway there in light still looks like nothing but a tan)
  vec3 hs = mix(sqrt(c), sqrt(hr * (0.7 + 0.5 * gr)), hl * amt * (0.92 + 0.30 * (gr - 0.5)));
  c = hs * hs;
  // lips
  c = mix(c, pal(${C.LIPS}), 0.85 * smoothstep(-0.003, 0.006, q.x));
  // brows, dragged down at the nose when he's angry
  float t = (az - 0.040) / 0.200;
  if (p.x > 0.12 && t > -0.2 && t < 1.2) {
    float by = 0.098 + 0.034 * sin(clamp(t, 0.0, 1.0) * 2.4) - 0.040 * A.w * (0.62 - t);
    float th = 0.0235 * (1.0 - 0.60 * clamp(t, 0.0, 1.0)) * (0.8 + 0.4 * gr);
    c = mix(c, hr * 0.62, 0.92 * aa(max(abs(p.y - by) - th, max(-t, t - 1.0) * 0.2)));
  }
  float mk = kit(4).z;
  if (mk != 0.0) {
    // a shiner: purple round the eye, going yellow at the edges, and a scrape on the other cheek
    float d = length(vec2(p.z * sign(mk) - 0.140, (p.y - 0.004) * 1.2)) + 0.014 * (gr - 0.5), on = abs(mk) * smoothstep(0.0, 0.08, p.x);
    c = mix(c, c * vec3(0.94, 0.78, 0.40), 0.85 * on * smoothstep(0.185, 0.115, d));
    c = mix(c, c * vec3(0.30, 0.13, 0.32), 0.92 * on * smoothstep(0.135, 0.085, d));
    c = mix(c, vec3(0.32, 0.03, 0.02), 0.6 * on * smoothstep(0.62, 0.70, gr) * aa(length(vec2((p.z * -sign(mk) - 0.19) * 0.7, p.y + 0.13)) - 0.05));
  }
  int fp = int(D.x + 0.5);
  if (fp > 0 && p.x > -0.06) {
    vec3 ink = pal(${C.BLACK}), dark = vec3(0.012);
    float rub = 0.80 + 0.30 * gr;
    if (fp == 1) c = mix(c, dark, 0.92 * rub * aa(max(abs(p.y + 0.090 - 0.02 * (az - 0.13)) - 0.020, abs(az - 0.140) - 0.070)));
    else if (fp == 2) {
      float e = p.y + 0.12 + (az - 0.20) * 0.55;
      float in1 = max(abs(e) - 0.018, abs(az - 0.21) - 0.085);
      float in2 = max(abs(e + 0.060) - 0.018, abs(az - 0.215) - 0.075);
      c = mix(c, ink, rub * aa(min(in1, in2)));
      c = mix(c, dark, rub * aa(max(abs(p.y + 0.085) - 0.012, abs(az - 0.130) - 0.055)));
    } else if (fp == 3) c = mix(c, dark, 0.95 * rub * aa(abs(p.y - 0.010 - 0.05 * az) - 0.085 + 0.42 * max(0.0, az - 0.20)));
    else if (fp == 4) c = mix(c, ink, rub * aa(max(-p.z + 0.006 * sin(p.y * 60.0), 0.03 - p.x + 0.014 * sin(p.y * 47.0))) * (1.0 - hl));
    else if (fp == 5) c = mix(c, ink, rub * aa(max(abs(p.z - 0.128) - 0.042, max(-0.40 - p.y, p.y - 0.30))));
    else c = mix(c, ink, rub * aa(max(p.y + 0.165 - 0.5 * az, -0.6 - p.y)) * step(0.0, p.x));
  }
  // what's on his head keeps the light off his forehead
  ao *= 1.0 - D.w * smoothstep(-0.04, 0.16, p.y);
}
/** A goalie's own paint: which half of the picture, how it takes the light, and whatever on it moves. */
void mask(int k, inout vec3 c, inout float fl){
  vec3 p = vRs - vec3(0.09, 6.45, 0.0);
  vec2 m = maskAt(p);
  vec4 t = texture(uMk, vec2((m.x + float(k % 2)) * 0.5, m.y));
  int fin = (k / 2) % 3, an = k / 6;
  float lit = clamp(2.0 - 2.0 * t.a, 0.0, 1.0);
  c = t.rgb * 0.84;
  if (fin == 1) fl = 0.0;
  if (fin == 2) fl = 3.0;
  vec4 E = kit(5);
  if (an == 1) {
    // it watches what he watches
    vec2 e = (m - maskAt(vec3(0.460, 0.350, 0.0))) * ${(5.95 * 0.57).toFixed(3)};
    vec3 wh = pal(${C.WEAR2}), ir = pal(${C.BLACK});
    float h = pow(max(0.0, 1.0 - e.x * e.x / 0.0676), 0.75) * step(abs(e.x), 0.26);
    float up = mix(0.145, -0.108, E.y) * h, lo = -0.112 * h;
    c = mix(c, vec3(0.012), aa(max(e.y - 0.145 * h - 0.024, lo - 0.022 - e.y)) * step(0.001, h));
    vec3 q = wh * (1.0 - 0.45 * smoothstep(0.05, 0.25, abs(e.x)));
    // (a few red threads: it doesn't get much sleep)
    q = mix(q, vec3(0.55, 0.04, 0.04), 0.5 * aa(abs(e.y - 0.02 * sin(e.x * 60.0) - e.x * 0.18 * sign(e.y)) - 0.0035) * smoothstep(0.11, 0.16, abs(e.x)));
    vec2 g = e - vec2(E.z * 0.34, E.w * 0.16 + 0.006);
    float r = length(g);
    q = mix(q, vec3(0.012), aa(r - 0.099));
    q = mix(q, ir * (0.55 + 1.1 * smoothstep(0.03, 0.095, r) * (0.75 + 0.25 * sin(atan(g.y, g.x) * 26.0))), aa(r - 0.090));
    q = mix(q, vec3(0.004), aa(r - 0.042));
    q = mix(q, vec3(1.7), aa(length(g - vec2(-0.028, 0.034)) - 0.017));
    q *= 0.55 + 0.45 * smoothstep(0.0, 0.05, up - e.y);
    c = mix(c, q, aa(max(e.y - up, lo - e.y)) * step(0.001, h));
    // the lid, when it comes down, and what's along the edge of it
    c = mix(c, pal(${C.WEAR1}) * 0.62, aa(max(e.y - 0.145 * h, up - e.y)) * step(0.02, E.y));
    c = mix(c, vec3(0.012), aa(abs(e.y - up) - 0.009) * step(0.02, h));
    float f = abs(fract(e.x * 19.0) - 0.5) / 19.0;
    c = mix(c, vec3(0.012), aa(max(f - 0.006, abs(e.y - 0.145 * h - 0.036 - 0.03 * h) - 0.034)) * step(0.3, h) * step(E.y, 0.5));
    if (abs(e.x) < 0.27 && abs(e.y) < 0.15) fl = 4.0;
  } else if (an == 2) {
    // a red light going from side to side of a slot
    float a = atan(p.z, p.x + 0.03);
    float w = max(abs(a) - 0.60, abs(p.y - 0.29) - 0.040), d = (a - 0.50 * sin(uT * 2.3)) / 0.085;
    lit = max(lit, step(w, 0.0) * (exp(-d * d) + 0.10));
    if (w < 0.0) c = pal(${C.LENS}) * max(exp(-d * d) * 1.3, 0.12);
  } else if (an == 3) lit *= 0.80 + 0.14 * sin(uT * 9.7) + 0.10 * sin(uT * 17.3 + 1.0);
  if (lit > 0.02) { c *= mix(1.0, 2.6 / uGlow, lit); if (lit > 0.3) fl = 8.0; }
}
void crew(inout vec4 c, inout float fl, inout float ao, inout vec3 n, out vec4 heat){
  int part = vCd >> 5, z = vCd & 31;
  vec2 q = vAB;
  bool front = gl_FrontFacing != (uRef > 0.5);
  // (a sliver of cloth that turned over as he moved isn't the inside of his shirt: there, all of it looks the other way)
  if (part > 0 && part < 5 && dot(n, uEye - vW) > 0.0) front = true;
  // what was baked off the sculpt: which way it faces here, and how deep in a seam it is
  vec3 m = abs(vTg.w) > 0.5 ? texture(uMap, vMU).rgb : vec3(0.5, 0.5, 1.0);
  float cav = m.b;
  // (a goalie's collar stands up inside his mask, and would come through its jaw. 19: he's lost it)
  if (uGk > 0.5 && z == ${C.TRIM} && part == 0 && vRs.y > 5.86 - 0.17 * smoothstep(-0.05, 0.30, vRs.x) && abs(kit(3).z - 19.0) > 0.5) discard;
  if (!front && part > 0 && part < 5) {
    // the inside of the cloth: none of what's printed on it
    c.rgb = pal(part == 4 ? ${C.SHORTS} : ${C.JER}) * 0.7;
  } else if (part == 1 || part == 2 || part == 3) {
    jersey(part, q, c.rgb);
    // open knit, up close (on his sides it's his depth that runs across the cloth)
    float w = fwidth(q.y) * 150.0, u = fwidth(vRs.x) > fwidth(q.x) ? vRs.x : q.x;
    if (w < 2.4) c.rgb *= 1.0 - 0.13 * (1.0 - w / 2.4) * smoothstep(0.35, 0.75, sin(u * 150.0) * sin(q.y * 150.0));
  } else if (part == 4) {
    vec3 c2 = pal(${C.TRIM});
    float d = kit(0).x, hem = mix(1.93, 2.12, uGk);
    if (d > 7.5 && d < 8.5) c.rgb = camo(q + 9.0, c.rgb, pal(${C.JER}));
    float w = mix(0.15, 0.17, uGk) + 0.03 * (3.4 - q.y);
    c.rgb = mix(c.rgb, pal(${C.THIRD}), aa(abs(q.x) - w - 0.045)); c.rgb = mix(c.rgb, c2, aa(abs(q.x) - w));
    c.rgb = mix(c.rgb, c2, aa(q.y - hem - 0.11));
  } else if (part == 5) {
    vec4 S = kit(3); int fg = int(kit(0).w + 0.5);
    float left = q.x > 2.0 ? 1.0 : 0.0; q.x -= 4.0 * left;
    float top = S.w;
    bool sleeve = q.y > 1.22 && q.y < 2.16 && (fg & (left > 0.5 ? ${F.KNEE_L} : ${F.KNEE_R})) != 0;
    if ((fg & ${F.TIGHTS}) != 0 || sleeve) { c.rgb = mix(pal(${C.DARK}), pal(${C.TRIM}), sleeve ? max(band(q.y, 1.28, 0.022), band(q.y, 2.10, 0.022)) : 0.0); fl = 6.0; }
    if (q.y < top) {
      c.rgb = pal(${C.SOCK}); fl = 6.0;
      c.rgb = mix(c.rgb, pal(${C.JER}), max(band(q.y, top - 0.12, 0.032), band(q.y, top - 0.22, 0.032)));
      float w = fwidth(q.x) * 90.0;
      if (w < 2.0) c.rgb *= 1.0 - 0.10 * (1.0 - w / 2.0) * (0.5 + 0.5 * sin(q.x * 90.0));    // ribbing
      ao *= 0.8 + 0.2 * smoothstep(0.0, 0.06, top - q.y);
    } else ao *= 0.72 + 0.28 * smoothstep(0.0, 0.10, q.y - top);
  } else if (part == 6) {
    vec3 c2 = pal(${C.TRIM});
    float az = abs(q.x);
    if (z == ${C.PAD}) {
      // leg boards: a stripe down the face, capped top and bottom, the outer roll in the crew's colour
      vec3 c1 = pal(${C.JER});
      c.rgb = mix(c.rgb, c1, max(aa(0.275 - q.x), band(q.x, -0.06, 0.085)));
      c.rgb = mix(c.rgb, c2, max(aa(2.40 - q.y), aa(q.y - 0.04)));
    } else if (kit(3).z > 19.5) {
      if (z == ${C.HELM}) mask(int(kit(3).z + 0.5) - 20, c.rgb, fl);
    } else {
      int d = int(kit(3).z + 0.5);
      float up = aa(0.055 - q.y);
      if (d == 0) c.rgb = mix(c.rgb, c2, up * aa(az - 0.135));
      else if (d == 1) c.rgb = mix(c.rgb, c2, up * band(az, 0.10, 0.034));
      else if (d == 3) c.rgb = mix(c.rgb, c2, aa(-q.x));
      else if (d == 4) c.rgb = mix(c.rgb, c2, up * aa(0.30 + 0.05 * sin(q.y * 26.0) - az));
      else if (d == 5) {
        // fire from over the visor, licking back along the shell in tongues
        float th = atan(abs(vRs.z), vRs.x + 0.12) / 3.1416;
        float l = q.y * 4.3 + 0.35 * sin(th * 11.0) + th * 0.9, k = floor(l), t = 1.0 - abs(fract(l) - 0.5) * 2.0;
        float e = th - 0.17 - (0.40 + 0.13 * sin(k * 2.6 + 1.0)) * pow(t, 1.35);
        c.rgb = mix(c.rgb, mix(c2, vec3(1.0, 0.86, 0.28), 0.8), aa(e));
        c.rgb = mix(c.rgb, c2, aa(e + 0.055));
      } else if (d == 6) {
        vec2 g = vec2(atan(vRs.z, vRs.x + 0.12) * 4.456, q.y * 8.5); float ck = mod(floor(g.x) + floor(g.y), 2.0);
        c.rgb = mix(c.rgb, mix(c.rgb, c2, mix(ck, 0.5, smoothstep(0.4, 1.0, fwidth(g.x)))), aa(-0.13 - q.y));
      } else if (d == 7) {
        // a bolt down each side
        float x = vRs.x, y = q.y - 0.02;
        float hi = max(abs(x + 0.03 - 0.5 * y) - 0.115, max(-y, y - 0.40));
        float lo = max(abs(x - 0.07 - 0.5 * y) - 0.13 * (y + 0.38) / 0.42, max(-0.38 - y, y - 0.055));
        float e = max(min(hi, lo), 0.15 - az);
        c.rgb = mix(c.rgb, pal(${C.THIRD}), aa(e - 0.032));
        c.rgb = mix(c.rgb, c2, aa(e));
      }
      c.rgb = mix(c.rgb, c2, aa(q.y + mix(0.43, 0.52, uGk) - 0.04 * az));
    }
  } else if (z == ${C.ARM}) guard(cav, c.rgb, fl);
  else if (z == ${C.GLOVE}) glove(cav, c.rgb);
  else if (z == ${C.TRIM} && part == 0) {
    // the neckband: ribbed, with a line of the shirt's own colour round it
    float a = atan(vRs.z, vRs.x - 0.04) * 70.0, w = fwidth(a), h = vRs.y + 0.30 * vRs.x - mix(5.745, 5.795, uGk);
    c.rgb = mix(c.rgb, pal(${C.JER}), band(h, 0.014, 0.0085));
    if (w < 2.4) c.rgb *= 1.0 - 0.16 * (1.0 - w / 2.4) * (0.5 + 0.5 * sin(a));
  } else if (part == 7) {
    int fg = int(kit(0).w + 0.5);
    float left = q.x > 2.0 ? 1.0 : 0.0; q.x -= 4.0 * left;
    // up inside the sleeve there's nothing to see, and it can only poke out through the seams
    if (q.y < mix(0.74, 1.1, uGk)) discard;
    if ((fg & (left > 0.5 ? ${F.INK_L} : ${F.INK_R})) != 0 && q.y < 1.95) {
      // a sleeve of tattoos
      float n1 = texture(uNz, vec2(q.x * 0.32 + q.y * 0.08, q.y * 0.22) + left * 0.4).b;
      float t = aa(abs(sin(q.y * 9.0 + sin(q.x * 13.0) * 1.3 + n1 * 5.0)) - 0.42) * smoothstep(0.40, 0.52, n1);
      c.rgb = mix(c.rgb, c.rgb * vec3(0.22, 0.27, 0.32), 0.85 * t);
    }
    if ((fg & ${F.BAND}) != 0 && q.y > 1.66 && q.y < 1.86) { c.rgb = pal(${C.TRIM}); fl = 6.0; }
  } else if (part == 0 && (z > 25 || z == ${C.EYE} || z == ${C.HAIR})) head(z, q, n, c.rgb, fl, ao);
  else if (z == ${C.STRING}) {
    // the pocket: diamonds of string with nothing between
    vec2 g = vec2(q.x + q.y, q.x - q.y) * 7.5;
    vec2 e = abs(fract(g) - 0.5);
    float w = max(fwidth(g.x), fwidth(g.y));
    if (w < 0.55 && min(e.x, e.y) > 0.13 + w * 0.35) discard;
    if (kit(4).w > 0.5) c.rgb = mix(c.rgb, pal(${C.HEAD}), 0.5) * 0.9;
  }
  // a stick with something in it: snapped, shaken and on
  else if (z == ${C.HEAD} && kit(4).w > 0.5) { c.rgb *= 2.3 / uGlow; fl = 8.0; }
  if (abs(vTg.w) > 0.5) {
    vec2 b = (m.rg * 2.0 - 1.0) * (part > 0 && part < 6 ? 1.8 : 1.0);
    vec3 t = normalize(vTg.xyz - n * dot(n, vTg.xyz));
    n = normalize(n * sqrt(max(0.06, 1.0 - dot(b, b))) + t * b.x + cross(n, t) * vTg.w * b.y);
    ao *= 0.12 + 0.88 * cav * sqrt(cav);
    // the seams between hard pads are dark cloth, and down a helmet's vents there's nothing to see or to shine
    float open = smoothstep(0.12, 0.50, cav);
    if (z == ${C.PAD}) c.rgb *= 0.22 + 0.78 * open;
    else if (z == ${C.HELM}) { c.rgb *= 0.03 + 0.97 * open; if (cav < 0.20) fl = 1.0; }
  }
  if (!front) {
    n = -n; ao *= 0.3;
    // (the padding)
    if (z == ${C.HELM}) { c.rgb *= 0.15; fl = 6.0; }
  }
  heat = kit(1);
  c.rgb = mix(c.rgb, vec3(1.0), kit(3).y * 0.75);
}`;

export const CREW_ATTR = ['aP', 'aLO', 'aN', 'aCd', 'aT', 'aB', 'aW', 'aM', 'aAB'];
export const CREW_UNI = ['uPl', 'uRw', 'uMap', 'uInk', 'uMk', 'uGk'];

type Uni = Record<string, WebGLUniformLocation | null>;

// ---------------------------------------------------------------- buffers

interface Mesh {
  vao: WebGLVertexArrayObject;
  ni: number;
  gk: boolean;
}

/** One WebGL context's copy of the players' meshes and maps, and the rows for this frame. */
export class Crew {
  rows = new Float32Array(ROW_W * ROW_N * 4);
  private pl: WebGLTexture;
  private maps: Record<string, WebGLTexture> = {};
  private mesh: Record<string, Mesh> = {};
  private solid = new Map<string, number[]>();
  private thrown = new Map<string, number[]>();
  private faded: [string, number][] = [];
  private buf = new Float32Array(MAXI);
  /** Names and numbers for the teams on the floor, and what their goalies have painted on their masks (side by side). */
  ink: WebGLTexture | null = null;
  masks: WebGLTexture | null = null;

  constructor(
    private g: WebGL2RenderingContext,
    public pack: CrewPack,
  ) {
    this.pl = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, this.pl);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, ROW_W, ROW_N, 0, g.RGBA, g.FLOAT, null);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    const an = g.getExtension('EXT_texture_filter_anisotropic');
    for (const k in pack.px) {
      const { s, d } = pack.px[k];
      const t = (this.maps[k] = g.createTexture()!);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, s, s, 0, g.RGBA, g.UNSIGNED_BYTE, d);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      if (an) g.texParameterf(g.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    for (const k in pack.meshes) {
      const m = pack.meshes[k];
      const vao = g.createVertexArray()!;
      g.bindVertexArray(vao);
      const vb = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, vb);
      g.bufferData(g.ARRAY_BUFFER, m.v, g.STATIC_DRAW);
      const at = (i: number, n: number, type: number, norm: boolean, off: number) => {
        g.enableVertexAttribArray(i);
        g.vertexAttribPointer(i, n, type, norm, 32, off);
      };
      at(0, 3, g.SHORT, false, 0);
      at(1, 2, g.UNSIGNED_BYTE, true, 6);
      at(2, 3, g.BYTE, true, 8);
      at(3, 1, g.UNSIGNED_BYTE, false, 11);
      at(4, 4, g.BYTE, true, 12);
      at(5, 4, g.UNSIGNED_BYTE, false, 16);
      at(6, 4, g.UNSIGNED_BYTE, true, 20);
      at(7, 2, g.UNSIGNED_SHORT, true, 24);
      at(8, 2, g.SHORT, false, 28);
      const ib = g.createBuffer()!;
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib);
      g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.i, g.STATIC_DRAW);
      this.mesh[k] = { vao, ni: m.ni, gk: k.startsWith('gk') };
    }
    g.bindVertexArray(null);
  }

  clear() {
    this.solid.clear();
    this.thrown.clear();
    this.faded.length = 0;
  }

  /** Wear a mesh on a row's bones this frame. `fade` draws it see-through, after everyone else. */
  put(name: string, row: number, fade = false) {
    if (!this.mesh[name]) return;
    if (fade) this.faded.push([name, row]);
    else this.add(this.solid, name, row);
  }

  /** The (lighter) mesh that throws his shadow and shows in a wet floor. */
  cast(name: string, row: number) {
    if (this.mesh[name]) this.add(this.thrown, name, row);
  }

  private add(to: Map<string, number[]>, name: string, row: number) {
    const l = to.get(name);
    if (l) l.push(row);
    else to.set(name, [row]);
  }

  /** Send the first `n` rows to the card. */
  upload(n = ROW_N) {
    const g = this.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.pl);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, ROW_W, n, g.RGBA, g.FLOAT, this.rows);
  }

  private go(u: Uni, m: Mesh, list: number[]) {
    const g = this.g;
    g.bindVertexArray(m.vao);
    for (let o = 0; o < list.length; o += MAXI) {
      const k = Math.min(MAXI, list.length - o);
      for (let i = 0; i < k; i++) this.buf[i] = list[o + i];
      g.uniform1fv(u.uRw, this.buf);
      g.drawElementsInstanced(g.TRIANGLES, m.ni, g.UNSIGNED_SHORT, 0, k);
    }
  }

  /** Bind what every draw needs. Texture units 4 to 6 are ours. */
  bind(u: Uni) {
    const g = this.g;
    g.activeTexture(g.TEXTURE4);
    g.bindTexture(g.TEXTURE_2D, this.pl);
    g.uniform1i(u.uPl, 4);
    if (u.uInk) {
      g.activeTexture(g.TEXTURE6);
      g.bindTexture(g.TEXTURE_2D, this.ink);
      g.uniform1i(u.uInk, 6);
      g.uniform1i(u.uMap, 5);
      g.activeTexture(g.TEXTURE8);
      g.bindTexture(g.TEXTURE_2D, this.masks || this.ink);
      g.uniform1i(u.uMk, 8);
    }
    g.activeTexture(g.TEXTURE0);
  }

  private kind(u: Uni, gk: boolean) {
    if (!u.uMap) return;
    const g = this.g;
    g.activeTexture(g.TEXTURE5);
    g.bindTexture(g.TEXTURE_2D, this.maps[gk ? 'gk' : 'sk'] || this.maps.sk);
    g.activeTexture(g.TEXTURE0);
    g.uniform1f(u.uGk, gk ? 1 : 0);
  }

  drawSolid(u: Uni) {
    this.all(u, this.solid);
  }

  drawCast(u: Uni) {
    this.all(u, this.thrown);
  }

  private all(u: Uni, what: Map<string, number[]>) {
    for (const gk of [false, true]) {
      let first = true;
      for (const [k, l] of what) {
        const m = this.mesh[k];
        if (m.gk !== gk) continue;
        if (first) this.kind(u, gk);
        first = false;
        this.go(u, m, l);
      }
    }
    this.g.bindVertexArray(null);
  }

  /** Every faded man, one at a time: his depth first, then his colour, so no limbs show through him. */
  drawFaded(u: Uni) {
    if (!this.faded.length) return;
    const g = this.g;
    const men = new Map<number, string[]>();
    for (const [k, r] of this.faded) (men.get(r) || men.set(r, []).get(r)!).push(k);
    for (const [r, ks] of men) {
      for (const pass of [0, 1]) {
        g.colorMask(!!pass, !!pass, !!pass, !!pass);
        if (pass) {
          g.enable(g.BLEND);
          g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
          g.depthMask(false);
        }
        for (const k of ks) {
          this.kind(u, this.mesh[k].gk);
          this.go(u, this.mesh[k], [r]);
        }
      }
      g.disable(g.BLEND);
      g.depthMask(true);
    }
    g.bindVertexArray(null);
  }
}
