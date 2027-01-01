// BARRAGE's screens: what there is to go after, and how long you lasted. The night itself is ../barrage on a live floor with
// the lens behind the cage, and the same floor's still there behind the points, so going again is one tap and no waiting.
import { between, gamePlayed } from '../ads';
import { Barrage, type BarrageDare, DARE_PAY, MEDALS, STEPS, medalsFor, todaysBarrage } from '../barrage';
import { type Gear, gearOf } from '../data/gear';
import { MASKS, WALL } from '../data/masks';
import { TEAMS, shortName } from '../data/teams';
import { ARENAS, at } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match, MatchResult } from '../game/match';
import { LV_MAX, needFor, progress } from '../level';
import { DAWN, HOURS } from '../run';
import { barrageLink, barrageToday, newChallengeId, persist, save, settleBarrage, today, wallMasks, wearGear } from '../store';
import { adOffer } from './adoffer';
import { boardsBtn, postBoards } from './boards';
import { num } from '../game/plates';
import { type Kid, brag, btn, cut, h, modal, mount, roll, scr, sting, topBar } from './dom';
import { barrageStage, standOn } from './game';
import { gearPic } from './gearpic';
import { levelScreen } from './levels';
import { nightLine } from './night';
import { rateMoment } from './nudges';
import { rewardName } from './pass';
import { medal } from './rapid';
import { passItBtn } from './round';
import { slapOn } from './stickers';
import { onward, outOf } from './today';

type Kind = 'free' | 'day' | 'dare';
const NAME: Record<Kind, string> = { free: 'BARRAGE', day: 'TODAY’S BARRAGE', dare: 'BARRAGE' };
const GOALIE = 5;
/** Colour of the water bottles, and of everything else to do with it. */
const COL = '#9be82b';
/** It's played under the sky: the ones with a roof on have nothing to get late. */
const FLOORS = [0, 1, 2, 4].map((i) => ARENAS[i]);
export const floorOf = (seed: number) => at(FLOORS[seed % FLOORS.length], 0);

/** How far into the night, in words. */
const lasted = (n: number): [string, string] => (n <= 1 ? ['GONE BY ', 'SUNDOWN'] : n <= HOURS.length ? ['LASTED TILL ', HOURS[n - 1].at] : ['SAW THE ', 'SUN COME UP']);
const hourCol = (n: number) => HOURS[Math.min(DAWN, Math.max(0, n - 1))].c;

/** What the tile says. */
export function barrageLine(): string {
  const b = save.barrage?.best || 0;
  return b ? `best ${num(b)}` : 'you’re in net';
}

const seedOf = (kind: Kind, dare?: BarrageDare) => (dare ? dare.s : kind === 'day' ? todaysBarrage(today()) : 1 + Math.floor(Math.random() * 4294967290));
const touch = () => matchMedia('(pointer: coarse)').matches;

/** The front page: the medals, how late you've ever lasted, and two ways in. */
export function barrageScreen() {
  const q = save.barrage;
  const best = q?.best || 0;
  const have = q?.med || 0;
  const day = barrageToday();
  const g = save.crew.roster[GOALIE];
  // (there didn't use to be any with them)
  if (wallMasks().length) persist();
  standOn(save.crew, GOALIE, 'home', floorOf(todaysBarrage(today())), -0.2);
  const next = MEDALS[have];
  const lo = have ? MEDALS[have - 1].at : 0;
  const dayMed = day.med ? MEDALS[day.med - 1].name : '';
  mount(
    scr(
      'live rapidx bgx',
      topBar('BARRAGE', outOf, passItBtn('barrage', barrageScreen), boardsBtn('barrageDay'), h('div', { class: 'cash' }, `$${save.cash}`)),
      h(
        'div',
        { class: 'rfl' },
        h('h1', null, 'KEEP IT OUT'),
        h('p', null, 'You’re in net. Three bottles on top of the cage, and every one that gets by you knocks one off.'),
        h(
          'div',
          { class: 'rfmeds' },
          MEDALS.map((m, i) =>
            h(
              'div',
              { class: (i < have ? 'on' : '') + (i === have ? ' next' : '') },
              h('div', { class: 'bgwin' }, medal(i, i < have, '', 'bottle'), h('span', { class: 'bgmk' }, gearPic(gearOf('mask', String(WALL[i]))!))),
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
            h('small', null, 'TODAY’S BARRAGE', day.played ? null : h('em', null, 'NEW')),
            h('b', null, day.played ? num(day.best) : 'SAME SHOTS FOR EVERYBODY'),
            h('span', null, day.played ? (day.med < MEDALS.length ? `${dayMed ? dayMed + ' · ' : ''}${num(MEDALS[day.med].at)} FOR ${MEDALS[day.med].name}` : 'NOTHING LEFT TO WIN TODAY') : 'pays its medals again every day'),
          ),
        ),
      ),
      h(
        'div',
        { class: 'bgside' },
        h('div', { class: 'bgwho' }, h('small', null, `#${g.num} · LV ${g.lv || 1}`), h('b', null, shortName(g.name).toUpperCase()), h('span', null, (g.lv || 1) >= LV_MAX ? 'AS GOOD AS HE GETS' : 'Every shot here makes him better in there')),
        h('div', { class: 'bglate' }, h('small', null, q?.wave ? lasted(q.wave) : 'HOW LATE CAN YOU LAST?'), nightLine(Math.min(DAWN, (q?.wave || 0) - 1), Math.min(DAWN, (q?.wave || 0) - 1))),
        best
          ? h('div', { class: 'rfrec' }, [
              [num(best), 'BEST'],
              [String(q!.row), 'ON THE TROT'],
            ].map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))))
          : null,
      ),
    ),
  );
}

/** The mask that goes with it: on he puts it, if you say so. */
function won1(g: Gear, T: number, m: Match) {
  const on = btn('PUT IT ON', () => {
    wearGear(g);
    m.tryOn('mask', g.id);
    audio.play('confirm');
    on.replaceWith(h('div', { class: 'mkon' }, '✓ HE’S GOT IT ON'));
  }, 'sm pri');
  return h('div', { class: 'bgnew', style: `animation-delay:${T + 0.7}s` }, h('div', { class: 'bgmk' }, gearPic(g)), h('div', null, h('small', null, 'NEW MASK'), h('b', null, g.name), h('span', null, MASKS[+g.id].d), on));
}

/** Somebody's sent you theirs. */
export function barrageDareModal(d: BarrageDare, no?: () => void) {
  const done = (save.chBeat || []).includes(d.id);
  const m = medalsFor(d.p);
  const close = modal(
    `${d.n} KEPT OUT ${num(d.p)}`,
    [
      h('div', { class: 'rfdare' }, m ? medal(m - 1, true, '', 'bottle') : null, h('b', null, num(d.p))),
      h('p', { class: 'chwhere' }, 'Barrage. You’re in net, three bottles on the cage. You get the same shots, in the same order.'),
      h('div', { class: 'chbar' }, h('span', null, 'BEAT'), h('b', null, num(d.p)), h('span', null, done ? 'ALREADY BEATEN' : `+$${DARE_PAY}`)),
    ],
    [
      ['NOT NOW', () => (close(), no?.()), 'ghost'],
      ['BEAT IT', () => (close(), go('dare', d)), 'pri'],
    ],
  );
}

/** Off we go. */
export function go(kind: Kind, dare?: BarrageDare) {
  sting(() => start(kind, dare), COL);
}

function start(kind: Kind, dare?: BarrageDare) {
  const seed = seedOf(kind, dare);
  const foe = TEAMS[(seed >>> 4) % TEAMS.length];
  /** What there is to beat, and whose it is. */
  const mark = () => (dare ? { best: dare.p, who: dare.n } : kind === 'day' ? { best: barrageToday().best, who: 'TODAY' } : { best: save.barrage?.best || 0 });
  const set = (sd: number) => {
    const run = new Barrage(sd, [save.crew, foe], touch(), save.barrage?.known);
    // (never been in there: the first couple wait for him)
    run.learn = !save.barrage?.n;
    return { run, ...mark() };
  };
  const again = (same = false) => {
    mount(null);
    m.r.gl?.later(0, 0.4);
    m.defend(set(same || kind !== 'free' ? m.o.barrage!.run.seed : seedOf('free')));
  };
  const m: Match = barrageStage(set(seed), foe, floorOf(seed), () => pause(m, again), (r) => over(r, m, kind, dare, again));
}

function pause(m: Match, again: (same?: boolean) => void) {
  if (document.querySelector('.over')) return;
  m.setPaused(true);
  audio.play('click');
  const R = m.o.barrage!.run;
  const up = ['no bottles', 'one bottle', 'two bottles', 'all three bottles'][R.bottles];
  modal('PAUSED', [h('p', { class: 'rfp' }, h('b', null, num(R.score)), ` with ${up} up`), h('p', null, `Saves on the trot for ×2, ×3, ×4 and ×5: ${STEPS.slice(1).join(', ')}. Get through a wave with nothing going by you and a bottle goes back up.`)], [
    ['CARRY ON', () => m.setPaused(false), 'pri'],
    ['START AGAIN', () => again(true)],
    ['WALK OFF', () => m.quit(), 'red'],
  ]);
}

function over(r: MatchResult, m: Match, kind: Kind, dare: BarrageDare | undefined, again: () => void) {
  if (r.quit) return barrageScreen();
  const R = m.o.barrage!.run;
  gamePlayed();
  const res = settleBarrage(R, kind, dare);
  const got = res.medal;
  const best = !!res.was && R.score > res.was;
  const later = !!res.waveWas && R.n > res.waveWas;
  const won = dare ? res.beat : got > 0 || best;
  cut(() => m.rest(GOALIE, won ? 'win' : R.saves > 3 ? 'home' : 'loss', -0.2), '#0b0c10', 60);
  const next = MEDALS[got];
  const lo = got ? MEDALS[got - 1].at : 0;
  const xp = res.pass.to - res.pass.from;
  const tier = res.pass.got[res.pass.got.length - 1];
  // the number runs up, the medal lands on the end of it, then everything else
  const DUR = Math.min(1500, 500 + R.score / 20);
  const T = 0.35 + DUR / 1000;
  slapOn(T * 1000 + 900);
  const big = h('b', { class: 'rfnum' + (R.score >= 100000 ? ' six' : '') }, '0');
  roll(big, 0, R.score, 350, DUR, '');
  if (got) {
    setTimeout(() => {
      if (!big.isConnected) return;
      audio.play('bighit', { vol: 0.8 });
      audio.play('cash', { vol: 0.7, rate: 0.9 + got * 0.12 });
      if (got > 2) audio.play('cheer', { vol: 0.8 });
      if (save.settings.vibrate) audio.buzz([30, 30, 70]);
    }, T * 1000 + 130);
  }
  const tail: Kid = dare
    ? res.beat
      ? h('em', { class: 'y' }, `THAT’S ${dare.n} BEATEN`)
      : h('em', null, `${dare.n} STILL HAS IT BY ${num(dare.p - R.score)}`)
    : best
      ? h('em', { class: 'y' }, 'NEW BEST')
      : later
        ? h('em', { class: 'y' }, 'LATEST YET')
        : res.was && res.was - R.score < res.was * 0.25
          ? h('em', null, `${num(res.was - R.score + 1)} OFF YOUR BEST`)
          : null;
  // (somebody who's only ever seen this, off a friend's link)
  const green = !save.seenIntro;
  const on = green || kind === 'day' ? onward('barrage') : null;
  const link = () => barrageLink({ id: newChallengeId(), n: (save.name || save.crew.name).slice(0, 16), s: R.seed, p: R.score });
  const [how, till] = lasted(R.n);
  const send = () => brag(`${num(R.score)} in Barrage, ${(how + till).toLowerCase().replace(/ (am|pm)$/, (q) => q.toUpperCase())}. Same shots, your turn in net:`, link());
  const cash = h('b', { class: 'cvcash' }, '$0');
  roll(cash, 0, res.total, T * 1000 + 350, 500, '+$');
  const g = save.crew.roster[GOALIE];
  const bar = h('i', { style: `width:${res.up ? 0 : Math.max(0, progress(g) - res.xp / needFor(g.lv || 1)) * 100}%` });
  setTimeout(() => (bar.style.width = `${(g.up ? 1 : progress(g)) * 100}%`), T * 1000 + 500);
  const el = scr(
    'live rfres bgres' + (won ? ' won' : ''),
    h(
      'div',
      { class: 'rfl', style: `--t:${T}s` },
      h('small', { class: 'cvname' }, NAME[kind], tail),
      h('div', { class: 'rfsc' }, big, got ? medal(got - 1, true, 'slam', 'bottle') : null),
      next
        ? h(
            'div',
            { class: 'rfnext' },
            h('span', null, h('s', { style: `width:${Math.max(2, Math.min(100, ((R.score - lo) / (next.at - lo)) * 100))}%;--c:${next.c}` })),
            h('small', null, h('b', null, num(next.at - R.score)), ` MORE FOR ${next.name}`),
          )
        : h('div', { class: 'rfnext' }, h('small', null, 'THERE’S NOTHING ABOVE CONCRETE. ', h('b', null, 'EXCEPT YOU'))),
      h('div', { class: 'bgtill', style: `--lc:${hourCol(R.n)}` }, h('h2', null, how, h('b', null, till)), nightLine(Math.min(DAWN, R.n - 1), Math.min(DAWN, Math.max(R.n, res.waveWas) - 1), undefined, 'fill')),
      h(
        'div',
        { class: 'rfstats' },
        [
          [String(R.saves), 'STOPPED'],
          [String(R.best), 'ON THE TROT'],
          R.robbed ? [String(R.robbed), 'ROBBED'] : [`+${num(R.top)}`, 'BEST ONE'],
        ].map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))),
        h('div', { class: 'bglv' + (g.up ? ' up' : '') }, h('b', null, `${shortName(g.name).toUpperCase()} · LV ${g.lv || 1}`), h('span', { class: 'bar' }, bar), h('small', null, res.up ? '▲ LEVEL UP' : (g.lv || 1) >= LV_MAX ? 'MAX' : res.xp ? `+${res.xp} XP` : 'IN THE BANK')),
      ),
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
    res.masks.length ? won1(res.masks[res.masks.length - 1], T, m) : null,
    h(
      'div',
      { class: 'cvfoot' },
      green ? null : btn('DONE', () => between('barrage', on ? outOf : barrageScreen), 'ghost'),
      R.score ? btn(dare ? 'SEND IT BACK' : 'SEND IT', send, 'ghost', dare ? '' : 'same shots, their turn') : null,
      h('div', { class: 'grow' }),
      g.up ? btn('LEVEL UP ▲', () => levelScreen(barrageScreen), 'bgup', shortName(g.name)) : null,
      R.more || kind !== 'free' ? null : adOffer('barrage', 'ONE MORE BOTTLE', 'carry on from here', () => (mount(null), m.defend()), 'GO!'),
      btn('AGAIN ↻', () => between('barrage', again), on ? '' : 'pri big', kind === 'free' ? '' : 'the same shots'),
      on,
    ),
  );
  mount(el);
  audio.play(won ? 'win' : 'lose', { vol: 0.8 });
  postBoards();
  rateMoment({ won, streak: 0, big: res.first > 0 || (best && got > 1) });
}
