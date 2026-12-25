import { describe, expect, it } from 'vitest';
import { type Form, formAfter, levelFor, outgrown } from './flow';
import { cfgForDifficulty } from './sim/sim';

const play = (d: number, ...margins: number[]) => margins.reduce<Form | undefined>((f, m) => formAfter(f, d, m), undefined);

describe('keeping it a game', () => {
  it('says move up after a couple of thrashings, or a few comfortable ones', () => {
    expect(outgrown(play(0, 8), 0)).toBe(false);
    expect(outgrown(play(0, 8, 9), 0)).toBe(true);
    expect(outgrown(play(1, 3, 4), 1)).toBe(false);
    expect(outgrown(play(1, 3, 4, 3), 1)).toBe(true);
  });

  it('never says it to somebody who has to work for it', () => {
    expect(outgrown(play(1, 1, -1, 2, -2, 1, 1, -4, 3), 1)).toBe(false);
    expect(outgrown(play(1, 8, -1, 8, -3), 1)).toBe(false);
  });

  it('starts again on another level, and stops at the top', () => {
    expect(formAfter(play(0, 9, 9), 1, 1)).toEqual({ d: 1, k: 0.14 });
    expect(outgrown(play(0, 9, 9), 1)).toBe(false);
    expect(outgrown(play(3, 9, 9, 9), 3)).toBe(false);
  });

  it('brings them on by half a level and no more, all the way up', () => {
    let f: Form | undefined;
    let was = levelFor(f, 1);
    expect(was).toBe(1);
    for (let i = 0; i < 6; i++) {
      f = formAfter(f, 1, 4);
      expect(levelFor(f, 1)).toBeGreaterThanOrEqual(was);
      was = levelFor(f, 1);
    }
    expect(was).toBe(1.5);
    const at = (d: number) => cfgForDifficulty(d, 60, true);
    expect(at(was).lvl[1]).toBeGreaterThan(at(1).lvl[1]);
    expect(at(was).lvl[1]).toBeLessThan(at(2).lvl[1]);
    // (what's put by for one level says nothing about another)
    expect(levelFor(f, 2)).toBe(2);
  });
});
