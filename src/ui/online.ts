// Online lobby: name, quick match, friends, search, invites.
import { TEAMS, capOf, teamOverall } from '../data/teams';
import { ARENAS, arenaById } from '../game/arenas';
import { audio } from '../game/audio';
import { MatchInfo, Peer, type Wear, defaultServer, net, sanitizeTeam, sanitizeWear } from '../game/net';
import { cleanCode, p2p } from '../game/p2p';
import { BETS } from '../league';
import type { TeamDef } from '../sim/types';
import { owedSix, persist, save } from '../store';
import { brag, btn, h, ico, modal, mount, picker, root, scr, seg, sting, toast, topBar } from './dom';
import { endWarmUp, play, standOn, startDemo } from './game';
import { circuitScreen } from './citymap';
import { allTeams, mainMenu } from './menus';
import { seeded } from './sky';
import { rankBadge } from './rank';
import { roundScreen } from './round';
import { duelScreen } from './duel';
import { site } from '../shell';
import { shootAround, waitOver } from './wait';

let tab: 'quick' | 'friends' | 'find' | 'top' = 'quick';
let board: { list: Peer[]; rank: number; of: number } | null = null;
let searching = false;
let results: Peer[] = [];
let myTeam = 0;
let wired = false;
let pendingInvite = '';
/** A friend from a shared link, until the server confirms them. */
let linkWait = '';
/** Who you just played, so their next challenge reads as a rematch. */
let lastOpp = '';
let inLobby = false;
let retryT = 0;

function serverUrl() {
  // dev: force the phone-to-phone path even with a local lobby server around
  if ((import.meta as any).env?.DEV && localStorage.getItem('lax.p2p') === '1') return '';
  return save.settings.server || defaultServer();
}

/** No lobby server in this build: online runs phone to phone. */
const direct = () => !serverUrl();
export const onlineDirect = direct;

function wire() {
  if (wired) return;
  wired = true;
  wireP2p();
  net.onState = () => {
    // out shooting around, and the line's gone
    if (searching && !inLobby && net.state !== 'on') {
      waitOver();
      return void onlineScreen();
    }
    // (another go of its own that's come to nothing: what's up there stays put, and so does the button they're reaching for)
    if (knocking && net.state !== 'on') return void (net.state === 'off' && inLobby && knock());
    knocking = false;
    if (inLobby) draw();
  };
  net.on('results', (m) => {
    results = m.list || [];
    if (inLobby) draw();
  });
  net.on('top', (m) => {
    board = { list: m.list || [], rank: m.rank || 0, of: m.of || 0 };
    if (inLobby) draw();
  });
  net.on('error', (m) => toast(String(m.msg || 'SERVER ERROR').toUpperCase()));
  // opened a friend's link: they go on your list (and you on theirs)
  net.on('welcome', () => {
    const f = save.invitedBy;
    if (!f) return;
    save.invitedBy = undefined;
    persist();
    net.send({ t: 'friend', id: f, add: true, link: true });
    linkWait = f;
  });
  net.on('friends', (m) => {
    if (!linkWait) return;
    const p = (m.list || []).find((x: Peer) => x.id === linkWait);
    linkWait = '';
    if (!p) return;
    toast(`${p.name.toUpperCase()} IS ON YOUR FRIENDS LIST`);
    tab = 'friends';
    if (inLobby) draw();
  });
  net.on('linked', (m) => {
    audio.play('ready');
    toast(`${String(m.who?.name || 'A FRIEND').toUpperCase()} JOINED FROM YOUR LINK`);
  });
  net.on('invite', (m) => {
    const from: Peer = m.from;
    const stake = Math.max(0, Math.floor(+m.stake || 0));
    const no = () => net.send({ t: 'answer', from: from.id, ok: false });
    audio.play('ready');
    if (stake > save.cash) {
      modal('CHALLENGE!', [h('p', null, `${from.name}#${from.tag} wants to run it for $${stake} a side. You've only got $${save.cash}.`)], [['CAN\'T COVER IT', no, 'ghost']]);
      return;
    }
    modal(from.id === lastOpp ? 'REMATCH?' : 'CHALLENGE!', [h('p', null, `${from.name}#${from.tag} `, from.rep !== undefined ? rankBadge(from.rep) : null, from.id === lastOpp ? ' wants to run it back.' : ' wants to run it.'), stake ? h('p', { class: 'ok' }, `$${stake} a side. Winner takes $${stake * 2}.`) : null, h2hLine(from)], [
      [stake ? `ACCEPT · $${stake}` : 'ACCEPT', () => net.send({ t: 'answer', from: from.id, ok: true }), 'pri'],
      ['NOT NOW', no, 'ghost'],
    ]);
  });
  net.on('inviteReply', (m) => {
    pendingInvite = '';
    waitClose?.();
    toast(m.why === 'offline' ? 'THEY ARE OFFLINE' : m.why === 'busy' ? 'THEY ARE IN A GAME' : 'THEY PASSED');
    if (inLobby) draw();
  });
  net.on('inviteGone', () => {
    waitClose?.();
    toast('CHALLENGE CANCELLED');
  });
  net.on('match', (m: MatchInfo) => startOnlineMatch(m));
}

function startOnlineMatch(info: MatchInfo, viaP2p = false) {
  const word = lastOpp === info.opp.id ? 'RUN IT BACK' : how === 'host' ? 'THEY’RE IN' : how === 'join' ? 'YOU’RE IN' : 'FOUND ONE';
  const warm = endWarmUp();
  if (waitOver() || out || warm) {
    audio.play('horn', { vol: 0.7 });
    if (save.settings.vibrate) audio.buzz([60, 50, 140]);
  }
  out = false;
  searching = false;
  pendingInvite = '';
  lastOpp = info.opp.id;
  inLobby = false;
  root.querySelectorAll('.over').forEach((o) => o.remove());
  const link = viaP2p ? p2p.link! : net.openLink();
  const leave = () => (viaP2p ? p2p.cancel() : net.leaveGame());
  const mine: TeamDef = allTeams()[myTeam] || save.crew;
  let theirs: TeamDef | null = null;
  let wear: Wear = {};
  let started = false;
  const st0 = Math.max(0, Math.floor(info.stake || 0));
  mount(
    scr(
      'lnhit',
      h('small', null, word),
      h('h1', null, info.opp.name.toUpperCase()),
      h('p', null, rankBadge(info.opp.rep ?? 0), h('b', null, `${info.opp.w | 0}–${info.opp.l | 0}`), h('span', null, [rulesName(info.rules), st0 ? `$${st0} A SIDE` : ''].filter(Boolean).join('  ·  '))),
      h2hLine(info.opp),
    ),
  );
  // (a second to see who it is, however quick their phone answers)
  const seen = performance.now() + 1300;
  const go = () => {
    if (started || !theirs) return;
    if (performance.now() < seen) return void setTimeout(go, seen - performance.now() + 10);
    started = true;
    const stake = Math.max(0, Math.floor(info.stake || 0));
    const r = info.rules;
    play({ kind: 'online', teams: [mine, theirs], arena: seeded(arenaById(info.arena), info.seed, 0), diff: 2, qLen: 90, street: r === 'three' || r === 'so', three: r === 'three', shootout: r === 'so', bet: stake, online: { role: info.role, link, seed: info.seed, opp: info.opp, p2p: viaP2p, wear } });
  };
  link.onMsg = (m) => {
    if (m?.t === 'team') {
      theirs = sanitizeTeam(m.team);
      wear = sanitizeWear(m.wear);
      if (!theirs) {
        toast('BAD ROSTER FROM OPPONENT');
        leave();
        onlineScreen();
        return;
      }
      // two "Concrete Crew"s would be unreadable on the scorebug
      if (theirs.abbr === mine.abbr) theirs.abbr = (info.opp.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'OPP').toUpperCase();
      if (theirs.abbr === mine.abbr) theirs.abbr = 'OPP';
      if (theirs.name === mine.name) theirs.name = `${info.opp.name}'s Crew`.slice(0, 22);
      go();
    }
  };
  link.onDrop = () => {
    if (started) return;
    toast('OPPONENT LEFT');
    onlineScreen();
  };
  link.send({ t: 'team', team: mine, wear: { head: save.head, trail: save.trail, blast: save.blast } });
  setTimeout(() => {
    if (!started) {
      toast('NO ANSWER FROM OPPONENT');
      leave();
      onlineScreen();
    }
  }, 8000);
}

// ---- phone to phone (no lobby server) ----

let dStake = 0;
let dRules = 'league';
const RULES: [string, string][] = [['LEAGUE', 'league'], ['3 ON 3', 'three'], ['SHOOTOUT', 'so']];
const rulesName = (r?: string) => (r === 'three' ? '3 ON 3' : r === 'so' ? 'SHOOTOUT' : 'LEAGUE RULES');
let dCode = '';
/** A code from a shared ?join= link, dialled as soon as the lobby opens. */
let joinNext = '';

const meP2p = () => ({ id: save.online.id, name: save.name || 'Player', rep: save.rep, w: save.stats.onW | 0, l: save.stats.onL | 0 });

let drawnPh = '';

function wireP2p() {
  p2p.onState = () => {
    // out shooting around, and the line's gone: back in
    if (out && p2p.phase === 'off') {
      out = false;
      endWarmUp();
      waitOver();
      return void onlineScreen();
    }
    // (don't swap a button out from under a thumb for nothing)
    if (inLobby && p2p.phase !== drawnPh) draw();
  };
  p2p.onError = (msg) => {
    audio.play('whistle');
    // (it may be about to change the screen)
    setTimeout(() => toast(msg), 30);
    if (inLobby) draw();
  };
  p2p.onPaired = (info) => {
    root.querySelectorAll('.over').forEach((o) => o.remove());
    startOnlineMatch(info, true);
  };
  p2p.onOffer = (stake, opp, answer) => {
    if (!stake) return answer(true);
    audio.play('ready');
    if (stake > save.cash) {
      toast(`THEIR ROOM IS $${stake} A SIDE. YOU HAVE $${save.cash}`);
      return answer(false);
    }
    modal('CASH ON IT', [h('p', null, `${opp.name} `, rankBadge(opp.rep ?? 0), ` set this one at $${stake} a side.`), h('p', { class: 'ok' }, `Winner takes $${stake * 2}.`), h2hLine(opp)], [
      [`IN · $${stake}`, () => answer(true), 'pri'],
      ['NO THANKS', () => answer(false), 'ghost'],
    ]);
  };
  p2p.onAgain = () => {
    audio.play('ready');
    toast(`${(p2p.opp?.name || 'THEY').toUpperCase()} WANTS A REMATCH`);
    const b = root.querySelector('.result .rematch');
    b?.classList.add('hot');
  };
  p2p.onGone = () => {
    toast(`${(p2p.opp?.name || 'THEY').toUpperCase()} LEFT`);
    root.querySelector('.result .rematch')?.setAttribute('disabled', '');
    waitClose?.();
  };
}

/** After a phone-to-phone game the line stays open: tap REMATCH on both phones and the host deals another. */
export function rematchDirect(stake: number) {
  if (!p2p.connected) {
    toast('THEY ALREADY LEFT');
    return;
  }
  const st = stake <= save.cash ? stake : 0;
  p2p.again(st);
  if (p2p.phase === 'paired' && !p2p.againThem) {
    waitClose = modal('REMATCH', [h('div', { class: 'spinner' }), h('p', null, `Waiting on ${p2p.opp?.name || 'them'} to tap it too…`)], [
      [
        'FORGET IT',
        () => {
          p2p.cancel();
          onlineScreen();
        },
        'ghost',
      ],
    ], () => (waitClose = null));
  }
}

/** Leaving the results of a phone-to-phone game: hang up. */
export function hangUp() {
  if (p2p.phase !== 'off') p2p.cancel();
}

/** A short game against a random crew while quick match keeps looking. */
function warmUp() {
  inLobby = false;
  const mine: TeamDef = allTeams()[myTeam] || save.crew;
  const opp = TEAMS[Math.floor(Math.random() * TEAMS.length)];
  const arena = ARENAS[Math.floor(Math.random() * ARENAS.length)];
  play({ kind: 'quick', teams: [mine, opp], arena, diff: Math.min(2, save.last.diff | 0), qLen: 60, street: false, warm: true });
}

/** ?join=CODE: open the lobby and dial straight in. */
export function joinFromLink(code: string) {
  joinNext = cleanCode(code);
  onlineScreen();
}

/** Who you've run with before, most often first. */
const regulars = () =>
  Object.entries(save.rivals)
    .filter(([k, r]) => k.startsWith('p:') && r.w + r.l > 0)
    .map(([, r]) => r)
    .sort((x, y) => y.w + y.l - (x.w + x.l))
    .slice(0, 3);

const crewUp = () => allTeams()[myTeam] || save.crew;
/** Changing what they call him. */
let naming = false;

/** He's stood out there in whichever crew you're taking. */
function stageMe() {
  const t = crewUp();
  standOn(t, capOf(t), 'home', ARENAS[4], -0.22);
}

/** Phone to phone: two ways in, and him waiting. */
function directPage(): HTMLElement {
  drawnPh = p2p.phase;
  stageMe();
  const top = (...x: (HTMLElement | null)[]) => topBar('ONLINE', () => (naming ? ((naming = false), draw()) : leaveOnline()), h('div', { class: 'grow' }), ...x);
  if (!save.name || naming) return scr('live lnx', top(), h('div', { class: 'rfl' }, namePrompt(() => ((naming = false), draw(), joinNext && dial()))));
  if (p2p.phase === 'joining')
    return scr('live lnx', top(), h('div', { class: 'rfl' }, h('h1', null, `CALLING ${p2p.code}`), h('div', { class: 'lncall' }, h('div', { class: 'spinner' }), h('p', null, 'Hang on. It can take a few seconds to get through.')), h('div', { class: 'lngo' }, btn('HANG UP', () => p2p.cancel(), 'ghost'))));
  const inp = h('input', { type: 'text', maxLength: 4, placeholder: 'CODE', value: dCode, class: 'codein', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Their code' }) as HTMLInputElement;
  inp.addEventListener('input', () => {
    inp.value = dCode = cleanCode(inp.value);
  });
  const join = () => {
    const c = cleanCode(inp.value);
    if (c.length !== 4) return toast('CODES ARE FOUR LETTERS');
    inp.blur();
    how = 'join';
    p2p.join(meP2p(), c);
  };
  inp.addEventListener('keydown', (e) => e.key === 'Enter' && join());
  const teams = allTeams();
  const nm = h('b');
  const ov = h('i');
  const crew = (d: number) => {
    myTeam = (myTeam + d + teams.length) % teams.length;
    nm.textContent = crewUp().name.toUpperCase();
    ov.textContent = String(teamOverall(crewUp()));
    if (d) stageMe();
  };
  crew(0);
  const arrow = (d: number) => h('button', { 'aria-label': d < 0 ? 'Crew before' : 'Next crew', onclick: () => (audio.play('click'), crew(d)) }, d < 0 ? '◀' : '▶');
  const w = save.stats.onW | 0;
  const l = save.stats.onL | 0;
  const them = regulars();
  const owe = owedSix();
  return scr(
    'live lnx',
    top(
      h('button', { class: 'lnme', onclick: () => {
        audio.play('click');
        naming = true;
        draw();
      }, 'aria-label': 'Change your name' }, h('b', null, save.name.toUpperCase()), ico('pencil')),
      rankBadge(save.rep),
    ),
    h(
      'div',
      { class: 'rfl' },
      h('h1', null, 'WHO WANTS IT?'),
      h('p', null, 'Their phone against yours, ninety-second quarters.'),
      h('div', { class: 'lngo' }, btn('FIND A GAME ▶', findGame, 'pri big', 'shoot around while you wait'), btn(owe ? `${owe.n}’S WAITING` : 'A FRIEND IN NET', () => ((inLobby = false), sting(() => duelScreen(onlineScreen), '#35e0ff')), owe ? 'pri' : '', owe ? 'A FRIEND IN NET' : 'by message, any time')),
      h(
        'div',
        { class: 'lnfr' },
        h('small', null, 'OR A FRIEND'),
        h('div', null, btn('MAKE A ROOM', roomModal, '', 'send them the code'), h('em', null, 'GOT A CODE?'), inp, btn('JOIN', join)),
      ),
      h('div', { class: 'lngo' }, h('div', { class: 'lnas' }, arrow(-1), h('div', null, h('small', null, 'TAKING'), nm, ov), arrow(1)), btn('PASS THE PHONE', () => ((inLobby = false), roundScreen(undefined, onlineScreen)), '', 'same room?')),
    ),
    h(
      'div',
      { class: 'lnrec' },
      them.length ? h('ul', null, h('small', null, 'YOU AND'), them.map((r) => h('li', { class: r.w > r.l ? 'ahead' : r.w < r.l ? 'behind' : '' }, r.n.toUpperCase().slice(0, 14), h('b', null, `${r.w}–${r.l}`)))) : null,
      w + l ? h('div', null, h('b', null, `${w}–${l}`), h('small', null, 'ONLINE')) : null,
    ),
  );
}

/** What you're playing for, then the door's open. */
function roomModal() {
  const opts = BETS.filter((b) => b <= save.cash).map((b) => [b ? `$${b}` : 'FOR FUN', b] as [string, number]);
  if (dStake > save.cash) dStake = 0;
  modal(
    'YOUR ROOM',
    [h('div', { class: 'lnroom' }, h('small', null, 'WHAT ARE YOU PLAYING?'), seg(RULES, dRules, (v) => (dRules = v)), h('small', null, 'CASH ON IT?'), seg(opts, dStake, (v) => (dStake = v)))],
    [
      ['NOT NOW', () => {}, 'ghost'],
      ['OPEN IT ▶', openRoom, 'pri'],
    ],
  );
}

/** Out on a floor till somebody comes: true from the moment you ask. */
let out = false;
let how: 'find' | 'host' | 'join' = 'find';
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const giveUp = () => {
  out = false;
  p2p.cancel();
  onlineScreen();
};

function findGame() {
  // (it may be going already: back from a game against the computer)
  if (p2p.phase !== 'searching') p2p.quick(meP2p());
  how = 'find';
  inLobby = false;
  out = true;
  sting(() => {
    // (found, or fallen over, before the paint was dry)
    if (!out || p2p.phase !== 'searching') return;
    shootAround({ crew: crewUp(), say: () => ['LOOKING FOR SOMEBODY', mmss(p2p.since)], stop: giveUp, stopLabel: 'STOP LOOKING', cpu: warmUp });
  }, '#2bd65b');
}

/** The same, through the server. */
function queueUp() {
  searching = true;
  inLobby = false;
  how = 'find';
  net.send({ t: 'queue', on: true });
  const t0 = performance.now();
  sting(() => {
    if (!searching) return;
    shootAround({
      crew: crewUp(),
      say: () => ['LOOKING FOR SOMEBODY', mmss((performance.now() - t0) / 1000)],
      stop: () => {
        net.send({ t: 'queue', on: false });
        onlineScreen();
      },
      stopLabel: 'STOP LOOKING',
    });
  }, '#2bd65b');
}

function openRoom() {
  p2p.host(meP2p(), dStake, dRules);
  how = 'host';
  inLobby = false;
  out = true;
  sting(() => {
    if (!out || p2p.phase !== 'hosting') return;
    shootAround({
      crew: crewUp(),
      say: () => [p2p.code ? 'YOUR ROOM’S OPEN' : 'OPENING A ROOM', [p2p.rules === 'league' ? '' : rulesName(p2p.rules), p2p.stake ? `$${p2p.stake}` : ''].filter(Boolean).join(' · ')],
      code: () => p2p.code,
      send: () => p2p.code && brag(`Run it with me in Concrete Lax. Room ${p2p.code}:`, site() + '?join=' + p2p.code),
      stop: giveUp,
      stopLabel: 'CLOSE IT',
    });
  }, '#2bd65b');
}

function namePrompt(after: () => void): HTMLElement {
  const inp = h('input', { type: 'text', maxLength: 16, placeholder: 'YOUR NAME', value: save.name || '' }) as HTMLInputElement;
  const lock = () => {
    const n = inp.value.trim().slice(0, 16);
    if (n.length < 2) return toast('TOO SHORT');
    save.name = n;
    persist();
    after();
  };
  inp.addEventListener('keydown', (e) => e.key === 'Enter' && lock());
  return h('div', { class: 'lnname' }, h('h1', null, 'WHAT DO THEY CALL YOU?'), h('p', null, 'It’s the name they’ll see. Up to 16 characters.'), h('div', null, inp, btn('LOCK IT IN', lock, 'pri')));
}

/** Straight back at it: same opponent, same stakes if you can still cover them. */
export function rematch(opp: Peer, stake: number) {
  onlineScreen();
  if (net.state !== 'on') {
    toast('NOT CONNECTED');
    return;
  }
  const st = stake <= save.cash ? stake : 0;
  net.send({ t: 'invite', to: opp.id, stake: st });
  pendingInvite = opp.id;
  draw();
  const off = () => {
    clearTimeout(t);
    if (pendingInvite !== opp.id) return;
    net.send({ t: 'cancelInvite' });
    pendingInvite = '';
    if (inLobby) draw();
  };
  waitClose = modal('REMATCH', [h('div', { class: 'spinner' }), h('p', null, `Waiting on ${opp.name}${st ? ` · $${st} a side` : ''}…`), h2hLine(opp)], [['CANCEL', off, 'ghost']], () => (waitClose = null));
  // nobody answers forever
  const t = window.setTimeout(() => {
    if (pendingInvite !== opp.id) return;
    waitClose?.();
    off();
    toast('NO ANSWER');
  }, 30000);
}
let waitClose: (() => void) | null = null;

/** Your record against this player, from your own book. */
function h2h(p: Peer) {
  const r = save.rivals['p:' + p.id];
  return r && r.w + r.l ? r : null;
}

function h2hLine(p: Peer) {
  const r = h2h(p);
  return r ? h('p', { class: 'note' }, r.w > r.l ? `You lead your series ${r.w}–${r.l}.` : r.w < r.l ? `They lead your series ${r.l}–${r.w}. Payback?` : `Your series is tied ${r.w}–${r.l}.`) : h('p', { class: 'note' }, 'First time you two have met.');
}

/** Pick the stakes, then send the challenge. */
function challenge(p: Peer) {
  let stake = 0;
  const opts = BETS.filter((b) => b <= save.cash).map((b) => [b ? `$${b}` : 'FOR FUN', b] as [string, number]);
  modal('CHALLENGE ' + p.name.toUpperCase(), [h('p', null, 'Put cash on it? You both put the same in; the winner takes it all.'), seg(opts, 0, (v) => (stake = v)), h2hLine(p)], [
    [
      'SEND IT',
      () => {
        net.send({ t: 'invite', to: p.id, stake });
        pendingInvite = p.id;
        draw();
      },
      'pri',
    ],
    ['CANCEL', () => {}, 'ghost'],
  ]);
}

function peerRow(p: Peer, isFriend: boolean, place = 0) {
  const status = p.inGame ? 'busy' : p.online ? 'on' : '';
  const r = h2h(p);
  const me = p.id === net.me?.id;
  return h(
    'div',
    { class: 'peer' + (me ? ' me' : '') },
    place ? h('span', { class: 'place' }, place) : null,
    h('span', { class: 'dot ' + status }),
    h('div', { class: 'nm' }, p.name, p.rep !== undefined ? rankBadge(p.rep) : null, h('small', null, `${p.rt !== undefined && p.g ? `${p.rt} RTG · ` : ''}${p.w}–${p.l}${r ? ` · YOU ${r.w}–${r.l}` : ''} · #${p.tag}`)),
    p.online && !p.inGame && !me
      ? btn(
          pendingInvite === p.id ? 'WAITING…' : 'CHALLENGE',
          () => {
            if (pendingInvite === p.id) {
              net.send({ t: 'cancelInvite' });
              pendingInvite = '';
              draw();
            } else challenge(p);
          },
          'sm pri',
        )
      : null,
    me ? null : btn(isFriend ? 'REMOVE' : 'ADD FRIEND', () => net.send({ t: 'friend', id: p.id, add: !isFriend }), 'sm ghost'),
  );
}

function leaveOnline() {
  inLobby = out = false;
  if (searching) net.send({ t: 'queue', on: false });
  searching = false;
  if (p2p.phase !== 'paired') p2p.cancel();
  mainMenu();
}

function draw() {
  if (direct()) return mount(directPage(), true);
  let body: HTMLElement;
  if (net.state !== 'on') {
    body = h(
      'div',
      { style: 'margin:auto;text-align:center' },
      net.state === 'connecting' ? h('div', { class: 'spinner' }) : null,
      h('p', { class: net.state === 'connecting' ? 'note' : 'err' }, net.state === 'connecting' ? 'Connecting…' : "Can't reach the server."),
      net.state === 'off' ? h('p', { class: 'note' }, 'A free host naps when nobody is on. Give it half a minute and try again.') : null,
      net.state === 'off' ? h('div', { class: 'row', style: 'gap:10px;justify-content:center;margin-top:6px' }, btn('TRY AGAIN', connect, 'pri'), btn('PLAY THE CIRCUIT', () => { inLobby = false; circuitScreen(); }, 'ghost')) : null,
      net.state === 'off' ? h('p', { class: 'note', style: 'margin-top:10px' }, 'Trying again on its own every few seconds while you wait here.') : null,
    );
    if (net.state === 'off') knock();
  } else if (!save.name) {
    const inp = h('input', { type: 'text', maxLength: 16, placeholder: 'YOUR NAME' });
    body = h(
      'div',
      { class: 'panel tape', style: 'max-width:420px;margin:auto' },
      h('h3', null, 'WHAT DO THEY CALL YOU?'),
      h('p', { class: 'note' }, 'This is the name other players search for. Up to 16 characters.'),
      inp,
      h(
        'div',
        { class: 'foot', style: 'justify-content:flex-start;margin-top:8px' },
        btn(
          'LOCK IT IN',
          () => {
            const n = inp.value.trim().slice(0, 16);
            if (n.length < 2) return toast('TOO SHORT');
            save.name = n;
            persist();
            net.send({ t: 'name', name: n });
            draw();
          },
          'pri',
        ),
      ),
    );
  } else {
    const teams = allTeams();
    const friends = net.friends;
    const fids = new Set(friends.map((f) => f.id));
    let pane: HTMLElement;
    if (tab === 'quick') {
      pane = h(
        'div',
        { style: 'text-align:center;padding:10px' },
        h('p', { class: 'note' }, `${net.onlineCount} on the floor right now. 90-second quarters, league rules. Every game moves your ladder rating.`),
        btn('FIND A GAME ▶', queueUp, 'pri big', 'shoot around till somebody turns up'),
      );
    } else if (tab === 'friends') {
      const invite = () => brag(`Run it with me in Concrete Lax: I'm ${net.me?.name}#${net.me?.tag}. Open this and we're friends.`);
      pane = h(
        'div',
        null,
        friends.length ? friends.sort((a, b) => +b.online - +a.online).map((f) => peerRow(f, true)) : h('p', { class: 'note' }, 'No friends yet. Send your link: whoever opens it lands on your list, and you on theirs. Or use FIND to look someone up.'),
        h('div', { class: 'row', style: 'gap:8px' }, btn('SEND YOUR LINK', invite, 'sm pri'), btn('REFRESH', () => net.send({ t: 'friends' }), 'sm ghost')),
      );
    } else if (tab === 'top') {
      if (!board) net.send({ t: 'top' });
      pane = h(
        'div',
        null,
        board
          ? board.list.length
            ? [h('p', { class: 'note', style: 'margin:0 0 6px' }, board.rank ? `You're #${board.rank} of ${board.of} on the ladder.` : 'Win or lose one online game to get on the ladder.'), ...board.list.map((p, i) => peerRow(p, fids.has(p.id), i + 1))]
            : h('p', { class: 'note' }, 'Nobody on the ladder yet. Play an online game and you are on it.')
          : h('div', { class: 'spinner' }),
        btn('REFRESH', () => net.send({ t: 'top' }), 'sm ghost'),
      );
    } else {
      const inp = h('input', { type: 'text', placeholder: 'NAME  (or NAME#1234)', maxLength: 22 });
      const doSearch = () => net.send({ t: 'search', q: inp.value.trim() });
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && doSearch());
      pane = h('div', null, h('div', { class: 'row', style: 'margin-bottom:8px' }, inp, btn('SEARCH', doSearch, 'sm pri')), results.length ? results.map((p) => peerRow(p, fids.has(p.id))) : h('p', { class: 'note' }, 'Type at least two letters of their name.'));
    }
    body = h(
      'div',
      { class: 'row' },
      h(
        'div',
        { class: 'col', style: 'width:min(280px,40vw);flex:none' },
        h('div', { class: 'panel' }, h('h3', null, 'YOU'), h('div', { class: 'kv' }, 'NAME', h('b', null, `${net.me?.name}#${net.me?.tag}`)), h('div', { class: 'kv' }, 'RANK', rankBadge(save.rep)), h('div', { class: 'kv' }, 'ONLINE RECORD', h('b', null, `${net.me?.w ?? 0} – ${net.me?.l ?? 0}`)), net.me?.rt !== undefined ? h('div', { class: 'kv' }, 'LADDER RATING', h('b', null, net.me.g ? `${net.me.rt}${board?.rank ? `  (#${board.rank})` : ''}` : 'UNRATED')) : null, h('div', { style: 'margin-top:6px' }, btn('CHANGE NAME', () => {
          save.name = '';
          draw();
        }, 'sm ghost'))),
        h('div', { class: 'lbl' }, 'PLAY AS'),
        picker(teams, myTeam, (t) => [t.name, `${teamOverall(t)} OVR`, t.c1, t.c2], (_t, i) => (myTeam = i)),
        h('p', { class: 'note' }, 'Pick your own crew or any crew in the city.'),
      ),
      h(
        'div',
        { class: 'col grow' },
        seg([['QUICK MATCH', 'quick'], [`FRIENDS (${friends.filter((f) => f.online).length})`, 'friends'], ['FIND', 'find'], ['LADDER', 'top']] as [string, typeof tab][], tab, (v) => {
          tab = v;
          if (v === 'top') net.send({ t: 'top' });
          draw();
        }),
        h('div', { class: 'panel' }, pane),
      ),
    );
  }
  mount(scr('', topBar(['ONLINE', net.state === 'on' ? h('small', null, `${net.onlineCount} online`) : null], leaveOnline), h('div', { class: 'body', style: 'display:flex;flex-direction:column' }, body)), true);
}

function connect() {
  knocking = false;
  if (ring()) draw();
}
function ring() {
  const url = serverUrl();
  if (url) net.connect(url, save.online.id, save.online.secret, save.name, save.rep);
  return !!url;
}
let knocking = false;
/** Keep knocking while they sit on this screen: a sleeping host wakes in under a minute. */
function knock() {
  clearTimeout(retryT);
  retryT = window.setTimeout(() => {
    if (!inLobby || net.state !== 'off') return;
    knocking = true;
    ring();
  }, 6000);
}

function dial() {
  const c = joinNext;
  joinNext = '';
  how = 'join';
  if (c.length === 4 && save.name) p2p.join(meP2p(), c);
}

export function onlineScreen() {
  wire();
  inLobby = true;
  out = searching = false;
  if (!direct()) startDemo();
  else {
    if (p2p.phase === 'searching') return findGame();
    if (p2p.phase === 'paired') p2p.cancel();
    draw();
    if (joinNext && save.name) dial();
    return;
  }
  if (net.state === 'off' && serverUrl()) connect();
  else {
    if (net.state === 'on') {
      net.send({ t: 'friends' });
      net.send({ t: 'rep', rep: save.rep });
      board = null;
    }
    draw();
  }
}
