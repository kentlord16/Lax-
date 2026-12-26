// The bits RAPID FIRE and BARRAGE both write on the glass with: slanted plates, words with an edge on them, and the heat
// that comes in at the sides the longer you keep it going.
import { FONT } from './render';

/** ×1 to ×5. */
export const HEAT = ['#ffffff', '#ffe14a', '#ff9a2a', '#ff4a3a', '#ff4fd8'];
export const INK = '#0c0d10';
type G2 = CanvasRenderingContext2D;

/** Comes in too big and settles (0..1 in, about 1 out, past it on the way). */
export const back = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
export const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const num = (v: number) => Math.round(v).toLocaleString('en-US');

export function word(g: G2, txt: string, x: number, y: number, px: number, fill: string, edge = 0.17) {
  g.font = `italic ${Math.round(px)}px ${FONT}`;
  g.lineWidth = px * edge;
  g.strokeStyle = INK;
  g.strokeText(txt, x, y);
  g.fillStyle = fill;
  g.fillText(txt, x, y);
}

/** A slanted plate, its corners off square like everything else on this glass. */
export function plate(g: G2, x: number, y: number, w: number, h: number, fill: string) {
  const k = h * 0.2;
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w + k, y);
  g.lineTo(x + w - k, y + h);
  g.lineTo(x - k, y + h);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** Heat coming in at the sides; past ×3 it's got tongues. */
export function edges(g: G2, W: number, H: number, ui: number, t: number, mult: number, col: string) {
  const beat = 0.5 + 0.5 * Math.sin(t * (4 + mult * 1.6));
  const w = (34 + mult * 13) * ui;
  const a = Math.round((0.16 + mult * 0.045 + beat * 0.08) * 255)
    .toString(16)
    .padStart(2, '0');
  for (const sd of [0, 1]) {
    const x0 = sd ? W : 0;
    const dir = sd ? -1 : 1;
    const q = g.createLinearGradient(x0, 0, x0 + dir * w, 0);
    q.addColorStop(0, col + a);
    q.addColorStop(1, col + '00');
    g.fillStyle = q;
    g.fillRect(sd ? W - w : 0, 0, w, H);
    if (mult < 4) continue;
    for (const [reach, c, sp] of [
      [mult === 5 ? 34 : 22, col + 'a6', 5.2],
      [mult === 5 ? 17 : 10, '#fff3b0b0', 7.4],
    ] as [number, string, number][]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x0, H);
      const n = 11;
      for (let i = 0; i <= n; i++) {
        // each one licks up at its own pace
        const y = H - (i / n) * H * 1.05;
        const f = 0.5 + 0.5 * Math.sin(t * sp + i * 2.4 + sd * 1.7) * Math.sin(t * 2.3 + i * 1.1);
        const fade = 1 - (i / n) * 0.75;
        g.lineTo(x0 + dir * 2 * ui, y + (H / n) * 0.42);
        g.lineTo(x0 + dir * reach * ui * f * fade, y - (H / n) * 0.2);
      }
      g.lineTo(x0, 0);
      g.closePath();
      g.fill();
    }
  }
}

/** Whose go it is, when there's a few of you: his name, and a colour to go with it. */
export interface Named {
  n: string;
  c: string;
}
/** That, on a plate of its own that ends at `x`. */
export function nameplate(g: G2, q: Named, x: number, y: number, h: number, ui: number) {
  g.font = `italic ${Math.round(17 * ui)}px ${FONT}`;
  const w = g.measureText(q.n).width + 26 * ui;
  plate(g, x - w - 2 * ui, y - 2 * ui, w + 4 * ui, h + 4 * ui, INK);
  plate(g, x - w, y, w, h, q.c);
  g.textAlign = 'center';
  g.fillStyle = INK;
  g.fillText(q.n, x - w / 2, y + h / 2 + 1.5 * ui);
}

/** A name on a slab that comes in from the side: past a medal, or past the best there's been. `a`: seconds in. False once it's gone. */
export function slab(g: G2, txt: string, c: string, a: number, ui: number, y: number, left = 0): boolean {
  if (a > 1.7) return false;
  const e = Math.min(1 - (1 - cl(a / 0.18)) ** 3, cl((1.7 - a) / 0.16));
  const w = 150 * ui;
  const h = 30 * ui;
  const x = left + 14 * ui - (1 - e) * (left + w + 60 * ui);
  plate(g, x - 2 * ui, y - 2 * ui, w + 4 * ui, h + 4 * ui, INK);
  plate(g, x, y, w, h, c);
  const sw = (a - 0.2) / 0.5;
  if (sw > 0 && sw < 1) plate(g, x + sw * (w - 22 * ui), y, 20 * ui, h, 'rgba(255,255,255,0.6)');
  g.textAlign = 'center';
  g.font = `italic ${Math.round(19 * ui)}px ${FONT}`;
  g.fillStyle = INK;
  g.fillText(txt + '!', x + w / 2, y + h / 2 + 1);
  return true;
}
