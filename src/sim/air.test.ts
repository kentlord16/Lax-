import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { pack, unpack } from '../game/codec';
import { LEAP_T, leapOk, leapProb, leapReach } from './air';
import { createState, defaultCfg, step } from './sim';
import { BM, GOAL_HALF, GOAL_X, type Input, PH, PS, S, noInput } from './types';

function live(seed = 77, human: [boolean, boolean] = [true, false]): S {
  const cfg = defaultCfg();
  cfg.human = human;
  const s = createState(cfg, [TEAMS[3], TEAMS[4]], seed);
  let n = 0;
  while (s.phase === PH.FACEOFF && n++ < 600) step(s, [noInput(), noInput()]);
  // everybody out of the road
  for (const o of s.P) if (!o.gk) Object.assign(o, { x: 0, y: o.id * 6 - 33, vx: 0, vy: 0, st: PS.FREE });
  s.phase = PH.PLAY;
  s.crossed = true;
  s.sc = 25;
  return s;
}

/** Your man 2 on the run at their net from this far out, ball in his stick. */
function onTheRun(s: S, front: number, y = -5) {
  Object.assign(s.P[2], { x: 88 - front, y, vx: 21, vy: 5, face: 0.2, st: PS.FREE, stam: 1, charge: 0, cdCheck: 0 });
  Object.assign(s.P[11], { x: 85, y: 0, st: PS.FREE });
  s.ball.owner = 2;
  s.ball.mode = BM.HELD;
  s.poss = 0;
  s.ctrl[0] = 2;
}

const press = (over: Partial<Input> = {}): Input => ({ ...noInput(), mx: 1, my: 0.2, b: true, ...over });

describe('the dive', () => {
  it('SHOOT on the run at the crease takes him off his feet; further out it winds up', () => {
    const s = live();
    onTheRun(s, 14);
    expect(leapOk(s, s.P[2])).toBe(true);
    step(s, [press(), noInput()]);
    expect(s.P[2].st).toBe(PS.LEAP);
    expect(s.ev.some((e) => e.k === 'leap' && e.p === 2)).toBe(true);
    const f = live();
    onTheRun(f, 34);
    step(f, [press(), noInput()]);
    expect(f.P[2].st).toBe(PS.FREE);
    expect(f.P[2].charge).toBeGreaterThan(0);
  });

  it('a thumb that’s down a step too soon still gets him up; one that’s been winding up from way out doesn’t', () => {
    const flies = (front: number) => {
      const s = live();
      onTheRun(s, front);
      expect(leapOk(s, s.P[2])).toBe(false);
      for (let i = 0; i < 60; i++) {
        step(s, [press(), noInput()]);
        if (s.P[2].st === PS.LEAP) return true;
      }
      return false;
    };
    const r = leapReach(live());
    expect(flies(r + 1)).toBe(true);
    expect(flies(r + 2.5)).toBe(true);
    expect(flies(r + 12)).toBe(false);
  });

  it('standing still at the crease is just a shot', () => {
    const s = live();
    onTheRun(s, 13);
    s.P[2].vx = s.P[2].vy = 0;
    step(s, [press({ mx: 0, my: 0 }), noInput()]);
    expect(s.P[2].st).toBe(PS.FREE);
  });

  it('letting go shoots in mid-air, hanging on too long shoots for him, and he comes down after', () => {
    for (const hold of [0.3, 2]) {
      const s = live();
      onTheRun(s, 14);
      let shot = -1;
      let down = -1;
      for (let i = 0; i < 80; i++) {
        step(s, [press({ b: i / 60 < hold }), noInput()]);
        for (const e of s.ev) {
          if (e.k === 'shot') {
            shot = i / 60;
            expect(e.s).toContain('air');
            expect(s.P[2].st).toBe(PS.LEAP);
          }
          if (e.k === 'land') down = i / 60;
        }
      }
      expect(shot).toBeGreaterThan(0.1);
      expect(shot).toBeLessThan(LEAP_T);
      expect(down).toBeGreaterThan(shot);
    }
  });

  it('goes across the front of the goalie, never through him', () => {
    for (const y of [-12, -8, -4, 0, 4, 8, 12]) for (const side of [-1, 1]) {
      const s = live();
      onTheRun(s, 15);
      const p = s.P[2];
      const g = s.P[11];
      p.y = y;
      const a = Math.atan2(-y, GOAL_X - p.x);
      Object.assign(p, { vx: Math.cos(a) * 22, vy: Math.sin(a) * 22, face: a });
      let near = 99;
      for (let i = 0; i < 90 && (i < 2 || p.st === PS.LEAP || p.st === PS.DOWN); i++) {
        step(s, [press({ my: i < 1 ? side * 0.5 : side, b: i < 25 }), noInput()]);
        // (the middle of the goalie, wherever he's slid to, to the line of his body: three feet of him each way)
        const [dx, dy, c, n] = [g.x - p.x, g.y - p.y, Math.cos(p.face), Math.sin(p.face)];
        const k = Math.max(-3, Math.min(3, dx * c + dy * n));
        near = Math.min(near, Math.hypot(dx - c * k, dy - n * k));
      }
      expect(near).toBeGreaterThan(1.6);
    }
  });

  it('nobody can poke it off him up there', () => {
    const s = live();
    onTheRun(s, 14);
    step(s, [press(), noInput()]);
    const o = s.P[7];
    let lost = false;
    for (let i = 0; i < 20 && s.ball.owner === 2; i++) {
      Object.assign(o, { x: s.P[2].x - 2.5, y: s.P[2].y, face: 0, st: PS.CHECK, stT: 0.18, resolved: false });
      step(s, [press(), noInput()]);
      lost ||= s.ev.some((e) => e.k === 'strip');
    }
    expect(lost).toBe(false);
    expect(s.P[2].st).toBe(PS.LEAP);
  });

  it('a man set in front of him stuffs it', () => {
    const s = live();
    onTheRun(s, 14);
    step(s, [press(), noInput()]);
    const p = s.P[2];
    const v = Math.hypot(p.vx, p.vy);
    Object.assign(s.P[7], { x: p.x + (p.vx / v) * 2.6, y: p.y + (p.vy / v) * 2.6, vx: 0, vy: 0, st: PS.FREE });
    let ev = null;
    for (let i = 0; i < 14 && !ev; i++) {
      step(s, [press(), noInput()]);
      ev = s.ev.find((e) => e.k === 'stuffed') || null;
    }
    expect(ev).toMatchObject({ p: 7, p2: 2, t: 1 });
    expect(p.st).toBe(PS.DOWN);
    expect(s.ball.owner).not.toBe(2);
  });

  it('it is all about where the goalie went', () => {
    const s = live();
    onTheRun(s, 8, 0);
    const g = s.P[11];
    const far = 0.88 * GOAL_HALF;
    g.y = -1.9;
    const behind = leapProb(s, s.P[2], far, 0.6);
    const at = leapProb(s, s.P[2], -far, 0.6);
    g.y = 0;
    const square = leapProb(s, s.P[2], far, 0.6);
    expect(behind).toBeGreaterThan(square + 0.12);
    expect(square).toBeGreaterThan(at + 0.12);
    // and he learns: the fifth one of the night is harder than the first
    s.lp = [4, 0];
    expect(leapProb(s, s.P[2], far, 0.6)).toBeLessThan(square);
  });
});

describe('the read', () => {
  /** Their man 7 walks in alone on your goalie; you push the stick this way once he shows it. */
  const duel = (seed: number, go: (side: number, shown: boolean) => number) => {
    const s = live(seed);
    Object.assign(s.P[7], { x: -62, y: 6, vx: -18, vy: -2, face: Math.PI, st: PS.FREE, stam: 1 });
    Object.assign(s.P[5], { x: -85, y: 0, st: PS.FREE });
    s.ball.owner = 7;
    s.ball.mode = BM.HELD;
    s.poss = 1;
    let chance = false;
    for (let i = 0; i < 240; i++) {
      const d = s.du;
      step(s, [{ ...noInput(), my: d ? go(d.y, d.t >= d.at) : 0 }, noInput()]);
      chance ||= s.ev.some((e) => e.k === 'chance');
      const sh = s.ev.find((e) => e.k === 'shot');
      if (sh) return { chance, tag: sh.s || '', goal: s.ball.out === 0 };
    }
    return { chance, tag: '', goal: false };
  };
  const tally = (go: (side: number, shown: boolean) => number) => {
    let n = 0;
    let goals = 0;
    let read = 0;
    let fooled = 0;
    for (let k = 1; k <= 60; k++) {
      const r = duel(k, go);
      if (!r.chance || !r.tag.match(/read|fooled/) === (go(1, true) !== 0)) continue;
      n++;
      if (r.goal) goals++;
      if (r.tag.includes('read')) read++;
      if (r.tag.includes('fooled')) fooled++;
    }
    return { n, rate: goals / n, read, fooled };
  };

  it('go where he shows it and you have him; go the other way and it is in', () => {
    const right = tally((side, shown) => (shown ? side : 0));
    const wrong = tally((side, shown) => (shown ? -side : 0));
    expect(right.n).toBeGreaterThan(20);
    expect(wrong.n).toBeGreaterThan(20);
    expect(right.fooled).toBe(0);
    expect(wrong.read).toBe(0);
    expect(right.rate).toBeLessThan(0.2);
    expect(wrong.rate).toBeGreaterThan(0.45);
  });

  it('crosses the wire, mirrored', () => {
    const a = live();
    a.du = { p: 7, y: -1, at: 0.3, rd: 1, t: 0.4, len: 0.8, held: 0 };
    a.so = { r: [[1, 0], [0]], t: 1 };
    const b = live(5);
    unpack(b, pack(a), true, 1);
    expect(b.du).toMatchObject({ p: 1, y: -1, at: 0.3, rd: 1, t: 0.4, len: 0.8 });
    a.so = null as any;
    a.du = null;
    unpack(b, pack(a), true, 1);
    expect(b.du).toBeNull();
  });
});
