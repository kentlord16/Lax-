import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { cfgForDifficulty, createState, step } from './sim';
import { BM, PH, PS, dirOf, noInput } from './types';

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
