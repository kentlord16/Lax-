// My Crew: your six down the left, whoever you've picked stood out on a floor in the middle, and everything about him on the right.
import { overall, ownNumbers, teamOverall } from '../data/teams';
import { audio } from '../game/audio';
import { SKIN, portrait } from '../game/render';
import { TRAITS, type Trait, traitsFor } from '../sim/traits';
import type { Attrs, PlayerDef } from '../sim/types';
import { ATTR_KEYS, ATTR_NAMES, CREATE_COST, TRAIT_MAX, learnTrait, myMan, newCustomPlayer, persist, save, traitCost, traitRoom, upgrade, upgradeCost } from '../store';
import { type Kid, btn, h, modal, mount, roll, scr, seg, toast, topBar } from './dom';
import { LV_MAX, needFor, progress } from '../level';
import { soloStage } from './game';
import { mirror } from './mirror';
import { levelScreen } from './levels';
import { kitCard } from './kit';
import { lockerBtn } from './locker';
import { mainMenu } from './menus';
import { cardScreen } from './you';

const SLOT_ROLE = ['POINT · FACE-OFFS', 'SHOOTER', 'SHOOTER', 'CREASE', 'CREASE', 'IN GOAL'];
const HELMETS = ['#TEAM', '#f1f1f1', '#17181c', '#c9ced6'];
const GLOVES = ['#TEAM', '#f1f1f1', '#17181c'];
const TABS = ['SKILLS', 'TRAIT', 'LOOK', 'BENCH'];

let sel = 0;
let tab = 0;

export function crewScreen() {
  const crew = save.crew;
  if (sel > 5) sel = 0;
  const m = soloStage({ id: sel, left: 0.07 });
  const cashEl = h('div', { class: 'cash' }, `$${save.cash}`);
  const ovrEl = h('small', null, '');
  const listEl = h('div', { class: 'cwlist' });
  const headEl = h('div', { class: 'cwhead' });
  const tabsEl = h('div', { class: 'cwtabs' });
  const bodyEl = h('div', { class: 'cwbody' });
  // (no 3D: a drawing of him instead)
  const pic = m.r.gl ? null : h('canvas', { class: 'cwpic' });

  /** What's changed is on him: kit, number, all of it. */
  const dress = () => {
    m.redress({ ...crew });
    if (pic) requestAnimationFrame(() => portrait(pic, crew, sel));
  };
  const spent = (was: number) => roll(cashEl, was, save.cash, 0, 420);
  const saved = () => {
    persist();
    dress();
    drawList();
  };

  const go = (i: number) => {
    if (i === sel) return m.show();
    sel = i;
    audio.play('click');
    m.swapHero(i);
    dress();
    drawList();
    drawMan();
  };

  const drawList = () => {
    ovrEl.textContent = `${teamOverall(crew)} OVR`;
    listEl.replaceChildren(
      ...crew.roster.map((p, i) =>
        h(
          'button',
          { class: 'cwrow' + (i === sel ? ' on' : '') + (p.up ? ' up' : ''), style: `--c1:${crew.c1}`, onclick: () => go(i) },
          h('b', { class: 'n' }, p.num),
          h('div', null, h('b', null, p.name, i === myMan() ? h('i', { class: 'cwc' }, 'C') : null), h('span', null, SLOT_ROLE[i], p.trait ? h('i', { style: `color:${TRAITS[p.trait].color}` }, ' ★') : null)),
          p.up ? h('i', { class: 'u' }, '▲') : null,
          h('b', { class: 'o' }, overall(p)),
        ),
      ),
    );
  };

  const field = (value: string, max: number, on: (v: string) => void, props: Record<string, any> = {}) =>
    h('input', { type: 'text', value, maxLength: max, spellcheck: false, autocomplete: 'off', ...props, onchange: (e: Event) => on((e.target as HTMLInputElement).value.trim()) });

  const drawMan = () => {
    const p = crew.roster[sel];
    headEl.replaceChildren(
      h(
        'div',
        { class: 'cwname' },
        h('span', null, '#'),
        h('input', {
          type: 'number',
          class: 'num',
          min: 0,
          max: 99,
          value: p.num,
          'aria-label': 'Number',
          onchange: (e: Event) => {
            p.num = Math.max(0, Math.min(99, Math.round(+(e.target as HTMLInputElement).value || 0)));
            ownNumbers(crew.roster, [myMan(), sel]);
            saved();
            drawMan();
          },
        }),
        field(p.name, 22, (v) => {
          p.name = v.slice(0, 22) || p.name;
          saved();
        }, { 'aria-label': 'Name' }),
        h('button', { class: 'cwovr', 'aria-label': 'His card', onclick: () => (audio.play('confirm'), cardScreen(crewScreen, sel)) }, h('b', null, overall(p)), h('small', null, 'CARD ▶')),
        sel < 5
          ? h('button', {
              class: 'cwcap' + (myMan() === sel ? ' on' : ''),
              'aria-label': 'Captain',
              onclick: () => {
                if (myMan() === sel) return toast(`${p.name.toUpperCase()} IS YOU`);
                crew.cap = p.id;
                save.made = true;
                audio.play('grit', { vol: 0.8 });
                m.show();
                toast(`${p.name.toUpperCase()} IS YOU NOW · HE'S GOT THE ARMBAND`);
                saved();
                drawMan();
              },
            }, 'C')
          : null,
      ),
      // (room for the pictures: how far he's come can wait)
      tab === 2 && !p.up ? '' : h(
        'div',
        { class: 'lvrow' + (p.up ? ' up' : '') },
        h('b', null, `LEVEL ${p.lv || 1}`),
        h('div', { class: 'bar' }, h('i', { style: `width:${(p.up ? 1 : progress(p)) * 100}%` })),
        p.up ? btn(`PICK ${p.up > 1 ? `${p.up} UPGRADES` : 'AN UPGRADE'} ▲`, () => levelScreen(crewScreen), 'sm pri') : h('small', null, (p.lv || 1) >= LV_MAX ? 'AS GOOD AS HE GETS' : `${p.xp || 0} / ${needFor(p.lv || 1)} XP`),
      ),
    );
    tabsEl.replaceChildren(
      ...TABS.map((t, i) =>
        h(
          'button',
          {
            class: i === tab ? 'on' : '',
            onclick: () => {
              audio.play('click');
              tab = i;
              if (i !== 2) (m.mirror(false), dress());
              drawMan();
              bodyEl.scrollTop = 0;
            },
          },
          t,
          i === 1 && p.trait ? h('i', { style: `color:${TRAITS[p.trait].color}` }, ' ★') : i === 3 && save.bench.length ? h('i', null, ` ${save.bench.length}`) : null,
        ),
      ),
    );
    bodyEl.replaceChildren(...([skills, trait, look, bench][tab](p).filter(Boolean) as Node[]));
  };

  // ---- what he's good at
  const skills = (p: PlayerDef): Kid[] =>
    ATTR_KEYS.filter((k) => (sel === 5 ? k === 'gk' || k === 'stk' || k === 'spd' : k !== 'gk')).map((k: keyof Attrs, at) => {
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
              const was = save.cash;
              if (!upgrade(p, k)) return;
              audio.play('cash');
              audio.buzz(18);
              m.fx.sparks(0, 0, 3.4, 12, '#ffe27a', 16);
              spent(was);
              drawList();
              drawMan();
              bodyEl.children[at]?.classList.add('bump');
            },
          },
          p.a[k] >= 99 ? 'MAX' : `+1 · $${cost}`,
        ),
      );
    });

  // ---- what he's known for
  const trait = (p: PlayerDef): Kid[] => {
    const cost = traitCost(crew, p);
    const T = p.trait ? TRAITS[p.trait] : null;
    const off = T && T.gk !== (sel === 5);
    const room = traitRoom(crew, p);
    const has = crew.roster.filter((q) => q.trait).length;
    const teach = (k: Trait) =>
      modal(
        `${TRAITS[k].name}`,
        [h('p', null, TRAITS[k].desc), h('p', null, `Teach it to ${p.name} for $${cost}?${p.trait ? ` ${T!.name} is gone for good.` : ''}`)],
        [
          ['NEVER MIND', () => {}, 'ghost'],
          [
            `TEACH HIM · $${cost}`,
            () => {
              const was = save.cash;
              if (!learnTrait(crew, p, k)) return;
              audio.play('grit');
              toast(`${p.name.toUpperCase()} LEARNED ${TRAITS[k].name}`);
              spent(was);
              m.show();
              m.fx.sparks(0, 0, 3.4, 34, TRAITS[k].color, 26);
              drawList();
              drawMan();
            },
            'pri',
          ],
        ],
      );
    return [
      h('p', { class: 'cwnote' }, off ? `${T!.name} does nothing in this spot.` : T ? `Retraining costs $${cost}.` : room ? `Teach him one for $${cost}. ${has} of ${TRAIT_MAX} taken in this crew.` : `This crew already has its ${TRAIT_MAX}. Retrain one of them instead.`),
      ...traitsFor(sel === 5 ? 'G' : p.pos).map((k: Trait) =>
        h(
          'button',
          {
            class: 'trait pick' + (p.trait === k ? ' on' : ''),
            style: `--tc:${TRAITS[k].color}`,
            disabled: p.trait !== k && (!room || save.cash < cost),
            onclick: () => (p.trait === k ? m.show() : (audio.play('click'), teach(k))),
          },
          h('b', null, '★ ' + TRAITS[k].name, p.trait === k ? h('em', null, 'HIS') : null),
          h('span', null, TRAITS[k].desc),
        ),
      ),
    ];
  };

  // ---- how he looks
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
            saved();
            drawMan();
          },
        }),
      ),
    );
  const row = (name: string, ...k: Kid[]) => h('div', { class: 'cwset' }, h('span', null, name), ...k);
  /** Drag it and he grows (or shrinks) as you watch. */
  const slide = (p: PlayerDef, k: 'build' | 'mass', min: number, max: number, was: number) =>
    h('input', { type: 'range', min, max, step: 0.02, value: p.look[k] ?? was, 'aria-label': k === 'build' ? 'Height' : 'Weight', oninput: (e: Event) => {
      p.look[k] = +(e.target as HTMLInputElement).value;
      m.looks(p.look, false);
      if (pic) portrait(pic, crew, sel);
    }, onchange: persist });
  const two = (a: Kid, b: Kid) => h('div', { class: 'cwtwo' }, a, b);
  const look = (): Kid[] => [mirror({ crew, slot: sel, stage: m, saved, body: build })];
  const build = (p: PlayerDef): Kid[] => [
    sel < 5
      ? row('PLAYS', seg([['FORWARD', 'F'], ['TRANSITION', 'T'], ['DEFENCE', 'D']] as [string, string][], p.pos, (v) => {
          p.pos = v as PlayerDef['pos'];
          saved();
        }))
      : h('p', { class: 'cwnote' }, 'The last spot always plays goal.'),
    two(
      row('SHOOTS', seg([['RIGHT', 1], ['LEFT', -1]] as [string, number][], p.hand, (v) => {
        p.hand = v as 1 | -1;
        saved();
      })),
      row('GLOVES', sw(GLOVES, p.look.gloves, (i) => (p.look.gloves = i))),
    ),
    two(row('HEIGHT', slide(p, 'build', 0.9, 1.18, 1)), sel < 5 ? row('WEIGHT', slide(p, 'mass', -1, 1, 0)) : row('HELMET', sw(HELMETS, p.look.helmet, (i) => (p.look.helmet = i)))),
    row('SKIN', sw(SKIN, p.look.skin, (i) => (p.look.skin = i))),
  ];

  // ---- who's waiting for his spot
  const bench = (p: PlayerDef): Kid[] => [
    btn(save.bench.length || save.stats.games ? `CREATE A PLAYER · $${CREATE_COST}` : 'CREATE A PLAYER · FREE', create, 'sm cwnew'),
    save.bench.length ? h('p', { class: 'cwnote' }, `Tap somebody to put him in for ${p.name}.`) : h('p', { class: 'cwnote' }, 'Nobody waiting. Take blocks in the Circuit and their best men come over to you.'),
    ...save.bench.map((bp, i) =>
      h(
        'button',
        {
          class: 'cwrow b',
          style: `--c1:${crew.c1}`,
          onclick: () => {
            if (sel === 5) bp.pos = 'G';
            else if (bp.pos === 'G') bp.pos = 'T';
            crew.roster[sel] = bp;
            save.bench[i] = p;
            persist();
            audio.play('confirm');
            m.swapHero(sel);
            dress();
            drawList();
            drawMan();
          },
        },
        h('b', { class: 'n' }, bp.num),
        h('div', null, h('b', null, bp.name), h('span', null, sel === 5 ? `GOALIE ${Math.round(bp.a.gk)}` : `SPD ${Math.round(bp.a.spd)} · SHT ${Math.round(bp.a.sht)} · DEF ${Math.round(bp.a.def)} · TGH ${Math.round(bp.a.tgh)}`, bp.trait ? h('i', { style: `color:${TRAITS[bp.trait].color}` }, ` ★ ${TRAITS[bp.trait].name}`) : null)),
        h('b', { class: 'o' }, overall(bp)),
      ),
    ),
  ];

  const create = () => {
    const free = !save.bench.length && !save.stats.games;
    if (!free && save.cash < CREATE_COST) return toast('NOT ENOUGH CASH');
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
            const was = save.cash;
            if (!free) save.cash -= CREATE_COST;
            const np = newCustomPlayer(sel === 5 ? 'G' : pos);
            save.bench.push(crew.roster[sel]);
            crew.roster[sel] = np;
            persist();
            audio.play('cash');
            spent(was);
            tab = 2;
            m.swapHero(sel);
            dress();
            drawList();
            drawMan();
          },
          'pri',
        ],
      ],
    );
  };

  const kitEl = h('button', { class: 'cwkit' + (save.hued ? '' : ' new'), 'aria-label': 'Your colours', onclick: () => {
      audio.play('click');
      save.hued = true;
      kitEl.classList.remove('new');
      kitCard(crew, () => (dress(), drawKit()), saved);
    } });
  const drawKit = () => kitEl.replaceChildren(...[crew.c1, crew.c2, crew.c3].map((c) => h('i', { style: `background:${c}` })));
  drawKit();

  mount(
    scr(
      'live crewx',
      topBar(['MY CREW', ovrEl], mainMenu, h('div', { class: 'grow' }), cashEl),
      pic,
      h('button', { class: 'cwtap', 'aria-label': 'Show off', onclick: () => m.show() }),
      h(
        'div',
        { class: 'cwleft' },
        h(
          'div',
          { class: 'cwteam' },
          field(crew.name, 20, (v) => {
            crew.name = v.slice(0, 20) || crew.name;
            saved();
          }, { 'aria-label': 'Crew name' }),
          h(
            'div',
            null,
            field(crew.abbr, 3, (v) => {
              crew.abbr = (v.toUpperCase().slice(0, 3) || crew.abbr).replace(/[^A-Z0-9]/g, '') || 'YOU';
              saved();
            }, { class: 'ab', 'aria-label': 'Three letters' }),
            kitEl,
          ),
        ),
        listEl,
        lockerBtn(crewScreen, 'cwlock'),
      ),
      h('div', { class: 'cwright' }, headEl, tabsEl, bodyEl),
    ),
  );
  dress();
  drawList();
  drawMan();
}
