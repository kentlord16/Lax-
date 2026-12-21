// Clutch Moments: the chapter board, the briefing card and the three-star results.
import { CHAPTERS, MOMENTS, Moment, needText, starCount } from '../clutch';
import { TEAMS } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { save, settleClutch } from '../store';
import { between, gamePlayed } from '../ads';
import { btn, h, modal, mount, scr, topBar } from './dom';
import { DIFFS, Spec, begin } from './game';
import { mainMenu } from './menus';
import { passPanel } from './pass';

const best = (id: string) => save.clutch?.[id] || 0;
const stars = (n: number, cls = '') => h('span', { class: 'cstars ' + cls }, [0, 1, 2].map((i) => h('i', { class: i < n ? 'on' : '' }, '★')));

/** Open if the chapter has enough stars behind it and the moment before it has at least one. */
export function momentOpen(m: Moment) {
  const ch = CHAPTERS.find((c) => c.moments.includes(m))!;
  if (starCount(save.clutch) < ch.need) return false;
  const i = ch.moments.indexOf(m);
  return i === 0 || best(ch.moments[i - 1].id) > 0;
}

export function clutchLine() {
  const n = starCount(save.clutch);
  return n ? `★ ${n} / ${MOMENTS.length * 3}` : 'win it at the death';
}

const clockTxt = (c: number) => `${Math.floor(c / 60)}:${String(Math.ceil(c) % 60).padStart(2, '0')}`;

/** Q4 · 0:40 · 3–4 · YOUR BALL */
function situation(m: Moment) {
  const g = m.stage;
  const opp = TEAMS.find((t) => t.id === m.opp)!;
  const ball = g.ball === 0 ? 'YOUR BALL' : g.ball === 1 ? 'THEIR BALL' : g.ball === 2 ? 'PENALTY SHOT' : 'FACE-OFF';
  const box = g.box ? (g.box[1] ? ` · THEY'RE A MAN${g.box[1] > 1 ? ' TWO' : ''} DOWN` : g.box[0] ? ` · YOU'RE ${g.box[0] > 1 ? 'TWO MEN' : 'A MAN'} DOWN` : '') : '';
  return `${g.q > 4 ? 'OT' : 'Q' + g.q} · ${clockTxt(g.clock)} · ${g.score[0]}–${g.score[1]} v ${opp.abbr} · ${ball}${box}${m.three ? ' · 3 ON 3' : ''}`;
}

export function clutchScreen() {
  const total = starCount(save.clutch);
  const el = scr(
    'solid clutch',
    topBar('CLUTCH MOMENTS', mainMenu, h('div', { class: 'season' }, `★ ${total} / ${MOMENTS.length * 3}`)),
    h(
      'div',
      { class: 'body' },
      h('p', { class: 'note', style: 'margin:0 0 6px' }, 'One situation. One shot at it. Pull it off for a star; hit the bonus goals for three.'),
      CHAPTERS.map((ch) => {
        const open = total >= ch.need;
        const got = ch.moments.reduce((n, m) => n + best(m.id), 0);
        return h(
          'div',
          { class: 'chap' + (open ? '' : ' shut') },
          h('h3', null, ch.name, h('em', null, open ? `★ ${got} / ${ch.moments.length * 3}` : `🔒 ${ch.need - total} MORE ★ TO OPEN`)),
          h(
            'div',
            { class: 'mgrid6' },
            ch.moments.map((m, i) => {
              const ok = momentOpen(m);
              const opp = TEAMS.find((t) => t.id === m.opp)!;
              return h(
                'button',
                {
                  class: 'mcard' + (ok ? '' : ' lock') + (best(m.id) === 3 ? ' gold' : ''),
                  onclick: () => {
                    if (!ok) return audio.play('back');
                    audio.play('click');
                    brief(m);
                  },
                },
                h('small', null, `${i + 1}`),
                h('b', null, m.name),
                h('span', { class: 'opp', style: `background:${opp.c1}` }, opp.abbr),
                ok ? stars(best(m.id)) : h('span', { class: 'cstars' }, '🔒'),
              );
            }),
          ),
        );
      }),
    ),
  );
  mount(el);
}

function brief(m: Moment) {
  modal(
    m.name,
    [
      h('p', { class: 'mbrief' }, m.brief),
      h('p', { class: 'msit' }, situation(m), ` · ${DIFFS[m.diff]}`),
      h(
        'div',
        { class: 'mgoals' },
        h('div', null, stars(1), h('span', null, needText(m))),
        h('div', null, stars(2), h('span', null, m.stars[0].d)),
        h('div', null, stars(3), h('span', null, m.stars[1].d)),
      ),
      best(m.id) ? h('p', { class: 'note', style: 'text-align:center' }, 'Your best: ', stars(best(m.id))) : null,
    ],
    [
      ['BACK', () => {}, 'ghost'],
      ['PLAY', () => playMoment(m), 'pri'],
    ],
  );
}

export function playMoment(m: Moment) {
  const opp = TEAMS.find((t) => t.id === m.opp)!;
  const arena = ARENAS.find((a) => a.id === m.arena) || ARENAS[0];
  const spec: Spec = { kind: 'clutch', teams: [save.crew, opp], arena, diff: m.diff, qLen: 120, street: !!m.street, three: m.three, moment: m };
  begin(spec);
}

/** After a moment: the stars, the pay, and straight back in. */
export function clutchResult(r: MatchResult, spec: Spec) {
  const m = spec.moment!;
  const v = r.clutch;
  if (!v) return clutchScreen();
  const res = settleClutch(m, v);
  if (v.won) gamePlayed();
  const n = v.stars.filter(Boolean).length;
  const idx = MOMENTS.indexOf(m);
  const next = MOMENTS[idx + 1];
  const nextOpen = next && momentOpen(next);
  const lines = [needText(m), m.stars[0].d, m.stars[1].d];
  const el = scr(
    'solid cres',
    h(
      'div',
      { class: 'chead' },
      h('h1', { class: v.won ? 'ok' : '' }, v.won ? (n === 3 ? 'ICE COLD' : 'CLUTCH!') : v.why),
      h('div', { class: 'cname' }, m.name, h('small', null, `${r.score[0]}–${r.score[1]}` + (v.took >= 1 ? ` · ${Math.round(v.took)}s` : ''))),
    ),
    h(
      'div',
      { class: 'body' },
      h(
        'div',
        { class: 'row', style: 'gap:12px;align-items:stretch' },
        h(
          'div',
          { class: 'panel grow cbig' },
          h('div', { class: 'bigstars' }, [0, 1, 2].map((i) => h('i', { class: v.stars[i] ? 'on' : '', style: `animation-delay:${0.25 + i * 0.32}s` }, '★'))),
          lines.map((l, i) => h('div', { class: 'cgoal' + (v.stars[i] ? ' ok' : '') }, h('b', null, v.stars[i] ? '✔' : '✕'), l)),
          res.now > res.prev ? h('p', { class: 'ok', style: 'text-align:center;margin:6px 0 0' }, 'NEW BEST') : res.prev ? h('p', { class: 'note', style: 'text-align:center;margin:6px 0 0' }, 'Best: ', stars(res.prev)) : null,
        ),
        h(
          'div',
          { class: 'col grow', style: 'gap:8px' },
          res.lines.length
            ? h(
                'div',
                { class: 'panel' },
                h('h3', null, 'PAYOUT'),
                res.lines.map(([l, a], i) => h('div', { class: 'pay', style: `animation-delay:${0.9 + i * 0.18}s` }, h('span', null, l), h('b', null, `+$${a}`))),
              )
            : null,
          passPanel(res.pass),
        ),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      btn('ALL MOMENTS', () => between('clutch', clutchScreen), 'ghost'),
      btn('RETRY', () => playMoment(m), v.won && nextOpen ? '' : 'pri'),
      v.won && nextOpen ? btn('NEXT MOMENT', () => between('clutch', () => { clutchScreen(); brief(next); }), 'pri') : null,
    ),
  );
  mount(el);
  audio.play(v.won ? 'win' : 'lose');
  if (res.total) setTimeout(() => audio.play('cash'), 1000);
}
