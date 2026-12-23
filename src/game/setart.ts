// Everything painted that stands or lies past the boards: the ground, shopfronts, signs, murals, a treeline, towers by
// night. All of it drawn here, once, when a floor's set goes up (see setdress.ts).
import type { Arena } from './arenas';

export type Q2 = CanvasRenderingContext2D;
export type Rnd = () => number;
export interface Cell {
  w: number;
  h: number;
  paint: (g: Q2, w: number, h: number) => void;
}
export type UV = [number, number, number, number];

const BIG = 'Anton, Impact, "Arial Black", sans-serif';
const PEN = '"Permanent Marker", Impact, sans-serif';

/** The painted ground reaches this far from centre floor each way, in feet. */
export const GX = 200;
export const GY = 130;

export const canvas = (w: number, h: number): [HTMLCanvasElement, Q2] => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
};

/**
 * Whatever `draw` draws, with its edges gone soft by about `r` pixels. (Canvas has a blur filter of its own, but not on
 * every phone, so this shrinks the picture and lets it spread as it grows back.)
 */
export function soft(g: Q2, w: number, h: number, r: number, draw: (q: Q2) => void) {
  const f = Math.max(1, r * 0.8);
  const [a, q] = canvas(Math.ceil(w / f) + 4, Math.ceil(h / f) + 4);
  q.setTransform(1 / f, 0, 0, 1 / f, 2, 2);
  draw(q);
  // twice as big again, so the spread is a curve and not a row of diamonds
  const [b, p] = canvas(a.width * 2, a.height * 2);
  p.imageSmoothingEnabled = true;
  p.imageSmoothingQuality = 'high';
  p.globalAlpha = 0.25;
  p.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.drawImage(a, x, y, b.width, b.height);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(b, -2 * f, -2 * f, a.width * f, a.height * f);
  g.restore();
}

/** Several pictures on one sheet, and where each has gone. Powers of two, so the old WebGL can shrink it too. */
export function sheet(cells: Record<string, Cell>, k = 1): { c: HTMLCanvasElement; uv: Record<string, UV> } {
  const W = 1024 * k;
  const names = Object.keys(cells).sort((a, b) => cells[b].h - cells[a].h);
  const at: Record<string, [number, number]> = {};
  let x = 0;
  let y = 0;
  let row = 0;
  for (const n of names) {
    const w = Math.round(cells[n].w * k) + 4;
    const h = Math.round(cells[n].h * k) + 4;
    if (x + w > W) {
      x = 0;
      y += row;
      row = 0;
    }
    at[n] = [x + 2, y + 2];
    x += w;
    row = Math.max(row, h);
  }
  const H = 2 ** Math.ceil(Math.log2(Math.max(64, y + row)));
  const [c, g] = canvas(W, H);
  const uv: Record<string, UV> = {};
  for (const n of names) {
    const { w, h, paint } = cells[n];
    const [px, py] = at[n];
    g.save();
    g.beginPath();
    g.rect(px - 1, py - 1, Math.round(w * k) + 2, Math.round(h * k) + 2);
    g.clip();
    g.translate(px, py);
    g.scale(k, k);
    paint(g, w, h);
    g.restore();
    uv[n] = [px / W, py / H, (px + w * k) / W, (py + h * k) / H];
  }
  return { c, uv };
}

const words = (g: Q2, s: string, x: number, y: number, px: number, col: string, font = BIG, max?: number) => {
  g.font = `${px}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = col;
  g.fillText(s, x, y, max);
};

// ---------------------------------------------------------------- pictures

interface Front {
  wall: string;
  trim: string;
  cols: number;
  floors: number;
  /** Shopfront colour, and the stripe on its awning. */
  shop?: string;
  awn?: string;
  /** How many windows have somebody in. */
  lit: number;
  /** Stairs down the middle. */
  esc?: boolean;
}

/** The front of a brick block, by eye: rows of windows, a cornice, a shop under it. */
export const front = (R: Rnd, o: Front): Cell => ({
  w: 256,
  h: 384,
  paint(g, w, h) {
    g.fillStyle = o.wall;
    g.fillRect(0, 0, w, h);
    // courses, and the odd brick that never matched
    for (let y = 0; y < h; y += 4) {
      g.fillStyle = `rgba(0,0,0,${0.08 + R() * 0.07})`;
      g.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,220,190,0.09)';
      g.fillRect(Math.floor(R() * 32) * 8 + (i % 2) * 4, Math.floor(R() * 96) * 4 + 1, 7, 3);
    }
    const base = o.shop ? 78 : 0;
    const fh = (h - base - 22) / o.floors;
    const cw = w / o.cols;
    for (let f = 0; f < o.floors; f++)
      for (let c = 0; c < o.cols; c++) {
        const x = c * cw + cw * 0.24;
        const y = 22 + f * fh + fh * 0.2;
        const ww = cw * 0.52;
        const wh = fh * 0.62;
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x - 2, y - 1, ww + 4, wh + 5);
        const on = R() < o.lit;
        const tv = on && R() < 0.2;
        const q = g.createLinearGradient(0, y, 0, y + wh);
        q.addColorStop(0, on ? (tv ? '#6fa8d8' : '#ffd98a') : '#26303e');
        q.addColorStop(1, on ? (tv ? '#2c5a8c' : '#d88a36') : '#0e131a');
        g.fillStyle = q;
        g.fillRect(x, y, ww, wh);
        if (on && !tv) {
          g.fillStyle = 'rgba(120,50,20,0.45)';
          if (R() < 0.5) for (const s of [0, 1]) g.fillRect(x + (s ? ww * 0.74 : 0), y, ww * 0.26, wh);
          else g.fillRect(x, y, ww, wh * (0.2 + R() * 0.3));
          if (R() < 0.16) {
            // somebody at the window
            g.fillStyle = 'rgba(30,14,8,0.85)';
            g.beginPath();
            g.arc(x + ww * 0.5, y + wh * 0.56, ww * 0.14, 0, 7);
            g.fill();
            g.fillRect(x + ww * 0.3, y + wh * 0.68, ww * 0.4, wh * 0.32);
          }
        }
        g.fillStyle = 'rgba(225,215,200,0.75)';
        g.fillRect(x, y + wh * 0.5 - 1, ww, 2);
        g.fillRect(x + ww * 0.5 - 0.8, y, 1.6, wh);
        g.fillStyle = o.trim;
        g.fillRect(x - 4, y + wh, ww + 8, 4);
        g.fillRect(x - 3, y - 5, ww + 6, 5);
      }
    if (o.esc) {
      g.strokeStyle = '#121317';
      for (let f = 0; f < o.floors; f++) {
        const y = 22 + f * fh + fh * 0.86;
        g.lineWidth = 3;
        g.strokeRect(w * 0.3, y, w * 0.4, 1);
        g.lineWidth = 1.2;
        for (let i = 0; i <= 10; i++) {
          g.beginPath();
          g.moveTo(w * (0.3 + i * 0.04), y);
          g.lineTo(w * (0.3 + i * 0.04), y - fh * 0.24);
          g.stroke();
        }
        g.strokeRect(w * 0.3, y - fh * 0.24, w * 0.4, fh * 0.12);
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(w * (f % 2 ? 0.34 : 0.66), y);
        g.lineTo(w * (f % 2 ? 0.6 : 0.4), y + fh);
        g.stroke();
      }
    }
    // cornice
    g.fillStyle = o.trim;
    g.fillRect(0, 0, w, 9);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.fillRect(0, 9, w, 4);
    g.fillStyle = o.trim;
    for (let i = 0; i < 12; i++) g.fillRect(i * (w / 12) + 6, 9, 8, 9);
    if (o.shop) {
      const y = h - base;
      g.fillStyle = o.shop;
      g.fillRect(0, y, w, base);
      g.fillStyle = o.trim;
      g.fillRect(0, y - 4, w, 6);
      for (const [x, ww] of [[14, 92], [150, 92]]) {
        const q = g.createLinearGradient(0, y + 20, 0, h);
        q.addColorStop(0, '#ffe0a0');
        q.addColorStop(1, '#c87a30');
        g.fillStyle = q;
        g.fillRect(x, y + 24, ww, base - 34);
        g.fillStyle = 'rgba(40,20,10,0.6)';
        for (let i = 0; i < 9; i++) g.fillRect(x + 4 + R() * (ww - 14), h - 12 - R() * 20, 5 + R() * 6, 24);
        g.fillStyle = o.shop;
        g.fillRect(x + ww / 2 - 1.5, y + 24, 3, base - 34);
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#efe8da' : o.awn || '#b8322a';
          g.beginPath();
          g.moveTo(x - 6 + (i * (ww + 12)) / 8, y + 8);
          g.lineTo(x - 6 + ((i + 1) * (ww + 12)) / 8, y + 8);
          g.lineTo(x - 6 + ((i + 1) * (ww + 12)) / 8, y + 27);
          g.arc(x - 6 + ((i + 0.5) * (ww + 12)) / 8, y + 27, (ww + 12) / 16, 0, Math.PI);
          g.fill();
        }
      }
      g.fillStyle = '#1c1a1e';
      g.fillRect(118, y + 14, 22, base - 14);
      g.fillStyle = '#ffd98a';
      g.fillRect(122, y + 20, 14, 18);
    }
  },
});

/** One side of a tower after dark: nothing but whose lights are on. */
export const tower = (R: Rnd, wall: string, lamps: string[], cols: number, rows: number, lit: number, band = false): Cell => ({
  w: 128,
  h: 384,
  paint(g, w, h) {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, wall);
    q.addColorStop(1, '#000');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    const cw = (w - 8) / cols;
    const rh = (h - 10) / rows;
    for (let r = 0; r < rows; r++) {
      const all = R() < 0.1;
      const none = R() < 0.18;
      const c0 = lamps[Math.floor(R() * lamps.length)];
      for (let c = 0; c < cols; c++) {
        const on = !none && (all || R() < lit);
        g.globalAlpha = on ? 0.45 + R() * 0.55 : 1;
        g.fillStyle = on ? (R() < 0.7 ? c0 : lamps[Math.floor(R() * lamps.length)]) : 'rgba(255,255,255,0.03)';
        if (band) g.fillRect(4 + c * cw, 5 + r * rh + rh * 0.3, cw - 0.6, rh * 0.42);
        else g.fillRect(4 + c * cw + cw * 0.2, 5 + r * rh + rh * 0.2, cw * 0.6, rh * 0.56);
      }
    }
    g.globalAlpha = 1;
  },
});

/** A shop sign: letters on a board, lit from in front. */
export const board = (text: string, bg: string, fg: string, edge: string, w = 256, h = 52, font = BIG): Cell => ({
  w,
  h,
  paint(g) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = edge;
    g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    words(g, text, w / 2, h / 2 + 2, h * 0.62, fg, font, w - 26);
  },
});

/** Letters bent out of glass tube, on nothing. */
export const neon = (text: string, col: string, w = 256, h = 96, font = PEN, under = ''): Cell => ({
  w,
  h,
  paint(g) {
    g.fillStyle = '#07060b';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = `${h * (under ? 0.5 : 0.66)}px ${font}`;
    const y = under ? h * 0.4 : h * 0.52;
    for (const [lw, c, a] of [[16, col, 0.16], [9, col, 0.4], [4.5, col, 1], [1.6, '#ffffff', 0.95]] as [number, string, number][]) {
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = lw;
      g.strokeText(text, w / 2, y, w - 30);
    }
    g.globalAlpha = 1;
    if (under) words(g, under, w / 2, h * 0.82, h * 0.2, '#ffffff', BIG, w - 40);
  },
});

/** The hoarding on the corner roof. */
export const grit: Cell = {
  w: 512,
  h: 256,
  paint(g, w, h) {
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, '#c8281e');
    q.addColorStop(1, '#7a0f14');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(118, 134);
    g.fillStyle = 'rgba(255,190,60,0.2)';
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI / 9);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(420, -28);
      g.lineTo(420, 28);
      g.fill();
    }
    // the can
    g.rotate(-0.22);
    g.fillStyle = '#d9dde2';
    g.beginPath();
    g.roundRect?.(-46, -86, 92, 172, 12);
    g.fill();
    g.fillStyle = '#15161a';
    g.fillRect(-46, -66, 92, 132);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(-34, -80, 12, 160);
    g.rotate(-Math.PI / 2);
    words(g, 'GRIT', 0, 4, 74, '#ffd23f');
    g.restore();
    words(g, 'GRIT COLA', 354, 92, 84, '#ffffff', BIG, 290);
    words(g, 'tastes like gravel', 354, 168, 38, '#ffd23f', PEN, 280);
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
  },
};

/** Something for the side of a building: a man going up for one, four storeys high. */
export const mural = (R: Rnd, a: string, b: string, c: string, line: string): Cell => ({
  w: 512,
  h: 256,
  paint(g, w, h) {
    g.fillStyle = a;
    g.fillRect(0, 0, w, h);
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.72);
    g.lineTo(w, h * 0.24);
    g.lineTo(w, h);
    g.fill();
    for (let i = 0; i < 11; i++) {
      g.strokeStyle = i % 2 ? c : '#f6efe0';
      g.globalAlpha = 0.5;
      g.lineWidth = 3 + R() * 8;
      g.beginPath();
      g.moveTo(-20, h * (0.86 - i * 0.02));
      g.quadraticCurveTo(w * 0.4, h * (0.9 - i * 0.05), w * 0.66, h * 0.3 + i * 5);
      g.stroke();
    }
    g.globalAlpha = 1;
    // him, all in one colour: trailing leg, body, arms and the stick he's bringing down
    g.strokeStyle = g.fillStyle = '#14141a';
    g.lineCap = g.lineJoin = 'round';
    const L = (lw: number, ...p: number[]) => {
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.stroke();
    };
    L(30, 196, 196, 250, 172, 292, 140);
    L(24, 292, 146, 330, 186, 312, 226);
    L(18, 196, 196, 160, 226);
    L(48, 292, 138, 326, 92);
    L(20, 330, 82, 372, 92, 404, 64);
    L(20, 324, 84, 356, 62, 390, 44);
    L(8, 356, 104, 452, 6);
    g.beginPath();
    g.arc(346, 54, 24, 0, 7);
    g.fill();
    g.strokeStyle = c;
    L(5, 452, 6, 462, 26, 484, 22, 496, 2);
    g.fillStyle = c;
    g.beginPath();
    g.arc(478, 34, 8, 0, 7);
    g.fill();
    g.save();
    g.translate(118, 74);
    g.rotate(-0.08);
    words(g, line, 0, 0, 58, '#f6efe0', PEN, 200);
    g.restore();
    // years of weather
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(90,60,46,${R() * 0.22})`;
      g.fillRect(R() * w, R() * h, 3 + R() * 9, 2);
    }
    for (let y = 0; y < h; y += 4) {
      g.fillStyle = 'rgba(0,0,0,0.07)';
      g.fillRect(0, y, w, 1);
    }
  },
});

/** The long side of a shipping container, in grey: the game tints it. */
export const steel = (name: string): Cell => ({
  w: 200,
  h: 86,
  paint(g, w, h) {
    g.fillStyle = '#c9c9c9';
    g.fillRect(0, 0, w, h);
    for (let x = 5; x < w - 5; x += 9) {
      g.fillStyle = 'rgba(0,0,0,0.34)';
      g.fillRect(x, 5, 3, h - 10);
      g.fillStyle = 'rgba(255,255,255,0.3)';
      g.fillRect(x + 4, 5, 2, h - 10);
    }
    if (name) words(g, name, w / 2, h / 2, 34, 'rgba(255,255,255,0.92)', BIG, w - 34);
    g.strokeStyle = '#8c8c8c';
    g.lineWidth = 6;
    g.strokeRect(2, 2, w - 4, h - 4);
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, 'rgba(0,0,0,0)');
    q.addColorStop(1, 'rgba(20,8,0,0.45)');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
  },
});

/** A stretch of forest seen from the ice, clear above the treetops. */
export const forest = (R: Rnd, near: string, far: string, snow: string): Cell => ({
  w: 512,
  h: 150,
  paint(g, w, h) {
    for (const [n, col, lo, hi, wd] of [[34, far, 0.55, 0.9, 20], [26, near, 0.5, 0.98, 28]] as [number, string, number, number, number][])
      for (let i = 0; i < n; i++) {
        const x = ((i + R() * 0.8) / n) * w;
        const t = h * (lo + R() * (hi - lo));
        const ww = wd * (0.7 + R() * 0.6);
        for (const dx of [-w, 0, w]) {
          for (let k = 0; k < 6; k++) {
            const y = h - t + (t * k) / 6;
            const r = ww * (0.16 + 0.17 * k);
            const yb = y + (t / 6) * 1.55;
            g.fillStyle = col;
            g.beginPath();
            g.moveTo(x + dx, y);
            g.lineTo(x + dx + r, yb);
            g.lineTo(x + dx, yb - 3);
            g.lineTo(x + dx - r, yb);
            g.fill();
            g.fillStyle = snow;
            g.globalAlpha = 0.85;
            g.beginPath();
            g.moveTo(x + dx, y);
            g.lineTo(x + dx + r * 0.82, yb - t / 28);
            g.lineTo(x + dx + r * 0.2, yb - t / 16);
            g.lineTo(x + dx - r * 0.34, yb - t / 22);
            g.fill();
            g.globalAlpha = 1;
          }
        }
      }
    g.fillStyle = near;
    g.fillRect(0, h - 5, w, 5);
  },
});

/** What the poster's selling, 60 across round the middle of it. */
function sketch(g: Q2, what: string, bg: string, fg: string) {
  g.fillStyle = fg;
  g.strokeStyle = fg;
  g.lineWidth = 4;
  g.lineCap = g.lineJoin = 'round';
  const disc = (x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const line = (...p: number[]) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  };
  const cross = (s: number) => {
    // a stick: shaft, throat, head
    line(-s * 20, 20, s * 6, -8);
    g.beginPath();
    g.moveTo(s * 6, -8);
    g.bezierCurveTo(s * 4, -20, s * 14, -26, s * 21, -21);
    g.bezierCurveTo(s * 25, -14, s * 18, -5, s * 6, -8);
    g.stroke();
  };
  if (what === 'GRIT') {
    g.fillRect(-13, -20, 26, 40);
    g.fillRect(-10, -24, 20, 4);
    g.fillStyle = bg;
    g.fillRect(-13, -8, 26, 14);
    words(g, 'GRIT', 0, -1, 12, fg, BIG, 24);
  } else if (what === 'LOST') cross(1);
  else if (what === 'NO BALL') {
    disc(0, 0, 13);
    g.strokeStyle = '#ff3a2a';
    g.beginPath();
    g.arc(0, 0, 21, 0, 7);
    g.stroke();
    line(-15, 15, 15, -15);
  } else if (what === 'WIN') {
    // or walk: a shoe
    g.beginPath();
    g.moveTo(-20, -14);
    g.lineTo(-6, -16);
    g.quadraticCurveTo(0, 0, 22, 4);
    g.lineTo(23, 13);
    g.lineTo(-21, 13);
    g.fill();
    g.strokeStyle = bg;
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) line(-3 + i * 5, -8 + i * 4, 3 + i * 5, -14 + i * 4);
    line(-21, 8, 23, 8);
  } else if (what === 'TACOS') {
    g.beginPath();
    g.arc(0, 12, 24, Math.PI, 0);
    g.fill();
    g.fillStyle = '#6fbf4a';
    for (let i = -3; i <= 3; i++) disc(i * 6.4, 12 - Math.sqrt(24 * 24 - i * i * 41) - 1, 4);
    g.fillStyle = '#e8a93a';
    g.beginPath();
    g.arc(0, 14, 22, Math.PI, 0);
    g.fill();
  } else if (what === 'BIG') {
    // the man himself
    disc(0, -4, 16);
    g.fillRect(-24, 14, 48, 14);
    g.fillStyle = bg;
    disc(-6, -7, 2.4);
    disc(6, -7, 2.4);
    g.fillRect(-9, 1, 18, 4);
    g.fillStyle = fg;
    g.fillRect(-19, -20, 38, 5);
    g.fillRect(-12, -28, 24, 10);
  } else if (what === 'NIGHT') {
    disc(0, 0, 19);
    g.fillStyle = bg;
    disc(9, -5, 17);
    g.fillStyle = fg;
    for (const [x, y] of [[12, -14], [20, 2], [9, 8]]) disc(x, y, 1.8);
  } else {
    // OX: boxes, and plenty of them
    for (const [x, y] of [[-21, 2], [1, 2], [-10, -18]]) {
      g.fillRect(x, y, 20, 18);
      g.fillStyle = bg;
      g.fillRect(x + 8, y, 4, 9);
      g.fillStyle = fg;
    }
  }
}

/** Sixty feet of station wall: white tile gone yellow, a band in the line's colour, whatever's been pasted on it. */
export const tiles = (R: Rnd, name: string, ads: [string, string, string, string][]): Cell => ({
  w: 512,
  h: 230,
  paint(g, w, h) {
    g.fillStyle = '#9a978a';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8)
      for (let x = 0; x < w; x += 12) {
        g.fillStyle = R() < 0.12 ? 'rgba(60,50,30,0.3)' : `rgba(255,255,240,${R() * 0.16})`;
        g.fillRect(x + ((y / 8) % 2) * 6, y, 11, 7);
      }
    g.fillStyle = '#d2521a';
    g.fillRect(0, 38, w, 22);
    g.fillStyle = '#1c1e22';
    g.fillRect(0, 34, w, 4);
    g.fillRect(0, 60, w, 4);
    g.fillRect(0, h - 26, w, 26);
    // the name in the tile
    g.fillStyle = '#14181f';
    g.fillRect(w / 2 - 98, 22, 196, 54);
    g.strokeStyle = '#e9d9a0';
    g.lineWidth = 3;
    g.strokeRect(w / 2 - 94, 26, 188, 46);
    words(g, name, w / 2, 51, 36, '#f4efe0', BIG, 170);
    ads.forEach(([bg, fg, t1, t2], i) => {
      const x = [24, 124, 322, 422][i];
      const y = 86;
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(x - 3, y - 3, 74, 100);
      g.fillStyle = bg;
      g.fillRect(x, y, 68, 94);
      g.fillStyle = fg;
      g.globalAlpha = 0.25;
      g.beginPath();
      g.arc(x + 34, y + 58, 30, 0, 7);
      g.fill();
      g.globalAlpha = 1;
      g.save();
      g.beginPath();
      g.rect(x, y, 68, 94);
      g.clip();
      g.translate(x + 34, y + 54);
      sketch(g, t1, bg, fg);
      g.restore();
      words(g, t1, x + 34, y + 16, 22, fg, BIG, 60);
      words(g, t2, x + 34, y + 85, 14, fg, PEN, 58);
      if (R() < 0.5) {
        // somebody's had a go at it with a marker
        g.strokeStyle = bg === '#2a2c33' ? '#e8e4da' : '#101014';
        g.lineWidth = 2.6;
        g.lineCap = 'round';
        g.beginPath();
        if (R() < 0.5) {
          g.moveTo(x + 10, y + 34);
          g.lineTo(x + 58, y + 74);
          g.moveTo(x + 58, y + 34);
          g.lineTo(x + 10, y + 74);
        } else for (let k = 0; k < 24; k++) g.lineTo(x + 12 + k * 1.9 + Math.sin(k * 1.3) * 7, y + 68 - k * 0.5 + Math.cos(k * 1.3) * 6);
        g.stroke();
      }
    });
    for (let i = 0; i < 26; i++) {
      // and it leaks
      const x = R() * w;
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, 'rgba(50,34,14,0.4)');
      q.addColorStop(1, 'rgba(50,34,14,0)');
      g.fillStyle = q;
      g.fillRect(x, 0, 2 + R() * 7, h * (0.4 + R() * 0.6));
    }
  },
});

/** The big doors, barred for the night, with the moon coming in between them. */
export const doors: Cell = {
  w: 384,
  h: 230,
  paint(g, w, h) {
    for (let i = 0; i < 32; i++) {
      g.fillStyle = ['#5c2a1c', '#6a3222', '#542619', '#62301f'][i % 4];
      g.fillRect((i * w) / 32, 0, w / 32 - 1, h);
    }
    g.strokeStyle = '#8a6a46';
    g.lineWidth = 12;
    for (const x of [6, w / 2 + 6]) {
      const ww = w / 2 - 12;
      g.strokeRect(x, 6, ww, h - 12);
      g.beginPath();
      g.moveTo(x, h - 6);
      g.lineTo(x + ww, 6);
      g.moveTo(x, 6);
      g.lineTo(x + ww, h - 6);
      g.stroke();
    }
    g.fillStyle = '#9ec4ff';
    g.fillRect(w / 2 - 2.5, 0, 5, h);
    g.fillStyle = '#4a3a28';
    g.fillRect(w * 0.2, h * 0.6, w * 0.6, 15);
  },
};

/** A pennant off the rafters. */
export const banner = (year: string, a: string, b: string): Cell => ({
  w: 84,
  h: 150,
  paint(g, w, h) {
    g.fillStyle = a;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    g.lineTo(w, h * 0.8);
    g.lineTo(w / 2, h);
    g.lineTo(0, h * 0.8);
    g.fill();
    g.strokeStyle = b;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(6, 6);
    g.lineTo(w - 6, 6);
    g.lineTo(w - 6, h * 0.78);
    g.lineTo(w / 2, h - 9);
    g.lineTo(6, h * 0.78);
    g.closePath();
    g.stroke();
    words(g, year, w / 2, h * 0.36, 34, b, BIG, w - 22);
    words(g, 'CHAMPS', w / 2, h * 0.6, 16, b, BIG, w - 24);
  },
});

/** Forty floors down: blocks, streets, everyone going somewhere. Tiles. */
export function streets(R: Rnd, k = 1): HTMLCanvasElement {
  const N = 512 * k;
  const [c, g] = canvas(N, N);
  g.scale(k, k);
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = i * 128 + 12;
      const y = j * 128 + 12;
      g.fillStyle = '#0b0914';
      g.fillRect(x, y, 104, 104);
      for (let n = 0; n < 34; n++) {
        g.fillStyle = ['#ffcf8a', '#ff5fb4', '#58e6ff', '#fff0d0'][Math.floor(R() * 4)];
        g.globalAlpha = 0.15 + R() * 0.5;
        g.fillRect(x + R() * 100, y + R() * 100, 1.5 + R() * 3, 1.5 + R() * 3);
      }
      g.globalAlpha = 1;
    }
  for (let i = 0; i < 4; i++) {
    const m = i * 128;
    for (let n = 0; n < 26; n++) {
      const t = R() * 512;
      // white coming, red going
      g.globalAlpha = 0.5 + R() * 0.5;
      g.fillStyle = '#fff2cc';
      g.fillRect(m + 3, t, 2.4, 4);
      g.fillRect(t, m + 3, 4, 2.4);
      g.fillStyle = '#ff3a26';
      g.fillRect(m + 7.5, R() * 512, 2.2, 4);
      g.fillRect(R() * 512, m + 7.5, 4, 2.2);
    }
    g.globalAlpha = 0.8;
    g.fillStyle = '#ffb45a';
    for (let t = 6; t < 512; t += 22) {
      g.fillRect(m + 0.4, t, 1.8, 1.8);
      g.fillRect(t, m + 0.4, 1.8, 1.8);
      g.fillRect(m + 11, t + 10, 1.8, 1.8);
      g.fillRect(t + 10, m + 11, 1.8, 1.8);
    }
    g.globalAlpha = 1;
  }
  return c;
}

// ---------------------------------------------------------------- the ground

/** Where something's stood: a box on the ground, how far it's turned, and how tall it is. */
export interface Foot {
  x: number;
  y: number;
  a: number;
  hx: number;
  hy: number;
  h: number;
}

const line = (g: Q2, x0: number, y0: number, x1: number, y1: number, w: number, col: string) => {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
};

const blot = (g: Q2, R: Rnd, n: number, cols: string[], r0: number, r1: number, a0: number, a1: number) => {
  for (let i = 0; i < n; i++) {
    const r = r0 + R() * (r1 - r0);
    g.globalAlpha = a0 + R() * (a1 - a0);
    g.fillStyle = cols[Math.floor(R() * cols.length)];
    g.beginPath();
    g.ellipse((R() * 2 - 1) * GX, (R() * 2 - 1) * GY, r, r * (0.35 + R() * 0.6), R() * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
};

const cracks = (g: Q2, R: Rnd, n: number, col: string, w: number, len = 5) => {
  g.strokeStyle = col;
  for (let i = 0; i < n; i++) {
    let x = (R() * 2 - 1) * GX;
    let y = (R() * 2 - 1) * GY;
    let an = R() * 7;
    g.lineWidth = w * (0.6 + R());
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      an += (R() - 0.5) * 1.3;
      x += Math.cos(an) * len * (0.5 + R());
      y += Math.sin(an) * len * (0.5 + R());
      g.lineTo(x, y);
    }
    g.stroke();
  }
};

/** Lamplight painted straight onto the ground. */
const pool = (g: Q2, x: number, y: number, r: number, col: string, a: number) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, col);
  q.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = a;
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
};

const stamp = (g: Q2, s: string, x: number, y: number, a: number, px: number, col: string, al: number, font = BIG) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(0.1, 0.1);
  g.globalAlpha = al;
  words(g, s, 0, 0, px * 10, col, font);
  g.restore();
};

type Ground = (g: Q2, R: Rnd, feet: Foot[]) => void;

/** Slabs of pavement between two edges, with a kerb down the side the road is. */
const path = (g: Q2, R: Rnd, x0: number, y0: number, x1: number, y1: number, kerb: 'l' | 'r' | 't' | 'b') => {
  g.fillStyle = '#6f6b64';
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let x = x0; x < x1; x += 5)
    for (let y = y0; y < y1; y += 5) {
      g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.16})` : `rgba(255,245,225,${R() * 0.1})`;
      g.fillRect(x + 0.12, y + 0.12, 4.76, 4.76);
    }
  g.fillStyle = '#a29c90';
  if (kerb === 'l') g.fillRect(x0, y0, 0.7, y1 - y0);
  if (kerb === 'r') g.fillRect(x1 - 0.7, y0, 0.7, y1 - y0);
  if (kerb === 't') g.fillRect(x0, y0, x1 - x0, 0.7);
  if (kerb === 'b') g.fillRect(x0, y1 - 0.7, x1 - x0, 0.7);
};

const GROUND: Record<string, Ground> = {
  // a corner lot: old tarmac, a street round two sides of it
  lot(g, R) {
    g.fillStyle = '#3d3c3e';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    blot(g, R, 130, ['#2c2b2e', '#4e4b4a', '#5a5450'], 4, 30, 0.05, 0.16);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(20,20,24,${0.18 + R() * 0.2})`;
      g.fillRect((R() * 2 - 1) * 150, (R() * 2 - 1) * 82, 8 + R() * 26, 5 + R() * 12);
    }
    cracks(g, R, 46, 'rgba(12,12,14,0.6)', 0.28);
    // the roads
    const road = '#2b2b2f';
    g.fillStyle = road;
    g.fillRect(148, -GY, 26, GY * 2);
    g.fillRect(-GX, 88, GX * 2, 14);
    g.fillRect(-GX, -102, GX * 2, 14);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (const x of [153.6, 157.6, 163.6, 167.6]) g.fillRect(x, -GY, 2, GY * 2);
    path(g, R, 141, -84, 148, 84, 'r');
    path(g, R, 174, -GY, 183, GY, 'l');
    path(g, R, -GX, 102, 148, 109, 't');
    path(g, R, -GX, -109, 148, -102, 'b');
    path(g, R, -GX, 83, 141, 88, 'b');
    path(g, R, -GX, -88, 141, -83, 't');
    for (const x of [160.4, 161.5]) line(g, x, -84, x, 84, 0.42, '#c79a2c');
    for (const y of [94.6, 95.6, -94.6, -95.6]) line(g, -GX, y, 146, y, 0.4, '#c79a2c');
    for (const y of [-84, 78]) for (let k = 0; k < 7; k++) {
      g.fillStyle = 'rgba(220,216,206,0.78)';
      g.fillRect(149.6 + k * 3.5, y, 1.9, 7);
    }
    for (let k = 0; k < 5; k++) {
      g.fillStyle = 'rgba(220,216,206,0.7)';
      g.fillRect(140 - 0.4, 89.4 + k * 2.6, 8, 1.4);
      g.fillRect(140 - 0.4, -100.6 + k * 2.6, 8, 1.4);
    }
    for (const [x, y] of [[156, 34], [166, -44], [118, 92], [60, -96], [-40, 94], [128, 24], [-126, 10]]) {
      g.fillStyle = '#1b1b1e';
      g.beginPath();
      g.arc(x, y, 1.5, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(150,146,140,0.5)';
      g.lineWidth = 0.2;
      g.stroke();
    }
    // somebody's chalk
    g.strokeStyle = 'rgba(240,236,220,0.6)';
    g.lineWidth = 0.22;
    for (let k = 0; k < 7; k++) {
      const two = k === 2 || k === 5;
      for (const s of two ? [-1.5, 1.5] : [0]) g.strokeRect(107 + k * 2.6, 34 + s - 1.4, 2.5, 2.8);
    }
    stamp(g, 'RATS', 137, -6, -Math.PI / 2, 8, '#d9412b', 0.4, PEN);
    stamp(g, 'NO PARKING', 128, 8, -Math.PI / 2, 4.4, '#e8c531', 0.42);
    stamp(g, 'EVER', 133, 8, -Math.PI / 2, 4.4, '#e8c531', 0.42);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) line(g, -104 - i * 11, s * 66, -104 - i * 11, s * 46, 0.4, 'rgba(230,226,214,0.55)');
    for (const y of [-62, 0, 62]) pool(g, 153, y, 24, '#a8662a', 0.5);
    for (const y of [-31, 31]) pool(g, 170, y, 22, '#a8662a', 0.4);
    pool(g, 176, -57, 30, '#8a5a24', 0.4);
    pool(g, 176, 74, 34, '#8a5a24', 0.45);
  },

  // slabs, rails for the crane, and an edge you'd want to see coming
  docks(g, R) {
    g.fillStyle = '#4a545e';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    for (let x = -GX; x < GX; x += 20)
      for (let y = -GY; y < GY; y += 20) {
        g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.18})` : `rgba(190,210,225,${R() * 0.1})`;
        g.fillRect(x, y, 20, 20);
        line(g, x, y, x + 20, y, 0.3, 'rgba(12,16,20,0.6)');
        line(g, x, y, x, y + 20, 0.3, 'rgba(12,16,20,0.6)');
      }
    blot(g, R, 120, ['#2c343c', '#6a5038', '#2a2e33', '#66727c'], 3, 22, 0.06, 0.2);
    cracks(g, R, 22, 'rgba(8,10,12,0.55)', 0.26);
    for (const x of [104, 148]) {
      g.fillStyle = '#191c20';
      g.fillRect(x - 1.1, -GY, 2.2, GY * 2);
      line(g, x - 0.4, -GY, x - 0.4, GY, 0.3, '#98a4ae');
      line(g, x + 0.4, -GY, x + 0.4, GY, 0.3, '#98a4ae');
    }
    // the edge
    g.save();
    g.beginPath();
    g.rect(149.6, -GY, 2.4, GY * 2);
    g.clip();
    g.fillStyle = '#d8a21e';
    g.fillRect(149, -GY, 4, GY * 2);
    g.fillStyle = '#15171a';
    for (let y = -GY - 6; y < GY; y += 5) {
      g.beginPath();
      g.moveTo(149, y);
      g.lineTo(153, y + 4);
      g.lineTo(153, y + 6.5);
      g.lineTo(149, y + 2.5);
      g.fill();
    }
    g.restore();
    // bays for boxes
    g.strokeStyle = 'rgba(232,190,60,0.55)';
    g.lineWidth = 0.4;
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      g.strokeRect(-136 + i * 25, s * 82 - 5, 21, 10);
      stamp(g, `${s < 0 ? 'A' : 'B'}${i + 1}`, -126 + i * 25, s * 73.5, 0, 4, '#e8be3c', 0.5);
    }
    g.fillStyle = 'rgba(232,190,60,0.5)';
    for (let i = 0; i < 9; i++) {
      g.save();
      g.beginPath();
      g.rect(118, -36, 16, 28);
      g.clip();
      g.fillRect(104 + i * 5, -40, 1.6, 40);
      g.restore();
    }
    stamp(g, 'KEEP CLEAR', 139, -20, -Math.PI / 2, 5, '#e8be3c', 0.55);
    stamp(g, 'PIER 9', 139, 26, -Math.PI / 2, 9, '#dfe6ec', 0.3);
    for (const [x, y, r] of [[116, 42, 26], [110, -62, 24], [146, 0, 30], [150, -76, 26], [150, 66, 28], [70, 78, 24], [70, -78, 24]]) pool(g, x, y, r, '#a86a24', 0.55);
  },

  // two feet of snow, and who's been across it
  frost(g, R, feet) {
    g.fillStyle = '#dde8f0';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    blot(g, R, 150, ['#c2d6e6', '#f6fbff', '#b4cade'], 5, 34, 0.08, 0.22);
    const track = (pts: number[]) => {
      for (const o of [-1.7, 1.7]) {
        g.strokeStyle = 'rgba(120,148,172,0.5)';
        g.lineWidth = 1.1;
        g.setLineDash([]);
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i] + o * 0.8, pts[i + 1] + o * 0.6);
        g.stroke();
        g.strokeStyle = 'rgba(86,112,138,0.5)';
        g.setLineDash([0.4, 0.55]);
        g.stroke();
      }
      g.setLineDash([]);
    };
    track([118, -52, 132, -62, 150, -74, 176, -84, 200, -92]);
    track([-120, 52, -140, 66, -168, 78, -200, 84]);
    const walk = (x0: number, y0: number, x1: number, y1: number, bend: number) => {
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 1.5);
      const a = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const b = Math.sin(t * Math.PI) * bend;
        const s = (i % 2 ? 0.55 : -0.55) + b;
        g.fillStyle = 'rgba(96,126,154,0.55)';
        g.beginPath();
        g.ellipse(x0 + (x1 - x0) * t - Math.sin(a) * s, y0 + (y1 - y0) * t + Math.cos(a) * s, 0.62, 0.3, a, 0, 7);
        g.fill();
      }
    };
    walk(118, 49, 103, 34, 3);
    walk(118, 50, 108, 60, -2);
    walk(118, 50, 146, 12, 6);
    walk(146, 12, 128, -44, -5);
    walk(122, 48, 104, 36, 1);
    walk(-116, 50, -103, 34, 3);
    walk(108, 60, 60, 76, 3);
    walk(60, 76, -30, 80, -4);
    walk(100, -44, 40, -78, 4);
    // the way through that somebody's cleared
    g.strokeStyle = 'rgba(150,172,190,0.6)';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(116, 48);
    g.quadraticCurveTo(108, 42, 101, 38);
    g.stroke();
    for (const f of feet) if (f.h > 20) {
      g.fillStyle = 'rgba(120,150,180,0.3)';
      g.beginPath();
      g.arc(f.x, f.y, 9, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillRect((R() * 2 - 1) * GX, (R() * 2 - 1) * GY, 0.25, 0.25);
    }
    pool(g, 112, 46, 20, '#50381c', 0.6);
  },

  // the platforms, and the line between them
  subway(g, R) {
    g.fillStyle = '#47453f';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    for (let x = -GX; x < GX; x += 4)
      for (let y = -GY; y < GY; y += 4) {
        g.fillStyle = (x + y) % 8 ? `rgba(0,0,0,${0.08 + R() * 0.12})` : `rgba(220,214,190,${R() * 0.12})`;
        g.fillRect(x + 0.1, y + 0.1, 3.8, 3.8);
      }
    blot(g, R, 90, ['#2c2a26', '#5a4a34', '#1f1e1c'], 3, 22, 0.06, 0.2);
    cracks(g, R, 16, 'rgba(10,10,10,0.5)', 0.2);
    // the edge you stand behind
    for (const x of [134, 164.5]) {
      g.fillStyle = '#c99a1c';
      g.fillRect(x, -GY, 3.5, GY * 2);
      g.fillStyle = 'rgba(80,56,8,0.6)';
      for (let y = -GY; y < GY; y += 1) for (let k = 0; k < 4; k++) g.fillRect(x + 0.3 + k * 0.85, y, 0.4, 0.5);
    }
    for (const y of [-54, 0, 54]) stamp(g, 'MIND THE GAP', 131, y, -Math.PI / 2, 4.2, '#e9dfc0', 0.5);
    // ballast, sleepers, rails
    g.fillStyle = '#211e1b';
    g.fillRect(137.6, -GY, 26.8, GY * 2);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = ['#38332d', '#171512', '#4a443b'][i % 3];
      g.fillRect(137.6 + R() * 26, (R() * 2 - 1) * GY, 0.7, 0.6);
    }
    for (let y = -GY; y < GY; y += 3.4) {
      g.fillStyle = '#33261a';
      g.fillRect(144.6, y, 12.8, 1.4);
    }
    for (const x of [147.4, 154.6]) {
      g.fillStyle = '#0c0c0d';
      g.fillRect(x - 0.6, -GY, 1.2, GY * 2);
      g.fillStyle = '#b8bcc0';
      g.fillRect(x - 0.22, -GY, 0.44, GY * 2);
    }
    g.fillStyle = '#7a5a2a';
    g.fillRect(159.4, -GY, 0.8, GY * 2);
    for (const s of [-1, 1]) line(g, -GX, s * 65.4, 134, s * 65.4, 0.5, 'rgba(210,82,26,0.6)');
    for (const y of [-40, 0, 40]) pool(g, 122, y, 26, '#5a6650', 0.4);
  },

  // felt and gravel, a pad for the helicopter, neon off everything
  roof(g, R) {
    g.fillStyle = '#272236';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    for (let x = -GX; x < GX; x += 12) {
      g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '150,140,190'},${R() * 0.12})`;
      g.fillRect(x, -GY, 12, GY * 2);
      line(g, x, -GY, x, GY, 0.35, 'rgba(8,6,14,0.7)');
    }
    for (let i = 0; i < 3200; i++) {
      g.fillStyle = i % 2 ? 'rgba(180,170,220,0.12)' : 'rgba(0,0,0,0.25)';
      g.fillRect((R() * 2 - 1) * GX, (R() * 2 - 1) * GY, 0.6, 0.6);
    }
    blot(g, R, 60, ['#14101f', '#3a3350'], 3, 20, 0.08, 0.22);
    // the pad
    g.save();
    g.translate(130, -62);
    g.fillStyle = '#1b2733';
    g.beginPath();
    g.arc(0, 0, 24, 0, 7);
    g.fill();
    g.strokeStyle = '#e8c531';
    g.lineWidth = 1.5;
    g.stroke();
    g.strokeStyle = '#dfe6ee';
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(0, 0, 21, 0, 7);
    g.stroke();
    g.rotate(2.6);
    g.fillStyle = '#dfe6ee';
    g.fillRect(-7, -8, 3, 16);
    g.fillRect(4, -8, 3, 16);
    g.fillRect(-5, -1.5, 10, 3);
    g.restore();
    // boards to walk on
    for (const y of [-34, 34]) for (let x = 104; x < 150; x += 3) {
      g.fillStyle = `rgba(120,96,80,${0.4 + R() * 0.3})`;
      g.fillRect(x, y - 2, 2.6, 4);
    }
    for (let x = -130; x < 160; x += 36) {
      pool(g, x, 90, 26, x % 72 ? '#7a1450' : '#0f5a72', 0.7);
      pool(g, x, -90, 26, x % 72 ? '#0f5a72' : '#7a1450', 0.7);
    }
    pool(g, 150, 0, 40, '#7a1450', 0.6);
    pool(g, 130, -62, 28, '#0c3a4c', 0.7);
    pool(g, 114, 56, 22, '#6a4420', 0.6);
  },

  // ninety years of straw trodden into the dirt
  barn(g, R) {
    g.fillStyle = '#4c3826';
    g.fillRect(-GX, -GY, GX * 2, GY * 2);
    blot(g, R, 150, ['#35261a', '#6a5034', '#7a6242'], 4, 26, 0.06, 0.2);
    for (let i = 0; i < 5200; i++) {
      const x = (R() * 2 - 1) * 160;
      const y = (R() * 2 - 1) * 84;
      const a = R() * 7;
      const l = 0.6 + R() * 1.5;
      line(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.16, ['rgba(214,180,96,0.6)', 'rgba(176,140,70,0.6)', 'rgba(240,214,140,0.45)', 'rgba(60,40,22,0.6)'][i % 4]);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 30; i++) {
      // where the wheels go in and out
      const y = s * (50 + R() * 1.4);
      line(g, 100 + i * 2, y - 4, 102 + i * 2, y - 4, 1.3, 'rgba(30,20,12,0.35)');
      line(g, 100 + i * 2, y + 4, 102 + i * 2, y + 4, 1.3, 'rgba(30,20,12,0.35)');
    }
    for (const x of [-90, -30, 30, 90]) for (const s of [-1, 1]) pool(g, x, s * 68, 16, '#6a4418', 0.4);
    pool(g, 112, 50, 24, '#6a4418', 0.5);
    pool(g, 112, -50, 24, '#6a4418', 0.5);
  },
};

/** The ground past the boards, with the shade under whatever's stood on it. `sun` is the way shadows fall, per foot of height. */
export function groundArt(a: Arena, R: Rnd, feet: Foot[], sun: [number, number], q: number): HTMLCanvasElement {
  const [c, g] = canvas(q > 0 ? 2048 : 1024, q > 0 ? 1024 : 512);
  const kx = c.width / (GX * 2);
  const ky = c.height / (GY * 2);
  const units = (k: Q2) => k.transform(kx, 0, 0, ky, c.width / 2, c.height / 2);
  g.save();
  units(g);
  (GROUND[a.id] || GROUND.lot)(g, R, feet);
  g.restore();
  const box = (k: Q2, f: Foot, grow: number, dx = 0, dy = 0) => {
    const [ca, sa] = [Math.cos(f.a), Math.sin(f.a)];
    const P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => {
      const u = i * (f.hx + grow);
      const v = j * (f.hy + grow);
      return [f.x + ca * u - sa * v + dx, f.y + sa * u + ca * v + dy];
    });
    k.beginPath();
    P.forEach(([x, y], i) => k[i ? 'lineTo' : 'moveTo'](x, y));
    k.closePath();
    k.fill();
  };
  soft(g, c.width, c.height, 7, (k) => {
    units(k);
    k.fillStyle = a.id === 'frost' ? 'rgba(52,84,122,0.5)' : 'rgba(0,0,0,0.5)';
    // thrown by the sun, a slice at a time
    if (sun[0] || sun[1]) for (const f of feet) for (let i = 0; i < 6; i++) box(k, f, -0.2, (sun[0] * Math.min(f.h, 15) * i) / 5, (sun[1] * Math.min(f.h, 15) * i) / 5);
  });
  soft(g, c.width, c.height, 5, (k) => {
    units(k);
    k.fillStyle = a.id === 'frost' ? 'rgba(40,70,108,0.62)' : 'rgba(0,0,0,0.72)';
    for (const f of feet) box(k, f, 0.7);
  });
  // gone by the edge, into the plain ground round it
  g.globalCompositeOperation = 'destination-in';
  for (const [x0, y0, x1, y1] of [[0, 0, c.width, 0], [0, 0, 0, c.height]]) {
    const e = g.createLinearGradient(x0, y0, x1, y1);
    e.addColorStop(0, 'rgba(0,0,0,0)');
    e.addColorStop(0.09, '#000');
    e.addColorStop(0.91, '#000');
    e.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = e;
    g.fillRect(0, 0, c.width, c.height);
  }
  return c;
}
