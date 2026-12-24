// A PLAYER'S CARD, drawn: him in his kit over a splash of the crew's paint, a frame made of whatever he's earned (concrete,
// copper, chrome, gold, holo), what he's good at and what he's done. One canvas, so what's on the screen is what gets sent.
import { careerOf } from '../career';
import { capOf, overall, shortName } from '../data/teams';
import { getCrew } from '../game/crew3';
import { getModels } from '../game/models';
import { FONT, FONT2, lum, portrait, shade } from '../game/render';
import { TRAITS } from '../sim/traits';
import type { Attrs, TeamDef } from '../sim/types';

export const CARD_W = 720;
export const CARD_H = 1008;

export interface Stock {
  /** From this overall up. */
  at: number;
  name: string;
  /** The frame, top to bottom, and the colour that goes with it. */
  m: string[];
  ink: string;
}
export const STOCKS: Stock[] = [
  { at: 0, name: 'CONCRETE', m: ['#a3a7ae', '#7d8189', '#b4b8be', '#6b6f77', '#9a9ea6'], ink: '#d3d7de' },
  { at: 70, name: 'COPPER', m: ['#ffc79a', '#a8542a', '#f0a06a', '#7c3617', '#d98a55'], ink: '#ffb07a' },
  { at: 77, name: 'CHROME', m: ['#ffffff', '#8794a6', '#e8f0fb', '#5b687c', '#c9d6e8'], ink: '#dbe8fb' },
  { at: 84, name: 'GOLD', m: ['#fff3b0', '#c98a12', '#ffe27a', '#8f5a05', '#ffd23f'], ink: '#ffdb4d' },
  { at: 91, name: 'HOLO', m: ['#8ffcff', '#b06bff', '#ffd0f4', '#4a7dff', '#7dffc4'], ink: '#b8f5ff' },
];
export const stockOf = (ovr: number) => STOCKS.reduce((s, q) => (ovr >= q.at ? q : s));
/** What he's got to get to for the next one, or null if there isn't one. */
export const nextStock = (ovr: number) => STOCKS.find((q) => q.at > ovr) ?? null;

const POS = { F: 'FORWARD', T: 'TRANSITION', D: 'DEFENCE', G: 'GOALIE' };
const STATS: [keyof Attrs, string][] = [['spd', 'SPD'], ['sht', 'SHT'], ['pow', 'POW'], ['stk', 'STK'], ['def', 'DEF'], ['tgh', 'TGH']];

function dice(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 7;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const page = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** The card's outline, `d` in from the edge: two corners cut off it. */
export function outline(g: CanvasRenderingContext2D, d: number) {
  const k = 62 - d * 0.6;
  const x1 = CARD_W - d;
  const y1 = CARD_H - d;
  g.beginPath();
  g.moveTo(d + k, d);
  g.lineTo(x1, d);
  g.lineTo(x1, y1 - k);
  g.lineTo(x1 - k, y1);
  g.lineTo(d, y1);
  g.lineTo(d, d + k);
  g.closePath();
}

/** Text squeezed into the room there is. */
function fit(g: CanvasRenderingContext2D, t: string, px: number, w: number, it = '', face = FONT) {
  g.font = `${it}${px}px ${face}`;
  const m = g.measureText(t).width;
  if (m > w) g.font = `${it}${Math.floor((px * w) / m)}px ${face}`;
}

/** A bucket of paint thrown at a wall. */
function splat(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, rnd: () => number) {
  g.fillStyle = col;
  const n = 40;
  const at: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const spike = rnd() < 0.3 ? 1.12 + rnd() * 0.5 : 0.84 + rnd() * 0.16;
    at.push([x + Math.cos(a) * r * spike * 1.06, y + Math.sin(a) * r * spike]);
  }
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = at[i];
    const q = at[(i + 1) % n];
    const m: [number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (i) g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    else g.moveTo(m[0], m[1]);
  }
  g.closePath();
  g.fill();
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (1.12 + rnd() * 0.75);
    g.beginPath();
    g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, 3 + rnd() * 13, 3 + rnd() * 9, a, 0, 7);
    g.fill();
  }
  // and it runs
  for (let i = 0; i < 6; i++) {
    const dx = x + (rnd() - 0.5) * r * 1.5;
    const w = 5 + rnd() * 6;
    const l = r * (0.5 + rnd() * 0.65);
    g.beginPath();
    g.roundRect(dx, y + r * 0.45, w, l, w / 2);
    g.fill();
  }
}

/** Him, cut out, with a white edge round him like a sticker. */
function cutout(team: TeamDef, i: number, w: number, h: number): HTMLCanvasElement {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const him = page(1, 1);
  // (stick on the side it isn't in his face)
  portrait(him, team, i, false, false, team.roster[i].hand < 0 ? -0.36 : 0.42, i === 5 ? 'body' : 'bust', [w / dpr, h / dpr]);
  const flat = page(him.width, him.height);
  const f = flat.getContext('2d')!;
  f.drawImage(him, 0, 0);
  f.globalCompositeOperation = 'source-in';
  f.fillStyle = '#ffffff';
  f.fillRect(0, 0, flat.width, flat.height);
  const out = page(w, h);
  const g = out.getContext('2d')!;
  for (let a = 0; a < 16; a++) g.drawImage(flat, Math.cos((a / 16) * Math.PI * 2) * 6, Math.sin((a / 16) * Math.PI * 2) * 6, w, h);
  g.drawImage(him, 0, 0, w, h);
  return out;
}

/** Everything about him on one card. Give it a moment: the models might still be on their way. */
export async function drawCard(team: TeamDef, i: number): Promise<HTMLCanvasElement> {
  await Promise.all([getModels(), getCrew(), document.fonts?.load(`40px ${FONT}`), document.fonts?.load(`40px ${FONT2}`)]).catch(() => {});
  const p = team.roster[i];
  const ovr = overall(p);
  const S = stockOf(ovr);
  const rnd = dice(p.num * 31 + team.name.length * 7 + i);
  const cv = page(CARD_W, CARD_H);
  const g = cv.getContext('2d')!;
  const W = CARD_W;
  const H = CARD_H;
  const metal = (x0: number, y0: number, x1: number, y1: number) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    S.m.forEach((c, k) => l.addColorStop(k / (S.m.length - 1), c));
    return l;
  };

  // ---- the frame
  outline(g, 0);
  g.fillStyle = metal(0, 0, W, H);
  g.fill();
  g.save();
  outline(g, 0);
  g.clip();
  // brushed, or poured
  for (let k = 0; k < (S.at ? 260 : 1500); k++) {
    g.fillStyle = k % 2 ? `rgba(255,255,255,${0.05 + rnd() * 0.12})` : `rgba(0,0,0,${0.04 + rnd() * 0.12})`;
    if (S.at) g.fillRect(rnd() * W - 200, rnd() * H, 260 + rnd() * 300, 1);
    else {
      const q = 1 + rnd() * 3.4;
      g.fillRect(rnd() * W, rnd() * H, q, q);
    }
  }
  g.restore();

  // ---- the wall behind him
  g.save();
  outline(g, 26);
  g.clip();
  const pale = lum(team.c1) > 0.7;
  const c1 = pale ? shade(team.c1, -0.35) : team.c1;
  const sky = g.createLinearGradient(0, 0, 0, H * 0.78);
  sky.addColorStop(0, shade(c1, -0.42));
  sky.addColorStop(0.55, shade(c1, -0.08));
  sky.addColorStop(1, shade(c1, -0.6));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // bricks
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = 3;
  for (let y = 0, r = 0; y < 760; y += 44, r++) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    for (let x = r % 2 ? 0 : 56; x < W; x += 112) {
      g.moveTo(x, y);
      g.lineTo(x, y + 44);
    }
    g.stroke();
    for (let x = r % 2 ? 0 : -56; x < W; x += 112) {
      const k = rnd();
      g.fillStyle = k < 0.5 ? `rgba(255,255,255,${k * 0.07})` : `rgba(0,0,0,${(k - 0.5) * 0.18})`;
      g.fillRect(x + 2, y + 2, 108, 40);
    }
  }
  const paint = lum(team.c2) < 0.08 ? '#f2efe6' : team.c2;
  splat(g, W * 0.52, 372, 226, paint, rnd);
  // his number, big enough to read from across the street
  g.save();
  g.translate(W * 0.5, 402);
  g.rotate(-0.07);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `italic 470px ${FONT}`;
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.strokeStyle = shade(c1, -0.55);
  g.globalAlpha = 0.9;
  g.strokeText(String(p.num), 0, 0);
  g.globalAlpha = 0.22;
  g.fillStyle = shade(c1, -0.4);
  g.fillText(String(p.num), 0, 0);
  g.restore();
  // dots, thick at the bottom
  g.fillStyle = 'rgba(8,9,12,0.5)';
  for (let y = 420; y < 780; y += 15)
    for (let x = (y / 15) % 2 ? 0 : 7.5; x < W; x += 15) {
      const r = ((y - 420) / 340) * 7.2;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }

  // ---- him
  const pw = 640;
  const ph = 700;
  const him = cutout(team, i, pw, ph);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 26;
  g.shadowOffsetY = 12;
  g.drawImage(him, (W - pw) / 2, i === 5 ? 30 : 48, pw, ph);
  g.restore();

  // ---- the plate along the bottom
  g.beginPath();
  g.moveTo(0, 668);
  g.lineTo(W, 614);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.closePath();
  g.fillStyle = '#0e0f13';
  g.fill();
  g.beginPath();
  g.moveTo(0, 668);
  g.lineTo(W, 614);
  g.lineTo(W, 624);
  g.lineTo(0, 678);
  g.closePath();
  g.fillStyle = metal(0, 662, W, 612);
  g.fill();
  g.restore();

  const slant = -0.075;
  g.textBaseline = 'alphabetic';
  const name = shortName(p.name).toUpperCase();
  const first = p.name.includes('"') ? '' : p.name.trim().split(/\s+/).slice(0, -1).join(' ').toUpperCase();
  g.save();
  g.translate(56, 814);
  g.rotate(slant);
  if (first) {
    g.fillStyle = S.ink;
    fit(g, first, 30, 300);
    g.fillText(first, 8, -107);
  }
  g.lineJoin = 'round';
  g.lineWidth = 14;
  g.strokeStyle = '#0e0f13';
  fit(g, name, 112, 600, 'italic ');
  g.strokeText(name, 0, 0);
  g.fillStyle = '#ffffff';
  g.fillText(name, 0, 0);
  g.restore();

  // ---- six numbers
  const list: [keyof Attrs, string][] = i === 5 ? [['gk', 'SAVES'], ['spd', 'SPD'], ['stk', 'STK'], ['tgh', 'TGH']] : STATS;
  const best = [...list].sort((a, b) => p.a[b[0]] - p.a[a[0]]).slice(0, 2).map((q) => q[0]);
  const cw = (W - 104) / list.length;
  g.textAlign = 'center';
  list.forEach(([k, n], j) => {
    const x = 52 + cw * (j + 0.5);
    g.fillStyle = best.includes(k) ? S.ink : '#ffffff';
    g.font = `56px ${FONT}`;
    g.fillText(String(Math.round(p.a[k])), x, 878);
    g.fillStyle = '#8f949f';
    g.font = `22px ${FONT}`;
    g.fillText(n, x, 908);
    if (j) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(52 + cw * j - 1, 834, 2, 70);
    }
  });

  // ---- what he's done
  const c = careerOf(p);
  const s = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 'S'}`;
  const line = c.gp ? [s(c.gp, 'GAME'), s(c.g, 'GOAL'), s(c.a, 'ASSIST'), c.hat ? s(c.hat, 'HAT TRICK') : ''].filter(Boolean).join('   ·   ') : 'HAS IT ALL TO DO';
  g.fillStyle = '#d5d8df';
  fit(g, line, 27, W - 180);
  g.textAlign = 'left';
  g.fillText(line, 56, 957);

  // ---- the sign in the corner: how good he is
  const ox = 122;
  const oy = 146;
  const oct = (r: number) => {
    g.beginPath();
    for (let k = 0; k < 8; k++) g.lineTo(ox + Math.cos((k + 0.5) * (Math.PI / 4)) * r, oy + Math.sin((k + 0.5) * (Math.PI / 4)) * r);
    g.closePath();
  };
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 18;
  g.shadowOffsetY = 6;
  oct(88);
  g.fillStyle = metal(ox - 80, oy - 80, ox + 80, oy + 80);
  g.fill();
  g.restore();
  oct(76);
  g.fillStyle = '#0e0f13';
  g.fill();
  g.textAlign = 'center';
  g.fillStyle = S.ink;
  g.font = `italic 92px ${FONT}`;
  g.fillText(String(ovr), ox - 4, oy + 24);
  g.fillStyle = '#ffffff';
  fit(g, POS[p.pos], 21, 104);
  g.fillText(POS[p.pos], ox, oy + 53);

  // ---- and in the other one: whose he is
  const tag = (t: string, y: number, bg: string, ink: string, px = 30) => {
    g.font = `${px}px ${FONT}`;
    const w = g.measureText(t).width + 30;
    g.save();
    g.translate(W - 44, y);
    g.transform(1, 0, -0.16, 1, 0, 0);
    g.fillStyle = bg;
    g.fillRect(-w, -px * 0.98, w, px * 1.34);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.fillText(t, -w / 2, px * 0.12);
    g.restore();
  };
  tag(team.name.replace(/^The /, '').toUpperCase(), 84, '#0e0f13', '#ffffff', 28);
  let y = 134;
  if (capOf(team) === i) {
    tag('CAPTAIN', y, '#ffd23f', '#14151a', 28);
    y += 50;
  }
  if (p.lv && p.lv > 1) {
    tag(`LEVEL ${p.lv}`, y, S.m[1], '#ffffff', 24);
    y += 44;
  }
  if (p.trait) {
    const T = TRAITS[p.trait];
    g.save();
    g.translate(W - 44, 602);
    g.rotate(slant);
    g.textAlign = 'right';
    g.lineJoin = 'round';
    g.lineWidth = 11;
    g.strokeStyle = '#0e0f13';
    g.fillStyle = T.color;
    g.font = `46px ${FONT2}`;
    g.strokeText(T.name, 0, 0);
    g.fillText(T.name, 0, 0);
    g.restore();
  }
  return cv;
}
