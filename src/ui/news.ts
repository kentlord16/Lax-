// WHAT'S NEW: a card with the latest on it, and a way straight into each.
import { NEWS, type NewsItem } from '../data/news';
import { audio } from '../game/audio';
import { type OpenId, isOpen } from '../opens';
import { persist, save } from '../store';
import { h, ico, modal, root, sting } from './dom';
import { ARENAS } from '../game/arenas';
import { arenaUnlocked, mainMenu } from './menus';
import { playSetup } from './quick';
import { visit } from './opens';
import { roughest } from './sky';
import { playbook } from './playbook';
import { rapidScreen } from './rapid';
import { roundScreen } from './round';
import { runScreen } from './run';
import { whoScreen } from './you';

const GO: Record<NewsItem['go'], () => void> = {
  rapid: () => sting(rapidScreen, '#ff4a3a'),
  you: () => whoScreen(mainMenu, false),
  book: () => playbook('snap'),
  league: () => visit('league'),
  ring: () => visit('ring'),
  stays: () => sting(runScreen, '#ff5ab4'),
  barrage: () => visit('barrage'),
  six: () => visit('six'),
  round: () => sting(() => roundScreen(undefined, mainMenu), '#ff9d2e'),
  quick: () => playSetup(roughest(ARENAS.filter(arenaUnlocked)) || undefined),
};

/** Is there anything they haven't been told? (Somebody new finds it all out for himself.) */
export function newsDue(): boolean {
  if ((save.news ?? 0) >= NEWS.v) return false;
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
        // (nothing about anything they can't get at yet)
        NEWS.items.filter((n) => !['league', 'rapid', 'ring', 'barrage', 'six'].includes(n.go) || isOpen(save.modes, n.go as OpenId)).map((n) => {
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
  // (one row of them, however many there are)
  root.lastElementChild?.querySelector('.modal')?.classList.add('newsy');
}
