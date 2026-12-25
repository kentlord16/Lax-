// SCREENS OF ALL SIZES. A tablet's a phone held further off, so there the whole lot's drawn bigger, menus and thumbs and all,
// rather than phone-sized with a lot of empty floor round it. It's done with the page's own viewport tag, so every measurement in
// the game still agrees with every other. All tablets get laid out the same width: one layout to get right, not one for each.
// A phone with a camera in its glass loses up to a seventh of its width to it (an iPhone keeps clear of both ends), so there it's
// all drawn a touch smaller: as much room between as there is on a phone without one.

export const TABLET_W = 1010;
const AS_IS = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

/** What a phone's screens want between the camera and the corners, and how far back we'll stand to get it. */
const ROOM = 800;
const BACK = 1.1;

/** How wide to lay it out in a window this big (in the device's own points), `gone` of it lost at the ends. 0: as it comes, which
 *  goes for most phones and anything with a mouse. */
export function widthFor(w: number, h: number, touch: boolean, gone = 0): number {
  if (!touch || w <= h) return 0;
  if (h >= 600) return w > TABLET_W ? TABLET_W : 0;
  return gone > 30 && w >= 740 && w - gone < ROOM ? Math.round(w * Math.min(BACK, ROOM / (w - gone))) : 0;
}
/** What the tag ought to say, then. */
export const viewportFor = (w: number, h: number, touch: boolean, gone = 0) => tag(widthFor(w, h, touch, gone));
const tag = (n: number) => (n ? `width=${n}, user-scalable=no, viewport-fit=cover` : AS_IS);

let times = 1;
let wide = 0;
/** How big it's drawn right now, next to life. (Asked of the page itself: a browser that doesn't go by the tag leaves it at 1.) */
const drawn = () => (wide && document.documentElement.clientWidth === wide ? times : 1);
/** How much bigger than life: 1, except on a tablet. */
export const blown = () => Math.max(1, drawn());
/** Dots on the glass to one of the page's own, for a canvas: as sharp as the screen is, up to `cap` before it's blown up. */
export const dense = (cap = 2) => Math.min(window.devicePixelRatio || 1, cap) * drawn();

/** How far in from each side the camera and the round corners come, and up from the bottom the bar you go home with, right now
 *  (the page's own measure of it: styles.css). */
export function edges(): { l: number; r: number; b: number } {
  const cs = getComputedStyle(document.documentElement);
  const n = (k: string) => Math.max(0, parseFloat(cs.getPropertyValue(k)) || 0);
  return { l: n('--sal'), r: n('--sar'), b: n('--sab') };
}

/** An iPhone doesn't know that till a moment after it's started, and says nothing when it does: everything that's laid out by
 *  hand hears about it as if the window had changed size. */
export function watchEdges() {
  if (typeof ResizeObserver === 'undefined') return;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:0;right:0;top:0;height:0;box-sizing:border-box;padding:0 var(--sar) var(--sab) var(--sal);visibility:hidden;pointer-events:none';
  document.body.appendChild(el);
  let was = '';
  new ResizeObserver(() => {
    const now = getComputedStyle(el).padding;
    if (was && now !== was) window.dispatchEvent(new Event('resize'));
    was = now;
  }).observe(el);
}

/** Keep the tag right, now and whenever it's turned round or its window changes size. */
export function fitScreen() {
  const m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) return;
  let was = 0;
  const fit = () => {
    // (how big the window really is: the page may be blown up already)
    const k = window.visualViewport?.scale || 1;
    const w = Math.round(innerWidth * k);
    // (a tablet with a keyboard on it says it's got a mouse, but it's still got a screen you can touch)
    const e = edges();
    let n = widthFor(w, Math.round(innerHeight * k), navigator.maxTouchPoints > 1 || matchMedia('(pointer: coarse)').matches, (e.l + e.r) * k);
    // (whether that measure's in the page's points or the phone's depends whose phone it is. Near enough's near enough, or it'd
    // be for ever changing its mind)
    if (n && wide && w === was && Math.abs(n / wide - 1) < 0.05) n = wide;
    was = w;
    wide = n;
    times = n ? w / n : 1;
    const to = tag(n);
    if (m.content !== to) m.content = to;
  };
  fit();
  window.addEventListener('resize', fit);
}
