// The Street Cup screen: pick a level, see the bracket, play your next tie, lift it.
import { CUP_LEVELS, Cup, ME, ROUND_NAMES, Tie, myTie } from '../cup';
import { TEAMS } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import { lum } from '../game/render';
import { cupDrop, cupEnter, save } from '../store';
import type { TeamDef } from '../sim/types';
import { btn, h, mount, scr, seg, topBar } from './dom';
import { Spec, play } from './game';
import { STAGE_ARENA } from '../turf';
import { arenaUnlocked, mainMenu } from './menus';

const crew = (id: string): TeamDef => (id === ME ? save.crew : TEAMS.find((t) => t.id === id) || save.crew);
const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');

export function cupLine() {
  const c = save.cup;
  const t = c && myTie(c);
  if (t) return `${ROUND_NAMES[c!.round].toLowerCase()} v ${crew(t.b).abbr}`;
  const won = (save.cups || []).reduce((a, b) => a + b, 0);
  return won ? `${won} cup${won > 1 ? 's' : ''} lifted` : '8 crews · knockout';
}

function side(id: string, score: number | undefined, win: boolean, so?: number) {
  const t = crew(id);
  return h(
    'div',
    { class: 'bside' + (win ? ' w' : '') + (id === ME ? ' me' : '') },
    h('i', { style: `background:${t.c1};color:${tc(t.c1)}` }, t.abbr),
    h('span', null, id === ME ? 'YOU' : t.name.toUpperCase()),
    h('b', null, score === undefined ? '' : String(score), so !== undefined ? h('small', null, `(${so})`) : null),
  );
}

function tieBox(t: Tie | undefined, k: string) {
  if (!t) return h('div', { class: 'btie empty ' + k }, h('div', { class: 'bside' }, h('span', null, '—')), h('div', { class: 'bside' }, h('span', null, '—')));
  return h('div', { class: 'btie ' + k + (t.a === ME || t.b === ME ? ' mine' : '') }, side(t.a, t.sa, t.w === t.a, t.so?.[0]), side(t.b, t.sb, t.w === t.b, t.so?.[1]));
}

/** A cup trophy, drawn. */
function trophy() {
  const el = h('div', { class: 'trophy' });
  el.innerHTML = `<svg viewBox="0 0 120 140" width="100%" height="100%"><defs><linearGradient id="tg" x1="0" x2="1"><stop offset="0" stop-color="#8a6510"/><stop offset=".45" stop-color="#ffe38a"/><stop offset=".6" stop-color="#f2c230"/><stop offset="1" stop-color="#8a6510"/></linearGradient></defs><path d="M30 14h60v26c0 22-12 38-30 40-18-2-30-18-30-40z" fill="url(#tg)"/><path d="M30 22H14c0 18 8 28 20 30M90 22h16c0 18-8 28-20 30" fill="none" stroke="url(#tg)" stroke-width="7"/><rect x="53" y="80" width="14" height="22" fill="url(#tg)"/><path d="M36 102h48l6 16H30z" fill="url(#tg)"/><rect x="26" y="118" width="68" height="12" fill="#2a2d33"/><text x="60" y="52" text-anchor="middle" font-family="Anton,Impact" font-size="15" fill="#5a400a">CUP</text></svg>`;
  return el;
}

export function cupScreen() {
  const c = save.cup;
  const won = save.cups || [];
  // the first level you haven't lifted yet
  let lvl = c ? c.lvl : 0;
  if (!c) while (lvl < 3 && (won[lvl] || 0) > 0) lvl++;
  const draw = () => {
    const live = c && myTie(c);
    const L = CUP_LEVELS[c ? c.lvl : lvl];
    const R = c ? c.rounds : [];
    const champ = c?.champ;
    const body = h(
      'div',
      { class: 'body cupb' },
      c
        ? null
        : h(
            'div',
            { class: 'cupsel' },
            seg(CUP_LEVELS.map((x, i) => [x.name.replace(' CUP', ''), i] as [string, number]), lvl, (v) => {
              lvl = v;
              draw();
            }),
            h('p', { class: 'note' }, `Eight crews, one bracket, ${L.name === 'LEGEND CUP' ? 'the toughest in the city' : 'three games'}. Win the quarter (+$${L.prize[0]}), the semi (+$${L.prize[1]}) and the final (+$${L.prize[2]}). Level at the horn? It goes to a shootout.`, won[lvl] ? h('b', { style: 'color:var(--y)' }, `  You've lifted this one ${won[lvl]}×.`) : null),
          ),
      h(
        'div',
        { class: 'bracket' },
        h('div', { class: 'bcol' }, h('small', null, 'QUARTER-FINALS'), [0, 1, 2, 3].map((i) => tieBox(c ? R[0][i] : undefined, 'q'))),
        h('div', { class: 'bcol' }, h('small', null, 'SEMI-FINALS'), [0, 1].map((i) => tieBox(R[1]?.[i], 's'))),
        h('div', { class: 'bcol' }, h('small', null, 'FINAL'), tieBox(R[2]?.[0], 'f')),
        h(
          'div',
          { class: 'bcol champ' + (champ === ME ? ' gold' : '') },
          h('small', null, 'CHAMPION'),
          trophy(),
          champ ? h('div', { class: 'cname' }, champ === ME ? 'YOU!' : crew(champ).name.toUpperCase()) : h('div', { class: 'cname dim' }, '?'),
        ),
      ),
    );
    const foot = h(
      'div',
      { class: 'foot' },
      c && !live ? btn('NEW CUP', () => { cupDrop(); cupScreen(); }, '') : null,
      c && live ? btn('WALK AWAY', () => { cupDrop(); cupScreen(); }, 'ghost') : null,
      live
        ? btn(`PLAY THE ${ROUND_NAMES[c!.round]}  v ${crew(live.b).abbr}`, () => playTie(c!), 'pri')
        : c
          ? null
          : btn(`ENTER THE ${L.name}`, () => {
              cupEnter(lvl);
              audio.play('confirm');
              cupScreen();
            }, 'pri'),
    );
    const head = champ === ME ? `${L.name} CHAMPIONS!` : c?.out !== undefined ? `OUT IN THE ${ROUND_NAMES[c.out]}` : L.name;
    mount(scr('solid cup' + (champ === ME ? ' won' : ''), topBar(head, mainMenu, h('div', { class: 'season' }, `TOTAL CUPS ${won.reduce((a, b) => a + b, 0)}`)), body, foot));
    if (champ === ME) audio.play('cheer');
  };
  draw();
}

function playTie(c: Cup) {
  const t = myTie(c)!;
  const opp = crew(t.b);
  const L = CUP_LEVELS[c.lvl];
  // the final is on their floor if it's open to you, the earlier rounds anywhere you've unlocked
  const open = ARENAS.filter((a) => arenaUnlocked(a));
  const home = ARENAS.find((a) => a.id === STAGE_ARENA[TEAMS.indexOf(opp)]);
  const arena = c.round === 2 && home && arenaUnlocked(home) ? home : open[(c.seed + c.round) % open.length] || ARENAS[0];
  const spec: Spec = { kind: 'cup', teams: [save.crew, opp], arena, diff: L.diff, qLen: 90, street: false };
  play(spec);
}
