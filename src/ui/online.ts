// Online lobby: name, quick match, friends, search, invites.
import { teamOverall } from '../data/teams';
import { arenaById } from '../game/arenas';
import { audio } from '../game/audio';
import { MatchInfo, Peer, defaultServer, net, sanitizeTeam } from '../game/net';
import { BETS } from '../league';
import type { TeamDef } from '../sim/types';
import { persist, save } from '../store';
import { brag, btn, h, modal, mount, picker, root, scr, seg, toast, topBar } from './dom';
import { play, startDemo } from './game';
import { allTeams, circuitScreen, mainMenu, settingsScreen } from './menus';
import { rankBadge } from './rank';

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
  return save.settings.server || defaultServer();
}

function wire() {
  if (wired) return;
  wired = true;
  net.onState = () => inLobby && draw();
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

function startOnlineMatch(info: MatchInfo) {
  searching = false;
  pendingInvite = '';
  lastOpp = info.opp.id;
  inLobby = false;
  root.querySelectorAll('.over').forEach((o) => o.remove());
  const link = net.openLink();
  const mine: TeamDef = allTeams()[myTeam] || save.crew;
  let theirs: TeamDef | null = null;
  let started = false;
  const wait = scr('solid', h('div', { style: 'margin:auto;text-align:center' }, h('h1', { style: 'font-family:var(--head);font-style:italic' }, `MATCHED WITH ${info.opp.name.toUpperCase()}`), h('div', { class: 'spinner' }), h('p', { class: 'note' }, 'Swapping rosters…')));
  mount(wait);
  const go = () => {
    if (started || !theirs) return;
    started = true;
    const stake = Math.max(0, Math.floor(info.stake || 0));
    play({ kind: 'online', teams: [mine, theirs], arena: arenaById(info.arena), diff: 2, qLen: 120, street: false, bet: stake, online: { role: info.role, link, seed: info.seed, opp: info.opp } });
  };
  link.onMsg = (m) => {
    if (m?.t === 'team') {
      theirs = sanitizeTeam(m.team);
      if (!theirs) {
        toast('BAD ROSTER FROM OPPONENT');
        net.leaveGame();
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
  link.send({ t: 'team', team: mine });
  setTimeout(() => {
    if (!started) {
      toast('NO ANSWER FROM OPPONENT');
      net.leaveGame();
      onlineScreen();
    }
  }, 8000);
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

function draw() {
  const url = serverUrl();
  const leave = () => {
    inLobby = false;
    if (searching) net.send({ t: 'queue', on: false });
    searching = false;
    mainMenu();
  };
  let body: HTMLElement;
  if (!url) {
    body = h(
      'div',
      { class: 'panel tape', style: 'max-width:560px;margin:auto' },
      h('h3', null, 'ONLINE NEEDS A SERVER'),
      h('p', { class: 'note' }, 'Online play runs through a tiny matchmaking server that ships in this repo (server/server.mjs). It has not been hosted yet for this build. Follow ONLINE.md (about ten minutes on a free host), then paste the address under SETTINGS → ONLINE SERVER.'),
      h('div', { class: 'foot', style: 'justify-content:flex-start' }, btn('OPEN SETTINGS', settingsScreen, 'pri sm')),
    );
  } else if (net.state !== 'on') {
    body = h(
      'div',
      { style: 'margin:auto;text-align:center' },
      net.state === 'connecting' ? h('div', { class: 'spinner' }) : null,
      h('p', { class: net.state === 'connecting' ? 'note' : 'err' }, net.state === 'connecting' ? 'Connecting…' : "Can't reach the server."),
      net.state === 'off' ? h('p', { class: 'note' }, 'A free host naps when nobody is on. Give it half a minute and try again.') : null,
      net.state === 'off' ? h('div', { class: 'row', style: 'gap:10px;justify-content:center;margin-top:6px' }, btn('TRY AGAIN', connect, 'pri'), btn('PLAY THE CIRCUIT', () => { inLobby = false; circuitScreen(); }, 'ghost')) : null,
      net.state === 'off' ? h('p', { class: 'note', style: 'margin-top:10px' }, 'Trying again on its own every few seconds while you wait here.') : null,
    );
    // keep knocking while they sit on this screen: a sleeping host wakes in under a minute
    if (net.state === 'off') {
      clearTimeout(retryT);
      retryT = window.setTimeout(() => inLobby && net.state === 'off' && connect(), 6000);
    }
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
        searching ? h('div', { class: 'spinner' }) : null,
        h('p', { class: 'note' }, searching ? 'Looking for somebody to run with…' : `${net.onlineCount} on the floor right now. Two-minute quarters, league rules. Every game moves your ladder rating.`),
        btn(
          searching ? 'CANCEL' : 'FIND A GAME',
          () => {
            searching = !searching;
            net.send({ t: 'queue', on: searching });
            draw();
          },
          searching ? 'red big' : 'pri big',
        ),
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
  mount(scr('', topBar(['ONLINE', net.state === 'on' ? h('small', null, `${net.onlineCount} online`) : null], leave), h('div', { class: 'body', style: 'display:flex;flex-direction:column' }, body)), true);
}

function connect() {
  const url = serverUrl();
  if (!url) return;
  net.connect(url, save.online.id, save.online.secret, save.name, save.rep);
  draw();
}

export function onlineScreen() {
  startDemo();
  wire();
  inLobby = true;
  searching = false;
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
