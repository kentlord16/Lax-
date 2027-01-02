// How each venue is lit: the key light, coloured back lights, sky, grade and the pools of lamp light on the floor.
// Colours are linear and may go past 1. GL axes: x up the floor, y up, z across. The game camera looks up +x,
// so a back light that should edge the players has a positive x.
import { HL, HW } from '../sim/types';
import type { Arena } from './arenas';
import { LM_HALF, Light, V3, norm } from './gl3';
import { soft } from './setart';
import { POOLS } from './setdress';
import type { Sky } from '../weather';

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

/** The same four places in the weather: only what changes. (The two with roofs on never find out.) */
const UNDER: Record<string, Partial<Record<Sky, Partial<Rig>>>> = {
  lot: {
    // the sun's gone in and the lamps have come on early
    rain: {
      sun: [1.2, 1.24, 1.42], sky: [0.44, 0.51, 0.68], gnd: [0.2, 0.21, 0.25], r1c: [2.5, 1.45, 0.55], r2c: [0.42, 0.66, 1.25],
      lampC: [3.8, 2.6, 1.3], fog: [0.105, 0.13, 0.175], top: [0.045, 0.056, 0.082], fogR: [300, 1150, 0.0026], exp: 1.3, lift: [0.0, 0.008, 0.022], gain: [1.0, 1.0, 1.02],
      con: 0.36, sat: 1.04, bloom: 0.24, glow: 6, wet: 0.74, shin: 40, ks: 0.055, bump: 0.4, base: 0.64, pool: 1.28, out: 0.5, far: 0.34, shaft: [0.05, 0.036, 0.018], wx: [0, 0, 1, 1],
    },
    storm: {
      sun: [0.92, 0.98, 1.24], sky: [0.33, 0.4, 0.62], gnd: [0.15, 0.16, 0.21], r1c: [2.6, 1.45, 0.5], r2c: [0.45, 0.62, 1.5],
      lampC: [4.2, 2.8, 1.3], fog: [0.05, 0.064, 0.105], top: [0.016, 0.02, 0.036], fogR: [240, 980, 0.0034], exp: 1.38, lift: [0.0, 0.006, 0.026], gain: [0.99, 1.0, 1.04],
      con: 0.4, sat: 1.04, bloom: 0.28, glow: 7, wet: 0.88, shin: 46, ks: 0.06, bump: 0.4, base: 0.58, pool: 1.3, out: 0.4, far: 0.22, shaft: [0.06, 0.042, 0.022], wx: [0, 0, 1, 1],
    },
    snow: {
      sun: [1.35, 1.27, 1.24], sky: [0.56, 0.63, 0.84], gnd: [0.46, 0.5, 0.6], r1c: [2.4, 1.45, 0.65], r2c: [0.42, 0.7, 1.35],
      lampC: [3.0, 2.1, 1.15], fog: [0.23, 0.265, 0.35], top: [0.11, 0.135, 0.195], fogR: [230, 900, 0.0038], exp: 0.92, lift: [0.0, 0.008, 0.024], gain: [1.0, 1.0, 1.02],
      con: 0.36, sat: 1.1, bloom: 0.2, glow: 5, wet: 0.4, shin: 40, ks: 0.05, bump: 0.35, base: 0.74, pool: 1.24, out: 0.6, far: 0.42, shaft: [0.04, 0.032, 0.02], wx: [1, 0.86, 0, 1],
    },
    // the sun trying to burn it off
    fog: {
      sun: [1.75, 1.52, 1.28], sky: [0.56, 0.58, 0.66], gnd: [0.28, 0.27, 0.27], r1c: [2.6, 1.6, 0.85], r2c: [0.5, 0.6, 0.95],
      lampC: [2.8, 1.9, 1.0], fog: [0.44, 0.43, 0.44], top: [0.37, 0.38, 0.42], fogR: [130, 560, 0.0098], exp: 1.06, con: 0.36, sat: 1.12, bloom: 0.26,
      wet: 0.34, base: 0.8, pool: 1.14, far: 0.6, shaft: [0.06, 0.04, 0.02], wx: [0, 0, 0.25, 0.4], mist: 0.45,
    },
    wind: { fogR: [320, 1200, 0.0013], fog: [0.9, 0.42, 0.17], shaft: [0.05, 0.035, 0.018], wx: [0, 0, 0, 0.35] },
  },
  docks: {
    clear: { fog: [0.02, 0.036, 0.062], top: [0.008, 0.014, 0.03], fogR: [260, 1100, 0.0009], wet: 0.18 },
    rain: { wet: 0.74, fogR: [220, 860, 0.0024], shin: 54, ks: 0.045, wx: [0, 0, 1, 0.9] },
    storm: {
      sun: [2.3, 1.7, 1.08], sky: [0.2, 0.29, 0.52], fog: [0.022, 0.034, 0.07], top: [0.006, 0.009, 0.02], fogR: [190, 780, 0.0034], exp: 1.3, wet: 0.88, shin: 46, ks: 0.06, bloom: 0.3,
      shaft: [0.075, 0.045, 0.018], wx: [0, 0, 1, 1],
    },
    snow: {
      sun: [1.75, 1.45, 1.1], sky: [0.27, 0.36, 0.54], gnd: [0.3, 0.33, 0.42], fog: [0.06, 0.073, 0.108], top: [0.022, 0.028, 0.044], fogR: [190, 760, 0.0036], exp: 1.0,
      wet: 0.36, shaft: [0.07, 0.046, 0.022], wx: [1, 0.88, 0, 1],
    },
    fog: {
      sun: [2.5, 1.75, 1.0], sky: [0.3, 0.29, 0.32], gnd: [0.18, 0.17, 0.16], fog: [0.15, 0.106, 0.07], top: [0.06, 0.05, 0.046], fogR: [110, 520, 0.0112], lampC: [5, 2.8, 1.0], bloom: 0.34,
      wet: 0.52, shaft: [0.11, 0.066, 0.026], wx: [0, 0, 0.3, 0.5], mist: 0.45,
    },
    wind: { fogR: [240, 950, 0.0014], wet: 0.2, wx: [0, 0, 0, 0.5] },
  },
  frost: {
    clear: { sun: [1.95, 1.72, 1.4], sky: [0.46, 0.62, 0.95], fog: [0.42, 0.6, 0.78], top: [0.09, 0.22, 0.48], fogR: [220, 950, 0.0008], exp: 0.72 },
    snow: {
      sun: [0.98, 1.0, 1.06], sky: [0.62, 0.72, 0.94], gnd: [0.54, 0.6, 0.72], r1c: [1.3, 1.25, 1.2], r2c: [0.5, 0.8, 1.45], fog: [0.44, 0.52, 0.62], top: [0.34, 0.42, 0.53], fogR: [120, 560, 0.0082],
      exp: 0.8, sat: 1.18, wx: [1, 1, 0, 0.8], mist: 0.45, wet: 0.2,
    },
    fog: { sun: [1.2, 1.12, 1.05], sky: [0.56, 0.66, 0.84], fog: [0.5, 0.57, 0.65], top: [0.44, 0.52, 0.61], fogR: [110, 480, 0.0115], exp: 0.8, sat: 1.12, wx: [0, 0, 0, 0.4], mist: 0.45 },
    wind: { fogR: [180, 760, 0.0024], wx: [0, 0, 0, 0.4] },
  },
  roof: {
    rain: { sky: [0.3, 0.31, 0.52], fog: [0.052, 0.02, 0.098], top: [0.008, 0.006, 0.02], fogR: [230, 900, 0.0021], wet: 0.86, shin: 70, ks: 0.04, bump: 0.4, bloom: 0.36, wx: [0, 0, 1, 1] },
    storm: {
      sun: [2.3, 2.35, 2.45], sky: [0.27, 0.3, 0.56], fog: [0.04, 0.02, 0.09], top: [0.005, 0.005, 0.018], fogR: [200, 820, 0.003], wet: 0.92, shin: 50, ks: 0.065, bump: 0.4, bloom: 0.38,
      shaft: [0.04, 0.024, 0.062], wx: [0, 0, 1, 1],
    },
    snow: {
      sun: [1.5, 1.52, 1.62], sky: [0.34, 0.35, 0.62], gnd: [0.28, 0.28, 0.42], fog: [0.08, 0.04, 0.145], top: [0.024, 0.016, 0.05], fogR: [200, 800, 0.0032], exp: 1.0, wet: 0.3,
      shaft: [0.045, 0.028, 0.07], wx: [1, 0.88, 0, 1],
    },
    // forty floors up, this is just a cloud
    fog: {
      sky: [0.4, 0.31, 0.54], gnd: [0.22, 0.2, 0.32], fog: [0.19, 0.062, 0.26], top: [0.075, 0.036, 0.125], fogR: [110, 520, 0.0112], bloom: 0.4, wet: 0.4, shin: 40, shaft: [0.06, 0.03, 0.09],
      wx: [0, 0, 0.3, 0.4], mist: 0.45,
    },
    wind: { fogR: [240, 940, 0.0014], wx: [0, 0, 0, 0.5] },
  },
};
// ---- what time it is

const mul = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Which way something in the sky is: round to the right of straight up the floor, and how high. */
const up = (az: number, el: number): V3 => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];

/** The night, hour by hour (run.ts HOURS): along the horizon, overhead, the light at everybody's back from either side, what
 *  fills in the shadows, and where the moon's got to (or the sun). */
interface Hour3 {
  fog: V3;
  top: V3;
  a: V3;
  b: V3;
  fill: V3;
  sk: [V3, number];
}
const NIGHT: Hour3[] = [
  // the sun's on the rooftops
  { fog: [0.92, 0.36, 0.13], top: [0.1, 0.07, 0.2], a: [2.7, 1.2, 0.4], b: [0.32, 0.42, 1.05], fill: [0.46, 0.42, 0.62], sk: [up(-0.04, 0.17), 0.8] },
  // the last of it, pink along the street
  { fog: [0.25, 0.05, 0.115], top: [0.022, 0.012, 0.055], a: [2.8, 0.5, 0.95], b: [0.35, 0.45, 1.8], fill: [0.27, 0.2, 0.42], sk: [up(0.34, 0.1), -0.5] },
  { fog: [0.085, 0.034, 0.17], top: [0.013, 0.008, 0.046], a: [1.75, 0.6, 2.6], b: [0.3, 0.6, 2.1], fill: [0.23, 0.2, 0.46], sk: [up(0.16, 0.2), -1] },
  { fog: [0.03, 0.056, 0.17], top: [0.006, 0.011, 0.045], a: [0.55, 0.85, 2.7], b: [1.5, 0.5, 1.7], fill: [0.18, 0.24, 0.5], sk: [up(-0.03, 0.235), -1] },
  { fog: [0.016, 0.085, 0.15], top: [0.004, 0.015, 0.038], a: [0.25, 1.5, 2.5], b: [0.8, 0.6, 2.2], fill: [0.15, 0.27, 0.46], sk: [up(-0.2, 0.2), -1] },
  { fog: [0.02, 0.1, 0.1], top: [0.005, 0.02, 0.026], a: [0.3, 2.1, 1.75], b: [0.4, 0.75, 2.0], fill: [0.15, 0.28, 0.36], sk: [up(-0.32, 0.14), -0.9] },
  // the hour when nothing good happens
  { fog: [0.055, 0.1, 0.034], top: [0.014, 0.024, 0.014], a: [1.15, 2.1, 0.4], b: [0.5, 1.1, 1.6], fill: [0.2, 0.28, 0.27], sk: [up(-0.46, 0.08), -0.8] },
  // somebody's put a light on, a long way off
  { fog: [0.46, 0.17, 0.235], top: [0.035, 0.05, 0.15], a: [2.7, 1.0, 1.5], b: [0.45, 0.65, 1.6], fill: [0.34, 0.34, 0.56], sk: [up(-0.34, -0.05), 0.45] },
  // and there it is
  { fog: [1.1, 0.55, 0.2], top: [0.16, 0.24, 0.48], a: [3.0, 1.75, 0.7], b: [0.5, 0.7, 1.25], fill: [0.52, 0.52, 0.7], sk: [up(-0.34, 0.105), 1] },
  // the morning after
  { fog: [0.92, 0.7, 0.48], top: [0.17, 0.33, 0.68], a: [2.7, 2.0, 1.2], b: [0.6, 0.8, 1.25], fill: [0.58, 0.62, 0.8], sk: [up(-0.27, 0.27), 1] },
];
/** Whose lamps they are, once it's down to the lamps. */
const LAMPS: Record<string, Partial<Rig>> = {
  lot: { sun: [2.6, 2.02, 1.32], lampC: [4.0, 2.7, 1.25], gnd: [0.15, 0.13, 0.15], exp: 1.24, nt: [0.4, 0.4, 0.55] },
  docks: { sun: [2.7, 1.9, 1.05], lampC: [4.2, 2.3, 0.8], gnd: [0.14, 0.15, 0.17], exp: 1.24 },
  // (there's snow down: it takes next to nothing to light it)
  frost: { sun: [1.75, 1.66, 1.6], lampC: [3.0, 2.7, 2.3], gnd: [0.22, 0.26, 0.36], exp: 0.95, nt: [0.26, 0.28, 0.42] },
  roof: { sun: [2.75, 2.75, 2.6], lampC: [2.6, 1.8, 3.4], gnd: [0.16, 0.18, 0.26], exp: 1.2 },
};
/** The same place at that time of night. The weather keeps what's the weather's: how far you can see, and how wet it is. */
function atHour(r: Rig, a: Arena): Rig {
  const h = NIGHT[a.hr!];
  const nt = LAMPS[a.id].nt;
  // from three in the morning the clouds are in, whatever else it's doing
  if (!a.wx && a.hr! >= 5 && a.hr! < 8) r = { ...r, wx: [0, 0, 0, 0.42] };
  const lid = a.wx && !/^(clear|wind)$/.test(a.wx) ? 1 : 0;
  const white = a.id === 'frost' ? 1 : 0;
  const day = a.hr === 0 || a.hr! >= 8;
  // under a lid of cloud there's less colour to go round, and no sun and no moon
  const dull = (c: V3): V3 => mix(c, mul([0.9, 1, 1.12], c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15), lid * (day ? 0.45 : 0.3));
  const murk = a.wx === 'fog' ? 1.7 : a.wx === 'snow' ? 1.35 : 1;
  const o: Rig = {
    ...r, ...LAMPS[a.id],
    fog: mul(dull(h.fog), (lid && day ? 0.62 : 1) * murk), top: mul(dull(h.top), lid ? murk * 1.25 : 1),
    r1c: h.a, r2c: h.b, r1: n3(0.62, 0.3, -0.72), r2: n3(0.7, 0.32, 0.64), sky: mix(h.fill, mul(h.fill, 0.8), lid),
    lift: [0.006, 0.005, 0.026], gain: [1.01, 1, 1.02], con: 0.38, sat: 1.12, bloom: Math.max(0.28, r.bloom), glow: 7,
    base: 0.6, pool: 1.25, out: 0.42, far: 0.13, sk: [...h.sk[0], h.sk[1]],
    shaft: lid ? mul(r.shaft, 1.1) : [0.045, 0.031, 0.016],
  };
  // snow down where there's usually none: it throws back all it gets
  if (a.wx === 'snow' && !white) Object.assign(o, { sun: mul(o.sun, 0.56), exp: o.exp * 0.8 });
  if (white) Object.assign(o, { fogR: [r.fogR[0] * 1.2, r.fogR[1] * 1.15, r.fogR[2]] });
  if (a.hr === 7) Object.assign(o, { nt: nt && mix(nt, [1, 0.86, 0.94], 0.45), sun: mul(o.sun, 0.86), exp: o.exp * 1.04, base: 0.68, pool: 1.2, out: 0.5, far: 0.26 });
  if (!day) return o;
  // low sun: long shadows, and it gets everywhere
  const dawn = a.hr! >= 8;
  const am = a.hr === 9;
  Object.assign(o, {
    nt: white ? (am ? [1, 0.94, 0.92] : [1, 0.76, 0.7]) : undefined,
    L: am ? n3(0.3, 0.58, -0.76) : dawn ? n3(0.42, 0.42, -0.8) : n3(-0.2, 0.62, -0.76),
    sun: mul(am ? [3.7, 2.95, 1.95] : dawn ? [3.9, 2.65, 1.35] : [3.1, 2.15, 1.35], (lid ? 0.62 : 1) * (white ? 0.62 : 1) * (a.wx === 'snow' && !white ? 0.75 : 1)), sky: mul(h.fill, white ? 1.05 : 1), gnd: white ? [0.42, 0.36, 0.4] : [0.3, 0.24, 0.22],
    exp: white ? 0.8 : (dawn ? 1.16 : 1.1) * (a.wx === 'snow' ? 0.84 : 1), lift: [0.012, 0.009, 0.022], gain: [1.02, 1, 0.98], con: 0.32, sat: 1.1, bloom: dawn ? 0.24 : 0.2, glow: 6,
    base: 0.82, pool: 1.14, out: 0.66, far: 0.5,
  });
  return o;
}

const ONE: V3 = [1, 1, 1];
const OFF: [number, number, number, number] = [0, 0, 0, 0];
/** Some of the way from one light to another. */
function blend(a: Rig, b: Rig, k: number): Rig {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const n = (x: number, y: number) => x + (y - x) * k;
  const v = <V extends number[]>(x: V, y: V) => x.map((q, i) => n(q, y[i])) as V;
  const o = { ...b };
  for (const q of ['sun', 'sky', 'gnd', 'r1', 'r1c', 'r2', 'r2c', 'lampC', 'fog', 'top', 'fogR', 'lift', 'gain', 'shaft'] as const) o[q] = v(a[q], b[q]);
  for (const q of ['exp', 'con', 'sat', 'bloom', 'glow', 'wet', 'shin', 'ks', 'bump'] as const) o[q] = n(a[q], b[q]);
  o.L = norm(v(a.L, b.L));
  o.nt = v(a.nt ?? ONE, b.nt ?? ONE);
  if (a.wx || b.wx) o.wx = v(a.wx ?? OFF, b.wx ?? OFF);
  if (a.mist !== undefined || b.mist !== undefined) o.mist = n(a.mist ?? 1, b.mist ?? 1);
  // the sun's down before the stars are out, and they've gone before it's up
  const [s, t] = [a.sk ?? OFF, b.sk ?? OFF];
  if (s[3] * t[3] > 0) o.sk = [...norm(v([s[0], s[1], s[2]] as V3, [t[0], t[1], t[2]] as V3)), n(s[3], t[3])];
  else if (k < 0.5) o.sk = [...norm([s[0], s[1] - k * 0.4, s[2]]), s[3] * (1 - k * 2)];
  else o.sk = [...norm([t[0], t[1] - (1 - k) * 0.4, t[2]]), t[3] * (k * 2 - 1)];
  return o;
}

function rigAt(a: Arena): Rig {
  const r = RIGS[a.id] || RIGS.lot;
  const w: Rig = a.wx ? { ...r, ...UNDER[a.id]?.[a.wx] } : r;
  // (no telling, with a roof on)
  if (a.hr === undefined || !LAMPS[a.id]) return w;
  // nobody does a sundown like the lot
  if (a.hr === 0 && a.id === 'lot') return a.wx && !/^(clear|wind)$/.test(a.wx) ? w : { ...w, sk: [...up(-0.04, 0.25), 0.75] };
  return atHour(w, a);
}
/** Does it look any different out there from one hour to the next? */
export const tells = (id: string) => !!LAMPS[id];
/** The hours, and anywhere between two of them. */
function rigFor(a: Arena): Rig {
  const h = Math.min(9, a.hr ?? 0);
  const i = Math.floor(h);
  if (h === i || !LAMPS[a.id]) return rigAt({ ...a, hr: a.hr === undefined ? undefined : h });
  const o = blend(rigAt({ ...a, hr: i }), rigAt({ ...a, hr: i + 1 }), h - i);
  for (const q of ['base', 'pool', 'out', 'far'] as const) o[q] = rigAt({ ...a, hr: i })[q] + (rigAt({ ...a, hr: i + 1 })[q] - rigAt({ ...a, hr: i })[q]) * (h - i);
  return o;
}

export type SceneLight = Light & { shaft: V3; /** How much of the key light falls in the middle of the floor, where he's stood. */ mid: number };

/** How much light a man looks his best in: a little over what it takes to be his own color, which the picture's contrast takes back. */
const BEST = 1.24;
const grey = (c: V3) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** What a photographer does before pressing the button: how far to stop down for somebody stood close, so he's the color he is
 *  whatever the floor's lit like. `to` is the way from him to the camera, `d` how far off it is, `lamp` the light held up over its
 *  shoulder. It's the sum the shader does, for a face and for what's tilted up (keep the two in step). */
export function meter(li: SceneLight, to: V3, d: number, lamp: number): number {
  const q = Math.min(1, Math.max(0, (30 - d) / 21));
  const near = q * q * (3 - 2 * q);
  // (in the middle of a game it's only halfway: the sun's in his face, and it should look it)
  const up = Math.min(1, lamp / 0.45);
  const k = Math.max(near * 0.5, up);
  if (k <= 0) return 1;
  // (a sad picture's meant to come out darker: that's measured as if it weren't)
  const ref = Math.max(0.85, lamp) * up;
  const v = norm([to[0], 0, to[2]]);
  const over = norm([v[0] + v[2] * 0.55, 0.3, v[2] - v[0] * 0.55]);
  const [sun, sky, gnd] = [grey(li.sun), grey(li.sky), grey(li.gnd)];
  const key = sun * li.mid;
  let sum = 0;
  for (const y of [0, 0.6]) {
    const n = norm([v[0], y, v[2]]);
    const nl = dot(n, li.L);
    const nv = Math.min(1, Math.max(0, dot(n, v)));
    const edge = 0.18 + 1.35 * Math.pow(1 - nv, 2.2);
    const pf = Math.max(0, dot(n, over) * 0.75 + 0.25);
    sum += (gnd + (sky - gnd) * (n[1] * 0.5 + 0.5)) * (0.35 + 0.65 * li.mid) + key * Math.max(0, (nl + 0.3) / 1.3);
    sum += (sky * 0.7 + key * 0.16) * nv * near * (1 - 0.85 * Math.max(0, nl));
    sum += (grey(li.r1c) * Math.max(0, dot(n, li.r1)) + grey(li.r2c) * Math.max(0, dot(n, li.r2))) * edge;
    sum += ref * (sun * 0.34 + sky * 0.3) * pf * pf;
  }
  // (what a head really gets of that, being round and in its own shadow: measured, near and far)
  const got = ((li.exp * sum) / 2) * (0.56 + 0.16 * near);
  return 1 + (Math.min(1, BEST / Math.max(0.01, got)) - 1) * k;
}

export function lightFor(a: Arena): SceneLight {
  const r = rigFor(a);
  const D = a.backdrop;
  const lamps: V3[] =
    D === 'tunnel'
      ? [-60, -20, 20, 60, 100, 140].map((x) => [x, 53, 0] as V3)
      : D === 'stands'
        ? ([[0, 48, -22], [0, 48, 22], [40, 48, -22], [40, 48, 22], [80, 48, -22], [80, 48, 22]] as V3[])
        : ([[-70, 46, -HW - 18], [0, 46, -HW - 18], [70, 46, -HW - 18], [-70, 46, HW + 18], [0, 46, HW + 18], [70, 46, HW + 18]] as V3[]);
  const mid = r.base + (r.pool - r.base) * (D === 'stands' ? 0.2 : 0.96);
  return a.party ? after({ ...r, lamps, mid }) : { ...r, lamps, mid };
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
  const r = rigFor(a);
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
