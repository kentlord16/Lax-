// THE DROP on screen: a chip on the home page that counts down, and a crate that comes down on the floor to be got into.
import { DROP_MAX, clockText } from '../drop';
import { audio } from '../game/audio';
import { bonusCash, dropState, openDrop } from '../store';
import { adOffer } from './adoffer';
import { btn, h, modal, mount, roll, scr, TAP } from './dom';
import { soloStage } from './game';
import { RAR_CSS } from './gearpic';
import { nudgeAsk } from './nudges';
import { passPanel } from './pass';

/** A small crate, drawn in CSS. */
function crate(cls = '') {
  return h('div', { class: 'crate ' + cls }, h('i', { class: 'lid' }), h('i', { class: 'body' }, h('b', null, 'LAX')));
}

/** Home: the crate chip. `after` redraws the page once something's been opened. */
export function dropChip(after: () => void) {
  const el = h('button', { class: 'dropchip' });
  const draw = () => {
    const d = dropState();
    el.classList.toggle('ready', d.n > 0);
    el.replaceChildren(
      crate('mini'),
      h('span', { class: 'dl' }, 'THE DROP'),
      d.n > 0 ? h('b', null, d.n > 1 ? `READY ×${d.n}` : 'READY') : h('b', { class: 'tm' }, clockText(d.wait)),
    );
  };
  draw();
  const iv = setInterval(() => (el.isConnected ? draw() : clearInterval(iv)), 1000);
  el.onclick = () => {
    audio.play('click');
    const d = dropState();
    if (d.n > 0) dropScreen(false, after);
    else waitCard(after);
  };
  return el;
}

/** Nothing waiting: when the next one lands, and (with an ad) crack it now. */
function waitCard(after: () => void) {
  const d = dropState();
  const tm = h('b', null, clockText(d.wait));
  const iv = setInterval(() => {
    if (!tm.isConnected) return clearInterval(iv);
    const n = dropState();
    if (n.n > 0) return shut(), dropScreen(false, after);
    tm.textContent = clockText(n.wait);
  }, 1000);
  const shut = modal(
    'THE DROP',
    [
      h('div', { class: 'dnext' }, crate(), h('div', null, h('small', null, 'NEXT ONE IN'), tm)),
      h('p', null, 'A free crate lands every 4 hours. ', h('span', { class: 'dim' }, `Up to ${DROP_MAX} wait for you.`)),
      d.skips > 0 ? adOffer('dropnow', 'OPEN IT NOW', `watch a short ad · ${d.skips} left today`, () => (shut(), dropScreen(true, after)), 'OPENING…', 'mid') : h('p', { class: 'dim' }, 'No more early opens today.'),
    ],
    [['BACK', () => audio.play('back'), 'ghost']],
  );
}

/** Two taps: one lets some light out round the lid (blue if there's some of the pass in there, gold for a jackpot), and the
 *  other has it off. Then he gets showered in it. */
const KNOCKS = 2;
export function dropScreen(early: boolean, after: () => void) {
  const m = soloStage({ bag: -1, left: 0.21 });
  const live = !!m.bag;
  let gone = false;

  const run = () => {
    const got = openDrop(early);
    if (!got) return after();
    early = false;
    const cash = got.items.reduce((n, it) => n + (it.k === 'cash' ? it.v : 0), 0);
    const big = got.items.some((it) => it.k === 'cash' && it.big);
    const tier = big ? 3 : got.pass ? 1 : 0;
    let n = 0;
    let state: 'in' | 'tap' | 'busy' | 'out' = 'in';
    const pips = Array.from({ length: KNOCKS }, () => h('i'));
    const still = live ? null : h('div', { class: 'bstill' }, crate('big'));
    const card = h('div', { class: 'bcard' });
    const skip = btn('SKIP', () => state !== 'out' && show(true), 'ghost sm bskip');
    const more = dropState().n;
    const el = scr(
      'bagscr',
      h('div', { class: 'bhead' }, h('small', null, more ? `${more} MORE AFTER THIS` : 'EVERY FOUR HOURS'), h('h1', null, 'THE DROP')),
      still,
      h('div', { class: 'bfoot' }, h('div', { class: 'bhint' }, TAP() + ' THE CRATE'), h('div', { class: 'btaps' }, pips)),
      card,
      skip,
    );
    el.style.setProperty('--rc', RAR_CSS[0]);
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
      state = 'busy';
      pips[n++].className = tier ? 'on up' : 'on';
      el.style.setProperty('--rc', RAR_CSS[tier]);
      audio.play(tier ? 'bighit' : 'hit', { vol: 0.8, rate: 0.9 + tier * 0.1 });
      if (tier === 3) audio.play('cheer');
      audio.buzz(tier ? [25, 25, 40 + tier * 30] : 18);
      m.bag?.tap(tier && n === 1 ? tier : null);
      still?.classList.remove('thump');
      void el.offsetWidth;
      still?.classList.add('thump');
      if (n < KNOCKS) return void setTimeout(() => state === 'busy' && (state = 'tap'), tier ? 420 : 200);
      setTimeout(() => show(false), 160);
    };
    el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      audio.unlock();
      tap();
    });
    if (import.meta.env.DEV) (window as any).__bag = { tap, got, show: () => show(true) };

    const show = (fast: boolean) => {
      if (gone || state === 'out' || !el.isConnected) return;
      state = 'out';
      el.classList.remove('go');
      el.style.setProperty('--rc', RAR_CSS[tier]);
      if (fast && !n) m.bag?.tap(tier || null);
      skip.remove();
      m.bag?.burst(true);
      still?.classList.add('gone');
      audio.play('rip', { vol: 0.9 });
      audio.play(big ? 'win' : 'ready', { vol: 0.8 });
      audio.buzz(big ? [30, 40, 30, 40, 90] : [20, 30, 40]);
      setTimeout(reveal, fast ? 420 : 900);
    };

    const reveal = () => {
      if (gone || !el.isConnected) return;
      m.bag?.leave();
      m.lookAt(true);
      m.tryOn('blast', 'cash');
      m.show();
      el.classList.add('done');
      const leave = () => {
        gone = true;
        after();
        nudgeAsk();
      };
      // the ad doubles the cash, up to the same cap as the results screen's
      const x2 = Math.min(200, cash);
      const v = h('h2', { class: 'bcash' }, '$0');
      roll(v, 0, cash, 250, 800);
      const left = dropState().n;
      card.replaceChildren(
        h('div', { class: 'bkind' }, big ? h('b', null, 'JACKPOT') : 'COLD HARD CASH'),
        v,
        ...(got.pass ? [passPanel(got.pass)] : []),
        h(
          'div',
          { class: 'foot' },
          adOffer('dropx2', `DOUBLE IT +$${x2}`, 'watch a short ad', () => bonusCash(x2), `+$${x2} MORE`, 'mid'),
          left ? btn('NEXT ONE ▶', () => (audio.play('confirm'), m.nextBag(-1), run()), 'pri') : btn('COLLECT', () => (audio.play('confirm'), leave()), 'pri'),
        ),
      );
      card.classList.add('in');
      audio.play('cash');
      if (big) audio.play('cheer');
    };
  };
  run();
}
