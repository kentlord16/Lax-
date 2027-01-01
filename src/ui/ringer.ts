// THE RINGER: your phone. Three crews on it, every one of them a man short, and everybody you've ever stood in for. Pick
// up, and it's one night in their colours: a letter to get, a job to do, a game to win, and what their captain makes of it.
import { between, gamePlayed } from '../ads';
import { gearOf, ringTop } from '../data/gear';
import { shortName, teamById, TEAMS } from '../data/teams';
import { LETTERS } from '../grade';
import { ARENAS } from '../game/arenas';
import { isOpen } from '../opens';
import { audio } from '../game/audio';
import type { Chore, Match, MatchResult } from '../game/match';
import { lum, portrait } from '../game/render';
import { type Call, ASKS, RANKS, RING_Q, STEPS, type RingGain, askLine, freshLeft, heard, moodLine, nextCrew, openLine, owes, owesNow, ringTeam, stepAt, stepCash, stepPart, upLine, viewOf, word } from '../ringer';
import type { TeamDef } from '../sim/types';
import { bonusCash, callIn, callOff, hangUpAll, myMan, ringState, save, settleRing, today, wearGear } from '../store';
import { mouthOf } from '../talk';
import { adOffer } from './adoffer';
import { gains, xpPanel } from './bag';
import { reelCard } from './clips';
import { brag, btn, cut, h, ico, mount, root, scr, sting, toast, topBar } from './dom';
import { maskPanel } from './mask';
import { DIFFS, type Spec, countUp, play, ringStage, standOn } from './game';
import { gearPic, soon } from './gearpic';
import { gradePanel, stampOf } from './gradeui';
import { mainMenu } from './menus';
import { rateMoment } from './nudges';
import { passPanel } from './pass';
import { playSetup } from './quick';
import { skyBadge, skyPanel, tonight } from './sky';
import { newStickers, slapOn } from './stickers';
import { cardScreen, nightPanel } from './you';

/** A night booked: the call, which of their six you are, and both crews as they really are. */
export interface RingNight {
  c: Call;
  slot: number;
  crew: TeamDef;
  foe: TeamDef;
}

const crewOf = (id: string) => teamById(id) || TEAMS[0];
const nick = (t: TeamDef) => shortName(t.roster[mouthOf(t)].name);
const tc = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');
/** As you'd say it: "the Alley Rats". */
const the = (t: TeamDef) => (/^the /i.test(t.name) ? t.name.replace(/^The /, 'the ') : `the ${t.name}`);
const THE = (t: TeamDef) => the(t).toUpperCase();
const dash = (s: string) => s.replace('-', '–');
const booked = (c: Call): RingNight & { t: TeamDef } => {
  const crew = crewOf(c.crew);
  return { c, crew, foe: crewOf(c.foe), ...ringTeam(crew, save.crew.roster[myMan()]) };
};
/** His own face, round and small. (One a frame: there's a dozen of them on here. `keep` hangs on to them between draws.) */
function mug(t: TeamDef, cls: string, face = 0.5, keep?: Map<string, HTMLCanvasElement>) {
  const had = keep?.get(cls + t.id);
  if (had) return had;
  const cv = h('canvas', { class: cls, style: `--c1:${t.c1}` });
  soon(() => cv.isConnected && portrait(cv, t, mouthOf(t), false, false, face, 'mug'));
  keep?.set(cls + t.id, cv);
  return cv;
}
const star = () => {
  const i = h('i', { class: 'rgst' });
  i.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 1.800l3.100 6.700 7.300.9-5.400 5 1.400 7.200L12 18l-6.400 3.600L7 14.400l-5.400-5 7.300-.9z"/></svg>';
  return i;
};

/** The three things he's after, short. */
export const wants = (n: RingNight) => [`GRADE ${dash(LETTERS[n.c.want])} OR BETTER`, ASKS[n.c.ask].text(n.c.need, n.c.ask === 'star' ? nick(n.crew).toUpperCase() : nick(n.foe).toUpperCase()), `BEAT ${THE(n.foe)}`];
/** The job, for the glass. */
export function chore(n: RingNight): Chore {
  const a = ASKS[n.c.ask];
  return { text: wants(n)[1], tag: a.tag, need: n.c.need, hold: n.c.ask === 'shut', swing: n.c.ask === 'draw', n: (s) => a.n(viewOf(s, n.slot, n.crew, n.foe)) };
}
export function ringSpec(c: Call): Spec {
  const { t, ...n } = booked(c);
  return { kind: 'ring', teams: [t, n.foe], arena: tonight(ARENAS[c.arena]), diff: c.diff, qLen: RING_Q, street: true, ring: n };
}

/** What a step's worth, in words. */
function stepText(crew: string, k: number): string {
  const i = TEAMS.findIndex((t) => t.id === crew);
  const cash = stepCash(i, k);
  if (k === 2) return gearOf('top', String(ringTop(crew)))!.name;
  if (k === 3) return `ELITE BAG + $${cash}, AND ${nick(TEAMS[i]).toUpperCase()} OWES YOU ONE`;
  return `$${cash}`;
}

/** How far a crew trusts you, and what's next. `from`: where it was before tonight. */
function trustBar(crew: string, to: number, from = to) {
  const k = stepAt(from);
  const done = k >= STEPS.length;
  const fill = h('i', { style: `width:${stepPart(from) * 100}%` });
  const rank = h('b', null, RANKS[k]);
  const n = h('span', null, done ? 'AS GOOD AS IT GETS' : `${from} / ${STEPS[k]}`);
  const next = h('div', { class: 'rgnext' });
  const say = (q: number) => {
    next.replaceChildren();
    if (q >= STEPS.length) return;
    if (q + 1 === 2) next.append(gearPic(gearOf('top', String(ringTop(crew)))!));
    next.append(h('small', null, `${RANKS[q + 1]}:`), h('b', null, stepText(crew, q + 1)));
  };
  say(k);
  const el = h('div', { class: 'rgtrust' }, h('div', { class: 'rgrank' }, rank, n), h('div', { class: 'bar' }, fill), next);
  /** Run it up to where it is now, over the steps in between. */
  const run = () => {
    let at = k;
    const go = () => {
      if (!el.isConnected) return;
      if (at < stepAt(to)) {
        fill.style.width = '100%';
        audio.play('scoop', { vol: 0.6, rate: 1 + at * 0.12 });
        at++;
        setTimeout(() => {
          fill.style.transition = 'none';
          fill.style.width = '0%';
          void fill.offsetWidth;
          fill.style.transition = '';
          rank.textContent = RANKS[at];
          rank.classList.remove('up');
          void rank.offsetWidth;
          rank.classList.add('up');
          audio.play('grit', { vol: 0.7, rate: 1.2 });
          say(at);
          go();
        }, 560);
        return;
      }
      fill.style.width = `${stepPart(to) * 100}%`;
      n.textContent = at >= STEPS.length ? 'AS GOOD AS IT GETS' : `${to} / ${STEPS[at]}`;
    };
    go();
  };
  return { el, run };
}

const clock = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const LEFT = -0.03;
let at = 0;

export function ringerScreen() {
  let R = ringState();
  at = Math.max(0, Math.min(at, R.calls.length - 1));
  /** Looking somebody up instead of answering. */
  let who = '';
  let n = booked(R.calls[at]);
  let floor = n.c.arena;
  let m: Match = ringStage(n.t, n.slot, tonight(ARENAS[floor]), LEFT);
  let timer = 0;
  const faces = new Map<string, HTMLCanvasElement>();
  const list = h('div', { class: 'rglist' });
  const book = h('div', { class: 'rgbook' });
  const side = h('div', { class: 'rgside' });
  const plate = h('span', { class: 'plate' });
  const left = () => freshLeft(R, today());

  // ---- who's on the phone
  const drawList = () => {
    list.replaceChildren(
      ...R.calls.map((c, i) => {
        const t = crewOf(c.crew);
        const f = crewOf(c.foe);
        const on = i === at && !who;
        return h(
          'button',
          { class: 'rgcall' + (on ? ' on' : ''), style: `--c1:${t.c1};--c2:${t.c2};--tc:${tc(t.c1)}`, onclick: () => pick(i) },
          mug(t, 'rgface', 0.5, faces),
          h('div', { class: 'grow' }, h('small', null, t.name, on ? h('em', null, 'ON THE LINE') : null), h('p', null, openLine(c)), on ? h('p', { class: 'ask' }, askLine(c, nick(f))) : null),
        );
      }),
    );
  };
  const pick = (i: number) => {
    const c = R.calls[i];
    if (i === at && !who) return;
    audio.play('tick', { rate: 1.1 });
    audio.buzz(12);
    at = i;
    who = '';
    n = booked(c);
    m.redress(n.t);
    m.swapHero(n.slot);
    draw();
    // (a floor takes a moment to build: wait till they've settled on one)
    clearTimeout(timer);
    if (c.arena !== floor)
      timer = window.setTimeout(() => {
        if (!el.isConnected) return;
        cut(() => {
          if (!el.isConnected) return;
          floor = n.c.arena;
          m = ringStage(n.t, n.slot, tonight(ARENAS[floor]), LEFT);
        }, '#07080a', 140);
      }, 520);
  };
  const go = () => {
    clearTimeout(timer);
    play(ringSpec(n.c));
  };

  // ---- everybody who's ever had your number
  const drawBook = () => {
    const known = heard(word(R));
    book.replaceChildren(
      ...TEAMS.map((t, i) => {
        const p = R.trust[t.id] || 0;
        const k = stepAt(p);
        const on = who === t.id;
        const fav = owesNow(R, t.id, today());
        return h(
          'button',
          {
            class: 'rgman' + (i < known ? '' : ' shut') + (on ? ' on' : '') + (fav ? ' owes' : '') + (save.guest === t.id ? ' in' : ''),
            style: `--c1:${t.c1};--k:${i < known ? stepPart(p) : 0}`,
            'aria-label': t.name,
            onclick: () => {
              audio.play('click');
              who = on ? '' : t.id;
              draw();
            },
          },
          i < known ? mug(t, 'rgmug', 0.5, faces) : h('i', { class: 'rgq' }, '?'),
          h('span', null, [1, 2, 3, 4].map((q) => h('i', { class: k >= q ? 'on' : '' }))),
        );
      }),
    );
  };

  // ---- what he wants, or how you stand with him
  const drawSide = () => {
    if (who) return void side.replaceChildren(...contact(who));
    const c = n.c;
    const t = n.crew;
    side.style.setProperty('--c1', t.c1);
    side.replaceChildren(
      h('div', { class: 'rghead' }, h('small', null, `${ARENAS[c.arena].name} · ${DIFFS[c.diff]}`, skyBadge(tonight(ARENAS[c.arena]))), h('h2', { class: t.name.length > 14 ? 'long' : '' }, t.name)),
      trustBar(c.crew, R.trust[c.crew] || 0).el,
      h('div', { class: 'rgasks' }, wants(n).map((x) => h('div', null, star(), h('span', null, x), h('b', null, `$${Math.round(c.pay / 3)}`)))),
      btn('I’M IN ▶', go, 'pri big', left() ? `counts double · ${left()} left today` : 'four one-minute quarters'),
    );
  };
  const contact = (id: string): HTMLElement[] => {
    const t = crewOf(id);
    const i = TEAMS.indexOf(t);
    const p = R.trust[id] || 0;
    side.style.setProperty('--c1', t.c1);
    if (i >= heard(word(R))) {
      const nx = nextCrew(word(R));
      return [h('div', { class: 'rghead' }, h('small', null, 'NOT ON YOUR PHONE YET'), h('h2', null, 'WHO?')), h('p', { class: 'rgsay' }, nx && nx.id === id ? `They’ve nearly heard of you. ${nx.left} more trust, from anybody, and they’ll call.` : 'Nobody up there’s heard of you. Be good to the ones who have, and word gets round.')];
    }
    const k = stepAt(p);
    const him = nick(t);
    const inn = save.guest === id;
    return [
      h('div', { class: 'rghead' }, h('small', null, him.toUpperCase()), h('h2', { class: t.name.length > 14 ? 'long' : '' }, t.name)),
      h('div', { class: 'rgsteps' }, [1, 2, 3, 4].map((q) => h('div', { class: k >= q ? 'on' : k === q - 1 ? 'next' : '' }, h('i', null, k >= q ? '✔' : String(STEPS[q - 1])), h('span', null, h('b', null, RANKS[q]), h('small', null, stepText(id, q)))))),
      owes(R, id)
        ? h(
            'div',
            { class: 'rgfav' },
            h('p', { class: 'rgsay' }, inn ? `${him} is in your six for your next game.` : owesNow(R, id, today()) ? `${him} owes you one. Call it in and he plays for you next game.` : `${him} already worked a shift today. Try tomorrow.`),
            inn
              ? h('div', { class: 'row' }, btn('NEVER MIND', () => (callOff(), draw()), 'ghost sm'), btn('PLAY NOW ▶', () => playSetup(), 'pri sm'))
              : owesNow(R, id, today())
                ? btn('CALL IT IN', () => {
                    if (!callIn(id)) return;
                    audio.play('grit', { vol: 0.7 });
                    toast(`${him.toUpperCase()} IS IN YOUR SIX NEXT GAME`);
                    draw();
                  }, 'pri')
                : null,
          )
        : h('p', { class: 'rgsay' }, p ? `${p} trust, ${STEPS[k] - p} short of ${RANKS[k + 1]}.` : 'Never played for them. They’d have you, though.'),
    ];
  };

  const swap = h('div', { class: 'rgswap' });
  const drawSwap = () => {
    const again = (free: boolean) => {
      hangUpAll(free);
      R = ringState();
      who = '-';
      pick(0);
      // (the box that's just been watched keeps its tick)
      if (free) drawSwap();
    };
    swap.replaceChildren(R.off !== today() ? btn('SOMEBODY ELSE ↻', () => again(true), 'ghost sm', 'let all three ring out') : adOffer('ring', 'SOMEBODY ELSE ↻', 'watch a short ad', () => again(false), 'THREE NEW CALLS'));
  };
  const drawPlate = () => {
    const me = save.crew.roster[myMan()];
    plate.replaceChildren(h('em', null, `#${me.num}`), h('b', null, shortName(me.name).toUpperCase()), h('small', null, 'ON LOAN'));
  };
  const draw = () => {
    drawList();
    drawBook();
    drawSide();
    drawPlate();
  };

  const el: HTMLElement = scr(
    'live rgx',
    topBar('THE RINGER', mainMenu, R.gp ? h('div', { class: 'rgbk' }, h('span', null, h('b', null, R.gp), R.gp === 1 ? 'NIGHT' : 'NIGHTS'), h('span', null, h('b', null, R.w), 'WON'), h('span', null, h('b', null, R.clean), 'ALL THREE')) : null, h('div', { class: 'cash' }, `$${save.cash}`)),
    h(
      'div',
      { class: 'rgmid' },
      h('div', { class: 'rgphone' }, h('div', { class: 'rgbar' }, h('span', null, clock()), h('i', { class: 'notch' }), h('i', { class: 'sig' }), h('i', { class: 'bat' })), list, swap),
      h('div', { class: 'hhero' }, h('button', { class: 'htap', 'aria-label': 'Show off', onclick: () => (audio.unlock(), audio.play('cheer', { vol: 0.4 }), m.show()) }), plate),
      side,
    ),
    book,
  );
  draw();
  drawSwap();
  mount(el);
}

// ---------------------------------------------------------------- the phone on the home screen

/** Ringing while there's a night that counts double, or something you've not looked at; just lying there if not. */
export function phone(go: () => void, fresh: boolean) {
  const R = ringState();
  const left = freshLeft(R, today());
  // (a different one of them each time you're here)
  const c = R.calls[(R.gp + save.stats.games) % R.calls.length];
  const t = crewOf(c.crew);
  return h(
    'button',
    { class: 'hphone' + (left || fresh ? ' ringing' : ''), style: `--c1:${t.c1};--c2:${t.c2};--tc:${tc(t.c1)}`, 'aria-label': `The Ringer: ${t.name} calling`, onclick: () => ((at = Math.max(0, R.calls.indexOf(c))), audio.unlock(), audio.play('confirm'), go()) },
    h(
      'span',
      { class: 'hpin' },
      h('small', null, left ? 'INCOMING CALL' : 'THE RINGER'),
      mug(t, 'hpface'),
      h('b', null, nick(t).toUpperCase()),
      h('em', null, t.name),
      h('i', { class: 'hpgo' }, ico('phone')),
    ),
    fresh ? h('i', { class: 'pip new' }, 'NEW') : left ? h('i', { class: 'pip' }, `×2 · ${left} LEFT`) : null,
  );
}

// ---------------------------------------------------------------- how it went

const HEAD = ['ROUGH NIGHT', 'COULD BE WORSE', 'GOOD NIGHT’S WORK', 'ALL THREE!'];

export function ringResult(r: MatchResult, spec: Spec) {
  const N = spec.ring!;
  const { c, slot, crew, foe } = N;
  const pay = settleRing(r, c, slot, crew, foe, spec.arena.wx);
  const g = pay.ring;
  const [a, b] = spec.teams;
  const won = r.winner === 0;
  const n = g.stars.filter(Boolean).length;
  gamePlayed();
  rateMoment({ won: n === 3, streak: 0, big: g.up.length > 0 && g.up[g.up.length - 1] > 1 });
  const him = () => standOn(a, slot, n >= 2 ? 'win' : 'loss', spec.arena, 0);
  him();
  const cashEl = countUp(save.cash - pay.total, save.cash);
  const earned = h('b', null, `+$${pay.total}`);
  // (what the night paid doubles; what being trusted is worth, bounties and the pass don't)
  const own = Math.min(200, pay.lines.filter(([l]) => /ALL THREE|OUT OF 3|SHOWING UP|^GRADE|POINT/.test(l)).reduce((s, x) => s + x[1], 0));
  const got = [`${dash(LETTERS[g.at])}${g.stars[0] ? '' : ` · WANTED ${dash(LETTERS[c.want])}`}`, wants(N)[1], won ? `WON ${r.score[0]}–${r.score[1]}` : `LOST ${r.score[0]}–${r.score[1]}`];
  const stars = h('div', { class: 'rgstars' }, g.stars.map((on, i) => h('div', { class: on ? 'got' : 'no' }, star(), h('span', null, got[i]))));
  const trust = trustBar(c.crew, g.now, g.was);
  const gain = g.now - g.was;
  const fresh = freshLeft(ringState(), today());
  const back = () => (him(), mount(el));
  const el: HTMLElement = scr(
    'result rgres' + (n >= 2 ? ' won' : ' lost'),
    h(
      'div',
      { class: 'rmid' },
      h(
        'div',
        { class: 'rl' },
        h('small', { class: 'rwhere' }, `THE RINGER · ${spec.arena.name} · ${DIFFS[c.diff]}`),
        h('h1', { class: n >= 2 ? 'ok' : '' }, HEAD[n]),
        stars,
        h('div', { class: 'earned' }, h('small', null, 'EARNED'), earned, h('span', { class: 'bank' }, 'BANK', cashEl)),
        gains(back, pay.bag?.got),
        own >= 20
          ? adOffer('double', `DOUBLE IT  +$${own}`, 'watch a short ad', () => {
              bonusCash(own);
              earned.textContent = `+$${pay.total + own}`;
              cashEl.textContent = `$${save.cash}`;
            }, `+$${own} BANKED`)
          : null,
      ),
      h('div', { class: 'hhero' }, stampOf(g.at), h('span', { class: 'plate' }, h('em', null, `#${a.roster[slot].num}`), h('b', null, shortName(a.roster[slot].name).toUpperCase()), h('small', null, `FOR ${THE(crew)}`))),
      h(
        'div',
        { class: 'rr' },
        h('div', { class: 'saysc rgsays ' + g.mood, style: `--c1:${crew.c1};--c2:${crew.c2};--ink:${[crew.c1, crew.c2].find((x) => lum(x) < 0.55) || '#333'}` }, mug(crew, 'saypic'), h('div', { class: 'bub' }, h('b', null, nick(crew).toUpperCase()), h('span', null, moodLine(c, g.mood)))),
        h('div', { class: 'panel rgtp', style: `--c1:${crew.c1}` }, h('h3', null, 'TRUST', h('em', { class: gain < 0 ? 'dn' : gain ? '' : 'nil' }, gain > 0 ? `+${gain}${g.dbl ? ' · DOUBLE' : ''}` : gain < 0 ? `${gain}` : 'NO CHANGE')), trust.el),
        g.new.length ? h('div', { class: 'panel rgnew' }, h('h3', null, 'WORD’S GOT ROUND'), g.new.map((id) => h('div', null, mug(crewOf(id), 'rgmug'), h('span', null, h('b', null, crewOf(id).name.toUpperCase()), h('small', null, 'have your number now'))))) : null,
        maskPanel(r, pay.mask, b),
        r.grade ? gradePanel(r.grade, pay.me?.grade) : null,
        nightPanel(pay.me, () => cardScreen(back)),
        reelCard(back),
        xpPanel(pay),
        skyPanel(pay.sky),
        newStickers(pay.trophies),
        isOpen(save.modes, 'pass') && pay.pass ? passPanel(pay.pass) : null,
        h(
          'div',
          { class: 'panel' },
          h('h3', null, 'PAYOUT'),
          pay.lines.map(([l, v], i) => h('div', { class: 'pay', style: `animation-delay:${0.2 + i * 0.18}s` }, h('span', null, l), h('b', null, `+$${v}`))),
          h('div', { class: 'pay tot', style: `animation-delay:${0.2 + pay.lines.length * 0.18}s` }, h('span', null, 'TOTAL'), h('b', null, `+$${pay.total}`)),
        ),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      btn('MAIN MENU', () => between('results', () => sting(mainMenu)), 'ghost'),
      btn('SHARE', () => brag(`Got ${/^[AF8]/.test(LETTERS[g.at]) ? 'an' : 'a'} ${LETTERS[g.at]} standing in for ${the(crew)} in Concrete Lax. ${won ? `Beat ${the(foe)} ${r.score[0]}–${r.score[1]}` : `Lost ${r.score[1]}–${r.score[0]} to ${the(foe)}, not my fault`}. Who’s ringing you?`), 'ghost'),
      btn('NEXT CALL ▶', () => between('results', () => sting(ringerScreen, crew.c1, '#16181f')), 'pri', fresh ? `${fresh} more count${fresh === 1 ? 's' : ''} double` : ''),
    ),
  );
  mount(el);
  audio.play(n >= 2 ? 'win' : 'lose');
  // the stars land one at a time, then the trust goes up, then whatever that was worth
  g.stars.forEach((on, i) =>
    setTimeout(() => {
      if (!el.isConnected) return;
      stars.children[i].classList.add('in');
      if (!on) return void audio.play('bounce', { vol: 0.5 });
      audio.play('bighit', { vol: 0.5, rate: 1.1 + i * 0.12 });
      audio.buzz([30]);
    }, 650 + i * 420),
  );
  setTimeout(() => el.isConnected && trust.run(), 2150);
  if (pay.total > 0) setTimeout(() => el.isConnected && audio.play('cash'), 2100);
  if (g.up.length) setTimeout(() => el.isConnected && risen(g, g.up.slice(), slapOn), 3000 + (g.up.length - 1) * 560);
  else slapOn(3200);
}

/** He trusts you that much more: what he says, and what's in it for you. One card for each step. */
function risen(g: RingGain, steps: number[], then: () => void) {
  const k = steps.shift();
  if (!k) return then();
  const t = crewOf(g.call.crew);
  const hat = k === 2 ? gearOf('top', String(ringTop(t.id)))! : null;
  const off = () => {
    root.removeChild(ov);
    risen(g, steps, then);
  };
  const ov = h(
    'div',
    { class: 'over rgup', style: `--c1:${t.c1};--c2:${t.c2};--tc:${tc(t.c1)}` },
    h('i', { class: 'rays' }),
    h(
      'div',
      { class: 'rgcard' },
      h('div', { class: 'rgpic' }, hat ? gearPic(hat) : mug(t, 'rgbig', 0.42)),
      h(
        'div',
        { class: 'rgtx' },
        h('small', null, t.name),
        h('h2', null, RANKS[k]),
        h('div', { class: 'bub' }, h('span', null, upLine(t.id, k))),
        h('p', null, h('b', null, stepText(t.id, k))),
        h(
          'div',
          { class: 'foot' },
          hat
            ? [
                btn('LATER', off, 'ghost'),
                btn('PUT IT ON', () => {
                  wearGear(hat);
                  toast(`${hat.name}: ON`);
                  off();
                }, 'pri'),
              ]
            : btn(k === 4 ? 'ANY TIME' : 'THANKS', off, 'pri'),
        ),
      ),
    ),
  );
  root.appendChild(ov);
  audio.play('win');
  audio.buzz([20, 40, 80]);
}
