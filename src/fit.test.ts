import { describe, expect, it } from 'vitest';
import { TABLET_W, blown, dense, viewportFor } from './fit';

const wide = (w: number, h: number, touch = true) => viewportFor(w, h, touch).startsWith(`width=${TABLET_W},`);

describe('how big it’s all drawn', () => {
  it('leaves phones alone, the biggest ones too', () => {
    for (const [w, h] of [[667, 375], [844, 390], [932, 430], [956, 440], [1000, 460]]) expect(wide(w, h)).toBe(false);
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
