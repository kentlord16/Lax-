import { describe, expect, it } from 'vitest';
import { TEAMS, mulberry } from './data/teams';
import { cfgForDifficulty } from './sim/sim';
import { createState } from './sim/sim';
import { type Aim, Again, CARDS, GOES, HARD, Hands, ROW_MORE, SAME, SIX, SOLVE_PAY, SPECIALS, SixNet, aWay, aimAt, bankRow, bankSix, boast, downs, inRow, keeperOf, lay, newRow, nextUp, noSix, read, readUp, sameAs, solved, spent, tonights, trot, tryOn, write, writeUp } from './six';
import { wayPast, rng } from '../scripts/sixbot';

process.env.LIB = '1';
const CORNERS: [number, number][] = [[-2.7, 4.3], [2.7, 4.3], [-2.7, 0.5], [2.7, 0.5], [-2.7, 2.4], [2.7, 2.4]];
const any = (r: () => number): Aim[] => {
  const sp = CORNERS.map((c) => [r(), c] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const k = CARDS.map((c) => [r(), c.id] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  return Array.from({ length: SIX }, (_, i) => aimAt(k[i], sp[i][0] + (r() - 0.5) * 0.5, sp[i][1] + (r() - 0.5) * 0.5));
};
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10));

describe('six down', () => {
  it('lays them out: every one gets there, in order, in front of the one after', () => {
    const r = mulberry(5);
    for (let n = 0; n < 60; n++) {
      const l = any(r);
      const s = lay(l, n + 1);
      expect(s.map((q) => q.i).sort()).toEqual([0, 1, 2, 3, 4, 5]);
      for (let i = 0; i < s.length; i++) {
        const q = s[i];
        expect(q.tell).toBeGreaterThan(-0.1);
        expect(q.tell).toBeLessThan(q.at);
        expect(q.rel).toBeLessThan(q.at);
        if (i) expect(q.at - s[i - 1].at).toBeGreaterThan(0.4);
        expect(Math.abs(q.y)).toBeLessThanOrEqual(2.7);
      }
    }
  });
  it('hangs a rainbow up there over the one after it', () => {
    const l: Aim[] = [aimAt('snap', 0, 2), aimAt('lob', 2, 4), aimAt('snap', -2, 1), aimAt('snap', 2, 1), aimAt('snap', -2, 4), aimAt('hop', 0, 4)];
    const s = lay(l);
    expect(s.map((q) => q.i)).toEqual([0, 2, 1, 3, 4, 5]);
    expect(s[2].tell).toBeLessThan(s[1].tell);
    // (nothing after it: it's over the one before)
    const e = lay([...l.slice(0, 5), aimAt('lob', 1, 4)].map((q, i) => (i === 1 ? aimAt('snap', 2, 4) : q)));
    expect(e[5].i).toBe(5);
    expect(e[5].tell).toBeLessThan(e[4].at);
  });
  it('is the same keeper for everybody all day, and somebody else tomorrow', () => {
    const l = days(40).map(tonights);
    expect(tonights('2026-12-26')).toEqual(tonights('2026-12-26'));
    expect(l[0].n).toBe(1);
    for (let i = 1; i < l.length; i++) {
      expect(l[i].n).toBe(l[i - 1].n + 1);
      expect(l[i].crew).not.toBe(l[i - 1].crew);
    }
    // all ten of them come round
    expect(new Set(l.slice(0, 10).map((t) => t.crew)).size).toBe(TEAMS.length);
    for (const t of l) {
      expect(HARD[t.hard]).toBeTruthy();
      expect(t.book.length).toBeGreaterThan(5);
      expect(t.word.length).toBeGreaterThan(5);
      expect(t.word.length).toBeLessThan(56);
    }
  });
  it('has the same thing happen every time, on the floor as well as on paper', () => {
    const r = mulberry(9);
    const cfg = cfgForDifficulty(1, 60, true);
    for (let n = 0; n < 12; n++) {
      const { k } = keeperOf(n * 31 + 7, n % 3);
      const l = any(r);
      const want = tryOn(l, k, n + 1);
      const R = new SixNet(n + 1, [TEAMS[n % 10], TEAMS[(n + 3) % 10]], true, new Hands(k));
      const s = createState(cfg, [TEAMS[0], TEAMS[1]], 1);
      R.start(s);
      // stood about for a bit first
      for (let i = 0; i < 90 + n * 7; i++) R.step(s, null);
      R.go(l, new Hands(k));
      let over = 0;
      const down: number[] = [];
      for (let i = 0; i < 60 * 20 && !over; i++)
        for (const q of R.step(s, null)) {
          if (q.k === 'over') over++;
          if (q.k === 'goal' || q.k === 'boom') down.push(q.which);
        }
      expect(over).toBe(1);
      expect(R.tried).toEqual(want);
      expect(R.bottles).toBe(SIX - downs(want));
      // the bottle that goes is the one that was for it
      want.forEach((t, i) => expect(down.includes(i)).toBe(t.m === 'in'));
      // and somebody's go plays back the way it went
      R.go(l, new Again(want));
      for (let i = 0; i < 60 * 20 && over < 2; i++) for (const q of R.step(s, null)) if (q.k === 'over') over++;
      expect(R.tried.map((t) => t!.m)).toEqual(want.map((t) => t.m));
      expect(R.goals).toBe(downs(want));
    }
  });
  it('isn’t had twice in the same place', () => {
    for (let n = 0; n < 20; n++) {
      const { k } = keeperOf(n + 40, 0);
      const l = Array.from({ length: SIX }, () => aimAt('snap', 2.7, 4.3));
      expect(sameAs(l, 3)).toBe(0);
      expect(downs(tryOn(l, k))).toBeLessThanOrEqual(1);
    }
    expect(SAME).toBeLessThan(2);
  });
  it('does what the book says he does', () => {
    let fell = 0;
    let read = 0;
    let n = 0;
    let m = 0;
    for (let s = 1; s < 120; s++) {
      const { k, book } = keeperOf(s * 13, s % 3);
      for (const id of SPECIALS) {
        if (id === 'hot' || !k.with[id]) continue;
        // on its own, up in the corner he's furthest from
        const y = k.y > 0 ? -2.7 : 2.7;
        const l = [aimAt('snap', 0, 2.4), aimAt('snap', 0, 0.5), aimAt(id, y, 4.3), aimAt('snap', 0, 0.5), aimAt('snap', 0, 0.5), aimAt('snap', 0, 0.5)];
        const t = tryOn(l, k)[2];
        if (k.with[id] === 1) {
          n++;
          if (t.m === 'in') fell++;
          expect(book.some((b) => b.id === id && !b.good)).toBe(true);
        } else {
          m++;
          if (t.m === 'in') read++;
          expect(book.some((b) => b.id === 'no' + id && b.good)).toBe(true);
        }
      }
    }
    expect(fell / n).toBeGreaterThan(0.93);
    expect(read / m).toBeLessThan(0.08);
  });
  it('fits on a link, and comes back the same', () => {
    const r = rng(5);
    for (let n = 0; n < 40; n++) {
      const k = CARDS.map((c) => c.id).sort(() => r() - 0.5);
      const l = Array.from({ length: SIX }, (_, i) => aimAt(r() < 0.3 ? 'snap' : k[i], (r() - 0.5) * 5.4, 0.5 + r() * 3.85));
      expect(write(l)).toHaveLength(18);
      expect(read(write(l))).toEqual(l);
      const t = tryOn(l, keeperOf(n + 3, n % 3).k, 9);
      const back = readUp(writeUp(t))!;
      expect(back.map((q) => q.m)).toEqual(t.map((q) => q.m));
      back.forEach((q, i) => {
        expect(Math.abs(q.y - t[i].y)).toBeLessThan(0.08);
        expect(Math.abs(q.z - t[i].z)).toBeLessThan(0.06);
      });
    }
    // and nothing that isn't six of them, or has two of what there's one of
    const two = [aimAt('lob', 0, 1), aimAt('lob', 2, 4), ...Array.from({ length: 4 }, () => aimAt('snap', 0, 1))];
    for (const bad of [undefined, 7, '', 'AAA', 'ZZZ'.repeat(6), write(two), 'A?A'.repeat(6)]) expect(read(bad)).toBeNull();
    expect(readUp('xAA'.repeat(6))).toBeNull();
  });
  it('pays by how many goes it took, and counts the days', () => {
    const q = noSix();
    const D = ['2027-1-1', '2027-1-2', '2027-1-3', '2027-1-5', '2027-1-6'];
    const go = (d: string, win: boolean) => {
      const T = tonights(d);
      const l = win ? aWay(T)! : Array.from({ length: SIX }, () => aimAt('snap', 0, 2.3));
      return bankSix(q, d, l, tryOn(l, T.k, T.seed));
    };
    let r = go(D[0], false);
    expect([r.won, r.over, r.go, q.n, q.st]).toEqual([false, false, 1, 1, 0]);
    r = go(D[0], true);
    expect([r.won, r.over, r.go, q.n, q.st]).toEqual([true, true, 2, 1, 1]);
    expect(r.lines).toEqual([['ALL SIX IN 2', SOLVE_PAY[1]]]);
    // the next day's another keeper, with nothing known about him
    r = go(D[1], true);
    expect([r.go, q.n, q.st, q.best]).toEqual([1, 2, 2, 2]);
    expect(r.lines).toHaveLength(2);
    expect(trot(q, D[1])).toBe(2);
    expect(trot(q, D[2])).toBe(2);
    // miss one and it's back to the start
    expect(trot(q, D[3])).toBe(0);
    r = go(D[3], true);
    expect([q.st, q.best]).toEqual([1, 2]);
    // six goes and he's held out
    for (let i = 1; i <= GOES; i++) expect(go(D[4], false).over).toBe(i === GOES);
    expect([q.st, q.best, q.n, solved(q), spent(q)]).toEqual([0, 2, 4, false, true]);
    expect(q.in.reduce((a, b) => a + b, 0)).toBe(3);
  });
  it('tells people how it went and nothing about how it was done', () => {
    const q = noSix();
    const T = tonights('2027-2-3');
    const l = aWay(T)!;
    bankSix(q, '2027-2-3', Array.from({ length: SIX }, () => aimAt('snap', 0, 2.3)), tryOn(Array.from({ length: SIX }, () => aimAt('snap', 0, 2.3)), T.k, T.seed));
    bankSix(q, '2027-2-3', l, tryOn(l, T.k, T.seed));
    const s = boast(q, T).split('\n');
    expect(s[0]).toBe(`SIX DOWN #${T.n} · ${HARD[T.hard]} · 2/6`);
    expect(s).toHaveLength(3);
    expect(s[2]).toBe('🟩'.repeat(6));
    expect(boast(q, T)).not.toMatch(/[A-Z]{4,} (?:SHOT|ONE)/);
  });
  it('sends out one after another, for as long as you can keep getting by them', () => {
    const q = noSix();
    const R = (q.row = newRow(4242));
    const miss = Array.from({ length: SIX }, () => aimAt('snap', 0, 2.3));
    let seen = 0;
    for (let i = 0; i < 7; i++) {
      const T = inRow(R.seed, R.had);
      expect(T).toEqual(inRow(4242, i));
      expect(T.n).toBe(i + 1);
      expect(T.hard).toBeGreaterThanOrEqual(seen);
      seen = T.hard;
      const left = R.left;
      bankRow(q, miss, tryOn(miss, T.k, T.seed));
      expect(R.goes).toHaveLength(1);
      const l = aWay(T)!;
      const r = bankRow(q, l, tryOn(l, T.k, T.seed));
      expect([r.won, r.over, R.had, R.left]).toEqual([true, false, i + 1, left - 2 + ROW_MORE]);
      nextUp(R);
      expect([R.goes.length, R.told.length]).toEqual([0, 0]);
    }
    expect(seen).toBe(2);
    expect(q.rowBest).toBe(7);
    // and it's over when they're gone
    while (R.left > 1) expect(bankRow(q, miss, tryOn(miss, inRow(R.seed, R.had).k, 1)).over).toBe(false);
    expect(bankRow(q, miss, tryOn(miss, inRow(R.seed, R.had).k, 1)).over).toBe(true);
    // not two the same on the trot, and everybody gets a turn
    const ten = Array.from({ length: 10 }, (_, i) => inRow(77, i).crew);
    expect(new Set(ten).size).toBe(10);
  });
  it('can always show you one', () => {
    for (const d of days(12)) {
      const T = tonights(d);
      const l = aWay(T)!;
      expect(l, d).not.toBeNull();
      expect(downs(tryOn(l, T.k, T.seed))).toBe(SIX);
      expect(aWay(T)).toEqual(l);
    }
  });
  it('always has a way past him', () => {
    for (const d of days(21)) expect(wayPast(tonights(d), rng(3), 3000), d).toBeGreaterThan(0);
    expect(GOES).toBe(6);
  });
});
