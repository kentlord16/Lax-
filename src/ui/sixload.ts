// SIX DOWN, laying them out: six slots along the top, nine kinds of shot along the bottom, and the net in between with a thumb on
// it. Whoever's six they are (a go at today's keeper, some for a friend, the next one round a phone), they're put out here, on
// the same live floor they're then played on: nothing loads, the lens just goes in and comes back.
import { audio } from '../game/audio';
import type { Arena } from '../game/arenas';
import type { Match } from '../game/match';
import type { Room } from '../game/netfront';
import type { SixHud } from '../game/sixhud';
import type { Note } from '../barrage';
import { Again, type Aim, CARDS, type CardId, HIGH, LOW, type Mark, SIX, SixNet, type Stand, type Tried, WIDE, aimAt, cardOf, sameAs } from '../six';
import type { TeamDef } from '../sim/types';
import { save } from '../store';
import { type Kid, btn, h, mount, scr, touch } from './dom';
import { barrageStage, gearFor, onNow } from './game';

/** Each of them as a picture: the way it goes. */
const ART: Record<CardId, string> = {
  snap: 'M3.500 20.500L14.500 9.500M9.800 9.300h4.900v4.900M18.500 3a2.600 2.600 0 1 0 .1 0z',
  quick: 'M2.500 7l5 5-5 5M8.500 7l5 5-5 5M18.700 9.300a2.700 2.700 0 1 0 .1 0z',
  cross: 'M2.500 19h14M13.300 15.700l3.300 3.300-3.300 3.300M18.500 15.500L14.300 4.200M11.300 7.600l3-3.400 4.300 1.300',
  hop: 'M3 4l6.500 14.500L18.700 6.500M13.600 7.200l5.200-.9.300 5.300M4 21h12',
  fake: 'M3.200 9.400a3.300 3.300 0 0 1 2.300-2M8.300 8.300a3.300 3.300 0 0 1 .6 3M7.200 13.200a3.300 3.300 0 0 1-3.100-.8M10.800 10.300h5.700M14 7.600l2.700 2.700-2.700 2.700M19.300 7.700a2.600 2.600 0 1 0 .1 0zM4 19.500h16',
  spin: 'M3.500 20.500C2.500 9.500 9.500 4.200 19.500 7.300M15 3.800l4.700 3.600-4.300 4M12.500 14a2.800 2.800 0 1 0 .1 0z',
  dive: 'M5.200 4.800a2.100 2.100 0 1 0 .1 0zM8.200 10.300l8 3.200 5-1.300M16.200 13.500l-1 4.700M7.600 11.500l-4.400 4.700M3 21h18',
  lob: 'M2.800 20.500C4.500 3 17.500-.5 20 14.500M16.300 11.300l3.800 3.600 2.200-4.700',
  hot: 'M12.300 2.800c.7 4.600 5.500 6.200 5.500 11.300a5.800 5.800 0 0 1-11.600 0c0-3.100 2.100-4.200 2.100-6.800 1.800.9 2.600 2.200 2.600 3.700 1.200-2.100 1.700-4.700 1.400-8.200z',
};
export function cardArt(k: CardId) {
  const el = h('span', { class: 's6i' });
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ART[k]}" fill="${k === 'hot' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}


// ------------------------------------------------------------ the floor it's all on

/** One floor for as long as you're at it: somebody in the net, and it's either you out front or you in it. */
export class Floor {
  m: Match;
  R: SixNet;
  on: (n: Note) => void = () => {};
  constructor(
    seed: number,
    public keeper: TeamDef,
    public shooters: TeamDef,
    arena: Arena,
    who: Stand | null,
    face: Room | null,
    pause: () => void = () => {},
  ) {
    this.R = new SixNet(seed, [keeper, shooters], touch(), who);
    this.m = barrageStage(this.job(face), shooters, arena, () => !this.m.front?.face && pause(), () => {}, keeper);
  }
  private job(face: Room | null) {
    const at = this;
    return { run: this.R, best: 0, six: { face, on: (n: Note) => at.on(n) } };
  }
  /** Somebody else in there, or somebody else shooting, or you've changed ends. */
  change(seed: number, keeper: TeamDef, shooters: TeamDef, who: Stand | null, face: Room | null) {
    this.R = new SixNet(seed, [keeper, shooters], touch(), who);
    if (keeper !== this.keeper) this.m.handTo(keeper, gearFor(keeper));
    if (shooters !== this.shooters) this.m.against(shooters);
    this.keeper = keeper;
    this.shooters = shooters;
    this.m.defend(this.job(face));
  }
  /** The same man back on his line, and his bottles back up behind him. */
  back(who: Stand | null) {
    this.R.stand(who);
    const { front } = this.m;
    front?.bottles.forEach((b, i) => !b.on && setTimeout(() => this.m.front === front && front.stand(i), 80 + i * 75));
  }
  get hud() {
    return this.m.r.barrage as SixHud;
  }
  /** Still what's on, or has something else come along since? */
  get live() {
    return onNow(this.m);
  }
  /** Where the net wants to be on the glass, from now on. */
  look(room: Room, now = false) {
    const f = this.m.front;
    if (!f) return;
    f.face = room;
    if (now) f.now();
  }
}

/** Nobody in there: whoever's net it is just stands in it. */
export const NOBODY = (): Stand => new Again([]);
/** Where a net goes when there's something to read next to it. */
export const wide = (): Room => {
  const foot = innerHeight * 0.86;
  // (on a squarer screen he's further off: the other half's for what's written)
  return { top: foot - Math.min(innerHeight * 0.66, innerWidth * 0.405), foot, x: innerWidth * 0.25 };
};

/** In you go, and it's off the moment there's a thumb down. */
export function ready(f: Floor, who: string, go: () => void) {
  const el = scr('live fdg', h('div', null, h('small', null, who), h('b', null, touch() ? 'THUMB DOWN WHEN YOU’RE READY' : 'READY WHEN YOU ARE'), h('span', null, touch() ? 'Slide it, and your stick goes with it. Get to each ring as it closes.' : 'Your stick goes where you point. Get to each ring as it closes.')));
  mount(el);
  const t0 = performance.now();
  const tick = setInterval(() => {
    if (!el.isConnected || !f.live) return clearInterval(tick);
    if (!f.m.ctl.moved || f.m.paused || performance.now() - t0 < 900) return;
    clearInterval(tick);
    el.classList.add('off');
    audio.play('ready', { vol: 0.8 });
    go();
  }, 50);
}

/** Six in a row: how each of them went. (`net`: from in it, where what went in is the bad news.) */
export const strip = (r: readonly (Tried | undefined)[], net = false) => h('div', { class: 's6grid pop fdstrip' + (net ? ' net' : '') }, h('i', null, r.map((t, i) => h('u', { class: t?.m || '', style: `--i:${i * 3}` }))));

// ------------------------------------------------------------ laying them out

export type Stamp = 'falls' | 'in' | 'out' | 'reads';
const STAMP: Record<Stamp, string> = { falls: 'HE FALLS FOR IT', in: 'IT WENT IN', out: 'HE STOPPED IT', reads: 'HE READS IT' };

export interface Load {
  /** What there is so far. */
  l: (Aim | null)[];
  /** The last lot, and what became of them. */
  last?: { l: readonly Aim[]; r: readonly Tried[] };
  stamps?: Partial<Record<CardId, Stamp>>;
  /** The way out, and what it says top right. */
  back: () => void;
  tag: Kid;
  /** What goes down the left of the net. */
  side?: () => Kid;
  /** What happens to them: what it says on the button. */
  go: string;
  sub?: string;
  fire: (l: Aim[]) => void;
  /** Never done this before. */
  green?: boolean;
  /** It's somebody real in there, who won't be doing the same thing twice: where they've had them before. */
  pal?: { past: readonly { y: number; z: number; m: Mark }[] };
  /** They've been already, and this is only to see how it went. */
  watch?: boolean;
}

const eq = (a: Aim | null | undefined, b: Aim | null | undefined) => !!a && !!b && a.k === b.k && a.y === b.y && a.z === b.z;
const TODO = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];

export class Loader {
  el: HTMLElement;
  cur = 0;
  /** What the next one put down's going to be. */
  private hand: CardId = 'snap';
  private busy = false;
  private slots: HTMLElement[] = [];
  private cards: HTMLElement[] = [];
  private net = h('div', { class: 's6net' });
  private list = h('ol', { class: 's6s' });
  private deck = h('div', { class: 's6deck' });
  private left = h('div', { class: 's6left' });
  private right = h('div', { class: 's6right' });
  private tag = h('div', { class: 's6tag' });
  private word = h('div', { class: 's6word' });
  /** Has moved one, picked a card. */
  private did = { put: false, card: false };
  private drag: { id: number; dx: number; dy: number; x: number; y: number; go: number; fresh: boolean; pen: boolean } | null = null;
  private keys = (e: KeyboardEvent) => this.key(e);
  private size = () => this.el.isConnected && (this.busy ? this.F.look(this.far()) : this.F.look(this.near(), true));

  constructor(
    readonly F: Floor,
    public o: Load,
  ) {
    for (let i = 0; i < SIX; i++) {
      const b = h('li', { class: 's6slot' });
      this.slots.push(b);
      this.list.append(b);
      this.holdSlot(b, i);
    }
    for (const c of CARDS) {
      const b = h('button', { class: 's6c', style: `--c:${c.c}`, 'aria-label': c.name });
      this.cards.push(b);
      this.deck.append(b);
      this.holdCard(b, c.id);
    }
    this.holdNet();
    this.el = scr(
      'live s6l',
      this.net,
      h('div', { class: 'top s6top' }, h('button', { class: 'back', onclick: () => (audio.play('back'), this.off(), this.o.back()) }, '◀ BACK'), this.list, this.tag),
      this.left,
      this.right,
      this.word,
      this.deck,
    );
    window.addEventListener('keydown', this.keys);
    window.addEventListener('resize', this.size);
    this.cur = Math.max(0, this.o.l.findIndex((q) => !q));
  }

  /** Up it goes. `cut`: the lens is already where it wants to be. */
  show(cut = false) {
    if (this.o.watch) this.el.classList.add('s6on');
    mount(this.el);
    this.draw();
    if (this.o.watch) this.away();
    else this.F.look(this.near(), cut);
  }
  /** Done with it. */
  off() {
    window.removeEventListener('keydown', this.keys);
    window.removeEventListener('resize', this.size);
    if (this.F.m.front) this.F.hud.plan = null;
  }

  /** Where the net goes while they're being laid out: between the slots and the cards. */
  private near(): Room {
    const top = this.list.getBoundingClientRect().bottom + 12;
    const foot = innerHeight - (this.deck.offsetHeight + 28 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0));
    // (on a tablet it'd be all net, with no room either side of it for anything else)
    const k = Math.min((foot - top) / 6.2, (innerWidth * 0.2) / 3.3);
    const spare = Math.max(0, foot - top - k * 6.2);
    this.el.style.setProperty('--hw', `${Math.round(k * 3.3)}px`);
    return { top: top + spare * 0.45, foot: foot - spare * 0.55, x: 0 };
  }
  /** And while they're on their way: the cards have gone, so in a bit. */
  private far(): Room {
    return { top: this.list.getBoundingClientRect().bottom + 16, foot: innerHeight * 0.88, x: 0 };
  }

  // ---- what's where

  private get now() {
    return this.o.l[this.cur];
  }
  /** Where a kind of shot's already been put (there's only the one of each, bar the first). */
  private at = (k: CardId) => (k === 'snap' ? -1 : this.o.l.findIndex((q) => q?.k === k));
  private left6 = () => this.o.l.filter((q) => !q).length;
  /** How the one in this slot went, if it's not been touched since. */
  private went = (i: number) => (this.o.last && eq(this.o.l[i], this.o.last.l[i]) ? this.o.last.r[i] : undefined);

  pick(i: number) {
    this.cur = i;
    this.hand = 'snap';
    audio.play('click', { vol: 0.7 });
    this.draw();
  }

  /** A kind of shot for this one. If it's somewhere else already they change places. */
  private card(k: CardId) {
    const { l } = this.o;
    const q = this.now;
    const j = this.at(k);
    this.did.card = true;
    audio.play('click', { vol: 0.8, rate: 1.1 });
    if (!q) {
      if (j >= 0) return this.pick(j);
      this.hand = k;
    } else if (q.k !== k) {
      if (j >= 0) l[j] = { ...l[j]!, k: q.k };
      l[this.cur] = { ...q, k };
    }
    this.draw();
  }

  private swap(i: number, j: number) {
    const { l } = this.o;
    [l[i], l[j]] = [l[j], l[i]];
    this.cur = j;
    audio.play('pass', { vol: 0.7 });
    this.draw();
  }

  /** There. */
  private put(y: number, z: number) {
    this.o.l[this.cur] = aimAt(this.now?.k ?? this.hand, y, z);
  }
  /** Let go of it: on to the next one that's not been put anywhere. */
  private drop(fresh: boolean) {
    this.did.put = true;
    audio.play('post', { vol: 0.35, rate: 0.9 + this.cur * 0.1 });
    if (save.settings.vibrate) audio.buzz(12);
    if (fresh) {
      const next = [...Array(SIX).keys()].map((i) => (this.cur + 1 + i) % SIX).find((i) => !this.o.l[i]);
      if (next !== undefined) this.cur = next;
      this.hand = 'snap';
    }
    this.draw();
  }

  /** The rest of them anywhere (all of them, if they're all there). */
  private any = () => {
    const { l } = this.o;
    if (!this.left6()) l.fill(null);
    const r = Math.random;
    const mix = <T>(a: T[]) => a.map((v) => [r(), v] as const).sort((p, q) => p[0] - q[0]).map((q) => q[1]);
    const spots = mix([[-WIDE, HIGH], [WIDE, HIGH], [-WIDE, LOW], [WIDE, LOW], [-WIDE, 2.4], [WIDE, 2.4], [0, HIGH], [0, LOW]]);
    const free = mix(CARDS.map((c) => c.id).filter((k) => k !== 'snap' && this.at(k) < 0 && this.o.stamps?.[k] !== 'reads'));
    for (let i = 0; i < SIX; i++) {
      if (l[i]) continue;
      const s = spots.find(([y, z]) => !l.some((q) => q && Math.hypot(q.y - y, q.z - z) < 1.6)) || spots[0];
      l[i] = aimAt(r() < 0.72 && free.length ? free.pop()! : 'snap', s[0] + (r() - 0.5) * 0.5, s[1] + (r() - 0.5) * 0.5);
    }
    this.cur = 0;
    this.did.put = true;
    audio.play('scoop', { vol: 0.8 });
    this.draw();
  };

  private fire = () => {
    if (this.busy || this.left6()) return;
    this.o.fire(this.o.l.map((q) => ({ ...q! })));
  };

  // ---- thumbs

  /** A thumb's down there, on this one: `grab` keeps it where it was under it. */
  private hold(e: PointerEvent, fresh: boolean, grab?: [number, number]) {
    this.drag = { id: e.pointerId, dx: grab ? grab[0] - e.clientX : 0, dy: grab ? grab[1] - e.clientY : 0, x: e.clientX, y: e.clientY, go: 0, fresh, pen: e.pointerType !== 'mouse' };
  }
  private move(e: PointerEvent) {
    const d = this.drag;
    const V = this.F.m.front?.view;
    if (!d || e.pointerId !== d.id || !V) return;
    d.go = Math.max(d.go, Math.hypot(e.clientX - d.x, e.clientY - d.y));
    // (it climbs out from under the thumb as it goes, or there'd be no seeing it)
    const up = d.pen ? Math.min(46, Math.max(0, d.go - 6) * 0.9) : 0;
    const k = Math.min(1, d.go / 50);
    this.put(...V.toMouth(e.clientX + d.dx * (1 - k), e.clientY + d.dy * (1 - k) - up));
    this.plan(true);
  }
  private let(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    this.drop(d.fresh);
  }
  private holdNet() {
    const n = this.net;
    n.addEventListener('pointerdown', (e) => {
      audio.unlock();
      const V = this.F.m.front?.view;
      if (this.busy || this.drag || !V) return;
      e.preventDefault();
      n.setPointerCapture(e.pointerId);
      // the nearest one under it, if there's one: that's the one they want
      const k = V.toGlass(0, 2)[2];
      let on = -1;
      let near = Math.max(24, k * 0.6);
      this.o.l.forEach((q, i) => {
        if (!q) return;
        const [x, y] = V.toGlass(q.y, q.z);
        const d = Math.hypot(x - e.clientX, y - e.clientY) - (i === this.cur ? 6 : 0);
        if (d < near) (near = d), (on = i);
      });
      if (on >= 0) {
        this.cur = on;
        const q = this.now!;
        const [x, y] = V.toGlass(q.y, q.z);
        this.hold(e, false, [x, y]);
        this.draw();
        this.plan(true);
        return;
      }
      this.hold(e, !this.now);
      this.put(...V.toMouth(e.clientX, e.clientY));
      this.draw();
      this.plan(true);
    });
    n.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel'] as const) n.addEventListener(k, (e) => this.let(e));
  }
  /** Tap one to have it; pick it up and it can be put straight on the net. */
  private holdCard(b: HTMLElement, k: CardId) {
    let from: [number, number] | null = null;
    b.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.busy || this.drag) return;
      b.setPointerCapture(e.pointerId);
      from = [e.clientX, e.clientY];
      this.card(k);
    });
    b.addEventListener('pointermove', (e) => {
      if (this.drag) return this.move(e);
      if (!from || from[1] - e.clientY < 26) return;
      const fresh = !this.now;
      this.hold(e, fresh);
      this.drag!.go = 60;
      this.move(e);
      this.draw();
      this.plan(true);
    });
    for (const n of ['pointerup', 'pointercancel'] as const)
      b.addEventListener(n, (e) => {
        from = null;
        this.let(e);
      });
    // (a keyboard, or something reading it out)
    b.addEventListener('click', (e) => !e.detail && !this.busy && this.card(k));
  }
  /** Tap a slot to have it; drag it on to another and they change places. */
  private holdSlot(b: HTMLElement, i: number) {
    let x = 0;
    let over = -1;
    let on = false;
    b.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.busy || this.drag) return;
      b.setPointerCapture(e.pointerId);
      x = e.clientX;
      over = -1;
      on = true;
      this.pick(i);
    });
    b.addEventListener('pointermove', (e) => {
      if (!on || !this.o.l[i]) return;
      const d = e.clientX - x;
      if (over < 0 && Math.abs(d) < 14) return;
      const w = b.offsetWidth + 6;
      over = Math.max(0, Math.min(SIX - 1, i + Math.round(d / w)));
      b.classList.add('up');
      b.style.transform = `translateX(${d}px)`;
      this.slots.forEach((s, j) => s.classList.toggle('to', j === over && j !== i));
    });
    for (const n of ['pointerup', 'pointercancel'] as const)
      b.addEventListener(n, () => {
        if (!on) return;
        on = false;
        b.classList.remove('up');
        b.style.transform = '';
        this.slots.forEach((s) => s.classList.remove('to'));
        if (over >= 0 && over !== i) this.swap(i, over);
      });
  }
  private key(e: KeyboardEvent) {
    if (!this.el.isConnected || this.busy || document.querySelector('.over')) return;
    const k = e.key;
    const q = this.now;
    if (/^[1-6]$/.test(k)) this.pick(+k - 1);
    else if (k === 'Enter') this.fire();
    else if (k.startsWith('Arrow')) {
      const w = -this.F.m.front!.view.way;
      const [y, z] = q ? [q.y, q.z] : [0, 2.4];
      const s = 0.3;
      this.put(y + (k === 'ArrowRight' ? -s * w : k === 'ArrowLeft' ? s * w : 0), z + (k === 'ArrowUp' ? s : k === 'ArrowDown' ? -s : 0));
      this.did.put = true;
      this.draw();
    } else if (k === 'q' || k === 'e') {
      const at = CARDS.findIndex((c) => c.id === (q?.k ?? this.hand));
      this.card(CARDS[(at + (k === 'e' ? 1 : CARDS.length - 1)) % CARDS.length].id);
    } else return;
    e.preventDefault();
  }

  // ---- and what it all looks like

  /** What the glass has to draw. */
  private plan(held = false) {
    const { l, last } = this.o;
    if (!this.F.m.front || this.busy) return;
    this.F.hud.plan = { l, cur: this.cur, held, went: l.map((_, i) => this.went(i)), his: held ? undefined : last?.r[this.cur], near: this.now && !this.o.pal ? sameAs(l, this.cur) : -1, past: this.o.pal?.past };
    // (he keeps an eye on wherever it's going)
    const q = this.now;
    this.F.R.watch = q ? [-79, q.y * 1.4, q.z] : [-60, 0, 5];
  }

  draw() {
    const { l, last, stamps } = this.o;
    const n = this.left6();
    const now: CardId = this.now?.k ?? this.hand;
    this.slots.forEach((b, i) => {
      const q = l[i];
      const w = this.went(i);
      b.className = 's6slot' + (i === this.cur ? ' on' : '') + (q ? '' : ' no') + (w ? ` ${w.m}` : q && last ? ' new' : '');
      b.style.setProperty('--c', q ? cardOf(q.k).c : '#7f8491');
      b.replaceChildren(h('b', null, String(i + 1)), ...(q ? [cardArt(q.k)] : []));
      b.setAttribute('aria-label', `Number ${i + 1}: ${q ? cardOf(q.k).name : 'nothing yet'}`);
    });
    this.cards.forEach((b, i) => {
      const c = CARDS[i];
      const at = this.at(c.id);
      const s = stamps?.[c.id];
      b.className = 's6c' + (c.id === now ? ' on' : '') + (at >= 0 && at !== this.cur ? ' used' : '') + (s ? ` ${s}` : '');
      b.replaceChildren(cardArt(c.id), h('span', null, c.name), ...(at >= 0 ? [h('i', null, String(at + 1))] : []), ...(s ? [h('em', null, { falls: '✔', in: '✔', out: '✕', reads: '✕' }[s])] : []));
    });
    const c = cardOf(now);
    const w = this.went(this.cur);
    const s = stamps?.[now];
    const go = btn(n ? `PUT ${TODO[n]} MORE OUT` : this.o.go, this.fire, 'pri big s6go' + (n ? '' : ' s6rdy'), n ? '' : this.o.sub);
    (go as HTMLButtonElement).disabled = n > 0;
    this.right.replaceChildren(
      h(
        'div',
        { class: 's6what', style: `--c:${c.c}` },
        h('small', null, `NUMBER ${this.cur + 1}`),
        h('b', null, c.name),
        h('p', null, c.d),
        w ? h('em', { class: w.m }, w.why || (w.m === 'in' ? 'WENT IN' : 'STOPPED')) : s ? h('em', { class: s === 'falls' || s === 'in' ? 'in' : 'no' }, STAMP[s]) : null,
      ),
      h('div', { class: 's6act' }, btn(n ? 'SURPRISE ME' : 'MIX THEM UP', this.any, 'ghost sm s6any'), go),
    );
    this.left.replaceChildren(...[this.o.side?.()].flat().filter((q): q is HTMLElement => !!q));
    this.tag.replaceChildren(...[this.o.tag].flat().filter((q) => q !== null && q !== undefined).map((q) => (q instanceof Node ? q : document.createTextNode(String(q)))));
    // the first time, one thing at a time
    const say = !this.o.green ? '' : !this.did.put && n === SIX ? 'PUT YOUR THUMB WHERE YOU WANT IT TO GO' : n === SIX - 1 || (!this.did.card && n && n < SIX) ? 'NOW ANOTHER ONE. PICK A CARD FOR IT FIRST, IF YOU LIKE' : '';
    this.word.textContent = say;
    this.word.className = 's6word' + (say ? ' on' : '');
    this.plan();
  }

  // ---- and off they go

  /** Everything out of the way: they're off. */
  away() {
    this.busy = true;
    this.word.className = 's6word';
    this.F.hud.plan = null;
    this.slots.forEach((b) => (b.className = 's6slot wait'));
    this.el.classList.add('s6on');
    this.F.look(this.far());
  }
  /** One of them's on its way; or it's got there, and this is what became of it. */
  tell(i: number, t?: Tried) {
    const b = this.slots[i];
    if (!t) return void b.classList.add('on');
    b.className = 's6slot hit ' + t.m;
  }
  /** Back to it, with whatever's been found out. */
  again(o: Partial<Load>) {
    Object.assign(this.o, o);
    this.busy = false;
    this.hand = 'snap';
    this.el.classList.remove('s6on');
    // the first one that didn't go in is the one that wants looking at
    const no = this.o.last?.r.findIndex((t) => t.m !== 'in') ?? -1;
    this.cur = Math.max(0, no);
    this.draw();
    this.F.look(this.near());
  }
}
