// Title, main menu, quick-game setup, the Street Circuit ladder, help, settings.
import { bagChip } from './bag';
import { dropChip } from './drop';
import { nextUp, runLine, runScreen } from './run';
import { partyCard } from './party';
import { cupLine, cupScreen } from './cup';
import { myTie } from '../cup';
import { clutchLine, clutchScreen } from './clutch';
import { passScreen, passStrip } from './pass';
import { bannerSlot } from '../ads';
import { TEAMS, overall, shortName, teamOverall } from '../data/teams';
import { ARENAS, Arena, arenaById } from '../game/arenas';
import { audio } from '../game/audio';
import { GfxMode, portrait, setGfx } from '../game/render';
import { defaultServer } from '../game/net';
import type { TeamDef } from '../sim/types';
import { MATCHDAY, betOdds, dayKey, titles } from '../league';
import { Challenge, TRAIT_MAX, challenge, claimDaily, dailyOpen, trophyCount, joinCode, takeChallenge, takeJoinCode, currentLeague, dropEscrow, nemesis, paybackFor, persist, refreshBounties, resetSave, runStart, save, takeSeasonEnd } from '../store';
import { crewScreen } from './crew';
import { btn, h, modal, mount, picker, scr, seg, toast, topBar } from './dom';
import { DIFFS, beginSchool, challengeModal, heroShow, heroStage, play, startDemo } from './game';
import { ICON } from '../data/icons';
import { leagueLine, leagueScreen } from './league';
import { canInstall, install, installNudge } from './install';
import { joinFromLink, onlineDirect, onlineScreen } from './online';
import { TROPHIES } from '../trophies';
import { betPicker, dailyCard, rankBadge, repBar, seasonCard } from './rank';

export function applyAudioSettings() {
  const s = save.settings;
  audio.vol.sfx = s.sfx;
  audio.vol.music = s.music;
  audio.vol.voice = s.voice;
  audio.applyVol();
}

function goFull() {
  const el: any = document.documentElement;
  try {
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
    Promise.resolve(p)
      .then(() => (screen.orientation as any)?.lock?.('landscape'))
      .catch(() => {});
  } catch {
    /* desktop or unsupported */
  }
}

export function titleScreen() {
  startDemo();
  const el = scr(
    'title',
    h('div', { class: 'logo' }, h('div', { class: 'l1' }, 'CONCRETE'), h('div', { class: 'l2' }, 'LAX'), h('div', { class: 'tag' }, 'box lacrosse. no mercy.')),
    h('div', { class: 'tap' }, joinCode ? `TAP TO JOIN ROOM ${joinCode}` : challenge ? `TAP TO TAKE ${challenge.n}'S CHALLENGE` : 'TAP TO START'),
  );
  el.addEventListener(
    'pointerdown',
    () => {
      audio.unlock();
      applyAudioSettings();
      audio.music('menu');
      audio.play('bighit', { vol: 0.6 });
      if (window.matchMedia('(pointer: coarse)').matches) goFull();
      const j = takeJoinCode();
      // a friend's "beat my score" link: the menu puts it in front of them once it's up
      pendingCh = takeChallenge();
      if (j) joinFromLink(j);
      else mainMenu();
    },
    { once: true },
  );
  mount(el);
}

let pendingCh: Challenge | null = null;

/** Show a challenge that came in on the link, once. */
function showChallenge() {
  const c = pendingCh;
  pendingCh = null;
  if (c) challengeModal(c);
}

export function allTeams(): TeamDef[] {
  return [save.crew, ...TEAMS];
}

export function mainMenu() {
  if (!save.seenIntro) {
    // day one of the streak is banked quietly; the daily card shows from tomorrow
    claimDaily();
    return beginSchool(firstGame);
  }
  const best = heroStage();
  refreshBounties();
  currentLeague();
  // a game that never finished takes its bet with it
  const lost = save.escrow ? dropEscrow() : 0;
  const st = save.stats;
  const c = save.crew;
  const star = c.roster[best];
  const next = nextThing();
  const el = scr(
    'home',
    h(
      'div',
      { class: 'htop' },
      h('div', { class: 'hlogo' }, h('span', null, 'CONCRETE'), h('b', null, 'LAX')),
      h('div', { class: 'grow' }),
      repBar(save.rep, true),
      titles(save.league) ? h('div', { class: 'hstat ttl', title: 'League titles' }, `★${titles(save.league)}`) : null,
      st.streak > 1 ? h('div', { class: 'hstat hot' }, h('small', null, 'STREAK'), `${st.streak}W`) : null,
      h('div', { class: 'hstat cash' }, `$${save.cash}`),
      iconBtn('trophy', 'Trophies', trophyScreen, `${trophyCount()}`),
      iconBtn('help', 'How to play', howTo),
      iconBtn('gear', 'Settings', settingsScreen),
    ),
    h(
      'div',
      { class: 'hmid' },
      h(
        'div',
        { class: 'hleft menu' },
        h(
          'button',
          { class: 'nextup-card ' + (next.cls || ''), onclick: () => (audio.unlock(), audio.play('confirm'), next.go()) },
          h('small', null, next.tag),
          h('b', { class: next.title.length > 11 ? 'long' : '' }, next.title),
          h('span', null, next.sub),
          h('i', { class: 'go' }, '▶'),
        ),
        partyCard(),
        btn('QUICK GAME', playSetup, 'qg', 'any crew, any floor'),
      ),
      h(
        'button',
        { class: 'hhero', title: 'Tap him', onclick: () => (audio.unlock(), audio.play('cheer', { vol: 0.5 }), heroShow()) },
        h('span', { class: 'plate' }, h('em', null, `#${star.num}`), h('b', null, shortName(star.name).toUpperCase()), h('small', null, `${overall(star)} OVR · ${c.name}`)),
      ),
      h(
        'div',
        { class: 'hright' },
        h('div', { class: 'chips' }, dropChip(mainMenu), bagChip(mainMenu)),
        passStrip(() => passScreen(mainMenu)),
        h(
          'div',
          { class: 'panel hb' },
          h('h3', null, 'BOUNTIES', h('em', null, `${save.bounties.list.filter((b) => b.done).length}/${save.bounties.list.length}`)),
          save.bounties.list.map((b) =>
            h(
              'div',
              { class: 'bounty' + (b.done ? ' done' : '') },
              h('em', null, b.done ? 'PAID' : `$${b.reward}`),
              b.text,
              h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (b.prog / b.goal) * 100)}%` })),
            ),
          ),
        ),
        nemesisRow(),
        bannerSlot(),
      ),
    ),
    h(
      'div',
      { class: 'tiles' },
      tile('stays', 'WINNER STAYS', runLine(), runScreen, dailyOpen() && save.run ? 'DAILY' : ''),
      leagueBtn(),
      tile('circuit', 'CIRCUIT', `${save.circuit}/${TEAMS.length} crews beaten`, circuitScreen),
      clutchBtn(),
      tile('cup', 'CUP', cupLine(), cupScreen, save.cup && myTie(save.cup) ? 'YOUR TIE' : ''),
      onlineBtn(),
      crewBtn(),
    ),
  );
  mount(el);
  if (pendingCh) {
    // came in on a friend's challenge: that first, the daily card can wait for the next trip here
    if (lost) toast(`$${lost} BET LOST: THAT GAME NEVER FINISHED`);
    return showChallenge();
  }
  // once a day: the streak reward, then last season's result if the week has turned
  const season = () => {
    const e = takeSeasonEnd();
    if (e) seasonCard(e, mainMenu);
  };
  const d = claimDaily();
  if (d) dailyCard(d, () => (save.league?.done ? season() : mainMenu()));
  else if (save.league?.done) season();
  else if (st.games >= 3 && !save.askedInstall && canInstall()) {
    // once, after a few games: put it on the home screen
    save.askedInstall = true;
    persist();
    installNudge();
  }
  if (lost) toast(`$${lost} BET LOST: THAT GAME NEVER FINISHED`);
}

/** One mode on the home screen: icon, name, where you're up to, and a flag when something's waiting. */
function tile(icon: string, name: string, sub: string, go: () => void, pip = '', cls = '') {
  const el = h('button', { class: 'tile ' + cls + (pip ? ' lit' : ''), onclick: () => (audio.unlock(), audio.play('click'), go()) });
  el.append(svg(icon), h('b', null, name), h('small', null, sub));
  if (pip) el.append(h('i', { class: 'pip' }, pip));
  return el;
}

function svg(icon: string) {
  const el = h('span', { class: 'ic' });
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[icon]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}

function iconBtn(icon: string, title: string, go: () => void, n = '') {
  const el = h('button', { class: 'iconbtn', title, 'aria-label': title, onclick: () => (audio.unlock(), audio.play('click'), go()) });
  el.append(svg(icon));
  if (n && n !== '0') el.append(h('em', null, n));
  return el;
}

interface Next {
  tag: string;
  title: string;
  sub: string;
  go: () => void;
  cls?: string;
}

/** The one thing to do next: whatever is half done or about to run out, else a fresh run. */
function nextThing(): Next {
  const R = save.run;
  const cur = R?.cur;
  if (cur?.down) return { tag: 'WINNER STAYS', title: 'NOT DONE?', sub: `${cur.n} straight on the line`, go: runScreen, cls: 'warn' };
  if (cur?.draft) return { tag: `WINNER STAYS · ${cur.n} STRAIGHT`, title: 'TAKE YOUR PERK', sub: 'You won. Pick one of three', go: runScreen };
  if (cur) {
    const king = (cur.n + 1) % 5 === 0;
    return { tag: `${cur.day ? 'DAILY RUN' : 'WINNER STAYS'} · ${cur.n} STRAIGHT`, title: king ? 'THE KING IS NEXT' : `GAME ${cur.n + 1}`, sub: 'First to five. Keep the floor', go: nextUp, cls: king ? 'gold' : '' };
  }
  const L = save.league;
  if (R && R.runs > 0 && dailyOpen()) return { tag: 'TODAY ONLY · ONE GO', title: 'DAILY RUN', sub: R.dailyBest ? `Your best daily: ${R.dailyBest} straight` : 'Same crews and perks for everyone', go: () => (runStart(true), nextUp()), cls: 'warn' };
  if (save.cup && myTie(save.cup)) return { tag: 'THE CUP', title: 'YOUR TIE IS UP', sub: cupLine(), go: cupScreen, cls: 'gold' };
  if (L && L.played > 0 && L.played < L.rounds.length && L.day !== dayKey()) return { tag: `MATCHDAY · +$${MATCHDAY}`, title: 'LEAGUE GAME', sub: leagueLine(), go: leagueScreen };
  return { tag: 'WIN AND STAY ON', title: 'START A RUN', sub: R?.best ? `Best run: ${R.best} straight` : 'First to five. Draft a perk. Repeat', go: () => (runStart(), nextUp()) };
}

/** The league tile, lit up when today's matchday bonus is still on the table. */
function leagueBtn() {
  const L = save.league;
  return tile('league', 'LEAGUE', leagueLine(), leagueScreen, L && L.played < L.rounds.length && L.day !== dayKey() ? `+$${MATCHDAY}` : '');
}

/** Clutch Moments, flagged until the first one is played. */
function clutchBtn() {
  return tile('clutch', 'CLUTCH', clutchLine(), clutchScreen, !save.clutch && save.stats.games >= 1 ? 'NEW' : '');
}

/** My Crew, flagged once a signature trait is affordable and there's room for one. */
function crewBtn() {
  const n = save.crew.roster.filter((p) => p.trait).length;
  const ready = save.stats.games >= 1 && n < TRAIT_MAX && save.cash >= 300 + n * 200;
  return tile('crew', 'MY CREW', `${teamOverall(save.crew)} OVR · ${ready ? 'teach a trait' : 'build your squad'}`, crewScreen, ready ? 'TRAIT' : '');
}

/** Online, flagged when a friend's link is waiting to be picked up. */
function onlineBtn() {
  return tile('online', 'ONLINE', save.invitedBy ? 'a friend sent you a link' : onlineDirect() ? 'quick match · friends' : 'friends · ladder', onlineScreen, save.invitedBy ? 'FRIEND' : '');
}

/** The crew that owns you: one tap sets up the payback game. */
function nemesisRow() {
  const n = nemesis();
  const t = n && TEAMS.find((x) => x.id === n.key);
  if (!n || !t) return null;
  return h(
    'button',
    {
      class: 'nemesis',
      onclick: () => {
        audio.play('click');
        save.last.opp = t.id;
        if (save.last.team === t.id) save.last.team = 'mine';
        persist();
        playSetup();
      },
    },
    h('span', { class: 'sw', style: `background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)` }),
    h('span', { class: 'grow' }, h('small', null, 'NEMESIS'), t.name, h('b', null, ` ${n.l}–${n.w}`)),
    h('em', null, h('small', null, 'PAYBACK'), `+$${paybackFor(n.key)}`),
  );
}

export function arenaUnlocked(a: Arena) {
  return a.stage === 0 || save.circuit > a.stage;
}

function teamCard(t: TeamDef): HTMLDivElement {
  return h(
    'div',
    { class: 'teamcard' },
    h('div', { class: 'stripe', style: `background:${t.c1}` }),
    h('div', { class: 'stripe2', style: `background:${t.c2}` }),
    h('div', { class: 'ovr' }, teamOverall(t), h('small', null, 'OVR')),
    h('h2', null, t.name),
    h('p', null, t.hood),
    h('p', null, t.blurb || ''),
  );
}

export function playSetup() {
  startDemo();
  const teams = allTeams();
  const L = save.last;
  let a = Math.max(0, teams.findIndex((t) => t.id === L.team));
  let b = Math.max(0, teams.findIndex((t) => t.id === L.opp));
  if (b === a) b = (a + 1) % teams.length;
  const open = ARENAS.filter(arenaUnlocked);
  let arena = open.find((x) => x.id === L.arena) || open[0];
  const cardA = h('div');
  const cardB = h('div');
  let bet = 0;
  const odds = () => betOdds(L.diff, teamOverall(teams[a]), teamOverall(teams[b]));
  const bp = betPicker(odds, 0, (v) => (bet = v));
  const draw = () => {
    cardA.replaceChildren(teamCard(teams[a]));
    cardB.replaceChildren(teamCard(teams[b]));
    bp.refresh();
  };
  draw();
  const start = () => {
    if (a === b) {
      toast('PICK TWO DIFFERENT CREWS');
      return;
    }
    L.team = teams[a].id;
    L.opp = teams[b].id;
    L.arena = arena.id;
    persist();
    play({ kind: 'quick', teams: [teams[a], teams[b]], arena, diff: L.diff, qLen: L.qlen, street: L.street || !!L.three || !!L.so, three: !!L.three && !L.so, shootout: !!L.so, bet, odds: odds() });
  };
  const el = scr(
    '',
    topBar('PLAY NOW', mainMenu),
    h(
      'div',
      { class: 'body' },
      h(
        'div',
        { class: 'row' },
        h(
          'div',
          { class: 'col grow' },
          h('div', { class: 'lbl' }, 'YOU'),
          picker(teams, a, (t) => [t.name, `${teamOverall(t)} OVR · ${t.hood}`, t.c1, t.c2], (_t, i) => {
            a = i;
            draw();
          }, teamPic),
          cardA,
        ),
        h('div', { class: 'vs' }, 'VS'),
        h(
          'div',
          { class: 'col grow' },
          h('div', { class: 'lbl' }, 'THEM'),
          picker(teams, b, (t) => [t.name, `${teamOverall(t)} OVR · ${t.hood}`, t.c1, t.c2], (_t, i) => {
            b = i;
            draw();
          }, teamPic),
          cardB,
        ),
      ),
      h(
        'div',
        { class: 'row', style: 'margin-top:10px;flex-wrap:wrap' },
        h(
          'div',
          { class: 'col grow', style: 'min-width:220px' },
          h('div', { class: 'lbl' }, 'WHERE'),
          picker(open, open.indexOf(arena), (x) => [x.name, x.sub, x.line, x.floor], (x) => (arena = x)),
          open.length < ARENAS.length ? h('div', { class: 'note tall' }, `${ARENAS.length - open.length} more spots unlock in the Street Circuit.`) : null,
        ),
        h(
          'div',
          { class: 'col grow', style: 'min-width:220px' },
          h('div', { class: 'lbl' }, 'DIFFICULTY'),
          seg(DIFFS.map((d, i) => [d, i] as [string, number]), L.diff, (v) => {
            L.diff = v;
            bp.refresh();
          }),
          h(
            'div',
            { class: 'row' },
            h('div', { class: 'col grow' }, h('div', { class: 'lbl' }, 'QUARTER MINUTES'), seg([['1', 60], ['2', 120], ['3', 180], ['4', 240]] as [string, number][], L.qlen, (v) => (L.qlen = v))),
            h(
              'div',
              { class: 'col grow', title: 'League: penalties and back-court are called. Street: no whistles for hits. 3 ON 3: street rules, three runners a side, and gold balls worth two. SHOOTOUT: just penalty shots, five each, then sudden death.' },
              h('div', { class: 'lbl' }, 'RULES'),
              seg([['LEAGUE', 'league'], ['STREET', 'street'], ['3 ON 3', 'three'], ['SHOOTOUT', 'so']] as [string, string][], L.so ? 'so' : L.three ? 'three' : L.street ? 'street' : 'league', (v) => {
                L.street = v !== 'league';
                L.three = v === 'three';
                L.so = v === 'so';
              }),
            ),
          ),
        ),
      ),
    ),
    h('div', { class: 'foot' }, bp.el, btn('DROP THE BALL', start, 'pri big')),
  );
  mount(el);
}

/** A new player's first game: the easiest crew, Rookie, short quarters, on the home floor. */
/** Out of the drills and straight into something real: a run, one game at a time. */
function firstGame() {
  // came in on a friend's challenge: that first
  if (pendingCh) return mainMenu();
  runStart();
  nextUp();
}

// ---------------------------------------------------------------- circuit

export const STAGE_ARENA = ['lot', 'lot', 'docks', 'frost', 'docks', 'frost', 'subway', 'roof', 'barn', 'roof'];
const STAGE_DIFF = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3];

/** A crew's lead player, in kit, inside a picker. */
const teamPic = (t: TeamDef, cv: HTMLCanvasElement) => portrait(cv, t, 1, false);

export function circuitScreen() {
  startDemo();
  const el = scr(
    '',
    topBar(['STREET CIRCUIT', h('small', null, 'take every block')], mainMenu, h('div', { class: 'cash' }, `$${save.cash}`)),
    h(
      'div',
      { class: 'body' },
      h('p', { class: 'note', style: 'margin:0 0 8px' }, `Beat each crew on their own floor with your crew (${teamOverall(save.crew)} OVR). Every first win pays big, unlocks their spot and lets you poach one of their players.`),
      TEAMS.map((t, i) => {
        const done = i < save.circuit;
        const next = i === save.circuit;
        const ar = arenaById(STAGE_ARENA[i]);
        return h(
          'div',
          {
            class: 'stage' + (done ? ' done' : next ? ' next' : ' locked'),
            onclick: () => {
              audio.play('confirm');
              play({ kind: 'circuit', teams: [save.crew, t], arena: ar, diff: STAGE_DIFF[i], qLen: 120, street: false, stage: i });
            },
          },
          h('div', { class: 'n' }, i + 1),
          h('div', { class: 'sw', style: `background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)` }),
          (() => {
            const cv = h('canvas', { class: 'pt' });
            requestAnimationFrame(() => portrait(cv, t, 1, false));
            return cv;
          })(),
          h('div', { class: 'grow' }, h('h4', null, t.name), h('p', null, `${t.hood} · ${ar.name} · ${DIFFS[STAGE_DIFF[i]]} · ${t.blurb}`)),
          h('div', { class: 'st' }, `${teamOverall(t)} OVR`, h('br'), done ? '✔ BEATEN' : next ? `$${150 + i * 50} + RECRUIT` : 'LOCKED'),
          next ? h('div', { class: 'go' }, 'PLAY ▶') : null,
        );
      }),
      save.circuit >= TEAMS.length ? h('div', { class: 'panel tape' }, h('h3', null, 'YOU RUN THE CITY'), h('p', { class: 'note' }, 'Every crew beaten. Replay any stage for cash, or take it online.')) : null,
    ),
  );
  mount(el);
  el.querySelector('.stage.next')?.scrollIntoView({ block: 'center' });
}

// ---------------------------------------------------------------- help

export function howToBody(): HTMLDivElement {
  const k = (s: string) => h('span', { class: 'key' }, s);
  return h(
    'div',
    { class: 'help' },
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'WITH THE BALL'),
      h(
        'ul',
        null,
        h('li', null, h('b', null, 'PASS'), ' — point the stick at a teammate and tap. The name tag shows who it goes to. ', k('J')),
        h('li', null, h('b', null, 'TAP TO PASS'), ' — or just tap a teammate on the floor and it goes straight to him.'),
        h('li', null, h('b', null, 'SHOOT'), ' — hold to wind up, let go in the green. While you hold, slide your thumb on the button (or steer) to move the aim spot: the goal picture shades what the goalie covers, and the corners he can\'t reach light up green. Beat him to a corner. ', k('K')),
        h('li', null, h('b', null, 'PUMP FAKE'), ' — just tap SHOOT. The goalie bites toward your aim side: then wind up and go the other way.'),
        h('li', null, h('b', null, 'QUICK-STICK'), ' — hold SHOOT while a pass is in the air.'),
        h('li', null, h('b', { style: 'color:#3cf0ff' }, 'DIVE'), ' — run at the net and hold SHOOT at the edge of the crease: you leave your feet. Watch which way the goalie goes, aim where he isn\'t, and let go before you land. A defender set in front of you stuffs it.'),
        h('li', null, h('b', { style: 'color:#3cf0ff' }, 'ALLEY-OOP'), ' — hold SHOOT while a pass is on its way to a man running at the crease. He goes up and gets it.'),
        h('li', null, h('b', null, 'CALL FOR IT'), ' — off the ball, tap PASS and whoever has it sends it to you. Hold SHOOT instead and you\'ll one-time it when it lands.'),
        h('li', null, h('b', null, 'DODGE'), ' — a burst that slips checks. Time it as they swing. ', k('L')),
        h('li', null, h('b', null, 'SPRINT'), ' — push the stick to the edge. Watch the yellow ring. ', k('SHIFT')),
        h('li', null, h('b', null, 'WALL SPIN'), ' — dodge with your back to the boards and you roll off them along the wall, spinning off whoever pinned you.'),
        h('li', null, h('b', null, 'SHIELD'), ' — turn your back on a checker. He has to reach through you, so strips are harder. Wind up facing him and you\'re easy pickings.'),
      ),
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'WITHOUT IT'),
      h(
        'ul',
        null,
        h('li', null, h('b', null, 'SWITCH'), ' — jump to the man nearest the ball. Hold the stick toward a teammate as you tap to pick him instead. ', k('J')),
        h('li', null, h('b', null, 'HANDS OFF'), ' — let go of the stick on defence and your man drifts back to his mark. Grab it again and he\'s all yours.'),
        h('li', null, h('b', null, 'CHECK'), ' — poke the ball loose. Works best on a guy winding up. Swing it as a pass goes by to knock it down. ', k('K')),
        h('li', null, h('b', null, 'HIT'), ' — lunge and flatten him. Into the boards hurts more. ', k('L')),
        h('li', null, h('b', { style: 'color:#3cf0ff' }, 'READ HIM'), ' — when one of theirs is in alone, you\'re the goalie. Wait for the side he shows, then push the stick that way. Call it right and you rob him. Guess early and a good one goes the other way.'),
        h('li', null, h('b', null, 'SCRAPS'), ' — once in a while a big hit gets somebody\'s blood up. Jab, haymaker, block, and lean away from his wind-up to slip it. Win and your GRIT fills.'),
        h('li', null, 'Stand in a passing lane with your man to pick it off.'),
        h('li', null, h('b', null, 'FACE-OFF'), ' — tap any button the instant the whistle goes. Early costs you.'),
      ),
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'GRIT'),
      h('p', null, 'Hits, strips, dodges, saves and goals fill the orange bar under your score. When it is full, tap GRIT ', k('E'), ' and your whole crew goes off for ten seconds: faster, heavier, and nearly unstoppable shooting.'),
      h('p', null, h('b', { style: 'color:#ff3fa4' }, 'STYLE CHAIN'), ' — every different move in one trip up the floor adds a link: break an ankle, spin off the wall, sell a fake, go behind the back, one-time it, take it off them. Score off x2 or more for extra GRIT. x3 is SHOWTIME.'),
      h('p', null, h('b', { style: 'color:#ff2a45' }, 'RAMPAGE'), ' — sit on it. The bar keeps filling, red this time. Two full bars go off as a RAMPAGE: longer, harder, nearly check-proof, and a goal on it empties their meter.'),
      h('p', null, h('b', { style: 'color:#ff8cc8' }, 'DARES'), ' — now and then somebody in the stands bets you can\'t. Do it before the bar runs out for cash and a shot of GRIT. Miss it and you have lost nothing.'),
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'THE RULES (BOX)'),
      h(
        'ul',
        null,
        h('li', null, '5 runners and a goalie a side. Four quarters. Tied after four means sudden death.'),
        h('li', null, h('b', null, '30-second shot clock'), '. A shot off the goalie or the pipe resets it.'),
        h('li', null, h('b', null, '8 seconds'), ' to carry it over centre, and no taking it back once you are in.'),
        h('li', null, h('b', null, 'The crease'), ' belongs to the goalie. Runners can\'t go in.'),
        h('li', null, h('b', null, 'Penalties'), ' (league rules): slashing from behind, boarding, hitting a man who never had the ball. 30 seconds in the box, or until they score.'),
      ),
    ),
  );
}

function howTo() {
  mount(scr('', topBar('HOW TO PLAY', mainMenu, btn('RUN THE DRILLS', () => beginSchool(mainMenu), 'pri sm')), h('div', { class: 'body' }, howToBody())));
}

/** The trophy case: what you've won, what's left and what each pays. */
function trophyScreen() {
  const st = save.stats;
  const career = { games: st.games, goals: st.goals, best: st.best, onW: st.onW };
  const have = save.trophies || {};
  const list = TROPHIES.slice().sort((a, b) => (have[b.id] ? 1 : 0) - (have[a.id] ? 1 : 0));
  mount(
    scr(
      '',
      topBar('TROPHIES', mainMenu, h('div', { class: 'tcount' }, `${trophyCount()} / ${TROPHIES.length}`)),
      h(
        'div',
        { class: 'body' },
        h(
          'div',
          { class: 'tgrid' },
          list.map((t) => {
            const got = !!have[t.id];
            const pr = !got && t.prog ? t.prog(career) : null;
            return h(
              'div',
              { class: 'troph' + (got ? ' got' : '') },
              h('div', { class: 'cup' }, got ? '★' : '☆'),
              h('div', { class: 'grow' }, h('b', null, t.name), h('span', null, t.text), pr ? h('div', { class: 'bar' }, h('i', { style: `width:${(pr[0] / pr[1]) * 100}%` })) : null),
              h('em', null, got ? 'WON' : `$${t.cash}`),
            );
          }),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- settings

export function settingsScreen() {
  const s = save.settings;
  const slider = (key: 'sfx' | 'music' | 'voice' | 'zoom', min: number, max: number) =>
    h('input', {
      type: 'range',
      min,
      max,
      step: 0.05,
      value: s[key],
      oninput: (e: Event) => {
        s[key] = +(e.target as HTMLInputElement).value;
        applyAudioSettings();
        persist();
      },
      onchange: () => {
        if (key === 'voice') audio.say('Buried!', true);
        else if (key !== 'zoom') audio.play('check');
      },
    });
  const tog = (key: 'vibrate' | 'lefty' | 'autoSprint' | 'replays' | 'hints' | 'gameMusic' | 'fights' | 'broadcast') => {
    const el = seg([['ON', true], ['OFF', false]] as [string, boolean][], s[key], (v) => {
      s[key] = v;
      persist();
    });
    el.classList.add('tog');
    return el;
  };
  const server = h('input', { type: 'text', value: s.server, placeholder: defaultServer() || 'wss://your-server.example.com', onchange: (e: Event) => {
    s.server = (e.target as HTMLInputElement).value.trim();
    persist();
  } });
  const el = scr(
    '',
    topBar('SETTINGS', mainMenu),
    h(
      'div',
      { class: 'body' },
      h(
        'div',
        { class: 'row', style: 'flex-wrap:wrap' },
        h(
          'div',
          { class: 'panel grow', style: 'min-width:260px' },
          h('h3', null, 'SOUND'),
          h('div', { class: 'set' }, h('label', null, 'Effects'), slider('sfx', 0, 1), h('label', null, 'Music'), slider('music', 0, 1), h('label', null, 'Announcer'), slider('voice', 0, 1), h('label', null, 'Game music'), tog('gameMusic'), h('label', null, 'Vibration'), tog('vibrate')),
        ),
        h(
          'div',
          { class: 'panel grow', style: 'min-width:260px' },
          h('h3', null, 'GAMEPLAY'),
          h(
            'div',
            { class: 'set' },
            h('label', null, 'Camera zoom'),
            slider('zoom', 0.8, 1.3),
            h('label', null, '3D camera'),
            tog('broadcast'),
            h('label', null, 'Graphics'),
            seg([['AUTO', 'auto'], ['BEST', 'high'], ['SMOOTH', 'smooth']] as [string, GfxMode][], s.gfx, (v) => {
              s.gfx = v;
              setGfx(v, true);
              persist();
            }),
            h('label', null, 'Left-handed layout'),
            tog('lefty'),
            h('label', null, 'Sprint at stick edge'),
            tog('autoSprint'),
            h('label', null, 'Goal replays'),
            tog('replays'),
            h('label', null, 'Hints'),
            tog('hints'),
            h('label', null, 'Fights (solo games)'),
            tog('fights'),
          ),
        ),
        h(
          'div',
          { class: 'panel grow', style: 'min-width:260px' },
          h('h3', null, 'ONLINE SERVER'),
          h('p', { class: 'note' }, 'Address of the matchmaking server (see ONLINE.md in the repo). Leave blank to use the one the app was built with.'),
          server,
          h(
            'div',
            { class: 'foot', style: 'justify-content:flex-start;margin-top:10px' },
            btn('FULL SCREEN', goFull, 'sm'),
            canInstall() ? btn('GET THE APP', install, 'sm') : null,
            btn(
              'ERASE SAVE',
              () =>
                modal('ERASE EVERYTHING?', [h('p', null, 'Your crew, cash and circuit progress will be gone for good.')], [
                  ['KEEP IT', () => {}, 'pri'],
                  [
                    'ERASE',
                    () => {
                      resetSave();
                      applyAudioSettings();
                      mainMenu();
                    },
                    'red',
                  ],
                ]),
              'sm red',
            ),
          ),
        ),
      ),
    ),
  );
  mount(el);
}
