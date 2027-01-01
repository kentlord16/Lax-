import { describe, expect, it } from 'vitest';
import { type Seen, noteFor } from './coach';
import { MOVES } from './moves';
import type { TStat } from './sim/types';

const ts = (o: Partial<TStat> = {}): TStat => ({ shots: 10, sog: 8, hits: 8, ta: 6, fo: 5, lb: 8, saves: 4, pen: 0, ppg: 0, ...o });
const game = (o: Partial<Seen> = {}): Seen => ({ won: true, score: [6, 3], ts: [ts(), ts()], did: { leap: 2, grit: 1, qs: 1, fake: 2, strip: 4, hit: 3, read: 1, layout: 1, btb: 1, oop: 1 }, secs: 360, ...o });

describe('the note after a game', () => {
  it('has nothing to say when there’s nothing to say', () => {
    expect(noteFor(game())).toBeNull();
  });

  it('goes for what hurt', () => {
    expect(noteFor(game({ won: false, score: [2, 5], ts: [ts({ fo: 1 }), ts({ fo: 9 })] }))?.move).toBe('draw');
    expect(noteFor(game({ won: false, score: [1, 5], ts: [ts({ sog: 14 }), ts({ saves: 11 })], did: { ...game().did, fake: 0 } }))).toMatchObject({ move: 'fake', head: 'THEIR GOALIE STOPPED 11' });
    expect(noteFor(game({ won: false, score: [3, 5], ts: [ts(), ts({ ta: 24 })] }))?.move).toBe('ankles');
    expect(noteFor(game({ won: false, did: { ...game().did, grit: 0, gritReady: 2 } }))?.move).toBe('grit');
    // (it was never full: nothing to be told off for)
    expect(noteFor(game({ won: false, did: { ...game().did, grit: 0 } }))).toBeNull();
    expect(noteFor(game({ did: { ...game().did, qs: 5 } }))?.move).toBe('snap');
    expect(noteFor(game({ did: { ...game().did, qs: 5, snap: 1 } }))).toBeNull();
  });

  it('never the same thing twice running, and not what you’ve already got', () => {
    const q = game({ won: false, score: [0, 9], ts: [ts({ sog: 12, fo: 0, ta: 0, hits: 0 }), ts({ fo: 11, ta: 20, shots: 20, saves: 11 })], did: {} });
    const all: string[] = [];
    const done: Record<string, number> = {};
    for (let i = 0; i < 20; i++) {
      const n = noteFor(q, done);
      if (!n) break;
      expect(noteFor(q, done, n.move)?.move).not.toBe(n.move);
      all.push(n.move);
      done[n.move] = 1;
    }
    expect(all.length).toBeGreaterThan(7);
    expect(new Set(all).size).toBe(all.length);
  });

  it('a shootout’s about the two of you, and nothing else', () => {
    const so = { won: false, so: true, score: [2, 3] as [number, number], ts: [ts({ sog: 5, shots: 5, fo: 0, ta: 0, hits: 0 }), ts({ sog: 5, shots: 5, fo: 0 })] as [TStat, TStat], did: { shot: 5, gritReady: 1 } };
    const all: string[] = [];
    const done: Record<string, number> = {};
    for (let i = 0; i < 9; i++) {
      const n = noteFor({ ...so, secs: 240 }, done);
      if (!n) break;
      all.push(n.move);
      done[n.move] = 1;
    }
    expect(all.sort()).toEqual(['dive', 'fake', 'read']);
  });

  it('only ever points at something that’s in the Playbook, in few words', () => {
    const ids = MOVES.map((m) => m.id);
    for (const won of [true, false])
      for (const a of [0, 3, 9])
        for (const b of [0, 5, 9])
          for (const n of [0, 3, 20]) {
            const done: Record<string, number> = {};
            for (let i = 0; i < 20; i++) {
              const q = noteFor({ won, score: [a, b], ts: [ts({ sog: n + a, fo: n, ta: n, hits: n }), ts({ fo: 10, ta: n, shots: n })], did: {}, secs: 300 }, done);
              if (!q) break;
              expect(ids).toContain(q.move);
              expect(q.head.length).toBeLessThan(34);
              expect(q.say.length).toBeLessThan(96);
              done[q.move] = 1;
            }
          }
  });
});
