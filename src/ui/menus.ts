// Title, main menu, quick-game setup, the Street Circuit ladder, help, settings.
import { bagChip } from './bag';
import { dropChip } from './drop';
import { nextUp, runLine, runScreen } from './run';
import { partyCard } from './party';
import { cupLine, cupScreen } from './cup';
import { myTie } from '../cup';
import { clutchLine, clutchScreen } from './clutch';
import { dareModal, rapidLine, rapidScreen } from './rapid';
import { passScreen, passStrip } from './pass';
import { bannerSlot } from '../ads';
import { TEAMS, overall, shortName, teamOverall } from '../data/teams';
import { ARENAS, Arena, arenaById } from '../game/arenas';
import { audio } from '../game/audio';
import { GfxMode, portrait, setGfx } from '../game/render';
import { defaultServer } from '../game/net';
import type { TeamDef } from '../sim/types';
import type { RapidDare } from '../rapid';
import { MATCHDAY, betOdds, dayKey, titles } from '../league';
import { Challenge, TRAIT_MAX, challenge, rapidDare, rapidToday, takeRapidDare, claimDaily, dailyOpen, trophyCount, joinCode, takeChallenge, takeJoinCode, currentLeague, dropEscrow, levelUps, movesDone, nemesis, paybackFor, persist, raidOn, refreshBounties, resetSave, starTotal, runStart, save, takeSeasonEnd } from '../store';
import { crewScreen } from './crew';
import { btn, cut, h, ico, modal, mount, picker, roll, scr, seg, sting, toast, topBar } from './dom';
import { DIFFS, beginSchool, challengeModal, cityStage, heroShow, heroStage, play, startDemo } from './game';
import { type City, getCity } from '../game/city3';
import { circuitLine, circuitScreen, looks } from './citymap';
import { leagueLine, leagueScreen } from './league';
import { playSetup } from './quick';
import { canInstall, install, installNudge } from './install';
import { joinFromLink, onlineDirect, onlineScreen } from './online';
import { trophyScreen } from './stickers';
import { playbook } from './playbook';
import { careerOf } from '../career';
import { cardScreen, whoScreen } from './you';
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

/** However long it takes to get here, up to a point. */
const cityIn = (ms: number) => Promise.race([getCity(), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export function titleScreen() {
  const j0 = joinCode;
  const el = scr(
    'title',
    h('div', { class: 'tcover' }),
    h('div', { class: 'logo' }, h('div', { class: 'l1' }, 'CONCRETE'), h('div', { class: 'l2' }, 'LAX'), h('div', { class: 'tag' }, 'box lacrosse. no mercy.')),
    h('div', { class: 'tap' }, j0 ? `TAP TO JOIN ROOM ${j0}` : challenge || rapidDare ? `TAP TO TAKE ${(challenge || rapidDare)!.n}'S CHALLENGE` : 'TAP TO START'),
  );
  let city: City | null = null;
  let gone = false;
  // the whole city across the water, if it's here in time; a game on some floor of it if it isn't
  void cityIn(4500).then(() => {
    if (gone) return;
    city = cityStage(looks());
    if (city) {
      const p = city.title();
      city.fly({ ...p, d: p.d * 1.3, el: p.el + 0.13 }, 0);
      city.fly(p, 4);
    } else startDemo();
    requestAnimationFrame(() => el.classList.add('up'));
  });
  el.addEventListener(
    'pointerdown',
    () => {
      gone = true;
      audio.unlock();
      applyAudioSettings();
      audio.music('menu');
      audio.play('bighit', { vol: 0.6 });
      if (window.matchMedia('(pointer: coarse)').matches) goFull();
      const j = takeJoinCode();
      // a friend's "beat my score" link: the menu puts it in front of them once it's up
      pendingCh = takeChallenge();
      pendingRf = takeRapidDare();
      if (j) return joinFromLink(j);
      if (!city) return mainMenu();
      // down over the rooftops, onto the rink where it all starts
      el.classList.add('go');
      city.fly(city.dive(0), 1.15);
      audio.play('whiff', { vol: 0.7, rate: 0.7 });
      setTimeout(() => el.isConnected && cut(() => mainMenu(ARENAS[0])), 880);
    },
    { once: true },
  );
  mount(el);
}

let pendingCh: Challenge | null = null;
let pendingRf: RapidDare | null = null;

/** Show a challenge that came in on the link, once. */
function showChallenge() {
  const c = pendingCh;
  const d = pendingRf;
  pendingCh = pendingRf = null;
  if (c) challengeModal(c);
  else if (d) dareModal(d);
}

export function allTeams(): TeamDef[] {
  return [save.crew, ...TEAMS];
}

/** What the bank said the last time you were here: it counts up from there. */
let seenCash = -1;

export function mainMenu(floor?: Arena) {
  if (!save.seenIntro) {
    // day one of the streak is banked quietly; the daily card shows from tomorrow
    claimDaily();
    return beginSchool(() => whoScreen(firstGame));
  }
  const best = heroStage(floor);
  refreshBounties();
  currentLeague();
  // a game that never finished takes its bet with it
  const lost = save.escrow ? dropEscrow() : 0;
  const st = save.stats;
  const c = save.crew;
  const star = c.roster[best];
  const next = nextThing();
  const cashEl = h('div', { class: 'hstat cash' }, `$${save.cash}`);
  if (seenCash >= 0 && save.cash > seenCash) roll(cashEl, seenCash, save.cash, 450, 900);
  seenCash = save.cash;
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
      cashEl,
      iconBtn('trophy', 'Stickers', trophyScreen, `${trophyCount()}`),
      iconBtn('book', 'Playbook', () => playbook(), save.stats.games >= 1 && !movesDone() ? '!' : ''),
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
        'div',
        { class: 'hhero' },
        h('button', { class: 'htap', 'aria-label': 'Show off', onclick: () => (audio.unlock(), audio.play('cheer', { vol: 0.5 }), heroShow()) }),
        h(
          'button',
          { class: 'plate', onclick: () => (audio.unlock(), audio.play('confirm'), save.made ? cardScreen(mainMenu, best, () => whoScreen(mainMenu, false)) : whoScreen(mainMenu, false)) },
          h('em', null, `#${star.num}`),
          h('b', null, shortName(star.name).toUpperCase()),
          h('small', null, save.made ? `${overall(star)} OVR · ${careerOf(star).g} GOAL${careerOf(star).g === 1 ? '' : 'S'}` : 'IS THIS YOU? ✎'),
        ),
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
      tile('stays', 'WINNER STAYS', runLine(), () => sting(runScreen), dailyOpen() && save.run ? 'DAILY' : ''),
      leagueBtn(),
      tile('circuit', 'CIRCUIT', circuitLine()[0], () => sting(() => circuitScreen(), '#2f7dff'), circuitLine()[1]),
      tile('rapid', 'RAPID FIRE', rapidLine(), () => sting(rapidScreen, '#ff4a3a'), rapidToday().played ? '' : 'TODAY'),
      clutchBtn(),
      tile('cup', 'CUP', cupLine(), cupScreen, save.cup && myTie(save.cup) ? 'YOUR TIE' : ''),
      onlineBtn(),
      crewBtn(),
    ),
  );
  mount(el);
  if (pendingCh || pendingRf) {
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
  el.append(ico(icon), h('b', null, name), h('small', null, sub));
  if (pip) el.append(h('i', { class: 'pip' }, pip));
  return el;
}

function iconBtn(icon: string, title: string, go: () => void, n = '') {
  const el = h('button', { class: 'iconbtn', title, 'aria-label': title, onclick: () => (audio.unlock(), audio.play('click'), go()) });
  el.append(ico(icon));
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
    return { tag: `${cur.day ? 'DAILY RUN' : 'WINNER STAYS'} · ${cur.n} STRAIGHT`, title: king ? 'THE KING IS NEXT' : `GAME ${cur.n + 1}`, sub: 'First to five. Keep the floor', go: () => sting(nextUp), cls: king ? 'gold' : '' };
  }
  const L = save.league;
  if (R && R.runs > 0 && dailyOpen()) return { tag: 'TODAY ONLY · ONE GO', title: 'DAILY RUN', sub: R.dailyBest ? `Your best daily: ${R.dailyBest} straight` : 'Same crews and perks for everyone', go: () => (runStart(true), sting(nextUp)), cls: 'warn' };
  if (save.cup && myTie(save.cup)) return { tag: 'THE CUP', title: 'YOUR TIE IS UP', sub: cupLine(), go: cupScreen, cls: 'gold' };
  if (L && L.played > 0 && L.played < L.rounds.length && L.day !== dayKey()) return { tag: `MATCHDAY · +$${MATCHDAY}`, title: 'LEAGUE GAME', sub: leagueLine(), go: leagueScreen };
  const w = R && R.runs > 0 && raidOn();
  if (w) return { tag: 'TONIGHT ONLY', title: 'TURF WAR', sub: `The ${TEAMS[w.i].name.replace(/^The /, '')} want ${TEAMS[w.i].hood === 'Everywhere' ? 'the city' : TEAMS[w.i].hood} back`, go: () => sting(() => circuitScreen({ at: w.i }), '#d9281c'), cls: 'warn' };
  return { tag: 'WIN AND STAY ON', title: 'START A RUN', sub: R?.best ? `Best run: ${R.best} straight` : 'First to five. Win and stay on', go: () => (runStart(), sting(nextUp)) };
}

/** The league tile, lit up when today's matchday bonus is still on the table. */
function leagueBtn() {
  const L = save.league;
  return tile('league', 'LEAGUE', leagueLine(), leagueScreen, L && L.played < L.rounds.length && L.day !== dayKey() ? `+$${MATCHDAY}` : '');
}

/** Clutch Moments, flagged until the first one is played. */
function clutchBtn() {
  return tile('clutch', 'CLUTCH', clutchLine(), () => clutchScreen(), !save.clutch && save.stats.games >= 1 ? 'NEW' : '');
}

/** My Crew, flagged once a signature trait is affordable and there's room for one. */
function crewBtn() {
  const n = save.crew.roster.filter((p) => p.trait).length;
  const ready = save.stats.games >= 1 && n < TRAIT_MAX && save.cash >= 300 + n * 200;
  const up = levelUps().length;
  return tile('crew', 'MY CREW', `${teamOverall(save.crew)} OVR${save.bench.length ? ` · ${save.bench.length} benched` : ''}`, crewScreen, up ? 'LEVEL UP' : ready ? 'TRAIT' : '');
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

/** A new player's first game: the easiest crew, Rookie, short quarters, on the home floor. */
/** Out of the drills and straight into something real: a run, one game at a time. */
function firstGame() {
  // came in on a friend's challenge: that first
  if (pendingCh) return mainMenu();
  runStart();
  nextUp();
}

/** A crew's lead player, in kit, inside a picker. */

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
