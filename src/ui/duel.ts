// A FRIEND IN NET, on the glass: SIX DOWN by message. ../duel has the rules and what goes in a link; this is opening one, seeing
// how they got on with yours, getting in net for theirs, and laying six out to send back. It's all on the one floor, and it's a
// round later at night every time.
import { between, gamePlayed } from '../ads';
import { Again, type Aim, SIX, type Stand, type Tried, cardOf, readUp } from '../six';
import { LID_NAMES } from '../data/gear';
import { MASKS } from '../data/masks';
import { starterCrew } from '../data/teams';
import { type Duel, type Msg, ROUNDS, SAYS, type Settled, type Who, answer, before, book, faced, fit, goals, got, need, next, opened, opener, owes, paceOf, readMsg, receive, roundOf, spots, tidy, writeMsg } from '../duel';
import { ARENAS, at } from '../game/arenas';
import { audio } from '../game/audio';
import { CUT_NAMES } from '../game/crew3';
import type { Room } from '../game/netfront';
import { lum } from '../game/render';
import { daySeed } from '../run';
import type { TeamDef } from '../sim/types';
import { asWho, duelLink, myTag, newChallengeId, persist, save, settleDuel } from '../store';
import { type Kid, brag, btn, cut, h, modal, mount, roll, scr, sting, toast, topBar } from './dom';
import { heroShow } from './game';
import { maskPic } from './mask';
import { mainMenu } from './menus';
import { rateMoment } from './nudges';
import { Floor, Loader, touch } from './sixload';

const COL = '#35e0ff';
const LEFT = -0.2;
const COUNT = ['NONE', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'ALL SIX'];
const newSeed = () => 1 + Math.floor(Math.random() * 4294967290);

// ------------------------------------------------------------ whoever it is

const crews = new Map<string, TeamDef>();
/** Their crew, as far as a link can say: the name, the colours, what's on the goalie's head, and theirs on the back. */
function crewOf(q: Who): TeamDef {
  // (two crews nobody's named or coloured in yet look just the same: theirs wears it the other way round)
  const twin = q.c[0].toLowerCase() === save.crew.c1.toLowerCase();
  const key = [q.n, q.w, q.c, q.m, q.cut, q.lid, twin].join('|');
  let t = crews.get(key);
  if (!t) {
    const b = starterCrew(daySeed(q.n + q.w));
    const look = { cut: q.cut % CUT_NAMES.length, lid: q.lid % LID_NAMES.length, mask: q.m < MASKS.length ? q.m : 0 };
    t = { ...b, ...look, id: 'pal', name: q.w, abbr: q.w.slice(0, 3).toUpperCase(), hood: '', c1: q.c[twin ? 1 : 0], c2: q.c[twin ? 0 : 1], c3: q.c[2], roster: b.roster.map((p, i) => ({ ...p, id: 'pal-' + i, ...(i === 5 ? { name: q.n } : {}) })) };
    crews.set(key, t);
  }
  return t;
}
/** Nobody in particular: whoever opens it. */
const ANYBODY: Who = { n: '?', w: 'Whoever Opens It', c: ['#4a4e5a', '#d6d9e0', '#1a1b20'], m: 0, cut: 0, lid: 2 };
/** The one of their colours you can read in the dark. */
const lit = (t: TeamDef) => [t.c1, t.c2, t.c3].find((c) => lum(c) > 0.36) || '#ffffff';
/** Their name with something belonging to it. */
const s = (n: string) => `${n}’${/S$/.test(n) ? '' : 'S'}`;

// ------------------------------------------------------------ the floor

let F: Floor | null = null;
let L: Loader | null = null;
let where = '';
let hour = 0;
let out: () => void = mainMenu;
/** There's been a go since they came in: there might be an advert on the way out. */
let been = false;
/** Sixes started on and not sent. */
const drafts = new Map<string, (Aim | null)[]>();

const NOBODY = (): Stand => new Again([]);
const wide = (): Room => ({ top: innerHeight * 0.2, foot: innerHeight * 0.86, x: innerWidth * 0.25 });

function clear() {
  L?.off();
  L = null;
  if (F?.live) F.on = () => {};
}
/** Whoever's in net and whoever's shooting, on whichever floor it is you two are at it on. */
function floor(d: Duel | null, seed: number, keeper: TeamDef, shooters: TeamDef, who: Stand | null, face: Room | null): Floor {
  const a = ARENAS[[0, 4, 1, 2][daySeed(d?.i || 'anybody') % 4]];
  const hr = d ? Math.min(8, roundOf(d) - 1) : 0;
  if (F?.live && where === a.id) {
    F.change(seed, keeper, shooters, who, face);
    if (hr !== hour) F.m.r.gl?.later(hr, 2.4);
  } else F = new Floor(seed, keeper, shooters, at(a, hr), who, face, pause);
  where = a.id;
  hour = hr;
  return F;
}
/** Stood in their net, to one side, for as long as this is up. */
function stood(el: HTMLElement) {
  F!.look(wide(), true);
  window.addEventListener('resize', function on() {
    if (!el.isConnected) return window.removeEventListener('resize', on);
    if (F?.live && F.m.front?.face) F.look(wide(), true);
  });
}
/** That's enough for now. */
function leave() {
  clear();
  F = null;
  const go = out;
  if (been) between('duel', go);
  else go();
  been = false;
}

// ------------------------------------------------------------ how it stands

/** Rounds each. `was`: what it was before this one, so the new ones can land. */
function score(p: [number, number], n: string, was?: [number, number]) {
  const side = (k: 0 | 1) => h('i', { class: k ? 'them' : 'you' }, Array.from({ length: ROUNDS }, (_, i) => h('u', { class: i < p[k] ? (was && i >= was[k] ? 'on new' : 'on') : '' })));
  return h('div', { class: 'fds', role: 'img', 'aria-label': `You ${p[0]}, ${n} ${p[1]}. First to ${ROUNDS}` }, h('b', null, 'YOU'), side(0), h('em', null, `${p[0]}–${p[1]}`), side(1), h('b', null, n));
}
const worth = (x: number) => (x > 1 ? h('em', { class: 's6h', style: '--c:#ffe14a' }, `WORTH ${x}`) : null);
/** Six in a row: how each of them went. */
const strip = (r: readonly (Tried | undefined)[], net = false) => h('div', { class: 's6grid pop fdstrip' + (net ? ' net' : '') }, h('i', null, r.map((t, i) => h('u', { class: t?.m || '', style: `--i:${i * 3}` }))));

// ------------------------------------------------------------ everybody you're at it with

export function duelScreen(back: () => void = out) {
  out = back;
  clear();
  const l = (save.duels = tidy((save.duels || []).filter((d) => !d.in || readMsg(d.in)), Date.now()));
  persist();
  const green = !save.seenIntro;
  const him = l[0] ? crewOf(l[0]) : save.crew;
  floor(l[0] || null, 1, him, save.crew, NOBODY(), wide());
  const row = (d: Duel) => {
    const t = crewOf(d);
    const mine = next(d) !== 'wait';
    return h(
      'button',
      { class: 'fdr' + (mine ? ' go' : ''), style: `--c:${lit(t)}`, onclick: () => (audio.unlock(), mine ? sting(() => open(d), lit(t)) : waiting(d)) },
      maskPic(t, '', 0.34),
      h('div', null, h('b', null, d.n), h('small', null, d.k[0] + d.k[1] ? `${d.k[0]}–${d.k[1]} IN MATCHES` : t.name.toUpperCase())),
      score(d.p, d.n),
      h('span', null, mine ? 'YOUR GO ▶' : 'WAITING'),
    );
  };
  const sent = save.duelOut;
  const el = scr(
    'live rapidx s6f fdx',
    topBar('A FRIEND IN NET', leave, h('div', { class: 'grow' }), btn('GOT SENT ONE?', paste, 'ghost sm')),
    h(
      'div',
      { class: 'rfl' },
      l.length
        ? h('div', { class: 'fdl' }, l.map(row), sent ? h('button', { class: 'fdr out', onclick: again }, h('i', { class: 'fdq' }, '?'), h('div', null, h('b', null, 'SIX OUT THERE'), h('small', null, 'NOBODY’S HAD A GO YET')), h('span', null, 'SEND IT ON')) : null)
        : [
            h('h1', null, sent ? 'OFF THEY’VE GONE' : 'STOP THIS!'),
            h('ol', { class: 'fdhow' }, [
              [sent ? '✔' : '1', 'You lay six shots out, and send them the link.'],
              ['2', 'They get in net, stop what they can, and lay six out for you.'],
              ['3', 'Most goals takes the round. First to three. Loser owes.'],
            ].map(([n, t]) => h('li', { class: n === '✔' ? 'done' : '' }, h('b', null, n), t))),
            h('p', { class: 'note' }, 'It opens in their browser. Nothing to install, and they don’t have to be there when you are.'),
          ],
      h(
        'div',
        { class: 'rfgo' },
        green ? btn('PLAY ▶', () => ((been = false), leave()), 'pri big', 'there’s a whole game behind this') : null,
        btn(l.length || sent ? 'SIX FOR SOMEBODY NEW' : 'SIX FOR SOMEBODY ▶', () => sting(() => lay(null), COL), green ? '' : l.some((d) => d.in) ? 'big' : 'pri big', 'a mate, a group chat, anybody'),
        !l.length && sent ? btn('SEND IT AGAIN', again, '', 'as many people as you like') : null,
      ),
    ),
  );
  mount(el);
  stood(el);
}

/** The same six again, for anybody. */
const again = () => brag(FIRST, duelLink(save.duelOut!.raw));
const FIRST = 'Six shots, all for you. Get in net, stop what you can, then send me six back:';
const BACK = 'I’ve had your six. Come and see how they got on, then it’s you in net:';

function waiting(d: Duel, had = false) {
  audio.play('click');
  modal(had ? 'YOU’VE HAD YOUR GO AT THAT ONE' : `WAITING ON ${d.n}`, [h('p', null, had ? `It’s ${s(d.n)} go. ` : '', 'Links get lost. You can always send them the same one again.')], [
    ['OK', () => {}, 'ghost'],
    ...(d.out ? [['SEND IT AGAIN', () => brag(BACK, duelLink(d.out!)), 'pri'] as [string, () => void, string]] : []),
    ['TAKE THEM OFF', () => ((save.duels = save.duels!.filter((q) => q !== d)), persist(), duelScreen()), 'ghost'],
  ]);
}

/** In the app a link opens in the browser, so it can be brought in by hand. */
function paste() {
  audio.play('click');
  const inp = h('input', { type: 'text', placeholder: 'PASTE THE LINK', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'The link you were sent' }) as HTMLInputElement;
  const take = () => {
    const m = /six=([^&#\s]+)/.exec(inp.value) || /^([\w+.-]{60,})$/.exec(inp.value.trim());
    if (!m) return toast('THAT’S NOT ONE OF THEM');
    close();
    let v = m[1];
    try {
      v = decodeURIComponent(v);
    } catch {
      /* as it is, then */
    }
    duelIn(v, out);
  };
  const close = modal('GOT SENT ONE?', [h('p', null, 'If tapping it took you somewhere else, copy it and put it in here.'), h('div', { class: 'ppren' }, inp)], [['NOT NOW', () => {}, 'ghost']]);
  document.querySelector('.over .foot')?.append(btn('OPEN IT ▶', take, 'pri'));
  inp.addEventListener('keydown', (e) => e.key === 'Enter' && take());
  // (it's most likely just been copied)
  void navigator.clipboard?.readText?.().then((t) => /six=/.test(t) && !inp.value && (inp.value = t), () => {});
}

// ------------------------------------------------------------ one's come in

/** Somebody's sent this. */
export function duelIn(raw: string, back: () => void = mainMenu) {
  out = back;
  F = null;
  const M = readMsg(raw);
  const list = (save.duels ||= []);
  const under = (title: string, text: string, acts: [string, () => void, string?][] = [['OK', () => {}, 'pri']]) => (duelScreen(back), modal(title, [h('p', null, text)], acts));
  if (!M) return under('SOMETHING FELL OFF THAT ONE', 'The link’s lost a piece on the way here. Ask them to send it again.');
  if (M.o === myTag()) return under('THAT ONE’S FROM YOU', 'It wants somebody else’s phone. Send it to them, and see what they stop.');
  const take = () => {
    const { d, had } = receive(list, raw, M, newChallengeId().slice(0, 6), Date.now());
    if (M.t > 1) delete save.duelOut;
    persist();
    if (had) return duelScreen(back), waiting(d, true);
    sting(() => open(d), lit(crewOf(d)));
  };
  // (posted in front of everybody, and it's somebody else's answer. Or it's you, on a different phone)
  if (M.u && M.u !== myTag() && !list.some((d) => d.i === M.i)) return under('IS THAT ONE FOR YOU?', `${M.n} sent it back to whoever sent them six. If that was you on another phone, carry on.`, [['NOT ME', () => {}, 'ghost'], ['THAT WAS ME ▶', take, 'pri']]);
  take();
}

/** Wherever it's got to with them. */
export function open(d: Duel) {
  const n = next(d);
  if (n === 'lay') return lay(d);
  if (n === 'wait') return duelScreen(), waiting(d);
  meet(d);
}

/** Who it is, what they've got to say for themselves, and how it stands. */
function meet(d: Duel) {
  clear();
  const M = readMsg(d.in)!;
  const t = crewOf(d);
  const see = next(d) === 'see';
  const q = see ? before(M) : d;
  floor(d, see ? M.b!.s : M.s, t, save.crew, NOBODY(), wide());
  const w = book(d.mine, (k) => cardOf(k).name).find((b) => b.good && b.of[1] > 1);
  const el = scr(
    'live rapidx s6f fdm',
    topBar('A FRIEND IN NET', () => duelScreen(), h('div', { class: 'grow' }), q.k[0] + q.k[1] ? h('div', { class: 'cash' }, `MATCHES ${q.k[0]}–${q.k[1]}`) : null),
    h(
      'div',
      { class: 'rfl', style: `--k:${lit(t)}` },
      h('small', { class: 'cvname' }, `ROUND ${roundOf(q)} · FIRST TO ${ROUNDS}`, worth(q.x)),
      h('h1', { class: d.n.length > 10 ? 'long' : '' }, d.n),
      h('b', { class: 'fdsay' }, `“${SAYS[M.y] || SAYS[0]}”`),
      M.t > 1 ? score(q.p, d.n) : null,
      h(
        'p',
        null,
        M.t === 1
          ? `Six shots, all from ${d.n}. Get your stick to as many as you can: what gets by you is theirs. Then you lay six out for them.`
          : see
            ? got(M) === null
              ? `${d.n}’s been in net for your six, and that’s the round. See how they got on.`
              : `${d.n}’s been in net. See how your six got on, then get in there and stop theirs.`
            : `Their six are on the way.${w ? ` Look out for ${w.say.toLowerCase()}: ${w.of[0]} of ${w.of[1]} have got by you.` : ''}`,
      ),
      h('div', { class: 'rfgo' }, see ? btn('SEE HOW THEY DID ▶', () => watch(d, M), 'pri big', `${d.n} against your six`) : btn('GET IN NET ▶', () => sting(() => net(d), lit(t)), 'pri big', 'six to stop')),
    ),
  );
  mount(el);
  stood(el);
  audio.play('whistle', { vol: 0.4 });
}

// ------------------------------------------------------------ how they got on with yours

function watch(d: Duel, M: Msg) {
  const f = F!;
  const { l, r } = M.b!;
  audio.play('confirm');
  L = new Loader(f, { l: [...l], watch: true, pal: { past: [] }, back: () => meet(d), tag: [h('b', null, d.n), h('small', null, 'IN NET')], go: '', fire: () => {} });
  const ld = L;
  // (a thumb on it and it gets a move on)
  const quick = (v: number) => (e: Event) => {
    if (v > 1 && (e.target as HTMLElement).closest('button')) return;
    f.m.hurry = v;
  };
  ld.el.onpointerdown = quick(2.6);
  ld.el.onpointerup = ld.el.onpointercancel = quick(1);
  f.R.pace = paceOf(roundOf(before(M)));
  f.on = (n) => {
    if (n.k === 'ring' || n.k === 'pass') ld.tell(n.q.i!);
    else if (n.k === 'save' || n.k === 'goal' || n.k === 'boom') ld.tell(n.q.i!, r[n.q.i!]);
    else if (n.k === 'over') verdict(d, M);
  };
  ld.show();
  setTimeout(() => ld.el.isConnected && f.R.idle && f.R.go(l, new Again(r)), 450);
}

/** That's how they did; and if they'd had their six first, that's the round. */
function verdict(d: Duel, M: Msg) {
  const f = F!;
  f.m.hurry = 1;
  if (!L?.el.isConnected) return;
  const q = opened(M);
  const g = goals(M.b!.r);
  const new1 = !d.saw;
  d.saw = 1;
  const pay = new1 ? settleDuel({ round: q?.won === 1, match: q?.over === 1 }) : null;
  persist();
  if (q?.over) return whole(d, q, [g, M.b!.h!], M.b!.s, true, pay);
  const head = q ? (q.won > 0 ? 'YOUR ROUND' : q.won < 0 ? `${s(d.n)} ROUND` : 'LEVEL') : g ? `${COUNT[g]} WENT IN` : 'NOT ONE OF THEM';
  const text = q
    ? q.won
      ? `YOU ${g}, ${d.n} ${M.b!.h}`
      : `${g} EACH. THE NEXT ONE’S WORTH ${q.x}`
    : g
      ? need(g) === SIX
        ? 'STOP ALL SIX AND IT’S YOUR ROUND'
        : `STOP ${need(g)} AND IT’S YOUR ROUND`
      : 'STOP ALL SIX AND IT’S LEVEL';
  const go = () => sting(() => net(d), lit(crewOf(d)));
  L.el.append(
    h(
      'div',
      { class: 'fdv' + (q ? (q.won > 0 ? ' won' : q.won < 0 ? ' lost' : '') : g > 3 ? ' won' : '') },
      h('div', null, h('b', null, head), h('span', null, text, M.b!.n > 1 ? h('em', null, `TOOK THEM ${M.b!.n} LOOKS`) : null)),
      q ? score(q.p, d.n, before(M).p) : null,
      pay?.total ? h('b', { class: 'cvcash' }, `+$${pay.total}`) : null,
      btn('GET IN NET ▶', go, 'pri big', q ? `round ${roundOf(q)}` : 'theirs are next'),
    ),
  );
  audio.play(q ? (q.won > 0 ? 'win' : 'lose') : g > 2 ? 'cheer' : 'ooh', { vol: 0.7 });
}

// ------------------------------------------------------------ in net

/** Six of theirs. Nothing starts till there's a thumb down. */
function net(d: Duel) {
  clear();
  const M = readMsg(d.in)!;
  const t = crewOf(d);
  const f = floor(d, M.s, save.crew, t, null, null);
  // (never been in there before: the first couple wait)
  f.R.learn = !save.barrage?.n && !save.duels?.some((q) => q.mine.length);
  f.R.pace = paceOf(roundOf(d));
  f.on = (n) => n.k === 'over' && after(d, M);
  ready(f, `SIX FROM ${d.n}`, () => {
    d.looks = (d.looks || 0) + 1;
    persist();
    f.R.go(M.l, null);
  });
}
/** In you go, and it's off the moment there's a thumb down. */
function ready(f: Floor, who: string, go: () => void) {
  const el = scr('live fdg', h('div', null, h('small', null, who), h('b', null, touch() ? 'THUMB DOWN WHEN YOU’RE READY' : 'READY WHEN YOU ARE'), h('span', null, touch() ? 'Slide it, and your stick goes with it. Get to each ring as it closes.' : 'Your stick goes where you point. Get to each ring as it closes.')));
  mount(el);
  const t0 = performance.now();
  const tick = setInterval(() => {
    if (!el.isConnected || !f.live) return clearInterval(tick);
    if (!f.m.ctl.moved || f.m.paused || performance.now() - t0 < 900) return;
    clearInterval(tick);
    el.classList.add('off');
    audio.play('ready', { vol: 0.8 });
    go();
  }, 50);
}

function pause() {
  const m = F?.m;
  if (!m || document.querySelector('.over')) return;
  m.setPaused(true);
  audio.play('click');
  const n = F!.R.tried.filter((t) => t && t.m !== 'in').length;
  modal('PAUSED', [h('p', null, F!.R.idle ? 'They’ve not started yet.' : `${n} stopped so far. Leave now and you’ll be starting them again, and they’ll get to hear about it.`)], [
    ['CARRY ON', () => m.setPaused(false), 'pri'],
    ['LEAVE IT', () => (m.setPaused(false), duelScreen()), 'ghost'],
  ]);
}

/** All six have been. */
function after(d: Duel, M: Msg) {
  const f = F!;
  const r = f.R.tried.map((t) => t!);
  const g = got(M);
  const was = before(M).p;
  const no = roundOf(d);
  const q = faced(d, r);
  const c = goals(r);
  const n = SIX - c;
  const pay = settleDuel({ stops: n, round: q?.won === 1, match: q?.over === 1 });
  gamePlayed();
  been = true;
  if (q?.over) return whole(d, q, [g!, c], M.s, false, pay, r);
  const mood = q ? (q.won > 0 ? 'win' : q.won < 0 ? 'loss' : 'home') : n > 3 ? 'win' : n < 2 ? 'loss' : 'home';
  cut(() => f.m.rest(5, mood, LEFT), '#0b0c10', 60);
  const cash = h('b', { class: 'cvcash' }, '$0');
  roll(cash, 0, pay.total, 700, 450, '+$');
  const el = scr(
    'live rfres s6end fde' + (mood === 'win' ? ' won' : ''),
    h(
      'div',
      { class: 'rfl' },
      h('small', { class: 'cvname' }, `ROUND ${no} · YOU AND ${d.n}`),
      h('h1', null, n ? `STOPPED ${COUNT[n]}` : 'STOPPED NONE'),
      h('div', { class: 'fdrow' }, strip(r, true), q ? h('b', { class: 'fdres' }, `YOU ${g}, ${d.n} ${c}`) : null),
      h(
        'p',
        null,
        q
          ? q.won > 0
            ? `That’s your round${q.pts > 1 ? `, and it was worth ${q.pts}` : ''}. You shoot first in the next one.`
            : q.won < 0
              ? `${s(d.n)} round${q.pts > 1 ? `, and it was worth ${q.pts}` : ''}. You shoot first in the next one.`
              : `Level, so it’s nobody’s. The next one’s worth ${q.x}, and you shoot first.`
          : c === SIX
            ? 'Every one of them. Put all six back and it’s level.'
            : c
              ? `${d.n}’s put ${c} by you. Put ${c + 1} back and it’s your round.`
              : 'Nothing got by. Put one back and it’s your round.',
      ),
      q ? score(q.p, d.n, was) : null,
      h('div', { class: 'cvpay' }, pay.total ? cash : null, pay.xp ? h('span', null, `+${pay.xp} XP`) : null),
    ),
    h('div', { class: 'cvfoot' }, btn('LATER', () => duelScreen(), 'ghost'), h('div', { class: 'grow' }), btn(`SIX FOR ${d.n} ▶`, () => sting(() => lay(d), COL), 'pri big', 'your turn to shoot')),
  );
  mount(el);
  audio.play(mood === 'win' ? 'win' : mood === 'loss' ? 'lose' : 'horn', { vol: 0.7 });
  if (mood === 'win') setTimeout(() => el.isConnected && heroShow(), 400);
}

// ------------------------------------------------------------ first to three

/** That's the match, whoever's found out. `far`: it's them that's stood there, and there's six of theirs still to stop. */
function whole(d: Duel, q: Settled, n: [number, number], seed: number, far: boolean, pay: ReturnType<typeof settleDuel> | null, r?: Tried[]) {
  const f = F!;
  const won = q.over > 0;
  clear();
  cut(() => f.m.rest(5, won !== far ? 'win' : 'loss', LEFT), '#0b0c10', 60);
  const cash = h('b', { class: 'cvcash' }, '$0');
  if (pay) roll(cash, 0, pay.total, 700, 600, '+$');
  const el = scr(
    'live rfres s6end fde fdw' + (won ? ' won' : ''),
    h(
      'div',
      { class: 'rfl' },
      h('small', { class: 'cvname' }, `THE LAST ROUND: YOU ${n[0]}, ${d.n} ${n[1]}`, q.k[0] + q.k[1] > 1 ? h('em', null, `${q.k[0]}–${q.k[1]} IN MATCHES`) : null),
      h('h1', null, won ? `YOU’VE HAD ${d.n}` : `${d.n} TAKES IT`),
      score(q.at.map((v) => Math.min(ROUNDS, v)) as [number, number], d.n, [Math.max(0, q.at[0] - (won ? q.pts : 0)), Math.max(0, q.at[1] - (won ? 0 : q.pts))]),
      r ? strip(r, true) : null,
      h('div', { class: 'fdowe' }, h('small', null, won ? `${d.n} OWES YOU` : `YOU OWE ${d.n}`), h('b', null, owes(seed))),
      h('div', { class: 'cvpay' }, pay?.total ? cash : null, pay?.xp ? h('span', null, `+${pay.xp} XP`) : null),
    ),
    h('div', { class: 'cvfoot' }, btn('LATER', () => duelScreen(), 'ghost'), h('div', { class: 'grow' }), far ? btn('GO AGAIN ▶', () => sting(() => net(d), lit(crewOf(d))), 'pri big', 'their six are in already') : btn('GO AGAIN ▶', () => sting(() => lay(d), COL), 'pri big', `six for ${d.n}`)),
  );
  mount(el);
  audio.play(won ? 'win' : 'lose', { vol: 0.9 });
  if (won) {
    audio.play('horn', { vol: 0.6 });
    setTimeout(() => el.isConnected && !far && heroShow(), 400);
    if (pay) rateMoment({ won: true, streak: 0, big: true });
  }
}

// ------------------------------------------------------------ six for them

/** What there is to go on. */
function known(d: Duel | null): Kid[] {
  if (!d) return [h('h3', null, 'WHO’S IT FOR?'), h('p', { class: 'fdtip' }, 'Anybody. Send it to a friend, or drop it in a group chat and take them all on at once.'), h('p', { class: 'fdtip' }, 'Keep them guessing: two corners, two speeds, and something that isn’t what it looks like.')];
  const M = readMsg(d.in)!;
  const b = book(d.hist, (k) => cardOf(k).name).slice(0, 5);
  const c = got(M) === null ? goals(readUp(d.r)!) : -1;
  return [
    h('h3', null, `THE BOOK ON ${d.n}`),
    b.length ? h('ul', null, b.map((q) => h('li', { class: q.good ? 'in' : 'no' }, `${q.say} ${q.of[0]}/${q.of[1]}`))) : h('p', { class: 'fdtip' }, 'Nothing in it yet. Once they’ve had six of yours, what went in goes down here.'),
    c < 0 ? null : h('b', { class: 'fdneed' }, c === SIX ? 'ALL SIX IN, AND IT’S LEVEL' : `${c + 1} IN, AND IT’S YOUR ROUND`),
  ];
}
/** Six slots, nine cards and them. */
function lay(d: Duel | null, l?: (Aim | null)[], seed = newSeed()) {
  clear();
  const id = d?.i || '';
  const six = l || drafts.get(id) || Array<Aim | null>(SIX).fill(null);
  drafts.set(id, six);
  const t = crewOf(d || ANYBODY);
  const f = floor(d, seed, t, save.crew, NOBODY(), wide());
  L = new Loader(f, {
    l: six,
    pal: { past: d ? spots(d.hist) : [] },
    back: () => duelScreen(),
    tag: d ? [h('b', null, d.n), h('small', null, `ROUND ${roundOf(d)}`), d.x > 1 ? h('small', null, `×${d.x}`) : null] : [h('small', null, 'FOR ANYBODY')],
    side: () => known(d),
    go: 'THAT’S MY SIX ▶',
    sub: d ? `for ${d.n}` : '',
    fire: (q) => sheet(d, q, seed),
    green: !save.six?.n && !save.duels?.some((q) => q.hist.length),
  });
  L.show(true);
}

let line = Math.floor(Math.random() * SAYS.length);
/** Something to say with it, who it's from, and away it goes. */
function sheet(d: Duel | null, l: Aim[], seed: number) {
  if (document.querySelector('.over')) return;
  audio.play('confirm');
  const say = h('b', null, `“${SAYS[line]}”`);
  const inp = h('input', { type: 'text', maxLength: 16, value: save.name || '', placeholder: 'YOUR NAME', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Who it’s from' }) as HTMLInputElement;
  const send = () => {
    const n = fit(inp.value);
    if (n.length < 2) return toast('WHO’S IT FROM?'), inp.focus();
    if (n.toUpperCase() !== fit(save.name).toUpperCase()) save.name = n;
    const M = d ? answer(d, asWho(), myTag(), l, seed, line, Date.now()) : opener(asWho(), myTag(), l, seed, line);
    const raw = writeMsg(M);
    if (!d) save.duelOut = { raw, at: Date.now() };
    drafts.delete(d?.i || '');
    line = (line + 1 + Math.floor(Math.random() * (SAYS.length - 1))) % SAYS.length;
    persist();
    close();
    brag(d ? BACK : FIRST, duelLink(raw));
    sting(() => duelScreen(), COL);
  };
  const close = modal(
    d ? `SIX FOR ${d.n}` : 'SIX FOR WHOEVER OPENS IT',
    [
      h('button', { class: 'fdline', 'aria-label': 'Say something else', onclick: () => {
        line = (line + 1) % SAYS.length;
        say.textContent = `“${SAYS[line]}”`;
        audio.play('click');
      } }, say, h('i', null, '↻')),
      h('label', { class: 'fdfrom' }, h('small', null, 'FROM'), inp),
      h(
        'div',
        { class: 'fdgo' },
        btn('CHANGE THEM', () => close(), 'ghost'),
        btn('STOP THEM YOURSELF', () => (close(), self(d, l, seed))),
        btn('SEND THEM ▶', send, 'pri big'),
      ),
    ],
    [],
  );
  document.querySelector('.over .modal')?.classList.add('fdsheet');
  inp.addEventListener('keydown', (e) => e.key === 'Enter' && inp.blur());
}

/** Your own six, from the other end of them. */
function self(d: Duel | null, l: Aim[], seed: number) {
  sting(() => {
    clear();
    const f = floor(d, seed, save.crew, save.crew, null, null);
    f.R.pace = paceOf(d ? roundOf(d) : 1);
    f.on = (n) => {
      if (n.k !== 'over') return;
      sting(() => (lay(d, l, seed), sheet(d, l, seed)), COL);
    };
    ready(f, 'SIX FROM YOU', () => f.R.go(l, null));
  }, COL);
}
