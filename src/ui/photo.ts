// The team photo: the lift, printed on card with who, what and when written on it, ready to send.
import { CUP_LEVELS } from '../cup';
import { audio } from '../game/audio';
import { prizeLook } from '../game/cupshow';
import { DIVS } from '../league';
import type { Match } from '../game/match';
import { FONT, FONT2, lum, shade } from '../game/render';
import type { TeamDef } from '../sim/types';
import { shareUrl } from '../store';
import { btn, h, root, toast } from './dom';

const W = 1080;
const H = 1350;
const PIC: [number, number] = [972, 778];

/** Ink that reads on card: a pale crew's colour goes darker till it does. */
const ink = (c: string) => (lum(c) > 0.62 ? shade(c, -0.45) : c);

function print(pic: HTMLCanvasElement, crew: TeamDef, lvl: number, line: string, belt = false): HTMLCanvasElement {
  const cv = h('canvas', { width: W, height: H });
  const g = cv.getContext('2d')!;
  const L = prizeLook(lvl, belt);
  const what = belt ? `${DIVS[lvl]} CHAMPIONS` : `${CUP_LEVELS[lvl].name} CHAMPIONS`;
  g.fillStyle = '#f3efe4';
  g.fillRect(0, 0, W, H);
  // a bit of tooth to the card
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = i % 2 ? 'rgba(120,100,70,0.05)' : 'rgba(255,255,255,0.22)';
    g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  const x = (W - PIC[0]) / 2;
  g.drawImage(pic, x, x, PIC[0], PIC[1]);
  const v = g.createRadialGradient(W / 2, x + PIC[1] * 0.46, PIC[1] * 0.45, W / 2, x + PIC[1] / 2, PIC[0] * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(10,6,0,0.42)');
  g.fillStyle = v;
  g.fillRect(x, x, PIC[0], PIC[1]);
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 3;
  g.strokeRect(x, x, PIC[0], PIC[1]);
  // tape over the top corners
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s < 0 ? 62 : W - 62, 62);
    g.rotate(s * 0.74);
    g.fillStyle = 'rgba(232,222,178,0.86)';
    g.fillRect(-110, -29, 220, 58);
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(-110, -29, 220, 12);
    g.restore();
  }
  const fit = (t: string, font: (px: number) => string, px: number, w: number) => {
    g.font = font(px);
    const m = g.measureText(t).width;
    if (m > w) g.font = font(Math.floor((px * w) / m));
  };
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#15161a';
  fit(what, (px) => `italic ${px}px ${FONT}`, 118, PIC[0] - 8);
  g.fillText(what, x, 972);
  g.fillStyle = L.glow;
  g.fillRect(x, 996, PIC[0], 10);
  // the crew signs it
  g.save();
  g.translate(x + 6, 1142);
  g.rotate(-0.035);
  g.fillStyle = ink(crew.c1);
  fit(crew.name, (px) => `${px}px ${FONT2}`, 112, 720);
  g.fillText(crew.name, 0, 0);
  g.restore();
  // a stamp
  g.save();
  g.translate(W - 172, 1140);
  g.rotate(-0.24);
  g.globalAlpha = 0.86;
  g.strokeStyle = g.fillStyle = ink(L.glow);
  g.lineWidth = 9;
  g.beginPath();
  g.arc(0, 0, 100, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 84, 0, 7);
  g.stroke();
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 24 : 58;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  g.restore();
  g.fillStyle = '#4c4a44';
  fit(line, (px) => `${px}px ${FONT}`, 40, PIC[0]);
  g.fillText(line, x, 1238);
  g.fillStyle = '#8b867a';
  g.font = `34px ${FONT}`;
  g.fillText('CONCRETE LAX', x, 1302);
  g.textAlign = 'right';
  g.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), W - x, 1302);
  return cv;
}

/** A picture ready to go: whether there's a share sheet to put it in, and the two things you can do with it. */
export async function picture(cv: HTMLCanvasElement, name: string, text: string, type = 'image/jpeg') {
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, type, 0.92));
  const file = blob && new File([blob], name, { type });
  let can = false;
  try {
    can = !!file && !!navigator.canShare?.({ files: [file] });
  } catch {
    // (no share sheet for files here)
  }
  const keep = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('SAVED · CHECK YOUR DOWNLOADS');
  };
  const send = () => (can ? navigator.share({ files: [file!], text }).catch((e: Error) => e.name !== 'AbortError' && keep()) : keep());
  return { can, keep, send };
}

/** Everybody hold still. `lvl` is which cup, or with `belt`, which division's. */
export async function takePhoto(m: Match, crew: TeamDef, lvl: number, line: string, belt = false) {
  const pic = await m.photo(PIC[0], PIC[1]);
  if (!pic) return toast('NO CAMERA ON THIS DEVICE');
  audio.play('click');
  audio.play('pass', { rate: 0.6, vol: 0.5 });
  const cv = print(pic, crew, lvl, line, belt);
  const what = belt ? DIVS[lvl] : CUP_LEVELS[lvl].name;
  const name = `concrete-lax-${what.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
  const { can, keep, send } = await picture(cv, name, `${crew.name}: ${what.toLowerCase()} champions. Come and take it off us.\nConcrete Lax ${shareUrl()}`);
  const ov = h(
    'div',
    { class: 'over photo' },
    h('div', { class: 'pflash' }),
    h('div', { class: 'pprint' }, cv),
    h(
      'div',
      { class: 'prside' },
      h('h2', null, 'ONE FOR THE WALL'),
      h('p', null, can ? 'Send it to the group chat, or keep it.' : 'Keep it, print it, send it to everybody you beat.'),
      can ? btn('SEND IT ▶', send, 'pri') : null,
      btn('SAVE IT', keep, can ? '' : 'pri'),
      btn('DONE', () => ov.remove(), 'ghost'),
    ),
  );
  root.appendChild(ov);
}
