import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { ARENAS } from './game/arenas';
import { BLOCKS, BY, HOLD_DAYS, JOBS, MILES, STAGE_ARENA, STAGE_DIFF, STAGE_HARD, type Tally, allStars, count, cutOf, dailyCut, hardOf, heldBag, jobDone, mileText, noTurf, raidDiff, raidFor, starText, starsOf, starsWon, takings, toHeldBag } from './turf';
import { noFeats } from './trophies';

const game = (o: Partial<Tally> = {}): Tally => ({ score: [0, 0], won: false, hits: 0, ta: 0, top: 0, x: noFeats(), ...o });

describe('the map', () => {
  it('has a floor, a difficulty, a margin and a job for every crew', () => {
    for (const l of [STAGE_ARENA, STAGE_DIFF, STAGE_HARD, BY, JOBS]) expect(l.length).toBe(TEAMS.length);
    // never easier than the one before
    for (let i = 1; i < BLOCKS; i++) expect(STAGE_HARD[i]).toBeGreaterThanOrEqual(STAGE_HARD[i - 1]);
    expect(BLOCKS).toBe(TEAMS.length);
    for (const a of STAGE_ARENA) expect(ARENAS.some((x) => x.id === a)).toBe(true);
    expect(new Set(JOBS.map((j) => j.text)).size).toBe(BLOCKS);
    for (let i = 0; i < BLOCKS; i++) expect(starText(i)).toHaveLength(3);
  });

  it('gives a star for the win, one for the margin and one for the job', () => {
    expect(starsWon(0, game({ score: [5, 4], won: true }))).toBe(1);
    expect(starsWon(0, game({ score: [6, 3], won: true }))).toBe(3);
    expect(starsWon(0, game({ score: [7, 4], won: true }))).toBe(7);
    expect(count(7)).toBe(3);
    // two up is enough against the hard ones
    expect(starsWon(9, game({ score: [5, 3], won: true, x: { ...noFeats(), down: 1 } }))).toBe(3);
  });

  it('pays the job even in a loss, but not one you only keep by finishing', () => {
    expect(starsWon(2, game({ score: [3, 6], hits: 15 }))).toBe(4);
    expect(starsWon(2, game({ score: [3, 6], hits: 14 }))).toBe(0);
    const held = game({ score: [2, 3] });
    expect(jobDone(3, held, false)).toBe(false);
    expect(jobDone(3, held, true)).toBe(true);
    expect(jobDone(3, game({ score: [3, 4] }), true)).toBe(false);
    expect(jobDone(9, game({ x: { ...noFeats(), down: 0 } }), true)).toBe(true);
    expect(jobDone(9, game({ x: { ...noFeats(), down: 2 } }), true)).toBe(false);
  });

  it('counts a block taken before there were stars as one', () => {
    expect(starsOf(undefined, 0, 3)).toBe(1);
    expect(starsOf(undefined, 3, 3)).toBe(0);
    expect(allStars(undefined, 4)).toBe(4);
    expect(allStars({ ...noTurf(), s: [7, 6, 0, 4] }, 3)).toBe(3 + 3 + 1 + 1);
  });

  it('tops the track out at every star there is', () => {
    expect(MILES[MILES.length - 1].n).toBe(BLOCKS * 3);
    for (let i = 1; i < MILES.length; i++) expect(MILES[i].n).toBeGreaterThan(MILES[i - 1].n);
    for (const m of MILES) expect(mileText(m).length).toBeGreaterThan(3);
  });
});

describe('the cut', () => {
  it('pays more for more blocks and more stars', () => {
    expect(dailyCut(undefined, 0)).toBe(0);
    expect(dailyCut(undefined, 1)).toBe(cutOf(0, 1));
    expect(dailyCut({ ...noTurf(), s: [7] }, 1)).toBeGreaterThan(cutOf(0, 1));
    expect(dailyCut(undefined, 10)).toBeGreaterThan(dailyCut(undefined, 9));
  });

  it('keeps up to three days for you and pays each once', () => {
    const t = { ...noTurf(), paid: '2026-12-30' };
    expect(takings(t, 0, '2026-12-31').cash).toBe(0);
    expect(takings(t, 2, '2026-12-30').cash).toBe(0);
    expect(takings(t, 2, '2026-12-31')).toEqual({ days: 1, cash: dailyCut(t, 2) });
    expect(takings(t, 2, '2027-1-1').days).toBe(2);
    expect(takings(t, 2, '2027-2-1').days).toBe(HOLD_DAYS);
    // a clock put back pays nothing
    expect(takings(t, 2, '2026-12-1').cash).toBe(0);
    // the first night's on the house
    expect(takings(undefined, 1, '2026-12-31').days).toBe(1);
  });
});

describe('turf wars', () => {
  it('waits until you run two blocks, then picks one of yours every night', () => {
    expect(raidFor('2026-12-23', 'abc', 0)).toBe(-1);
    expect(raidFor('2026-12-23', 'abc', 1)).toBe(-1);
    const seen = new Set<number>();
    let was = -1;
    for (let d = 1; d <= 28; d++) {
      const i = raidFor(`2027-2-${d}`, 'abc', 6);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(6);
      expect(raidFor(`2027-2-${d}`, 'abc', 6)).toBe(i);
      if (i === was) seen.add(-9);
      was = i;
      seen.add(i);
    }
    expect(seen.size).toBeGreaterThan(4);
  });

  it('is harder than their own floor, up to the top', () => {
    for (let i = 0; i < BLOCKS; i++) expect(raidDiff(i)).toBe(Math.min(3, STAGE_DIFF[i] + 1));
    for (let i = 0; i < BLOCKS; i++) expect(hardOf(i, true)).toBeGreaterThan(hardOf(i, false));
  });

  it('leaves a bag every third time', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(heldBag)).toEqual([undefined, undefined, 0, undefined, undefined, 0, undefined, undefined, 1]);
    expect(heldBag(0)).toBeUndefined();
    expect([0, 1, 2, 3].map(toHeldBag)).toEqual([3, 2, 1, 3]);
  });
});
