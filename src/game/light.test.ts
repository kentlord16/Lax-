import { describe, expect, it } from 'vitest';
import { ROUGH, canBe, under } from '../weather';
import { ARENAS, Arena } from './arenas';
import type { V3 } from './gl3';
import { lightFor, meter } from './light';

// every floor, in all its weathers, at any hour, and with the party lights on
const floors: Arena[] = ARENAS.flatMap((a) => [
  a,
  ...ROUGH.filter((w) => canBe(a.id, w)).map((w) => under(a, w)),
  ...[0, 1, 4, 7, 8, 9].map((hr) => ({ ...a, hr })),
  { ...a, party: true },
]);

describe('a picture of one man', () => {
  it('only ever takes light away, and never so much he can’t be seen', () => {
    for (const a of floors)
      for (const d of [6, 11, 20, 33])
        for (const way of [0, 1, 2, 3, 4, 5]) {
          const to: V3 = [Math.cos(way) * d, 1, Math.sin(way) * d];
          for (const lamp of [0, 0.4, 0.85, 1.7]) {
            const k = meter(lightFor(a), to, d, lamp);
            expect(k).toBeGreaterThan(0.2);
            expect(k).toBeLessThanOrEqual(1);
          }
        }
  });
  it('leaves the game alone', () => {
    for (const a of floors) expect(meter(lightFor(a), [-40, 20, 3], 45, 0)).toBe(1);
  });
  it('stops down most where the floor’s lit hardest', () => {
    const k = (id: string) => meter(lightFor(ARENAS.find((a) => a.id === id)!), [9, 0, 1], 9, 0.85);
    expect(k('lot')).toBeLessThan(k('barn'));
    expect(k('roof')).toBeLessThan(k('frost'));
  });
  it('comes on with the lamp, not all at once', () => {
    for (const a of ARENAS) {
      const li = lightFor(a);
      let was = meter(li, [18, 0, 8], 20, 0);
      for (let l = 0.01; l <= 0.86; l += 0.01) {
        const k = meter(li, [18, 0, 8], 20, l);
        expect(Math.abs(k - was)).toBeLessThan(0.05);
        was = k;
      }
    }
  });
});
