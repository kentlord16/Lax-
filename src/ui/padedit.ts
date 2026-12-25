// Where your thumbs go: every button dragged to wherever it suits you, on a picture of the real thing.
import { dense } from '../fit';
import { audio } from '../game/audio';
import { Controls, type Pad, type Thumb, stockPad } from '../game/input';
import { FONT, hudScale } from '../game/render';
import { persist, save } from '../store';
import { btn, h, mount } from './dom';

const LAB = { a: 'PASS', b: 'SHOOT', c: 'DODGE' };

/** The buttons as they'd be on a screen this size, on `g`. */
export function paintPad(g: CanvasRenderingContext2D, W: number, H: number, c: Controls, t: number) {
  c.layout(W, H, hudScale(W, H));
  c.draw(g, LAB, 1.4, false, 0, t, save.crew.c1);
}
/** A set of them that isn't wired to anything. */
export function padOf(p: Pad | undefined, lefty: boolean) {
  const c = new Controls(document.createElement('i'));
  c.touchUsed = true;
  c.lefty = lefty;
  c.pad = p || stockPad();
  return c;
}

export function padEditor(done: () => void) {
  const st = save.settings;
  const c = padOf(st.pad, st.lefty);
  const cv = h('canvas');
  let on: Thumb | null = null;
  let grab: { id: Thumb; dx: number; dy: number; p: number } | null = null;
  const put = (p: Pad) => {
    c.pad = p;
    st.pad = p.k === 1 && p.o === 1 && !Object.keys(p.at || {}).length ? undefined : p;
    persist();
  };
  const at = (e: PointerEvent): [number, number] => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  cv.addEventListener('pointerdown', (e) => {
    const [x, y] = at(e);
    on = c.under(x, y);
    if (!on) return;
    const q = c.spot(on);
    grab = { id: on, dx: q.x - x, dy: q.y - y, p: e.pointerId };
    cv.setPointerCapture(e.pointerId);
    audio.play('click');
    if (st.vibrate) audio.buzz(9);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!grab || grab.p !== e.pointerId) return;
    const [x, y] = at(e);
    c.put(grab.id, x + grab.dx, y + grab.dy);
  });
  const up = () => {
    if (!grab) return;
    grab = null;
    put(c.pad);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  const size = (d: number) => put({ ...c.pad, k: Math.round(Math.max(0.75, Math.min(1.4, c.pad.k + d)) * 20) / 20 });
  const el = h(
    'div',
    { class: 'sxedit' },
    cv,
    h(
      'div',
      { class: 'sxebar' },
      h('b', null, 'DRAG THEM WHERE YOU LIKE'),
      h('div', null, btn('−', () => size(-0.05), 'sm'), h('small', null, 'SIZE'), btn('+', () => size(0.05), 'sm'), btn('PUT BACK', () => put({ k: 1, o: c.pad.o }), 'sm ghost'), btn('DONE', done, 'sm pri')),
    ),
  );
  // (nothing else on the glass but them)
  mount(el);
  const g = cv.getContext('2d')!;
  let last = 0;
  const loop = (now: number) => {
    if (!el.isConnected) return;
    requestAnimationFrame(loop);
    if (now - last < 30) return;
    last = now;
    const W = el.clientWidth;
    const H = el.clientHeight;
    const dpr = dense();
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    paintPad(g, W, H, c, now / 1000);
    // what can be picked up, and what has been
    const ui = hudScale(W, H);
    for (const id of ['s', 'b', 'a', 'c', 'g'] as Thumb[]) {
      const q = c.spot(id);
      const mine = id === on;
      g.setLineDash(mine ? [] : [5 * ui, 5 * ui]);
      g.lineDashOffset = -now / 60;
      g.strokeStyle = mine ? '#ffe14a' : 'rgba(255,255,255,0.45)';
      g.lineWidth = (mine ? 3 : 1.5) * ui;
      g.beginPath();
      g.arc(q.x, q.y, q.r + 7 * ui, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      if (id === 's') {
        g.font = `${Math.round(13 * ui)}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#fff';
        g.fillText('MOVE', q.x, q.y + q.r + 18 * ui);
      }
    }
  };
  requestAnimationFrame(loop);
}
