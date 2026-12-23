// The Street Pass screens: the month's track, the locker for trails and stick heads, the results panel
// and the strip on the home screen.
import { cellyById } from '../data/cellys';
import { gearOf, headById, trailById } from '../data/gear';
import { audio } from '../game/audio';
import { PASS_TIERS, REWARDS, Reward, TIER_XP, bonusOf, daysLeft, seasonName, tierOf, tierProgress } from '../pass';
import { PassGain, boostReady, kit, passState, persist, save, takeBoost, wear } from '../store';
import { adOffer } from './adoffer';
import { btn, h, mount, scr, topBar } from './dom';
import { soloStage } from './game';
import { gearPic } from './gearpic';
import { lockerBtn } from './locker';

/** A little picture of a reward: cash, a comet streak, a stick head, a celly tag. */
export function rewardPic(r: Reward, big = false): HTMLElement {
  if (r.k === 'cash') return h('div', { class: 'rw cash' + (big ? ' big' : '') }, `$${r.v}`);
  if (r.k === 'trail' || r.k === 'head') return h('div', { class: 'rw pic' + (big ? ' big' : '') }, gearPic(gearOf(r.k, r.id)!));
  return h('div', { class: 'rw celly' + (big ? ' big' : '') }, h('span', null, '★'), h('small', null, cellyById(r.id).name));
}

export function rewardName(r: Reward) {
  if (r.k === 'cash') return `$${r.v} CASH`;
  if (r.k === 'trail') return `${trailById(r.id).name} SHOT TRAIL`;
  if (r.k === 'head') return `${headById(r.id).name} STICK HEADS`;
  return `${cellyById(r.id).name} CELLY`;
}

const owned = (r: Reward) => (r.k === 'trail' ? save.trails : r.k === 'head' ? save.heads : r.k === 'celly' ? save.cellys : null)?.includes((r as any).id);

/** Home screen: where you are on this month's track. */
export function passStrip(onOpen: () => void) {
  const P = passState();
  const t = tierOf(P.xp);
  const done = t >= PASS_TIERS;
  return h(
    'button',
    { class: 'passstrip', onclick: () => { audio.play('click'); onOpen(); } },
    h(
      'div',
      { class: 'psm' },
      h('div', null, h('span', { class: 'psl' }, 'STREET PASS'), h('b', null, done ? 'MAXED' : `TIER ${t}`), (P.boost || 0) > 0 ? h('em', null, '2X') : boostReady() ? h('em', { class: 'can' }, '2X ›') : null),
      h('span', { class: 'bar' }, h('i', { style: `width:${Math.max(0.03, tierProgress(P.xp)) * 100}%` })),
    ),
    done ? h('span', { class: 'arr' }, '›') : rewardPic(REWARDS[t]),
  );
}

/** Results: what the game was worth on the pass, and anything it unlocked. */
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
    h('h3', null, 'STREET PASS', h('em', null, `+${add} XP`)),
    h('div', { class: 'ptier' }, h('b', null, t1 >= PASS_TIERS ? 'MAXED' : `TIER ${t1}`), h('span', { class: 'bar' }, bar), h('small', null, t1 >= PASS_TIERS ? 'bonus cash' : `→ ${t1 + 1}`)),
    h('p', { class: 'pxl' }, g.lines.map(([l, v]) => `${l} +${v}`).join('  ·  ')),
    g.got.map((x, i) =>
      h(
        'div',
        { class: 'pgot', style: `animation-delay:${1 + i * 0.35}s` },
        rewardPic(x.r),
        h('div', { class: 'grow' }, h('small', null, `TIER ${x.tier} UNLOCKED`), h('b', null, rewardName(x.r)), x.cash && x.r.k !== 'cash' ? h('span', null, `already yours: +$${x.cash}`) : null),
        (x.r.k === 'trail' || x.r.k === 'head') && !x.cash
          ? btn('WEAR IT', () => {
              wear(x.r.k as 'trail' | 'head', (x.r as any).id);
              audio.play('confirm');
            }, 'sm')
          : x.r.k === 'celly' && !x.cash
            ? btn('USE IT', () => {
                save.celly = (x.r as any).id;
                persist();
              }, 'sm')
            : null,
      ),
    ),
  );
}

const isOn = (r: Reward) => (r.k === 'trail' ? save.trail === r.id : r.k === 'head' ? save.head === r.id : r.k === 'celly' ? cellyById(save.celly).id === r.id : false);

/** The month's track along the bottom, and whichever tier you've tapped tried on out on the floor. */
export function passScreen(back: () => void) {
  const P = passState();
  const m = soloStage({ left: -0.1, far: 6 });
  let at = Math.min(PASS_TIERS - 1, tierOf(P.xp));
  const left = h('div', { class: 'pxl2' });
  const card = h('div', { class: 'pxcard' });
  const track = h('div', { class: 'pxtrack' });

  const tryIt = (r: Reward, quiet = false) => {
    m.wears(kit());
    if (r.k === 'trail' || r.k === 'head') {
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
        boost,
      ].filter(Boolean as unknown as (x: HTMLElement | null) => x is HTMLElement),
    );
  };

  const drawCard = () => {
    const t = tierOf(P.xp);
    const r = REWARDS[at];
    const got = at < t;
    const more = (at + 1) * TIER_XP - P.xp;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    card.replaceChildren(
      ...[
        h('small', null, `TIER ${at + 1}`),
        h('h2', null, r.k === 'cash' ? `$${r.v}` : r.k === 'trail' ? trailById(r.id).name : r.k === 'head' ? headById(r.id).name : cellyById(r.id).name),
        h('p', null, r.k === 'cash' ? 'Straight in your pocket.' : r.k === 'trail' ? 'What your shots leave behind them.' : r.k === 'head' ? 'Stick heads for the whole crew.' : cellyById(r.id).d),
        got
          ? r.k === 'cash'
            ? h('div', { class: 'pxgot' }, '✔ PAID')
            : isOn(r)
              ? h('div', { class: 'pxgot' }, '✔ IT’S ON')
              : btn('WEAR IT', () => {
                  if (r.k === 'celly') {
                    save.celly = r.id;
                    persist();
                  } else wear(r.k, r.id);
                  audio.play('confirm');
                  tryIt(r);
                  drawCard();
                }, 'pri')
          : h('div', { class: 'pxmore' }, owned(r) ? 'Already yours: pays cash' : `${more} XP to go`),
      ],
    );
  };

  const tiles: HTMLElement[] = [];
  const mark = () => tiles.forEach((el, i) => el.classList.toggle('at', i === at));
  const drawTrack = () => {
    const t = tierOf(P.xp);
    tiles.length = 0;
    REWARDS.forEach((r, i) => {
      const got = i < t;
      const next = i === t;
      tiles.push(
        h(
          'button',
          {
            class: 'pxt' + (got ? ' got' : '') + (next ? ' next' : '') + ((i + 1) % 5 === 0 ? ' five' : ''),
            style: next ? `--k:${tierProgress(P.xp) * 100}%` : '',
            onclick: () => {
              audio.play('click');
              at = i;
              mark();
              drawCard();
              tryIt(r);
            },
          },
          rewardPic(r),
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
      topBar('STREET PASS', back, h('div', { class: 'grow' }), h('div', { class: 'season' }, `${seasonName(P.m)} · ${daysLeft()} DAY${daysLeft() > 1 ? 'S' : ''} LEFT`)),
      h('button', { class: 'cwtap', 'aria-label': 'Show off', onclick: () => tryIt(REWARDS[at]) }),
      left,
      card,
      h('div', { class: 'pxbar' }, track, lockerBtn(() => passScreen(back), 'pxlock')),
    ),
  );
  tryIt(REWARDS[at], true);
  const c = tiles[at];
  track.scrollLeft = c.offsetLeft - 70;
}
