// RAPID FIRE's screens: what there is to go after, and what you've just put up. The minute itself is ../rapid on a live
// floor, and the same floor's still there behind the points, so going again is one tap and no waiting.
import { between, gamePlayed } from '../ads';
import { TEAMS } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match, MatchResult } from '../game/match';
import { DARE_PAY, EXTRA_NAME, type ExtraK, MEDALS, MORE, Rapid, type RapidDare, STEPS, medalsFor, todaysSet } from '../rapid';
import { myMan, newChallengeId, rapidLink, rapidToday, save, settleRapid, today } from '../store';
import { adOffer } from './adoffer';
import { num } from '../game/plates';
import { type Kid, brag, btn, cut, h, modal, mount, roll, scr, sting, topBar } from './dom';
import { rapidStage, standOn } from './game';
import { boardsBtn, postBoards } from './boards';
import { rateMoment } from './nudges';
import { passItBtn } from './round';
import { slapOn } from './stickers';
import { shootAround } from './wait';
import { rewardName } from './pass';
import { onward, outOf } from './today';

type Kind = 'free' | 'day' | 'dare';
const NAME: Record<Kind, string> = { free: 'RAPID FIRE', day: 'TODAY’S SIXTY', dare: 'RAPID FIRE' };

/** What the tile says. */
export function rapidLine(): string {
  const b = save.rapid?.best || 0;
  return b ? `best ${num(b)}` : 'sixty seconds. go.';
}

const shade = (c: string, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => parseInt(c.slice(i, i + 2), 16))
    .map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
/** A medal: a manhole cover, cast in whatever it's worth. */
export function medal(i: number, on: boolean, cls = '', mark: '60' | 'bottle' = '60') {
  const c = MEDALS[i].c;
  const el = h('i', { class: `rfm ${cls}${on ? ' on' : ''}`, style: `--c:${c}` });
  const lugs = Array.from({ length: 16 }, (_, k) => `<rect x="47" y="7" width="6" height="10" rx="1.5" transform="rotate(${k * 22.5} 50 50)" fill="${shade(c, 0.35)}" stroke="${shade(c, -0.5)}" stroke-width="1"/>`).join('');
  const id = `rfm${i}${mark[0]}`;
  el.innerHTML = `<svg viewBox="0 0 100 100"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${shade(c, 0.55)}"/><stop offset="0.45" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.42)}"/></linearGradient></defs><circle cx="50" cy="50" r="49" fill="${shade(c, -0.62)}"/><circle cx="50" cy="50" r="45.5" fill="url(#${id})"/>${lugs}<circle cx="50" cy="50" r="30.5" fill="${shade(c, -0.3)}" stroke="${shade(c, -0.6)}" stroke-width="2"/><circle cx="50" cy="50" r="27" fill="url(#${id})"/>${mark === '60' ? `<text x="50" y="63" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-style="italic" font-size="34" fill="${shade(c, -0.72)}">60</text>` : `<path d="M46 27h8v6h-8zM43 34h14v5H43zM43.500 40.500h13c1.800 4 1.800 6 0 9 1.900 3 2.200 5 2.200 7.500v11q0 4-4 4h-9.400q-4 0-4-4V57c0-2.500.3-4.500 2.200-7.500-1.800-3-1.800-5 0-9z" fill="${shade(c, -0.72)}"/>`}<path d="M18 34a36 36 0 0 1 30-20l4 0a34 34 0 0 0-32 26z" fill="#fff" opacity="0.4"/></svg>`;
  return el;
}

const seedOf = (kind: Kind, dare?: RapidDare) => (dare ? dare.s : kind === 'day' ? todaysSet(today()) : 1 + Math.floor(Math.random() * 4294967290));
const touch = () => matchMedia('(pointer: coarse)').matches;

/** The front page: the medals, and two ways in. */
export function rapidScreen() {
  const q = save.rapid;
  const best = q?.best || 0;
  const have = q?.med || 0;
  const day = rapidToday();
  const seed = todaysSet(today());
  standOn(save.crew, myMan(), 'home', ARENAS[seed % ARENAS.length], -0.2);
  const next = MEDALS[have];
  const lo = have ? MEDALS[have - 1].at : 0;
  const dayMed = day.med ? MEDALS[day.med - 1].name : '';
  mount(
    scr(
      'live rapidx',
      topBar('RAPID FIRE', outOf, btn('SHOOT AROUND', easy, 'sm rfez', 'no clock'), passItBtn('rapid', rapidScreen), boardsBtn('today'), h('div', { class: 'cash' }, `$${save.cash}`)),
      h(
        'div',
        { class: 'rfl' },
        h('h1', null, 'SIXTY SECONDS'),
        h('p', null, 'One chance after another. Every goal on the trot is worth more: miss, and it’s back to ×1.'),
        h(
          'div',
          { class: 'rfmeds' },
          MEDALS.map((m, i) =>
            h(
              'div',
              { class: (i < have ? 'on' : '') + (i === have ? ' next' : '') },
              medal(i, i < have),
              h('b', null, m.name),
              h('small', null, num(m.at)),
              i === have ? h('u', null, h('s', { style: `width:${Math.max(3, Math.min(100, ((best - lo) / (m.at - lo)) * 100))}%` })) : null,
            ),
          ),
        ),
        h(
          'div',
          { class: 'rfgo' },
          btn('GO ▶', () => go('free'), 'pri big', next ? `${num(next.at)} FOR ${next.name}` : 'ALL FOUR IN THE BAG'),
          h(
            'button',
            { class: 'rfday' + (day.played ? '' : ' new'), onclick: () => (audio.unlock(), audio.play('confirm'), go('day')) },
            h('small', null, 'TODAY’S SIXTY', day.played ? null : h('em', null, 'NEW')),
            h('b', null, day.played ? num(day.best) : 'SAME SET FOR EVERYBODY'),
            h('span', null, day.played ? (day.med < MEDALS.length ? `${dayMed ? dayMed + ' · ' : ''}${num(MEDALS[day.med].at)} FOR ${MEDALS[day.med].name}` : 'NOTHING LEFT TO WIN TODAY') : 'pays its medals again every day'),
          ),
        ),
      ),
      best
        ? h('div', { class: 'rfrec' }, [
            [num(best), 'BEST'],
            [String(q!.row), 'ON THE TROT'],
            [num(q!.top), 'TOP GOAL'],
          ].map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))))
        : null,
    ),
  );
}

/** The same chances with nothing on them. */
function easy() {
  sting(() => shootAround({ say: () => ['SHOOTING AROUND', ''], stop: rapidScreen, stopLabel: 'THAT’LL DO' }), '#2bd65b');
}

/** Somebody's sent you theirs. */
export function dareModal(d: RapidDare, no?: () => void) {
  const done = (save.chBeat || []).includes(d.id);
  const m = medalsFor(d.p);
  const close = modal(
    `${d.n} PUT UP`,
    [
      h('div', { class: 'rfdare' }, m ? medal(m - 1, true) : null, h('b', null, num(d.p))),
      h('p', { class: 'chwhere' }, 'Sixty seconds of Rapid Fire. You get the same chances, in the same order.'),
      h('div', { class: 'chbar' }, h('span', null, 'BEAT'), h('b', null, num(d.p)), h('span', null, done ? 'ALREADY BEATEN' : `+$${DARE_PAY}`)),
    ],
    [
      ['NOT NOW', () => (close(), no?.()), 'ghost'],
      ['BEAT IT', () => (close(), go('dare', d)), 'pri'],
    ],
  );
}

/** Off we go. */
export function go(kind: Kind, dare?: RapidDare) {
  sting(() => start(kind, dare), '#ff4a3a');
}

function start(kind: Kind, dare?: RapidDare) {
  const seed = seedOf(kind, dare);
  const foe = TEAMS[(seed >>> 4) % TEAMS.length];
  const arena = ARENAS[seed % ARENAS.length];
  const me = myMan();
  /** What there is to beat, and whose it is. */
  const mark = () => (dare ? { best: dare.p, who: dare.n } : kind === 'day' ? { best: rapidToday().best, who: 'TODAY' } : { best: save.rapid?.best || 0 });
  const deal = (sd: number) => {
    const run = new Rapid(sd, [save.crew, foe], me, touch(), save.rapid?.known);
    return { run, ...mark() };
  };
  const again = (same = false) => {
    root0();
    m.again(deal(same || kind !== 'free' ? m.o.rapid!.run.seed : seedOf('free')));
  };
  const m: Match = rapidStage(deal(seed), foe, arena, () => pause(m, again), (r) => over(r, m, kind, dare, again));
}
const root0 = () => mount(null);

function pause(m: Match, again: (same?: boolean) => void) {
  if (document.querySelector('.over')) return;
  m.setPaused(true);
  audio.play('click');
  const R = m.o.rapid!.run;
  modal('PAUSED', [h('p', { class: 'rfp' }, h('b', null, num(R.score)), ` with ${Math.ceil(R.t)} seconds to go`), h('p', null, `Goals on the trot for ×2, ×3, ×4 and ×5: ${STEPS.slice(1).join(', ')}. Each one puts three seconds back on the clock.`)], [
    ['CARRY ON', () => m.setPaused(false), 'pri'],
    ['START AGAIN', () => again(true)],
    ['WALK OFF', () => m.quit(), 'red'],
  ]);
}

function over(r: MatchResult, m: Match, kind: Kind, dare: RapidDare | undefined, again: () => void) {
  if (r.quit) return rapidScreen();
  const R = m.o.rapid!.run;
  gamePlayed();
  const res = settleRapid(R, kind, dare);
  const goal = res.medal;
  const best = !!res.was && R.score > res.was;
  const won = dare ? res.beat : goal > 0 || best;
  cut(() => m.rest(myMan(), won ? 'win' : R.goals ? 'home' : 'loss', -0.2), '#0b0c10', 60);
  const next = MEDALS[goal];
  const lo = goal ? MEDALS[goal - 1].at : 0;
  const xp = res.pass.to - res.pass.from;
  const tier = res.pass.got[res.pass.got.length - 1];
  // the number runs up, the medal lands on the end of it, then everything else
  const DUR = Math.min(1500, 500 + R.score / 9);
  const T = 0.35 + DUR / 1000;
  slapOn(T * 1000 + 900);
  const big = h('b', { class: 'rfnum' }, '0');
  roll(big, 0, R.score, 350, DUR, '');
  if (goal) {
    setTimeout(() => {
      if (!big.isConnected) return;
      audio.play('bighit', { vol: 0.8 });
      audio.play('cash', { vol: 0.7, rate: 0.9 + goal * 0.12 });
      if (goal > 2) audio.play('cheer', { vol: 0.8 });
      if (save.settings.vibrate) audio.buzz([30, 30, 70]);
    }, T * 1000 + 130);
  }
  const gap = next ? next.at - R.score : 0;
  const tail: Kid = dare
    ? res.beat
      ? h('em', { class: 'y' }, `THAT’S ${dare.n} BEATEN`)
      : h('em', null, `${dare.n} STILL HAS IT BY ${num(dare.p - R.score)}`)
    : best
      ? h('em', { class: 'y' }, 'NEW BEST')
      : res.was && res.was - R.score < res.was * 0.25
        ? h('em', null, `${num(res.was - R.score + 1)} OFF YOUR BEST`)
        : null;
  const tags = (Object.entries(R.got) as [ExtraK, number][]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  // (somebody who's only ever seen this, off a friend's link)
  const green = !save.seenIntro;
  const on = green || kind === 'day' ? onward('rapid') : null;
  const link = () =>
    rapidLink({ id: newChallengeId(), n: (save.name || save.crew.name).slice(0, 16), s: R.seed, p: R.score });
  const send = () => brag(`${num(R.score)} in sixty seconds of Rapid Fire. Same chances, your turn:`, link());
  const cash = h('b', { class: 'cvcash' }, '$0');
  roll(cash, 0, res.total, T * 1000 + 350, 500, '+$');
  mount(
    scr(
      'live rfres' + (won ? ' won' : ''),
      h(
        'div',
        { class: 'rfl', style: `--t:${T}s` },
        h('small', { class: 'cvname' }, NAME[kind], tail),
        h('div', { class: 'rfsc' }, big, goal ? medal(goal - 1, true, 'slam') : null),
        next
          ? h(
              'div',
              { class: 'rfnext' },
              h('span', null, h('s', { style: `width:${Math.max(2, Math.min(100, ((R.score - lo) / (next.at - lo)) * 100))}%;--c:${next.c}` })),
              h('small', null, h('b', null, num(gap)), ` MORE FOR ${next.name}`),
            )
          : h('div', { class: 'rfnext' }, h('small', null, 'THERE’S NOTHING ABOVE CONCRETE. ', h('b', null, 'EXCEPT YOU'))),
        h(
          'div',
          { class: 'rfstats' },
          [
            [`${R.goals}/${R.n}`, 'BURIED'],
            [String(R.best), 'ON THE TROT'],
            [`+${num(R.top)}`, 'BEST ONE'],
          ].map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))),
        ),
        tags.length ? h('div', { class: 'rftags' }, tags.map(([k, v]) => h('span', null, EXTRA_NAME[k], h('b', null, ` ×${v}`)))) : null,
        h(
          'div',
          { class: 'cvpay', style: `animation-delay:${T + 0.3}s` },
          res.total ? cash : null,
          xp ? h('span', null, `+${xp} XP`) : null,
          res.lines
            .filter(([l]) => /^(FIRST|TODAY|BEAT|BOUNTY)/.test(l))
            .map(([l, v]) => h('span', { class: 'y' }, `${l} +$${v}`)),
          tier ? h('span', { class: 'y' }, `PASS TIER ${tier.tier}: ${rewardName(tier.r)}`) : null,
        ),
      ),
      h(
        'div',
        { class: 'cvfoot' },
        green ? null : btn('DONE', () => between('rapid', on ? outOf : rapidScreen), 'ghost'),
        R.score ? btn(dare ? 'SEND IT BACK' : 'SEND IT', send, 'ghost', dare ? '' : 'same set, their turn') : null,
        h('div', { class: 'grow' }),
        kind === 'free' && !R.more ? adOffer('rapid', `+${MORE} SECONDS`, 'carry on from here', () => (mount(null), m.again()), 'GO!') : null,
        btn('AGAIN ↻', () => between('rapid', again), on ? '' : 'pri big', kind === 'free' ? '' : 'the same sixty'),
        on,
      ),
    ),
  );
  audio.play(won ? 'win' : 'lose', { vol: 0.8 });
  postBoards();
  rateMoment({ won, streak: 0, big: res.first > 0 || (best && goal > 1) });
}
