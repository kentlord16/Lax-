// The dive, and the big chance. With a head of steam at the edge of the crease a man can leave his feet, hang over
// it and finish past the goalie before he lands. And whenever somebody is in on a goalie alone, the goalie gets one
// read: which side is it going? Pure helpers; the moves themselves live in sim.ts.
import { lift } from './heart';
import { AIM_REACH, CREASE_R, GOAL_HALF, GOAL_X, P, PS, S, dirOf } from './types';
import { clutchOn } from './traits';
import { clamp, goalieOf, nearestOpp } from './util';

/** Seconds in the air, and how high it carries his hips. */
export const LEAP_T = 0.74;
export const LEAP_H = 2.8;
/** The ball can't leave before this much of the flight, and he has to let it go by the second. */
export const LEAP_MIN = 0.2;
export const LEAP_MAX = 0.88;
/** How far out from the goal line he comes down: across the front of the goalie (who's four feet out), not through his legs. */
export const LEAP_LAND = 7.2;

/** How far through the dive he is: 0 at take-off, 1 on the floor. */
export const leapU = (p: { stT: number; air?: number }) => clamp(1 - p.stT / (LEAP_T * (p.air || 1)), 0, 1);
/** How high he is, in feet. */
export const leapZ = (p: { st: number; stT: number; air?: number }) => {
  if (p.st !== PS.LEAP) return 0;
  const u = leapU(p);
  return 4 * LEAP_H * (p.air || 1) ** 2 * u * (1 - u);
};
/** How far out a dive can start, and how long it hangs, on tonight's floor. */
export const leapReach = (s: S) => (CREASE_R + 8.5) * (s.cfg.house?.moon ?? 1);
export const leapAir = (s: S) => Math.sqrt(s.cfg.house?.moon ?? 1) * (s.cfg.house?.moon ? 1.12 : 1);

/** He's close enough, square enough to the net and moving at it fast enough to leave his feet. */
export function leapOk(s: S, p: P, minV = 15): boolean {
  if (p.gk || p.st !== PS.FREE || (s.cfg.drill && !s.cfg.drill.air) || p.stam < 0.06) return false;
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X - p.x;
  const gy = -p.y;
  const d = Math.hypot(gx, gy);
  if (dir * gx < 3.5 || d > leapReach(s)) return false;
  const sp = Math.hypot(p.vx, p.vy);
  return sp >= minV && (p.vx * gx + p.vy * gy) / (sp * d) > 0.5;
}

/** SHOOT held down since just before he got there, and here he is: up he goes, the same as pressing it on the dot. (In a lesson about
 *  it, however long he's had it down and however slowly he's come.) */
export const LEAP_EARLY = 0.3;
export function leapLate(s: S, p: P): boolean {
  if (p.charge <= 0) return false;
  if (s.cfg.drill?.air) return leapOk(s, p, 5);
  return p.charge < LEAP_EARLY && leapOk(s, p, 12) && Math.hypot(GOAL_X - dirOf(p.team) * p.x, p.y) > leapReach(s) - 1.2;
}

/**
 * Chance a finish from the air goes in, letting it go at `u` of the flight and aiming at `ty` across the mouth. It's
 * all about where the goalie has gone: put it behind him and it's better than a coin flip, throw it at him and it isn't.
 */
export function leapProb(s: S, p: P, ty: number, u: number): number {
  const g = goalieOf(s, 1 - p.team);
  let q = 0.44;
  q += (p.a.sht - 70) * 0.005 + (p.a.spd - 70) * 0.002 - (g.a.gk - 70) * 0.006;
  q += clamp((Math.abs(ty - g.y) - 2.9) * 0.15, -0.3, 0.27);
  // hanging makes him commit; hang too long and the floor's coming up
  q += u < 0.4 ? (u - 0.4) * 0.3 : u > 0.8 ? -0.1 : 0;
  // somebody on his hip when he went up
  const no = nearestOpp(s, p, p.team);
  if (no.p && !no.p.gk) q -= no.d < 3.6 ? 0.17 : no.d < 6.5 ? 0.08 : 0;
  if (g.st === PS.DOWN) q += 0.3;
  if (g.tr === 'wall') q -= 0.05;
  if (p.tr === 'clutch' && clutchOn(s)) q += 0.06;
  if (p.hot) q += 0.05;
  if (s.gritT[p.team] > 0) q += 0.16;
  if (s.gritT[1 - p.team] > 0) q -= 0.04;
  q += s.cfg.shotBias[p.team] + 0.05 * lift(s, p.team);
  // a goalie who has seen it a few times tonight stops falling for it
  q -= Math.min(0.12, (s.lp?.[p.team] ?? 0) * 0.03);
  const M = s.cfg.mods;
  if (M) q += M[p.team].acc - M[1 - p.team].gk;
  return clamp(q, 0.09, 0.88);
}

/** Aim that puts it on the side the goalie isn't. */
export const awayFrom = (s: S, p: P) => (goalieOf(s, 1 - p.team).y > 0 ? -1 : 1) * (GOAL_HALF * AIM_REACH * 0.94);
