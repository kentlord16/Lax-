// A picture of anything in the locker, for a tile or a card: jerseys and lids on one of your own crew, the ball as a
// ball, and a sign for what goes off when you score.
import { Gear, Rar, ballById, headById, trailById } from '../data/gear';
import { TOP, putOn } from '../data/looks';
import { ballPic, headPic, trailPic } from '../game/gearfx';
import { portrait } from '../game/render';
import { myMan, save } from '../store';
import { h } from './dom';

export const RARITY = ['', 'PRO', 'ELITE', 'LEGEND'];
export const RAR_CSS: Record<Rar, string> = { 0: '#aeb6c2', 1: '#3da5ff', 2: '#c06bff', 3: '#ffc832' };

/** Every blast as a sign on a 48 grid: [path, colour, filled]. */
const BLAST_ART: Record<string, [string, string, boolean][]> = {
  std: [
    ['M9 14l5 2-2 5-5-2z M22 6l5 1-1 5-5-1z M35 13l4-3 3 4-4 3z M16 30l5-2 2 5-5 2z M33 28l5 2-2 5-5-2z', '#ffe14a', true],
    ['M15 6l3 4M30 17l5 3M8 27l4 3M26 24l1 6M40 22l-3 5M12 40l5-1M29 40l5 2', '#fff', false],
  ],
  paint: [
    ['M24 8c3 0 3 6 6 7s7-4 9-1-4 6-4 9 7 4 6 7-7 1-9 3 0 8-4 8-3-6-6-7-7 4-9 1 4-6 3-9-7-4-6-7 7-1 9-3 1-8 5-8z', '#ff4f8b', true],
    ['M10 11a2.4 2.4 0 1 0 .1 0z M40 38a2.8 2.8 0 1 0 .1 0z M39 8a1.8 1.8 0 1 0 .1 0z', '#ff4f8b', true],
    ['M19 20c1-2 3-3 5-3', '#fff', false],
  ],
  cash: [
    ['M8 12h22v12H8z', '#6fae5c', true],
    ['M17 25h23v12H17z', '#8fcb78', true],
    ['M19 15a3 3 0 1 0 .1 0z M28.500 28a3 3 0 1 0 .1 0z', '#24421c', false],
    ['M11 15v6M27 15v6M20 28v6M37 28v6', '#24421c', false],
  ],
  bolt: [
    ['M27 4L11 27h11l-4 17 19-25H26z', '#bfe9ff', true],
    ['M8 12l-3-2M40 10l3-3M8 36l-4 2M41 33l4 1', '#7fd3ff', false],
  ],
  blaze: [
    ['M24 4c2 8 12 12 12 24a12 12 0 0 1-24 1c0-6 3-9 5-12 1 3 2 4 4 5 1-6 0-12 3-18z', '#ff6a1a', true],
    ['M24 24c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 1 1 2 2 2 0-2 0-5 1-7z', '#ffd34a', true],
  ],
  works: [
    ['M24 22V6M24 22l11-11M24 22h16M24 22l11 11M24 22v16M24 22L13 33M24 22H8M24 22L13 11', '#ff5fd0', false],
    ['M24 22l6-14M24 22l14-6M24 22l14 6M24 22l6 14M24 22l-6 14M24 22l-14 6M24 22l-14-6M24 22l-6-14', '#ffe14a', false],
    ['M24 38v6', '#ffffff', false],
  ],
  nova: [
    ['M24 12a12 12 0 1 0 .1 0z', '#a8dcff', false],
    ['M24 4a20 20 0 1 0 .1 0z', '#5e8bff', false],
    ['M24 16l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', '#ffffff', true],
    ['M4 24h5M39 24h5', '#a8dcff', false],
  ],
  stars: [
    ['M22 27L6 42M17 20L7 28M30 33L20 43', '#8fd6ff', false],
    ['M31 5l3.600 9.400 9.900.6-7.700 6.400 2.500 9.600-8.300-5.400-8.300 5.400 2.500-9.600-7.700-6.400 9.900-.6z', '#fff1b8', true],
    ['M9 12a1.300 1.300 0 1 0 .1 0zM42 38a1.300 1.300 0 1 0 .1 0z', '#ffb8e6', true],
  ],
};

export function blastPic(id: string): HTMLElement {
  const el = h('i', { class: 'gblast b-' + id });
  el.innerHTML = `<svg viewBox="0 0 48 48">${(BLAST_ART[id] || BLAST_ART.std).map(([d, c, f]) => `<path d="${d}" ${f ? `fill="${c}"` : `fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`}/>`).join('')}</svg>`;
  return el;
}

/** The kit bag itself, for chips and lists. `tier` picks its colours. */
export function bagIcon(tier = 0, cls = '') {
  const [a, b, c] = [
    ['#59606b', '#c9ced6', '#2b2f36'],
    ['#1557d6', '#8fc6ff', '#0d2350'],
    ['#7420cf', '#ff5fd0', '#2c0a55'],
    ['#f0a800', '#fff0a8', '#6b4300'],
  ][tier];
  const el = h('i', { class: 'bagic ' + cls });
  el.innerHTML = `<svg viewBox="0 0 64 44"><path d="M20 16C22 5 42 5 44 16" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/><path d="M9 15h46c4 0 6 4 6 11.500S59 39 55 39H9c-4 0-6-5-6-12.500S5 15 9 15z" fill="${a}"/><path d="M9 15h46c2.600 0 4.300 1.700 5.200 4.400H3.800C4.700 16.700 6.400 15 9 15z" fill="#fff" opacity=".22"/><path d="M4 33h56c-1 4-3 6-5 6H9c-2.400 0-4-2-5-6z" fill="${c}" opacity=".75"/><path d="M18 15v24M46 15v24" stroke="${c}" stroke-width="3.600"/><path d="M8 18.500h48" stroke="${b}" stroke-width="1.800" stroke-dasharray="2.400 1.400"/><path d="M25 23v8.500h4.200M31.200 31.500l2.700-8.500 2.700 8.500M38.200 23l4.300 8.500M42.500 23l-4.300 8.500" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}

/** What it looks like. Jerseys and lids are drawn on `who` (your best man, unless told otherwise). */
export function gearPic(g: Gear, who?: number): HTMLElement {
  if (g.k === 'trail') {
    const cv = h('canvas', { class: 'gtrail' });
    trailPic(cv, trailById(g.id));
    return cv;
  }
  if (g.k === 'head') {
    const cv = h('canvas', { class: 'ghead' });
    const d = headById(g.id);
    headPic(cv, d.hc || save.crew.c2, d.mesh || '#e8e8e2');
    return cv;
  }
  if (g.k === 'blast') return blastPic(g.id);
  if (g.k === 'ball') {
    const cv = h('canvas', { class: 'gball' });
    ballPic(cv, ballById(g.id));
    return cv;
  }
  const cv = h('canvas', { class: 'gkit ' + g.k });
  const at = who ?? myMan();
  if (g.k === 'top' || g.k === 'face') {
    const roster = save.crew.roster.map((p, i) => (i === at ? { ...p, look: putOn(g.k === 'face' && p.look.top === TOP.LID ? { ...p.look, top: TOP.BARE } : p.look, g.k as 'top' | 'face', g.id) } : p));
    soon(() => cv.isConnected && portrait(cv, { ...save.crew, roster }, at, false, false, 0.5, 'mug'));
    return cv;
  }
  if (g.k === 'mask') {
    soon(() => cv.isConnected && portrait(cv, { ...save.crew, mask: +g.id }, 5, false, false, 0.55, 'mask'));
    return cv;
  }
  // (nobody shows off a lid with a cap on)
  const team = { ...save.crew, roster: g.k === 'lid' ? save.crew.roster.map((p) => ({ ...p, look: { ...p.look, top: TOP.LID } })) : save.crew.roster, [g.k]: +g.id };
  // the shirt from behind, name and number up; the lid from the front corner
  soon(() => cv.isConnected && portrait(cv, team, at, false, false, g.k === 'lid' ? 0.62 : Math.PI + 0.42, g.k === 'lid' ? 'lid' : 'shirt'));
  return cv;
}

/** One a frame, so a whole rail of them doesn't hold anything up. */
const queue: (() => void)[] = [];
export function soon(f: () => void) {
  if (queue.push(f) > 1) return;
  const step = () => {
    queue[0]?.();
    queue.shift();
    if (queue.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
