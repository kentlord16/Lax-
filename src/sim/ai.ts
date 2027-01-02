// CPU brains: team-level assignments plus per-player intents.
import { lvlOf } from './heart';
import { AIM_REACH, BM, DT, GOAL_HALF, GOAL_X, Intent, P, PS, RAGE_AT, S, dirOf } from './types';
import { leapOk, leapProb } from './air';
import { apart, offBall, offOver, offThink } from './spacing';
import { able, ballTeam, bestAim, blockLane, boardDist, clamp, dist, goalieOf, inCrease, laneOpen, lone, nearestOpp, rnd, rung, shotProb } from './util';

const LV = {
  think: [0.45, 0.3, 0.2, 0.14],
  shootThr: [0.27, 0.25, 0.235, 0.22],
  checkRate: [0.45, 0.85, 1.25, 1.7],
  hitRate: [0.08, 0.16, 0.25, 0.34],
  // per second, while a shooter winds up with this man in his lane
  layRate: [0.7, 1.3, 1.9, 2.5],
  dodge: [0.15, 0.35, 0.55, 0.75],
  // each time he thinks about it, at the crease with a run on
  leap: [0.1, 0.19, 0.27, 0.35],
  passIQ: [0.2, 0.4, 0.66, 0.88],
  gap: [5.2, 4.2, 3.5, 3.0],
};

/** PRESS: a second man comes for whoever's got it, from this far off. Somebody's left open behind him, and that's the price. */
const TRAP = 36;

const DRIVE: [number, number][] = [
  [13, 7],
  [13, -7],
  [20, 0],
  [19, 17],
  [19, -17],
  [30, 10],
  [30, -10],
  [-5, 9],
  [-5, -9],
];

function go(it: Intent, p: P, tx: number, ty: number, slowR = 2.5) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) {
    it.mx = 0;
    it.my = 0;
    return d;
  }
  const m = Math.min(1, d / slowR);
  it.mx = (dx / d) * m;
  it.my = (dy / d) * m;
  return d;
}

export function teamThink(s: S, t: number) {
  const b = s.ball;
  const bt = ballTeam(s);
  const mine: P[] = [];
  const opp: P[] = [];
  for (const p of s.P) {
    if (p.gk || p.st === PS.BOX) continue;
    (p.team === t ? mine : opp).push(p);
  }
  for (const p of mine) p.chase = false;
  const you = lone(s, t);
  if (b.mode === BM.LOOSE) {
    const fx = b.x + b.vx * 0.25;
    const fy = b.y + b.vy * 0.25;
    // (JUST YOU: somebody always goes, whether you do or not)
    const order = mine.filter((p) => able(p) && p.id !== you).sort((a, c) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(c.x - fx, c.y - fy));
    if (order[0]) order[0].chase = true;
    if (order[1] && Math.hypot(order[1].x - fx, order[1].y - fy) < 13) order[1].chase = true;
  }
  s.slide[t] = -1;
  if (bt === t) {
    offThink(s, t);
    return;
  }
  if (bt >= 0) offOver(s, t);
  const gx = -dirOf(t) * GOAL_X;
  const carrier = b.owner >= 0 && s.P[b.owner].team !== t ? b.owner : -1;
  const atk = opp.slice().sort((a, c) => {
    if (a.id === carrier) return -1;
    if (c.id === carrier) return 1;
    return Math.hypot(a.x - gx, a.y) - Math.hypot(c.x - gx, c.y);
  });
  const free = mine.filter(able);
  const old = new Map<number, number>();
  for (const p of mine) {
    old.set(p.id, p.mark);
    p.mark = -1;
  }
  const say = s.say;
  if (say) {
    say.mine -= 8 * DT;
    say.t -= 8 * DT;
  }
  if (you >= 0 && able(s.P[you])) {
    // JUST YOU: he picks first. His man's his man till another one's a lot nearer, or he's called for somebody
    const p = s.P[you];
    const was = old.get(you);
    let bm: P | null = null;
    let bc = 1e9;
    for (const a of atk) {
      const c = a.id === was && say && say.mine > 0 ? -1e3 : a.id === s.cfg.shadow ? -500 : dist(p, a) - (a.id === was ? 18 : 0);
      if (c < bc) {
        bc = c;
        bm = a;
      }
    }
    if (bm) {
      p.mark = bm.id;
      free.splice(free.indexOf(p), 1);
      atk.splice(atk.indexOf(bm), 1);
    }
  }
  for (const a of atk) {
    if (!free.length) break;
    let bi = 0;
    let bc = 1e9;
    for (let i = 0; i < free.length; i++) {
      const c = dist(free[i], a) - (old.get(free[i].id) === a.id ? 7 : 0);
      if (c < bc) {
        bc = c;
        bi = i;
      }
    }
    free[bi].mark = a.id;
    free.splice(bi, 1);
  }
  // spare defenders (power play for us) double the ball
  for (const p of free) p.mark = carrier >= 0 ? carrier : atk[0] ? atk[0].id : -1;
  if (say && say.t > 0 && carrier >= 0 && say.help >= 0 && able(s.P[say.help])) {
    // he's shouted for help and he's getting it
    s.slide[t] = say.help;
    return;
  }
  // help defence: slide to a carrier who has beaten his man near the net (or to any carrier at all, if it's a press)
  const press = s.tac[t].d > 0;
  if (carrier >= 0) {
    const c = s.P[carrier];
    const dg = Math.hypot(c.x - gx, c.y);
    if (dg < 28 || press) {
      let marker: P | null = null;
      for (const p of mine) if (p.mark === carrier && able(p)) marker = p;
      const beaten = !marker || dist(marker, c) > 6.5 || Math.hypot(marker.x - gx, marker.y) > dg + 2;
      // (a press with you there as well as his man: you're the second one)
      const you2 = s.cfg.human[t] ? s.P[s.ctrl[t]] : null;
      const both = !!you2 && you2 !== marker && dist(you2, c) < 14;
      if (beaten || (press && !both)) {
        let best: P | null = null;
        let bd = press ? TRAP : 16;
        for (const p of mine) {
          if (!able(p) || p === marker) continue;
          if (s.cfg.human[t] && s.ctrl[t] === p.id) continue;
          const d = dist(p, c);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        if (best) s.slide[t] = best.id;
      }
    }
  }
}

function goalieAI(s: S, p: P, it: Intent) {
  const b = s.ball;
  const side = -dirOf(p.team); // which end we defend
  const gx = side * GOAL_X;
  const inward = -side;
  if (b.owner === p.id) {
    p.think -= DT;
    go(it, p, gx + inward * 3.5, 0, 1.5);
    if (p.think <= 0) {
      it.pass = true;
      it.passTo = pickOutlet(s, p);
      p.think = 0.5;
    }
    return;
  }
  if (p.st === PS.SAVE) return;
  if (b.mode === BM.LOOSE && inCrease(b, side) && b.z < 5) {
    go(it, p, b.x, b.y, 0.8);
    return;
  }
  const front = (b.x - gx) * inward;
  let tx: number;
  let ty: number;
  if (front < 0.5) {
    ty = clamp(b.y, -1, 1) * (GOAL_HALF - 0.5);
    tx = gx + inward * 1.0;
  } else {
    const d = Math.hypot(b.x - gx, b.y) || 1;
    const r = clamp(d * 0.18, 2.2, 4.2);
    tx = gx + ((b.x - gx) / d) * r;
    ty = clamp((b.y / d) * r, -GOAL_HALF + 0.2, GOAL_HALF - 0.2);
    if ((tx - gx) * inward < 1) tx = gx + inward;
  }
  go(it, p, tx, ty, 1.2);
}

function pickOutlet(s: S, p: P): number {
  let best = -1;
  let bs = -1e9;
  const dir = dirOf(p.team);
  const you = lone(s, p.team);
  for (const m of s.P) {
    if (m.team !== p.team || m.gk || !able(m)) continue;
    const open = Math.min(nearestOpp(s, m, p.team).d, 12);
    const lane = Math.min(laneOpen(s, p.x, p.y, m.x, m.y, p.team), 6);
    const sc = open + lane * 0.8 + dir * (m.x - p.x) * 0.03 - dist(m, p) * 0.03 + rnd(s) * 2 + (m.id === you ? 2.5 : 0);
    if (sc > bs) {
      bs = sc;
      best = m.id;
    }
  }
  return best;
}

function carrierAI(s: S, p: P, it: Intent, lvl: number) {
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const front = dir * (gx - p.x);
  const no = nearestOpp(s, p, p.team);

  // HOT POTATO: get rid of it. The better they are the later they'll leave it, and the less often they forget
  const fz = s.fuse && s.fuse.p === p.id ? s.fuse.t : 99;
  if (fz < 0.95 && (p.aiCharge <= 0 || fz < 0.2)) {
    if (p.charge > 0.3 && fz < 0.2) {
      it.shoot = true;
      it.aimY = p.aiAim;
      p.aiCharge = 0;
      return;
    }
    if (rnd(s) < rung([0.009, 0.017, 0.032, 0.06], lvl)) {
      const to = pickOutlet(s, p);
      const m = to >= 0 ? s.P[to] : null;
      if (m && (dir * p.x < 1 || dir * m.x > 1)) {
        it.pass = true;
        it.passTo = to;
        return;
      }
      if (front > 1 && front < 45) {
        p.aiCharge = 0.35;
        p.aiAim = bestAim(s, p);
        it.charge = true;
        return;
      }
    }
  }
  // mid wind-up: keep loading until the planned release point
  if (p.aiCharge > 0) {
    if (p.charge >= p.aiCharge) {
      it.shoot = true;
      it.aimY = p.aiAim;
      p.aiCharge = 0;
    } else it.charge = true;
    go(it, p, gx - dir * 9, p.y * 0.5);
    it.mx *= 0.7;
    it.my *= 0.7;
    return;
  }

  if (s.ps && s.ps.p === p.id) {
    // penalty shot: walk in with a little weave and let it go from the top of the slot
    if (front < 17 + (p.id % 3) * 4 || s.ps.t > 7.5) {
      p.aiCharge = clamp(0.86 + rnd(s) * 0.18, 0.35, 1.2);
      p.aiAim = (rnd(s) < 0.5 ? -1 : 1) * (0.6 + rnd(s) * 0.3);
      it.charge = true;
      return;
    }
    go(it, p, gx - dir * 12, Math.sin(s.ps.t * 2.1 + p.id) * 9);
    return;
  }
  if (s.ps === null && leapOk(s, p, 17) && p.think - DT <= 0 && (no.d > 3.4 || rnd(s) < 0.4) && rnd(s) < rung(LV.leap, lvl)) {
    const y = rnd(s) < 0.5 ? -1 : 1;
    if (leapProb(s, p, y * 2.6, 0.55) > 0.3) {
      it.leap = true;
      p.aiCharge = 0.44 + rnd(s) * 0.2;
      p.aiAim = y * (0.8 + rnd(s) * 0.2);
      return;
    }
  }
  p.think -= DT;
  p.planT -= DT;
  const offHalf = dir * p.x > 2;
  // JUST YOU: it's his night, so they look for him first and only go themselves when it's really on
  const you = lone(s, p.team);
  if (p.think <= 0) {
    p.think = rung(LV.think, lvl) * (0.7 + rnd(s) * 0.6);
    const thr = rung(LV.shootThr, lvl) + (you >= 0 && s.sc > 6 ? 0.02 : 0);
    const aim = bestAim(s, p);
    // (he goes by how the look seems to him: a crew that can't finish doesn't know it, and lets fly all the same)
    const flat = Math.max(0, -s.cfg.shotBias[p.team]);
    const est = shotProb(s, p, 0.9, aim * GOAL_HALF * AIM_REACH, false) + flat;
    if (offHalf) {
      const picky = s.sc > 24 ? 0.14 : s.sc > 17 ? 0.07 : s.sc > 9 ? 0.02 : -0.06;
      if ((s.sc < 2.5 && front > 1) || (est > thr + picky && rnd(s) < 0.75)) {
        const tight = rung([0.45, 0.3, 0.18, 0.1], lvl);
        p.aiCharge = clamp(0.93 - tight + rnd(s) * tight * 2, 0.35, 1.2);
        if (s.sc < 2.5) p.aiCharge = Math.min(p.aiCharge, 0.5);
        p.aiAim = aim * (0.7 + rnd(s) * 0.3) * (rnd(s) < 0.12 * (3 - lvl) ? -1 : 1);
        it.charge = true;
        return;
      }
      // look for a better shot from a teammate
      let bm: P | null = null;
      let be = est + 0.1;
      let om: P | null = null;
      let oo = 0;
      for (const m of s.P) {
        if (m.team !== p.team || m.gk || m.id === p.id || !able(m)) continue;
        if (dir * m.x < 1) continue; // never pass back over centre
        const lane = laneOpen(s, p.x, p.y, m.x, m.y, p.team);
        if (lane < 3) continue;
        const me = shotProb(s, m, 0.85, bestAim(s, m) * GOAL_HALF * AIM_REACH, true) + flat + (m.id === you ? 0.06 : 0);
        if (me > be) {
          be = me;
          bm = m;
        }
        const open = nearestOpp(s, m, p.team).d + rnd(s) * 3 + (m.id === you ? 4 : 0);
        if (open > oo) {
          oo = open;
          om = m;
        }
      }
      if (bm && be > thr + picky * 0.7 && rnd(s) < rung(LV.passIQ, lvl) * 0.75) {
        it.pass = true;
        it.passTo = bm.id;
        bm.qs = true;
        return;
      }
      if (om && ((no.d < 5 && rnd(s) < 0.15 + 0.3 * rung(LV.passIQ, lvl)) || rnd(s) < (om.id === you ? 0.3 : 0.1))) {
        it.pass = true;
        it.passTo = om.id;
        return;
      }
    } else {
      // clearing: move it ahead if someone is open up the floor
      if (no.d < 7 || rnd(s) < 0.12) {
        let bm: P | null = null;
        let bs = 6;
        for (const m of s.P) {
          if (m.team !== p.team || m.gk || m.id === p.id || !able(m)) continue;
          const ahead = dir * (m.x - p.x);
          if (ahead < 10) continue;
          const lane = laneOpen(s, p.x, p.y, m.x, m.y, p.team);
          if (lane < 3.5) continue;
          const sc = Math.min(nearestOpp(s, m, p.team).d, 12) + ahead * 0.05 + (m.id === you ? 2 : 0);
          if (sc > bs) {
            bs = sc;
            bm = m;
          }
        }
        if (bm) {
          it.pass = true;
          it.passTo = bm.id;
          return;
        }
      }
    }
    if (no.d < 4.4 && p.cdDodge <= 0 && p.stam > 0.25 && rnd(s) < rung(LV.dodge, lvl) * 0.18) {
      it.dodge = true;
    }
  }

  if (!offHalf) {
    p.tx = dir * 24;
    p.ty = p.y * 0.55;
  } else if (p.planT <= 0 || Math.hypot(p.tx - p.x, p.ty - p.y) < 2.5) {
    p.planT = 0.9 + rnd(s) * 1.2;
    let bs = -1e9;
    const probe = { x: 0, y: 0, team: p.team, a: p.a };
    for (const sp of DRIVE) {
      probe.x = gx - dir * sp[0];
      probe.y = sp[1];
      const e = sp[0] < 0 ? 0.1 : shotProb(s, probe, 0.9, 0, false);
      const open = Math.min(nearestOpp(s, probe, p.team).d, 8);
      const sc = e + open * 0.03 - dist(probe, p) * 0.004 + rnd(s) * 0.16;
      if (sc > bs) {
        bs = sc;
        p.tx = probe.x;
        p.ty = probe.y;
      }
    }
  }
  // steer, slipping around a defender who's in the way
  let dx = p.tx - p.x;
  let dy = p.ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  if (no.p && no.d < 5) {
    const ox = (no.p.x - p.x) / (no.d || 1);
    const oy = (no.p.y - p.y) / (no.d || 1);
    if (dx * ox + dy * oy > 0.35) {
      const cr = dx * oy - dy * ox;
      const sg = cr > 0 ? -1 : 1;
      const px = -dy * sg * 0.9;
      const py = dx * sg * 0.9;
      dx += px;
      dy += py;
      const n = Math.hypot(dx, dy) || 1;
      dx /= n;
      dy /= n;
    }
  }
  // stay onside: no carrying it back over centre once we're in
  if (s.crossed && dir * p.x < 4 && dir * dx < 0) dx = 0;
  it.mx = dx;
  it.my = dy;
  it.spr = p.stam > 0.3 && (!offHalf || no.d > 6 || no.d < 3.5);
  if (it.dodge) {
    it.mx = dx;
    it.my = dy;
  }
}

function defendAI(s: S, p: P, it: Intent, lvl: number) {
  const b = s.ball;
  const t = p.team;
  const dir = dirOf(t);
  const gx = -dir * GOAL_X; // our goal
  let m: P | null = p.mark >= 0 ? s.P[p.mark] : null;
  if (s.slide[t] === p.id && b.owner >= 0) m = s.P[b.owner];
  const press = s.tac[t]?.d ?? 0;
  if (b.mode === BM.SHOT && b.fromTeam !== t && s.cfg.human[t] && !s.cfg.house?.fuse) {
    // it's in the goalie's hands now: whoever's highest up the floor is gone, looking back over his shoulder for the long one
    let high = true;
    for (const q of s.P) if (q.team === t && q !== p && !q.gk && able(q) && dir * q.x > dir * p.x) high = false;
    if (high && dir * p.x > -66) {
      go(it, p, dir * 34, (Math.sign(p.y) || 1) * 24);
      it.spr = p.stam > 0.2;
      return;
    }
  }
  if (!m || m.st === PS.BOX) {
    go(it, p, gx + dir * 16, clamp(b.y * 0.4, -10, 10));
    return;
  }
  const onBall = m.id === b.owner;
  let ux = gx - m.x;
  let uy = 0 - m.y;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul;
  uy /= ul;
  // pressing crowds the ball; packing it in gives the shooters room but clogs the slot
  const gap = (onBall ? rung(LV.gap, lvl) : clamp(3.5 + 0.1 * dist(m, b), 3.5, 9)) * (onBall ? (press > 0 ? 0.85 : press < 0 ? 1.1 : 1) : press > 0 ? 1.15 : 1);
  let tx = m.x + ux * Math.min(gap, ul - 2);
  let ty = m.y + uy * Math.min(gap, ul - 2);
  if (!onBall) {
    // a press cheats toward the ball (and leaves cutters); a packed D sinks into the slot
    const pull = press > 0 ? 0.3 : 0.18;
    tx += (b.x - tx) * pull;
    ty += (b.y - ty) * pull;
    if (press < 0) {
      tx += (gx + dir * 12 - tx) * 0.22;
      ty *= 0.8;
    }
  }
  // don't chase past centre: pick them up as they come in (a press goes and gets them; a packed D stays home)
  const lim = press > 0 ? 22 : press < 0 ? -6 : 6;
  if (dir * tx > lim) tx = dir * lim;
  const d = go(it, p, tx, ty, 2);
  // (running back, not the lot of them down the one lane)
  if (!onBall && d > 15) apart(s, p, it, 12, m.y, (q) => (q.mark >= 0 ? s.P[q.mark].y : q.y));
  it.spr = d > 9 && p.stam > 0.2;
  if (s.phase === 1 && p.cdHit <= 0 && p.stam > 0.2 && b.owner >= 0 && s.P[b.owner].charge > 0.25) {
    // somebody's winding up: a man in his lane might sell out and lay down in front of it
    const pas = s.cfg.human[t] ? (lone(s, t) < 0 ? 0.5 : 0.8) : 1;
    if (blockLane(s, p) && rnd(s) < rung(LV.layRate, lvl) * DT * pas) {
      it.hit = true;
      it.block = true;
      return;
    }
  }
  if (onBall && s.phase === 1) {
    const dc = dist(p, m);
    // a human's teammates leave the big plays to the human (who can only be in one place if it's JUST YOU), unless he's told them to PRESS
    const hum = s.cfg.human[t];
    const pas = press > 0 ? (hum ? 2.4 : 1.15) : (hum ? (lone(s, t) < 0 ? 0.4 : 0.8) : 1) * (press < 0 ? 0.85 : 1);
    if (dc < 4.5 && p.cdCheck <= 0 && m.st !== PS.DODGE && rnd(s) < rung(LV.checkRate, lvl) * DT * pas) it.check = true;
    else if (dc < 7.5 && dc > 2.2 && p.cdHit <= 0 && p.stam > 0.2) {
      const nb = boardDist(m) < 7 ? 2 : 1;
      if (rnd(s) < rung(LV.hitRate, lvl) * DT * nb * pas) it.hit = true;
    }
  }
}

/** Fill `it` for a CPU-driven player. */
export function aiIntent(s: S, p: P, it: Intent) {
  const lvl = lvlOf(s, p.team);
  if (p.gk) {
    goalieAI(s, p, it);
    return;
  }
  const b = s.ball;
  const bt = ballTeam(s);
  if (s.grit[p.team] >= 1 && s.gritT[p.team] <= 0 && !s.cfg.human[p.team]) {
    const dir = dirOf(p.team);
    const late = s.q >= 4 && s.clock < 75;
    const hold = lvl >= 2 && s.grit[p.team] < RAGE_AT && !late && s.score[p.team] >= s.score[1 - p.team] - 1;
    if (bt === p.team && dir * b.x > 5 && !hold) it.grit = true;
  }
  if (b.owner === p.id) {
    carrierAI(s, p, it, lvl);
    return;
  }
  p.aiCharge = 0;
  if (b.mode === BM.PASS && b.tgt === p.id && b.fromTeam === p.team) {
    const rem = Math.max(0, b.eta - b.life);
    go(it, p, b.x + b.vx * rem, b.y + b.vy * rem, 1.5);
    if (p.qs && rem < 0.27 && rem > 0.1 && leapOk(s, p, 11) && rnd(s) < rung(LV.leap, lvl) * 0.35) {
      it.leap = true;
      p.aiAim = rnd(s) < 0.5 ? -0.9 : 0.9;
    }
    return;
  }
  if (b.mode === BM.LOOSE) {
    if (p.chase) {
      const d0 = dist(p, b);
      const lead = Math.min(0.4, d0 / 26);
      go(it, p, b.x + b.vx * lead, b.y + b.vy * lead, 0.8);
      it.spr = p.stam > 0.1;
      const no = nearestOpp(s, p, p.team);
      if (no.p && no.d < 4 && d0 < 7 && p.cdHit <= 0 && rnd(s) < rung(LV.hitRate, lvl) * DT * 3) it.hit = true;
      return;
    }
    if (s.poss === p.team) offBall(s, p, it);
    else defendAI(s, p, it, lvl);
    return;
  }
  if (bt === p.team) offBall(s, p, it);
  else defendAI(s, p, it, lvl);
}

export { goalieOf };
