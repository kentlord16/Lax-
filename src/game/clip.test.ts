import { describe, expect, it } from 'vitest';
import { BM } from '../sim/types';
import { CUTS, Clip, Frame, plan, release, stepAt, tween, untilReset } from './clip';
import { AudioTrack, VideoTrack, mp4 } from './mp4';

// ---- a goal: 84 frames up to it (the last five with the ball in the air), 56 after
const frame = (i: number, mode: number): Frame => ({
  P: Array.from({ length: 12 }, (_, id) => ({ id, team: id < 6 ? 0 : 1, gk: id % 6 === 5, x: i * 0.5 + id, y: id, vx: 15, vy: 0, face: 0, st: 0, stT: i / 30, run: i, charge: 0, stam: 1 })),
  ball: { x: i, y: 2, z: 3, owner: mode === BM.HELD ? 2 : -1, mode, hot: false, fromTeam: 0 },
});
const f = Array.from({ length: 140 }, (_, i) => frame(i, i < 79 ? BM.HELD : i <= 84 ? BM.SHOT : BM.DEAD));
const goal = { f, at: 84, rel: release(f, 84), p: 2, a: 1, score: [3, 2], pts: 1, sc: 5, air: false } as unknown as Clip;

describe('a goal cut together', () => {
  it('finds where the shot left the stick', () => {
    expect(release(f, 84)).toBe(79);
    // no shot on film (it went in off somebody): near enough
    expect(release(Array.from({ length: 100 }, (_, i) => frame(i, BM.LOOSE)), 80)).toBe(71);
  });
  it('stops where they line up for the next face-off', () => {
    const g = f.map((x, i) => (i < 120 ? x : { ...x, P: x.P.map((p) => ({ ...p, x: p.x - 60 })) }));
    expect(untilReset(g, 84)).toBe(120);
    expect(untilReset(f, 84)).toBe(140);
  });
  it('shows the goal in every cut, his name after it, and stays short enough to post', () => {
    for (const air of [false, true])
      for (const c of CUTS) {
        const p = plan({ ...goal, air }, c.id);
        expect(p.goals.length).toBeGreaterThan(0);
        expect(p.shots.length).toBe(p.goals.length);
        expect(p.goals[0].t).toBeGreaterThan(p.shots[0].t);
        expect(p.plate).toBeGreaterThan(p.goals[0].t);
        expect(p.len).toBeGreaterThan(5);
        expect(p.len).toBeLessThan(10.5);
        // time for his name before the end card
        expect(p.len - 1.3 - p.plate).toBeGreaterThan(1);
        for (const s of p.steps) {
          expect(s.pos).toBeGreaterThanOrEqual(0);
          expect(s.pos).toBeLessThanOrEqual(139.5);
        }
        expect(stepAt(p, 99).b).toBe(p.beats.length - 1);
      }
  });
  it('runs slow while the ball is in the air', () => {
    const p = plan(goal, 'director');
    const at = (t: number) => stepAt(p, t).k;
    expect(at(0.5)).toBeGreaterThan(0.95);
    expect(at(p.goals[1].t)).toBeLessThan(0.3);
  });
  it('blends between frames without sliding anybody who was moved', () => {
    const q = tween(f, 10.5);
    expect(q.P[0].x).toBeCloseTo(5.25);
    expect(q.ball.x).toBeCloseTo(10.5);
    const g = [frame(0, BM.HELD), { ...frame(0, BM.HELD), P: frame(0, BM.HELD).P.map((p) => ({ ...p, x: p.x + 50 })) }];
    expect(tween(g, 0.5).P[0].x).toBe(0);
  });
});

// ---- the file
interface Box {
  type: string;
  at: number;
  size: number;
}
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const list = (b: Uint8Array, from: number, to: number): Box[] => {
  const o: Box[] = [];
  for (let i = from; i < to; ) {
    const size = u32(b, i);
    o.push({ type: String.fromCharCode(...b.subarray(i + 4, i + 8)), at: i, size });
    i += size;
  }
  return o;
};
const find = (b: Uint8Array, path: string[], nth = 0): Box => {
  let from = 0;
  let to = b.length;
  let box!: Box;
  path.forEach((t, k) => {
    const all = list(b, from, to).filter((x) => x.type === t);
    box = all[k === 1 ? nth : 0];
    from = box.at + 8;
    to = box.at + box.size;
  });
  return box;
};

describe('the video file', () => {
  const video: VideoTrack = { codec: 'avc1.640028', w: 720, h: 1280, desc: new Uint8Array([1, 100, 0, 40]), samples: Array.from({ length: 90 }, (_, i) => ({ data: new Uint8Array(100 + i).fill(i), t: Math.round((i * 1e6) / 30), d: 33333, key: i % 60 === 0 })) };
  const audio: AudioTrack = { codec: 'mp4a.40.2', rate: 48000, ch: 2, samples: Array.from({ length: 140 }, (_, i) => ({ data: new Uint8Array(20).fill(200 + (i % 50)), t: Math.round((i * 1024 * 1e6) / 48000), d: 21333, key: true })) };
  const b = mp4(video, audio);

  it('is boxes all the way down, index first', () => {
    expect(list(b, 0, b.length).map((x) => x.type)).toEqual(['ftyp', 'moov', 'mdat']);
    expect(list(b, 0, b.length).reduce((n, x) => n + x.size, 0)).toBe(b.length);
    const m = find(b, ['moov']);
    expect(list(b, m.at + 8, m.at + m.size).map((x) => x.type)).toEqual(['mvhd', 'trak', 'trak']);
  });
  it('points at every picture and every sound', () => {
    for (const [k, t] of [video, audio].entries()) {
      const at = (type: string) => find(b, ['moov', 'trak', 'mdia', 'minf', 'stbl', type], k).at + 12;
      const sz = at('stsz');
      const co = at('stco');
      const sc = at('stsc');
      expect(u32(b, sz + 4)).toBe(t.samples.length);
      const per = (chunk: number) => {
        let n = 0;
        for (let i = 0; i < u32(b, sc); i++) if (u32(b, sc + 4 + i * 12) <= chunk) n = u32(b, sc + 8 + i * 12);
        return n;
      };
      let s = 0;
      for (let c = 0; c < u32(b, co); c++) {
        let o = u32(b, co + 4 + c * 4);
        for (let i = 0; i < per(c + 1); i++, s++) {
          const len = u32(b, sz + 8 + s * 4);
          expect(len).toBe(t.samples[s].data.length);
          expect(b[o]).toBe(t.samples[s].data[0]);
          expect(b[o + len - 1]).toBe(t.samples[s].data[0]);
          o += len;
        }
      }
      expect(s).toBe(t.samples.length);
    }
  });
  it('lasts as long as it should', () => {
    const mv = find(b, ['moov', 'mvhd']).at + 12;
    expect(u32(b, mv + 8)).toBe(1000);
    expect(Math.abs(u32(b, mv + 12) - 3000)).toBeLessThan(5);
  });
  it('copes with an encoder that shuffles its frames', () => {
    const t = [0, 3, 1, 2];
    const c = mp4({ ...video, samples: t.map((k, i) => ({ data: new Uint8Array(4), t: k * 33333, d: 33333, key: !i })) });
    const ct = find(c, ['moov', 'trak', 'mdia', 'minf', 'stbl', 'ctts']);
    expect(ct.size).toBeGreaterThan(16);
  });
});
