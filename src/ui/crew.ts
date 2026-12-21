// My Crew: team identity, lineup, create / edit / upgrade players.
import { CELLYS, cellyById } from '../data/cellys';
import { overall, teamOverall } from '../data/teams';
import { audio } from '../game/audio';
import { SKIN, portrait } from '../game/render';
import { TRAITS, type Trait, traitsFor } from '../sim/traits';
import type { PlayerDef } from '../sim/types';
import { ATTR_KEYS, ATTR_NAMES, CREATE_COST, TRAIT_MAX, buyCelly, learnTrait, newCustomPlayer, persist, save, traitCost, traitRoom, upgrade, upgradeCost } from '../store';
import { btn, h, modal, mount, scr, seg, toast, topBar } from './dom';
import { startDemo } from './game';
import { mainMenu } from './menus';

const POS_NAME: Record<string, string> = { F: 'FORWARD', T: 'TRANSITION', D: 'DEFENCE', G: 'GOALIE' };
const SLOT_ROLE = ['POINT / FACE-OFFS', 'SHOOTER', 'SHOOTER', 'CREASE', 'CREASE', 'IN GOAL'];
const HELMETS = ['#TEAM', '#f1f1f1', '#17181c', '#c9ced6'];
const GLOVES = ['#TEAM', '#f1f1f1', '#17181c'];

let sel = 0;

export function crewScreen() {
  startDemo();
  const crew = save.crew;
  const cashEl = h('div', { class: 'cash' }, `$${save.cash}`);
  const listEl = h('div');
  const editEl = h('div', { class: 'grow', style: 'min-width:0' });
  const ovrEl = h('small', null, '');

  const drawList = () => {
    ovrEl.textContent = `${teamOverall(crew)} OVR`;
    cashEl.textContent = `$${save.cash}`;
    listEl.replaceChildren(
      ...crew.roster.map((p, i) => {
        const cv = h('canvas');
        const row = h(
          'div',
          {
            class: 'pl' + (i === sel ? ' sel' : ''),
            onclick: () => {
              audio.play('click');
              sel = i;
              drawList();
              drawEdit();
            },
          },
          cv,
          h('div', { class: 'nm' }, h('b', null, `#${p.num} ${p.name}`), h('span', null, SLOT_ROLE[i], p.trait ? h('i', { class: 'trtag', style: `--tc:${TRAITS[p.trait].color}` }, '★ ' + TRAITS[p.trait].name) : null)),
          h('div', { class: 'ov' }, overall(p)),
        );
        requestAnimationFrame(() => portrait(cv, crew, i));
        return row;
      }),
    );
  };

  const drawEdit = () => {
    const p = crew.roster[sel];
    const refresh = () => {
      persist();
      drawList();
    };
    const big = h('canvas', { style: 'width:92px;height:112px;background:#0d0e11;flex:none' });
    requestAnimationFrame(() => portrait(big, crew, sel));
    const sw = (opts: string[], cur: number, on: (i: number) => void) =>
      h(
        'div',
        { class: 'swatches' },
        opts.map((c, i) =>
          h('button', {
            class: i === cur ? 'on' : '',
            style: `background:${c === '#TEAM' ? `linear-gradient(135deg, ${crew.c1} 50%, ${crew.c2} 50%)` : c}`,
            onclick: () => {
              audio.play('click');
              on(i);
              refresh();
              drawEdit();
            },
          }),
        ),
      );
    const attrs = ATTR_KEYS.filter((k) => (sel === 5 ? k === 'gk' || k === 'stk' || k === 'spd' : k !== 'gk')).map((k) => {
      const cost = upgradeCost(p.a[k]);
      return h(
        'div',
        { class: 'attr' },
        h('label', null, ATTR_NAMES[k]),
        h('div', { class: 'bar' }, h('i', { style: `width:${((p.a[k] - 40) / 59) * 100}%` })),
        h('b', null, Math.round(p.a[k])),
        h(
          'button',
          {
            class: 'up',
            disabled: p.a[k] >= 99 || save.cash < cost,
            onclick: () => {
              if (upgrade(p, k)) {
                audio.play('cash');
                drawList();
                drawEdit();
              }
            },
          },
          p.a[k] >= 99 ? 'MAX' : `+1 · $${cost}`,
        ),
      );
    });
    editEl.replaceChildren(
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'row' },
          big,
          h(
            'div',
            { class: 'col grow' },
            h('input', {
              type: 'text',
              value: p.name,
              maxLength: 22,
              onchange: (e: Event) => {
                p.name = (e.target as HTMLInputElement).value.trim().slice(0, 22) || p.name;
                refresh();
              },
            }),
            h(
              'div',
              { class: 'row', style: 'align-items:center;gap:8px' },
              h('span', { class: 'lbl', style: 'margin:0' }, '#'),
              h('input', {
                type: 'number',
                min: 0,
                max: 99,
                value: p.num,
                style: 'width:74px',
                onchange: (e: Event) => {
                  p.num = Math.max(0, Math.min(99, Math.round(+(e.target as HTMLInputElement).value || 0)));
                  refresh();
                  drawEdit();
                },
              }),
              seg([['RIGHTY', 1], ['LEFTY', -1]] as [string, number][], p.hand, (v) => {
                p.hand = v as 1 | -1;
                refresh();
              }),
            ),
            sel < 5
              ? seg([['FORWARD', 'F'], ['TRANSITION', 'T'], ['DEFENCE', 'D']] as [string, string][], p.pos, (v) => {
                  p.pos = v as PlayerDef['pos'];
                  refresh();
                })
              : h('div', { class: 'note' }, 'The last slot always plays goal.'),
          ),
        ),
        h('div', { style: 'margin-top:8px' }, attrs),
        traitRow(p),
        h(
          'div',
          { class: 'row', style: 'margin-top:8px;flex-wrap:wrap;align-items:center' },
          h('div', { class: 'col' }, h('div', { class: 'lbl' }, 'SKIN'), sw(SKIN, p.look.skin, (i) => (p.look.skin = i))),
          h('div', { class: 'col' }, h('div', { class: 'lbl' }, 'HELMET'), sw(HELMETS, p.look.helmet, (i) => (p.look.helmet = i))),
          h('div', { class: 'col' }, h('div', { class: 'lbl' }, 'GLOVES'), sw(GLOVES, p.look.gloves, (i) => (p.look.gloves = i))),
          h(
            'div',
            { class: 'col' },
            h('div', { class: 'lbl' }, 'HAIR'),
            seg([['SHORT', 0], ['FLOW', 1], ['LONG', 2], ['BEARD', 3]] as [string, number][], p.look.hair | 0, (i) => {
              audio.play('click');
              p.look.hair = i;
              refresh();
              drawEdit();
            }),
          ),
          h(
            'div',
            { class: 'col grow', style: 'min-width:110px' },
            h('div', { class: 'lbl' }, 'BUILD'),
            h('input', {
              type: 'range',
              min: 0.9,
              max: 1.18,
              step: 0.02,
              value: p.look.build,
              oninput: (e: Event) => {
                p.look.build = +(e.target as HTMLInputElement).value;
                portrait(big, crew, sel);
              },
              onchange: refresh,
            }),
          ),
        ),
        h('div', { class: 'foot', style: 'justify-content:flex-start;margin-top:10px' }, btn(`SWAP FROM BENCH (${save.bench.length})`, bench, 'sm'), btn(save.bench.length || save.stats.games ? `CREATE A PLAYER · $${CREATE_COST}` : 'CREATE A PLAYER · FREE', create, 'sm')),
      ),
    );
  };

  /** The player's signature trait, and the way to learn one. */
  const traitRow = (p: PlayerDef) => {
    const T = p.trait ? TRAITS[p.trait] : null;
    const off = p.trait && T!.gk !== (sel === 5);
    return h(
      'div',
      { class: 'trait' + (T ? '' : ' none'), style: T ? `--tc:${T.color}` : '' },
      h('div', { class: 'grow' }, h('b', null, T ? '★ ' + T.name : 'NO SIGNATURE TRAIT'), h('span', null, off ? 'Does nothing in this spot.' : T ? T.desc : `Teach him one. A crew can carry ${TRAIT_MAX}.`)),
      btn(p.trait ? 'RETRAIN' : 'LEARN', () => pickTrait(p), 'sm' + (p.trait ? ' ghost' : '')),
    );
  };

  const pickTrait = (p: PlayerDef) => {
    if (!traitRoom(crew, p)) {
      toast(`YOUR CREW ALREADY HAS ${TRAIT_MAX} TRAITS`);
      return;
    }
    const cost = traitCost(crew, p);
    let close = () => {};
    const opts = traitsFor(sel === 5 ? 'G' : p.pos).map((k: Trait) =>
      h(
        'button',
        {
          class: 'trait pick' + (p.trait === k ? ' on' : ''),
          style: `--tc:${TRAITS[k].color}`,
          disabled: p.trait === k || save.cash < cost,
          onclick: () => {
            if (learnTrait(crew, p, k)) {
              audio.play('cash');
              close();
              toast(`${p.name.toUpperCase()} LEARNED ${TRAITS[k].name}`);
              drawList();
              drawEdit();
            }
          },
        },
        h('b', null, '★ ' + TRAITS[k].name),
        h('span', null, TRAITS[k].desc),
      ),
    );
    close = modal(
      p.trait ? 'RETRAIN' : 'SIGNATURE TRAIT',
      [h('p', null, `${p.name} learns one. $${cost}${save.cash < cost ? ` · you have $${save.cash}` : ''}.${p.trait ? ' The old one is gone.' : ''}`), h('div', { class: 'tropts' }, opts)],
      [['NEVER MIND', () => {}, 'ghost']],
    );
  };

  const create = () => {
    const free = !save.bench.length && !save.stats.games;
    if (!free && save.cash < CREATE_COST) {
      toast('NOT ENOUGH CASH');
      return;
    }
    let pos: PlayerDef['pos'] = 'F';
    modal(
      'CREATE A PLAYER',
      [
        h('p', null, 'A raw 63-overall kid from the neighbourhood. He goes straight into the selected lineup spot; whoever was there moves to the bench. Name him, dress him, build him up.'),
        sel < 5 ? seg([['FORWARD', 'F'], ['TRANSITION', 'T'], ['DEFENCE', 'D']] as [string, string][], pos, (v) => (pos = v as PlayerDef['pos'])) : h('p', null, 'He will play goal.'),
      ],
      [
        ['NEVER MIND', () => {}, 'ghost'],
        [
          free ? 'CREATE' : `CREATE · $${CREATE_COST}`,
          () => {
            if (!free) save.cash -= CREATE_COST;
            const np = newCustomPlayer(sel === 5 ? 'G' : pos);
            save.bench.push(crew.roster[sel]);
            crew.roster[sel] = np;
            persist();
            audio.play('cash');
            drawList();
            drawEdit();
          },
          'pri',
        ],
      ],
    );
  };

  const bench = () => {
    if (!save.bench.length) {
      toast('NOBODY ON THE BENCH YET');
      return;
    }
    const rows = save.bench.map((bp, i) =>
      h(
        'div',
        {
          class: 'pl',
          onclick: () => {
            const out = crew.roster[sel];
            if (sel === 5) bp.pos = 'G';
            else if (bp.pos === 'G') bp.pos = 'T';
            crew.roster[sel] = bp;
            save.bench[i] = out;
            persist();
            audio.play('confirm');
            ov.remove();
            drawList();
            drawEdit();
          },
        },
        h('div', { class: 'nm' }, h('b', null, `#${bp.num} ${bp.name}`), h('span', null, `${POS_NAME[bp.pos]} · SPD ${bp.a.spd} · SHT ${bp.a.sht} · DEF ${bp.a.def} · TGH ${bp.a.tgh} · GK ${bp.a.gk}`)),
        h('div', { class: 'ov' }, overall(bp)),
      ),
    );
    const ov = h('div', { class: 'over' }, h('div', { class: 'modal', style: 'min-width:min(440px,92vw)' }, h('h2', null, 'BENCH'), h('p', null, `Tap a player to swap him in for ${crew.roster[sel].name}.`), rows, h('div', { class: 'foot' }, btn('CLOSE', () => ov.remove(), 'ghost'))));
    document.getElementById('ui')!.appendChild(ov);
  };

  /** The celebration locker: buy one with cash, put on any you own. */
  const cellyBtn = h('button', { class: 'btn sm celbtn' });
  const drawCellyBtn = () => {
    cellyBtn.replaceChildren(h('span', null, 'GOAL CELLY'), h('b', null, cellyById(save.celly).name));
  };
  drawCellyBtn();
  cellyBtn.onclick = () => {
    audio.play('click');
    const list = h('div', { class: 'cels' });
    const draw = () => {
      const own = save.cellys ?? [];
      const on = cellyById(save.celly).id;
      list.replaceChildren(
        ...CELLYS.map((c) => {
          const got = c.cost === 0 || own.includes(c.id);
          const tag = c.id === on ? 'ON' : got ? 'USE' : `$${c.cost}`;
          return h(
            'button',
            {
              class: 'cel' + (c.id === on ? ' on' : '') + (!got && save.cash < c.cost ? ' poor' : ''),
              onclick: () => {
                if (c.id === on) return;
                if (!got && save.cash < c.cost) {
                  audio.play('back');
                  toast(`NEED $${c.cost - save.cash} MORE`);
                  return;
                }
                buyCelly(c.id);
                audio.play(got ? 'click' : 'cash');
                if (!got) toast(`${c.name} · YOURS`);
                cashEl.textContent = `$${save.cash}`;
                drawCellyBtn();
                draw();
              },
            },
            h('div', null, h('b', null, c.name), h('span', null, c.d)),
            h('i', null, tag),
          );
        }),
      );
    };
    draw();
    const ov = h('div', { class: 'over' }, h('div', { class: 'modal', style: 'min-width:min(460px,92vw)' }, h('h2', null, 'GOAL CELLY'), h('p', null, 'What your scorer does after he buries one. Pure style, paid in cash.'), list, h('div', { class: 'foot' }, btn('DONE', () => ov.remove(), 'ghost'))));
    document.body.append(ov);
  };

  const colour = (key: 'c1' | 'c2' | 'c3') =>
    h('input', {
      type: 'color',
      value: crew[key],
      oninput: (e: Event) => {
        crew[key] = (e.target as HTMLInputElement).value;
      },
      onchange: () => {
        persist();
        drawList();
        drawEdit();
      },
    });

  const el = scr(
    'solid',
    topBar(['MY CREW', ovrEl], mainMenu, cashEl),
    h(
      'div',
      { class: 'body' },
      h(
        'div',
        { class: 'row' },
        h(
          'div',
          { class: 'col', style: 'width:min(300px,42vw);flex:none' },
          h(
            'div',
            { class: 'panel' },
            h('input', {
              type: 'text',
              value: crew.name,
              maxLength: 20,
              onchange: (e: Event) => {
                crew.name = (e.target as HTMLInputElement).value.trim().slice(0, 20) || crew.name;
                persist();
              },
            }),
            h(
              'div',
              { class: 'row', style: 'margin-top:6px;align-items:center;gap:6px' },
              h('input', {
                type: 'text',
                value: crew.abbr,
                maxLength: 3,
                style: 'width:70px;text-transform:uppercase',
                onchange: (e: Event) => {
                  crew.abbr = ((e.target as HTMLInputElement).value.trim().toUpperCase().slice(0, 3) || crew.abbr).replace(/[^A-Z0-9]/g, '') || 'YOU';
                  persist();
                },
              }),
              colour('c1'),
              colour('c2'),
              colour('c3'),
            ),
            cellyBtn,
          ),
          listEl,
        ),
        editEl,
      ),
    ),
  );
  mount(el);
  drawList();
  drawEdit();
}
