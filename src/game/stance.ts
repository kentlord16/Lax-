// How a man holds himself: the shot from wind-up to follow-through, the pass, the catch, digging out a loose ball,
// keeping his body between the ball and a check, and getting down in a stance.
//
// Everything's written for a right-hander in his own frame (local feet: x ahead of him, y up, z to his right) and
// turned over for a lefty at the end, so nobody has to think about which hand is which twice.
import { CORNER, HL, HW } from '../sim/types';
import type { V3 } from './gl3';

/** One pose: where the bottom hand is, which way the stick points, and what the rest of him is doing about it. */
export interface Stance {
  /** Bottom hand. */
  B: V3;
  /** Up the shaft from there. */
  d: V3;
  /** Shoulders against hips: + brings the stick side forward, - draws it back. */
  tw: number;
  /** How far the chest is out over the feet, how bent the knees, and how far apart the feet front to back. */
  lean: number;
  crouch: number;
  step: number;
  /** Chest over to the stick side (+) or away from it. */
  sway: number;
  /** The back leg off the floor behind him, 0..1. */
  kick: number;
  /** Where the bottom hand goes if it's let go of the stick. */
  free: V3 | null;
}

const st = (B: V3, d: V3, o: Partial<Stance> = {}): Stance => ({ B, d, tw: 0, lean: 0.1, crouch: 0.12, step: 0, sway: 0, kick: 0, free: null, ...o });

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (k: number) => {
  const q = clamp(k, 0, 1);
  return q * q * (3 - 2 * q);
};
const m1 = (a: number, b: number, k: number) => a + (b - a) * k;
const m3 = (a: V3, b: V3, k: number): V3 => [m1(a[0], b[0], k), m1(a[1], b[1], k), m1(a[2], b[2], k)];
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Between two poses. */
export function blend(a: Stance, b: Stance, k: number): Stance {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    B: m3(a.B, b.B, k),
    d: unit(m3(unit(a.d), unit(b.d), k)),
    tw: m1(a.tw, b.tw, k),
    lean: m1(a.lean, b.lean, k),
    crouch: m1(a.crouch, b.crouch, k),
    step: m1(a.step, b.step, k),
    sway: m1(a.sway, b.sway, k),
    kick: m1(a.kick, b.kick, k),
    free: a.free && b.free ? m3(a.free, b.free, k) : k > 0.5 ? b.free : a.free,
  };
}

/** Along a run of poses, each at its own moment. */
function along(k: number, keys: [number, Stance][]): Stance {
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const [a, p] = keys[i];
  const [b, q] = keys[i + 1];
  return blend(p, q, clamp((k - a) / (b - a || 1), 0, 1));
}

/** The same thing done by a lefty. */
export function handed(p: Stance, h: number): Stance {
  if (h > 0) return p;
  const f = (v: V3): V3 => [v[0], v[1], -v[2]];
  return { ...p, B: f(p.B), d: f(p.d), tw: -p.tw, sway: -p.sway, free: p.free && f(p.free) };
}

// ------------------------------------------------------------ shooting

/** How he's going to let it go. */
export const RIP = { OVER: 0, SIDE: 1, UNDER: 2, JUMP: 3 } as const;

/** A shot, from the moment it leaves to the end of the follow-through (seconds). */
export const RIP_T = 0.5;
export const PASS_T = 0.34;
export const CATCH_T = 0.26;
export const SCOOP_T = 0.36;
export const FAKE_T = 0.38;
export const LIFT_T = 0.46;
export const ROB_T = 0.62;

/** Which way he shoots this one: legs under him he has the lot, flat out it's over the top or off one foot. */
export function ripFor(id: number, n: number, sp: number): number {
  const q = (id * 7 + n * 5 + ((n * n) % 7)) % 10;
  if (sp > 13) return q < 4 ? RIP.JUMP : q < 7 ? RIP.OVER : RIP.SIDE;
  return q < 4 ? RIP.OVER : q < 8 ? RIP.SIDE : RIP.UNDER;
}

// hands back and away from him, stick side shoulder turned away from the net, weight on the back foot
const COCK: Stance[] = [
  st([-0.2, 4.75, 0.78], [-0.8, 0.5, 0.3], { tw: -0.92, lean: -0.2, crouch: 0.3, step: 0.62, sway: 0.12 }),
  st([0.02, 3.95, 0.82], [-0.62, 0.16, 0.77], { tw: -1.02, lean: 0.12, crouch: 0.36, step: 0.72, sway: 0.24 }),
  st([0.05, 3.75, 0.82], [-0.6, -0.5, 0.6], { tw: -0.88, lean: 0.34, crouch: 0.46, step: 0.68, sway: 0.2 }),
  st([-0.2, 4.95, 0.7], [-0.78, 0.55, 0.26], { tw: -0.95, lean: -0.16, crouch: 0.34, step: 0.4, sway: 0.1 }),
];
const THRU: [number, Stance][][] = [
  // over the top: past his ear, down across to the far knee, the back leg coming round after it
  [
    [0, COCK[0]],
    [0.045, st([0.7, 5.15, 0.4], [0.12, 0.98, 0.16], { tw: -0.12, lean: 0.32, crouch: 0.2, step: 0.8 })],
    [0.09, st([1.0, 4.6, 0.05], [0.95, 0.05, -0.2], { tw: 0.6, lean: 0.78, crouch: 0.28, step: 0.85, kick: 0.25 })],
    [0.27, st([0.62, 3.75, -0.45], [0.42, -0.62, -0.66], { tw: 1.05, lean: 1.0, crouch: 0.32, step: 0.7, sway: -0.15, kick: 0.85 })],
  ],
  // sidearm: round the hip, flat, and all the way past
  [
    [0, COCK[1]],
    [0.045, st([0.62, 4.0, 0.8], [0.42, 0.08, 0.9], { tw: -0.1, lean: 0.34, crouch: 0.34, step: 0.85, sway: 0.1 })],
    [0.09, st([1.08, 4.05, 0.15], [0.98, 0.06, -0.15], { tw: 0.72, lean: 0.55, crouch: 0.34, step: 0.85, kick: 0.2 })],
    [0.27, st([0.68, 4.1, -0.6], [0.16, 0.2, -0.97], { tw: 1.2, lean: 0.6, crouch: 0.3, step: 0.7, sway: -0.2, kick: 0.65 })],
  ],
  // off the floor: scraped up from his back foot to over the far shoulder
  [
    [0, COCK[2]],
    [0.045, st([0.62, 3.45, 0.62], [0.35, -0.78, 0.52], { tw: -0.05, lean: 0.55, crouch: 0.42, step: 0.8 })],
    [0.09, st([1.12, 3.95, 0.2], [0.96, 0.04, 0.12], { tw: 0.5, lean: 0.45, crouch: 0.32, step: 0.8 })],
    [0.27, st([0.85, 4.75, -0.25], [0.45, 0.8, -0.4], { tw: 0.95, lean: 0.05, crouch: 0.08, step: 0.6, sway: -0.12, kick: 0.35 })],
  ],
  // off one foot, on the run: over the top with both feet off the floor
  [
    [0, COCK[3]],
    [0.045, st([0.75, 5.3, 0.35], [0.1, 0.98, 0.14], { tw: -0.1, lean: 0.25, crouch: 0.1, step: 0.7, kick: 0.5 })],
    [0.09, st([1.05, 4.75, 0], [0.94, 0.1, -0.2], { tw: 0.6, lean: 0.62, crouch: 0.16, step: 0.75, kick: 0.9 })],
    [0.27, st([0.7, 3.9, -0.42], [0.5, -0.55, -0.64], { tw: 1.0, lean: 0.8, crouch: 0.34, step: 0.6, sway: -0.12, kick: 0.6 })],
  ],
];

/** Winding up, k 0..1. */
export const windUp = (kind: number, k: number, from: Stance): Stance => blend(from, COCK[kind] || COCK[0], ease(0.35 + 0.65 * clamp(k, 0, 1)));

/** Letting it go: t seconds since it left. The swing's over in a blink, the follow-through takes its time. */
export const letFly = (kind: number, t: number): Stance => along(Math.max(0, t), THRU[kind] || THRU[0]);

/** How high both feet are off the floor for one shot on the run. */
export const hopAt = (kind: number, t: number) => (kind === RIP.JUMP && t >= 0 && t < 0.4 ? 1.25 * Math.sin((t / 0.4) * Math.PI) ** 0.8 : 0);

/** Sold it: everything goes but the ball. t seconds since. */
export function pumpFake(kind: number, t: number, back: Stance): Stance {
  const u = clamp(t / FAKE_T, 0, 1);
  const go = THRU[kind] || THRU[0];
  // there and back again, quicker out than in
  if (u < 0.32) return blend({ ...go[0][1] }, { ...go[1][1], crouch: 0.42, lean: 0.5, step: 0.85 }, ease(u / 0.32));
  return blend({ ...go[1][1], crouch: 0.42, lean: 0.5, step: 0.85 }, back, ease((u - 0.32) / 0.68));
}

/** Flicked off the stick to a man at angle `a` from the way he faces (right is +), t seconds since it left. */
export function dish(t: number, a: number): Stance {
  const u = clamp(t / PASS_T, 0, 1);
  const q = clamp(a, -1.9, 1.9);
  const ca = Math.cos(q);
  const sa = Math.sin(q);
  // shoulders come round to point the stick at him
  const tw = clamp(0.35 - q * 0.42, -0.9, 1.1);
  return along(1 - (1 - (0.12 + 0.88 * u)) ** 3, [
    [0, st([0.3, 4.4, 0.45], [-0.45, 0.85, 0.3], { tw: -0.5, lean: 0.05, crouch: 0.16, step: 0.4 })],
    [0.4, st([0.5 + 0.3 * ca, 4.6, 0.2 + 0.35 * sa], [ca * 0.55, 0.82, sa * 0.55], { tw: tw * 0.6, lean: 0.25, crouch: 0.14, step: 0.55 })],
    [1, st([0.45 + 0.5 * ca, 4.35, 0.5 * sa], [ca, 0.08, sa], { tw, lean: 0.42, crouch: 0.2, step: 0.6, kick: 0.2 })],
  ]);
}

// ------------------------------------------------------------ getting it

/** One on its way to him from angle `a`, `far` feet off: gives them a target, then goes and gets it. */
export function reachFor(a: number, far: number, z: number): Stance {
  const q = clamp(a, -2.2, 2.2);
  const ca = Math.cos(q);
  const sa = Math.sin(q);
  const k = ease(1 - (far - 2) / 13);
  const up = clamp((z - 3) / 4, 0.1, 1);
  const show = unit([0.3 * ca, 1, 0.3 * sa + 0.2]);
  const go = unit([ca * 0.8, 0.45 + 0.65 * up, sa * 0.8 + 0.08]);
  return st(m3([0.5, 4.1, 0.32], [0.55 + 0.35 * ca, 3.7 + 0.8 * up, 0.25 + 0.4 * sa], k), m3(show, go, k * 0.85), { tw: clamp(-q * 0.42, -0.75, 0.75), lean: 0.12 + 0.22 * k * Math.max(0, ca), crouch: 0.16 + 0.08 * k, step: 0.25, sway: 0.18 * sa * k });
}

/** Got it: the stick gives with the ball. t seconds since; on into whatever he's doing next. */
export function soft(t: number, into: Stance): Stance {
  const u = clamp(t / CATCH_T, 0, 1);
  const g = Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u * 0.4);
  return { ...into, B: [into.B[0] - 0.35 * g, into.B[1] + 0.35 * g, into.B[2] + 0.3 * g], d: unit([into.d[0] - 0.75 * g, into.d[1], into.d[2] + 0.15 * g]), tw: into.tw - 0.35 * g, crouch: into.crouch + 0.1 * g };
}

/** How far out in front of a goalie he meets a shot: clear of his pads, with his elbows still bent. */
const MEET = 1.7;
/**
 * Where a shot comes past a goalie: `g` him, `b` the ball, and where it's headed on the goal line (`gx`, `ty` across, `tz` up). Feet on the
 * floor: along it, up, across it. `by` once it's gone past there (`at` is no use then, hold on to the last one).
 */
export function passing(g: { x: number; y: number; face: number }, b: { x: number; y: number; z: number }, gx: number, ty: number, tz: number): { at: V3; by: boolean } {
  const c = Math.cos(g.face);
  const s = Math.sin(g.face);
  const ahead = (x: number, y: number) => (x - g.x) * c + (y - g.y) * s - MEET;
  const [dx, dy] = [gx - b.x, ty - b.y];
  const [a, z] = [ahead(b.x, b.y), ahead(gx, ty)];
  // (from somewhere it never crosses in front of him, off to the side of the net: as near as it gets to his stick)
  const f = a > 0 && z < 0 ? a / (a - z) : ((g.x + c * MEET - b.x) * dx + (g.y + s * MEET - b.y) * dy) / (dx * dx + dy * dy || 1);
  const k = clamp(f, 0, 1);
  return { at: [b.x + dx * k, b.z + (tz - b.z) * k, b.y + dy * k], by: f <= 0 };
}
/** And with no telling where it's headed: level with it, in front of him, as far as he can reach. */
export function facingIt(g: { x: number; y: number; face: number }, b: { x: number; y: number; z: number }): V3 {
  const c = Math.cos(g.face);
  const s = Math.sin(g.face);
  const q = clamp(-(b.x - g.x) * s + (b.y - g.y) * c, -2.2, 2.2);
  return [g.x + c * MEET - s * q, clamp(b.z, 0.4, 5), g.y + s * MEET + c * q];
}

const LOW = st([0.82, 2.55, 0.12], [0.8, -0.6, 0], { tw: 0.28, lean: 1.12, crouch: 0.88, step: 0.5 });
/** How near it is to having to be down for it, 0..1: `far` off, and `shut` how fast the two of them are closing (he starts sooner the faster that is). */
export const digAt = (far: number, shut: number) => clamp((7.5 - far + 0.11 * clamp(shut, 0, 40)) / 4, 0, 1);
/** Down for a loose one at `x` ahead and `z` to his right; k 0..1 as he gets to it. */
export function digFor(x: number, z: number, k: number, from: Stance): Stance {
  const a = Math.atan2(clamp(z, -2.5, 2.5), Math.max(1.6, x));
  return blend(from, { ...LOW, B: [LOW.B[0], LOW.B[1], LOW.B[2] + 0.5 * Math.sin(a)], d: unit([0.8 * Math.cos(a), -0.6, 0.8 * Math.sin(a)]), sway: 0.3 * Math.sin(a) }, ease(k));
}
/** Up with it: through the ball, stick to his ear. */
export function dugOut(t: number, into: Stance): Stance {
  const u = clamp(t / SCOOP_T, 0, 1);
  return along(u, [
    [0, LOW],
    [0.42, st([0.95, 3.4, 0.2], [0.82, 0.5, 0.15], { tw: 0.1, lean: 0.75, crouch: 0.46, step: 0.4 })],
    [1, into],
  ]);
}

// ------------------------------------------------------------ carrying it

/** Nobody near him. `c` -1..1 rocks it, `pace` 0..1. */
export function cradle(c: number, pace: number): Stance {
  return st([0.52, 3.6, -0.06], [-0.06 + 0.12 * c, 1, 0.4 + 0.27 * c], { tw: -0.16 + 0.1 * c, lean: 0.12, crouch: 0.14 + 0.05 * pace });
}

/**
 * A man on him: his body goes between them. On the far side from the stick he gets a forearm and one hand does the
 * carrying; on the stick side it's pulled right across. `a` is where the man is (right is +), k how close.
 */
export function shield(a: number, side: number, c: number, k: number, from: Stance): Stance {
  const front = Math.cos(a);
  const to =
    side < 0
      ? st([0.12, 3.55, 0.62], [-0.22 + 0.08 * c, 1, 0.28 + 0.14 * c], {
          tw: -0.55,
          lean: 0.42,
          crouch: 0.34,
          step: 0.2,
          sway: 0.16,
          // forearm up and out into him
          free: [0.75 + 0.45 * Math.max(0, front), 3.95, -1.25 + 0.55 * Math.max(0, front)],
        })
      : st([0.5, 3.55, -0.72], [-0.12 + 0.08 * c, 1, -0.24 + 0.12 * c], { tw: 0.62, lean: 0.46, crouch: 0.34, step: 0.2, sway: -0.2 });
  return blend(from, to, ease(k));
}

// ------------------------------------------------------------ without it

/** Off the ball and flat out: stick in one hand, the other arm driving. `c` = cos of the stride. */
export function pump(c: number, k: number, from: Stance): Stance {
  // the hand on the stick is a foot and a bit up the shaft from B
  const d = unit([0.9, 0.36, -0.08]);
  const hand: V3 = [0.42 - 0.62 * c, 3.62 - 0.2 * c, 1.08];
  return blend(from, st([hand[0] - d[0] * 1.35, hand[1] - d[1] * 1.35, hand[2] - d[2] * 1.35], d, { lean: 0.2, crouch: 0.12, free: [0.36 + 0.92 * c, 3.72 + 0.5 * c, -0.86 + 0.28 * c] }), k);
}

/** Defending the man with it, `far` feet off him. */
export function guard(far: number, t: number, id: number): Stance {
  // feet wide, backside down, stick out in his way
  const low = st([0.62, 3.3, -0.32], [1, 0.5 + 0.08 * Math.sin(t * 6 + id), 0.22 + 0.1 * Math.sin(t * 4.3 + id * 2)], { tw: 0.2, lean: 0.46, crouch: 0.42, step: 0.12 });
  // hands on him: the shaft across his arm, shoving
  const push = 0.5 + 0.5 * Math.sin(t * 8 + id);
  const on = st([0.95 + 0.28 * push, 4.0, -0.72], [0.04, 0.1, 1], { tw: 0.06, lean: 0.52, crouch: 0.34 - 0.08 * push, step: 0.42 });
  // off him: stick up in the lane
  const off = st([0.5, 3.75, -0.2], [0.5, 0.88, 0.34], { lean: 0.28, crouch: 0.26, step: 0.1 });
  if (far < 7) return blend(on, low, ease((far - 4.4) / 1.6));
  return blend(low, off, ease((far - 11) / 6));
}

/** The man in the net: stick down over the five-hole, lower and further out the nearer it gets; `set` 0..1 as somebody winds up. */
export function keeper(far: number, set: number, t: number, id: number): Stance {
  const easy = st([0.85, 4.25, -0.22], [0.2, -0.96, 0.16], { lean: 0.2, crouch: 0.22 + 0.02 * Math.sin(t * 2 + id), tw: 0.05 });
  const low = st([1.05, 4.05, -0.24], [0.3, -0.93, 0.18], { lean: 0.5 + 0.12 * set, crouch: 0.42 + 0.12 * set + 0.025 * Math.sin(t * (5 + 5 * set)), tw: 0.08 });
  return blend(low, easy, ease((far - 40) / 30));
}

/** Waiting for something to happen, on his toes. */
export function ready(t: number, id: number): Stance {
  return st([0.52, 3.6, -0.3], [0.24, 0.86, 0.5], { lean: 0.24, crouch: 0.2 + 0.035 * Math.sin(t * 4.4 + id * 1.9), step: 0.16 });
}

/** Between whistles nobody stands to attention. */
export function loaf(t: number, id: number): Stance {
  const w = (id * 3 + Math.floor((t + id * 1.7) / 5.5)) % 4;
  const br = Math.sin(t * 2.1 + id) * 0.04;
  // a hand on the hip, stick hanging
  if (w === 0) return st([0.3, 3.05, 0.95], [0.42, -0.85, 0.3], { lean: 0.02, crouch: 0.03, tw: -0.1, sway: 0.08, free: [0.06, 3.42 + br, -0.82] });
  // over his shoulder
  if (w === 1) return st([0.82, 3.75 + br, 0.28], [-0.62, 0.74, 0.26], { lean: 0, crouch: 0.03, sway: -0.06, free: [0.16, 2.95, -1.02] });
  // across his thighs in both hands
  if (w === 2) return st([0.86, 2.72 + br, -0.66], [0.02, 0.1, 1], { lean: 0.3, crouch: 0.12, step: 0.05 });
  // tapping the floor with it
  const tap = Math.max(0, Math.sin(t * 7 + id)) ** 3;
  return st([0.72, 2.95, 0.1], [0.62, -0.66 + 0.2 * tap, 0.34], { lean: 0.3, crouch: 0.16, step: 0.12 });
}

// ------------------------------------------------------------ contact

/** Going for somebody: u 0..1 over the run-up. Gets down behind it, and if there's nobody there he's reaching for him. */
export function drive(u: number): Stance {
  return along(u, [
    [0, st([1.0, 4.0, -0.7], [0, 0.05, 1], { lean: 0.7, crouch: 0.5, step: 0.7 })],
    [0.3, st([1.5, 4.05, -0.7], [0, 0.05, 1], { lean: 1.15, crouch: 0.46, step: 0.9 })],
    [0.7, st([2.6, 4.6, -0.7], [0, 0.08, 1], { lean: 1.3, crouch: 0.16, step: 1.05, kick: 0.35 })],
    [1, st([1.9, 4.4, -0.7], [0, 0.08, 1], { lean: 0.9, crouch: 0.24, step: 0.8 })],
  ]);
}

/** How long a man's still going after he's hit somebody. */
export const RAM_T = 0.5;

/**
 * He's got him: into his chest with the shaft, up out of his legs and through him till his arms are straight, and then stood over the
 * place where he was. t seconds since, k how hard (.5 a bump, 1 he's put him down).
 */
export function through(t: number, k: number): Stance {
  const p = along(t / RAM_T, [
    [0, st([1.75, 4.5, -0.7], [0, 0.06, 1], { lean: 0.85, crouch: 0.32, step: 1.1 })],
    [0.18, st([3.0, 5.0, -0.7], [0, 0.1, 1], { lean: 1.25, crouch: 0.04, step: 1.2, kick: 0.5 })],
    [0.4, st([2.5, 5.2, -0.7], [0, 0.12, 1], { lean: 0.75, crouch: 0.02, step: 0.9, kick: 0.2 })],
    [0.66, st([1.15, 4.35, -0.6], [0, 0.1, 1], { lean: 0.4, crouch: 0.16, step: 0.7 })],
    [1, st([0.75, 3.9, -0.5], [0.15, 0.5, 0.8], { lean: 0.22, crouch: 0.2, step: 0.45 })],
  ]);
  return k < 1 ? blend(st([0.95, 4.1, -0.6], [0, 0.1, 1], { lean: 0.5, crouch: 0.28, step: 0.6 }), p, 0.3 + 0.7 * k) : p;
}

/** After the ball in somebody's stick: a jab at the pocket, or up and down across his gloves. u 0..1. */
export function swat(slap: boolean, u: number): Stance {
  if (slap)
    return along(u, [
      [0, st([0.5, 4.1, -0.05], [0.42, 0.9, 0.2], { tw: -0.45, lean: 0.25, crouch: 0.26, step: 0.4 })],
      [0.28, st([0.5, 4.5, 0.05], [0.12, 0.98, 0.24], { tw: -0.55, lean: 0.2, crouch: 0.22, step: 0.45 })],
      [0.62, st([1.1, 4.0, -0.15], [0.97, -0.24, -0.08], { tw: 0.55, lean: 0.72, crouch: 0.32, step: 0.75, kick: 0.2 })],
      [1, st([0.9, 3.7, -0.2], [0.95, 0.05, 0.05], { tw: 0.3, lean: 0.55, crouch: 0.34, step: 0.5 })],
    ]);
  const k = Math.sin(clamp(u, 0, 1) * Math.PI);
  return st([0.55 + 1.35 * k, 3.95, -0.22], [1, 0.05, 0.18], { tw: 0.2 + 0.6 * k, lean: 0.36 + 0.4 * k, crouch: 0.34, step: 0.3 + 0.55 * k, kick: 0.25 * k });
}

/** Up under another man's stick, from down by the shins to over his head. u 0..1. */
export function uplift(u: number): Stance {
  return along(u, [
    [0, st([1.0, 3.0, -0.1], [0.96, -0.3, 0.02], { tw: 0.1, lean: 0.62, crouch: 0.46, step: 0.8 })],
    [0.22, st([1.25, 4.5, -0.05], [0.82, 0.56, 0], { tw: 0.25, lean: 0.34, crouch: 0.16, step: 0.75, kick: 0.15 })],
    [0.45, st([0.85, 6.1, 0.05], [0.22, 0.97, 0.05], { tw: 0.3, lean: -0.08, crouch: 0, step: 0.5, kick: 0.35 })],
    [0.72, st([0.8, 5.9, 0.05], [0.18, 0.98, 0.1], { tw: 0.25, lean: 0, crouch: 0.04, step: 0.45, kick: 0.15 })],
    [1, st([0.6, 4.3, 0.1], [0.4, 0.9, 0.18], { tw: 0.05, lean: 0.2, crouch: 0.18, step: 0.35 })],
  ]);
}

/** He's let go and there's nothing in it: stick knocked up over his shoulder, other hand off it, watching the ball go. u 0..1. */
export function robbed(u: number, t: number): Stance {
  const w = Math.sin(t * 13) * 0.12;
  return along(u, [
    [0, st([0.5, 5.0, 0.4], [0.2, 0.96, 0.2], { tw: -0.3, lean: 0.15, crouch: 0.2, step: 0.5 })],
    [0.2, st([-0.05, 6.5, 0.75], [-0.66, 0.72, 0.24], { tw: -0.55, lean: -0.36, crouch: 0.12, step: 0.45, free: [0.7, 6.2, -1.25] })],
    [0.6, st([0.05, 6.3 + w, 0.8], [-0.5, 0.82, 0.3], { tw: -0.4, lean: -0.3, crouch: 0.1, step: 0.35, free: [0.6, 5.9 - w, -1.35] })],
    [1, st([0.5, 4.3, 0.5], [0.25, 0.92, 0.3], { tw: -0.1, lean: 0.1, crouch: 0.2, step: 0.3 })],
  ]);
}

/**
 * Rocked: going the way he was shoved (f ahead, r to his right, -1..1), arms out looking for his balance.
 * e 1..0 as he gets it back.
 */
export function reel(f: number, r: number, e: number, t: number): Stance {
  const w = Math.sin(t * 15) * 0.3 * e;
  const back = Math.max(0, -f);
  const on = Math.max(0, f);
  return st([0.45 + 0.3 * back, 3.9 + 0.7 * back, 0.72 + 0.3 * w], [0.3 + 0.35 * back, 0.86, 0.5 + w], {
    tw: 0.4 * r * e + w * 0.8,
    lean: (0.95 * on - 0.62 * back) * e + 0.15,
    crouch: 0.2 + 0.18 * e,
    step: 0.3,
    sway: 0.62 * r * e,
    free: e > 0.25 ? [0.55 + 0.5 * back - w, 4.3 + 0.5 * e + w, -1.75 - 0.2 * e] : null,
  });
}

/** Which way a man can go down from here: the way he's sent, unless the boards are in the way of it. Then it's along them. */
export function room(x: number, y: number, a: number): number {
  const qx = Math.abs(x) - HL + CORNER;
  const qy = Math.abs(y) - HW + CORNER;
  const r = Math.hypot(qx, qy);
  const round = qx > 0 && qy > 0;
  const end = !round && qx > qy;
  const nx = (x < 0 ? -1 : 1) * (round ? qx / r : end ? 1 : 0);
  const ny = (y < 0 ? -1 : 1) * (round ? qy / r : end ? 0 : 1);
  const far = (CORNER - (round ? r : Math.max(qx, qy)) - 0.3) / 3.9;
  const c = Math.cos(a) * nx + Math.sin(a) * ny;
  const to = Math.max(-far, Math.min(far, c));
  if (to === c || far < 0) return a;
  const s = Math.sqrt(1 - to * to) * (Math.sin(a) * nx - Math.cos(a) * ny < 0 ? -1 : 1);
  return Math.atan2(ny * to + nx * s, nx * to - ny * s);
}
