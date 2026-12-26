import { describe, expect, it } from 'vitest';
import { STAMPS, type StampCard, THREE, onCard, stampIt, threeNow, tidyCard } from './three';

const none = { rapid: false, barrage: false, six: false };
const all = { rapid: true, barrage: true, six: true };

describe('today’s three', () => {
  it('knows what’s left', () => {
    const t = threeNow({ ...none, barrage: true }, undefined, '2027-1-4');
    expect(t).toMatchObject({ n: 1, left: ['rapid', 'six'], ready: false, stamped: false, card: 0 });
    expect(threeNow(all, undefined, '2027-1-4')).toMatchObject({ n: 3, left: [], ready: true });
    expect(threeNow(all, { day: '2027-1-3', n: 3 }, '2027-1-4')).toMatchObject({ ready: true, card: 3 });
    expect(threeNow(all, { day: '2027-1-4', n: 3 }, '2027-1-4')).toMatchObject({ ready: false, stamped: true });
    expect(THREE).toHaveLength(3);
  });
  it('stamps once a day, and the card waits however long you’re gone', () => {
    let c: StampCard | undefined;
    const full: number[] = [];
    for (let i = 1; i <= 16; i++) {
      const day = `2027-${1 + Math.floor(i / 3)}-${1 + (i % 3) * 9}`;
      const q = stampIt(c, day)!;
      expect(q.c.n).toBe(i);
      expect(q.at).toBe(((i - 1) % STAMPS) + 1);
      if (q.full) full.push(i);
      c = q.c;
      expect(stampIt(c, day)).toBeNull();
    }
    expect(full).toEqual([7, 14]);
    // a full one stays full till the next goes on a new one
    expect([0, 1, 7, 8, 14].map(onCard)).toEqual([0, 1, 7, 1, 7]);
  });
  it('makes nothing of rubbish', () => {
    for (const bad of [undefined, null, 4, {}, { day: 4, n: 2 }, { day: 'x', n: NaN }, { day: 'x', n: -1 }]) expect(tidyCard(bad)).toBeUndefined();
    expect(tidyCard({ day: '2027-1-4', n: 3.7 })).toEqual({ day: '2027-1-4', n: 3 });
  });
});
