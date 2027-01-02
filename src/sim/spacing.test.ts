import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { teamThink } from './ai';
import { cfgForDifficulty, createState, step } from './sim';
import { offBall } from './spacing';
import { BM, GOAL_X, PH, PS, dirOf, noInput, type S } from './types';

describe('off the ball', () => {
  it('goes up the floor in lanes, not in a heap', () => {
    let up = 0;
    let heap = 0;
    for (let g = 0; g < 5; g++) {
      const cfg = cfgForDifficulty(1.5, 45, false);
      cfg.human = [false, false];
      const s = createState(cfg, [TEAMS[4], TEAMS[5]], 400 + g);
      for (let n = 0; n < 60 * 240 && s.phase !== PH.FINAL; n++) {
        step(s, [noInput(), noInput()]);
        const b = s.ball;
        const o = b.mode === BM.HELD && b.owner >= 0 ? s.P[b.owner] : null;
        // somebody's bringing it out
        if (s.phase !== PH.PLAY || !o || dirOf(o.team) * b.x > 5) continue;
        up++;
        const men = s.P.filter((p) => !p.gk && p.st !== PS.BOX && Math.hypot(p.x - b.x, p.y - b.y) > 11);
        if (men.some((p) => men.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 6.5).length > 3)) heap++;
      }
    }
    expect(up).toBeGreaterThan(3000);
    expect(heap / up).toBeLessThan(0.04);
  }, 30000);
});

describe('a ball nobody has', () => {
  /** Everybody down one end, the ball rolling away up the other, and you on the man furthest from it. */
  const away = (auto: boolean): S => {
    const cfg = cfgForDifficulty(1, 60, false);
    cfg.human = [true, false];
    cfg.autoSwitch = auto;
    const s = createState(cfg, [TEAMS[4], TEAMS[5]], 77);
    while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
    for (const p of s.P) if (!p.gk) (p.x = -60 + (p.id % 6) * 11), (p.y = p.team ? 12 : -12);
    Object.assign(s.ball, { mode: BM.LOOSE, owner: -1, x: 30, y: -12, z: 0.2, vx: 12, vy: 0, vz: 0 });
    s.ctrl[0] = 0;
    return s;
  };
  it('puts you on whoever has the best of it', () => {
    const s = away(true);
    for (let n = 0; n < 14; n++) step(s, [noInput(), noInput()]);
    expect(s.ctrl[0]).toBe(4);
    // and he goes for it with nobody's thumb on him
    const x = s.P[4].x;
    for (let n = 0; n < 30; n++) step(s, [noInput(), noInput()]);
    expect(s.P[4].x - x).toBeGreaterThan(2);
  });
  it('leaves you where you are in a drill', () => {
    const s = away(false);
    for (let n = 0; n < 30; n++) step(s, [noInput(), noInput()]);
    expect(s.ctrl[0]).toBe(0);
  });
});

describe('who you are when they have it', () => {
  /** Their man away down the floor with it, your man 0 left behind up the floor and your man 3 between him and the net. */
  const past = (auto = true): S => {
    const cfg = cfgForDifficulty(1, 60, false);
    cfg.human = [true, false];
    cfg.autoSwitch = auto;
    const s = createState(cfg, [TEAMS[4], TEAMS[5]], 91);
    while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
    for (const p of s.P) if (!p.gk) (p.x = 34 + (p.id % 6) * 4), (p.y = p.team ? 14 : -14);
    Object.assign(s.P[0], { x: 24, y: 0, vx: 0, vy: 0, st: PS.FREE });
    Object.assign(s.P[3], { x: -22, y: 3, vx: 0, vy: 0, st: PS.FREE });
    Object.assign(s.P[7], { x: -6, y: 0, vx: 0, vy: 0, st: PS.FREE });
    Object.assign(s.ball, { mode: BM.HELD, owner: 7, fromTeam: 1 });
    s.poss = 1;
    s.ctrl[0] = 0;
    return s;
  };
  const push = (mx: number, my = 0) => [{ ...noInput(), mx, my }, noInput()] as [ReturnType<typeof noInput>, ReturnType<typeof noInput>];

  it('moves you on once he is past the man you had', () => {
    const s = past();
    for (let n = 0; n < 14; n++) step(s, push(-1));
    expect(s.ctrl[0]).toBe(3);
    const t = past(false);
    for (let n = 0; n < 14; n++) step(t, push(-1));
    expect(t.ctrl[0]).toBe(0);
  });

  it('leaves you with a man you have just picked yourself', () => {
    const s = past();
    s.kept[0] = 1.5;
    for (let n = 0; n < 60; n++) step(s, push(-1));
    expect(s.ctrl[0]).toBe(0);
  });

  it('gives the thumb a moment to notice, and listens as soon as it says something new', () => {
    // still pushing back towards our own net, which is where the last man had to go: the new one stands his ground instead
    const a = past();
    let n = 0;
    while (a.ctrl[0] !== 3 && n++ < 30) step(a, push(-1));
    const x = a.P[3].x;
    for (let i = 0; i < 18; i++) step(a, push(-1));
    expect(a.P[3].x).toBeGreaterThan(x - 1.5);
    // a push the other way goes through at once
    const b = past();
    n = 0;
    while (b.ctrl[0] !== 3 && n++ < 30) step(b, push(-1));
    const y = b.P[3].y;
    for (let i = 0; i < 18; i++) step(b, push(0, 1));
    expect(b.lag[0]).toBeLessThanOrEqual(0);
    expect(b.P[3].y - y).toBeGreaterThan(1.5);
    // and one that means it is listened to in the end
    for (let i = 0; i < 40; i++) step(a, push(-1));
    expect(a.lag[0]).toBeLessThanOrEqual(0);
  });
});

describe('a plan does what it says', () => {
  const game = (): S => {
    const cfg = cfgForDifficulty(1, 60, false);
    cfg.human = [true, false];
    const s = createState(cfg, [TEAMS[4], TEAMS[5]], 31);
    while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
    return s;
  };

  it('CRASH NET: three to the net when it’s let go. SPREAD: one', () => {
    const goers = (o: number) => {
      const s = game();
      s.tac[0] = { d: 0, o };
      // everybody standing on his spot, and one on its way in from the right
      [[70, 20], [60, -16], [56, 14], [50, -2], [47, -22]].forEach(([x, y], i) => Object.assign(s.P[i], { x, y, tx: x, ty: y, vx: 0, vy: 0, cutOn: false, set: false }));
      Object.assign(s.ball, { mode: BM.SHOT, owner: -1, fromTeam: 0, x: 74, y: 5, vx: 70, vy: -8 });
      return s.P.slice(0, 5).filter((p) => {
        const it = { ...noInput(), mx: 0, my: 0, spr: false } as any;
        offBall(s, p, it);
        return it.mx * (GOAL_X - p.x) - it.my * p.y > 8;
      }).length;
    };
    expect([-1, 0, 1].map(goers)).toEqual([1, 2, 3]);
  });

  it('PRESS: a second man comes for the ball, and it isn’t you', () => {
    const second = (d: number, me = 0) => {
      const s = game();
      s.tac[0] = { d, o: 0 };
      // their man on his way in with your man 0 in front of him, and the rest of yours on theirs
      const at = [[-34, 2], [-50, 20], [-48, -18], [-62, 12], [-64, -10]];
      at.forEach(([x, y], i) => {
        Object.assign(s.P[i], { x, y, vx: 0, vy: 0 });
        Object.assign(s.P[6 + i], { x: x + (i ? 6 : 5), y, vx: 0, vy: 0 });
      });
      Object.assign(s.ball, { mode: BM.HELD, owner: 6, x: s.P[6].x, y: s.P[6].y });
      s.ctrl[0] = me;
      teamThink(s, 0);
      return s.slide[0];
    };
    expect(second(0)).toBe(-1);
    expect(second(-1)).toBe(-1);
    expect(second(1)).toBeGreaterThan(0);
    // (you're nearest of the rest: somebody else comes)
    const near = second(1);
    expect(second(1, near)).not.toBe(near);
  });
});
