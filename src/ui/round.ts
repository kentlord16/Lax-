// PASS THE PHONE on the glass: who's in, whose go it is and what they've got to beat, and who's won it. ../round has the rules.
// The goes themselves are BARRAGE and RAPID FIRE exactly as they are, with everybody on the same seed. SIX DOWN, where you're
// shooting at each other, goes round its own way: ui/roundsix.ts.
import { between, gamePlayed } from '../ads';
import { Barrage, STEPS as SAVED } from '../barrage';
import { TEAMS, capOf, shortName } from '../data/teams';
import { ARENAS, type Arena, at } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match, MatchResult } from '../game/match';
import { lum, portrait } from '../game/render';
import { Rapid, STEPS as BURIED } from '../rapid';
import { type Game, LEAST, MOST, NAME_MAX, NICKS, type Pal, Round, type Row, bankHouse, newPal, nextColours, owes, theirs, tidy } from '../round';
import type { TeamDef } from '../sim/types';
import { myMan, persist, save, settleBarrage, settleRapid, settleRound } from '../store';
import { floorOf } from './barrage';
import { btn, cut, h, ico, modal, mount, roll, scr, sting, toast, topBar } from './dom';
import { barrageStage, gearFor, heroShow, rapidStage, standOn } from './game';
import { soon } from './gearpic';
import { mainMenu } from './menus';
import { sixRound } from './roundsix';
import { slapOn } from './stickers';

const GOALIE = 5;
const LEFT = -0.2;
const num = (v: number) => Math.round(v).toLocaleString('en-US');
const SAME = 'One phone between you. Everybody gets exactly the same shots, and the best score takes it.';
const GAMES: Record<Game, { name: string; d: string; icon: string; c: string; say: string }> = {
  barrage: { name: 'BARRAGE', d: 'you’re in net', icon: 'barrage', c: '#9be82b', say: SAME },
  rapid: { name: 'RAPID FIRE', d: 'sixty seconds', icon: 'rapid', c: '#ff4a3a', say: SAME },
  six: { name: 'SIX DOWN', d: 'at each other', icon: 'six', c: '#35e0ff', say: 'Six shots for whoever’s next. They stop what they can, then lay six for the one after.' },
};
/** What to have next, for a change. */
const OTHER: Record<Game, Game> = { barrage: 'rapid', rapid: 'six', six: 'barrage' };
const TH = ['', '1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];

let game: Game = 'barrage';
/** Being last costs you something. */
let owing = true;
let out: () => void = mainMenu;
/** Tonight's: the scores, the floor it's on, who's shooting at you, and the floor itself once it's up. */
let N: Round | null = null;
let arena: Arena = ARENAS[0];
let foe: TeamDef = TEAMS[0];
let m: Match | null = null;
/** How many things have been owed tonight, so the same one doesn't come up again. */
let owed = Math.floor(Math.random() * 99);

/** His crew, with him in it: it's his name on the back of the shirt. */
function crewOf(p: Pal): TeamDef {
  const t = p.t === 'mine' ? save.crew : TEAMS.find((q) => q.id === p.t) || save.crew;
  const him = [GOALIE, manOf(t, 'rapid')];
  return { ...t, roster: t.roster.map((q, i) => (him.includes(i) ? { ...q, name: p.n } : q)) };
}
const manOf = (t: TeamDef, g: Game) => (g !== 'rapid' ? GOALIE : t.id === save.crew.id ? myMan() : capOf(t));
/** The one of his colours you can read in the dark. */
const lit = (t: TeamDef) => [t.c1, t.c2, t.c3].find((c) => lum(c) > 0.36) || '#ffffff';
const newSeed = () => 1 + Math.floor(Math.random() * 4294967290);
const say = (t: string) => audio.say(t);

/** Whoever was in last time, or you and somebody. */
function lineUp(): Pal[] {
  const l = (save.pals ||= [{ n: tidy(save.name || shortName(save.crew.roster[myMan()].name)) || 'YOU', t: 'mine' }]);
  while (l.length < LEAST) l.push(newPal(l));
  return l;
}

/** The way in, from wherever there's something to pass round. */
export const passItBtn = (g: Game, back: () => void) => btn('PASS THE PHONE', () => roundScreen(g, back), 'sm rfez', '2 to 6 of you');

// ------------------------------------------------------------ who's in

/** Who's playing, and what. */
export function roundScreen(g: Game = game, back: () => void = out) {
  game = g;
  out = back;
  N = m = null;
  const l = lineUp();
  standOn(save.crew, manOf(save.crew, game), 'home', floorOf(l.length), 0);
  const row = h('div', { class: 'ppl' });
  const foot = h('div', { class: 'ppfoot' });
  const best = h('div', { class: 'pphouse' });
  const how = h('p', { class: 'ppsay' });

  const card = (i: number): HTMLElement => {
    const p = l[i];
    const t = crewOf(p);
    const cv = h('canvas');
    soon(() => cv.isConnected && portrait(cv, t, manOf(t, game), false, false, i % 2 ? 0.62 : 0.42, game !== 'rapid' ? 'mask' : 'mug'));
    const again = () => el.replaceWith(card(i));
    const el = h(
      'div',
      { class: 'ppc', style: `--c:${t.c1};--d:${t.c2};--k:${lit(t)}` },
      h('button', { class: 'ppf', 'aria-label': `Somebody else’s colours for ${p.n}`, onclick: () => {
        p.t = nextColours(l, i);
        persist();
        audio.play('click');
        again();
      } }, cv, h('em', null, i + 1), h('i', null, '↻')),
      h('button', { class: 'ppn', 'aria-label': `Change the name ${p.n}`, onclick: () => (audio.play('click'), rename(l, i, () => (again(), feet()))) }, h('b', { class: p.n.length > 7 ? 'long' : '' }, p.n), ico('pencil')),
      h('small', null, p.t === 'mine' ? 'YOUR CREW' : t.name.toUpperCase()),
      l.length > LEAST
        ? h('button', { class: 'pprm', 'aria-label': `${p.n}’s not playing`, onclick: () => {
            l.splice(i, 1);
            persist();
            audio.play('back');
            cards();
            feet();
          } }, '✕')
        : null,
    );
    return el;
  };
  const cards = () => {
    row.style.setProperty('--n', String(Math.min(MOST, l.length + 1)));
    row.replaceChildren(
      ...l.map((_, i) => card(i)),
      ...(l.length < MOST
        ? [h('button', { class: 'ppadd', onclick: () => {
            l.push(newPal(l));
            persist();
            audio.play('confirm');
            cards();
            feet();
          } }, h('b', null, '+'), h('span', null, 'SOMEBODY ELSE'))]
        : []),
    );
  };
  const feet = () => {
    const H = save.house?.[game];
    how.textContent = GAMES[game].say;
    best.replaceChildren(...(H ? [h('small', null, 'HOUSE BEST'), h('b', null, num(H.p)), h('em', null, H.n)] : []));
    foot.replaceChildren(
      ...(Object.keys(GAMES) as Game[]).map((k) => {
        const q = GAMES[k];
        const b = h('button', { class: 'ppg' + (k === game ? ' on' : ''), style: `--k:${q.c}`, onclick: () => {
          if (k === game) return;
          game = k;
          audio.play('click');
          cards();
          feet();
        } }, ico(q.icon), h('div', null, h('b', null, q.name), h('small', null, q.d)));
        return b;
      }),
      h('button', { class: 'ppo' + (owing ? ' on' : ''), onclick: () => {
        owing = !owing;
        audio.play('click');
        feet();
      } }, h('i', null, owing ? '✓' : ''), h('div', null, h('b', null, 'LAST PLACE OWES'), h('small', null, owing ? 'something daft' : 'nothing'))),
      btn('LET’S GO ▶', () => begin(l), 'pri big', `${l[0].n} ${game === 'six' ? 'SHOOTS' : 'GOES'} FIRST`),
    );
  };
  cards();
  feet();
  mount(
    scr(
      'live ppx',
      topBar('PASS THE PHONE', out, h('div', { class: 'grow' }), best),
      how,
      row,
      foot,
    ),
  );
}

/** What they're called: one of these, or whatever they like. */
function rename(l: Pal[], i: number, done: () => void) {
  const inp = h('input', { type: 'text', maxLength: NAME_MAX, value: l[i].n, placeholder: 'NAME', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'What they’re called' }) as HTMLInputElement;
  const take = (s: string) => {
    const n = tidy(s);
    if (l.some((p, j) => j !== i && p.n === n)) toast('SOMEBODY’S GOT THAT ONE');
    else if (n) {
      // (somebody else altogether: they'll want it explaining)
      if (n !== l[i].n) delete l[i].k;
      l[i].n = n;
      persist();
    }
    done();
  };
  const free = NICKS.filter((n) => !l.some((p) => p.n === n)).sort(() => Math.random() - 0.5).slice(0, 8);
  const close = modal(
    'WHAT DO THEY CALL YOU?',
    [h('div', { class: 'ppren' }, inp), h('div', { class: 'ppnick' }, free.map((n) => btn(n, () => (close(), take(n)), 'sm')))],
    [['THAT’LL DO', () => take(inp.value), 'pri']],
  );
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    close();
    take(inp.value);
  });
}

// ------------------------------------------------------------ round it goes

function lay() {
  const g = N!;
  foe = TEAMS.find((t) => t.id === theirs(g.pals, g.seed))!;
  // (six at each other: an hour later every round)
  arena = g.game === 'six' ? at(ARENAS[[0, 4, 1, 2][g.seed % 4]], Math.min(8, g.n - 1)) : g.game === 'barrage' ? floorOf(g.seed) : ARENAS[g.seed % ARENAS.length];
  m = null;
}

function begin(l: Pal[]) {
  N = new Round(l.map((p) => ({ ...p })), game, newSeed());
  lay();
  sting(handOver, lit(crewOf(N.pals[0])));
}

/** The lines on the board. `hot`: who's just been. */
function lines(rows: Row[], hot: number): HTMLElement[] {
  const g = N!;
  const top = g.game === 'six' ? 12 : Math.max(1, rows[0].p || 0);
  const king = g.king;
  return rows.map((r, i) => {
    const t = crewOf(g.pals[r.who]);
    const w = g.wins[r.who];
    return h(
      'li',
      { class: (r.who === hot ? 'hot ' : '') + (r.p === null ? 'yet' : r.place === 1 ? 'top' : ''), style: `--c:${lit(t)};--i:${i};--w:${r.p === null ? 0 : Math.max(3, (r.p / top) * 100)}%` },
      h('em', null, r.place || '·'),
      h('b', null, g.pals[r.who].n),
      w ? h('i', { class: r.who === king ? 'king' : '' }, `★${w}`) : null,
      r.p !== null && r.put !== undefined ? h('small', null, r.put === null ? '' : `${r.put} IN`, r.kept === null || r.kept === undefined ? '' : `${r.put === null ? '' : ' · '}${r.kept} STOPPED`) : null,
      h('span', null, r.p === null ? (r.who === hot ? '' : r.who === g.up ? 'UP NEXT' : '') : num(r.p)),
    );
  });
}
/** Everybody, best first, and the ones still to come. */
const board = (rows = N!.table(), hot = -1) => h('ol', { class: 'ppb', style: `--n:${rows.length}` }, lines(rows, hot));

/** He's been: up the board he goes, and everybody he's gone past moves down one. */
function slot(ol: HTMLElement, was: Row[], now: Row[], hot: number) {
  const step = ol.children.length > 1 ? (ol.children[1] as HTMLElement).offsetTop - (ol.children[0] as HTMLElement).offsetTop : 30;
  ol.classList.add('pset');
  ol.replaceChildren(...lines(now, hot));
  now.forEach((r, i) => {
    const d = was.findIndex((q) => q.who === r.who) - i;
    if (d) ol.children[i].animate?.([{ transform: `translateY(${d * step}px)` }, { transform: 'none' }], { duration: 260 + Math.abs(d) * 60, easing: 'cubic-bezier(.2,.9,.3,1)' });
  });
}

/** Whoever's next: there he is, and that's what he's got to beat. Nothing starts till he says so. */
function handOver() {
  const g = N!;
  if (g.game === 'six') {
    const crew = g.pals.map(crewOf);
    return sixRound({ g, arena, crew, lit: crew.map(lit), board, slot, stop: stopIt, won: (on) => ((m = on), wonIt()) });
  }
  const p = g.pals[g.up];
  const t = crewOf(p);
  const id = manOf(t, g.game);
  const lead = g.lead;
  if (m) {
    m.handTo(t, gearFor(t));
    m.r.gl?.later(0, 0.2);
    m.rest(id, 'home', LEFT);
  } else standOn(t, id, 'home', arena, LEFT);
  audio.play('whistle', { vol: 0.5 });
  say(lead ? `${p.n}, you're up!` : `${p.n} goes first!`);
  mount(
    scr(
      'live rfres ppv',
      h(
        'div',
        { class: 'rfl', style: `--k:${lit(t)}` },
        h('small', { class: 'cvname' }, g.at ? 'PASS IT TO' : g.n > 1 ? `ROUND ${g.n} · WON THE LAST ONE, SO GOES FIRST` : 'FIRST UP'),
        h('h1', null, p.n),
        lead
          ? h('div', { class: 'ppbeat' }, h('span', null, 'BEAT'), h('b', null, num(lead.p)), h('em', { style: `--k:${lit(crewOf(g.pals[lead.who]))}` }, g.pals[lead.who].n))
          : h('p', null, 'Nothing to beat yet: you’re setting the mark. Everybody after you gets exactly the same shots.'),
        board(),
      ),
      h('div', { class: 'cvfoot' }, btn('CALL IT A NIGHT', stopIt, 'ghost'), h('div', { class: 'grow' }), btn('I’VE GOT IT ▶', () => go(g), 'pri big', GAMES[g.game].d)),
    ),
  );
}

/** Off he goes. */
function go(g: Round) {
  const p = g.pals[g.up];
  const t = crewOf(p);
  const lead = g.lead;
  const known = [...(p.k?.[g.game] || []), ...(p.t === 'mine' && g.game !== 'six' ? save[g.game]?.known || [] : [])];
  const touch = matchMedia('(pointer: coarse)').matches;
  const x = { best: lead?.p || 0, who: lead ? g.pals[lead.who].n : '', you: { n: p.n, c: lit(t) } };
  const on = () => {
    mount(null);
    if (g.game === 'barrage') {
      const run = new Barrage(g.seed, [t, foe], touch, known);
      // (never been in there: the first couple wait for him)
      run.learn = !p.k?.barrage && !(p.t === 'mine' && save.barrage?.n);
      if (m) m.defend({ run, ...x });
      else m = barrageStage({ run, ...x }, foe, arena, pause, over, t);
    } else {
      const run = new Rapid(g.seed, [t, foe], manOf(t, 'rapid'), touch, known);
      if (m) m.again({ run, ...x });
      else m = rapidStage({ run, ...x }, foe, arena, pause, over, t);
    }
  };
  sting(on, lit(t));
}

function pause() {
  if (document.querySelector('.over') || !m) return;
  const g = N!;
  const q = m;
  q.setPaused(true);
  audio.play('click');
  const run = g.game === 'barrage' ? q.o.barrage!.run : q.o.rapid!.run;
  const steps = (g.game === 'barrage' ? SAVED : BURIED).slice(1).join(', ');
  modal('PAUSED', [h('p', { class: 'rfp' }, h('b', null, num(run.score)), ` so far for ${g.pals[g.up].n}`), h('p', null, `${g.game === 'barrage' ? 'Saves' : 'Goals'} on the trot for ×2, ×3, ×4 and ×5: ${steps}.`)], [
    ['CARRY ON', () => q.setPaused(false), 'pri'],
    ['CALL IT A NIGHT', stopIt, 'red'],
  ]);
}

/** That's it for tonight, wherever it's got to. */
function stopIt() {
  sting(() => roundScreen(game), '#ffe14a');
}

/** He's been. How that looks, and then it's on to the next one on its own: it's hard to press anything with a phone on its way
 *  across a room. */
function over(r: MatchResult) {
  const g = N;
  if (!g || !m) return;
  if (r.quit) return stopIt();
  gamePlayed();
  const p = g.pals[g.up];
  const t = crewOf(p);
  const run = g.game === 'barrage' ? m.o.barrage!.run : m.o.rapid!.run;
  const pal = save.pals?.find((q) => q.n === p.n);
  for (const x of [p, pal]) if (x) (x.k ||= {})[g.game] = [...run.known];
  // (yours count for you as well, medals and all)
  const mine = p.t === 'mine' ? (g.game === 'barrage' ? settleBarrage(m.o.barrage!.run, 'free') : settleRapid(m.o.rapid!.run, 'free')) : null;
  const house = bankHouse((save.house ||= {}), g.game, p.n, run.score);
  persist();
  const was = g.table();
  const { who, place, of, past } = g.put(run.score);
  const last = of > 1 && place === of;
  const q = m;
  cut(() => q.rest(manOf(t, g.game), place === 1 && of > 1 ? 'win' : last ? 'loss' : 'home', LEFT), '#0b0c10', 60);
  const DUR = Math.min(1400, 500 + run.score / 20);
  const T = 0.35 + DUR / 1000;
  const big = h('b', { class: 'rfnum' + (run.score >= 100000 ? ' six' : '') }, '0');
  roll(big, 0, run.score, 350, DUR, '');
  const what = of === 1 ? 'THAT’S THE ONE TO BEAT' : place === 1 ? `PAST ${g.pals[past].n}` : g.done ? `${TH[place]} OF ${of}` : `${TH[place]} SO FAR`;
  const next = () => sting(g.done ? wonIt : handOver, g.done ? '#ffe14a' : lit(crewOf(g.pals[g.up])));
  const HOLD = T + (g.done ? 2.6 : 3.4);
  let gone = false;
  const on = () => {
    if (gone) return;
    gone = true;
    next();
  };
  const b = btn(g.done ? 'WHO’S WON IT? ▶' : `PASS IT TO ${g.pals[g.up].n} ▶`, on, 'pri big ppnext');
  b.style.setProperty('--h', `${HOLD}s`);
  // (whoever's just been is still hammering away at where the button is)
  b.disabled = true;
  const list = board(was, who);
  const el = scr(
    'live rfres ppv' + (place === 1 ? ' won' : ''),
    h(
      'div',
      { class: 'rfl', style: `--t:${T}s;--k:${lit(t)}` },
      h('small', { class: 'cvname' }, h('u', null, p.n), h('em', { class: place === 1 ? 'y' : '' }, what)),
      h('div', { class: 'rfsc' }, big),
      h(
        'div',
        { class: 'cvpay', style: `animation-delay:${T + 0.2}s` },
        house && (g.n > 1 || of > 1) ? h('span', { class: 'y' }, 'BEST THERE’S BEEN ON THIS PHONE') : null,
        mine?.total ? h('b', { class: 'cvcash' }, `+$${mine.total}`) : null,
        mine && mine.was && run.score > mine.was ? h('span', { class: 'y' }, 'YOUR OWN BEST, TOO') : null,
      ),
      list,
    ),
    h('div', { class: 'cvfoot' }, h('div', { class: 'grow' }), b),
  );
  mount(el);
  el.style.setProperty('--t', `${T}s`);
  setTimeout(() => (b.disabled = false), T * 1000 + 250);
  setTimeout(() => {
    if (!el.isConnected) return;
    slot(list, was, g.table(), who);
    audio.play(place === 1 ? 'bighit' : 'thud', { vol: 0.8 });
    if (place === 1 && of > 1) {
      audio.play('cheer', { vol: 0.8 });
      say(`${p.n} takes the lead!`);
    } else if (last && of > 2) audio.play('ooh', { vol: 0.7 });
    if (save.settings.vibrate) audio.buzz(place === 1 ? [30, 30, 70] : 30);
  }, T * 1000);
  const wait = () => {
    if (!el.isConnected || gone) return;
    // (somebody's looking at something, or the phone's asleep)
    if (document.hidden || document.querySelector('.over')) return void setTimeout(wait, 900);
    on();
  };
  setTimeout(wait, HOLD * 1000);
  audio.play(place === 1 ? 'win' : 'lose', { vol: 0.5 });
}

/** All of you have been: whose it is, what the last one owes, and whether you're having another. */
function wonIt() {
  const g = N!;
  const w = g.winner;
  const p = g.pals[w];
  const t = crewOf(p);
  const lose = g.pals[g.last];
  const res = settleRound(g);
  m!.handTo(t, gearFor(t));
  m!.r.gl?.later(0, 0.2);
  m!.rest(manOf(t, g.game), 'win', LEFT);
  slapOn(1900);
  const task = h('span', null, owes(g.seed, owed));
  const other = OTHER[g.game];
  const again = (k: Game) =>
    between('round', () => {
      owed++;
      game = k;
      g.again(newSeed(), k);
      lay();
      sting(handOver, lit(crewOf(g.pals[g.up])));
    });
  mount(
    scr(
      'live rfres ppv ppend won',
      h(
        'div',
        { class: 'rfl', style: `--k:${lit(t)}` },
        h('small', { class: 'cvname' }, `${GAMES[g.game].name} · ROUND ${g.n}`, g.wins[w] > 1 ? h('em', { class: 'y' }, `${g.wins[w]} TONIGHT`) : null, g.tight ? h('em', null, 'LEVEL: THE BETTER STOPS SETTLED IT') : null),
        h('h1', null, p.n, h('small', null, 'TAKES IT')),
        owing
          ? h(
              'div',
              { class: 'ppowe' },
              h('small', null, 'LAST PLACE OWES'),
              h('b', { style: `--k:${lit(crewOf(lose))}` }, lose.n),
              task,
              h('button', { 'aria-label': 'Something else', onclick: () => {
                audio.play('click');
                task.textContent = owes(g.seed, ++owed);
              } }, '↻'),
            )
          : null,
        board(g.table(), w),
      ),
      h(
        'div',
        { class: 'cvfoot' },
        btn('CALL IT A NIGHT', () => between('round', () => roundScreen(g.game)), 'ghost'),
        res.cash ? h('div', { class: 'pppay' }, h('b', null, `+$${res.cash}`), h('small', null, 'FOR THE PHONE')) : null,
        h('div', { class: 'grow' }),
        btn(GAMES[other].name, () => again(other), 'ghost', 'same lot of you'),
        btn('AGAIN ↻', () => again(g.game), 'pri big', `${p.n} ${g.game === 'six' ? 'SHOOTS FIRST' : 'SETS THE MARK'}`),
      ),
    ),
  );
  audio.play('win', { vol: 0.9 });
  audio.play('cheer', { vol: 0.9 });
  say(`${p.n} takes it!`);
  setTimeout(() => m && N === g && g.done && heroShow(), 260);
}
