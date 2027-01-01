// THE MIXTAPE: every mix there is, eight a side, on the card out of a cassette's box. The ones you've made are written in; for
// the rest you get one half of it, and the other half's for you to find.
import { MIXES, type Perk, SIDE, perkById } from '../run';
import { runState } from '../store';
import { h, mount, scr, topBar } from './dom';

/** How many of them you've made. */
export const tapeCount = () => runState().tape?.length || 0;
export const onTape = (id: string) => !!runState().tape?.includes(id);

/** The cassette itself. The more that's on it, the more of it's wound across to the other side. `ink`: written on it by hand. */
export function cassette(n: number, cls = '', ink = ''): HTMLElement {
  const f = Math.min(1, n / MIXES.length);
  const R = (u: number) => Math.sqrt(17 * 17 + u * (43 * 43 - 17 * 17));
  const el = h('i', { class: 'cass ' + cls });
  const hub = (x: number) =>
    `<g transform="translate(${x} 101)"><g class="hub"><circle r="16" fill="#f4f1e8"/><circle r="10.500" fill="#15161b"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="-1.700" y="-11.500" width="3.400" height="6.500" fill="#f4f1e8" transform="rotate(${k * 60})"/>`).join('')}</g></g>`;
  el.innerHTML = `<svg viewBox="0 0 340 214"><defs>
<linearGradient id="csh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#474b58"/><stop offset=".12" stop-color="#2c2f39"/><stop offset=".8" stop-color="#1d1f27"/><stop offset="1" stop-color="#121318"/></linearGradient>
<linearGradient id="clb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e9e0cb"/></linearGradient>
<clipPath id="cwn"><rect x="108" y="78" width="124" height="46" rx="7"/></clipPath><clipPath id="cll"><rect x="24" y="17" width="292" height="138" rx="9"/></clipPath></defs>
<rect x="3" y="3" width="334" height="208" rx="15" fill="url(#csh)" stroke="#0b0c0f" stroke-width="3"/>
<path d="M10 14h320" stroke="#fff" stroke-opacity=".16" stroke-width="2"/>
<g clip-path="url(#cll)"><rect x="24" y="17" width="292" height="138" fill="url(#clb)"/>
<path d="M24 62h292v19H24z" fill="#ff5ab4"/><path d="M24 81h292v13H24z" fill="#ff8a2a"/><path d="M24 94h292v13H24z" fill="#ffe14a"/><path d="M24 107h292v13H24z" fill="#35d6a4"/></g>
<path d="M66 50h236" stroke="#b9ad92" stroke-width="1.600"/>
${ink ? `<text x="70" y="46" font-family="Permanent Marker,cursive" font-size="${Math.min(27, 330 / ink.length)}" fill="#1d2f7c">${ink}</text>` : '<text x="68" y="46" font-family="Anton,Impact,sans-serif" font-style="italic" font-size="24" letter-spacing=".5" fill="#17181d">CONCRETE MIXES</text>'}
<rect x="33" y="26" width="25" height="25" rx="3" fill="#17181d"/><text x="45.500" y="46" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="20" fill="#fffaf0">${n < MIXES.length && n >= SIDE ? 'B' : 'A'}</text>
<text x="34" y="145" font-family="Anton,Impact,sans-serif" font-size="13" letter-spacing="1" fill="#4a4436">STEREO</text>
<text x="306" y="145" text-anchor="end" font-family="Anton,Impact,sans-serif" font-size="13" letter-spacing="1" fill="#4a4436">${n} OF ${MIXES.length}</text>
<rect x="66" y="72" width="208" height="58" rx="29" fill="#1b1d24" stroke="#0b0c0f" stroke-width="2"/>
<g clip-path="url(#cwn)"><rect x="108" y="78" width="124" height="46" fill="#3a3027"/><circle cx="98" cy="101" r="${R(1 - f).toFixed(1)}" fill="#120e0b" stroke="#5a4a3a" stroke-width="1"/><circle cx="242" cy="101" r="${R(f).toFixed(1)}" fill="#120e0b" stroke="#5a4a3a" stroke-width="1"/><path d="M108 78l34 0-22 46h-12z" fill="#fff" fill-opacity=".09"/></g>
<rect x="108" y="78" width="124" height="46" rx="7" fill="none" stroke="#0b0c0f" stroke-width="2"/>${hub(98)}${hub(242)}
<path d="M70 211l13-45h174l13 45z" fill="#262932" stroke="#0b0c0f" stroke-width="2"/><circle cx="112" cy="190" r="6" fill="#0b0c0f"/><circle cx="228" cy="190" r="6" fill="#0b0c0f"/><rect x="150" y="183" width="12" height="12" rx="2" fill="#0b0c0f"/><rect x="178" y="183" width="12" height="12" rx="2" fill="#0b0c0f"/>
${[[17, 17], [323, 17], [17, 197], [323, 197]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="6" fill="#0f1014"/><path d="M-3.500 0h7M0-3.500v7" stroke="#6a6f7c" stroke-width="1.600"/></g>`).join('')}</svg>`;
  return el;
}

/** One of its lines. `icon` draws a perk's badge, `open` shows you its card. */
function track(m: Perk, i: number, best: number, icon: (p: Perk) => HTMLElement, open: (m: Perk) => void): HTMLElement {
  const got = onTape(m.id);
  const [a, b] = m.mix!.map((id) => perkById(id)!);
  const shut = m.need > best;
  const no = String((i % SIDE) + 1);
  return h(
    'button',
    { class: 'trk' + (got ? ' got' : shut ? ' shut' : ''), style: `--i:${i % SIDE}`, onclick: () => open(m) },
    h('i', { class: 'tno' }, no),
    got
      ? [h('b', null, m.name), h('span', { class: 'thv' }, icon(a), icon(b))]
      : shut
        ? h('span', { class: 'tq' }, `A RUN OF ${m.need} PUTS IT ON`)
        : [h('span', { class: 'thv' }, icon(a), h('em', null, '+ ?')), h('span', { class: 'tq' }, a.name)],
  );
}

export function tapeScreen(back: () => void, icon: (p: Perk) => HTMLElement, open: (m: Perk) => void, foot: HTMLElement) {
  const R = runState();
  const n = tapeCount();
  const left = MIXES.length - n;
  const side = (k: number) =>
    h(
      'div',
      { class: 'jside' },
      h('h3', null, h('i', null, 'AB'[k]), `SIDE ${'AB'[k]}`, h('em', null, `${MIXES.slice(k * SIDE, (k + 1) * SIDE).filter((m) => onTape(m.id)).length}/${SIDE}`)),
      MIXES.slice(k * SIDE, (k + 1) * SIDE).map((m, i) => track(m, k * SIDE + i, R.best, icon, open)),
    );
  mount(
    scr(
      'tapes',
      topBar('THE MIXTAPE', back),
      h(
        'div',
        { class: 'tapeb' },
        h(
          'div',
          { class: 'tleft' },
          cassette(n, 'spin'),
          h('p', null, n ? (left ? h('b', null, left === 1 ? 'ONE TO FIND' : `${left} TO FIND`) : h('b', null, 'THAT’S ALL OF THEM')) : h('b', null, 'IT’S BLANK'), left ? 'Carry two perks that go together, win, and the next draft has what they make in it.' : 'Every mix in the city, and you made them all.'),
          foot,
        ),
        h('div', { class: 'jcard' }, side(0), side(1)),
      ),
    ),
  );
}
