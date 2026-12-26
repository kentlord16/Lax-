// The Street Pass screens: the month's track, the results panel and the strip on the home screen.
import { kindName, kindTier } from '../bag';
import { cellyById } from '../data/cellys';
import { type Gear, gearOf } from '../data/gear';
import { signCol, signSvg } from '../data/seasonart';
import { audio } from '../game/audio';
import { PASS_TIERS, Reward, TIER_XP, bagFor, bonusOf, daysLeft, rewardsFor, tierOf, tierProgress } from '../pass';
import { AT, LOOT_XP, type Month, monthOf } from '../season';
import { PassGain, boostReady, kit, owns, passState, persist, save, takeBoost, wearGear, wearing } from '../store';
import { adOffer } from './adoffer';
import { btn, h, mount, scr, topBar } from './dom';
import { soloStage } from './game';
import { bagIcon, gearPic } from './gearpic';
import { lockerBtn } from './locker';
import { monthCard } from './month';

/** The thing itself, if it's something to wear. */
const gear = (r: Reward): Gear | undefined => (r.k === 'cash' || r.k === 'celly' ? undefined : gearOf(r.k, r.id));

/** A little picture of a reward: cash, a celly tag, or whatever it is. */
export function rewardPic(r: Reward, big = false): HTMLElement {
  if (r.k === 'cash') return h('div', { class: 'rw cash' + (big ? ' big' : '') }, `$${r.v}`);
  if (r.k === 'celly') return h('div', { class: 'rw celly' + (big ? ' big' : '') }, h('span', null, '★'), h('small', null, cellyById(r.id).name));
  return h('div', { class: 'rw pic ' + r.k + (big ? ' big' : '') }, gearPic(gear(r)!));
}

export function rewardName(r: Reward) {
  if (r.k === 'cash') return `$${r.v} CASH`;
  if (r.k === 'celly') return `${cellyById(r.id).name} CELLY`;
  const n = gear(r)?.name ?? '';
  return r.k === 'trail' ? `${n} SHOT TRAIL` : r.k === 'head' ? `${n} STICK HEADS` : r.k === 'ball' && !/BALL$/.test(n) ? `${n} BALL` : n;
}

const owned = (r: Reward) => (r.k === 'cash' ? false : r.k === 'celly' ? !!save.cellys?.includes(r.id) : owns(gear(r)!));
/** 'a GEAR BAG', 'an ELITE BAG'. */
const aBag = (k: number) => `${kindName(k)[0] === 'E' ? 'an' : 'a'} ${kindName(k)}`;
/** One of the month's own three. */
const ownThing = (tier: number) => tier === AT.ball || tier === AT.trail || tier === AT.hat;

/** The month's sign, in its colours. */
export function monthSign(m: Month, cls = ''): HTMLElement {
  const el = h('i', { class: 'msig ' + cls, style: `--m1:${signCol(m)};--m2:${m.c2}` });
  el.innerHTML = signSvg(m.id);
  return el;
}

/** Home screen: where you are on this month's track. */
export function passStrip(onOpen: () => void) {
  const P = passState();
  const t = tierOf(P.xp);
  const done = t >= PASS_TIERS;
  const M = monthOf(P.m);
  return h(
    'button',
    { class: 'passstrip', style: `--m1:${M.c1}`, onclick: () => { audio.play('click'); onOpen(); } },
    monthSign(M),
    h(
      'div',
      { class: 'psm' },
      h('span', { class: 'psl' }, M.name),
      h('div', null, h('b', null, done ? 'MAXED' : `TIER ${t}`), (P.boost || 0) > 0 ? h('em', null, '2X') : boostReady() ? h('em', { class: 'can' }, '2X ›') : null),
      h('span', { class: 'bar' }, h('i', { style: `width:${Math.max(0.03, tierProgress(P.xp)) * 100}%` })),
    ),
    done ? h('span', { class: 'arr' }, '›') : rewardPic(rewardsFor(P.m)[t]),
  );
}

/** Results: what the game was worth on the pass, and anything it unlocked. */
/** Put it on, and say so. */
function useBtn(label: string, fn: () => void) {
  const b: HTMLElement = btn(label, () => {
    fn();
    audio.play('confirm');
    b.classList.add('done');
    b.firstElementChild!.textContent = 'IT’S ON';
  }, 'pri sm');
  return b;
}

export function passPanel(g: PassGain) {
  const add = g.to - g.from;
  const t0 = tierOf(g.from);
  const t1 = tierOf(g.to);
  const up = t1 > t0 || bonusOf(g.to) > bonusOf(g.from);
  const k0 = up ? 0 : tierProgress(g.from);
  const k1 = tierProgress(g.to);
  const bar = h('i', { style: `width:${k0 * 100}%` });
  requestAnimationFrame(() => setTimeout(() => (bar.style.width = `${Math.max(k1, 0.02) * 100}%`), 600));
  return h(
    'div',
    { class: 'panel passres' + (up ? ' up' : '') },
    h('h3', null, monthSign(monthOf(g.m), 'mini'), 'STREET PASS', h('em', null, `+${add} XP`)),
    h('div', { class: 'ptier' }, h('b', null, t1 >= PASS_TIERS ? 'MAXED' : `TIER ${t1}`), h('span', { class: 'bar' }, bar), h('small', null, t1 >= PASS_TIERS ? 'bonus cash' : `→ ${t1 + 1}`)),
    g.got.map((x, i) =>
      h(
        'div',
        { class: 'pgot', style: `animation-delay:${1 + i * 0.35}s` },
        rewardPic(x.r),
        h('div', { class: 'grow' }, h('small', null, `TIER ${x.tier}`), h('b', null, gear(x.r)?.name ?? rewardName(x.r)), x.cash && x.r.k !== 'cash' ? h('span', null, `already yours: +$${x.cash}`) : x.bag !== undefined ? h('span', null, `already yours, so: ${aBag(x.bag)}`) : null),
        x.bag !== undefined ? bagIcon(kindTier(x.bag), 'mini') : null,
        gear(x.r) && x.bag === undefined
          ? useBtn(x.r.k === 'ball' ? 'USE IT' : 'WEAR IT', () => wearGear(gear(x.r)!))
          : x.r.k === 'celly' && !x.cash
            ? useBtn('USE IT', () => {
                save.celly = (x.r as any).id;
                persist();
              })
            : null,
      ),
    ),
    h('p', { class: 'pxl' }, g.lines.map(([l, v]) => `${l} +${v}`).join('  ·  ')),
  );
}

const isOn = (r: Reward) => (r.k === 'cash' ? false : r.k === 'celly' ? cellyById(save.celly).id === r.id : wearing(r.k) === r.id);
/** What it does for you, for the card. */
const SAYS = { trail: 'What your shots leave behind them.', head: 'Stick heads for the whole crew.', ball: 'What everybody plays with when you’re playing.', top: 'It goes on your own man.' };

/** The month's track along the bottom, and whichever tier you've tapped tried on out on the floor. */
export function passScreen(back: () => void) {
  const P = passState();
  const M = monthOf(P.m);
  const all = rewardsFor(P.m);
  const m = soloStage({ left: -0.1, far: 6 });
  let at = Math.min(PASS_TIERS - 1, tierOf(P.xp));
  const left = h('div', { class: 'pxl2' });
  const card = h('div', { class: 'pxcard' });
  const track = h('div', { class: 'pxtrack' });

  const tryIt = (r: Reward, quiet = false) => {
    m.wears(kit());
    m.mirror(r.k === 'top');
    if (r.k !== 'cash' && r.k !== 'celly') {
      m.tryOn(r.k, r.id);
      if (r.k === 'head') m.show();
    } else if (r.k === 'celly') m.celly(r.id);
    else {
      m.show();
      if (!quiet) m.fx.confetti(0, 0, ['#2bd65b', '#1f8a45', '#c9f7d6'], 50);
    }
  };

  const drawLeft = () => {
    const t = tierOf(P.xp);
    const boost =
      (P.boost || 0) > 0
        ? h('div', { class: 'adok' }, `2X XP ON · ${P.boost} GAME${P.boost! > 1 ? 'S' : ''} LEFT`)
        : boostReady()
          ? adOffer('xpboost', '2X XP · NEXT 3 GAMES', 'watch a short ad · once a day', () => {
              takeBoost();
              setTimeout(drawLeft, 900);
            }, '2X XP FOR YOUR NEXT 3 GAMES', 'mid')
          : h('div', { class: 'note' }, 'XP boost used today · back tomorrow');
    left.replaceChildren(
      ...[
        h('div', { class: 'pbig' }, h('b', null, t >= PASS_TIERS ? 'MAXED' : `TIER ${t}`), h('span', null, `/ ${PASS_TIERS}`)),
        h('div', { class: 'bar big' }, h('i', { style: `width:${Math.max(0.02, tierProgress(P.xp)) * 100}%` })),
        h('p', null, t >= PASS_TIERS ? `${P.xp} XP. Every 150 more pays $100.` : [h('b', null, `${TIER_XP - (P.xp % TIER_XP)} XP`), ` to tier ${t + 1}. Every game pays; wins and goals pay more.`]),
        // (what gets knocked out of people, and what it's worth)
        h('p', { class: 'pxloot', style: `--m1:${M.c1}` }, monthSign(M, 'mini'), h('span', null, h('b', null, M.loot[1]), P.n ? `: ${P.n} so far, +${LOOT_XP} XP each` : ` knocked loose: +${LOOT_XP} XP`)),
        boost,
      ].filter(Boolean as unknown as (x: HTMLElement | null) => x is HTMLElement),
    );
  };

  const drawCard = () => {
    const t = tierOf(P.xp);
    const r = all[at];
    const got = at < t;
    const own = ownThing(at + 1);
    const more = (at + 1) * TIER_XP - P.xp;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    card.replaceChildren(
      ...[
        h('small', null, `TIER ${at + 1}`),
        h('h2', null, r.k === 'cash' ? `$${r.v}` : r.k === 'celly' ? cellyById(r.id).name : gear(r)!.name),
        own ? h('em', { class: 'pxonly', style: `--m1:${M.c1}` }, monthSign(M, 'mini'), `ONLY IN ${M.cal}`) : null,
        h('p', null, r.k === 'cash' ? 'Straight in your pocket.' : r.k === 'celly' ? cellyById(r.id).d : SAYS[r.k as keyof typeof SAYS]),
        got
          ? r.k === 'cash'
            ? h('div', { class: 'pxgot' }, '✔ PAID')
            : isOn(r)
              ? h('div', { class: 'pxgot' }, '✔ IT’S ON')
              : btn(r.k === 'ball' ? 'USE IT' : 'WEAR IT', () => {
                  if (r.k === 'celly') {
                    save.celly = r.id;
                    persist();
                  } else wearGear(gear(r)!);
                  audio.play('confirm');
                  tryIt(r);
                  drawCard();
                }, 'pri')
          : h('div', { class: 'pxmore' }, !owned(r) ? `${more} XP to go` : r.k === 'celly' ? `Already yours: pays $${cellyById(r.id).cost}` : `Already yours: ${aBag(bagFor(gear(r)!.r))} instead`),
      ].filter(Boolean as unknown as (x: HTMLElement | null) => x is HTMLElement),
    );
  };

  const tiles: HTMLElement[] = [];
  const mark = () => tiles.forEach((el, i) => el.classList.toggle('at', i === at));
  const drawTrack = () => {
    const t = tierOf(P.xp);
    tiles.length = 0;
    all.forEach((r, i) => {
      const got = i < t;
      const next = i === t;
      tiles.push(
        h(
          'button',
          {
            class: 'pxt' + (got ? ' got' : '') + (next ? ' next' : '') + (ownThing(i + 1) ? ' own' : (i + 1) % 5 === 0 ? ' five' : ''),
            style: `--m1:${M.c1};--m2:${M.c2};--k:${next ? tierProgress(P.xp) * 100 : 0}%`,
            onclick: () => {
              audio.play('click');
              at = i;
              mark();
              drawCard();
              tryIt(r);
            },
          },
          rewardPic(r),
          ownThing(i + 1) ? monthSign(M, 'pin') : null,
          h('i', null, got ? '✔' : i + 1),
        ),
      );
    });
    track.replaceChildren(...tiles, h('div', { class: 'pxt bonus' + (t >= PASS_TIERS ? ' next' : '') }, h('div', { class: 'rw cash' }, '$100'), h('small', null, 'EVERY 150 XP'), h('i', null, '30+')));
    mark();
  };

  drawLeft();
  drawTrack();
  drawCard();
  mount(
    scr(
      'live passx',
      topBar('STREET PASS', back, h('div', { class: 'grow' }), h('button', { class: 'season', style: `--m1:${M.c1}`, 'aria-label': `About ${M.name}`, onclick: () => (audio.play('click'), monthCard(() => passScreen(back), true)) }, monthSign(M), h('b', null, M.name), h('small', null, `${M.cal} · ${daysLeft()} DAY${daysLeft() > 1 ? 'S' : ''} LEFT`), h('u', null, '▸'))),
      h('button', { class: 'cwtap', 'aria-label': 'Show off', onclick: () => tryIt(all[at]) }),
      left,
      card,
      h('div', { class: 'pxbar' }, track, lockerBtn(() => passScreen(back), 'pxlock')),
    ),
  );
  tryIt(all[at], true);
  const c = tiles[at];
  track.scrollLeft = c.offsetLeft - 70;
}
