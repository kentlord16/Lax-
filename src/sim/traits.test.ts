import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { TRAITS, bestTrait, isPerfect, isTrait, perfectWin, traitsFor } from './traits';

describe('traits', () => {
  it('every CPU crew star has one, goalies only get goalie traits', () => {
    for (const t of TEAMS) {
      expect(t.roster.some((p) => p.trait)).toBe(true);
      expect(t.roster.filter((p) => p.trait).length).toBeLessThanOrEqual(3);
      for (const p of t.roster) if (p.trait) expect(TRAITS[p.trait].gk).toBe(p.pos === 'G');
    }
  });
  it('DEAD EYE widens the release window', () => {
    const [lo, hi] = perfectWin({ tr: 'sniper' });
    expect(lo).toBeLessThan(0.8);
    expect(hi).toBeGreaterThan(1);
    expect(isPerfect({ tr: 'sniper' }, 0.76)).toBe(true);
    expect(isPerfect({ tr: '' }, 0.76)).toBe(false);
  });
  it('picks and validates', () => {
    const p = { ...TEAMS[0].roster[1] };
    expect(bestTrait(p, [bestTrait(p)])).not.toBe(bestTrait(p));
    expect(traitsFor('G')).toEqual(['wall']);
    expect(traitsFor('F')).not.toContain('wall');
    expect(isTrait('sniper')).toBe(true);
    expect(isTrait('god')).toBe(false);
  });
});
