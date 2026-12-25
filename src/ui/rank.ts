// Small pieces for the ladder, bets and streaks: rank badges, the REP bar, the results REP panel,
// the side-bet picker, the daily streak card and the end-of-season card.
import { audio } from '../game/audio';
import { BETS, DAILY, DIVS, SeasonEnd, ordinal, rankOf, titles } from '../league';
import { RepChange, bonusCash, save } from '../store';
import { adOffer } from './adoffer';
import { beltPic } from './belt';
import { brag, h, modal, seg } from './dom';
import { leagueTeam } from './league';

/** Tier-coloured tag: ROOKIE III, CITY I, LEGEND. */
export function rankBadge(rep: number, cls = '') {
  const k = rankOf(rep);
  return h('span', { class: 'rk ' + cls, style: `--rk:${k.tier.col}` }, k.label);
}

/** Progress to the next step, with the numbers. `card`: badge on top, bar full width under it. */
export function repBar(rep: number, card = false) {
  const k = rankOf(rep);
  const bar = h('div', { class: 'rkbar' }, h('i', { style: `width:${k.frac * 100}%;background:${k.tier.col}` }));
  const txt = h('small', null, card ? `${rep - k.lo}/${k.hi - k.lo} REP` : `${rep - k.lo}/${k.hi - k.lo} to ${rankOf(k.hi).label}`);
  if (card) return h('div', { class: 'rkcard' }, h('div', { class: 'rkrow' }, rankBadge(rep), txt), bar);
  return h('div', { class: 'rkline' }, bar, txt);
}

/** Results screen: what the game did to your REP, the bar filling from where you were. */
export function repPanel(rc: RepChange) {
  const a = rankOf(rc.from);
  const b = rankOf(rc.to);
  const d = rc.to - rc.from;
  const up = b.lo > a.lo;
  const down = b.lo < a.lo;
  const fill = h('i', { style: `width:${(up ? 0 : down ? 100 : a.frac) * 100}%;background:${b.tier.col}` });
  setTimeout(() => {
    fill.style.width = `${b.frac * 100}%`;
    if (up) audio.play(rc.tierUp ? 'win' : 'ready', { vol: 0.7 });
  }, 900);
  return h(
    'div',
    { class: 'panel rep' + (up ? ' up' : '') + (rc.tierUp ? ' tier' : '') },
    h('h3', null, 'REP', h('b', { class: d > 0 ? 'pos' : d < 0 ? 'neg' : '' }, d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0')),
    h('div', { class: 'rkrow' }, rankBadge(rc.to, 'big'), up ? h('em', null, rc.tierUp ? `NEW TIER: ${rc.tierUp.name}` : 'MOVED UP') : down ? h('em', { class: 'neg' }, 'DOWN A STEP') : d === 0 && rc.from > 0 ? h('em', { class: 'dim' }, 'TIER HELD') : null),
    h('div', { class: 'rkline' }, h('div', { class: 'rkbar' }, fill), h('small', null, `${rc.to - b.lo}/${b.hi - b.lo} to ${rankOf(b.hi).label}`)),
  );
}

/** NONE / $25 / $50 … with a line saying what it pays. Amounts you can't cover are left off. */
export function betPicker(odds: () => number, cur: number, on: (v: number) => void) {
  let v = cur <= save.cash ? cur : 0;
  const note = h('div', { class: 'note bettxt' });
  const refresh = () => {
    const o = odds();
    note.replaceChildren(v ? h('span', null, 'Win and it pays ', h('b', null, `+$${Math.round(v * o)}`), ` (×${o}). Lose and it's gone.`) : h('span', null, `Put cash on it. Tougher games pay more: right now ×${o}.`));
  };
  const opts = BETS.filter((b) => b <= save.cash).map((b) => [b ? `$${b}` : 'NONE', b] as [string, number]);
  const el = h(
    'div',
    { class: 'bet' },
    h('div', { class: 'lbl' }, 'SIDE BET'),
    h(
      'div',
      { class: 'betrow' },
      seg(opts, v, (x) => {
        v = x;
        on(x);
        refresh();
      }),
      note,
    ),
  );
  refresh();
  return { el, refresh };
}

/** First visit of the day. */
export function dailyCard(d: { streak: number; reward: number }, then?: () => void) {
  const s = d.streak;
  const n = DAILY.length;
  const week = Math.min(s, n);
  audio.play('cash');
  modal(
    s > 1 ? `${s} DAYS IN A ROW` : 'WELCOME BACK',
    [
      h(
        'div',
        { class: 'daily' },
        DAILY.map((amt, i) => h('div', { class: 'dd' + (i < week - 1 ? ' got' : i === week - 1 ? ' now' : '') }, h('small', null, `DAY ${i + 1}${i === n - 1 ? '+' : ''}`), h('b', null, `$${amt}`), i < week - 1 ? h('i', null, '✔') : null)),
      ),
      h('p', { class: 'note', style: 'text-align:center;margin-top:8px' }, `+$${d.reward} in the bank. `, s < n ? `Come back tomorrow for $${DAILY[s]}.` : 'Keep it going: every day pays the top rate.', ' Miss a day and it starts over.'),
      adOffer('daily', `DOUBLE IT  +$${d.reward}`, 'watch a short ad', () => bonusCash(d.reward), `+$${d.reward} MORE BANKED`, 'mid'),
    ],
    [['COLLECT', () => then?.(), 'pri']],
  );
}

/** The week rolled over: where you finished and what it means. */
export function seasonCard(e: SeasonEnd, then?: () => void) {
  // the belt's what makes a champion, not the table
  const champ = e.run === 3;
  const them = !champ && e.champ ? leagueTeam(e.champ).name : '';
  const head = champ ? 'CHAMPIONS!' : e.move > 0 ? 'PROMOTED!' : e.move < 0 ? 'RELEGATED' : 'SEASON OVER';
  audio.play(e.move >= 0 && e.place < 4 ? 'win' : 'lose');
  modal(
    head,
    [
      h(
        'div',
        { class: 'season' },
        champ ? h('div', { class: 'place gold strap' }, beltPic(e.div, 'mine')) : h('div', { class: 'place' + (e.place === 0 ? ' gold' : '') }, ordinal(e.place + 1)),
        h(
          'div',
          null,
          h('p', null, `You finished ${ordinal(e.place + 1)} of 8 in ${DIVS[e.div]}, ${e.w}–${e.l}.`),
          h('p', { class: e.move > 0 ? 'ok' : e.move < 0 ? 'err' : 'note' }, e.move > 0 ? `Up to ${DIVS[e.div + 1]} this week.` : e.move < 0 ? `Down to ${DIVS[e.div - 1]} this week. Win it back.` : `Another week in ${DIVS[e.div]}.`),
          e.prize ? h('p', null, 'Prize money: ', h('b', { style: 'color:var(--g)' }, `+$${e.prize}`)) : null,
          champ ? h('p', { class: 'ok' }, `Title #${titles(save.league)}. The belt’s yours to defend.`) : them ? h('p', null, `${them} won the playoffs${e.run === 2 ? ': they beat you in the final' : ''}. They’re back in with you, wearing the belt.`) : null,
        ),
      ),
    ],
    [
      ...(champ || e.move > 0
        ? [['SHARE', () => {
            brag(champ ? `Won ${DIVS[e.div]} in Concrete Lax, ${e.w}–${e.l}. Come take the belt.` : `Promoted out of ${DIVS[e.div]} in Concrete Lax. ${DIVS[e.div + 1]} next.`);
            then?.();
          }, 'ghost'] as [string, () => void, string]]
        : []),
      ['NEW SEASON', () => then?.(), 'pri'],
    ],
  );
}
