// Your goals from the last game (or the whole run), as clips: pick one, pick how it's cut, and send it to people.
import { audio } from '../game/audio';
import { CUTS, Clip, CutId } from '../game/clip';
import { LOOKS, LookId } from '../game/clipart';
import { Take, canShoot, canTakeTime, shoot } from '../game/rec';
import { gfxQ } from '../game/render';
import { Shape, Theatre } from '../game/theatre';
import { shareUrl } from '../store';
import { btn, h, mount, scr, seg, toast } from './dom';
import { stopMatch } from './game';

let kept: Clip[] = [];
/** Put a game's goals by; `more` adds them to the ones already there (another stop on the same run). */
export function bank(c: Clip[] | undefined, more = false) {
  kept = more ? [...kept, ...(c || [])] : [...(c || [])];
  while (kept.length > 8) {
    const worst = kept.reduce((m, x) => (x.sc < m.sc ? x : m));
    kept = kept.filter((x) => x !== worst);
  }
}
const best = () => kept.reduce((m, x, i) => (x.sc > kept[m].sc ? i : m), 0);

function still(c: Clip): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 180;
  if (c.pic) cv.getContext('2d')?.drawImage(c.pic, 0, 0);
  return cv;
}

/** For the results: the best of them, ready to play. */
export function reelCard(back: () => void): HTMLElement | null {
  if (!kept.length) return null;
  const c = kept[best()];
  return h(
    'button',
    {
      class: 'panel reelc',
      onclick: () => {
        audio.unlock();
        audio.play('confirm');
        theatreScreen(back);
      },
    },
    still(c),
    h('span', { class: 'rplay' }, '▶'),
    h('div', null, h('small', null, kept.length > 1 ? `BEST OF YOUR ${kept.length} GOALS` : 'YOUR GOAL'), h('b', null, `#${c.num} ${c.name}`), h('em', null, canShoot() ? 'WATCH IT · SEND IT TO PEOPLE' : 'WATCH IT BACK')),
  );
}

const keep: { shape: Shape; cut: CutId; look: LookId } = { shape: 'tall', cut: 'director', look: 'clean' };

export function theatreScreen(back: () => void) {
  stopMatch();
  let i = best();
  let th: Theatre | null = null;
  let raf = 0;
  let last = 0;
  let making = false;
  let quit = false;
  let take: { url: string; file: File } | null = null;
  const out = h('canvas', { class: 'reel' });
  const glow = h('canvas', { class: 'rglow', width: 18, height: 10 });
  const stage = h('div', { class: 'rstage' }, out);
  const side = h('div', { class: 'rside' });
  const list = h('div', { class: 'rlist' });

  /** Watching: about as many dots as the box it's in has, and no more than the phone's good for. */
  const fit = () => {
    const w = stage.clientWidth || 300;
    const H = stage.clientHeight || 300;
    const tall = keep.shape === 'tall';
    const s = tall ? Math.min(w, (H * 9) / 16) : Math.min(H, (w * 9) / 16);
    out.style.width = `${Math.floor(tall ? s : (s * 16) / 9)}px`;
    out.style.height = `${Math.floor(tall ? (s * 16) / 9 : s)}px`;
    th?.size(Math.max(270, Math.min(720, Math.round(s * Math.min(3, window.devicePixelRatio || 1) * (gfxQ() > 1 ? 0.85 : 0.65)))));
  };
  const hear = () => {
    if (th) th.onCue = (c) => audio.play(c.n as Parameters<typeof audio.play>[0], { vol: (c.vol ?? 1) * 0.55, rate: c.rate });
  };
  const load = () => {
    th?.destroy();
    th = new Theatre(kept[i], out);
    th.site = shareUrl().replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    th.set(keep);
    fit();
    hear();
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (making || take || !th || document.hidden) return;
    const t = th.t + dt;
    if (t >= th.plan.len) {
      // once round with the sound on is plenty
      th.onCue = null;
      th.rewind();
      th.frame(0, 0);
    } else th.frame(t, dt);
    if (Math.floor(t * 12) !== Math.floor((t - dt) * 12)) glow.getContext('2d')?.drawImage(out, 0, 0, 18, 10);
  };
  const leave = () => {
    quit = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', fit);
    if (take) URL.revokeObjectURL(take.url);
    th?.destroy();
    th = null;
    back();
  };
  const drop = () => {
    if (!take) return;
    URL.revokeObjectURL(take.url);
    take = null;
    stage.replaceChildren(out);
  };
  const change = (o: Partial<typeof keep>) => {
    Object.assign(keep, o);
    drop();
    th?.set(keep);
    fit();
    hear();
    draw();
  };

  const make = async () => {
    if (!th || making) return;
    audio.unlock();
    making = true;
    let stop = false;
    const bar = h('i');
    const pc = h('b', null, '0%');
    side.replaceChildren(h('div', { class: 'rcut' }, h('h3', null, 'CUTTING IT TOGETHER'), pc, h('div', { class: 'bar' }, bar), h('p', null, 'Every frame, one at a time. Keep the game open.')), btn('STOP', () => (stop = true), 'ghost'));
    list.classList.add('off');
    const T = th;
    T.onCue = null;
    T.set(keep);
    const big = gfxQ() > 1 && canTakeTime();
    T.size(big ? 1080 : 720, big ? 0.84 : 1);
    const c = kept[i];
    let got: Take | null = null;
    try {
      const sound = await audio.bounce(T.plan.len, T.script(), T.crowd(), T.drop);
      got = await shoot(
        {
          cv: out,
          fps: 30,
          len: T.plan.len,
          paint: (t, dt) => T.frame(t, dt),
          sound,
          on: (k) => {
            pc.textContent = `${Math.round(k * 100)}%`;
            bar.style.width = `${k * 100}%`;
          },
          off: () => stop || quit,
        },
        audio.ctx,
      );
    } catch (e) {
      if (import.meta.env.DEV) console.error(e);
    }
    making = false;
    if (quit) return;
    list.classList.remove('off');
    if (!got) {
      if (!stop) toast('THIS PHONE COULD NOT MAKE THE VIDEO');
      T.set(keep);
      fit();
      return draw();
    }
    const file = new File([got.blob], `concrete-lax-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${got.ext}`, { type: got.blob.type });
    take = { url: URL.createObjectURL(got.blob), file };
    const v = h('video', { class: 'reel', src: take.url, autoplay: true, loop: true, playsinline: true, onclick: () => (v.muted = !v.muted) });
    v.muted = true;
    v.style.cssText = out.style.cssText;
    v.play().catch(() => {});
    stage.replaceChildren(v);
    if (import.meta.env.DEV) (window as unknown as { __take?: Blob }).__take = got.blob;
    audio.play('cash');
    audio.buzz([20, 40, 60]);
    draw();
  };

  const save = () => {
    if (!take) return;
    const a = h('a', { href: take.url, download: take.file.name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('SAVED · CHECK YOUR DOWNLOADS');
  };
  const send = () => {
    if (!take) return;
    const c = kept[i];
    const data: ShareData = { files: [take.file], text: `${c.name} · ${c.set.teams[0].name} ${c.score[0]}–${c.score[1]} ${c.set.teams[1].name}\nConcrete Lax ${shareUrl()}` };
    navigator.share(data).catch((e: Error) => e.name !== 'AbortError' && save());
  };
  const canSend = () => {
    try {
      return !!take && !!navigator.canShare?.({ files: [take.file] });
    } catch {
      return false;
    }
  };

  const opts = <T extends string>(name: string, all: { id: T; name: string; d: string }[], cur: T, on: (v: T) => void) =>
    h(
      'div',
      { class: 'rops' },
      h('h3', null, name, h('small', null, all.find((x) => x.id === cur)!.d)),
      h('div', { class: 'rgrid' }, all.map((x) => h('button', { class: x.id === cur ? 'on' : '', onclick: () => (audio.play('click'), on(x.id)) }, x.name))),
    );
  const draw = () => {
    list.replaceChildren(
      ...kept.map((c, k) =>
        h(
          'button',
          {
            class: 'rpick' + (k === i ? ' on' : ''),
            onclick: () => {
              if (making || (k === i && !take)) return;
              audio.play('click');
              i = k;
              drop();
              load();
              draw();
            },
          },
          still(c),
          h('span', null, h('b', null, `#${c.num} ${c.name}`), h('small', null, `${c.when} · ${c.score[0]}–${c.score[1]}`)),
          k === best() && kept.length > 1 ? h('em', null, 'BEST') : null,
        ),
      ),
    );
    const kids: (HTMLElement | null)[] = take
      ? [
          h('div', { class: 'rcut done' }, h('h3', null, 'THAT’S A WRAP'), h('p', null, 'Tap the clip for sound.')),
          canSend() ? btn('SEND IT ▶', send, 'pri big', 'stories, chats, wherever') : btn('SAVE THE VIDEO', save, 'pri big'),
          canSend() ? btn('SAVE THE VIDEO', save, 'ghost') : null,
          btn('CUT IT DIFFERENTLY', () => change({}), 'ghost'),
        ]
      : [
          opts('CAMERA', CUTS, keep.cut, (cut) => change({ cut })),
          opts('LOOK', LOOKS, keep.look, (look) => change({ look })),
          h('div', { class: 'rops' }, seg<Shape>([['UPRIGHT', 'tall'], ['SIDEWAYS', 'wide']], keep.shape, (shape) => change({ shape }))),
          canShoot() ? btn('MAKE THE CLIP ▶', make, 'pri big') : null,
        ];
    side.replaceChildren(...kids.filter((x) => !!x));
  };

  const el = scr(
    'reels',
    glow,
    h('div', { class: 'rleft' }, h('button', { class: 'back', onclick: () => (audio.play('back'), leave()) }, '◀ BACK'), h('h1', null, kept.length > 1 ? 'YOUR GOALS' : 'YOUR GOAL'), list),
    stage,
    side,
  );
  mount(el);
  draw();
  load();
  window.addEventListener('resize', fit);
  raf = requestAnimationFrame((t) => {
    last = t;
    loop(t);
  });
  if (import.meta.env.DEV) (window as unknown as { __th?: () => Theatre | null }).__th = () => th;
}
