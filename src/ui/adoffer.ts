// A rewarded-ad offer: an empty box that grows a button once an ad is ready to play.
import { adsOn, rewarded } from '../ads';
import { audio } from '../game/audio';
import { h, toast } from './dom';

/**
 * `label` on the button, `grant` once they've watched it through; the box then reads `doneText`.
 * A skipped ad asks the network again (each offer can only be played once).
 */
export function adOffer(name: string, label: string, sub: string, grant: () => void, doneText: string, cls = ''): HTMLDivElement {
  const box = h('div', { class: 'adoffer ' + cls });
  if (!adsOn()) return box;
  let paid = false;
  const ask = () =>
    rewarded(name, (play) => {
      if (paid || !box.isConnected) return;
      const b = h(
        'button',
        {
          class: 'btn adbtn',
          onclick: () => {
            audio.unlock();
            audio.play('click');
            b.disabled = true;
            play((ok, came) => {
              if (ok && !paid) {
                paid = true;
                grant();
                audio.play('cash');
                box.replaceChildren(h('div', { class: 'adok' }, '✔ ', doneText));
              } else if (!paid) {
                toast(came ? 'WATCH IT TO THE END FOR THE REWARD' : 'NO AD RIGHT NOW · TRY AGAIN IN A MINUTE');
                box.replaceChildren();
                ask();
              }
            });
          },
        },
        h('span', null, h('i', { class: 'tv' }, '▶'), label, sub ? h('small', null, sub) : null),
      );
      box.replaceChildren(b);
    });
  // the network answers after the screen is up
  requestAnimationFrame(ask);
  return box;
}
