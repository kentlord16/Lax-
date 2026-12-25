// Home-screen install: Chrome hands us a prompt to fire later; iPhone Safari needs telling where the button is.
import { native } from '../shell';
import { h, modal } from './dom';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<unknown>;
}

let deferred: InstallPrompt | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPrompt;
});
window.addEventListener('appinstalled', () => (deferred = null));

const iosSafari = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;

/** True when there's a way to put the game on the home screen from here. */
export const canInstall = () => !native() && (!!deferred || iosSafari());

/** The one-time ask, a few games in. */
export function installNudge() {
  modal('PLAY IT LIKE AN APP', [h('p', null, 'Put Concrete Lax on your home screen: full screen, one tap away, and it plays with no signal.')], [
    ['GET IT', install, 'pri'],
    ['LATER', () => {}, 'ghost'],
  ]);
}

export function install() {
  if (deferred) {
    const d = deferred;
    deferred = null;
    void d.prompt();
    return;
  }
  modal('ADD TO HOME SCREEN', [h('p', null, 'In Safari, tap ', h('b', null, 'Share'), ', then ', h('b', null, 'Add to Home Screen'), '.'), h('p', { class: 'note' }, 'It opens full screen, sideways, and plays with no signal (online games need one).')], [['GOT IT', () => {}, 'pri']]);
}
