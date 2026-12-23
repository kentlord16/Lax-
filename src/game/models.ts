// Rinkside props, built in Blender (tools/blender/append.py). The players are in crew3.ts, the stands in crowd3.ts.

export interface SkinMesh {
  nv: number;
  ni: number;
  pos: Float32Array; // x forward, y up, z right, in feet
  nrm: Float32Array;
  zone: Uint8Array; // which colour of the list it's drawn with
  ao: Float32Array; // baked soft shade, 1 = open
  idx: Uint16Array;
}

export interface PlayerModels {
  m: Record<string, SkinMesh>;
}

/** The file format is described in tools/blender/clx.py. */
export function parseModels(buf: ArrayBuffer): PlayerModels {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x434c5833) throw new Error('bad model file'); // 'CLX3'
  const ml = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, ml)));
  let o = 8 + ml;
  const m: Record<string, SkinMesh> = {};
  for (const e of meta.meshes as { name: string; nv: number; ni: number }[]) {
    const n = e.nv;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const zone = new Uint8Array(n);
    const ao = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / 2048;
      for (let k = 0; k < 3; k++) nrm[i * 3 + k] = dv.getInt8(o + 6 + k) / 127;
      zone[i] = dv.getUint8(o + 12);
      ao[i] = dv.getUint8(o + 15) / 255;
      o += 16;
    }
    const idx = new Uint16Array(e.ni);
    for (let i = 0; i < e.ni; i++) idx[i] = dv.getUint16(o + i * 2, true);
    o += e.ni * 2;
    if (o % 4) o += 4 - (o % 4);
    m[e.name] = { nv: n, ni: e.ni, pos, nrm, zone, ao, idx };
  }
  return { m };
}

export async function loadModels(url = 'models/props.bin'): Promise<PlayerModels | null> {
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
