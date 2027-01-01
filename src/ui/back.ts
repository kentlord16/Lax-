// The phone's own BACK: the button or the swipe on an Android, the swipe in from the edge in a browser, Esc on a keyboard. It does
// what the way out on the screen does, so nobody falls out of the game by it.
import { adComing } from '../ads';
import { audio } from '../game/audio';
import { leave, native, onBack } from '../shell';
import { root, toast } from './dom';
import { pauseGame } from './game';

/** The ways out of a card or a screen with no BACK on it, best first. */
const OUT = ['RESUME', 'CARRY ON', 'KEEP PLAYING', 'NOT NOW', 'NO THANKS', 'NEVER MIND', 'LATER', 'CANCEL', 'CLOSE', 'LEAVE IT', 'HANG UP', 'DONE', 'CALL IT A NIGHT', 'GOT IT', 'SKIP', 'MAIN MENU', 'HOME', 'ALL MOMENTS', 'BACK', '◀', 'LET’S GO', 'PLAY ▶'];
const seen = (e: Element) => (e as HTMLElement).offsetParent !== null && !(e as HTMLButtonElement).disabled;
export function wayOut<T extends { textContent: string | null }>(of: T[]): T | undefined {
  for (const w of OUT) {
    const b = of.find((x) => (x.textContent || '').trim().toUpperCase().startsWith(w));
    if (b) return b;
  }
  return undefined;
}
const buttons = (e: Element) => [...e.querySelectorAll('button')].filter(seen);

/** One step back from wherever they are. False: there's nowhere further back than here. */
export function goBack(): boolean {
  if (adComing()) return true;
  const cards = root.querySelectorAll('.over');
  const card = cards[cards.length - 1];
  if (card) {
    const all = buttons(card);
    // (a card with one thing to say has one button)
    (wayOut(all) || (all.length === 1 ? all[0] : undefined))?.click();
    return true;
  }
  if (root.querySelector('.scr.city')) {
    // the map's got its own idea of it: off the block first, then off the map
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    return true;
  }
  const back = [...root.querySelectorAll('.top .back')].find(seen) as HTMLElement | undefined;
  if (back) return back.click(), true;
  if (pauseGame()) return true;
  if (root.querySelector('.scr.title, .scr.home')) return false;
  wayOut(buttons(root))?.click();
  return true;
}

export function trapBack() {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !e.isTrusted || e.repeat) return;
    const t = document.activeElement as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) return t.blur();
    // in a game with nothing over it, the game's listening already
    if (root.querySelector('.over') || !pauseGame(true)) {
      goBack();
      e.stopImmediatePropagation();
    }
  });
  if (native()) return onBack(() => void (goBack() || leave()));
  // a browser goes back a page: give it one to go back to, that's still this one
  let armed = false;
  const arm = () => {
    if (armed) return;
    armed = true;
    history.pushState({ lax: 1 }, '');
  };
  window.addEventListener('pointerdown', arm);
  window.addEventListener('popstate', () => {
    if (!armed) return;
    armed = false;
    if (goBack()) arm();
    else {
      audio.play('click');
      toast('ONCE MORE TO LEAVE');
    }
  });
}
