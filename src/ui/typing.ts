// Typing, on a phone held sideways. In an Android app the keyboard comes up over the game (it's asked to: the other way's the
// whole place squashed into what's left above it), so whatever's being typed into comes up out of its way. A browser and an
// iPhone see to that themselves.
import { platform } from '../shell';
import { root } from './dom';

const typed = (e: unknown): e is HTMLInputElement => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && /^(text|number|search|tel|url|email)$/.test(e.type));

/** How far up everything has to go for something from `top` to `bottom`, on a screen `H` high, to be clear of a keyboard. */
export function liftFor(top: number, bottom: number, H: number): number {
  if (bottom < H * 0.36) return 0;
  // (the middle of what's left to see; and if it's a big thing, its top's what matters)
  return Math.max(0, Math.min(top - 8, (top + bottom) / 2 - H * 0.2));
}

let up = 0;
function lift(n: number) {
  up = n;
  root.style.transition = 'transform 0.16s ease-out';
  root.style.transform = n ? `translateY(${-Math.round(n)}px)` : '';
}

export function mindTyping() {
  // DONE on the keyboard means done
  document.addEventListener('keydown', (e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && typed(e.target) && e.target.blur());
  if (platform() !== 'android') return;
  document.addEventListener('focusin', (e) => {
    if (!typed(e.target) || e.target.readOnly) return;
    const r = e.target.getBoundingClientRect();
    lift(liftFor(r.top + up, r.bottom + up, innerHeight));
  });
  document.addEventListener('focusout', (e) => !typed(e.relatedTarget) && up && lift(0));
}
