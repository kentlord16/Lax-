// The weekly league: this week's table, your next game, and what's at stake.
import { TEAMS, teamById, teamOverall } from '../data/teams';
import { arenaById } from '../game/arenas';
import { portrait } from '../game/render';
import { DIVS, DIV_DIFF, DIV_HARD, DOWN, LEAGUE_QLEN, League, UP, betOdds, daysLeft, myGame, ordinal, prizeFor, standings, titles } from '../league';
import type { TeamDef } from '../sim/types';
import { currentLeague, save, takeSeasonEnd } from '../store';
import { btn, h, mount, scr, topBar } from './dom';
import { DIFFS, play, startDemo } from './game';
import { STAGE_ARENA } from '../turf';
import { arenaUnlocked, mainMenu } from './menus';
import { betPicker, rankBadge, seasonCard } from './rank';

export const leagueTeam = (id: string): TeamDef => (id === 'mine' ? save.crew : teamById(id) || TEAMS[0]);

/** Home games on your usual floor; away games on theirs once you've unlocked it. */
function venue(L: League, k: number) {
  const g = myGame(L, k)!;
  if (g.a === 0) return arenaById(save.last.arena);
  const id = L.ids[g.a];
  const a = arenaById(STAGE_ARENA[TEAMS.findIndex((t) => t.id === id)] || 'lot');
  return arenaUnlocked(a) ? a : arenaById('lot');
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
  startDemo();
  const L = currentLeague();
  const end = takeSeasonEnd();
  if (end) seasonCard(end);
  const rows = standings(L);
  const crewOvr = teamOverall(save.crew);
  const diff = DIV_DIFF[L.div];
  const k = L.played;
  const g = myGame(L, k);
  const top = L.div < DIVS.length - 1;
  const days = daysLeft();
  const chip = (t: TeamDef) => h('span', { class: 'sw', style: `background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)` });
  const table = h(
    'table',
    { class: 'table' },
    h('thead', null, h('tr', null, h('th', null, '#'), h('th', { class: 'nm' }, 'CREW'), h('th', null, 'GP'), h('th', null, 'W'), h('th', null, 'L'), h('th', null, 'OTL'), h('th', null, 'GD'), h('th', null, 'PTS'))),
    h(
      'tbody',
      null,
      rows.map((r, pos) => {
        const t = leagueTeam(r.id);
        const zone = pos < UP && top ? ' upz' : pos >= DOWN && L.div > 0 ? ' dnz' : '';
        const gd = r.gf - r.ga;
        return h(
          'tr',
          { class: (r.i === 0 ? 'me' : '') + zone },
          h('td', null, pos + 1),
          h('td', { class: 'nm' }, chip(t), t.name, r.i === 0 ? h('em', null, 'YOU') : null),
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
  let side: HTMLElement;
  if (g) {
    const opp = leagueTeam(L.ids[g.a === 0 ? g.b : g.a]);
    const ar = venue(L, k);
    const hard = DIV_HARD[L.div];
    const odds = () => betOdds(hard, crewOvr, teamOverall(opp));
    let bet = 0;
    const bp = betPicker(odds, 0, (v) => (bet = v));
    const cv = h('canvas', { class: 'opp' });
    requestAnimationFrame(() => portrait(cv, opp, 1, false));
    const go = () => play({ kind: 'league', teams: [save.crew, opp], arena: ar, diff, hard, qLen: LEAGUE_QLEN, street: false, bet, odds: odds() });
    side = h(
      'div',
      { class: 'panel nextup' },
      h('h3', null, `ROUND ${k + 1} OF ${L.rounds.length}`, h('small', null, g.a === 0 ? 'HOME' : 'AWAY')),
      h(
        'div',
        { class: 'matchup' },
        cv,
        h('div', { class: 'grow' }, h('h4', null, opp.name), h('p', null, `${teamOverall(opp)} OVR · ${opp.hood}`), h('p', null, `${ar.name} · ${DIFFS[diff]}`)),
      ),
      bp.el,
      h('div', { class: 'foot', style: 'margin-top:8px' }, btn('PLAY ▶', go, 'pri big')),
    );
  } else {
    const pos = rows.findIndex((r) => r.i === 0);
    side = h(
      'div',
      { class: 'panel tape nextup' },
      h('h3', null, 'ALL SEVEN PLAYED'),
      h('p', null, `You're ${ordinal(pos + 1)} going into the last ${days === 1 ? 'day' : `${days} days`}. The table locks Sunday night: prizes and promotion land when you open the game next week.`),
      h('p', { class: 'note' }, 'Meanwhile: circuit, bounties and online all pay.'),
    );
  }
  const el = scr(
    'league',
    topBar(['LEAGUE', h('small', null, `${DIVS[L.div]} · ${days === 1 ? 'last day' : `${days} days left`}`)], mainMenu, rankBadge(save.rep), h('div', { class: 'cash' }, `$${save.cash}`)),
    h(
      'div',
      { class: 'body' },
      h(
        'div',
        { class: 'row' },
        h('div', { class: 'panel grow tablep' }, table, h('p', { class: 'note legend' }, top ? h('span', { class: 'upk' }, `Top ${UP} up`) : null, L.div > 0 ? h('span', { class: 'dnk' }, `bottom 2 down`) : null, `Win 2 pts · sudden-death loss 1 · games you skip are played without you`)),
        h(
          'div',
          { class: 'col', style: 'width:min(330px,44vw);flex:none' },
          side,
          h(
            'div',
            { class: 'panel prizes' },
            h('h3', null, 'PRIZE MONEY'),
            h('div', { class: 'pz' }, [0, 1, 2, 3].map((p) => h('span', null, h('small', null, ordinal(p + 1)), `$${prizeFor(L.div, p)}`))),
            titles(L) ? h('div', { class: 'cups' }, h('small', null, 'TITLES'), DIVS.map((d, i) => (L.cups?.[i] ? `${d.replace('DIVISION ', 'DIV ')}${L.cups[i] > 1 ? ` ×${L.cups[i]}` : ''}` : '')).filter(Boolean).join(' · ')) : null,
            lastRound(L),
          ),
        ),
      ),
    ),
  );
  mount(el);
}

/** Around the league: the round just finished. */
function lastRound(L: League) {
  const k = L.played - 1;
  if (k < 0) return h('p', { class: 'note' }, 'First matchday of the week. Every game of the round is settled when you play yours.');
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
