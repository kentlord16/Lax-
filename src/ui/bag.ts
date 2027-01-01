// Opening a gear bag: it drops in out of the dark, you give it three taps, and what's inside goes straight on your best
// man. Also the chips that say how far off the next one is.
import { BAG_NAMES, BAG_WINS, Bag, TAPS, kindName, kindTier } from '../bag';
import { KIND_NAME, blastById } from '../data/gear';
import { MASKS } from '../data/masks';
import { shortName } from '../data/teams';
import { audio } from '../game/audio';
import { bagModel } from '../game/bagshow';
import { portrait } from '../game/render';
import { LV_MAX, needFor, progress } from '../level';
import { Payout, bagAdReady, bagFromAd, bagsWaiting, kit, levelUps, myMan, openBag, save, wearGear, winsToBag } from '../store';
import { adOffer } from './adoffer';
import { btn, h, modal, mount, scr, TAP } from './dom';
import { soloStage } from './game';
import { RARITY, RAR_CSS, bagIcon, gearPic } from './gearpic';
import { levelScreen } from './levels';

const s = (n: number) => (n === 1 ? '' : 'S');

/** Open what's waiting, one after another; `back` is where to go when it's done. */
export function bagScreen(back: () => void) {
  const first = openBag();
  if (!first) return back();
  const m = soloStage({ bag: first.from, left: 0.21 });
  const live = !!m.bag;
  let gone = false;
  const leave = (to: () => void) => {
    gone = true;
    to();
  };

  const run = (b: Bag) => {
    let tier = b.from;
    let n = 0;
    let state: 'in' | 'tap' | 'busy' | 'out' = 'in';
    const name = h('h1', null, BAG_NAMES[tier]);
    const pips = Array.from({ length: TAPS }, () => h('i'));
    const hint = h('div', { class: 'bhint' }, TAP() + ' THE BAG');
    const still = live ? null : h('div', { class: 'bstill' }, bagIcon(tier));
    const card = h('div', { class: 'bcard' });
    const skip = btn('SKIP', () => state !== 'out' && show(true), 'ghost sm bskip');
    const el = scr(
      'bagscr',
      h('div', { class: 'bhead' }, h('small', null, bagsWaiting() ? `GEAR BAG · ${bagsWaiting()} MORE AFTER THIS` : 'GEAR BAG'), name),
      still,
      h('div', { class: 'bfoot' }, hint, h('div', { class: 'btaps' }, pips)),
      card,
      skip,
    );
    const paint = () => {
      el.style.setProperty('--rc', RAR_CSS[tier]);
      el.dataset.t = String(tier);
    };
    paint();
    mount(el);

    const ready = () => {
      if (gone || !el.isConnected || state !== 'in') return;
      if (live && !m.bag!.landed) return void setTimeout(ready, 60);
      state = 'tap';
      el.classList.add('go');
    };
    setTimeout(ready, live ? 350 : 500);

    const tap = () => {
      if (state !== 'tap') return;
      const up = b.ups[n];
      state = 'busy';
      pips[n].className = up ? 'on up' : 'on';
      n++;
      if (up) {
        tier = (tier + 1) as Bag['tier'];
        paint();
        name.textContent = BAG_NAMES[tier];
        name.classList.remove('slam');
        void name.offsetWidth;
        name.classList.add('slam');
        if (still) still.replaceChildren(bagIcon(tier));
        audio.play('bighit', { vol: 0.8, rate: 1 + tier * 0.12 });
        audio.play('grit', { vol: 0.7, rate: 0.9 + tier * 0.15 });
        if (tier === 3) audio.play('cheer');
        audio.buzz([25, 25, 40 + tier * 30]);
      } else {
        audio.play('hit', { vol: 0.8, rate: 0.85 + n * 0.12 });
        audio.buzz(18);
      }
      m.bag?.tap(up ? tier : null);
      still?.classList.remove('thump');
      void el.offsetWidth;
      still?.classList.add('thump');
      if (n < TAPS) return void setTimeout(() => state === 'busy' && (state = 'tap'), up ? 420 : 170);
      el.classList.remove('go');
      setTimeout(() => show(false), up ? 950 : 520);
    };
    // the whole screen's the bag, bar the buttons
    el.addEventListener('pointerdown', (e) => {
      if (!(e.target as HTMLElement).closest('button')) {
        audio.unlock();
        tap();
      }
    });
    if (import.meta.env.DEV) (window as any).__bag = { tap, b, show: () => show(true) };

    const show = (fast: boolean) => {
      if (gone || state === 'out' || !el.isConnected) return;
      state = 'out';
      el.classList.remove('go');
      if (tier !== b.tier) {
        tier = b.tier;
        paint();
        name.textContent = BAG_NAMES[tier];
        m.bag?.tap(tier);
      }
      for (const [i, p] of pips.entries()) p.className = b.ups[i] ? 'on up' : 'on';
      skip.remove();
      m.bag?.burst(b.item.k === 'cash');
      still?.classList.add('gone');
      audio.play('rip', { vol: 0.9 });
      audio.play(tier >= 2 ? 'win' : 'ready', { vol: 0.8 });
      if (tier >= 2) audio.buzz([30, 40, 30, 40, 90]);
      setTimeout(() => reveal(b), fast ? 380 : 780);
    };

    const reveal = (b: Bag) => {
      if (gone || !el.isConnected) return;
      const it = b.item;
      m.bag?.leave();
      // (whoever it's for)
      const who = it.k === 'xp' ? it.slot : it.k === 'gear' && it.g.k === 'mask' ? 5 : myMan();
      if (m.o.hero!.id !== who) m.swapHero(who);
      // (anything that goes on a head is worth a look close up)
      const near = it.k === 'gear' && ['top', 'face', 'lid', 'mask'].includes(it.g.k);
      m.mirror(near, true);
      m.lookAt(true);
      if (it.k === 'gear') {
        m.tryOn(it.g.k, it.g.id);
        if (it.g.k !== 'trail' && !near) m.show();
      } else if (it.k === 'cash') m.tryOn('blast', 'cash');
      else m.show();
      el.classList.add('done');
      const more = bagsWaiting();
      const foot = h('div', { class: 'foot' });
      const next = () => {
        // (gone in the moment between the advert and the bag: it's waiting for them on the home screen)
        if (gone) return;
        const nb = openBag();
        if (!nb) return leave(back);
        m.mirror(false, true);
        m.wears(kit());
        m.nextBag(nb.from);
        run(nb);
      };
      const on = (pri: boolean) => (more ? btn(`NEXT BAG ▶`, next, pri ? 'pri' : '', `${more} waiting`) : btn('DONE', () => leave(back), pri ? 'pri' : 'ghost'));
      if (it.k === 'gear') {
        const wear = btn('PUT IT ON', () => {
          wearGear(it.g);
          audio.play('cheer', { vol: 0.5 });
          m.mirror(false);
          m.show();
          foot.replaceChildren(h('div', { class: 'bon' }, '✓ IT’S ON'), on(true));
        }, 'pri');
        foot.append(on(false), wear);
      } else if (it.k === 'xp' && save.crew.roster[it.slot].up) foot.append(on(false), btn('LEVEL UP ▲', () => leave(() => levelScreen(back)), 'pri'));
      else foot.append(on(true));
      const side = h('p', { class: 'bpocket' }, `+$${b.cash} in the side pocket`);
      const extra = !more && bagAdReady() ? adOffer('bag', 'ONE MORE BAG', 'watch a short ad · once a day', () => (bagFromAd(), foot.replaceChildren(), setTimeout(next, 900)), 'HERE IT COMES', 'mid') : null;
      card.replaceChildren(...itemCard(b), side, foot, ...(extra ? [extra] : []));
      card.classList.add('in');
      audio.play(it.k === 'cash' ? 'cash' : 'confirm');
    };
  };
  run(first);
}

/** What was in it. */
function itemCard(b: Bag): HTMLElement[] {
  const it = b.item;
  if (it.k === 'gear') {
    const g = it.g;
    return [
      h('div', { class: 'bkind', style: `--rc:${RAR_CSS[g.r]}` }, h('b', null, RARITY[g.r]), KIND_NAME[g.k]),
      h('div', { class: 'bwhat' }, h('div', { class: 'bpic' }, gearPic(g)), h('div', null, h('h2', null, g.name), h('span', null, g.k === 'blast' ? blastById(g.id).d : g.k === 'mask' ? MASKS[+g.id].d : 'New in your locker.'))),
    ];
  }
  if (it.k === 'cash') {
    const v = h('h2', { class: 'bcash' }, '$0');
    const t0 = performance.now() + 250;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - t0) / 800));
      v.textContent = `$${Math.round(it.v * (1 - (1 - k) ** 3))}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return [h('div', { class: 'bkind' }, 'COLD HARD CASH'), v];
  }
  const p = save.crew.roster[it.slot];
  const cv = h('canvas', { class: 'bface' });
  requestAnimationFrame(() => portrait(cv, save.crew, it.slot, false, false));
  const lv = p.lv || 1;
  const bar = h('i', { style: 'width:0%' });
  requestAnimationFrame(() => setTimeout(() => (bar.style.width = `${(p.up ? 1 : progress(p)) * 100}%`), 250));
  return [
    h('div', { class: 'bkind' }, 'EXTRA PRACTICE'),
    h(
      'div',
      { class: 'bwhat' },
      h('div', { class: 'bpic' }, cv),
      h('div', { class: 'grow' }, h('h2', null, `+${it.v} XP`), h('span', null, `#${p.num} ${shortName(p.name)}`), h('div', { class: 'lvbar' + (p.up ? ' up' : '') }, h('b', null, `LV ${lv}`), h('div', { class: 'bar' }, bar), h('small', null, p.up ? 'LEVEL UP' : lv >= LV_MAX ? 'MAX' : `${p.xp || 0}/${needFor(lv)}`))),
    ),
  ];
}

/** The wins of the day that leave a bag, and how far you've got. */
function bagTrack(n: number) {
  const top = BAG_WINS[BAG_WINS.length - 1];
  return h('div', { class: 'btrack' }, Array.from({ length: top }, (_, i) => h('i', { class: (n > i ? 'on' : '') + (BAG_WINS.includes(i + 1) ? ' bag' : '') }, BAG_WINS.includes(i + 1) ? bagIcon(0) : null)));
}

const winsToday = () => {
  const left = winsToBag();
  const at = left ? BAG_WINS.find((k) => k - left >= 0 && (BAG_WINS.indexOf(k) === 0 || k - left >= BAG_WINS[BAG_WINS.indexOf(k) - 1])) : undefined;
  return at ? at - left : BAG_WINS[BAG_WINS.length - 1];
};

/** Home: the bag chip. Lit up when there's one to open. */
export function bagChip(after: () => void) {
  const n = bagsWaiting();
  const left = winsToBag();
  if (n) bagModel();
  return h(
    'button',
    {
      class: 'dropchip bagchip' + (n ? ' ready' : ''),
      onclick: () => {
        audio.unlock();
        audio.play(n ? 'confirm' : 'click');
        if (n) return bagScreen(after);
        const extra: HTMLElement | null = bagAdReady() ? adOffer('bag', 'ONE NOW', 'watch a short ad · once a day', () => (bagFromAd(), setTimeout(() => extra?.isConnected && (shut(), bagScreen(after)), 700)), 'HERE IT COMES', 'mid') : null;
        const shut = modal('GEAR BAGS', [h('p', null, 'Your 1st, 4th and 8th win of the day each leave a bag. Any game counts.'), bagTrack(winsToday()), h('p', { class: 'dim' }, left ? `${left} more win${left > 1 ? 's' : ''} for the next one.` : 'That’s all three today. More tomorrow.'), extra], [['GOT IT', () => {}, 'pri']]);
      },
    },
    bagIcon(kindTier(save.bags?.[0]), 'mini'),
    h('span', { class: 'dl' }, 'GEAR BAG'),
    n ? h('b', null, n > 1 ? `OPEN ×${n}` : 'OPEN') : h('b', { class: 'tm' }, left ? `IN ${left} WIN${s(left)}` : 'TOMORROW'),
  );
}

/** After any game: the bag it left (or how far off one is), and anyone who's gone up a level. `back` puts the screen it's
 *  on up again; `got` is whether this game was the one that earned it. */
export function gains(back: () => void, got = false, quiet = false): HTMLElement {
  const row = h('div', { class: 'gains' });
  const fill = () => {
    const n = bagsWaiting();
    const up = levelUps();
    const left = winsToBag();
    const home = () => {
      got = false;
      fill();
      back();
    };
    if (n) bagModel();
    row.replaceChildren();
    if (n) {
      row.append(
        h('button', { class: 'gchip hot', onclick: () => (audio.unlock(), audio.play('confirm'), bagScreen(home)) }, bagIcon(kindTier(save.bags?.[0]), 'mini'), h('span', null, h('small', null, got ? 'YOU EARNED A' : n > 1 ? `${n} WAITING` : 'WAITING'), h('b', null, kindName(save.bags?.[0]))), h('em', null, 'OPEN ▶')),
      );
    } else if (left && !quiet) {
      row.append(h('div', { class: 'gchip' }, bagIcon(0, 'mini'), h('span', null, h('small', null, 'GEAR BAG'), h('b', null, left === 1 ? 'NEXT WIN' : `IN ${left} WINS`))));
    }
    if (up.length) {
      row.append(
        h('button', { class: 'gchip lvl', onclick: () => (audio.unlock(), audio.play('confirm'), levelScreen(home)) }, h('i', { class: 'arrow' }, '▲'), h('span', null, h('small', null, 'LEVEL UP'), h('b', null, up.length > 1 ? `${up.length} PLAYERS` : shortName(up[0].p.name).toUpperCase())), h('em', null, 'PICK ▶')),
      );
    }
  };
  fill();
  return row;
}

/** Results: what the game was worth to each of your six. */
export function xpPanel(pay: Payout): HTMLElement | null {
  if (!pay.xp) return null;
  return h(
    'div',
    { class: 'panel sixxp' },
    h('h3', null, pay.xp.length > 1 ? 'YOUR SIX' : 'WHAT YOU LEARNED', h('em', null, `+${pay.xp.reduce((n, x) => n + x.v, 0)} XP`)),
    h(
      'div',
      { class: 'six' },
      pay.xp.map((x) => {
        const p = save.crew.roster[x.slot];
        const lv = p.lv || 1;
        const cv = h('canvas');
        requestAnimationFrame(() => portrait(cv, save.crew, x.slot, false, false));
        const to = p.up ? 1 : progress(p);
        const bar = h('i', { style: `width:${x.up ? 0 : Math.max(0, to - x.v / needFor(lv)) * 100}%` });
        requestAnimationFrame(() => setTimeout(() => (bar.style.width = `${to * 100}%`), 500 + x.slot * 90));
        return h('div', { class: 'sx' + (p.up ? ' up' : '') }, cv, h('div', null, h('b', null, `LV ${lv}`), h('div', { class: 'bar' }, bar), h('small', null, x.up ? '▲ UP!' : `+${x.v}`)));
      }),
    ),
  );
}
