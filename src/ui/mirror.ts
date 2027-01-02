// THE MIRROR: how one man looks, picked off pictures of himself. MY CREW's LOOK tab, and where you make your own man.
import { gearOf, type Gear } from '../data/gear';
import { BEARDS, DYES, EYEWEAR, HAIRS, N_FACE, PAINTS, TOP, TOPS, rollLook } from '../data/looks';
import { audio } from '../game/audio';
import type { Match } from '../game/match';
import { portrait } from '../game/render';
import type { Look, PlayerDef, TeamDef } from '../sim/types';
import { owns } from '../store';
import { type Kid, h } from './dom';
import { RAR_CSS, RARITY, soon } from './gearpic';
import { whence } from './locker';

export type Part = 'HAIR' | 'BEARD' | 'HAT' | 'FACE' | 'BODY';
const PARTS: Part[] = ['HAIR', 'BEARD', 'HAT', 'FACE', 'BODY'];
const HATS = ['#TEAM', '#ecebe6', '#1d1e23', '#8d949e'];
export const DICE = '<svg viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="8.300" cy="8.300" r="1.700"/><circle cx="15.700" cy="8.300" r="1.700"/><circle cx="12" cy="12" r="1.700"/><circle cx="8.300" cy="15.700" r="1.700"/><circle cx="15.700" cy="15.700" r="1.700"/></g></svg>';
const LOCK = '<svg viewBox="0 0 16 16"><path d="M5 7.500V5a3 3 0 0 1 6 0v2.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.500 7.500h11V15h-11z" fill="currentColor"/></svg>';

interface Tile {
  name: string;
  /** What he'd look like, for good. */
  to: Look;
  /** What the picture shows, where a hat or a cage would be in the way. */
  show: Look;
  on: boolean;
  gear?: Gear;
}

const gearFor = (l: Look): Gear[] => [gearOf('top', String(l.top)), l.eyes ? gearOf('face', 'e' + l.eyes) : undefined, l.paint ? gearOf('face', 'p' + l.paint) : undefined].filter(Boolean) as Gear[];

/** Pictures already taken, so picking something doesn't blank the wall they're on. */
const taken = new Map<string, HTMLCanvasElement>();
const keep = (key: string, cv: HTMLCanvasElement) => {
  taken.set(key, cv);
  if (taken.size > 72) taken.delete(taken.keys().next().value!);
};

/** The part of the mirror that's open, kept between visits. */
let part: Part = 'HAIR';

export function mirror(o: {
  crew: TeamDef;
  slot: number;
  stage: Match;
  /** It's on him: keep it. */
  saved: () => void;
  /** Rows for how he's built and what he plays. */
  body?: (p: PlayerDef) => Kid[];
  /** Which way in. */
  first?: Part;
}): HTMLElement {
  const p = o.crew.roster[o.slot];
  const gk = o.slot === 5;
  const parts = gk ? PARTS.slice(4) : o.body ? PARTS : PARTS.slice(0, 4);
  if (o.first) part = o.first;
  if (!parts.includes(part)) part = parts[0];
  const tabs = h('div', { class: 'mirtabs' });
  const grid = h('div', { class: 'mirgrid' });
  const cols = h('div', { class: 'mircols' });
  const line = h('div', { class: 'mirline' });
  const el = h('div', { class: 'mir' }, tabs, line, grid, cols);

  const bare = (l: Look): Look => (l.top === TOP.BARE || l.top === TOP.BAND ? l : { ...l, top: TOP.BARE });
  /** How he stands on the floor while this part's open: nothing in the way of what you're picking. */
  const staged = (l: Look): Look => (part === 'HAIR' ? { ...bare(l), eyes: 0 } : part === 'BEARD' ? { ...bare(l), eyes: l.eyes === 2 ? 0 : l.eyes } : part === 'FACE' && l.top === TOP.LID ? bare(l) : l);

  const tiles = (): Tile[] => {
    const L = p.look;
    const t = (name: string, q: Partial<Look>, on: boolean, gear?: Gear): Tile => {
      const to = { ...L, ...q };
      return { name, to, show: staged(to), on, gear };
    };
    if (part === 'HAIR') return HAIRS.map((x, i) => t(x.name, { hair: i }, L.hair === i));
    if (part === 'BEARD') return BEARDS.map((x, i) => t(x.name, { beard: i }, L.beard === i));
    if (part === 'HAT') return TOPS.map((x, i) => t(x.name, { top: i }, L.top === i, gearOf('top', String(i))));
    return [
      ...Array.from({ length: N_FACE }, (_, i) => t(['SQUARE JAW', 'LEAN', 'HEAVY'][i], { face: i }, L.face === i)),
      ...EYEWEAR.map((x, i) => t(i ? x.name : 'NOTHING ON', { eyes: i }, L.eyes === i, i ? gearOf('face', 'e' + i) : undefined)),
      ...PAINTS.map((x, i) => t(i ? x : 'NO PAINT', { paint: i }, L.paint === i, i ? gearOf('face', 'p' + i) : undefined)),
    ];
  };

  const says = (name: string, note = '', col = '#ffe14a') => line.replaceChildren(h('b', { style: `color:${col}` }, name), h('span', null, note), parts.length > 1 ? dice : '');

  const put = (l: Look, keep: boolean) => {
    o.stage.looks(staged(l));
    if (!keep) return;
    p.look = l;
    o.saved();
    // (saving puts the real thing back on him: keep the view clear)
    o.stage.looks(staged(l), false);
  };

  const dice = h('button', {
    class: 'mirdice',
    html: DICE + '<span>SURPRISE ME</span>',
    onclick: () => {
      let l = p.look;
      const fits = (g: Gear) => owns(g);
      for (let i = 0; i < 60; i++) {
        l = rollLook(Math.random, { ...p.look, helmet: Math.random() < 0.6 ? 0 : 1 + Math.floor(Math.random() * 3) }, { top: { LID: 1, BARE: 4, CAP: 3, BEANIE: 3, RAG: 3, BAND: 2, BUCKET: 2, CROWN: 2 }, shades: 0.2, mask: 0.08, paint: [1 + Math.floor(Math.random() * 6), 0.35], beard: 1.2 });
        if (gearFor(l).every(fits)) break;
      }
      if (!gearFor(l).every(fits)) return;
      audio.play('dodge', { rate: 0.9 + Math.random() * 0.3 });
      audio.buzz(20);
      p.look = l;
      o.saved();
      o.stage.looks(l);
      draw();
      o.stage.looks(l);
    },
  });

  const swatch = (list: string[], cur: number, on: (i: number) => void) =>
    h(
      'div',
      { class: 'swatches' },
      list.map((c, i) =>
        h('button', {
          class: i === cur ? 'on' : '',
          'aria-label': 'Color ' + (i + 1),
          style: `background:${c === '#TEAM' ? `linear-gradient(135deg, ${o.crew.c1} 50%, ${o.crew.c2} 50%)` : c || 'repeating-linear-gradient(115deg, #1a1512 0 4px, #5a3a22 4px 7px, #c9a35a 7px 9px)'}`,
          onclick: () => {
            audio.play('click');
            on(i);
            draw();
          },
        }),
      ),
    );

  function draw() {
    tabs.replaceChildren(
      ...parts.map((k) =>
        h(
          'button',
          {
            class: k === part ? 'on' : '',
            onclick: () => {
              if (k === part) return;
              audio.play('click');
              part = k;
              draw();
              grid.scrollTop = 0;
            },
          },
          k,
        ),
      ),
    );
    tabs.style.display = parts.length > 1 ? '' : 'none';
    o.stage.mirror(part !== 'BODY');
    const L = p.look;
    if (part === 'BODY') {
      o.stage.looks(L, false);
      line.replaceChildren();
      line.style.display = 'none';
      grid.className = 'mirbody';
      grid.replaceChildren(...((o.body?.(p).filter(Boolean) as Node[]) || []));
      cols.replaceChildren();
      return;
    }
    line.style.display = '';
    o.stage.looks(staged(L), false);
    const list = tiles();
    const cur = list.filter((t) => t.on);
    says(part === 'FACE' ? cur.filter((t) => !/^NO/.test(t.name)).map((t) => t.name).join(' + ') : cur[0]?.name ?? '', part === 'HAIR' && L.top !== TOP.BARE && L.top !== TOP.BAND ? 'His hat’s off so you can see.' : part === 'HAT' && L.top === TOP.LID ? 'Helmet paint is in the locker.' : '');
    grid.className = part === 'FACE' ? 'mirgrid sets' : 'mirgrid';
    const up = new Set<HTMLCanvasElement>();
    grid.replaceChildren(
      ...list.flatMap((t, n) => {
        const have = !t.gear || owns(t.gear) || t.on;
        const key = [o.crew.c1, o.crew.c2, o.slot, JSON.stringify(t.show)].join('|');
        let had = taken.get(key);
        // (as he is now is on the wall more than once: one picture can't hang in two places)
        if (had && up.has(had)) {
          const cp = h('canvas', null);
          cp.width = had.width;
          cp.height = had.height;
          cp.getContext('2d')!.drawImage(had, 0, 0);
          had = cp;
        }
        const cv = had || h('canvas', null);
        up.add(cv);
        const b = h('button', {
          class: 'mt' + (t.on ? ' on' : '') + (have ? '' : ' no') + (part === 'FACE' && n >= N_FACE + EYEWEAR.length ? ' seven' : ''),
          'aria-label': t.name,
          style: `--rc:${t.gear ? RAR_CSS[t.gear.r] : '#aeb6c2'};--c1:${o.crew.c1}`,
          onclick: () => {
            audio.play(have ? 'confirm' : 'click');
            if (have) audio.buzz(14);
            put(t.to, have);
            if (have) draw();
            else {
              says(t.name, `${RARITY[t.gear!.r]} · ${whence(t.gear!)[1]}`, RAR_CSS[t.gear!.r]);
              for (const q of grid.children) q.classList.toggle('at', q === b);
            }
          },
        }, cv);
        if (!have) b.append(h('i', { class: 'mlock', html: LOCK }));
        const team = { ...o.crew, roster: o.crew.roster.map((q, i) => (i === o.slot ? { ...q, look: t.show } : q)) };
        if (!had)
          soon(() => {
            if (!cv.isConnected) return;
            portrait(cv, team, o.slot, false, false, 0.5, 'mug');
            keep(key, cv);
          });
        // (a face is three picks at once: each lot under its own word)
        return part !== 'FACE' ? b : n === 0 ? [h('b', null, 'SHAPE'), h('b', null, 'EYES'), b] : n === N_FACE + EYEWEAR.length ? [h('b', { class: 'all' }, 'PAINT'), b] : b;
      }),
    );
    if (part === 'HAIR' || part === 'BEARD') cols.replaceChildren(h('span', null, 'COLOR'), swatch(DYES, L.dye, (i) => put({ ...p.look, dye: i }, true)));
    else if (part === 'HAT') cols.replaceChildren(h('span', null, 'COLOR'), swatch(HATS, L.helmet, (i) => put({ ...p.look, helmet: i }, true)));
    else cols.replaceChildren();
  }
  draw();
  return el;
}
