// Title, main menu, quick-game setup, the Street Circuit ladder, help, settings.
import { bagChip } from './bag';
import { dropChip } from './drop';
import { nextUp, runLine, runScreen } from './run';
import { partyCard } from './party';
import { cupLine, cupScreen, cupTile } from './cup';
import { myTie } from '../cup';
import { clutchLine } from './clutch';
import { dareModal, rapidLine } from './rapid';
import { roundScreen } from './round';
import { barrageDareModal, barrageLine } from './barrage';
import { passStrip } from './pass';
import { bannerSlot, readyAds } from '../ads';
import { blown } from '../fit';
import { TEAMS, overall, shortName, teamOverall } from '../data/teams';
import { ARENAS, Arena } from '../game/arenas';
import { audio } from '../game/audio';
import type { TeamDef } from '../sim/types';
import type { RapidDare } from '../rapid';
import type { BarrageDare } from '../barrage';
import type { Place } from '../links';
import { DIVS, MATCHDAY, beltOf, dayKey, daysLeft, myPlayoff, titles } from '../league';
import { Challenge, TRAIT_MAX, openNow, challenge, rapidDare, rapidToday, sixToday, takeRapidDare, barrageDare, barrageToday, takeBarrageDare, claimDaily, dailyOpen, goTo, owedSix, sixIn, takeSixIn, trophyCount, joinCode, takeChallenge, takeCutShort, takeGo, takeJoinCode, currentLeague, dropEscrow, levelUps, movesDone, nemesis, paybackFor, persist, raidOn, refreshBounties, runStart, save, takeSeasonEnd } from '../store';
import { crewScreen } from './crew';
import { btn, cut, h, ico, modal, mount, roll, root, scr, sting, toast, touch, TAP } from './dom';
import { beginSchool, challengeModal, cityStage, heroJolt, heroShow, heroStage, inGame, pauseGame, startDemo } from './game';
import { type City, getCity } from '../game/city3';
import { circuitLine, circuitScreen, looks } from './citymap';
import { leagueLine, leagueScreen, leagueTeam } from './league';
import { playSetup } from './quick';
import { canInstall, installNudge } from './install';
import { postBoards } from './boards';
import { joinFromLink, onlineDirect, onlineScreen } from './online';
import { trophyScreen } from './stickers';
import { playbook } from './playbook';
import { careerOf } from '../career';
import { cardScreen, whoScreen } from './you';
import { repBar, seasonCard } from './rank';
import { dayCard } from './day';
import { applySettings, goFull, settingsScreen } from './settings';
import { sixLine } from './six';
import { FELL_OFF, duelIn, duelScreen } from './duel';
import { readMsg } from '../duel';
import { halfDone, threeTile, todayScreen, trio } from './today';
import { THREE, type ThreeId } from '../three';
import { monthCard, monthDue } from './month';
import { newsCard, newsDue } from './news';
import { LOOK_PAY, OPENS, type Open, type OpenId, dueOpen, isOpen, nextOpen, unseen } from '../opens';
import { openCard, shutCard, visit } from './opens';
import { phone } from './ringer';
import { owedPick, poachScreen } from './poach';
import { faceOf, helloFrom } from './says';
import { roughest } from './sky';
import { SKIES, skyName } from '../weather';
import { native } from '../shell';

/** However long it takes to get here, up to a point. */
const cityIn = (ms: number) => Promise.race([getCity(), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export function titleScreen() {
  const j0 = joinCode;
  const six0 = sixIn ? readMsg(sixIn) : null;
  const tap = TAP();
  const el = scr(
    'title',
    h('div', { class: 'tcover' }),
    h('div', { class: 'logo' }, h('div', { class: 'l1' }, 'CONCRETE'), h('div', { class: 'l2' }, 'LAX'), h('div', { class: 'tag' }, 'box lacrosse. no mercy.')),
    h('div', { class: 'tap' }, j0 ? `${tap} TO JOIN ROOM ${j0}` : challenge || rapidDare || barrageDare ? `${tap} TO TAKE ${(challenge || rapidDare || barrageDare)!.n}’S CHALLENGE` : six0 ? `${six0.n}’S GOT SIX SHOTS FOR YOU. ${tap} TO GET IN NET` : goTo && (save.seenIntro || ['barrage', 'six', 'rapid'].includes(goTo)) && OPENS.some((o) => o.id === goTo) ? `${tap} FOR ${OPENS.find((o) => o.id === goTo)!.name}` : touch() ? 'TAP TO START' : 'PRESS ANY KEY'),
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
  const key = (e: KeyboardEvent) => !e.ctrlKey && !e.metaKey && !e.altKey && !/^(Tab|Shift|Control|Alt|Meta|Escape|F\d+)$/.test(e.key) && start();
  const start = () => {
    el.removeEventListener('pointerdown', start);
    window.removeEventListener('keydown', key);
    if (gone) return;
    gone = inside = true;
    audio.unlock();
    applySettings();
    audio.music('menu');
    audio.play('bighit', { vol: 0.6 });
    // (not on a tablet: a browser lays a full screen out its own way, and it'd all come out small again)
    if (touch() && blown() === 1) goFull();
    const j = takeJoinCode();
    if (j) return joinFromLink(j);
    if (!city) return mainMenu();
    // down over the rooftops, onto the rink where it all starts
    el.classList.add('go');
    city.fly(city.dive(0), 1.15);
    audio.play('whiff', { vol: 0.7, rate: 0.7 });
    setTimeout(() => el.isConnected && cut(() => mainMenu(ARENAS[0])), 880);
  };
  el.addEventListener('pointerdown', start);
  window.addEventListener('keydown', key);
  // the logo's been up since the page opened (index.html). It's in the same place here, so it doesn't come in twice
  const boot = document.getElementById('boot');
  if (boot && !native()) el.classList.add('still');
  mount(el);
  if (!boot) return;
  // (and a tap's for what's under it, from now. Its line's where TAP TO START is)
  boot.style.pointerEvents = 'none';
  boot.querySelector('i')?.setAttribute('hidden', '');
  requestAnimationFrame(() => (boot.style.opacity = '0'));
  setTimeout(() => boot.parentNode?.removeChild(boot), 340);
}

/** Where a link said to go. If it hadn't opened up for them yet, it has now: it's what they came for. */
function follow(p: Place) {
  const o = OPENS.find((q) => q.id === p);
  if (o) return openNow(o.id), visit(o.id);
  if (p === 'stays') return sting(runScreen);
  if (p === 'online') return onlineScreen();
  if (p === 'crew') return crewScreen();
  if (p === 'round') return roundScreen(undefined, mainMenu);
  if (p === 'duel') return sting(() => duelScreen(mainMenu), '#35e0ff');
  if (p === 'today') return THREE.forEach((id) => isOpen(save.modes, id) || openNow(id)), sting(todayScreen, '#ffb02a');
  playSetup();
}

/** They're past the title. */
let inside = false;
/** A link's turned up with the game already going (only the app gets those): there now, or once this game's done. */
export function arrived() {
  // still on the title: one tap and they're there anyway. (And the first lesson's not to be walked out of)
  if (!inside || !save.seenIntro) return;
  if (inGame()) return pauseGame(), toast('WHEN THIS ONE’S DONE: IT’S WAITING AT HOME');
  const j = takeJoinCode();
  if (j) return joinFromLink(j);
  mainMenu();
}

// (left open overnight, as a phone does: it's another day, and there's something on the front page for it)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && save.daily.day !== dayKey() && root.querySelector('.scr.home') && !root.querySelector('.over')) mainMenu();
});

/** A friend's link with a piece missing. */
const fellOff = (then = () => {}) => void modal(FELL_OFF[0], [h('p', null, FELL_OFF[1])], [['OK', then, 'pri']]);

/** The first time on this phone. What they came for goes first, with as much of the lesson in front of it as it wants: none of it, if
 *  it's all in one thumb; how to shoot and pass, for sixty seconds of that; all of it for a game. The rest comes after, and so does who
 *  they are. */
function newHere(floor?: Arena) {
  save.made ||= false;
  // day one of the streak is banked quietly; the daily card shows from tomorrow
  claimDaily();
  const sent = (show: (no: () => void) => void) => {
    heroStage(floor);
    mount(scr('live'));
    show(mainMenu);
  };
  if (takeCutShort()) return sent(fellOff);
  const shoot = ['SHOOT', 'PASS'];
  const net = takeBarrageDare();
  if (net) return sent((no) => barrageDareModal(net, no));
  const sixty = takeRapidDare();
  if (sixty) return beginSchool(() => sent((no) => dareModal(sixty, no)), shoot, sixty.n);
  if (goTo === 'barrage' || goTo === 'six') return follow(takeGo() as Place);
  if (goTo === 'rapid') return beginSchool(() => follow(takeGo() as Place), shoot);
  if (challenge) return beginSchool(mainMenu, undefined, challenge.n);
  beginSchool(() => whoScreen(firstGame));
}

let pendingCh: Challenge | null = null;
let pendingRf: RapidDare | null = null;
let pendingBg: BarrageDare | null = null;

/** Show a challenge that came in on the link, once. */
function showChallenge() {
  const c = pendingCh;
  const d = pendingRf;
  const b = pendingBg;
  pendingCh = pendingRf = pendingBg = null;
  if (c) challengeModal(c);
  else if (d) dareModal(d);
  else if (b) barrageDareModal(b);
}

export function allTeams(): TeamDef[] {
  return [save.crew, ...TEAMS];
}

/** What the bank said the last time you were here: it counts up from there. */
let seenCash = -1;

export function mainMenu(floor?: Arena) {
  // somebody's sent them six to stop. All that wants is a thumb, so it doesn't wait for anything, the first lesson included
  const six = takeSixIn();
  if (six) return duelIn(six);
  if (!save.seenIntro) return newHere(floor);
  // a friend's "beat my score" link: that goes in front of them once this is up. One that's to a way to play goes straight there
  pendingCh = takeChallenge();
  pendingRf = takeRapidDare();
  pendingBg = takeBarrageDare();
  const to = !pendingCh && !pendingRf && !pendingBg && takeGo();
  if (to) return follow(to);
  if (!pendingCh && !pendingRf && !pendingBg) {
    // (been straight at something a friend sent: who they are is still to come)
    if (save.made === false) return whoScreen(save.stats.games ? mainMenu : firstGame);
    // the first of the month, or the first time they've been in since; then the first time today
    if (monthDue()) return monthCard(() => mainMenu(floor));
    const d = claimDaily();
    if (d) return dayCard(d, () => mainMenu(floor), floor);
  }
  const best = heroStage(floor);
  postBoards();
  readyAds();
  refreshBounties();
  currentLeague();
  // a game that never finished takes its bet with it
  const lost = save.escrow ? dropEscrow() : 0;
  const st = save.stats;
  const c = save.crew;
  const star = c.roster[best];
  const next = nextThing();
  const nem = nemesisRow();
  const row = h('div', { class: 'tiles' });
  const pass = h('div', { class: 'slot' });
  const party = h('div', { class: 'slot' });
  const ring = h('div', { class: 'hring' });
  const has = (id: OpenId) => isOpen(save.modes, id);
  /** Everything that's open, and the one that's next. `just` has only now arrived. */
  const fill = (just?: OpenId) => {
    const T: [string, () => HTMLElement][] = [
      ['stays', () => tile('stays', 'WINNER STAYS', runLine(), () => sting(runScreen), dailyOpen() && save.run ? 'DAILY' : '')],
      ['league', leagueBtn],
      ['circuit', () => tile('circuit', 'CIRCUIT', circuitLine()[0], () => visit('circuit'), circuitLine()[1])],
      ['rapid', () => tile('rapid', 'RAPID FIRE', rapidLine(), () => visit('rapid'), rapidToday().played ? '' : 'TODAY')],
      ['barrage', () => tile('barrage', 'BARRAGE', barrageLine(), () => visit('barrage'), barrageToday().played ? '' : 'TODAY')],
      ['six', () => tile('six', 'SIX DOWN', sixLine(), () => visit('six'), sixToday().over ? '' : sixToday().goes ? 'TODAY' : 'NEW GOALIE')],
      ['three', threeTile],
      ['clutch', clutchBtn],
      ['cup', () => tile('cup', 'CUP', cupTile()[0], () => visit('cup'), cupTile()[1])],
      ['online', onlineBtn],
      ['crew', crewBtn],
    ];
    const gated = (id: string) => OPENS.some((o) => o.id === id);
    // (the three that are new every day are the one tile, once they've all turned up)
    const set = trio();
    const three = (id?: string) => THREE.includes(id as ThreeId);
    const on = T.filter(([id]) => (id === 'three' ? set : !(set && three(id)) && (!gated(id) || has(id as OpenId))));
    const els = on.map(([id, f]) => {
      const e = f();
      if (id === just || (id === 'three' && three(just))) e.classList.add('just');
      if (gated(id) && unseen(save.modes, id as OpenId)) {
        const pip = e.querySelector('.pip') || e.appendChild(h('i', { class: 'pip' }));
        pip.textContent = 'NEW';
        pip.className = 'pip new';
        e.classList.add('lit');
      }
      return e;
    });
    const nx = nextOpen(save.modes, st.games);
    if (nx) els.push(shutTile(nx.o, nx.left));
    // (each as wide as its name wants, and what's left shared out between them. A lot of them, and the pictures go behind)
    row.classList.toggle('many', els.length > 8 || set);
    row.replaceChildren(...els);
    pass.replaceChildren(...(has('pass') ? [passStrip(() => visit('pass'))] : []));
    party.replaceChildren(...(has('party') ? [partyCard(() => visit('party'))] : []));
    ring.replaceChildren(...(has('ring') ? [phone(() => visit('ring'), unseen(save.modes, 'ring'))] : []));
    if (just === 'ring') ring.firstElementChild?.classList.add('just');
    if (just === 'pass') pass.firstElementChild?.classList.add('just');
    if (just === 'party') party.firstElementChild?.classList.add('just');
  };
  fill();
  const rough = roughest(ARENAS.filter(arenaUnlocked));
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
      iconBtn('hands', 'Pass the phone', () => roundScreen(undefined, mainMenu), st.games >= 4 && !save.pals ? '!' : ''),
      iconBtn('trophy', 'Stickers', trophyScreen, `${trophyCount()}`),
      iconBtn('book', 'Playbook', () => playbook(), save.stats.games >= 3 && !movesDone() ? '!' : ''),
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
          h('b', { class: next.title.length > 10 ? 'long' : '' }, next.title),
          h('span', null, next.sub),
          h('i', { class: 'go' }, '▶'),
        ),
        party,
        btn('QUICK GAME', () => playSetup(rough || undefined), 'qg', rough ? `${skyName(rough).toLowerCase()} at ${rough.name} · +${Math.round(SKIES[rough.wx!].pay * 100)}%` : 'any crew, any floor'),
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
          save.league?.belt === 'mine' ? h('small', { class: 'hbelt' }, `HAS THE ${DIVS[beltOf(save.league).div]} BELT`) : null,
          h('small', null, save.made ? `${overall(star)} OVR · ${careerOf(star).g} GOAL${careerOf(star).g === 1 ? '' : 'S'}` : 'IS THIS YOU? ✎'),
        ),
        ring,
      ),
      h(
        'div',
        { class: 'hright' },
        h('div', { class: 'chips' }, dropChip(mainMenu), bagChip(mainMenu)),
        nem,
        pass,
        h(
          'div',
          { class: 'panel hb' },
          h('h3', null, 'BOUNTIES', h('em', null, `${save.bounties.list.filter((b) => b.done).length}/${save.bounties.list.length}`)),
          // (the two nearest, when there's somebody to settle a score with as well)
          (nem ? save.bounties.list.filter((b) => !b.done).sort((a, b) => b.prog / b.goal - a.prog / a.goal).slice(0, 2) : save.bounties.list).map((b) =>
            h(
              'div',
              { class: 'bounty' + (b.done ? ' done' : '') },
              h('em', null, b.done ? 'PAID' : `$${b.reward}`),
              b.text,
              h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (b.prog / b.goal) * 100)}%` })),
            ),
          ),
        ),
        bannerSlot(),
      ),
    ),
    row,
  );
  mount(el);
  if (pendingCh || pendingRf || pendingBg) {
    // came in on a friend's challenge: that first, the daily card can wait for the next trip here
    if (lost) toast(`$${lost} BET LOST: THAT GAME NEVER FINISHED`);
    return showChallenge();
  }
  if (takeCutShort()) return fellOff();
  // last season's result if the week has turned
  const e = save.league?.done ? takeSeasonEnd() : null;
  if (e) seasonCard(e, mainMenu);
  else if (dueOpen(save.modes, st.games)) reveal(el, dueOpen(save.modes, st.games)!, fill);
  else if (newsDue()) newsCard();
  else if (st.games >= 3 && !save.askedInstall && canInstall()) {
    // once, after a few games: put it on the home screen
    save.askedInstall = true;
    persist();
    installNudge();
  }
  if (lost) toast(`$${lost} BET LOST: THAT GAME NEVER FINISHED`);
}

/** The one that opens next: the padlock, what's behind it and how long to go. */
function shutTile(o: Open, left: number) {
  const e = tile('lock', o.name.replace('THE ', ''), left === 1 ? 'one more game' : `in ${left} games`, () => shutCard(o, left, () => nextThing().go()), '', 'shut');
  e.style.setProperty('--rc', o.c);
  return e;
}

/** Something's opened since they were last here. The lock goes, the thing itself lands, and then we say what it is. */
function reveal(el: HTMLElement, o: Open, fill: (just?: OpenId) => void) {
  const at = (ms: number, f: () => void) => setTimeout(() => el.isConnected && !root.querySelector('.over') && f(), ms);
  at(650, () => {
    el.querySelector('.tile.shut')?.classList.add('pop');
    audio.play('post', { vol: 0.8 });
  });
  at(1150, () => {
    openNow(o.id);
    fill(o.id);
    audio.play('bighit');
    audio.buzz([30, 30, 90]);
    heroJolt(0.5, 0.25);
    setTimeout(() => el.isConnected && openCard(o), 850);
  });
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
export function nextThing(): Next {
  const R = save.run;
  const cur = R?.cur;
  if (cur?.down) return { tag: 'WINNER STAYS', title: 'NOT DONE?', sub: `${cur.n} straight on the line`, go: runScreen, cls: 'warn' };
  if (cur?.draft) return { tag: `WINNER STAYS · ${cur.n} STRAIGHT`, title: 'TAKE YOUR PERK', sub: 'You won. Pick one of three', go: runScreen };
  if (cur) {
    const king = (cur.n + 1) % 5 === 0;
    return { tag: `${cur.day ? 'DAILY RUN' : 'WINNER STAYS'} · ${cur.n} STRAIGHT`, title: king ? 'THE KING IS NEXT' : `GAME ${cur.n + 1}`, sub: 'First to five. Keep the floor', go: () => sting(nextUp), cls: king ? 'gold' : '' };
  }
  const pal = owedSix();
  if (pal) return { tag: 'A FRIEND IN NET', title: `${pal.n}’S WAITING`, sub: pal.r ? 'Six of yours, and it’s back to them' : 'There’s six in there to stop', go: () => sting(() => duelScreen(mainMenu), '#35e0ff'), cls: 'warn' };
  const from = owedPick();
  if (from) return { tag: 'YOU TOOK THEIR BLOCK', title: 'PICK YOUR RECRUIT', sub: `One of the ${from.name.replace(/^The /, '')} wants in`, go: () => poachScreen(from, mainMenu), cls: 'gold' };
  const nw = OPENS.find((o) => unseen(save.modes, o.id));
  if (nw) return { tag: `JUST OPENED · +$${LOOK_PAY}`, title: nw.name, sub: 'Come take a look', go: () => visit(nw.id), cls: 'warn' };
  const L = save.league;
  const po = L && myPlayoff(L);
  if (po) {
    const foe = leagueTeam(L.ids[po.g.a || po.g.b]).name;
    return { tag: `${po.final ? 'FOR THE BELT' : 'LEAGUE PLAYOFFS'}${daysLeft() === 1 ? ' · ENDS TONIGHT' : ''}`, title: po.final ? 'THE FINAL' : 'YOUR SEMI', sub: `${foe}. Win or go home`, go: leagueScreen, cls: 'gold' };
  }
  if (R && R.runs > 0 && dailyOpen()) return { tag: 'TODAY ONLY · ONE TRY', title: 'DAILY RUN', sub: R.dailyBest ? `Your best daily: ${R.dailyBest} straight` : 'Same crews and perks for everyone', go: () => (runStart(true), sting(nextUp)), cls: 'warn' };
  if (save.cup && myTie(save.cup)) return { tag: 'THE CUP', title: 'YOU’RE UP NEXT', sub: cupLine(save.cup), go: cupScreen, cls: 'gold' };
  if (L && L.played > 0 && L.played < L.rounds.length && L.day !== dayKey()) return { tag: `GAME DAY · +$${MATCHDAY}`, title: 'LEAGUE GAME', sub: leagueLine(), go: leagueScreen };
  const three = halfDone();
  if (three) return three;
  const w = R && R.runs > 0 && raidOn();
  if (w) return { tag: 'TONIGHT ONLY', title: 'TURF WAR', sub: `The ${TEAMS[w.i].name.replace(/^The /, '')} want ${TEAMS[w.i].hood === 'Everywhere' ? 'the city' : TEAMS[w.i].hood} back`, go: () => sting(() => circuitScreen({ at: w.i }), '#d9281c'), cls: 'warn' };
  return { tag: 'WIN AND STAY ON', title: 'START A RUN', sub: R?.best ? `Best run: ${R.best} straight` : 'First to five. Every win, a new perk', go: () => (runStart(), sting(nextUp)) };
}

/** The league tile, lit up when today's matchday bonus is still on the table. */
function leagueBtn() {
  const L = save.league;
  const po = L && myPlayoff(L);
  // (as much of it as there's room for)
  return tile('league', 'LEAGUE', leagueLine().replace(/ · (week \d+|\d+ left|done)$/, ''), () => visit('league'), po ? (po.final ? 'FINAL' : 'PLAYOFFS') : L && L.played < L.rounds.length && L.day !== dayKey() ? `+$${MATCHDAY}` : '');
}

/** Clutch Moments, flagged until the first one is played. */
function clutchBtn() {
  return tile('clutch', 'CLUTCH', clutchLine(), () => visit('clutch'), !save.clutch && save.stats.games >= 1 ? 'NEW' : '');
}

/** My Crew, flagged once a signature trait is affordable and there's room for one. */
function crewBtn() {
  const n = save.crew.roster.filter((p) => p.trait).length;
  const ready = save.stats.games >= 1 && n < TRAIT_MAX && save.cash >= 300 + n * 200;
  const up = levelUps().length;
  return tile('crew', 'MY CREW', `${teamOverall(save.crew)} OVR`, crewScreen, up ? 'LEVEL UP' : ready ? 'TRAIT' : save.hued || !save.stats.games ? '' : 'COLORS');
}

/** Online, flagged when a friend's link is waiting to be picked up. */
function onlineBtn() {
  return tile('online', 'ONLINE', save.invitedBy ? 'tap to play' : onlineDirect() ? 'play now' : 'the ladder', onlineScreen, save.invitedBy ? 'FRIEND' : '');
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
    faceOf(t, 'nface'),
    h('span', { class: 'grow' }, h('small', null, `NEMESIS · UP ${n.l}–${n.w}`), t.name, h('q', null, helloFrom(t))),
    h('em', null, h('small', null, 'PAYBACK'), `+$${paybackFor(n.key)}`),
  );
}

export function arenaUnlocked(a: Arena) {
  return a.stage === 0 || save.circuit > a.stage;
}

/** A new player's first game: the easiest crew, Rookie, short quarters, on the home floor. */
/** Out of the drills and straight into something real: a run, one game at a time. */
function firstGame() {
  // came in on a link: that first
  if (challenge || rapidDare || barrageDare || sixIn || goTo) return mainMenu();
  runStart();
  nextUp();
}
