// Trophies: a wall of street stickers. The ones you've earned are stuck on in full colour, the rest are just the outline
// waiting for them; tap any for what it takes.
import { CUTS, STICKERS, type Sticker } from '../data/stickers';
import { audio } from '../game/audio';
import { TROPHIES, type Trophy } from '../trophies';
import { save, starTotal, trophyCount, unstuck } from '../store';
import { h, mount, scr, topBar } from './dom';
import { boardsBtn } from './boards';
import { bestMan, standOn } from './game';
import { ARENAS } from '../game/arenas';
import { mainMenu } from './menus';

let n = 0;
/** One sticker, or the outline of it. */
export function sticker(id: string, got = true): HTMLElement {
  const q: Sticker = STICKERS[id] ?? STICKERS.first;
  const d = CUTS[q.s];
  const g = `stk${n++}`;
  const ink = got ? (q.dark ? '#17181d' : '#fff') : '#6b707c';
  const mid = q.s === 'star' ? 54 : q.s === 'cloud' ? 53 : 50;
  const art = q.t
    ? `<text x="50" y="${mid}" text-anchor="middle" dominant-baseline="central" font-family="Anton,Impact,sans-serif" font-style="italic" font-size="${q.t.length > 2 ? 30 : q.t.length > 1 ? (q.s === 'star' ? 28 : 36) : q.s === 'star' ? 36 : 50}" fill="${ink}"${got && !q.dark ? ' stroke="rgba(0,0,0,.35)" stroke-width="2.5" paint-order="stroke"' : ''}>${q.t}</text>`
    : `<g transform="translate(50 ${mid}) scale(${q.s === 'star' ? 1.45 : q.s === 'dia' || q.s === 'burst' ? 1.75 : q.s === 'tag' ? 1.65 : 1.95}) translate(-12 -12)"><path d="${q.p}" fill="none" stroke="${ink}" stroke-width="${got ? 2.1 : 1.8}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const el = h('i', { class: 'stk' + (got ? '' : ' no') });
  el.innerHTML = got
    ? `<svg viewBox="-3 -3 106 106"><defs><linearGradient id="${g}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${q.a}"/><stop offset="1" stop-color="${q.b}"/></linearGradient><linearGradient id="${g}g" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".42" stop-color="#fff" stop-opacity=".1"/><stop offset=".44" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="${d}" fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="url(#${g})"/>${art}<path d="${d}" fill="url(#${g}g)"/></svg>`
    : `<svg viewBox="-3 -3 106 106"><path d="${d}" fill="rgba(10,11,14,.55)" stroke="#5a5f6b" stroke-width="2.4" stroke-dasharray="6 5" stroke-linejoin="round"/>${art}</svg>`;
  return el;
}

/** On a results sheet: whatever that game was good for. */
export const newStickers = (got?: Trophy[]) =>
  got?.length
    ? h(
        'div',
        { class: 'panel tnew' },
        h('h3', null, got.length > 1 ? 'NEW STICKERS' : 'NEW STICKER'),
        got.map((t) => h('div', { class: 'troph got' }, sticker(t.id), h('div', { class: 'grow' }, h('b', null, t.name), h('span', null, t.text)), h('em', null, `+$${t.cash}`))),
      )
    : null;

/** Anything just earned gets slapped on the glass, one after another. */
export function slapOn(wait = 1300) {
  if (!unstuck.length) return;
  setTimeout(() => {
    const t = unstuck.shift();
    if (!t) return;
    const el: HTMLElement = h('button', { class: 'slapped' + (document.querySelector('.rfres') ? ' side' : ''), onclick: () => el.remove() }, sticker(t.id), h('span', null, h('small', null, 'NEW STICKER'), h('b', null, t.name), h('em', null, `+$${t.cash}`)));
    document.body.appendChild(el);
    audio.play('thud', { rate: 1.25 });
    audio.play('cash', { vol: 0.7 });
    if (save.settings.vibrate) audio.buzz([20, 30, 50]);
    setTimeout(() => el.remove(), 3600);
    slapOn(2700);
  }, wait);
}

/** Stuck on a little crooked, always the same way. */
const lean = (i: number) => ((i * 37) % 11) - 5;

export function trophyScreen() {
  const st = save.stats;
  const career = { games: st.games, goals: st.goals, best: st.best, onW: st.onW, stars: starTotal(), held: save.turf?.held || 0 };
  const have = save.trophies || {};
  // the latest one first in your hand; with none yet, whichever's nearest
  const near = (t: Trophy) => (t.prog ? t.prog(career)[0] / t.prog(career)[1] : 0);
  let at = TROPHIES.slice().sort((a, b) => (have[b.id] || 0) - (have[a.id] || 0) || near(b) - near(a))[0];
  if (!have[at.id]) at = TROPHIES[0];
  const card = h('div', { class: 'stcard' });
  const tiles = new Map<string, HTMLElement>();
  const show = (t: Trophy, quiet = false) => {
    at = t;
    const got = have[t.id];
    const pr = !got && t.prog ? t.prog(career) : null;
    for (const [id, el] of tiles) el.classList.toggle('at', id === t.id);
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    card.replaceChildren(
      ...([
        sticker(t.id, !!got),
        h('h2', null, t.name),
        h('p', null, t.text + '.'),
        pr ? h('div', { class: 'stprog' }, h('div', { class: 'bar' }, h('i', { style: `width:${(pr[0] / pr[1]) * 100}%` })), h('b', null, `${pr[0]} / ${pr[1]}`)) : null,
        got ? h('div', { class: 'stwon' }, '✔ ', new Date(got).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()) : h('div', { class: 'stpay' }, h('small', null, 'PAYS'), `$${t.cash}`),
      ].filter(Boolean) as HTMLElement[]),
    );
    if (!quiet) audio.play(got ? 'thud' : 'click', got ? { vol: 0.6, rate: 1.5 } : {});
  };
  const wall = h(
    'div',
    { class: 'stwall' },
    TROPHIES.map((t, i) => {
      const got = !!have[t.id];
      const el = h('button', { class: 'stt' + (got ? ' got' : ''), style: `--l:${lean(i)}deg`, 'aria-label': t.name, onclick: () => show(t) }, sticker(t.id, got), h('span', null, t.name));
      tiles.set(t.id, el);
      return el;
    }),
  );
  standOn(save.crew, bestMan(), 'home', ARENAS[trophyCount() % ARENAS.length], 0);
  mount(scr('live stx', topBar('STICKERS', mainMenu, h('div', { class: 'grow' }), boardsBtn('stickers'), h('div', { class: 'tcount' }, `${trophyCount()} / ${TROPHIES.length}`)), wall, card));
  show(at, true);
}
