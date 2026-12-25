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

  it('running just your own man, only what he does counts', () => {
    const cfg = cfgForDifficulty(1, 60, true);
    cfg.one = 2;
    const s = createState(cfg, [TEAMS[3], TEAMS[2]], 4);
    const d = new Dares(4, 22, mulberry(4));
    const get = (id: string) => DARES.find((x) => x.id === id)!;
    d.shot = 'perfect,qs,snap';
    d.fake = 3;
    const goal = (p: number, p2 = -1) => ({ k: 'goal', t: 0, p, p2, s: 'air,oop' }) as Parameters<(typeof DARES)[0]['hit']>[0];
    for (const id of ['green', 'qs', 'snap', 'fake', 'air']) {
      expect(get(id).hit(goal(2), s, d), id).toBe(1);
      expect(get(id).hit(goal(3, 2), s, d), id).toBe(0);
    }
    for (const id of ['feed', 'oop']) {
      expect(get(id).hit(goal(2, 1), s, d), id).toBe(1);
      expect(get(id).hit(goal(1, 2), s, d), id).toBe(1);
      expect(get(id).hit(goal(1, 3), s, d), id).toBe(0);
    }
    const hit = (p: number) => ({ k: 'hit', p }) as Parameters<(typeof DARES)[0]['hit']>[0];
    expect(get('hits').hit(hit(2), s, d)).toBe(1);
    expect(get('hits').hit(hit(3), s, d)).toBe(0);
    expect(get('hits').hit(hit(8), s, d)).toBe(0);
    // the goalie's his own man, so nobody dares you to be him
    expect(get('rob').when!(s, d)).toBe(false);
    cfg.one = undefined;
    expect(get('rob').when!(s, d)).toBe(true);
    expect(get('hits').hit(hit(3), s, d)).toBe(1);
  });
});
