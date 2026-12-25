// The league belt where there's no floor to stand it on, drawn; and the playoffs it's played for.
import { BELT_LOOK } from '../game/cupshow';
import { lum } from '../game/render';
import { DIVS, League, LeagueGame, beltOf, champOf, myPlayoff, standings, wonBy } from '../league';
import { h } from './dom';
import { leagueTeam } from './league';

const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');
export const crewChip = (id: string) => {
  const t = leagueTeam(id);
  return h('i', { class: 'cchip', style: `background:${t.c1};color:${tc(t.c1)}` }, id === 'mine' ? 'YOU' : t.abbr);
};

/** The belt itself, laid flat: a division's metal, with whoever holds it in the middle. */
export function beltPic(div: number, holder: string) {
  const L = BELT_LOOK[div] ?? BELT_LOOK[0];
  const c = leagueTeam(holder).c1;
  const star = (x: number, y: number, r: number) => Array.from({ length: 10 }, (_, i) => [x + (i % 2 ? r * 0.44 : r) * Math.sin((i * Math.PI) / 5), y - (i % 2 ? r * 0.44 : r) * Math.cos((i * Math.PI) / 5)].map((v) => v.toFixed(1)).join(',')).join(' ');
  const cap = (x: number) =>
    `<circle cx="${x}" cy="58" r="17" fill="${L.can}" stroke="${L.fit}" stroke-width="4"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${x} 58L${(x + 15 * Math.sin((i * 2 * Math.PI) / 5)).toFixed(1)} ${(58 - 15 * Math.cos((i * 2 * Math.PI) / 5)).toFixed(1)}" stroke="${L.fit}" stroke-width="3.6"/>`).join('')}<circle cx="${x}" cy="58" r="4.500" fill="${L.fit}"/>`;
  const plate = (x: number) => `<rect x="${x - 12}" y="48" width="24" height="17" rx="2.500" fill="${L.fit}"/><rect x="${x - 9.5}" y="50.500" width="19" height="12" rx="1" fill="#f6f3ea"/><path d="M${x - 6} 53.500v6M${x - 2} 53.500v6M${x + 2} 53.500v6M${x + 6} 53.500v6" stroke="#15161a" stroke-width="2"/>`;
  const stick = (s: number) => `<path d="M${120 - s * 46} 96L${120 + s * 42} 28" stroke="${L.fit}" stroke-width="4"/><path d="M${120 - s * 46} 96l${s * 9} -7" stroke="#15161a" stroke-width="6"/><ellipse cx="${120 + s * 50}" cy="21" rx="8" ry="13" transform="rotate(${s * 52} ${120 + s * 50} 21)" fill="rgba(246,243,234,.18)" stroke="#f6f3ea" stroke-width="3"/>`;
  const el = h('div', { class: 'beltpic' });
  el.innerHTML = `<svg viewBox="0 0 240 104" width="100%" height="100%"><path d="M6 41Q120 30 234 41v32Q120 84 6 73z" fill="${L.strap}" stroke="${c}" stroke-width="4" stroke-linejoin="round"/>${plate(24)}${plate(216)}${stick(1)}${stick(-1)}${cap(62)}${cap(178)}<path d="M98 30L92 8l15 9L120 1l13 16 15-9-6 22z" fill="${L.fit}" stroke="#15161a" stroke-width="1.500"/><circle cx="120" cy="58" r="37" fill="${L.can}" stroke="#15161a" stroke-width="8"/><circle cx="120" cy="58" r="37" fill="${L.can}" stroke="${L.fit}" stroke-width="6"/><circle cx="120" cy="58" r="27.500" fill="none" stroke="rgba(0,0,0,.34)" stroke-width="8" stroke-dasharray="3.200 5.450"/><circle cx="120" cy="58" r="20" fill="${c}" stroke="${L.fit}" stroke-width="4"/><polygon points="${star(120, 58.5, 16)}" fill="#f6f3ea"/></svg>`;
  return el;
}

/** Who you'd have to beat to have it, and what's hanging on it for them. */
export const beltWord = (L: League) => (beltOf(L).id === 'mine' ? 'YOU HAVE THE BELT' : `${leagueTeam(beltOf(L).id).name.toUpperCase()} HAVE THE BELT`);

/** What had been settled last time it was looked at, so what's new can come in on its own. */
let seen = '';
/** Two semis and a final, seeds and all, with the belt over the final. */
export function poBracket(L: League) {
  const po = L.po!;
  const seed = standings(L).map((r) => r.i);
  const now = myPlayoff(L)?.g;
  const key = [L.week, po.semis.filter((g) => g.s).length, !!po.final?.s].join();
  const fresh = seen !== key;
  seen = key;
  const side = (i: number | undefined, s: number | undefined, w: number) => {
    if (i === undefined) return h('div', { class: 'bs' }, h('i', { class: 'cchip none' }, '?'), h('b'));
    return h('div', { class: 'bs' + (w < 0 ? '' : w === i ? ' w' : ' l') + (i === 0 ? ' me' : '') }, h('em', { class: 'seed' }, String(seed.indexOf(i) + 1)), crewChip(L.ids[i]), h('span', null, leagueTeam(L.ids[i]).name), h('b', null, s === undefined ? '' : String(s)));
  };
  const tie = (g: LeagueGame | undefined, d: number) => {
    const w = wonBy(g);
    const late = fresh && (g?.s || g === po.final);
    return h(
      'div',
      { class: 'bc' + (w === 0 ? ' ours' : '') },
      h('div', { class: `bt${g ? '' : ' empty'}${g && g === now ? ' now' : ''}${late ? ' late' : ''}`, style: late ? `--d:${d}s` : undefined }, side(g?.a, g?.s?.[0], w), side(g?.b, g?.s?.[1], w), g?.ot ? h('small', { class: 'sdn' }, 'SUDDEN DEATH') : null),
    );
  };
  const on = beltOf(L);
  return h(
    'div',
    { class: 'brk two' },
    h('div', { class: 'brc r1' }, h('small', null, 'SEMIS'), h('div', null, tie(po.semis[0], 0.1), tie(po.semis[1], 0.28))),
    h(
      'div',
      { class: 'brc r2' },
      h('small', null, 'FINAL'),
      h('div', { class: 'forit' }, h('div', { class: 'onit' }, beltPic(L.div, champOf(L) ?? on.id)), tie(po.final, 0.6), h('div', { class: 'who' }, champOf(L) ? `THE ${DIVS[L.div]} BELT` : beltWord(L))),
    ),
  );
}
