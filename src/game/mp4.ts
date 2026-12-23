// A small MP4 writer: one video track (H.264, or VP9 where that's all a browser has) and, if there's sound, one
// audio track (AAC or Opus). Everything is in memory, so the index goes at the front and it plays while it loads.

export interface Sample {
  data: Uint8Array;
  /** When it shows and for how long, in microseconds. */
  t: number;
  d: number;
  key: boolean;
}
export interface VideoTrack {
  codec: string;
  w: number;
  h: number;
  /** The decoder's setup record (avcC). */
  desc?: Uint8Array;
  samples: Sample[];
}
export interface AudioTrack {
  codec: string;
  rate: number;
  ch: number;
  /** AAC's AudioSpecificConfig, or an OpusHead. */
  desc?: Uint8Array;
  samples: Sample[];
}

type Part = number[] | Uint8Array;

const u8 = (v: number) => [v & 255];
const u16 = (v: number) => [(v >> 8) & 255, v & 255];
const u24 = (v: number) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const zero = (n: number) => new Array<number>(n).fill(0);

function join(parts: Part[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const o = new Uint8Array(n);
  n = 0;
  for (const p of parts) {
    o.set(p, n);
    n += p.length;
  }
  return o;
}
function box(type: string, ...parts: Part[]): Uint8Array {
  const b = join(parts);
  return join([u32(b.length + 8), str(type), b]);
}
/** A box with a version and flags in front. */
const full = (type: string, ver: number, flags: number, ...parts: Part[]) => box(type, u8(ver), u24(flags), ...parts);

const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);
/** Ticks a second: 90 000 for pictures, the sample rate for sound, 1000 for the film as a whole. */
const VID = 90000;
const MOV = 1000;

interface Track {
  id: number;
  ts: number;
  entry: Uint8Array;
  video: VideoTrack | null;
  samples: Sample[];
  /** Decode times, in ticks, one more than there are samples. */
  dts: number[];
  cts: number[];
  chunks: { from: number; n: number; at: number }[];
}

/** Decode in the order they came; if any were reordered for the screen, `cts` says by how much. */
function clock(samples: Sample[], ts: number): { dts: number[]; cts: number[] } {
  const at = samples.map((s) => Math.round((s.t * ts) / 1e6));
  const first = at.length ? Math.min(...at) : 0;
  const pts = at.map((t) => t - first);
  const dts = [...pts].sort((a, b) => a - b);
  const last = samples[samples.length - 1];
  dts.push(dts.length ? dts[dts.length - 1] + Math.max(1, Math.round((last.d * ts) / 1e6)) : 0);
  return { dts, cts: pts.map((t, i) => t - dts[i]) };
}

/** [count, value] pairs for a list of numbers. */
function runs(v: number[]): [number, number][] {
  const o: [number, number][] = [];
  for (const x of v) {
    const l = o[o.length - 1];
    if (l && l[1] === x) l[0]++;
    else o.push([1, x]);
  }
  return o;
}

function videoEntry(v: VideoTrack): Uint8Array {
  const avc = v.codec.startsWith('avc');
  const head: Part[] = [zero(6), u16(1), zero(16), u16(v.w), u16(v.h), u32(0x480000), u32(0x480000), u32(0), u16(1), zero(32), u16(24), u16(0xffff)];
  // BT.709, which is what the encoders are handed
  const colr = box('colr', str('nclx'), u16(1), u16(1), u16(1), u8(0));
  if (avc) return box('avc1', ...head, box('avcC', v.desc || []), colr, box('pasp', u32(1), u32(1)));
  const [, prof = '00', lvl = '40', bits = '08'] = v.codec.split('.');
  return box('vp09', ...head, full('vpcC', 1, 0, u8(+prof), u8(+lvl), u8((+bits << 4) | (1 << 1)), u8(1), u8(1), u8(1), u16(0)), colr);
}

function audioEntry(a: AudioTrack): Uint8Array {
  const head: Part[] = [zero(6), u16(1), zero(8), u16(a.ch), u16(16), zero(4), u32(a.rate * 65536)];
  if (a.codec.startsWith('mp4a')) {
    // low-complexity AAC, spelled out if the encoder didn't
    const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
    const i = Math.max(0, rates.indexOf(a.rate));
    const cfg = a.desc?.length ? a.desc : new Uint8Array([(2 << 3) | (i >> 1), ((i & 1) << 7) | (a.ch << 3)]);
    const tag = (t: number, ...p: Part[]) => {
      const b = join(p);
      return join([u8(t), [0x80, 0x80, 0x80], u8(b.length), b]);
    };
    const dec = tag(4, u8(0x40), u8(0x15), u24(0), u32(192000), u32(128000), tag(5, cfg));
    return box('mp4a', ...head, full('esds', 0, 0, tag(3, u16(0), u8(0), dec, tag(6, u8(2)))));
  }
  // an OpusHead is little-endian; the box wants it the other way round
  const h = a.desc && a.desc.length >= 19 ? a.desc.subarray(8) : null;
  const pre = h ? h[2] | (h[3] << 8) : 312;
  return box('Opus', ...head, box('dOps', u8(0), u8(a.ch), u16(pre), u32(a.rate), u16(0), u8(0)));
}

/** Half a second of one track, then half a second of the other, so a player never has to look far for either. */
function chunk(t: Track) {
  let from = 0;
  for (let i = 1; i <= t.samples.length; i++)
    if (i === t.samples.length || t.dts[i] - t.dts[from] >= t.ts * 0.5) {
      t.chunks.push({ from, n: i - from, at: 0 });
      from = i;
    }
}

function trak(t: Track, off: number): Uint8Array {
  const dur = t.dts[t.dts.length - 1];
  const v = t.video;
  const stsc: number[][] = [];
  t.chunks.forEach((c, i) => {
    const l = stsc[stsc.length - 1];
    if (!l || l[1] !== c.n) stsc.push([i + 1, c.n, 1]);
  });
  const dt = runs(t.dts.slice(1).map((x, i) => x - t.dts[i]));
  const ct = t.cts.some((c) => c !== 0) ? runs(t.cts) : null;
  const keys = t.samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const list = (type: string, rows: number[], n: number) => full(type, 0, 0, u32(n), rows.flatMap(u32));
  return box(
    'trak',
    full('tkhd', 0, 3, u32(0), u32(0), u32(t.id), u32(0), u32(Math.round((dur / t.ts) * MOV)), zero(8), u16(0), u16(0), u16(v ? 0 : 0x100), u16(0), MATRIX, u32((v?.w ?? 0) * 65536), u32((v?.h ?? 0) * 65536)),
    box(
      'mdia',
      full('mdhd', 0, 0, u32(0), u32(0), u32(t.ts), u32(dur), u16(0x55c4), u16(0)),
      full('hdlr', 0, 0, u32(0), str(v ? 'vide' : 'soun'), zero(12), str(v ? 'picture' : 'sound'), u8(0)),
      box(
        'minf',
        v ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)),
        box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        box(
          'stbl',
          full('stsd', 0, 0, u32(1), t.entry),
          list('stts', dt.flat(), dt.length),
          ...(ct ? [full('ctts', 1, 0, u32(ct.length), ct.flat().flatMap(u32))] : []),
          ...(v && keys.length < t.samples.length ? [list('stss', keys, keys.length)] : []),
          list('stsc', stsc.flat(), stsc.length),
          full('stsz', 0, 0, u32(0), u32(t.samples.length), t.samples.flatMap((s) => u32(s.data.length))),
          list('stco', t.chunks.map((c) => c.at + off), t.chunks.length),
        ),
      ),
    ),
  );
}

export function mp4(video: VideoTrack, audio?: AudioTrack | null): Uint8Array {
  const tracks: Track[] = [{ id: 1, ts: VID, entry: videoEntry(video), video, samples: video.samples, ...clock(video.samples, VID), chunks: [] }];
  if (audio?.samples.length) tracks.push({ id: 2, ts: audio.rate, entry: audioEntry(audio), video: null, samples: audio.samples, ...clock(audio.samples, audio.rate), chunks: [] });
  tracks.forEach(chunk);
  // lay the chunks down in the order they'll be wanted
  const order = tracks.flatMap((t) => t.chunks.map((c) => ({ t, c, when: t.dts[c.from] / t.ts }))).sort((a, b) => a.when - b.when || a.t.id - b.t.id);
  const body: Uint8Array[] = [];
  let n = 0;
  for (const { t, c } of order) {
    c.at = n;
    for (let i = c.from; i < c.from + c.n; i++) {
      body.push(t.samples[i].data);
      n += t.samples[i].data.length;
    }
  }
  const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2'), str(video.codec.startsWith('avc') ? 'avc1' : 'iso5'), str('mp41'));
  const len = Math.max(...tracks.map((t) => (t.dts[t.dts.length - 1] / t.ts) * MOV));
  const moov = (off: number) => box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(MOV), u32(Math.round(len)), u32(0x10000), u16(0x100), zero(10), MATRIX, zero(24), u32(tracks.length + 1)), ...tracks.map((t) => trak(t, off)));
  // (the index is the same size whatever the offsets in it are)
  const off = ftyp.length + moov(0).length + 8;
  return join([ftyp, moov(off), u32(n + 8), str('mdat'), ...body]);
}
