// SIX DOWN round one phone: you lay six shots out for whoever's next and hand it over. They get in net and stop what they can,
// then it's their turn to lay six out for the one after, and the last six come back to whoever started. ../round keeps the score,
// ui/round.ts is who's in and who's won it.
import { gamePlayed } from '../ads';
import { book, goals, paceOf, spots } from '../duel';
import type { Arena } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match } from '../game/match';
import type { Room } from '../game/netfront';
import type { Round, Row } from '../round';
import { type Aim, SIX, type Stand, cardOf, marks, write } from '../six';
import type { TeamDef } from '../sim/types';
import { persist, save, settleDuel } from '../store';
import { btn, cut, h, modal, mount, scr, sting } from './dom';
import { gearFor, heroShow, standOn } from './game';
import { Floor, Loader, NOBODY, ready, strip, wide } from './sixload';

const GOALIE = 5;
const LEFT = -0.2;
const COUNT = ['NONE', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'ALL SIX'];
/** Sixes of theirs it remembers. */
const KEEP = 12;

/** Tonight, and what the rest of it needs doing. */
export interface Night {
  g: Round;
  arena: Arena;
  /** Each of them's crew, and the colour of it you can read in the dark. */
  crew: TeamDef[];
  lit: string[];
  board: (rows?: Row[], hot?: number) => HTMLElement;
  slot: (ol: HTMLElement, was: Row[], now: Row[], hot: number) => void;
  stop: () => void;
  /** It's back where it started. */
  won: (m: Match) => void;
}

let K: Night;
let F: Floor | null = null;
let L: Loader | null = null;
/** The six that's on its way to somebody, and the one that's being laid out. */
let six: Aim[] | null = null;
let draft: (Aim | null)[] = [];
let seed = 1;
/** Whoever's got the phone has been in net already, and it's only their own six to do. */
let been = false;

const blank = () => Array<Aim | null>(SIX).fill(null);
const name = (i: number) => K.g.pals[i].n;

export function sixRound(k: Night) {
  K = k;
  F = L = six = null;
  draft = blank();
  been = false;
  hand();
}

function clear() {
  L?.off();
  L = null;
  if (F?.live) F.on = () => {};
}
function floor(keeper: number, shooters: number, who: Stand | null, face: Room | null): Floor {
  const a = K.crew[keeper];
  const b = K.crew[shooters];
  if (F?.live) F.change(seed, a, b, who, face);
  else F = new Floor(seed, a, b, K.arena, who, face, pause);
  return F;
}

/** Whoever's next, and what they're in for. Nothing starts till they say so. */
function hand() {
  const { g, crew, lit } = K;
  const { up, by, after } = g;
  const t = crew[up];
  clear();
  if (F?.live) {
    F.m.handTo(t, gearFor(t));
    F.keeper = t;
    F.m.rest(GOALIE, 'home', LEFT);
  } else standOn(t, GOALIE, 'home', K.arena, LEFT);
  const net = by >= 0 && !been;
  audio.play('whistle', { vol: 0.5 });
  if (!been) audio.say(g.at ? `${name(up)}, get in net!` : `${name(up)} shoots first!`);
  mount(
    scr(
      'live rfres ppv',
      h(
        'div',
        { class: 'rfl', style: `--k:${lit[up]}` },
        h('small', { class: 'cvname' }, been ? 'NOW IT’S YOU SHOOTING' : !g.at ? (g.n > 1 ? `ROUND ${g.n} · WON THE LAST ONE, SO SHOOTS FIRST` : 'FIRST UP') : after < 0 ? 'BACK TO' : 'PASS IT TO'),
        h('h1', null, name(up)),
        h(
          'p',
          null,
          net
            ? after < 0
              ? `The last six, all from ${name(by)}. Every one you stop’s a point, and every one you don’t is theirs.`
              : `Six on the way, all from ${name(by)}. Stop what you can, then it’s you shooting at ${name(after)}.`
            : `Lay six out for ${name(after)}, and don’t let them see. Every one that goes in’s a point.`,
        ),
        K.board(),
      ),
      h('div', { class: 'cvfoot' }, btn('CALL IT A NIGHT', K.stop, 'ghost'), h('div', { class: 'grow' }), btn('I’VE GOT IT ▶', () => sting(net ? inNet : lay, lit[up]), 'pri big', net ? 'you’re in net' : `six for ${name(after)}`)),
    ),
  );
}

// ------------------------------------------------------------ in net

function inNet() {
  const { g } = K;
  const { up, by } = g;
  const p = g.pals[up];
  clear();
  const f = floor(up, by, null, null);
  // (never been in there: the first couple wait)
  f.R.learn = !(p.k?.six || p.k?.barrage || (p.t === 'mine' && (save.barrage?.n || save.duels?.some((q) => q.mine.length))));
  // it all gets quicker as the night goes on
  f.R.pace = paceOf(g.n);
  f.on = (n) => n.k === 'over' && been6();
  ready(f, `SIX FROM ${name(by)}`, () => f.R.go(six!, null));
}

function pause() {
  const m = F?.m;
  if (!m || document.querySelector('.over')) return;
  m.setPaused(true);
  audio.play('click');
  modal('PAUSED', [h('p', null, F!.R.idle ? 'They haven’t started yet.' : `${F!.R.tried.filter((t) => t && t.m !== 'in').length} stopped so far.`)], [
    ['KEEP GOING', () => m.setPaused(false), 'pri'],
    ['CALL IT A NIGHT', K.stop, 'red'],
  ]);
}

/** All six have been. What they stopped is theirs, what they didn't is whoever's it was. */
function been6() {
  const { g, lit } = K;
  const f = F!;
  const r = f.R.tried.map((t) => t!);
  const was = g.table();
  const up = g.up;
  const next = g.after;
  const p = g.pals[up];
  for (const q of [p, save.pals?.find((x) => x.n === p.n)]) if (q) (q.k ||= {}).six = ['six'];
  g.had[up] = [...g.had[up], [write(six!), marks(r)] as [string, string]].slice(-KEEP);
  const { by, stops, goals: c } = g.faced(SIX - goals(r), f.R.score);
  // (yours count for you as well)
  const pay = p.t === 'mine' ? settleDuel({ stops }) : null;
  persist();
  gamePlayed();
  been = true;
  six = null;
  const mood = stops > 3 ? 'win' : stops < 2 ? 'loss' : 'home';
  clear();
  cut(() => f.m.rest(GOALIE, mood, LEFT), '#0b0c10', 60);
  const list = K.board(was, up);
  const el = scr(
    'live rfres s6end fde ppv ppsx' + (mood === 'win' ? ' won' : ''),
    h(
      'div',
      { class: 'rfl', style: `--k:${lit[up]}` },
      h('small', { class: 'cvname' }, h('u', null, p.n), pay?.total ? h('em', { class: 'y' }, `+$${pay.total}`) : null),
      h('h1', null, `STOPPED ${COUNT[stops]}`),
      h('div', { class: 'fdrow' }, strip(r, true), h('b', { class: 'fdres', style: `color:${lit[by]}` }, c ? `${name(by)} +${c}` : `NOTHING FOR ${name(by)}`)),
      list,
    ),
    h('div', { class: 'cvfoot' }, h('div', { class: 'grow' }), next >= 0 ? btn(`SIX FOR ${name(next)} ▶`, () => sting(lay, lit[next]), 'pri big', 'your turn to shoot') : btn('WHO WON IT? ▶', () => sting(() => K.won(f.m), '#ffe14a'), 'pri big')),
  );
  mount(el);
  const T = 900;
  setTimeout(() => {
    if (!el.isConnected) return;
    K.slot(list, was, g.table(), up);
    audio.play(stops > 3 ? 'bighit' : 'thud', { vol: 0.7 });
    if (save.settings.vibrate) audio.buzz(stops > 3 ? [30, 30, 70] : 30);
  }, T);
  audio.play(mood === 'win' ? 'win' : mood === 'loss' ? 'lose' : 'horn', { vol: 0.6 });
  if (stops === SIX) {
    audio.say(`${p.n} stops them all!`);
    setTimeout(() => el.isConnected && heroShow(), 400);
  } else if (!stops) audio.say(`${name(by)} gets all six!`);
}

// ------------------------------------------------------------ six for the next one

function lay() {
  const { g, lit } = K;
  const { up, after } = g;
  clear();
  seed = 1 + Math.floor(Math.random() * 4294967290);
  const f = floor(after, up, NOBODY(), wide());
  const n = name(after);
  const known = book(g.had[after], (k) => cardOf(k).name).slice(0, 5);
  L = new Loader(f, {
    l: draft,
    pal: { past: spots(g.had[after]) },
    back: hand,
    tag: [h('b', { style: `color:${lit[after]}` }, n), h('small', null, 'IN NET')],
    side: () =>
      known.length
        ? [h('h3', null, `THE BOOK ON ${n}`), h('ul', null, known.map((q) => h('li', { class: q.good ? 'in' : 'no' }, `${q.say} ${q.of[0]}/${q.of[1]}`)))]
        : [h('h3', null, `NO LOOKING, ${n}`), h('p', { class: 'fdtip' }, 'Two corners, two speeds, and something that isn’t what it looks like.')],
    go: 'THAT’S MY SIX ▶',
    sub: `pass it to ${n}`,
    fire: (l) => {
      six = l;
      draft = blank();
      been = false;
      g.laid();
      audio.play('confirm');
      sting(hand, lit[after]);
    },
    green: !save.six?.n && !g.had.some((q) => q.length),
  });
  L.show(true);
}
