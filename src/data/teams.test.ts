import { describe, expect, it } from 'vitest';
import { TEAMS, ownNumbers, starterCrew } from './teams';

describe('crews', () => {
  it('nobody shares a name or a number with a mate', () => {
    for (const t of [...TEAMS, ...Array.from({ length: 200 }, (_, i) => starterCrew(i * 7919 + 3))]) {
      expect(new Set(t.roster.map((p) => p.num)).size).toBe(6);
      expect(new Set(t.roster.map((p) => p.name.split(' ')[0])).size).toBe(6);
      expect(new Set(t.roster.map((p) => p.name.split(' ').pop())).size).toBe(6);
    }
  });
  it('a number somebody asks for is his, and whoever had it takes the next one going', () => {
    const r = starterCrew(5).roster;
    r.forEach((p, i) => (p.num = 10 + i));
    r[2].num = 15;
    ownNumbers(r, [2]);
    expect(r.map((p) => p.num)).toEqual([10, 11, 15, 13, 14, 16]);
    // the captain's comes before anybody's
    r[0].num = 98;
    r[4].num = 98;
    ownNumbers(r, [0, 4]);
    expect(r[0].num).toBe(98);
    expect(new Set(r.map((p) => p.num)).size).toBe(6);
  });
});
