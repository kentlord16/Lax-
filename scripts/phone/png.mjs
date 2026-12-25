// Just enough PNG to cut the icons to size: 8 bits a channel, no interlacing. No dependency for it, so nothing to go out of date.
import { deflateSync, inflateSync, crc32 as zcrc } from 'node:zlib';

const crc = zcrc
  ? (b) => zcrc(b) >>> 0
  : (b) => {
      let c = ~0;
      for (const x of b) {
        c ^= x;
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return ~c >>> 0;
    };

/** { w, h, d } with d four bytes a dot. */
export function decode(buf) {
  let at = 8;
  let w = 0;
  let h = 0;
  let n = 0;
  const parts = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const kind = buf.toString('latin1', at + 4, at + 8);
    const body = buf.subarray(at + 8, at + 8 + len);
    if (kind === 'IHDR') {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      n = { 2: 3, 6: 4 }[body[9]];
      if (body[8] !== 8 || !n || body[12]) throw new Error('an 8-bit RGB or RGBA picture, not interlaced, please');
    } else if (kind === 'IDAT') parts.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const row = w * n;
  const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const v = raw[y * (row + 1) + 1 + i];
      const a = i >= n ? px[y * row + i - n] : 0;
      const b = y ? px[(y - 1) * row + i] : 0;
      const c = y && i >= n ? px[(y - 1) * row + i - n] : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * row + i] = (v + add) & 255;
    }
  }
  const d = Buffer.alloc(w * h * 4, 255);
  for (let i = 0; i < w * h; i++) px.copy(d, i * 4, i * n, i * n + n);
  return { w, h, d };
}

export function encode({ w, h, d }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    // (each dot as how far it is from the one above: packs a good deal smaller)
    raw[y * (w * 4 + 1)] = y ? 2 : 0;
    for (let i = 0; i < w * 4; i++) raw[y * (w * 4 + 1) + 1 + i] = (d[y * w * 4 + i] - (y ? d[(y - 1) * w * 4 + i] : 0)) & 255;
  }
  const chunk = (kind, body) => {
    const b = Buffer.alloc(12 + body.length);
    b.writeUInt32BE(body.length, 0);
    b.write(kind, 4, 'latin1');
    body.copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, 8 + body.length)), 8 + body.length);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/**
 * `src` on a square `size` across, taking up `k` of it in the middle (what's past its edges is more of its edge). `round` cuts a circle.
 */
export function cut(src, size, k = 1, round = false) {
  const d = Buffer.alloc(size * size * 4);
  const step = src.w / (size * k);
  const off = (size * (1 - k)) / 2;
  const n = Math.max(1, Math.ceil(step));
  const cl = (v, m) => Math.max(0, Math.min(m - 1, v));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const sx = cl(Math.floor((x - off + (i + 0.5) / n) * step), src.w);
          const sy = cl(Math.floor((y - off + (j + 0.5) / n) * step), src.h);
          for (let c = 0; c < 4; c++) sum[c] += src.d[(sy * src.w + sx) * 4 + c];
        }
      const at = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) d[at + c] = Math.round(sum[c] / (n * n));
      if (round) d[at + 3] = Math.round(d[at + 3] * Math.max(0, Math.min(1, size / 2 - Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) + 0.5)));
    }
  return { w: size, h: size, d };
}
