// A goal kept for later: the last few seconds of the floor, who did what, and how it gets cut together as a clip.
import type { Rule } from '../party';
import { leapU } from '../sim/air';
import { BM, Cfg, GOAL_X, PS, TeamDef } from '../sim/types';
import type { Arena } from './arenas';
import { Cam, bestCam } from './cine';
import { type Flight, PARKED } from './maskoff';
import type { RB, RP } from './render';

/** Everybody and the ball, thirty times a second. */
export interface Frame {
  P: RP[];
  ball: RB;
}

export interface Clip {
  /** What the place, the crews and the gear were. */
  set: { cfg: Cfg; teams: [TeamDef, TeamDef]; arena: Arena; party?: Rule[]; celly?: string; trail?: string; head?: string; ball?: string; blast?: string; theirs?: { head?: string; trail?: string; blast?: string } };
  f: Frame[];
  /** The frame it goes in on, and the one it left his stick on. */
  at: number;
  rel: number;
  /** Who scored and who fed him (-1 nobody). */
  p: number;
  a: number;
  num: number;
  name: string;
  /** What the banner said, and how it went in. */
  head: string;
  tags: string[];
  /** The score once it counted, and when. */
  score: [number, number];
  pts: number;
  when: string;
  /** How good it was, to pick the best of the night. */
  sc: number;
  /** He left his feet for it. */
  air: boolean;
  grit: boolean;
  gold: boolean;
  /** Their goalie's mask: what'd been done to it, and how it left if it had (MASK OFF). `off`: this was the one that did it. */
  mask?: { hurt: [number, number]; f?: Flight; off?: boolean };
  /** A still for the results. */
  pic?: HTMLCanvasElement;
}

/** Everything between two frames, at `pos`. */
export function tween(f: Frame[], pos: number): Frame {
  const i = Math.max(0, Math.min(f.length - 1, Math.floor(pos)));
  const k = Math.max(0, Math.min(1, pos - i));
  const a = f[i];
  const c = f[Math.min(f.length - 1, i + 1)];
  const P = a.P.map((p, j) => {
    const q = c.P[j];
    // a man put somewhere else (the box, a face-off) goes there; he doesn't slide
    if (Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 7) return p;
    const m: RP = { ...p, x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, run: p.run + (q.run - p.run) * k };
    let df = q.face - p.face;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    m.face = p.face + df * k;
    if (q.st === p.st) m.stT = p.stT + (q.stT - p.stT) * k;
    for (const w of ['sh', 'pa', 'cg', 'sp', 'fk'] as const) {
      const a0 = p[w];
      const b0 = q[w];
      if (a0 && b0 !== undefined && b0 < a0) m[w] = a0 + (b0 - a0) * k;
    }
    if (p.mk !== undefined && q.mk !== undefined && q.mk < PARKED) m.mk = p.mk + (q.mk - p.mk) * k;
    if (p.fl && q.fl) m.fl = [p.fl[0] + (q.fl[0] - p.fl[0]) * k, p.fl[1] + (q.fl[1] - p.fl[1]) * k, p.fl[2], p.fl[3], (p.fl[4] ?? 0) + ((q.fl[4] ?? 0) - (p.fl[4] ?? 0)) * (q.fl[0] < p.fl[0] ? 0 : k)];
    if (p.rm && q.rm && q.rm[0] >= p.rm[0]) m.rm = [p.rm[0] + (q.rm[0] - p.rm[0]) * k, p.rm[1], p.rm[2]];
    return m;
  });
  const jump = Math.hypot(c.ball.x - a.ball.x, c.ball.y - a.ball.y) > 8;
  const ball = jump ? a.ball : { ...a.ball, x: a.ball.x + (c.ball.x - a.ball.x) * k, y: a.ball.y + (c.ball.y - a.ball.y) * k, z: a.ball.z + (c.ball.z - a.ball.z) * k };
  return { P, ball };
}

/** The ball's last few places, for its tail. */
export function tailOf(f: Frame[], pos: number) {
  const k = Math.min(f.length - 1, Math.floor(pos));
  const m = f[k]?.ball.mode;
  if (m !== BM.SHOT && m !== BM.PASS && !f[k]?.ball.hot) return undefined;
  let a = k;
  while (a > 0 && k - a < 5 && f[a - 1].ball.mode === m) a--;
  return f.slice(a, k + 1).map((q) => ({ x: q.ball.x, y: q.ball.y, z: q.ball.z, hot: q.ball.hot }));
}

/** Down on the floor after a dive, or nearly. */
export const landing = (p: { st: number; stT: number }) => p.st === PS.DOWN || (p.st === PS.LEAP && leapU(p) > 0.7);

/** The frame the shot that went in at `at` left the stick. */
export function release(f: Frame[], at: number): number {
  let i = Math.min(at, f.length - 1);
  while (i > 0 && f[i].ball.mode !== BM.SHOT && at - i < 5) i--;
  if (f[i].ball.mode !== BM.SHOT) return Math.max(0, at - 9);
  while (i > 0 && f[i - 1].ball.mode === BM.SHOT) i--;
  return i;
}

/** Everything up to where somebody's picked up and put down again (the next face-off), if that's in here. */
export function untilReset(f: Frame[], from: number): number {
  for (let i = from + 1; i < f.length; i++) {
    let n = 0;
    for (let j = 0; j < f[i].P.length; j++) if (Math.abs(f[i].P[j].x - f[i - 1].P[j].x) + Math.abs(f[i].P[j].y - f[i - 1].P[j].y) > 7) n++;
    if (n > 2) return i;
  }
  return f.length;
}

// ------------------------------------------------------------ the edit

export type CutId = 'director' | 'take' | 'net' | 'fence';
export const CUTS: { id: CutId; name: string; d: string }[] = [
  { id: 'director', name: 'DIRECTOR', d: 'Live, then again, then him' },
  { id: 'take', name: 'ONE TAKE', d: 'Ride the ball in, no cuts' },
  { id: 'net', name: 'NET CAM', d: 'From behind the cage' },
  { id: 'fence', name: 'FENCE', d: 'A friend at the glass' },
];

/** One camera set-up: the frames it covers, how fast they run, and how long it stays on the last one. */
interface Beat {
  cam: Cam | 'hero';
  a: number;
  b: number;
  /** Speed on the run-up, while the ball's in the air, and after. */
  v: [number, number, number];
  hold?: number;
  /** Which side of the floor it's shot from, when that isn't left to the side he let it go from; and from which seat. */
  sd?: number;
  st?: number;
  /** Flows on from the last one rather than cutting. */
  on?: boolean;
}

/** Sixty of these a second: which beat we're in, where in the frames, and how fast they're going by. */
export interface Step {
  b: number;
  pos: number;
  k: number;
}
export interface Plan {
  beats: Beat[];
  steps: Step[];
  len: number;
  /** When each hard cut lands, when the ball leaves the stick and when it goes in (the first is the real thing), and
   *  when his name goes up. */
  cuts: number[];
  shots: { t: number; k: number }[];
  goals: { t: number; k: number }[];
  plate: number;
}

function beats(c: Clip, cut: CutId, tall: boolean): Beat[] {
  const { rel, at } = c;
  const end = c.f.length - 1;
  const d = c.f[at].ball.x < 0 ? -1 : 1;
  const best = (cams: [Cam, number][]) => bestCam(cams, c.f, rel, at, c.p, d, tall);
  const party: Beat = { cam: 'hero', a: Math.min(end - 2, at + 20), b: end, v: [1, 1, 1], hold: 0 };
  const again = best(c.air ? [['lens', 0], ['line', 1.8]] : [['net', 0]]);
  const live = best(tall ? [['chase', 0], ['fence', 0.7], ['wing', 1.2]] : [['fence', 0], ['chase', 0.6], ['wing', 0.8]]);
  // from in close there's no flight to ride: he'd fill the picture
  const b0 = c.f[rel].ball;
  const ride: Cam = GOAL_X - Math.abs(b0.x) + Math.abs(b0.y) * 0.4 > 24 ? 'ball' : 'chase';
  const pop: Beat[] = c.mask?.off ? [{ cam: 'mask', sd: c.mask.f!.sd, a: at, b: Math.min(end, at + 52), v: [0.4, 0.34, 0.62] }] : [];
  if (cut === 'take')
    return [
      { cam: 'chase', sd: best([['chase', 0]]).sd, a: Math.max(0, rel - 58), b: rel, v: [1, 0.5, 1] },
      { cam: ride, sd: best([['chase', 0]]).sd, a: rel, b: Math.min(end, at + 12), v: [0.5, 0.36, 0.55], on: true },
      { ...party, a: Math.min(end - 2, at + 12), on: true },
    ];
  if (cut === 'net') return [{ ...again, a: Math.max(0, rel - 50), b: Math.min(end, at + 17), v: [1, 0.26, 0.6] }, ...pop, party];
  if (cut === 'fence') return [{ cam: 'fence', a: Math.max(0, rel - 62), b: end, v: [1, 0.55, 1], hold: 0 }];
  return [
    { ...live, a: Math.max(0, rel - 52), b: Math.min(end, at + 9), v: [1, 0.55, 0.8] },
    { ...again, a: Math.max(0, rel - 13), b: Math.min(end, at + 16), v: [0.55, 0.24, 0.42] },
    ...pop,
    party,
  ];
}

const RATE = 60;

export function plan(c: Clip, cut: CutId, tall = true): Plan {
  const B = beats(c, cut, tall);
  // his moment lasts about three seconds however much of it was caught
  const last = B[B.length - 1];
  const want = last.cam === 'hero' ? 3.3 : 4;
  const left = (last.b - (last.cam === 'hero' ? last.a : c.at)) / 30;
  last.hold = Math.max(0.9, want - left);
  const steps: Step[] = [];
  const cuts: number[] = [];
  const shots: Plan['shots'] = [];
  const goals: Plan['goals'] = [];
  let plate = 0;
  B.forEach((q, b) => {
    if (b && !q.on) cuts.push(steps.length / RATE);
    if (q.cam === 'hero') plate = steps.length / RATE;
    let pos = q.a;
    let k = q.v[0];
    for (;;) {
      const goal = pos < c.rel - 5 ? q.v[0] : pos <= c.at + 1 ? q.v[1] : q.v[2];
      // the clock slows like a record under a thumb, not like a switch
      k += (goal - k) * 0.2;
      steps.push({ b, pos, k });
      const was = pos;
      pos += (30 / RATE) * k;
      if (was < c.rel && pos >= c.rel) shots.push({ t: steps.length / RATE, k });
      if (was < c.at && pos >= c.at) goals.push({ t: steps.length / RATE, k });
      if (pos >= q.b) break;
    }
    for (let i = 0; i < (q.hold || 0) * RATE; i++) steps.push({ b, pos: q.b, k: 1 });
  });
  if (!plate) plate = (goals[0]?.t ?? 0) + 0.75;
  return { beats: B, steps, len: steps.length / RATE, cuts, shots, goals, plate };
}

/** Where the plan is `t` seconds in. */
export function stepAt(p: Plan, t: number): Step {
  const i = Math.max(0, Math.min(p.steps.length - 1, t * RATE));
  const a = p.steps[Math.floor(i)];
  const b = p.steps[Math.min(p.steps.length - 1, Math.floor(i) + 1)];
  if (a.b !== b.b) return a;
  const k = i - Math.floor(i);
  return { b: a.b, pos: a.pos + (b.pos - a.pos) * k, k: a.k + (b.k - a.k) * k };
}

/** How fast a replay in the game runs: straight through the run-up, slow for the shot, easy after. */
export function replaySpeed(pos: number, rel: number, at: number): number {
  return pos < rel - 9 ? 1 : pos < rel ? 0.62 : pos < at + 3 ? 0.32 : 0.75;
}
