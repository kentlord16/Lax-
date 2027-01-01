import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { DRILL_N, School } from './school';
import { cfgForDifficulty, createState, step } from './sim/sim';
import { type Input, PS, noInput } from './sim/types';

const setup = (want?: (t: string) => boolean) => {
  const c = new School(true, want);
  const cfg = cfgForDifficulty(0, 60, true);
  cfg.drill = c;
  const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
  c.set(s);
  return { c, s };
};

/** Somebody who does what the card says. */
function pupil(c: School, s: ReturnType<typeof setup>['s'], drift = 0): Input {
  const i = noInput();
  const me = s.P[s.ctrl[0]];
  const k = c.card;
  if (k.ring) {
    const d = Math.hypot(k.ring[0] - me.x, k.ring[1] - me.y) || 1;
    i.mx = (k.ring[0] - me.x) / d;
    i.my = (k.ring[1] - me.y) / d;
  }
  if (k.key === 'b') i.b = me.charge < 0.86;
  if (k.key === 'a') {
    i.mx = 0.6;
    i.my = 0.8;
    i.a = c.t > 0.5;
  }
  if (k.title === 'DODGE') {
    i.mx = 1;
    i.my = drift;
    i.spr = drift !== 0;
    i.c = c.slow(s) && s.P[6].st === PS.CHECK;
  }
  if (k.title === 'DIVE') {
    // at the ring, up when it slows down for you, and let it go on the way over
    if (!k.ring) i.my = 1;
    i.spr = true;
    i.b = me.st === PS.LEAP ? me.stT > 0.3 : c.slow(s);
  }
  if (k.title === 'HIT') {
    const o = s.P[7];
    const d = Math.hypot(o.x - me.x, o.y - me.y) || 1;
    i.mx = (o.x - me.x) / d;
    i.my = (o.y - me.y) / d;
    i.c = d < 6;
  }
  return i;
}

describe('the first minute', () => {
  // straight at him, or drifting off either way: he still gets there
  it.each([0, 0.35, -0.35])('is over inside a minute for somebody who follows it (drift %f)', (drift) => {
    const { c, s } = setup();
    const said: string[] = [];
    let n = 0;
    while (!c.over && n++ < 60 * 60) {
      step(s, [pupil(c, s, drift), noInput()]);
      const r = c.see(s);
      if (r) said.push(r);
    }
    expect(c.over).toBe(true);
    expect(said.filter((x) => x[0] !== '!')).toHaveLength(DRILL_N);
    if (!drift) expect(said.filter((x) => x[0] === '!')).toHaveLength(0);
    expect(n / 60).toBeLessThan(45);
  });

  it('can be just the bits somebody needs for what they came for, and the rest another time', () => {
    const now = ['SHOOT', 'PASS'];
    for (const want of [(t: string) => now.includes(t), (t: string) => !now.includes(t)]) {
      const { c, s } = setup(want);
      const of = c.card.of;
      const seen = new Set<string>();
      for (let n = 0; n < 60 * 40 && !c.over; n++) {
        if (c.card.title !== 'FINISH IT') seen.add(c.card.title);
        step(s, [pupil(c, s), noInput()]);
        c.see(s);
      }
      expect(c.over).toBe(true);
      expect(seen.size).toBe(of);
      expect([...seen].every(want)).toBe(true);
    }
    expect(setup((t) => now.includes(t)).c.card.of + setup((t) => !now.includes(t)).c.card.of).toBe(DRILL_N);
  });

  it('nobody gets stuck: three goes and it moves on', () => {
    const { c, s } = setup();
    for (let n = 0; n < 60 * 100; n++) {
      step(s, [noInput(), noInput()]);
      c.see(s);
    }
    expect(c.i).toBeGreaterThan(0);
    expect(c.over).toBe(false);
  });
});
