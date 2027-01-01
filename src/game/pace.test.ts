import { beforeEach, describe, expect, it } from 'vitest';
import { PHONE, SAVER, Watch, due } from './pace';

/** How many get drawn in a second on a screen that shows `hz`. */
function drawn(hz: number) {
  let last = 0;
  let n = 0;
  for (let i = 1; i <= hz; i++) {
    const now = (i * 1000) / hz;
    if (!due(now - last)) continue;
    last = now;
    n++;
  }
  return n;
}

/** So many seconds on a phone that looks for a new picture every `gap` ms, when one takes it `work` to draw: what the watch had to say, and when. */
function phone(secs: number, gap: number, work: number, w = new Watch()) {
  const said: [number, string][] = [];
  let drew = false;
  for (let t = 0; t < secs * 1000; ) {
    const ms = gap * Math.max(1, drew ? Math.ceil(work / gap) : 1);
    t += ms;
    const s = w.see(ms);
    drew = s !== 'skip';
    if (s) said.push([t / 1000, s]);
  }
  const of = (s: string) => said.filter((x) => x[1] === s);
  return { slow: of('slow'), skip: of('skip'), lost: of('lost'), fast: of('fast'), w };
}

beforeEach(() => {
  Object.assign(SAVER, { on: false, all: false });
  Object.assign(PHONE, { held: false, ask: 0 });
});

describe('how many pictures a second', () => {
  it('sixty or not much over, whatever the screen can do', () => {
    expect([60, 90, 120].map(drawn)).toEqual([60, 90, 60]);
    for (const hz of [75, 144, 165, 240]) {
      expect(drawn(hz), `${hz}`).toBeGreaterThan(59);
      expect(drawn(hz), `${hz}`).toBeLessThan(90);
    }
  });

  it('about thirty when the battery has to last', () => {
    SAVER.on = true;
    for (const hz of [60, 90, 120, 144]) expect(Math.abs(drawn(hz) - 30), `${hz}`).toBeLessThan(7);
  });

  it('all of them when somebody asked for that', () => {
    SAVER.all = true;
    expect(drawn(120)).toBe(120);
  });
});

describe('the watch on slow phones', () => {
  it('has nothing to say about one that keeps up', () => {
    const a = phone(60, 16.7, 9);
    expect([a.slow.length, a.skip.length, a.lost.length]).toEqual([0, 0, 0]);
  });

  it('leaves one alone that’s only saving its battery', () => {
    const a = phone(300, 33.3, 9);
    expect(a.slow.length + a.lost.length).toBe(0);
    expect(a.skip.length).toBe(6);
    expect(PHONE.held).toBe(true);
    // (the next game knows already)
    const b = phone(60, 33.3, 9);
    expect(b.slow.length + b.skip.length).toBe(0);
    // and it’s over when it’s over
    phone(2, 16.7, 9, b.w);
    expect(PHONE.held).toBe(false);
  });

  it('turns a slow one down inside two seconds', () => {
    for (const work of [20, 30, 60]) {
      Object.assign(PHONE, { held: false, ask: 0 });
      const a = phone(10, 16.7, work);
      expect(a.slow[0][0], `${work}`).toBeLessThan(2);
      expect(a.slow.length, `${work}`).toBeGreaterThan(4);
      expect(a.skip.length, `${work}`).toBeLessThan(7);
      expect(PHONE.held, `${work}`).toBe(false);
    }
  });

  it('and one that’s slow while it’s saving its battery', () => {
    const a = phone(10, 33.3, 60);
    expect(a.slow.length).toBeGreaterThan(3);
    expect(phone(60, 33.3, 30, a.w).slow.length).toBe(0);
  });

  it('gives up on one that can’t do it at all, but not over a phone call', () => {
    const w = new Watch();
    for (const ms of [16.7, 16.7, 4000, 16.7, 16.7, 300, 16.7]) expect(w.see(ms)).toBe('');
    expect([300, 300, 300, 300, 300].map((ms) => w.see(ms)).pop()).toBe('lost');
  });

  it('counts every other one as it should', () => {
    SAVER.on = true;
    expect(phone(60, 33.3, 20).slow.length).toBe(0);
  });
});
