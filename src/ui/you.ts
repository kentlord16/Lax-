// YOU: the one in the crew who's you. Making him (the first thing after the drills), his card, and what tonight did for his
// career.
import { kindName } from '../bag';
import { careerOf, lastMark, nextMark, usual } from '../career';
import { type PlayStyle, STYLES, TEAMS, overall, playStyle, rollName, shortName } from '../data/teams';
import { audio } from '../game/audio';
import { gradeAt } from '../grade';
import { SKIN, portrait } from '../game/render';
import { TRAITS } from '../sim/traits';
import { type MyNight, myMan, persist, save, shareUrl } from '../store';
import { LV_MAX, needFor, progress } from '../level';
import { drawCard, nextStock, stockOf } from './cardart';
import { type Kid, btn, h, mount, scr, seg, toast, topBar } from './dom';
import { soloStage } from './game';
import { letterOf } from './gradeui';
import { soon } from './gearpic';
import { DICE, mirror } from './mirror';
import { perkPic } from './perkpic';
import { picture } from './photo';

const swatches = (cols: string[], cur: () => number, on: (i: number) => void) => {
  const el = h('div', { class: 'swatches' });
  const draw = () =>
    el.replaceChildren(
      ...cols.map((c, i) =>
        h('button', {
          class: i === cur() ? 'on' : '',
          'aria-label': 'Skin ' + (i + 1),
          style: `background:${c}`,
          onclick: () => {
            audio.play('click');
            on(i);
            draw();
          },
        }),
      ),
    );
  draw();
  return el;
};

/** Who are you? A face, a name and a number; then how you play. `fresh` is somebody's first time: he picks a style too. */
export function whoScreen(then: () => void, fresh = true) {
  const crew = save.crew;
  const slot = myMan();
  const p = crew.roster[slot];
  const m = soloStage({ id: slot, left: 0.25 });
  const plate = h('div', { class: 'yoplate' });
  const label = () => plate.replaceChildren(h('em', null, `#${p.num}`), h('b', null, shortName(p.name).toUpperCase()));
  const saved = () => {
    persist();
    m.redress({ ...crew });
    label();
  };
  const name = h('input', {
    type: 'text',
    value: p.name,
    maxLength: 22,
    spellcheck: false,
    autocomplete: 'off',
    'aria-label': 'Your name',
    onfocus: () => name.select(),
    oninput: () => {
      p.name = name.value.trim().slice(0, 22) || p.name;
      label();
    },
    onchange: () => {
      if (!name.value.trim()) name.value = p.name;
      saved();
    },
    onkeydown: (e: KeyboardEvent) => e.key === 'Enter' && name.blur(),
  });
  const num = h('input', {
    type: 'number',
    class: 'num',
    min: 0,
    max: 99,
    value: p.num,
    inputMode: 'numeric',
    'aria-label': 'Your number',
    onfocus: () => num.select(),
    onchange: () => {
      p.num = Math.max(0, Math.min(99, Math.round(+num.value || 0)));
      num.value = String(p.num);
      saved();
    },
  });
  const other = h('button', {
    class: 'yodice',
    'aria-label': 'Another name',
    html: DICE,
    onclick: () => {
      audio.play('dodge', { rate: 1.1 });
      p.name = name.value = rollName();
      p.num = Math.floor(Math.random() * 99) + 1;
      num.value = String(p.num);
      saved();
    },
  });
  // (what he's built like, with the rest of his face)
  const slide = (k: 'build' | 'mass', min: number, max: number, was: number) =>
    h('input', {
      type: 'range',
      min,
      max,
      step: 0.02,
      value: p.look[k] ?? was,
      'aria-label': k === 'build' ? 'Height' : 'Weight',
      oninput: (e: Event) => {
        p.look[k] = +(e.target as HTMLInputElement).value;
        m.looks(p.look, false);
      },
      onchange: persist,
    });
  const row = (n: string, ...k: Kid[]) => h('div', { class: 'cwset' }, h('span', null, n), ...k);
  const mir = h('div', { class: 'yomir' });
  let first = true;
  const face = () => {
    mir.replaceChildren(
      mirror({
        crew,
        slot,
        stage: m,
        saved,
        // (a new skin's no reason to lose your place)
        first: first ? 'HAIR' : undefined,
        body: () => [
          row('HEIGHT', slide('build', 0.9, 1.18, 1)),
          row('WEIGHT', slide('mass', -1, 1, 0)),
          row('SHOOTS', seg([['RIGHT', 1], ['LEFT', -1]] as [string, number][], p.hand, (v) => {
            p.hand = v as 1 | -1;
            saved();
          })),
        ],
      }),
    );
    first = false;
  };
  const go = () => {
    audio.play('confirm');
    name.blur();
    persist();
    fresh ? how() : done();
  };
  const el = scr(
    'live yoscr',
    h('div', { class: 'yohead' }, h('small', null, fresh ? 'EVERY CREW HAS A CAPTAIN' : 'YOUR CAPTAIN'), h('h1', null, 'WHO ARE YOU?')),
    plate,
    h(
      'div',
      { class: 'yopan' },
      h('div', { class: 'yoname' }, name, h('i', null, '#'), num, other),
      h('div', { class: 'yoskin' }, h('span', null, 'SKIN'), swatches(SKIN, () => p.look.skin, (i) => {
        p.look = { ...p.look, skin: i };
        saved();
        face();
      })),
      mir,
      h('div', { class: 'foot' }, btn(fresh ? 'THAT’S ME ▶' : 'DONE', go, 'pri big')),
    ),
  );
  label();
  m.redress({ ...crew });
  mount(el);
  face();
  m.mirror(true, true);
  audio.play('ready', { vol: 0.7 });

  /** Step two: three ways to play, and he's off. */
  const how = () => {
    m.mirror(false);
    let took = false;
    const card = (s: PlayStyle, k: number) => {
      const T = TRAITS[s.trait];
      const bar = (n: string, v: number) => h('div', { class: v > 73 ? 'hi' : '' }, h('small', null, n), h('div', { class: 'bar' }, h('i', { style: `width:${((v - 45) / 40) * 100}%` })));
      const back = h('canvas', { class: 'pab' });
      const him = h('canvas', { class: 'pah' });
      soon(() => him.isConnected && perkPic('s:' + s.id, back, him, crew, slot, TEAMS[2], slot));
      const c: HTMLButtonElement = h(
        'button',
        {
          class: 'yostyle',
          style: `--tc:${T.color};--rc:${T.color};animation-delay:${0.08 + k * 0.09}s`,
          onclick: () => {
            if (took) return;
            took = true;
            playStyle(p, s);
            c.classList.add('took');
            cards.classList.add('out');
            armband();
          },
        },
        h('i', { class: 'part' }, h('i', { class: 'pabox' }, back), him),
        h(
          'div',
          { class: 'pword' },
          h('h3', null, s.name),
          h('p', null, s.d),
          h('div', { class: 'yobars' }, bar('SPEED', s.a.spd), bar('SHOT', s.a.sht), bar('POWER', s.a.pow), bar('HANDS', s.a.stk), bar('TOUGH', s.a.tgh)),
          h('div', { class: 'yotr' }, h('b', null, `★ ${T.name}`), h('span', null, T.desc)),
        ),
      );
      return c;
    };
    const cards = h('div', { class: 'yostyles' }, STYLES.map(card));
    mount(scr('live yoscr yohow', h('div', { class: 'yohead' }, h('small', null, `#${p.num} ${p.name.toUpperCase()}`), h('h1', null, 'HOW DO YOU PLAY?')), cards));
    m.show();
  };
  const armband = () => {
    crew.cap = p.id;
    save.made = true;
    persist();
    m.redress({ ...crew });
    m.show();
    audio.play('horn', { vol: 0.5 });
    audio.play('cheer');
    audio.buzz([25, 30, 70]);
    m.fx.hype = 1;
    m.fx.glee = 1;
    m.fx.wave(0, 0, 16, '#ffd23f', 1.6, 0.5);
    m.fx.sparks(0, 0, 1, 40, '#ffe27a', 30);
    setTimeout(() => {
      if (!m.done && document.querySelector('.yohow'))
        mount(scr('live yoscr yodone', h('div', { class: 'yocap' }, h('small', null, 'YOUR CAPTAIN'), h('h1', null, shortName(p.name).toUpperCase()), h('p', null, `${crew.name} · ${overall(p)} OVERALL · ${stockOf(overall(p)).name} CARD`), btn('LET’S GO ▶', then, 'pri big'))));
    }, 650);
  };
  const done = () => {
    crew.cap = p.id;
    save.made = true;
    persist();
    then();
  };
}

/** Lean it about under your thumb and the light runs over it. */
function tilt(el: HTMLElement) {
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let held = false;
  const at = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  };
  el.addEventListener('pointerdown', (e) => {
    held = true;
    el.setPointerCapture(e.pointerId);
    at(e);
  });
  el.addEventListener('pointermove', (e) => (held || e.pointerType === 'mouse') && at(e));
  const off = () => (held = false);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  const t0 = performance.now();
  const step = (t: number) => {
    if (!el.isConnected && t > t0 + 400) return;
    // (left alone, it sways)
    const s = (t - t0) / 1000;
    const gx = held ? tx : Math.sin(s * 0.8) * 0.42;
    const gy = held ? ty : Math.sin(s * 0.55 + 1) * 0.26;
    x += (gx - x) * 0.12;
    y += (gy - y) * 0.12;
    el.style.setProperty('--rx', `${(-y * 13).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * 17).toFixed(2)}deg`);
    el.style.setProperty('--sx', `${(50 + x * 60).toFixed(1)}%`);
    el.style.setProperty('--sy', `${(50 + y * 40).toFixed(1)}%`);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Anybody's card, off the bench or on it: what he's done, what's next, and somewhere to send it. */
export function cardScreen(back: () => void, slot = myMan(), look?: () => void) {
  const crew = save.crew;
  const p = crew.roster[slot];
  const c = careerOf(p);
  const you = slot === myMan();
  const ovr = overall(p);
  const S = stockOf(ovr);
  const up = nextStock(ovr);
  const face = h('div', { class: 'yocard' }, h('div', { class: 'yowait' }));
  let pic: HTMLCanvasElement | null = null;
  void drawCard(crew, slot).then((cv) => {
    pic = cv;
    if (!face.isConnected) return;
    face.replaceChildren(cv, h('i', { class: 'yoshine s' + S.name.toLowerCase() }));
    face.classList.add('in');
    audio.play('pass', { rate: 0.7, vol: 0.5 });
  });
  tilt(face);
  const share = async () => {
    if (!pic) return;
    const s = await picture(pic, `concrete-lax-${p.num}.png`, `#${p.num} ${p.name}, ${ovr} overall${c.g ? `, ${c.g} career goal${c.g > 1 ? 's' : ''}` : ''}. Think your guy can take him?\nConcrete Lax ${shareUrl()}`, 'image/png');
    s.send();
  };
  const tile = (n: number | string, w: string) => h('div', null, h('b', null, n), h('small', null, w));
  const next = nextMark(c.g);
  const from = lastMark(c.g)?.g ?? 0;
  const avg = usual(c);
  mount(
    scr(
      'yocards',
      topBar([p.name.toUpperCase(), h('small', null, you ? 'THAT’S YOU' : 'CAREER')], back),
      h(
        'div',
        { class: 'yobody' },
        face,
        h(
          'div',
          { class: 'yoside' },
          h('div', { class: 'yogrid' }, tile(c.gp, 'GAMES'), tile(c.g, 'GOALS'), tile(c.a, 'ASSISTS'), tile(c.hit, 'HITS'), tile(c.hat, 'HAT TRICKS'), avg === null ? tile(c.bg || '–', 'BEST NIGHT') : h('div', null, letterOf(gradeAt(avg)), h('small', null, 'AVERAGE GRADE'))),
          h(
            'div',
            { class: 'yolv' },
            h('b', null, `LEVEL ${p.lv || 1}`),
            h('div', { class: 'bar' }, h('i', { style: `width:${(p.up ? 1 : progress(p)) * 100}%` })),
            h('small', null, p.up ? 'LEVEL UP WAITING' : (p.lv || 1) >= LV_MAX ? 'AS GOOD AS HE GETS' : `${p.xp || 0} / ${needFor(p.lv || 1)} XP`),
          ),
          you && slot < 5
            ? h(
                'div',
                { class: 'panel yonext' },
                h('h3', null, 'NEXT UP', h('em', null, `$${next.cash}${next.bag === undefined ? '' : ` + ${kindName(next.bag)}`}`)),
                h('div', { class: 'bounty' }, h('em', null, `${next.g - c.g} TO GO`), `${next.g} career goal${next.g > 1 ? 's' : ''}`, h('div', { class: 'bar' }, h('i', { style: `width:${((c.g - from) / (next.g - from)) * 100}%` }))),
              )
            : null,
          c.last.length
            ? h('div', { class: 'yolast' }, h('small', null, 'LAST FEW'), [...c.last].reverse().map(([g, a, w]) => h('span', { class: w ? 'w' : '' }, g || a ? `${g}G ${a}A` : '–')))
            : null,
          h('div', { class: 'yoend' }, h('p', { class: 'yostock' }, up ? ['That’s a ', h('b', { style: `color:${S.ink}` }, S.name), ' card. ', h('b', { style: `color:${up.ink}` }, up.name), ` at ${up.at} overall.`] : ['That’s a ', h('b', { style: `color:${S.ink}` }, S.name), ' card. They don’t make a better one.']),
          h('div', { class: 'foot' }, look ? btn('CHANGE HIS LOOK', look, 'ghost sm') : null, btn('SEND IT ▶', () => void share().catch(() => toast('COULD NOT SEND IT')), 'pri sm'))),
        ),
      ),
    ),
  );
}

/** His face, small, for a panel. */
function mugOf(slot: number) {
  const cv = h('canvas', null);
  soon(() => cv.isConnected && portrait(cv, save.crew, slot, false, false, 0.45, 'mug'));
  return cv;
}

/** Results: your own night, and what it did for the career. */
export function nightPanel(n: MyNight | undefined, open: () => void): HTMLElement | null {
  if (!n || n.slot > 4) return null;
  const p = save.crew.roster[n.slot];
  const next = nextMark(n.now);
  const from = lastMark(n.now)?.g ?? 0;
  const bits = [n.night.g ? `${n.night.g}G` : '', n.night.a ? `${n.night.a}A` : '', n.night.hit ? `${n.night.hit} HIT${n.night.hit > 1 ? 'S' : ''}` : '', n.night.ta ? `${n.night.ta} TA` : ''].filter(Boolean).join(' · ');
  return h(
    'button',
    { class: 'panel yonight', onclick: () => (audio.play('click'), open()) },
    mugOf(n.slot),
    h(
      'div',
      null,
      h('b', null, shortName(p.name).toUpperCase(), h('i', null, 'C')),
      h('span', null, bits || 'QUIET NIGHT'),
      n.marks.length
        ? n.marks.map((m) => h('em', { class: 'yomark' }, m.g > 1 ? `${m.g} CAREER GOALS` : m.name, h('u', null, `+$${m.cash}${m.bag === undefined ? '' : ` + ${kindName(m.bag)}`}`)))
        : [h('div', { class: 'bar' }, h('i', { style: `width:${((n.now - from) / (next.g - from)) * 100}%` })), h('small', null, `${n.now} CAREER GOAL${n.now === 1 ? '' : 'S'}`, h('u', null, `$${next.cash} AT ${next.g}`))],
    ),
  );
}
