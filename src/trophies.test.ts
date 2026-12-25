import { describe, expect, it } from 'vitest';
import { TROPHIES, TrophyCtx, newTrophies, noFeats } from './trophies';

const base = (): TrophyCtx => ({
  won: false,
  score: [3, 5],
  ot: false,
  hits: 4,
  topScorer: 1,
  fw: 0,
  diff: 1,
  online: false,
  three: false,
  chWon: false,
  circuitDone: false,
  f: noFeats(),
  career: { games: 3, goals: 9, best: 1, onW: 0 },
});

describe('trophy case', () => {
  it('has unique ids', () => {
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
  });
  it('a quiet loss earns nothing', () => {
    expect(newTrophies(base(), {})).toEqual([]);
  });
  it('a comeback win with a penalty-shot goal and a hat trick earns all three, once', () => {
    const c = { ...base(), won: true, score: [7, 6] as [number, number], topScorer: 3, f: { ...noFeats(), psg: 1, down: 3 } };
    const ids = newTrophies(c, {}).map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['first', 'hat', 'comeback', 'pshot']));
    const owned = Object.fromEntries(ids.map((i) => [i, 1]));
    expect(newTrophies(c, owned)).toEqual([]);
  });
  it('gold rush needs 3 ON 3', () => {
    const c = { ...base(), f: { ...noFeats(), goldg: 3 } };
    expect(newTrophies(c, {}).map((t) => t.id)).not.toContain('gold');
    expect(newTrophies({ ...c, three: true }, {}).map((t) => t.id)).toContain('gold');
  });
  it('good timing at either end gets a sticker', () => {
    const got = (f: object) => newTrophies({ ...base(), f: { ...noFeats(), ...f } }, {}).map((t) => t.id);
    expect(got({ snapg: 2, lift: 2 })).toEqual([]);
    expect(got({ snapg: 3 })).toEqual(['snap']);
    expect(got({ lift: 3 })).toEqual(['lift']);
  });
  it('career marks show progress and land at the line', () => {
    const t = TROPHIES.find((x) => x.id === 'goals100')!;
    expect(t.prog!({ games: 0, goals: 40, best: 0, onW: 0 })).toEqual([40, 100]);
    expect(newTrophies({ ...base(), career: { games: 10, goals: 100, best: 1, onW: 0 } }, {}).map((x) => x.id)).toContain('goals100');
  });
});
