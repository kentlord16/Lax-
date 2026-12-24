import { describe, expect, it } from 'vitest';
import { addNight, careerOf, goalCall, lastMark, markAt, marksPassed, nextMark } from './career';
import { TEAMS, capOf, playStyle, STYLES, overall, starterCrew } from './data/teams';
import { sanitizeTeam } from './game/net';

const man = () => structuredClone(TEAMS[0].roster[1]);

describe('career', () => {
  it('adds games up', () => {
    const p = man();
    expect(careerOf(p).gp).toBe(0);
    addNight(p, { g: 3, a: 1, hit: 4, ta: 2 }, true);
    addNight(p, { g: 1, a: 0, hit: 0, ta: 0 }, false);
    expect(p.car).toMatchObject({ gp: 2, w: 1, g: 4, a: 1, hit: 4, ta: 2, hat: 1, bg: 3 });
    for (let i = 0; i < 9; i++) addNight(p, { g: 0, a: i, hit: 0, ta: 0 }, true);
    expect(p.car!.last).toHaveLength(5);
    expect(p.car!.last[4]).toEqual([0, 8, 1]);
  });
  it('leaves the man he was copied from alone', () => {
    const p = man();
    addNight(p, { g: 1, a: 0, hit: 0, ta: 0 }, true);
    const q = { ...p };
    addNight(q, { g: 5, a: 0, hit: 0, ta: 0 }, true);
    expect(p.car!.g).toBe(1);
    expect(q.car!.g).toBe(6);
  });
  it('pays every mark once, however far he jumps', () => {
    expect(marksPassed(0, 0)).toEqual([]);
    expect(marksPassed(0, 1).map((m) => m.g)).toEqual([1]);
    expect(marksPassed(4, 11).map((m) => m.g)).toEqual([5, 10]);
    expect(marksPassed(10, 24)).toEqual([]);
    let n = 0;
    for (let g = 0; g < 1300; g++) n += marksPassed(g, g + 1).length;
    expect(n).toBe(marksPassed(0, 1300).length);
  });
  it('always has another one to chase', () => {
    let was = 0;
    for (let i = 0; i < 40; i++) {
      expect(markAt(i).g).toBeGreaterThan(was);
      was = markAt(i).g;
    }
    for (const g of [0, 1, 9, 10, 499, 500, 749, 750, 4000]) {
      expect(nextMark(g).g).toBeGreaterThan(g);
      expect(lastMark(g)?.g ?? 0).toBeLessThanOrEqual(g);
    }
  });
  it('shouts about the ones that matter', () => {
    expect(goalCall(1)).toMatch(/FIRST/);
    expect(goalCall(2)).toBe('');
    expect(goalCall(50)).toBe('CAREER GOAL 50');
    expect(goalCall(750)).toBe('CAREER GOAL 750');
    expect(goalCall(751)).toBe('');
  });
});

describe('captains', () => {
  it('is whoever he says he is, or the best runner', () => {
    const c = starterCrew(4);
    const best = capOf(c);
    expect(best).toBeLessThan(5);
    for (let i = 0; i < 5; i++) expect(overall(c.roster[i])).toBeLessThanOrEqual(overall(c.roster[best]));
    c.cap = c.roster[(best + 1) % 5].id;
    expect(capOf(c)).toBe((best + 1) % 5);
    // the goalie can't have it, and neither can somebody who's gone
    c.cap = c.roster[5].id;
    expect(capOf(c)).toBe(best);
    c.cap = 'gone';
    expect(capOf(c)).toBe(best);
  });
  it('comes across the wire', () => {
    const c = starterCrew(9);
    c.cap = c.roster[3].id;
    expect(capOf(sanitizeTeam(JSON.parse(JSON.stringify(c)))!)).toBe(3);
    c.cap = '<b>';
    expect(capOf(sanitizeTeam(JSON.parse(JSON.stringify(c)))!)).toBe(capOf({ ...c, cap: undefined }));
  });
  it('has three ways to play that are worth the same', () => {
    const o = STYLES.map((s) => {
      const p = starterCrew(2).roster[1];
      playStyle(p, s);
      expect(p.trait).toBe(s.trait);
      return overall(p);
    });
    expect(Math.max(...o) - Math.min(...o)).toBeLessThanOrEqual(1);
    for (const v of o) expect(v).toBeGreaterThanOrEqual(68);
  });
});
