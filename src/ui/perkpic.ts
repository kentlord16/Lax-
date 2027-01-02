// THE PICTURE ON A PERK'S CARD: one of your own men caught in the middle of doing it, with a wall of paint behind him.
// Two sheets, so the card can slide one against the other: `back` is the paint, `front` is him and whatever flies about.
import { dense } from '../fit';
import type { Act } from '../game/scene3d';
import { FONT, portrait } from '../game/render';
import { MIXES } from '../run';
import { type Attrs, PS, type TeamDef } from '../sim/types';

type G = CanvasRenderingContext2D;
/** Which hand it looks best from. */
type Pose = Act & { face: number; hand?: number };
interface Pic {
  act: Pose;
  /** Who's best placed to show you. */
  who: keyof Attrs;
  /** Bright, and deep. */
  c: [string, string];
  /** Behind him, over the paint; and in front of him. Both are drawn on a sheet 250 wide by 150 high. */
  back?: (g: G, r: () => number, c: string) => void;
  front?: (g: G, r: () => number, c: string) => void;
  /** Copies of him trailing behind: how many, how far apart, which way. */
  ghosts?: [number, number, number];
  /** Whoever it's being done to: how he's taking it, and where (middle of him, and how big). `gk`: it's the goalie. */
  foes?: { act: Pose; at: [number, number, number]; turn?: number; gk?: boolean }[];
  /** A MIX: these two pictures' walls, torn and taped together. */
  mix?: [string, string];
}
export const PIC_W = 250;
export const PIC_H = 150;

const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const TAU = Math.PI * 2;
const A = (c: string, a: number) => {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------------------------------------------------------------- what he's doing

const RUN = { run: 25, ph: 0.06, cam: [3.95, 15.6, -1.4] as [number, number, number] };
const ACTS = {
  run: { hand: 1, ...RUN, face: 0.72, to: [0.12, 0], roll: 0.08 },
  charge: { hand: -1, ...RUN, face: -0.3, ph: 0.56, cam: [4.0, 14.6, -2.4], open: 0.8, mad: 1 },
  cradle: { hand: -1, ...RUN, face: -0.95, ball: true, ph: 0.55, to: [-0.1, 0] },
  cut: { hand: -1, ...RUN, face: -0.5, ball: true, ph: 0.08, roll: -0.34, cam: [3.95, 15.6, -0.8], to: [-0.16, 0.02] },
  wind: { hand: 1, face: -0.85, ball: true, p: { charge: 1 }, cam: [4.5, 12.8, -1.4], to: [-0.12, -0.04], mad: 1 },
  shoot: { hand: -1, face: -0.5, p: { sh: 0.4 }, cam: [4.3, 13.2, -1.2], to: [-0.3, 0], open: 0.9, mad: 1 },
  hit: { face: 0.55, run: 16, ph: 0.6, p: { st: PS.HIT, stT: 0.2 }, cam: [4.1, 12.6, -1.6], to: [-0.12, -0.04], open: 1, mad: 1 },
  check: { hand: -1, face: -0.6, p: { st: PS.CHECK, stT: 0.12 }, cam: [4.2, 13.2, -0.8], to: [-0.28, 0], open: 0.6, mad: 1 },
  save: { face: 0.12, p: { st: PS.SAVE, stT: 0.3 }, look: [30, 2.6, 4.4], cam: [3.7, 17, -0.6], open: 0.7, mad: 1 },
  brick: { face: 0, cam: [4.2, 13.5, -2], mad: 1, open: 0.15 },
  scoop: { hand: -1, face: -0.55, ball: true, p: { sp: 0.35 }, cam: [3.1, 14.8, 0.4], to: [-0.24, 0], mad: 0.9 },
  dive: { hand: -1, face: -0.95, ball: true, p: { st: PS.LEAP, stT: 0.36, air: 1 }, cam: [6.2, 13.2, -5.5], to: [-0.12, 0.5], open: 1, mad: 0.8 },
  mean: { face: 0.34, cam: [5.35, 9.4, -1.9], mad: 1, open: 0.05 },
  hot: { face: 0.34, cam: [4.8, 11.6, -2.6], mad: 1, open: 0.9 },
  celly: { face: 0.12, p: { st: PS.CELEB, stT: 1 }, cam: [5.9, 17, -3], open: 1, mad: -0.3 },
  fist: { face: -0.35, p: { st: PS.CELEB, stT: 1 }, cam: [5.7, 15.6, -2.2], open: 1, mad: -0.3 },
  // the other man's side of it
  flung: { face: -1.2, p: { st: PS.DOWN, stT: 1, fl: [0.22, 0.33, 0, 1] }, cam: [5.4, 19, -1], open: 1, mad: -0.4 },
  over: { face: 1.3, p: { st: PS.DOWN, stT: 1, fl: [0.2, 0.3, 0, 1] }, cam: [5.4, 19, -1], open: 1, mad: -0.4 },
  sat: { face: 0.9, p: { st: PS.DOWN, stT: 1, fl: [0.262, -1, 0, 1] }, cam: [2.6, 19, 2], open: 0.8, mad: -0.4 },
} satisfies Record<string, Pose>;

// ---------------------------------------------------------------- bits of paint

/** Tapered lines, all going one way. */
const streaks = (g: G, r: () => number, col: string, n: number, ang: number, w = 5) => {
  g.save();
  g.translate(PIC_W / 2, PIC_H / 2);
  g.rotate(ang);
  for (let i = 0; i < n; i++) {
    const y = (r() - 0.5) * 230;
    const x = (r() - 0.7) * 300;
    const l = 60 + r() * 190;
    const t = (0.3 + r()) * w;
    g.fillStyle = A(col, 0.12 + r() * 0.5);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l, y - t / 2);
    g.lineTo(x + l + t * 2, y);
    g.lineTo(x + l, y + t / 2);
    g.fill();
  }
  g.restore();
};
/** The star a comic draws where two things meet. */
const burst = (g: G, r: () => number, x: number, y: number, R: number, n: number, col: string, k = 0.56) => {
  g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU + 0.2;
    const q = i % 2 ? R * k : R * (0.8 + r() * 0.35);
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};
/** Tongues of flame standing up from a line. */
const flames = (g: G, r: () => number, x0: number, x1: number, y: number, h: number, cols: string[]) => {
  const n = Math.max(4, Math.round((x1 - x0) / 32));
  const w = (x1 - x0) / n;
  cols.forEach((c, k) => {
    const H = h * (1 - k * 0.3);
    g.fillStyle = c;
    for (let i = -1; i <= n; i++) {
      // each one an S: fat at the bottom, leaning one way and then curling back the other to a point
      const x = x0 + w * (i + 0.5) + (r() - 0.5) * w * 0.5;
      const q = H * (0.6 + r() * 0.44) * (i % 2 ? 0.7 : 1);
      const b = w * (0.72 - k * 0.1) * (0.8 + r() * 0.5);
      const s = (r() < 0.5 ? -1 : 1) * w * (0.35 + r() * 0.3);
      const p = r() * 0.8;
      const at = (t: number, e: number) => [x + s * Math.sin(t * 4.4 + p) * t + e * b * (1 - t) ** 0.62 * (1 + 0.3 * Math.sin(t * Math.PI)), y + 8 - q * t] as const;
      g.beginPath();
      for (let j = 0; j <= 14; j++) g.lineTo(...at(j / 14, -1));
      for (let j = 14; j >= 0; j--) g.lineTo(...at(j / 14, 1));
      g.fill();
    }
  });
  for (let i = 0; i < n * 2; i++) {
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.beginPath();
    const x = x0 + r() * (x1 - x0);
    const t = 1.5 + r() * 3.4;
    g.ellipse(x, y - h * (0.7 + r() * 0.42), t * 0.7, t * 1.5, (r() - 0.5) * 0.9, 0, TAU);
    g.fill();
  }
};
/** What's left in the air when something's been swung through it. */
const swoosh = (g: G, x: number, y: number, R: number, a0: number, a1: number, w: number, col: string, sx = 1, sy = 1) => {
  g.save();
  g.translate(x, y);
  g.scale(sx, sy);
  const n = 26;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const a = a0 + (a1 - a0) * u;
    g.strokeStyle = A(col, 0.05 + 0.9 * u * u);
    g.lineWidth = w * (0.15 + 0.85 * u);
    g.beginPath();
    g.arc(0, 0, R, a, a + ((a1 - a0) / n) * 1.25, a1 < a0);
    g.stroke();
  }
  g.restore();
};
/** The card itself, on the front sheet: how that lies, and where the top edge comes on it. */
let card: { m: DOMMatrix; top: number } | null = null;
/** Nothing past the top of the card from here till it's called off. (His head's meant to stick out, and a big thing or two. A spark
 *  or half a flake out there looks like dirt on the glass.) */
const within = (g: G) => {
  if (!card) return () => {};
  const m = g.getTransform();
  g.save();
  g.setTransform(card.m);
  g.beginPath();
  g.rect(-9, card.top, PIC_W + 18, PIC_H * 2);
  g.clip();
  g.setTransform(m);
  return () => g.restore();
};
const glow = (g: G, x: number, y: number, r: number, col: string, a = 1) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, A(col, a));
  q.addColorStop(1, A(col, 0));
  const done = within(g);
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  done();
};
const ball = (g: G, x: number, y: number, r: number, c = '#fbfbf6') => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.2)';
  g.beginPath();
  g.arc(x, y, r, 0.2, Math.PI - 0.5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU);
  g.fill();
};
const sparks = (g: G, r: () => number, x: number, y: number, n: number, R: number, col: string, t = 2.2) => {
  const done = within(g);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = r() * TAU;
    const q = R * (0.35 + r() * 0.65);
    const l = 4 + r() * 11;
    g.strokeStyle = A(col, 0.5 + r() * 0.5);
    g.lineWidth = t * (0.5 + r());
    g.beginPath();
    g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    g.lineTo(x + Math.cos(a) * (q + l), y + Math.sin(a) * (q + l));
    g.stroke();
  }
  done();
};
const word = (g: G, t: string, x: number, y: number, px: number, col: string, tilt = -0.09, edge = '#0d0e12') => {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.font = `italic ${px}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, px * 0.12);
  g.strokeStyle = edge;
  g.strokeText(t, 0, 0);
  g.fillStyle = col;
  g.fillText(t, 0, 0);
  g.restore();
};
const bricks = (g: G, r: () => number, y0: number, y1: number, col: string, gap = 'rgba(0,0,0,0.45)') => {
  const h = 17;
  for (let y = y0, k = 0; y < y1; y += h, k++)
    for (let x = k % 2 ? -20 : 0; x < PIC_W; x += 40) {
      g.fillStyle = A(col, 0.35 + r() * 0.5);
      g.fillRect(x + 1, y + 1, 38, h - 2);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(x + 1, y + 1, 38, 2);
      g.fillStyle = gap;
      g.fillRect(x, y + h - 1, 40, 1);
    }
};
const bill = (g: G, x: number, y: number, w: number, a: number) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.transform(1, 0, 0.35, 1, 0, 0);
  g.fillStyle = '#e8ffe9';
  g.fillRect(-w / 2, -w * 0.24, w, w * 0.48);
  g.fillStyle = '#1f9d4d';
  g.fillRect(-w / 2 + 2, -w * 0.24 + 2, w - 4, w * 0.48 - 4);
  g.fillStyle = '#e8ffe9';
  g.beginPath();
  g.arc(0, 0, w * 0.15, 0, TAU);
  g.fill();
  g.restore();
};

// ---------------------------------------------------------------- twenty-nine pictures

const PICS: Record<string, Pic> = {
  legs: { act: ACTS.run, who: 'spd', c: ['#35c9ff', '#062c5c'], back: (g, r) => streaks(g, r, '#ffffff', 26, -0.1, 6), ghosts: [2, -17, 2] },
  quick: {
    act: ACTS.wind, who: 'sht', c: ['#ffe14a', '#6b3f00'],
    back: (g, r) => {
      for (const [x, k, a] of [[46, 1, 0.9], [196, 1.35, 0.95], [150, 0.7, 0.5]]) {
        g.save();
        g.translate(x, 74);
        g.scale(k * 6.4, k * 6.4);
        g.rotate(0.12 + r() * 0.1);
        g.fillStyle = A('#fff6bf', a);
        g.fill(new Path2D('M1 -11 L-7 1.5 L-1.5 1.5 L-3 11 L7 -2.5 L1 -2.5 Z'));
        g.restore();
      }
    },
    front: (g, r, c) => sparks(g, r, 78, 40, 12, 30, c),
  },
  heater: {
    act: ACTS.shoot, who: 'pow', c: ['#ff8a1f', '#5c0f00'],
    back: (g, r) => flames(g, r, -10, 260, 152, 150, ['rgba(255,70,10,0.75)', 'rgba(255,160,30,0.75)', 'rgba(255,236,140,0.8)']),
    front: (g, r) => {
      glow(g, 214, 42, 40, '#ffcf4a', 0.95);
      streaks2(g, 214, 42, 88, 24, 2.72, ['rgba(255,80,10,0.85)', 'rgba(255,190,50,0.9)', 'rgba(255,255,220,0.95)']);
      ball(g, 214, 42, 11);
      sparks(g, r, 206, 46, 12, 34, '#ffe27a');
    },
  },
  dialed: {
    act: ACTS.wind, who: 'sht', c: ['#35ec86', '#03382a'],
    back: (g) => {
      g.lineWidth = 9;
      for (const [R, a] of [[96, 0.25], [70, 0.45], [44, 0.8]]) {
        g.strokeStyle = A('#d9ffe9', a);
        g.beginPath();
        g.arc(172, 66, R, 0, TAU);
        g.stroke();
      }
      g.fillStyle = '#d9ffe9';
      for (const a of [0, 1, 2, 3]) {
        g.save();
        g.translate(172, 66);
        g.rotate((a * Math.PI) / 2);
        g.fillRect(28, -3, 84, 6);
        g.restore();
      }
    },
  },
  heavy: {
    act: ACTS.hit, who: 'tgh', c: ['#ff5340', '#470410'],
    back: (g, r) => {
      burst(g, r, 168, 72, 104, 13, 'rgba(255,214,120,0.95)');
      burst(g, r, 168, 72, 76, 13, 'rgba(255,255,255,0.95)');
    },
    front: (g, r) => sparks(g, r, 176, 74, 16, 52, '#fff1b8', 3),
    foes: [{ act: ACTS.flung, at: [196, 74, 1.02], turn: 0.1 }],
  },
  fingers: {
    act: ACTS.check, who: 'stk', c: ['#ff70cf', '#3f0750'],
    back: (g) => {
      swoosh(g, 120, 92, 74, 2.6, 5.9, 20, '#ffffff', 1.25, 0.9);
      swoosh(g, 120, 92, 98, 2.8, 5.7, 9, '#ffd6f2', 1.25, 0.9);
    },
    front: (g, r) => {
      ball(g, 212, 52, 10);
      sparks(g, r, 206, 60, 11, 26, '#ffffff');
    },
  },
  pads: {
    act: ACTS.save, who: 'gk', c: ['#5aa2ff', '#061d5a'],
    back: (g) => {
      const at = 'M0 -62 L52 -44 L52 6 C52 40 24 58 0 72 C-24 58 -52 40 -52 6 L-52 -44 Z';
      for (const [k, a] of [[1.45, 0.16], [1.12, 0.26], [0.82, 0.42]]) {
        g.save();
        g.translate(125, 72);
        g.scale(k, k);
        g.fillStyle = A('#cfe4ff', a);
        g.fill(new Path2D(at));
        g.restore();
      }
    },
  },
  ropes: {
    act: { ...ACTS.shoot, face: -0.95, p: { sh: 0.4, sk: 1 }, to: [-0.4, 0] }, who: 'stk', c: ['#7dffc0', '#03443c'],
    back: (g) => {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = A('#eafff5', 0.75 - i * 0.09);
        g.beginPath();
        const y = 28 + i * 16;
        g.moveTo(-10, y - 2 - i * 0.4);
        g.lineTo(260, 40 + i * 2.6);
        g.lineTo(260, 42.5 + i * 2.6);
        g.lineTo(-10, y + 3 + i * 0.4);
        g.fill();
      }
    },
    front: (g) => {
      streaks2(g, 222, 46, 150, 13, 3.05, ['rgba(125,255,192,0.65)', 'rgba(255,255,255,0.9)']);
      ball(g, 222, 46, 9);
    },
  },
  scrappy: {
    act: ACTS.scoop, who: 'def', c: ['#e2b566', '#40240a'],
    back: (g, r) => {
      for (let i = 0; i < 26; i++) glow(g, r() * 250, 92 + r() * 58, 16 + r() * 34, '#fff0cf', 0.2 + r() * 0.2);
      swoosh(g, 170, 104, 70, 3.4, 6.1, 10, '#fff6df', 1.2, 0.5);
    },
    front: (g, r) => {
      ball(g, 205, 116, 10);
      for (let i = 0; i < 10; i++) glow(g, 160 + r() * 80, 126 + r() * 22, 8 + r() * 16, '#f7dfae', 0.4);
    },
  },
  shifty: { act: ACTS.cut, who: 'spd', c: ['#b26dff', '#22084f'], back: (g) => zigzag(g, '#f0e2ff'), ghosts: [3, 26, 0] },
  lungs: {
    act: ACTS.charge, who: 'spd', c: ['#5ce9e0', '#04364a'],
    back: (g) => {
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) swoosh(g, 125 + s * (62 + i * 10), 78, 22 + i * 15, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.4 : -Math.PI * 1.4, 8 - i, '#eaffff', 1, 1);
    },
  },
  badblood: {
    act: ACTS.mean, who: 'tgh', c: ['#ff3636', '#2e0006'],
    back: (g, r) => {
      g.fillStyle = 'rgba(20,0,4,0.65)';
      let x = -6;
      g.beginPath();
      g.moveTo(-10, -10);
      while (x < 262) {
        const w = 11 + r() * 13;
        const l = 26 + r() * 74;
        g.lineTo(x, l * 0.35);
        g.bezierCurveTo(x + w * 0.2, l, x + w * 0.8, l, x + w, l * 0.35);
        x += w;
      }
      g.lineTo(270, -10);
      g.fill();
    },
  },
  hotstart: {
    act: ACTS.hot, who: 'tgh', c: ['#ffb020', '#5a1500'],
    back: (g, r) => flames(g, r, -10, 260, 152, 168, ['rgba(255,60,20,0.7)', 'rgba(255,140,20,0.75)', 'rgba(255,226,110,0.8)']),
    front: (g) => {
      // the meter, right up to the top
      g.save();
      g.translate(24, 26);
      g.transform(1, 0, -0.2, 1, 0, 0);
      g.fillStyle = '#0e0f13';
      g.fillRect(-4, -4, 24, 100);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = ['#fff3b0', '#ffd23f', '#ffac1f', '#ff7a1a', '#ff4a1a'][i];
        g.fillRect(0, i * 18.4, 16, 16);
      }
      g.restore();
    },
  },
  snowball: {
    act: ACTS.run, who: 'spd', c: ['#bfeaff', '#0d4a7c'],
    back: (g, r) => {
      const q = g.createRadialGradient(56, 48, 8, 74, 80, 82);
      q.addColorStop(0, '#ffffff');
      q.addColorStop(0.75, '#cfe6f5');
      q.addColorStop(1, '#8fb8d6');
      g.fillStyle = q;
      g.beginPath();
      g.arc(74, 82, 72, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(90,140,180,0.55)';
      g.lineWidth = 3;
      for (const [R, a] of [[52, 0.6], [34, 3.4], [60, 4.2]]) {
        g.beginPath();
        g.arc(74, 82, R, a, a + 1.5);
        g.stroke();
      }
      for (let i = 0; i < 46; i++) {
        g.fillStyle = A('#ffffff', 0.4 + r() * 0.6);
        g.beginPath();
        g.arc(r() * 250, r() * 150, 1 + r() * 3.4, 0, TAU);
        g.fill();
      }
    },
  },
  finders: {
    act: { ...ACTS.hit, face: 0.42 }, who: 'tgh', c: ['#ffd23f', '#5a2c00'],
    back: (g, r) => burst(g, r, 178, 70, 92, 15, 'rgba(255,255,255,0.9)', 0.6),
    foes: [{ act: ACTS.flung, at: [196, 92, 0.92], turn: 0.35 }],
    front: (g, r) => {
      swoosh(g, 158, 62, 54, 4.0, 5.9, 8, '#ffffff', 1, 0.9);
      ball(g, 209, 40, 13);
      sparks(g, r, 209, 40, 12, 28, '#fff1b8', 2.4);
    },
  },
  boil: {
    act: { ...ACTS.hot, face: -0.3 }, who: 'sht', c: ['#ff5a2a', '#3f0700'],
    back: (g, r) => {
      for (let i = 0; i < 30; i++) {
        const x = r() * 250;
        const y = 150 - r() * 160;
        const R = 3 + r() * 13;
        g.strokeStyle = A('#ffd9b8', 0.35 + r() * 0.5);
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(x, y, R, 0, TAU);
        g.stroke();
        g.fillStyle = A('#ffb27a', 0.22);
        g.fill();
      }
    },
    front: (g, r) => flames(g, r, 26, 224, 154, 46, ['rgba(255,70,10,0.85)', 'rgba(255,170,40,0.9)', 'rgba(255,240,170,0.9)']),
  },
  magnet: {
    act: ACTS.cradle, who: 'stk', c: ['#ff5474', '#1a1768'],
    back: (g) => {
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = A('#ffffff', 0.72 - i * 0.1);
        g.lineWidth = 4 - i * 0.4;
        g.beginPath();
        g.ellipse(125, 78, 38 + i * 24, 24 + i * 17, 0, 0, TAU);
        g.stroke();
      }
    },
    front: (g) => {
      for (const [x, y, k, a] of [[26, 34, 9, 0.5], [22, 116, 7, -0.6], [228, 104, 8, 3.7]] as const) {
        streaks2(g, x, y, 34, k * 1.5, a + Math.PI, ['rgba(255,255,255,0.7)']);
        ball(g, x, y, k);
      }
    },
  },
  ankletax: {
    act: ACTS.cut, who: 'stk', c: ['#3dff7c', '#04381c'],
    back: (g, r) => {
      for (let i = 0; i < 16; i++) bill(g, r() * 250, r() * 150, 30 + r() * 16, r() * TAU);
    },
    front: (g, r) => {
      for (const [x, y] of [[28, 122], [222, 28], [232, 128]]) bill(g, x, y, 46, r() * 1.2 - 0.6);
    },
    foes: [{ act: ACTS.sat, at: [64, 98, 0.95] }],
  },
  wallrat: {
    act: { ...ACTS.cut, face: -0.75 }, who: 'spd', c: ['#ffe14a', '#3b2d00'],
    back: (g) => {
      g.save();
      g.beginPath();
      g.rect(178, -4, 80, 160);
      g.clip();
      g.fillStyle = '#f4f1e4';
      g.fillRect(178, -4, 80, 160);
      g.fillStyle = '#15161a';
      for (let i = -4; i < 14; i++) {
        g.beginPath();
        g.moveTo(178, i * 24);
        g.lineTo(258, i * 24 - 46);
        g.lineTo(258, i * 24 - 34);
        g.lineTo(178, i * 24 + 12);
        g.fill();
      }
      g.restore();
      swoosh(g, 150, 78, 66, -1.9, 1.9, 13, '#ffffff', 0.9, 1);
      swoosh(g, 150, 78, 48, -2.2, 1.6, 7, '#fff3a8', 0.9, 1);
    },
    front: (g, r) => sparks(g, r, 186, 84, 14, 36, '#ffffff', 3),
  },
  lastcall: {
    act: ACTS.wind, who: 'sht', c: ['#ff4545', '#1d0014'],
    back: (g) => {
      g.save();
      g.translate(168, 72);
      g.fillStyle = '#f6f3ea';
      g.beginPath();
      g.arc(0, 0, 68, 0, TAU);
      g.fill();
      g.lineWidth = 9;
      g.strokeStyle = '#15161a';
      g.stroke();
      g.fillStyle = 'rgba(255,60,60,0.85)';
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 60, -Math.PI / 2 - TAU / 3, -Math.PI / 2);
      g.fill();
      g.fillStyle = '#15161a';
      for (let i = 0; i < 12; i++) {
        g.save();
        g.rotate((i / 12) * TAU);
        g.fillRect(-2, -58, 4, i % 3 ? 8 : 14);
        g.restore();
      }
      g.rotate(-0.12);
      g.fillRect(-3, -52, 6, 60);
      g.restore();
    },
    front: (g) => word(g, ':20', 38, 122, 40, '#ff4545'),
  },
  fuse: {
    act: { ...ACTS.hot, face: 0.5 }, who: 'tgh', c: ['#ff9a2e', '#2e0d00'],
    back: (g) => {
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.strokeStyle = '#1c1310';
      const p = new Path2D('M-10 128 C40 168 60 20 128 26 S 206 96 238 34');
      g.stroke(p);
      g.lineWidth = 3;
      g.setLineDash([7, 8]);
      g.strokeStyle = '#e8c9a0';
      g.stroke(p);
      g.setLineDash([]);
    },
    front: (g, r) => {
      glow(g, 236, 34, 48, '#ffe27a', 1);
      burst(g, r, 236, 34, 21, 9, '#ffffff', 0.4);
      sparks(g, r, 236, 34, 22, 44, '#ffd23f', 2.6);
    },
  },
  ghost: { act: { ...ACTS.cut, hand: 1, face: 0.35, roll: 0.3, to: [0.14, 0] }, who: 'spd', c: ['#a99bff', '#0f0a35'], back: (g, r) => { for (let i = 0; i < 9; i++) glow(g, r() * 250, 60 + r() * 90, 34 + r() * 40, '#d9d2ff', 0.24); }, ghosts: [4, 27, -2] },
  headstart: {
    act: ACTS.celly, who: 'sht', c: ['#35ec86', '#07324f'],
    back: (g) => {
      g.save();
      g.translate(125, 52);
      g.rotate(-0.05);
      g.fillStyle = '#0c0d11';
      g.fillRect(-116, -40, 232, 82);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.strokeRect(-111, -35, 222, 72);
      g.font = `72px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ffd23f';
      g.fillText('1', -78, 5);
      g.fillStyle = '#5d626d';
      g.fillText('0', 78, 5);
      g.restore();
    },
  },
  downtown: {
    act: ACTS.wind, who: 'pow', c: ['#ffc53d', '#3a0f63'],
    back: (g, r) => {
      glow(g, 176, 96, 96, '#ff7a3d', 0.85);
      g.fillStyle = '#1c0a38';
      let x = -4;
      while (x < 256) {
        const w = 13 + r() * 21;
        const h = 34 + r() * 78;
        g.fillStyle = r() < 0.5 ? '#1c0a38' : '#2a1150';
        g.fillRect(x, 150 - h, w, h);
        g.fillStyle = '#ffd98a';
        for (let y = 150 - h + 5; y < 146; y += 8) for (let q = x + 3; q < x + w - 3; q += 6) if (r() < 0.42) g.fillRect(q, y, 2.6, 3.6);
        x += w + 1;
      }
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 4;
      g.setLineDash([9, 8]);
      g.beginPath();
      g.moveTo(66, 36);
      g.quadraticCurveTo(170, -34, 238, 62);
      g.stroke();
      g.setLineDash([]);
    },
    front: (g) => word(g, '×2', 220, 112, 44, '#ffd23f'),
  },
  bricked: {
    act: { ...ACTS.save, face: -0.12, look: [30, -2.4, 5.2], cam: [4.3, 14.5, -1.4] }, who: 'gk', c: ['#ff9466', '#3d0f06'],
    back: (g, r) => bricks(g, r, 0, 150, '#d1532c'),
    front: (g, r) => {
      g.save();
      g.beginPath();
      g.moveTo(-4, 118);
      for (const [x, y] of [[36, 118], [36, 135], [76, 135], [76, 118], [116, 118], [116, 135], [176, 135], [176, 118], [216, 118], [216, 101], [260, 101]]) g.lineTo(x, y);
      g.lineTo(260, 160);
      g.lineTo(-4, 160);
      g.clip();
      g.fillStyle = '#7d2a12';
      g.fillRect(-4, 96, 264, 60);
      bricks(g, r, 101, 154, '#e8653a');
      g.restore();
    },
  },
  bully: {
    act: { ...ACTS.hit, face: 0.2, to: [0, -0.04] }, who: 'tgh', c: ['#ff3d2e', '#1f0305'],
    back: (g, r) => {
      burst(g, r, 125, 76, 132, 17, 'rgba(255,170,60,0.95)', 0.62);
      burst(g, r, 125, 76, 98, 17, '#fff3c4', 0.6);
      // the wall's cracked behind them
      g.strokeStyle = 'rgba(20,4,6,0.9)';
      for (let i = 0; i < 13; i++) {
        let a = (i / 13) * TAU + r() * 0.3;
        let x = 125 + Math.cos(a) * 62;
        let y = 78 + Math.sin(a) * 46;
        for (let k = 0; k < 5; k++) {
          const b = a + (r() - 0.5) * 1.1;
          g.lineWidth = 3.4 - k * 0.62;
          g.beginPath();
          g.moveTo(x, y);
          x += Math.cos(b) * 17;
          y += Math.sin(b) * 17;
          g.lineTo(x, y);
          g.stroke();
          a += (r() - 0.5) * 0.3;
        }
      }
    },
    foes: [
      { act: ACTS.over, at: [44, 70, 0.98], turn: -0.15 },
      { act: ACTS.flung, at: [208, 66, 0.98], turn: 0.15 },
    ],
    front: (g, r) => {
      for (let i = 0; i < 12; i++) {
        // (all round him but the top: that's where his face is)
        const a = r() * (Math.PI + 1.2) - 0.6;
        const d = 72 + r() * 54;
        g.save();
        g.translate(125 + Math.cos(a) * d, 80 + Math.sin(a) * d * 0.62);
        g.rotate(r() * 6);
        g.fillStyle = r() < 0.5 ? '#2a0a0a' : '#5b1a14';
        const q = 5 + r() * 9;
        g.beginPath();
        g.moveTo(-q, q * 0.6);
        g.lineTo(-q * 0.2, -q);
        g.lineTo(q, q * 0.2);
        g.fill();
        g.restore();
      }
    },
  },
  firstblood: {
    act: ACTS.dive, who: 'sht', c: ['#ff3355', '#2c0014'],
    back: (g, r) => {
      streaks(g, r, '#ffd0d8', 22, -0.32, 6);
      word(g, '2', 196, 82, 150, 'rgba(255,255,255,0.92)', -0.1, 'rgba(60,0,20,0.9)');
    },
  },
  encore: {
    act: ACTS.fist, who: 'sht', c: ['#ffe14a', '#4d0766'],
    back: (g, r) => {
      for (const [x, a, c] of [[20, 0.55, '#ff5ad1'], [92, 0.16, '#ffe14a'], [160, -0.16, '#5ad1ff'], [232, -0.55, '#ff5ad1']] as const) {
        g.save();
        g.translate(x, -8);
        g.rotate(-a);
        const q = g.createLinearGradient(0, 0, 0, 190);
        q.addColorStop(0, A(c, 0.95));
        q.addColorStop(1, A(c, 0.08));
        g.fillStyle = q;
        g.beginPath();
        g.moveTo(-5, 0);
        g.lineTo(5, 0);
        g.lineTo(38, 190);
        g.lineTo(-38, 190);
        g.fill();
        g.restore();
      }
      paper(g, r, 30);
    },
    front: (g, r) => paper(g, r, 16, 1.5),
  },
  penny: {
    act: { ...ACTS.celly, glee: 1 }, who: 'stk', c: ['#ffd23f', '#3f2300'],
    back: (g) => {
      const q = g.createLinearGradient(60, 0, 190, 150);
      ['#fff6c9', '#e9a51d', '#fff0a8', '#a86a08', '#ffd95a'].forEach((c, i) => q.addColorStop(i / 4, c));
      g.fillStyle = q;
      g.beginPath();
      g.arc(125, 74, 78, 0, TAU);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(120,70,0,0.75)';
      g.beginPath();
      g.arc(125, 74, 67, 0, TAU);
      g.stroke();
      g.fillStyle = 'rgba(120,70,0,0.55)';
      for (let i = 0; i < 44; i++) {
        g.save();
        g.translate(125, 74);
        g.rotate((i / 44) * TAU);
        g.fillRect(-1, -78, 2, 8);
        g.restore();
      }
      word(g, 'LAX', 78, 34, 25, '#a86a08', -0.5, 'rgba(255,240,180,0.9)');
      word(g, '1¢', 180, 44, 28, '#a86a08', 0.4, 'rgba(255,240,180,0.9)');
    },
    front: (g, r) => sparks(g, r, 125, 70, 14, 100, '#fffbe0', 2.6),
  },

  // -------------------------------------------------------------- three kinds of player
  's:gun': {
    act: { ...ACTS.shoot, to: [-0.26, 0] }, who: 'sht', c: ['#35ec86', '#03382a'],
    back: (g) => {
      // the top corner, and it's in the sights
      g.lineWidth = 8;
      for (const [R, a] of [[78, 0.22], [54, 0.45], [31, 0.85]]) {
        g.strokeStyle = A('#d9ffe9', a);
        g.beginPath();
        g.arc(202, 46, R, 0, TAU);
        g.stroke();
      }
      g.fillStyle = '#d9ffe9';
      for (const a of [0, 1, 2, 3]) {
        g.save();
        g.translate(202, 46);
        g.rotate((a * Math.PI) / 2);
        g.fillRect(20, -2.5, 72, 5);
        g.restore();
      }
    },
    front: (g, r) => {
      streaks2(g, 202, 46, 96, 21, 2.72, ['rgba(160,255,205,0.8)', 'rgba(240,255,248,0.95)']);
      ball(g, 202, 46, 11);
      sparks(g, r, 196, 50, 11, 32, '#ffffff');
    },
  },
  's:jet': {
    act: ACTS.cut, who: 'spd', c: ['#35c9ff', '#062c5c'],
    back: (g, r) => streaks(g, r, '#ffffff', 24, -0.12, 6),
    ghosts: [3, 24, 1],
    foes: [{ act: ACTS.sat, at: [60, 100, 0.92] }],
  },
  's:tank': {
    act: { ...ACTS.hit, face: 0.4 }, who: 'tgh', c: ['#ff5340', '#470410'],
    back: (g, r) => {
      burst(g, r, 150, 74, 122, 15, 'rgba(255,190,90,0.95)');
      burst(g, r, 150, 74, 88, 15, 'rgba(255,255,255,0.95)');
    },
    front: (g, r) => sparks(g, r, 182, 72, 16, 50, '#fff1b8', 3),
    foes: [{ act: ACTS.flung, at: [202, 68, 1], turn: 0.12 }],
  },

  // -------------------------------------------------------------- and one for each way to play
  'm:circuit': {
    act: ACTS.cradle, who: 'spd', c: ['#4a9bff', '#071a4e'],
    back: (g, r) => {
      // the city after dark, and a pin on every block
      for (const [y, a, k] of [[118, 0.35, 0.8], [150, 0.72, 1]])
        for (let x = -12 + r() * 8; x < 262; ) {
          const w = (15 + r() * 21) * k;
          const h = (30 + r() * 66) * k;
          g.fillStyle = `rgba(4,10,40,${a})`;
          g.fillRect(x, y - h, w, h + 40);
          for (let j = 0; j < h / 8 - 1; j++)
            for (let i = 0; i < w / 6 - 1; i++)
              if (r() > 0.5) {
                g.fillStyle = r() > 0.3 ? 'rgba(255,220,130,0.85)' : 'rgba(150,205,255,0.75)';
                g.fillRect(x + 3 + i * 6, y - h + 5 + j * 8, 2.6, 3.6);
              }
          x += w + 1.5;
        }
      for (const [x, y, k, c] of [[42, 62, 1.25, '#ffe14a'], [202, 52, 1.7, '#ffe14a'], [232, 92, 1, '#ffffff'], [16, 98, 0.9, '#ffffff']] as const) pin(g, x, y, k, c);
    },
  },
  'm:rapid': {
    act: ACTS.shoot, who: 'sht', c: ['#ff5a3a', '#48040a'],
    back: (g, r) => {
      streaks(g, r, '#ffdca6', 24, -0.16, 6);
      word(g, '60', 52, 60, 84, '#ffffff', -0.1, '#3a0306');
    },
    front: (g, r) => {
      for (const [x, y, q] of [[228, 78, 7], [214, 34, 11], [176, 14, 6]] as const) {
        streaks2(g, x, y, q * 7.4, q * 1.9, 2.72, ['rgba(255,190,60,0.85)', 'rgba(255,255,230,0.95)']);
        ball(g, x, y, q);
      }
      sparks(g, r, 208, 38, 12, 34, '#ffe27a');
    },
  },
  'm:barrage': {
    act: ACTS.save, who: 'gk', c: ['#a6ee3a', '#0f3d10'],
    back: (g, r) => {
      glow(g, 125, 84, 96, '#f2ffd0', 0.5);
      for (const [x, y, q, a] of [[212, 86, 12, 2.86], [42, 104, 9, 0.36], [186, 60, 6, 2.5]] as const) {
        streaks2(g, x, y, q * 6.4, q * 1.9, a + Math.PI, ['rgba(255,255,255,0.4)', 'rgba(255,255,240,0.95)']);
        ball(g, x, y, q);
      }
      sparks(g, r, 208, 86, 10, 30, '#fbffd8');
    },
    front: (g) => {
      // what you see from where you're looking: the back of the cage, him the other side of it, three bottles on top
      g.strokeStyle = 'rgba(255,255,255,0.34)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let i = -9; i < 22; i++) {
        g.moveTo(i * 17, 40);
        g.lineTo(i * 17 + 128, 168);
        g.moveTo(i * 17, 40);
        g.lineTo(i * 17 - 128, 168);
      }
      g.stroke();
      g.lineCap = 'round';
      for (const [w, c] of [[13, '#6d1009'], [9, '#ff4a34']] as const) {
        g.lineWidth = w;
        g.strokeStyle = c;
        g.beginPath();
        g.moveTo(14, 170);
        g.lineTo(26, 39);
        g.lineTo(224, 39);
        g.lineTo(236, 170);
        g.stroke();
      }
      for (const x of [52, 190, 211]) {
        g.save();
        g.translate(x, 34);
        g.fillStyle = '#f6ffe2';
        g.fill(new Path2D('M-6 0H6Q7 -7 5 -11 7 -15 6 -20H-6Q-7 -15 -5 -11 -7 -7 -6 0z'));
        g.fillStyle = '#1b4a12';
        g.fillRect(-6, -8, 12, 5);
        g.fillRect(-5.5, -24, 11, 5);
        g.fillRect(-2, -29, 4, 5);
        g.restore();
      }
    },
  },
  'm:six': {
    act: { face: 0.08, cam: [3.75, 16.6, -0.5], mad: 0.7, open: 0.2 }, who: 'gk', c: ['#35e0ff', '#06305a'],
    back: (g) => {
      glow(g, 125, 78, 92, '#dffaff', 0.45);
      // his net behind him, and all six of them stood on it
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.3)';
      g.lineWidth = 1.4;
      g.beginPath();
      for (let i = 0; i < 15; i++) {
        g.moveTo(26 + i * 14, 44);
        g.lineTo(26 + i * 14, 150);
        if (i < 8) {
          g.moveTo(24, 58 + i * 14);
          g.lineTo(226, 58 + i * 14);
        }
      }
      g.stroke();
      for (const [w, c] of [[12, '#6d1009'], [8, '#ff4a34']] as const) {
        g.lineWidth = w;
        g.strokeStyle = c;
        g.beginPath();
        g.moveTo(22, 170);
        g.lineTo(24, 43);
        g.lineTo(226, 43);
        g.lineTo(228, 170);
        g.stroke();
      }
      for (const x of [38, 73, 108, 143, 178, 213]) {
        g.save();
        g.translate(x, 38);
        g.fillStyle = '#f0fdff';
        g.fill(new Path2D('M-6 0H6Q7 -7 5 -11 7 -15 6 -20H-6Q-7 -15 -5 -11 -7 -7 -6 0z'));
        g.fillStyle = '#0b4a7a';
        g.fillRect(-6, -8, 12, 5);
        g.fillRect(-5.5, -24, 11, 5);
        g.fillRect(-2, -29, 4, 5);
        g.restore();
      }
    },
    front: (g) => {
      // and where they're going
      for (const [x, y, n, c] of [[44, 70, 1, '#ffe14a'], [210, 124, 2, '#c65bff'], [206, 66, 3, '#ff9d2e'], [46, 128, 4, '#ff7ac2']] as const) {
        g.lineWidth = 3;
        g.setLineDash([]);
        g.fillStyle = 'rgba(6,20,40,0.86)';
        g.strokeStyle = c;
        g.beginPath();
        g.arc(x, y, 14, 0, 7);
        g.fill();
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(x, y, 20, 0, 7);
        g.stroke();
        word(g, String(n), x, y + 1, 19, '#ffffff', 0, '#06203a');
      }
    },
  },
  'm:pass': {
    act: { ...ACTS.celly, to: [-0.36, 0] }, who: 'sht', c: ['#ffd84a', '#6b3a00'],
    back: (g, r) => {
      // up a step at a time, and something on every one of them
      for (let i = 0; i < 6; i++) {
        const x = -8 + i * 45;
        const y = 140 - i * 21;
        g.fillStyle = A('#4a2600', 0.55);
        g.fillRect(x, y, 45, 200);
        g.fillStyle = i < 3 ? '#fff6cf' : 'rgba(255,246,207,0.55)';
        g.fillRect(x, y, 43, 5);
        star(g, x + 21, y - 15, 11, i < 3 ? '#ffffff' : 'rgba(255,255,255,0.45)', 0.1 * (i - 2));
      }
      sparks(g, r, 60, 60, 10, 50, '#fff6cf');
    },
    front: (g, r) => paper(g, r, 16, 0.9),
  },
  'm:league': {
    act: { ...ACTS.mean, face: 0.62, cam: [5.0, 12.6, -1.9], to: [-0.52, 0] }, who: 'tgh', c: ['#3fe492', '#04331f'],
    back: (g) => {
      // the table: two go up, and everybody else has to watch
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i < 2 ? 'rgba(255,255,255,0.5)' : 'rgba(2,30,18,0.42)';
        g.fillRect(-20, 6 + i * 18, 290, 15);
      }
      g.fillStyle = '#ffe14a';
      g.fillRect(-20, 42, 290, 2.5);
      g.save();
      g.translate(125, 26);
      g.fillStyle = '#ffffff';
      g.fill(new Path2D('M0 -20 L20 0 H9 V17 H-9 V0 H-20 Z'));
      g.restore();
    },
    foes: [{ act: { ...ACTS.mean, face: -0.62, cam: [5.0, 12.6, -1.9], to: [0, 0] }, at: [190, 75, 1] }],
  },
  'm:clutch': {
    act: ACTS.dive, who: 'sht', c: ['#ff4fb0', '#33042f'],
    back: (g) => {
      // the clock on the wall, and there's nothing left on it
      g.save();
      g.translate(188, 62);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath();
      g.arc(0, 0, 54, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,60,120,0.9)';
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 46, -Math.PI / 2 - 0.5, -Math.PI / 2);
      g.fill();
      g.strokeStyle = '#33042f';
      g.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        g.lineWidth = i % 3 ? 2 : 4;
        g.beginPath();
        g.moveTo(Math.cos(a) * 41, Math.sin(a) * 41);
        g.lineTo(Math.cos(a) * 47, Math.sin(a) * 47);
        g.stroke();
      }
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(-Math.PI / 2 - 0.5) * 40, Math.sin(-Math.PI / 2 - 0.5) * 40);
      g.moveTo(0, 0);
      g.lineTo(0, -27);
      g.stroke();
      g.restore();
    },
    front: (g, r) => {
      word(g, '0:03', 200, 126, 40, '#ffffff', -0.08, '#33042f');
      sparks(g, r, 60, 44, 9, 34, '#ffd6ec');
    },
  },
  'm:party': {
    act: { ...ACTS.celly, cam: [5.7, 14.2, -2.8], mad: -0.6 }, who: 'spd', c: ['#c65bff', '#1d0a5c'],
    back: (g, r) => {
      ['#ff4a6a', '#ff9a2a', '#ffe14a', '#4ade80', '#3fb8ff', '#a86bff'].forEach((c, i) => {
        g.strokeStyle = A(c, 0.92);
        g.lineWidth = 12.5;
        g.beginPath();
        g.arc(125, 158, 146 - i * 12, Math.PI, TAU);
        g.stroke();
      });
      for (let i = 0; i < 9; i++) glow(g, r() * 250, r() * 60, 7 + r() * 8, '#fff2b0', 0.9);
    },
    front: (g, r) => paper(g, r, 46, 1.1),
  },
  'm:cup': {
    act: { ...ACTS.fist, to: [-0.42, 0] }, who: 'tgh', c: ['#ffc93a', '#5a2c00'],
    back: (g, r) => {
      glow(g, 184, 62, 92, '#fffbe0', 0.95);
      g.save();
      g.translate(184, 74);
      g.scale(1.2, 1.2);
      g.lineWidth = 7;
      g.strokeStyle = '#e59a12';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * 25, -30, 13, 17, s * 0.2, 0, TAU);
        g.stroke();
      }
      const m = g.createLinearGradient(-26, 0, 26, 0);
      m.addColorStop(0, '#f0a51c');
      m.addColorStop(0.36, '#fff2b8');
      m.addColorStop(0.62, '#ffc93a');
      m.addColorStop(1, '#b8690a');
      g.fillStyle = m;
      g.fill(new Path2D('M-27 -56 H27 C27 -22 20 -6 6 0 L6 18 H-6 L-6 0 C-20 -6 -27 -22 -27 -56 Z'));
      g.fillRect(-30, -60, 60, 7);
      g.fillRect(-15, 16, 30, 7);
      g.fillStyle = '#3b2410';
      g.fillRect(-23, 23, 46, 17);
      star(g, 0, -32, 13, '#ffffff', 0);
      g.restore();
      sparks(g, r, 184, 40, 12, 66, '#ffffff', 2.6);
    },
    front: (g, r) => paper(g, r, 20, 1),
  },
};

// ---------------------------------------------------------------- and sixteen made out of two of them

const C = (id: string) => PICS[id].c;
/** What he's doing in it, and what goes over the top. The wall behind him's the other two's. */
const over = (id: string, p: Omit<Pic, 'c' | 'back' | 'mix'>) => {
  const [a, b] = MIXES.find((m) => m.id === id)!.mix!;
  PICS[id] = { ...p, c: [C(a)[0], C(b)[1]], mix: [a, b] };
};
over('whiteout', {
  act: ACTS.run, who: 'spd', ghosts: [2, -17, 2],
  foes: [{ act: ACTS.sat, at: [212, 100, 0.86] }],
  front: (g, r) => {
    for (let i = 0; i < 60; i++) {
      const x = r() * 250;
      const y = r() * 150;
      const q = 1 + r() * 2.6;
      streaks2(g, x, y, 10 + q * 9, q * 1.5, -0.25, ['rgba(255,255,255,0.85)']);
    }
  },
});
over('dominoes', {
  act: { ...ACTS.hit, face: 0.7, to: [0.14, -0.04] }, who: 'tgh',
  foes: [
    { act: ACTS.flung, at: [218, 62, 0.8], turn: 0.42 },
    { act: ACTS.flung, at: [178, 74, 0.94], turn: 0.14 },
  ],
  front: (g, r) => {
    for (const [x, y, R] of [[134, 70, 20], [196, 44, 14]] as const) burst(g, r, x, y, R, 9, 'rgba(255,255,255,0.92)', 0.45);
    sparks(g, r, 170, 60, 14, 60, '#fff1b8', 2.6);
  },
});
over('outlet', {
  act: ACTS.save, who: 'gk',
  front: (g) => {
    // three lamps, all of them green
    for (let i = 0; i < 3; i++) {
      const x = 22;
      const y = 34 + i * 34;
      g.fillStyle = '#0d0f12';
      g.beginPath();
      g.arc(x, y, 15, 0, TAU);
      g.fill();
      glow(g, x, y, 34, '#2bff7a', 0.8);
      g.fillStyle = '#2bff7a';
      g.beginPath();
      g.arc(x, y, 11, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath();
      g.ellipse(x - 3, y - 4, 4, 2.6, -0.5, 0, TAU);
      g.fill();
    }
  },
});
over('givego', {
  act: ACTS.shoot, who: 'sht',
  front: (g, r) => {
    // there, and back
    for (const [y, d, c] of [[24, 1, '#ffffff'], [124, -1, '#ffe14a']] as const) {
      g.save();
      g.translate(125, y);
      g.scale(d, 1);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fill(new Path2D('M-108 -3 H76 V-15 L112 6 L76 27 V13 H-108 Z'));
      g.fillStyle = c;
      g.fill(new Path2D('M-110 -8 H74 V-20 L110 0 L74 20 V8 H-110 Z'));
      g.restore();
    }
    streaks2(g, 216, 44, 70, 17, 2.72, ['rgba(255,225,74,0.8)', 'rgba(255,255,230,0.95)']);
    ball(g, 216, 44, 10);
    sparks(g, r, 212, 48, 10, 28, '#ffffff');
  },
});
over('meltdown', {
  act: { ...ACTS.shoot, face: -0.75, to: [-0.36, 0] }, who: 'pow',
  foes: [{ act: { ...ACTS.sat, cam: [2.8, 16.5, 1.4] }, at: [206, 92, 0.94], gk: true }],
  front: (g, r) => {
    flames(g, r, 150, 262, 156, 62, ['rgba(255,70,10,0.85)', 'rgba(255,170,40,0.9)', 'rgba(255,240,170,0.9)']);
    glow(g, 196, 60, 34, '#fff3c0', 0.9);
    ball(g, 196, 60, 9);
  },
});
over('longdist', {
  act: ACTS.wind, who: 'pow',
  front: (g) => {
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 4;
    g.setLineDash([9, 8]);
    g.beginPath();
    g.moveTo(62, 40);
    g.quadraticCurveTo(150, -36, 226, 44);
    g.stroke();
    g.setLineDash([]);
    word(g, '×3', 212, 112, 54, '#ffd23f');
  },
});
over('pickpocket', {
  act: { ...ACTS.run, ball: true, face: 0.8, to: [0.2, 0] }, who: 'stk', ghosts: [2, -20, 1],
  foes: [{ act: { ...ACTS.check, face: -0.4, open: 1, mad: -0.4 }, at: [206, 84, 0.86] }],
  front: (g, r) => {
    swoosh(g, 150, 84, 58, 5.9, 3.6, 12, '#ffffff', 1.1, 0.8);
    sparks(g, r, 178, 58, 12, 24, '#ffd6f2', 2.4);
  },
});
over('novacancy', {
  act: { ...ACTS.brick, face: 0.1 }, who: 'gk',
  front: (g) => {
    // the sign in the window
    const box = (x: number, y: number, t: string, px: number, col: string) => {
      g.save();
      g.translate(x, y);
      g.rotate(-0.05);
      g.font = `${px}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = g.measureText(t).width + 16;
      g.fillStyle = 'rgba(12,8,16,0.92)';
      g.fillRect(-w / 2, -px * 0.72, w, px * 1.44);
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.strokeRect(-w / 2 + 3, -px * 0.72 + 3, w - 6, px * 1.44 - 6);
      g.shadowColor = col;
      g.shadowBlur = 16;
      g.fillStyle = '#fff';
      for (let i = 0; i < 2; i++) g.fillText(t, 0, 1);
      g.shadowBlur = 0;
      g.strokeStyle = col;
      g.lineWidth = 1.2;
      g.strokeText(t, 0, 1);
      g.restore();
    };
    box(36, 34, 'NO', 32, '#ff3b5c');
    box(190, 122, 'VACANCY', 25, '#ff5ab4');
  },
});
over('secondwind', {
  act: { ...ACTS.cradle, face: -0.8 }, who: 'spd', ghosts: [4, 22, 1],
  front: (g) => {
    for (const [x, y, k] of [[196, 40, 1], [212, 104, 0.8], [30, 122, 0.6]] as const) {
      g.save();
      g.translate(x, y);
      g.scale(k * 2.6, k * 2.6);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,40,60,0.5)';
      g.lineWidth = 4;
      const p = new Path2D('M-16 -2H4a4 4 0 1 0-4-4M-20 4H9a4.500 4.500 0 1 1-4.500 4.500');
      g.stroke(p);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.4;
      g.stroke(p);
      g.restore();
    }
  },
});
over('redmist', {
  act: ACTS.mean, who: 'tgh',
  front: (g, r) => {
    for (let i = 0; i < 34; i++) glow(g, r() * 250, 96 + r() * 62, 22 + r() * 34, i % 3 ? '#ff1e2e' : '#ff8a5a', 0.16 + r() * 0.2);
    for (let i = 0; i < 9; i++) glow(g, r() < 0.5 ? r() * 50 : 200 + r() * 50, 20 + r() * 90, 24 + r() * 26, '#ff2a36', 0.22);
  },
});
over('smoked', {
  act: ACTS.cut, who: 'spd',
  foes: [{ act: ACTS.sat, at: [202, 98, 0.92] }],
  front: (g, r) => {
    for (let i = 0; i < 30; i++) {
      const x = 150 + r() * 100;
      const y = 118 + r() * 34;
      const R = 8 + r() * 17;
      const q = g.createRadialGradient(x - R * 0.3, y - R * 0.4, 1, x, y, R);
      q.addColorStop(0, 'rgba(255,255,255,0.75)');
      q.addColorStop(0.6, 'rgba(214,206,232,0.5)');
      q.addColorStop(1, 'rgba(160,150,190,0)');
      g.fillStyle = q;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    }
  },
});
over('lucky', {
  act: ACTS.cradle, who: 'stk',
  front: (g, r) => {
    // off the boards, off the floor, and straight to him
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 3.6;
    g.setLineDash([8, 7]);
    g.beginPath();
    g.moveTo(18, 128);
    g.lineTo(66, 22);
    g.lineTo(238, 34);
    g.lineTo(196, 108);
    g.stroke();
    g.setLineDash([]);
    for (const [x, y] of [[66, 22], [238, 34]] as const) burst(g, r, x, y, 13, 8, '#ffe14a', 0.4);
    ball(g, 196, 108, 10);
    g.save();
    g.translate(30, 40);
    g.rotate(-0.25);
    g.fillStyle = '#fffaf0';
    g.fillRect(-17, -17, 34, 34);
    g.fillStyle = '#17181c';
    for (const [x, y] of [[-9, -9], [9, 9], [0, 0], [9, -9], [-9, 9]]) {
      g.beginPath();
      g.arc(x, y, 3.4, 0, TAU);
      g.fill();
    }
    g.restore();
  },
});
over('overtime', {
  act: { ...ACTS.wind, open: 0.8 }, who: 'sht',
  front: (g) => {
    word(g, ':30', 42, 38, 40, '#ff4545');
    word(g, '×2', 214, 112, 50, '#ffd23f');
  },
});
over('hitrun', {
  act: { ...ACTS.charge, face: -0.5 }, who: 'tgh', ghosts: [4, 24, 0],
  foes: [{ act: ACTS.flung, at: [206, 60, 0.86], turn: 0.5 }],
  front: (g, r) => {
    burst(g, r, 176, 88, 20, 9, 'rgba(255,255,255,0.92)', 0.45);
    sparks(g, r, 182, 84, 12, 44, '#ffe27a', 2.6);
  },
});
over('back2back', {
  act: ACTS.fist, who: 'sht',
  front: (g, r) => {
    for (const [x, y] of [[30, 38], [50, 58]] as const) ball(g, x, y, 15);
    word(g, '×2', 214, 110, 50, '#ffd23f');
    paper(g, r, 14, 1.2);
  },
});
over('badpenny', {
  act: { ...ACTS.mean, open: 0.3 }, who: 'stk',
  front: (g, r) => {
    // it's got a look about it
    g.save();
    g.translate(214, 104);
    g.rotate(0.16);
    g.fillStyle = '#c23a1c';
    g.fill(new Path2D('M-22 -20 L-34 -46 L-8 -31 Z M22 -20 L34 -46 L8 -31 Z'));
    const q = g.createRadialGradient(-10, -12, 3, 0, 0, 34);
    q.addColorStop(0, '#fff2b0');
    q.addColorStop(0.6, '#f0ac22');
    q.addColorStop(1, '#a5650a');
    g.fillStyle = q;
    g.beginPath();
    g.arc(0, 0, 32, 0, TAU);
    g.fill();
    g.strokeStyle = '#7a4300';
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(0, 0, 27, 0, TAU);
    g.stroke();
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-15, -11);
    g.lineTo(-5, -6);
    g.moveTo(15, -11);
    g.lineTo(5, -6);
    g.stroke();
    g.beginPath();
    g.arc(0, 3, 13, 0.15, Math.PI - 0.15);
    g.stroke();
    g.restore();
    sparks(g, r, 214, 100, 12, 46, '#ffe27a', 2.4);
  },
});

/** You are here. */
function pin(g: G, x: number, y: number, k: number, c: string) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(0, 1, 7, 2.6, 0, 0, TAU);
  g.fill();
  g.fillStyle = c;
  g.fill(new Path2D('M0 0C-3 -8 -11 -12 -11 -21A11 11 0 1 1 11 -21C11 -12 3 -8 0 0Z'));
  g.fillStyle = '#071a4e';
  g.beginPath();
  g.arc(0, -21, 4.6, 0, TAU);
  g.fill();
  g.restore();
}
function star(g: G, x: number, y: number, r: number, c: string, a: number) {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = a - Math.PI / 2 + (i / 10) * TAU;
    const R = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(q) * R, y + Math.sin(q) * R);
  }
  g.fill();
}

/** A tail with a head on it, pointing back along `a`. */
function streaks2(g: G, x: number, y: number, l: number, w: number, a: number, cols: string[]) {
  const done = within(g);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  cols.forEach((c, i) => {
    const k = 1 - i * 0.28;
    const q = g.createLinearGradient(0, 0, l * k, 0);
    q.addColorStop(0, c);
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(0, (-w * k) / 2);
    g.quadraticCurveTo(l * k * 0.5, -w * 0.12 * k, l * k, 0);
    g.quadraticCurveTo(l * k * 0.5, w * 0.12 * k, 0, (w * k) / 2);
    g.fill();
  });
  g.restore();
  done();
}
function zigzag(g: G, c: string) {
  g.lineJoin = 'miter';
  for (const [d, w, a] of [[0, 22, 0.85], [30, 9, 0.4], [-32, 7, 0.35]]) {
    g.strokeStyle = A(c, a);
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-20, 128 + d);
    g.lineTo(82, 96 + d);
    g.lineTo(60, 60 + d);
    g.lineTo(176, 44 + d);
    g.lineTo(154, 12 + d);
    g.lineTo(290, -26 + d);
    g.stroke();
  }
}
function paper(g: G, r: () => number, n: number, k = 1) {
  const done = within(g);
  for (let i = 0; i < n; i++) {
    g.save();
    g.translate(r() * 250, r() * 150);
    g.rotate(r() * 6);
    g.fillStyle = ['#ffe14a', '#ff5ad1', '#5ad1ff', '#ffffff', '#5dff9b'][Math.floor(r() * 5)];
    g.fillRect(-2 * k, -3.5 * k, 4.5 * k, 7.5 * k);
    g.restore();
  }
  done();
}

/** The best man for it. Your captain gets the nod if he's near enough. */
function pick(team: TeamDef, k: keyof Attrs, cap: number, hand = 0): number {
  if (k === 'gk') return 5;
  const v = (i: number) => team.roster[i].a[k] + (i === cap ? 9 : 0) - (hand && team.roster[i].hand < 0 !== hand < 0 ? 30 : 0);
  return [0, 1, 2, 3, 4].reduce((b, i) => (v(i) > v(b) ? i : b), 0);
}

/** The paint behind him. */
function wall(g: G, r: () => number, P: Pic) {
  const bg = g.createRadialGradient(135, 58, 6, 125, 72, 190);
  bg.addColorStop(0, P.c[0]);
  bg.addColorStop(1, P.c[1]);
  g.fillStyle = bg;
  g.fillRect(-60, -60, 370, 270);
  // rays out from behind him, then dots coming up from the bottom
  g.fillStyle = A(P.c[1], 0.34);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.1;
    g.beginPath();
    g.moveTo(128, 78);
    g.lineTo(128 + Math.cos(a) * 320, 78 + Math.sin(a) * 320);
    g.lineTo(128 + Math.cos(a + 0.2) * 320, 78 + Math.sin(a + 0.2) * 320);
    g.fill();
  }
  P.back?.(g, r, P.c[0]);
  g.fillStyle = A(P.c[1], 0.85);
  for (let y = 60, j = 0; y < 160; y += 5, j++)
    for (let x = j % 2 ? -50 : -47.5; x < 300; x += 5) {
      g.beginPath();
      g.arc(x, y, ((y - 60) / 90) * 2.7, 0, TAU);
      g.fill();
    }
}

/** One poster over the other, torn off down the middle, and tape across the tear. */
function torn(g: G, r: () => number, [a, b]: [string, string]) {
  wall(g, r, PICS[b]);
  // (top right to bottom left, leaning a bit)
  const edge: [number, number][] = [];
  for (let i = 0; i <= 26; i++) {
    const u = i / 26;
    edge.push([168 - u * 88 + (r() - 0.5) * 9, -30 + u * 210]);
  }
  const rip = (d: number) => {
    g.beginPath();
    g.moveTo(-60, -60);
    g.lineTo(edge[0][0] + d, -60);
    for (const [x, y] of edge) g.lineTo(x + d * (0.7 + 0.6 * Math.abs(Math.sin(y * 0.31))), y);
    g.lineTo(-60, 220);
    g.closePath();
  };
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.7)';
  g.shadowBlur = 16;
  g.shadowOffsetX = 5;
  g.fillStyle = '#f6f2e8';
  rip(6);
  g.fill();
  g.restore();
  g.save();
  rip(0);
  g.clip();
  wall(g, r, PICS[a]);
  g.restore();
  for (const [x, y, t] of [[150, 14, 0.36], [96, 138, 0.14]] as const) {
    g.save();
    g.translate(x, y);
    g.rotate(t);
    g.fillStyle = 'rgba(255,244,205,0.72)';
    g.beginPath();
    g.moveTo(-36, -9);
    for (let i = 0; i <= 5; i++) g.lineTo(36 + (i % 2 ? 2.4 : 0), -9 + i * 3.6);
    for (let i = 5; i >= 0; i--) g.lineTo(-36 - (i % 2 ? 2.4 : 0), -9 + i * 3.6);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(-34, -7, 68, 4);
    g.restore();
  }
}

/** Paints one. `back` and `him` are the same size on the card; `him` can stick out of the top of it. `man`: him and nobody
 *  else, whoever'd be better at it. */
export function perkPic(id: string, back: HTMLCanvasElement, him: HTMLCanvasElement, team: TeamDef, cap: number, foe: TeamDef, man?: number) {
  const P = PICS[id];
  if (!P) return;
  const dpr = dense();
  const seed = id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  {
    const w = back.clientWidth || PIC_W;
    const h = back.clientHeight || PIC_H;
    back.width = Math.round(w * dpr);
    back.height = Math.round(h * dpr);
    const g = back.getContext('2d')!;
    // (cover it, whatever shape the card is)
    const k = Math.max(back.width / PIC_W, back.height / PIC_H);
    g.setTransform(k, 0, 0, k, (back.width - PIC_W * k) / 2, (back.height - PIC_H * k) / 2);
    const r = dice(seed);
    if (P.mix) torn(g, r, P.mix);
    else wall(g, r, P);
  }
  const w = him.clientWidth || PIC_W;
  const h = him.clientHeight || PIC_H;
  const cv = document.createElement('canvas');
  const them = (P.foes || []).map((f, i) => {
    const c = document.createElement('canvas');
    portrait(c, foe, f.gk ? 5 : (i + 1) % 5, false, false, f.act.face, 'body', [w, h], f.act);
    return [c, f] as const;
  });
  const idx = man ?? pick(team, P.who, cap, P.act.hand);
  // (the picture's composed for the one hand: he can hold it that way for the camera)
  const who = man === undefined || !P.act.hand ? team : { ...team, roster: team.roster.map((q, i) => (i === man ? { ...q, hand: (P.act.hand! < 0 ? -1 : 1) as 1 | -1 } : q)) };
  portrait(cv, who, idx, false, false, P.act.face, 'body', [w, h], P.act);
  him.width = cv.width;
  him.height = cv.height;
  const g = him.getContext('2d')!;
  const k = him.width / PIC_W;
  for (const [c, f] of them) {
    g.setTransform(k, 0, 0, k, 0, him.height - PIC_H * k);
    g.translate(f.at[0], f.at[1]);
    g.rotate(f.turn || 0);
    g.scale(f.at[2], f.at[2]);
    g.drawImage(c, -PIC_W / 2, (-PIC_W * c.height) / c.width / 2, PIC_W, (PIC_W * c.height) / c.width);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (P.ghosts) {
    const [n, dx, dy] = P.ghosts;
    const tint = document.createElement('canvas');
    tint.width = cv.width;
    tint.height = cv.height;
    const q = tint.getContext('2d')!;
    q.drawImage(cv, 0, 0);
    q.globalCompositeOperation = 'source-atop';
    q.fillStyle = A(P.c[0], 0.72);
    q.fillRect(0, 0, tint.width, tint.height);
    for (let i = n; i > 0; i--) {
      g.globalAlpha = 0.62 - (i / (n + 1)) * 0.46;
      g.drawImage(tint, dx * i * dpr, dy * i * dpr);
    }
    g.globalAlpha = 1;
  }
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 9 * dpr;
  g.shadowOffsetY = 3 * dpr;
  g.drawImage(cv, 0, 0);
  g.shadowColor = 'transparent';
  g.setTransform(k, 0, 0, k, 0, him.height - PIC_H * k);
  card = { m: g.getTransform(), top: PIC_H - ((back.parentElement?.clientHeight || h) * PIC_W) / w };
  P.front?.(g, dice(seed + 9), P.c[0]);
  card = null;
}
export const hasPic = (id: string) => !!PICS[id];
