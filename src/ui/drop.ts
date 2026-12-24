// THE DROP on screen: a chip on the home page that counts down, and a crate that bursts open.
import { DROP_MAX, DropItem, clockText } from '../drop';
import { audio } from '../game/audio';
import { bonusCash, dropState, openDrop } from '../store';
import { adOffer } from './adoffer';
import { h, root } from './dom';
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
    if (d.n > 0) reveal(false, after);
    else waitCard(after);
  };
  return el;
}

/** Nothing waiting: when the next one lands, and (with an ad) crack it now. */
function waitCard(after: () => void) {
  const d = dropState();
  const tm = h('b', { class: 'dwait' }, clockText(d.wait));
  const shut = () => ov.parentNode?.removeChild(ov);
  const iv = setInterval(() => {
    if (!tm.isConnected) return clearInterval(iv);
    const n = dropState();
    if (n.n > 0) {
      shut();
      reveal(false, after);
      return;
    }
    tm.textContent = clockText(n.wait);
  }, 1000);
  const ov = h(
    'div',
    { class: 'over' },
    h(
      'div',
      { class: 'modal dropwait' },
      h('h2', null, 'THE DROP'),
      crate('idle'),
      h('p', null, 'A free crate lands every 4 hours. ', h('span', { class: 'dim' }, `Up to ${DROP_MAX} wait for you.`)),
      h('div', { class: 'dnext' }, 'NEXT ONE IN ', tm),
      d.skips > 0
        ? adOffer(
            'dropnow',
            'OPEN IT NOW',
            `${d.skips} left today`,
            () => {
              shut();
              reveal(true, after);
            },
            'OPENING…',
            'mid',
          )
        : h('p', { class: 'dim' }, 'No more early opens today.'),
      h(
        'div',
        { class: 'foot' },
        h(
          'button',
          {
            class: 'btn ghost',
            onclick: () => {
              audio.play('back');
              shut();
            },
          },
          'BACK',
        ),
      ),
    ),
  );
  root.appendChild(ov);
}

function itemEl(it: DropItem, i: number) {
  const v = h('b', null, it.k === 'cash' ? '$0' : '+0');
  const t0 = performance.now() + 900 + i * 350;
  const tick = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - t0) / 650));
    const n = Math.round(it.v * (1 - (1 - k) ** 3));
    v.textContent = it.k === 'cash' ? `$${n}` : `+${n}`;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return h(
    'div',
    { class: 'ditem ' + it.k + (it.k === 'cash' && it.big ? ' big' : ''), style: `animation-delay:${0.9 + i * 0.35}s` },
    h('small', null, it.k === 'cash' ? (it.big ? 'JACKPOT' : 'CASH') : 'PASS XP'),
    v,
  );
}

/** Crack it open: shake, burst, the haul counts up, and an offer to double the cash. */
function reveal(early: boolean, after: () => void) {
  const got = openDrop(early);
  if (!got) return;
  // the ad doubles the cash, up to the same cap as the results screen's
  const cash = Math.min(200, got.items.reduce((n, it) => n + (it.k === 'cash' ? it.v : 0), 0));
  audio.play('ready');
  setTimeout(() => audio.play('cash'), 900);
  if (got.items.some((it) => it.k === 'cash' && it.big)) setTimeout(() => audio.play('cheer'), 1000);
  const ov = h(
    'div',
    { class: 'over dropover' },
    h(
      'div',
      { class: 'modal dropreveal' },
      h('h2', null, 'THE DROP'),
      h('div', { class: 'dleft' }, h('div', { class: 'dstage' }, h('i', { class: 'rays' }), crate('open')), h('div', { class: 'ditems' }, got.items.map(itemEl))),
      h(
        'div',
        { class: 'dlate' },
        adOffer('dropx2', `DOUBLE IT +$${cash}`, 'watch a short ad', () => bonusCash(cash), `+$${cash} MORE`, 'mid'),
        got.pass ? passPanel(got.pass) : null,
        h(
        'div',
        { class: 'foot' },
        h(
          'button',
          {
            class: 'btn pri',
            onclick: () => {
              audio.play('confirm');
              ov.parentNode?.removeChild(ov);
              after();
              nudgeAsk();
            },
          },
          'COLLECT',
        ),
      ),
      ),
    ),
  );
  root.appendChild(ov);
}
