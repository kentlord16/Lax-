// WHAT'S NEW: a card with the latest on it, and a way straight into each.
import { NEWS, type NewsItem } from '../data/news';
import { audio } from '../game/audio';
import { persist, save } from '../store';
import { h, ico, modal, sting } from './dom';
import { mainMenu } from './menus';
import { playbook } from './playbook';
import { rapidScreen } from './rapid';
import { whoScreen } from './you';

const GO: Record<NewsItem['go'], () => void> = {
  rapid: () => sting(rapidScreen, '#ff4a3a'),
  you: () => whoScreen(mainMenu, false),
  book: () => playbook(),
};

/** Is there anything they haven't been told? (Somebody new finds it all out for himself.) */
export function newsDue(): boolean {
  if (save.news === NEWS.v) return false;
  const told = save.news !== undefined || save.stats.games >= 5;
  if (!told) {
    save.news = NEWS.v;
    persist();
  }
  return told;
}

export function newsCard(back: () => void = () => {}) {
  save.news = NEWS.v;
  persist();
  const close = modal(
    'NEW ON THE FLOOR',
    [
      h(
        'div',
        { class: 'sxnews' },
        NEWS.items.map((n) => {
          const b = h('button', {
            onclick: () => {
              audio.play('confirm');
              close();
              GO[n.go]();
            },
          });
          b.append(ico(n.icon), h('b', null, n.name), h('small', null, n.text));
          return b;
        }),
      ),
    ],
    [['GOT IT', () => (close(), back()), 'pri']],
  );
}
