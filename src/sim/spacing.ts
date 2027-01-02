// The side with the ball, as five men who know where the other four are. Who fills which spot, who cuts and when, who
// comes up to set a pick: worked out for the whole side here (offThink, about eight times a second) and walked by each
// man on his own (offBall, every tick).
import { BM, DT, GOAL_X, HW, Intent, Off, P, S, dirOf } from './types';
import { able, clamp, dist, laneOpen, lone, nearestOpp, pickAt, rnd } from './util';

/** How often offThink runs: every eighth tick. */
const H = 8 * DT;

/** The spots: feet out from the goal line, feet across, and what a man standing there is worth. Nobody parks in the slot. */
const SPOTS: [number, number, number][] = [
  [42, 0, 0.55],
  [37, -19, 0.6],
  [37, 19, 0.6],
  [25, -28, 0.9],
  [25, 28, 0.9],
  [9, -20, 1],
  [9, 20, 1],
  [-6, -13, 0.25],
  [-6, 13, 0.25],
];

/**
 * On the way up the floor: feet ahead of the ball, no nearer the net than this, and across (× away from the side it's on).
 * Two go long and take their men with them, one goes wide with them, one hangs back for a pass; the last comes to the
 * goalie when he has it.
 */
const LANES: [number, number, number][] = [
  [44, 27, -27],
  [150, 10, 17],
  [90, 26, 28],
  [150, 11, -17],
  [18, 40, 10],
];

export const newOff = (): Off => ({ own: -1, x: 0, y: 0, t: 0, up: false, at: [-1, -1, -1, -1, -1], ct: 1.5, pick: -1, on: -1, pt: 2, held: 0 });

const sq = (v: number) => v * v;

/** Fresh legs after a draw, a goal or a turnover: nobody's cutting, nobody's got a spot. */
export function clearOff(o: Off) {
  o.own = -1;
  o.t = 0;
  o.pick = o.on = -1;
  o.ct = 0.8;
  o.pt = 0.7;
  o.held = 0;
  o.at.fill(-1);
}

/** Every way of taking n of the spots, worked out once. */
const TAKE: number[][][] = [[[]]];
for (let n = 1; n <= 5; n++) {
  const l: number[][] = [];
  for (const c of TAKE[n - 1]) for (let i = (c[c.length - 1] ?? -1) + 1; i < SPOTS.length; i++) l.push([...c, i]);
  TAKE.push(l);
}
const ORDER: number[][][] = [[[]]];
for (let n = 1; n <= 5; n++) {
  const l: number[][] = [];
  for (const c of ORDER[n - 1]) for (let i = 0; i <= c.length; i++) l.push([...c.slice(0, i), n - 1, ...c.slice(i)]);
  ORDER.push(l);
}

/** The best n spots to fill round a man with the ball at (f out, y across): spread from him and from each other, one of them back. */
export function bestSpots(n: number, f: number, y: number, has: number[] = [], safe = 0.45): number[] {
  let best = TAKE[n][0];
  let bs = -1e9;
  for (const c of TAKE[n]) {
    let sc = 0;
    let back = f > 32;
    for (let i = 0; i < n; i++) {
      const a = SPOTS[c[i]];
      sc += a[2];
      if (has.includes(c[i])) sc += 0.16;
      if (a[0] > 32) back = true;
      const d = Math.hypot(a[0] - f, a[1] - y);
      if (d < 23) sc -= sq((23 - d) / 23) * 4.2;
      for (let j = i + 1; j < n; j++) {
        const e = Math.hypot(a[0] - SPOTS[c[j]][0], a[1] - SPOTS[c[j]][1]);
        if (e < 21) sc -= sq((21 - e) / 21) * 2.2;
      }
    }
    if (!back) sc -= safe;
    if (sc > bs) {
      bs = sc;
      best = c;
    }
  }
  return best;
}

/** What it costs this man to take that spot: the run, less a pull to stay where he is, and his own job counts a bit. */
function price(p: P, x: number, y: number, f: number, keep: boolean) {
  let c = Math.hypot(p.x - x, p.y - y) - (keep ? 7 : 0);
  if (p.slot === 0 && f < 20) c += 7;
  if (p.slot > 2 && f > 30) c += 5;
  if (p.slot > 0 && p.slot < 3 && f < 0) c += 4;
  // off hand to the middle: lefties like the right side, righties the left
  if (Math.abs(y) > 12 && Math.sign(y) * p.hand * dirOf(p.team) > 0) c += 1.5;
  return c;
}

/** Give everybody a spot: each to the one that has the whole side running least. */
function hand(s: S, o: Off, men: P[], xs: number[], ys: number[], fs: number[], ids: number[]) {
  let best = ORDER[men.length][0];
  let bc = 1e9;
  for (const q of ORDER[men.length]) {
    let c = 0;
    for (let i = 0; i < men.length && c < bc; i++) c += price(men[i], xs[q[i]], ys[q[i]], fs[q[i]], o.at[men[i].slot] === ids[q[i]]);
    if (c < bc) {
      bc = c;
      best = q;
    }
  }
  for (let i = 0; i < men.length; i++) {
    const k = best[i];
    const p = men[i];
    if (o.at[p.slot] !== ids[k]) {
      p.tx = xs[k] + (rnd(s) - 0.5) * 4;
      p.ty = ys[k] + (rnd(s) - 0.5) * 4;
    } else {
      p.tx = xs[k];
      p.ty = ys[k];
    }
    o.at[p.slot] = ids[k];
  }
}

/** What the side with the ball is doing: called for whoever has it. */
export function offThink(s: S, t: number) {
  const o = s.off[t];
  const b = s.ball;
  const dir = dirOf(t);
  const gx = dir * GOAL_X;
  if (b.mode === BM.SHOT) {
    // it's gone: whoever's nearest goes to the net for the crumbs
    endCuts(s, t);
    dropPick(s, o);
    o.t = 0;
    return;
  }
  const own = b.owner >= 0 ? b.owner : b.mode === BM.PASS ? b.tgt : -1;
  const c = own >= 0 ? s.P[own] : b;
  // (SPREAD: out of each other's way, so there's room to beat a man)
  const wide = s.tac[t].o < 0;
  const up = dir * c.x < 5;
  const fresh = own !== o.own;
  if (fresh) {
    o.own = own;
    o.held = 0;
    dropPick(s, o);
  } else if (b.owner >= 0) o.held += H;
  o.t -= H;
  const mates: P[] = [];
  for (let i = 0; i < 5; i++) {
    const p = s.P[t * 6 + i];
    if (p.id === own || !able(p) || (s.cfg.human[t] && s.ctrl[t] === p.id)) continue;
    mates.push(p);
  }
  // JUST YOU: he gets told where he's wanted and when to go, same as the rest of them. What he does about it is up to him
  const you = lone(s, t);
  const all = you >= 0 && you !== own && able(s.P[you]) && !mates.includes(s.P[you]) ? [...mates, s.P[you]] : mates;

  // ---- somebody cuts through
  let going = 0;
  for (let i = 0; i < 5; i++) {
    const p = s.P[t * 6 + i];
    if (!p.cutOn) continue;
    p.cutT -= H;
    if (!able(p) || p.id === own || p.cutT <= 0 || up || Math.hypot(p.tx - p.x, p.ty - p.y) < 3) {
      p.cutOn = false;
      o.t = 0;
    } else going++;
  }
  o.ct -= H;
  if (o.ct <= 0 && !up && b.owner >= 0 && dir * c.x > 18 && going < 1 && going < all.length - 1) {
    let best: P | null = null;
    let bs = 4.5;
    let bx = 0;
    let by = 0;
    for (const p of all) {
      if (p.id === o.pick || p.cutOn || p.set) continue;
      const side = Math.sign(p.y) || 1;
      // across the face of the net and out the other side of the slot
      const x = gx - dir * (12 + rnd(s) * 6);
      const y = -side * (1.5 + rnd(s) * 5);
      const open = Math.min(nearestOpp(s, { x, y }, t).d, 9);
      const lane = Math.min(laneOpen(s, c.x, c.y, x, y, t), 6);
      const run = dist(p, { x, y });
      const sc = open + lane * 0.6 + (Math.sign(p.y) !== Math.sign(c.y) ? 1.5 : 0) - Math.abs(run - 15) * 0.2 + rnd(s) * 2 - (dist({ x, y }, c) < 11 ? 9 : 0) - (pathBy(p, x, y, c) < 8 ? 5 : 0) - (all.some((q) => q.cutOn && Math.hypot(q.tx - x, q.ty - y) < 8) ? 6 : 0);
      if (sc > bs) {
        bs = sc;
        best = p;
        bx = x;
        by = y;
      }
    }
    if (best) {
      o.ct = wide ? 1.8 + rnd(s) * 2 : 0.5 + rnd(s) * 1;
      best.cutT = 1.7;
      best.cutOn = true;
      best.tx = bx;
      best.ty = by;
      o.at[best.slot] = -1;
      o.t = 0;
    } else o.ct = 0.35;
  }

  // ---- a pick for the man with it
  o.pt -= H;
  if (o.pick >= 0) {
    const p = s.P[o.pick];
    const d = o.on >= 0 ? s.P[o.on] : null;
    const gone = !d || !able(d) || dist(d, c) > 9.5;
    const by = dir * (c.x - p.x) > 1.5 || dist(c, d ?? c) > 6.5;
    if (!able(p) || own < 0 || o.pt <= 0 || gone || (p.set && by)) {
      const rolled = able(p) && p.set && own >= 0;
      dropPick(s, o);
      o.pt = 3.5 + rnd(s) * 4;
      if (rolled) {
        // and he rolls: turns and goes to the net with his hand up
        p.cutT = 1.6;
        p.cutOn = true;
        p.tx = gx - dir * (11 + rnd(s) * 3);
        p.ty = (Math.sign(p.y - c.y) || 1) * (4 + rnd(s) * 4);
        o.at[p.slot] = -1;
      }
      o.t = 0;
    }
  } else if (o.pt <= 0 && !up && !s.cfg.three && b.owner >= 0 && o.held > 0.7 && mates.length > 2) {
    const f = dir * (gx - c.x);
    const d = nearestOpp(s, c, t);
    const q = s.P[own];
    let best: P | null = null;
    let bd = 27;
    if (d.p && d.d < 8 && f > 17 && f < 56 && Math.hypot(q.vx, q.vy) < 14)
      for (const p of mates) {
        if (p.cutOn) continue;
        const r = dist(p, d.p) + (p.slot > 2 ? 0 : 3);
        if (r < bd) {
          bd = r;
          best = p;
        }
      }
    if (best && rnd(s) < (wide ? 0.3 : 0.65)) {
      o.pick = best.id;
      o.on = d.p!.id;
      o.pt = 2;
      best.set = false;
      o.at[best.slot] = -1;
      o.t = 0;
    } else o.pt = 0.4;
  }

  // ---- and everybody else finds his spot
  const moved = Math.hypot(c.x - o.x, c.y - o.y);
  if (!fresh && o.t > 0 && moved < (up ? 14 : 11) && up === o.up) return;
  o.t = up ? 0.8 : 2.4 + rnd(s);
  o.x = c.x;
  o.y = c.y;
  o.up = up;
  const men = all.filter((p) => !p.cutOn && p.id !== o.pick);
  if (!men.length) return;
  const xs: number[] = [];
  const ys: number[] = [];
  const fs: number[] = [];
  const ids: number[] = [];
  if (up) {
    const side = Math.sign(c.y) || (own & 1 ? 1 : -1);
    const go = LANES;
    for (let i = 0; i < men.length; i++) {
      const f = Math.max(go[i][1], dir * (gx - c.x) - go[i][0]);
      fs.push(f);
      xs.push(gx - dir * f);
      ys.push(go[i][2] * side);
      ids.push(20 + i);
    }
  } else {
    for (const k of bestSpots(men.length, dir * (gx - c.x), c.y, o.at, s.cfg.human[t] ? 0.45 : 0.1)) {
      const a = SPOTS[k];
      // the man down low on the far side creeps in to the back post while they're all watching the ball
      const creep = a[0] === 9 && a[1] * c.y < 0 && Math.abs(c.y) > 7 ? 0.62 : 1;
      fs.push(a[0]);
      xs.push(gx - dir * (a[0] > 10 && wide ? a[0] + 4 : a[0]));
      ys.push(clamp(a[1] * (wide ? 1.1 : 1) * creep, -HW + 5, HW - 5));
      ids.push(k);
    }
  }
  hand(s, o, men, xs, ys, fs, ids);
}

function endCuts(s: S, t: number) {
  for (let i = 0; i < 5; i++) s.P[t * 6 + i].cutOn = false;
}

function dropPick(s: S, o: Off) {
  if (o.pick >= 0) s.P[o.pick].set = false;
  o.pick = o.on = -1;
}

/** How close the straight run from a to (x, y) comes to somebody. */
function pathBy(a: { x: number; y: number }, x: number, y: number, c: { x: number; y: number }) {
  const dx = x - a.x;
  const dy = y - a.y;
  const u = clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(a.x + dx * u - c.x, a.y + dy * u - c.y);
}

/** The other side's got it: put it all down. */
export function offOver(s: S, t: number) {
  const o = s.off[t];
  if (o.own === -2) return;
  endCuts(s, t);
  dropPick(s, o);
  clearOff(o);
  o.own = -2;
}

function run(it: Intent, p: P, tx: number, ty: number, slow: number) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) {
    it.mx = it.my = 0;
    return d;
  }
  const m = Math.min(1, d / slow);
  it.mx = (dx / d) * m;
  it.my = (dy / d) * m;
  return d;
}

/** One man without it, on the side that has it. */
export function offBall(s: S, p: P, it: Intent) {
  const b = s.ball;
  const o = s.off[p.team];
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const c = b.owner >= 0 ? s.P[b.owner] : null;
  if (b.mode === BM.SHOT || (c && c.charge > 0.18) || (b.mode === BM.LOOSE && dir * b.x > GOAL_X - 26)) {
    // it's going to the net, so two of them do as well: one each side, for the crumbs. The others hold.
    // CRASH NET: a third, down the middle, once it's gone. SPREAD: just the one
    const plan = s.tac[p.team].o;
    const many = plan < 0 ? 1 : plan > 0 && !c ? 3 : 2;
    const from = c ?? b;
    let nearer = 0;
    const mine = Math.hypot(p.x - gx, p.y);
    for (const q of s.P) if (q.team === p.team && q !== p && q !== c && !q.gk && able(q) && Math.hypot(q.x - gx, q.y) < mine) nearer++;
    if (nearer < many && mine < (plan > 0 ? 46 : 36)) {
      // the first takes the post it's not coming from
      const far = -(Math.sign(from.y) || 1);
      if (nearer > 1) run(it, p, gx - dir * 19, 0, 2);
      else run(it, p, gx - dir * (nearer ? 13 : 10), (nearer ? -far : far) * (nearer ? 7.5 : 6.5), 2);
      it.spr = p.stam > 0.25;
      return;
    }
  }
  if (o.pick === p.id && c && o.on >= 0) {
    // get to his man's shoulder and don't move
    const q = pickAt(s, p, o.on);
    const tx = q ? q.x : p.x;
    const ty = q ? q.y : p.y;
    const r = Math.hypot(tx - p.x, ty - p.y);
    if (!p.set && r < 1.7) {
      p.set = true;
      o.pt = 1.5;
    }
    if (p.set) {
      it.mx = it.my = 0;
      return;
    }
    run(it, p, tx, ty, 1.5);
    it.spr = r > 8 && p.stam > 0.3;
    return;
  }
  let tx = p.tx;
  let ty = p.ty;
  if (c && c.team === p.team && !p.cutOn) {
    // he's coming your way: get out of it
    const px = c.x + c.vx * 0.45;
    const py = c.y + c.vy * 0.45;
    const dx = tx - px;
    const dy = ty - py;
    const d = Math.hypot(dx, dy);
    if (d < 14) {
      const u = d > 0.5 ? 1 / d : 0;
      let ax = u ? dx * u : 0;
      let ay = u ? dy * u : p.ty >= 0 ? 1 : -1;
      if (Math.abs(py + ay * 15) > HW - 4) {
        // no room that side: up the floor instead
        ay = 0;
        ax = -dir;
      }
      tx = px + ax * 15;
      ty = clamp(py + ay * 15, -HW + 4, HW - 4);
    }
    // standing about with somebody on him: a step at the net, then pop back out for it
    if (dir * p.x > 25 && Math.hypot(tx - p.x, ty - p.y) < 6) {
      const ph = (s.tick * DT * 0.44 + p.id * 0.37) % 1;
      const k = ph < 0.26 ? -4.6 : ph < 0.55 ? 3.8 : 0;
      const gd = Math.hypot(p.x - gx, p.y) || 1;
      if (k && nearestOpp(s, p, p.team).d < 7) {
        tx += ((p.x - gx) / gd) * k;
        ty += (p.y / gd) * k;
        it.spr = k > 0 && p.stam > 0.5;
      }
    }
  }
  if (c && c.team === p.team && !p.cutOn && Math.abs(tx - p.x) > 22) {
    // a long way to go: up the boards, not up the middle with him
    const sd = Math.sign(ty || p.y) || 1;
    ty = sd * 29;
    if (Math.abs(ty - c.y) < 13) ty = c.y - sd * 15;
  }
  const d = run(it, p, tx, ty, p.cutOn ? 1 : 2.5);
  // the long way round the man with it, not through his lap
  if (c && d > 5) {
    const dc = dist(p, c);
    if (dc < 15 && dc > 0.5 && pathBy(p, tx, ty, c) < 9) {
      const ox = (c.x - p.x) / dc;
      const oy = (c.y - p.y) / dc;
      const cr = it.mx * oy - it.my * ox;
      // whichever side he's already going; round the back if it's dead on
      const sg = Math.abs(cr) > 0.05 ? (cr > 0 ? 1 : -1) : oy * dir > 0 ? 1 : -1;
      const k = clamp((15 - dc) / 8, 0, 1);
      const out = dc < 11 ? 0.95 : 0.35;
      it.mx = it.mx * (1 - k) + oy * sg * k - ox * k * out;
      it.my = it.my * (1 - k) - ox * sg * k - oy * k * out;
      const m = Math.hypot(it.mx, it.my) || 1;
      it.mx /= m;
      it.my /= m;
    }
  }
  if (d > 20 && !p.cutOn && c && c.team === p.team) apart(s, p, it, 17, p.ty, (q) => q.ty);
  it.spr = (it.spr || d > 13 || p.cutOn) && p.stam > 0.25;
}

/**
 * A crowd running up the floor together is no use to anybody: away from each other first, everybody in a lane of his own.
 * `gap` is how far apart they want to be, `ty` where across the floor he's headed and `to` where each of the others is, so
 * they part whichever way round they'll end up.
 */
export function apart(s: S, p: P, it: Intent, gap: number, ty: number, to: (q: P) => number) {
  let push = 0;
  for (const q of s.P) {
    if (q.team !== p.team || q === p || q.gk || q.id === s.ball.owner || !able(q)) continue;
    const dy = p.y - q.y;
    const r = Math.hypot(p.x - q.x, dy);
    if (r > gap) continue;
    const w = ty - to(q);
    const sg = Math.abs(w) > 6 ? Math.sign(w) : Math.abs(dy) > 0.6 ? Math.sign(dy) : p.id > q.id ? 1 : -1;
    if (sg * p.y < HW - 6) push += sg * (1 - r / gap) * 1.5;
  }
  if (!push) return;
  it.my += clamp(push, -1.1, 1.1);
  const m = Math.hypot(it.mx, it.my) || 1;
  it.mx /= m;
  it.my /= m;
}
