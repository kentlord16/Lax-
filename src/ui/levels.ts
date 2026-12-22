// Somebody's gone up a level: he's out on the floor on his own, and you pick what he's been working on.
import { overall } from '../data/teams';
import { audio } from '../game/audio';
import { Pick, choices } from '../level';
import type { Attrs } from '../sim/types';
import { ATTR_NAMES, levelUps, takeLevel } from '../store';
import { btn, h, mount, scr } from './dom';
import { soloStage } from './game';

export function levelScreen(back: () => void) {
  let list = levelUps();
  if (!list.length) return back();
  const m = soloStage({ id: list[0].i, left: 0.25 });
  const step = () => {
    list = levelUps();
    if (!list.length) return back();
    const { p, i } = list[0];
    const gk = i === 5;
    const at = (p.lv || 1) - (p.up || 0) + 1;
    if (m.o.hero!.id !== i) m.swapHero(i);
    audio.play('ready', { vol: 0.8 });
    let took = false;
    const ov = h('b', null, overall(p));
    const card = (c: Pick, k: number) => {
      const w = (x: number) => `${Math.max(3, ((x - 40) / 59) * 100)}%`;
      const line = (name: string, from: number, to: number, plus = '') => h('div', { class: 'lvs' }, h('span', null, name), h('em', null, plus || `${Math.round(from)} ▸ `, h('b', null, Math.round(to))), h('div', { class: 'bar' }, h('i', { class: 'new', style: `width:${w(to)}` }), h('i', { style: `width:${w(from)}` })));
      const adds = Object.entries(c.add) as [keyof Attrs, number][];
      const then = { ...p, a: { ...p.a } };
      for (const [a, v] of adds) then.a[a] = Math.min(99, then.a[a] + v);
      const bars = adds.length > 4 ? [line('ALL SIX, +1 EACH', overall(p), overall(then), 'OVR ')] : adds.map(([a]) => line(ATTR_NAMES[a], p.a[a], then.a[a]));
      const el: HTMLButtonElement = h(
        'button',
        {
          class: 'lvcard' + (c.big ? ' big' : ''),
          style: `animation-delay:${0.12 + k * 0.09}s`,
          onclick: () => {
            if (took) return;
            took = true;
            takeLevel(p, c);
            ov.textContent = String(overall(p));
            audio.play('grit', { vol: 0.9 });
            audio.play('cheer', { vol: 0.6 });
            audio.buzz([25, 30, 70]);
            m.show();
            m.fx.hype = 0.8;
            m.fx.wave(0, 0, 16, '#ffd23f', 1.6, 0.5);
            m.fx.sparks(0, 0, 1, 40, '#ffe27a', 30);
            el.classList.add('took');
            cards.classList.add('out');
            setTimeout(() => el.isConnected && step(), 1150);
          },
        },
        h('h3', null, c.name),
        h('p', null, c.d),
        bars,
      );
      return el;
    };
    const cards = h('div', { class: 'lvcards' }, choices(p, gk).map(card));
    mount(
      scr(
        'lvscr',
        h('div', { class: 'lvhead' }, h('small', null, at % 5 === 0 ? 'BIG ONE' : 'LEVEL UP'), h('h1', null, h('em', null, `#${p.num}`), p.name.toUpperCase()), h('div', { class: 'lvnum' }, h('span', null, 'LV'), h('b', null, at)), h('div', { class: 'lvovr' }, ov, h('small', null, 'OVR'))),
        h('div', { class: 'lvask' }, 'WHAT’S HE BEEN WORKING ON?'),
        cards,
        h('div', { class: 'lvlater' }, btn('LATER', back, 'ghost sm')),
      ),
    );
  };
  step();
}
