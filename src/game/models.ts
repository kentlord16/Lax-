// Player meshes built in Blender (tools/blender/build_player.py) and packed by tools/blender/pack.py.
// Each vertex rides one or two bones; the renderer poses the bones from the same joints the
// procedural figure uses, so the sim, IK and animation code stay exactly as they were.

import type { V3 } from './gl3';

export interface SkinMesh {
  nv: number;
  ni: number;
  pos: Float32Array; // rest position, player-local feet (x fwd, y up, z right)
  nrm: Float32Array;
  b0: Uint8Array;
  b1: Uint8Array;
  w: Float32Array; // weight of b0
  zone: Uint8Array;
  uv: Float32Array; // jersey number decal coords inside one atlas tile
  ao: Float32Array; // baked soft shade, 1 = open
  idx: Uint16Array;
}

export interface PlayerModels {
  order: string[];
  rest: Record<string, [V3, V3]>;
  restGk: Record<string, [V3, V3]>;
  m: Record<string, SkinMesh>;
}

/** Colour zones the meshes are painted with; the renderer maps each to a kit colour. */
export const Z = { SKIN: 0, JER: 1, TRIM: 2, SHORTS: 3, SOCK: 4, SHOE: 5, SOLE: 6, GLOVE: 7, HELM: 8, CAGE: 9, PAD: 10, DARK: 11, NUMF: 12, NUMB: 13, ARM: 14 } as const;

export function parseModels(buf: ArrayBuffer): PlayerModels {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CLX2' && magic !== 'CLX3') throw new Error('bad model file');
  const st = magic === 'CLX3' ? 16 : 15;
  const ml = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, ml)));
  let o = 8 + ml;
  const m: Record<string, SkinMesh> = {};
  for (const e of meta.meshes as { name: string; nv: number; ni: number }[]) {
    const n = e.nv;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const b0 = new Uint8Array(n);
    const b1 = new Uint8Array(n);
    const w = new Float32Array(n);
    const zone = new Uint8Array(n);
    const uv = new Float32Array(n * 2);
    const ao = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / 2048;
      for (let k = 0; k < 3; k++) nrm[i * 3 + k] = dv.getInt8(o + 6 + k) / 127;
      b0[i] = dv.getUint8(o + 9);
      b1[i] = dv.getUint8(o + 10);
      w[i] = dv.getUint8(o + 11) / 255;
      zone[i] = dv.getUint8(o + 12);
      uv[i * 2] = dv.getUint8(o + 13) / 255;
      uv[i * 2 + 1] = dv.getUint8(o + 14) / 255;
      if (st === 16) ao[i] = dv.getUint8(o + 15) / 255;
      o += st;
    }
    if (o % 2) o++;
    const idx = new Uint16Array(e.ni);
    for (let i = 0; i < e.ni; i++) idx[i] = dv.getUint16(o + i * 2, true);
    o += e.ni * 2;
    if (o % 4) o += 4 - (o % 4);
    m[e.name] = { nv: n, ni: e.ni, pos, nrm, b0, b1, w, zone, uv, ao, idx };
  }
  return { order: meta.order, rest: meta.bones, restGk: meta.bonesGk, m };
}

export async function loadModels(url = 'models/player.bin'): Promise<PlayerModels | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return parseModels(await r.arrayBuffer());
  } catch {
    return null;
  }
}

let cache: Promise<PlayerModels | null> | null = null;
let ready: PlayerModels | null = null;
/** One shared download for every match. */
export function getModels(): Promise<PlayerModels | null> {
  if (!cache)
    cache = loadModels().then((m) => {
      ready = m;
      return m;
    });
  return cache;
}
/** The models if they have already arrived (static scenery is built synchronously). */
export function peekModels(): PlayerModels | null {
  return ready;
}
