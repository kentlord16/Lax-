// Your save as a line of text: send it to yourself, and bring it back on another phone. Pure, but for the browser doing
// the squeezing.

const TAG = 'CLAX';

const enc = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const dec = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
/** Enough to tell when a bit's been lost on the way. */
const sum = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};

async function run(raw: Uint8Array, by: CompressionStream | DecompressionStream) {
  const s = new Blob([raw as BlobPart]).stream().pipeThrough(by as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(s as unknown as ReadableStream).arrayBuffer());
}

/** CLAX1.<how long>.<check>.<the lot> (CLAX0 on a browser that can't squeeze). */
export async function packSave(json: string): Promise<string> {
  let out: Uint8Array = new TextEncoder().encode(json);
  let z = 0;
  try {
    if (typeof CompressionStream !== 'undefined') {
      out = await run(out, new CompressionStream('deflate-raw'));
      z = 1;
    }
  } catch {
    /* as it is, then */
  }
  const body = enc(out);
  return `${TAG}${z}.${body.length.toString(36)}.${sum(body)}.${body}`;
}

export type Opened = { save: Record<string, any>; why?: undefined } | { save?: undefined; why: 'none' | 'broken' | 'old' };

/** What's in a code, however it's been pasted (wrapped over lines, with a message round it). */
export async function openSave(text: string): Promise<Opened> {
  const m = /CLAX([01])\.([0-9a-z]+)\.([0-9a-z]+)\.([\w-]+)/.exec(text.replace(/\s+/g, ''));
  if (!m) return { why: 'none' };
  const body = m[4].slice(0, parseInt(m[2], 36));
  if (sum(body) !== m[3]) return { why: 'broken' };
  try {
    let raw = dec(body);
    if (m[1] === '1') {
      if (typeof DecompressionStream === 'undefined') return { why: 'old' };
      raw = await run(raw, new DecompressionStream('deflate-raw'));
    }
    const s = JSON.parse(new TextDecoder().decode(raw));
    return whole(s) ? { save: s } : { why: 'broken' };
  } catch {
    return { why: 'broken' };
  }
}

/** Is that a save, and not just something that happens to be JSON? */
export function whole(s: any): boolean {
  const n = (v: any) => typeof v === 'number' && Number.isFinite(v);
  return (
    !!s &&
    typeof s === 'object' &&
    n(s.cash) &&
    n(s.circuit) &&
    !!s.stats &&
    n(s.stats.games) &&
    n(s.stats.wins) &&
    !!s.crew &&
    typeof s.crew.name === 'string' &&
    Array.isArray(s.crew.roster) &&
    s.crew.roster.length === 6 &&
    s.crew.roster.every((p: any) => p && typeof p.name === 'string' && n(p.num) && p.a && n(p.a.spd) && n(p.a.gk))
  );
}
