import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { cfgForDifficulty, createState, step } from './sim';
import { BM, PH, PS, dirOf, noInput, type S } from './types';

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
