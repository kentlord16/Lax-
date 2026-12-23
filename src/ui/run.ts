// WINNER STAYS screens: the lobby and perk shelf, who's got next, the draft after a win, and the end of the line.
import { PERK_ART, RAR_COL } from '../data/perkart';
import { TEAMS, overall, teamOverall } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { lum, portrait } from '../game/render';
import { Foe, PERKS, Perk, RAR_NAME, TWISTS, draftFor, foeFor, nextOpen, perkById, redraw, runSquares, takePerk, winPay } from '../run';
import { backCost, dailyOpen, persist, runBack, runClose, runGame, runStart, runState, save } from '../store';
import { between, gamePlayed } from '../ads';
import { gains } from './bag';
import { reelCard } from './clips';
import { adOffer } from './adoffer';
import { brag, btn, h, modal, mount, scr, topBar } from './dom';
import { DIFFS, begin, startDemo } from './game';
import { STAGE_ARENA } from '../turf';
import { mainMenu } from './menus';

/** A perk's badge. */
export function perkIcon(p: Perk, cls = '', n = 1) {
  const el = h('i', { class: 'pk ' + cls + (n > 1 ? ' n' : ''), style: `--rc:${RAR_COL[p.rar]}`, title: `${p.name}: ${p.d}` });
  el.innerHTML = `<svg viewBox="-1 -1 26 26"><path d="${PERK_ART[p.id]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` + (n > 1 ? `<em>x${n}</em>` : '');
  return el;
}

const rowOf = (perks: Record<string, number>, ids = Object.keys(perks)) => [...new Set(ids)].filter((id) => perks[id]).map((id) => perkIcon(perkById(id)!, '', perks[id]));

export function runLine() {
  const R = save.run;
  if (R?.cur && !R.cur.down) return `${R.cur.n} straight · keep it going`;
  return R?.best ? `best run ${R.best}` : 'win, draft a perk, repeat';
}

const crewOf = (id: string) => TEAMS.find((t) => t.id === id)!;

// ---------------------------------------------------------------- lobby

export function runScreen() {
  const R = runState();
  const cur = R.cur;
  // closed the app between losing and deciding: the offer is still there
  if (cur?.down) return overScreen(null, foeFor(cur), 0);
  if (cur?.draft) return draftScreen(null);
  const nx = nextOpen(R.best);
  const daily = dailyOpen();
  const goDaily = () => {
    runStart(true);
    nextUp();
  };
  const el = scr(
    'solid runs',
    topBar('WINNER STAYS', mainMenu, h('div', { class: 'season' }, `${R.wins} WON · ${R.runs} RUN${R.runs === 1 ? '' : 'S'}`)),
    h(
      'div',
      { class: 'body rlob' },
      h(
        'div',
        { class: 'rleft' },
        h('div', { class: 'rbest' }, h('small', null, 'BEST RUN'), h('b', null, String(R.best)), h('span', null, R.best === 1 ? 'GAME' : 'GAMES')),
        h('p', { class: 'note' }, 'Pick-up rules: first to five. Win and you keep the floor, and draft a perk. Lose and somebody else has next. A king shows up every fifth game.'),
        cur
          ? h('div', { class: 'rcur' }, h('b', null, `${cur.day ? 'DAILY RUN · ' : ''}${cur.n} STRAIGHT`), h('div', { class: 'pks' }, rowOf(cur.perks, cur.order)))
          : h(
              'button',
              { class: 'rday' + (daily ? '' : ' done'), onclick: () => (daily ? (audio.unlock(), audio.play('confirm'), goDaily()) : audio.play('back')) },
              h('b', null, 'DAILY RUN'),
              h('span', null, daily ? 'Same crews and same perks for everyone today. One go.' : `Today: ${R.daily!.n} straight. New one tomorrow.`),
              R.dailyBest ? h('em', null, `BEST ${R.dailyBest}`) : null,
            ),
      ),
      h(
        'div',
        { class: 'rshelf' },
        h('h3', null, 'PERKS', h('em', null, nx ? `${PERKS.filter((p) => p.need <= R.best).length} / ${PERKS.length} · NEXT AT A RUN OF ${nx.need}` : 'ALL OPEN')),
        h(
          'div',
          { class: 'shelf' },
          PERKS.map((p) => {
            const open = p.need <= R.best;
            return h(
              'button',
              { class: 'spk' + (open ? '' : ' lock'), style: `--rc:${RAR_COL[p.rar]}`, onclick: () => perkCard(p, open) },
              open ? perkIcon(p) : h('i', { class: 'pk lk' }, String(p.need)),
              h('span', null, open ? p.name : 'LOCKED'),
            );
          }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      cur
        ? btn('DROP THE RUN', () =>
            modal('DROP IT?', [h('p', null, `${cur.n} straight, and that would be the end of it.`)], [
              ['KEEP IT', () => {}, 'pri'],
              ['DROP IT', () => closeOut(), 'red'],
            ]), 'ghost')
        : null,
      cur
        ? btn(`GAME ${cur.n + 1}`, nextUp, 'pri')
        : btn('START A RUN', () => {
            runStart();
            nextUp();
          }, 'pri'),
    ),
  );
  mount(el);
}

function perkCard(p: Perk, open: boolean) {
  audio.play('click');
  modal(open ? p.name : 'LOCKED', [
    h('div', { class: 'pkbig', style: `--rc:${RAR_COL[p.rar]}` }, open ? perkIcon(p, 'xl') : h('i', { class: 'pk xl lk' }, '?'), h('small', null, RAR_NAME[p.rar] + (p.max > 1 ? ` · STACKS ×${p.max}` : ''))),
    h('p', { style: 'text-align:center' }, open ? p.d : `Win ${p.need} in a row to put this one in the draft.`),
  ], [['OK', () => {}, 'pri']]);
}

// ---------------------------------------------------------------- who's got next

function arenaFor(f: Foe) {
  if (f.king) return ARENAS.find((a) => a.id === STAGE_ARENA[TEAMS.findIndex((t) => t.id === f.team)]) || ARENAS[0];
  return ARENAS[f.arena] || ARENAS[0];
}

/** The card before each game: them, what they carry, the house rule and what you carry. */
export function nextUp() {
  const R = runState();
  const run = R.cur!;
  const f = foeFor(run);
  const t = crewOf(f.team);
  const a = arenaFor(f);
  const tc = lum(t.c1) > 0.62 ? '#111' : '#fff';
  let best = 0;
  for (let k = 1; k < 5; k++) if (overall(t.roster[k]) > overall(t.roster[best])) best = k;
  const cv = h('canvas', { class: 'nhero' });
  requestAnimationFrame(() => portrait(cv, t, best, false, false, 0.55));
  const go = () => {
    begin({ kind: 'run', teams: [save.crew, t], arena: a, diff: f.diff, qLen: f.clock, street: true, three: f.twist === 'three', foe: f });
  };
  const theirs = rowOf(f.perks);
  const el = scr(
    'solid nextup' + (f.king ? ' king' : ''),
    h('div', { class: 'nside', style: `background:${t.c1};--c2:${t.c2};color:${tc}` }, cv, h('div', { class: 'nmark' }, t.abbr)),
    h(
      'div',
      { class: 'ninfo' },
      h('small', { class: 'ngame' }, f.king ? '♛ THE KING OF THE FLOOR' : `GAME ${f.game} · WHO'S GOT NEXT`),
      h('h1', null, t.name.toUpperCase()),
      h('div', { class: 'nline' }, `${teamOverall(t)} OVR · ${DIFFS[f.diff]} · ${a.name}`),
      f.twist ? h('div', { class: 'ntwist' }, h('b', null, TWISTS[f.twist].name), TWISTS[f.twist].d) : null,
      theirs.length ? h('div', { class: 'nperks' }, h('small', null, 'THEY CARRY'), h('div', { class: 'pks named' }, Object.keys(f.perks).map((id) => h('span', null, perkIcon(perkById(id)!, '', f.perks[id]), perkById(id)!.name)))) : null,
      h('div', { class: 'nperks you' }, h('small', null, 'YOU CARRY'), h('div', { class: 'pks' }, run.order.length ? rowOf(run.perks, run.order) : h('span', { class: 'dim' }, 'Nothing yet. Win this one and take your pick.'))),
      h(
        'div',
        { class: 'nfoot' },
        btn('◀', runScreen, 'ghost'),
        h('span', { class: 'npay' }, `WIN PAYS +$${winPay(f.game)}`),
        btn(`PLAY · FIRST TO ${f.first}`, go, 'pri big'),
      ),
    ),
  );
  mount(el);
  audio.play(f.king ? 'bighit' : 'boards', { vol: 0.6 });
  if (f.king) audio.say('Here comes the king.', true);
}

// ---------------------------------------------------------------- after a game

export function runResult(r: MatchResult, f: Foe) {
  const { res, pay } = runGame(r, f);
  if (!r.quit) gamePlayed();
  audio.play(res === 'on' ? 'win' : 'lose');
  if (res === 'on') draftScreen({ r, f, got: pay.total, win: pay.lines[0]?.[1] ?? 0, bag: pay.bag?.got });
  else if (res === 'saved') {
    nextUp();
    modal('LUCKY PENNY', [h('p', null, `${r.score[0]}–${r.score[1]}. That should have been the end of it. The penny is gone, and you keep the floor.`)], [['RUN IT BACK', () => {}, 'pri']]);
  } else if (r.quit) closeOut();
  else overScreen(r, f, pay.total);
}

function draftScreen(won: { r: MatchResult; f: Foe; got: number; win: number; bag?: boolean } | null) {
  const R = runState();
  const run = R.cur!;
  const box = h('div', { class: 'cards' });
  const foot = h('div', { class: 'foot' });
  let locked = false;
  const draw = () => {
    const o = draftFor(run, R.best);
    if (!o.length) {
      run.draft = false;
      persist();
      return nextUp();
    }
    box.replaceChildren(
      ...o.map((p, i) => {
        const have = run.perks[p.id] || 0;
        const el = h(
          'button',
          {
            class: 'pcardx r' + p.rar,
            style: `--rc:${RAR_COL[p.rar]};animation-delay:${0.08 + i * 0.11}s`,
            onclick: () => {
              if (locked) return;
              locked = true;
              takePerk(run, p.id);
              persist();
              audio.play(p.rar === 2 ? 'win' : 'confirm');
              audio.buzz(p.rar === 2 ? [40, 30, 90] : 25);
              el.classList.add('took');
              box.classList.add('done');
              setTimeout(nextUp, 520);
            },
          },
          h('small', null, RAR_NAME[p.rar]),
          perkIcon(p, 'xl'),
          h('b', null, p.name),
          h('span', null, p.d),
          have ? h('em', null, `YOU HAVE ${have} · GO ×${have + 1}`) : p.max > 1 ? h('em', { class: 'dim' }, `STACKS ×${p.max}`) : h('em', { class: 'dim' }, 'ONE OF A KIND'),
        );
        return el;
      }),
    );
    if (o.some((p) => p.rar === 2)) setTimeout(() => audio.play('ooh', { vol: 0.7 }), 250);
    const re = (free: boolean) => {
      if (locked || !redraw(run, free)) return;
      persist();
      audio.play('click');
      draw();
    };
    foot.replaceChildren(
      h('div', { class: 'pks mine' }, h('small', null, 'YOU CARRY'), rowOf(run.perks, run.order)),
      run.redraws > 0 ? btn(`REDRAW · ${run.redraws} LEFT`, () => re(false), 'ghost') : run.spun < 3 ? adOffer('redraw', 'NEW THREE', 'watch a short ad', () => re(true), '', 'slim') : '',
    );
  };
  const n = run.n;
  const el = scr(
    'solid draft',
    h(
      'div',
      { class: 'dhead' },
      h('div', { class: 'dn' }, h('b', null, String(n)), h('small', null, 'STRAIGHT')),
      h('div', { class: 'grow' }, h('h1', null, won?.f.king ? 'THE KING IS DEAD' : n === 1 ? 'YOU KEEP THE FLOOR' : n % 5 === 4 ? 'THE KING IS NEXT' : pickWord(n)), h('p', null, won ? `Beat ${crewOf(won.f.team).name} ${won.r.score[0]}–${won.r.score[1]}${won.r.ot ? ' on the next goal' : ''}. ` : '', 'Take one.')),
      gains(() => draftScreen(won), won?.bag, true),
      won ? h('div', { class: 'dgot' }, `+$${won.got}`, won.got > won.win ? h('small', null, `WIN $${won.win} · BONUSES $${won.got - won.win}`) : null) : null,
    ),
    box,
    foot,
  );
  mount(el);
  draw();
}

const pickWord = (n: number) => ['STILL HERE', 'WHO ELSE?', 'NEXT!', 'RUN THE FLOOR', 'NOBODY STOPS THIS'][n % 5];

function overScreen(r: MatchResult | null, f: Foe, got: number) {
  const run = runState().cur!;
  const t = crewOf(f.team);
  const cost = backCost(run);
  const again = () => {
    audio.play('cash');
    nextUp();
  };
  const el = scr(
    'solid rover',
    h('div', { class: 'ohead' }, h('small', null, r ? `${t.name.toUpperCase()} TAKE THE FLOOR ${r.score[1]}–${r.score[0]}${got ? ` · +$${got}` : ''}` : 'YOU LOST THE FLOOR'), h('h1', null, run.n ? `${run.n} STRAIGHT` : 'NEXT!')),
    h(
      'div',
      { class: 'body obody' },
      run.back
        ? h('p', { class: 'note' }, 'You already bought back in once this run.')
        : h(
            'div',
            { class: 'oback' },
            h('h3', null, 'NOT DONE?'),
            h('p', null, `Get back in line for a rematch with ${t.name} and keep every perk. Once a run.`),
            h(
              'div',
              { class: 'obtns' },
              adOffer('continue', 'ONE MORE SHOT', 'watch a short ad', () => {
                if (runBack()) again();
              }, 'BACK IN', 'hot'),
              save.cash >= cost
                ? btn(`BUY BACK IN · $${cost}`, () => {
                    if (runBack(cost)) again();
                  }, '')
                : h('p', { class: 'note' }, `$${cost} buys you back in. You have $${save.cash}.`),
            ),
          ),
      h('div', { class: 'pks big' }, rowOf(run.perks, run.order)),
    ),
    h('div', { class: 'foot' }, btn('CALL IT', () => closeOut(), run.back ? 'pri' : 'ghost')),
  );
  mount(el);
}

/** The end of the line: how far, what it opened up, and straight into another one. */
function closeOut() {
  const c = runClose();
  if (!c) return runScreen();
  const { run, was, opened } = c;
  const nb = run.n > was;
  const nx = nextOpen(Math.max(was, run.n));
  const sq = runSquares(run);
  const share = () => brag(`Concrete Lax · ${run.day ? `Daily Run ${run.day}` : 'Winner Stays'}: ${run.n} straight\n${sq}\nThink you can hold the floor longer?`);
  const count = h('b', null, '0');
  const el: HTMLElement = scr(
    'solid rend' + (nb ? ' best' : ''),
    h(
      'div',
      { class: 'eleft' },
      h('small', null, run.day ? 'DAILY RUN' : 'WINNER STAYS'),
      h('div', { class: 'enum' }, count, h('span', null, 'STRAIGHT')),
      nb ? h('div', { class: 'enb' }, 'NEW BEST') : h('div', { class: 'enb dim' }, `BEST ${was}`),
      h('div', { class: 'esq' }, sq),
      h('div', { class: 'emeta' }, `${run.gf} for · ${run.ga} against · $${run.cash} made`),
      gains(() => mount(el)),
      reelCard(() => (startDemo(), mount(el))),
    ),
    h(
      'div',
      { class: 'eright' },
      h('h3', null, 'THE BUILD'),
      h('div', { class: 'pks named' }, run.order.length ? [...new Set(run.order)].filter((id) => run.perks[id]).map((id) => h('span', null, perkIcon(perkById(id)!, '', run.perks[id]), perkById(id)!.name)) : h('span', { class: 'dim' }, 'No perks this time.')),
      opened.length
        ? h('div', { class: 'enew' }, h('h3', null, opened.length > 1 ? 'NEW PERKS IN THE DRAFT' : 'NEW PERK IN THE DRAFT'), opened.map((p) => h('div', { class: 'enp', style: `--rc:${RAR_COL[p.rar]}` }, perkIcon(p), h('div', null, h('b', null, p.name), h('span', null, p.d)))))
        : nx
          ? h('p', { class: 'note' }, `A run of ${nx.need} puts a new ${RAR_NAME[nx.rar].toLowerCase()} perk in the draft.`)
          : null,
      h(
        'div',
        { class: 'foot' },
        btn('MAIN MENU', () => between('run', mainMenu), 'ghost'),
        run.n ? btn('SHARE', share, 'ghost') : null,
        btn('NEW RUN', () => between('run', () => {
          runStart();
          nextUp();
        }), 'pri'),
      ),
    ),
  );
  mount(el);
  if (nb) audio.play('cheer');
  let k = 0;
  const tick = () => {
    if (!el.isConnected) return;
    count.textContent = String(k);
    if (k < run.n) {
      k++;
      audio.play('tick', { vol: 0.5 });
      setTimeout(tick, Math.max(45, 160 - run.n * 6));
    }
  };
  setTimeout(tick, 300);
}

