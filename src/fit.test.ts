import { describe, expect, it } from 'vitest';
import { TABLET_W, blown, dense, viewportFor, widthFor } from './fit';

const wide = (w: number, h: number, touch = true) => viewportFor(w, h, touch).startsWith(`width=${TABLET_W},`);

describe('how big it’s all drawn', () => {
  it('leaves phones alone, the biggest ones too', () => {
    for (const [w, h] of [[667, 375], [844, 390], [932, 430], [956, 440], [1000, 460]]) expect(wide(w, h)).toBe(false);
  });
  it('stands back a little from a phone with a camera in the way, never far', () => {
    // every iPhone since the X that's under 800 between its ends, and an Android or two
    for (const [w, h, gone] of [[874, 402, 124], [852, 393, 118], [844, 390, 94], [812, 375, 100], [780, 360, 32]]) {
      const n = widthFor(w, h, true, gone);
      expect(n).toBeGreaterThan(w);
      expect(n).toBeLessThanOrEqual(Math.ceil(w * 1.1));
      expect(n * (1 - gone / w)).toBeGreaterThan(770);
    }
    // the big ones have room enough, and so do the ones with nothing in the way
    for (const [w, h, gone] of [[956, 440, 124], [932, 430, 118], [915, 412, 40], [844, 390, 0], [667, 375, 0], [740, 360, 24]]) expect(widthFor(w, h, true, gone)).toBe(0);
  });
  it('gives every tablet the same width to lay out in', () => {
    for (const [w, h] of [[1133, 744], [1180, 820], [1194, 834], [1366, 1024], [1376, 1032], [1280, 800], [1024, 768]]) expect(wide(w, h)).toBe(true);
  });
  it('keeps out of it on a computer, and on a tablet held upright', () => {
    expect(wide(1920, 1080, false)).toBe(false);
    expect(wide(1032, 1376)).toBe(false);
  });
  it('draws at the screen’s own sharpness, up to a limit', () => {
    const g = globalThis as any;
    const was = [g.window, g.document];
    g.document = { documentElement: { clientWidth: 844 } };
    g.window = { devicePixelRatio: 3 };
    expect([dense(), dense(3), blown()]).toEqual([2, 3, 1]);
    g.window = { devicePixelRatio: 1 };
    expect(dense()).toBe(1);
    [g.window, g.document] = was;
  });
  it('never lets a pinch blow the page up', () => {
    for (const s of [viewportFor(844, 390, true), viewportFor(1376, 1032, true)]) expect(s).toContain('user-scalable=no');
  });
});
