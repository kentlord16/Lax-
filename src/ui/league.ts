// The weekly league: this week's table, your next game, and what's at stake.
import { TEAMS, teamById, teamOverall } from '../data/teams';
import { arenaById } from '../game/arenas';
import { BETS, DIVS, DIV_DIFF, DIV_HARD, DOWN, LEAGUE_QLEN, League, UP, betOdds, daysLeft, myGame, ordinal, prizeFor, standings, titles } from '../league';
import type { TeamDef } from '../sim/types';
import { currentLeague, save, takeSeasonEnd } from '../store';
import { btn, cycler, h, mount, scr, topBar } from './dom';
import { DIFFS, bestMan, duoStage, play, standOn } from './game';
import { STAGE_ARENA } from '../turf';
import { arenaUnlocked, mainMenu } from './menus';
import { rankBadge, seasonCard } from './rank';
import { skyBadge, tonight } from './sky';

export const leagueTeam = (id: string): TeamDef => (id === 'mine' ? save.crew : teamById(id) || TEAMS[0]);

/** Home games on your usual floor; away games on theirs once you've unlocked it. */
function venue(L: League, k: number) {
  const g = myGame(L, k)!;
  if (g.a === 0) return tonight(arenaById(save.last.arena));
  const id = L.ids[g.a];
  const a = arenaById(STAGE_ARENA[TEAMS.findIndex((t) => t.id === id)] || 'lot');
  return tonight(arenaUnlocked(a) ? a : arenaById('lot'));
}

/** One line for the menu button: where you stand. */
export function leagueLine(): string {
  const L = currentLeague();
  const rows = standings(L);
  const pos = rows.findIndex((r) => r.i === 0);
  const left = L.rounds.length - L.played;
  return `${DIVS[L.div].replace('DIVISION', 'Div')} · ${L.played ? ordinal(pos + 1) : 'week ' + (L.n + 1)}${left ? (L.played ? ` · ${left} left` : '') : ' · done'}`;
}

export function leagueScreen() {
  const L = currentLeague();
  const end = takeSeasonEnd();
  if (end) seasonCard(end);
  const rows = standings(L);
  const diff = DIV_DIFF[L.div];
  const k = L.played;
  const g = myGame(L, k);
  const top = L.div < DIVS.length - 1;
  const days = daysLeft();
  const pos = rows.findIndex((r) => r.i === 0);
  const flag = (t: TeamDef) => h('span', { class: 'sw', style: `background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)` });
  const table = h(
    'table',
    { class: 'table' },
    h('thead', null, h('tr', null, h('th', null, '#'), h('th', { class: 'nm' }, 'CREW'), h('th', null, 'GP'), h('th', null, 'W'), h('th', null, 'L'), h('th', null, 'OTL'), h('th', null, 'GD'), h('th', null, 'PTS'))),
    h(
      'tbody',
      null,
      rows.map((r, at) => {
        const t = leagueTeam(r.id);
        const zone = at < UP && top ? ' upz' : at >= DOWN && L.div > 0 ? ' dnz' : '';
        const gd = r.gf - r.ga;
        const next = g && (r.i === (g.a === 0 ? g.b : g.a)) ? ' foe' : '';
        return h(
          'tr',
          { class: (r.i === 0 ? 'me' : '') + zone + next },
          h('td', null, at + 1),
          h('td', { class: 'nm' }, flag(t), t.name, r.i === 0 ? h('em', null, 'YOU') : next ? h('em', { class: 'nx' }, 'NEXT') : null),
          h('td', null, r.gp),
          h('td', null, r.w),
          h('td', null, r.l),
          h('td', null, r.otl),
          h('td', null, gd > 0 ? `+${gd}` : gd),
          h('td', { class: 'pts' }, r.pts),
        );
      }),
    ),
  );
  let head: HTMLElement;
  let foot: HTMLElement;
  if (g) {
    const opp = leagueTeam(L.ids[g.a === 0 ? g.b : g.a]);
    const ar = venue(L, k);
    const hard = DIV_HARD[L.div];
    const odds = () => betOdds(hard, teamOverall(save.crew), teamOverall(opp));
    let bet = 0;
    const stakes = BETS.filter((x) => x <= save.cash);
    const bc = cycler('SIDE BET', stakes.map((x) => (x ? `$${x}` : 'NONE')), 0, (i) => {
      bet = stakes[i];
      pays();
    }, 'qbet');
    const pays = () => (bc.el.dataset.sub = bet ? `WIN PAYS +$${Math.round(bet * odds())}` : `PAYS ×${odds()}`);
    pays();
    duoStage(save.crew, opp, ar, { left: -0.172, far: 4.5 });
    head = h(
      'div',
      { class: 'lgnext' },
      h('small', null, `ROUND ${k + 1} OF ${L.rounds.length} · ${g.a === 0 ? 'HOME' : 'AWAY'}`),
      h('h2', { class: opp.name.length > 14 ? 'long' : '' }, h('i', null, 'V'), opp.name),
      h('p', null, h('b', null, `${teamOverall(opp)} OVR`), ` · ${ar.name} · ${DIFFS[diff]}`, skyBadge(ar)),
    );
    foot = h('div', { class: 'lgfoot' }, bc.el, btn('PLAY ▶', () => play({ kind: 'league', teams: [save.crew, opp], arena: ar, diff, hard, qLen: LEAGUE_QLEN, street: false, bet, odds: odds() }), 'pri big'));
  } else {
    standOn(save.crew, bestMan(), pos < UP ? 'win' : 'home', tonight(arenaById(save.last.arena)), -0.2);
    head = h('div', { class: 'lgnext' }, h('small', null, 'ALL SEVEN PLAYED'), h('h2', null, `${ordinal(pos + 1).toUpperCase()} PLACE`), h('p', null, `${days === 1 ? 'Last day' : `${days} days to go`}. The table locks Sunday night; prizes and promotion land when you open the game next week.`));
    foot = h('div', { class: 'lgfoot' }, h('p', { class: 'note' }, 'Meanwhile the Circuit, bounties and online all pay.'));
  }
  mount(
    scr(
      'live lgx',
      topBar(['LEAGUE', h('small', null, `${DIVS[L.div]} · ${days === 1 ? 'last day' : `${days} days left`}`)], mainMenu, h('div', { class: 'grow' }), rankBadge(save.rep), h('div', { class: 'cash' }, `$${save.cash}`)),
      h(
        'div',
        { class: 'lgleft' },
        table,
        h('p', { class: 'note legend' }, top ? h('span', { class: 'upk' }, `Top ${UP} up`) : null, L.div > 0 ? h('span', { class: 'dnk' }, 'bottom 2 down') : null, 'Win 2 · sudden-death loss 1'),
        h(
          'div',
          { class: 'lgpz' },
          [0, 1, 2, 3].map((p) => h('span', { class: p === pos ? 'on' : '' }, h('small', null, ordinal(p + 1)), `$${prizeFor(L.div, p)}`)),
          titles(L) ? h('em', null, `${titles(L)} TITLE${titles(L) > 1 ? 'S' : ''}`) : null,
        ),
        lastRound(L),
      ),
      head,
      foot,
    ),
  );
}

/** Around the league: the round just finished. */
function lastRound(L: League) {
  const k = L.played - 1;
  if (k < 0) return h('p', { class: 'note' }, 'First matchday of the week. The rest of the round is played when you play yours.');
  return h(
    'div',
    { class: 'around' },
    h('div', { class: 'lbl' }, `ROUND ${k + 1}`),
    L.rounds[k].map((g) => {
      const a = leagueTeam(L.ids[g.a]);
      const b = leagueTeam(L.ids[g.b]);
      const [sa, sb] = g.s || [0, 0];
      const mine = g.a === 0 || g.b === 0;
      return h('div', { class: 'res' + (mine ? ' me' : '') }, h('span', { class: sa > sb ? 'w' : '' }, a.abbr), h('b', null, `${sa}–${sb}${g.ot ? ' OT' : ''}`), h('span', { class: sb > sa ? 'w' : '' }, b.abbr));
    }),
  );
}
