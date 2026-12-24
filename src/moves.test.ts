import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { Coach, MOVES } from './moves';
import { cfgForDifficulty, createState, step } from './sim/sim';
import { noInput } from './sim/types';

const floor = (i: number) => {
  const c = new Coach(true, [TEAMS[0], TEAMS[1]], i);
  const cfg = cfgForDifficulty(0, 60, true);
  cfg.autoSwitch = false;
  cfg.drill = c;
  const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
  c.set(s);
  return { c, s };
};

describe('the playbook', () => {
  it('has no two moves the same', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    expect(new Set(MOVES.map((m) => m.title)).size).toBe(MOVES.length);
  });

  // what it shows you has to be what it says, first go and every go
  it.each(MOVES.map((m, i) => [m.title, i] as const))('%s: he shows you how', (_t, i) => {
    const { c, s } = floor(i);
    let good = 0;
    const said: string[] = [];
    const see = MOVES[i].see;
    for (let n = 0; n < 60 * 26 && good + said.length < 3; n++) {
      step(s, [c.thumb(s)!, noInput()]);
      const cuts = c.cuts;
      const was = (c as unknown as { wait: number }).wait;
      c.see(s);
      const now = (c as unknown as { wait: number }).wait;
      if (c.cuts === cuts && was <= 0 && now > 0) {
        // (it doesn't say anything while it's showing you, so ask)
        const bad = (c as unknown as { bad: number }).bad;
        if (bad > said.length) said.push(`${c.t.toFixed(1)} ${see(c, s, s.ev)}`);
        else good++;
      }
    }
    expect(said).toEqual([]);
    expect(good).toBe(3);
  });

  // and somebody who copies him gets there too, however the ball bounces
  it.each(MOVES.map((m, i) => [m.title, i] as const))('%s: so can you', (_t, i) => {
    const { c, s } = floor(i);
    let nailed = 0;
    let goes = 0;
    c.nail = () => nailed++;
    c.pick(s, i, false);
    for (let n = 0; n < 60 * 90 && goes < 8; n++) {
      const inp = noInput();
      if (c.on || MOVES[i].on === '') MOVES[i].thumb(c, s, inp);
      step(s, [inp, noInput()]);
      if (c.see(s)) goes++;
    }
    expect(goes).toBe(8);
    expect(nailed).toBeGreaterThanOrEqual(7);
  });
});
