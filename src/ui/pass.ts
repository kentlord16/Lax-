// The Street Pass screens: the month's track, the locker for trails and stick heads, the results panel
// and the strip on the home screen.
import { cellyById } from '../data/cellys';
import { gearOf, headById, trailById } from '../data/gear';
import { audio } from '../game/audio';
import { PASS_TIERS, REWARDS, Reward, TIER_XP, bonusOf, daysLeft, seasonName, tierOf, tierProgress } from '../pass';
import { PassGain, boostReady, passState, persist, save, takeBoost, wear } from '../store';
import { adOffer } from './adoffer';
import { btn, h, mount, scr, topBar } from './dom';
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

/** The track and the locker. */
export function passScreen(back: () => void) {
  const P = passState();
  const draw = () => {
    const t = tierOf(P.xp);
    const cards = REWARDS.map((r, i) => {
      const n = i + 1;
      const got = n <= t;
      const next = n === t + 1;
      return h(
        'div',
        { class: 'tcard' + (got ? ' got' : '') + (next ? ' next' : '') },
        h('small', null, `TIER ${n}`),
        rewardPic(r),
        h('span', null, r.k === 'cash' ? 'CASH' : r.k === 'trail' ? trailById(r.id).name : r.k === 'head' ? headById(r.id).name : cellyById(r.id).name),
        got ? h('i', null, '✔') : next ? h('i', { class: 'nx' }, `${TIER_XP - (P.xp % TIER_XP)} XP`) : null,
      );
    });
    const track = h('div', { class: 'track' }, cards, h('div', { class: 'tcard bonus' + (t >= PASS_TIERS ? ' next' : '') }, h('small', null, 'AFTER 30'), h('div', { class: 'rw cash' }, '$100'), h('span', null, 'EVERY 150 XP')));
    requestAnimationFrame(() => {
      const c = track.children[Math.max(0, t - 1)] as HTMLElement | undefined;
      if (c) track.scrollLeft = c.offsetLeft - 12;
    });
    const boost =
      (P.boost || 0) > 0
        ? h('div', { class: 'adok' }, `2X XP ON · ${P.boost} GAME${P.boost! > 1 ? 'S' : ''} LEFT`)
        : boostReady()
          ? adOffer('xpboost', '2X XP · NEXT 3 GAMES', 'watch a short ad · once a day', () => {
              takeBoost();
              setTimeout(draw, 900);
            }, '2X XP FOR YOUR NEXT 3 GAMES', 'mid')
          : h('div', { class: 'note' }, 'XP boost used today · back tomorrow');
    const el = scr(
      'solid pass',
      topBar('STREET PASS', back, h('div', { class: 'season' }, `${seasonName(P.m)} · ${daysLeft()} DAY${daysLeft() > 1 ? 'S' : ''} LEFT`)),
      h(
        'div',
        { class: 'body' },
        h(
          'div',
          { class: 'row phead' },
          h('div', { class: 'pbig' }, h('b', null, t >= PASS_TIERS ? 'MAXED' : `TIER ${t}`), h('span', null, `/ ${PASS_TIERS}`)),
          h('div', { class: 'grow' }, h('div', { class: 'bar big' }, h('i', { style: `width:${tierProgress(P.xp) * 100}%` })), h('div', { class: 'note' }, t >= PASS_TIERS ? `${P.xp} XP · every 150 more pays $100` : `${P.xp % TIER_XP} / ${TIER_XP} XP to tier ${t + 1} · every game pays XP, wins and goals pay more`)),
          h('div', { class: 'pboost' }, boost),
        ),
        track,
        h('div', { class: 'row', style: 'align-items:center;gap:14px' }, lockerBtn(() => passScreen(back)), h('p', { class: 'note grow' }, 'A new pass every month. Whatever you unlock goes in your locker to keep; if you already have it, it pays cash instead.')),
      ),
    );
    mount(el);
  };
  draw();
}
