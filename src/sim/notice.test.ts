import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { deeds, heroOf, inWords, manOfIt } from './notice';
import { cfgForDifficulty, createState, step } from './sim';
import { DT, PH, S, noInput } from './types';

const game = (seed = 5) => createState(cfgForDifficulty(1, 60, false), [TEAMS[0], TEAMS[3]], seed);
const in0 = () => [noInput(), noInput()] as [ReturnType<typeof noInput>, ReturnType<typeof noInput>];

/** Run it on to the next horn. */
function horn(s: S) {
  for (let i = 0; i < 60 / DT && s.phase !== PH.QEND; i++) {
    step(s, in0());
    if (s.phase === PH.PLAY) s.clock = Math.min(s.clock, 0.05);
  }
  return s.ev.find((e) => e.k === 'horn')!;
}

describe('between quarters', () => {
  it('goes to whoever did the most since the last horn, and says what', () => {
    const s = game();
    s.stats[2].g = 2;
    s.stats[2].hit = 1;
    s.stats[3].g = 1;
    s.stats[8].hit = 2;
    expect(manOfIt(s)).toBe(2);
    expect(inWords(deeds(s, 2))).toBe('2 GOALS  ·  1 HIT');
    // the next one's a clean sheet
    s.was = s.stats.map((x) => ({ ...x }));
    s.stats[3].a = 1;
    expect(manOfIt(s)).toBe(3);
    expect(inWords(deeds(s, 3))).toBe('1 ASSIST');
  });

  it("looks after your own, but not when one of theirs has run the show", () => {
    const s = game();
    s.stats[1].hit = 1;
    s.stats[9].ta = 2;
    expect(manOfIt(s)).toBe(1);
    s.stats[9].g = 2;
    expect(manOfIt(s)).toBe(9);
    // with somebody's thumbs on both of them it's whoever was best
    const o = game();
    o.cfg.human = [true, true];
    o.stats[1].hit = 1;
    o.stats[9].ta = 2;
    expect(manOfIt(o)).toBe(9);
  });

  it('keeps a goalie in mind, and nobody at all if nobody did a thing', () => {
    const s = game();
    expect(manOfIt(s)).toBe(-1);
    s.stats[11].sv = 6;
    expect(manOfIt(s)).toBe(11);
    expect(inWords(deeds(s, 11))).toBe('6 SAVES');
    // (a runner doesn't make them)
    s.stats[4].sv = 9;
    expect(manOfIt(s)).toBe(11);
  });

  it('brings his nearest two over to him, sends the rest off, and lines up again all the same', () => {
    const s = game();
    s.stats[2].g = 1;
    const e = horn(s);
    expect(e.p).toBe(2);
    expect(s.man).toBe(2);
    let n = 0;
    let by = 0;
    while (s.phase === PH.QEND && n++ < 400) {
      step(s, in0());
      if (s.phase === PH.QEND) by = s.P.filter((p) => p.team === 0 && !p.gk && p.id !== 2 && Math.hypot(p.x - s.P[2].x, p.y - s.P[2].y) < 9).length;
    }
    expect(by).toBeGreaterThanOrEqual(1);
    expect(n * DT).toBeGreaterThan(2.8);
    expect(s.phase).toBe(PH.FACEOFF);
    expect(s.q).toBe(2);
  });

  it("doesn't hang about once it's settled", () => {
    const s = game();
    s.q = 4;
    s.score = [3, 1];
    const e = horn(s);
    expect(e.p).toBe(-1);
    let n = 0;
    while (s.phase === PH.QEND && n++ < 400) step(s, in0());
    expect(n * DT).toBeLessThan(0.8);
    expect(s.phase).toBe(PH.FINAL);
    expect(s.winner).toBe(0);
  });
});

describe('the pile at the end', () => {
  it("is on one of the winners, even when it's the losers who scored last", () => {
    const s = game();
    s.stats[1].g = 1;
    s.stats[4].g = 2;
    s.stats[9].g = 2;
    s.lastScorer = 9;
    expect(heroOf(s, 0)).toBe(4);
    expect(heroOf(s, 1)).toBe(9);
    s.lastScorer = 1;
    expect(heroOf(s, 0)).toBe(1);
    s.q = 4;
    s.score = [3, 2];
    s.lastScorer = 9;
    horn(s);
    for (let n = 0; s.phase === PH.QEND && n < 400; n++) step(s, in0());
    expect(s.phase).toBe(PH.FINAL);
    expect(s.lastScorer).toBe(4);
    for (let n = 0; n < 200; n++) step(s, in0());
    const near = s.P.filter((p) => p.team === 0 && !p.gk && Math.hypot(p.x - s.P[4].x, p.y - s.P[4].y) < 6).length;
    expect(near).toBeGreaterThanOrEqual(4);
  });
});
