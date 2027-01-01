// The phone's own BACK: the button or the swipe on an Android, the swipe in from the edge in a browser, Esc on a keyboard. It does
// what the way out on the screen does, so nobody falls out of the game by it. (And Enter on a keyboard does what the main button does,
// and where there's a card to pick instead, 1, 2 and 3 pick it.)
import { adComing } from '../ads';
import { audio } from '../game/audio';
import { leave, native, onBack } from '../shell';
import { midWipe, root, toast } from './dom';
import { pauseGame } from './game';
import { mainMenu } from './menus';

/** The ways out of a card or a screen with no BACK on it, best first. */
const OUT = ['RESUME', 'KEEP GOING', 'KEEP PLAYING', 'NOT NOW', 'NO THANKS', 'NEVER MIND', 'LATER', 'CANCEL', 'CLOSE', 'LEAVE IT', 'HANG UP', 'DONE', 'CALL IT A NIGHT', 'GOT IT', 'SKIP', 'MAIN MENU', 'HOME', 'ALL MOMENTS', 'BACK', '◀', 'LET’S GO', 'PLAY ▶'];
const seen = (e: Element) => (e as HTMLElement).offsetParent !== null && !(e as HTMLButtonElement).disabled;
export function wayOut<T extends { textContent: string | null }>(of: T[]): T | undefined {
  for (const w of OUT) {
    const b = of.find((x) => (x.textContent || '').trim().toUpperCase().startsWith(w));
    if (b) return b;
  }
  return undefined;
}
const buttons = (e: Element) => [...e.querySelectorAll('button')].filter(seen);

/** An advert on its way, or the page half changed already: a thumb can't get at it then, and no more can a key. */
const held = () => adComing() || midWipe();

/** One step back from wherever they are. False: there's nowhere further back than here. */
export function goBack(): boolean {
  if (held()) return true;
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
  const out = wayOut(buttons(root));
  // (a perk to pick, or a run to buy back into: it'll wait, and home's big button is the way back to it)
  if (!out && root.querySelector('.draft, .rover')) mainMenu();
  out?.click();
  return true;
}

/** And one step on: the main button of whatever's up. False: it hasn't got one, or it's listening for Enter itself. */
function goOn(): boolean {
  const cards = root.querySelectorAll('.over');
  const card = cards[cards.length - 1];
  if (!card && root.querySelector('.scr.city, .s6deck')) return false;
  const all = buttons(card || root).filter((b) => b.matches('.pri, .nextup-card'));
  // (the bag, the crate, who you're up against: pages that are all one button)
  const page = card || all.length ? null : root.querySelector<HTMLElement>('.bagscr, .versus, .later');
  page?.dispatchEvent(new PointerEvent('pointerdown'));
  const b = all[all.length - 1] || page;
  b?.click();
  return !!b;
}
/** One of the cards on a page that's all cards: a perk, a recruit, what he's been working on. (styles.css puts the number on them.) */
function pick(n: number) {
  if (!root.querySelector('.over')) [...root.querySelectorAll<HTMLElement>('.cards > button, .lvcards > button, .yostyles > button')].filter(seen)[n - 1]?.click();
}
/** In a game, with nothing up in front of it. (There's a game going behind some of the pages too.) */
const playing = () => !root.querySelector('.over') && ![...root.querySelectorAll('.top .back, .pri')].some(seen) && pauseGame(true);

export function trapBack() {
  // a keyboard: Esc goes back, Enter's the yellow button
  let played = -1e9;
  let tabbed = false;
  window.addEventListener('pointerdown', () => (tabbed = false), true);
  window.addEventListener('keydown', (e) => {
    if (!e.isTrusted || e.repeat) return;
    if (e.key === 'Tab') tabbed = true;
    // (where it was pressed: by now a box that was being typed in may have let go)
    const t = e.target instanceof HTMLElement ? e.target : null;
    const typing = !!t && /^(INPUT|TEXTAREA)$/.test(t.tagName);
    const on = playing();
    if (on) played = e.timeStamp;
    if (e.key === 'Enter') {
      // (GRIT's on Enter too: leaning on it at the horn isn't asking for another game)
      if (typing || on || held() || (tabbed && t?.tagName === 'BUTTON') || e.timeStamp - played < 1500 || !goOn()) return;
      e.preventDefault();
      return e.stopImmediatePropagation();
    }
    if (/^[1-9]$/.test(e.key) && !typing && !on && !held()) return pick(+e.key);
    if (e.key !== 'Escape') return;
    if (typing) return t!.blur();
    // in a game with nothing over it, the game's listening already
    if (!on) {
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
      toast('PRESS AGAIN TO LEAVE');
    }
  });
}
