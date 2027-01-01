// Tiny DOM helpers for the menus (no framework).
import { ICON } from '../data/icons';
import { audio } from '../game/audio';
import { canSend, send } from '../share';
import { shareUrl } from '../store';

export const root = document.getElementById('ui') as HTMLDivElement;

/** Is it a thumb they're playing with, or a mouse and a keyboard? */
export const touch = () => matchMedia('(pointer: coarse)').matches;
/** And what a press is called, then. */
export const TAP = () => (touch() ? 'TAP' : 'CLICK');

export type Kid = Node | string | number | null | undefined | false | Kid[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, any> | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el) (el as any)[k] = v;
      else el.setAttribute(k, v);
    }
  }
  add(el, kids);
  return el;
}

function add(el: Node, kids: Kid[]) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function btn(label: string, fn: () => void, cls = '', sub = ''): HTMLButtonElement {
  return h(
    'button',
    {
      class: 'btn ' + cls,
      onclick: () => {
        audio.unlock();
        audio.play(cls.includes('pri') ? 'confirm' : 'click');
        fn();
      },
    },
    h('span', null, label, sub ? h('small', null, sub) : null),
  );
}

/** Swap the screen. Toasts ride through; `keep` also keeps open modals (a lobby redrawing under an invite). */
export function mount(el: HTMLElement | null, keep = false) {
  const stay = [...root.children].filter((c) => c.classList.contains('toast') || (keep && c.classList.contains('over')));
  root.replaceChildren(...(el ? [el] : []), ...stay);
}

let sized: (() => void) | null = null;
/** `fn` whenever the glass changes shape, for as long as `el` is up. (One page at a time: what's listening holds on to all of it, and on a
 *  phone nothing may ever come to tell it to go.) */
export function onSize(el: HTMLElement, fn: () => void) {
  if (sized) window.removeEventListener('resize', sized);
  sized = () => el.isConnected && fn();
  window.addEventListener('resize', sized);
}

/** Hide the join between two pictures: the glass goes `css`, `fn` changes what's behind it, and it clears. */
export function cut(fn: () => void, css = '#fff', up = 90) {
  const el = h('div', { class: 'wipe', style: `background:${css};transition-duration:${up}ms` });
  document.body.appendChild(el);
  void el.offsetWidth;
  el.classList.add('on');
  setTimeout(() => {
    fn();
    // (a frame or two for the new one to get going)
    setTimeout(() => {
      el.style.transitionDuration = '420ms';
      el.classList.remove('on');
      setTimeout(() => el.remove(), 480);
    }, 70);
  }, up + 20);
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let wiping = false;
/** Is the page half changed already? */
export const midWipe = () => wiping;
/** A sports-show wipe: slabs of colour sweep across, `fn` changes the picture while it's covered, and they sweep off.
 *  (They move on their own while a stage is being built behind them.) */
export function sting(fn: () => void, a = '#ffe14a', b = '#16181f') {
  // (one already going: straight after it)
  if (wiping) return void setTimeout(fn, 320);
  if (still()) return fn();
  wiping = true;
  const el = h('div', { class: 'sting', style: `--a:${a};--b:${b}` }, h('i'), h('i'), h('i'));
  document.body.appendChild(el);
  void el.offsetWidth;
  el.classList.add('on');
  setTimeout(() => {
    try {
      fn();
    } finally {
      setTimeout(() => {
        wiping = false;
        el.classList.add('off');
        setTimeout(() => el.remove(), 420);
      }, 80);
    }
  }, 270);
}

/** Run a cash readout up to what it is now. */
export function roll(el: HTMLElement, from: number, to: number, wait = 0, dur = 700, pre = '$') {
  const t0 = performance.now() + wait;
  const step = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - t0) / dur));
    const v = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    el.textContent = pre ? pre + v : v.toLocaleString('en-US');
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
    else el.classList.add('flash');
  };
  requestAnimationFrame(step);
}

export function scr(cls: string, ...kids: Kid[]): HTMLDivElement {
  return h('div', { class: 'scr ' + cls }, ...kids);
}

export function topBar(title: Kid, onBack?: () => void, ...extra: Kid[]): HTMLDivElement {
  return h(
    'div',
    { class: 'top' },
    onBack
      ? h('button', { class: 'back', onclick: () => { audio.play('back'); onBack(); } }, '◀ BACK')
      : null,
    h('h1', null, title),
    ...extra,
  );
}

export function toast(text: string) {
  const t = h('div', { class: 'toast' }, text);
  root.appendChild(t);
  setTimeout(() => t.remove(), 2700);
}

/** The share sheet where there is one, the clipboard where there isn't. */
export function brag(text: string, link?: string) {
  const url = link || shareUrl();
  if (canSend()) return void send({ text, url });
  const done = () => toast('COPIED · SEND IT TO YOUR CREW');
  if (navigator.clipboard) navigator.clipboard.writeText(`${text} ${url}`).then(done, () => toast('COULD NOT COPY'));
  else toast('SHARING NOT AVAILABLE HERE');
}

export function modal(title: string, body: Kid[], actions: [string, () => void, string?][], onClose?: () => void): () => void {
  const close = () => {
    ov.remove();
    onClose?.();
  };
  const ov = h(
    'div',
    { class: 'over' },
    h(
      'div',
      { class: 'modal' },
      h('h2', null, title),
      ...body,
      h(
        'div',
        { class: 'foot' },
        actions.map(([l, f, c]) =>
          btn(
            l,
            () => {
              ov.remove();
              f();
            },
            c || '',
          ),
        ),
      ),
    ),
  );
  root.appendChild(ov);
  return close;
}

/** A bar you drag, painted in as far as it's gone. */
export function bar(o: { min: number; max: number; step: number; value: number; label?: string; on: (v: number) => void; end?: () => void }): HTMLInputElement {
  const paint = () => el.style.setProperty('--v', `${((+el.value - o.min) / (o.max - o.min)) * 100}%`);
  const el: HTMLInputElement = h('input', {
    type: 'range',
    min: o.min,
    max: o.max,
    step: o.step,
    value: o.value,
    'aria-label': o.label,
    oninput: () => {
      paint();
      o.on(+el.value);
    },
    onchange: o.end,
  });
  paint();
  return el;
}

export function seg<T>(opts: [string, T][], cur: T, on: (v: T) => void): HTMLDivElement {
  const el = h('div', { class: 'seg' });
  const draw = (c: T) => {
    el.replaceChildren(
      ...opts.map(([l, v]) =>
        h(
          'button',
          {
            class: v === c ? 'on' : '',
            onclick: () => {
              audio.play('click');
              draw(v);
              on(v);
            },
          },
          l,
        ),
      ),
    );
  };
  draw(cur);
  return el;
}

export function picker<T>(items: T[], idx: number, render: (v: T) => [string, string, string?, string?], on: (v: T, i: number) => void, pic?: (v: T, cv: HTMLCanvasElement) => void): HTMLDivElement {
  let i = Math.max(0, idx);
  const cv = pic ? h('canvas', { class: 'pic' }) : null;
  const b = h('b');
  const s = h('span');
  const val = h('div', { class: 'val' }, b, s);
  const draw = () => {
    const [x, y, c1, c2] = render(items[i]);
    b.textContent = x;
    s.textContent = y;
    if (c1) {
      val.classList.add('kit');
      val.style.setProperty('--k1', c1);
      val.style.setProperty('--k2', c2 || c1);
    }
    val.classList.remove('swap');
    void val.offsetWidth;
    val.classList.add('swap');
    if (cv && pic) {
      const v = items[i];
      requestAnimationFrame(() => pic(v, cv));
    }
  };
  const mv = (d: number) => {
    audio.play('click');
    i = (i + d + items.length) % items.length;
    draw();
    on(items[i], i);
  };
  if (cv) {
    val.classList.add('has-pic');
    val.append(cv);
  }
  draw();
  return h('div', { class: 'pick' }, h('button', { class: 'arrow', onclick: () => mv(-1) }, '◀'), val, h('button', { class: 'arrow', onclick: () => mv(1) }, '▶'));
}

/** A setting you tap on to move along: its name, what it's on, and a pip for each thing it could be. */
export function cycler(label: string, opts: string[], at: number, on: (i: number) => void, cls = '') {
  let i = Math.max(0, at);
  const b = h('b');
  const pips = h('i', { class: 'qpips' }, opts.map(() => h('u')));
  const el = h('button', { class: 'qchip ' + cls, 'aria-label': label }, h('small', null, label), b, pips);
  const draw = () => {
    b.textContent = opts[i];
    [...pips.children].forEach((p, k) => p.classList.toggle('on', k === i));
  };
  el.addEventListener('click', () => {
    if (opts.length < 2) return void audio.play('back');
    audio.play('click');
    set((i + 1) % opts.length);
    on(i);
  });
  const set = (v: number) => {
    i = v;
    draw();
    el.classList.remove('tick');
    void el.offsetWidth;
    el.classList.add('tick');
  };
  draw();
  return { el, set };
}

/** One of the line icons. */
export function ico(icon: string) {
  const el = h('span', { class: 'ic' });
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[icon]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}
