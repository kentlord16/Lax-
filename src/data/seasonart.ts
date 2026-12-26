// The months' signs, one colour each, cut like stencils: they're sprayed on the floor and the boards, and they stand next
// to the month's name in the menus. And the small stuff (petals, leaves, hearts) as outlines, for painting on the ground.
// Paths only; everything's drawn in a box of 100 with its middle at 50, 50.
import type { Bit, Month, MonthId } from '../season';

/** Filled (holes where outlines overlap), or a line `w` wide; `r` turns it about the middle, `r: [..]` draws it once for each. */
interface Part {
  d: string;
  w?: number;
  r?: number | number[];
}

const every = (n: number, off = 0) => Array.from({ length: n }, (_, i) => off + (360 / n) * i);
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

const HEART = 'M50 90L15 53C2 38 8 14 29 13C40 13 47 21 50 29C53 21 60 13 71 13C92 14 98 38 85 53z';
const LEAF3 = 'M50 48C41 40 25 34 27 20C29 9 43 9 50 18C57 9 71 9 73 20C75 34 59 40 50 48z';

export const SIGN: Record<MonthId, Part[]> = {
  jan: [{ d: 'M50 50V7M50 24L38 12M50 24L62 12M50 38L39 28M50 38L61 28', w: 6.5, r: every(6) }],
  feb: [{ d: `${HEART}M50 29L38 45L53 54L43 70L50 90L52 71L62 52L47 43L56 24C53 25 51 27 50 29z` }],
  mar: [{ d: LEAF3, r: every(4, 45) }, { d: 'M54 56C60 70 68 80 80 88', w: 6 }],
  apr: [{ d: `M12 55C12 50 18 48 25 52C31 56 39 57 45 53C40 46 38 38 40 30C44 14 61 8 73 16C81 21 84 30 82 38L97 40C98 48 90 53 81 51C79 55 77 57 75 59C86 64 88 78 75 85C58 93 33 93 21 82C14 75 12 65 12 55z${ring(68, 29, 4.6)}M34 66C42 74 54 75 63 68C62 78 54 83 46 82C39 81 34 75 34 66z` }],
  may: [{ d: 'M50 41C36 38 30 22 40 9L50 16L60 9C70 22 64 38 50 41z', r: every(5) }, { d: ring(50, 50, 7) }],
  jun: [{ d: `${ring(50, 50, 24)}M30 43H70V47C70 57 57 58 53 48H47C43 58 30 57 30 47z` }, { d: 'M44 19L50 4L56 19z', r: every(10) }],
  jul: [{ d: 'M50 34V8', w: 6.5, r: every(6) }, { d: 'M50 32V20', w: 5, r: every(6, 30) }, { d: ring(50, 9, 4), r: every(6, 30) }, { d: ring(50, 50, 6) }],
  aug: [{ d: 'M22 44C18 40 20 34 25 33C25 18 36 7 50 7C64 7 75 18 75 33C80 34 82 40 78 44C74 49 68 48 65 44C62 49 55 50 50 45C45 50 38 49 35 44C32 48 26 49 22 44z' }, { d: 'M28 54H72L51 96C50.500 97 49.500 97 49 96zM36 60L40 68L45 60zM50 60L54 68L59 60zM43 73L47 81L51 73z' }],
  sep: [{ d: 'M39 12C39 8 41 6 45 6H55C59 6 61 8 61 12V18H39zM39 23H61V67H53.500V30H46.500V67H39zM39 71H61L50 95z', r: 38 }],
  oct: [{ d: 'M50 27C61 18 88 22 93 50C97 75 80 91 63 89C57 91 43 91 37 89C20 91 3 75 7 50C12 22 39 18 50 27zM24 53L36 37L45 53zM55 53L64 37L76 53zM20 61L31 66L37 60L46 67L54 60L63 67L69 60L80 61C76 78 62 83 50 83C38 83 24 78 20 61z' }, { d: 'M45 24C46 16 42 12 38 9L48 5C53 10 56 16 56 24C53 22 48 22 45 24z' }],
  nov: [{ d: 'M50 4L59 22L71 14L69 34L90 29L82 46L96 54L76 63L80 76L57 71L53 80V97H47V80L43 71L20 76L24 63L4 54L18 46L10 29L31 34L29 14L41 22z' }],
  dec: [{ d: `M50 17L69 40H60L78 60H67L88 83H57V95H43V83H12L33 60H22L40 40H31z${ring(48, 47, 4)}${ring(38, 73, 4.4)}${ring(61, 71, 4.4)}` }, { d: 'M50 1L53.500 9L62 9.500L55.500 15L58 23L50 18.500L42 23L44.500 15L38 9.500L46.500 9z' }],
};

/** The small stuff, for paint. (`fly`, `ember`, `bulb` are lights: nothing's left of them on the ground.) */
export const BITS: Record<Bit, Part[]> = {
  flake: [{ d: 'M50 50V8M50 26L38 14M50 26L62 14', w: 9, r: every(6) }],
  heart: [{ d: HEART }],
  clover: [{ d: LEAF3, r: every(4, 45) }],
  petal: [{ d: 'M50 94C20 80 14 34 38 6L50 16L62 6C86 34 80 80 50 94z' }],
  leaf: SIGN.nov,
  star: [{ d: 'M50 4L61 37H96L68 58L78 92L50 71L22 92L32 58L4 37H39z' }],
  sheet: [{ d: 'M14 4H86V96H14zM24 20H76V24H24zM24 34H76V38H24zM24 48H76V52H24zM24 62H60V66H24z' }],
  coin: [{ d: `${ring(50, 50, 46)}${ring(50, 50, 34)}${ring(50, 50, 28)}` }],
  drop: [{ d: 'M50 6C70 34 84 48 84 64A34 32 0 0 1 16 64C16 48 30 34 50 6z' }],
  plane: [{ d: 'M50 4L94 92L56 74L50 96L44 74L6 92z' }],
  bat: [{ d: 'M50 38C46 30 45 30 42 26L40 36C28 24 14 26 2 34C14 36 16 48 18 60C26 54 32 56 36 66C40 60 46 62 50 76C54 62 60 60 64 66C68 56 74 54 82 60C84 48 86 36 98 34C86 26 72 24 60 36L58 26C55 30 54 30 50 38z' }],
  bubble: [{ d: `${ring(50, 50, 46)}${ring(50, 50, 40)}` }],
  fly: [{ d: ring(50, 50, 20) }],
  ember: [{ d: ring(50, 50, 20) }],
  bulb: [{ d: ring(50, 50, 30) }],
  sprinkle: [{ d: 'M50 12V88', w: 26 }],
};

const turns = (p: Part) => (Array.isArray(p.r) ? p.r : [p.r ?? 0]);

/** What colour the sign goes in, where it's only the one. */
export const signCol = (m: Month) => (m.id === 'dec' ? m.c2 : m.c1);

/** One of the signs for a page. It takes the colour of the text round it. */
export function signSvg(id: MonthId, cls = 'msign'): string {
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${SIGN[id]
    .flatMap((p) => turns(p).map((r) => `<path d="${p.d}"${r ? ` transform="rotate(${Math.round(r * 10) / 10} 50 50)"` : ''} ${p.w ? `fill="none" stroke="currentColor" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"` : 'fill="currentColor" fill-rule="evenodd"'}/>`))
    .join('')}</svg>`;
}

/** The same, sprayed on a canvas: middle at x, y, `s` across, turned `a`. Uses whatever fill colour is set. */
export function spray(g: CanvasRenderingContext2D, parts: Part[], x: number, y: number, s: number, a = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(s / 100, s / 100);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle;
  for (const p of parts) {
    const d = pathOf(p.d);
    for (const r of turns(p)) {
      g.save();
      g.rotate((r * Math.PI) / 180);
      g.translate(-50, -50);
      if (p.w) {
        g.lineWidth = p.w;
        g.stroke(d);
      } else g.fill(d, 'evenodd');
      g.restore();
    }
  }
  g.restore();
}
const made = new Map<string, Path2D>();
const pathOf = (d: string) => {
  let p = made.get(d);
  if (!p) made.set(d, (p = new Path2D(d)));
  return p;
};
