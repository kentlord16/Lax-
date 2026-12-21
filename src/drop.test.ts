import { describe, expect, it } from 'vitest';
import { DROP_EVERY, DROP_MAX, clockText, dropTick, dropWait, rollDrop } from './drop';

describe('the drop', () => {
  it('starts with one waiting, charges every few hours, and stacks to the cap', () => {
    const t0 = 1_000_000;
    let d = dropTick(undefined, t0);
    expect(d.n).toBe(1);
    d = { ...d, n: 0 };
    expect(dropWait(d, t0 + 1000)).toBe(DROP_EVERY - 1000);
    d = dropTick(d, t0 + DROP_EVERY + 5);
    expect(d.n).toBe(1);
    expect(dropWait(d, t0 + DROP_EVERY + 5)).toBe(DROP_EVERY - 5);
    d = dropTick(d, t0 + DROP_EVERY * 10);
    expect(d.n).toBe(DROP_MAX);
    expect(dropWait(d, t0 + DROP_EVERY * 10)).toBe(0);
    // opening one from a full shelf starts the clock from then, not from long ago
    const now = t0 + DROP_EVERY * 10 + 1;
    d = dropTick({ ...d, n: DROP_MAX - 1, t: now }, now);
    expect(dropWait(d, now)).toBe(DROP_EVERY);
  });

  it('always pays cash, sometimes XP, and the odd jackpot', () => {
    let r = 7;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    let xp = 0;
    let big = 0;
    for (let i = 0; i < 1000; i++) {
      const it = rollDrop(rnd);
      expect(it[0].k).toBe('cash');
      expect(it[0].v).toBeGreaterThanOrEqual(50);
      if (it[0].k === 'cash' && it[0].big) big++;
      if (it.some((x) => x.k === 'xp')) xp++;
    }
    expect(xp).toBeGreaterThan(350);
    expect(xp).toBeLessThan(550);
    expect(big).toBeGreaterThan(25);
    expect(big).toBeLessThan(100);
    expect(clockText(3 * 3600e3 + 61e3)).toBe('3:01:01');
    expect(clockText(59e3)).toBe('0:59');
  });
});
