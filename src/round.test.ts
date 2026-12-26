import { describe, expect, it } from 'vitest';
import { TEAMS, mulberry } from './data/teams';
import { COLOURS, type House, MOST, NAME_MAX, NICKS, OWES, type Pal, Round, bankHouse, newPal, nextColours, owes, theirs, tidy } from './round';

const four = (): Pal[] => ['ANNA', 'BEN', 'CAT', 'DAN'].map((n, i) => ({ n, t: i ? COLOURS[i] : 'mine' }));

describe('pass the phone', () => {
  it('goes round once each, and the board has the best on top', () => {
    const r = new Round(four(), 'barrage', 7);
    expect(r.lead).toBeNull();
    expect([r.up, r.after]).toEqual([0, 1]);
    expect(r.put(500)).toEqual({ who: 0, place: 1, of: 1, past: -1 });
    expect(r.put(900)).toEqual({ who: 1, place: 1, of: 2, past: 0 });
    expect(r.put(700)).toEqual({ who: 2, place: 2, of: 3, past: -1 });
    expect(r.table().map((q) => q.who)).toEqual([1, 2, 0, 3]);
    expect(r.table()[3]).toEqual({ who: 3, p: null, place: 0 });
    expect(r.lead).toEqual({ who: 1, p: 900 });
    expect([r.done, r.winner, r.last]).toEqual([false, -1, -1]);
    r.put(100);
    expect([r.done, r.winner, r.last]).toEqual([true, 1, 3]);
    expect(r.up).toBe(-1);
    expect(r.wins).toEqual([0, 1, 0, 0]);
  });

  it('level goes to whoever did it first', () => {
    const r = new Round(four().slice(0, 2), 'rapid', 7);
    r.put(400);
    expect(r.put(400)).toEqual({ who: 1, place: 2, of: 2, past: -1 });
    expect(r.winner).toBe(0);
  });

  it('goes round SIX DOWN with a go in net and a six laid out each', () => {
    const r = new Round(four().slice(0, 3), 'six', 7);
    // the first of them only has six to lay out
    expect([r.up, r.by, r.after, r.done]).toEqual([0, -1, 1, false]);
    r.laid();
    expect([r.up, r.by, r.after]).toEqual([1, 0, 2]);
    expect(r.faced(4)).toEqual({ who: 1, by: 0, stops: 4, goals: 2 });
    expect(r.table().map((q) => [q.who, q.p, q.put, q.kept])).toEqual([[1, 4, null, 4], [0, 2, 2, null], [2, null, null, null]]);
    r.laid();
    r.faced(1);
    expect(r.pts).toEqual([2, 9, 1]);
    r.laid();
    // and the last six come back to where it started
    expect([r.up, r.by, r.after, r.done]).toEqual([0, 2, -1, false]);
    r.faced(3);
    expect([r.done, r.up, r.winner, r.last]).toEqual([true, -1, 1, 2]);
    expect(r.pts).toEqual([5, 9, 4]);
    expect(r.wins).toEqual([0, 1, 0]);
    expect(r.pts.reduce((a, b) => a! + b!, 0)).toBe(18);
    r.again(8);
    expect(r.order).toEqual([1, 0, 2]);
    expect([r.up, r.by, r.pts, r.table()[0].put]).toEqual([1, -1, [null, null, null], null]);
  });

  it('settles a level SIX DOWN on how good the stops were', () => {
    const go = (a: number, b: number) => {
      const r = new Round(four().slice(0, 2), 'six', 7);
      r.laid(), r.faced(4, a), r.laid(), r.faced(4, b);
      return r;
    };
    expect(go(300, 500).pts).toEqual([6, 6]);
    expect(go(300, 500).winner).toBe(0);
    expect(go(500, 300).winner).toBe(1);
    expect(go(500, 300).tight).toBe(true);
    const r = new Round(four().slice(0, 2), 'six', 7);
    r.laid(), r.faced(2, 9), r.laid(), r.faced(3, 0);
    expect([r.winner, r.tight]).toEqual([0, false]);
  });

  it('starts the next one with whoever won, and whoever was last goes last', () => {
    const r = new Round(four(), 'barrage', 7);
    for (const p of [500, 900, 700, 100]) r.put(p);
    r.again(8, 'rapid');
    expect(r.order).toEqual([1, 2, 0, 3]);
    expect([r.game, r.seed, r.n, r.at]).toEqual(['rapid', 8, 2, 0]);
    expect(r.pts.every((p) => p === null)).toBe(true);
    for (const p of [4, 3, 2, 1]) r.put(p);
    expect(r.winner).toBe(1);
    expect(r.wins).toEqual([0, 2, 0, 0]);
    expect(r.king).toBe(1);
  });

  it('has nobody out in front while it’s level', () => {
    const r = new Round(four().slice(0, 2), 'rapid', 7);
    expect(r.king).toBe(-1);
    r.put(1), r.put(2);
    expect(r.king).toBe(1);
    r.again(9);
    expect(r.order).toEqual([1, 0]);
    r.put(2), r.put(5);
    expect(r.wins).toEqual([1, 1]);
    expect(r.king).toBe(-1);
  });

  it('finds everybody a name and colours of their own, and somebody to play against', () => {
    const rnd = mulberry(3);
    for (let k = 0; k < 40; k++) {
      const l: Pal[] = [{ n: 'YOU', t: 'mine' }];
      while (l.length < MOST) l.push(newPal(l, rnd));
      expect(new Set(l.map((p) => p.n)).size).toBe(MOST);
      expect(new Set(l.map((p) => p.t)).size).toBe(MOST);
      const t = theirs(l, k * 999);
      expect(TEAMS.some((q) => q.id === t)).toBe(true);
      expect(l.some((p) => p.t === t)).toBe(false);
      // round and round the colours without ever landing on somebody else's
      const seen = new Set<string>();
      for (let i = 0; i < 12; i++) {
        l[2].t = nextColours(l, 2);
        expect(l.filter((p) => p.t === l[2].t).length).toBe(1);
        seen.add(l[2].t);
      }
      expect(seen.size).toBe(COLOURS.length + 1 - (MOST - 1));
    }
    expect(COLOURS.slice().sort()).toEqual(TEAMS.map((t) => t.id).sort());
  });

  it('keeps names short enough for the board', () => {
    for (const n of NICKS) expect(tidy(n)).toBe(n);
    expect(new Set(NICKS).size).toBe(NICKS.length);
    expect(tidy('  big   dave the third ')).toBe('BIG DAVE T');
    expect(tidy('  big   dave the third ').length).toBeLessThanOrEqual(NAME_MAX);
    expect(tidy('   ')).toBe('');
  });

  it('never asks for the same thing twice running', () => {
    expect(new Set(OWES).size).toBe(OWES.length);
    for (let i = 0; i < 60; i++) expect(owes(77, i)).not.toBe(owes(77, i + 1));
    expect(new Set(Array.from({ length: OWES.length }, (_, i) => owes(5, i))).size).toBe(OWES.length);
  });

  it('remembers the best there’s been on this phone', () => {
    const h: House = {};
    expect(bankHouse(h, 'rapid', 'ANNA', 0)).toBe(false);
    expect(bankHouse(h, 'rapid', 'ANNA', 900)).toBe(true);
    expect(bankHouse(h, 'rapid', 'BEN', 900)).toBe(false);
    expect(bankHouse(h, 'rapid', 'BEN', 901)).toBe(true);
    expect(bankHouse(h, 'barrage', 'CAT', 50)).toBe(true);
    expect(h).toEqual({ rapid: { n: 'BEN', p: 901 }, barrage: { n: 'CAT', p: 50 } });
  });
});
