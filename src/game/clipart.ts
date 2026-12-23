// What's written over a clip: the score, the shout when it goes in, his name, how it went in, and whose game it is.
// Everything's laid out on a sheet 1080 across the short side, whatever the video really measures.
import type { TeamDef } from '../sim/types';
import type { Clip, Plan } from './clip';
import { FONT, FONT2, Kit, lum } from './render';

export type LookId = 'clean' | 'tape' | 'noir' | 'crew';
export const LOOKS: { id: LookId; name: string; d: string }[] = [
  { id: 'clean', name: 'CLEAN', d: 'As it happened' },
  { id: 'tape', name: 'CAMCORDER', d: 'Found in a drawer' },
  { id: 'noir', name: 'NOIR', d: 'Black, white and mean' },
  { id: 'crew', name: 'CREW COLORS', d: 'Washed in your own' },
];

type G = CanvasRenderingContext2D;
export interface Sheet {
  g: G;
  /** The sheet's size, and whether it's upright. */
  W: number;
  H: number;
  tall: boolean;
  t: number;
  p: Plan;
  c: Clip;
  kits: [Kit, Kit];
  look: LookId;
  site: string;
}

const out3 = (k: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
/** Overshoots and settles. */
const pop = (k: number) => {
  k = Math.max(0, Math.min(1, k));
  return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
};
const ink = (c: string) => (lum(c) > 0.62 ? '#111216' : '#ffffff');

/** A box leaning the way the type does. */
function slab(g: G, x: number, y: number, w: number, h: number, col: string, lean = 0.2) {
  const d = h * lean;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x + d, y);
  g.lineTo(x + w + d, y);
  g.lineTo(x + w - 0, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fill();
}

/** Type with a hard shadow, like a poster. Returns how wide it came out. */
function print(g: G, txt: string, x: number, y: number, px: number, col: string, o: { max?: number; al?: CanvasTextAlign; sh?: string; it?: boolean; d?: number; line?: number } = {}): number {
  g.font = `${o.it === false ? '' : 'italic '}${px}px ${FONT}`;
  const w0 = g.measureText(txt).width;
  if (o.max && w0 > o.max) {
    px *= o.max / w0;
    g.font = `${o.it === false ? '' : 'italic '}${px}px ${FONT}`;
  }
  g.textAlign = o.al || 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const d = o.d ?? px * 0.05;
  if (d > 0) {
    g.fillStyle = o.sh || '#08090b';
    for (let i = 4; i > 0; i--) g.fillText(txt, x + (d * i) / 4, y + (d * i) / 4);
  }
  g.strokeStyle = o.sh || '#08090b';
  g.lineWidth = o.line ?? px * 0.07;
  if (g.lineWidth > 0.5) g.strokeText(txt, x, y);
  g.fillStyle = col;
  g.fillText(txt, x, y);
  return g.measureText(txt).width;
}

/** The score, top of the picture: jumps when it changes. */
function bug(q: Sheet) {
  const { g, c, tall } = q;
  const gt = q.p.goals[0]?.t ?? 1e9;
  const after = q.t >= gt;
  const [a, b] = c.set.teams;
  const k = after ? Math.max(0, 1 - (q.t - gt) / 0.35) : 0;
  const cell = 122;
  const half = 268;
  const x = tall ? q.W / 2 - half : 64;
  const y = tall ? 172 : 58;
  const h = 92;
  const side = (t: TeamDef, kit: Kit, s: number, left: boolean, hot: number) => {
    const x0 = left ? x : x + half;
    const w = half - cell;
    slab(g, left ? x0 : x0 + cell, y, w, h, kit.c1);
    slab(g, left ? x0 + w : x0, y, cell, h, '#0c0d10');
    g.fillStyle = kit.c2;
    slab(g, left ? x0 - 3 : x0 + cell, y + h - 9, w + (left ? 3 : 0), 9, kit.c2);
    print(g, t.abbr, (left ? x0 : x0 + cell) + w / 2 + 7, y + 70, 60, ink(kit.c1), { al: 'center', d: 0, line: 0, it: true });
    g.save();
    g.translate((left ? x0 + w : x0) + cell / 2 + 8, y + 50);
    g.scale(1 + hot * 0.7, 1 + hot * 0.7);
    print(g, String(s), 0, 25, 72, hot > 0.02 ? '#ffe14a' : '#ffffff', { al: 'center', d: hot > 0.02 ? 4 : 0, line: hot > 0.02 ? 8 : 0 });
    g.restore();
  };
  side(a, q.kits[0], after ? c.score[0] : c.score[0] - (c.when === 'SHOOTOUT' ? 0 : c.pts), true, k);
  side(b, q.kits[1], c.score[1], false, 0);
  g.font = `34px ${FONT}`;
  const w = g.measureText(c.when).width + 34;
  slab(g, x + half - w / 2 + 6, y + h + 8, w, 46, 'rgba(8,9,11,0.72)');
  print(g, c.when, x + half + 10, y + h + 44, 32, '#ffffff', { al: 'center', d: 0, line: 0, it: false });
}

/** The shout. */
function shout(q: Sheet) {
  const { g, c, tall } = q;
  const at = q.p.goals[0];
  if (!at) return;
  const end = Math.min(1.1, (q.p.cuts.find((x) => x > at.t) ?? 1e9) - at.t);
  const t = q.t - at.t;
  if (t < 0 || t > end) return;
  const inn = t / 0.13;
  const go = Math.max(0, (t - end + 0.16) / 0.16);
  const s = inn < 1 ? 2.1 - 1.1 * out3(inn) : 1 + go * 0.25;
  const jig = Math.max(0, 1 - t / 0.3) * 9;
  g.save();
  g.globalAlpha = Math.min(1, inn * 1.5) * (1 - go);
  g.translate(q.W / 2 + Math.sin(t * 91) * jig, q.H * (tall ? 0.335 : 0.44) + Math.cos(t * 77) * jig);
  g.rotate(-0.07);
  g.scale(s, s);
  const words = c.head.split(' ');
  // two words or more stack, on a phone
  const lines = tall && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [c.head];
  const px = lines.length > 1 ? 250 : tall ? 330 : 360;
  lines.forEach((l, i) => {
    const y = (i - (lines.length - 1) / 2) * px * 1.02 + px * 0.38;
    print(g, l, -9, y + 4, px, q.kits[0].c1, { al: 'center', max: q.W * 0.88, d: px * 0.075, line: px * 0.12 });
    print(g, l, 0, y - 4, px, '#ffffff', { al: 'center', max: q.W * 0.88, d: 0, line: px * 0.02, sh: '#0b0c0f' });
  });
  g.restore();
}

/** Stickers: where it went, how hard, what led to it. One by one, once the second look's gone in (or with his name). */
function tags(q: Sheet) {
  const { g, c, tall } = q;
  const again = q.p.goals[1];
  const from = again ? again.t + 0.05 : q.p.plate + 0.45;
  const till = again ? (q.p.cuts.find((x) => x > again.t) ?? q.p.len) - 0.06 : q.p.len - 1.3;
  if (q.t < from || q.t > till + 0.15) return;
  const list = [...(c.air ? ['OFF HIS FEET'] : []), ...c.tags].slice(0, 3);
  const x = tall ? 78 : 84;
  let y = again ? (tall ? 1330 : 700) : tall ? 1090 : 510;
  if (!again) y -= (list.length - 1) * 104;
  list.forEach((s, i) => {
    const t = q.t - from - i * 0.16;
    if (t < 0) return;
    const e = pop(t / 0.22);
    const go = Math.max(0, (q.t - till) / 0.15);
    g.save();
    g.globalAlpha = Math.min(1, t / 0.08) * (1 - go);
    g.translate(x - (1 - e) * 120, y + i * 104);
    g.rotate((i % 2 ? 1 : -1) * 0.018);
    g.font = `italic 62px ${FONT}`;
    const w = g.measureText(s).width + 58;
    const col = i % 3 === 0 ? '#ffe14a' : i % 3 === 1 ? '#ffffff' : '#3cf0ff';
    slab(g, 7, 9, w, 86, 'rgba(8,9,11,0.85)');
    slab(g, 0, 0, w, 86, col);
    print(g, s, w / 2 + 8, 66, 62, '#0c0d10', { al: 'center', d: 0, line: 0 });
    g.restore();
  });
}

/** Whose goal it was. */
function plate(q: Sheet) {
  const { g, c, tall } = q;
  const t = q.t - q.p.plate;
  const left = q.p.len - 1.3 - q.t;
  if (t < 0 || left < -0.2) return;
  const kit = q.kits[0];
  const e = out3(t / 0.3);
  const go = Math.max(0, -left / 0.2);
  const x = (tall ? 70 : 84) - (1 - e) * 900 - go * go * 1300;
  const y = tall ? 1400 : 790;
  const W = tall ? 940 : 1000;
  g.save();
  g.translate(x, y);
  // his number, big and hollow, half behind the name
  g.save();
  g.globalAlpha = 0.95;
  g.font = `italic ${tall ? 300 : 260}px ${FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineWidth = 18;
  g.strokeStyle = 'rgba(8,9,11,0.85)';
  const num = `#${c.num}`;
  g.strokeText(num, 0, 34);
  g.lineWidth = 7;
  g.strokeStyle = '#ffffff';
  g.strokeText(num, 0, 34);
  g.restore();
  g.font = `italic 150px ${FONT}`;
  const w = Math.min(W, g.measureText(c.name).width + 90);
  slab(g, 12, 12, w, 168, 'rgba(8,9,11,0.8)', 0.16);
  slab(g, 0, 0, w, 168, kit.c1, 0.16);
  slab(g, 0, 148, w - 3, 20, kit.c2, 0.16);
  print(g, c.name, 44, 136, 150, ink(kit.c1), { max: w - 80, d: lum(kit.c1) > 0.62 ? 0 : 6, line: 0 });
  // who set it up
  const by = c.a >= 0 ? c.set.teams[0].roster[c.a % 6] : null;
  const sub = by ? `FROM ${(by.name.split(' ').pop() || by.name).toUpperCase()}` : 'ALL BY HIMSELF';
  const k = out3((t - 0.18) / 0.25);
  if (k > 0) {
    g.globalAlpha = k;
    g.font = `italic 50px ${FONT}`;
    const sw = g.measureText(sub).width + 50;
    slab(g, -20 + (1 - k) * -80, 180, sw, 70, '#0c0d10', 0.2);
    print(g, sub, 12 + (1 - k) * -80, 234, 50, '#ffe14a', { d: 0, line: 0 });
  }
  g.restore();
}

/** The name on the box. */
export function mark(g: G, x: number, y: number, k: number, al: CanvasTextAlign = 'center') {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.rotate(-0.07);
  print(g, 'CONCRETE', 0, 0, 104, '#ffffff', { al, d: 9, line: 12 });
  print(g, 'LAX', 0, 178, 210, '#ffd23f', { al, d: 13, line: 16 });
  g.restore();
}

function outro(q: Sheet) {
  const { g, tall } = q;
  const t = q.t - (q.p.len - 1.3);
  if (t < 0) {
    // the rest of the time it's just there in the corner
    g.save();
    g.globalAlpha = 0.72;
    print(g, 'CONCRETE LAX', tall ? q.W / 2 : q.W - 64, tall ? q.H - 86 : 116, 44, '#ffffff', { al: tall ? 'center' : 'right', d: 3, line: 5 });
    g.restore();
    return;
  }
  const e = out3(t / 0.3);
  const s = g.createLinearGradient(0, q.H, 0, q.H * (tall ? 0.5 : 0.25));
  s.addColorStop(0, 'rgba(6,7,9,0.94)');
  s.addColorStop(1, 'rgba(6,7,9,0)');
  g.save();
  g.globalAlpha = e;
  g.fillStyle = s;
  g.fillRect(0, 0, q.W, q.H);
  const y = tall ? 1440 : 700;
  g.translate(q.W / 2, y);
  const z = 2 - pop(t / 0.26);
  g.scale(z, z);
  mark(g, 0, 0, tall ? 1.35 : 1.15);
  g.restore();
  const u = out3((t - 0.25) / 0.25);
  if (u <= 0) return;
  g.save();
  g.globalAlpha = u;
  g.font = `40px ${FONT}`;
  print(g, 'FREE. NO DOWNLOAD.', q.W / 2, y + (tall ? 350 : 262) + (1 - u) * 20, 44, '#ffffff', { al: 'center', d: 0, line: 0, it: false });
  g.fillStyle = '#ffd23f';
  g.font = `38px ${FONT2}`;
  g.textAlign = 'center';
  g.fillText(q.site, q.W / 2, y + (tall ? 412 : 318) + (1 - u) * 20);
  g.restore();
}

/** Two slashes of the crew's colours across the cut. */
function swipe(q: Sheet) {
  const { g } = q;
  for (const c of q.p.cuts) {
    const k = (q.t - c + 0.13) / 0.26;
    if (k <= 0 || k >= 1) continue;
    const span = q.W * 1.9;
    const x = -span + k * (q.W + span);
    slab(g, x, -10, span * 0.62, q.H + 20, q.kits[0].c1, 0.2);
    slab(g, x + span * 0.62, -10, span * 0.12, q.H + 20, '#ffffff', 0.2);
    slab(g, x + span * 0.72, -10, span * 0.16, q.H + 20, q.kits[0].c2, 0.2);
  }
}

/** A camcorder's idea of what you needed to know. */
function tape(q: Sheet) {
  const { g, W, H, tall, t } = q;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
  // the bit of the tape that got chewed
  const y = ((t * 0.31) % 1.25) * H - 60;
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(0, y, W, 74);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) {
    const r = Math.sin(i * 91.7 + Math.floor(t * 24) * 13.1);
    const s = Math.sin(i * 37.3 + Math.floor(t * 24) * 7.7);
    g.fillRect((r * 0.5 + 0.5) * W, y + (s * 0.5 + 0.5) * 74, 20 + r * 60, 2.5);
  }
  const say = (txt: string, x: number, y2: number, al: CanvasTextAlign, px = 58) => {
    g.font = `bold ${px}px "Courier New", ui-monospace, monospace`;
    g.textAlign = al;
    g.textBaseline = 'alphabetic';
    g.lineWidth = 9;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.strokeText(txt, x, y2);
    g.fillStyle = '#f4f7f2';
    g.fillText(txt, x, y2);
  };
  const d = new Date();
  const M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()];
  const h = d.getHours();
  if (tall) {
    if (t % 1 < 0.6) {
      g.fillStyle = '#ff3b30';
      g.beginPath();
      g.arc(86, 396, 17, 0, 7);
      g.fill();
    }
    say('REC', 118, 414, 'left', 52);
    say(`0:00:${String(Math.floor(t) + 11).padStart(2, '0')}`, W - 70, 414, 'right', 52);
  } else {
    if (t % 1 < 0.6) {
      g.fillStyle = '#ff3b30';
      g.beginPath();
      g.arc(W - 330, 186, 15, 0, 7);
      g.fill();
    }
    say('REC', W - 300, 204, 'left', 48);
    say(`0:${String(Math.floor(t) + 11).padStart(2, '0')}`, W - 66, 204, 'right', 48);
  }
  if (q.t < q.p.plate - 0.05) {
    say(`${h < 12 ? 'AM' : 'PM'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`, tall ? 74 : 84, tall ? H - 250 : H - 140, 'left');
    say(`${M}. ${d.getDate()} ${d.getFullYear()}`, tall ? 74 : 84, tall ? H - 182 : H - 76, 'left');
  }
  g.restore();
}

/** Everything over the picture, back to front. */
export function overlay(q: Sheet) {
  if (q.look === 'tape') tape(q);
  tags(q);
  shout(q);
  plate(q);
  swipe(q);
  bug(q);
  outro(q);
}
