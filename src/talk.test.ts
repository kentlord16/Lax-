import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { Mouth, VOICES, type When, hello, line, moodOf, mouthOf, parting } from './talk';

const WHEN = Object.keys(VOICES.rats.says) as When[];

describe('what they have to say', () => {
  it('gives every crew a mouth, and that mouth something for every occasion', () => {
    for (const t of TEAMS) {
      expect(t.roster[mouthOf(t)].name).toContain('"');
      for (const w of WHEN) expect(VOICES[t.id].says[w].length, `${t.id} ${w}`).toBeGreaterThan(0);
    }
  });

  it('never says the same as anybody else, and never goes on', () => {
    const all = TEAMS.flatMap((t) => WHEN.flatMap((w) => VOICES[t.id].says[w]));
    expect(new Set(all).size).toBe(all.length);
    for (const l of all) expect(l.length, l).toBeLessThanOrEqual(66);
  });

  it('remembers how it went', () => {
    expect(moodOf(undefined)).toBe('meet');
    expect(moodOf({ k: 1, m: -2, r: -1 })).toBe('rubs');
    expect(moodOf({ k: 1, m: 2, r: 1 })).toBe('sore');
    expect(moodOf({ k: 4, m: 7, r: 1 })).toBe('stung');
    expect(moodOf({ k: 6, m: -1, r: -4 })).toBe('own');
    expect(moodOf({ k: 6, m: 1, r: 3 })).toBe('shy');
    expect(hello('dogs', { k: 6, m: -1, r: -4 })).toBe('Four straight. Sit. Stay.');
    expect(hello('dogs', { k: 7, m: -1, r: -4 })).toContain('That’s four.');
    expect(hello('bulls', { k: 6, m: -1, r: -4 })).toBe('FOUR IN A ROW! YOU’RE WELL DONE!');
    expect(hello('rats', { k: 6, m: -1, r: -14 })).toContain('14');
    expect(hello('dogs', { k: 6, m: -1, r: -4 })).not.toContain('{');
  });

  it('has the last word either way', () => {
    expect(VOICES.synd.says.won).toContain(parting('synd', -1, undefined));
    expect(VOICES.synd.says.lost).toContain(parting('synd', 2, undefined));
    expect(VOICES.synd.says.crushed).toContain(parting('synd', 6, undefined));
    expect(line('nobody', 'won', 0)).toBe('');
  });

  it('does not go on and on during a game, and always owns up to his own goals', () => {
    const m = new Mouth('vipers', 0, () => 0);
    let n = 0;
    for (let t = 0; t < 400; t += 5) if (m.hear('goal', { t, us: 0, them: 1, team: 1, q: 1 })) n++;
    expect(n).toBeLessThanOrEqual(6);
    const q = new Mouth('vipers', 0, () => 0.99);
    expect(q.hear('goal', { t: 10, us: 0, them: 1, team: 1, q: 1 })).toBe('');
    expect(VOICES.vipers.says.mine).toContain(q.hear('goal', { t: 12, us: 0, them: 2, team: 1, him: true, q: 1 }));
    expect(q.hear('quarter', { t: 15, us: 3, them: 3, q: 4 })).toBe('');
    expect(VOICES.vipers.says.late).toContain(q.hear('quarter', { t: 40, us: 3, them: 3, q: 4 }));
  });
});
