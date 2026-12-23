// Play Now: both captains out on the floor you've picked, squared up, and everything you can change round the edge of them.
import { teamOverall } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { TeamDef } from '../sim/types';
import { BETS, betOdds } from '../league';
import { persist, save } from '../store';
import { btn, cut, cycler, h, scr, mount, toast, topBar } from './dom';
import { DIFFS, duoStage, play, topMan } from './game';
import { allTeams, arenaUnlocked, mainMenu } from './menus';

/** What a crew's made of, for comparing: its runners' average, and the goalie's own. */
const TALE: [string, (t: TeamDef) => number][] = [
  ['SPEED', (t) => avg(t, 'spd')],
  ['SHOT', (t) => avg(t, 'sht')],
  ['HITS', (t) => avg(t, 'tgh')],
  ['DEFENCE', (t) => avg(t, 'def')],
  ['GOALIE', (t) => t.roster[5].a.gk],
];
const avg = (t: TeamDef, k: 'spd' | 'sht' | 'tgh' | 'def') => t.roster.slice(0, 5).reduce((s, p) => s + p.a[k], 0) / 5;

const RULES: [string, string, string][] = [
  ['LEAGUE', 'league', 'Penalties and back-court are called.'],
  ['STREET', 'street', 'No whistles for hits. Keep your head up.'],
  ['3 ON 3', 'three', 'Three runners a side, street rules, and gold balls count two.'],
  ['SHOOTOUT', 'so', 'Just penalty shots: five each, then sudden death.'],
];
const MINS: [string, number][] = [['1 MIN', 60], ['2 MIN', 120], ['3 MIN', 180], ['4 MIN', 240]];

export function playSetup() {
  const teams = allTeams();
  const L = save.last;
  let a = Math.max(0, teams.findIndex((t) => t.id === L.team));
  let b = Math.max(0, teams.findIndex((t) => t.id === L.opp));
  if (b === a) b = (a + 1) % teams.length;
  const open = ARENAS.filter(arenaUnlocked);
  let arena = open.find((x) => x.id === L.arena) || open[0];
  let bet = 0;
  let m = duoStage(teams[a], teams[b], arena);

  // ---- the two of them
  const hint = h('div', { class: 'qhint' });
  let ht = 0;
  const say = (t: string) => {
    hint.textContent = t;
    hint.classList.remove('on');
    void hint.offsetWidth;
    hint.classList.add('on');
    clearTimeout(ht);
    ht = window.setTimeout(() => hint.classList.remove('on'), 3200);
  };
  const plates = [h('div', { class: 'qside a' }), h('div', { class: 'qside b' })];
  const team = (k: number) => teams[k ? b : a];
  const move = (k: 0 | 1, d: number) => {
    audio.play('click');
    const n = teams.length;
    let v = ((k ? b : a) + d + n) % n;
    if (v === (k ? a : b)) v = (v + d + n) % n;
    if (k) b = v;
    else a = v;
    m.swapTeam(k, { ...teams[v] }, topMan(teams[v]));
    draw();
    plates[k].classList.remove('in');
    void plates[k].offsetWidth;
    plates[k].classList.add('in');
  };
  const draw = () => {
    for (const k of [0, 1] as const) {
      const t = team(k);
      const foe = team(1 - k);
      plates[k].style.setProperty('--c1', t.c1);
      plates[k].style.setProperty('--c2', t.c2);
      plates[k].replaceChildren(
        h('small', { class: 'qhood' }, k ? `THEM · ${t.hood}` : t.id === save.crew.id ? 'YOU' : `YOU · ${t.hood}`),
        h('h2', { class: t.name.length > 14 ? 'long' : '' }, t.name),
        h('div', { class: 'qovr' }, h('b', null, teamOverall(t)), h('small', null, 'OVR')),
        h(
          'div',
          { class: 'qtale' },
          TALE.map(([n, f]) => {
            const v = f(t);
            return h('div', { class: Math.round(v) > Math.round(f(foe)) ? 'up' : '' }, h('span', null, n), h('div', { class: 'bar' }, h('i', { style: `width:${Math.max(6, Math.min(100, ((v - 45) / 50) * 100))}%` })), h('b', null, Math.round(v)));
          }),
        ),
        h('div', { class: 'qmove' }, h('button', { class: 'arrow', 'aria-label': 'Previous crew', onclick: () => move(k, -1) }, '◀'), h('span', null, `${(k ? b : a) + 1} / ${teams.length}`), h('button', { class: 'arrow', 'aria-label': 'Next crew', onclick: () => move(k, 1) }, '▶')),
      );
    }
    pays();
  };

  // ---- the settings
  const odds = () => betOdds(L.diff, teamOverall(teams[a]), teamOverall(teams[b]));
  const pays = () => {
    const o = odds();
    bc.el.dataset.sub = bet ? `WIN PAYS +$${Math.round(bet * o)}` : `PAYS ×${o}`;
  };
  // (a floor takes a moment to build: wait till they've stopped tapping)
  let at = 0;
  const lay = () => {
    clearTimeout(at);
    at = window.setTimeout(() => {
      if (!el.isConnected) return;
      cut(() => {
        if (el.isConnected) m = duoStage(teams[a], teams[b], arena);
      }, '#07080a', 140);
    }, 420);
  };
  const wc = cycler('WHERE', open.map((x) => x.name), open.indexOf(arena), (i) => {
    arena = open[i];
    say(arena.sub + (open.length < ARENAS.length ? `  ·  ${ARENAS.length - open.length} MORE IN THE CIRCUIT` : ''));
    lay();
  }, 'wide');
  const dc = cycler('DIFFICULTY', DIFFS, L.diff, (i) => {
    L.diff = i;
    say(['They give you room.', 'A proper game.', 'They read your passes and finish their hits.', 'No soft touch. Ever.'][i]);
    pays();
  });
  const rc = cycler('RULES', RULES.map((r) => r[0]), L.so ? 3 : L.three ? 2 : L.street ? 1 : 0, (i) => {
    const v = RULES[i][1];
    L.street = v !== 'league';
    L.three = v === 'three';
    L.so = v === 'so';
    say(RULES[i][2]);
    mc.el.classList.toggle('off', L.so);
  });
  const mc = cycler('QUARTERS', MINS.map((x) => x[0]), Math.max(0, MINS.findIndex((x) => x[1] === L.qlen)), (i) => {
    L.qlen = MINS[i][1];
    say(['About five minutes, start to finish.', 'About nine minutes.', 'About thirteen minutes.', 'The long way: about seventeen minutes.'][i]);
  });
  mc.el.classList.toggle('off', !!L.so);
  const stakes = BETS.filter((x) => x <= save.cash);
  const bc = cycler('BET', stakes.map((x) => (x ? `$${x}` : 'NONE')), 0, (i) => {
    bet = stakes[i];
    say(bet ? `Win and it pays $${Math.round(bet * odds())} on top. Lose and it's gone.` : 'Playing for nothing but pride.');
    pays();
  }, 'qbet');

  const start = () => {
    L.team = teams[a].id;
    L.opp = teams[b].id;
    L.arena = arena.id;
    persist();
    clearTimeout(at);
    play({ kind: 'quick', teams: [teams[a], teams[b]], arena, diff: L.diff, qLen: L.qlen, street: L.street || !!L.three || !!L.so, three: !!L.three && !L.so, shootout: !!L.so, bet, odds: odds() });
  };
  /** Somebody, somewhere: names go round, then he turns up. */
  let rolling = false;
  const shuffle = () => {
    if (rolling) return;
    rolling = true;
    el.classList.add('rolling');
    const name = () => plates[1].querySelector('h2');
    let n = 0;
    const spin = () => {
      if (!el.isConnected) return;
      const v = Math.floor(Math.random() * teams.length);
      const q = name();
      if (q) {
        q.textContent = teams[v].name;
        q.className = teams[v].name.length > 14 ? 'long' : '';
      }
      audio.play('tick', { vol: 0.5, rate: 0.9 + n * 0.05 });
      if (++n < 9) return void setTimeout(spin, 45 + n * 9);
      rolling = false;
      el.classList.remove('rolling');
      let w = v;
      while (w === a || w === b) w = (w + 1) % teams.length;
      b = w;
      const fl = open[Math.floor(Math.random() * open.length)];
      const r = Math.floor(Math.random() * RULES.length);
      if (r !== (L.so ? 3 : L.three ? 2 : L.street ? 1 : 0)) {
        L.street = r > 0;
        L.three = r === 2;
        L.so = r === 3;
        rc.set(r);
        mc.el.classList.toggle('off', L.so);
      }
      draw();
      audio.play('bighit', { vol: 0.6 });
      say(`${teams[b].name}, ${fl.name}, ${RULES[r][0].toLowerCase()} rules.`);
      if (fl !== arena) {
        arena = fl;
        wc.set(open.indexOf(fl));
        cut(() => {
          if (el.isConnected) (m = duoStage(teams[a], teams[b], arena)).swapTeam(1, { ...teams[b] }, topMan(teams[b]));
        }, '#07080a', 90);
      } else m.swapTeam(1, { ...teams[b] }, topMan(teams[b]));
    };
    spin();
  };

  /** Flick either man for the next crew, or tap him. */
  const grab = (k: 0 | 1) => {
    const z = h('div', { class: 'qgrab ' + 'ab'[k] });
    let x0 = 0;
    z.addEventListener('pointerdown', (e) => {
      x0 = e.clientX;
      z.setPointerCapture(e.pointerId);
    });
    z.addEventListener('pointerup', (e) => {
      const d = e.clientX - x0;
      audio.unlock();
      move(k, d > 24 ? -1 : 1);
    });
    return z;
  };
  const el = scr(
    'live quick',
    topBar('PLAY NOW', mainMenu, h('div', { class: 'grow' }), h('div', { class: 'cash' }, `$${save.cash}`)),
    grab(0),
    grab(1),
    ...plates,
    h('b', { class: 'qvs' }, 'VS'),
    h('button', { class: 'qdice', onclick: shuffle }, h('i', null, h('u'), h('u'), h('u'), h('u'), h('u')), h('span', null, 'SURPRISE ME')),
    hint,
    h('div', { class: 'qbar' }, h('div', { class: 'qchips' }, wc.el, dc.el, rc.el, mc.el, bc.el), btn('DROP THE BALL ▶', start, 'pri big')),
  );
  if (a === b) toast('PICK TWO DIFFERENT CREWS');
  draw();
  mount(el);
}
