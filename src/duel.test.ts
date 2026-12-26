import { describe, expect, it } from 'vitest';
import { type Duel, type Msg, type Who, OWES, ROUNDS, SAYS, answer, before, book, faced, fit, goals, got, need, next, opened, opener, owes, paceOf, readMsg, receive, roundOf, settle, spots, tally, tidy, writeMsg } from './duel';
import { type Aim, type Tried, CARDS, SIX, aimAt } from './six';

const me: Who = { n: 'STEVIE', w: 'Concrete Crew', c: ['#1a6bff', '#ffffff', '#101418'], m: 3, cut: 2, lid: 1 };
const you: Who = { n: 'SAM', w: 'North End', c: ['#d02a2a', '#ffcc00', '#111111'], m: 11, cut: 0, lid: 4 };
const six: Aim[] = CARDS.slice(0, SIX).map((c, i) => aimAt(c.id, (i % 3) * 2.2 - 2.2, i % 2 ? 4.2 : 0.8));
/** A go in net that lets `n` of them in. */
const go = (n: number): Tried[] => six.map((q, i) => ({ m: i < n ? 'in' : i % 2 ? 'near' : 'no', why: '', y: q.y, z: q.z }));

/** Two phones and nothing between them but links. */
function pair() {
  const A: Duel[] = [];
  const B: Duel[] = [];
  let clock = 1000;
  /** It's opened, faced, and six go back. `n`: how many get by. */
  const turn = (l: Duel[], who: Who, tag: string, raw: string, n: number) => {
    const M = readMsg(raw)!;
    const { d, had } = receive(l, raw, M, 'abc123', ++clock);
    expect(had).toBe(false);
    const saw = opened(M);
    const s = faced(d, go(n));
    const out = answer(d, who, tag, six, 77, 3, ++clock);
    return { d, saw, s, raw: writeMsg(out), M };
  };
  return { A, B, turn };
}

describe('what goes in a link', () => {
  it('comes out as it went in', () => {
    const M = opener(me, 'aaaa', six, 12345, 7);
    expect(readMsg(writeMsg(M))).toEqual(M);
    const R: Msg = { ...you, i: 'k3f9zz', t: 6, o: 'bbbb', u: 'aaaa', l: six, s: 4294967295, y: 15, p: [2, 1], x: 3, k: [12, 4], b: { l: six, s: 9, r: go(4), h: null, n: 2 } };
    const q = readMsg(writeMsg(R))!;
    expect({ ...q, b: null }).toEqual({ ...R, b: null });
    expect(goals(q.b!.r)).toBe(4);
    expect(q.b!.l).toEqual(six);
    expect(q.b!.n).toBe(2);
    // (a browser turns the pluses into spaces on the way in)
    expect(readMsg(writeMsg(R).replace(/\+/g, ' '))).toEqual(q);
    expect(encodeURI(writeMsg(R))).toBe(writeMsg(R));
    expect(writeMsg(R).length).toBeLessThan(170);
  });

  it('takes nothing on trust', () => {
    const ok = writeMsg({ ...you, i: 'k3f9zz', t: 3, o: 'bbbb', u: 'aaaa', l: six, s: 5, y: 0, p: [1, 1], x: 1, k: [0, 0], b: { l: six, s: 9, r: go(4), h: 2, n: 1 } });
    expect(readMsg(ok)).not.toBeNull();
    const f = ok.split('.');
    const but = (i: number, v: string) => readMsg(f.map((q, j) => (j === i ? v : q)).join('.'));
    for (const [i, v] of [[0, '0'], [0, '<b>'], [1, '1'], [1, '0'], [1, '2'], [2, 'toolong'], [3, '0'], [3, 'xx'], [6, 'zz'], [7, '...'], [8, 'nope'], [9, '0'], [9, 'zzzzzzzzz'], [10, '33'], [10, '-1'], [11, '0'], [12, '1'], [13, '0'], [13, 'x']] as [number, string][]) expect(but(i, v), `${i} ${v}`).toBeNull();
    for (const bad of [null, 7, '', 'a.b.c', 'x'.repeat(5000), ok + '.more']) expect(readMsg(bad)).toBeNull();
    // whatever they're called, it's something that can be read out
    expect(but(4, '<img src=x onerror=1>')!.n).toBe('IMG SRCX ONERROR');
    expect(but(4, '%%%')!.n).toBe('A FRIEND');
    expect(fit('  O’Neil   Jr. ')).toBe('ONeil Jr');
  });
});

describe('how it stands', () => {
  it('goes to whoever put more away, and a level one makes the next worth more', () => {
    const s0 = { p: [0, 0] as [number, number], x: 1, k: [0, 0] as [number, number] };
    const a = settle(s0, 3, 3);
    expect(a).toMatchObject({ won: 0, p: [0, 0], x: 2, over: 0 });
    const b = settle(a, 2, 4);
    expect(b).toMatchObject({ won: -1, pts: 2, p: [0, 2], x: 1, at: [0, 2] });
    expect(roundOf(b)).toBe(3);
    const c = settle(b, 5, 1);
    expect(c.p).toEqual([1, 2]);
    // past three's as good as three
    const d = settle({ p: [2, 2], x: 2, k: [1, 0] }, 6, 0);
    expect(d).toMatchObject({ over: 1, at: [4, 2], p: [0, 0], x: 1, k: [2, 0] });
    expect(s0).toEqual({ p: [0, 0], x: 1, k: [0, 0] });
  });

  it('gets quicker as it goes on, and not past what anybody could do', () => {
    for (let r = 1; r < 20; r++) expect(paceOf(r + 1)).toBeLessThanOrEqual(paceOf(r));
    expect(paceOf(1)).toBeLessThan(0.8);
    expect(paceOf(99)).toBeGreaterThan(0.5);
  });
});

describe('back and forth', () => {
  it('comes to the same thing on both phones', () => {
    const { A, B, turn } = pair();
    let raw = writeMsg(opener(me, 'aaaa', six, 5));
    // one of mine gets by them, and three of theirs by me; and so on
    const lets = [[1, 3], [4, 4], [2, 5]];
    // round one
    let t = turn(B, you, 'bbbb', raw, lets[0][0]);
    expect(t.saw).toBeNull();
    expect(t.s).toBeNull();
    t = turn(A, me, 'aaaa', t.raw, lets[0][1]);
    expect(got(t.M)).toBe(1);
    expect(t.s).toMatchObject({ won: -1, p: [0, 1] });
    // they find out as they open it
    let u = turn(B, you, 'bbbb', t.raw, lets[1][0]);
    expect(u.saw).toMatchObject({ won: 1, p: [1, 0], pts: 1 });
    t = turn(A, me, 'aaaa', u.raw, lets[1][1]);
    expect(t.s).toMatchObject({ won: 0, x: 2, p: [0, 1] });
    u = turn(B, you, 'bbbb', t.raw, lets[2][0]);
    expect(u.saw).toMatchObject({ won: 0, x: 2, p: [1, 0] });
    t = turn(A, me, 'aaaa', u.raw, lets[2][1]);
    // worth two, and that's three
    expect(t.s).toMatchObject({ won: -1, pts: 2, over: -1, at: [0, 3], k: [0, 1] });
    u = turn(B, you, 'bbbb', t.raw, 0);
    expect(u.saw).toMatchObject({ over: 1, at: [3, 0], k: [1, 0], p: [0, 0] });
    expect(A[0].k).toEqual([0, 1]);
    expect(B[0].k).toEqual([1, 0]);
    // and straight into another
    t = turn(A, me, 'aaaa', u.raw, 6);
    expect(before(t.M)).toMatchObject({ p: [0, 0], k: [0, 1], x: 1 });
    expect([A.length, B.length]).toEqual([1, 1]);
    expect(A[0].n).toBe('SAM');
    expect(B[0]).toMatchObject({ n: 'STEVIE', w: 'Concrete Crew', c: me.c });
  });

  it('only ever plays one the once', () => {
    const { B } = pair();
    const raw = writeMsg(opener(me, 'aaaa', six, 5));
    const M = readMsg(raw)!;
    const { d } = receive(B, raw, M, 'abc123', 1);
    expect(next(d)).toBe('net');
    // opened it again before getting round to it: still there to be done
    expect(receive(B, raw, M, 'zzzzzz', 2)).toEqual({ d, had: false });
    faced(d, go(2));
    expect(next(d)).toBe('lay');
    answer(d, you, 'bbbb', six, 8, 0, 3);
    expect(next(d)).toBe('wait');
    expect(receive(B, raw, M, 'zzzzzz', 4)).toEqual({ d, had: true });
    expect(B.length).toBe(1);
    // and your own coming back to you is nothing new
    expect(receive(B, d.out!, readMsg(d.out)!, 'zzzzzz', 5).had).toBe(true);
    expect(d.i).toBe('abc123');
  });

  it('can go to a whole room of people at once', () => {
    const A: Duel[] = [];
    const raw = writeMsg(opener(me, 'aaaa', six, 5));
    ['one111', 'two222', 'thr333'].forEach((id, i) => {
      const L: Duel[] = [];
      const { d } = receive(L, raw, readMsg(raw)!, id, 1);
      faced(d, go(i));
      const back = writeMsg(answer(d, { ...you, n: 'PAL ' + i }, 'cccc', six, 3, 0, 2));
      expect(receive(A, back, readMsg(back)!, 'nope00', 3).had).toBe(false);
    });
    expect(A.map((d) => [d.n, d.i, got(readMsg(d.in)!)])).toEqual([['PAL 2', 'thr333', 2], ['PAL 1', 'two222', 1], ['PAL 0', 'one111', 0]]);
    // mine to do something about come first, and anybody that's gone cold isn't there
    faced(A[2], go(1));
    answer(A[2], me, 'aaaa', six, 1, 0, 4);
    expect(tidy(A, 5).map((d) => d.n)).toEqual(['PAL 2', 'PAL 1', 'PAL 0']);
    expect(tidy(A, 5 + 50 * 864e5)).toEqual([]);
  });

  it('says whose it is, and how many times it was started', () => {
    const B: Duel[] = [];
    const raw = writeMsg(opener(me, 'aaaa', six, 5));
    expect(readMsg(raw)!.u).toBe('');
    // (pluses for spaces: a browser's idea, and it's the same link)
    const { d } = receive(B, raw.replace(/\+/g, ' '), readMsg(raw)!, 'abc123', 1);
    d.looks = 3;
    faced(d, go(2));
    const M = answer(d, you, 'bbbb', six, 8, 5, 2);
    expect([M.u, M.o, M.b!.n, M.y]).toEqual(['aaaa', 'bbbb', 3, 5]);
    expect(d.looks).toBeUndefined();
    expect(receive(B, raw, readMsg(raw)!, 'zzzzzz', 5).had).toBe(true);
    expect(B.length).toBe(1);
  });

  it('knows how many it takes', () => {
    const s = { p: [0, 0] as [number, number], x: 1, k: [0, 0] as [number, number] };
    for (let g = 1; g <= SIX; g++) {
      expect(settle(s, g, SIX - need(g)).won).toBe(1);
      expect(settle(s, g, SIX - need(g) + 1).won).toBe(0);
    }
    expect(need(0)).toBe(7);
    expect(SAYS.length).toBeLessThanOrEqual(36);
  });

  it('watches first, unless there’s nothing to watch or it’s been watched', () => {
    const { A, B, turn } = pair();
    const t = turn(B, you, 'bbbb', writeMsg(opener(me, 'aaaa', six, 5)), 1);
    const { d } = receive(A, t.raw, readMsg(t.raw)!, '', 9);
    expect(next(d)).toBe('see');
    d.saw = 1;
    expect(next(d)).toBe('net');
    expect(d.hist.length).toBe(1);
  });
});

describe('what you know about somebody', () => {
  it('adds up what’s gone in', () => {
    const h: [string, string][] = [];
    const { A, B, turn } = pair();
    let raw = writeMsg(opener(me, 'aaaa', six, 5));
    for (let i = 0; i < 4; i++) {
      raw = turn(B, you, 'bbbb', raw, 2).raw;
      raw = turn(A, me, 'aaaa', raw, 5).raw;
    }
    h.push(...A[0].hist);
    expect(h.length).toBe(4);
    expect(tally(h).snap).toEqual([4, 4]);
    expect(tally(h).hop).toEqual([0, 4]);
    expect(spots(h).length).toBe(24);
    const b = book(h, (k) => k);
    expect(b.find((q) => q.say === 'THE FIRST TWO')).toEqual({ say: 'THE FIRST TWO', of: [8, 8], good: true });
    expect(b.find((q) => q.say === 'THE LAST TWO')).toEqual({ say: 'THE LAST TWO', of: [0, 8], good: false });
    expect(book([], (k) => k)).toEqual([]);
    // what they've put past you's kept as well
    expect(tally(A[0].mine).snap).toEqual([4, 4]);
  });

  it('always has something for the loser to do', () => {
    for (const s of [1, 2, 99, 4294967295]) expect(OWES).toContain(owes(s));
    expect(ROUNDS).toBe(3);
  });
});
