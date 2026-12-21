// The Street Pass screens: the month's track, the locker for trails and stick heads, the results panel
// and the strip on the home screen.
import { CELLYS, cellyById } from '../data/cellys';
import { HEADS, TRAILS, headById, trailById } from '../data/gear';
import { audio } from '../game/audio';
import { PASS_TIERS, REWARDS, Reward, TIER_XP, bonusOf, daysLeft, seasonName, tierOf, tierProgress } from '../pass';
import { PassGain, boostReady, passState, persist, save, takeBoost, wear } from '../store';
import { adOffer } from './adoffer';
import { btn, h, mount, scr, topBar } from './dom';

/** A little picture of a reward: cash, a comet streak, a stick head, a celly tag. */
export function rewardPic(r: Reward, big = false): HTMLElement {
  if (r.k === 'cash') return h('div', { class: 'rw cash' + (big ? ' big' : '') }, `$${r.v}`);
  if (r.k === 'trail') {
    const t = trailById(r.id);
    const bg = t.spin ? 'linear-gradient(90deg,transparent,#ff3a3a,#ffd23a,#3aff6a,#3ac8ff,#b03aff,#fff)' : `linear-gradient(90deg,transparent,rgba(${t.glow},0.9) 60%,rgb(${t.core}))`;
    return h('div', { class: 'rw trail' + (big ? ' big' : '') }, h('i', { style: `background:${bg}` }), h('b', { style: `background:rgb(${t.core});box-shadow:0 0 10px rgb(${t.glow})` }));
  }
  if (r.k === 'head') {
    const d = headById(r.id);
    const hc = d.hc || '#e9e9e9';
    const mesh = d.mesh || '#d6d6cf';
    return h('div', { class: 'rw head' + (big ? ' big' : '') }, h('i', { style: `border-color:${hc};background:repeating-linear-gradient(45deg,${mesh} 0 2px,transparent 2px 5px),repeating-linear-gradient(-45deg,${mesh} 0 2px,transparent 2px 5px)` }), h('b', { style: `background:${hc}` }));
  }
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
    h('span', { class: 'pl' }, 'STREET PASS'),
    h('b', null, done ? 'MAXED' : `TIER ${t}`),
    h('span', { class: 'bar' }, h('i', { style: `width:${tierProgress(P.xp) * 100}%` })),
    (P.boost || 0) > 0 ? h('em', null, '2X') : boostReady() ? h('em', { class: 'dot' }, '●') : h('span', { class: 'arr' }, '›'),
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
    const locker = (k: 'trail' | 'head') => {
      const list = k === 'trail' ? TRAILS : HEADS;
      const own = k === 'trail' ? save.trails || [] : save.heads || [];
      const cur = (k === 'trail' ? save.trail : save.head) || 'std';
      return h(
        'div',
        { class: 'lock' },
        list.map((d) => {
          const have = d.id === 'std' || own.includes(d.id);
          const at = REWARDS.findIndex((r) => r.k === k && r.id === d.id);
          return h(
            'button',
            {
              class: 'lk' + (cur === d.id ? ' on' : '') + (have ? '' : ' no'),
              onclick: () => {
                if (!have) return audio.play('back');
                wear(k, d.id);
                audio.play('confirm');
                draw();
              },
            },
            rewardPic({ k, id: d.id }),
            h('span', null, d.name),
            h('small', null, cur === d.id ? 'ON' : have ? 'WEAR' : `TIER ${at + 1}`),
          );
        }),
      );
    };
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
        h('div', { class: 'row', style: 'gap:10px;align-items:stretch' }, h('div', { class: 'panel grow' }, h('h3', null, 'SHOT TRAIL'), locker('trail')), h('div', { class: 'panel grow' }, h('h3', null, 'STICK HEADS'), locker('head'))),
        h('p', { class: 'note' }, 'A new pass every month. Cosmetics only show on your side; ones you already own pay cash instead. ', `${CELLYS.length - 1} cellys, ${TRAILS.length - 1} trails and ${HEADS.length - 1} stick heads to collect.`),
      ),
    );
    mount(el);
  };
  draw();
}
