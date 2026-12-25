import { describe, expect, it } from 'vitest';
import { BLOCK_R, BOTTLES, Barrage, CATCH_R, DAY_PAY, GO_PAY, HOT_R, MEDALS, type Note, REST, STEPS, type Shot, WAVES, bankBarrage, flight, hourAt, medalsFor, noBarrage, practice, ringAt, todaysBarrage, waveOf } from './barrage';
import { TEAMS } from './data/teams';
import { DAWN } from './run';
import { cfgForDifficulty, createState } from './sim/sim';
import { DT, GOAL_HALF, GOAL_H, type S } from './sim/types';

const deal = (seed = 11, known: string[] = []) => {
  const R = new Barrage(seed, [TEAMS[0], TEAMS[1]], true, known);
  const s = createState(cfgForDifficulty(1, 60, true), [TEAMS[0], TEAMS[1]], 5);
  R.start(s);
  return { R, s };
};
/** Never misses: on the next ring from the moment there is one, and off the red ones. */
const perfect = (R: Barrage): [number, number] | null => {
  const q = R.rings.find((o) => !o.hot);
  if (q) return ringAt(q, R.t);
  const h = R.rings[0];
  return h ? [-h.y, 2.3] : null;
};
const play = (R: Barrage, s: S, secs: number, hand: (R: Barrage) => [number, number] | null, until: (n: Note) => boolean = () => false) => {
  const all: Note[] = [];
  for (let i = 0; i < secs / DT && !R.over; i++)
    for (const n of R.step(s, hand(R))) {
      all.push(n);
      if (until(n)) return all;
    }
  return all;
};

describe('barrage', () => {
  it('sends the same shots at everybody with the same number, however they get on', () => {
    for (const seed of [3, 424242, 99]) {
      for (let n = 1; n < 14; n++) expect(waveOf(n, seed)).toEqual(waveOf(n, seed));
      const list = (hand: (R: Barrage) => [number, number] | null) => {
        const { R, s } = deal(seed);
        const out: string[] = [];
        for (const n of play(R, s, 60, hand)) if (n.k === 'shoot' && n.q.k !== 'reb') out.push([n.q.k, n.q.by, n.q.y.toFixed(3), n.q.z.toFixed(3), !!n.q.gold, !!n.q.hot].join());
        return out;
      };
      const [good, bad] = [list(perfect), list((R) => (R.goals < 2 ? null : perfect(R)))];
      const k = Math.min(good.length, bad.length);
      expect(k).toBeGreaterThan(8);
      expect(bad.slice(0, k)).toEqual(good.slice(0, k));
    }
    expect(waveOf(2, 1)).not.toEqual(waveOf(2, 2));
  });

  it('aims everything between the pipes, with a ring up in time to do something about it', () => {
    for (let seed = 1; seed < 60; seed++)
      for (let n = 1; n < 16; n++) {
        const l = waveOf(n, seed * 7919);
        expect(l.length).toBeGreaterThanOrEqual(6);
        for (const q of l) {
          expect(Math.abs(q.y)).toBeLessThan(GOAL_HALF);
          expect(q.z).toBeGreaterThan(0.3);
          expect(q.z).toBeLessThan(GOAL_H);
          expect(q.at - q.tell).toBeGreaterThan(0.35);
          expect(q.rel).toBeLessThan(q.at);
          expect(q.by).toBeGreaterThan(5);
          expect(q.by).toBeLessThan(11);
          if (q.lie) {
            // (long enough to be sold on it, and long enough to put it right)
            expect(q.lieT! - q.tell).toBeGreaterThan(0.15);
            expect(q.at - q.lieT!).toBeGreaterThan(0.3);
            expect(Math.hypot(q.lie[0] - q.y, q.lie[1] - q.z)).toBeGreaterThan(1.5);
          }
          if (q.via !== undefined) expect(q.via).not.toBe(q.by);
          if (q.hot) expect(q.gold || q.last || q.spill || false).toBe(false);
        }
        // their captain has the last one, and it's the only one that counts double
        expect(l[l.length - 1].last).toBe(true);
        expect(l.filter((q) => q.last)).toHaveLength(1);
        expect(l.filter((q) => q.gold).length).toBeLessThanOrEqual(1);
      }
  });

  it('keeps two at once apart, and a hot one well away from the one that isn’t', () => {
    for (let seed = 1; seed < 80; seed++)
      for (const n of [5, 7, 9, 12]) {
        const l = waveOf(n, seed * 31);
        for (const [i, q] of l.entries()) {
          if (q.two === 1) expect(Math.hypot(q.y - l[i + 1].y, q.z - l[i + 1].z)).toBeGreaterThan(1.8);
          if (q.hot) for (const o of l) if (o !== q && Math.abs(o.at - q.at) < 0.2) expect(Math.hypot(o.y - q.y, o.z - q.z)).toBeGreaterThan(HOT_R + 0.6);
        }
      }
  });

  it('can be played clean: a good enough thumb never loses a bottle', () => {
    for (const seed of [5, 77, 1234]) {
      const { R, s } = deal(seed);
      const notes = play(R, s, 400, perfect, (n) => n.k === 'wave' && n.n === 11);
      expect(R.n).toBe(11);
      expect(R.goals).toBe(0);
      expect(R.bottles).toBe(BOTTLES);
      expect(R.mult).toBe(STEPS.length);
      expect(notes.filter((n) => n.k === 'clean')).toHaveLength(10);
      expect(R.best).toBe(R.row);
      expect(R.score).toBeGreaterThan(MEDALS[2].at);
    }
  });

  it('is over once the third one’s gone, and one more bottle carries on from there', () => {
    const { R, s } = deal(21);
    const away = (r: Barrage): [number, number] | null => (r.rings[0] ? [-Math.sign(r.rings[0].y || 1) * 3.4, r.rings[0].z > 2.5 ? 0.4 : 4.8] : null);
    const notes = play(R, s, 120, away);
    expect(R.over).toBe(true);
    expect(R.bottles).toBe(0);
    expect(notes.filter((n) => n.k === 'goal')).toHaveLength(BOTTLES);
    expect(notes[notes.length - 1].k).toBe('over');
    expect(notes.flatMap((n) => (n.k === 'goal' ? [n.left] : []))).toEqual([2, 1, 0]);
    // each takes a different one
    expect(new Set(notes.flatMap((n) => (n.k === 'goal' ? [n.which] : []))).size).toBe(BOTTLES);
    const n = R.n;
    R.extend(s);
    expect(R.over).toBe(false);
    expect(R.more).toBe(true);
    expect(R.bottles).toBe(1);
    expect(R.notes.map((q) => q.k)).toEqual(['bottle']);
    const more = play(R, s, 60, perfect, (q) => q.k === 'wave');
    expect(more.some((q) => q.k === 'save')).toBe(true);
    expect(R.n).toBeGreaterThan(n);
  });

  it('pays for how it was stopped, times the streak, and a goal costs the streak', () => {
    const { R, s } = deal(8);
    let was = 0;
    for (const n of play(R, s, 60, perfect, (q) => q.k === 'wave' && q.n === 4)) {
      if (n.k !== 'save') continue;
      was++;
      expect(n.mult).toBe(STEPS.filter((q) => was >= q).length);
      const base = (n.how === 'catch' ? 100 : n.how === 'body' ? 40 : 60) + n.tags.reduce((v, t) => v + t[1], 0);
      expect(n.v).toBe(base * n.mult * (n.q.gold ? 2 : 1) * (n.q.last ? 2 : 1));
    }
    expect(was).toBeGreaterThan(15);
    expect(R.mult).toBeGreaterThan(2);
    const [g] = play(R, s, 30, () => [3.4, 0.4], (q) => q.k === 'goal').slice(-1);
    expect(g).toMatchObject({ k: 'goal', left: 2 });
    expect(R.row).toBe(0);
    expect(R.mult).toBe(1);
    expect(R.best).toBeGreaterThan(15);
  });

  it('wants a hot one left alone', () => {
    // walk it on to the first of them
    const find = (hand: (R: Barrage) => [number, number] | null) => {
      const { R, s } = deal(16);
      R.n = 6;
      R.shots = [];
      let q: Shot | undefined;
      const l = play(R, s, 40, (r) => {
        const h = r.rings.find((o) => o.hot);
        if (h && !r.rings.some((o) => !o.hot)) return hand(r) && [h.y, h.z];
        return perfect(r);
      }, (n) => (n.k === 'boom' || n.k === 'save') && !!n.q.hot && !!(q = n.q));
      return [l[l.length - 1], q] as const;
    };
    const [left] = find(() => null);
    expect(left).toMatchObject({ k: 'save', how: 'left' });
    const [boom] = find(() => [0, 0]);
    expect(boom.k).toBe('boom');
  });

  it('waits for him the very first time, and only then', () => {
    const { R, s } = deal(5);
    R.learn = true;
    play(R, s, 30, () => null);
    expect(R.waiting).toBe(true);
    expect(R.goals).toBe(0);
    expect(R.bottles).toBe(BOTTLES);
    // over to it, and off it goes
    play(R, s, 20, perfect, (n) => n.k === 'save' && R.saves === 2);
    expect(R.saves).toBe(2);
    play(R, s, 20, () => [3.4, 0.4], (n) => n.k === 'goal');
    expect(R.learn).toBe(false);
    expect(R.goals).toBe(1);
  });

  it('gets later as it goes on, and says what’s new the once', () => {
    expect(hourAt(1)).toBe(0);
    expect(hourAt(9)).toBe(DAWN);
    expect(hourAt(40)).toBe(DAWN);
    const { R, s } = deal(3);
    const first = R.notes.find((n) => n.k === 'wave');
    expect(first).toMatchObject({ n: 1, name: WAVES[0].name, tip: WAVES[0].tip[0] });
    const second = play(R, s, 60, perfect, (n) => n.k === 'wave').slice(-1)[0];
    expect(second).toMatchObject({ n: 2, tip: WAVES[1].tip[0] });
    expect([...R.known]).toEqual(['warm', 'cross']);
    expect(deal(3, ['warm']).R.notes.find((n) => n.k === 'wave')).toMatchObject({ tip: '' });
  });

  it('flies from his stick to where its ring is', () => {
    const { R, s } = deal(44);
    const seen = new Set<string>();
    play(R, s, 200, (r) => {
      for (const q of r.shots)
        if (q.from && !q.got) {
          seen.add(q.k);
          const a = flight(q, q.rel);
          const b = flight(q, q.at);
          expect(Math.hypot(a[0] - q.from[0], a[1] - q.from[1])).toBeLessThan(0.01);
          expect(Math.hypot(b[1] - q.y, b[2] - q.z)).toBeLessThan(0.05);
          for (let u = 0; u <= 1; u += 0.1) expect(flight(q, q.rel + (q.at - q.rel) * u)[2]).toBeGreaterThan(0.2);
        }
      return perfect(r);
    }, (n) => n.k === 'wave' && n.n === 10);
    for (const k of ['set', 'cross', 'hop', 'fake', 'dive', 'lob', 'spin', 'close']) expect(seen).toContain(k);
    expect(CATCH_R).toBeLessThan(BLOCK_R);
    expect(REST[0]).toBe(0);
  });

  it('banks a go: medals once each, today’s every day, and nothing twice', () => {
    const q = noBarrage();
    const go = (score: number, n = 3, best = 6) => ({ score, best, n, known: ['warm'], paid: null });
    const a = bankBarrage(q, go(2600));
    expect(a.medal).toBe(1);
    expect(a.lines).toEqual([
      [MEDALS[0].name, GO_PAY[1]],
      [`FIRST ${MEDALS[0].name}`, MEDALS[0].pay],
    ]);
    expect(bankBarrage(q, go(2700)).lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[1]);
    const b = bankBarrage(q, go(31000, 7, 30));
    expect(b.lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[3] + MEDALS[1].pay + MEDALS[2].pay);
    expect(q).toMatchObject({ best: 31000, med: 3, row: 30, wave: 7, n: 3 });
    // the same night with a bottle put back: only what's more
    const c = bankBarrage(q, { ...go(72000, 9, 40), paid: { m: 3 } });
    expect(c.lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[4] - GO_PAY[3] + MEDALS[3].pay);
    expect(q.n).toBe(3);
    const d = noBarrage();
    d.med = 4;
    expect(bankBarrage(d, go(12000), '2026-12-25').lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[2] + DAY_PAY[0] + DAY_PAY[1]);
    expect(bankBarrage(d, go(12000), '2026-12-25').lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[2]);
    expect(bankBarrage(d, go(2500), '2026-12-26').lines.reduce((v, l) => v + l[1], 0)).toBe(GO_PAY[1] + DAY_PAY[0]);
    expect(todaysBarrage('2026-12-25')).not.toBe(todaysBarrage('2026-12-26'));
    expect(medalsFor(0)).toBe(0);
    expect(practice(300, 4)).toBeLessThanOrEqual(45);
    expect(practice(3, 0)).toBeGreaterThan(0);
  });
});
