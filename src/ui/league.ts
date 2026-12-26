// The weekly league: this week's table, the playoffs that finish it, your next game, and what's at stake.
import { TEAMS, teamById, teamOverall } from '../data/teams';
import { audio } from '../game/audio';
import { arenaById } from '../game/arenas';
import { BELT_PAY, BETS, CHAMP_BONUS, CUT, DIVS, DIV_DIFF, DIV_HARD, DOWN, LEAGUE_QLEN, League, LeagueGame, PO_HARD, UP, beltOf, betOdds, champOf, daysLeft, myGame, myPlayoff, ordinal, poPay, poRun, prizeFor, standings, titles, wonBy } from '../league';
import type { TeamDef } from '../sim/types';
import { currentLeague, save, takeSeasonEnd } from '../store';
import { beltPic, poBracket } from './belt';
import { btn, cycler, h, ico, mount, scr, seg, topBar } from './dom';
import { DIFFS, cupStage, duoStage, play, standOn, topMan } from './game';
import { STAGE_ARENA } from '../turf';
import { arenaUnlocked, mainMenu, nextThing } from './menus';
import { takePhoto } from './photo';
import { rankBadge, seasonCard } from './rank';
import { skyBadge, tonight } from './sky';

export const leagueTeam = (id: string): TeamDef => (id === 'mine' ? save.crew : teamById(id) || TEAMS[0]);

/** Home games on your usual floor; away games on theirs once you've unlocked it. */
function venue(L: League, g: LeagueGame) {
  if (g.a === 0) return tonight(arenaById(save.last.arena));
  const id = L.ids[g.a];
  const a = arenaById(STAGE_ARENA[TEAMS.findIndex((t) => t.id === id)] || 'lot');
  return tonight(arenaUnlocked(a) ? a : arenaById('lot'));
}

/** One line for the menu button: where you stand. */
export function leagueLine(): string {
  const L = currentLeague();
  const p = myPlayoff(L);
  if (p) return `${p.final ? 'final' : 'semi'} v ${leagueTeam(L.ids[p.g.a || p.g.b]).abbr}`;
  if (poRun(L) === 3) return 'you have the belt';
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
  const p = myPlayoff(L);
  const g = p?.g ?? (L.po ? null : myGame(L, k));
  const top = L.div < DIVS.length - 1;
  const days = daysLeft();
  const pos = rows.findIndex((r) => r.i === 0);
  const belt = beltOf(L);
  const foe = g ? L.ids[g.a || g.b] : '';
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
        const next = r.id === foe ? ' foe' : '';
        return h(
          'tr',
          { class: (r.i === 0 ? 'me' : '') + zone + next + (at === CUT - 1 ? ' cut' : '') },
          h('td', null, at + 1),
          h('td', { class: 'nm' }, flag(t), t.name, r.id === belt.id ? h('em', { class: 'blt', title: 'Has the belt' }, ico('belt')) : null, r.i === 0 ? h('em', null, 'YOU') : next ? h('em', { class: 'nx' }, 'NEXT') : null),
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
  const prizes = h(
    'div',
    { class: 'lgpz' },
    [0, 1, 2, 3].map((q) => h('span', { class: q === pos ? 'on' : '' }, h('small', null, ordinal(q + 1)), `$${prizeFor(L.div, q)}`)),
    titles(L) ? h('em', null, `${titles(L)} TITLE${titles(L) > 1 ? 'S' : ''}`) : null,
  );
  let head: HTMLElement;
  let foot: HTMLElement;
  let won = false;
  if (g) {
    const opp = leagueTeam(foe);
    const ar = venue(L, g);
    const hard = DIV_HARD[L.div] + (p ? PO_HARD[p.final ? 1 : 0] : 0);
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
    const theirs = belt.id === foe;
    // what this one's for, past the points
    const word = p?.final ? (belt.id === 'mine' ? 'KEEP THE BELT' : theirs ? 'TAKE THE BELT OFF THEM' : 'WINNER TAKES THE BELT') : theirs ? 'THEY HAVE THE BELT' : belt.id === 'mine' ? 'YOU HAVE THE BELT' : '';
    const pay = p ? `+$${poPay(L.div, p.final)}${p.final ? ' · LEGEND BAG' : ''}` : theirs ? `+$${CHAMP_BONUS}` : belt.id === 'mine' ? `+$${BELT_PAY}` : '';
    head = h(
      'div',
      { class: 'lgnext' },
      h('small', null, `${p ? (p.final ? 'THE FINAL' : 'SEMIFINAL') : `ROUND ${k + 1} OF ${L.rounds.length}`} · ${g.a === 0 ? 'HOME' : 'AWAY'}`),
      h('h2', { class: opp.name.length > 14 ? 'long' : '' }, h('i', null, 'V'), opp.name),
      h('p', null, h('b', null, `${teamOverall(opp)} OVR`), ` · ${DIFFS[diff]}`),
      h('p', null, ar.name, skyBadge(ar)),
    );
    foot = h(
      'div',
      { class: 'lgfoot' },
      word || pay ? h('p', { class: 'lgfor' }, word ? h('span', null, ico('belt'), word) : h('span', null, 'WIN OR GO HOME'), pay ? h('b', null, pay) : null) : null,
      bc.el,
      btn(p?.final ? 'PLAY THE FINAL ▶' : p ? 'PLAY THE SEMI ▶' : 'PLAY ▶', () => play({ kind: 'league', teams: [save.crew, opp], arena: ar, diff, hard, qLen: LEAGUE_QLEN, street: false, bet, odds: odds(), po: p ? (p.final ? 'final' : 'semi') : undefined }), 'pri big'),
    );
  } else {
    // it's done with till Monday: whoever won it, stood there with it on
    const id = champOf(L)!;
    const t = leagueTeam(id);
    const f = L.po!.final!;
    const [w, l] = f.s![0] > f.s![1] ? f.s! : [f.s![1], f.s![0]];
    const beat = leagueTeam(L.ids[f.a === wonBy(f) ? f.b : f.a]);
    const ar = tonight(arenaById(save.last.arena));
    won = id === 'mine';
    const m = won ? cupStage('lift', { lvl: L.div, belt: true, holders: [], left: -0.2, up: true }) : (standOn(t, topMan(t), 'win', ar, -0.2), null);
    head = h(
      'div',
      { class: 'lgnext' },
      h('small', null, `${DIVS[L.div]} CHAMPIONS`),
      h('h2', { class: t.name.length > 14 ? 'long' : '' }, t.name),
      won ? null : h('p', null, `${w}–${l} over ${beat.name} in the final. They’ll be back in with you ${days === 1 ? 'tomorrow' : 'on Monday'}, wearing it.`),
    );
    const n = L.cups?.[L.div] || 1;
    // nothing more to play here this week: whatever's next on the home screen's next here too
    const next = nextThing();
    foot = h(
      'div',
      { class: 'lgfoot' },
      m ? btn('TEAM PHOTO', () => void takePhoto(m, save.crew, L.div, n > 1 ? `${n} TIMES AND COUNTING` : 'THE FIRST OF MANY', true), '') : null,
      btn(`${next.title} ▶`, next.go, 'pri', next.tag.toLowerCase()),
    );
  }
  const left = h('div', { class: 'lgleft' });
  const legend = h('p', { class: 'note legend' }, h('span', { class: 'cutk' }, `Top ${CUT} play off for the belt`), top ? h('span', { class: 'upk' }, `top ${UP} go up`) : null, L.div > 0 ? h('span', { class: 'dnk' }, 'bottom 2 down') : null);
  if (L.po) {
    const run = poRun(L);
    const paid = ` The table pays out ${days === 1 ? 'tonight' : 'Sunday night'}.`;
    const tabs = seg([['PLAYOFFS', 'po'], ['TABLE', 'table']] as [string, string][], 'po', (t) => fill(t));
    tabs.classList.add('lgtab');
    const fill = (t: string) => {
      left.classList.toggle('po', t === 'po');
      left.replaceChildren(
        tabs,
        ...(t === 'po'
          ? [
              poBracket(L),
              h('p', { class: 'note' }, p ? (p.final ? 'One game. The belt, a legend bag and the cash go to whoever wins it, and it takes you up a division if you’re not going already.' : 'Win and you’re in the final. The other semi’s played while you play yours.') : run === 0 ? `You finished ${ordinal(pos + 1).toLowerCase()}: outside the four. They played it without you.${paid}` : run === 1 ? `Out in the semi. Top four again next week and it’s all to play for.${paid}` : run === 2 ? `One game short. They know you’re coming now.${paid}` : `Two games, two wins. It’s yours till somebody takes it off you, and ${days === 1 ? 'tomorrow' : 'on Monday'} they all get a go.`),
            ]
          : [table, prizes]),
      );
    };
    fill('po');
  } else left.replaceChildren(table, legend, prizes, lastRound(L));
  mount(
    scr(
      'live lgx' + (L.po ? ' pox' : '') + (won ? ' won' : ''),
      topBar(['LEAGUE', h('small', null, `${DIVS[L.div]} · ${days === 1 ? 'last day' : `${days} days left`}`)], mainMenu, h('div', { class: 'grow' }), rankBadge(save.rep), h('div', { class: 'cash' }, `$${save.cash}`)),
      left,
      head,
      foot,
    ),
  );
  if (won) audio.play('cheer', { vol: 0.6 });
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
