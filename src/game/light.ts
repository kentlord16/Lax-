// How each venue is lit: the key light, coloured back lights, sky, grade and the pools of lamp light on the floor.
// Colours are linear and may go past 1. GL axes: x up the floor, y up, z across. The game camera looks up +x,
// so a back light that should edge the players has a positive x.
import { HL, HW } from '../sim/types';
import type { Arena } from './arenas';
import { LM_HALF, Light, V3, norm } from './gl3';
import { soft } from './setart';
import { POOLS } from './setdress';

type Rig = Omit<Light, 'lamps'> & {
  /** Lamp light away from the pools, and at their middle, as a share of the key light. */
  base: number;
  pool: number;
  /** What the stands get, and what's out past them. */
  out: number;
  far: number;
  /** Colour spilling onto the floor from along the boards, if any. */
  spill?: string;
  /** Light shafts under the lamps. */
  shaft: V3;
};

const n3 = (x: number, y: number, z: number): V3 => norm([x, y, z]);

const RIGS: Record<string, Rig> = {
  // golden hour: a low sun down the left side, violet sky filling the shadows
  lot: {
    L: n3(-0.2, 0.66, -0.74), sun: [3.1, 2.3, 1.55], sky: [0.5, 0.54, 0.76], gnd: [0.32, 0.25, 0.21],
    r1: n3(0.62, 0.3, -0.72), r1c: [2.6, 1.25, 0.42], r2: n3(0.7, 0.35, 0.65), r2c: [0.3, 0.42, 1.0],
    lampC: [1.5, 1.2, 0.8], fog: [0.86, 0.36, 0.14], top: [0.09, 0.08, 0.2], fogR: [420, 1500, 0.0005],
    exp: 1.1, lift: [0.014, 0.012, 0.026], gain: [1.02, 1.0, 0.97], con: 0.3, sat: 1.06, bloom: 0.16, glow: 5,
    wet: 0.12, shin: 14, ks: 0.05, bump: 0.55, base: 0.86, pool: 1.12, out: 0.7, far: 0.55, shaft: [0.035, 0.024, 0.012],
  },
  // sodium lamps on wet concrete, cold harbour behind
  docks: {
    L: n3(-0.3, 0.8, -0.52), sun: [2.7, 1.9, 1.05], sky: [0.2, 0.3, 0.46], gnd: [0.14, 0.15, 0.17],
    r1: n3(0.6, 0.3, 0.74), r1c: [0.35, 1.35, 2.1], r2: n3(0.75, 0.35, -0.55), r2c: [2.3, 1.05, 0.25],
    lampC: [4.2, 2.3, 0.8], fog: [0.022, 0.04, 0.065], top: [0.006, 0.01, 0.02], fogR: [230, 900, 0.0016],
    exp: 1.25, lift: [0.0, 0.012, 0.032], gain: [1.02, 1.0, 1.0], con: 0.38, sat: 1.1, bloom: 0.26, glow: 7,
    wet: 0.5, shin: 34, ks: 0.05, bump: 0.35, base: 0.6, pool: 1.25, out: 0.42, far: 0.12, shaft: [0.055, 0.032, 0.012],
  },
  // a hard bright winter afternoon
  frost: {
    L: n3(-0.25, 0.62, 0.74), sun: [1.5, 1.36, 1.16], sky: [0.5, 0.64, 0.92], gnd: [0.42, 0.48, 0.56],
    r1: n3(0.65, 0.35, 0.68), r1c: [1.5, 1.3, 1.0], r2: n3(0.7, 0.3, -0.65), r2c: [0.35, 0.7, 1.4],
    lampC: [1.0, 1.0, 1.0], fog: [0.42, 0.58, 0.72], top: [0.12, 0.24, 0.42], fogR: [190, 800, 0.0016],
    exp: 0.74, lift: [0.0, 0.012, 0.03], gain: [1.0, 1.0, 1.02], con: 0.36, sat: 1.16, bloom: 0.1, glow: 3,
    wet: 0.3, shin: 40, ks: 0.045, bump: 0.3, base: 0.95, pool: 1.05, out: 0.85, far: 0.8, shaft: [0.01, 0.012, 0.014],
  },
  // strip lights over old tile
  subway: {
    L: n3(-0.28, 0.9, -0.34), sun: [2.05, 2.1, 1.85], sky: [0.23, 0.28, 0.27], gnd: [0.17, 0.16, 0.13],
    r1: n3(0.7, 0.3, -0.64), r1c: [2.4, 1.6, 0.25], r2: n3(0.7, 0.3, 0.64), r2c: [0.35, 1.5, 1.1],
    lampC: [2.6, 3.0, 2.3], fog: [0.02, 0.026, 0.024], top: [0.008, 0.01, 0.01], fogR: [200, 700, 0.0022],
    exp: 1.05, lift: [0.0, 0.012, 0.014], gain: [1.0, 1.01, 0.98], con: 0.36, sat: 1.08, bloom: 0.24, glow: 6,
    wet: 0.26, shin: 46, ks: 0.055, bump: 0.22, base: 0.5, pool: 1.25, out: 0.4, far: 0.2, shaft: [0.03, 0.036, 0.027],
  },
  // forty floors up in the neon: a clean key so the kits keep their colours, all the pink and cyan at their edges
  roof: {
    L: n3(-0.3, 0.8, -0.5), sun: [2.75, 2.75, 2.6], sky: [0.3, 0.3, 0.48], gnd: [0.16, 0.2, 0.26],
    r1: n3(0.62, 0.28, -0.74), r1c: [2.5, 0.25, 1.4], r2: n3(0.62, 0.28, 0.74), r2c: [0.15, 2.0, 2.7],
    lampC: [2.6, 1.8, 3.4], fog: [0.055, 0.016, 0.1], top: [0.006, 0.004, 0.018], fogR: [260, 1000, 0.0011],
    exp: 1.2, lift: [0.016, 0.0, 0.04], gain: [1.02, 0.99, 1.03], con: 0.4, sat: 1.18, bloom: 0.32, glow: 7,
    wet: 0.0, shin: 20, ks: 0.05, bump: 0.5, base: 0.62, pool: 1.2, out: 0.5, far: 0.12, spill: '#e02fa0', shaft: [0.03, 0.016, 0.05],
  },
  // bare bulbs, sawdust and a full house
  barn: {
    L: n3(-0.3, 0.84, -0.46), sun: [2.7, 2.15, 1.45], sky: [0.36, 0.3, 0.22], gnd: [0.16, 0.22, 0.12],
    r1: n3(0.68, 0.4, -0.62), r1c: [2.6, 1.7, 0.7], r2: n3(0.68, 0.35, 0.64), r2c: [1.2, 1.05, 0.8],
    lampC: [2.6, 1.9, 1.0], fog: [0.07, 0.042, 0.022], top: [0.018, 0.011, 0.006], fogR: [200, 800, 0.0014],
    exp: 1.0, lift: [0.02, 0.01, 0.006], gain: [1.03, 1.0, 0.95], con: 0.36, sat: 1.12, bloom: 0.2, glow: 6,
    wet: 0.0, shin: 12, ks: 0.03, bump: 0.6, base: 0.72, pool: 1.18, out: 0.5, far: 0.3, shaft: [0.045, 0.032, 0.017],
  },
};

export type SceneLight = Light & { shaft: V3 };

export function lightFor(a: Arena): SceneLight {
  const r = RIGS[a.id] || RIGS.lot;
  const D = a.backdrop;
  const lamps: V3[] =
    D === 'tunnel'
      ? [-60, -20, 20, 60, 100, 140].map((x) => [x, 53, 0] as V3)
      : D === 'stands'
        ? ([[0, 48, -22], [0, 48, 22], [40, 48, -22], [40, 48, 22], [80, 48, -22], [80, 48, 22]] as V3[])
        : ([[-70, 46, -HW - 18], [0, 46, -HW - 18], [70, 46, -HW - 18], [-70, 46, HW + 18], [0, 46, HW + 18], [70, 46, HW + 18]] as V3[]);
  return a.party ? after({ ...r, lamps }) : { ...r, lamps };
}

/** The same place once the sun's gone and the music's on. */
function after(li: SceneLight): SceneLight {
  const k = (c: V3, f: number, add: V3 = [0, 0, 0]): V3 => [c[0] * f + add[0], c[1] * f + add[1], c[2] * f + add[2]];
  const day = Math.max(...li.fog) > 0.3;
  return {
    ...li,
    sun: k(li.sun, day ? 0.55 : 0.74),
    sky: k(li.sky, day ? 0.42 : 0.72, [0.05, 0.02, 0.1]),
    gnd: k(li.gnd, day ? 0.5 : 0.8, [0.03, 0.01, 0.05]),
    fog: k(li.fog, day ? 0.12 : 0.8, [0.03, 0.01, 0.06]),
    top: k(li.top, day ? 0.12 : 0.8, [0.008, 0.004, 0.024]),
    lampC: k(li.lampC, 1.15),
    exp: li.exp * (day ? 0.92 : 1),
    bloom: Math.max(0.24, li.bloom),
    glow: Math.max(6, li.glow),
    disco: 1.5,
  };
}

/** A soft studio rig for menu portraits. `edge` tints the back light with the crew's colour. */
export function studioLight(edge: V3 = [1, 1, 1]): Light {
  return {
    L: n3(0.62, 0.72, -0.5), sun: [2.7, 2.5, 2.25], sky: [0.5, 0.54, 0.66], gnd: [0.22, 0.2, 0.2],
    r1: n3(-0.72, 0.4, -0.56), r1c: [1.2 + edge[0] * 2.6, 1.2 + edge[1] * 2.6, 1.2 + edge[2] * 2.6], r2: n3(-0.6, 0.3, 0.74), r2c: [0.9, 1.3, 2.2],
    lamps: [[14, 16, -10], [10, 18, 12], [-10, 14, -14], [-12, 12, 14], [18, 8, 0], [0, 24, 0]], lampC: [1.6, 1.6, 1.7],
    fog: [0.1, 0.11, 0.13], top: [0.3, 0.32, 0.38], fogR: [5000, 9000, 0], exp: 1.0, lift: [0, 0, 0.01], gain: [1.02, 1, 1], con: 0.32, sat: 1.12,
    bloom: 0, glow: 1.5, wet: 0, shin: 10, ks: 0.02, bump: 0,
  };
}

/** The light map: lamp light by floor position. Mid grey means "as bright as the key light says". */
export function lightMap(a: Arena): HTMLCanvasElement {
  const r = RIGS[a.id] || RIGS.lot;
  const [mx, my] = LM_HALF;
  const S = 1.8;
  const c = document.createElement('canvas');
  c.width = Math.round(mx * 2 * S);
  c.height = Math.round(my * 2 * S);
  const g = c.getContext('2d')!;
  const v = (k: number) => {
    const q = Math.round(Math.min(1, k / 2) * 255);
    return `rgb(${q},${q},${q})`;
  };
  // everything past the stands reads the edge of the map
  g.fillStyle = v(r.far);
  g.fillRect(0, 0, c.width, c.height);
  soft(g, c.width, c.height, 11 * S, (q) => {
    q.transform(S, 0, 0, S, mx * S, my * S);
    q.fillStyle = v(r.out);
    q.fillRect(-128, -75, 256, 150);
  });
  // the floor itself, easing off into the stands
  soft(g, c.width, c.height, 7 * S, (q) => {
    q.transform(S, 0, 0, S, mx * S, my * S);
    q.fillStyle = v(r.base);
    q.beginPath();
    if (q.roundRect) q.roundRect(-HL - 1, -HW - 1, HL * 2 + 2, HW * 2 + 2, 20);
    else q.rect(-HL, -HW, HL * 2, HW * 2);
    q.fill();
  });
  g.setTransform(S, 0, 0, S, mx * S, my * S);
  // pools under the lamps
  g.save();
  const add = r.pool - r.base;
  if (add > 0) {
    g.globalCompositeOperation = 'lighter';
    const q = Math.round((add / 2) * 255);
    const D = a.backdrop;
    const at: [number, number, number, number][] = [];
    if (D === 'tunnel') for (let x = -80; x <= 80; x += 40) at.push([x, 0, 20, 34]);
    else if (D === 'stands') for (let x = -80; x <= 80; x += 40) at.push([x, -22, 26, 22], [x, 22, 26, 22]);
    else for (const x of [-63, 0, 63]) at.push([x, -17, 36, 26], [x, 17, 36, 26]);
    for (const [x, y, rx, ry] of at) {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `rgba(${q},${q},${q},1)`);
      gr.addColorStop(0.45, `rgba(${q},${q},${q},0.72)`);
      gr.addColorStop(1, `rgba(${q},${q},${q},0)`);
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  }
  g.restore();
  // headlights, shop windows, a stove: whatever the set round the floor throws on it
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, rx, ry, turn, k] of POOLS[a.id] || []) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(rx, ry);
    const at = (f: number) => `rgba(${k.map((q) => Math.round(Math.min(1, q / 2) * 255)).join(',')},${f})`;
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, at(1));
    gr.addColorStop(0.4, at(0.7));
    gr.addColorStop(1, at(0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  g.restore();
  if (r.spill) {
    // neon off the boards, washing a few feet onto the floor
    g.save();
    g.globalCompositeOperation = 'lighter';
    soft(g, c.width, c.height, 6 * S, (q) => {
      q.transform(S, 0, 0, S, mx * S, my * S);
      q.strokeStyle = r.spill!;
      q.globalAlpha = 0.5;
      q.lineWidth = 7;
      q.beginPath();
      if (q.roundRect) q.roundRect(-HL + 1, -HW + 1, HL * 2 - 2, HW * 2 - 2, 20);
      else q.rect(-HL + 1, -HW + 1, HL * 2 - 2, HW * 2 - 2);
      q.stroke();
    });
    g.restore();
  }
  return c;
}
