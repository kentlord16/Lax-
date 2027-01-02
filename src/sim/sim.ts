// The match simulation. Pure state + step(): no DOM, no audio. The presentation
// layer reads `s.ev` after each step to drive sound, effects and commentary.
import { aiIntent, teamThink } from './ai';
import { clearOff, newOff } from './spacing';
import { LEAP_LAND, LEAP_MAX, LEAP_MIN, LEAP_T, leapAir, leapLate, leapOk, leapProb, leapU, leapZ } from './air';
import { BUZZER_AT, DEEP_AT, LATE_AT, Mods, NOMODS } from './mods';
import { heart, lift, lvlOf } from './heart';
import { clutchOn, isPerfect } from './traits';
import { deeds, heroOf, manOfIt } from './notice';
import { gust } from '../weather';
import {
  BM,
  Ball,
  CREASE_R,
  Cfg,
  DT,
  EIGHT,
  OVER,
  Ev,
  AIM_REACH,
  GOAL_DEPTH,
  GOAL_H,
  GOAL_HALF,
  aimHeight,
  GOAL_X,
  HL,
  HW,
  Input,
  Intent,
  OUT,
  P,
  PEN_MINOR,
  PH,
  PR,
  PS,
  GRIT_TIME,
  RAGE_AT,
  RAGE_TIME,
  S,
  STY,
  styLinks,
  SHOT_CLOCK,
  LIFT,
  LIFT_REACH,
  SNAP_LATE,
  BACK_IN,
  BACK_IN_LATE,
  TStat,
  TeamDef,
  dirOf,
  noInput,
} from './types';
import {
  able,
  angDiff,
  ballTeam,
  bestAim,
  blockLane,
  boardDist,
  boardNormal,
  clamp,
  clampRink,
  dist,
  goalieOf,
  sharp,
  shotWide,
  shotWorth,
  snapWin,
  thumbed,
  inCrease,
  laneOpen,
  lifter,
  lone,
  mobSpot,
  partySpot,
  pileBack,
  nearestMate,
  nearestOpp,
  pickAt,
  pushFromCrease,
  pushFromGoals,
  rnd,
  rung,
  shotProb,
  steered,
  tooFarBack,
  looseInFront,
} from './util';

const tstat = (): TStat => ({ shots: 0, sog: 0, hits: 0, ta: 0, fo: 0, lb: 0, saves: 0, pen: 0, ppg: 0 });

export function defaultCfg(): Cfg {
  return {
    qLen: 120,
    street: false,
    human: [true, false],
    lvl: [2, 1],
    shotBias: [0, 0],
    checkBias: [0, 0],
    spdMul: [1, 1],
    autoSwitch: true,
  };
}

/** On a losing skid the other crew comes down half a step a loss after the first, up to three. Never turns a level into the one below. */
export function ease(c: Cfg, skid: number): Cfg {
  const k = Math.max(0, Math.min(3, skid - 1));
  c.shotBias = [c.shotBias[0] + k * 0.005, c.shotBias[1] - k * 0.004];
  c.checkBias = [c.checkBias[0] + k * 0.004, c.checkBias[1] - k * 0.005];
  c.spdMul = [c.spdMul[0], c.spdMul[1] - k * 0.004];
  c.lvl = [c.lvl[0], Math.max(0, c.lvl[1] - k * 0.12)];
  return c;
}

/** Difficulty 0..3 (Rookie, Pro, All-Star, Legend) for a human on team 0 against the CPU. Anywhere in between works too:
 *  everything about them slides from one to the next. */
export function cfgForDifficulty(diff: number, qLen: number, street: boolean): Cfg {
  const c = defaultCfg();
  const lo = Math.max(0, Math.min(3, Math.floor(diff)));
  const at = (l: number[]) => (lo < 3 ? l[lo] + (l[lo + 1] - l[lo]) * (diff - lo) : l[3]);
  c.qLen = qLen;
  c.street = street;
  c.lvl = [2, Math.max(0, Math.min(3, diff))];
  c.shotBias = [at([0.09, 0.045, 0.035, 0.05]), at([-0.045, -0.02, -0.006, 0.006])];
  c.checkBias = [at([0.06, 0.03, 0, -0.02]), at([-0.08, -0.04, 0, 0.03])];
  c.spdMul = [1, at([0.93, 0.98, 1.0, 1.03])];
  c.heart = true;
  return c;
}

export function createState(cfg: Cfg, teams: [TeamDef, TeamDef], seed: number): S {
  const P: P[] = [];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 6; i++) {
      const d = teams[t].roster[i];
      P.push({
        id: t * 6 + i,
        team: t,
        slot: i,
        gk: i === 5,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        face: t === 0 ? 0 : Math.PI,
        st: PS.FREE,
        stT: 0,
        air: 1,
        stam: 1,
        charge: 0,
        cdCheck: 0,
        cdHit: 0,
        cdDodge: 0,
        box: 0,
        run: 0,
        a: { ...d.a },
        hand: d.hand,
        tr: d.trait ?? '',
        qg: 0,
        hot: false,
        saveY: 0,
        saveK: 0,
        tx: 0,
        ty: 0,
        think: 0,
        mark: -1,
        chase: false,
        cutOn: false,
        cutT: 0,
        set: false,
        planT: 0,
        aiCharge: 0,
        aiAim: 0,
        qs: false,
        qsT: 0,
        resolved: false,
        lay: false,
        gw: cfg.mods?.[t].green ?? 0,
        bst: 0,
        gho: 0,
      });
    }
  }
  const ball: Ball = {
    x: 0,
    y: 0,
    z: 0.2,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: -1,
    mode: BM.DEAD,
    tgt: -1,
    from: -1,
    fromTeam: -1,
    life: 0,
    eta: 0,
    miss: 0,
    out: 0,
    ty: 0,
    tz: 0,
    assist: -1,
    lastTouch: -1,
    scReset: false,
    noPick: -1,
    noPickT: 0,
    hot: false,
  };
  const s: S = {
    tick: 0,
    phase: PH.FACEOFF,
    pt: 0,
    // pick-up rules play one period, and it's the last one
    q: cfg.first ? 4 : 1,
    clock: cfg.qLen,
    sc: SHOT_CLOCK,
    poss: -1,
    eight: EIGHT,
    crossed: false,
    score: [0, 0],
    P,
    ball,
    ctrl: [0, 6],
    grit: [0, 0],
    gritT: [0, 0],
    rage: [0, 0],
    sty: [0, 0],
    rat: [0, 0],
    ev: [],
    seed: seed >>> 0 || 1,
    cfg,
    fo: { wait: 2, live: 0, r: [-1, -1], early: [false, false], ai: [0.3, 0.3] },
    why: '',
    prev: [noInput(), noInput()],
    bufA: [0, 0],
    snap: [0, 0],
    bufC: [0, 0],
    ptg: [-1, -1],
    idle: [0, 0],
    lag: [0, 0],
    lagA: [0, 0],
    kept: [0, 0],
    stats: P.map(() => ({ g: 0, a: 0, sh: 0, sv: 0, hit: 0, lb: 0, ta: 0 })),
    ts: [tstat(), tstat()],
    man: -1,
    was: [],
    winner: -1,
    slide: [-1, -1],
    off: [newOff(), newOff()],
    tac: [
      { d: 0, o: 0 },
      { d: 0, o: 0 },
    ],
    lastScorer: -1,
    ps: null,
    gold: !!cfg.goldStart || !!cfg.house?.gold,
    gn: [0, 0],
    fr: [0, 0],
    ol: [0, 0],
    bb: [0, 0],
    fuse: null,
    du: null,
    lp: [0, 0],
  };
  if (cfg.mods)
    for (let t = 0; t < 2; t++) {
      s.grit[t] = Math.min(RAGE_AT, cfg.mods[t].hot);
      s.score[t] = cfg.mods[t].lead;
    }
  if (cfg.three) {
    // 3 ON 3: the best three runners play; the other two sit on the bench (in the box, for good)
    for (let t = 0; t < 2; t++) {
      const rs = s.P.filter((p) => p.team === t && !p.gk);
      const ovr = (p: P) => p.a.spd + p.a.sht + p.a.stk + p.a.def + p.a.pow * 0.5 + p.a.tgh * 0.5;
      rs.sort((a, b) => ovr(b) - ovr(a));
      // (JUST YOU: well, you're playing)
      if (!t && cfg.one !== undefined) rs.sort((a, b) => +(b.slot === cfg.one) - +(a.slot === cfg.one));
      for (const p of rs.slice(3)) {
        p.st = PS.BOX;
        p.box = 1e9;
        p.x = (t === 0 ? -9 : 9) + (p.slot % 2) * (t === 0 ? -4 : 4);
        p.y = -HW - 3.5;
        p.face = Math.PI / 2;
      }
    }
  }
  if (cfg.shootout) {
    s.so = { r: [[], []], t: 0 };
    nextShooter(s);
  } else {
    setupFaceoff(s);
    s.fo.wait += cfg.house ? 2.4 : 1.2; // a beat longer for the opening draw (and to read tonight's rules)
  }
  return s;
}

function ev(s: S, e: Ev) {
  s.ev.push(e);
}

const mod = (s: S, t: number): Mods => s.cfg.mods?.[t] ?? NOMODS;

/** A perk just did something: the presentation lights its badge. */
function perk(s: S, t: number, id: string, pid = -1, v = 0) {
  ev(s, { k: 'perk', t, p: pid, s: id, v });
}

/** LAST CALL is on: the final seconds, or next goal wins. */
function buzzer(s: S, t: number) {
  return s.q > 4 || (s.q === 4 && s.clock <= (mod(s, t).late ? LATE_AT : BUZZER_AT));
}

/** Another link in a side's style chain (each kind of move once a possession). */
function style(s: S, t: number, bit: number, pid: number) {
  if (s.sty[t] & bit || s.so) return;
  s.sty[t] |= bit;
  const n = styLinks(s.sty[t]);
  if (n >= 2) addGrit(s, t, 0.015);
  ev(s, { k: 'style', t, p: pid, v: n, s: String(bit) });
}

export function addGrit(s: S, t: number, v: number) {
  if (s.gritT[t] > 0) return;
  v *= mod(s, t).grit * (1 + heart(s, t));
  const was = s.grit[t];
  // past one bar it keeps filling, a little slower, toward RAMPAGE
  s.grit[t] = Math.min(RAGE_AT, was >= 1 ? was + v * 0.8 : was + v);
  if (was < 1 && s.grit[t] >= 1) ev(s, { k: 'gritReady', t });
  if (was < RAGE_AT && s.grit[t] >= RAGE_AT) ev(s, { k: 'rageReady', t });
}

const FO_SPOTS: [number, number][] = [
  [2.6, 0],
  [14, -17],
  [14, 17],
  [33, -10],
  [33, 10],
];

export function setupFaceoff(s: S) {
  s.sty = [0, 0];
  for (let t = 0; t < 2; t++) {
    clearOff(s.off[t]);
    const dir = dirOf(t);
    const c = firstRunner(s, t);
    let k = 1;
    for (let i = 0; i < 6; i++) {
      const p = s.P[t * 6 + i];
      if (p.st === PS.BOX) continue;
      p.st = PS.FREE;
      p.stT = 0;
      p.vx = p.vy = 0;
      p.charge = 0;
      p.aiCharge = 0;
      p.qs = false;
      p.qsT = 0;
      p.cutOn = p.set = false;
      p.planT = 0;
      p.dom = undefined;
      p.face = t === 0 ? 0 : Math.PI;
      if (p.gk) {
        p.x = -dir * (GOAL_X - 3);
        p.y = 0;
      } else {
        const sp = FO_SPOTS[p === c ? 0 : k++];
        p.x = -dir * sp[0];
        p.y = sp[1];
      }
      p.stam = Math.max(p.stam, 0.7);
    }
    if (s.cfg.human[t] && c) s.ctrl[t] = c.id;
  }
  const b = s.ball;
  b.owner = -1;
  b.mode = BM.DEAD;
  b.x = 0;
  b.y = 0;
  b.z = 0.2;
  b.vx = b.vy = b.vz = 0;
  b.assist = -1;
  b.scReset = false;
  b.hot = false;
  s.poss = -1;
  s.sc = SHOT_CLOCK;
  s.eight = EIGHT;
  s.crossed = false;
  s.phase = PH.FACEOFF;
  s.ps = null;
  s.fuse = null;
  // 3 ON 3: about one draw in five puts a gold ball in play (and it stays gold until somebody scores)
  if (s.cfg.house?.gold) s.gold = true;
  if (s.cfg.three && !s.gold && rnd(s) < 0.18) {
    s.gold = true;
    ev(s, { k: 'gold' });
  }
  s.fo.wait = 1.1 + rnd(s) * 0.9;
  s.fo.live = 0;
  s.fo.r = [-1, -1];
  s.fo.early = [false, false];
  for (let t = 0; t < 2; t++) s.fo.ai[t] = 0.2 + rnd(s) * 0.22 + rung([0.24, 0.13, 0.05, 0], lvlOf(s, t));
  ev(s, { k: 'faceoffSet' });
}

/** Who takes the draw. */
function firstRunner(s: S, t: number): P | null {
  const you = s.cfg.one;
  if (!t && you !== undefined && s.P[you].st !== PS.BOX) return s.P[you];
  for (let i = 0; i < 5; i++) {
    const p = s.P[t * 6 + i];
    if (p.st !== PS.BOX) return p;
  }
  return null;
}

// ---------------------------------------------------------------- possession

/** How long a new man carries on by himself, unless the thumb says something new first. */
const LAG = 0.45;

/** You're somebody else now. The thumb's still pushing where the last one was going, and it takes a moment to notice: till it
 *  does this one keeps on with what he was at, or he'd set off the wrong way every time. */
function become(s: S, t: number, pid: number) {
  if (s.ctrl[t] === pid) return;
  s.ctrl[t] = pid;
  const q = s.prev[t];
  const on = Math.hypot(q.mx, q.my) > 0.25;
  s.lag[t] = on ? LAG : 0;
  s.lagA[t] = Math.atan2(q.my, q.mx);
  if (!on) s.idle[t] = 0.71;
}

/** Somebody else for the person on this side to run (unless it's JUST YOU, when it's only ever him). */
function take(s: S, t: number, pid: number) {
  if (!s.cfg.human[t]) return;
  const you = lone(s, t);
  become(s, t, you >= 0 ? you : pid);
}

export function setOwner(s: S, pid: number) {
  const b = s.ball;
  const p = s.P[pid];
  const t = p.team;
  b.owner = pid;
  b.mode = BM.HELD;
  b.vx = b.vy = b.vz = 0;
  b.hot = false;
  b.btb = false;
  b.air = b.oop = false;
  // whoever gets it, the other side's chain is broken
  s.sty[1 - t] = 0;
  if (s.poss !== t) {
    const had = s.poss;
    s.poss = t;
    s.sc = SHOT_CLOCK;
    s.eight = EIGHT;
    s.crossed = dirOf(t) * p.x > OVER;
    b.assist = -1;
    if (had >= 0) ev(s, { k: 'turnover', t });
  } else if (b.scReset) s.sc = SHOT_CLOCK;
  b.scReset = false;
  b.lastTouch = pid;
  p.charge = 0;
  if (p.gk) p.think = 0.7 + rnd(s) * 0.6;
  else {
    p.think = Math.min(p.think, 0.12);
    p.planT = 0;
    take(s, t, pid);
  }
  hop(s, 1 - t, p);
}

/** Defending: over to the man nearest the ball (or where it's going) if ours is well out of the play. */
function hop(s: S, t: number, at: { x: number; y: number }): boolean | void {
  if (!s.cfg.human[t] || !s.cfg.autoSwitch || lone(s, t) >= 0) return;
  const cur = s.P[s.ctrl[t]];
  const near = nearestMate(s, t, at.x, at.y);
  if (near && near !== cur && (!able(cur) || dist(cur, at) > dist(near, at) + 14)) {
    become(s, t, near.id);
    return true;
  }
}

/** They've got it, and they're away past the man you're running: you're whoever's still in front of them. (Not if you've only
 *  just picked him yourself.) */
function beaten(s: S) {
  const o = s.P[s.ball.owner];
  const t = 1 - o.team;
  if (s.tick % 12 || o.gk || s.du || s.kept[t] > 0) return;
  const c = s.P[s.ctrl[t]];
  if (c.st === PS.FREE && dirOf(t) * (c.x - o.x) > 8) hop(s, t, o);
}

/** It's lying about, or rolling: whoever of yours has much the best of it is the one you're running, and a thumb that isn't
 *  on the stick yet doesn't stop him going for it. Looked at again five times a second for as long as it's nobody's. */
function chase(s: S) {
  if (s.tick % 12) return;
  const b = s.ball;
  const at = { x: b.x + b.vx * 0.35, y: b.y + b.vy * 0.35 };
  for (let t = 0; t < 2; t++) if (hop(s, t, at)) s.idle[t] = 0.71;
}

/** Stick on stick at the last moment: it's up in the air behind him, and he's stood there holding nothing. */
function liftStick(s: S, c: P, v: P) {
  const b = s.ball;
  c.resolved = true;
  c.face = Math.atan2(v.y - c.y, v.x - c.x);
  b.x = v.x;
  b.y = v.y;
  b.z = 6;
  v.charge = v.aiCharge = v.qsT = 0;
  v.qs = false;
  v.st = PS.STAGGER;
  v.stT = 0.55;
  // back over his shoulder, up the floor
  const an = (dirOf(c.team) > 0 ? 0 : Math.PI) + (rnd(s) - 0.5) * 1.6;
  const sp = 11 + rnd(s) * 8;
  makeLoose(s, Math.cos(an) * sp, Math.sin(an) * sp, 13 + rnd(s) * 4);
  b.noPick = v.id;
  b.noPickT = 0.8;
  b.lastTouch = c.id;
  defTouch(s);
  s.stats[c.id].ta++;
  s.ts[c.team].ta++;
  addGrit(s, c.team, 0.12);
  ev(s, { k: 'lift', p: c.id, p2: v.id, t: c.team, x: v.x, y: v.y });
  style(s, c.team, STY.TAKE, c.id);
}

function makeLoose(s: S, vx: number, vy: number, vz: number) {
  const b = s.ball;
  if (b.owner >= 0) {
    const o = s.P[b.owner];
    o.charge = 0;
    o.aiCharge = 0;
  }
  b.owner = -1;
  b.mode = BM.LOOSE;
  b.vx = vx;
  b.vy = vy;
  b.vz = vz;
  b.life = 0;
  b.hot = false;
  // (whoever digs it out, nobody passed it to him)
  b.assist = -1;
  for (let t = 0; t < 2; t++) {
    if (!s.cfg.human[t] || !s.cfg.autoSwitch || lone(s, t) >= 0) continue;
    const n = nearestMate(s, t, b.x + vx * 0.3, b.y + vy * 0.3);
    if (n) become(s, t, n.id);
  }
}

/** The defence got a piece of it: back-court and 8-second counts start over. */
function defTouch(s: S) {
  s.crossed = false;
  s.eight = EIGHT;
}

const sayOf = (s: S) => (s.say ??= { mine: 0, help: -1, t: 0, call: 0, pick: false });

/** JUST YOU: "I've got ball!" He takes the man with it and whoever had that man takes his. Already on him: "help!", and the
 *  nearest of them comes over. */
function shout(s: S, t: number, me: P) {
  const b = s.ball;
  const c = b.owner >= 0 ? s.P[b.owner] : null;
  if (!c || c.team === t || c.gk) return;
  const say = sayOf(s);
  if (me.mark !== c.id) {
    for (const p of s.P) if (p.team === t && p !== me && p.mark === c.id) p.mark = me.mark;
    me.mark = c.id;
    say.mine = 4;
    ev(s, { k: 'swap', p: me.id, p2: c.id, t });
    return;
  }
  if (say.t > 0) return;
  const m = nearestMate(s, t, c.x, c.y, me.id);
  if (!m) return;
  say.help = m.id;
  say.t = 2.4;
  s.slide[t] = m.id;
  ev(s, { k: 'help', p: me.id, p2: m.id, t });
}

function switchCtrl(s: S, t: number, mx = 0, my = 0) {
  const you = lone(s, t);
  if (you >= 0) {
    shout(s, t, s.P[you]);
    return;
  }
  s.kept[t] = 1.5;
  const b = s.ball;
  const cur = s.P[s.ctrl[t]];
  // stick held: hop to the man that way (from the current one), like a right-stick switch
  if (Math.hypot(mx, my) > 0.55) {
    const sa = Math.atan2(my, mx);
    let best: P | null = null;
    let bs = 1e9;
    for (const m of s.P) {
      if (m.team !== t || m.id === cur.id || m.gk || !able(m)) continue;
      const ad = Math.abs(angDiff(Math.atan2(m.y - cur.y, m.x - cur.x), sa));
      if (ad > 1.1) continue;
      const sc = ad * 22 + dist(m, cur);
      if (sc < bs) {
        bs = sc;
        best = m;
      }
    }
    if (best) {
      become(s, t, best.id);
      return;
    }
  }
  const n = nearestMate(s, t, b.x, b.y, s.ctrl[t]);
  if (n) become(s, t, n.id);
}

// ---------------------------------------------------------------- actions

/** Who a pass thrown right now would go to, given where the stick is pointing. */
export function passTarget(s: S, p: P, mx: number, my: number, keep = -1): P | null {
  const dir = dirOf(p.team);
  const stick = Math.hypot(mx, my) > 0.3;
  const sa = Math.atan2(my, mx);
  let tgt: P | null = null;
  let bs = -1e9;
  for (const m of s.P) {
    if (m.team !== p.team || m.id === p.id || !able(m)) continue;
    if (m.gk && (dir * p.x > -20 || !stick)) continue;
    const d = dist(m, p);
    let sc: number;
    if (stick) {
      const ad = Math.abs(angDiff(Math.atan2(m.y - p.y, m.x - p.x), sa));
      sc = -ad * 2.4 - d * 0.012;
      if (ad > 1.4) sc -= 3;
      // (as good as level with somebody it could go to, never the one it can't)
      if (tooFarBack(s, m)) sc -= 0.9;
    } else {
      const open = Math.min(nearestOpp(s, m, p.team).d, 10);
      sc = open * 0.1 + dir * (m.x - p.x) * 0.012 - d * 0.012;
      if (s.crossed && dir * m.x < 1) sc -= 5;
    }
    // he's got his hands full setting you a pick
    if (m.set) sc -= stick ? 0.3 : 0.9;
    // hysteresis: the target already shown holds unless another is clearly better
    if (m.id === keep) sc += stick ? 0.45 : 0.6;
    if (sc > bs) {
      bs = sc;
      tgt = m;
    }
  }
  return tgt;
}

function doPass(s: S, p: P, toId: number, mx: number, my: number) {
  const b = s.ball;
  if (b.owner !== p.id) return;
  const tgt: P | null = toId >= 0 ? s.P[toId] : passTarget(s, p, mx, my);
  if (!tgt) return;
  const dime = p.tr === 'playmaker';
  const speed = (58 + p.a.stk * 0.22 + (dime ? 8 : 0)) * mod(s, p.team).pass;
  let d = dist(tgt, p);
  let T = d / speed;
  let ax = tgt.x + tgt.vx * T * 0.9;
  let ay = tgt.y + tgt.vy * T * 0.9;
  d = Math.hypot(ax - p.x, ay - p.y) || 1;
  T = d / speed;
  // a man sitting in the middle of a long lane gets it floated over his stick: slower, but out of reach up top
  const lob = d > 22 && laneBlocked(s, p, ax, ay, d);
  let sp = speed;
  if (lob) {
    T = Math.max(d / (speed * 0.66), 0.9);
    ax = tgt.x + tgt.vx * T * 0.9;
    ay = tgt.y + tgt.vy * T * 0.9;
    d = Math.hypot(ax - p.x, ay - p.y) || 1;
    T = Math.max(d / (speed * 0.66), 0.9);
    sp = d / T;
  }
  const press = nearestOpp(s, p, p.team).d < 3.5 ? 1 : 0;
  const err = (rnd(s) - 0.5) * ((100 - p.a.stk) * 0.0016 + press * 0.05) * (dime ? 0.45 : 1) * mod(s, p.team).aim;
  const an = Math.atan2(ay - p.y, ax - p.x) + err;
  b.owner = -1;
  b.mode = BM.PASS;
  b.x = p.x + Math.cos(an) * 1.6;
  b.y = p.y + Math.sin(an) * 1.6;
  b.z = 5;
  b.vx = Math.cos(an) * sp;
  b.vy = Math.sin(an) * sp;
  b.vz = 16 * (s.cfg.house?.grav ?? 1) * T - 0.5 / Math.max(T, 0.05);
  b.tgt = tgt.id;
  b.from = p.id;
  b.fromTeam = p.team;
  b.life = 0;
  b.eta = T;
  b.miss = 0;
  b.assist = p.id;
  b.lastTouch = p.id;
  p.charge = 0;
  p.aiCharge = 0;
  p.face = an;
  tgt.qsT = 0;
  s.snap[p.team] = 0;
  // JUST YOU: put one in a man's shooting pocket and he'll hit it first time
  if (lone(s, p.team) === p.id && !tgt.gk) tgt.qs = true;
  if (!tgt.gk) take(s, p.team, tgt.id);
  ev(s, { k: 'pass', p: p.id, p2: tgt.id, v: lob ? 1 : 0 });
  // one going in to a man who might shoot: whoever's defending gets over there with it, not once it's too late
  if (dirOf(p.team) * ax > 40) hop(s, 1 - p.team, { x: ax, y: ay });
}

/** True when a defender stands in the middle third of the lane from p to (ax, ay), where a lob clears him. */
function laneBlocked(s: S, p: P, ax: number, ay: number, d: number) {
  const ux = (ax - p.x) / d;
  const uy = (ay - p.y) / d;
  for (const o of s.P) {
    if (o.team === p.team || o.gk || !able(o)) continue;
    const t = (o.x - p.x) * ux + (o.y - p.y) * uy;
    if (t < d * 0.32 || t > d * 0.68) continue;
    if (Math.abs((o.y - p.y) * ux - (o.x - p.x) * uy) < 3.4) return true;
  }
  return false;
}

/** A quick tap of shoot sells a shot: the goalie bites toward the aim side and a close defender may lunge. */
function pumpFake(s: S, p: P, aimY: number) {
  p.charge = 0;
  p.aiCharge = 0;
  p.cdCheck = 0.9;
  const t = p.team;
  const g = goalieOf(s, 1 - t);
  const side = Number.isFinite(aimY) && Math.abs(aimY) > 0.15 ? Math.sign(aimY) : rnd(s) < 0.5 ? -1 : 1;
  const d = dist(p, g);
  let bit = false;
  if (able(g) && d < 45) {
    bit = d < 30;
    // closer shooters sell it harder
    const k = clamp(1.4 - d / 40, 0.4, 1);
    g.y = clamp(g.y + side * 1.7 * k, -GOAL_HALF, GOAL_HALF);
    g.vy = side * 9 * k;
    g.st = PS.STAGGER;
    g.stT = 0.32 + 0.12 * k;
  }
  for (const o of s.P) {
    if (o.team === t || o.gk || !able(o) || o.st !== PS.FREE) continue;
    if (dist(o, p) < 5.5 && rnd(s) < 0.4) {
      o.st = PS.STAGGER;
      o.stT = 0.35;
      o.vx *= 0.4;
      o.vy *= 0.4;
      bit = true;
    }
  }
  ev(s, { k: 'fake', p: p.id, t, x: p.x, y: p.y });
  if (bit) style(s, t, STY.FAKE, p.id);
}

/** Score effects: a CPU crew down late throws everyone forward; one ahead late shuts the door. */
function cpuTactics(s: S, t: number) {
  const late = s.q > 4 || (s.q === 4 && s.clock < s.cfg.qLen * 0.45);
  const diff = s.score[t] - s.score[1 - t];
  let d = 0;
  let o = 0;
  if (late && diff < 0) {
    d = 1;
    o = 1;
  } else if (late && diff > 0) d = -1;
  else if (diff <= -3) o = 1;
  const c = s.tac[t];
  if (c.d !== d || c.o !== o) {
    s.tac[t] = { d, o };
    ev(s, { k: 'tactic', t, v: d, s: String(o) });
  }
}

/** Goalie pressure at which he is RATTLED. */
export const RATTLED = 0.55;

/** What a shaken goalie gives up to the shooting team (left out of the AI's shot judgement, so it doesn't start chucking from bad spots). */
export function rattleBonus(s: S, t: number): number {
  return (s.rat?.[1 - t] ?? 0) * 0.1;
}

function doShot(s: S, p: P, charge: number, aimY: number, qs: boolean, aimZ = NaN, snap = false) {
  const air = p.st === PS.LEAP;
  const b = s.ball;
  if (b.owner !== p.id) return;
  const up = lifter(s, p);
  if (up) return liftStick(s, up, p);
  const t = p.team;
  const dir = dirOf(t);
  const gx = dir * GOAL_X;
  const front = dir * (gx - p.x);
  p.charge = 0;
  p.aiCharge = 0;
  p.qs = false;
  const grit = s.gritT[t] > 0;
  const rage = grit && s.rage[t] > 0;
  let speed = 72 + p.a.pow * 0.34 + Math.min(charge, 1) * 22 + (rage ? 22 : grit ? 14 : 0) + (p.tr === 'cannon' ? 10 : 0) + mod(s, t).pow;
  if (front < 1) {
    // from behind the goal line it's just a dump in front
    const an = Math.atan2(-p.y, gx - dir * 8 - p.x);
    b.x = p.x;
    b.y = p.y;
    b.z = 5;
    b.lastTouch = p.id;
    makeLoose(s, Math.cos(an) * 35, Math.sin(an) * 35, 6);
    b.noPick = p.id;
    b.noPickT = 0.3;
    return;
  }
  // off his feet with no aim given he just throws it across himself, the way he's flying
  const ty = (Number.isNaN(aimY) ? (air ? Math.sign(p.vy || 1) * 0.6 : bestAim(s, p) * 0.7) : clamp(aimY, -1, 1)) * GOAL_HALF * AIM_REACH;
  const d = Math.hypot(gx - p.x, p.y);
  // behind the back: a quick flick while carrying away from the net, without turning round.
  // Less on it and harder to place, but the goalie reads it late.
  const btb = !air && !qs && charge < BTB_MAX && awayFromNet(p) && front > 4 && d < 42;
  if (btb) speed *= 0.88;
  // a human who picks a corner (high or low, off the goalie) earns a little for it
  // a one-timer off a DIME pass goes in more
  const dime = qs && b.assist >= 0 && b.assist !== p.id && s.P[b.assist]?.tr === 'playmaker' && s.P[b.assist].team === t;
  // a penalty shot at a human goalie: he can cheat to a side with the stick; guess right and he's there
  const lean = s.ps?.live && s.cfg.human[1 - t] ? s.prev[1 - t].my : 0;
  const guess = Math.abs(lean) > 0.45 && Math.abs(ty) > 0.6 ? (Math.sign(lean) === Math.sign(ty) ? -0.08 : 0.1) : 0;
  // in alone on a goalie somebody's steering: he read it or he didn't
  const du = s.du && s.du.p === p.id && steered(s, 1 - t) ? s.du : null;
  const read = du && du.rd && Math.abs(ty) > 0.4 ? (du.rd === Math.sign(ty) ? 1 : -1) : 0;
  s.du = null;
  const base = air ? leapProb(s, p, ty, leapU(p)) + (qs ? 0.13 : 0) : shotProb(s, p, charge, ty, qs);
  const perfect = !air && isPerfect(p, charge);
  // one he's dug out himself and put straight back: no one-timer, for all that it goes off like one
  const dug = snap && b.assist < 0;
  const look = (read > 0 ? base * 0.16 : read < 0 ? Math.max(base, 0.45) + 0.12 : guess + base) + (Number.isFinite(aimZ) ? 0.04 * Math.abs(clamp(aimZ, -1, 1)) : 0) + (dime ? 0.05 : 0) + (snap ? 0.05 : 0) + rattleBonus(s, t) + (btb ? 0.07 : 0);
  // a minute of Rapid Fire has to be about your thumbs, not the dice; in the air it's all in when he lets go
  const fair = !!s.cfg.rapid && t === 0;
  const pg = fair ? sharp(look) : air || read ? look : shotWorth(s, p, look, charge, d, qs && !snap);
  let wide = shotWide(s, p, charge, d);
  if (btb) wide += 0.08;
  // from right on top of it he has to hit the cage; late, with the floor coming up, less so
  if (air) wide = leapU(p) > 0.8 ? 0.16 : 0.05;
  if (read > 0) wide = Math.min(wide, 0.05);
  wide = clamp(wide, 0.03, 0.55);
  let out: number;
  let tyy = ty;
  if (fair) wide *= perfect || qs || air ? 0.35 : 0.8;
  const rz = rnd(s);
  let tz = Number.isFinite(aimZ) ? clamp(aimHeight(aimZ) + (rz - 0.5) * 0.7, 0.4, GOAL_H - 0.4) : 0.6 + rz * (GOAL_H - 1.1);
  if (s.cfg.drill && t === 0) out = OUT.GOAL;
  else if (read > 0 && s.cfg.drill?.sure) out = OUT.CATCH;
  else if (rnd(s) < wide) {
    out = OUT.WIDE;
    if (rnd(s) < 0.3) tz = GOAL_H + 1 + rnd(s) * 3;
    else tyy = (ty >= 0 ? 1 : -1) * (GOAL_HALF + 0.9 + rnd(s) * 2.5);
  } else if (rnd(s) < pg) out = OUT.GOAL;
  else {
    const r = rnd(s);
    if (r < 0.1) {
      out = OUT.POST;
      tyy = (ty >= 0 ? 1 : -1) * GOAL_HALF;
      // (nobody holds on to a beach ball)
    } else out = (r < 0.55 && (s.cfg.house?.ball ?? 1) < 1.5) || read > 0 ? OUT.CATCH : OUT.REBOUND;
    if (read > 0) out = OUT.CATCH;
  }
  b.fs = false;
  if (out === OUT.GOAL && s.fr[1 - t] < mod(s, 1 - t).free && !s.so) {
    // BRICKED UP: that was in, until it wasn't
    s.fr[1 - t]++;
    b.fs = true;
    out = OUT.CATCH;
  }
  b.far = d > DEEP_AT;
  const z0 = air ? 3.4 + leapZ(p) : 5.2;
  // the release point is out front, or for a behind-the-back over the far shoulder
  const rel = btb ? Math.atan2(tyy - p.y, gx - p.x) : p.face;
  const ox = p.x + Math.cos(rel) * 1.2;
  const oy = p.y + Math.sin(rel) * 1.2;
  const dx = gx - ox;
  const dy = tyy - oy;
  const dl = Math.hypot(dx, dy) || 1;
  const T = dl / speed;
  b.owner = -1;
  b.mode = BM.SHOT;
  b.x = ox;
  b.y = oy;
  b.z = z0;
  b.vx = (dx / dl) * speed;
  b.vy = (dy / dl) * speed;
  b.vz = (tz - z0) / T;
  b.from = p.id;
  b.fromTeam = t;
  b.life = 0;
  b.eta = T;
  b.miss = 0;
  b.out = out;
  b.ty = tyy;
  b.tz = tz;
  b.lastTouch = p.id;
  b.hot = grit;
  b.btb = btb;
  b.air = air;
  b.oop = air && qs;
  b.qs = qs;
  b.full = charge >= 0.78;
  if (!btb && !air) p.face = Math.atan2(dy, dx);
  s.stats[p.id].sh++;
  s.ts[t].shots++;
  if (out !== OUT.WIDE) {
    // pressure: shots on him in a hurry shake a goalie; one he gloves settles him a little
    const r0 = s.rat[1 - t];
    s.rat[1 - t] = Math.min(1, r0 + (out === OUT.CATCH ? 0.16 : 0.3) + (d < 16 ? 0.06 : 0));
    if (r0 < RATTLED && s.rat[1 - t] >= RATTLED) ev(s, { k: 'rattled', t: 1 - t, p: goalieOf(s, 1 - t).id });
  }
  const g = goalieOf(s, 1 - t);
  if (g.st === PS.FREE || g.st === PS.SAVE) {
    g.st = PS.SAVE;
    g.stT = T + 0.35;
    if (out === OUT.GOAL) {
      g.saveY = clamp(tyy - Math.sign(tyy - g.y || 1) * 1.6, -GOAL_HALF, GOAL_HALF);
      g.saveK = 6;
    } else if (out === OUT.WIDE) {
      g.saveY = clamp(tyy, -GOAL_HALF, GOAL_HALF);
      g.saveK = 8;
    } else {
      g.saveY = clamp(tyy, -GOAL_HALF, GOAL_HALF) * (out === OUT.POST ? 0.6 : 1);
      g.saveK = Math.max(10, 3.2 / Math.max(T, 0.05));
    }
  }
  if (perfect) addGrit(s, t, 0.02);
  if (btb) style(s, t, STY.BTB, p.id);
  if (air) style(s, t, STY.AIR, p.id);
  if (qs && !dug) style(s, t, STY.QS, p.id);
  if (dime) style(s, t, STY.DIME, b.assist);
  // which trait (if any) helped, so the presentation can call it out
  const tf = p.tr === 'sniper' && perfect ? ' tr' : p.tr === 'cannon' && charge >= 0.6 ? ' tr' : p.tr === 'clutch' && clutchOn(s) ? ' tr' : '';
  ev(s, { k: 'shot', p: p.id, t, v: charge, s: (dug ? ' dug' : (perfect ? 'perfect' : '') + (qs ? ' qs' : '') + (snap ? ' snap' : '')) + tf + (dime ? ' dime' : '') + (btb ? ' btb' : '') + (air ? ' air' : '') + (read > 0 ? ' read' : read < 0 ? ' fooled' : ''), ...(dime ? { p2: b.assist } : {}) });
}

/** A quick release (under this much charge) while running away from the net goes behind the back. */
const BTB_MAX = 0.6;

/** Carrying away from the goal he attacks: moving, and mostly heading the wrong way. */
function awayFromNet(p: P) {
  const sp = Math.hypot(p.vx, p.vy);
  if (sp < 9) return false;
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X - p.x;
  const gy = -p.y;
  return (p.vx * gx + p.vy * gy) / (sp * (Math.hypot(gx, gy) || 1)) < -0.42;
}

/** SMOKED: whoever's nearest and close enough to do something about it is sat on the floor instead. */
function smoked(s: S, p: P) {
  let v: P | null = null;
  let d = 5.8;
  for (const o of s.P) {
    if (o.team === p.team || o.gk || !(o.st === PS.FREE || o.st === PS.CHECK || o.st === PS.HIT || o.st === PS.STAGGER)) continue;
    const q = dist(o, p);
    if (q < d) {
      v = o;
      d = q;
    }
  }
  if (!v) return;
  v.st = PS.DOWN;
  v.stT = 1 + rnd(s) * 0.3;
  v.vx = p.vx * 0.2;
  v.vy = p.vy * 0.2;
  v.charge = v.aiCharge = 0;
  addGrit(s, p.team, 0.07 + mod(s, p.team).ankles);
  ev(s, { k: 'ankles', p: p.id, p2: v.id, s: 'smoke', x: v.x, y: v.y });
  perk(s, p.team, 'smoked', v.id);
  style(s, p.team, STY.ANKLES, p.id);
}

/** DOMINOES: he's on his way across the floor, and there's one of his own stood in it. */
function domino(s: S, v: P) {
  const [by, n] = v.dom!;
  if (Math.hypot(v.vx, v.vy) < 6) {
    v.dom = undefined;
    return;
  }
  const h = s.P[by];
  for (const o of s.P) {
    if (o === v || o.team !== v.team || o.gk || o.st === PS.DOWN || o.st === PS.BOX || o.st === PS.LEAP || dist(o, v) > 4.4) continue;
    o.st = PS.DOWN;
    o.stT = 1.5 + rnd(s) * 0.5;
    o.charge = o.aiCharge = 0;
    const [dx, dy, V] = sentAt(s, o, Math.atan2(v.vy, v.vx), 20);
    o.vx = dx * V;
    o.vy = dy * V;
    o.dom = [by, n + 1];
    v.vx *= 0.4;
    v.vy *= 0.4;
    v.dom = undefined;
    if (s.ball.owner === o.id) {
      s.ball.z = 3.5;
      makeLoose(s, dx * 9, dy * 9, 8);
      s.ball.noPick = o.id;
      s.ball.noPickT = 0.6;
      s.ball.lastTouch = by;
    }
    s.stats[by].hit++;
    s.ts[h.team].hits++;
    addGrit(s, h.team, 0.06);
    perk(s, h.team, 'dominoes', o.id, n + 1);
    ev(s, { k: 'hit', p: by, p2: o.id, v: 1, s: 'domino', x: o.x, y: o.y });
    return;
  }
}

/** Which way a man goes when he's been hit this way with DOMINOES on: into the next one along, if there's anybody near the line of it. */
function sentAt(s: S, v: P, a: number, V: number): [number, number, number] {
  let to: P | null = null;
  let bd = 26;
  for (const o of s.P) {
    if (o === v || o.team !== v.team || o.gk || o.st === PS.DOWN || o.st === PS.BOX || o.st === PS.LEAP) continue;
    const d = dist(o, v);
    if (d < bd && Math.abs(angDiff(Math.atan2(o.y - v.y, o.x - v.x), a)) < 1.4) {
      to = o;
      bd = d;
    }
  }
  // (he loses a twentieth of it a tick: three times as fast as it's far gets him there)
  if (to) return [(to.x - v.x) / (bd || 1), (to.y - v.y) / (bd || 1), clamp(bd * 3.6, V, 84)];
  return [Math.cos(a), Math.sin(a), V];
}

function startDodge(s: S, p: P, mx: number, my: number) {
  let dx = mx;
  let dy = my;
  const m = Math.hypot(dx, dy);
  if (m < 0.2) {
    dx = Math.cos(p.face);
    dy = Math.sin(p.face);
  } else {
    dx /= m;
    dy /= m;
  }
  let sp = (14.5 + p.a.spd * 0.085) * 1.6;
  let wall = false;
  // WALL SPIN: with the ball, tight to the boards and moving, he rolls off them and away along the wall
  if (s.ball.owner === p.id && boardDist(p) < 4.2 && Math.hypot(p.vx, p.vy) > 9) {
    const [nx, ny] = boardNormal(p);
    // along the boards, whichever way he was already headed, kicked a touch off them
    let tx = -ny;
    let ty = nx;
    if (tx * p.vx + ty * p.vy < 0) {
      tx = -tx;
      ty = -ty;
    }
    const ex = tx * 0.88 + nx * 0.47;
    const ey = ty * 0.88 + ny * 0.47;
    const em = Math.hypot(ex, ey) || 1;
    dx = ex / em;
    dy = ey / em;
    sp *= 1.18;
    wall = true;
  }
  p.vx = dx * sp;
  p.vy = dy * sp;
  p.st = PS.DODGE;
  p.stT = wall ? 0.52 : 0.4;
  const M = mod(s, p.team);
  p.cdDodge = 0.85 * M.dodge;
  if (M.ghost) p.gho = 0.4 + M.ghost;
  if (M.smoke && s.ball.owner === p.id) smoked(s, p);
  if (wall && M.wall) {
    p.bst = M.wall;
    perk(s, p.team, 'wallrat', p.id);
  }
  p.stam = Math.max(0, p.stam - (wall ? 0.14 : 0.2));
  p.charge = 0;
  p.aiCharge = 0;
  ev(s, { k: 'dodge', p: p.id, s: wall ? 'wall' : undefined });
  if (wall) style(s, p.team, STY.WALL, p.id);
  if (wall) {
    addGrit(s, p.team, 0.05);
    // anyone pinning him there is spun off
    for (const o of s.P) {
      if (o.team === p.team || o.gk || o.st === PS.BOX || dist(o, p) > 4.2) continue;
      if (o.st === PS.FREE || o.st === PS.CHECK) {
        o.st = PS.STAGGER;
        o.stT = 0.45;
        o.vx *= 0.4;
        o.vy *= 0.4;
      }
    }
  }
  // anyone caught lunging gets left behind
  for (const o of s.P) {
    if (o.team === p.team || o.gk) continue;
    if ((o.st === PS.CHECK || o.st === PS.HIT) && dist(o, p) < 5) {
      o.st = PS.STAGGER;
      o.stT = 0.8;
      o.vx *= 0.3;
      o.vy *= 0.3;
      addGrit(s, p.team, 0.07);
      if (M.ankles) {
        addGrit(s, p.team, M.ankles);
        perk(s, p.team, 'ankletax', p.id);
      }
      ev(s, { k: 'ankles', p: p.id, p2: o.id, x: o.x, y: o.y });
      if (s.ball.owner === p.id) style(s, p.team, STY.ANKLES, p.id);
    }
  }
}

/**
 * Off his feet: across the mouth of the goal over the crease, ball in his stick, until he lets it go or the floor
 * arrives. `my` picks which way he goes across; `oop` means the ball's still on its way to him.
 */
function startLeap(s: S, p: P, my: number, oop = false) {
  const dir = dirOf(p.team);
  const gx = dir * GOAL_X;
  const side = Number.isFinite(my) && Math.abs(my) > 0.4 ? Math.sign(my) : Math.abs(p.vy) > 3.5 ? Math.sign(p.vy) : p.y > 0 ? -1 : 1;
  // (from nearer in than that he goes straight across)
  const lx = dir * Math.max(0.5, dir * (gx - p.x) - LEAP_LAND);
  const ly = side * 2.5 - p.y;
  const d = Math.hypot(lx, ly) || 1;
  p.air = leapAir(s);
  const v = clamp(d / (LEAP_T * p.air), 12, p.air > 1 ? 36 : 27);
  p.vx = (lx / d) * v;
  p.vy = (ly / d) * v;
  p.face = Math.atan2(p.vy, p.vx);
  p.st = PS.LEAP;
  p.stT = LEAP_T * p.air;
  p.resolved = false;
  p.charge = 0;
  p.stam = Math.max(0, p.stam - 0.2);
  p.cdDodge = Math.max(p.cdDodge, 0.5);
  bigChance(s, p, LEAP_T * p.air * 0.56);
  s.lp[p.team]++;
  ev(s, { k: 'leap', p: p.id, t: p.team, v: oop ? 1 : 0 });
}

/** One man in on a goalie with `len` seconds till it leaves his stick. */
function bigChance(s: S, p: P, len: number) {
  const g = 1 - p.team;
  const him = steered(s, g);
  const lvl = lvlOf(s, him ? p.team : g);
  const y = s.cfg.human[p.team] && s.ctrl[p.team] === p.id ? 0 : Math.sign(p.aiAim) || 1;
  // the better they are the longer they hold their nerve, and a goalie who's seen this move waits on it
  const wait = rung([0.22, 0.32, 0.42, 0.5], lvl) + (him ? 0 : Math.min(0.2, s.lp[p.team] * 0.03));
  const my = s.prev[g].my;
  s.du = { p: p.id, y, at: len * wait, rd: 0, t: 0, len, held: Math.abs(my) > 0.4 ? Math.sign(my) : 0 };
  if (him) ev(s, { k: 'chance', p: p.id, t: p.team, v: len });
}

/** The read: a goalie somebody's steering goes where the stick says; the CPU's picks a side when it can't wait any longer. */
function duelTick(s: S, inp: [Input, Input]) {
  const d = s.du;
  if (!d) return;
  const a = s.P[d.p];
  const b = s.ball;
  const his = b.owner === a.id || (b.mode === BM.PASS && b.tgt === a.id);
  if (!his || !(a.st === PS.LEAP || a.charge > 0 || a.aiCharge > 0) || s.phase !== PH.PLAY) {
    s.du = null;
    return;
  }
  d.t += DT;
  const gt = 1 - a.team;
  const g = goalieOf(s, gt);
  if (g.st !== PS.FREE && g.st !== PS.SAVE) return;
  if (steered(s, gt)) {
    const my = inp[gt].my;
    // held over from steering a runner doesn't count as a guess: it has to come back or change, or still be there
    // a beat after the shooter has shown his hand
    if (Math.abs(my) < 0.35 || Math.sign(my) !== d.held) d.held = 0;
    if (Math.abs(my) > 0.5 && (!d.held || d.t > d.at + 0.12) && Math.sign(my) !== d.rd) {
      const first = d.rd === 0;
      d.rd = Math.sign(my);
      // going before he shows it lets a good one change his mind
      if (first && d.t < d.at && d.y === d.rd && !s.cfg.human[a.team] && rnd(s) < rung([0.15, 0.4, 0.65, 0.8], lvlOf(s, a.team))) {
        d.y = -d.y;
        a.aiAim = -a.aiAim;
      }
      ev(s, { k: 'read', p: g.id, t: gt, v: d.rd });
    }
  } else if (!d.rd && d.t >= d.at) {
    // most follow the way he's flying; a few sit still and make him beat them
    const way = Math.sign(a.st === PS.LEAP ? a.vy : a.vy || a.y) || 1;
    const lvl = lvlOf(s, gt);
    d.rd = rnd(s) < 0.1 + lvl * 0.05 ? 0.2 * way : rnd(s) < 0.64 ? way : -way;
    ev(s, { k: 'read', p: g.id, t: gt, v: d.rd });
  }
  if (d.rd) {
    g.st = PS.SAVE;
    g.stT = 0.3;
    g.saveY = d.rd * 1.95;
    g.saveK = 9;
  }
}

/** Coming down off a dive, whatever else is going on. */
function falling(s: S, p: P) {
  p.stT -= DT;
  p.vx *= 0.996;
  p.vy *= 0.996;
  if (p.stT > 0) return;
  if (s.ball.owner === p.id) {
    // still had it when the floor arrived
    s.ball.x = p.x;
    s.ball.y = p.y;
    s.ball.z = 1;
    makeLoose(s, p.vx * 0.4, p.vy * 0.4, 5);
    s.ball.noPick = p.id;
    s.ball.noPickT = 0.5;
  }
  p.st = PS.DOWN;
  p.stT = 0.55;
  p.vx *= 0.55;
  p.vy *= 0.55;
  ev(s, { k: 'land', p: p.id, x: p.x, y: p.y });
}

function startHit(s: S, p: P) {
  // aim assist toward the carrier / nearest legal target in front
  const b = s.ball;
  let tgt: P | null = null;
  let bd = 10;
  for (const o of s.P) {
    if (o.team === p.team || !able(o) || o.gk) continue;
    const d = dist(o, p);
    if (d > bd) continue;
    const ad = Math.abs(angDiff(Math.atan2(o.y - p.y, o.x - p.x), p.face));
    if (ad > 1.0 && d > 3.5) continue;
    if (o.id === b.owner || !tgt) {
      tgt = o;
      bd = o.id === b.owner ? d - 4 : d;
    }
  }
  if (tgt) p.face = Math.atan2(tgt.y - p.y, tgt.x - p.x);
  const sp = Math.hypot(p.vx, p.vy);
  const ns = Math.min(31, Math.max(sp, 12) + 13);
  p.vx = Math.cos(p.face) * ns;
  p.vy = Math.sin(p.face) * ns;
  p.st = PS.HIT;
  p.lay = false;
  p.stT = 0.34;
  p.resolved = false;
  p.cdHit = 0.95;
  p.stam = Math.max(0, p.stam - 0.14);
  ev(s, { k: 'lunge', p: p.id });
}

function startLay(s: S, p: P, l: { x: number; y: number; c: P }) {
  // square up to the shooter and slide across his line, carrying a little of what he had
  p.face = Math.atan2(l.c.y - p.y, l.c.x - p.x);
  const dx = l.x - p.x;
  const dy = l.y - p.y;
  const d = Math.hypot(dx, dy);
  const k = d > 0.4 ? Math.min(19, 7 + d * 2.4) / d : 0;
  p.vx = p.vx * 0.3 + dx * k;
  p.vy = p.vy * 0.3 + dy * k;
  p.st = PS.HIT;
  p.lay = true;
  p.stT = 0.8;
  p.resolved = true;
  p.cdHit = 1.3;
  p.stam = Math.max(0, p.stam - 0.1);
  ev(s, { k: 'layout', p: p.id, t: p.team });
}

/**
 * In alone: he has it, past the middle and moving at the net, and no runner of theirs is level with him or ahead
 * anywhere near his line in. Used for the breakaway call and for penalty shots.
 */
export function clearChance(s: S, c: P, minV = 14): boolean {
  if (s.ball.owner !== c.id || c.gk || s.phase !== PH.PLAY) return false;
  const dir = dirOf(c.team);
  const front = dir * (dir * GOAL_X - c.x);
  if (front < 14 || front > 75 || dir * c.vx < minV) return false;
  for (const o of s.P) {
    if (o.team === c.team || o.gk || o.st === PS.BOX || o.st === PS.DOWN) continue;
    const ahead = dir * (o.x - c.x);
    const ly = c.y * (1 - Math.max(0, Math.min(1, ahead / front)));
    if (ahead > -2.5 && Math.abs(o.y - ly) < 13) return false;
  }
  return true;
}

/** A clean look at the goalie: close in, nobody on him and nobody in the road. */
function inAlone(s: S, c: P): boolean {
  const dir = dirOf(c.team);
  const front = dir * (dir * GOAL_X - c.x);
  if (front < 4 || Math.hypot(front, c.y) > 40) return false;
  return nearestOpp(s, c, c.team).d > 5 && laneOpen(s, c.x, c.y, dir * (GOAL_X - 3), 0, c.team) > 3.4;
}

function penalty(s: S, off: P, name: string, victim: P | null = null) {
  if (s.cfg.street) return false;
  if (victim && !off.gk && !s.ps && victim.st !== PS.BOX) {
    // fouled from behind on a clean look: no box, he gets a free run at the goalie instead
    s.ts[off.team].pen++;
    ev(s, { k: 'penalty', p: off.id, t: off.team, s: name, v: 2, p2: victim.id });
    // (JUST YOU: you take them)
    const you = victim.team ? -1 : lone(s, 0);
    s.ps = { p: you >= 0 ? you : victim.id, t: 0, shot: false, live: false };
    whistle(s, 'PENALTY SHOT', victim.team);
    s.pt = 2.4;
    return true;
  }
  let inBox = 0;
  for (const o of s.P) if (o.team === off.team && o.st === PS.BOX) inBox++;
  if (inBox >= 2 || off.gk) return false;
  s.ts[off.team].pen++;
  // slow whistle: if the side that was fouled still has it, play on; he goes to the box and they're a man up right away
  const adv = ballTeam(s) === 1 - off.team;
  ev(s, { k: 'penalty', p: off.id, t: off.team, s: name, v: adv ? 1 : 0 });
  if (adv) {
    toBox(s, off);
    return true;
  }
  whistle(s, 'PENALTY', 1 - off.team, off);
  return true;
}

function resolveHit(s: S, h: P, v: P) {
  const b = s.ball;
  const vHas = b.owner === v.id;
  const alone = vHas && clearChance(s, v, 8);
  // fair game: the carrier, anyone battling for a loose ball, a man who just let it go, or the one it's coming to
  const legal =
    vHas || (b.mode !== BM.HELD && dist(v, b) < 10) || (b.lastTouch === v.id && b.life < 0.8 && b.mode !== BM.HELD) || (b.mode === BM.PASS && b.tgt === v.id);
  const rel = Math.hypot(h.vx - v.vx, h.vy - v.vy);
  const gh = s.gritT[h.team] > 0;
  const gv = s.gritT[v.team] > 0;
  let force = (h.a.tgh - v.a.tgh) * 0.9 + rel * 1.6 + rnd(s) * 30 + (gh ? (s.rage[h.team] ? 55 : 40) : 0) - (gv ? (s.rage[v.team] ? 55 : 30) : 0);
  if (v.charge > 0) force += 10;
  if (v.st === PS.STAGGER) force += 15;
  if (v.st === PS.LEAP) force += 34;
  if (h.tr === 'enforcer') force += 14;
  if (v.tr === 'enforcer') force -= 12;
  force += (s.cfg.checkBias[h.team] + 0.04 * lift(s, h.team)) * 60;
  if (s.cfg.house?.bump) force += 62;
  const M = mod(s, h.team);
  force += M.hit;
  const big = force > 54 || M.bully > 0;
  // hard enough to take him off his feet, and now and then right over
  const sky = big && force > 92 ? (force > 107 ? 3 : 2) : 0;
  const nb = boardDist(v) < 5.5;
  const hx = Math.cos(h.face);
  const hy = Math.sin(h.face);
  const behind = Math.cos(v.face) * hx + Math.sin(v.face) * hy > 0.55;
  if (big && v.hot) {
    // a big enough hit takes the heat out of him
    v.hot = false;
    ev(s, { k: 'cooled', p: v.id, p2: h.id, t: v.team });
  }
  if (big) {
    v.st = PS.DOWN;
    v.stT = 0.95 + rnd(s) * 0.55 + (nb ? 0.3 : 0);
    if (sky) v.stT += 0.35 + (s.cfg.house?.moon ? 0.35 : 0);
    v.vx = hx * (sky ? 27 : 20);
    v.vy = hy * (sky ? 27 : 20);
    if (M.domino) {
      const [dx, dy, V] = sentAt(s, v, h.face, 24);
      v.vx = dx * V;
      v.vy = dy * V;
      v.dom = [h.id, 0];
    }
  } else {
    v.st = PS.STAGGER;
    v.stT = 0.45;
    v.vx += hx * 11;
    v.vy += hy * 11;
  }
  v.charge = 0;
  v.aiCharge = 0;
  if (vHas && (big || rnd(s) < 0.3 + (h.a.tgh - v.a.stk) * 0.004)) {
    b.x = v.x;
    b.y = v.y;
    b.z = 3.5;
    makeLoose(s, hx * 9 + (rnd(s) - 0.5) * 16, hy * 9 + (rnd(s) - 0.5) * 16, 7 + rnd(s) * 5);
    b.noPick = v.id;
    b.noPickT = 0.6;
    b.lastTouch = h.id;
    defTouch(s);
    s.stats[h.id].ta++;
    s.ts[h.team].ta++;
    if (M.finders && big) {
      setOwner(s, h.id);
      perk(s, h.team, 'finders', h.id);
    }
  }
  h.vx *= 0.25;
  h.vy *= 0.25;
  h.st = PS.FREE;
  h.stT = 0;
  if (big && M.run) {
    for (const o of s.P) if (o.team === h.team && !o.gk) o.gho = Math.max(o.gho, M.run);
    h.bst = Math.max(h.bst, M.run);
    perk(s, h.team, 'hitrun', h.id);
  }
  s.stats[h.id].hit++;
  s.ts[h.team].hits++;
  addGrit(s, h.team, big ? (nb ? 0.1 : 0.08) : 0.03);
  ev(s, { k: 'hit', p: h.id, p2: v.id, v: sky || (big ? 1 : 0), s: nb ? 'boards' : '', x: v.x, y: v.y });
  if (!legal) {
    if (rnd(s) < 0.5) penalty(s, h, 'INTERFERENCE');
  } else if (behind && nb && big) {
    if (rnd(s) < 0.4) penalty(s, h, 'BOARDING', alone ? v : null);
  } else if (behind && alone) {
    // run down from behind and flattened on a breakaway
    if (rnd(s) < (big ? 0.14 : 0.06)) penalty(s, h, 'HIT FROM BEHIND', v);
  }
}

/** Practice: this one's yours, and it lands if you time it. */
const sure = (s: S, p: P) => !!s.cfg.drill?.sure && p.team === 0;

function resolveCheck(s: S, c: P) {
  const b = s.ball;
  const M = mod(s, c.team);
  c.resolved = true;
  if (thumbed(s, c)) {
    // a man about to let go, or about to catch it: this one's going up under his stick, not at it (`lifter` sees to the rest)
    const v = b.owner >= 0 ? s.P[b.owner] : b.mode === BM.PASS ? s.P[b.tgt] : null;
    if (v && v.team !== c.team && dist(c, v) < LIFT_REACH + M.reach) {
      const left = b.owner < 0 ? b.eta - b.life : v.charge > 0 && v.aiCharge > 0 ? ((v.aiCharge - v.charge) * 0.8) / mod(s, v.team).charge : 9;
      if (left < LIFT - 0.1) return;
    }
  }
  if (b.owner >= 0 && s.P[b.owner].team !== c.team) {
    const v = s.P[b.owner];
    const d = dist(c, v);
    if (d < 4.8 + M.reach && !(v.gk && inCrease(v, -dirOf(v.team)))) {
      c.face = Math.atan2(v.y - c.y, v.x - c.x);
      if (v.st === PS.DODGE || v.st === PS.LEAP || v.gho > 0) {
        if (v.gho > 0 && v.st !== PS.DODGE) perk(s, v.team, 'ghost', v.id);
        ev(s, { k: 'whiff', p: c.id });
        return;
      }
      const behind = Math.cos(v.face) * Math.cos(c.face) + Math.sin(v.face) * Math.sin(c.face) > 0.6;
      const alone = behind && clearChance(s, v, 8);
      let pr = 0.16 + (c.a.def - v.a.stk) * 0.006;
      if (Math.hypot(v.vx, v.vy) > 22) pr += 0.07;
      if (v.charge > 0) pr += 0.16;
      // shielding: a carrier turned away keeps his body between the stick and the ball
      const fc = (Math.cos(v.face) * (c.x - v.x) + Math.sin(v.face) * (c.y - v.y)) / (d || 1);
      if (v.charge <= 0) pr += fc > 0.3 ? 0.05 : fc < -0.3 ? -0.08 : 0;
      if (s.gritT[c.team] > 0) pr += 0.2;
      if (s.gritT[v.team] > 0) pr -= s.rage[v.team] ? 0.3 : 0.12;
      if (c.tr === 'pest') pr += 0.07;
      pr += s.cfg.checkBias[c.team] + 0.04 * lift(s, c.team) + M.strip;
      if (s.cfg.human[c.team] && s.ctrl[c.team] === c.id) pr += 0.05;
      pr = clamp(pr, 0.04, 0.8);
      ev(s, { k: 'check', p: c.id, p2: v.id, x: v.x, y: v.y });
      if (rnd(s) < pr || sure(s, c)) {
        b.x = v.x;
        b.y = v.y;
        b.z = 4;
        const an = c.face + (rnd(s) - 0.5) * 2.2;
        v.charge = 0;
        v.aiCharge = 0;
        v.st = PS.STAGGER;
        v.stT = 0.3;
        makeLoose(s, Math.cos(an) * (8 + rnd(s) * 10), Math.sin(an) * (8 + rnd(s) * 10), 6 + rnd(s) * 5);
        b.noPick = v.id;
        b.noPickT = 0.55;
        b.lastTouch = c.id;
        defTouch(s);
        s.stats[c.id].ta++;
        s.ts[c.team].ta++;
        addGrit(s, c.team, 0.05);
        ev(s, { k: 'strip', p: c.id, p2: v.id, x: v.x, y: v.y });
        if (M.pocket) {
          setOwner(s, c.id);
          c.bst = Math.max(c.bst, M.pocket);
          c.gho = Math.max(c.gho, 1);
          perk(s, c.team, 'pickpocket', c.id);
        }
        style(s, c.team, STY.TAKE, c.id);
      }
      // hacking at a man in alone from behind is how you give up a penalty shot
      if (rnd(s) < (alone ? 0.035 : behind ? 0.03 : 0.004)) penalty(s, c, 'SLASHING', alone ? v : null);
      return;
    }
  }
  // nothing to check: swat a loose ball along
  if (b.mode === BM.LOOSE && dist(c, b) < 4.2 && b.z < 5) {
    b.vx += Math.cos(c.face) * 16;
    b.vy += Math.sin(c.face) * 16;
    b.vz += 3;
    b.lastTouch = c.id;
    ev(s, { k: 'check', p: c.id, x: b.x, y: b.y });
  } else ev(s, { k: 'whiff', p: c.id });
}

// ---------------------------------------------------------------- whistles

function toBox(s: S, pen: P) {
  pen.st = PS.BOX;
  pen.box = PEN_MINOR;
  pen.vx = pen.vy = 0;
  pen.x = (pen.team === 0 ? -9 : 9) + (pen.slot % 2) * (pen.team === 0 ? -4 : 4);
  pen.y = -HW - 3.5;
  pen.face = Math.PI / 2;
  if (s.ctrl[pen.team] === pen.id) switchCtrl(s, pen.team);
}

/**
 * Bank a finished scrap (the bout itself is a presentation-side mini-game).
 * Both men sit (offsetting, so the floor stays even), the winner's bench is
 * fired up with a full GRIT meter and gets the ball.
 */
export function fightResult(s: S, a: number, b: number, winnerTeam: number) {
  const pa = s.P[a];
  const pb = s.P[b];
  if (!pa || !pb || pa.team === pb.team) return;
  ev(s, { k: 'fight', p: winnerTeam === pa.team ? a : b, p2: winnerTeam === pa.team ? b : a, t: winnerTeam });
  s.grit[winnerTeam] = Math.max(1, s.grit[winnerTeam]);
  s.grit[1 - winnerTeam] = 0;
  const [na, nb] = ppState(s);
  if (!s.cfg.street && na < 2 && nb < 2 && !pa.gk && !pb.gk) {
    for (const p of [pa, pb]) {
      if (s.ball.owner === p.id) s.ball.owner = -1;
      toBox(s, p);
      s.ts[p.team].pen++;
    }
  }
  for (const p of [pa, pb]) {
    if (p.st === PS.DOWN || p.st === PS.STAGGER) {
      p.st = PS.FREE;
      p.stT = 0;
    }
  }
  whistle(s, 'FIGHT', winnerTeam);
}

function whistle(s: S, why: string, toTeam: number, pen: P | null = null) {
  const b = s.ball;
  s.phase = PH.WHISTLE;
  s.pt = pen ? 2.6 : 1.9;
  s.why = why;
  for (const p of s.P) {
    p.charge = 0;
    p.aiCharge = 0;
    p.qs = false;
    if (p.st === PS.CHECK || p.st === PS.HIT || p.st === PS.DODGE || p.st === PS.SAVE) {
      p.st = PS.FREE;
      p.stT = 0;
    }
  }
  if (pen) toBox(s, pen);
  let r: P | null = null;
  if (b.owner >= 0 && s.P[b.owner].team === toTeam && able(s.P[b.owner]) && !s.P[b.owner].gk) r = s.P[b.owner];
  if (!r) r = nearestMate(s, toTeam, b.x, b.y) || nearestMate(s, toTeam, b.x, b.y, -1, true);
  if (!r) return;
  if (r.st === PS.DOWN || r.st === PS.STAGGER) {
    r.st = PS.FREE;
    r.stT = 0;
  }
  if (b.owner !== r.id) s.poss = -1;
  setOwner(s, r.id);
  s.sc = SHOT_CLOCK;
  s.eight = EIGHT;
  s.crossed = dirOf(toTeam) * r.x > OVER;
  ev(s, { k: 'whistle', s: why, t: toTeam });
}

/** Goals each side has scored in a shootout. */
export function soTally(s: S): [number, number] {
  const r = s.so?.r ?? [[], []];
  return [r[0].reduce((a, b) => a + b, 0), r[1].reduce((a, b) => a + b, 0)];
}

/** Is the shootout settled if whoever's turn it is gets `v` out of it? In the first five a side can be out of reach; after that it
 *  goes a round at a time, both sides shooting. */
export function soSettled(s: S, v: number): boolean {
  const so = s.so;
  if (!so) return false;
  const n = [so.r[0].length, so.r[1].length];
  const g = soTally(s);
  n[so.t]++;
  g[so.t] += v;
  const left = (t: number) => Math.max(0, 5 - n[t]);
  return (n[0] <= 5 && n[1] <= 5 && (g[0] > g[1] + left(1) || g[1] > g[0] + left(0))) || (n[0] >= 5 && n[0] === n[1] && g[0] !== g[1]);
}

function goal(s: S, t: number, pid: number) {
  const b = s.ball;
  // (what's on goal is what goes in and what he stops, so that it adds up on the page after: not the post, and not one that never got there)
  s.ts[t].sog++;
  const gold = s.gold;
  s.gold = false;
  // a tie-break shootout goal goes in the shootout tally, not the game score
  const tieBreak = !!s.so && !s.cfg.shootout;
  const M = mod(s, t);
  // DOWNTOWN and FIRST BLOOD each put an extra one on the board
  const deep = !tieBreak && M.deep > 0 && !!b.far && b.from === pid;
  const blood = !tieBreak && M.first > 0 && s.gn[t] === 0;
  const dish = !tieBreak && M.dish > 0 && !!b.qs && b.from === pid;
  const late = !tieBreak && M.late > 0 && s.q === 4 && buzzer(s, t);
  const b2b = !tieBreak && s.bb[t] > 0;
  const worth = 1 + (gold ? 1 : 0) + (deep ? M.deep : 0) + (blood ? 1 : 0) + (dish ? M.dish : 0) + (late ? M.late : 0) + (b2b ? 1 : 0);
  // whatever anybody's GRIT was being kept alive by, it's over
  for (let q = 0; q < 2; q++) if (mod(s, q).mist && s.gritT[q] > 0) s.gritT[q] = DT / 2;
  if (!tieBreak) {
    const was = heart(s, 1 - t);
    s.score[t] += worth;
    s.bb[t] = M.b2b;
    s.bb[1 - t] = 0;
    // three down is about where somebody says enough
    if (was < 0.5 && heart(s, 1 - t) >= 0.5) ev(s, { k: 'heart', t: 1 - t, v: s.score[t] - s.score[1 - t] });
    s.stats[pid].g++;
    s.gn[t]++;
    if (deep) perk(s, t, M.deep > 1 ? 'longdist' : 'downtown', pid);
    if (dish) perk(s, t, 'givego', pid);
    if (late) perk(s, t, 'overtime', pid);
    if (b2b) perk(s, t, 'back2back', pid);
    if (M.chill) perk(s, t, 'whiteout', pid, s.gn[t]);
    if (blood) perk(s, t, 'firstblood', pid);
    if (M.snow) perk(s, t, 'snowball', pid, s.gn[t]);
  }
  // a RAMPAGE goal takes the fight out of them: their meter empties
  const rageGoal = !tieBreak && s.rage[t] > 0 && s.gritT[t] > 0;
  if (rageGoal) s.grit[1 - t] = 0;
  const sc = s.P[pid];
  if (sc && !sc.gk && ++sc.qg >= (M.boil ? 1 : 2) && !sc.hot) {
    sc.hot = true;
    ev(s, { k: 'hot', p: pid, t });
  }
  let as = -1;
  if (b.assist >= 0 && b.assist !== pid && s.P[b.assist].team === t) {
    as = b.assist;
    s.stats[as].a++;
  }
  // a power-play goal springs the first man out of the box
  let pp = false;
  for (const o of s.P) {
    if (o.team !== t && o.st === PS.BOX) {
      let mine = 0;
      for (const m of s.P) if (m.team === t && m.st === PS.BOX) mine++;
      if (mine === 0) {
        o.box = 0.01;
        pp = true;
      }
      break;
    }
  }
  if (pp) s.ts[t].ppg++;
  s.lastScorer = pid;
  s.phase = PH.GOAL;
  s.pt = s.cfg.first ? 3.4 : 4.2;
  for (const p of s.P) {
    p.charge = 0;
    p.aiCharge = 0;
    if (p.st !== PS.BOX && p.st !== PS.DOWN && p.st !== PS.LEAP) {
      p.st = p.team === t ? PS.CELEB : PS.FREE;
      p.stT = 0;
    }
  }
  addGrit(s, t, 0.12 + M.encore);
  if (M.encore) perk(s, t, 'encore', pid);
  addGrit(s, 1 - t, 0.07);
  // four in the morning: two behind, and they've had enough
  if (mod(s, 1 - t).rise && !tieBreak && s.score[t] - s.score[1 - t] > 1 && s.gritT[1 - t] <= 0 && s.grit[1 - t] < 1) {
    s.grit[1 - t] = 1;
    ev(s, { k: 'gritReady', t: 1 - t, s: 'rise' });
  }
  // the end of a style chain: the more kinds of move that built it, the more it fills the meter
  if (b.air && b.from === pid && !tieBreak) addGrit(s, t, 0.08);
  const links = tieBreak ? 0 : styLinks(s.sty[t]);
  if (links >= 2) addGrit(s, t, 0.03 * (links - 1));
  s.sty = [0, 0];
  const psg = !!s.ps?.live;
  s.ps = null;
  ev(s, { k: 'goal', t, p: pid, p2: as, s: (psg ? 'ps' : pp ? 'pp' : '') + (b.btb && b.from === pid ? ' btb' : '') + (b.air && b.from === pid ? (b.oop ? ' air oop' : ' air') : '') + (gold ? ' gold' : '') + (deep ? ' deep' : '') + (rageGoal ? ' rage' : '') + (blood ? ' blood' : '') + (dish ? ' dish' : '') + (late ? ' late' : '') + (b2b ? ' b2b' : '') + (links >= 2 ? ` sty${links}` : '') + (worth > 1 && !tieBreak ? ` x${worth}` : ''), v: b.hot ? 1 : 0 });
}

/** Penalty shot: everyone else to the boards behind the play, the shooter at centre with it, their goalie at home. */
function setupPenaltyShot(s: S) {
  psPlace(s);
  const ps = s.ps!;
  const sh = s.P[ps.p];
  const t = sh.team;
  setOwner(s, sh.id);
  s.poss = t;
  s.crossed = true;
  s.sc = SHOT_CLOCK;
  ps.live = true;
  ps.t = 0;
  ps.shot = false;
  if (s.cfg.human[t]) s.ctrl[t] = sh.id;
  s.phase = PH.PLAY;
  ev(s, { k: 'pshot', p: sh.id, t });
}

/** Everyone where a penalty shot wants them: the shooter at centre, the goalies home, the rest along the walls. */
function psPlace(s: S) {
  const ps = s.ps!;
  const sh = s.P[ps.p];
  const t = sh.team;
  const dir = dirOf(t);
  const k = [0, 0];
  for (const p of s.P) {
    if (p.st === PS.BOX) continue;
    p.st = PS.FREE;
    p.stT = 0;
    p.vx = p.vy = 0;
    p.charge = 0;
    p.aiCharge = 0;
    p.qs = false;
    if (p.id === sh.id) {
      p.x = -dir * 4;
      p.y = 0;
      p.face = t === 0 ? 0 : Math.PI;
      p.stam = 1;
    } else if (p.gk) {
      const home = p.team === t ? -dir : dir;
      p.x = home * (GOAL_X - 3);
      p.y = 0;
      p.face = home > 0 ? Math.PI : 0;
    } else {
      // his mates down one wall behind the middle, theirs down the other on their own goalie's side of it, watching
      const his = p.team === t;
      const side = his ? 1 : -1;
      const i = k[p.team]++;
      p.x = dir * (his ? -9 - i * 5.5 : 7 + i * 5.5);
      p.y = side * (HW - 4);
      p.face = Math.atan2(-p.y * 0.4, dir * 20);
    }
  }
}

/** One on one: only the shooter and the goalie move; the clocks stand still. */
function psTick(s: S, inp: [Input, Input]) {
  const ps = s.ps!;
  ps.t += DT;
  const sh = s.P[ps.p];
  const g = goalieOf(s, 1 - sh.team);
  for (const p of s.P) {
    if (p === sh || p === g) playerTick(s, p, inp, true);
    else if (p.st !== PS.BOX) {
      p.vx *= 0.8;
      p.vy *= 0.8;
    }
    if (s.phase !== PH.PLAY) return;
  }
  if (s.du) duelTick(s, inp);
  // a human goalie leans with the stick, to cheat toward the side he thinks it's going
  const gt = 1 - sh.team;
  if (g && s.cfg.human[gt] && g.st === PS.FREE && !ps.shot && !s.du) {
    const want = clamp(inp[gt].my, -1, 1) * GOAL_HALF * 0.55;
    g.y += (want - g.y) * Math.min(1, 7 * DT);
  }
  ballTick(s);
  if (s.phase !== PH.PLAY || !s.ps) return;
  const b = s.ball;
  if (b.mode === BM.SHOT) ps.shot = true;
  const lost = !ps.shot && b.owner !== sh.id && b.mode !== BM.SHOT;
  if ((ps.shot && b.mode !== BM.SHOT) || lost || ps.t > 10) {
    ev(s, { k: 'psEnd', p: sh.id, t: sh.team, s: ps.shot ? (b.out === OUT.CATCH || b.out === OUT.REBOUND ? 'save' : 'miss') : lost ? 'lost' : 'time', x: b.x, y: b.y });
    ps.live = false;
    ps.shot = true; // marks it finished: the whistle ends in a draw at centre
    s.phase = PH.WHISTLE;
    // (that was the one that did it: no need to dwell on it)
    s.pt = s.so && soSettled(s, 0) ? 1.1 : 1.8;
    s.why = 'NO GOAL';
    for (const p of s.P) {
      p.charge = 0;
      p.aiCharge = 0;
    }
  }
}

// ---------------------------------------------------------------- ball

/** Seconds a goalie's out of it once it's come off him, or off the iron beside him, and everybody else can go and get it. */
const SPILL_T = 0.6;
/** A computer crew puts one that's loose in front straight back in this often, by level (and only if it's worth it from there). */
const PUT_BACK = [0, 0.15, 0.35, 0.8];
/** One touch, for a computer crew: how good it has to look, by level, and how good it does. */
const QUICK = [0.26, 0.24, 0.22, 0.2];
const quickWorth = (s: S, p: P, aim: number) => shotProb(s, p, 0.85, aim * GOAL_HALF * AIM_REACH, true) + Math.max(0, -s.cfg.shotBias[p.team]);

function resolveShot(s: S) {
  const b = s.ball;
  const t = b.fromTeam;
  const dir = dirOf(t);
  const gx = dir * GOAL_X;
  const g = goalieOf(s, 1 - t);
  const sp = Math.hypot(b.vx, b.vy);
  b.x = gx;
  if (b.out === OUT.CATCH || b.out === OUT.REBOUND) {
    const melt = mod(s, t).melt > 0 && !!b.full && !b.fs;
    if (melt) {
      // MELTDOWN: he's stopped it, and it's stopped him
      b.out = OUT.REBOUND;
      g.st = PS.DOWN;
      g.stT = 1.5;
      perk(s, t, 'meltdown', g.id);
    } else if (mod(s, 1 - t).outlet) {
      s.ol[1 - t] = mod(s, 1 - t).outlet;
      perk(s, 1 - t, 'outlet', g.id, s.ol[1 - t]);
    }
  }
  switch (b.out) {
    case OUT.GOAL: {
      b.mode = BM.DEAD;
      b.x = gx + dir * 0.3;
      b.vx = dir * 24;
      b.vy = 0;
      b.vz = -2;
      goal(s, t, b.from);
      break;
    }
    case OUT.CATCH: {
      g.x = clamp(g.x, Math.min(gx - dir * 0.6, gx - dir * 4), Math.max(gx - dir * 0.6, gx - dir * 4));
      g.y = b.ty * 0.9;
      s.stats[g.id].sv++;
      s.ts[g.team].saves++;
      s.ts[t].sog++;
      addGrit(s, g.team, 0.04);
      if (b.fs) {
        const Mg = mod(s, g.team);
        perk(s, g.team, Mg.vac ? 'novacancy' : 'bricked', g.id, Mg.free - s.fr[g.team]);
        if (Mg.vac) addGrit(s, g.team, Mg.vac);
      }
      b.fs = false;
      ev(s, { k: 'save', p: g.id, t: g.team, v: 1, x: b.x, y: b.y });
      g.st = PS.FREE;
      setOwner(s, g.id);
      break;
    }
    case OUT.REBOUND: {
      g.y = b.ty * 0.9;
      s.stats[g.id].sv++;
      s.ts[g.team].saves++;
      s.ts[t].sog++;
      addGrit(s, g.team, 0.03);
      ev(s, { k: 'save', p: g.id, t: g.team, v: 0, x: b.x, y: b.y });
      // off his stick (where it came past him), and out into the slot
      const back = (b.x - g.x + dir * 1.8) / (b.vx || dir);
      b.x -= b.vx * back;
      b.y -= b.vy * back;
      b.z = Math.max(0.4, b.z - b.vz * back);
      b.scReset = true;
      b.lastTouch = g.id;
      makeLoose(s, -dir * (10 + rnd(s) * 18), (rnd(s) - 0.5) * 36, 6 + rnd(s) * 10);
      b.noPick = g.id;
      b.noPickT = SPILL_T;
      defTouch(s);
      break;
    }
    case OUT.POST: {
      ev(s, { k: 'post', x: b.x, y: b.y, t });
      b.x = gx - dir * 0.6;
      b.scReset = true;
      makeLoose(s, -dir * (18 + rnd(s) * 26), Math.sign(b.ty || 1) * (8 + rnd(s) * 26), 2 + rnd(s) * 10);
      b.noPick = g.id;
      b.noPickT = SPILL_T;
      defTouch(s);
      break;
    }
    default: {
      // wide or high: carries on to the end boards and stays live
      ev(s, { k: 'wide', t });
      b.x = gx + dir * 0.4;
      makeLoose(s, b.vx * 0.8, b.vy * 0.8, b.vz * 0.5);
      if (Math.abs(b.y) < GOAL_HALF + 0.4 && b.z < GOAL_H + 0.4) b.z = GOAL_H + 0.6;
      void sp;
    }
  }
}

function ballTick(s: S) {
  const b = s.ball;
  b.life += DT;
  if (b.noPickT > 0) b.noPickT -= DT;
  if (b.mode === BM.HELD) {
    beaten(s);
    const o = s.P[b.owner];
    b.x = o.x + Math.cos(o.face) * 1.1;
    b.y = o.y + Math.sin(o.face) * 1.1;
    b.z = o.st === PS.LEAP ? 3.8 + leapZ(o) : 4.6;
    return;
  }
  if (b.mode === BM.DEAD) {
    if (s.phase === PH.GOAL) {
      // into the string and down it to the floor. the net gets lower and narrower toward the back (the one you see's the same
      // shape): it stays in there, whatever corner it went in by
      const d = b.x < 0 ? -1 : 1;
      const r = 0.3 * Math.min(3, s.cfg.house?.ball ?? 1);
      b.z = Math.max(0.2, b.z + b.vz * DT);
      b.vz -= 20 * DT;
      const deep = clamp(b.x * d + b.vx * d * DT - GOAL_X, 0.15, Math.max(0.15, GOAL_DEPTH * (1 - b.z / GOAL_H) - r));
      b.vx *= 0.94;
      b.x = d * (GOAL_X + deep);
      const w = Math.max(0.4, GOAL_HALF * (1 - (0.45 * deep) / GOAL_DEPTH) - r);
      b.y = clamp(b.y, -w, w);
    }
    return;
  }
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.z += b.vz * DT;
  const H = s.cfg.house;
  const W = s.cfg.wx;
  if (b.mode !== BM.SHOT) b.vz -= 32 * (H?.grav ?? 1) * DT;
  if (b.z < 0.2) {
    b.z = 0.2;
    if (b.vz < -5) {
      const soft = (H?.ball ?? 1) > 1.5 || H?.rubber;
      b.vz = -b.vz * (soft ? 0.76 : 0.5 * (W?.hop ?? 1));
      b.vx *= soft ? 0.94 : 0.86;
      b.vy *= soft ? 0.94 : 0.86;
      ev(s, { k: 'bounce', v: 0, x: b.x, y: b.y });
    } else b.vz = 0;
    if (b.mode === BM.PASS) b.mode = BM.LOOSE;
  }
  if (b.mode === BM.LOOSE && b.z <= 0.21) {
    const f = 1 - (H?.rubber ? 0.3 : 1.5 * (W?.roll ?? 1)) * DT;
    b.vx *= f;
    b.vy *= f;
  }
  if (W?.gust && b.mode === BM.LOOSE) {
    const [gx, gy, k] = gust(s.tick * DT);
    b.vx += gx * k * W.gust * DT;
    b.vy += gy * k * W.gust * DT;
  }
  if (b.mode === BM.LOOSE && s.cfg.mods)
    for (let t = 0; t < 2; t++) {
      // MAGNET: it rolls toward whoever of yours is nearest
      const k = s.cfg.mods[t].magnet;
      const n = k ? nearestMate(s, t, b.x, b.y) : null;
      if (!n) continue;
      const d = dist(n, b) || 1;
      if (d > 26) continue;
      b.vx += ((n.x - b.x) / d) * k * DT;
      b.vy += ((n.y - b.y) / d) * k * DT;
    }

  if (b.mode === BM.SHOT) {
    const t = b.fromTeam;
    const dir = dirOf(t);
    for (const o of s.P) {
      if (o.team === t || o.gk || !able(o) || (b.miss >> o.id) & 1) continue;
      // a man laid out across the lane covers a lot more of it, but a shot picked high goes over him
      const lay = o.st === PS.HIT && o.lay;
      if ((lay ? (o.x - b.x) * b.vx + (o.y - b.y) * b.vy > 0 : b.life > 0.04) && b.z < 6.5 && dist(o, b) < (lay ? 3.4 : 2.0)) {
        b.miss |= 1 << o.id;
        const pb = (lay ? 0.62 + (o.a.def - 70) * 0.005 - (b.tz > 3.4 ? 0.32 : 0) : 0.15 + (o.a.def - 70) * 0.003) - (b.hot ? 0.1 : 0) - (b.from >= 0 && s.P[b.from].tr === 'cannon' ? 0.08 : 0);
        if (rnd(s) < pb || (lay && sure(s, o))) {
          ev(s, { k: 'block', p: o.id, x: b.x, y: b.y, v: lay ? 1 : 0 });
          if (lay) addGrit(s, o.team, 0.08);
          b.lastTouch = o.id;
          const an = Math.atan2(-b.vy, -b.vx) + (rnd(s) - 0.5) * 2.4;
          makeLoose(s, Math.cos(an) * (10 + rnd(s) * 14), Math.sin(an) * (10 + rnd(s) * 14), 5 + rnd(s) * 8);
          defTouch(s);
          return;
        }
      }
    }
    if (dir * b.x >= GOAL_X) resolveShot(s);
    else if (b.life > 3) makeLoose(s, b.vx * 0.5, b.vy * 0.5, 0);
    return;
  }

  // boards and goal frames
  const n = clampRink(b, 0.35);
  if (n) {
    const dot = b.vx * n[0] + b.vy * n[1];
    if (dot < 0) {
      const sp = Math.hypot(b.vx, b.vy);
      const k = H?.rubber ? Math.min(1.12, 70 / Math.max(1, sp)) : 0.62;
      b.vx = (b.vx - 2 * dot * n[0]) * k;
      b.vy = (b.vy - 2 * dot * n[1]) * k;
      if (sp > 14) ev(s, { k: 'bounce', v: 1, x: b.x, y: b.y });
      if (sp > 9)
        for (let t = 0; t < 2; t++) {
          // LUCKY BOUNCE: funny how it always comes to the same people
          const l = mod(s, t).carom ? nearestMate(s, t, b.x, b.y) : null;
          const d = l ? dist(l, b) : 0;
          if (!l || d < 3) continue;
          const v = clamp(d * 2.2, 26, 50);
          b.vx = ((l.x + l.vx * 0.3 - b.x) / d) * v;
          b.vy = ((l.y + l.vy * 0.3 - b.y) / d) * v;
          b.vz = 5;
          perk(s, t, 'lucky', l.id);
          break;
        }
    }
    if (b.mode === BM.PASS) b.mode = BM.LOOSE;
  }
  if (b.z < GOAL_H + 0.3) {
    const gn = pushFromGoals(b, 0.35);
    if (gn) {
      const dot = b.vx * gn[0] + b.vy * gn[1];
      if (dot < 0) {
        b.vx = (b.vx - 2 * dot * gn[0]) * 0.45;
        b.vy = (b.vy - 2 * dot * gn[1]) * 0.45;
      }
      if (b.mode === BM.PASS) b.mode = BM.LOOSE;
    }
  }

  if (b.mode === BM.PASS) {
    const t = b.fromTeam;
    // gentle homing so a moving receiver still gets it on the stick
    const r = s.P[b.tgt];
    if (able(r) && b.life < b.eta) {
      const sp = Math.hypot(b.vx, b.vy);
      const cur = Math.atan2(b.vy, b.vx);
      const want = Math.atan2(r.y - b.y, r.x - b.x);
      const dA = clamp(angDiff(want, cur), -1.6 * DT, 1.6 * DT);
      b.vx = Math.cos(cur + dA) * sp;
      b.vy = Math.sin(cur + dA) * sp;
    }
    if (b.life > 0.07 && b.z < 7.5) {
      // pick-offs
      for (const o of s.P) {
        if (o.team === t || !able(o) || (b.miss >> o.id) & 1) continue;
        // a stick swung into the lane reaches further and gets more of it
        const swing = o.st === PS.CHECK;
        if (dist(o, b) < (o.gk ? 3.3 : swing ? 3.7 : 2.9)) {
          b.miss |= 1 << o.id;
          let pi = 0.17 + (o.a.def - 70) * 0.004 + rung([-0.08, -0.03, 0, 0.05], lvlOf(s, o.team));
          const mine = s.cfg.human[o.team] && s.ctrl[o.team] === o.id;
          if (mine) pi += 0.3;
          if (swing) pi += 0.18;
          else if (s.cfg.human[o.team]) pi += 0.05;
          if (o.gk) pi += 0.2;
          if (rnd(s) < pi || (swing && sure(s, o))) {
            b.lastTouch = o.id;
            if (rnd(s) < 0.7) {
              s.stats[o.id].ta++;
              s.ts[o.team].ta++;
              addGrit(s, o.team, 0.06);
              ev(s, { k: 'intercept', p: o.id, t: o.team, x: b.x, y: b.y });
              setOwner(s, o.id);
              style(s, o.team, STY.TAKE, o.id);
            } else {
              ev(s, { k: 'block', p: o.id, x: b.x, y: b.y });
              makeLoose(s, b.vx * 0.2 + (rnd(s) - 0.5) * 14, b.vy * 0.2 + (rnd(s) - 0.5) * 14, 6);
              defTouch(s);
            }
            return;
          }
        }
      }
      // catches
      for (const o of s.P) {
        if (o.team !== t || o.id === b.from || !able(o)) continue;
        const reach = o.id === b.tgt ? 3.1 : 2.2;
        if (dist(o, b) < reach) {
          const pc = o.st === PS.STAGGER ? 0.5 : 0.985;
          if (rnd(s) < pc) {
            const up = lifter(s, o);
            if (up) return liftStick(s, up, o);
            const wasQs = o.qs;
            const qsT = o.qsT;
            ev(s, { k: 'catch', p: o.id });
            setOwner(s, o.id);
            o.qs = false;
            o.qsT = 0;
            const human = s.cfg.human[t] && s.ctrl[t] === o.id;
            const dir = dirOf(t);
            const dg = Math.hypot(dir * GOAL_X - o.x, o.y);
            if (o.st === PS.LEAP) {
              // caught it up there: one motion, in or not
              const in0 = s.prev[t];
              const g = goalieOf(s, 1 - t);
              const aim = human ? aimOf(in0) : steered(s, 1 - t) && s.du ? s.du.y * 0.85 : (g.y > 0 ? -0.85 : 0.85) * (rnd(s) < rung([0.55, 0.65, 0.75, 0.85], lvlOf(s, t)) ? 1 : -1);
              doShot(s, o, 0.8, aim, true, human && Number.isFinite(in0.az) ? in0.az! : NaN);
            } else if (human && (qsT > 0.02 || s.snap[t] > 0)) {
              const snap = s.snap[t] > 0;
              s.snap[t] = 0;
              if (dg < 45 && dir * (dir * GOAL_X - o.x) > 1) {
                const in0 = s.prev[t];
                doShot(s, o, snap ? 0.92 : clamp(0.62 + qsT * 0.7, 0.62, 0.97), aimOf(in0), true, Number.isFinite(in0.az) ? in0.az! : NaN, snap);
              } else o.charge = Math.min(0.9, qsT / 0.8);
            } else if (human) s.snap[t] = !s.snap[t] && dg < 45 && dir * (dir * GOAL_X - o.x) > 1 ? -SNAP_LATE : 0;
            else if (wasQs && !o.gk) {
              const lvl = lvlOf(s, t);
              const aim = bestAim(s, o);
              if (quickWorth(s, o, aim) > rung(QUICK, lvl)) doShot(s, o, 0.72 + rnd(s) * 0.25, aim * (0.7 + rnd(s) * 0.3), true);
            }
          } else {
            ev(s, { k: 'bobble', p: o.id });
            b.lastTouch = o.id;
            makeLoose(s, b.vx * 0.15 + (rnd(s) - 0.5) * 10, b.vy * 0.15 + (rnd(s) - 0.5) * 10, 5);
          }
          return;
        }
      }
    }
    if (b.life > b.eta + 0.4) b.mode = BM.LOOSE;
    return;
  }

  if (b.mode === BM.LOOSE) chase(s);
  // loose: scoops
  if (b.mode === BM.LOOSE && b.z < 5.5) {
    let best: P | null = null;
    let bs = -1e9;
    for (const o of s.P) {
      if (!able(o)) continue;
      if (o.id === b.noPick && b.noPickT > 0) continue;
      if (o.st === PS.HIT || o.st === PS.LEAP) continue;
      const d = dist(o, b);
      if (!o.gk && d < 4 && inDeep(o)) continue;
      // the player you steer gets a slightly bigger scoop, so running through the ball picks it up
      const hum = s.cfg.human[o.team] && s.ctrl[o.team] === o.id;
      if (o.gk) {
        if (d > 3.2) continue;
      } else if (d > (hum ? 3.2 : 2.7) + mod(s, o.team).scoop) continue;
      const sc = -d + rnd(s) * 1.5 + o.a.stk * 0.012 + (o.st === PS.STAGGER ? -2 : 0) + (hum ? 0.35 : 0);
      if (sc > bs) {
        bs = sc;
        best = o;
      }
    }
    if (best) {
      s.stats[best.id].lb++;
      s.ts[best.team].lb++;
      ev(s, { k: 'pickup', p: best.id, t: best.team });
      const t = best.team;
      const front = looseInFront(s, t);
      setOwner(s, best.id);
      if (front && !s.cfg.human[t] && best.st !== PS.STAGGER) {
        const lvl = lvlOf(s, t);
        const aim = bestAim(s, best);
        if (rnd(s) < rung(PUT_BACK, lvl) && quickWorth(s, best, aim) > rung(QUICK, lvl)) doShot(s, best, 0.72 + rnd(s) * 0.25, aim * (0.7 + rnd(s) * 0.3), true, NaN, true);
      } else if (front && s.cfg.human[t] && s.ctrl[t] === best.id && best.st !== PS.STAGGER) {
        // a second go at it: one motion, if that's what the thumb was after. Or he's got a moment to say so
        if (s.snap[t] > 0) {
          const I = s.prev[t];
          s.snap[t] = 0;
          doShot(s, best, 0.92, aimOf(I), true, Number.isFinite(I.az) ? I.az! : NaN, true);
        } else s.snap[t] = -BACK_IN_LATE;
      }
    }
  }
}

// ---------------------------------------------------------------- players

const it: Intent = {
  mx: 0,
  my: 0,
  spr: false,
  pass: false,
  passTo: -1,
  charge: false,
  shoot: false,
  aimY: NaN,
  aimZ: NaN,
  dodge: false,
  check: false,
  hit: false,
  block: false,
  grit: false,
  sw: false,
  qs: false,
  call: false,
  pick: false,
  leap: false,
  snap: false,
};

const it2: Intent = { ...it };
function resetIntent2() {
  Object.assign(it2, it);
  it2.mx = it2.my = 0;
}

function resetIntent() {
  it.mx = 0;
  it.my = 0;
  it.spr = false;
  it.pass = false;
  it.passTo = -1;
  it.charge = false;
  it.shoot = false;
  it.aimY = NaN;
  it.aimZ = NaN;
  it.dodge = false;
  it.check = false;
  it.hit = false;
  it.block = false;
  it.grit = false;
  it.sw = false;
  it.qs = false;
  it.call = false;
  it.pick = false;
  it.leap = false;
  it.snap = false;
}

/** Where a human is aiming across the goal mouth: the aim pad if it is in use, else the stick. */
function aimOf(inp: Input): number {
  if (Number.isFinite(inp.ay)) return inp.ay!;
  return Math.abs(inp.my) > 0.3 ? inp.my : NaN;
}

function humanIntent(s: S, p: P, inp: Input, prev: Input) {
  const b = s.ball;
  const eA = inp.a && !prev.a;
  const eB = inp.b && !prev.b;
  const eC = inp.c && !prev.c;
  it.mx = inp.mx;
  it.my = inp.my;
  it.spr = inp.spr;
  it.grit = inp.g && !prev.g;
  const mine = b.owner === p.id;
  const teamHas = ballTeam(s) === p.team;
  const toMe = b.mode === BM.PASS && b.tgt === p.id && b.fromTeam === p.team;
  const tm = p.team;
  const say = lone(s, tm) === p.id ? sayOf(s) : null;
  if (s.bufA[tm] > 0) s.bufA[tm] -= DT;
  if (s.snap[tm] > 0) s.snap[tm] = Math.max(0, s.snap[tm] - DT);
  if (s.bufC[tm] > 0) s.bufC[tm] -= DT;
  if (say) {
    if (say.call > 0) say.call -= DT;
    // DODGE held next to the man on the ball is a pick
    const q = teamHas && !mine && !toMe && inp.c && (eC || say.pick) ? pickAt(s, p) : null;
    say.pick = !!q && Math.hypot(q.x - p.x, q.y - p.y) < 9;
    if (say.pick) {
      it.pick = true;
      it.mx = q!.x - p.x;
      it.my = q!.y - p.y;
      return;
    }
  }
  if (eC && (teamHas || mine)) s.bufC[tm] = 0.2;
  const dodgeNow = p.st === PS.FREE && p.cdDodge <= 0 && s.bufC[tm] > 0;
  if (dodgeNow) s.bufC[tm] = 0;
  if (mine) {
    // a tap on a teammate names him; otherwise the stick picks
    const named = inp.to !== undefined && inp.to >= 0 ? s.P[inp.to] : undefined;
    const pt = named && named.team === p.team && named.id !== p.id && named.st !== PS.BOX ? named : passTarget(s, p, inp.mx, inp.my, s.ptg[tm]);
    s.ptg[tm] = pt ? pt.id : -1;
    it.passTo = s.ptg[tm];
    // a pass pressed mid-dodge (or while staggered) fires the moment you're free again
    if (eA) s.bufA[tm] = 0.25;
    it.pass = p.st === PS.FREE && s.bufA[tm] > 0;
    if (it.pass) s.bufA[tm] = 0;
    it.leap = (eB && leapOk(s, p)) || (inp.b && !eB && leapLate(s, p));
    const late = s.snap[tm] < 0 && s.snap[tm] > -1;
    it.snap = late && eB && !it.leap;
    s.snap[tm] = late && !eB ? Math.min(0, s.snap[tm] + DT) : 0;
    it.charge = inp.b;
    it.shoot = !inp.b && prev.b && p.charge > 0;
    it.aimY = aimOf(inp);
    it.aimZ = Number.isFinite(inp.az) ? inp.az! : NaN;
    it.dodge = dodgeNow;
  } else if (toMe) {
    s.ptg[tm] = -1;
    // hit it just as the pass gets there and it's off first time, dead on, whether you keep your thumb down or not
    // (too soon and that's your go gone, though holding it still gets you a one-timer)
    const left = Math.max(0, b.eta - b.life);
    if (eB && !s.snap[tm]) s.snap[tm] = left < snapWin(b.eta) ? left + 0.2 : -9;
    it.qs = inp.b || s.snap[tm] > 0;
    // SHOOT held with it on the way, going at the net: up he goes to meet it
    it.leap = inp.b && b.life > 0.05 && b.eta - b.life < 0.27 && leapOk(s, p, 9);
    if (eA) s.bufA[tm] = 0.22;
  } else if (teamHas) {
    // PASS asks for it; SHOOT asks for it too and holds a one-timer for when it arrives
    // (JUST YOU: and goes on asking for a moment, if whoever's got it has his hands full)
    if (say && (eA || eB)) say.call = 0.6;
    it.call = say ? say.call > 0 : eA || eB;
    it.dodge = dodgeNow;
  } else {
    it.sw = eA;
    // (with one loose in front of their net and him on his way to it, that's no poke: it's for when he gets there)
    const again = eB && looseInFront(s, tm) && dist(p, b) < 10;
    if (again) s.snap[tm] = BACK_IN;
    it.check = eB && !again;
    it.hit = eC;
  }
}

/** The moment after a change of man (`become`): on the ball he keeps running, waiting for it he goes and gets it, and against it
 *  he gets in between whoever's got it and the net. The first new thing the thumb says, he's yours. */
function carryOn(s: S, p: P) {
  const t = p.team;
  const b = s.ball;
  s.lag[t] -= DT;
  if (Math.hypot(it.mx, it.my) < 0.2) {
    s.lag[t] = 0;
    s.idle[t] = 0.71;
    return;
  }
  if (Math.abs(angDiff(Math.atan2(it.my, it.mx), s.lagA[t])) > 0.5) {
    s.lag[t] = 0;
    return;
  }
  const o = ballTeam(s) === 1 - t ? s.P[b.owner >= 0 ? b.owner : b.tgt] : null;
  if (b.owner === p.id) {
    const v = Math.hypot(p.vx, p.vy) || 1;
    it.mx = p.vx / v;
    it.my = p.vy / v;
  } else if (o && !o.gk && b.mode !== BM.SHOT) {
    const gx = -dirOf(t) * GOAL_X - o.x;
    const gl = Math.hypot(gx, o.y) || 1;
    const dx = o.x + o.vx * 0.2 + (gx / gl) * 3 - p.x;
    const dy = o.y + o.vy * 0.2 - (o.y / gl) * 3 - p.y;
    const d = Math.hypot(dx, dy);
    const k = Math.min(1, d / 3) / (d || 1);
    it.mx = dx * k;
    it.my = dy * k;
    it.spr = d > 9;
  } else {
    resetIntent2();
    aiIntent(s, p, it2);
    it.mx = it2.mx;
    it.my = it2.my;
    it.spr = it2.spr;
  }
}

function movePlayer(s: S, p: P, live: boolean) {
  const b = s.ball;
  const has = b.owner === p.id;
  const grit = s.gritT[p.team] > 0;
  const M = mod(s, p.team);
  let max = p.gk ? 7 + p.a.gk * 0.085 : (14.5 + p.a.spd * 0.085) * (s.cfg.spdMul[p.team] + (s.cfg.human[p.team] ? 0 : 0.03 * lift(s, p.team))) * M.spd * (1 + M.snow * Math.min(6, s.gn[p.team]));
  if (p.bst > 0) max *= 1.2;
  if (s.cfg.mods && !p.gk) {
    max *= 1 - mod(s, 1 - p.team).chill * Math.min(5, s.gn[1 - p.team]);
    if (s.ol[p.team] > 0) max *= 1.12;
  }
  let mag = Math.hypot(it.mx, it.my);
  let mx = it.mx;
  let my = it.my;
  if (mag > 1) {
    mx /= mag;
    my /= mag;
    mag = 1;
  }
  const spr = it.spr && p.stam > 0.03 && !p.gk && mag > 0.3;
  if (grit) max *= s.rage[p.team] ? 1.16 : 1.12;
  if (spr) max *= p.tr === 'burner' ? 1.33 : 1.3;
  if (has) max *= M.carry ? 1.06 : 0.95;
  if (p.charge > 0) max *= 0.7;
  if (p.st === PS.STAGGER) max *= 0.4;
  if (p.st === PS.CHECK) max *= 0.65;
  if (!live) max *= 0.75;
  const tvx = mx * max;
  const tvy = my * max;
  let dvx = tvx - p.vx;
  let dvy = tvy - p.vy;
  const dl = Math.hypot(dvx, dvy);
  // cut hard: turning against your own momentum bites harder than speeding up
  const sp0 = Math.hypot(p.vx, p.vy);
  const along = sp0 > 1 && mag > 0.1 ? (p.vx * mx + p.vy * my) / (sp0 * mag) : 1;
  const acc = (p.gk ? 110 : mag > 0.1 ? 78 * (1 + Math.max(0, 0.35 - along) * 0.55) : 84) * (p.gk ? 1 : (s.cfg.house?.grip ?? 1) * (s.cfg.wx?.grip ?? 1)) * DT;
  if (dl > acc) {
    dvx = (dvx / dl) * acc;
    dvy = (dvy / dl) * acc;
  }
  p.vx += dvx;
  p.vy += dvy;
  if (spr && !grit) p.stam = Math.max(0, p.stam - (p.tr === 'burner' ? 0.16 : 0.2) * M.lungs * DT);
  else p.stam = Math.min(1, p.stam + (mag < 0.2 ? 0.24 : 0.11) * DT);
  // facing
  let want = p.face;
  const dir = dirOf(p.team);
  // winding up turns you to the net, unless it's a quick flick on the run away from it (behind the back)
  if (has && p.charge > 0 && !(p.charge < BTB_MAX && mag > 0.15 && awayFromNet(p))) want = Math.atan2(-p.y, dir * GOAL_X - p.x);
  else if (mag > 0.15 && !p.gk) want = Math.atan2(my, mx);
  else if (!has) want = Math.atan2(b.y - p.y, b.x - p.x);
  else if (p.gk) want = dir > 0 ? 0 : Math.PI;
  const dA = clamp(angDiff(want, p.face), -15 * DT, 15 * DT);
  p.face += dA;
}

function integrate(s: S, p: P) {
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  p.run += Math.hypot(p.vx, p.vy) * DT;
  if (p.gk) {
    const side = -dirOf(p.team);
    const gx = side * GOAL_X;
    const inward = -side;
    let fx = (p.x - gx) * inward;
    fx = clamp(fx, 0.6, CREASE_R - 1);
    p.x = gx + inward * fx;
    const d = Math.hypot(p.x - gx, p.y);
    if (d > CREASE_R - 1) {
      p.x = gx + ((p.x - gx) / d) * (CREASE_R - 1);
      p.y = (p.y / d) * (CREASE_R - 1);
    }
    return;
  }
  const n = clampRink(p, PR);
  if (n) {
    const dot = p.vx * n[0] + p.vy * n[1];
    if (dot < 0) {
      if (p.st === PS.DOWN && dot < -8) ev(s, { k: 'rattle', x: p.x, y: p.y });
      // (rubber boards throw him back harder than he went in)
      const back = s.cfg.house?.rubber && dot < -4 ? 2.5 : 1.2;
      if (back > 2) ev(s, { k: 'boing', p: p.id, x: p.x, y: p.y, v: -dot });
      p.vx -= dot * n[0] * back;
      p.vy -= dot * n[1] * back;
    }
  }
  if (p.st === PS.LEAP) return;
  pushFromGoals(p, PR);
  // (a man who's come down in there is left where he lies till he's up)
  if (p.st !== PS.DOWN || !inDeep(p)) pushFromCrease(p, PR);
}

/** Well inside a crease, which only a dive gets a runner. */
function inDeep(p: { x: number; y: number }) {
  return Math.hypot(Math.abs(p.x) - GOAL_X, p.y) < CREASE_R - 0.5 && Math.abs(p.x) < GOAL_X;
}

/** Which way across the mouth a dive goes: the stick for a person, whatever he likes for the CPU. */
function aimOf2(human: boolean, inp: Input) {
  return human ? inp.my : NaN;
}

function playerTick(s: S, p: P, inp: [Input, Input], live: boolean) {
  if (p.st === PS.BOX) {
    if (live) {
      p.box -= DT;
      if (p.box <= 0) {
        p.st = PS.FREE;
        p.box = 0;
        p.x = p.team === 0 ? -9 : 9;
        p.y = -HW + 2;
        p.vx = 0;
        p.vy = 6;
        p.stam = 1;
        if (lone(s, p.team) === p.id) s.ctrl[p.team] = p.id;
        ev(s, { k: 'boxout', p: p.id, t: p.team });
      }
    }
    return;
  }
  const b = s.ball;
  if (p.cdCheck > 0) p.cdCheck -= DT;
  if (p.cdHit > 0) p.cdHit -= DT;
  if (p.cdDodge > 0) p.cdDodge -= DT;
  if (p.bst > 0) p.bst -= DT;
  if (p.gho > 0) p.gho -= DT;
  const Mt = mod(s, p.team);
  // LAST CALL, and THE OUTLET: anything you let go of is green
  if (Mt.buzzer || Mt.outlet) p.gw = (Mt.buzzer && buzzer(s, p.team)) || s.ol[p.team] > 0 ? 0.55 : Mt.green;
  const human = s.cfg.human[p.team] && s.ctrl[p.team] === p.id;
  resetIntent();
  if (human) {
    humanIntent(s, p, inp[p.team], s.prev[p.team]);
    if (s.kept[p.team] > 0) s.kept[p.team] -= DT;
    if (s.lag[p.team] > 0) carryOn(s, p);
    // defensive assist: a thumb off the stick for a beat drifts your man back to his mark
    // at a jog, so a moment's thought doesn't leave a pylon in the lane (and after a ball that's nobody's)
    const t = p.team;
    const bt = ballTeam(s);
    // (JUST YOU: and on the attack, off to where he's wanted)
    if (!p.gk && (bt >= 0 || (b.mode === BM.LOOSE && lone(s, t) < 0)) && (bt !== t || (lone(s, t) === p.id && b.owner !== p.id && b.owner >= 0)) && !it.pick && !s.cfg.drill && Math.hypot(it.mx, it.my) < 0.1) {
      s.idle[t] += DT;
      if (s.idle[t] > 0.7) {
        resetIntent2();
        aiIntent(s, p, it2);
        const m = Math.hypot(it2.mx, it2.my);
        const k = m > 0.6 ? 0.6 / m : 1;
        it.mx = it2.mx * k;
        it.my = it2.my * k;
      }
    } else if (!it.pick) s.idle[t] = 0;
    // feet planted once he's there
    if (lone(s, t) === p.id) {
      p.set = it.pick && Math.hypot(it.mx, it.my) < 1.7;
      if (p.set) it.mx = it.my = 0;
    }
  } else if (s.cfg.drill && !p.gk) s.cfg.drill.think(s, p, it);
  else if (!s.cfg.rapid?.think(s, p, it)) aiIntent(s, p, it);
  if (!live) {
    it.pass = it.charge = it.shoot = it.dodge = it.check = it.hit = it.grit = it.sw = it.call = it.leap = it.pick = it.snap = false;
  }

  if (it.grit && s.grit[p.team] >= 1 && s.gritT[p.team] <= 0) {
    const rage = s.grit[p.team] >= RAGE_AT;
    s.gritT[p.team] = (rage ? RAGE_TIME : GRIT_TIME) + Mt.fuse;
    s.rage[p.team] = rage ? 1 : 0;
    s.grit[p.team] = 0;
    ev(s, { k: 'grit', t: p.team, p: p.id, v: rage ? 2 : 1 });
    if (Mt.mist) perk(s, p.team, 'redmist', p.id);
  }

  switch (p.st) {
    case PS.DOWN: {
      if (p.dom) domino(s, p);
      p.vx *= p.dom ? 0.95 : 0.9;
      p.vy *= p.dom ? 0.95 : 0.9;
      p.stT -= DT;
      if (p.stT <= 0) {
        p.st = PS.STAGGER;
        p.stT = 0.25;
      }
      if (human && it.sw) switchCtrl(s, p.team, it.mx, it.my);
      break;
    }
    case PS.DODGE: {
      p.vx *= 0.975;
      p.vy *= 0.975;
      p.stT -= DT;
      if (p.stT <= 0) p.st = PS.FREE;
      break;
    }
    case PS.HIT: {
      p.stT -= DT;
      if (p.lay) {
        // sliding on the floor across the lane, then a scramble back up
        const f = 1 - 4.5 * DT;
        p.vx *= f;
        p.vy *= f;
        if (p.stT <= 0) {
          p.lay = false;
          p.st = PS.STAGGER;
          p.stT = 0.42;
          p.vx *= 0.2;
          p.vy *= 0.2;
        }
        break;
      }
      if (!p.resolved) {
        for (const o of s.P) {
          if (o.team === p.team || !able(o)) continue;
          if (o.gk && inCrease(o, -dirOf(o.team))) continue;
          if (o.st === PS.DODGE && o.stT > 0.14) continue;
          if (o.gho > 0 && o.st !== PS.DODGE) {
            if (!p.resolved && dist(o, p) < 3.1) perk(s, o.team, 'ghost', o.id);
            continue;
          }
          if (dist(o, p) < 3.1 * (s.cfg.house?.size?.[p.team] ?? 1) + Mt.reach * 0.5) {
            p.resolved = true;
            resolveHit(s, p, o);
            break;
          }
        }
      }
      if (p.st === PS.HIT && p.stT <= 0) {
        p.st = PS.STAGGER;
        p.stT = 0.28;
        p.vx *= 0.4;
        p.vy *= 0.4;
        if (!p.resolved) ev(s, { k: 'whiff', p: p.id });
      }
      break;
    }
    case PS.CHECK: {
      movePlayer(s, p, live);
      p.stT -= DT;
      if (!p.resolved && p.stT <= 0.18) resolveCheck(s, p);
      if (p.st === PS.CHECK && p.stT <= 0) p.st = PS.FREE;
      break;
    }
    case PS.SAVE: {
      p.stT -= DT;
      p.y += (p.saveY - p.y) * Math.min(1, DT * p.saveK);
      p.vx = p.vy = 0;
      if (p.stT <= 0) p.st = PS.FREE;
      break;
    }
    case PS.STAGGER: {
      movePlayer(s, p, live);
      p.stT -= DT;
      if (p.stT <= 0) p.st = PS.FREE;
      if (human && it.sw) switchCtrl(s, p.team, it.mx, it.my);
      break;
    }
    case PS.LEAP: {
      const u = leapU(p);
      // let go of the button (or, for the CPU, reached the moment it picked): it goes as soon as he's properly up
      if (human ? !inp[p.team].b : u >= p.aiCharge) p.resolved = true;
      if (live && b.owner === p.id && ((p.resolved && u >= LEAP_MIN) || u >= LEAP_MAX)) {
        const I = inp[p.team];
        let aim = human ? aimOf(I) : p.aiAim;
        if (!human && !s.cfg.human[1 - p.team]) {
          // he's watched where the goalie went (some see it better than others)
          const g = goalieOf(s, 1 - p.team);
          if (rnd(s) < rung([0.4, 0.55, 0.68, 0.8], lvlOf(s, p.team))) aim = (g.y > 0 ? -1 : 1) * Math.abs(aim);
        }
        doShot(s, p, 0.8, aim, false, human && Number.isFinite(I.az) ? I.az! : NaN);
        p.aiCharge = 0;
      }
      // straight into somebody set in front of him: both of them know about it
      if (live && u < 0.32)
        for (const o of s.P) {
          // (on the moon he's over their heads before they know it)
          if (o.team === p.team || o.gk || !able(o) || o.st === PS.LEAP || dist(o, p) > 2.4 || leapZ(p) > 4) continue;
          if ((o.x - p.x) * p.vx + (o.y - p.y) * p.vy <= 0) continue;
          if (b.owner === p.id) {
            b.x = p.x;
            b.y = p.y;
            b.z = 4;
            makeLoose(s, p.vx * 0.3 + (rnd(s) - 0.5) * 16, p.vy * 0.3 + (rnd(s) - 0.5) * 16, 7);
            b.noPick = p.id;
            b.noPickT = 0.6;
            b.lastTouch = o.id;
            defTouch(s);
            s.stats[o.id].ta++;
            s.ts[o.team].ta++;
          }
          p.st = PS.DOWN;
          p.stT = 0.8;
          p.vx *= -0.15;
          p.vy *= -0.15;
          o.st = PS.STAGGER;
          o.stT = 0.45;
          o.vx += p.vx * -1.5;
          o.vy += p.vy * -1.5;
          addGrit(s, o.team, 0.06);
          ev(s, { k: 'stuffed', p: o.id, p2: p.id, t: o.team, x: p.x, y: p.y });
          break;
        }
      if (p.st === PS.LEAP) falling(s, p);
      break;
    }
    case PS.CELEB: {
      p.vx *= 0.92;
      p.vy *= 0.92;
      break;
    }
    default: {
      movePlayer(s, p, live);
      const has = b.owner === p.id;
      if (it.leap && (has || (b.mode === BM.PASS && b.tgt === p.id))) startLeap(s, p, aimOf2(human, inp[p.team]), !has);
      else if (has) {
        if (it.snap) doShot(s, p, 0.92, it.aimY, true, it.aimZ, true);
        else if (it.pass && !(s.ps && s.ps.p === p.id)) doPass(s, p, it.passTo, it.mx, it.my);
        else if (it.shoot && p.charge > 0 && p.charge < 0.14 && human && p.cdCheck <= 0) pumpFake(s, p, it.aimY);
        else if (it.shoot && p.charge > 0) doShot(s, p, p.charge, it.aimY, false, it.aimZ);
        else if (it.charge) {
          // in alone on a goalie somebody's steering: he gets a read on it
          if (p.charge <= 0 && !human && p.aiCharge > 0 && steered(s, 1 - p.team) && !s.cfg.drill && (s.ps?.live || inAlone(s, p))) {
            p.aiCharge = Math.min(p.aiCharge, 0.98);
            bigChance(s, p, (p.aiCharge * 0.8) / Mt.charge);
          }
          p.charge = Math.min(1.3, p.charge + (DT / 0.8) * Mt.charge);
        }
        else p.charge = 0;
        if (it.dodge && b.owner === p.id && p.cdDodge <= 0 && p.stam > 0.1 && !p.gk) startDodge(s, p, it.mx, it.my);
      } else {
        p.charge = 0;
        if (human) p.qsT = it.qs ? p.qsT + DT : 0;
        if (it.sw) switchCtrl(s, p.team, it.mx, it.my);
        else if (it.call) {
          const o = b.owner >= 0 ? s.P[b.owner] : null;
          // a teammate gives it up unless he's mid-shot or mid-move; the goalie always does
          // (and never back over centre to you once they're in)
          const back = lone(s, p.team) === p.id && s.crossed && !s.cfg.street && dirOf(p.team) * p.x < 1;
          if (o && o.team === p.team && o.id !== p.id && !back && (o.gk || (o.st === PS.FREE && o.aiCharge <= 0 && o.charge <= 0))) {
            if (s.say) s.say.call = 0;
            doPass(s, o, p.id, 0, 0);
            ev(s, { k: 'call', p: p.id });
          }
        } else if (it.check && p.cdCheck <= 0 && !p.gk) {
          p.st = PS.CHECK;
          p.stT = 0.3;
          p.resolved = false;
          p.cdCheck = p.tr === 'pest' ? 0.54 : 0.7;
          // snap toward a carrier in reach so the swing lands
          if (b.owner >= 0 && s.P[b.owner].team !== p.team && dist(p, b) < 6) p.face = Math.atan2(b.y - p.y, b.x - p.x);
        } else if (it.hit && p.cdHit <= 0 && !p.gk) {
          // HIT in front of a man winding up lays you out across his lane instead of running him over
          const l = human || it.block ? blockLane(s, p) : null;
          if (l) startLay(s, p, l);
          else if (!it.block) startHit(s, p);
        }
        else if (it.dodge && p.cdDodge <= 0 && p.stam > 0.1 && !p.gk) startDodge(s, p, it.mx, it.my);
      }
    }
  }
  integrate(s, p);
}

/** He's run into a pick: `h` set it, `v` never saw it. (nx, ny) points from him at the man he hit. */
function picked(s: S, h: P, v: P, nx: number, ny: number) {
  const into = v.vx * nx + v.vy * ny;
  if (into < 5 || v.st !== PS.FREE) return;
  v.vx -= nx * into;
  v.vy -= ny * into;
  v.vx *= 0.4;
  v.vy *= 0.4;
  if (!(s.cfg.human[v.team] && s.ctrl[v.team] === v.id)) {
    v.st = PS.STAGGER;
    v.stT = 0.2 + Math.min(0.2, into * 0.012);
  }
  const o = s.off[h.team];
  if (o.pick === h.id) o.pt = Math.min(o.pt, 0.35);
  addGrit(s, h.team, 0.05);
  ev(s, { k: 'pick', p: h.id, p2: v.id, t: h.team, x: v.x, y: v.y, v: into });
}

function collide(s: S) {
  const P = s.P;
  const big = s.cfg.house?.size;
  for (let i = 0; i < P.length; i++) {
    const a = P[i];
    if (a.st === PS.BOX || a.st === PS.DOWN || a.st === PS.LEAP) continue;
    for (let j = i + 1; j < P.length; j++) {
      const c = P[j];
      if (c.st === PS.BOX || c.st === PS.DOWN || c.st === PS.LEAP) continue;
      if (a.team !== c.team && ((a.st === PS.DODGE && a.stT > 0.12) || (c.st === PS.DODGE && c.stT > 0.12))) continue;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = big ? PR * (big[a.team] + big[c.team]) : PR * 2 + (a.gk || c.gk ? 0.3 : 0);
      if (d < min && d > 0.001) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        // a man setting a pick has his feet planted: you go round him, not through him
        const pa = a.set && a.team !== c.team && !c.gk;
        const pc = c.set && a.team !== c.team && !a.gk;
        const wa = a.gk ? 0 : c.gk ? 2 : pa ? 0.2 : pc ? 1.8 : 1;
        const wc = c.gk ? 0 : a.gk ? 2 : pc ? 0.2 : pa ? 1.8 : 1;
        if (pa) picked(s, a, c, -nx, -ny);
        else if (pc) picked(s, c, a, nx, ny);
        a.x -= nx * push * wa;
        a.y -= ny * push * wa;
        c.x += nx * push * wc;
        c.y += ny * push * wc;
      }
    }
  }
}

// ---------------------------------------------------------------- phases

/** Somebody's in the air with it: no horn goes till he's let it go. */
const hanging = (s: S) => s.ball.owner >= 0 && s.P[s.ball.owner].st === PS.LEAP;

/** Tonight's silly rules, once a tick. */
function houseTick(s: S) {
  const H = s.cfg.house!;
  if (H.rage)
    for (let t = 0; t < 2; t++) {
      s.gritT[t] = GRIT_TIME;
      s.grit[t] = 0;
    }
  if (!H.fuse) return;
  const b = s.ball;
  const o = b.mode === BM.HELD && b.owner >= 0 ? s.P[b.owner] : null;
  if (!s.fuse) {
    // lit the moment somebody has it
    if (!o) return;
    s.fuse = { p: o.id, t: H.fuse };
  } else if (o && s.fuse.p !== o.id) {
    // a pass buys time; taking it off them never hands you a live one
    const same = s.P[s.fuse.p]?.team === o.team;
    // (unless it's their goalie, and it was about to go when you shot it)
    const left = s.fuse.t;
    s.fuse.t = same ? Math.min(H.fuse, left + 2) : o.gk && left < 2.4 ? Math.min(left, 0.5) : Math.max(left, H.fuse * 0.6);
    s.fuse.p = o.id;
  }
  const was = s.fuse.t;
  s.fuse.t -= DT;
  if (s.fuse.t < 3 && Math.ceil(was) !== Math.ceil(s.fuse.t) && s.fuse.t > 0) ev(s, { k: 'tick', v: Math.ceil(s.fuse.t) });
  if (s.fuse.t > 0 || b.mode === BM.SHOT || b.mode === BM.PASS || o?.st === PS.LEAP) return;
  // BOOM
  s.fuse = null;
  const bx = o ? o.x : b.x;
  const by = o ? o.y : b.y;
  if (o) {
    o.charge = o.aiCharge = 0;
    o.st = PS.DOWN;
    o.stT = o.gk ? 2.1 : 1.7;
    o.vx = o.gk ? 0 : -Math.cos(o.face) * 21;
    o.vy = o.gk ? 0 : -Math.sin(o.face) * 21;
  }
  for (const q of s.P) {
    // stand too close and you wear it too
    const d = Math.hypot(q.x - bx, q.y - by);
    if (q === o || q.gk || !able(q) || d > 8.5) continue;
    const ux = (q.x - bx) / (d || 1);
    const uy = (q.y - by) / (d || 1);
    q.charge = q.aiCharge = 0;
    q.vx = ux * (d < 5 ? 22 : 13);
    q.vy = uy * (d < 5 ? 22 : 13);
    q.st = d < 5 ? PS.DOWN : PS.STAGGER;
    q.stT = d < 5 ? 1.3 : 0.5;
  }
  b.x = bx;
  b.y = by;
  b.z = 5;
  if (o) b.lastTouch = o.id;
  // up it goes; off a goalie it drops back out in front of his empty net
  const gk = o?.gk;
  makeLoose(s, gk ? -dirOf(1 - o.team) * (8 + rnd(s) * 7) : (rnd(s) - 0.5) * 36, (rnd(s) - 0.5) * (gk ? 14 : 36), 24 + rnd(s) * 8);
  b.noPick = o ? o.id : -1;
  b.noPickT = o ? 1 : 0;
  ev(s, { k: 'boom', p: o ? o.id : -1, t: o ? o.team : -1, x: bx, y: by, v: gk ? 1 : 0 });
}

function rulesTick(s: S) {
  const b = s.ball;
  if (s.poss < 0) return;
  const dir = dirOf(s.poss);
  const bt = ballTeam(s);
  if (b.mode !== BM.SHOT) s.sc -= DT;
  const inOff = dir * b.x > 0;
  if (!s.crossed) {
    // the count's only on while it's their own side of the line; and it can go back until it's been properly over
    if (dir * b.x > OVER && bt === s.poss) s.crossed = true;
    else if (bt === s.poss && !inOff) {
      s.eight -= DT;
      if (s.eight <= 0) {
        whistle(s, '8 SECONDS', 1 - s.poss);
        return;
      }
    }
  } else if (!s.cfg.street && b.owner >= 0 && bt === s.poss && dir * b.x < -1.5) {
    whistle(s, 'OVER AND BACK', 1 - s.poss);
    return;
  }
  if (s.sc <= 0 && b.mode !== BM.SHOT && !hanging(s)) {
    ev(s, { k: 'buzzer' });
    whistle(s, 'SHOT CLOCK', 1 - s.poss);
  }
}

function faceoffTick(s: S, inp: [Input, Input]) {
  const fo = s.fo;
  const was = fo.wait;
  fo.wait -= DT;
  const pressed = [0, 1].map((t) => {
    const i = inp[t];
    const p = s.prev[t];
    return (i.a && !p.a) || (i.b && !p.b) || (i.c && !p.c);
  });
  if (fo.wait > 0) {
    for (let t = 0; t < 2; t++)
      if (s.cfg.human[t] && pressed[t] && !fo.early[t] && fo.wait < 1.2) {
        fo.early[t] = true;
        ev(s, { k: 'foEarly', t });
      }
    return;
  }
  if (was > 0) ev(s, { k: 'foWhistle' });
  fo.live += DT;
  for (let t = 0; t < 2; t++) {
    if (fo.r[t] >= 0) continue;
    if (s.cfg.human[t]) {
      if (pressed[t] && fo.live >= (fo.early[t] ? 0.45 : 0)) fo.r[t] = fo.live;
    } else if (fo.live >= fo.ai[t]) fo.r[t] = fo.live;
  }
  const c0 = firstRunner(s, 0);
  const c1 = firstRunner(s, 1);
  if (!c0 || !c1) return;
  const e0 = fo.r[0] < 0 ? 9 : fo.r[0] - (c0.a.stk - 70) * 0.0015;
  const e1 = fo.r[1] < 0 ? 9 : fo.r[1] - (c1.a.stk - 70) * 0.0015;
  const first = Math.min(fo.r[0] < 0 ? 9 : fo.r[0], fo.r[1] < 0 ? 9 : fo.r[1]);
  if ((fo.r[0] >= 0 && fo.r[1] >= 0) || fo.live > first + 0.06 || fo.live > 1.3) {
    let w: number;
    if (e0 === e1) w = rnd(s) < 0.5 ? 0 : 1;
    else w = e0 < e1 ? 0 : 1;
    const win = w === 0 ? c0 : c1;
    const lose = w === 0 ? c1 : c0;
    lose.st = PS.STAGGER;
    lose.stT = 0.5;
    s.ts[w].fo++;
    s.phase = PH.PLAY;
    s.poss = -1;
    s.ball.x = win.x;
    s.ball.y = win.y;
    setOwner(s, win.id);
    // where the draw goes: a human picks with the stick (back to a teammate, or clamp it and go); the CPU mixes it up
    const dir = dirOf(w);
    let way = 0;
    if (s.cfg.human[w]) {
      const ix = inp[w].mx * dir;
      way = ix < -0.5 ? -1 : ix > 0.5 ? 1 : 0;
    } else {
      const r = rnd(s);
      way = r < 0.3 ? -1 : r < 0.55 ? 1 : 0;
    }
    let mate: P | null = null;
    if (way < 0) {
      let bd = 1e9;
      for (const m of s.P) {
        if (m.team !== w || m.gk || m === win || !able(m) || dir * (m.x - win.x) > -4) continue;
        const d = dist(m, win);
        if (d < bd) {
          bd = d;
          mate = m;
        }
      }
    }
    if (mate) {
      ev(s, { k: 'fo', t: w, p: win.id, s: 'back' });
      doPass(s, win, mate.id, 0, 0);
    } else if (way > 0) {
      // clamp and go: through his man, who's left a beat behind
      win.vx = dir * 19;
      win.vy = 0;
      win.face = dir > 0 ? 0 : Math.PI;
      lose.stT = 0.75;
      ev(s, { k: 'fo', t: w, p: win.id, s: 'fwd' });
    } else ev(s, { k: 'fo', t: w, p: win.id });
  }
}

function endQuarter(s: S) {
  s.phase = PH.QEND;
  // (settled, there's only the horn to wait for)
  const over = s.q >= 4 && s.score[0] !== s.score[1];
  s.pt = over ? 0.6 : 3;
  for (const p of s.P) {
    p.charge = 0;
    p.aiCharge = 0;
    p.qg = 0;
    p.hot = false;
  }
  s.man = over ? -1 : manOfIt(s);
  ev(s, { k: 'horn', v: s.q, p: s.man, s: s.man < 0 ? '' : deeds(s, s.man) });
  s.was = s.stats.map((x) => ({ ...x }));
  // nobody's catching that now
  if (s.ball.mode === BM.PASS) s.ball.mode = BM.LOOSE;
}

/** A Clutch Moment's starting picture: clock, score, who's in the box and who has the ball. */
export interface Stage {
  q: number;
  clock: number;
  score: [number, number];
  /** Runners each side has in the box, and for how long. */
  box?: [number, number];
  boxT?: number;
  /** Who has it: 0 or 1 set up in their attacking end, -1 a face-off at centre, 2 a penalty shot for team 0. */
  ball: number;
  /** Shot clock left. */
  sc?: number;
  gold?: boolean;
  /** GRIT each side starts with: 1 is a full bar, 2 a RAMPAGE waiting to go. */
  grit?: [number, number];
}

const OFF_SET = [[44, 0], [30, -21], [30, 21], [13, -25], [13, 25]];
const DEF_SET = [[33, 0], [23, -13], [23, 13], [11, -14], [11, 14]];

/** Put the game into a Clutch Moment's situation (straight after createState). */
export function stageMoment(s: S, m: Stage) {
  s.q = m.q;
  s.clock = m.clock;
  s.score = [m.score[0], m.score[1]];
  if (m.gold) s.gold = true;
  if (m.grit) s.grit = [m.grit[0], m.grit[1]];
  for (let t = 0; t < 2; t++) {
    const n = m.box?.[t] ?? 0;
    let k = 0;
    // the last men on the sheet sit
    for (let i = 4; i >= 0 && k < n; i--) {
      const p = s.P[t * 6 + i];
      if (p.st === PS.BOX) continue;
      toBox(s, p);
      p.box = m.boxT ?? PEN_MINOR;
      k++;
    }
    if (s.cfg.human[t] && s.P[s.ctrl[t]].st === PS.BOX) switchCtrl(s, t);
  }
  if (m.ball === -1) {
    setupFaceoff(s);
    return;
  }
  if (m.ball === 2) {
    let best: P | null = null;
    for (const p of s.P) if (p.team === 0 && !p.gk && p.st !== PS.BOX && (!best || p.a.sht + p.a.pow * 0.3 > best.a.sht + best.a.pow * 0.3)) best = p;
    s.ps = { p: best!.id, t: 0, shot: false, live: false };
    psPlace(s);
    const b = s.ball;
    b.owner = -1;
    b.mode = BM.DEAD;
    b.x = best!.x + dirOf(0) * 2;
    b.y = best!.y;
    b.z = 0.2;
    s.phase = PH.WHISTLE;
    s.pt = 1.6;
    s.why = 'PENALTY SHOT';
    return;
  }
  const at = m.ball;
  const d = dirOf(at);
  for (let t = 0; t < 2; t++) {
    let k = 0;
    for (let i = 0; i < 6; i++) {
      const p = s.P[t * 6 + i];
      if (p.st === PS.BOX) continue;
      p.st = PS.FREE;
      p.stT = 0;
      p.vx = p.vy = 0;
      p.charge = 0;
      p.aiCharge = 0;
      p.stam = Math.max(p.stam, 0.8);
      if (p.gk) {
        p.x = -dirOf(t) * (GOAL_X - 3);
        p.y = 0;
        p.face = t === 0 ? 0 : Math.PI;
        continue;
      }
      const spot = (t === at ? OFF_SET : DEF_SET)[k++];
      p.x = d * (GOAL_X - spot[0]);
      p.y = spot[1];
      p.face = t === at ? (d > 0 ? 0 : Math.PI) : d > 0 ? Math.PI : 0;
    }
  }
  const c = firstRunner(s, at)!;
  c.x = d * (GOAL_X - OFF_SET[0][0]);
  c.y = OFF_SET[0][1];
  setOwner(s, c.id);
  s.poss = at;
  s.crossed = true;
  s.sc = m.sc ?? SHOT_CLOCK;
  s.eight = EIGHT;
  take(s, at, c.id);
  s.phase = PH.WHISTLE;
  s.pt = 1.6;
  s.why = '';
}

/** Advance the match by one 60 Hz tick. */
export function step(s: S, inp: [Input, Input]) {
  s.ev.length = 0;
  // a shootout's first shooter is set up before anyone is listening: announce him on the first tick
  if (s.so && s.tick === 0 && s.ps) ev(s, { k: 'soNext', p: s.ps.p, t: s.so.t, v: 1 });
  s.tick++;
  switch (s.phase) {
    case PH.FACEOFF: {
      faceoffTick(s, inp);
      for (const p of s.P) if (p.st === PS.STAGGER) p.stT -= 0; // frozen
      break;
    }
    case PH.PLAY: {
      if (s.ps?.live) {
        psTick(s, inp);
        break;
      }
      if (s.tick % 60 === 30) for (let t = 0; t < 2; t++) if (!s.cfg.human[t]) cpuTactics(s, t);
      if ((s.tick & 7) === 0) teamThink(s, 0);
      if ((s.tick & 7) === 4) teamThink(s, 1);
      for (let t = 0; t < 2; t++) {
        s.rat[t] = Math.max(0, s.rat[t] - 0.03 * DT);
        if (s.ol[t] > 0) s.ol[t] -= DT;
        if (s.bb[t] > 0) s.bb[t] -= DT;
        if (s.gritT[t] > 0) {
          if (!mod(s, t).mist || s.gritT[t] < DT) s.gritT[t] -= DT;
          if (s.gritT[t] <= 0) {
            s.rage[t] = 0;
            ev(s, { k: 'gritEnd', t });
          }
        }
        if (s.cfg.human[t]) {
          const you = lone(s, t);
          const c = s.P[s.ctrl[t]];
          if (you >= 0) s.ctrl[t] = you;
          else if (c.st === PS.BOX || c.gk) switchCtrl(s, t);
        }
      }
      for (const p of s.P) {
        playerTick(s, p, inp, true);
        if (s.phase !== PH.PLAY) break;
      }
      if (s.phase !== PH.PLAY) break;
      if (s.du) duelTick(s, inp);
      collide(s);
      ballTick(s);
      if (s.phase !== PH.PLAY || s.cfg.drill || s.cfg.rapid) break;
      if (s.cfg.house) houseTick(s);
      rulesTick(s);
      if (s.phase !== PH.PLAY) break;
      s.clock -= DT;
      if (s.clock <= 0 && s.ball.mode !== BM.SHOT && !hanging(s)) {
        s.clock = 0;
        endQuarter(s);
      }
      break;
    }
    case PH.GOAL: {
      s.pt -= DT;
      // (in a shootout they stay where they are till there's something won)
      const party = !s.so || soSettled(s, 1);
      for (const p of s.P) {
        if (p.st === PS.BOX) continue;
        if (p.st === PS.LEAP) falling(s, p);
        else if (p.st === PS.DOWN) {
          p.stT -= DT;
          // up off the floor and into it
          if (p.stT <= 0) p.st = p.id === s.lastScorer ? PS.CELEB : PS.FREE;
        }
        if (!p.gk && p.st === PS.CELEB && party) {
          if (p.id !== s.lastScorer) {
            mobScorer(s, p);
            continue;
          }
          // scored from on top of the goalie: he runs it back out to them
          const to = partySpot(p);
          if (Math.abs(to.x - p.x) > 1) steerTo(p, to.x, to.y, 19);
        }
        // the other lot: a second to take it in, then they'd sooner be anywhere else
        const by = s.P[s.lastScorer];
        if (!p.gk && p.st === PS.FREE && by && by.team !== p.team && party) {
          if (s.pt < (s.cfg.first ? 3.4 : 4.2) - 0.35 - p.slot * 0.06) {
            const c = partySpot(by);
            trudge(p, c.x, c.y);
            continue;
          }
        }
        if (p.st !== PS.LEAP) {
          p.vx *= 0.93;
          p.vy *= 0.93;
        }
        p.x += p.vx * DT;
        p.y += p.vy * DT;
        if (!p.gk) clampRink(p, PR);
      }
      ballTick(s);
      if (s.pt <= 0) {
        if (s.so) shootoutNext(s, 1);
        else if (s.q > 4 || (s.q === 4 && s.clock <= 0 && s.score[0] !== s.score[1]) || (s.cfg.first && Math.max(s.score[0], s.score[1]) >= s.cfg.first)) finish(s);
        else if (s.clock <= 0) endQuarter(s);
        else setupFaceoff(s);
      }
      break;
    }
    case PH.WHISTLE: {
      s.pt -= DT;
      const b = s.ball;
      const watch = !!s.ps && (!!s.so || s.ps.shot);
      if (watch) onlookers(s);
      else {
        if ((s.tick & 7) === 0) teamThink(s, 0);
        if ((s.tick & 7) === 4) teamThink(s, 1);
        for (const p of s.P) playerTick(s, p, inp, false);
        collide(s);
      }
      if (b.owner >= 0 && !watch) {
        const c = s.P[b.owner];
        for (const o of s.P) {
          if (o.team === c.team || o.st === PS.BOX || o.gk) continue;
          const d = dist(o, c);
          if (d < 9 && d > 0.01) {
            o.x += ((o.x - c.x) / d) * (9 - d) * 0.2;
            o.y += ((o.y - c.y) / d) * (9 - d) * 0.2;
          }
        }
      }
      ballTick(s);
      if (s.pt <= 0) {
        if (s.ps) {
          if (s.ps.shot) {
            if (s.so) shootoutNext(s, 0);
            else setupFaceoff(s);
          } else setupPenaltyShot(s);
        } else s.phase = PH.PLAY;
      }
      break;
    }
    case PH.FINAL:
      finalTick(s);
      break;
    case PH.QEND: {
      s.pt -= DT;
      for (const p of s.P) {
        if (p.st === PS.LEAP) {
          falling(s, p);
          p.x += p.vx * DT;
          p.y += p.vy * DT;
          continue;
        }
        if (p.st === PS.DOWN && (p.stT -= DT) <= 0) p.st = PS.FREE;
        if (p.st === PS.FREE && !p.gk) breather(s, p);
        else {
          p.vx *= 0.9;
          p.vy *= 0.9;
        }
      }
      spare(s);
      if (s.pt <= 0) {
        if (s.q >= 4 && s.score[0] !== s.score[1]) finish(s);
        else if (s.q >= 4 && s.cfg.soTie) {
          // cup rules: level at the horn goes straight to penalty shots
          s.so = { r: [[], []], t: 0 };
          ev(s, { k: 'soStart' });
          nextShooter(s);
        } else {
          s.q++;
          s.clock = s.cfg.qLen;
          setupFaceoff(s);
          if (s.q > 4) ev(s, { k: 'overtime' });
        }
      }
      break;
    }
  }
  Object.assign(s.prev[0], inp[0]);
  Object.assign(s.prev[1], inp[1]);
}

/** Ease a man toward a spot at up to vmax, legs going. */
function steerTo(p: P, tx: number, ty: number, vmax: number) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const sp = Math.min(vmax, d * 2.5);
  const vx = d > 0.05 ? (dx / d) * sp : 0;
  const vy = d > 0.05 ? (dy / d) * sp : 0;
  const k = Math.min(1, DT * 5);
  p.vx += (vx - p.vx) * k;
  p.vy += (vy - p.vy) * k;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  const v = Math.hypot(p.vx, p.vy);
  if (v > 1.5) p.face = Math.atan2(p.vy, p.vx);
  p.run += v * DT;
}

/** Between quarters: whoever had the best of it is left where he is, his nearest two come over to him, and everybody else goes
 *  for a drink. Nothing here touches the play either. */
function breather(s: S, p: P) {
  const on = s.P[s.man] as P | undefined;
  if (!on || s.pt > 2.75 - p.slot * 0.05) {
    // pulling up
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    clampRink(p, PR);
    return;
  }
  const near = s.P.filter((o) => o.team === on.team && !o.gk && o.id !== on.id && o.st !== PS.BOX)
    .sort((a, b) => dist(a, on) - dist(b, on) || a.id - b.id)
    .slice(0, 2)
    .sort((a, b) => a.y - b.y || a.id - b.id);
  const i = near.indexOf(p);
  // (off the boards, so there's room to stand back and look at him)
  if (p.id === on.id) steerTo(p, clamp(p.x, -HL + 24, HL - 24), clamp(p.y, -HW + 11, HW - 11), 6);
  else if (i >= 0) {
    const sd = near.length < 2 ? (p.y < on.y ? -1 : 1) : i ? 1 : -1;
    steerTo(p, clamp(on.x + dirOf(on.team) * (on.gk ? 1.5 : 3.6), -HL + 5, HL - 5), clamp(on.y + sd * (on.gk ? 6 : 5), -HW + 4, HW - 4), 13);
    if (Math.hypot(p.vx, p.vy) < 4) p.face += angDiff(Math.atan2(on.y - p.y, on.x - p.x), p.face) * Math.min(1, DT * 6);
  } else trudge(p, on.x, on.y);
  for (const o of s.P) {
    const d = dist(p, o);
    if (o.id === p.id || d > 2.7 || d < 0.01 || o.st === PS.BOX) continue;
    p.x += ((p.x - o.x) / d) * (2.7 - d) * 0.25;
    p.y += ((p.y - o.y) / d) * (2.7 - d) * 0.25;
  }
  clampRink(p, PR);
}

/** And the ball, that nobody wants: with whoever has it, or rolling to a stop. */
function spare(s: S) {
  const b = s.ball;
  if (b.mode === BM.HELD) return ballTick(s);
  if (b.mode !== BM.LOOSE) return;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.z += b.vz * DT;
  b.vz -= 32 * DT;
  if (b.z < 0.2) {
    b.z = 0.2;
    b.vz = b.vz < -5 ? -b.vz * 0.5 : 0;
    b.vx *= 0.97;
    b.vy *= 0.97;
  }
  const n = clampRink(b, 0.35);
  const dot = n ? b.vx * n[0] + b.vy * n[1] : 0;
  if (n && dot < 0) {
    b.vx = (b.vx - 2 * dot * n[0]) * 0.6;
    b.vy = (b.vy - 2 * dot * n[1]) * 0.6;
  }
}

/** A goal's gone in: the crew run to the man who scored it and bounce around him, on the net side so a camera out in
 *  the rink sees all of them. Nothing here touches the play: the next face-off sets everyone's spot. */
function mobScorer(s: S, p: P) {
  const f = partySpot(s.P[s.lastScorer]);
  const t0 = s.cfg.first ? 3.4 : 4.2;
  const dir = dirOf(p.team);
  const mates = s.P.filter((o) => o.team === p.team && !o.gk && o.id !== s.lastScorer).sort((a, b) => a.y - b.y || a.id - b.id);
  const i = mates.indexOf(p);
  // spread by where they already are, top to bottom, so nobody crosses
  const [tx, ty] = mobSpot(f, i, mates.length, dir);
  const late = 0.15 + i * 0.09;
  if (s.pt > t0 - late) {
    p.vx *= 0.93;
    p.vy *= 0.93;
    return;
  }
  steerTo(p, tx, ty, 23);
  // round anyone standing in the road
  for (const o of s.P) {
    if (o.id === p.id) continue;
    const dx = p.x - o.x;
    const dy = p.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d < 2.7 && d > 0.01) {
      p.x += (dx / d) * (2.7 - d) * 0.25;
      p.y += (dy / d) * (2.7 - d) * 0.25;
    }
  }
  clampRink(p, PR);
  if (Math.hypot(p.vx, p.vy) < 5) {
    const w = Math.atan2(f.y - p.y, f.x - p.x) - p.face;
    p.face += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, DT * 7);
  }
}

/** After the final horn: the winners pile in on whoever scored last (or wherever they are), their goalie throws his
 *  arms up; the losers coast off toward their bench. */
function finalTick(s: S) {
  s.pt += DT;
  for (const p of s.P)
    if (p.st === PS.LEAP) {
      falling(s, p);
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
  const w = s.winner;
  if (w < 0) return;
  const mob = s.P.filter((p) => p.team === w && !p.gk && p.st !== PS.BOX);
  if (!mob.length) return;
  if (s.so && s.so.t !== w) {
    // a stop won it: they're all on their way to the goalie
    const g = goalieOf(s, w);
    g.st = PS.CELEB;
    for (const p of mob) mobKeeper(s, p, g);
    for (const p of s.P)
      if (p.team !== w && !p.gk && p.st !== PS.BOX && p.st !== PS.LEAP) {
        if (p.st === PS.CELEB) p.st = PS.FREE;
        trudge(p, g.x, g.y);
      }
    return;
  }
  const ls = s.P[s.lastScorer];
  let cx = 0;
  let cy = 0;
  if (ls && ls.team === w && !ls.gk && ls.st !== PS.BOX) {
    cx = ls.x;
    cy = ls.y;
  } else {
    for (const p of mob) {
      cx += p.x / mob.length;
      cy += p.y / mob.length;
    }
  }
  cx = clamp(cx, -HL + 12, HL - 12);
  cy = clamp(cy, -HW + 8, HW - 8);
  // round the back of him, open towards the middle of the floor, where a camera has room to see his face. From one side
  // to the other as they come, so nobody has to cross
  const back = pileBack(cx, cy, w);
  const across = (p: P) => (p.y - cy) * Math.cos(back) - (p.x - cx) * Math.sin(back);
  const mates = mob.filter((p) => !(ls && p.id === ls.id && ls.team === w)).sort((a, b) => across(a) - across(b) || a.id - b.id);
  mob.forEach((p) => {
    if (p.st === PS.LEAP) return;
    if (p.st === PS.DOWN) {
      p.stT -= DT;
      if (p.stT <= 0) p.st = PS.FREE;
      return;
    }
    const centre = ls && p.id === ls.id && ls.team === w;
    const i = mates.indexOf(p);
    const a = back + (mates.length > 1 ? ((i / (mates.length - 1)) * 2 - 1) * 1.85 : 0.9);
    const r = centre ? 0 : 3.8;
    steerTo(p, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 21);
    if (centre || Math.hypot(p.x - (cx + Math.cos(a) * r), p.y - (cy + Math.sin(a) * r)) < 3) p.st = PS.CELEB;
  });
  const g = goalieOf(s, w);
  if (g.st !== PS.BOX && s.pt > 0.25) g.st = PS.CELEB;
  s.P.forEach((p) => {
    if (p.team === w || p.gk || p.st === PS.BOX || p.st === PS.LEAP) return;
    if (p.st === PS.DOWN) {
      p.stT -= DT;
      if (p.stT <= 0) p.st = PS.FREE;
      return;
    }
    if (p.st === PS.CELEB) p.st = PS.FREE;
    trudge(p, cx, cy);
  });
}

/** A stop's just won it: down the floor to the goalie, and across the front of him from side to side. */
function mobKeeper(s: S, p: P, g: P) {
  if (p.st === PS.LEAP) return;
  if (p.st === PS.DOWN) {
    p.stT -= DT;
    if (p.stT <= 0) p.st = PS.FREE;
    return;
  }
  const mates = s.P.filter((o) => o.team === g.team && !o.gk && o.st !== PS.BOX).sort((a, b) => a.y - b.y || a.id - b.id);
  const i = mates.indexOf(p);
  const a = mates.length > 1 ? ((i / (mates.length - 1)) * 2 - 1) * 1.5 : 0.4;
  const tx = g.x + Math.cos(a) * 4.6 * dirOf(g.team);
  const ty = g.y + Math.sin(a) * 5.2;
  steerTo(p, tx, ty, 27);
  const d = Math.hypot(tx - p.x, ty - p.y);
  p.st = d < 3 ? PS.CELEB : PS.FREE;
  if (d < 3) {
    const w = Math.atan2(g.y - p.y, g.x - p.x) - p.face;
    p.face += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, DT * 8);
  }
}

/** Either side of a shot with only two men in it. Before: the next one walks up to the ball. After: whoever came out of it well
 *  lets everybody know, and the other one's got a long walk to think it over. Everybody else stays by the boards. */
function onlookers(s: S) {
  const ps = s.ps!;
  const sh = s.P[ps.p];
  const g = goalieOf(s, 1 - sh.team);
  const won = ps.shot && soSettled(s, 0);
  for (const p of s.P) {
    if (p.st === PS.BOX) continue;
    if (p.st === PS.LEAP) {
      falling(s, p);
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    } else if (p.st === PS.DOWN) {
      p.stT -= DT;
      p.vx *= 0.9;
      p.vy *= 0.9;
      if (p.stT <= 0) p.st = PS.FREE;
    } else if (p === sh && !ps.shot) steerTo(p, -4 * dirOf(p.team), 0, 10);
    else if (p === sh) {
      p.st = PS.FREE;
      trudge(p, g.x, g.y);
    } else {
      p.vx *= 0.8;
      p.vy *= 0.8;
      // (a beat to see where it went first)
      if (!ps.shot || p.team !== g.team || s.pt > (won ? 0.85 : 1.55)) continue;
      if (won && !p.gk) mobKeeper(s, p, g);
      else p.st = PS.CELEB;
    }
  }
}

/** Beaten: head down, off toward his bench, and quicker about it while he's in the way of the pile round (cx, cy). */
function trudge(p: P, cx: number, cy: number) {
  let bx = (p.team === 0 ? -1 : 1) * 24;
  if (Math.hypot(bx - cx, HW - 6 - cy) < 30) bx = cx > 0 ? -34 : 34;
  const tx = bx + (p.slot - 2) * 4 - p.x;
  const ty = HW - 6 - p.y;
  const L = Math.hypot(tx, ty);
  const d = Math.hypot(p.x - cx, p.y - cy) || 0.01;
  const ox = (p.x - cx) / d;
  const oy = (p.y - cy) / d;
  const near = clamp((23 - d) / 8, 0, 1);
  let ux = L > 0.6 ? tx / L : 0;
  let uy = L > 0.6 ? ty / L : 0;
  const out = near * (1.3 - Math.min(0, ux * ox + uy * oy));
  ux += ox * out;
  uy += oy * out;
  steerTo(p, clamp(p.x + ux * 8, -HL + 5, HL - 5), clamp(p.y + uy * 8, -HW + 4, HW - 4), 5.5 + 9 * near);
}

/** Shootout: the next shooter walks out. Each side goes down its runners, best shot first. */
function nextShooter(s: S) {
  const so = s.so!;
  const t = so.t;
  const order = s.P.filter((p) => p.team === t && !p.gk && p.st !== PS.BOX).sort((a, b) => b.a.sht + b.a.pow * 0.3 - (a.a.sht + a.a.pow * 0.3));
  const sh = order[so.r[t].length % Math.max(1, order.length)];
  s.ps = { p: sh.id, t: 0, shot: false, live: false };
  psPlace(s);
  if (s.cfg.human[t]) s.ctrl[t] = sh.id;
  // (he's a few steps to walk up to it)
  sh.x = -13 * dirOf(t);
  const b = s.ball;
  b.owner = -1;
  b.mode = BM.DEAD;
  b.x = -2.5 * dirOf(t);
  b.y = 0;
  b.z = 0.2;
  b.vx = b.vy = b.vz = 0;
  s.phase = PH.WHISTLE;
  s.pt = 1.4;
  s.why = `SHOOTOUT · ROUND ${so.r[t].length + 1}`;
  ev(s, { k: 'soNext', p: sh.id, t, v: so.r[t].length + 1 });
}

/** Bank the attempt just taken and either call it or send out the next shooter. */
function shootoutNext(s: S, scored: number) {
  const so = s.so!;
  const over = soSettled(s, scored);
  so.r[so.t].push(scored);
  if (over) {
    s.ps = null;
    finish(s);
    return;
  }
  so.t = 1 - so.t;
  nextShooter(s);
}

function finish(s: S) {
  s.phase = PH.FINAL;
  s.pt = 0;
  const so = s.so && !s.cfg.shootout ? soTally(s) : null;
  s.winner = so ? (so[0] > so[1] ? 0 : 1) : s.score[0] > s.score[1] ? 0 : 1;
  // the pile's on one of the winners, whoever it was that scored last
  const hero = s.so || s.cfg.shootout ? -1 : heroOf(s, s.winner);
  if (hero >= 0) s.lastScorer = hero;
  ev(s, { k: 'final', t: s.winner });
}

export function ppState(s: S): [number, number] {
  // 3 ON 3 has no penalties: the two on each bench are just sitting it out
  if (s.cfg.three) return [0, 0];
  let a = 0;
  let b = 0;
  for (const p of s.P) if (p.st === PS.BOX) p.team === 0 ? a++ : b++;
  return [a, b];
}
