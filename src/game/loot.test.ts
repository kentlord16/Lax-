import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { LOOT_T, LOOT_THEIRS } from '../season';
import { cfgForDifficulty, createState } from '../sim/sim';
import { CORNER, CREASE_R, DT, GOAL_X, HL, HW, PH } from '../sim/types';
import { Loot } from './loot';

const game = () => {
  const s = createState(cfgForDifficulty(1, 60, false), [TEAMS[0], TEAMS[1]], 5);
  s.phase = PH.PLAY;
  // everybody well out of the way
  s.P.forEach((p) => ((p.x = p.team ? 400 : -400), (p.y = 0)));
  return s;
};
const seeded = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const run = (l: Loot, s: ReturnType<typeof game>, secs: number) => {
  const got = [];
  for (let t = 0; t < secs; t += DT) got.push(...l.step(s));
  return got;
};

describe('what gets knocked loose', () => {
  it('comes down on the floor, inside the boards and out of the crease, and does not lie there for ever', () => {
    for (let k = 1; k < 40; k++) {
      const s = game();
      const l = new Loot(seeded(k * 999));
      const R = seeded(k * 77);
      l.spill((R() * 2 - 1) * HL, (R() * 2 - 1) * HW, 3, R() - 0.5, R() - 0.5);
      l.burst(k % 2 ? 1 : -1, 3);
      run(l, s, 3.5);
      expect(l.list).toHaveLength(6);
      for (const d of l.list) {
        expect(d.z).toBe(0);
        expect(Math.abs(d.x)).toBeLessThan(HL);
        expect(Math.abs(d.y)).toBeLessThan(HW);
        const [qx, qy] = [Math.abs(d.x) - (HL - CORNER), Math.abs(d.y) - (HW - CORNER)];
        if (qx > 0 && qy > 0) expect(Math.hypot(qx, qy)).toBeLessThan(CORNER);
        expect(Math.hypot(Math.abs(d.x) - GOAL_X, d.y)).toBeGreaterThan(CREASE_R);
      }
      run(l, s, LOOT_T);
      expect(l.list).toHaveLength(0);
      expect(l.n).toBe(0);
    }
  });

  it('is yours for the taking first, theirs after that, and lasts while nobody is playing', () => {
    const s = game();
    const l = new Loot(seeded(3));
    const at = () => l.list[0];
    l.spill(0, 0, 1);
    run(l, s, 1.2);
    // one of theirs, stood on it: not yet
    s.P[7].x = at().x;
    s.P[7].y = at().y;
    expect(run(l, s, LOOT_THEIRS - 1.3)).toHaveLength(0);
    const g = run(l, s, 0.3);
    expect(g.map((q) => q.p)).toEqual([7]);
    expect(l.n).toBe(0);
    run(l, s, 0.5);
    expect(l.list).toHaveLength(0);
    // and one of yours, straight away
    l.spill(0, 0, 1);
    s.phase = PH.FACEOFF;
    s.P[2].x = at().x;
    s.P[2].y = at().y;
    expect(run(l, s, LOOT_T * 2)).toHaveLength(0);
    s.phase = PH.PLAY;
    s.P[2].x = at().x;
    s.P[2].y = at().y;
    expect(run(l, s, 0.6).map((q) => q.p)).toEqual([2]);
    expect(l.n).toBe(1);
  });

  it('goes to whoever won when it is all over', () => {
    const s = game();
    const l = new Loot(seeded(9));
    l.spill(10, 5, 3);
    run(l, s, 1);
    const g = l.sweep(s);
    expect(g).toHaveLength(3);
    expect(g.every((q) => q.p < 5)).toBe(true);
    expect(l.n).toBe(3);
    expect(l.sweep(s)).toHaveLength(0);
  });
});
