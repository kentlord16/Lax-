// Settings: down one side what there is to change, on the other your man to try it out on.
import { adChoices, adsOn } from '../ads';
import { openSave, packSave } from '../backup';
import { teamOverall } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import { CALM } from '../game/fx';
import { defaultServer } from '../game/net';
import { type GfxMode, SAVER, gfxQ, hudScale, setGfx } from '../game/render';
import { blown, dense } from '../fit';
import { canSend, send } from '../share';
import { askNudge, canNudge, native } from '../shell';
import { type Save, myMan, oldSave, persist, resetSave, save, swapSave } from '../store';
import { type Kid, btn, brag, h, ico, modal, mount, scr, seg, toast, topBar } from './dom';
import { beginSchool, heroJolt, standOn } from './game';
import { canInstall, install } from './install';
import { mainMenu } from './menus';
import { newsCard } from './news';
import { padEditor, padOf, paintPad } from './padedit';
import { playbook } from './playbook';

/** Everything in here that something else has to be told about. */
export function applySettings() {
  const s = save.settings;
  Object.assign(audio.vol, { sfx: s.sfx, music: s.music, voice: s.voice, crowd: s.crowd });
  audio.applyVol();
  CALM.shake = s.shake;
  CALM.flash = s.flash ? 1 : 0;
  SAVER.on = s.saver;
}

export function goFull() {
  // (the app's got it all already)
  if (native()) return;
  const el: any = document.documentElement;
  try {
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
    Promise.resolve(p)
      .then(() => (screen.orientation as any)?.lock?.('landscape'))
      .catch(() => {});
  } catch {
    /* desktop or unsupported */
  }
}

const TABS = [
  ['sound', 'SOUND'],
  ['pad', 'CONTROLS'],
  ['picture', 'PICTURE'],
  ['play', 'GAME'],
  ['keep', 'YOUR SAVE'],
  ['about', 'ABOUT'],
] as const;
type Tab = (typeof TABS)[number][0];
let tab: Tab = 'sound';

const row = (name: string, note: string, ctl: Kid, cls = '') => h('div', { class: 'sxr ' + cls }, h('div', null, h('b', null, name), note ? h('small', null, note) : null), ctl);

type Num = 'sfx' | 'music' | 'voice' | 'crowd' | 'zoom';
function dial(at: number, min: number, max: number, on: (v: number) => void, end?: () => void) {
  const n = h('em');
  const paint = (v: number) => {
    n.textContent = `${Math.round(v * 100)}%`;
    el.style.setProperty('--v', `${((v - min) / (max - min)) * 100}%`);
  };
  const el = h('input', {
    type: 'range',
    min,
    max,
    step: 0.05,
    value: at,
    oninput: () => {
      paint(+el.value);
      on(+el.value);
    },
    onchange: end,
  });
  paint(at);
  return h('div', { class: 'sxd' }, el, n);
}
const level = (k: Num, min: number, max: number, end?: () => void) =>
  dial(
    save.settings[k],
    min,
    max,
    (v) => {
      save.settings[k] = v;
      applySettings();
      persist();
    },
    end,
  );

type Bit = 'vibrate' | 'lefty' | 'autoSprint' | 'replays' | 'hints' | 'gameMusic' | 'fights' | 'chirp' | 'broadcast' | 'flash' | 'saver';
function flip(on: boolean, set: (v: boolean) => void) {
  const el = h(
    'button',
    {
      class: 'sxf' + (on ? ' on' : ''),
      role: 'switch',
      'aria-checked': String(on),
      onclick: () => {
        on = !on;
        el.classList.toggle('on', on);
        el.setAttribute('aria-checked', String(on));
        el.querySelector('span')!.textContent = on ? 'ON' : 'OFF';
        audio.play(on ? 'confirm' : 'click');
        set(on);
      },
    },
    h('i'),
    h('span', null, on ? 'ON' : 'OFF'),
  );
  return el;
}
const bit = (k: Bit, then?: (v: boolean) => void) =>
  flip(save.settings[k], (v) => {
    save.settings[k] = v;
    applySettings();
    persist();
    then?.(v);
  });

const coarse = () => matchMedia('(pointer: coarse)').matches;
const num = (v: number) => Math.round(v).toLocaleString('en-US');

/** A little picture of your screen with the buttons on it, as they are now. */
function padPic() {
  const cv = h('canvas');
  const draw = () => {
    const W = Math.max(innerWidth, innerHeight);
    const H = Math.min(innerWidth, innerHeight);
    const w = 216;
    const k = w / W;
    const dpr = dense() * 1.5;
    cv.width = w * dpr;
    cv.height = H * k * dpr;
    cv.style.aspectRatio = `${W} / ${H}`;
    const g = cv.getContext('2d')!;
    g.scale(k * dpr, k * dpr);
    // a floor, roughly
    g.fillStyle = '#2a2d34';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.2)';
    g.lineWidth = 5 * hudScale(W, H);
    g.beginPath();
    g.ellipse(W / 2, H * 0.5, W * 0.12, H * 0.16, 0, 0, 7);
    g.moveTo(0, H * 0.5);
    g.lineTo(W, H * 0.5);
    g.stroke();
    paintPad(g, W, H, padOf(save.settings.pad, save.settings.lefty), 0);
  };
  requestAnimationFrame(draw);
  return { el: h('button', { class: 'sxpad', onclick: () => (audio.play('click'), padEditor(settingsScreen)) }, cv, h('b', null, 'MOVE THE BUTTONS ▶')), draw };
}

const PAGES: Record<Tab, () => Kid[]> = {
  sound: () => [
    row('EFFECTS', 'Hits, sticks, the ball', level('sfx', 0, 1, () => audio.play('bighit'))),
    row('CROWD', 'The ones in the stands', level('crowd', 0, 1, () => audio.play('cheer', { vol: save.settings.crowd }))),
    row('MUSIC', '', level('music', 0, 1)),
    row('ANNOUNCER', '', level('voice', 0, 1, () => audio.say('Buried!', true))),
    row('MUSIC DURING GAMES', 'Or just the floor and the crowd', bit('gameMusic')),
  ],
  pad: () => {
    const st = save.settings;
    if (!coarse())
      return [
        h(
          'div',
          { class: 'sxkeys' },
          (
            [
              ['W A S D', 'move'],
              ['SHIFT', 'sprint'],
              ['K', 'shoot / check'],
              ['J', 'pass / switch'],
              ['L', 'dodge / hit'],
              ['E', 'grit'],
              ['ESC', 'pause'],
            ] as const
          ).map(([a, b]) => h('div', null, h('b', null, a), h('small', null, b))),
        ),
        row('SPRINT WITHOUT SHIFT', 'On a pad: push the stick all the way', bit('autoSprint')),
      ];
    const pic = padPic();
    const pad = (q: Partial<{ k: number; o: number }>) => {
      const p = { k: 1, o: 1, ...st.pad, ...q };
      st.pad = p.k === 1 && p.o === 1 && !Object.keys(p.at || {}).length ? undefined : p;
      persist();
      pic.draw();
    };
    return [
      h(
        'div',
        { class: 'sxtwo' },
        pic.el,
        h(
          'div',
          null,
          row('BUTTON SIZE', '', dial(st.pad?.k ?? 1, 0.75, 1.4, (k) => pad({ k }))),
          row('HOW SOLID', '', dial(st.pad?.o ?? 1, 0.25, 1, (o) => pad({ o }))),
          row('LEFT-HANDED', '', bit('lefty', pic.draw)),
        ),
      ),
      row('SPRINT AT THE RIM', 'Push the stick all the way out to run flat out', bit('autoSprint')),
      row('VIBRATION', '', bit('vibrate', (v) => v && audio.buzz([20, 40, 50]))),
    ];
  },
  picture: () => {
    const st = save.settings;
    const now = h('small');
    const say = () => (now.textContent = st.gfx === 'auto' ? `This phone gets ${['the light one', 'most of it', 'the lot'][gfxQ()]}` : st.gfx === 'high' ? 'Everything on, whatever it costs' : 'Fewer lights, more frames');
    const q = row('QUALITY', '', seg([['AUTO', 'auto'], ['BEST', 'high'], ['SMOOTH', 'smooth']] as [string, GfxMode][], st.gfx, (v) => {
      st.gfx = v;
      setGfx(v, true);
      persist();
      say();
      stage();
    }));
    q.firstElementChild!.append(now);
    say();
    return [
      q,
      row('HOW CLOSE', 'The camera, in a game', level('zoom', 0.8, 1.3)),
      row('SCREEN SHAKE', '', seg([['FULL', 1], ['LESS', 0.4], ['OFF', 0]] as [string, number][], st.shake > 0.7 ? 1 : st.shake > 0 ? 0.4 : 0, (v) => {
        st.shake = v;
        applySettings();
        persist();
        heroJolt(1.1, 0);
      })),
      row('BRIGHT FLASHES', 'On goals and big hits', bit('flash', () => heroJolt(0, 0.9))),
      row('SAVE THE BATTERY', '30 pictures a second instead of 60', bit('saver')),
      row('3D CAMERA', 'Off is flat, from straight above', bit('broadcast', () => stage(true))),
    ];
  },
  play: () => {
    const st = save.settings;
    return [
      row('GOAL REPLAYS', '', bit('replays')),
      row('HINTS', 'What to press, while you’re finding your feet', bit('hints')),
      row('FIGHTS', 'Off, and nobody squares up to you', bit('fights')),
      row('BACK CHAT', 'Their captain has plenty to say while you play', bit('chirp')),
      canNudge()
        ? row(
            'GIVE ME A SHOUT',
            'When a crate lands, or a streak’s about to go. Never at night',
            flip(!!st.nudge, (v) => {
              const set = (on: boolean) => {
                st.nudge = on;
                persist();
              };
              if (!v) return set(false);
              void askNudge().then((ok) => {
                set(ok);
                if (!ok) toast('TURNED OFF IN YOUR PHONE’S SETTINGS');
                draw();
              });
            }),
          )
        : null,
      h('div', { class: 'sxbtns' }, btn('DO THE DRILLS AGAIN', () => beginSchool(mainMenu), 'sm', 'six of them, two minutes'), btn('THE PLAYBOOK', () => playbook(undefined, settingsScreen), 'sm', 'every move there is')),
    ];
  },
  keep: () => {
    const c = save.crew;
    const old = oldSave();
    return [
      h('div', { class: 'sxsave' }, h('i', { style: `--a:${c.c1};--b:${c.c2}` }), card(save), h('small', null, 'Kept on this phone, with a spare.')),
      h('p', null, 'New phone? Browser been cleaned out? A backup is one line of text with everything in it: send it to yourself, and bring it back anywhere.'),
      h('div', { class: 'sxbtns' }, btn('BACK IT UP', backUp, 'pri'), btn('BRING ONE BACK', () => bringBack(), '')),
      h(
        'div',
        { class: 'sxbtns end' },
        old
          ? btn('PUT THE LAST ONE BACK', () =>
              sure('PUT THE LAST ONE BACK?', old, () => {
                swapSave(old);
                into();
              }), 'sm ghost')
          : null,
        btn(
          'START OVER',
          () =>
            modal('START OVER?', [h('p', null, 'A new crew, no cash, nobody beaten.'), h('p', null, 'The one you’ve got is put to one side: you can have it back from this screen until you do this again.')], [
              ['KEEP IT', () => {}, 'pri'],
              ['START OVER', () => (resetSave(), into()), 'red'],
            ]),
          'sm red',
        ),
      ),
    ];
  },
  about: () => {
    const server = h('input', {
      type: 'text',
      value: save.settings.server,
      placeholder: defaultServer() || 'wss://your-server.example.com',
      spellcheck: false,
      autocapitalize: 'off',
      onchange: () => {
        save.settings.server = server.value.trim();
        persist();
      },
    });
    return [
      h('div', { class: 'sxlogo' }, h('span', null, 'CONCRETE'), h('b', null, 'LAX'), h('small', null, `VERSION ${__VER__} · ${__STAMP__}`)),
      h(
        'div',
        { class: 'sxbtns' },
        btn('WHAT’S NEW', () => newsCard(settingsScreen), 'sm'),
        btn('TELL SOMEBODY', () => brag('Street box lacrosse on your phone. No mercy:'), 'sm'),
        canInstall() ? btn('GET THE APP', install, 'sm') : null,
        document.fullscreenEnabled && !document.fullscreenElement && blown() === 1 && !native() ? btn('FULL SCREEN', goFull, 'sm') : null,
        adChoices() ? btn('AD CHOICES', () => adChoices(true), 'sm') : null,
      ),
      h('div', { class: 'sxfold' }, fold('PRIVACY', privacy()), fold('CREDITS', credits()), fold('YOUR OWN SERVER', [h('p', null, 'Online games find each other without one. If you run your own (ONLINE.md in the code says how), put its address here.'), server])),
    ];
  },
};

const fold = (name: string, body: Kid) => h('details', null, h('summary', { onclick: () => audio.play('click') }, name), h('div', null, body));

function privacy(): Kid[] {
  return [
    h('p', null, h('b', null, 'What you do stays on this phone. '), 'Your crew, your cash and your settings are kept here and nowhere else. There’s no account, and nobody asks for your name or your email.'),
    h('p', null, h('b', null, 'Online games '), 'connect two phones. A matchmaking service introduces them, and it and the phone at the other end can see your internet address and your crew’s name.'),
    h('p', null, h('b', null, 'Ads '), adsOn() ? 'come from Google, which keeps its own records of what it shows and to whom.' : '(when there are any) come from Google, which keeps its own records of what it shows and to whom.'),
  ];
}
function credits(): Kid[] {
  return [
    h('p', null, 'The players, the crowd, the city and every sound in here were made for this game.'),
    h('p', null, 'Lettering: Anton, © 2020 The Anton Project Authors (SIL Open Font License 1.1), and Permanent Marker (Apache License 2.0). Phone to phone games use PeerJS (MIT License).'),
  ];
}

const card = (s: Save) => h('div', { class: 'sxcard' }, h('b', null, s.crew.name), h('span', null, `${s.stats.wins}–${s.stats.losses}`, h('u', null, `$${num(s.cash)}`), h('u', null, `${teamOverall(s.crew)} OVR`)));

/** Back in at the front door, as whoever that is. */
function into() {
  applySettings();
  toast(`${save.crew.name.toUpperCase()} ARE BACK ON THE FLOOR`);
  mainMenu();
}

/** That one instead of this one: are you sure? */
function sure(title: string, s: Save, go: () => void) {
  modal(title, [h('div', { class: 'sxswap' }, h('small', null, 'THIS ONE'), card(save), h('small', null, 'FOR THIS ONE'), card(s))], [
    ['LEAVE IT', () => {}, 'ghost'],
    ['SWAP', go, 'pri'],
  ]);
}

async function backUp() {
  const code = await packSave(JSON.stringify(save));
  const name = `concrete-lax-${save.crew.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'save'}.txt`;
  const area = h('textarea', { readOnly: true, value: code, onfocus: () => area.select(), 'aria-label': 'Your save' });
  const file = () => new File([code], name, { type: 'text/plain' });
  const copy = () =>
    navigator.clipboard
      ? navigator.clipboard.writeText(code).then(() => toast('COPIED. PUT IT SOMEWHERE SAFE'), () => area.select())
      : area.select();
  const close = modal(
    'BACK IT UP',
    [
      h('p', null, 'That’s all of it. Send it to yourself, or keep the file.'),
      area,
      h('small', { class: 'sxnote' }, 'Anybody who has this can play as you: keep it to yourself.'),
      h(
        'div',
        { class: 'sxbtns' },
        btn('COPY', () => void copy(), 'pri'),
        canSend(file())
          ? btn('SEND IT', () => void send({ file: file() }))
          : btn('KEEP THE FILE', () => {
              const a = h('a', { href: URL.createObjectURL(file()), download: name });
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }),
      ),
    ],
    [['DONE', () => close(), 'ghost']],
  );
}

function bringBack() {
  const area = h('textarea', { placeholder: 'CLAX1. …', spellcheck: false, 'aria-label': 'A backup' });
  const bad = h('small', { class: 'sxnote bad' });
  const look = async () => {
    const r = await openSave(area.value);
    if (r.why) {
      audio.play('back');
      bad.textContent = { none: 'That isn’t a backup. It starts with CLAX.', broken: 'Some of it’s missing. Copy the whole thing and try again.', old: 'This browser’s too old to open it.' }[r.why];
      return;
    }
    close();
    sure('BRING THIS ONE BACK?', r.save as Save, () => {
      swapSave(r.save);
      into();
    });
  };
  const file = h('input', {
    type: 'file',
    accept: '.txt,text/plain',
    hidden: true,
    onchange: async () => {
      const f = file.files?.[0];
      if (f) area.value = await f.text();
      if (f) void look();
    },
  });
  const close = modal(
    'BRING ONE BACK',
    [h('p', null, 'Paste it in, or find the file.'), area, bad, file, h('div', { class: 'sxbtns' }, btn('THAT’S IT', () => void look(), 'pri'), btn('FIND THE FILE', () => file.click()))],
    [['NEVER MIND', () => close(), 'ghost']],
  );
}

let last = '';
/** Your man, off to the right of it all. (`again` puts him there afresh: the camera's changed.) */
function stage(again = false) {
  if (again) last = last === 'a' ? 'b' : 'a';
  standOn(save.crew, myMan(), 'home', ARENAS[0], last === 'b' ? -0.331 : -0.33);
}

function draw() {
  const pan = h('div', { class: 'sxpan', key: tab }, h('h2', null, TABS.find((t) => t[0] === tab)![1]), ...PAGES[tab]());
  document.querySelector('.sxpan')?.replaceWith(pan);
  document.querySelectorAll('.sxnav button').forEach((b, i) => b.classList.toggle('on', TABS[i][0] === tab));
  return pan;
}

export function settingsScreen() {
  stage();
  mount(
    scr(
      'live setx',
      topBar('SETTINGS', mainMenu),
      h(
        'div',
        { class: 'sxnav' },
        TABS.map(([k, l]) => {
          const b = h('button', {
            onclick: () => {
              audio.play('click');
              tab = k;
              draw();
            },
          });
          b.append(ico(k), h('span', null, l));
          return b;
        }),
      ),
      h('div', { class: 'sxpan' }),
    ),
  );
  draw();
}
