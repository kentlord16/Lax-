// Your crew's colours: some kits that go together, or mix your own. It's on your man behind it as you tap.
import { audio } from '../game/audio';
import type { TeamDef } from '../sim/types';
import { btn, h, root } from './dom';

type Key = 'c1' | 'c2' | 'c3';
const PARTS: [Key, string][] = [
  ['c1', 'JERSEY'],
  ['c2', 'TRIM'],
  ['c3', 'THIRD'],
];

/** Name, jersey, trim, third. */
export const KITS: [string, string, string, string][] = [
  ['CONCRETE', '#1f6feb', '#f5f5f5', '#0b0d12'],
  ['BLACKOUT', '#1b1d22', '#ffe14a', '#f1f1f1'],
  ['CHERRY', '#d3122f', '#ffffff', '#2a0610'],
  ['HI-VIS', '#d3ee1f', '#17181c', '#ff6a1a'],
  ['MINT', '#35d3a7', '#0f2f2b', '#f4fff9'],
  ['SUNDOWN', '#ff6236', '#ffd166', '#3b1240'],
  ['GRAPE', '#7434d6', '#ffb0f0', '#170a2c'],
  ['BONE', '#efe7d4', '#b3261e', '#2a2320'],
  ['FOREST', '#12573c', '#ecd9a0', '#0a1a14'],
  ['ICE', '#d8f1ff', '#2a8fd6', '#0c2338'],
  ['GUM', '#ff5aa6', '#ffffff', '#3d0f2a'],
  ['TANG', '#ff8a14', '#14213d', '#ffffff'],
];
const INKS = [
  '#f5f5f5', '#c0c7d1', '#6b7078', '#17181c', '#5b3a1e', '#b98a4a', '#efe7d4', '#ffe14a',
  '#ffb81c', '#ff8a14', '#ff5a1f', '#e02d2d', '#b3121d', '#7a1e2c', '#ff5aa6', '#c93ad1',
  '#7434d6', '#3b1f7a', '#14213d', '#1f4fd1', '#1f8feb', '#5cc8ff', '#1aa6a6', '#35d3a7',
  '#2bd65b', '#12753c', '#0f3d2a', '#d3ee1f',
];

/** The card. `on` hears every tap (put it on him), `done` when it's shut. */
export function kitCard(crew: TeamDef, on: () => void, done: () => void) {
  let part: Key = 'c1';
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const ours = (c: string) => INKS.some((q) => same(q, c)) || KITS.some((k) => k.some((q) => same(q, c)));
  const kitsEl = h('div', { class: 'kcs' });
  const partsEl = h('div', { class: 'kcp' });
  const inksEl = h('div', { class: 'kci' });
  const put = (o: Partial<Record<Key, string>>) => {
    audio.play('click', { vol: 0.6 });
    Object.assign(crew, o);
    on();
    draw();
  };
  const draw = () => {
    kitsEl.replaceChildren(
      ...KITS.map(([name, c1, c2, c3]) => {
        const here = same(crew.c1, c1) && same(crew.c2, c2) && same(crew.c3, c3);
        return h('button', { class: 'kck' + (here ? ' on' : ''), style: `--a:${c1};--b:${c2};--c:${c3}`, onclick: () => put({ c1, c2, c3 }) }, h('i', null), h('b', null, name));
      }),
    );
    partsEl.replaceChildren(
      ...PARTS.map(([k, name]) =>
        h(
          'button',
          {
            class: k === part ? 'on' : '',
            onclick: () => {
              part = k;
              audio.play('click', { vol: 0.5 });
              draw();
            },
          },
          h('i', { style: `background:${crew[k]}` }),
          name,
        ),
      ),
    );
    inksEl.replaceChildren(
      ...INKS.map((c) => h('button', { class: same(crew[part], c) ? 'on' : '', style: `background:${c}`, 'aria-label': c, onclick: () => put({ [part]: c }) })),
      // (and for anybody who's got a colour in mind)
      h('label', { class: 'any' + (ours(crew[part]) ? '' : ' on') }, 'ANY', h('input', { type: 'color', value: crew[part], 'aria-label': 'Any colour', oninput: (e: Event) => { Object.assign(crew, { [part]: (e.target as HTMLInputElement).value }); on(); }, onchange: draw })),
    );
  };
  const shut = () => {
    ov.remove();
    done();
  };
  const ov = h('div', { class: 'over kitov', onclick: (e: Event) => e.target === ov && shut() }, h('div', { class: 'modal kitc' }, h('div', { class: 'kch' }, h('h2', null, 'YOUR COLOURS'), btn('DONE', shut, 'pri')), kitsEl, h('small', { class: 'kcm' }, 'OR MIX YOUR OWN'), partsEl, inksEl));
  draw();
  root.appendChild(ov);
}
