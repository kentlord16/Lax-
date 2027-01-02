// Clutch Moments: the chapter board, the briefing card and the three-star results.
import { CHAPTERS, MOMENTS, Moment, needText, starCount } from '../clutch';
import { TEAMS } from '../data/teams';
import { lum } from '../game/render';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { save, settleClutch } from '../store';
import { between, gamePlayed } from '../ads';
import { btn, cut, h, ico, mount, roll, scr, topBar } from './dom';
import { DIFFS, Spec, begin, momentStage, ranked, standOn } from './game';
import { mainMenu } from './menus';
import { rewardName } from './pass';
import { slapOn } from './stickers';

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
  return n ? `★ ${n} / ${MOMENTS.length * 3}` : 'win it late';
}

const clockTxt = (c: number) => `${Math.floor(c / 60)}:${String(Math.ceil(c) % 60).padStart(2, '0')}`;

/** What else there is to know about it: whose ball, who's short, the rules. */
function tags(m: Moment) {
  const g = m.stage;
  const l = [g.ball === 0 ? 'YOUR BALL' : g.ball === 1 ? 'THEIR BALL' : g.ball === 2 ? 'PENALTY SHOT' : 'FACE-OFF'];
  if (g.box?.[1]) l.push(`THEY’RE ${g.box[1] > 1 ? 'TWO MEN' : 'A MAN'} DOWN`);
  if (g.box?.[0]) l.push(`YOU’RE ${g.box[0] > 1 ? 'TWO MEN' : 'A MAN'} DOWN`);
  if (g.sc) l.push(`${g.sc} ON THE SHOT CLOCK`);
  if (g.grit?.[0]) l.push(g.grit[0] > 1 ? 'RAMPAGE READY' : 'GRIT’S FULL');
  if (m.three) l.push('3 ON 3');
  l.push(DIFFS[m.diff]);
  return l;
}

let chap = -1;
const want = new Map<number, number>();

/** The board: the moment you've picked, held still on its own floor behind everything, what it asks down the left, and the
 *  rest of its chapter along the bottom. */
export function clutchScreen(on?: Moment) {
  const total = starCount(save.clutch);
  const isOpen = (c: number) => total >= CHAPTERS[c].need;
  // where to start: what's asked for, else the first one that's open with stars still on it
  const nextIn = (c: number) => {
    const q = CHAPTERS[c].moments.findIndex((m) => momentOpen(m) && best(m.id) < 3);
    return q < 0 ? 0 : q;
  };
  if (on) {
    chap = CHAPTERS.findIndex((c) => c.moments.includes(on));
    want.set(chap, CHAPTERS[chap].moments.indexOf(on));
  } else if (chap < 0) {
    const c = CHAPTERS.findIndex((x, k) => isOpen(k) && x.moments.some((m) => best(m.id) < 3));
    chap = c < 0 ? 0 : c;
  }
  if (!want.has(chap)) want.set(chap, nextIn(chap));
  const now = () => CHAPTERS[chap].moments[want.get(chap) ?? nextIn(chap)];

  const tabsEl = h('div', { class: 'cltabs' });
  const info = h('div', { class: 'clinfo' });
  const cards = h('div', { class: 'clcards' });
  const go = h('div', { class: 'clgo' });
  let at = 0;
  const stage = (soon = false) => {
    clearTimeout(at);
    const m = now();
    if (soon) return momentStage(m, -0.17);
    at = window.setTimeout(() => el.isConnected && cut(() => el.isConnected && momentStage(now(), -0.17), '#07080a', 130), 260);
  };
  const draw = () => {
    const m = now();
    const opp = TEAMS.find((t) => t.id === m.opp)!;
    const ok = momentOpen(m);
    const n = best(m.id);
    const g = m.stage;
    const ink = (c: string) => (lum(c) > 0.62 ? '#111' : '#fff');
    tabsEl.replaceChildren(
      ...CHAPTERS.map((ch, k) => {
        const got = ch.moments.reduce((q, x) => q + best(x.id), 0);
        return h(
          'button',
          {
            class: (k === chap ? 'on' : '') + (isOpen(k) ? '' : ' shut'),
            onclick: () => {
              if (k === chap) return;
              audio.play('click');
              chap = k;
              if (!want.has(k)) want.set(k, nextIn(k));
              draw();
              stage();
            },
          },
          h('b', null, ch.name),
          h('small', null, isOpen(k) ? `★ ${got} / ${ch.moments.length * 3}` : [ico('lock'), `${ch.need - total} MORE ★`]),
        );
      }),
    );
    info.classList.remove('in');
    void info.offsetWidth;
    info.classList.add('in');
    info.replaceChildren(
      h('h2', null, m.name),
      h(
        'div',
        { class: 'clbug' },
        h('span', { style: `background:${save.crew.c1};color:${ink(save.crew.c1)}` }, save.crew.abbr, h('b', null, g.score[0])),
        h('i', null, h('small', null, g.q > 4 ? 'OT' : 'Q' + g.q), clockTxt(g.clock)),
        h('span', { style: `background:${opp.c1};color:${ink(opp.c1)}` }, h('b', null, g.score[1]), opp.abbr),
      ),
      h('div', { class: 'cltags' }, tags(m).map((x, k) => h('span', { class: k ? '' : 'a' }, x))),
      h('p', null, m.brief),
      h(
        'div',
        { class: 'clwant' },
        [needText(m), m.stars[0].d, m.stars[1].d].map((x, k) => h('div', { class: n > k ? 'on' : '' }, h('i', null, '★'), x)),
      ),
    );
    cards.replaceChildren(
      ...CHAPTERS[chap].moments.map((x, k) => {
        const o = TEAMS.find((t) => t.id === x.opp)!;
        const free = momentOpen(x);
        return h(
          'button',
          {
            class: 'clc' + (x === m ? ' on' : '') + (free ? '' : ' lock') + (best(x.id) === 3 ? ' gold' : ''),
            style: `--c:${o.c1}`,
            onclick: () => {
              if (x === now()) return free ? (audio.unlock(), audio.play('confirm'), playMoment(x)) : audio.play('back');
              audio.play('click');
              want.set(chap, k);
              draw();
              stage();
            },
          },
          h('small', null, k + 1),
          h('b', null, x.name),
          free ? stars(best(x.id)) : ico('lock'),
        );
      }),
    );
    go.replaceChildren(ok ? btn('PLAY ▶', () => playMoment(m), 'pri big') : h('div', { class: 'clshut' }, isOpen(chap) ? ['Get a star on ', h('b', null, CHAPTERS[chap].moments[CHAPTERS[chap].moments.indexOf(m) - 1]?.name ?? ''), ' first'] : [h('b', null, `${CHAPTERS[chap].need - total} more ★`), ' opens this chapter']));
  };
  const el = scr('live clutch2', topBar('CLUTCH MOMENTS', mainMenu, tabsEl, h('div', { class: 'season' }, `★ ${total} / ${MOMENTS.length * 3}`)), info, h('div', { class: 'clbar' }, cards, go));
  stage(true);
  draw();
  mount(el);
}

export function playMoment(m: Moment) {
  const opp = TEAMS.find((t) => t.id === m.opp)!;
  const arena = ARENAS.find((a) => a.id === m.arena) || ARENAS[0];
  const spec: Spec = { kind: 'clutch', teams: [save.crew, opp], arena, diff: m.diff, hard: m.hard, qLen: 120, street: !!m.street, three: m.three, moment: m };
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
  const next = MOMENTS[MOMENTS.indexOf(m) + 1];
  const nextOpen = next && momentOpen(next);
  const lines = [needText(m), m.stars[0].d, m.stars[1].d];
  // whoever did the most of it, out on the floor it happened on
  const man = ranked(r, spec).find((x) => x.t === 0 && x.i < 5)!;
  standOn(save.crew, man.i, v.won ? 'win' : 'loss', spec.arena, -0.13);
  const xp = res.pass.to - res.pass.from;
  // a step for each star, then the money
  const done = 0.55 + n * 0.32;
  slapOn(done * 1000 + 900);
  const star = (k: number) => {
    const el = h('i', { class: v.stars[k] ? 'on' : '', style: `--d:${0.45 + k * 0.32}s` }, '★');
    if (v.stars[k]) setTimeout(() => el.isConnected && (audio.play('net', { rate: 1 + k * 0.18 }), audio.play('cash', { vol: 0.5, rate: 0.9 + k * 0.16 })), (0.45 + k * 0.32) * 1000 + 120);
    return el;
  };
  const cash = res.total ? h('b', { class: 'cvcash' }, '$0') : null;
  if (cash) roll(cash, 0, res.total, done * 1000 + 250, 600, '+$');
  const tier = res.pass.got[res.pass.got.length - 1];
  mount(
    scr(
      'live clres' + (v.won ? ' won' : ''),
      h(
        'div',
        { class: 'cvl' },
        h('small', { class: 'cvname' }, m.name, h('em', null, `${r.score[0]} – ${r.score[1]}` + (v.took >= 1 ? ` · ${Math.round(v.took)}s` : ''))),
        h('h1', { class: v.won ? 'ok' : '' }, v.won ? (n === 3 ? 'ICE COLD' : 'CLUTCH!') : v.why),
        h('div', { class: 'cvstars' }, [0, 1, 2].map(star)),
        h('div', { class: 'cvwant' }, lines.map((l, k) => h('div', { class: v.stars[k] ? 'ok' : '' }, h('i', null, '★'), l))),
        h(
          'div',
          { class: 'cvpay', style: `animation-delay:${done}s` },
          cash,
          xp ? h('span', null, `+${xp} XP`) : null,
          res.now > res.prev && res.prev ? h('span', { class: 'y' }, 'NEW BEST') : null,
          tier ? h('span', { class: 'y' }, `PASS TIER ${tier.tier}: ${rewardName(tier.r)}`) : null,
          res.lines.find(([l]) => l.endsWith('EVERY STAR')) ? h('span', { class: 'y' }, 'CHAPTER CLEARED +$500') : null,
        ),
      ),
      h(
        'div',
        { class: 'cvfoot' },
        btn('ALL MOMENTS', () => between('clutch', () => clutchScreen(m)), 'ghost'),
        h('div', { class: 'grow' }),
        // lost it: straight back in. won it with stars left: either. all three: on to the next
        v.won && n === 3 && nextOpen ? null : btn('RETRY ↻', () => playMoment(m), v.won && nextOpen ? '' : 'pri big'),
        v.won && nextOpen ? btn('NEXT ▶', () => between('clutch', () => clutchScreen(next)), 'pri big', next.name) : null,
      ),
    ),
  );
  audio.play(v.won ? 'win' : 'lose');
}
