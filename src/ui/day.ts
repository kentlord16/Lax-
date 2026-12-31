// The first time they're in each day: glad to see you, here's some money, and there's more of it tomorrow.
import { DAILY } from '../league';
import { audio } from '../game/audio';
import type { Arena } from '../game/arenas';
import { bonusCash } from '../store';
import { adOffer } from './adoffer';
import { btn, h, mount, roll, scr } from './dom';
import { heroStage, stageNow } from './game';

export function dayCard(d: { streak: number; reward: number }, then: () => void, floor?: Arena) {
  const n = DAILY.length;
  const at = Math.min(d.streak, n) - 1;
  // (it's the home page's own stage: collect it, and he walks over to where he stands on that)
  heroStage(floor, -0.25);
  const m = stageNow();
  const amt = h('b', { class: 'dyamt' }, '+$0');
  const el = scr(
    'live dayx',
    h('div', { class: 'dytop' }, h('small', null, d.streak > 1 ? `${d.streak} DAYS IN A ROW` : 'GOOD TO SEE YOU'), h('h1', null, 'WELCOME BACK'), amt),
    h(
      'div',
      { class: 'dyrow' },
      DAILY.map((v, i) =>
        h(
          'div',
          { class: 'dyd' + (i < at ? ' got' : i === at ? ' now' : i === at + 1 ? ' next' : ''), style: `animation-delay:${0.3 + i * 0.05}s` },
          h('small', null, i === at ? 'TODAY' : i === at + 1 ? 'TOMORROW' : `DAY ${i + 1}${i === n - 1 ? '+' : ''}`),
          h('b', null, `$${v}`),
          i < at ? h('i', null, '✓') : null,
        ),
      ),
    ),
    h('p', { class: 'dysay' }, d.streak < n ? 'Miss a day and it starts over.' : 'As good as it gets, every day you keep it going.'),
    h(
      'div',
      { class: 'dygo' },
      adOffer('daily', `DOUBLE IT  +$${d.reward}`, 'watch a short ad', () => bonusCash(d.reward), `+$${d.reward} MORE BANKED`, 'mid'),
      btn('COLLECT ▶', () => (audio.play('confirm'), then()), 'pri'),
    ),
  );
  mount(el);
  // it lands on its square, and then on him
  setTimeout(() => {
    if (!el.isConnected) return;
    el.classList.add('paid');
    roll(amt, 0, d.reward, 0, 700, '+$');
    audio.play('cash');
    audio.buzz(30);
    m.tryOn('blast', 'cash');
    m.show();
  }, 850);
}
