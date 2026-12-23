import { describe, expect, it } from 'vitest';
import { CUP_LEVELS, ME, holderOf, myRun, myTie, newCup, recordMine, simTie } from './cup';
import { TEAMS, teamOverall } from './data/teams';

const ovr = (id: string) => (id === ME ? 70 : teamOverall(TEAMS.find((t) => t.id === id)!));

describe('street cup', () => {
  it('every level names seven real crews, weakest first', () => {
    for (const L of CUP_LEVELS) {
      expect(L.pool.length).toBe(7);
      for (const id of L.pool) expect(TEAMS.some((t) => t.id === id)).toBe(true);
      const b = L.pool.map(ovr);
      expect([...b].sort((x, y) => x - y)).toEqual(b);
    }
  });

  it('whoever won the last one holds it', () => {
    // nobody's played for it yet: the best crew in the draw's got it
    expect(holderOf(0, undefined, 0)).toBe(CUP_LEVELS[0].pool[6]);
    // lifted before anybody was counting
    expect(holderOf(0, undefined, 2)).toBe(ME);
    // and losing one hands it over
    expect(holderOf(0, ['vipers', null], 2)).toBe('vipers');
    expect(holderOf(1, ['vipers', null], 0)).toBe(CUP_LEVELS[1].pool[6]);
  });

  it('your road through it is your wins, in order', () => {
    let c = newCup(0, 4);
    c = recordMine(c, 5, 3, true, undefined, ovr);
    c = recordMine(c, 4, 4, true, [3, 2], ovr);
    c = recordMine(c, 2, 6, false, undefined, ovr);
    expect(c.out).toBe(2);
    expect(myRun(c).map((t) => [t.sa, t.sb])).toEqual([[5, 3], [4, 4]]);
    expect(c.champ).not.toBe(ME);
  });

  it('three wins lifts it', () => {
    let c = newCup(1, 99);
    expect(myTie(c)!.b).toBe(CUP_LEVELS[1].pool[0]);
    for (let r = 0; r < 3; r++) {
      const t = myTie(c)!;
      expect(t.a).toBe(ME);
      c = recordMine(c, 6, 4, true, undefined, ovr);
      expect(c.rounds[r].every((x) => !!x.w)).toBe(true);
    }
    expect(c.champ).toBe(ME);
    expect(myTie(c)).toBeNull();
    expect(c.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
  });

  it('going out plays the rest of the cup to a champion', () => {
    let c = newCup(0, 7);
    c = recordMine(c, 5, 5, true, [3, 2], ovr);
    expect(c.rounds[0][0].so).toEqual([3, 2]);
    c = recordMine(c, 3, 6, false, undefined, ovr);
    expect(c.out).toBe(1);
    expect(c.champ).toBeTruthy();
    expect(c.champ).not.toBe(ME);
    expect(c.rounds.length).toBe(3);
  });

  it('a computer tie always has a winner, and a level one has a shootout', () => {
    let r = 1;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    let level = 0;
    for (let i = 0; i < 200; i++) {
      const t = { a: 'rats', b: 'synd' } as any;
      simTie(t, ovr, rnd);
      expect([t.a, t.b]).toContain(t.w);
      if (t.sa === t.sb) {
        level++;
        expect(t.so[0]).not.toBe(t.so[1]);
        expect(t.w).toBe(t.so[0] > t.so[1] ? t.a : t.b);
      } else expect(t.w).toBe(t.sa > t.sb ? t.a : t.b);
    }
    expect(level).toBeGreaterThan(10);
  });
});
