import { describe, expect, it } from 'vitest';
import { DARES, Dares } from './dares';
import { TEAMS, mulberry } from './data/teams';
import { cfgForDifficulty, createState, step } from './sim/sim';
import { PH, noInput } from './sim/types';

const play = (seed: number, max = 4) => {
  const cfg = cfgForDifficulty(1, 120, false);
  cfg.human = [false, false];
  const s = createState(cfg, [TEAMS[3], TEAMS[2]], seed);
  const d = new Dares(max, 22, mulberry(seed));
  const log: string[] = [];
  for (let n = 0; n < 60 * 900 && s.phase !== PH.FINAL; n++) {
    step(s, [noInput(), noInput()]);
    const r = d.see(s);
    if (r) log.push(r.k + ':' + r.d.id);
  }
  return { d, log };
};

describe('dares', () => {
  it('never more than the limit, never the same one twice, always closed out', () => {
    for (let k = 1; k <= 3; k++) {
      const { d, log } = play(k);
      const called = log.filter((x) => x.startsWith('new:'));
      expect(called.length).toBeLessThanOrEqual(4);
      expect(called.length).toBeGreaterThan(1);
      expect(new Set(called).size).toBe(called.length);
      const closed = log.filter((x) => /^(won|lost):/.test(x)).length;
      expect(called.length - closed).toBeLessThanOrEqual(d.on ? 1 : 0);
    }
  });

  it('some come off and some do not, and only wins pay', () => {
    let won = 0;
    let lost = 0;
    for (let k = 10; k < 14; k++) {
      const { d, log } = play(k);
      const w = log.filter((x) => x.startsWith('won:')).map((x) => DARES.find((y) => y.id === x.slice(4))!);
      expect(d.cash).toBe(w.reduce((n, x) => n + x.pay, 0));
      expect(d.won).toBe(w.length);
      won += w.length;
      lost += log.filter((x) => x.startsWith('lost:')).length;
    }
    expect(won).toBeGreaterThan(1);
    expect(lost).toBeGreaterThan(1);
  });
});
