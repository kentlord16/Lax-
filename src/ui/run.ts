// WINNER STAYS screens: the lobby and perk shelf, who's got next, the draft after a win, and the end of the line. (What
// goes on when the king's beaten and it gets later is in night.ts.)
import { PERK_ART, RAR_COL } from '../data/perkart';
import { hasPic, perkPic } from './perkpic';
import { TEAMS, capOf, overall, shortName, teamOverall } from '../data/teams';
import { ruleById } from '../party';
import { ARENAS, type Arena, at } from '../game/arenas';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { lum } from '../game/render';
import {
  AHEAD, DAWN, type Foe, HOURS, MIXES, PERKS, type Perk, RAR_NAME, ROUND, type Run, TWISTS, canBack, clockOf, deepest, draftFor, foeFor, hourOf, lightAt, minuteOf, mixReady, mixesOf, nextOpen,
  otherHalf, perkById, reached, redraw, runSquares, takePerk, winPay, wouldMix,
} from '../run';
import { TRAITS } from '../sim/traits';
import type { TeamDef } from '../sim/types';
import { TRACK_PAY, backCost, dailyOpen, persist, runBack, runClose, runGame, runStart, runState, save, tapeMix } from '../store';
import { between, gamePlayed } from '../ads';
import { gains } from './bag';
import { coachPanel, noteOn } from './coachnote';
import { reelCard } from './clips';
import { adOffer } from './adoffer';
import { brag, btn, h, modal, mount, scr, sting, topBar, toast } from './dom';
import { DIFFS, begin, bestMan, standOn } from './game';
import { boardsBtn, postBoards } from './boards';
import { rateMoment } from './nudges';
import { slapOn } from './stickers';
import { STAGE_ARENA } from '../turf';
import { mainMenu } from './menus';
import { lateScreen, led, nightBar, nightLine } from './night';
import { ruleIcon } from './party';
import { soonPanel } from './opens';
import { bubble, helloFrom, partingFrom, saysCard } from './says';
import { outdoors, under } from '../weather';
import { drawn, skyBadge } from './sky';
import { cassette, onTape, tapeCount, tapeScreen } from './tape';

/** The picture on a perk's card: the paint, and your man in front of it with his head out of the top. */
function perkArt(p: Perk, foe: TeamDef) {
  const back = h('canvas', { class: 'pab' });
  const him = h('canvas', { class: 'pah' });
  const el = h('i', { class: 'part' }, h('i', { class: 'pabox' }, back), him);
  requestAnimationFrame(() => el.isConnected && hasPic(p.id) && perkPic(p.id, back, him, save.crew, capOf(save.crew), foe));
  return el;
}

/** A perk's badge. */
export function perkIcon(p: Perk, cls = '', n = 1) {
  const el = h('i', { class: 'pk ' + cls + (n > 1 ? ' n' : ''), style: `--rc:${RAR_COL[p.rar]}`, title: `${p.name}: ${p.d}`, 'data-p': p.id });
  el.innerHTML = `<svg viewBox="-1 -1 26 26"><path d="${PERK_ART[p.id]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` + (n > 1 ? `<em>x${n}</em>` : '');
  return el;
}

/** The two halves of a mix, and a plus between them. */
const halves = (m: Perk) => h('i', { class: 'halves' }, perkIcon(perkById(m.mix![0])!), '+', perkIcon(perkById(m.mix![1])!));

const rowOf = (perks: Record<string, number>, ids = Object.keys(perks)) => [...new Set(ids)].filter((id) => perks[id]).map((id) => perkIcon(perkById(id)!, '', perks[id]));

export function runLine() {
  const R = save.run;
  if (R?.cur && !R.cur.down) return `game ${R.cur.n + 1} next`;
  if (!R?.best) return 'win, draft, repeat';
  const l = reached(R);
  return R.nights ? `best ${R.best} · SUNRISE` : l ? `best ${R.best} · ${HOURS[l].at}` : `best run: ${R.best} straight`;
}

/** What the clock says as the next game of a run starts. */
const timeNow = (run: Run) => clockOf(minuteOf(lightAt(run, run.n + 1))).join(' ');
/** Off they go: from sundown, or any hour they've got to (there's a perk or two to pick first). */
function setOff(day = false, hr = 0) {
  const c = runStart(day, hr);
  sting(c.draft ? () => draftScreen(null) : nextUp);
}

const crewOf = (id: string) => TEAMS.find((t) => t.id === id)!;

// ---------------------------------------------------------------- lobby

export function runScreen(): void {
  const R = runState();
  const cur = R.cur;
  // closed the app between losing and deciding: the offer is still there
  if (cur?.down) return overScreen(null, foeFor(cur), 0);
  // (or before they'd heard the birds)
  if (cur?.dawn) return closeOut();
  if (cur?.draft) return draftScreen(null);
  const deep = deepest(R);
  const nx = nextOpen(deep);
  const daily = dailyOpen();
  const reach = reached(R);
  let hr = Math.min(R.hr || 0, reach);
  const sky = ARENAS.filter((a) => outdoors(a.id));
  const stage = () => standOn(save.crew, bestMan(), 'home', cur ? arenaFor(foeFor(cur)) : at(sky[(R.runs + R.wins) % sky.length], hr), -0.02);
  stage();
  const go = btn('START A RUN ▶', () => setOff(false, hr), 'pri big', ' ');
  let soon = 0;
  const extra = (now = hr) => {
    hr = now;
    const n = AHEAD[hr];
    const s = go.querySelector('small')!;
    s.textContent = hr ? `WINS +${hr * 25}%  ·  ${n} PICK${n > 1 ? 'S' : ''} FIRST` : 'FROM THE START';
    s.classList.toggle('off', !reach);
  };
  extra();
  const el = scr(
    'live runs',
    topBar('WINNER STAYS', mainMenu, boardsBtn('run'), R.runs ? h('div', { class: 'season' }, `${R.wins} WON · ${R.runs} RUN${R.runs === 1 ? '' : 'S'}`) : null),
    h(
      'div',
      { class: 'rlob' },
      h(
        'div',
        { class: 'rleft' },
        // (nothing to show yet: what there is to do)
        h('div', { class: 'rbest' }, h('b', null, String(R.best || 5)), h('div', null, h('small', null, R.best ? 'BEST RUN' : 'STRAIGHT WINS'), h('span', null, R.best ? (R.best === 1 ? 'STRAIGHT WIN' : 'STRAIGHT WINS') : 'BEATS THE KING'))),
        R.runs < 2 ? h('p', { class: 'note' }, 'First to five. Win and you keep the floor and draft a perk. Lose and somebody else has next. Every fifth game is a king.') : null,
        cur
          ? h('div', { class: 'rcur' }, h('b', null, `${cur.day ? 'DAILY · ' : ''}${cur.n} STRAIGHT`, clockAt(cur, 'sm')), ladder(cur), h('div', { class: 'pks' }, rowOf(cur.perks, cur.order)))
          : h(
              'button',
              { class: 'rday' + (daily ? '' : ' done'), onclick: () => (daily ? (audio.unlock(), audio.play('confirm'), setOff(true)) : audio.play('back')) },
              h('b', null, 'DAILY RUN'),
              h('span', null, daily ? 'The same run for everyone. One go.' : `Today: ${R.daily!.n} straight. New one tomorrow.`),
              R.dailyBest ? h('em', null, `BEST ${R.dailyBest}`) : null,
            ),
        // (once they've seen what a run is)
        R.runs > 1 || tapeCount()
          ? h(
              'button',
              { class: 'rtape', onclick: () => (audio.play('click'), tape()) },
              cassette(tapeCount()),
              h('span', null, h('b', null, 'THE MIXTAPE'), h('small', null, tapeCount() ? `${tapeCount()} of ${MIXES.length} mixes made` : 'Perks that go together')),
              h('em', null, '▶'),
            )
          : null,
      ),
      h('div'),
      h(
        'div',
        { class: 'panel rshelf' },
        h('h3', null, 'PERKS', h('em', null, `${PERKS.filter((p) => p.need <= deep).length}/${PERKS.length}`)),
        h(
          'div',
          { class: 'shelf' },
          PERKS.map((p) => {
            const open = p.need <= deep;
            return h('button', { class: 'spk' + (open ? '' : ' lock'), 'aria-label': open ? p.name : 'Locked', onclick: () => perkCard(p, open) }, open ? perkIcon(p) : h('i', { class: 'pk lk' }, String(p.need)));
          }),
        ),
        nx ? h('p', null, h('b', null, `RUN OF ${nx.need}`), ` puts a new ${RAR_NAME[nx.rar].toLowerCase()} perk in the draft`) : h('p', null, 'Every one of them is in the draft.'),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      // (once they've seen what a run is)
      !cur && R.runs
        ? nightBar(hr, reach, (k) => R.bests?.[k] || 0, (k) => {
            extra(k);
            // (let them spin it: the light catches up when they stop)
            clearTimeout(soon);
            soon = window.setTimeout(() => el.isConnected && stage(), 140);
          })
        : null,
      cur
        ? btn('DROP THE RUN', () =>
            modal('DROP IT?', [h('p', null, `${cur.n} straight, and that would be the end of it.`)], [
              ['KEEP IT', () => {}, 'pri'],
              ['DROP IT', () => closeOut(), 'red'],
            ]), 'ghost')
        : null,
      cur ? btn(`GAME ${cur.n + 1} ▶`, () => sting(nextUp), 'pri big') : go,
    ),
  );
  mount(el);
}

/** THE MIXTAPE, and back to wherever you were stood. */
function tape() {
  const cur = runState().cur;
  tapeScreen(
    runScreen,
    (p) => perkIcon(p),
    (m) => perkCard(m, m.need <= deepest(runState()), true),
    btn(cur ? `GAME ${cur.n + 1} ▶` : 'START A RUN ▶', () => (cur ? sting(nextUp) : setOff(false, runState().hr)), 'pri'),
  );
}

/** What time it is in this run, on the wall. */
const clockAt = (run: Run, cls = '') => {
  const k = lightAt(run, run.n + 1);
  return led(minuteOf(k), HOURS[hourOf(run)].c, cls).el;
};

/** The five games up to the next king: who they are, which ones are behind you and where you're stood. */
function ladder(run: Run) {
  const g0 = Math.floor(run.n / 5) * 5 + 1;
  return h(
    'div',
    { class: 'ladder' },
    [0, 1, 2, 3, 4].map((k) => {
      const g = g0 + k;
      const f = foeFor({ ...run, n: g - 1 });
      const t = crewOf(f.team);
      const at = g <= run.n ? ' done' : g === run.n + 1 ? ' now' : '';
      return h(
        'div',
        { class: 'rung' + at + (f.king ? ' king' : ''), style: `--c:${t.c1};--t:${lum(t.c1) > 0.62 ? '#111' : '#fff'}`, title: t.name },
        h('i', null, g <= run.n ? '✓' : f.king ? '♛' : String(g)),
        h('b', null, t.abbr),
        f.twist ? h('em', { title: TWISTS[f.twist].name }) : f.house ? h('em', { title: ruleById(f.house)!.name, style: `background:${ruleById(f.house)!.color}` }) : null,
      );
    }),
  );
}

function perkCard(p: Perk, open: boolean, off = false) {
  audio.play('click');
  if (p.mix && off && !onTape(p.id)) {
    // a blank on the tape: one half of it, and the other's for finding
    const a = perkById(p.mix[0])!;
    modal(open ? `${a.name} + ?` : 'NOT YET', [
      h('div', { class: 'pkbig', style: `--rc:${RAR_COL[3]}` }, h('i', { class: 'halves big' }, open ? perkIcon(a) : h('i', { class: 'pk lk' }, '?'), '+', h('i', { class: 'pk lk' }, '?'))),
      h('p', { style: 'text-align:center' }, open ? `It goes with something. Carry it, and the draft marks the other half in pink.` : `Win ${p.need} in a row and both halves of this one are in the draft.`),
    ], [['OK', () => {}, 'pri']]);
    return;
  }
  // what it goes into, if they've found out
  const into = p.mix ? [] : mixesOf(p.id);
  const known = into.filter((m) => onTape(m.id));
  modal(open ? p.name : 'LOCKED', [
    h('div', { class: 'pkbig', style: `--rc:${RAR_COL[p.rar]}` }, open ? h('div', { class: 'pkshow' }, perkArt(p, TEAMS[4]), perkIcon(p)) : h('i', { class: 'pk xl lk' }, '?'), p.mix ? h('small', { class: 'pkof' }, halves(p), p.mix.map((id) => perkById(id)!.name).join(' + ')) : h('small', null, RAR_NAME[p.rar] + (p.max > 1 ? ` · STACKS ×${p.max}` : ''))),
    h('p', { style: 'text-align:center' }, open ? p.d : `Win ${p.need} in a row to put this one in the draft.`),
    open && known.length ? h('div', { class: 'pkinto' }, known.map((m) => h('span', null, '+', perkIcon(perkById(otherHalf(m, p.id))!), '=', perkIcon(m), m.name))) : null,
  ], [['OK', () => {}, 'pri']]);
}

// ---------------------------------------------------------------- who's got next

function arenaFor(f: Foe) {
  let a = (f.arena < 0 ? ARENAS.find((q) => q.id === STAGE_ARENA[TEAMS.findIndex((t) => t.id === f.team)]) : ARENAS[f.arena]) || ARENAS[0];
  // (from 3 AM everybody's outside: his own floor's got a roof on, so he's up on this one)
  if (f.foul && !outdoors(a.id)) a = ROOF();
  return at(f.last ? under(a, 'clear') : drawn(a, f.sky, f.foul), f.late);
}
const ROOF = () => ARENAS.find((a) => a.id === 'roof')!;

/** The card before each game: them, what they carry, the house rule and what you carry. */
export function nextUp() {
  const R = runState();
  const run = R.cur!;
  const f = foeFor(run);
  const t = crewOf(f.team);
  const a = arenaFor(f);
  let best = 0;
  for (let k = 1; k < 5; k++) if (overall(t.roster[k]) > overall(t.roster[best])) best = k;
  const star = t.roster[best];
  const rule = f.house ? ruleById(f.house) : undefined;
  standOn(t, best, 'home', a, 0.25, { rule });
  const go = () => sting(() => begin({ kind: 'run', teams: [save.crew, t], arena: a, diff: f.diff, qLen: f.clock, street: true, three: f.twist === 'three', foe: f }), t.c1, t.c2);
  const theirs = rowOf(f.perks);
  const ours = teamOverall(save.crew);
  // two in the bag that go together: one win away
  const soon = mixReady(run.perks)[0];
  const el = scr(
    'live nextup' + (f.king ? ' king' : ''),
    h('div', { class: 'nmark', style: `color:${t.c1}` }, t.abbr),
    h('div', { class: 'nband', style: `--c1:${t.c1};--c2:${t.c2}` }),
    h(
      'span',
      { class: 'plate' },
      h('em', null, `#${star.num}`),
      h('b', null, shortName(star.name).toUpperCase()),
      star.trait ? h('small', { style: `color:${TRAITS[star.trait].color}` }, `★ ${TRAITS[star.trait].name}`) : h('small', null, `${overall(star)} OVR`),
    ),
    bubble(helloFrom(t), 'nsay'),
    h('button', { class: 'back nback', onclick: () => (audio.play('back'), runScreen()) }, '◀ BACK'),
    h(
      'div',
      { class: 'ninfo' },
      ladder(run),
      h('small', { class: 'ngame' }, clockAt(run, 'sm'), f.last ? '♛ THE LAST KING' : f.second ? '♛ THE KING’S BROTHER' : f.king ? (f.hour ? `♛ THE KING OF ${HOURS[f.hour].at}` : '♛ THE KING OF THE FLOOR') : `GAME ${f.game} · WHO’S GOT NEXT`),
      h('h1', null, t.name.toUpperCase()),
      h('div', { class: 'nline' }, `${teamOverall(t)} OVR TO YOUR ${ours} · ${DIFFS[f.diff]} · ${a.name}`, skyBadge(a)),
      f.twist ? h('div', { class: 'ntwist' }, h('b', null, TWISTS[f.twist].name), TWISTS[f.twist].d) : null,
      rule ? h('div', { class: 'ntwist rule', style: `--nc:${rule.color}` }, ruleIcon(rule), h('span', null, h('b', null, rule.name), rule.d)) : null,
      theirs.length ? h('div', { class: 'nperks' }, h('small', null, 'THEY CARRY'), h('div', { class: 'pks named' }, Object.keys(f.perks).map((id) => h('span', { class: 'ptap', onclick: () => perkCard(perkById(id)!, true) }, perkIcon(perkById(id)!, '', f.perks[id]), perkById(id)!.name)))) : null,
      // (nobody's told them how this goes till they've won one)
      run.order.length || R.wins
        ? h('div', { class: 'nperks you' }, h('small', null, 'YOU CARRY'), h('div', { class: 'pks' }, run.order.length ? rowOf(run.perks, run.order) : h('span', { class: 'dim' }, 'Nothing yet. Win this one and take your pick.')))
        : h('div', { class: 'nperks you' }, h('small', null, 'THE RULE'), h('div', { class: 'pks' }, h('span', { class: 'nrule' }, 'Win: keep the floor, pick a perk. Lose: you’re off.'))),
      h(
        'div',
        { class: 'nfoot' },
        h('span', { class: 'npay' }, `WIN PAYS +$${winPay(run, f.game)}`, f.game % ROUND === 0 ? h('span', { class: 'nnext', style: `--lc:${f.last ? '#ffd23a' : HOURS[f.hour + 1].c}` }, f.last ? 'AND IT’S MORNING' : `AND IT’S ${HOURS[f.hour + 1].at}`) : soon ? h('span', { class: 'nmix' }, halves(soon), onTape(soon.id) ? ` = ${soon.name}` : ' = NEW MIX') : null),
        btn(`PLAY · FIRST TO ${f.first}`, go, 'pri big'),
      ),
    ),
  );
  mount(el);
  audio.play(f.king ? 'bighit' : 'boards', { vol: 0.6 });
  if (f.king) audio.say(f.last ? 'This is it. The last king.' : f.second ? 'The king’s brother is on the door.' : 'Here comes the king.', true);
}

// ---------------------------------------------------------------- after a game

/** Whoever did the damage. */
const topOf = (r: MatchResult) => [0, 1, 2, 3, 4].reduce((x, y) => (r.stats[y].g * 3 + r.stats[y].a > r.stats[x].g * 3 + r.stats[x].a ? y : x), 0);
/** Somewhere you can see the sky from. */
const outside = (a: Arena, f: Foe) => (!outdoors(a.id) ? under(ROOF(), 'clear') : f.foul ? a : under(a, 'clear'));

export function runResult(r: MatchResult, f: Foe) {
  const { res, pay, late } = runGame(r, f, arenaFor(f).wx);
  if (!r.quit) gamePlayed();
  postBoards();
  const up = res === 'on' || res === 'dawn';
  audio.play(up ? 'win' : 'lose');
  // (not over the top of the clock going round)
  if (up) setTimeout(() => rateMoment({ won: true, streak: f.game, big: f.game % 5 === 0 }), late ? 9000 : 0);
  const won = { r, f, got: pay.total, win: pay.lines[0]?.[1] ?? 0, bag: pay.bag?.got };
  if (late) {
    const run = runState().cur!;
    const t = crewOf(f.team).name.toUpperCase();
    lateScreen({
      late, man: topOf(r), arena: outside(arenaFor(f), f), from: f.hour, reach: reached(runState()), n: run.n,
      head: `${res === 'dawn' ? 'THE LAST KING IS DEAD' : 'THE KING IS DEAD'} · ${t} ${r.score[0]}–${r.score[1]}`,
      go: () => sting(res === 'dawn' ? closeOut : () => draftScreen(won), HOURS[Math.min(DAWN, late.hour)].c),
    });
  } else if (res === 'on') draftScreen(won);
  else if (res === 'saved') {
    nextUp();
    modal('LUCKY PENNY', [h('p', null, `${r.score[0]}–${r.score[1]}. That should have been the end of it. The penny is gone, and you keep the floor.`)], [['RUN IT BACK', () => {}, 'pri']]);
  } else if (r.quit) closeOut();
  else overScreen(r, f, pay.total);
  slapOn(late?.first ? 6200 : late ? 4600 : 1500);
  const mark = pay.me?.marks.slice(-1)[0];
  if (mark && !r.quit) setTimeout(() => toast(`${mark.g} CAREER GOAL${mark.g > 1 ? 'S' : ''} · ${mark.name} · +$${mark.cash}`), late ? 5400 : 900);
}

function draftScreen(won: { r: MatchResult; f: Foe; got: number; win: number; bag?: boolean } | null) {
  const R = runState();
  const run = R.cur!;
  // whoever did the damage, doing his thing on the floor they've just been run off
  const top = won ? topOf(won.r) : bestMan();
  // (they've just had the time told them: that's what it is out there now)
  const floor = arenaFor(won?.f ?? foeFor(run));
  standOn(save.crew, top, won ? 'win' : 'home', at(floor, lightAt(run, run.n + 1)), 0);
  const box = h('div', { class: 'cards' });
  const foot = h('div', { class: 'foot' });
  let locked = false;
  const draw = () => {
    const o = draftFor(run, deepest(R));
    if (!o.length) {
      run.draft = false;
      run.ahead = 0;
      persist();
      return nextUp();
    }
    const fresh = (m: Perk) => !onTape(m.id);
    box.replaceChildren(
      ...o.map((p, i) => {
        const have = run.perks[p.id] || 0;
        // the other half's in the bag already
        const into = p.rar < 3 ? wouldMix(run.perks, p.id) : undefined;
        const el = h(
          'button',
          {
            class: 'pcardx r' + p.rar + (into ? ' goes' : ''),
            style: `--rc:${RAR_COL[p.rar]};animation-delay:${0.08 + i * 0.11}s`,
            onclick: () => {
              if (locked) return;
              locked = true;
              takePerk(run, p.id);
              persist();
              const paid = p.rar === 3 ? tapeMix(p.id) : 0;
              audio.play(p.rar > 1 ? 'win' : 'confirm');
              audio.buzz(p.rar > 1 ? [40, 30, 90] : 25);
              el.classList.add('took');
              box.classList.add('done');
              fly(el.querySelector(':scope > .pk')!, foot.querySelector('.mine')!);
              if (paid) {
                el.append(h('i', { class: 'onit' }, cassette(tapeCount(), 'spin', p.name), h('b', null, `${tapeCount()} OF ${MIXES.length}`), h('em', null, `+$${paid}`)));
                setTimeout(() => audio.play('cash'), 260);
                slapOn(1700);
              }
              // (walked on late: there's more than one to take)
              if (run.draft)
                setTimeout(() => {
                  if (!box.isConnected) return;
                  locked = false;
                  box.classList.remove('done');
                  head();
                  draw();
                }, paid ? 1500 : 560);
              else setTimeout(() => box.isConnected && sting(nextUp, RAR_COL[p.rar]), paid ? 1500 : 560);
            },
          },
          perkArt(p, crewOf(won?.f.team ?? foeFor(run).team)),
          h('small', null, p.rar === 3 && fresh(p) ? 'NEW MIX' : RAR_NAME[p.rar]),
          perkIcon(p, 'xl'),
          p.rar > 1 ? h('i', { class: 'foil' }) : null,
          p.mix ? halves(p) : into ? h('i', { class: 'goeswith' }, '+', perkIcon(perkById(otherHalf(into, p.id))!), h('b', null, `= ${fresh(into) ? 'A NEW MIX' : into.name}`)) : null,
          h('div', { class: 'pword' }, h('b', null, p.name), h('span', null, p.d), p.mix ? h('em', null, fresh(p) ? `YOU KEEP BOTH HALVES · +$${TRACK_PAY}` : 'YOU KEEP BOTH HALVES') : have ? h('em', null, `YOU HAVE ${have} · GO ×${have + 1}`) : p.max > 1 ? h('em', { class: 'dim' }, `STACKS ×${p.max}`) : h('em', { class: 'dim' }, 'ONE OF A KIND')),
        );
        return el;
      }),
    );
    const m = o.findIndex((p) => p.mix);
    if (m >= 0) meld(box.children[m] as HTMLElement, () => foot.querySelector('.mine')!, o[m], `${run.seed}/${run.n}`);
    else if (o.some((p) => p.rar === 2)) setTimeout(() => audio.play('ooh', { vol: 0.7 }), 250);
    const re = (free: boolean) => {
      if (locked || !redraw(run, free)) return;
      persist();
      audio.play('click');
      draw();
    };
    foot.replaceChildren(
      h('div', { class: 'pks mine' }, h('small', null, run.order.length ? 'YOU CARRY' : 'YOURS FOR THE WHOLE RUN'), rowOf(run.perks, run.order)),
      run.redraws > 0 ? btn(`REDRAW · ${run.redraws} LEFT`, () => re(false), 'ghost') : run.spun < 3 ? adOffer('redraw', 'NEW THREE', 'watch a short ad', () => re(true), '', 'slim') : '',
    );
  };
  const n = run.n;
  const early = !won && !n;
  const nth = h('h1');
  const head = () => (nth.textContent = `PICK ${AHEAD[run.hr || 0] - (run.ahead || 1) + 1} OF ${AHEAD[run.hr || 0]}`);
  head();
  const el = scr(
    'live draft',
    h(
      'div',
      { class: 'dhead' },
      early ? clockAt(run, 'dr') : h('div', { class: 'dnum' }, h('b', null, String(n)), h('small', null, 'STRAIGHT')),
      early ? h('div', { class: 'grow' }, nth, h('p', null, 'Nobody walks on this late with nothing.')) :
      h('div', { class: 'grow' }, h('h1', null, won?.f.second ? 'ONE BROTHER DOWN' : won?.f.king ? `IT’S ${HOURS[hourOf(run)].at}` : n === 1 ? 'YOU KEEP THE FLOOR' : n % 5 === 4 ? 'THE KING IS NEXT' : pickWord(n)), h('p', null, won ? `Beat ${crewOf(won.f.team).name} ${won.r.score[0]}–${won.r.score[1]}${won.r.ot ? ' on the next goal' : ''}. ` : '', 'Take one.')),
      gains(() => draftScreen(won), won?.bag, true),
      won ? h('div', { class: 'dgot' }, `+$${won.got}`, won.got > won.win ? h('small', null, `WIN $${won.win} · BONUSES $${won.got - won.win}`) : null) : null,
    ),
    box,
    foot,
  );
  mount(el);
  draw();
}

let melded = '';
/** Where a mix comes from: its two halves, up out of what you're carrying and into each other. Once a draft. */
function meld(card: HTMLElement, mine: () => Element, m: Perk, key: string) {
  if (melded === key || matchMedia('(prefers-reduced-motion: reduce)').matches) return void setTimeout(() => audio.play('ooh', { vol: 0.7 }), 250);
  melded = key;
  card.classList.add('unmade');
  setTimeout(() => {
    if (!card.isConnected) return;
    const at = card.getBoundingClientRect();
    const X = at.left + at.width / 2;
    const Y = at.top + at.height * 0.42;
    audio.play('whiff', { vol: 0.8 });
    const two = m.mix!.map((id, i) => {
      const from = mine().querySelector(`[data-p="${id}"]`) || mine();
      const a = from.getBoundingClientRect();
      const c = perkIcon(perkById(id)!, 'flyer');
      const [ax, ay] = [a.left + 13, a.top + a.height / 2];
      c.style.left = `${ax - 13}px`;
      c.style.top = `${ay - 13}px`;
      document.body.appendChild(c);
      const e = i ? 1 : -1;
      const off = at.width * 0.62;
      c.animate(
        [
          { transform: 'none', easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
          { transform: `translate(${X - ax + e * off}px, ${Y - ay}px) scale(3.1) rotate(${e * 24}deg)`, offset: 0.56, easing: 'cubic-bezier(0.3, 0, 0.8, 0.3)' },
          { transform: `translate(${X - ax + e * (off + 9)}px, ${Y - ay}px) scale(3.2) rotate(${e * 30}deg)`, offset: 0.76, easing: 'cubic-bezier(0.7, 0, 1, 0.6)' },
          { transform: `translate(${X - ax + e * 12}px, ${Y - ay}px) scale(2.6)` },
        ],
        { duration: 780, fill: 'forwards' },
      );
      return c;
    });
    setTimeout(() => {
      two.forEach((c) => c.remove());
      if (!card.isConnected) return;
      card.classList.remove('unmade');
      card.classList.add('made');
      const f = h('i', { class: 'mflash', style: `left:${X}px;top:${Y}px` });
      document.body.appendChild(f);
      setTimeout(() => f.remove(), 700);
      audio.play('bighit');
      audio.play('ooh', { vol: 0.9 });
      if (save.settings.vibrate) audio.buzz([30, 40, 110]);
    }, 780);
  }, 420);
}

/** The badge you picked, off the card and down in with the rest. */
function fly(pk: Element, to: Element) {
  const a = pk.getBoundingClientRect();
  const last = to.lastElementChild!.getBoundingClientRect();
  const c = pk.cloneNode(true) as HTMLElement;
  c.classList.add('flyer');
  c.style.left = `${a.left}px`;
  c.style.top = `${a.top}px`;
  document.body.appendChild(c);
  const k = 26 / a.width;
  const dx = last.right + 8 - a.left - (a.width * (1 - k)) / 2;
  const dy = last.top + last.height / 2 - a.top - a.height / 2;
  c.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.3}px, ${-a.height * 0.5}px) scale(1.1)`, offset: 0.35 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }], { duration: 480, easing: 'cubic-bezier(0.4, 0, 0.3, 1)', fill: 'forwards' });
  setTimeout(() => audio.play('catch', { vol: 0.8 }), 440);
  setTimeout(() => c.remove(), 900);
}

const pickWord = (n: number) => ['STILL HERE', 'WHO ELSE?', 'NEXT!', 'RUN THE FLOOR', 'NOBODY STOPS THIS'][n % 5];

function overScreen(r: MatchResult | null, f: Foe, got: number) {
  const run = runState().cur!;
  const t = crewOf(f.team);
  const cost = backCost(run);
  const soon = mixReady(run.perks)[0];
  const again = () => {
    audio.play('cash');
    sting(nextUp);
  };
  const him = () => standOn(save.crew, bestMan(), 'loss', arenaFor(f), 0.26);
  him();
  const note = r && noteOn(r, 240);
  const el: HTMLElement = scr(
    'live rover',
    h('div', { class: 'ohead' }, h('small', null, r ? `${t.name.toUpperCase()} TAKE THE FLOOR ${r.score[1]}–${r.score[0]}${got ? ` · +$${got}` : ''}` : 'YOU LOST THE FLOOR'), clockAt(run, 'sm'), h('h1', null, run.n ? `${run.n} STRAIGHT` : 'NEXT!')),
    h(
      'div',
      { class: 'body obody' },
      r && saysCard(t, partingFrom(t, r.score[0] - r.score[1])),
      !canBack(run)
        ? h('p', { class: 'note' }, run.back ? 'You already bought back in once this run.' : 'The sun’s up. Nobody’s getting back in line now.')
        : h(
            'div',
            { class: 'oback' },
            h('h3', null, 'NOT DONE?'),
            h('p', null, `Get back in line for a rematch with ${t.name} and keep every perk. Once a run.`),
            soon ? h('p', { class: 'omix' }, halves(soon), h('span', null, onTape(soon.id) ? `ONE WIN FROM ${soon.name}` : 'ONE WIN FROM A NEW MIX')) : null,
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
      coachPanel(note, () => (him(), mount(el))),
      h('div', { class: 'pks big' }, rowOf(run.perks, run.order)),
    ),
    h('div', { class: 'foot' }, btn('CALL IT', () => closeOut(), canBack(run) ? 'ghost' : 'pri')),
  );
  mount(el);
}

/** The end of the line: how far, what it opened up, and straight into another one. */
function closeOut(): void {
  const c = runClose();
  if (!c) return runScreen();
  const { run, was, opened } = c;
  const R = runState();
  const nb = run.n > was;
  const nx = nextOpen(deepest(R));
  const hr = Math.min(R.hr || 0, reached(R));
  const time = timeNow(run);
  const sq = runSquares(run);
  const made = [...new Set(run.order)].filter((id) => perkById(id)?.mix).map((id) => perkById(id)!.name);
  const share = () => brag(`Concrete Lax · ${run.day ? `Daily Run ${run.day}` : 'Winner Stays'}: ${run.dawn ? `held the floor till the sun came up. ${run.n} straight` : hourOf(run) ? `${run.n} straight, held the floor till ${time}` : `${run.n} straight`}\n${sq}${made.length ? `\nMixed: ${made.join(', ')}` : ''}\nThink you can hold the floor longer?`);
  const count = h('b', null, '0');
  const him = () => standOn(save.crew, bestMan(), nb || run.dawn ? 'win' : 'loss', run.dawn ? at(under(ROOF(), 'clear'), 9) : arenaFor(foeFor(run)), 0.02);
  him();
  const short = was - run.n;
  const el: HTMLElement = scr(
    'live rend' + (nb || run.dawn ? ' best' : ''),
    h(
      'div',
      { class: 'eleft' },
      h('small', null, run.dawn ? 'ALL NIGHT LONG' : `${run.day ? 'DAILY · ' : ''}OUT AT ${time}`),
      h('div', { class: 'enum' }, count, h('span', null, 'STRAIGHT')),
      nb ? h('div', { class: 'enb' }, 'NEW BEST') : h('div', { class: 'enb' + (short < 3 ? ' near' : ' dim') }, short === 0 ? 'LEVEL WITH YOUR BEST' : short < 3 ? `${short === 1 ? 'ONE' : 'TWO'} SHORT OF YOUR BEST` : `BEST ${was}`),
      hourOf(run) || reached(R) ? nightLine(hourOf(run), Math.max(run.hr || 0, hourOf(run)), undefined, 'end') : null,
      h('div', { class: 'esq' }, sq),
      h('div', { class: 'emeta' }, `${run.gf} for · ${run.ga} against · $${run.cash.toLocaleString('en-US')} made`),
      gains(() => (him(), mount(el))),
      reelCard(() => (him(), mount(el))),
    ),
    h(
      'div',
      { class: 'eright' },
      h('div', { class: 'elist' }, h('h3', null, 'THE BUILD'),
      h('div', { class: 'pks named' }, run.order.length ? [...new Set(run.order)].filter((id) => run.perks[id]).map((id) => h('span', null, perkIcon(perkById(id)!, '', run.perks[id]), perkById(id)!.name)) : h('span', { class: 'dim' }, 'No perks this time.')),
      run.late && run.late <= DAWN ? h('div', { class: 'enight', style: `--lc:${HOURS[run.late].c}` }, h('b', null, `YOU CAN START AT ${HOURS[run.late].at} NOW`), h('span', null, `Wins pay ${run.late * 25}% more, and you pick ${AHEAD[run.late] > 1 ? `${AHEAD[run.late]} perks` : 'a perk'} before you play.`)) : null,
      opened.length
        ? h('div', { class: 'enew' }, h('h3', null, opened.length > 1 ? 'NEW PERKS IN THE DRAFT' : 'NEW PERK IN THE DRAFT'), opened.map((p) => h('div', { class: 'enp', style: `--rc:${RAR_COL[p.rar]}` }, perkIcon(p), h('div', null, h('b', null, p.name), h('span', null, p.d)))))
        : nx
          ? h('p', { class: 'note' }, `A run of ${nx.need} puts a new ${RAR_NAME[nx.rar].toLowerCase()} perk in the draft.`)
          : null),
      soonPanel(),
      h(
        'div',
        { class: 'foot' },
        btn('MAIN MENU', () => between('run', mainMenu), 'ghost'),
        run.n ? btn('SHARE', share, 'ghost') : null,
        btn('NEW RUN ▶', () => between('run', () => setOff(false, hr)), 'pri', hr ? `FROM ${HOURS[hr].at}` : ''),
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

