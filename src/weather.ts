// THE WEATHER: what it's doing outside tonight. Every floor with no roof on it has a forecast that changes every few
// hours, the same for everybody, so the lot you know in the evening sun is a different place in a thunderstorm. It does a
// little to the floor (the same for both sides), it pays a little, and mostly it looks and feels like another night out.
import type { Arena } from './game/arenas';
import type { Wx } from './sim/types';

export type Sky = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'wind';
export interface Weather {
  id: Sky;
  name: string;
  /** What it does, in a line. */
  d: string;
  say: string;
  /** What the pay slip calls a win in it. */
  won: string;
  /** On top of a win. */
  pay: number;
  color: string;
  wx?: Wx;
}

export const SKIES: Record<Sky, Weather> = {
  clear: { id: 'clear', name: 'CLEAR NIGHT', d: 'Nothing to blame it on.', say: '', won: '', pay: 0, color: '#ffd98a' },
  rain: { id: 'rain', name: 'RAIN', d: 'Slick floor. Cuts slide and ground balls run.', say: 'It is coming down out here!', won: 'WON IN THE RAIN', pay: 0.1, color: '#7cc4ff', wx: { grip: 0.84, roll: 0.62, hop: 0.9 } },
  storm: { id: 'storm', name: 'THUNDERSTORM', d: 'Slick, gusting, and nobody is going home.', say: 'Thunder and lightning! Nobody is going home!', won: 'WON IN A STORM', pay: 0.25, color: '#b9a4ff', wx: { grip: 0.8, roll: 0.55, hop: 0.9, gust: 9 } },
  snow: { id: 'snow', name: 'SNOW', d: 'Ground balls stop where they land.', say: 'Snow on the floor! Keep it off the ground!', won: 'WON IN THE SNOW', pay: 0.15, color: '#e4f2ff', wx: { grip: 0.9, roll: 2.6, hop: 0.45 } },
  fog: { id: 'fog', name: 'FOG', d: 'Goalies pick it up late from range.', say: 'Can anybody see the other net?', won: 'WON IN THE FOG', pay: 0.1, color: '#c9d2dc', wx: { grip: 1, roll: 1, hop: 1, haze: 0.07 } },
  wind: { id: 'wind', name: 'HIGH WIND', d: 'It takes loose balls with it.', say: 'Hold on to your hats!', won: 'WON IN THE WIND', pay: 0.1, color: '#a8e6cf', wx: { grip: 1, roll: 0.9, hop: 1, gust: 17 } },
};
export const SKY_IDS = Object.keys(SKIES) as Sky[];
/** The five you'd rather not play in. Win in every one of them and there's a sticker in it. */
export const ROUGH = SKY_IDS.filter((k) => SKIES[k].pay > 0);
/** What it puts on a win that's good for `base`: to the nearest five. */
export const skyPay = (base: number, sky?: Sky) => (sky && SKIES[sky].pay ? Math.max(5, Math.round((base * SKIES[sky].pay) / 5) * 5) : 0);

/** What each floor gets, and how often. The two with roofs on get none of it. */
const ODDS: Record<string, Partial<Record<Sky, number>>> = {
  lot: { clear: 5, rain: 2.2, storm: 1.1, fog: 1.4, wind: 1.4, snow: 0.001 },
  docks: { clear: 2.8, rain: 2.4, storm: 1.3, fog: 2.4, wind: 1.2, snow: 0.001 },
  frost: { clear: 3, snow: 4, fog: 1.2, wind: 1.5 },
  roof: { clear: 4.6, rain: 1.8, storm: 1.5, fog: 1.2, wind: 1.9, snow: 0.001 },
};
export const outdoors = (id: string) => !!ODDS[id];

const mix = (...n: number[]) => {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
};
const ids = (id: string) => [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) | 0;

/** Out of a hat for this floor: 0..1 in, a sky out. It snows in the winter and thunders in the summer. (`foul`: anything but dry.) */
export function draw(arena: string, u: number, month = 9, foul = false): Sky {
  const o = ODDS[arena];
  if (!o) return 'clear';
  const cold = month === 11 || month < 2 ? 1 : month === 10 || month === 2 ? 0.35 : 0;
  const hot = month >= 5 && month <= 8 ? 1 : 0;
  const w = SKY_IDS.map((k) => {
    const v = foul && k === 'clear' ? 0 : o[k] || 0;
    if (k === 'snow' && arena !== 'frost') return v ? v + cold * 3.2 : 0;
    if (k === 'storm') return v * (1 + hot * 0.8 - cold * 0.7);
    if (k === 'rain') return v * (1 - cold * 0.35);
    return v;
  });
  let r = u * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return SKY_IDS[i];
  return 'clear';
}

/** The weather turns every this many hours. */
export const TURN_H = 3;
const slot = (at: number) => Math.floor(at / (TURN_H * 3600e3));
/** What it's doing on this floor right now, for everybody. */
export function skyAt(arena: string, at: number): Sky {
  const n = slot(at);
  const m = new Date(at).getUTCMonth();
  const now = draw(arena, mix(ids(arena), n, 77), m);
  // the same thing twice running is no news: once in a while let it stand, mostly have another go
  return now !== 'clear' && draw(arena, mix(ids(arena), n - 1, 77), m) === now && mix(ids(arena), n, 5) < 0.7 ? draw(arena, mix(ids(arena), n, 78), m) : now;
}
/** When it changes. */
export const turnsAt = (at: number) => (slot(at) + 1) * TURN_H * 3600e3;
/** For a run or a cup: settled by its seed, not the clock. */
export const skyOf = (arena: string, seed: number, n: number, month = 9): Sky => draw(arena, mix(ids(arena), seed, n, 31), month);
/** Could it ever do that here? */
export const canBe = (arena: string, sky: Sky) => !!ODDS[arena]?.[sky];

const TINT: Partial<Record<Sky, Partial<Arena>>> = {
  clear: { weather: 'none' },
  rain: { weather: 'rain', sky: ['#4a5566', '#161b24'], dust: 'rgba(190,215,240,0.5)' },
  storm: { weather: 'rain', sky: ['#39415a', '#0d0f18'], dust: 'rgba(190,215,240,0.5)' },
  snow: { weather: 'snow', sky: ['#8d9cb0', '#39455a'], dust: 'rgba(255,255,255,0.75)' },
  fog: { weather: 'none', sky: ['#8a8f97', '#4a4f58'] },
  wind: { weather: 'dust' },
};
/** How far down the light goes: the lamps are on for all of these. */
const GLOOM: Partial<Record<Sky, number>> = { rain: 0.24, storm: 0.32, snow: 0.2, fog: 0.16 };
/** That floor, in that weather. */
export function under(a: Arena, sky: Sky): Arena {
  if (!outdoors(a.id)) return a;
  // (the lot's never without a bit of dust in the evening sun)
  if (sky === 'clear') return { ...a, wx: sky, weather: a.id === 'lot' ? 'dust' : 'none' };
  return { ...a, wx: sky, ...TINT[sky], dark: Math.max(a.dark, GLOOM[sky] ?? 0) };
}
/** What they call it where it is. */
/** There's snow on this floor. */
export const snowy = (a: { id: string; wx?: Sky }) => a.id === 'frost' || a.wx === 'snow';

export const skyName = (a: { id: string; wx?: Sky }) => (a.wx === 'snow' && a.id === 'frost' ? 'BLIZZARD' : a.wx === 'fog' && a.id === 'roof' ? 'IN THE CLOUDS' : a.wx ? SKIES[a.wx].name : '');

/** The wind at a moment, feet a second and all: which way it's blowing and how hard, 0..1. The same sums move the ball and the litter. */
export function gust(t: number): [number, number, number] {
  const k = Math.max(0, 0.32 + 0.42 * Math.sin(t * 0.61) + 0.26 * Math.sin(t * 1.37 + 1.3) + 0.16 * Math.sin(t * 2.9 + 0.4));
  const a = 1.15 + 0.35 * Math.sin(t * 0.11);
  return [Math.cos(a), Math.sin(a), Math.min(1, k)];
}
