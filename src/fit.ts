// SCREENS OF ALL SIZES. A tablet's a phone held further off, so there the whole lot's drawn bigger, menus and thumbs and all,
// rather than phone-sized with a lot of empty floor round it. It's done with the page's own viewport tag, so every measurement in
// the game still agrees with every other. All tablets get laid out the same width: one layout to get right, not one for each.

export const TABLET_W = 1010;
const AS_IS = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

/** What the tag ought to say in a window this big (in the device's own points). Phones and anything with a mouse stay as they are. */
export const viewportFor = (w: number, h: number, touch: boolean) => (touch && w > TABLET_W && h >= 600 && w > h ? `width=${TABLET_W}, user-scalable=no, viewport-fit=cover` : AS_IS);

let times = 1;
/** How much bigger than life it's drawn right now: 1, except on a tablet. (Asked of the page itself: a browser that doesn't
 *  go by the tag leaves it at 1.) */
export const blown = () => (times > 1 && document.documentElement.clientWidth === TABLET_W ? times : 1);
/** Dots on the glass to one of the page's own, for a canvas: as sharp as the screen is, up to `cap` before it's blown up. */
export const dense = (cap = 2) => Math.min(window.devicePixelRatio || 1, cap) * blown();

/** Keep the tag right, now and whenever it's turned round or its window changes size. */
export function fitScreen() {
  const m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) return;
  const fit = () => {
    // (how big the window really is: the page may be blown up already)
    const k = window.visualViewport?.scale || 1;
    const w = Math.round(innerWidth * k);
    // (a tablet with a keyboard on it says it's got a mouse, but it's still got a screen you can touch)
    const to = viewportFor(w, Math.round(innerHeight * k), navigator.maxTouchPoints > 1 || matchMedia('(pointer: coarse)').matches);
    times = to === AS_IS ? 1 : w / TABLET_W;
    if (m.content !== to) m.content = to;
  };
  fit();
  window.addEventListener('resize', fit);
}
