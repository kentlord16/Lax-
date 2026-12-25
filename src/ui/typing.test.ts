import { describe, expect, it, vi } from 'vitest';
vi.mock('./dom', () => ({ root: null }));
const { liftFor } = await import('./typing');

describe('a field and a keyboard', () => {
  it('leaves one near the top alone', () => expect(liftFor(20, 60, 360)).toBe(0));
  it('brings one lower down up to where it can be seen, and never off the top', () => {
    for (let top = 90; top < 330; top += 10) {
      const n = liftFor(top, top + 40, 360);
      expect(top - n).toBeGreaterThanOrEqual(8);
      expect(top + 40 - n).toBeLessThan(360 * 0.36);
    }
  });
  it('shows the top of a big one', () => expect(120 - liftFor(120, 340, 360)).toBe(8));
});
