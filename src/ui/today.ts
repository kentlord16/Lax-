// TODAY'S THREE: the three that are new every day on one page, and the card that gets a stamp when they've all been done. Each of
// them still has its own front page, behind its picture. What counts and what it's worth is ../three.
import { between } from '../ads';
import { MEDALS as KEPT, todaysBarrage } from '../barrage';
import { TEAMS } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import { LOOK_PAY, OPENS, isOpen, unseen } from '../opens';
import { MEDALS, todaysSet } from '../rapid';
import { HARD, GOES, bestOf, tonights } from '../six';
import { bagsWaiting, barrageToday, myMan, rapidToday, save, sixToday, stampDue, stampOwed, takeStamp, threeToday, today } from '../store';
import { STAMPS, STAMP_PAY, THREE, type ThreeId } from '../three';
import { bagScreen } from './bag';
import { floorOf, go as barrageGo } from './barrage';
import { num } from '../game/plates';
import { type Kid, btn, h, ico, mount, roll, scr, topBar } from './dom';
import { heroJolt, heroShow, standOn } from './game';
import { bagIcon } from './gearpic';
import { mainMenu } from './menus';
import { poster, visit } from './opens';
import { medal, go as rapidGo } from './rapid';
import { keeperNow, till } from './six';
import { slapOn } from './stickers';

const NAME: Record<ThreeId, string> = { rapid: 'RAPID FIRE', barrage: 'BARRAGE', six: 'SIX DOWN' };

/** They're a set once all three have opened up. */
export const trio = () => THREE.every((id) => isOpen(save.modes, id));
/** Back out of one of them. */
export const outOf = () => (trio() ? todayScreen() : mainMenu());

/** Straight into today's. (The first time, by way of its front page: that's where it says what it is.) */
function play(id: ThreeId) {
  if (id === 'six' || unseen(save.modes, id)) return visit(id);
  if (id === 'rapid') rapidGo('day');
  else barrageGo('day');
}

/** Today's, in two lines: what it is, and where they've got to with it. */
function told(id: ThreeId): [Kid, Kid] {
  if (id === 'six') {
    const T = tonights(today());
    const q = sixToday();
    const him = TEAMS.find((t) => t.id === T.crew)!.roster[5].name.split(' ').pop()!.toUpperCase();
    return [`GOALIE #${T.n} · ${HARD[T.hard]}`, q.won ? `GOT HIM IN ${q.goes}` : q.over ? 'HE HELD OUT' : q.goes ? [`${bestOf(save.six!)} OF 6`, h('em', null, `${GOES - q.goes} LEFT`)] : him];
  }
  const [q, floor, l, what] = id === 'rapid' ? ([rapidToday(), ARENAS[todaysSet(today()) % ARENAS.length], MEDALS, 'TODAY’S SIXTY'] as const) : ([barrageToday(), floorOf(todaysBarrage(today())), KEPT, 'TODAY’S BARRAGE'] as const);
  return [what, q.played ? [num(q.best), q.med ? h('em', { style: `color:${l[q.med - 1].c}` }, l[q.med - 1].name) : null] : floor.name.toUpperCase()];
}

/** One of them: its picture (and behind that, all there is to it), how it stands, and today's. */
function card(id: ThreeId, done: boolean) {
  const o = OPENS.find((q) => q.id === id)!;
  const [a, b] = told(id);
  const m = id === 'rapid' ? rapidToday().med : id === 'barrage' ? barrageToday().med : 0;
  const more = () => visit(id);
  return h(
    'div',
    { class: 't3c' + (done ? ' done' : ''), style: `--rc:${o.c}` },
    h(
      'button',
      { class: 't3p', 'aria-label': `${NAME[id]}: all there is to it`, onclick: () => (audio.unlock(), audio.play('click'), more()) },
      poster(id, id === 'six' ? keeperNow() : undefined),
      h('b', null, NAME[id], h('i', null, '▸')),
      done ? (m ? medal(m - 1, true, 't3m', id === 'barrage' ? 'bottle' : '60') : h('i', { class: 't3ok' }, '✔')) : unseen(save.modes, id) ? h('em', null, `+$${LOOK_PAY}`) : null,
    ),
    h('div', { class: 't3t' }, h('small', null, a), h('b', null, b)),
    done ? btn(id === 'six' ? 'NEXT MAN UP ▶' : 'FREE PLAY ▶', more, 'sm') : btn(id === 'six' && sixToday().goes ? 'KEEP GOING ▶' : 'PLAY ▶', () => play(id), 'pri'),
  );
}

// ------------------------------------------------------------ the card with the stamps on it

/** Six different ones, in red ink. The seventh's the bag. */
const INK = [
  '<path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500z"/>',
  '<path d="M10 2.500h4v3h-4zM8.800 6.500h6.400v2H8.800zM9 9.500h6c.9 1.900.9 2.700 0 4 .9 1.300 1 2.200 1 3.300v3.200q0 2-2 2h-4q-2 0-2-2v-3.200c0-1.100.1-2 1-3.300-.9-1.300-.9-2.100 0-4z"/>',
  '<path d="m12 2.500 2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.700l-6.100 3.400 1.400-6.800L2.200 9.600l6.900-.8z"/>',
  '<path d="M3 19.500h18v-2.600H3zM3.300 15.300h17.400L22.500 6l-5.600 4L12 3.500 7.100 10 1.500 6z"/>',
  '<path fill-rule="evenodd" d="M12 2.500c-5 0-8 3.600-8 8.300 0 5.300 3 10.700 8 10.700s8-5.400 8-10.700c0-4.700-3-8.300-8-8.300zM7 9.500h4v3.200H7.600zM13 9.500h4l-.6 3.200H13zM8.400 14.700H11v3.500c-1.300-.6-2.100-1.900-2.600-3.500zM13 14.700h2.600c-.5 1.600-1.300 2.900-2.600 3.500z"/>',
  '<path fill-rule="evenodd" d="M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM7.200 6.700c3 2.600 3 8 0 10.600-2.200-3-2.200-7.600 0-10.600zM16.800 6.700c2.200 3 2.200 7.600 0 10.600-3-2.600-3-8 0-10.600z"/>',
];
function ink(i: number) {
  const el = h('i', { class: 't3ink', style: `--a:${[-11, 8, -5, 13, -8, 6][i]}deg` });
  el.innerHTML = `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21.500" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="24" cy="24" r="17.300" fill="none" stroke="currentColor" stroke-width="1.300" stroke-dasharray="${26 + i * 3} 2 40 1.500"/><g transform="translate(12.500 12.500) scale(.96)" fill="currentColor">${INK[i]}</g><path d="M4 ${31 - i * 3}l40-${6 + i}M9 ${40 - i}l30-9" stroke="#ece2ca" stroke-width=".9" opacity=".75"/></svg>`;
  return el;
}
/** The thing that does it. */
function stamper() {
  const el = h('i', { class: 't3tool' });
  el.innerHTML =
    '<svg viewBox="0 0 60 92"><defs><linearGradient id="t3w" x1="0" x2="1"><stop offset="0" stop-color="#8a5526"/><stop offset=".35" stop-color="#e0a45e"/><stop offset="1" stop-color="#6e3f19"/></linearGradient></defs><path d="M30 2c9 0 14 6 14 13 0 6-4 10-6 14-2 5-1 12 3 20H19c4-8 5-15 3-20-2-4-6-8-6-14C16 8 21 2 30 2z" fill="url(#t3w)" stroke="#2c1808" stroke-width="2"/><path d="M8 49h44q4 0 4 5v18H4V54q0-5 4-5z" fill="url(#t3w)" stroke="#2c1808" stroke-width="2"/><path d="M4 72h52v7H4z" fill="#1d1f25"/><path d="M7 79h46v7H7z" fill="#b3261a"/></svg>';
  return el;
}

const word = (stamped: boolean) =>
  h('div', { class: 't3h' }, h('b', null, stamped ? 'THAT’S TODAY’S' : 'ALL THREE, ONE STAMP'), h('small', null, stamped ? ['Three new ones in ', till().toLowerCase()] : `And $${STAMP_PAY}. Seven make a legend bag.`));
/** `n` stamps on it. */
function paper(n: number, stamped: boolean) {
  return h(
    'div',
    { class: 't3k', role: 'img', 'aria-label': `${n} stamps of ${STAMPS}` },
    word(stamped),
    h(
      'div',
      { class: 't3s' },
      Array.from({ length: STAMPS }, (_, i) => h('i', { class: (i < n ? 'on' : i === n && !stamped ? 'next' : '') + (i === STAMPS - 1 ? ' bag' : '') }, i === STAMPS - 1 ? bagIcon(3) : i < n ? ink(i) : h('span', null, String(i + 1)))),
    ),
  );
}

export function todayScreen() {
  standOn(save.crew, myMan(), 'home', ARENAS[todaysSet(today()) % ARENAS.length], -0.385);
  if (threeToday().ready) stampOwed();
  const due = takeStamp();
  const t = threeToday();
  // (a full card's put away once there's a new day to start the next one)
  const n = due ? due.at - 1 : t.card === STAMPS && !t.stamped ? 0 : t.card;
  const cash = h('div', { class: 'cash' }, `$${due ? save.cash - STAMP_PAY : save.cash}`);
  const k = paper(n, t.stamped && !due);
  const el = scr('live t3', topBar('TODAY’S THREE', mainMenu, cash), h('div', { class: 't3l' }, h('div', { class: 't3r' }, THREE.map((id) => card(id, t.done[id]))), k));
  mount(el);
  if (due) stamp(el, k, due, cash);
}

/** Down it comes. */
function stamp(el: HTMLElement, k: HTMLElement, due: { at: number; full: boolean }, cash: HTMLElement) {
  const at = (ms: number, f: () => void) => setTimeout(() => el.isConnected && f(), ms);
  const spot = k.querySelectorAll<HTMLElement>('.t3s > i')[due.at - 1];
  at(500, () => {
    spot.append(stamper());
    audio.play('whiff', { vol: 0.5, rate: 0.8 });
  });
  // (it's on the paper two fifths of the way through)
  at(500 + 300, () => {
    spot.className = 'on hit' + (due.full ? ' bag' : '');
    if (!due.full) spot.querySelector('span')?.replaceWith(ink(due.at - 1));
    k.classList.add('hit');
    heroJolt(0.45, 0.12);
    audio.play('bighit', { vol: 0.9 });
    audio.play('thud');
    audio.buzz([50]);
  });
  at(1300, () => {
    k.querySelector('.t3h')?.replaceWith(word(true));
    k.append(h('div', { class: 't3got' }, h('b', null, `+$${STAMP_PAY}`), h('span', null, due.full ? 'AND THAT’S ALL OF THEM' : `${due.at} OF ${STAMPS}`)));
    roll(cash, save.cash - STAMP_PAY, save.cash, 0, 600);
    audio.play('cash');
    heroShow();
  });
  if (due.full)
    at(2300, () => {
      const open = btn('OPEN THE BAG ▶', () => bagScreen(todayScreen), 'pri big t3bag');
      k.append(open);
      audio.play('win');
      audio.play('cheer', { vol: 0.7 });
      audio.buzz([30, 40, 90]);
    });
  slapOn(2600);
}

// ------------------------------------------------------------ everywhere else

/** On the results of one of them: on to the next of the three, or to the stamp. Null if there's neither. */
export function onward(from: ThreeId): HTMLButtonElement | null {
  // (came in on a link, and this is all they've seen)
  if (!save.seenIntro) return btn('PLAY ▶', () => between(from, mainMenu), 'pri big', 'there’s a whole game behind this');
  if (!trio()) return null;
  if (stampDue || threeToday().ready) return btn('GET YOUR STAMP ▶', () => between(from, todayScreen), 'pri big t3get');
  const t = threeToday();
  const id = t.left[0];
  return id && t.done[from] ? btn(`${NAME[id]} ▶`, () => between(from, () => play(id)), 'pri big', `next · ${t.n} of 3 done`) : null;
}

/** Home: all three of them in the one tile. */
export function threeTile(): HTMLElement {
  const t = threeToday();
  const bag = stampDue?.full && bagsWaiting();
  const due = !!stampDue || t.ready;
  const pip = THREE.some((id) => unseen(save.modes, id)) ? 'NEW' : due ? (bag ? 'LEGEND BAG' : 'STAMP') : t.stamped ? '' : `${t.n}/3`;
  const el = h('button', { class: 'tile t3tile' + (pip ? ' lit' : ''), onclick: () => (audio.unlock(), audio.play('click'), todayScreen()) });
  el.append(
    h('span', { class: 't3i' }, THREE.map((id) => h('i', { class: t.done[id] ? 'on' : '' }, ico(id)))),
    h('b', null, 'TODAY’S THREE'),
    h('small', null, due ? (bag ? 'that’s all seven' : 'that’s all three') : t.stamped ? `${t.card} of ${STAMPS} stamps · more tomorrow` : t.n ? `${t.left.map((id) => NAME[id].toLowerCase()).join(' and ')} to go` : 'new every day'),
  );
  if (pip) el.append(h('i', { class: 'pip' + (pip === 'NEW' ? ' new' : '') }, pip));
  return el;
}

/** For the big card at home: some of today's done and not the rest. */
export function halfDone() {
  if (!trio()) return null;
  const t = threeToday();
  if (!t.n || !t.left.length) return null;
  const last = t.left.length === 1;
  return {
    tag: `TODAY’S THREE · ${t.n} DONE`,
    title: last ? 'ONE TO GO' : 'TWO TO GO',
    sub: last ? `${NAME[t.left[0]]} for your stamp` : 'All three’s a stamp on the card',
    go: () => play(t.left[0]),
  };
}
