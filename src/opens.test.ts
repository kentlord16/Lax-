import { describe, expect, it } from 'vitest';
import { type Modes, OPENS, dueOpen, isOpen, nextOpen, openUp, unseen } from './opens';

const fresh = (): Modes => ({ g: 0, on: {} });

describe('the way in', () => {
  it('leaves anybody from before it alone', () => {
    for (const o of OPENS) expect(isOpen(undefined, o.id)).toBe(true);
    expect(dueOpen(undefined, 40)).toBeUndefined();
    expect(nextOpen(undefined, 40)).toBeNull();
    expect(unseen(undefined, 'cup')).toBe(false);
  });

  it('opens nothing before a game has been played, and the city after one', () => {
    const m = fresh();
    expect(dueOpen(m, 0)).toBeUndefined();
    expect(nextOpen(m, 0)).toMatchObject({ left: 1, o: { id: 'circuit' } });
    expect(dueOpen(m, 1)?.id).toBe('circuit');
  });

  it('never opens two without a game between them, however many a run went on for', () => {
    const m = fresh();
    let g = 5;
    const got: string[] = [];
    for (; g < 30 && got.length < OPENS.length; g++) {
      const o = dueOpen(m, g)!;
      openUp(m, o.id, g);
      got.push(o.id);
      expect(unseen(m, o.id)).toBe(true);
      expect(dueOpen(m, g)).toBeUndefined();
      const n = nextOpen(m, g);
      if (n) expect(n.left).toBeGreaterThanOrEqual(1);
    }
    expect(got).toEqual(OPENS.map((o) => o.id));
    expect(g).toBeLessThanOrEqual(5 + OPENS.length);
    expect(nextOpen(m, g)).toBeNull();
  });

  it('has the whole lot open inside nine games for somebody who comes home after every one', () => {
    const m = fresh();
    let all = 0;
    for (let g = 1; g < 40 && !all; g++) {
      const o = dueOpen(m, g);
      if (o) openUp(m, o.id, g);
      if (OPENS.every((q) => isOpen(m, q.id))) all = g;
    }
    expect(all).toBeLessThanOrEqual(9);
  });

  it('counts down honestly', () => {
    const m = fresh();
    openUp(m, 'circuit', 1);
    expect(nextOpen(m, 1)).toMatchObject({ left: 1, o: { id: 'rapid' } });
    openUp(m, 'rapid', 2);
    openUp(m, 'pass', 3);
    expect(nextOpen(m, 3)).toMatchObject({ left: 1, o: { id: 'barrage' } });
    openUp(m, 'barrage', 4);
    openUp(m, 'league', 5);
    openUp(m, 'ring', 6);
    openUp(m, 'clutch', 7);
    openUp(m, 'party', 7);
    expect(nextOpen(m, 7)).toMatchObject({ left: 2, o: { id: 'cup' } });
  });
});
