// SIX DOWN: today's keeper, and the queue behind him. The front page has him stood in his net; six get laid out for him
// (sixload.ts), off they go, and what he did about them goes in the book. Six goes at him and then it's tomorrow; NEXT MAN UP
// is for anybody who can't wait that long. What he's like and how it all comes out is ../six.
import { between, gamePlayed } from '../ads';
import { TEAMS } from '../data/teams';
import { type Arena, ARENAS, arenaById, at } from '../game/arenas';
import { audio } from '../game/audio';
import { tells } from '../game/light';
import type { Room } from '../game/netfront';
import { type Aim, GOES, HARD, Hands, ROW_FROM, ROW_MORE, type Row, SIX, type Tonight, type Tried, aWay, bestOf, boast, inRow, newRow, nextUp, noSix, read, solved, stamps, tonights, trot, tryOn } from '../six';
import type { TeamDef } from '../sim/types';
import { owedSix, persist, placeLink, save, settleSix, sixToday, today } from '../store';
import { STAGE_ARENA } from '../turf';
import { boardsBtn, postBoards } from './boards';
import { type Kid, brag, btn, cut, h, mount, roll, scr, sting, toast, topBar } from './dom';
import { heroShow } from './game';
import { maskPic } from './mask';
import { rateMoment } from './nudges';
import { rewardName } from './pass';
import { Floor, Loader } from './sixload';
import { duelScreen } from './duel';
import { slapOn } from './stickers';
import { onward, outOf } from './today';

const COL = '#35e0ff';
const HCOL = ['#2bd65b', '#ffb02a', '#ff4a3a'];
type Kind = 'day' | 'row';
const COUNT = ['NONE', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];
const left = (n: number) => `${n} GO${n === 1 ? '' : 'ES'} LEFT`;

/** What the tile says. */
export function sixLine(): string {
  const q = sixToday();
  return q.won ? `got him in ${q.goes}` : q.over ? 'he held out' : q.goes ? `${GOES - q.goes} goes left` : 'today’s keeper';
}

/** Whoever's in net: which crew's he is, in his mask. */
const his = (T: Tonight): TeamDef => ({ ...TEAMS.find((t) => t.id === T.crew)!, mask: T.mask });
/** Today's man. */
export const keeperNow = () => his(tonights(today()));
/** Today's is on his own floor, as late as he's good. The rest of them come to you. */
function floorOf(T: Tonight, kind: Kind): Arena {
  const a = kind === 'day' ? arenaById(STAGE_ARENA[TEAMS.findIndex((t) => t.id === T.crew)]) : ARENAS[[0, 4, 1, 2][T.seed % 4]];
  return tells(a.id) ? at(a, kind === 'day' ? [0, 2, 5][T.hard] : Math.min(8, T.n - 1)) : a;
}

/** Whoever it is you're up against, and every go there's been at him. */
interface Sit {
  kind: Kind;
  T: Tonight;
  him: TeamDef;
  goes: { l: Aim[]; r: Tried[] }[];
  told: string[];
}
function sit(kind: Kind): Sit {
  const day = today();
  const q = save.six;
  const row = q?.row;
  const T = kind === 'day' ? tonights(day) : inRow(row!.seed, row!.had);
  const src = kind === 'row' ? row! : q?.day === day ? q : noSix();
  // (he does the same thing every time, so what was sent is all there is to keep)
  const goes = src.goes.flatMap(([a]) => {
    const l = read(a);
    return l ? [{ l, r: tryOn(l, T.k, T.seed) }] : [];
  });
  return { kind, T, him: his(T), goes, told: src.told };
}

let F: Floor | null = null;
let L: Loader | null = null;
const wide = (): Room => ({ top: innerHeight * 0.2, foot: innerHeight * 0.86, x: innerWidth * 0.25 });
/** Him in his net, wherever it is on the glass. The floor's kept if it's the same one. */
function stood(S: Sit, face: Room) {
  if (F && F.m.front && F.keeper.id === S.him.id && F.R.seed === S.T.seed) {
    F.back(new Hands(S.T.k));
    F.look(face);
  } else F = new Floor(S.T.seed, S.him, save.crew, floorOf(S.T, S.kind), new Hands(S.T.k), face);
  return F;
}

// ------------------------------------------------------------ the front page

/** Rows of six: how every go at him went. */
function grid(goes: readonly { r: readonly Tried[] }[], of = GOES, cls = '') {
  return h(
    'div',
    { class: 's6grid ' + cls, role: 'img', 'aria-label': `${goes.length} of ${of} goes` },
    Array.from({ length: of }, (_, g) => h('i', { class: goes[g] ? '' : 'yet' }, Array.from({ length: SIX }, (_, i) => h('u', { class: goes[g]?.r[i]?.m || '', style: `--i:${g * 2 + i}` })))),
  );
}

export function sixScreen() {
  L?.off();
  L = null;
  const S = sit('day');
  const { T, him } = S;
  const q = save.six;
  const t = sixToday();
  F = null;
  stood(S, wide());
  F!.look(wide(), true);
  const st = trot(q, today());
  const row = q?.row;
  const sum = q?.in.reduce((a, b) => a + b, 0) || 0;
  const name = him.roster[5].name.toUpperCase();
  // (one thing at a time, the first day: what it's about, and then who else there is to play it with)
  const green = (q?.n || 0) < 2 && !t.over;
  const el = scr(
    'live rapidx s6f',
    topBar('SIX DOWN', () => ((F = null), outOf()), h('div', { class: 'grow' }), boardsBtn('six'), h('div', { class: 'cash' }, `$${save.cash}`)),
    h(
      'div',
      { class: 'rfl' },
      h('small', { class: 'cvname' }, `TODAY’S KEEPER · #${T.n}`, h('em', { class: 's6h', style: `--c:${HCOL[T.hard]}` }, HARD[T.hard])),
      h('h1', { class: name.length > 13 ? 'long' : '' }, name),
      t.over || green ? h('p', null, t.over ? (t.won ? `All six by him in ${t.goes}. Somebody else tomorrow.` : 'He held out. Somebody else tomorrow.') : S.goes.length ? 'He does the same thing every time. Keep what went in, and change what didn’t.' : 'Six bottles on his net, and six shots to knock them off. He’s got habits, and he never changes them.') : null,
      h('div', { class: 's6at' }, grid(S.goes), h('div', null, h('small', null, t.over ? 'WHAT HE’S LIKE' : 'WORD IS'), t.over ? h('b', { class: 's6told' }, S.T.book.filter((b) => !b.good).slice(0, 3).map((b) => h('span', null, b.say))) : h('b', null, `“${T.word[0].toUpperCase()}${T.word.slice(1)}.”`))),
      h(
        'div',
        { class: 'rfgo' },
        t.over ? btn('HOW IT WENT ▶', () => over(S), 'big') : btn('LINE THEM UP ▶', () => lay(S), 'pri big', S.goes.length ? left(GOES - S.goes.length) : `${GOES} goes at him`),
        h(
          'button',
          { class: 'rfday s6row' + (t.over ? ' new' : ''), onclick: () => (audio.unlock(), audio.play('confirm'), queue()) },
          h('small', null, 'NEXT MAN UP'),
          h('b', null, row ? (row.had ? `${row.had} BEATEN` : left(row.left)) : 'ONE AFTER ANOTHER'),
          h('span', null, [row?.had ? left(row.left).toLowerCase() : '', q?.rowBest ? `your best is ${q.rowBest}` : ''].filter(Boolean).join(' · ') || 'beat him, meet the next'),
        ),
      ),
      green && !save.duels?.length ? null : friendBtn(sixScreen),
    ),
    q?.n
      ? h(
          'div',
          { class: 'rfrec' },
          [
            [String(st), st === 1 ? 'DAY RUNNING' : 'DAYS RUNNING'],
            ...(q.best > st ? [[String(q.best), 'MOST']] : []),
            [`${sum}/${q.n}`, 'KEEPERS HAD'],
          ].map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))),
        )
      : null,
  );
  mount(el);
  window.addEventListener('resize', function on() {
    if (!el.isConnected) return window.removeEventListener('resize', on);
    F?.look(wide(), true);
  });
}

/** Or it's somebody you know in there. */
export function friendBtn(back: () => void) {
  const o = owedSix();
  const n = save.duels?.length || 0;
  return h(
    'button',
    { class: 'fdin' + (o ? ' go' : ''), onclick: () => (audio.unlock(), audio.play('confirm'), sting(() => duelScreen(back), COL)) },
    h('small', null, 'A FRIEND IN NET'),
    h('b', null, o ? `${o.n}’S WAITING ▶` : n ? `${n} ON THE GO ▶` : 'SIX FOR A FRIEND ▶'),
    h('span', null, o ? 'it’s your go' : 'by message, whenever you like'),
  );
}

// ------------------------------------------------------------ at him

/** What's known about him so far. The rest of it's blacked out till he gives it away. */
function book(S: Sit, fresh: readonly string[] = []): Kid[] {
  const l = S.T.book;
  const n = l.filter((b) => S.told.includes(b.id)).length;
  return [
    h('h3', null, 'THE BOOK ON HIM', h('em', null, `${n}/${l.length}`)),
    h(
      'ul',
      null,
      l.map((b, i) => (S.told.includes(b.id) ? h('li', { class: (b.good ? 'no' : 'in') + (fresh.includes(b.id) ? ' fresh' : ''), style: `--i:${Math.max(0, fresh.indexOf(b.id))}` }, b.say) : h('li', { class: 'not', style: `--w:${44 + ((b.say.length * 13 + i * 29) % 46)}%` }, '·'))),
    ),
    S.goes.length
      ? h(
          'div',
          { class: 's6goes' },
          S.goes.slice(-GOES).map((g, i, a) => {
            const no = S.goes.length - a.length + i;
            return h('button', { 'aria-label': `Go ${no + 1}: those six again`, onclick: () => (audio.play('click'), bring(S, no)) }, h('b', null, String(no + 1)), g.r.map((t) => h('u', { class: t.m })), h('em', null, String(g.r.filter((t) => t.m === 'in').length)));
          }),
        )
      : null,
  ];
}
/** An earlier six, out again. */
function bring(S: Sit, i: number) {
  if (!L) return;
  const g = S.goes[i];
  L.o.l = g.l.map((q) => ({ ...q }));
  L.o.last = g;
  L.draw();
}

const tagOf = (S: Sit): Kid =>
  S.kind === 'day' ? [h('b', null, `GO ${S.goes.length + 1}`), h('small', null, `OF ${GOES}`)] : [h('b', null, String(save.six!.row!.left)), h('small', null, save.six!.row!.left === 1 ? 'GO LEFT' : 'GOES LEFT')];
const goSub = (S: Sit) => (S.kind === 'day' ? (S.goes.length === GOES - 1 ? 'LAST GO AT HIM' : `$${sixToday().next} if they all go in`) : `+${ROW_MORE} goes if they all go in`);

/** Six slots, nine cards and him. */
function lay(S: Sit, wipe = false) {
  const f = stood(S, wide());
  const last = S.goes[S.goes.length - 1];
  L?.off();
  L = new Loader(f, {
    l: last ? last.l.map((q) => ({ ...q })) : Array(SIX).fill(null),
    last,
    stamps: stamps(S.goes.map((g) => g.l), S.goes.map((g) => g.r)),
    back: () => sixScreen(),
    tag: tagOf(S),
    side: () => book(S),
    go: 'LET THEM GO ▶',
    sub: goSub(S),
    fire: (l) => fire(S, l),
    green: !save.six?.n && !save.six?.rowBest && !S.goes.length,
  });
  f.on = () => {};
  L.show(wipe);
  const no = last ? last.r.findIndex((t) => t.m !== 'in') : -1;
  if (no > 0) (L.cur = no), L.draw();
  audio.say(S.goes.length ? '' : S.him.roster[5].name);
}

/** Off they go. It's all worked out before the first of them's left (he'll do what he does), and banked. */
function fire(S: Sit, l: Aim[]) {
  const f = F!;
  const ld = L!;
  const r = tryOn(l, S.T.k, S.T.seed);
  const res = settleSix(l, r, S.kind === 'row');
  S.goes.push({ l, r });
  S.told = S.kind === 'row' ? save.six!.row!.told : save.six!.told;
  ld.away();
  audio.play('confirm');
  f.on = (n) => {
    if (n.k === 'ring' || n.k === 'pass') ld.tell(n.q.i!);
    else if (n.k === 'save' || n.k === 'goal' || n.k === 'boom') ld.tell(n.q.i!, r[n.q.i!]);
    else if (n.k === 'over') landed(S, l, r, res);
  };
  // (seen it before? a thumb on it and it gets a move on)
  const quick = (v: number) => (e: Event) => {
    if (v > 1 && (e.target as HTMLElement).closest('button')) return;
    f.m.hurry = v;
  };
  ld.el.onpointerdown = quick(2.6);
  ld.el.onpointerup = ld.el.onpointercancel = quick(1);
  f.R.go(l, new Hands(S.T.k));
}

type Res = ReturnType<typeof settleSix>;
function landed(S: Sit, l: Aim[], r: Tried[], res: Res) {
  const f = F!;
  f.m.hurry = 1;
  if (!L?.el.isConnected) return;
  if (res.won && S.kind === 'row') return through(S, res);
  if (res.won || res.over) return over(S, res);
  // straight back to it, with what that's told you about him
  f.back(new Hands(S.T.k));
  L.again({ l: l.map((q) => ({ ...q })), last: { l, r }, stamps: stamps(S.goes.map((g) => g.l), S.goes.map((g) => g.r)), tag: tagOf(S), sub: goSub(S), green: false, side: () => book(S, res.fresh) });
  res.fresh.forEach((_, i) => setTimeout(() => L?.el.isConnected && audio.play('thud', { vol: 0.7, rate: 1.1 + i * 0.08 }), 260 + i * 240));
  // (the once: they don't keep landing every time something's moved)
  setTimeout(() => L && (L.o.side = () => book(S)), 400 + res.fresh.length * 240);
}

// ------------------------------------------------------------ the queue

function queue() {
  const q = (save.six ||= noSix());
  if (!q.row) {
    // (not whoever's in there today: you've only just been at him)
    const now = tonights(today()).crew;
    let seed = 0;
    do seed = 1 + Math.floor(Math.random() * 4294967290);
    while ([0, 1, 2].some((i) => inRow(seed, i).crew === now));
    q.row = newRow(seed);
    persist();
  }
  F = null;
  sting(() => {
    const S = sit('row');
    lay(S, true);
    callOut(S);
  }, COL);
}
/** Who's just stepped in. */
function callOut(S: Sit) {
  const { T, him } = S;
  const e = h(
    'div',
    { class: 's6who', style: `--c:${HCOL[T.hard]}` },
    h('small', null, `NUMBER ${T.n} · ${him.name.toUpperCase()}`),
    h('b', null, him.roster[5].name),
    h('em', null, HARD[T.hard]),
    h('span', null, `“${T.word[0].toUpperCase()}${T.word.slice(1)}.”`),
  );
  L?.el.append(e);
  audio.play('whistle', { vol: 0.5 });
  const off = () => e.remove();
  e.onclick = off;
  setTimeout(off, 2600);
}
/** By him, and there's another one stood there already. */
function through(S: Sit, res: Res) {
  const R = save.six!.row!;
  gamePlayed();
  const e = h('div', { class: 's6past' }, h('b', null, `${R.had} BEATEN`), h('span', null, `+${ROW_MORE} GOES`), h('span', { class: 'y' }, `+$${res.total}`), res.best ? h('em', null, 'NEW BEST') : null);
  L?.el.append(e);
  audio.play('cash', { vol: 0.8 });
  slapOn(900);
  setTimeout(() => {
    if (!e.isConnected) return;
    nextUp(R);
    persist();
    sting(() => {
      const N = sit('row');
      L?.off();
      L = null;
      const f = F!;
      f.change(N.T.seed, N.him, save.crew, new Hands(N.T.k), wide());
      f.m.r.gl?.later(Math.min(8, N.T.n - 1), 2.4);
      lay(N, true);
      callOut(N);
    }, COL);
  }, 1500);
}

// ------------------------------------------------------------ and that's that

/** Everybody you got by, and the one you didn't. */
function shelf(R: Row) {
  const l = Array.from({ length: R.had + 1 }, (_, i) => inRow(R.seed, i)).slice(-12);
  return h(
    'div',
    { class: 's6shelf' },
    l.map((q, i) => h('i', { class: q.n > R.had ? 'up' : '', style: `--i:${i}` }, maskPic(his(q), '', 0.34), h('b', null, q.n > R.had ? '✕' : String(q.n)))),
  );
}

/** Hours and minutes till there's a new one. */
export function till(): string {
  const d = new Date();
  const m = Math.max(1, Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime()) / 60e3));
  return m >= 60 ? `${Math.floor(m / 60)} H ${m % 60} M` : `${m} M`;
}

/** He's been had, or he's held out. `res`: it's only just happened. */
function over(S: Sit, res?: Res) {
  const f = F!;
  const { T, him, kind } = S;
  const q = save.six!;
  const won = kind === 'day' && solved(q);
  L?.off();
  L = null;
  if (res) gamePlayed();
  const row = kind === 'row' ? (q.row as Row) : null;
  const had = row?.had || 0;
  const best = !!row && had > 0 && had >= (q.rowBest || 0);
  if (row) {
    delete q.row;
    persist();
  }
  // him on his knees, or giving it plenty
  cut(() => f.m.rest(5, won ? 'loss' : 'win', -0.2), '#0b0c10', 60);
  slapOn(1500);
  const st = trot(q, today());
  const n = S.goes.length;
  const cash = h('b', { class: 'cvcash' }, '$0');
  if (res) roll(cash, 0, res.total, 700, 500, '+$');
  const xp = res ? res.pass.to - res.pass.from : 0;
  const tier = res?.pass.got[res.pass.got.length - 1];
  const name = him.roster[5].name.toUpperCase();
  const on = kind === 'day' ? onward('six') : null;
  const send = () => (kind === 'day' ? brag(`${boast(q, T)}\nYour go:`, placeLink('six')) : brag(`${had} keepers beaten on the trot in SIX DOWN. Your go:`, placeLink('six')));
  const el = scr(
    'live rfres s6end' + (won || best ? ' won' : ''),
    h(
      'div',
      { class: 'rfl' },
      h('small', { class: 'cvname' }, kind === 'day' ? `SIX DOWN · #${T.n}` : 'NEXT MAN UP', h('em', { class: 's6h', style: `--c:${HCOL[T.hard]}` }, kind === 'day' ? HARD[T.hard] : best ? 'BEST YET' : `BEST ${q.rowBest || 0}`)),
      kind === 'day'
        ? h('h1', null, won ? (n === 1 ? 'FIRST TIME' : `GOT HIM IN ${COUNT[n]}`) : 'HE HELD OUT')
        : h('h1', null, had ? `${had} BEATEN` : 'NOBODY BEATEN'),
      h(
        'div',
        { class: 's6at' },
        row ? shelf(row) : grid(S.goes, GOES, 'pop'),
        h(
          'div',
          null,
          h('small', null, `THE BOOK ON ${name}`),
          h('ul', { class: 's6all' }, T.book.map((b) => h('li', { class: b.good ? 'no' : 'in' }, b.say))),
        ),
      ),
      h(
        'div',
        { class: 'cvpay' },
        res?.total ? cash : null,
        xp ? h('span', null, `+${xp} XP`) : null,
        kind === 'day' && st > 1 ? h('span', { class: 'y' }, `${st} DAYS RUNNING`) : kind === 'day' && st === 1 && won ? h('span', { class: 'y' }, 'THAT’S ONE. SAME AGAIN TOMORROW') : null,
        tier ? h('span', { class: 'y' }, `PASS TIER ${tier.tier}: ${rewardName(tier.r)}`) : null,
      ),
    ),
    kind === 'day' ? h('div', { class: 's6till' }, h('small', null, 'NEXT KEEPER IN'), h('b', null, till())) : null,
    h(
      'div',
      { class: 'cvfoot' },
      btn('DONE', () => between('six', on ? outOf : sixScreen), 'ghost'),
      won || bestOf(q) || had ? btn('SEND IT', send, 'ghost', kind === 'day' ? 'nothing given away' : '') : null,
      h('div', { class: 'grow' }),
      kind === 'day' && !won ? btn('SHOW ME', () => show(S), '', 'there was a way') : null,
      on ? on : kind === 'day' ? btn('NEXT MAN UP ▶', () => between('six', queue), 'pri big', 'one after another') : btn('AGAIN ↻', () => between('six', queue), 'pri big', `${ROW_FROM} goes, new keepers`),
    ),
  );
  mount(el);
  audio.play(won || best ? 'win' : 'lose', { vol: 0.8 });
  if (won) setTimeout(() => el.isConnected && heroShow(), 400);
  if (res) {
    postBoards();
    rateMoment({ won: won || best, streak: 0, big: won && (n < 3 || st > 2) });
  }
}

/** One way he could've been had. */
function show(S: Sit) {
  const l = aWay(S.T);
  if (!l) return toast('BEATS ME');
  const f = F!;
  sting(() => {
    f.change(S.T.seed, S.him, save.crew, new Hands(S.T.k), { top: 62, foot: innerHeight * 0.88, x: 0 });
    f.look({ top: 62, foot: innerHeight * 0.88, x: 0 }, true);
    const done = () => {
      f.on = () => {};
      sting(() => over(S), COL);
    };
    mount(scr('live s6l s6on', h('div', { class: 'top s6top' }, h('button', { class: 'back', onclick: () => (audio.play('back'), done()) }, '◀ BACK'), h('b', { class: 's6one' }, 'ONE WAY PAST HIM'), h('div', { class: 's6tag' }))));
    f.on = (n) => n.k === 'over' && done();
    setTimeout(() => f.R.go(l, new Hands(S.T.k)), 350);
  }, COL);
}
