// BLOCK PARTY screens: tonight's poster with your best man out on the floor under the lights, the sheet of wins, who's
// turned up next, and what a game did for you.
import { between, gamePlayed } from '../ads';
import { kindName } from '../bag';
import { RULE_ART } from '../data/partyart';
import { TEAMS, overall, teamOverall } from '../data/teams';
import { dayKey } from '../league';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { lum, portrait } from '../game/render';
import { CUT_NAMES } from '../game/crew3';
import { Night, PARTY_CLOCK, PARTY_CUTS, Rule, TRACK, guestFor, nextCut, nightFor, partyFirst, untilMidnight } from '../party';
import { bonusCash, partyState, save, settle } from '../store';
import { adOffer } from './adoffer';
import { gains } from './bag';
import { reelCard } from './clips';
import { cardScreen, nightPanel } from './you';
import { brag, btn, h, mount, scr, topBar } from './dom';
import { lockerScreen } from './locker';
import { DIFFS, Spec, begin, countUp, partyStage } from './game';
import { mainMenu } from './menus';
import { partingFrom, saysCard } from './says';

const nextGuest = () => guestFor(partyState(), save.stats.games, teamOverall(save.crew));
export const tonight = () => nightFor(dayKey(), ARENAS.length);
const dayAfter = () => {
  const d = new Date();
  return nightFor(dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)), ARENAS.length);
};

export function ruleIcon(r: Rule, cls = '') {
  const el = h('i', { class: 'rul ' + cls, style: `--rc:${r.color}`, title: `${r.name}: ${r.d}` });
  el.innerHTML = `<svg viewBox="-1 -1 26 26"><path d="${RULE_ART[r.id]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}

/** Time left on tonight's rules, ticking for as long as it's on screen. */
function clock(pre = '') {
  const el = h('span', { class: 'pclock' });
  const tick = () => {
    const s = Math.max(0, Math.floor(untilMidnight() / 1000));
    const H = Math.floor(s / 3600);
    const M = Math.floor((s % 3600) / 60);
    el.textContent = pre + (H ? `${H}h ${String(M).padStart(2, '0')}m` : `${M}m ${String(s % 60).padStart(2, '0')}s`);
  };
  tick();
  const id = setInterval(() => (el.isConnected ? tick() : clearInterval(id)), 1000);
  return el;
}

/** The card on the home screen: what's on tonight and how long it's on for. */
export function partyCard(go: () => void = partyScreen) {
  const n = tonight();
  const p = partyState();
  const fresh = !p.w && !p.l;
  return h(
    'button',
    { class: 'pcard2', style: `--a:${n.big.color};--b:${n.small.color};--n:${n.big.name.length + n.small.name.length}`, onclick: () => (audio.unlock(), audio.play('confirm'), go()) },
    h('small', null, h('b', null, 'BLOCK PARTY'), clock()),
    h('span', { class: 'prow' }, ruleIcon(n.big), h('b', null, n.big.name), h('em', null, '+'), ruleIcon(n.small), h('b', { class: 'sm' }, n.small.name)),
    fresh ? h('i', { class: 'pip' }, 'TONIGHT') : p.w >= 5 ? null : h('i', { class: 'pip dim' }, `${p.w} WON`),
  );
}

const plate = (r: Rule, i: number) =>
  h(
    'div',
    { class: 'pplate' + (i ? ' two' : ''), style: `--rc:${r.color};animation-delay:${0.08 + i * 0.12}s` },
    ruleIcon(r, 'xl'),
    h('div', null, h('b', null, r.name), h('span', null, r.d), h('em', null, r.tip)),
  );

/** Tonight's wins as a row of lamps, with what's waiting at 1, 3 and 5. `lit` just came on. */
function track(w: number, lit = false) {
  const top = TRACK[TRACK.length - 1].n;
  return h(
    'div',
    { class: 'ptrack' },
    Array.from({ length: top }, (_, i) => {
      const t = TRACK.find((q) => q.n === i + 1);
      const on = w > i;
      return h(
        'div',
        { class: 'pt' + (on ? ' on' : '') + (lit && w === i + 1 ? ' new' : '') + (t ? ' prize' : '') },
        h('i', null, on ? '✓' : String(i + 1)),
        h('span', null, t ? (t.bag !== undefined ? kindName(t.bag) : `$${t.cash}`) : ''),
      );
    }),
  );
}

/** The jersey you get for coming back, worn by your best man. */
function fit(wins: number) {
  const c = nextCut(wins);
  if (!c) return h('div', { class: 'panel pfit' }, h('h3', null, 'PARTY JERSEYS'), h('p', null, `All ${PARTY_CUTS.length} are yours. Wear one from MY CREW.`));
  const was = PARTY_CUTS.filter((q) => q.n <= wins).pop()?.n || 0;
  const cv = h('canvas');
  let best = 0;
  for (let k = 1; k < 5; k++) if (overall(save.crew.roster[k]) > overall(save.crew.roster[best])) best = k;
  requestAnimationFrame(() => portrait(cv, { ...save.crew, cut: c.cut }, best, false, false, 0.55));
  return h(
    'div',
    { class: 'panel pfit' },
    cv,
    h('div', null, h('h3', null, 'PARTY JERSEY'), h('b', null, CUT_NAMES[c.cut]), h('div', { class: 'bar' }, h('i', { style: `width:${((wins - was) / (c.n - was)) * 100}%` })), h('small', null, `${c.n - wins} MORE WIN${c.n - wins > 1 ? 'S' : ''}`)),
  );
}

export function partyScreen() {
  const n = tonight();
  const p = partyState();
  partyStage(n);
  audio.music('menu');
  const g = nextGuest();
  const t = TEAMS.find((q) => q.id === g.team)!;
  const tm = dayAfter();
  const el = scr(
    'party',
    topBar(h('span', { class: 'rainbow' }, 'BLOCK PARTY'), mainMenu, h('div', { class: 'pleft' }, h('small', null, 'NEW RULES IN'), clock())),
    h(
      'div',
      { class: 'pmid' },
      h('div', { class: 'pposter' }, h('small', { class: 'pwhere' }, `TONIGHT AT ${ARENAS[n.arena].name.toUpperCase()} · SAME RULES FOR EVERYONE`), plate(n.big, 0), plate(n.small, 1)),
      h(
        'div',
        { class: 'pside' },
        h('div', { class: 'panel' }, h('h3', null, 'TONIGHT', h('em', null, p.w || p.l ? `${p.w} W · ${p.l} L${p.best ? ` · BEST +${p.best}` : ''}` : 'NOBODY’S PLAYED YET')), track(p.w)),
        fit(p.wins),
        h('div', { class: 'ptom' }, h('small', null, 'TOMORROW'), ruleIcon(tm.big), h('b', null, tm.big.name)),
      ),
    ),
    h(
      'div',
      { class: 'foot pfoot' },
      h('div', { class: 'pnext', style: `--c1:${t.c1};--c2:${t.c2}` }, h('i', { style: `color:${lum(t.c1) > 0.62 ? '#111' : '#fff'}` }, t.abbr), h('div', null, h('small', null, `GAME ${g.game} · NEXT IN LINE`), h('b', null, t.name.toUpperCase()), h('span', null, `${teamOverall(t)} OVR · ${DIFFS[g.diff]}`))),
      btn(`PLAY · FIRST TO ${partyFirst(n)}`, () => playParty(), 'pri big'),
    ),
  );
  mount(el);
}

/** Straight into the next game: nobody waits around at a party. */
export function playParty() {
  const n = tonight();
  const g = nextGuest();
  begin({ kind: 'party', teams: [save.crew, TEAMS.find((t) => t.id === g.team)!], arena: ARENAS[n.arena], diff: g.diff, qLen: PARTY_CLOCK, street: true, night: n });
}

const WON = ['PARTY ON', 'WHO ELSE?', 'THAT’S YOUR FLOOR', 'TURN IT UP', 'ONE MORE?'];
const LOST = ['SOMEBODY SPILLED IT', 'SHAKE IT OFF', 'PARTY FOUL', 'RUN IT BACK'];

export function partyResult(r: MatchResult, spec: Spec) {
  const n: Night = spec.night!;
  const won = r.winner === 0;
  const pay = settle(r, 'quick', spec.diff, false, 0, { opp: { key: spec.teams[1].id, name: spec.teams[1].name }, qLen: PARTY_CLOCK / 2, party: true });
  gamePlayed();
  const him = () => partyStage(n, won ? 'win' : 'loss');
  him();
  audio.music('menu');
  const p = partyState();
  const got = pay.night!;
  const earned = h('b', null, `+$${pay.total}`);
  const cash = countUp(save.cash - pay.total, save.cash);
  const dbl = Math.min(150, pay.lines.reduce((s, [l, v]) => s + (/BOUNTY|PASS|TONIGHT/.test(l) || v < 0 ? 0 : v), 0));
  const next = nextGuest();
  const foe = TEAMS.find((t) => t.id === next.team)!;
  const line = `${n.big.name} + ${n.small.name}`;
  const share = () =>
    brag(`Concrete Lax · BLOCK PARTY ${n.day.slice(5).replace('-', '/')}\n${line}\n${[...(p.log || '')].map((c) => (c === 'W' ? '🟩' : '🟥')).join('')}  ${p.w}–${p.l}${p.best ? ` · best +${p.best}` : ''}\nSame rules for everyone till midnight. Bring your crew.`);
  const bag = got.step?.bag;
  const again = () => (him(), mount(el));
  const el: HTMLElement = scr(
    'party presult' + (won ? ' won' : ' lost'),
    h(
      'div',
      { class: 'pmid' },
      h(
        'div',
        { class: 'pposter' },
        h('small', { class: 'pwhere' }, `BLOCK PARTY · ${line}`),
        h('h1', { class: won ? 'rainbow' : '' }, won ? WON[p.w % WON.length] : LOST[p.l % LOST.length]),
        h(
          'div',
          { class: 'rscore' },
          ...[0, 1].map((k) => {
            const t = spec.teams[k];
            const kids = [h('span', null, t.abbr), h('b', null, r.score[k])];
            return h('div', { class: 'rt' + ((k === 0) === won ? ' w' : ''), style: `background:${t.c1};color:${lum(t.c1) > 0.62 ? '#111' : '#fff'};--c2:${t.c2}` }, ...(k ? kids.reverse() : kids));
          }),
        ),
        h('div', { class: 'earned' }, h('small', null, 'EARNED'), earned, h('span', { class: 'bank' }, 'BANK', cash)),
        dbl >= 20
          ? adOffer('double', `DOUBLE IT  +$${dbl}`, 'watch a short ad', () => {
              bonusCash(dbl);
              earned.textContent = `+$${pay.total + dbl}`;
              cash.textContent = `$${save.cash}`;
            }, `+$${dbl} BANKED`)
          : null,
        gains(again, pay.bag?.got || bag !== undefined),
      ),
      h(
        'div',
        { class: 'pside' },
        r.forfeit ? null : saysCard(spec.teams[1], partingFrom(spec.teams[1], r.score[0] - r.score[1])),
        nightPanel(pay.me, () => cardScreen(again)),
        reelCard(again),
        h('div', { class: 'panel' }, h('h3', null, 'TONIGHT', h('em', null, `${p.w} W · ${p.l} L${p.best ? ` · BEST +${p.best}` : ''}`)), track(p.w, won), got.newBest ? h('div', { class: 'pnb' }, `BIGGEST WIN TONIGHT · +${got.best}`) : null),
        got.cut !== undefined
          ? h('button', { class: 'panel pfit new', onclick: () => (audio.play('confirm'), lockerScreen(again, 'cut')) }, h('div', null, h('h3', null, 'NEW JERSEY'), h('b', null, CUT_NAMES[got.cut]), h('small', null, 'IN YOUR LOCKER ▶')))
          : bag !== undefined
            ? h('div', { class: 'panel pbag' + (bag ? ' elite' : '') }, h('h3', null, kindName(bag)), h('p', null, bag ? 'And it could still turn out better.' : 'Give it three taps.'))
            : fit(p.wins),
        h('div', { class: 'panel' }, h('h3', null, 'PAYOUT'), pay.lines.slice(0, 3).map(([l, v], i) => h('div', { class: 'pay' + (v < 0 ? ' neg' : ''), style: `animation-delay:${0.2 + i * 0.14}s` }, h('span', null, l), h('b', null, `${v < 0 ? '−' : '+'}$${Math.abs(v)}`)))),
      ),
    ),
    h(
      'div',
      { class: 'foot pfoot' },
      btn('HOME', () => between('party', mainMenu), 'ghost'),
      btn('SHARE', share, 'ghost'),
      h('div', { class: 'grow' }),
      btn(won ? 'WHO’S NEXT ▶' : 'RUN IT BACK ▶', () => between('party', playParty), 'pri big', `${foe.name.toUpperCase()} · ${DIFFS[next.diff]}`),
    ),
  );
  mount(el);
  audio.play(won ? 'win' : 'lose');
  if (won && got.step) setTimeout(() => (audio.play(got.step!.bag !== undefined ? 'ready' : 'cash'), audio.buzz([20, 40, 60])), 700);
}
