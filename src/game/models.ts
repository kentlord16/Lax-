// Rinkside props, built in Blender (tools/blender/append.py). The players are in crew3.ts, the stands in crowd3.ts.

export interface SkinMesh {
  nv: number;
  ni: number;
  pos: Float32Array; // x forward, y up, z right, in feet
  nrm: Float32Array;
  zone: Uint8Array; // which colour of the list it's drawn with
  ao: Float32Array; // baked soft shade, 1 = open
  idx: Uint16Array;
  /** A piece too big for the file's numbers is stored this many times too small. */
  k?: number;
}

export interface PlayerModels {
  m: Record<string, SkinMesh>;
}

/** The file format is described in tools/blender/clx.py. */
async function parseModels(buf: ArrayBuffer): Promise<PlayerModels> {
  if (new DataView(buf).getUint32(0, false) !== 0x434c5834) throw new Error('bad model file'); // 'CLX4'
  const z = new Blob([new Uint8Array(buf, 4)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(z).arrayBuffer());
  const ml = new DataView(raw.buffer).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + ml)));
  let o = 4 + ml;
  const m: Record<string, SkinMesh> = {};
  for (const e of meta.meshes as { name: string; nv: number; ni: number; k?: number }[]) {
    // a plane of bytes at a time: x lo, x hi, y lo, y hi, z lo, z hi, normal, two bones, weight, zone, u, v, shade
    const n = e.nv;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    for (let k = 0; k < 3; k++)
      for (let i = 0, a = o + k * 2 * n, b = o + (6 + k) * n; i < n; i++) {
        pos[i * 3 + k] = ((raw[a + i] | (raw[a + n + i] << 8)) << 16) / 65536 / 2048;
        nrm[i * 3 + k] = ((raw[b + i] << 24) >> 24) / 127;
      }
    const zone = raw.slice(o + 12 * n, o + 13 * n);
    const ao = new Float32Array(n);
    for (let i = 0, a = o + 15 * n; i < n; i++) ao[i] = raw[a + i] / 255;
    o += 16 * n;
    const idx = new Uint16Array(e.ni);
    for (let i = 0, at = 0; i < e.ni; i++) idx[i] = at = (at + raw[o + i] + (raw[o + e.ni + i] << 8)) & 65535;
    o += e.ni * 2;
    m[e.name] = { nv: n, ni: e.ni, pos, nrm, zone, ao, idx, k: e.k };
  }
  return { m };
}

export async function loadModels(url = 'models/props.bin'): Promise<PlayerModels | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await parseModels(await r.arrayBuffer());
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
