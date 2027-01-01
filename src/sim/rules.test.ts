import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { mirrorEvents, pack, unpack } from '../game/codec';
import { createState, defaultCfg, fightResult, step } from './sim';
import { BM, GOAL_DEPTH, GOAL_H, GOAL_HALF, GOAL_X, GRIT_TIME, OUT, PH, PS, RAGE_AT, RAGE_TIME, S, STY, noInput, styLinks } from './types';

const idle: any = [noInput(), noInput()];

function fresh(street = false): S {
  const cfg = defaultCfg();
  cfg.human = [false, false];
  cfg.street = street;
  return createState(cfg, [TEAMS[3], TEAMS[4]], 77);
}

/** Run until the opening face-off is over. */
function toPlay(s: S) {
  let n = 0;
  while (s.phase === PH.FACEOFF && n++ < 600) step(s, idle);
  expect(s.phase).toBe(PH.PLAY);
}

function runUntil(s: S, pred: (kinds: string[]) => boolean, max = 600): string[] {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) {
    step(s, idle);
    for (const e of s.ev) seen.push(e.k + (e.s ? ':' + e.s : ''));
    if (pred(seen)) break;
  }
  return seen;
}

describe('box lacrosse rules', () => {
  it('HIT in a winding-up shooter\'s lane lays the defender out, and he gets up after', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    // their man (7) has it at our end, winding up; our man (2) stands between him and our net
    const c = s.P[7];
    const d = s.P[2];
    s.ball.owner = 7;
    s.ball.mode = BM.HELD;
    s.poss = 1;
    c.x = -30;
    c.y = 6;
    c.vx = c.vy = 0;
    c.aiCharge = 0;
    c.charge = 0.4;
    d.x = -38;
    d.y = 4;
    d.vx = d.vy = 0;
    d.cdHit = 0;
    d.st = PS.FREE;
    s.ctrl[0] = 2;
    const hit = { ...noInput(), c: true };
    step(s, [hit, noInput()] as any);
    expect(d.st).toBe(PS.HIT);
    expect(d.lay).toBe(true);
    for (let i = 0; i < 120 && d.lay; i++) step(s, idle);
    expect(d.lay).toBe(false);
    // out of the play for a beat: the slide plus a scramble up
    expect([PS.STAGGER, PS.FREE]).toContain(d.st);
  });

  it('floats a long pass over a man standing in the middle of the lane', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    for (const o of s.P) {
      if (o.gk) continue;
      o.x = o.team ? 40 : -40;
      o.y = o.id % 2 ? 28 : -28;
      o.vx = o.vy = 0;
      o.st = PS.FREE;
    }
    const a = s.P[1];
    const r = s.P[3];
    const d = s.P[8];
    a.x = -12;
    a.y = 0;
    r.x = 22;
    r.y = 0;
    d.x = 5;
    d.y = 0.6;
    s.ball.owner = 1;
    s.ball.mode = BM.HELD;
    s.poss = 0;
    s.ctrl[0] = 1;
    step(s, [{ ...noInput(), a: true, mx: 1 }, noInput()] as any);
    expect(s.ball.mode).toBe(BM.PASS);
    expect(s.ball.tgt).toBe(3);
    expect(s.ev.find((e) => e.k === 'pass')?.v).toBe(1);
    let top = 0;
    for (let i = 0; i < 40 && s.ball.mode === BM.PASS; i++) {
      step(s, idle);
      if (Math.abs(s.ball.x - 5) < 2) top = Math.max(top, s.ball.z);
    }
    // over his stick where he stands
    expect(top).toBeGreaterThan(7.5);
  });

  it('plays a shootout: shots in turn, five each then sudden death, and the winner scored more', () => {
    for (const seed of [3, 11, 29, 40]) {
      const cfg = defaultCfg();
      cfg.human = [false, false];
      cfg.shootout = true;
      const s = createState(cfg, [TEAMS[1], TEAMS[5]], seed);
      const clock = s.clock;
      let shots = 0;
      for (let i = 0; i < 60 * 60 * 6 && s.phase !== PH.FINAL; i++) {
        step(s, idle);
        for (const e of s.ev) if (e.k === 'pshot') shots++;
      }
      expect(s.phase).toBe(PH.FINAL);
      const [a, b] = s.so!.r;
      expect(a.length + b.length).toBe(shots);
      // the side that went first is never more than one attempt ahead
      expect(a.length - b.length).toBeGreaterThanOrEqual(0);
      expect(a.length - b.length).toBeLessThanOrEqual(1);
      expect(s.score[0]).toBe(a.reduce((x, y) => x + y, 0));
      expect(s.score[1]).toBe(b.reduce((x, y) => x + y, 0));
      expect(s.score[0]).not.toBe(s.score[1]);
      expect(s.winner).toBe(s.score[0] > s.score[1] ? 0 : 1);
      if (a.length > 5) expect(a.length).toBe(b.length);
      expect(s.clock).toBe(clock);
    }
  });

  it('nobody jumps about while one man has his go, and the crew ends up round whoever won it', () => {
    let stops = 0;
    for (const seed of [3, 11, 29, 40, 41, 52]) {
      const cfg = defaultCfg();
      cfg.human = [false, false];
      cfg.shootout = true;
      const s = createState(cfg, [TEAMS[1], TEAMS[5]], seed);
      let was = s.P.map((p) => [p.x, p.y]);
      for (let i = 0; i < 60 * 60 * 6 && !(s.phase === PH.FINAL && s.pt > 4); i++) {
        step(s, idle);
        // (the next one's called: everybody to his place)
        // (goalies throw themselves about: that's their job)
        if (!s.ev.some((e) => e.k === 'soNext')) s.P.forEach((p, k) => !p.gk && expect(Math.hypot(p.x - was[k][0], p.y - was[k][1])).toBeLessThan(0.7));
        was = s.P.map((p) => [p.x, p.y]);
      }
      const w = s.winner;
      const stop = s.so!.t !== w;
      if (stop) stops++;
      const star = stop ? s.P[w * 6 + 5] : s.P[s.lastScorer];
      expect(star.team).toBe(w);
      for (const p of s.P) if (p.team === w && !p.gk) expect(Math.hypot(p.x - star.x, p.y - star.y)).toBeLessThan(9);
    }
    expect(stops).toBeGreaterThan(0);
    expect(stops).toBeLessThan(6);
  });

  it('cup rules: level at the horn goes to a shootout that decides it without touching the score', () => {
    for (const seed of [5, 17]) {
      const cfg = defaultCfg();
      cfg.human = [false, false];
      cfg.soTie = true;
      const s = createState(cfg, [TEAMS[2], TEAMS[3]], seed);
      s.q = 4;
      s.clock = 1;
      s.score = [4, 4];
      const seen: string[] = [];
      for (let i = 0; i < 60 * 60 * 8 && s.phase !== PH.FINAL; i++) {
        step(s, idle);
        for (const e of s.ev) seen.push(e.k);
        // keep it level at the horn: nothing goes in during the last second
        if (!s.so && s.phase === PH.GOAL) throw new Error('scored in the last second');
      }
      expect(seen).toContain('soStart');
      expect(seen).not.toContain('overtime');
      expect(s.phase).toBe(PH.FINAL);
      expect(s.score).toEqual([4, 4]);
      const [a, b] = s.so!.r.map((r) => r.reduce((x, y) => x + y, 0));
      expect(a).not.toBe(b);
      expect(s.winner).toBe(a > b ? 0 : 1);
    }
  });

  it('runs a penalty shot: one on one, clocks stopped, then a draw at centre', () => {
    const s = fresh();
    toPlay(s);
    const clock = s.clock;
    s.ps = { p: 2, t: 0, shot: false, live: false };
    s.phase = PH.WHISTLE;
    s.pt = 0.05;
    const seen = runUntil(s, (k) => k.includes('pshot'));
    expect(seen).toContain('pshot');
    expect(s.ps?.live).toBe(true);
    expect(s.ball.owner).toBe(2);
    const still = s.P[8];
    const at = [still.x, still.y];
    const after = runUntil(s, (k) => k.some((x) => x.startsWith('psEnd') || x.startsWith('goal')), 60 * 12);
    expect(after.some((x) => x.startsWith('psEnd') || x.startsWith('goal'))).toBe(true);
    // nobody but the shooter and the goalie moved, and the game clock never ran
    expect(Math.hypot(still.x - at[0], still.y - at[1])).toBeLessThan(1);
    expect(s.clock).toBe(clock);
    runUntil(s, (k) => k.includes('faceoffSet'), 60 * 6);
    expect(s.ps).toBe(null);
  });

  it('opens with a face-off that someone wins', () => {
    const s = fresh();
    toPlay(s);
    expect(s.ball.owner).toBeGreaterThanOrEqual(0);
    expect(s.ts[0].fo + s.ts[1].fo).toBe(1);
  });

  it('calls a shot-clock violation and hands the ball over', () => {
    const s = fresh();
    toPlay(s);
    const had = s.poss;
    s.sc = 0.02;
    const seen = runUntil(s, (k) => k.includes('whistle:SHOT CLOCK'), 30);
    expect(seen).toContain('whistle:SHOT CLOCK');
    expect(s.poss).toBe(1 - had);
    expect(s.sc).toBe(30);
  });

  it('calls 8 seconds when the ball stays in the back court', () => {
    const s = fresh();
    toPlay(s);
    const t = s.poss;
    const c = s.P[s.ball.owner];
    c.x = t === 0 ? -60 : 60;
    s.crossed = false;
    s.eight = 0.02;
    const seen = runUntil(s, (k) => k.some((x) => x.startsWith('whistle')), 30);
    expect(seen).toContain('whistle:8 SECONDS');
    expect(s.poss).toBe(1 - t);
  });

  it('calls over-and-back in league rules but not street rules', () => {
    for (const street of [false, true]) {
      const s = fresh(street);
      toPlay(s);
      const t = s.poss;
      const c = s.P[s.ball.owner];
      s.crossed = true;
      c.x = t === 0 ? -20 : 20;
      c.vx = 0;
      const seen = runUntil(s, (k) => k.some((x) => x.startsWith('whistle')), 3);
      expect(seen.includes('whistle:OVER AND BACK')).toBe(!street);
    }
  });

  it('lets it go back over halfway till it has been properly over', () => {
    for (const [far, called] of [[6, false], [20, true]] as const) {
      const s = fresh();
      toPlay(s);
      const t = s.poss;
      const d = t === 0 ? 1 : -1;
      const c = s.P[s.ball.owner];
      s.crossed = false;
      for (const x of [far, -9]) {
        c.x = x * d;
        c.vx = 0;
        const seen = runUntil(s, (k) => k.some((e) => e.startsWith('whistle')), 2);
        expect(seen.includes('whistle:OVER AND BACK')).toBe(x < 0 && called);
      }
    }
  });

  it('sends a penalised player to the box and lets him out', () => {
    const s = fresh();
    toPlay(s);
    const off = s.P[7];
    off.st = PS.BOX;
    off.box = 0.5;
    off.x = 9;
    off.y = -46;
    const seen = runUntil(s, (k) => k.includes('boxout'), 120);
    expect(seen).toContain('boxout');
    expect(off.st).not.toBe(PS.BOX);
  });

  it('keeps runners out of the crease', () => {
    const s = fresh();
    toPlay(s);
    const p = s.P[1];
    // flat out at the net for a second and a half: he never gets past the line
    p.x = 72;
    p.y = 1;
    for (let i = 0; i < 90; i++) {
      p.vx = 28;
      p.vy = 0;
      step(s, idle);
      expect(Math.hypot(p.x - 88, p.y)).toBeGreaterThan(9);
    }
    // the only way in is through the air, and then he scrambles straight back out
    p.x = 86;
    p.y = 0.4;
    p.vx = p.vy = 0;
    let n = 0;
    while (Math.hypot(p.x - 88, p.y) <= 9 && n++ < 120) step(s, idle);
    expect(n).toBeLessThan(60);
  });

  it('a goal adds to the score and goes back to a face-off', () => {
    const s = fresh();
    toPlay(s);
    // put the ball on a shooter's stick right in front and force the result
    const sh = s.P[1];
    sh.x = 70;
    sh.y = 3;
    s.ball.owner = sh.id;
    s.ball.mode = BM.HELD;
    s.poss = 0;
    s.crossed = true;
    let scored = false;
    for (let tries = 0; tries < 400 && !scored; tries++) {
      // keep re-arming a perfect wind-up until one goes in
      if (s.phase === PH.PLAY && s.ball.owner !== sh.id && s.ball.mode !== BM.SHOT) {
        for (const p of s.P) if (p.st === PS.DOWN || p.st === PS.STAGGER) p.st = PS.FREE;
        sh.st = PS.FREE;
        sh.x = 70;
        sh.y = 3;
        s.ball.owner = sh.id;
        s.ball.mode = BM.HELD;
        s.poss = 0;
        s.crossed = true;
        s.sc = 30;
      }
      if (s.ball.owner === sh.id) {
        sh.aiCharge = 0.9;
        sh.charge = 0.9;
        sh.think = 10;
      }
      step(s, idle);
      if (s.ev.some((e) => e.k === 'goal' && e.t === 0)) scored = true;
    }
    expect(scored).toBe(true);
    expect(s.score[0]).toBe(1);
    expect(s.phase).toBe(PH.GOAL);
    runUntil(s, (k) => k.includes('faceoffSet'), 600);
    expect(s.phase).toBe(PH.FACEOFF);
  });

  it('a ball that goes in stays in: down the string to the floor, whatever corner it went in by', () => {
    for (const d of [1, -1])
      for (const y of [-2.9, 0, 2.9])
        for (const z of [0.4, 4.6]) {
          const s = fresh();
          toPlay(s);
          const t = d > 0 ? 0 : 1;
          for (const p of s.P) p.x = -d * (30 + p.slot * 4);
          Object.assign(s.ball, { mode: BM.SHOT, owner: -1, from: t * 6 + 1, fromTeam: t, x: d * 84, y, z, vx: d * 90, vy: y * 3, vz: 0, out: OUT.GOAL, ty: y, tz: z, life: 0.1, miss: 4095 });
          for (let i = 0; i < 12 && s.phase === PH.PLAY; i++) step(s, idle);
          expect(s.phase).toBe(PH.GOAL);
          for (let i = 0; i < 90; i++) {
            step(s, idle);
            const deep = (s.ball.x * d - GOAL_X) / GOAL_DEPTH;
            expect(deep).toBeGreaterThan(0);
            expect(deep).toBeLessThan(0.95);
            expect(Math.abs(s.ball.y)).toBeLessThan(GOAL_HALF * (1 - 0.45 * deep));
            if (i > 2) expect(s.ball.z).toBeLessThan(GOAL_H * (1 - deep) + 0.3);
          }
          expect(s.ball.z).toBeCloseTo(0.2, 1);
        }
  });

  it('tied after four quarters goes to sudden death', () => {
    const s = fresh();
    toPlay(s);
    s.q = 4;
    s.clock = 0.02;
    s.score = [3, 3];
    const seen = runUntil(s, (k) => k.includes('overtime'), 400);
    expect(seen).toContain('overtime');
    expect(s.q).toBe(5);
  });
});

describe('grit and rampage', () => {
  it('two unspent bars go off as a RAMPAGE: longer, and it burns out', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    s.grit = [RAGE_AT, 0];
    const go = noInput();
    go.g = true;
    step(s, [go, noInput()]);
    expect(s.ev.find((e) => e.k === 'grit')?.v).toBe(2);
    expect(s.rage[0]).toBe(1);
    expect(s.gritT[0]).toBeCloseTo(RAGE_TIME, 1);
    expect(s.grit[0]).toBe(0);
    const seen = runUntil(s, (k) => k.includes('gritEnd'), 60 * 20);
    expect(seen).toContain('gritEnd');
    expect(s.rage[0]).toBe(0);
  });

  it('one bar is plain GRIT, and a won scrap never knocks a fuller meter back', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    s.grit = [1.4, 0];
    const go = noInput();
    go.g = true;
    step(s, [go, noInput()]);
    expect(s.ev.find((e) => e.k === 'grit')?.v).toBe(1);
    expect(s.rage[0]).toBe(0);
    expect(s.gritT[0]).toBeCloseTo(GRIT_TIME, 1);
    const t = fresh();
    toPlay(t);
    t.grit = [1.6, 1.2];
    fightResult(t, 2, 8, 0);
    expect(t.grit[0]).toBeCloseTo(1.6);
    expect(t.grit[1]).toBe(0);
  });

  it('the rampage flag crosses the wire, mirrored', () => {
    const a = fresh();
    toPlay(a);
    a.rage = [1, 0];
    const b = fresh();
    unpack(b, pack(a), true, 1);
    expect(b.rage).toEqual([0, 1]);
    a.so = { r: [[1], []], t: 1 };
    unpack(b, pack(a), false, 1);
    expect(b.rage).toEqual([1, 0]);
    expect(b.so).toEqual({ r: [[1], []], t: 1 });
  });
});

describe('wall spin', () => {
  it('a dodge with the ball tight to the boards rolls off them along the wall', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    const p = s.P[2];
    // clear the floor around him so only the boards matter
    for (const o of s.P) if (o.id !== 2 && !o.gk) Object.assign(o, { x: -60, y: 0, vx: 0, vy: 0 });
    Object.assign(p, { x: 10, y: 39.5, vx: 16, vy: 0, face: 0, st: PS.FREE, cdDodge: 0, stam: 1 });
    s.ball.owner = 2;
    s.ball.mode = BM.HELD;
    s.ctrl[0] = 2;
    const tap = noInput();
    tap.c = true;
    tap.mx = 0;
    tap.my = 1; // pushing into the boards
    step(s, [tap, noInput()]);
    const d = s.ev.find((e) => e.k === 'dodge');
    expect(d?.s).toBe('wall');
    expect(p.st).toBe(PS.DODGE);
    // along the wall (+x, the way he was going) and off it (-y), never into it
    expect(p.vx).toBeGreaterThan(20);
    expect(p.vy).toBeLessThan(0);
    // the same dodge in open floor is a plain one
    const t = fresh();
    toPlay(t);
    t.cfg.human = [true, false];
    const q = t.P[2];
    for (const o of t.P) if (o.id !== 2 && !o.gk) Object.assign(o, { x: -60, y: 0, vx: 0, vy: 0 });
    Object.assign(q, { x: 10, y: 0, vx: 16, vy: 0, face: 0, st: PS.FREE, cdDodge: 0, stam: 1 });
    t.ball.owner = 2;
    t.ball.mode = BM.HELD;
    t.ctrl[0] = 2;
    step(t, [tap, noInput()]);
    expect(t.ev.find((e) => e.k === 'dodge')?.s).toBeUndefined();
  });
});

describe('online snapshots', () => {
  it('mirror a state for the guest', () => {
    const a = fresh();
    toPlay(a);
    for (let i = 0; i < 120; i++) step(a, idle);
    a.score = [2, 5];
    const b = fresh();
    unpack(b, pack(a), true, 1);
    expect(b.score).toEqual([5, 2]);
    expect(b.P[0].x).toBeCloseTo(-a.P[6].x, 1);
    expect(b.P[0].y).toBeCloseTo(a.P[6].y, 1);
    expect(b.ball.x).toBeCloseTo(-a.ball.x, 1);
    if (a.ball.owner >= 0) expect(b.ball.owner).toBe((a.ball.owner + 6) % 12);
    a.so = { r: [[1, 0, 1], [0, 0]], t: 1 };
    unpack(b, pack(a), true, 1);
    expect(b.so).toEqual({ r: [[0, 0], [1, 0, 1]], t: 0 });
    const ev = mirrorEvents([{ k: 'goal', t: 0, p: 2, x: 10 }]);
    expect(ev[0]).toMatchObject({ t: 1, p: 8, x: -10 });
  });
});

describe('style chain', () => {
  it('each kind of move counts once, a turnover breaks it, and the codec carries it', () => {
    const s = fresh();
    toPlay(s);
    s.cfg.human = [true, false];
    const p = s.P[2];
    for (const o of s.P) if (o.id !== 2 && !o.gk) Object.assign(o, { x: -60, y: 0, vx: 0, vy: 0 });
    const wallDodge = () => {
      Object.assign(p, { x: 10, y: 39.5, vx: 16, vy: 0, face: 0, st: PS.FREE, cdDodge: 0, stam: 1 });
      s.ball.owner = 2;
      s.ball.mode = BM.HELD;
      s.poss = 0;
      s.ctrl[0] = 2;
      const tap = noInput();
      tap.c = true;
      tap.my = 1;
      step(s, [tap, noInput()]);
    };
    wallDodge();
    expect(s.sty[0]).toBe(STY.WALL);
    expect(s.ev.some((e) => e.k === 'style' && e.v === 1)).toBe(true);
    // the same move again adds nothing
    p.cdDodge = 0;
    wallDodge();
    expect(styLinks(s.sty[0])).toBe(1);
    // a mirrored snapshot puts it on the other side
    const g = fresh();
    s.sty = [STY.WALL | STY.QS, STY.TAKE];
    unpack(g, pack(s), true, 1);
    expect(g.sty).toEqual([STY.TAKE, STY.WALL | STY.QS]);
    // they get the ball: our chain is gone
    s.ball.owner = -1;
    s.ball.mode = BM.LOOSE;
    Object.assign(p, { x: -60, y: 0, vx: 0, vy: 0, st: PS.FREE });
    Object.assign(s.ball, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, noPickT: 0 });
    Object.assign(s.P[8], { x: 0.5, y: 0, vx: 0, vy: 0, st: PS.FREE });
    s.sty[0] = STY.WALL | STY.FAKE;
    let n = 0;
    while (s.ball.owner < 0 && n++ < 120) step(s, idle);
    expect(s.P[s.ball.owner].team).toBe(1);
    expect(s.sty[0]).toBe(0);
  });
});
