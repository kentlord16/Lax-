// The Street Cup screen: four cups stood out on the floor, the draw for the one you're in, and whoever ends up lifting it.
import { CUP_LEVELS, CUP_QLEN, Cup, ME, ROUND_NAMES, Tie, myRun, myTie } from '../cup';
import { TEAMS, overall, shortName } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import { CUP_LOOK } from '../game/cupshow';
import type { Match } from '../game/match';
import { lum, portrait } from '../game/render';
import { TRAITS } from '../sim/traits';
import type { TeamDef } from '../sim/types';
import { cupDrop, cupEnter, cupHolder, save } from '../store';
import { STAGE_ARENA } from '../turf';
import { btn, h, mount, scr, sting, topBar } from './dom';
import { DIFFS, Spec, cupStage, play } from './game';
import { arenaUnlocked, mainMenu } from './menus';
import { seeded, skyBadge } from './sky';
import { takePhoto } from './photo';

const crew = (id: string): TeamDef => (id === ME ? save.crew : TEAMS.find((t) => t.id === id) || save.crew);
const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');
const nick = (id: string) => (id === ME ? 'YOU' : crew(id).abbr);
const lifted = () => (save.cups || []).reduce((a, b) => a + b, 0);
/** Whose colours are on each of them. */
const shields = () => CUP_LEVELS.map((_, i) => crew(cupHolder(i)).c1);
const chip = (id: string) => h('i', { class: 'cchip', style: `background:${crew(id).c1};color:${tc(crew(id).c1)}` }, nick(id));

/** The home screen's tile: there's only room for who, and which round on its flag. */
export function cupTile(): [string, string] {
  const c = save.cup;
  const t = c && myTie(c);
  const won = lifted();
  return t ? [`v ${crew(t.b).abbr}`, ROUND_NAMES[c!.round].replace(/(\w)FINAL$/, '$1')] : [won ? `won ${won}` : 'win 3', ''];
}
/** The tie you've got coming, in full. */
export const cupLine = (c: Cup) => `${ROUND_NAMES[c.round].toLowerCase()} v ${crew(myTie(c)!.b).abbr}`;

/** For a device with no 3D: a cup, drawn. */
function trophy(l: number) {
  const L = CUP_LOOK[l];
  const el = h('div', { class: 'trophy' });
  el.innerHTML = `<svg viewBox="0 0 120 140" width="100%" height="100%"><g fill="none" stroke="${L.fit}" stroke-width="7"><path d="M30 28C4 26 8 72 38 74M90 28c26-2 22 44-8 46"/></g><path d="M28 22h64l-7 66H35z" fill="${L.can}"/><path d="M24 14h72v10H24zM38 88h44v7H38zM52 95h16v14H52z" fill="${L.fit}"/><path d="M30 109h60v24H30z" fill="#8d8983"/><circle cx="60" cy="9" r="7" fill="#f6f3ea"/></svg>`;
  return el;
}

export function cupScreen() {
  const c = save.cup;
  if (!c) return shelf();
  if (c.champ === ME) return champions(c);
  if (myTie(c)) return draw(c);
  beaten(c);
}

// ---------------------------------------------------------------- the four of them

function shelf(at?: number) {
  const won = save.cups || [];
  // the first one you've never had
  let lvl = at ?? CUP_LEVELS.findIndex((_, i) => !won[i]);
  if (lvl < 0) lvl = CUP_LEVELS.findIndex((_, i) => cupHolder(i) !== ME);
  if (lvl < 0) lvl = 3;
  const m = cupStage('shelf', { lvl, holders: shields(), left: 0 });
  m.cups?.pick(lvl);
  const flat = !m.cups;
  const cols = CUP_LEVELS.map((L, i) =>
    h(
      'button',
      { class: 'cupcol', onclick: () => pick(i) },
      flat ? trophy(i) : null,
      h('b', null, L.name.replace(' CUP', '')),
      cupHolder(i) === ME ? h('span', { class: 'ours' }, `YOURS${won[i] > 1 ? ` · LIFTED ×${won[i]}` : ''}`) : h('span', null, 'HELD BY ', chip(cupHolder(i))),
    ),
  );
  const terms = h('div', { class: 'cupterms' });
  const foot = h('div', { class: 'cupgo' });
  const pick = (i: number) => {
    if (i < 0 || i > 3 || i === lvl) return;
    lvl = i;
    m.cups?.pick(i);
    audio.play('boards', { vol: 0.35, rate: 1.5 - i * 0.12 });
    tell();
  };
  const tell = () => {
    const L = CUP_LEVELS[lvl];
    cols.forEach((c, i) => c.classList.toggle('on', i === lvl));
    el.style.setProperty('--glow', CUP_LOOK[lvl].glow);
    terms.replaceChildren(
      h('div', { class: 'cupway' }, L.prize.map((p, i) => h('span', null, h('small', null, ['QUARTER', 'SEMI', 'FINAL'][i]), h('b', null, `+$${p}`)))),
      h('div', { class: 'cupdraw' }, h('small', null, `WHO’S IN · ${DIFFS[L.diff]}`), h('div', null, [ME, ...L.pool].map(chip))),
    );
    const mine = cupHolder(lvl) === ME;
    foot.replaceChildren(
      ...[
        won[lvl] ? btn('TEAM PHOTO', () => photoOf(lvl), 'ghost') : null,
        btn(mine ? `DEFEND THE ${L.name} ▶` : `ENTER THE ${L.name} ▶`, enter, 'pri big'),
      ].filter((x): x is HTMLButtonElement => !!x),
    );
  };
  const enter = () => {
    cupEnter(lvl);
    sting(cupScreen, CUP_LOOK[lvl].glow);
  };
  let x0 = 0;
  const el = scr(
    'live cupx' + (flat ? ' flat' : ''),
    topBar('THE STREET CUP', mainMenu, h('div', { class: 'season' }, 'EIGHT CREWS · THREE GAMES · ONE CUP')),
    h('div', { class: 'cupcols' }, cols),
    h('div', { class: 'cupbar' }, terms, foot),
  );
  // a swipe along the row works as well as a tap
  el.addEventListener('pointerdown', (e) => (x0 = e.clientX));
  el.addEventListener('pointerup', (e) => Math.abs(e.clientX - x0) > 46 && pick(lvl + (e.clientX < x0 ? 1 : -1)));
  mount(el);
  tell();
  follow(el, m, cols);
}

/** Keep each one's name under its reel while the camera moves. */
function follow(el: HTMLElement, m: Match, cols: HTMLElement[]) {
  if (!m.cups) return;
  const step = () => {
    if (!el.isConnected) return;
    cols.forEach((c, i) => {
      const q = m.cupAt(i);
      if (q) c.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px) translateX(-50%)`;
    });
    requestAnimationFrame(step);
  };
  step();
}

/** Get everybody back out for a picture with one you've lifted. */
function photoOf(lvl: number) {
  const m = cupStage('lift', { lvl, holders: shields(), left: 0, up: true });
  const el = scr('live cupx shot', topBar(CUP_LEVELS[lvl].name, () => shelf(lvl)), h('div', { class: 'cupgo' }, btn('SAY CHEESE', () => void takePhoto(m, save.crew, lvl, `LIFTED ${save.cups![lvl] > 1 ? `${save.cups![lvl]} TIMES` : 'ONCE'} AND COUNTING`), 'pri big')));
  mount(el);
}

// ---------------------------------------------------------------- the draw

function side(id: string | undefined, score: number | undefined, won: boolean | undefined, so?: number) {
  if (!id) return h('div', { class: 'bs' }, h('i', { class: 'cchip none' }, '?'), h('b'));
  return h('div', { class: 'bs' + (won ? ' w' : won === false ? ' l' : '') + (id === ME ? ' me' : '') }, chip(id), h('span', null, crew(id).name), so !== undefined ? h('small', null, `(${so})`) : null, h('b', null, score === undefined ? '' : String(score)));
}
function tie(t: Tie | undefined, cls: string, d = 0) {
  const w = t?.w;
  return h('div', { class: 'bc' + (w === ME ? ' ours' : '') }, h('div', { class: `bt ${cls}`, style: d ? `--d:${d}s` : undefined }, side(t?.a, t?.sa, w ? w === t!.a : undefined, t?.so?.[0]), side(t?.b, t?.sb, w ? w === t!.b : undefined, t?.so?.[1])));
}

/** What you'd seen of it last time, so what's new can come in one at a time. */
let seen = '';
function bracket(c: Cup) {
  const R = c.rounds;
  const over = !!c.champ;
  const upTo = over ? 3 : c.round;
  const key = `${c.seed}:${upTo}`;
  const fresh = seen !== key;
  seen = key;
  const now = myTie(c);
  const col = (r: number, n: number) =>
    h(
      'div',
      { class: `brc r${r}` },
      h('small', null, ['QUARTERS', 'SEMIS', 'FINAL'][r]),
      h(
        'div',
        null,
        Array.from({ length: n }, (_, i) => {
          const t = R[r]?.[i];
          // the round just gone comes in a score at a time, then who that puts through
          const late = fresh && t ? (r === upTo - 1 ? 0.12 + i * 0.14 : r === upTo ? 0.8 + i * 0.12 : 0) : 0;
          return tie(t, (t ? '' : 'empty ') + (t && t === now ? 'now ' : '') + (late ? 'late' : ''), late);
        }),
      ),
    );
  return h('div', { class: 'brk' }, col(0, 4), col(1, 2), col(2, 1));
}

const arenaOf = (c: Cup) => {
  const opp = myTie(c)!.b;
  // the final's on their floor if it's open to you, the earlier rounds anywhere you've unlocked
  const open = ARENAS.filter((a) => arenaUnlocked(a));
  const home = ARENAS.find((a) => a.id === STAGE_ARENA[TEAMS.findIndex((t) => t.id === opp)]);
  return seeded(c.round === 2 && home && arenaUnlocked(home) ? home : open[(c.seed + c.round) % open.length] || ARENAS[0], c.seed, c.round);
};
const best = (t: TeamDef) => [0, 1, 2, 3, 4].reduce((a, k) => (overall(t.roster[k]) > overall(t.roster[a]) ? k : a), 0);

function draw(c: Cup) {
  const L = CUP_LEVELS[c.lvl];
  const opp = crew(myTie(c)!.b);
  const arena = arenaOf(c);
  const m = cupStage('side', { lvl: c.lvl, holders: shields(), left: 0.33, foe: opp, arena });
  const star = opp.roster[best(opp)];
  const pic = h('canvas', { class: 'npic' });
  const hold = cupHolder(c.lvl);
  const go = () => {
    const spec: Spec = { kind: 'cup', teams: [save.crew, opp], arena, diff: L.diff, hard: L.hard, qLen: CUP_QLEN, street: false };
    play(spec);
  };
  mount(
    scr(
      'live cupx',
      topBar(L.name, mainMenu),
      h('span', { class: 'cupon' }, hold === ME ? 'YOURS TO DEFEND' : ['HELD BY ', chip(hold)]),
      h(
        'div',
        { class: 'cuppan', style: `--glow:${CUP_LOOK[c.lvl].glow}` },
        bracket(c),
        h(
          'div',
          { class: 'cupnext', style: `--c1:${opp.c1}` },
          pic,
          h('div', null, h('small', null, `${ROUND_NAMES[c.round]} · ${arena.name}`, skyBadge(arena)), h('b', null, opp.name.toUpperCase()), h('span', null, `#${star.num} ${shortName(star.name).toUpperCase()}`, star.trait ? h('em', { style: `color:${TRAITS[star.trait].color}` }, ` ★ ${TRAITS[star.trait].name}`) : null)),
          h('div', { class: 'npay' }, h('small', null, 'WIN PAYS'), h('b', null, `+$${L.prize[c.round]}`)),
        ),
        h('div', { class: 'cupgo' }, btn('WALK AWAY', () => (cupDrop(), sting(() => shelf(c.lvl))), 'ghost'), btn(`PLAY THE ${ROUND_NAMES[c.round]} ▶`, go, 'pri big')),
      ),
    ),
  );
  void m;
  portrait(pic, opp, best(opp), false, false, 0.42, 'bust');
}

// ---------------------------------------------------------------- somebody lifts it

function beaten(c: Cup) {
  const L = CUP_LEVELS[c.lvl];
  const t = crew(c.champ!);
  cupStage('lift', { lvl: c.lvl, holders: shields(), left: 0.27, team: t, idx: best(t), up: true });
  mount(
    scr(
      'live cupx',
      topBar(c.out === 2 ? 'BEATEN IN THE FINAL' : `OUT IN THE ${ROUND_NAMES[c.out ?? 0]}`, () => (cupDrop(), mainMenu())),
      h(
        'div',
        { class: 'cuppan', style: `--glow:${CUP_LOOK[c.lvl].glow}` },
        bracket(c),
        h('div', { class: 'cupnext', style: `--c1:${t.c1}` }, h('div', null, h('small', null, `${L.name} · LIFTED BY`), h('b', null, t.name.toUpperCase()), h('span', null, 'Their colors are on it now. Go and get it back.'))),
        h(
          'div',
          { class: 'cupgo' },
          btn('ALL FOUR CUPS', () => (cupDrop(), sting(() => shelf(c.lvl))), 'ghost'),
          btn('ONE MORE SHOT ▶', () => {
            cupEnter(c.lvl);
            sting(cupScreen, CUP_LOOK[c.lvl].glow);
          }, 'pri big'),
        ),
      ),
    ),
  );
}

function champions(c: Cup) {
  const L = CUP_LEVELS[c.lvl];
  const run = myRun(c);
  const m = cupStage('lift', { lvl: c.lvl, holders: shields(), left: 0.25 });
  const line = run.map((t, i) => `${['QF', 'SF', 'FINAL'][i]} ${t.sa}–${t.sb} ${crew(t.b).abbr}`).join('   ·   ');
  const n = save.cups?.[c.lvl] || 1;
  const next = Math.min(3, c.lvl + 1);
  mount(
    scr(
      'live cupx won',
      topBar(L.name, () => (cupDrop(), mainMenu())),
      h(
        'div',
        { class: 'cuppan champs', style: `--glow:${CUP_LOOK[c.lvl].glow}` },
        h('small', null, n > 1 ? `THAT’S ${n} OF THESE` : 'YOUR FIRST ONE'),
        h('h1', null, 'CHAMPIONS!'),
        h('div', { class: 'cwins' }, run.map((t, i) => h('div', { style: `--d:${0.25 + i * 0.16}s` }, h('small', null, ROUND_NAMES[i]), h('b', null, `${t.sa}–${t.sb}`, t.so ? h('em', null, ` (${t.so[0]}–${t.so[1]})`) : null), chip(t.b), h('span', null, `+$${L.prize[i]}`)))),
        h('p', null, 'Your colors are on it till somebody takes it from you.'),
        h(
          'div',
          { class: 'cupgo' },
          btn('TEAM PHOTO', () => void takePhoto(m, save.crew, c.lvl, line)),
          btn(c.lvl < 3 ? 'NEXT CUP ▶' : 'ALL FOUR CUPS ▶', () => (cupDrop(), sting(() => shelf(next), CUP_LOOK[next].glow)), 'pri big'),
        ),
      ),
    ),
  );
  audio.play('cheer');
}
