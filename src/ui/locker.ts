// THE LOCKER: everything your crew can wear, shown on your best man as you tap it. Jerseys, lids, sticks, the ball, what
// your shots leave behind them, what goes off when you score, and what the scorer does about it.
import { CELLYS, cellyById } from '../data/cellys';
import { GEAR, Gear, GearKind, KINDS, KIND_NAME, blastById } from '../data/gear';
import { TOP } from '../data/looks';
import { MASKS, STAKE, THEIRS, WALL } from '../data/masks';
import { MEDALS } from '../barrage';
import { LEVELS } from '../flow';
import { STRAIGHT } from '../game/maskoff';
import { TEAMS } from '../data/teams';
import { audio } from '../game/audio';
import { PARTY_CUTS } from '../party';
import { monthKey, tierWith } from '../pass';
import { monthOf, monthWith } from '../season';
import { HOURS } from '../run';
import { anyFresh, bagsWaiting, buyCelly, gearCount, isFresh, kit, myMan, owns, save, seeGear, wearGear, wearing } from '../store';
import { bagScreen } from './bag';
import { btn, h, mount, scr, toast, topBar } from './dom';
import { soloStage } from './game';
import { RARITY, RAR_CSS, bagIcon, gearPic } from './gearpic';

type Tab = GearKind | 'celly';
const TABS: [Tab, string][] = [...KINDS.map((k) => [k, { cut: 'JERSEY', top: 'HAT', face: 'FACE', lid: 'HELMET', mask: 'MASK', head: 'STICK', ball: 'BALL', trail: 'TRAIL', blast: 'BLAST' }[k]] as [Tab, string]), ['celly', 'CELLY']];
const ICONS: Record<Tab, string> = {
  cut: 'M8 3L3 6.500l2 4L7 9.500V21h10V9.500l2 1 2-4L16 3c-1 1.800-2.400 2.600-4 2.600S9 4.800 8 3z',
  top: 'M4 14c0-6 3.500-9 8-9s8 3 8 9M4 14h16M4 14c-2 .5-3 2-3 4 3-1.500 6-2 9-2M12 5v4',
  face: 'M5 5h14v7c0 5-3 8-7 8s-7-3-7-8zM8 10h2.500M13.500 10H16M9.500 15.500c1.500 1 3.500 1 5 0',
  lid: 'M4 14a8 8 0 0 1 16-1v2h-5l-1-3H4zM4 14v3l4 3M8 20v-6M14 15v5M20 15l-2 5H8M8 17h11',
  mask: 'M5 11c0-5 3-8 7-8s7 3 7 8c0 4-2 7-4 9l-3 1-3-1c-2-2-4-5-4-9zM8 9.500h8M8 13h8M9.500 16.500h5M10.500 9.500v7M13.500 9.500v7',
  head: 'M9 3c4-1.500 8 1 8 6 0 4-3 6-6 7l-1.500 5M9 3c-3 1-4 4-3 7 1 2.500 3 4 5 6M8.500 6.500l6 6M12 4.500l-5 5.500M15.500 7l-6 6.500',
  ball: 'M12 3a9 9 0 1 0 .1 0zM4 9c4 2.500 12 2.500 16 0M4 15.500c4-2.500 12-2.500 16 0',
  trail: 'M17 8.500a3.500 3.500 0 1 0 .1 0zM12 9L3 7M11.500 12H5M12 15l-7 3',
  blast: 'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.500 3.500M15.500 15.500L19 19M19 5l-3.500 3.500M8.500 15.500L5 19',
  celly: 'M12 3a2.300 2.300 0 1 0 .1 0zM4 4l5 6h6l5-6M9.500 10v6L7 21.500M14.500 10v6l2.500 5.500M9.500 16h5',
};
let tab: Tab = 'cut';

/** How you get it. */
export function whence(g: Gear): [string, string] {
  if (g.from === 'pass') return [`TIER ${tierWith(g.k, g.id, monthKey())}`, 'Comes with the Street Pass this month.'];
  if (g.from === 'month') {
    const M = monthWith(g.k, g.id)!;
    const n = tierWith(g.k, g.id, `0000-${String(M.n).padStart(2, '0')}`);
    return M === monthOf() ? [`TIER ${n}`, `Street Pass, tier ${n}. Only in ${M.cal}: it’s gone when the month is.`] : [M.cal, `Only on the Street Pass in ${M.cal} (${M.name}), at tier ${n}.`];
  }
  if (g.from === 'party') return [`${PARTY_CUTS.find((c) => String(c.cut) === g.id)?.n ?? ''} PARTY WINS`, `BLOCK PARTY wins, all told. You have ${save.party?.wins ?? 0}.`];
  if (g.from === 'ring') {
    const t = TEAMS[+g.id - TOP.RING];
    return ['THE RINGER', `${t.name} give you theirs once you’re a REGULAR.`];
  }
  if (g.from === 'late') {
    const at = HOURS.find((H) => H.gear === `${g.k}:${g.id}`)?.at;
    return at ? [at, `WINNER STAYS: still have the floor at ${at}.`] : ['MORNING', 'WINNER STAYS: hold the floor till the sun comes up.'];
  }
  if (g.from === 'wall') {
    const M = MEDALS[WALL.indexOf(+g.id)];
    return [M.name, `BARRAGE: ${M.at.toLocaleString('en-US')} in one go gets you ${M.name === 'BRONZE' ? 'a bronze' : M.name === 'SILVER' ? 'a silver' : M.name === 'GOLD' ? 'a gold' : 'the concrete'}, and this with it.`];
  }
  if (g.from === 'off') {
    const t = TEAMS.find((q) => THEIRS[q.id] === +g.id)!;
    const lv = STAKE[t.id] ?? 0;
    return ['MASK OFF', `It’s on the ${t.name}’ goalie. ${['', 'One', 'Two', 'Three', 'Four', 'Five'][STRAIGHT]} straight past him takes it off, and it’s yours${lv ? ` (${LEVELS[lv]} or harder)` : ''}.`];
  }
  if (g.from === 'king') return ['BEAT THE KINGS', 'Take the Rooftop Kings’ block on the map and the crown is yours.'];
  return ['GEAR BAG', 'Turns up in gear bags: your 1st, 4th and 8th win of the day.'];
}

export function lockerScreen(back: () => void, first?: Tab) {
  if (first) tab = first;
  const m = soloStage({ left: 0.27 });
  const grid = h('div', { class: 'lkgrid' });
  const line = h('div', { class: 'lkline' });
  const rail = h('div', { class: 'lkrail' });
  const cash = h('div', { class: 'cash' }, `$${save.cash}`);

  const says = (title: string, text: string, col: string, act?: HTMLElement | null) => {
    line.style.setProperty('--rc', col);
    line.replaceChildren(h('div', { class: 'grow' }, h('b', null, title), h('span', null, text)), ...(act ? [act] : []));
  };

  const drawRail = () =>
    rail.replaceChildren(
      ...TABS.map(([k, n]) => {
        const el = h('button', {
          class: (k === tab ? 'on' : '') + (save.fresh?.some((f) => f.startsWith(k + ':')) ? ' new' : ''),
          onclick: () => {
            if (k === tab) return;
            tab = k;
            audio.play('click');
            drawRail();
            draw();
          },
        });
        el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[k]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        el.append(h('span', null, n));
        return el;
      }),
    );

  /** Back to what's really being worn, before looking at something else. */
  const redress = () => m.wears(kit());

  /** What goes on his head is looked at up close. */
  const close = (k: Tab) => k === 'top' || k === 'face' || k === 'lid' || k === 'mask';
  const draw = () => {
    // (and it's your goalie who tries on the masks)
    const who = tab === 'mask' ? 5 : myMan();
    if (m.o.hero!.id !== who) m.swapHero(who);
    redress();
    m.mirror(close(tab));
    if (tab === 'celly') return drawCelly();
    const k = tab;
    const items = GEAR.filter((g) => g.k === k);
    const tiles = new Map<Gear, HTMLElement>();
    let at = items.find((g) => wearing(k) === g.id) || items[0];
    const mark = () => {
      for (const [g, el] of tiles) {
        const on = wearing(k) === g.id;
        el.classList.toggle('on', on);
        el.classList.toggle('at', g === at);
        el.classList.toggle('new', isFresh(g));
        el.querySelector('i.st')!.textContent = on ? 'ON' : owns(g) ? '' : whence(g)[0];
      }
    };
    const look = (g: Gear) => {
      at = g;
      const have = owns(g);
      if (have) wearGear(g);
      redress();
      m.tryOn(g.k, g.id);
      if (g.k !== 'trail' && g.k !== 'ball' && !close(k)) m.show();
      audio.play(have ? 'confirm' : 'click');
      if (have) audio.buzz(15);
      const what = [RARITY[g.r], KIND_NAME[g.k]].filter(Boolean).join(' ');
      if (have) says(g.name, g.k === 'blast' ? blastById(g.id).d : g.k === 'mask' ? MASKS[+g.id].d : `${what} · it’s on.`, RAR_CSS[g.r]);
      else says(g.name, whence(g)[1], RAR_CSS[g.r], g.from === 'bag' && bagsWaiting() ? btn(`OPEN A BAG (${bagsWaiting()})`, () => bagScreen(() => lockerScreen(back)), 'sm pri') : null);
      mark();
      drawRail();
      count.textContent = tally();
    };
    grid.className = 'lkgrid k-' + k;
    grid.replaceChildren(
      ...items.map((g) => {
        const el = h('button', { class: 'gt' + (owns(g) ? '' : ' no'), style: `--rc:${RAR_CSS[g.r]}`, onclick: () => look(g) }, gearPic(g), h('b', null, g.name), h('i', { class: 'st' }));
        tiles.set(g, el);
        return el;
      }),
    );
    mark();
    grid.scrollTop = 0;
    says(at.name, `${KIND_NAME[k]} · ${items.filter(owns).length} of ${items.length} yours`, RAR_CSS[at.r]);
    if (k === 'ball' || k === 'trail') m.tryOn(k, at.id);
  };

  const drawCelly = () => {
    const own = save.cellys ?? [];
    let at = cellyById(save.celly).id;
    const cards = () =>
      CELLYS.map((c) => {
        const got = c.cost === 0 || own.includes(c.id);
        const on = cellyById(save.celly).id === c.id;
        return h(
          'button',
          {
            class: 'gt cy' + (got ? '' : ' no') + (on ? ' on' : '') + (at === c.id ? ' at' : ''),
            style: '--rc:#ff7a1a',
            onclick: () => {
              at = c.id;
              if (got) buyCelly(c.id);
              audio.play(got ? 'confirm' : 'click');
              m.celly(c.id);
              grid.replaceChildren(...cards());
              says(c.name, c.d, '#ff7a1a', got ? null : btn(`BUY · $${c.cost}`, () => {
                if (save.cash < c.cost) {
                  audio.play('back');
                  return toast(`NEED $${c.cost - save.cash} MORE`);
                }
                buyCelly(c.id);
                audio.play('cash');
                cash.textContent = `$${save.cash}`;
                m.celly(c.id);
                drawCelly();
              }, 'sm pri'));
            },
          },
          h('b', null, c.name),
          h('small', null, c.d),
          h('i', { class: 'st' }, on ? 'ON' : got ? '' : `$${c.cost}`),
        );
      });
    grid.className = 'lkgrid k-celly';
    grid.replaceChildren(...cards());
    const c = cellyById(at);
    says(c.name, c.d, '#ff7a1a');
    m.celly(at);
  };

  const tally = () => gearCount().join(' / ');
  const count = h('b', null, tally());
  const n = bagsWaiting();
  mount(
    scr(
      'locker',
      topBar('THE LOCKER', back, h('div', { class: 'lkcount' }, h('small', null, 'COLLECTED'), count), n ? h('button', { class: 'gchip hot', onclick: () => (audio.play('confirm'), bagScreen(() => lockerScreen(back))) }, bagIcon(save.bags?.[0] ? 3 : 0, 'mini'), h('span', null, h('b', null, 'GEAR BAG')), h('em', null, n > 1 ? `×${n} ▶` : 'OPEN ▶')) : null, cash),
      h('div', { class: 'lkmid' }, h('button', { class: 'lkhero', 'aria-label': 'Celebrate', onclick: () => (audio.play('cheer', { vol: 0.4 }), m.show()) }), h('div', { class: 'lkside' }, rail, grid, line)),
    ),
  );
  drawRail();
  draw();
  if (import.meta.env.DEV) (window as any).__lk = { tab: (t: Tab) => ((tab = t), drawRail(), draw()), m };
}

/** A way in, with a mark on it when something in there hasn't been looked at. */
export function lockerBtn(back: () => void, cls = '') {
  return h('button', { class: 'btn lkbtn ' + cls + (anyFresh() ? ' new' : ''), onclick: () => (audio.unlock(), audio.play('click'), lockerScreen(back)) }, h('span', null, 'THE LOCKER', h('small', null, gearCount().join(' of '), h('i', null, ' collected'))));
}
export { seeGear };
