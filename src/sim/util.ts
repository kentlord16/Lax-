import { lift } from './heart';
import { clutchOn, isPerfect } from './traits';
import { BM, CORNER, CREASE_R, GOAL_DEPTH, GOAL_HALF, GOAL_X, HL, HW, LIFT, LIFT_REACH, P, PH, PR, PS, S, SNAP, dirOf } from './types';

export function rnd(s: S): number {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const hyp = Math.hypot;
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export function angDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Keep a circle inside the boards. Returns the wall normal if it touched. */
export function clampRink(o: { x: number; y: number }, r: number): [number, number] | null {
  const ix = HL - CORNER;
  const iy = HW - CORNER;
  const ax = Math.abs(o.x);
  const ay = Math.abs(o.y);
  if (ax > ix && ay > iy) {
    const cx = Math.sign(o.x) * ix;
    const cy = Math.sign(o.y) * iy;
    const dx = o.x - cx;
    const dy = o.y - cy;
    const d = Math.hypot(dx, dy);
    const lim = CORNER - r;
    if (d > lim) {
      const nx = dx / d;
      const ny = dy / d;
      o.x = cx + nx * lim;
      o.y = cy + ny * lim;
      return [-nx, -ny];
    }
    return null;
  }
  let hit: [number, number] | null = null;
  if (ax > HL - r) {
    o.x = Math.sign(o.x) * (HL - r);
    hit = [-Math.sign(o.x), 0];
  }
  if (ay > HW - r) {
    o.y = Math.sign(o.y) * (HW - r);
    hit = [0, -Math.sign(o.y)];
  }
  return hit;
}

/** Distance from a point to the nearest board. */
export function boardDist(o: { x: number; y: number }): number {
  const ix = HL - CORNER;
  const iy = HW - CORNER;
  const ax = Math.abs(o.x);
  const ay = Math.abs(o.y);
  if (ax > ix && ay > iy) return CORNER - Math.hypot(ax - ix, ay - iy);
  return Math.min(HL - ax, HW - ay);
}

/** Unit normal pointing off the nearest board, into the floor. */
export function boardNormal(o: { x: number; y: number }): [number, number] {
  const ix = HL - CORNER;
  const iy = HW - CORNER;
  const ax = Math.abs(o.x);
  const ay = Math.abs(o.y);
  const sx = Math.sign(o.x) || 1;
  const sy = Math.sign(o.y) || 1;
  if (ax > ix && ay > iy) {
    const dx = ax - ix;
    const dy = ay - iy;
    const m = Math.hypot(dx, dy) || 1;
    return [(-dx / m) * sx, (-dy / m) * sy];
  }
  return HL - ax < HW - ay ? [-sx, 0] : [0, -sy];
}

/** Push a circle out of both goal frames. Returns true if it touched. */
export function pushFromGoals(o: { x: number; y: number }, r: number): [number, number] | null {
  for (let side = -1; side <= 1; side += 2) {
    const x0 = side * GOAL_X;
    const x1 = side * (GOAL_X + GOAL_DEPTH);
    const lo = Math.min(x0, x1) - r;
    const hi = Math.max(x0, x1) + r;
    const yl = -GOAL_HALF - r;
    const yh = GOAL_HALF + r;
    if (o.x > lo && o.x < hi && o.y > yl && o.y < yh) {
      const dl = o.x - lo;
      const dh = hi - o.x;
      const dyl = o.y - yl;
      const dyh = yh - o.y;
      const m = Math.min(dl, dh, dyl, dyh);
      if (m === dl) {
        o.x = lo;
        return [-1, 0];
      } else if (m === dh) {
        o.x = hi;
        return [1, 0];
      } else if (m === dyl) {
        o.y = yl;
        return [0, -1];
      }
      o.y = yh;
      return [0, 1];
    }
  }
  return null;
}

/** Where a goal gets celebrated: right where he is, or out in front if he finished up in the crease. */
export function partySpot(f: { x: number; y: number; team: number }) {
  const dir = f.team === 0 ? 1 : -1;
  return { x: dir * Math.min(dir * f.x, GOAL_X - 17), y: f.y };
}

/** Where the i'th of his n mates ends up round the man who scored it (`f` is his partySpot, `dir` the way they're shooting):
 *  on the net side of him, so a camera out in the rink sees all of them. */
export function mobSpot(f: { x: number; y: number }, i: number, n: number, dir: number): [number, number] {
  const a = n > 1 ? ((i / (n - 1)) * 2 - 1) * 1.35 : 0.8;
  const gx = GOAL_X * dir;
  const x = Math.max(-HL + 5, Math.min(HL - 5, f.x + Math.cos(a) * 6 * dir));
  const y = Math.max(-HW + 4, Math.min(HW - 4, f.y + Math.sin(a) * 6));
  // not through the back of the net
  return Math.abs(x - gx) < 6 && Math.abs(y) < 5.5 ? [gx - 6.5 * dir, f.y + Math.sin(a) * 6.5] : [x, y];
}

/** Which way a camera should be looking across the floor to see the winners' pile round (x, y) from its open side: they leave it
 *  open towards the middle of the floor, where there's room for one. */
export const pileBack = (x: number, y: number, w: number) => (Math.hypot(x, y) > 14 ? Math.atan2(y, x) : w === 0 ? 0 : Math.PI);

/** Runners may not stand in either crease (the half-disc in front of each goal line). */
export function pushFromCrease(o: { x: number; y: number }, r: number): boolean {
  for (let side = -1; side <= 1; side += 2) {
    const gx = side * GOAL_X;
    const front = side * (gx - o.x);
    if (front < 0) continue;
    const d = Math.hypot(o.x - gx, o.y);
    const lim = CREASE_R + r * 0.4;
    if (d < lim) {
      // in there off a dive: he's let up, then has to get himself out
      if (d < lim - 0.95 && d > 0.01) {
        const k = (0.27 * (0.5 + d / lim)) / d;
        o.x += (o.x - gx) * k;
        o.y += o.y * k;
        return true;
      }
      if (d < 0.01) {
        o.x = gx - side * lim;
        return true;
      }
      // Near the goal line the radial push would shove them through the line; slide along it instead.
      o.x = gx + ((o.x - gx) / d) * lim;
      o.y = (o.y / d) * lim;
      return true;
    }
  }
  return false;
}

export function inCrease(o: { x: number; y: number }, side: number): boolean {
  const gx = side * GOAL_X;
  return side * (gx - o.x) >= -0.5 && Math.hypot(o.x - gx, o.y) < CREASE_R;
}

/** JUST YOU: the one man the person on this side ever runs. -1 if they run whoever's nearest the ball, and for as long as he's in
 *  the box or it's penalty shots. */
export function lone(s: S, t: number): number {
  const i = s.cfg.one;
  return i === undefined || t || s.so || s.ps || s.P[i].st === PS.BOX ? -1 : i;
}

/** A pass to him would be over and back: they've had it well over halfway, and he's stood the wrong side of it. */
export const tooFarBack = (s: S, p: { x: number; team: number }) => s.crossed && !s.cfg.street && !s.so && s.poss === p.team && dirOf(p.team) * p.x < -1.5;

/** Is it somebody's own thumb on this man right now? */
export const thumbed = (s: S, p: { id: number; team: number }) => s.cfg.human[p.team] && s.ctrl[p.team] === p.id;

/** How late a press has to be to hit this pass dead on (a short one's there before you know it, so there's less to it). */
export const snapWin = (eta: number) => Math.min(SNAP, eta * 0.6);

/** Wring the luck out of a chance: a poor look all but never goes in, a good one all but always does. */
export const sharp = (q: number) => {
  const k = clamp((q - 0.13) / 0.27, 0, 1);
  return 0.04 + 0.94 * k * k * (3 - 2 * k);
};

/**
 * What a shot's worth as it leaves the stick. `look` is `shotProb` and whatever else he's got going for him; on top of that
 * goes how it was let go: dead on from in close and it ought to go in, that's what the green's for. When it's a person's
 * thumb behind it most of the luck comes out too, so it's the look, the spot and the release that settle it, not the dice.
 */
export function shotWorth(s: S, p: { id: number; team: number; tr?: P['tr']; gw?: number }, look: number, charge: number, d: number, held: boolean): number {
  let q = look;
  if (isPerfect(p, charge) && !held) q += 0.14 * clamp((27 - d) / 11, 0, 1);
  // (one man's got fewer looks coming to him than five have, so they count for more)
  if (s.cfg.one === p.id) q += 0.06;
  if (!thumbed(s, p)) return q;
  return q + (sharp(q) - q) * 0.6;
}

/** How often it misses the cage altogether, with his feet on the floor. A clean release from your own thumb hardly ever does. */
export function shotWide(s: S, p: P, charge: number, d: number): number {
  let w = 0.1 + (d - 15) * 0.006 + (charge > 1 ? (charge - 1) * 1.3 : 0) - (p.a.sht - 70) * 0.003 + (nearestOpp(s, p, p.team).d < 3.5 ? 0.06 : 0);
  if (isPerfect(p, charge)) w = thumbed(s, p) ? w * 0.3 : w - 0.05;
  if (s.gritT[p.team] > 0) w -= s.rage[p.team] > 0 ? 0.1 : 0.06;
  return w;
}

/** Whoever's got a stick up under this man's just as he catches it or lets it go, if anybody has: a CHECK from a person's own
 *  thumb, thrown at the last moment and from near enough. */
export function lifter(s: S, p: P): P | null {
  const t = 1 - p.team;
  if (!s.cfg.human[t] || s.ps || s.so) return null;
  const q = s.P[s.ctrl[t]];
  if (!q || q.gk || q.st !== PS.CHECK || 0.3 - q.stT > LIFT + 0.02 || dist(p, q) > LIFT_REACH + (s.cfg.mods?.[t].reach ?? 0)) return null;
  // off his feet, gone by him, or on a RAMPAGE: nobody's lifting that
  if (p.gk || p.st === PS.LEAP || p.st === PS.DODGE || p.gho > 0 || (s.rage[p.team] > 0 && s.gritT[p.team] > 0)) return null;
  return q;
}

/** The one thing most wrong with a look right now, so it can be put right: too far out, no angle, a man on him, bodies in the
 *  way, or a goalie who's already stood there. */
export function lookWhy(s: S, p: { x: number; y: number; team: number }, ty: number): 'far' | 'angle' | 'man' | 'lane' | 'goalie' | '' {
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const front = Math.max(0.1, dir * (gx - p.x));
  const d = Math.hypot(front, p.y);
  const g = goalieOf(s, 1 - p.team);
  const den = gx - p.x;
  const err = Math.abs(p.y + (ty - p.y) * clamp(Math.abs(den) > 0.01 ? (g.x - p.x) / den : 1, 0, 1) - g.y);
  const no = nearestOpp(s, p, p.team).d;
  // roughly what each takes off it, going by `shotProb` (a man on him and bodies in the way also get sticks on it, so a bit more)
  const range = 1 - clamp(1.3 - d / 36, 0.04, 1);
  const side = 0.78 * (1 - Math.pow(front / d, 1.2));
  const left = (1 - range) * (1 - side);
  const cost: ['far' | 'angle' | 'man' | 'lane' | 'goalie', number][] = [
    ['far', 0.5 * range + 0.12 * clamp((d - 12) / 30, 0, 1) + 0.14 * (1 - clamp((27 - d) / 11, 0, 1)) - 0.11],
    ['angle', 0.5 * side],
    ['man', (no < 3.5 ? 0.18 : no < 6 ? 0.11 : 0) * left],
    ['lane', laneOpen(s, p.x, p.y, gx - dir * 3, 0, p.team) < 2.2 ? 0.13 * left : 0],
    ['goalie', g.st === PS.DOWN || g.st === PS.BOX ? 0 : clamp(2.3 - err, 0, 2.3) * 0.11 * clamp(1.5 - d / 26, 0.1, 1) * left],
  ];
  cost.sort((a, b) => b[1] - a[1]);
  return cost[0][1] > 0.05 ? cost[0][0] : '';
}

/** Somebody's steering this side's goalie when it's him against a shooter. */
export const steered = (s: S, t: number) => s.cfg.human[t] && (s.cfg.one === undefined || !!s.ps || !!s.so);

/** A mate's got it with a man on him, near enough to go and get in that man's way. Who, and where to stand: his shoulder, on
 *  the side that opens up the middle. */
export function pickAt(s: S, p: P, on = -1): { d: P; x: number; y: number } | null {
  const b = s.ball;
  if (b.mode !== BM.HELD || b.owner < 0 || b.owner === p.id) return null;
  const c = s.P[b.owner];
  if (c.team !== p.team || c.gk) return null;
  let d: P | null = on >= 0 ? s.P[on] : null;
  if (!d) {
    const n = nearestOpp(s, c, p.team);
    if (n.d > 9) return null;
    d = n.p;
  }
  if (!d) return null;
  const gx = dirOf(p.team) * GOAL_X;
  const gd = Math.hypot(gx - c.x, c.y) || 1;
  const ux = (gx - c.x) / gd;
  const uy = -c.y / gd;
  const mid = Math.abs(c.y) < 7 ? Math.sign(p.y - c.y) || 1 : -Math.sign(c.y);
  const k = mid * (Math.sign(ux) || 1) * 3;
  return { d, x: d.x - uy * k + ux * 0.6, y: d.y + ux * k + uy * 0.6 };
}

export const able = (p: P) => p.st !== PS.BOX && p.st !== PS.DOWN;

export function goalieOf(s: S, team: number): P {
  return s.P[team * 6 + 5];
}

/** Team that currently has the ball in a stick or in the air; -1 if it's loose. */
/** It's loose in front of the net this side shoots at. */
export function looseInFront(s: S, t: number): boolean {
  const b = s.ball;
  const front = GOAL_X - dirOf(t) * b.x;
  return b.mode === BM.LOOSE && front > 1 && Math.hypot(front, b.y) < 30;
}

export function ballTeam(s: S): number {
  const b = s.ball;
  if (b.owner >= 0) return s.P[b.owner].team;
  if (b.mode === BM.PASS || b.mode === BM.SHOT) return b.fromTeam;
  return -1;
}

export function nearestOpp(s: S, p: { x: number; y: number }, team: number, runnersOnly = true): { p: P | null; d: number } {
  let best: P | null = null;
  let bd = 1e9;
  for (const o of s.P) {
    if (o.team === team || !able(o)) continue;
    if (runnersOnly && o.gk) continue;
    const d = dist(o, p);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return { p: best, d: bd };
}

export function nearestMate(s: S, team: number, x: number, y: number, exclude = -1, allowDown = false): P | null {
  let best: P | null = null;
  let bd = 1e9;
  for (const o of s.P) {
    if (o.team !== team || o.gk || o.id === exclude || o.st === PS.BOX) continue;
    if (!allowDown && o.st === PS.DOWN) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** Closest distance from any opposing runner to the segment a->b. */
export function laneOpen(s: S, ax: number, ay: number, bx: number, by: number, team: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  let m = 1e9;
  for (const o of s.P) {
    if (o.team === team || !able(o) || o.gk) continue;
    let t = ((o.x - ax) * dx + (o.y - ay) * dy) / l2;
    t = clamp(t, 0.08, 1);
    const d = Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y);
    if (d < m) m = d;
  }
  return m;
}

/**
 * Chance a shot released right now goes in, before accuracy (wide) is rolled.
 * Used for the real roll and by the AI to judge looks.
 */
export function shotProb(s: S, p: { x: number; y: number; team: number; a: P['a']; tr?: P['tr']; hot?: boolean; gw?: number }, charge: number, ty: number, qs: boolean): number {
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const front = dir * (gx - p.x);
  if (front < 1) return 0;
  const d = Math.hypot(gx - p.x, p.y);
  const ang = Math.atan2(Math.abs(p.y), front);
  const angF = Math.pow(Math.max(0, Math.cos(ang)), 1.2);
  const g = goalieOf(s, 1 - p.team);
  let q = 0.13;
  q += (p.a.sht - 70) * 0.006;
  q += (p.a.pow - 70) * 0.002;
  q += Math.min(charge, 1) * 0.14 - 0.06;
  if (isPerfect(p, charge)) q += 0.08;
  if (charge > 1.0) q -= (charge - 1) * 0.6;
  q -= clamp((d - 12) / 30, 0, 1) * 0.12;
  if (d < 10) q += 0.04;
  // Goalie out of position relative to the shot line
  const den = gx - p.x;
  const t = Math.abs(den) > 0.01 ? (g.x - p.x) / den : 1;
  const yAtG = p.y + (ty - p.y) * clamp(t, 0, 1);
  const err = Math.abs(yAtG - g.y);
  // a goalie caught off his angle matters up close; from range he has time to get across
  q += clamp(err - 1.2, -0.9, 3.6) * 0.11 * clamp(1.5 - d / 26, 0.1, 1);
  if (g.st === PS.DOWN || g.st === PS.BOX) q += s.cfg.house?.fuse ? 0.65 : 0.3;
  if (qs) q += 0.08;
  const no = nearestOpp(s, p, p.team);
  if (no.d < 3.5) q -= 0.13;
  else if (no.d < 6) q -= 0.06;
  // bodies in the shooting lane
  if (laneOpen(s, p.x, p.y, gx - dir * 3, 0, p.team) < 2.2) q -= 0.08;
  q -= (g.a.gk - 70) * 0.006;
  if (g.tr === 'wall') q -= 0.05;
  // a packed defence clogs the lanes; a pressing one is scrambling when it gets beaten
  const dt = s.tac?.[1 - p.team]?.d ?? 0;
  if (dt < 0) q -= 0.035;
  else if (dt > 0) q += 0.08;
  // out of the fog and on top of him before he's seen it
  if (s.cfg.wx?.haze) q += s.cfg.wx.haze * clamp((d - 24) / 14, 0, 1);
  if (p.tr === 'sniper' && Math.abs(ty) > GOAL_HALF * 0.5) q += 0.03;
  if (p.tr === 'cannon' && d > 20) q += 0.02;
  if (p.tr === 'clutch' && clutchOn(s)) q += 0.07;
  if (p.hot) q += 0.05;
  if (s.gritT[p.team] > 0) q += 0.22;
  if (s.gritT[1 - p.team] > 0) q -= 0.05;
  q += s.cfg.shotBias[p.team] + 0.05 * lift(s, p.team);
  // nobody's legs last for ever: the longer overtime goes on, the more goes in
  if (s.q > 4) q += 0.06 * Math.min(3, s.q - 4);
  const M = s.cfg.mods;
  if (M) q += M[p.team].acc - M[1 - p.team].gk;
  q *= 0.22 + 0.78 * angF;
  // range: box goals are small and goalies are big, outside shots rarely go
  q *= clamp(1.3 - d / (M && M[p.team].deep ? 40 + 10 * M[p.team].deep : s.cfg.rapid ? 50 : 36), 0.04, 1);
  return clamp(q, 0.02, 0.93);
}

/** Best side of the net to aim at: away from where the goalie is standing. */
export function bestAim(s: S, p: { x: number; y: number; team: number }): number {
  const g = goalieOf(s, 1 - p.team);
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const den = gx - p.x;
  const t = Math.abs(den) > 0.01 ? clamp((g.x - p.x) / den, 0, 1) : 1;
  // where is the goalie relative to the line to dead centre
  const yc = p.y + (0 - p.y) * t;
  return g.y > yc ? -0.8 : 0.8;
}

export { PR };

/**
 * Sell out to block: a carrier of theirs is winding up and this defender is between him and the net, close enough
 * to his line to get there. Returns the spot on the lane to slide to, or null.
 */
export function blockLane(s: S, p: P, minT = 3): { x: number; y: number; c: P } | null {
  const b = s.ball;
  if (b.mode !== BM.HELD || b.owner < 0 || p.gk || s.phase !== PH.PLAY || s.ps) return null;
  const c = s.P[b.owner];
  if (c.team === p.team || c.gk || c.charge < 0.1) return null;
  const ux = dirOf(c.team) * GOAL_X - c.x;
  const uy = -c.y;
  const L = Math.hypot(ux, uy) || 1;
  const t = ((p.x - c.x) * ux + (p.y - c.y) * uy) / L;
  if (t < minT || t > Math.min(24, L - 7)) return null;
  // the ball needs a few feet to get to him: right on top of the shooter, slide out to where the lane is
  const tt = Math.max(t, 6.5);
  const x = c.x + (ux / L) * tt;
  const y = c.y + (uy / L) * tt;
  if (Math.hypot(p.x - x, p.y - y) > 8) return null;
  return { x, y, c };
}

/** A number that depends on how good the computer is: one for each level, and anything in between for in between. */
export function rung(l: number[], lvl: number): number {
  const i = Math.floor(lvl);
  return i >= l.length - 1 ? l[l.length - 1] : l[i] + (l[i + 1] - l[i]) * (lvl - i);
}
