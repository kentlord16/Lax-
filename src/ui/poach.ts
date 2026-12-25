// Beat a crew for the first time and one of theirs comes over to you: three of them step up, you pick one, he changes
// jersey on the spot and goes straight into the lineup if he's better than who's there.
import { overall, shortName, teamById } from '../data/teams';
import { audio } from '../game/audio';
import { portrait } from '../game/render';
import { TRAITS } from '../sim/traits';
import type { PlayerDef, TeamDef } from '../sim/types';
import { persist, save } from '../store';
import { btn, h, mount, scr } from './dom';

const POS = { F: 'FORWARD', T: 'TRANSITION', D: 'DEFENCE', G: 'GOALIE' };
const KEYS: [keyof PlayerDef['a'], string][] = [['spd', 'SPEED'], ['sht', 'SHOT'], ['stk', 'STICK'], ['tgh', 'TOUGH']];

/** Who he'd be in for: the weakest at his own job, or the weakest runner there is. */
function weakest(p: PlayerDef): number {
  const r = save.crew.roster;
  const at = [0, 1, 2, 3, 4];
  const same = at.filter((i) => r[i].pos === p.pos);
  return (same.length ? same : at).reduce((a, b) => (overall(r[b]) < overall(r[a]) ? b : a));
}

/** Somebody's still owed to you: the crew he's coming from. (He keeps, however you left the results.) */
export const owedPick = () => (save.pick?.length ? teamById(save.pick[0]) : undefined);

export function poachScreen(from: TeamDef, on: () => void) {
  const settled = () => {
    save.pick = (save.pick || []).filter((id) => id !== from.id);
    persist();
  };
  const pool = from.roster.slice(0, 5).sort((x, y) => overall(y) - overall(x)).slice(0, 3);
  let done = false;
  const foot = h('div', { class: 'foot' }, btn('NO THANKS', () => (settled(), on()), 'ghost'));
  const title = h('h1', null, 'POACH A PLAYER');
  const sub = h('p', null, `You beat the ${from.name.replace(/^The /, '')} on their own floor. One of them wants to run with a winner.`);
  const box = h(
    'div',
    { class: 'cards' },
    pool.map((p, k) => {
      const pic = h('canvas', { class: 'popic' });
      requestAnimationFrame(() => portrait(pic, from, from.roster.indexOf(p), false, false, 0.5));
      const slot = weakest(p);
      const up = overall(p) - overall(save.crew.roster[slot]);
      const t = p.trait ? TRAITS[p.trait] : null;
      const el = h(
        'button',
        { class: 'pocard', style: `--k1:${from.c1};--k2:${from.c2};animation-delay:${0.1 + k * 0.12}s`, onclick: () => sign(p, slot, el, pic) },
        pic,
        h('div', { class: 'poovr' }, h('b', null, overall(p)), h('small', null, POS[p.pos])),
        h(
          'div',
          { class: 'poinfo' },
          h('b', { class: 'poname' }, shortName(p.name)),
          h('small', null, p.name.includes('"') ? p.name.replace(/"[^"]*"\s*/, '') : `#${p.num}`),
          t ? h('div', { class: 'potrait', style: `--tc:${t.color}` }, h('b', null, `★ ${t.name}`), t.desc) : h('div', { class: 'pobars' }, KEYS.map(([a, n]) => h('div', null, h('small', null, n), h('div', { class: 'bar' }, h('i', { style: `width:${p.a[a]}%` }))))),
          h('em', { class: up > 0 ? 'up' : '' }, up > 0 ? `+${up} ON ${shortName(save.crew.roster[slot].name).toUpperCase()}` : 'ONE FOR THE BENCH'),
        ),
        h('span', { class: 'stampd' }, 'SIGNED'),
      );
      return el;
    }),
  );
  const el = scr('poach', h('div', { class: 'dhead' }, h('div', { class: 'grow' }, title, sub)), box, foot);
  el.style.setProperty('--k1', from.c1);
  el.style.setProperty('--k2', from.c2);

  function sign(p: PlayerDef, slot: number, card: HTMLElement, pic: HTMLCanvasElement) {
    if (done) return;
    done = true;
    const him: PlayerDef = JSON.parse(JSON.stringify(p));
    him.id = 'r-' + Date.now().toString(36);
    save.bench.push(him);
    settled();
    audio.play('bighit', { vol: 0.8 });
    audio.buzz([25, 30, 50]);
    card.classList.add('took');
    box.classList.add('done');
    // (his new jersey's on before the flash clears)
    setTimeout(() => {
      card.style.setProperty('--k1', save.crew.c1);
      card.style.setProperty('--k2', save.crew.c2);
      portrait(pic, { ...save.crew, roster: save.crew.roster.map((q, k) => (k === slot ? him : q)) }, slot, false, false, 0.5);
      audio.play('cash');
      audio.play('cheer', { vol: 0.7 });
    }, 260);
    title.textContent = 'WELCOME TO THE CREW';
    const out = save.crew.roster[slot];
    const better = overall(him) > overall(out);
    sub.textContent = better ? `Put him in for ${out.name} (${overall(out)}), or keep him on the bench for later.` : 'He starts on the bench. Put him in from MY CREW whenever you like.';
    const start = () => {
      save.crew.roster[slot] = him;
      save.bench[save.bench.indexOf(him)] = out;
      persist();
      audio.play('confirm');
      on();
    };
    foot.replaceChildren(...(better ? [btn('ON THE BENCH', on, 'ghost'), btn('PUT HIM IN ▶', start, 'pri big', `${overall(out)} → ${overall(him)}`)] : [btn('CONTINUE ▶', on, 'pri big')]));
  }
  mount(el);
  audio.play('boards', { vol: 0.6 });
}
