// A FRIEND IN NET: SIX DOWN by message. You lay six shots out for somebody and send them the link; they get in net and stop what
// they can, then lay six out for you. First to three. There's nobody in the middle keeping count, so everything goes along in the
// link: the six, how they got on with yours, and how it stands. Whoever opens it, wherever they open it, knows where it's got to.
//
// A round's a go in net each. Whoever sent the very first six (the odd messages are theirs) shoots first in all of them, so it's
// always them that finishes one off, and it's settled there and then: the other one finds out by watching.
// Pure: what's in a link, what it does to the score, and what you know about somebody by now. ui/duel.ts is what it looks like.
import { mulberry } from './data/teams';
import { type Aim, type CardId, type Mark, type Tried, SIX, marks, markOf, read, readUp, write, writeUp } from './six';

/** Rounds to win it. */
export const ROUNDS = 3;
/** Somebody you've not heard from in this many days is off the list. */
export const COLD = 45;
/** How much time there is for everything: less and less of it as it goes on. (An ordinary pair of eyes stops two or three of six.) */
export const paceOf = (round: number) => Math.max(0.545, 0.72 - 0.035 * (Math.max(1, round) - 1));

type Two = [number, number];
/** Whoever it is: what they're called, whose colours they're in, and what's on their head. */
export interface Who {
  n: string;
  w: string;
  c: [string, string, string];
  m: number;
  cut: number;
  lid: number;
}
/** How somebody got on with six of yours. `h`: how many they put past you in the same round, if they shot first. `n`: how many
 *  times they had to start it (nobody's watching, so it's written down). */
export interface Back {
  l: Aim[];
  s: number;
  r: Tried[];
  h: number | null;
  n: number;
}
/** Everything there is in a link. Both scores have whoever sent it first, and they're from before what's in `b`. */
export interface Msg extends Who {
  /** Which duel it's part of. None: it's for anybody who opens it. */
  i: string;
  /** The first of them, the second... */
  t: number;
  /** Whose phone it came from, and whose it's for. None: anybody's. */
  o: string;
  u: string;
  /** Six for you, and something said along with them (SAYS). */
  l: Aim[];
  s: number;
  y: number;
  /** Rounds, what this one's worth, and how many times each has won it. */
  p: Two;
  x: number;
  k: Two;
  b: Back | null;
}

/** Where it stands, yours first. */
export interface Stood {
  p: Two;
  x: number;
  k: Two;
}
export interface Settled extends Stood {
  /** The round: yours, theirs or nobody's. What it was worth, and what it took the score to. */
  won: -1 | 0 | 1;
  pts: number;
  at: Two;
  /** And if that was that: who's won it. */
  over: -1 | 0 | 1;
}

/** Somebody you're at it with. */
export interface Duel extends Who, Stood {
  i: string;
  /** The last message there's been, either way. */
  t: number;
  /** What's come in and not been answered, and how you got on with it once you've been in net. */
  in?: string;
  r?: string;
  /** Times you've started on it. */
  looks?: number;
  /** They've been watched already. */
  saw?: 1;
  /** What you last sent them. */
  out?: string;
  /** The open one it all started from, so opening that again doesn't start another. */
  first?: string;
  /** Sixes of yours they've had and sixes of theirs you've had, and how each of them went. The newest last. */
  hist: [string, string][];
  mine: [string, string][];
  at: number;
}

export const goals = (r: readonly (Tried | undefined)[]) => r.filter((t) => t?.m === 'in').length;
/** Which round of it this is. (A level one's a round too: it makes the next worth more.) */
export const roundOf = (q: Stood) => q.p[0] + q.p[1] + q.x;
const flip = ([a, b]: Two): Two => [b, a];

/** A round done: most goals takes it. Level, and it's all on the next one. */
export function settle(q: Stood, mine: number, theirs: number): Settled {
  const won = Math.sign(mine - theirs) as -1 | 0 | 1;
  if (!won) return { p: [...q.p], x: q.x + 1, k: [...q.k], won, pts: 0, at: [...q.p], over: 0 };
  const at: Two = [...q.p];
  at[won > 0 ? 0 : 1] += q.x;
  const over = at[0] >= ROUNDS ? 1 : at[1] >= ROUNDS ? -1 : 0;
  const k: Two = [...q.k];
  if (over) k[over > 0 ? 0 : 1]++;
  return { p: over ? [0, 0] : at, x: 1, k, won, pts: q.x, at, over };
}

/** How many have to be stopped to take a round, with this many by them already. (Seven: the best there is is level.) */
export const need = (g: number) => SIX + 1 - g;

/** Something to go with it. Some of them are even true. */
export const SAYS = [
  'Bet you don’t stop three.',
  'Keep your eyes open.',
  'These took me ten seconds.',
  'These took me an hour.',
  'Watch number four.',
  'One of them’s not where it looks.',
  'Don’t blink.',
  'You’ll want to sit down after.',
  'Go on. Make me look silly.',
  'My grandma saved five.',
  'Stay low. Trust me.',
  'Stay high. Trust me.',
  'Nothing personal.',
  'This is for last time.',
  'I’m being nice to you.',
  'Loser owes. Don’t forget.',
];

// ------------------------------------------------------------ what goes in a link

const N36 = (v: number) => Math.max(0, Math.round(v)).toString(36);
/** Fit to go in a link, and to be read out. */
export const fit = (s: unknown, max = 16) =>
  (typeof s === 'string' ? s : '')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
const plus = (s: string) => s.replace(/ /g, '+');
/** As it was sent, whatever it's been through on the way. */
export const plain = (raw: string) => plus(raw.trim());
/** Short as it'll go: a long link looks like trouble. */
export function writeMsg(M: Msg): string {
  const b = M.b ? (M.b.h ?? '-') + write(M.b.l) + writeUp(M.b.r) + N36(Math.min(35, M.b.n)) + N36(M.b.s) : '0';
  return [M.i || '0', N36(M.t), M.o, M.u || '0', plus(fit(M.n) || 'A FRIEND'), plus(fit(M.w, 20) || 'STREET CREW'), M.c.map((c) => c.slice(1, 7)).join(''), N36(M.m) + N36(M.cut) + N36(M.lid) + N36(M.y), write(M.l), N36(M.s), `${M.p[0]}${M.p[1]}`, M.x, M.k.join('-'), b].join('.');
}
/** Anybody can write one of these by hand, so nothing in it's taken on trust. */
export function readMsg(raw: unknown): Msg | null {
  if (typeof raw !== 'string' || raw.length > 400) return null;
  const f = raw.replace(/\+/g, ' ').split('.');
  if (f.length !== 14) return null;
  const [i, t, o, u, n, w, c, look, l, s, p, x, k, b] = f;
  const num = (v: string, lo: number, hi: number) => {
    const q = /^[0-9a-z]{1,7}$/.test(v) ? parseInt(v, 36) : NaN;
    return q >= lo && q <= hi ? q : NaN;
  };
  const six = read(l);
  const T = num(t, 1, 99999);
  const S = num(s, 1, 4294967295);
  if (!six || !T || !S || !/^(0|[a-z0-9]{6})$/.test(i) || !/^[a-z0-9]{4}$/.test(o) || !/^(0|[a-z0-9]{4})$/.test(u) || !/^[0-9a-fA-F]{18}$/.test(c) || !/^[0-9a-z]{4}$/.test(look)) return null;
  if (!/^[0-2]{2}$/.test(p) || !/^[1-9]$/.test(x) || !/^\d{1,4}-\d{1,4}$/.test(k)) return null;
  // (the very first has nothing to say about yours and isn't for anybody, and all the others do and are)
  let back: Back | null = null;
  if (T === 1 ? b !== '0' || i !== '0' || u !== '0' : i === '0' || u === '0') return null;
  if (T > 1) {
    const q = /^([0-6-])(.{18})(.{18})([1-9a-z])([0-9a-z]{1,7})$/.exec(b);
    const bl = q && read(q[2]);
    const br = q && readUp(q[3]);
    const bs = q ? num(q[5], 1, 4294967295) : NaN;
    const h = q && q[1] !== '-' ? +q[1] : null;
    if (!bl || !br || !bs || (T % 2 === 1) !== (h !== null)) return null;
    back = { l: bl, s: bs, r: br, h, n: parseInt(q![4], 36) };
  }
  return {
    i: i === '0' ? '' : i,
    t: T,
    o,
    u: u === '0' ? '' : u,
    n: fit(n).toUpperCase() || 'A FRIEND',
    w: fit(w, 20) || 'Street Crew',
    c: [0, 6, 12].map((q) => '#' + c.slice(q, q + 6)) as Msg['c'],
    m: parseInt(look[0], 36),
    cut: parseInt(look[1], 36),
    lid: parseInt(look[2], 36),
    y: parseInt(look[3], 36),
    l: six,
    s: S,
    p: [+p[0], +p[1]],
    x: +x,
    k: k.split('-').map(Number) as Two,
    b: back,
  };
}

// ------------------------------------------------------------ and what's done with it

/** How it stood as they sent it, yours first. */
export const before = (M: Msg): Stood => ({ p: flip(M.p), x: M.x, k: flip(M.k) });
/** What it does to that before you've so much as got in net: it's the end of a round if they shot first in it. */
export const opened = (M: Msg): Settled | null => (M.b && M.b.h !== null ? settle(before(M), goals(M.b.r), M.b.h) : null);
/** What you've put past them in the round that's going, if you've had your half of it. */
export const got = (M: Msg): number | null => (M.b && M.b.h === null ? goals(M.b.r) : null);

const KEEP = 12;
const put = <T>(l: T[], v: T) => [...l, v].slice(-KEEP);

/** One's come in: which of them it's from, and whether there's anything to do about it (there isn't, if you've seen it before).
 *  `id`: what to call it, if it's somebody new. */
export function receive(list: Duel[], sent: string, M: Msg, id: string, now: number): { d: Duel; had: boolean } {
  const raw = plain(sent);
  let d = list.find((q) => (M.i ? q.i === M.i : q.first === raw));
  if (d && (M.t < d.t || (M.t === d.t && d.in !== raw))) return { d, had: true };
  if (d?.in === raw) return { d, had: false };
  const who: Who = { n: M.n, w: M.w, c: M.c, m: M.m, cut: M.cut, lid: M.lid };
  if (!d) {
    d = { ...who, i: M.i || id, t: M.t, ...before(M), hist: [], mine: [], at: now } as Duel;
    if (!M.i) d.first = raw;
    list.unshift(d);
  }
  const s = opened(M) || before(M);
  Object.assign(d, who, { t: M.t, p: s.p, x: s.x, k: s.k, in: raw, at: now });
  delete d.r;
  delete d.saw;
  delete d.looks;
  if (M.b) d.hist = put(d.hist, [write(M.b.l), marks(M.b.r)]);
  return { d, had: false };
}
/** You've been in net. If you shot first, that's the round done as well. */
export function faced(d: Duel, r: readonly Tried[]): Settled | null {
  const M = readMsg(d.in)!;
  d.r = writeUp(r);
  d.mine = put(d.mine, [write(M.l), marks(r)]);
  const g = got(M);
  if (g === null) return null;
  const s = settle(before(M), g, goals(r));
  Object.assign(d, { p: s.p, x: s.x, k: s.k });
  return s;
}

/** Six back, and how you got on with theirs. */
export function answer(d: Duel, me: Who, o: string, l: Aim[], s: number, y: number, now: number): Msg {
  const M = readMsg(d.in)!;
  const g = got(M);
  const from: Stood = g === null ? d : before(M);
  const A: Msg = { ...me, i: d.i, t: M.t + 1, o, u: M.o, l, s, y, p: [...from.p], x: from.x, k: [...from.k], b: { l: M.l, s: M.s, r: readUp(d.r)!, h: g, n: Math.max(1, d.looks || 1) } };
  d.t = A.t;
  d.at = now;
  d.out = writeMsg(A);
  delete d.in;
  delete d.r;
  delete d.saw;
  delete d.looks;
  return A;
}
/** The first one: for anybody. */
export const opener = (me: Who, o: string, l: Aim[], s: number, y = 0): Msg => ({ ...me, i: '', t: 1, o, u: '', l, s, y, p: [0, 0], x: 1, k: [0, 0], b: null });

/** What there is to do about somebody: watch how they did, get in net, lay six out for them, or wait. */
export function next(d: Duel): 'see' | 'net' | 'lay' | 'wait' {
  if (!d.in) return 'wait';
  if (d.r) return 'lay';
  return !d.saw && readMsg(d.in)?.b ? 'see' : 'net';
}

/** Whoever it's your go with first, then the ones you've heard from lately. Anybody that's gone cold drops off. */
export function tidy(l: Duel[], now: number): Duel[] {
  return l.filter((d) => now - d.at < COLD * 864e5).sort((a, b) => +!!b.in - +!!a.in || b.at - a.at).slice(0, 30);
}

// ------------------------------------------------------------ what you know about them

/** Each kind of shot: how many of yours have gone in, out of how many. */
export function tally(h: readonly [string, string][]): Partial<Record<CardId, Two>> {
  const out: Partial<Record<CardId, Two>> = {};
  for (const [l, r] of h)
    read(l)?.forEach((q, i) => {
      const e = (out[q.k] ??= [0, 0]);
      e[1]++;
      if (markOf(r[i]) === 'in') e[0]++;
    });
  return out;
}
/** Where every one of them went, and what became of it. */
export const spots = (h: readonly [string, string][]): { y: number; z: number; m: Mark }[] =>
  h.flatMap(([l, r]) => (read(l) || []).map((q, i) => ({ y: q.y, z: q.z, m: markOf(r[i]) })));

/** What there is to say about somebody by now, the most telling first. */
export function book(h: readonly [string, string][], name: (k: CardId) => string): { say: string; of: Two; good: boolean }[] {
  const out: { say: string; of: Two; good: boolean; w: number }[] = [];
  const add = (say: string, of: Two, least: number) => {
    const [a, n] = of;
    if (n < least) return;
    // (how far from a coin toss it is, and how sure that is)
    const w = Math.abs(a / n - 0.5) * Math.sqrt(n);
    if (a * 2 !== n) out.push({ say, of, good: a * 2 > n, w });
  };
  for (const [k, of] of Object.entries(tally(h)) as [CardId, Two][]) add(name(k), of, 1);
  const s = spots(h);
  const some = (say: string, f: (q: { y: number; z: number }) => boolean) => {
    const l = s.filter(f);
    add(say, [l.filter((q) => q.m === 'in').length, l.length], 3);
  };
  some('UP HIGH', (q) => q.z > 3.2);
  some('DOWN LOW', (q) => q.z < 1.6);
  // (which of the six it was: first thing, or once they've had four)
  const nth = (say: string, a: number, b: number) => {
    const l = h.flatMap(([, r]) => [...r].slice(a, b));
    add(say, [l.filter((c) => markOf(c) === 'in').length, l.length], 3);
  };
  nth('THE FIRST TWO', 0, 2);
  nth('THE LAST TWO', SIX - 2, SIX);
  return out.sort((a, b) => b.w - a.w).map(({ say, of, good }) => ({ say, of, good }));
}

/** What losing it costs you. Nothing that needs you to be in the same room. */
export const OWES = [
  'a voice note of a crowd going wild',
  'a snack, next time you’re out',
  'the word CAPTAIN, every time, till the next one',
  'a selfie in the silliest hat in the house',
  'one very nice message, and it has to be meant',
  'a drawing of the winning goal. Any standard',
  'an impression of a referee. Voice notes count',
  'their picture changed to a goat for a day',
  'a speech. Two sentences will do',
  'the last word in the chat, for a whole day',
  'three facts about lacrosse. Made up is fine',
  'a poem about their own goaltending',
];
export const owes = (seed: number) => OWES[Math.floor(mulberry((seed ^ 0x5eed) >>> 0)() * OWES.length)];
